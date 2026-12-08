/* ==========================================================================
   14. DÉCHETS : ORGANISATION DU SERVICE ET PRODUCTION PAR FLUX
   Données : ADEME SINOE (fetch_sinoe.py), population DGF (OFGL). Seuls les EPCI qui
   exercent eux-mêmes la collecte ont des valeurs ; les autres sont comptés à part.
   ========================================================================== */
let dechDen = 'hab';   // dénominateur affiché : 'hab' (population de l'enquête) ou 'dgf'
const DECH_DEN = [
  {id:'hab', l:'Population INSEE', t:'Ratios publiés par l\'ADEME : population INSEE desservie par chaque flux'},
  {id:'dgf', l:'Population DGF', t:'Population INSEE plus un habitant par résidence secondaire : tient compte d\'une partie de la population touristique'},
];

const DECH_FLUX = [
  {id:'DMA_HAB', dgf:'DMA_DGF', l:'Déchets ménagers et assimilés', c:'DMA (hors gravats)'},
  {id:'OMR_HAB', dgf:'OMR_DGF', l:'Ordures ménagères résiduelles', c:'OMR'},
  {id:'CS_HAB', l:'Collectes séparées des ménages', c:'Collectes séparées'},
  {id:'EMBPAP_HAB', l:'Emballages et papiers (hors verre)', c:'Emballages et papiers'},
  {id:'VERRE_HAB', l:'Verre', c:'Verre'},
  {id:'DECH_HAB', l:'Apports en déchèterie (hors gravats)', c:'Déchèteries'},
].filter(f=>f.id in EP_IDX);

/* Valeur d'un flux pour un EPCI, selon le dénominateur. Par habitant DGF : ratio calculé sur les
   tonnages quand il existe (DMA, OMR) ; sinon ratio publié × (population de l'enquête ÷ population DGF),
   réservé aux EPCI dont les tonnages couvrent tout le territoire (DMA_DGF renseigné). */
function dechV(siren, f, den){
  if((den||dechDen)==='hab') return epV(siren, f.id);
  if(f.dgf) return epV(siren, f.dgf);
  const k = epDechets(siren)?.k, v = epV(siren, f.id);
  return v!=null && k && epV(siren,'DMA_DGF')!=null ? v*k : null;
}
const dechUnite = den => (den||dechDen)==='hab' ? 'kg/hab.' : 'kg/hab. DGF';

/* groupes de référence : périmètre choisi, même typologie ADEME que NCPA, département, France */
function dechGroupes(perim){
  const ty = epDechets(EP_NCPA)?.ty, dep = EP.epci[EP_NCPA].dep, tous = Object.keys(EP.epci);
  return [
    {id:'perim', l:`Périmètre « ${epLibPerim(perim)} »`, c:'Périmètre', s:epMembres(perim).filter(s=>s!==EP_NCPA)},
    ...(ty ? [{id:'typo', l:`Typologie ADEME « ${typoAdeme(ty)} »`, c:typoAdeme(ty), s:tous.filter(s=>s!==EP_NCPA && epDechets(s)?.ty===ty)}] : []),
    {id:'dep', l:`Département ${dep}`, c:`Dép. ${dep}`, s:tous.filter(s=>s!==EP_NCPA && EP.epci[s].dep===dep)},
    {id:'france', l:'France entière', c:'France', s:tous.filter(s=>s!==EP_NCPA)},
  ];
}
/* médiane d'un flux dans un groupe, et nombre d'EPCI qui la portent */
function dechMediane(groupe, f, den){
  const xs = groupe.s.map(s=>dechV(s,f,den)).filter(v=>v!=null);
  return {med:mediane(xs), n:xs.length};
}
function dechTableau(perim, den){
  const G = dechGroupes(perim);
  return DECH_FLUX.map(f=>({f, ncpa:dechV(EP_NCPA,f,den), meds:G.map(g=>({g, ...dechMediane(g,f,den)}))}));
}

