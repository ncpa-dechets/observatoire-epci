/* ==========================================================================
   14. CARTE DES EPCI — MapLibre GL, contours Etalab embarqués (GEO_EPCI)
   La carte occupe toute la hauteur disponible ; un panneau latéral porte l'indicateur,
   la recherche, les cadrages, la légende (cliquable) et la fiche de l'EPCI choisi.
   L'outre-mer est montré en encarts, cliquables pour y recentrer la carte.
   Couleur par état d'entité (feature-state) : changer d'indicateur ne recharge pas la géométrie.
   ========================================================================== */
let EMAP = null, EMAP_PRETE = false, ESURVOL = null, ESEL = null;
const CADRES_EPCI = {france:[[-5.3,41.3],[9.7,51.2]], normandie:[[-1.98,48.15],[1.86,50.1]],
                     manche:[[-4.9,47.6],[2.7,51.15]]};
const OUTREMER = [{dep:'971', l:'Guadeloupe'}, {dep:'972', l:'Martinique'}, {dep:'973', l:'Guyane'},
                  {dep:'974', l:'La Réunion'}, {dep:'976', l:'Mayotte'}];
const PALETTE_RESSEMBLANCE = ['#2A6F7F','#4E8E9C','#8FBAC4','#C9DBD8','#EDF2F0'];
const COULEUR_ABSENTE = '#D6D2C9';   // gris franc, distinct de la classe la plus claire
let ECLASSES = null;               // {seuils, couleurs, valeurs:{siren:v}, classe:{siren:i}, id|ressemblance}
let ECLASSES_OFF = new Set();      // classes masquées depuis la légende (5 = donnée absente)

/* --- calculs (sans carte, testables) ------------------------------------------ */
function classesCarte(cle){
  const fr = epMembres('france'), valeurs = {};
  if(cle==='__ressemblance'){
    const params = epParamsDe('france'), poids = epPoids();
    fr.forEach(s=>{ if(s===EP_NCPA) return; const r = epDistance(EP_NCPA, s, params, poids); if(r) valeurs[s] = r.d });
  } else fr.forEach(s=>{ const v = epV(s,cle); if(v!=null) valeurs[s] = v });
  const t = Object.values(valeurs).sort((a,b)=>a-b);
  const k = {valeurs, seuils:[.2,.4,.6,.8].map(q=>quantile(t,q)),
             couleurs: cle==='__ressemblance' ? PALETTE_RESSEMBLANCE : PALETTE_CARTE,
             ressemblance: cle==='__ressemblance', id: cle==='__ressemblance' ? null : cle, classe:{}};
  Object.keys(EP.epci).forEach(s=>{ const v = valeurs[s];
    k.classe[s] = v==null ? (s===EP_NCPA && k.ressemblance ? -1 : 5) : k.seuils.filter(x=>v>x).length });
  return k;
}
function couleurEPCI(s){
  const i = ECLASSES.classe[s];
  if(i===-1) return C.rouge;                 // NCPA, en mode ressemblance
  return i===5 || i==null ? COULEUR_ABSENTE : ECLASSES.couleurs[i];
}
const masqueEPCI = s => ECLASSES_OFF.has(ECLASSES.classe[s]);
function emprise(siren){
  const f = GEO_EPCI?.features.find(x=>x.properties.s===siren); if(!f) return null;
  let w=180, s=90, e=-180, n=-90;
  const parcours = c => { if(typeof c[0]==='number'){ w=Math.min(w,c[0]); e=Math.max(e,c[0]); s=Math.min(s,c[1]); n=Math.max(n,c[1]) } else c.forEach(parcours) };
  parcours(f.geometry.coordinates);
  return [[w,s],[e,n]];
}
const fusionEmprises = l => l.filter(Boolean).reduce((a,b)=>[[Math.min(a[0][0],b[0][0]),Math.min(a[0][1],b[0][1])],
  [Math.max(a[1][0],b[1][0]),Math.max(a[1][1],b[1][1])]]);

