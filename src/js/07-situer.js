/* ==========================================================================
   10. SE SITUER PARMI LES INTERCOMMUNALITÉS
   ========================================================================== */
const BANDE = {w:260, h:30, bins:36};

/* histogramme compact du périmètre, médiane en tirets, NCPA (et éventuellement un autre EPCI) */
function bande(id, st, marques){
  const r = EP_RATIO(id), tr = v => r.log ? Math.log(Math.max(v,1e-9)) : v;
  let lo = st.p02, hi = st.p98;
  marques.forEach(m=>{ if(m.v!=null){ lo=Math.min(lo,m.v); hi=Math.max(hi,m.v) } });
  const a = tr(lo), b = tr(hi), rg = (b-a)||1, W=BANDE.w, H=BANDE.h;
  const x = v => Math.max(0, Math.min(W, (tr(v)-a)/rg*W));
  const h = new Array(BANDE.bins).fill(0);
  st.xs.forEach(v=>{ h[Math.min(BANDE.bins-1, Math.floor(x(v)/W*BANDE.bins))]++ });
  const mx = Math.max(...h,1), bw = W/BANDE.bins;
  let s = `<svg viewBox="0 0 ${W} ${H}" style="width:${W}px;max-width:100%" role="img" aria-label="Répartition des EPCI">`;
  h.forEach((n,i)=>{ if(n) s += `<rect x="${(i*bw).toFixed(1)}" y="${(H-4-n/mx*(H-8)).toFixed(1)}" width="${(bw-0.6).toFixed(1)}" height="${(n/mx*(H-8)).toFixed(1)}" fill="#D9D5CC"/>` });
  if(st.med!=null) s += `<line x1="${x(st.med)}" x2="${x(st.med)}" y1="2" y2="${H-2}" stroke="${C.ardoise}" stroke-width="1.3" stroke-dasharray="3 2"/>`;
  marques.forEach(m=>{ if(m.v==null) return;
    s += `<line x1="${x(m.v)}" x2="${x(m.v)}" y1="3" y2="${H-3}" stroke="${m.c}" stroke-width="2.4"/>` +
         (m.carre   // forme carrée : distingue la 2e marque sans dépendre de la couleur
           ? `<rect x="${x(m.v)-4.5}" y="${H/2-4.5}" width="9" height="9" rx="1" fill="${m.c}" stroke="#fff" stroke-width="1.5"/>`
           : `<circle cx="${x(m.v)}" cy="${H/2}" r="4.8" fill="${m.c}" stroke="#fff" stroke-width="1.5"/>`) });
  return s+'</svg>';
}
function positionTexte(pct){
  if(pct==null) return '';
  if(pct>=90) return 'parmi les plus élevés';
  if(pct>=67) return 'plutôt élevé';
  if(pct>33) return 'dans la moyenne';
  if(pct>10) return 'plutôt bas';
  return 'parmi les plus bas';
}

/* indicateur désigné par l'adresse (…/situer?ind=TX_RS) : sa ligne est surlignée et amenée à l'écran */
let situerInd = null;
function viseIndicateur(id){
  const v = id && Object.hasOwn(EP_IDX, id) ? id : null;
  if(v!==situerInd){ situerInd = v; FAIT.situer = 0 }
}
function montreIndicateur(){
  if(situerInd) document.getElementById('situer-'+situerInd)?.scrollIntoView?.({block:'center', behavior:'instant'});
}

