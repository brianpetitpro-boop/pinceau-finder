/* APPLICATION PINCEAU FINDER
   Ce fichier regroupe la connexion, les fonctions communes et le code propre
   aux pages Recherche, Recherche+, Ajouter et Inventaire. */

"use strict";

/* ---------- Connexion et fonctions communes ---------- */
const supabaseClient = window.supabase.createClient(
  window.PINCEAU_SUPABASE_URL,
  window.PINCEAU_SUPABASE_ANON_KEY
);
const TABLE = "pinceaux";
const $ = id => document.getElementById(id);

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  }[char]));
}
function normalize(value) {
  return String(value ?? "").trim().toLocaleLowerCase("fr");
}
async function currentUser() {
  const { data, error } = await supabaseClient.auth.getUser();
  if (error) throw error;
  return data.user;
}
async function signOut() {
  await supabaseClient.auth.signOut();
  location.reload();
}
async function loadUserPinceaux() {
  const { data, error } = await supabaseClient.from(TABLE).select("*")
    .order("ligne", { ascending: true }).order("colonne", { ascending: true });
  if (error) throw error;
  return data || [];
}
function loginMarkup() {
  return `<section class="card auth-card">
    <h2>Connexion</h2>
    <p class="small">Connecte-toi pour accéder à la base de pinceaux de ton magasin.</p>
    <label for="authEmail">Adresse e-mail</label>
    <input id="authEmail" type="email" autocomplete="username" placeholder="nom@exemple.fr">
    <label for="authPassword">Mot de passe</label>
    <input id="authPassword" type="password" autocomplete="current-password" placeholder="Mot de passe">
    <div class="actions"><button class="primary" id="loginBtn">Se connecter</button></div>
    <p class="small" id="authMessage" role="status"></p>
  </section>`;
}
async function setupAuth(onConnected) {
  const { data, error } = await supabaseClient.auth.getUser();
  const user = error ? null : data.user;
 if (user) {
  $("appContent")?.classList.remove("hidden");
  $("headerActions")?.classList.remove("hidden");

  // Active le bouton de déconnexion
  $("logoutBtn").onclick = signOut;

  await onConnected(user);
  return;
}
  const login = $("loginArea");
  if (login) {
    login.innerHTML = loginMarkup();
    $("loginBtn").onclick = async () => {
      $("authMessage").textContent = "Connexion en cours…";
      const { error: signInError } = await supabaseClient.auth.signInWithPassword({
        email: $("authEmail").value.trim(),
        password: $("authPassword").value
      });
      if (signInError) $("authMessage").textContent = signInError.message;
      else location.reload();
    };
  }
}

/* ---------- Présentation commune des fiches ---------- */
function typologieClass(typologie) {
  const value = normalize(typologie);
  if (value.includes("aquarelle")) return "typologie-aquarelle";
  if (value.includes("huile")) return "typologie-huile";
  if (value.includes("scolaire")) return "typologie-scolaire";
  if (value.includes("multi")) return "typologie-multi";
  return "";
}
function brushCard(record) {
  const fibres = record.fibres_naturelles ? "Naturelles"
    : record.fibres_synthetiques ? "Synthétiques" : "Non renseignées";
  return `<article class="result ${typologieClass(record.typologie)}">
    <div class="itemtop">
      <strong>${esc(record.marque || "Marque non renseignée")} · ${esc(record.famille || "Famille non renseignée")}</strong>
      <span class="pill">${esc(record.typologie || "—")}</span>
    </div>
    <div class="loc">
      <div><span class="small">COLONNE</span><strong>${esc(record.colonne || "—")}</strong></div>
      <div><span class="small">LIGNE</span><strong>${esc(record.ligne || "—")}</strong></div>
    </div>
    <div class="itemmeta">
      Taille : ${esc(record.taille || "Non renseignée")}<br>
      Forme de pointe : ${esc(record.forme_pointe || "Non renseignée")}<br>
      Fibres : ${esc(fibres)}<br>
      Code-barres : ${esc(record.code_barres || "—")}<br>
      Référence magasin : ${esc(record.reference_magasin || "—")}
    </div>
    ${record.commentaire ? `<div class="itemmeta"><strong>Commentaire :</strong> ${esc(record.commentaire)}</div>` : ""}
    <div class="actions">
      <a class="btn secondary" href="ajouter.html?id=${encodeURIComponent(record.id)}">Modifier</a>
      <button class="danger" data-delete="${esc(record.id)}">Supprimer</button>
    </div>
  </article>`;
}
function showResults(containerId, rows) {
  const container = $(containerId);
  if (!container) return;
  container.innerHTML = rows.length
    ? rows.map(brushCard).join("")
    : '<p class="small">Aucun pinceau ne correspond aux critères renseignés.</p>';
  container.querySelectorAll("[data-delete]").forEach(button => {
    button.addEventListener("click", () => deleteRecord(button.dataset.delete));
  });
}
async function deleteRecord(id) {
  if (!confirm("Supprimer définitivement cette fiche ?")) return;
  const { error } = await supabaseClient.from(TABLE).delete().eq("id", id);
  if (error) alert("Suppression impossible : " + error.message);
  else location.reload();
}