/* --- page --------------------------------------------------------------------- */
function pageCarteEPCI(){
  const host = document.getElementById('emap');
  if(!EP || typeof GEO_EPCI==='undefined' || !GEO_EPCI){ host.innerHTML = '<p class="flag" style="margin:16px"><b>Contours des EPCI indisponibles.</b> Lancer fetch_contours_epci.py.</p>'; return }
  if(!ECLASSES) colorerCarteEPCI();
  if(!ESEL) choisirEPCI(EP_NCPA, false);
  if(typeof maplibregl==='undefined'){ host.innerHTML = '<p class="flag" style="margin:16px">Bibliothèque cartographique absente.</p>'; return }
  if(EMAP){ EMAP.resize(); return }
  EMAP = new maplibregl.Map({container:'emap', style:STYLE_POSITRON, bounds:CADRES_EPCI.france,
    fitBoundsOptions:{padding:20}, attributionControl:{compact:true}, dragRotate:false, pitchWithRotate:false,
    touchPitch:false, maxZoom:12, minZoom:3});
  EMAP.touchZoomRotate.disableRotation();
  EMAP.addControl(new maplibregl.NavigationControl({showCompass:false}), 'top-left');
  if(maplibregl.FullscreenControl) EMAP.addControl(new maplibregl.FullscreenControl({container:document.querySelector('.carte-cadre')}), 'top-left');
  let repli = false;
  const passerEnRepli = ()=>{
    if(EMAP_PRETE || repli) return;
    repli = true; EMAP.setStyle(STYLE_VIDE);
    const attente = setInterval(()=>{ if(EMAP.isStyleLoaded()){ clearInterval(attente); couchesEPCI() } }, 100);
  };
  EMAP.on('load', ()=>{ if(!repli) couchesEPCI() });
  EMAP.on('error', e=>{ const u = String((e.error && (e.error.url || e.error.message)) || '');
    if(!EMAP_PRETE && u.includes('styles/positron')) passerEnRepli() });
  setTimeout(passerEnRepli, 8000);
}

function couchesEPCI(){
  if(EMAP_PRETE) return;
  const sym = (EMAP.getStyle().layers || []).find(l=>l.type==='symbol');
  const avant = sym ? sym.id : undefined;
  EMAP.addSource('epci', {type:'geojson', data:GEO_EPCI, promoteId:'s'});
  EMAP.addLayer({id:'epci-aplat', type:'fill', source:'epci',
    paint:{'fill-color':['coalesce',['feature-state','c'],COULEUR_ABSENTE],
           'fill-opacity':['case',['boolean',['feature-state','off'],false],0.12,0.85]}}, avant);
  EMAP.addLayer({id:'epci-trait', type:'line', source:'epci',
    paint:{'line-color':'#FFFFFF','line-width':['interpolate',['linear'],['zoom'],4,0.3,8,1,11,1.6]}}, avant);
  // Limites régionales : trait fin et translucide, simple repère sous les tracés de survol et de sélection
  if(typeof GEO_REGIONS!=='undefined' && GEO_REGIONS){
    EMAP.addSource('regions', {type:'geojson', data:GEO_REGIONS});
    EMAP.addLayer({id:'regions-trait', type:'line', source:'regions', layout:{'line-join':'round'},
      paint:{'line-color':C.encre,'line-opacity':0.45,
             'line-width':['interpolate',['linear'],['zoom'],4,0.6,8,1.1,11,1.5]}}, avant);
  }
  EMAP.addLayer({id:'epci-survol', type:'line', source:'epci', filter:['==',['get','s'],''],
    paint:{'line-color':C.encre,'line-width':1.6}}, avant);
  EMAP.addLayer({id:'epci-sel', type:'line', source:'epci', filter:['==',['get','s'],''],
    paint:{'line-color':C.encre,'line-width':3,'line-dasharray':[2,1]}}, avant);
  EMAP.addLayer({id:'epci-ncpa', type:'line', source:'epci', filter:['==',['get','s'],EP_NCPA],
    paint:{'line-color':C.rouge,'line-width':['interpolate',['linear'],['zoom'],4,1.8,9,3.2]}}, avant);

  EMAP.on('mousemove', 'epci-aplat', e=>{
    const s = e.features[0].properties.s;
    EMAP.getCanvas().style.cursor = 'pointer';
    if(ESURVOL!==s){ ESURVOL = s; EMAP.setFilter('epci-survol', ['==',['get','s'],s]) }
    tipOn(e.originalEvent, tipEPCI(s));
  });
  EMAP.on('mouseleave', 'epci-aplat', ()=>{ EMAP.getCanvas().style.cursor = ''; ESURVOL = null;
    EMAP.setFilter('epci-survol', ['==',['get','s'],'']); tipOff() });
  EMAP.on('click', 'epci-aplat', e=>{ tipOff(); choisirEPCI(e.features[0].properties.s, false) });
  EMAP_PRETE = true;
  appliquerCouleurs();
  if(ESEL) EMAP.setFilter('epci-sel', ['==',['get','s'],ESEL===EP_NCPA?'':ESEL]);
}