function pageSituer(){
  const host = document.getElementById('situer-corps');
  if(!EP){ host.innerHTML = '<p class="flag"><b>Base EPCI indisponible.</b> Lancer fetch_insee.py puis build_epci.py.</p>'; return }
  const perim = CTX.perim;
  const membres = epMembres(perim), n = membres.length;
  const def = EP.perimetres.find(p=>p.id===perim)||{};
  const ncpa = EP.epci[EP_NCPA];

  document.getElementById('situer-kpi').innerHTML =
    kpi('EPCI comparés', fmt(n,0), def.desc + (perim!=='france'&&!ncpa.p.includes(perim)?' (NCPA ajoutée comme repère)':'')) +
    kpi('Population NCPA', fmt(epV(EP_NCPA,'POP'),0), `médiane du périmètre : ${fmt(epStats('POP',membres).med,0)} hab.`) +
    kpi('Résidences secondaires', epFmt('TX_RS', epV(EP_NCPA,'TX_RS')), `médiane du périmètre : ${epFmt('TX_RS', epStats('TX_RS',membres).med)}`, {accent:true}) +
    kpi('Niveau de vie médian', epFmt('MED_SL', epV(EP_NCPA,'MED_SL')), `médiane du périmètre : ${epFmt('MED_SL', epStats('MED_SL',membres).med)}`);

  let lignes = '';
  EP_THEMES.forEach(t=>{
    lignes += `<tr class="theme-row"><td class="txt" colspan="6">${t}${themeNote(t)?`<small class="data-meta" style="max-width:none">${themeNote(t)}</small>`:''}</td></tr>`;
    EP_RATIOS.filter(r=>r.t===t).forEach(r=>{
      const st = epStats(r.id, membres), rg = epRang(r.id, EP_NCPA, membres);
      lignes += `<tr id="situer-${r.id}"${r.id===situerInd?' class="hi"':''}><td class="txt" title="${r.l} (${r.per})">${r.c}<small class="data-meta">${r.u} · ${r.per}</small></td>
        <td style="color:var(--rouge);font-weight:600">${epFmt(r.id, rg?.v)}</td>
        <td>${epFmt(r.id, st.med)}</td>
        <td>${rg ? `${rg.rang}<small class="muted"> / ${rg.n}</small>` : '–'}</td>
        <td class="txt">${rg ? `${fmt(rg.pct,0)}<small class="data-meta">${positionTexte(rg.pct)}</small>` : '–'}</td>
        <td class="txt bande">${bande(r.id, st, [{v:rg?.v, c:C.rouge}])}</td></tr>`;
    });
  });
  host.innerHTML = `<div class="tbl-wrap" style="max-height:none"><table class="situer"><thead><tr>
    <th class="txt">Indicateur</th><th>NCPA</th><th>Médiane</th><th>Rang</th><th class="txt">Percentile</th>
    <th class="txt">Répartition des ${fmt(n,0)} EPCI <span style="text-transform:none;letter-spacing:0;font-weight:400">· tirets : médiane, rouge : NCPA</span></th>
    </tr></thead><tbody>${lignes}</tbody></table></div>`;

  faceAgglo();
}

/* Tableau NCPA / autre EPCI, par thème, avec l'écart en scores z du périmètre et les bandes
   de répartition. Partagé par le détail d'un jumeau et la page « Duel ». */
const EP_PARAMS = {};
function epParamsDe(perim){ return EP_PARAMS[perim] || (EP_PARAMS[perim] = epParams(epMembres(perim))) }
function epEcartZ(perim, sirenB, id){
  const p = epParamsDe(perim), i = EP_IDX[id];
  const za = epZ(EP_NCPA, i, p), zb = epZ(sirenB, i, p);
  return za==null || zb==null ? null : zb-za;
}
function tableauCompare(perim, sirenB, quoi){
  const membres = epMembres(perim), e = EP.epci[sirenB];
  const nomB = e.n.length>28 ? e.n.slice(0,27)+'…' : e.n;
  const lignes = EP_THEMES.map(t=>`<tr class="theme-row"><td class="txt" colspan="5">${t}${themeNote(t)?`<small class="data-meta" style="max-width:none">${themeNote(t)}</small>`:''}</td></tr>` +
    EP_RATIOS.filter(r=>r.t===t).map(r=>{
      const st = epStats(r.id, membres), a = epV(EP_NCPA,r.id), b = epV(sirenB,r.id), dz = epEcartZ(perim, sirenB, r.id);
      return `<tr><td class="txt">${r.c}<small class="data-meta">${r.u} · ${r.per}</small></td>
        <td style="color:${C.duelA};font-weight:600">${epFmtOuMention(EP_NCPA,r.id)}</td>
        <td style="color:${C.duelB};font-weight:600">${epFmtOuMention(sirenB,r.id)}</td>
        <td>${dz==null?'–':(dz>0?'+':'')+fmt(dz,1)}</td>
        <td class="txt bande">${bande(r.id, st, [{v:b, c:C.duelB, carre:true},{v:a, c:C.duelA}])}</td></tr>`;
    }).join('')).join('');
  return `<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th class="txt">Indicateur</th>
    <th>${pastilleDuel('A',C.duelA)} NCPA</th><th title="${e.n}">${pastilleDuel('B',C.duelB,true)} ${nomB}</th><th title="Différence entre les deux EPCI, en écarts-types du périmètre (l'écart habituel entre EPCI) : autour de ±1, différence ordinaire ; ±2 ou plus, différence marquée. Positif : l'autre EPCI a une valeur plus élevée que NCPA.">Écart (σ)</th>
    <th class="txt">Position dans « ${epLibPerim(perim)} » <span style="text-transform:none;letter-spacing:0;font-weight:400">· ${pastilleDuel('A',C.duelA)} rond orange : NCPA, ${pastilleDuel('B',C.duelB,true)} carré bleu : ${quoi}</span></th></tr></thead>
    <tbody>${lignes}</tbody></table></div>`;
}

