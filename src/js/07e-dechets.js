/* ==========================================================================
   14. DÉCHETS : ORGANISATION DU SERVICE ET PRODUCTION PAR FLUX
   Données : ADEME SINOE (fetch_sinoe.py), population DGF (OFGL). Seuls les EPCI qui
   exercent eux-mêmes la collecte ont des valeurs ; les autres sont comptés à part.
   ========================================================================== */
let dechDen = 'hab';   // dénominateur affiché : 'hab' (population de l'enquête) ou 'dgf'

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

function ficheService(siren){
  const d = epDechets(siren) || {};
  const ligne = (lab, val) => `<tr><td class="txt" style="width:42%">${lab}</td><td class="txt" style="white-space:normal"><b>${val}</b></td></tr>`;
  const comp = v => DS_LIB[v] || 'non renseignée';
  return `<table style="font-size:13.5px"><tbody>
    ${ligne('Collecte des ordures ménagères', d.c==='syndicat' ? `confiée à ${d.cp||'un autre acteur'}` : comp(d.c))}
    ${d.c==='exercee' ? ligne('Collecte séparée', comp(d.cs)) + ligne('Déchèteries', comp(d.dech).replace(/^(exercée|non exercée)/, '$1s')) : ''}
    ${ligne('Traitement', d.t==='syndicat' ? `confié à ${d.tp||'un syndicat'}` : comp(d.t))}
    ${ligne('Typologie ADEME', typoAdeme(d.ty)||'—')}
    ${ligne('Programme local de prévention (PLPDMA)', d.pl ? d.pl : 'non renseigné')}
    ${ligne('Mode de financement déclaré', d.f || 'non renseigné dans l\'enquête')}
  </tbody></table>`;
}

function pageDechets(){
  const host = document.getElementById('dech-flux');
  if(!EP || !DECH_FLUX.length){ host.innerHTML = '<p class="flag"><b>Données déchets indisponibles.</b> Lancer fetch_sinoe.py puis build_epci.py.</p>'; return }
  const perim = CTX.perim, membres = epMembres(perim);
  document.querySelectorAll('#dech-den .btn').forEach(b=>b.classList.toggle('on', b.dataset.den===dechDen));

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

  /* production par flux : NCPA face aux médianes, barres proportionnelles au maximum de la ligne */
  const T = dechTableau(perim, dechDen), G = T[0]?.meds.map(m=>m.g) || [];
  const barre = (v, max, col, fort) => v==null ? '<td>—</td>'
    : `<td class="bar-cell" style="min-width:110px"><i style="width:${Math.min(100, v/max*100)}%;${col?`background:${col};`:''}"></i><span${fort?' style="font-weight:600;color:var(--rouge)"':''}>${fmt(v,0)}</span></td>`;
  host.innerHTML = `<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th class="txt">Flux <span style="text-transform:none;letter-spacing:0;font-weight:400">— ${dechUnite()}</span></th>
    <th>NCPA</th>${G.map(g=>`<th title="${g.l}">Médiane ${g.c}</th>`).join('')}</tr></thead><tbody>` +
    T.map(l=>{ const max = Math.max(l.ncpa||0, ...l.meds.map(m=>m.med||0)) || 1;
      return `<tr><td class="txt" title="${l.f.l}">${l.f.c}<small class="data-meta">${EP_RATIO(l.f.id).per}</small></td>
        ${barre(l.ncpa, max, 'rgba(185,30,39,.22)', true)}
        ${l.meds.map(m=>barre(m.med, max)).join('')}</tr>`; }).join('') +
    `<tr><td class="txt"><small class="muted">EPCI dans la médiane (DMA)</small></td><td></td>${T[0].meds.map(m=>`<td><small class="muted">${fmt(m.n,0)}</small></td>`).join('')}</tr>` +
    '</tbody></table></div>' +
    `<p class="note">${dechDen==='hab'
      ? 'Ratios publiés par l\'ADEME : chaque flux est rapporté à la population desservie par ce flux (population INSEE).'
      : 'Population DGF : population INSEE plus un habitant par résidence secondaire. Elle intègre une partie de la population touristique. DMA et OMR sont calculés sur les tonnages ; les autres flux par le rapport des deux populations. Seuls les EPCI dont la collecte couvre tout le territoire sont retenus.'}
      Les médianes ne portent que sur les EPCI qui exercent eux-mêmes les compétences concernées.</p>`;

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
        `<li>${nom} — ${l.map(s=>EP.epci[s].n).join(', ')}</li>`).join('')}</ul></details>` : '');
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
  const d = document.getElementById('dech-den');
  if(d) d.onclick = ev=>{ const b = ev.target.closest('.btn'); if(!b) return; dechDen = b.dataset.den; pageDechets() };
  const c = document.getElementById('dech-csv');
  if(c) c.onclick = ()=>telecharger(`observatoire_NCPA_dechets_${CTX.perim}.csv`, csvDechets());
}