function valeurTexte(s){
  const k = ECLASSES, v = k.valeurs[s];
  if(k.ressemblance) return s===EP_NCPA ? 'NCPA (référence)' : v==null ? '—' : `écart ${fmt(v,2)}`;
  return epFmt(k.id, v);
}
function tipEPCI(s){
  const e = EP.epci[s]; if(!e) return '<b>EPCI hors base</b>';
  const k = ECLASSES;
  let ligne = k.ressemblance ? valeurTexte(s)
    : `${EP_RATIO(k.id).c} : <span style="font-size:15px;font-weight:600">${valeurTexte(s)}</span>`;
  if(!k.ressemblance){ const rg = epRang(k.id, s, epMembres('france')); if(rg) ligne += `<br>rang ${fmt(rg.rang,0)} sur ${fmt(rg.n,0)} en France` }
  return `<b>${e.n}</b><br>${e.nat} · dép. ${e.dep} · ${fmt(e.pop,0)} hab.<br>${ligne}`;
}

/* --- coloration, légende, encarts ------------------------------------------------ */
function colorerCarteEPCI(){
  const cle = document.getElementById('tc-ind').value || 'TX_RS';
  ECLASSES = classesCarte(cle);
  ECLASSES_OFF = new Set();
  appliquerCouleurs();
  if(ESEL) ficheEPCI(ESEL);
}
function appliquerCouleurs(){
  if(!ECLASSES) return;
  if(EMAP_PRETE) Object.keys(EP.epci).forEach(s=>EMAP.setFeatureState({source:'epci', id:s},
    {c:couleurEPCI(s), off:masqueEPCI(s)}));
  legendeCarte();
  encartsOutremer();
}
function legendeCarte(){
  const k = ECLASSES, f = v => k.ressemblance ? fmt(v,2) : epFmt(k.id, v);
  const n = [0,0,0,0,0,0]; Object.values(k.classe).forEach(i=>{ if(i>=0) n[i]++ });
  const bornes = k.couleurs.map((c,i)=>i===0 ? `≤ ${f(k.seuils[0])}` : i===4 ? `> ${f(k.seuils[3])}` : `${f(k.seuils[i-1])} à ${f(k.seuils[i])}`);
  const r = k.id ? EP_RATIO(k.id) : null;
  const ligne = (i, coul, txt) => `<button data-classe="${i}" class="${ECLASSES_OFF.has(i)?'off':''}" aria-pressed="${!ECLASSES_OFF.has(i)}">
    <i style="background:${coul}"></i>${txt}<span class="n">${fmt(n[i],0)}</span></button>`;
  document.getElementById('emap-legende').innerHTML =
    `<div class="titre">${k.ressemblance ? 'Écart de profil à NCPA, finances exclues (du plus proche au plus éloigné)' : `${r.l} · ${r.per}`}</div>` +
    k.couleurs.map((c,i)=>ligne(i, c, (k.ressemblance ? ['Très proche','Proche','Intermédiaire','Éloigné','Très éloigné'][i]+' · ' : '')+bornes[i])).join('') +
    (n[5] ? ligne(5, COULEUR_ABSENTE, 'Donnée absente') : '') +
    `<div class="aide">Cliquez une classe pour l'estomper ; chaque classe regroupe un cinquième des EPCI de France. NCPA est cernée de rouge.</div>`;
  document.querySelectorAll('#emap-legende [data-classe]').forEach(b=>b.onclick=()=>{
    const i = +b.dataset.classe;
    ECLASSES_OFF.has(i) ? ECLASSES_OFF.delete(i) : ECLASSES_OFF.add(i);
    if(ECLASSES_OFF.size>=6) ECLASSES_OFF = new Set();
    appliquerCouleurs();
  });
}
function encartsOutremer(){
  const host = document.getElementById('tc-encarts'); if(!host || !GEO_EPCI) return;
  host.innerHTML = OUTREMER.map(o=>{
    const feats = GEO_EPCI.features.filter(f=>EP.epci[f.properties.s]?.dep===o.dep);
    if(!feats.length) return '';
    const b = fusionEmprises(feats.map(f=>emprise(f.properties.s)));
    const kx = Math.cos((b[0][1]+b[1][1])/2*Math.PI/180), W=62, H=46;
    const ech = Math.min(W/((b[1][0]-b[0][0])*kx||1), H/((b[1][1]-b[0][1])||1))*0.92;
    const ox = (W-(b[1][0]-b[0][0])*kx*ech)/2, oy = (H-(b[1][1]-b[0][1])*ech)/2;
    const pt = c => `${(ox+(c[0]-b[0][0])*kx*ech).toFixed(1)},${(oy+(b[1][1]-c[1])*ech).toFixed(1)}`;
    const anneaux = g => g.type==='Polygon' ? g.coordinates : g.coordinates.flat();
    const chemins = feats.map(f=>`<path d="${anneaux(f.geometry).map(r=>'M'+r.map(pt).join('L')+'Z').join('')}" fill="${couleurEPCI(f.properties.s)}" fill-opacity="${masqueEPCI(f.properties.s)?0.15:1}" stroke="#fff" stroke-width="0.5"/>`).join('');
    return `<button class="encart" data-dep="${o.dep}" title="Centrer la carte sur ${o.l}"><svg viewBox="0 0 ${W} ${H}">${chemins}</svg><span>${o.l}</span></button>`;
  }).join('');
  host.querySelectorAll('[data-dep]').forEach(b=>b.onclick=()=>{
    const e = fusionEmprises(GEO_EPCI.features.filter(f=>EP.epci[f.properties.s]?.dep===b.dataset.dep).map(f=>emprise(f.properties.s)));
    cadrer(e);
  });
}

