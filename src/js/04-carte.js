/* ==========================================================================
   10. CARTE (MapLibre GL)
   Fond : OpenFreeMap Positron par défaut, orthophoto IGN en bascule.
   Hors connexion, le fond se replie sur un aplat neutre : les contours
   communaux, embarqués dans le fichier, restent affichés.
   ========================================================================== */
let LMAP = null, GEO = null, CENTRES = null, CARTE_PRETE = false, SURVOL = null;
const RAYON_MAX = 30;            /* px, rayon du plus grand cercle (taille fixe à l'écran) */
const STYLE_POSITRON = 'https://tiles.openfreemap.org/styles/positron';
const STYLE_VIDE = {version:8, sources:{}, layers:[
  {id:'aplat', type:'background', paint:{'background-color':'#F2F0EB'}}]};
const TUILES_IGN = 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0'
  + '&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg'
  + '&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';
const CLE_INSEE = ['code_insee','INSEE_COM','insee_com','codgeo','CODGEO','code','insee','id','com','COM'];
const PALETTE_CARTE = ['#EDF2F0','#C9DBD8','#8FBAC4','#4E8E9C','#2A6F7F'];

/* Les indicateurs calculés sont rangés dans la thématique du classeur dont ils relèvent */
const THEME_DERIVES = {
  D_TVAM:'1. Population & démographie', D_DENSP:'1. Population & démographie',
  D_TXRS:'2. Logement & habitat', D_TXVAC:'2. Logement & habitat', D_DENSL:'2. Logement & habitat',
  D_DENSL2:'2. Logement & habitat', D_REAL:'2. Logement & habitat', D_AUT1K:'2. Logement & habitat',
  D_LITSM:'8. Tourisme & attractivité', D_LITSN:'8. Tourisme & attractivité', D_LITS:'8. Tourisme & attractivité',
  D_PRESS:'8. Tourisme & attractivité', D_POINTE:'8. Tourisme & attractivité', D_DENSLIT:'8. Tourisme & attractivité',
  D_SUP:'11. Foncier, urbanisme & artificialisation'
};
const themeCarte = k => k.startsWith('D_') ? (THEME_DERIVES[k] || 'Indicateurs calculés') : themeDe(k) || 'Autres';
const libTheme = t => t.replace(/^\d+\.\s*/, '');
const rangTheme = t => { const n = parseInt(t, 10); return isNaN(n) ? 999 : n };
const INDIC_CARTE = () => [...Object.keys(DERIVES), ...Object.keys(DATA.series)];

/* Années où l'indicateur a au moins une valeur communale (mémorisées) */
const ANNEES_CARTE = new Map();
function anneesCarte(k){
  if(!ANNEES_CARTE.has(k)) ANNEES_CARTE.set(k, range(AN_MIN, AN_MAX).filter(a=>vals(k,a).length));
  return ANNEES_CARTE.get(k);
}
/* Année affichée : celle du curseur si l'indicateur y est renseigné, sinon le dernier millésime
   antérieur, à défaut le premier millésime postérieur. Aucune valeur n'est reportée d'une année sur l'autre. */
function anCarte(k, an){
  const ans = anneesCarte(k);
  if(!ans.length || ans.includes(an)) return an;
  const avant = ans.filter(a=>a<an);
  return avant.length ? avant[avant.length-1] : ans[0];
}
function periodeCarte(k){
  const ans = anneesCarte(k);
  return !ans.length ? 'aucune année' : ans.length===1 ? String(ans[0]) : `${ans[0]}–${ans[ans.length-1]}`;
}

/* Remplit la liste des indicateurs d'une thématique, en deux groupes selon le mode de représentation.
   Garde l'indicateur demandé s'il appartient à la thématique, sinon prend le premier. */
