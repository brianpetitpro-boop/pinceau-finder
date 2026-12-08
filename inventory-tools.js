/* Outils Excel de la page Inventaire.
   La référence magasin est la clé de rapprochement, sans distinction de casse.
   L'import ne touche à la base qu'après aperçu et confirmation. */
"use strict";

(() => {
  const $ = id => document.getElementById(id);
  const TABLE = "pinceaux";
  const FIELDS = [
    "colonne", "ligne", "taille", "marque", "famille", "typologie",
    "forme_pointe", "fibres_naturelles", "fibres_synthetiques",
    "code_barres", "reference_magasin", "commentaire"
  ];
  const HEADERS = {
    colonne: "Colonne",
    ligne: "Ligne",
    taille: "Taille",
    marque: "Marque",
    famille: "Famille",
    typologie: "Typologie",
    forme_pointe: "Forme de pointe",
    fibres_naturelles: "Fibres naturelles",
    fibres_synthetiques: "Fibres synthétiques",
    code_barres: "Code-barres",
    reference_magasin: "Référence magasin",
    commentaire: "Commentaire"
  };
  let pendingRows = null;
  let pendingFileName = "";

  const client = window.supabase.createClient(
    window.PINCEAU_SUPABASE_URL,
    window.PINCEAU_SUPABASE_ANON_KEY
  );

  function norm(value) {
    return String(value ?? "").trim().toLocaleLowerCase("fr");
  }
  function status(message, isError = false) {
    const node = $("excelStatus");
    if (!node) return;
    node.textContent = message;
    node.style.color = isError ? "#b42318" : "";
  }
  function parseBoolean(value, field, rowNumber) {
    if (value === true || value === 1) return true;
    if (value === false || value === 0 || value === "" || value == null) return false;
    const valueNorm = norm(value);
    if (["oui", "true", "vrai", "1", "yes"].includes(valueNorm)) return true;
    if (["non", "false", "faux", "0", "no"].includes(valueNorm)) return false;
    throw new Error(`Ligne ${rowNumber} : valeur invalide pour « ${HEADERS[field]} » (${value}).`);
  }
  function readCell(row, field) {
    if (Object.prototype.hasOwnProperty.call(row, field)) return row[field];
    const label = HEADERS[field];
    if (Object.prototype.hasOwnProperty.call(row, label)) return row[label];
    return "";
  }
  function parseWorkbook(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Impossible de lire le fichier."));
      reader.onload = event => {
        try {
          const workbook = XLSX.read(event.target.result, { type: "array" });
          const sheet = workbook.Sheets[workbook.SheetNames[0]];
          if (!sheet) throw new Error("Le fichier ne contient aucune feuille.");
          const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: "", raw: false });
          if (!rawRows.length) throw new Error("La feuille Excel est vide.");
          const rows = rawRows.map((raw, index) => {
            const rowNumber = index + 2;
            const item = {};
            FIELDS.forEach(field => {
              const value = readCell(raw, field);
              item[field] = field === "fibres_naturelles" || field === "fibres_synthetiques"
                ? parseBoolean(value, field, rowNumber)
                : String(value ?? "").trim();
            });
            if (!item.reference_magasin) {
              throw new Error(`Ligne ${rowNumber} : référence magasin manquante. Chaque pinceau doit avoir une référence unique.`);
            }
            if (item.fibres_naturelles && item.fibres_synthetiques) {
              throw new Error(`Ligne ${rowNumber} : un pinceau ne peut pas avoir les deux types de fibres.`);
            }
            return item;
          });
          const seen = new Set();
          rows.forEach((row, index) => {
            const key = norm(row.reference_magasin);
            if (seen.has(key)) throw new Error(`Référence magasin en double dans Excel : « ${row.reference_magasin} » (ligne ${index + 2}).`);
            seen.add(key);
          });
          resolve(rows);
        } catch (error) {
          reject(error);
        }
      };
      reader.readAsArrayBuffer(file);
    });
  }
  async function getAllRecords() {
    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error("Session expirée. Reconnecte-toi puis réessaie.");
    const { data, error } = await client.from(TABLE).select("*");
    if (error) throw error;
    return data || [];
  }
  function compareRows(excelRows, dbRows) {
    const dbMap = new Map();
    dbRows.forEach(row => {
      const key = norm(row.reference_magasin);
      if (!key) throw new Error("La base contient au moins un pinceau sans référence magasin. Corrige-le avant la synchronisation.");
      if (dbMap.has(key)) throw new Error(`La base contient plusieurs pinceaux avec la référence « ${row.reference_magasin} ». Corrige ce doublon avant de continuer.`);
      dbMap.set(key, row);
    });
    let added = 0, updated = 0, same = 0;
    const excelMap = new Map(excelRows.map(row => [norm(row.reference_magasin), row]));
    excelRows.forEach(row => {
      const old = dbMap.get(norm(row.reference_magasin));
      if (!old) {
        added++;
        return;
      }
      const changed = FIELDS.some(field => {
        if (field === "fibres_naturelles" || field === "fibres_synthetiques") {
          return Boolean(old[field]) !== Boolean(row[field]);
        }
        return String(old[field] ?? "").trim() !== String(row[field] ?? "").trim();
      });
      if (changed) updated++;
      else same++;
    });
    const deleted = dbRows.filter(row => !excelMap.has(norm(row.reference_magasin))).length;
    return { added, updated, deleted, same };
  }
  function showPreview(counts, fileName) {
    $("syncFileName").textContent = `Fichier : ${fileName} · ${pendingRows.length} ligne(s) valide(s)`;
    $("syncAddCount").textContent = counts.added;
    $("syncUpdateCount").textContent = counts.updated;
    $("syncDeleteCount").textContent = counts.deleted;
    $("syncSameCount").textContent = counts.same;
    $("syncWarnings").textContent = counts.deleted
      ? `Attention : ${counts.deleted} pinceau(x) seront supprimés parce qu'ils ne figurent pas dans ce fichier.`
      : "Aucune suppression n'est prévue.";
    $("syncPreview").classList.remove("hidden");
    $("syncPreview").scrollIntoView({ behavior: "smooth", block: "start" });
    $("confirmSyncBtn").disabled = false;
    $("confirmSyncBtn").textContent = "Confirmer la synchronisation";
  }

  $("exportExcelBtn")?.addEventListener("click", async () => {
    try {
      status("Préparation de l'export…");
      const records = await getAllRecords();
      const exportRows = records.map(record => {
        const row = {};
        FIELDS.forEach(field => row[HEADERS[field]] = record[field] ?? "");
        return row;
      });
      const worksheet = XLSX.utils.json_to_sheet(exportRows, { header: FIELDS.map(field => HEADERS[field]) });
      worksheet["!cols"] = FIELDS.map(field => ({ wch: Math.max(15, HEADERS[field].length + 3) }));
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Inventaire");
      XLSX.writeFile(workbook, `inventaire_pinceaux_${new Date().toISOString().slice(0,10)}.xlsx`);
      status(`${records.length} pinceau(x) exporté(s).`);
    } catch (error) {
      status("Export impossible : " + error.message, true);
    }
  });

  $("chooseExcelBtn")?.addEventListener("click", () => $("excelFileInput").click());
  $("excelFileInput")?.addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    pendingRows = null;
    $("syncPreview").classList.add("hidden");
    try {
      status("Lecture et vérification du fichier…");
      const rows = await parseWorkbook(file);
      const dbRows = await getAllRecords();
      const counts = compareRows(rows, dbRows);
      pendingRows = rows;
      pendingFileName = file.name;
      showPreview(counts, file.name);
      status("Fichier vérifié. Consulte le bilan avant de confirmer.");
    } catch (error) {
      status("Import préparatoire impossible : " + error.message, true);
    } finally {
      event.target.value = "";
    }
  });

  $("cancelSyncBtn")?.addEventListener("click", () => {
    pendingRows = null;
    pendingFileName = "";
    $("syncPreview").classList.add("hidden");
    status("Synchronisation annulée.");
  });

  $("confirmSyncBtn")?.addEventListener("click", async () => {
    if (!pendingRows) return;
    const confirmed = window.confirm(
      `Synchroniser la base avec « ${pendingFileName} » ?\n\n` +
      `Le fichier Excel deviendra l'inventaire complet. Les pinceaux absents du fichier seront supprimés.`
    );
    if (!confirmed) return;
    const button = $("confirmSyncBtn");
    button.disabled = true;
    button.textContent = "Synchronisation en cours…";
    try {
      const { data, error } = await client.rpc("synchroniser_inventaire_excel", {
        p_pinceaux: pendingRows
      });
      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : data;
      status(
        `Synchronisation terminée : ${result.ajoutes} ajout(s), ` +
        `${result.mis_a_jour} mise(s) à jour, ${result.supprimes} suppression(s).`
      );
      pendingRows = null;
      $("syncPreview").classList.add("hidden");
      window.alert("Synchronisation terminée. La page va se recharger.");
      window.location.reload();
    } catch (error) {
      status("Synchronisation impossible : " + error.message, true);
      button.disabled = false;
      button.textContent = "Réessayer la synchronisation";
    }
  });
})();