/* --- sélection et fiche ------------------------------------------------------------ */
function cadrer(bornes){
  if(!EMAP || !bornes) return;
  EMAP.fitBounds(bornes, {padding:70, duration:600, maxZoom:9});
  document.querySelectorAll('#tc-cadres [data-cadre]').forEach(x=>x.classList.remove('on'));
}
function choisirEPCI(s, centrer){
  if(!EP?.epci[s]) return;
  ESEL = s;
  if(EMAP_PRETE) EMAP.setFilter('epci-sel', ['==',['get','s'],s===EP_NCPA?'':s]);
  ficheEPCI(s);
  if(centrer) cadrer(emprise(s));
}
function ficheEPCI(s){
  const host = document.getElementById('tc-fiche'), e = EP.epci[s], k = ECLASSES;
  if(!host || !e || !k) return;
  const estNCPA = s===EP_NCPA;
  let corps;
  if(k.ressemblance){
    corps = estNCPA ? '<div class="grand">Référence</div><p class="note">Les autres EPCI sont colorés selon leur écart de profil à NCPA.</p>'
      : `<div class="grand">${fmt(k.valeurs[s],2)} <small>d'écart de profil</small></div>
         <p class="note">${['Très proche','Proche','Intermédiaire','Éloigné','Très éloigné'][k.classe[s]]||''} de NCPA, sur la France entière.</p>`;
  } else {
    const r = EP_RATIO(k.id), rg = epRang(k.id, s, epMembres('france'));
    corps = `<div class="grand">${valeurTexte(s)} <small>${r.u}</small></div>
      <div class="meta">${r.c} · ${r.per}${rg?` · rang ${fmt(rg.rang,0)} sur ${fmt(rg.n,0)} en France`:''}</div>
      ${estNCPA ? '' : `<table><tr><td>NCPA</td><td style="color:var(--rouge);font-weight:600;text-align:right">${valeurTexte(EP_NCPA)}</td></tr>
        <tr><td>Médiane France</td><td style="text-align:right">${epFmt(k.id, epStats(k.id, epMembres('france')).med)}</td></tr></table>`}`;
  }
  host.innerHTML = `<h3>${e.n}</h3>
    <div class="meta">${e.nat} · dép. ${e.dep} · ${fmt(e.pop,0)} hab.${e.lit?` · ${e.lit} commune${e.lit>1?'s':''} littorale${e.lit>1?'s':''}`:''}</div>
    ${corps}
    <div class="boutons">
      ${estNCPA ? '' : `<button class="btn on" id="tc-duel">Comparer à NCPA</button>`}
      <button class="btn" id="tc-centrer">Centrer</button>
      ${estNCPA ? '' : `<button class="btn" id="tc-retour">Revenir à NCPA</button>`}
    </div>`;
  const b = id => document.getElementById(id);
  if(b('tc-duel')) b('tc-duel').onclick = ()=>duelVers(s);
  b('tc-centrer').onclick = ()=>cadrer(emprise(s));
  if(b('tc-retour')) b('tc-retour').onclick = ()=>choisirEPCI(EP_NCPA, false);
}