/* « +28 % », « −16 % », « 0 % » : arrondi d'abord, pour ne jamais afficher « -0 % » */
const fmtEcart = e => { const r = Math.round(e); return r===0 ? '0 %' : (r>0?'+':'−')+fmt(Math.abs(r),0)+' %' };
/* écart de NCPA à la médiane du groupe de référence, en % de la médiane */
let dechRef = 'perim';
function dechEcarts(T, ref){
  return T.map(l=>{ const m = l.meds.find(x=>x.g.id===ref) || {};
    const ecart = l.ncpa!=null && m.med ? (l.ncpa/m.med-1)*100 : null;
    return {f:l.f, ncpa:l.ncpa, med:m.med ?? null, n:m.n || 0, ecart};
  });
}
/* demi-étendue de l'axe : un pas rond qui laisse la place de l'étiquette au bout de la plus longue barre */
function dechEchelle(lignes){
  const max = Math.max(0, ...lignes.map(l=>Math.abs(l.ecart ?? 0)));
  return [20, 40, 60, 80, 100, 150, 200, 300, 500].find(p=>p >= max*1.25) || Math.ceil(max*1.25/100)*100;
}
/* « la médiane du périmètre … », « … de la typologie … », « … du département 14 », « la médiane nationale » */
const dechDeLa = g => g.id==='france' ? 'la médiane nationale'
  : g.id==='typo' ? `la médiane de la ${g.l.charAt(0).toLowerCase()+g.l.slice(1)}`
  : `la médiane du ${g.l.charAt(0).toLowerCase()+g.l.slice(1)}`;
/* phrase de lecture : le total, puis le flux le plus éloigné de la médiane */
function dechPhrase(lignes, g){
  const pct = e => `${fmt(Math.abs(e),0)} %`, sens = e => e>=0 ? 'de plus' : 'de moins';
  const dma = lignes.find(l=>l.f.id==='DMA_HAB');
  const autres = lignes.filter(l=>l!==dma && l.ecart!=null).sort((a,b)=>Math.abs(b.ecart)-Math.abs(a.ecart));
  const par = dechDen==='hab' ? 'Par habitant' : 'Par habitant DGF';
  const debut = dma?.ecart==null ? `${par}, le total des déchets n'est pas comparable avec ce groupe.`
    : Math.abs(dma.ecart) < 5 ? `${par}, NCPA produit à peu près autant de déchets ménagers que ${dechDeLa(g)} (${pct(dma.ecart)} d'écart).`
    : `${par}, NCPA produit <b>${pct(dma.ecart)} ${sens(dma.ecart)}</b> de déchets ménagers que ${dechDeLa(g)}.`;
  const a = autres[0];
  return debut + (a && Math.abs(a.ecart)>=10 ? ` L'écart le plus marqué porte sur ${a.f.c==='Déchèteries'?'les apports en déchèterie':a.f.l.charAt(0).toLowerCase()+a.f.l.slice(1)} : <b>${a.ecart>0?'+':'−'}${pct(a.ecart)}</b>.` : '');
}

function ficheService(siren){
  const d = epDechets(siren) || {};
  const ligne = (lab, val) => `<tr><td class="txt" style="width:42%">${lab}</td><td class="txt" style="white-space:normal"><b>${val}</b></td></tr>`;
  const comp = v => DS_LIB[v] || 'non renseignée';
  return `<table style="font-size:13.5px"><tbody>
    ${ligne('Collecte des ordures ménagères', d.c==='syndicat' ? `confiée à ${d.cp||'un autre acteur'}` : comp(d.c))}
    ${d.c==='exercee' ? ligne('Collecte séparée', comp(d.cs)) + ligne('Déchèteries', comp(d.dech).replace(/^(exercée|non exercée)/, '$1s')) : ''}
    ${ligne('Traitement', d.t==='syndicat' ? `confié à ${d.tp||'un syndicat'}` : comp(d.t))}
    ${ligne('Typologie ADEME', typoAdeme(d.ty)||'–')}
    ${ligne('Programme local de prévention (PLPDMA)', d.pl ? d.pl : 'non renseigné')}
    ${ligne('Mode de financement déclaré', d.f || 'non renseigné dans l\'enquête')}
  </tbody></table>`;
}