/* ---------- Recherche rapide : référence ou code-barres seulement ---------- */
async function initQuickSearch() {
  const records = await loadUserPinceaux();
  const run = () => {
    const query = normalize($("query").value);
    if (!query) { $("searchResults").innerHTML = ""; return; }
    const matches = records.filter(record =>
      [record.reference_magasin, record.code_barres].some(value => normalize(value) === query)
    );
    showResults("searchResults", matches);
  };
  $("searchBtn").onclick = run;
  $("query").addEventListener("keydown", event => {
    if (event.key === "Enter") run();
  });
  initScanner("scanBtn", value => { $("query").value = value; run(); });
}

/* ---------- Recherche+ : critères combinés, champs vides ignorés ---------- */
async function initAdvancedSearch() {
  const records = await loadUserPinceaux();
  const fields = [
    ["colonne", "adv_colonne"], ["ligne", "adv_ligne"],
    ["marque", "adv_marque"], ["famille", "adv_famille"],
    ["typologie", "adv_typologie"], ["forme_pointe", "adv_forme_pointe"],
    ["taille", "adv_taille"], ["code_barres", "adv_code_barres"],
    ["reference_magasin", "adv_reference_magasin"]
  ];
  $("advancedSearchBtn").onclick = () => {
    const criteria = fields.map(([field, id]) => [field, $(id).value.trim()])
      .filter(([, value]) => value !== "");
    const fibre = $("adv_fibres").value;
    const comment = normalize($("adv_commentaire").value);
    if (!criteria.length && !fibre && !comment) {
      $("searchResults").innerHTML = '<p class="small">Renseigne au moins un critère avant de lancer la recherche.</p>';
      return;
    }
    const matches = records.filter(record => {
      const fieldMatch = criteria.every(([field, value]) => normalize(record[field]) === normalize(value));
      const fibreMatch = !fibre ||
        (fibre === "naturelles" && record.fibres_naturelles === true) ||
        (fibre === "synthetiques" && record.fibres_synthetiques === true);
      const commentMatch = !comment || normalize(record.commentaire).includes(comment);
      return fieldMatch && fibreMatch && commentMatch;
    });
    showResults("searchResults", matches);
  };
  $("resetAdvancedBtn").onclick = () => {
    fields.forEach(([, id]) => { $(id).value = ""; });
    $("adv_fibres").value = "";
    $("adv_commentaire").value = "";
    $("searchResults").innerHTML = "";
  };
   initScanner("advScanBtn", value => {
  $("adv_code_barres").value = value;
  $("advancedSearchBtn").click();
});
}