function faceAgglo(){
  const f = epFaceAgglo(), G = EP.groupes;
  const ligne = l=>{
    const r = EP_RATIO(l.id);
    const tag = l.proche==='ca' ? '<span class="chip on" style="cursor:default">CA</span>'
      : l.proche==='cc' ? '<span class="chip" style="cursor:default">CC</span>' : '–';
    return `<tr><td class="txt">${r.c}<small class="data-meta">${r.u} · ${r.per}</small></td>
      <td style="color:var(--rouge);font-weight:600">${epFmt(l.id,l.v)}</td>
      <td>${epFmt(l.id,l.mca)}</td><td>${epFmt(l.id,l.mcc)}</td><td class="txt">${tag}</td></tr>`;
  };
  const lignes = f.lignes.map(ligne).join('') + (f.integration.length
    ? `<tr class="theme-row"><td class="txt" colspan="5">Intégration de l'EPCI : hors décompte, elle décrit l'institution et non le territoire</td></tr>`
      + f.integration.map(ligne).join('') : '');
  document.getElementById('situer-agglo').innerHTML = `
    <p class="kicker" style="font-size:15px;margin:4px 0 12px">Sur <b>${f.compares}</b> indicateurs, NCPA est plus proche de la médiane des
    <b>${G.ca}</b> (${f.nca} EPCI) pour <b style="color:var(--rouge)">${f.cotesCA}</b> d'entre eux, et de celle des
    <b>${G.cc}</b> (${f.ncc} EPCI) pour ${f.compares-f.cotesCA}.</p>
    <div class="tbl-wrap" style="max-height:none"><table><thead><tr><th class="txt">Indicateur</th><th>NCPA</th>
    <th>Médiane CA</th><th>Médiane CC</th><th class="txt">Plus proche</th></tr></thead><tbody>${lignes}</tbody></table></div>
    <p class="note">Lecture prudente : comparer à deux médianes ne dit pas que NCPA « est » une agglomération. Les équipements, l'offre
    de santé et les navettes domicile-travail figurent dans ce tableau. Il manque encore la population présente en saison.</p>`;
}

function csvSituer(){
  const perim = CTX.perim;
  const membres = epMembres(perim);
  const rows = [['siren','territoire','nature','departement','perimetre','id_ratio','libelle','periode','unite',
    'valeur','mediane_perimetre','rang','nb_epci','percentile','source','extraction']];
  EP_RATIOS.forEach(r=>{
    const st = epStats(r.id, membres), rangDe = epRangs(r.id, membres);
    membres.forEach(s=>{
      const rg = rangDe(s), e = EP.epci[s];
      rows.push([s, e.n, e.nat, e.dep, epLibPerim(perim), r.id, r.l, r.per, r.u, csvNum(rg?.v), csvNum(st.med),
        rg?.rang ?? '', rg?.n ?? '', rg ? csvNum(rg.pct) : '', epSource(r.id).fichier, epSource(r.id).extraction]);
    });
  });
  return rows;
}

function initSituer(){
  if(!EP) return;
  document.getElementById('situer-csv').onclick = ()=>
    telecharger(`observatoire_NCPA_situer_${CTX.perim}.csv`, csvSituer());
}
