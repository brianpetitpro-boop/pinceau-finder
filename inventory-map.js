/* Inventaire visuel en lecture seule. Dépend des fonctions/authentification déjà fournies par app.js. */
(() => {
  "use strict";
  const mount = document.getElementById("inventoryVisual");
  if (!mount) return;

  const COLUMNS = Array.from({length:16}, (_,i)=>String(i+1).padStart(2,"0"));
  const normalize = value => String(value ?? "").trim().toLocaleLowerCase("fr");
  const sortText = (a,b) => String(a ?? "").localeCompare(String(b ?? ""), "fr", {numeric:true,sensitivity:"base"});
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  }[c]));
  const typeClass = value => {
    const v=normalize(value);
    if(v.includes("aquarelle")) return "typologie-aquarelle";
    if(v.includes("huile")) return "typologie-huile";
    if(v.includes("scolaire")) return "typologie-scolaire";
    if(v.includes("multi")) return "typologie-multi";
    return "";
  };
  // La famille est définie par les quatre champs demandés, sans fusion entre familles distinctes.
  const familyKey = r => [r.marque,r.typologie,r.forme_pointe,r.famille].map(normalize).join("\u001f");
  let records=[], zoom=1, viewport, world, zoomLabel;

  function groupRows(rows) {
    const byLine=new Map();
    rows.forEach(r=>{
      const line=String(r.ligne ?? "").trim() || "—";
      if(!byLine.has(line)) byLine.set(line,[]);
      byLine.get(line).push(r);
    });
    return [...byLine.entries()].sort((a,b)=>sortText(a[0],b[0])).map(([line,lineRows])=>{
      const families=new Map();
      lineRows.forEach(r=>{
        const key=familyKey(r);
        if(!families.has(key)) families.set(key,[]);
        families.get(key).push(r);
      });
      const familyHtml=[...families.values()].map(group=>{
        group.sort((a,b)=>sortText(a.taille,b.taille)||sortText(a.reference_magasin,b.reference_magasin));
        return `<div class="iv-family ${typeClass(group[0].typologie)}">${group.map(r=>
          `<div class="iv-brush"><span class="iv-size">${escapeHtml(r.taille || "—")}</span><span class="iv-ref">${escapeHtml(r.reference_magasin || "—")}</span></div>`
        ).join("")}</div>`;
      }).join("");
      return `<section class="iv-line"><div class="iv-line-head">LIGNE ${escapeHtml(line)}</div>${familyHtml}</section>`;
    }).join("") || '<div class="iv-empty">Aucun pinceau</div>';
  }

  function applyZoom(next, anchor) {
    const previous=zoom;
    zoom=Math.max(.15,Math.min(3.5,next));
    if(Math.abs(zoom-previous)<.001) return;
    renderWorld();
    if(anchor && viewport){
      viewport.scrollLeft=anchor.x*(zoom/previous)-anchor.clientX;
      viewport.scrollTop=anchor.y*(zoom/previous)-anchor.clientY;
    }
  }

  function renderWorld() {
    const mainRecords=records.filter(r=>COLUMNS.includes(String(r.colonne ?? "").trim().padStart(2,"0")));
    world.innerHTML=COLUMNS.map(col=>{
      const rows=mainRecords.filter(r=>String(r.colonne ?? "").trim().padStart(2,"0")===col);
      return `<section class="iv-column"><div class="iv-column-head">${col}</div>${groupRows(rows)}</section>`;
    }).join("");
    const extra=records.filter(r=>!COLUMNS.includes(String(r.colonne ?? "").trim().padStart(2,"0")));
    const extraMount=document.getElementById("ivExtra");
    if(extraMount){
      const names=[...new Set(extra.map(r=>String(r.colonne ?? "").trim() || "Sans colonne"))].sort(sortText);
      extraMount.innerHTML=names.length
        ? `<h3>Autres emplacements</h3><div class="iv-extra-grid">${names.map(name=>{
            const rows=extra.filter(r=>(String(r.colonne ?? "").trim() || "Sans colonne")===name);
            return `<section class="iv-column"><div class="iv-column-head">${escapeHtml(name)}</div>${groupRows(rows)}</section>`;
          }).join("")}</div>` : "";
    }
    world.style.transform=`scale(${zoom})`;
    world.style.marginBottom=`${Math.max(0,(zoom-1)*world.offsetHeight)}px`;
    world.style.marginRight=`${Math.max(0,(zoom-1)*1600)}px`;
    zoomLabel.textContent=`${Math.round(zoom*100)} %`;
  }

  function initControls() {
    mount.innerHTML=`<div class="iv-controls">
      <button type="button" class="secondary" id="ivZoomOut" aria-label="Dézoomer">−</button>
      <span class="iv-zoom-value" id="ivZoomValue">100 %</span>
      <button type="button" class="secondary" id="ivZoomIn" aria-label="Zoomer">+</button>
      <button type="button" class="secondary" id="ivFit">Afficher les 16 colonnes</button>
    </div>
    <div class="iv-viewport" id="ivViewport"><div class="iv-world" id="ivWorld"></div></div>
    <div class="iv-extra" id="ivExtra"></div>
    <p class="iv-status" id="ivStatus"></p>`;
    viewport=document.getElementById("ivViewport");
    world=document.getElementById("ivWorld");
    zoomLabel=document.getElementById("ivZoomValue");
    document.getElementById("ivZoomOut").addEventListener("click",()=>applyZoom(zoom/1.2));
    document.getElementById("ivZoomIn").addEventListener("click",()=>applyZoom(zoom*1.2));
    document.getElementById("ivFit").addEventListener("click",()=>{
      const fit=Math.min(1,(viewport.clientWidth-24)/1600);
      applyZoom(fit);
      viewport.scrollTo({left:0,top:0,behavior:"smooth"});
    });
    viewport.addEventListener("wheel",e=>{
      if(!e.ctrlKey && Math.abs(e.deltaY)<Math.abs(e.deltaX)) return;
      e.preventDefault();
      const rect=viewport.getBoundingClientRect();
      const anchor={x:viewport.scrollLeft+e.clientX-rect.left,y:viewport.scrollTop+e.clientY-rect.top,clientX:e.clientX-rect.left,clientY:e.clientY-rect.top};
      applyZoom(zoom*(e.deltaY<0?1.12:1/1.12),anchor);
    },{passive:false});
    let pinchDistance=0,pinchZoom=1;
    viewport.addEventListener("touchstart",e=>{
      if(e.touches.length===2){
        pinchDistance=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
        pinchZoom=zoom;
      }
    },{passive:true});
    viewport.addEventListener("touchmove",e=>{
      if(e.touches.length===2 && pinchDistance){
        e.preventDefault();
        const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
        applyZoom(pinchZoom*d/pinchDistance);
      }
    },{passive:false});
    viewport.addEventListener("touchend",e=>{if(e.touches.length<2) pinchDistance=0;},{passive:true});
  }

  async function start() {
    try {
      if(typeof window.loadUserPinceaux!=="function") throw new Error("Le chargement existant des pinceaux n’est pas disponible.");
      records=await window.loadUserPinceaux();
      initControls();
      renderWorld();
      const extraCount=records.filter(r=>!COLUMNS.includes(String(r.colonne ?? "").trim().padStart(2,"0"))).length;
      document.getElementById("ivStatus").textContent=
        `${records.length} pinceau(x) · 16 colonnes affichées simultanément${extraCount?` · ${extraCount} fiche(s) dans les autres emplacements ci-dessous`:""}`;
      document.getElementById("ivFit").click();
    } catch(error) {
      mount.innerHTML=`<p class="small" role="alert">Chargement de l’inventaire impossible : ${escapeHtml(error.message)}</p>`;
    }
  }

  const app=document.getElementById("appContent");
  if(app && !app.classList.contains("hidden")) start();
  else {
    const observer=new MutationObserver(()=>{
      if(app && !app.classList.contains("hidden")) {
        observer.disconnect();
        start();
      }
    });
    observer.observe(app,{attributes:true,attributeFilter:["class"]});
  }
})();