function pageDechets(){
  const host = document.getElementById('dech-flux');
  if(!EP || !DECH_FLUX.length){ host.innerHTML = '<p class="flag"><b>Données déchets indisponibles.</b> Lancer fetch_sinoe.py puis build_epci.py.</p>'; return }
  const perim = CTX.perim, membres = epMembres(perim);

  const autresMembres = membres.filter(s=>s!==EP_NCPA);
  const tuile = (id, lab) => { if(!(id in EP_IDX)) return '';
    const r = EP_RATIO(id), v = epV(EP_NCPA, id), st = epStats(id, autresMembres);
    const u = /^(%|€)/.test(r.u) ? '' : r.u+' · ';
    return kpi(lab || r.c, epFmt(id, v),
      v!=null ? `${u}${r.per} · médiane des autres EPCI du périmètre ${epFmt(id, st.med)} (${fmt(st.n,0)})` : 'non disponible') };
  document.getElementById('dech-kpi').innerHTML =
    tuile('DMA_HAB', 'DMA par habitant') + tuile('DMA_DGF', 'DMA par habitant DGF') +
    tuile('PART_OMR', 'Part des OMR dans les DMA') + tuile('COUT_HAB', 'Coût aidé HT par habitant');

  document.getElementById('dech-fiche').innerHTML = ficheService(EP_NCPA);

  /* production par flux : écart de NCPA à une médiane de référence, en barres divergentes */
  const T = dechTableau(perim, dechDen), G = T[0]?.meds.map(m=>m.g) || [];
  if(!G.some(g=>g.id===dechRef)) dechRef = 'perim';
  const lignes = dechEcarts(T, dechRef), g = G.find(x=>x.id===dechRef);
  const M = dechEchelle(lignes), pos = v => v/M*50;   // % de la demi-largeur, 50 = bord
  const grille = [-M, -M/2, M/2, M].map(v=>`<i class="dv-grille" style="left:${50+pos(v)}%"></i>`).join('');
  const graduations = [-M, -M/2, 0, M/2, M].map(v=>`<span style="left:${50+pos(v)}%">${v>0?'+':''}${fmt(v,0)} %</span>`).join('');
  host.innerHTML =
    `<div class="dv-ctrl"><span class="dv-lab">Rapporter à :</span><div class="cadres" id="dech-den">${DECH_DEN.map(d=>
      `<button class="btn${d.id===dechDen?' on':''}" data-den="${d.id}" title="${d.t}">${d.l}</button>`).join('')}</div>
      <span class="dv-sep" aria-hidden="true"></span>
      <span class="dv-lab">Comparer NCPA à la médiane :</span><div class="cadres" id="dech-ref">${G.map(x=>
      `<button class="btn${x.id===dechRef?' on':''}" data-ref="${x.id}" title="${x.l}">${x.c}</button>`).join('')}</div></div>` +
    `<p class="dv-phrase">${dechPhrase(lignes, g)}</p>` +
    `<div class="dv" role="img" aria-label="Écart de NCPA à la médiane ${g.l}, par flux">
      <div class="dv-ligne dv-tete"><span>Flux</span><span class="num">NCPA</span>
        <span class="dv-axe-tete"><b class="moins">◀ NCPA produit moins</b><b class="plus">NCPA produit plus ▶</b></span>
        <span class="num">Médiane</span></div>` +
    lignes.map((l,i)=>{ const e = l.ecart;
      const barre = e==null ? '<span class="dv-vide">non comparable</span>'
        : `<i class="dv-barre ${e>=0?'plus':'moins'}" style="${e>=0?`left:50%;width:${pos(e)}%`:`right:50%;width:${pos(-e)}%`}"></i>
           <span class="dv-val" style="${e>=0?`left:calc(${50+pos(e)}% + 6px)`:`right:calc(${50+pos(-e)}% + 6px)`}">${fmtEcart(e)}</span>`;
      return `<div class="dv-ligne" data-i="${i}"><span>${l.f.c}<small>${EP_RATIO(l.f.id).per}</small></span>
        <span class="num"><b>${fmt(l.ncpa,0)}</b><small>${dechUnite()}</small></span>
        <span class="dv-zone">${grille}<i class="dv-zero"></i>${barre}</span>
        <span class="num">${fmt(l.med,0)}<small>${l.n} EPCI${l.n<10?' · peu nombreux':''}</small></span></div>`; }).join('') +
    `<div class="dv-ligne dv-pied"><span></span><span></span><span class="dv-zone dv-grad">${graduations}</span><span></span></div></div>` +
    `<details class="dv-detail"><summary>Toutes les valeurs (${dechUnite()}) : NCPA et les quatre médianes</summary>
      <div class="tbl-wrap" style="max-height:none"><table><thead><tr><th class="txt">Flux</th><th>NCPA</th>${G.map(x=>`<th title="${x.l}">${x.c}</th>`).join('')}</tr></thead><tbody>` +
      T.map(l=>`<tr><td class="txt">${l.f.l}</td><td><b>${fmt(l.ncpa,0)}</b></td>${l.meds.map(m=>`<td>${fmt(m.med,0)}<small class="data-meta">${m.n} EPCI</small></td>`).join('')}</tr>`).join('') +
      '</tbody></table></div></details>' +
    `<p class="note">${dechDen==='hab'
      ? 'Ratios publiés par l\'ADEME : chaque flux est rapporté à la population desservie par ce flux (population INSEE).'
      : 'Population DGF : habitants à l\'année plus un habitant par résidence secondaire, pour tenir compte d\'une partie des vacanciers. Les totaux DMA (déchets ménagers et assimilés) et OMR (ordures ménagères résiduelles) sont recalculés à partir des tonnages ; les autres flux sont ajustés dans le même rapport entre les deux populations. Seuls les EPCI dont la collecte couvre tout le territoire sont retenus.'}
      Les médianes ne portent que sur les EPCI qui exercent eux-mêmes les compétences concernées.</p>`;
  const choixRef = document.getElementById('dech-ref');
  if(choixRef) choixRef.onclick = ev=>{
    const b = ev.target.closest('.btn'); if(b){ dechRef = b.dataset.ref; pageDechets() } };
  const choixDen = document.getElementById('dech-den');
  if(choixDen) choixDen.onclick = ev=>{
    const b = ev.target.closest('.btn'); if(b){ dechDen = b.dataset.den; pageDechets() } };
  host.querySelectorAll('.dv-ligne[data-i]').forEach(el=>{ const l = lignes[+el.dataset.i];
    if(typeof bindTip==='function') bindTip(el, `<b>${l.f.l}</b> · ${EP_RATIO(l.f.id).per}<br>NCPA : <b>${fmt(l.ncpa,0)}</b> ${dechUnite()}<br>
      Médiane ${g.l} : ${fmt(l.med,0)} ${dechUnite()} (${l.n} EPCI)<br>${l.ecart==null?'écart non calculable':`Écart : <b>${fmtEcart(l.ecart)}</b>`}`) });

  /* organisation du service dans le périmètre */
  const autres = membres.filter(s=>s!==EP_NCPA);
  const nb = c => autres.filter(s=>(epDechets(s)?.c||'inconnue')===c).length;
  const syndicats = {};
  autres.forEach(s=>{ const d = epDechets(s); if(d?.c==='syndicat') (syndicats[d.cp||'autre acteur'] ||= []).push(s) });
  const listeSynd = Object.entries(syndicats).sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0],'fr'));
  document.getElementById('dech-orga').innerHTML =
    `<p style="font-size:14px;margin:2px 0 10px">Sur les <b>${fmt(autres.length,0)}</b> autres EPCI du périmètre,
      <b>${fmt(nb('exercee'),0)}</b> exercent eux-mêmes la collecte, <b>${fmt(nb('syndicat'),0)}</b> la confient à un autre acteur
      ${nb('inconnue') ? `et ${fmt(nb('inconnue'),0)} ${nb('inconnue')>1?'ne sont pas renseignés':'n’est pas renseigné'}` : ''} ; ${fmt(autres.filter(s=>epV(s,'DMA_HAB')!=null).length,0)} ont un total DMA comparable.</p>` +
    (listeSynd.length ? `<details><summary style="cursor:pointer;font-size:13.5px">Acteurs auxquels la collecte est confiée (${listeSynd.length})</summary>
      <ul style="font-size:13px;padding-left:18px;margin:8px 0 0">${listeSynd.map(([nom, l])=>
        `<li>${nom} : ${l.map(s=>EP.epci[s].n).join(', ')}</li>`).join('')}</ul></details>` : '');
}

function csvDechets(){
  const perim = CTX.perim;
  const rows = [['flux','id_ratio','denominateur','unite','groupe','nb_epci','valeur_ncpa','mediane','periode','source','extraction']];
  ['hab','dgf'].forEach(den=>dechTableau(perim, den).forEach(l=>l.meds.forEach(m=>
    rows.push([l.f.l, l.f.id, den==='hab'?'population INSEE (enquête ADEME)':'population DGF', dechUnite(den), m.g.l, m.n,
      csvNum(l.ncpa), csvNum(m.med), EP_RATIO(l.f.id).per, epSource(l.f.id).fichier, epSource(l.f.id).extraction]))));
  return rows;
}

function initDechets(){
  if(!EP) return;
  const c = document.getElementById('dech-csv');
  if(c) c.onclick = ()=>telecharger(`observatoire_NCPA_dechets_${CTX.perim}.csv`, csvDechets());
}
