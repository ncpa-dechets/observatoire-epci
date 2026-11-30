/* ==========================================================================
   14. CARTE DES EPCI — MapLibre GL, contours Etalab embarqués (GEO_EPCI)
   Couleur par état d'entité (feature-state) : changer d'indicateur ne recharge pas la géométrie.
   ========================================================================== */
let EMAP = null, EMAP_PRETE = false, ESURVOL = null;
const CADRES_EPCI = {france:[[-5.3,41.3],[9.7,51.2]], normandie:[[-1.98,48.15],[1.86,50.1]],
                     manche:[[-4.9,47.6],[2.7,51.15]]};
const PALETTE_RESSEMBLANCE = ['#2A6F7F','#4E8E9C','#8FBAC4','#C9DBD8','#EDF2F0'];
let ECLASSES = null;   // {seuils, couleurs, valeurs:{siren:v}, unite}

function classesCarte(cle){
  const fr = epMembres('france');
  if(cle==='__ressemblance'){
    const params = epParamsDe('france'), poids = epPoids(), valeurs = {};
    fr.forEach(s=>{ if(s===EP_NCPA) return; const r = epDistance(EP_NCPA, s, params, poids); if(r) valeurs[s] = r.d });
    const t = Object.values(valeurs).sort((a,b)=>a-b);
    return {valeurs, seuils:[.2,.4,.6,.8].map(q=>quantile(t,q)), couleurs:PALETTE_RESSEMBLANCE, ressemblance:true};
  }
  const valeurs = {}; fr.forEach(s=>{ const v = epV(s,cle); if(v!=null) valeurs[s] = v });
  const t = Object.values(valeurs).sort((a,b)=>a-b);
  return {valeurs, seuils:[.2,.4,.6,.8].map(q=>quantile(t,q)), couleurs:PALETTE_CARTE, id:cle};
}
const couleurClasse = (k, v) => v==null ? null : k.couleurs[k.seuils.filter(s=>v>s).length];

function pageCarteEPCI(){
  const host = document.getElementById('emap');
  if(!EP || typeof GEO_EPCI==='undefined' || !GEO_EPCI){ host.innerHTML = '<p class="flag" style="margin:16px"><b>Contours des EPCI indisponibles.</b> Lancer fetch_contours_epci.py.</p>'; return }
  if(typeof maplibregl==='undefined'){ host.innerHTML = '<p class="flag" style="margin:16px">Bibliothèque cartographique absente.</p>'; return }
  if(EMAP){ EMAP.resize(); return }
  EMAP = new maplibregl.Map({container:'emap', style:STYLE_POSITRON, bounds:CADRES_EPCI.normandie,
    attributionControl:{compact:true}});
  EMAP.addControl(new maplibregl.NavigationControl({showCompass:false}), 'top-left');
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
    paint:{'fill-color':['coalesce',['feature-state','c'],'#F2F0EB'], 'fill-opacity':0.82}}, avant);
  EMAP.addLayer({id:'epci-trait', type:'line', source:'epci', paint:{'line-color':'#FFFFFF','line-width':0.6}}, avant);
  EMAP.addLayer({id:'epci-survol', type:'line', source:'epci', filter:['==',['get','s'],''],
    paint:{'line-color':C.encre,'line-width':2}}, avant);
  EMAP.addLayer({id:'epci-ncpa', type:'line', source:'epci', filter:['==',['get','s'],EP_NCPA],
    paint:{'line-color':C.rouge,'line-width':3}}, avant);

  EMAP.on('mousemove', 'epci-aplat', e=>{
    const s = e.features[0].properties.s;
    EMAP.getCanvas().style.cursor = 'pointer';
    if(ESURVOL!==s){ ESURVOL = s; EMAP.setFilter('epci-survol', ['==',['get','s'],s]) }
    tipOn(e.originalEvent, tipEPCI(s));
  });
  EMAP.on('mouseleave', 'epci-aplat', ()=>{ EMAP.getCanvas().style.cursor = ''; ESURVOL = null;
    EMAP.setFilter('epci-survol', ['==',['get','s'],'']); tipOff() });
  EMAP.on('click', 'epci-aplat', e=>{ tipOff(); duelVers(e.features[0].properties.s) });
  EMAP_PRETE = true;
  colorerCarteEPCI();
}

function tipEPCI(s){
  const e = EP.epci[s]; if(!e) return '<b>EPCI hors base</b>';
  const k = ECLASSES, v = k?.valeurs[s];
  let ligne;
  if(k?.ressemblance) ligne = s===EP_NCPA ? 'NCPA' : `Écart à NCPA : <b>${fmt(v,2)}</b>`;
  else { const rg = epRang(k.id, s, epMembres('france')), r = EP_RATIO(k.id);
    ligne = `${r.c} : <span style="font-size:15px;font-weight:600">${epFmt(k.id,v)}</span><br>${rg?`rang ${fmt(rg.rang,0)} sur ${fmt(rg.n,0)} en France`:''}` }
  return `<b>${e.n}</b><br>${e.nat} · dép. ${e.dep} · ${fmt(e.pop,0)} hab.<br>${ligne}${s!==EP_NCPA?'<br><span style="opacity:.75">Cliquer pour le duel</span>':''}`;
}

function colorerCarteEPCI(){
  const cle = document.getElementById('tc-ind').value || 'TX_RS';
  ECLASSES = classesCarte(cle);
  if(EMAP_PRETE) Object.keys(EP.epci).forEach(s=>EMAP.setFeatureState({source:'epci', id:s},
    {c: s===EP_NCPA && ECLASSES.ressemblance ? C.rouge : couleurClasse(ECLASSES, ECLASSES.valeurs[s])}));
  const k = ECLASSES, f = v => k.ressemblance ? fmt(v,2) : epFmt(k.id, v);
  const bornes = k.couleurs.map((c,i)=>i===0 ? `≤ ${f(k.seuils[0])}` : i===4 ? `> ${f(k.seuils[3])}` : `${f(k.seuils[i-1])} à ${f(k.seuils[i])}`);
  document.getElementById('emap-legende').innerHTML =
    (k.ressemblance ? '<span><b>Écart à NCPA</b> (finances exclues) :</span>' : `<span><b>${EP_RATIO(k.id).l}</b> (${EP_RATIO(k.id).per}) :</span>`) +
    k.couleurs.map((c,i)=>`<span><i style="background:${c}"></i>${bornes[i]}</span>`).join('') +
    '<span><i style="background:#F2F0EB"></i>Donnée absente</span>' +
    `<span><i style="background:#fff;border:2px solid ${C.rouge}"></i>NCPA</span>`;
}

function initCarteEPCI(){
  if(!EP) return;
  const s = document.getElementById('tc-ind');
  s.innerHTML = '<option value="__ressemblance">Ressemblance avec NCPA</option>' +
    EP_THEMES.map(t=>`<optgroup label="${t}">${EP_RATIOS.filter(r=>r.t===t).map(r=>`<option value="${r.id}">${r.c} (${r.u})</option>`).join('')}</optgroup>`).join('');
  s.value = 'TX_RS';
  s.onchange = colorerCarteEPCI;
  document.querySelectorAll('[data-cadre]').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('[data-cadre]').forEach(x=>x.classList.toggle('on', x===b));
    if(EMAP) EMAP.fitBounds(CADRES_EPCI[b.dataset.cadre], {padding:12, duration:400});
  });
}