function initCarteEPCI(){
  if(!EP) return;
  // Deux listes : la thématique, puis l'indicateur de cette thématique (le dernier choisi y est retenu).
  const th = document.getElementById('tc-theme'), s = document.getElementById('tc-ind');
  const champ = document.getElementById('tc-ind-champ'), dernier = {};
  th.innerHTML = '<option value="__ressemblance">Ressemblance avec NCPA</option>' +
    EP_THEMES.map(t=>`<option value="${t}">${t}</option>`).join('');
  const remplir = t => {
    const ratios = EP_RATIOS.filter(r=>r.t===t);
    s.innerHTML = ratios.map(r=>`<option value="${r.id}">${r.c} (${r.u})</option>`).join('');
    s.value = dernier[t] || ratios[0]?.id || '';
  };
  const choisirTheme = ()=>{
    const ress = th.value==='__ressemblance';
    champ.style.display = ress ? 'none' : '';
    if(ress){ s.innerHTML = '<option value="__ressemblance"></option>'; s.value = '__ressemblance' }
    else remplir(th.value);
    colorerCarteEPCI();
  };
  th.value = EP_RATIOS.find(r=>r.id==='TX_RS')?.t || EP_THEMES[0];
  remplir(th.value); s.value = 'TX_RS';
  th.onchange = choisirTheme;
  s.onchange = ()=>{ dernier[th.value] = s.value; colorerCarteEPCI() };
  const c = document.getElementById('tc-cherche');
  c.onchange = ()=>{ const t = sirenDeChoix(c.value) || (/ncpa|normandie-cabourg/i.test(c.value) ? EP_NCPA : null);
    if(t){ choisirEPCI(t, true); c.value = '' } };
  document.querySelectorAll('#tc-cadres [data-cadre]').forEach(b=>b.onclick=()=>{
    const cle = b.dataset.cadre;
    cadrer(cle==='ncpa' ? emprise(EP_NCPA) : CADRES_EPCI[cle]);
    b.classList.add('on');
  });
}