function remplitIndicateurs(theme, garde){
  const sel = document.getElementById('map-ind');
  const ks = INDIC_CARTE().filter(k=>themeCarte(k)===theme);
  const opt = k=>`<option value="${k}">${libDe(k)} · ${periodeCarte(k)}</option>`;
  const stocks = ks.filter(estStock), taux = ks.filter(k=>!estStock(k));
  sel.innerHTML =
    (stocks.length ? `<optgroup label="Effectifs : cercles proportionnels">${stocks.map(opt).join('')}</optgroup>` : '') +
    (taux.length ? `<optgroup label="Taux, ratios, moyennes : aplats de couleur">${taux.map(opt).join('')}</optgroup>` : '');
  const ordre = [...stocks, ...taux];
  sel.value = ordre.includes(garde) ? garde : ordre[0];
}

function initCarte(){
  const sel = document.getElementById('map-ind'), selT = document.getElementById('map-theme');
  if(sel.options.length){ if(!GEO && typeof GEO_NCPA!=='undefined') fondEmbarque(); return }
  const themes = [...new Set(INDIC_CARTE().map(themeCarte))].sort((a,b)=>rangTheme(a)-rangTheme(b)||a.localeCompare(b,'fr'));
  const nb = t => INDIC_CARTE().filter(k=>themeCarte(k)===t).length;
  selT.innerHTML = themes.map(t=>`<option value="${t}">${libTheme(t)} (${nb(t)})</option>`).join('');
  selT.value = themeCarte('D_TXRS');
  remplitIndicateurs(selT.value, 'D_TXRS');
  selT.onchange = ()=>{ remplitIndicateurs(selT.value); dessineCarte() };
  const drop = document.getElementById('map-drop');
  ['dragenter','dragover'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault(); drop.classList.add('over')}));
  ['dragleave','drop'].forEach(ev=>drop.addEventListener(ev,e=>{e.preventDefault(); drop.classList.remove('over')}));
  drop.addEventListener('drop', e=>{ if(e.dataTransfer.files[0]) lireGeo(e.dataTransfer.files[0]) });
  document.getElementById('map-file').addEventListener('change', e=>{ if(e.target.files[0]) lireGeo(e.target.files[0]) });
  document.getElementById('map-reset').onclick = ()=>{
    document.getElementById('map-drop').style.display = 'block';
    document.getElementById('map').style.display = 'none';
  };
  sel.onchange = dessineCarte;
  document.getElementById('map-fond').onchange = basculeFond;
  if(typeof GEO_NCPA !== 'undefined') fondEmbarque();
}

function fondEmbarque(){ chargeGeo(GEO_NCPA) }

function chargeGeo(j){
  GEO = JSON.parse(JSON.stringify(j));          /* copie : les propriétés de style sont réécrites */
  CENTRES = {type:'FeatureCollection', features:GEO.features.map(f=>{
    const c = cleGeo(f.properties||{}), pt = f.geometry && centreDe(f.geometry);
    return pt && {type:'Feature', geometry:{type:'Point', coordinates:pt}, properties:{_code:c||''}};
  }).filter(Boolean)};
  document.getElementById('map-drop').style.display = 'none';
  document.getElementById('map').style.display = 'block';
  if(CARTE_PRETE){ LMAP.getSource('communes').setData(GEO); LMAP.getSource('centres').setData(CENTRES); cadre(); dessineCarte() }
  else montreCarte();
}

function lireGeo(f){
  const r = new FileReader();
  r.onload = ev=>{
    try{
      const j = JSON.parse(ev.target.result);
      chargeGeo(j.type==='FeatureCollection' ? j : {type:'FeatureCollection', features:[j]});
    }catch(err){
      document.getElementById('map-drop').innerHTML =
        `<b style="color:var(--rouge)">Fichier illisible.</b><br>Attendu : un GeoJSON valide en WGS84. Détail : ${err.message}`;
    }
  };
  r.readAsText(f);
}

/* centre de gravité de l'anneau extérieur le plus étendu : place le cercle d'une commune
   sur sa partie principale, même quand elle compte des îlots */