/* ---------- Inventaire et tri des tailles ---------- */
function sizeForSort(value) {
  const text = String(value || "").trim().replace(",", ".");
  if (!text) return Number.POSITIVE_INFINITY;
  const fraction = text.match(/^(\d+(?:\.\d+)?)\s*\/\s*0$/);
  if (fraction) return -Number(fraction[1]);
  const number = Number(text);
  return Number.isFinite(number) ? number : Number.POSITIVE_INFINITY;
}
function compareBrushes(a, b) {
  const column = String(a.colonne || "").localeCompare(String(b.colonne || ""), "fr", {numeric:true,sensitivity:"base"});
  if (column) return column;
  const line = String(a.ligne || "").localeCompare(String(b.ligne || ""), "fr", {numeric:true,sensitivity:"base"});
  if (line) return line;
  const sizeDiff = sizeForSort(a.taille) - sizeForSort(b.taille);
  if (sizeDiff) return sizeDiff;
  return String(a.taille || "").localeCompare(String(b.taille || ""), "fr", {numeric:true});
}
async function initInventory() {
  const records = await loadUserPinceaux();
  const render = () => {
    const column = normalize($("filterColonne").value);
    const line = normalize($("filterLigne").value);
    const filtered = records.filter(record =>
      (!column || normalize(record.colonne) === column) &&
      (!line || normalize(record.ligne) === line)
    ).sort(compareBrushes);
    $("resultCount").textContent = `${filtered.length} pinceau(x) affiché(s) sur ${records.length}`;
    $("inventoryResults").innerHTML = filtered.length
      ? filtered.map(brushCard).join("")
      : '<p class="small">Aucun pinceau ne correspond à ces critères.</p>';
    $("inventoryResults").querySelectorAll("[data-delete]").forEach(button =>
      button.addEventListener("click", () => deleteRecord(button.dataset.delete))
    );
  };
  $("filterColonne").addEventListener("input", render);
  $("filterLigne").addEventListener("input", render);
  render();
}

/* ---------- Formulaire d'ajout et de modification ---------- */
function formData() {
  return {
    colonne: $("colonne").value.trim(), ligne: $("ligne").value.trim(),
    taille: $("taille").value.trim(), marque: $("marque").value,
    famille: $("famille").value.trim(), typologie: $("typologie").value,
    forme_pointe: $("forme_pointe").value,
    fibres_naturelles: $("fibres_naturelles").checked,
    fibres_synthetiques: $("fibres_synthetiques").checked,
    code_barres: $("code_barres").value.trim(),
    reference_magasin: $("reference_magasin").value.trim(),
    commentaire: $("commentaire").value.trim()
  };
}
function fillForm(record) {
  ["colonne","ligne","taille","marque","famille","typologie","forme_pointe","code_barres","reference_magasin","commentaire"]
    .forEach(key => { $(key).value = record[key] || ""; });
  $("fibres_naturelles").checked = !!record.fibres_naturelles;
  $("fibres_synthetiques").checked = !!record.fibres_synthetiques;
}
function showSaveSuccess() {
  const message = $("saveMessage");
  message.innerHTML = `<span class="success-check" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3 8.5 6.3 12 13 4.5"/></svg></span><span>Pinceau enregistré avec succès !</span>`;
  message.classList.add("save-success");
  clearTimeout(showSaveSuccess.timer);
  showSaveSuccess.timer = setTimeout(() => {
    message.classList.remove("save-success");
    message.textContent = "";
  }, 1500);
}
async function initAddForm() {
  let editingId = new URLSearchParams(location.search).get("id");
  if (editingId) {
    const { data, error } = await supabaseClient.from(TABLE).select("*").eq("id", editingId).single();
    if (error) throw error;
    fillForm(data);
    $("formTitle").textContent = "Modifier un pinceau";
    $("saveBtn").textContent = "Enregistrer les modifications";
    $("cancelBtn").classList.remove("hidden");
  }
  $("saveBtn").onclick = async () => {
    try {
      const values = formData();
      if (!values.colonne || !values.ligne) {
        alert("Renseigne au minimum la colonne et la ligne."); return;
      }
      if (values.fibres_naturelles && values.fibres_synthetiques) {
        alert("Choisis un seul type de fibres."); return;
      }
      const user = await currentUser();
      if (values.code_barres || values.reference_magasin) {
        const conditions = [
          values.code_barres ? `code_barres.eq.${values.code_barres}` : null,
          values.reference_magasin ? `reference_magasin.eq.${values.reference_magasin}` : null
        ].filter(Boolean).join(",");
        const { data: duplicates, error } = await supabaseClient.from(TABLE).select("id").or(conditions).limit(1);
        if (error) throw error;
        if (duplicates?.some(item => item.id !== editingId) &&
            !confirm("Un pinceau avec ce code-barres ou cette référence existe déjà. Enregistrer quand même ?")) return;
      }
      const request = editingId
        ? supabaseClient.from(TABLE).update(values).eq("id", editingId)
        : supabaseClient.from(TABLE).insert({...values, user_id:user.id});
      const { error } = await request;
      if (error) throw error;
      if (editingId) {
        alert("Fiche modifiée.");
        location.href = "index.html";
      } else {
        // On conserve les caractéristiques, comme dans le formulaire d'origine.
        $("code_barres").value = "";
        $("reference_magasin").value = "";
        $("taille").value = "";
        $("formTitle").textContent = "Pinceau enregistré · suivant";
        $("saveBtn").textContent = "Enregistrer le pinceau suivant";
        $("code_barres").focus();
        showSaveSuccess();
      }
    } catch (error) {
      alert("Enregistrement impossible : " + error.message);
    }
  };
  $("cancelBtn").onclick = () => { location.href = "index.html"; };
  $("clearComment").onclick = () => { $("commentaire").value = ""; $("commentaire").focus(); };
  initScanner("openScanner", value => { $("code_barres").value = value; });
}