function centreDe(geom){
  const polys = geom.type==='Polygon' ? [geom.coordinates] : geom.type==='MultiPolygon' ? geom.coordinates : [];
  let best=null, aire=0;
  polys.forEach(p=>{
    const r = p[0]; let a=0, cx=0, cy=0;
    for(let i=0, j=r.length-1; i<r.length; j=i++){
      const f = r[j][0]*r[i][1] - r[i][0]*r[j][1];
      a += f; cx += (r[j][0]+r[i][0])*f; cy += (r[j][1]+r[i][1])*f;
    }
    if(Math.abs(a) > aire){ aire = Math.abs(a); best = [cx/(3*a), cy/(3*a)] }
  });
  return best;
}

function cleGeo(props){
  for(const k of CLE_INSEE) if(props[k]!=null) return String(props[k]).trim();
  for(const k in props){ const v=String(props[k]).trim(); if(/^\d{5}$/.test(v)&&DATA.communes[v]) return v }
  return null;
}

function montreCarte(){
  if(LMAP){ LMAP.resize(); if(CARTE_PRETE) dessineCarte(); return }
  LMAP = new maplibregl.Map({
    container:'map', style:STYLE_POSITRON, center:[-0.08,49.24], zoom:10.2,
    attributionControl:{compact:true}, cooperativeGestures:false
  });
  LMAP.addControl(new maplibregl.NavigationControl({showCompass:false}), 'top-left');

  let repli = false;
  const passerEnRepli = ()=>{
    if(CARTE_PRETE || repli) return;
    repli = true;
    LMAP.setStyle(STYLE_VIDE);
    const attente = setInterval(()=>{ if(LMAP.isStyleLoaded()){ clearInterval(attente); ajouteCouches(true) } }, 100);
  };
  LMAP.on('load', ()=>{ if(!repli) ajouteCouches(false) });
  LMAP.on('error', e=>{
    const u = String((e.error && (e.error.url || e.error.message)) || '');
    if(!CARTE_PRETE && u.includes('styles/positron')) passerEnRepli();
  });
  setTimeout(passerEnRepli, 8000);     /* réseau bloqué ou très lent */
}

function ajouteCouches(horsLigne){
  if(CARTE_PRETE) return;
  /* les couches thématiques s'insèrent sous les libellés du fond, qui restent lisibles */
  const sym = (LMAP.getStyle().layers || []).find(l=>l.type==='symbol');
  const avant = sym ? sym.id : undefined;

  LMAP.addSource('ign', {type:'raster', tiles:[TUILES_IGN], tileSize:256, maxzoom:19,
                         attribution:'© IGN – Géoplateforme'});
  LMAP.addLayer({id:'ign', type:'raster', source:'ign', layout:{visibility:'none'}}, avant);

  LMAP.addSource('communes', {type:'geojson', data:GEO});
  LMAP.addLayer({id:'communes-aplat', type:'fill', source:'communes',
    paint:{'fill-color':['coalesce',['get','_fill'],'#F2F0EB'], 'fill-opacity':0.78}}, avant);
  LMAP.addLayer({id:'communes-trait', type:'line', source:'communes',
    paint:{'line-color':'#FFFFFF','line-width':1.2}}, avant);
  LMAP.addLayer({id:'communes-survol', type:'line', source:'communes',
    filter:['==',['get','_code'],''], paint:{'line-color':C.rouge,'line-width':3}}, avant);
  /* cercles proportionnels : au-dessus des libellés du fond pour rester lisibles ;
     les plus petits sont dessinés en dernier pour ne pas être masqués */
  LMAP.addSource('centres', {type:'geojson', data:CENTRES});
  LMAP.addLayer({id:'cercles', type:'circle', source:'centres',
    filter:['>',['coalesce',['get','_r'],0],0],
    layout:{'circle-sort-key':['-',0,['coalesce',['get','_r'],0]], visibility:'none'},
    paint:{'circle-radius':['get','_r'], 'circle-color':C.rouge, 'circle-opacity':0.72,
           'circle-stroke-color':'#FFFFFF', 'circle-stroke-width':1.2}});

  const communeSous = e => {
    /* un cercle peut déborder sur la commune voisine : il a la priorité au survol */
    const sousCercle = LMAP.getLayoutProperty('cercles','visibility')==='visible'
      && LMAP.queryRenderedFeatures(e.point, {layers:['cercles']})[0];
    const p = sousCercle
      ? (GEO.features.find(f=>f.properties._code===sousCercle.properties._code)||e.features[0]).properties
      : e.features[0].properties;
    return {code:p._code, tip:p._tip || '<b>Commune non rattachée</b>'};
  };
  LMAP.on('mousemove', 'communes-aplat', e=>{
    if(TIP_FIGE) return;
    const p = communeSous(e);
    LMAP.getCanvas().style.cursor = 'pointer';
    if(SURVOL !== p.code){ SURVOL = p.code; LMAP.setFilter('communes-survol', ['==',['get','_code'],p.code||'']) }
    tipOn(e.originalEvent, p.tip);
  });
  /* toucher ou clic : la valeur reste affichée, sans survol */
  LMAP.on('click', 'communes-aplat', e=>{
    const p = communeSous(e);
    LMAP.setFilter('communes-survol', ['==',['get','_code'],p.code||'']); SURVOL = p.code;
    figeTip(e.originalEvent, p.tip);
  });
  LMAP.on('movestart', ()=>{ if(TIP_FIGE) libereTip() });
  LMAP.on('mouseleave', 'communes-aplat', ()=>{
    LMAP.getCanvas().style.cursor = ''; SURVOL = null;
    LMAP.setFilter('communes-survol', ['==',['get','_code'],'']); tipOff();
  });

  CARTE_PRETE = true;
  if(horsLigne){
    const o = document.getElementById('map-fond');
    o.title = 'Fond Positron indisponible (hors connexion) : aplat neutre affiché';
  }
  cadre();
  dessineCarte();
}

function cadre(){
  let w=180, s=90, e=-180, n=-90;
  const parcours = c => { if(typeof c[0]==='number'){ w=Math.min(w,c[0]); e=Math.max(e,c[0]); s=Math.min(s,c[1]); n=Math.max(n,c[1]) } else c.forEach(parcours) };
  GEO.features.forEach(f=>f.geometry && parcours(f.geometry.coordinates));
  if(w<e) LMAP.fitBounds([[w,s],[e,n]], {padding:24, duration:0});
}

function basculeFond(){
  if(!CARTE_PRETE) return;
  const ortho = document.getElementById('map-fond').value === 'sat';
  LMAP.setLayoutProperty('ign', 'visibility', ortho ? 'visible' : 'none');
  LMAP.setPaintProperty('communes-aplat', 'fill-opacity', ortho ? 0.55 : 0.78);
}