/* ---------- Scanner vidéo partagé par Recherche et Ajouter ---------- */
let cameraStream = null;
let scanning = false;
async function initScanner(buttonId, onCodeRead) {
  const button = $(buttonId);
  if (!button) return;
  button.onclick = async () => {
    $("scannerCard").classList.remove("hidden");
    $("scanStatus").textContent = "Demande d’autorisation à Chrome…";
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      $("scanStatus").textContent = "La caméra nécessite une adresse HTTPS et un navigateur compatible.";
      return;
    }
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode:{ideal:"environment"}}, audio:false
      });
      $("video").srcObject = cameraStream;
      await $("video").play();
      if (!("BarcodeDetector" in window)) {
        $("scanStatus").textContent = "Caméra activée, mais lecture automatique non disponible sur ce navigateur.";
        return;
      }
      const detector = new BarcodeDetector({formats:["ean_13","ean_8","upc_a","upc_e","code_128","code_39","itf","codabar"]});
      $("scanStatus").textContent = "Place le code devant l’objectif.";
      scanning = true;
      while (cameraStream && scanning) {
        const video = $("video");
        if (video.readyState >= 2) {
          const codes = await detector.detect(video);
          if (codes.length) {
            const code = codes[0].rawValue;
            onCodeRead(code);
            $("scanStatus").textContent = "Code lu : " + code;
            stopScanner();
            break;
          }
        }
        await new Promise(resolve => setTimeout(resolve, 180));
      }
    } catch (error) {
      $("scanStatus").textContent = "Impossible d’ouvrir la caméra : " + error.message;
      stopScanner(false);
    }
     
  };
  $("closeScanner").onclick = () => stopScanner();
}
function stopScanner(hide = true) {
  scanning = false;
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }
  if ($("video")) $("video").srcObject = null;
  if (hide) $("scannerCard")?.classList.add("hidden");
}

/* ---------- Démarrage : détecte la page et initialise ses fonctions ---------- */
(async function startApplication() {
  try {
    if (!window.PINCEAU_SUPABASE_URL || !window.PINCEAU_SUPABASE_ANON_KEY) {
      $("loginArea").innerHTML = '<section class="card"><strong>Configuration Supabase manquante.</strong></section>';
      return;
    }
    const pageName = document.body.dataset.page;
    await setupAuth(async () => {
      if (pageName === "search") await initQuickSearch();
      if (pageName === "advanced") await initAdvancedSearch();
      if (pageName === "inventory") await initInventory();
      if (pageName === "add") await initAddForm();
    });
  } catch (error) {
    alert("Erreur de chargement : " + error.message);
  }
})();