function dessineCarte(){
  if(!GEO || !CARTE_PRETE) return;
  libereTip();
  const k = document.getElementById('map-ind').value, an = anCarte(k, CTX.annee);
  const stock = estStock(k);
  const t = vals(k,an).map(o=>o.v).sort((a,b)=>a-b);
  /* année demandée sans donnée pour cet indicateur : on le dit, et on montre le millésime retenu */
  const avis = an!==CTX.annee
    ? `<span class="map-avis">Pas de donnée en ${CTX.annee} pour cet indicateur : carte de <b>${an}</b>, ${an<CTX.annee?'dernier millésime disponible':'premier millésime disponible'} (${periodeCarte(k)}).</span>`
    : '';
  const vmax = t.length ? t[t.length-1] : 0;
  /* rayon plancher de 2 px : une petite valeur reste visible sans fausser la lecture des grandes */
  const rayon = v => v==null || v<=0 || !vmax ? 0 : Math.max(2, RAYON_MAX*Math.sqrt(v/vmax));
  const q = p => t[Math.min(t.length-1, Math.floor(p*(t.length-1)))];
  const seuils = [q(.2),q(.4),q(.6),q(.8)];
  const coul = v => v==null ? null : PALETTE_CARTE[seuils.filter(s=>v>s).length];

  let trouve = 0;
  GEO.features.forEach(f=>{
    const p = f.properties || (f.properties = {});
    const c = cleGeo(p), connue = c && DATA.communes[c];
    const i = connue ? gInfo(k,c,an) : null;
    if(connue) trouve++;
    p._code = c || '';
    p._fill = !stock && i?.v!=null ? coul(i.v) : null;
    p._v = i?.v ?? null;
    p._tip = connue
      ? `<b>${NOM(c)}</b><br>${libDe(k)}<br><span style="font-size:15px;font-weight:600">${i?fmtU(i.v,uniteDe(k)):'–'}</span><br>${metaTexte(i)}`
      : '<b>Commune non rattachée</b>';
  });
  LMAP.getSource('communes').setData(GEO);
  if(CENTRES){
    const parCode = Object.fromEntries(GEO.features.map(f=>[f.properties._code, f.properties._v]));
    CENTRES.features.forEach(f=>{ f.properties._r = stock ? rayon(parCode[f.properties._code]) : 0 });
    LMAP.getSource('centres').setData(CENTRES);
    LMAP.setLayoutProperty('cercles', 'visibility', stock ? 'visible' : 'none');
  }

  if(!t.length){
    document.getElementById('map-legend').innerHTML='<span>Aucune donnée pour cette année. Les communes sont affichées en couleur neutre.</span>';
    tipOff();
    return;
  }

  const rattache = `<span style="margin-left:auto;color:${trouve<38?C.rouge:C.ardoise}">${trouve} / 38 communes rattachées</span>`;
  if(stock){ document.getElementById('map-legend').innerHTML = avis + legendeCercles(vmax, uniteDe(k)) + rattache; return }

  document.getElementById('map-legend').innerHTML = avis +
    '<span><b>Valeur relative</b> · aplats par quintiles</span>' +
    PALETTE_CARTE.map((c,i)=>`<span><i style="background:${c}"></i>${
      i===0?'≤ '+fmt(seuils[0]) : (i===4?'> '+fmt(seuils[3]) : '> '+fmt(seuils[i-1])+' à '+fmt(seuils[i]))}</span>`).join('') +
    '<span><i style="background:#F2F0EB"></i>Donnée absente</span>' + rattache;
}

/* légende des cercles emboîtés : trois valeurs arrondies, surface proportionnelle à la valeur */
function legendeCercles(vmax, u){
  const arrondi = v => { const p = Math.pow(10, Math.floor(Math.log10(v))); return Math.max(p, Math.floor(v/p)*p) };
  const v1 = arrondi(vmax), refs = [...new Set([v1, arrondi(v1/4), arrondi(v1/20)])].filter(v=>v>0);
  const R = v => RAYON_MAX*Math.sqrt(v/vmax), H = 2*R(v1)+4, W = 2*R(v1)+110;
  const cx = R(v1)+2, bas = H-2;
  const cercles = refs.map(v=>{
    const r = R(v), yh = bas-2*r;
    return `<circle cx="${cx}" cy="${bas-r}" r="${r}" fill="none" stroke="${C.rouge}" stroke-width="1.2"/>`+
      `<line x1="${cx}" x2="${2*cx+8}" y1="${yh}" y2="${yh}" stroke="${C.ardoise}" stroke-width=".6" stroke-dasharray="2 2"/>`+
      `<text x="${2*cx+12}" y="${yh+4}" font-size="11.5" fill="${C.encre}">${fmtU(v,u)}</text>`;
  }).join('');
  return `<span style="align-self:center"><b>Effectif</b> · la surface du cercle est proportionnelle à la valeur${u?' ('+u+')':''}</span>`+
    `<svg width="${W}" height="${H}" style="overflow:visible;flex:none">${cercles}</svg>`;
}
