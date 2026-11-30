/* ==========================================================================
   12. SYNTHÈSE COMPARATIVE — page d'ouverture de l'espace « Parmi les territoires »
   Messages rédigés à partir des données : pour chaque thème, l'indicateur où NCPA
   se distingue le plus du périmètre (percentile le plus éloigné de 50).
   ========================================================================== */
const ordinal = n => n===1 ? '1<sup>er</sup>' : `${n}<sup>e</sup>`;
/* « 9e valeur la plus élevée sur 88 » ou « 3e plus basse sur 88 », selon le côté de la médiane */
function rangTexte(rg){
  if(!rg) return '';
  return rg.pct>=50 ? `${ordinal(rg.rang)} valeur la plus élevée sur ${fmt(rg.n,0)}`
                    : `${ordinal(rg.bas)} plus basse sur ${fmt(rg.n,0)}`;
}
const EP_SANS_MESSAGE = new Set(['POP']);   // la taille est donnée par les tuiles

function messagesSynthese(perim){
  const membres = epMembres(perim);
  return EP_THEMES.map(t=>{
    const cand = EP_RATIOS.filter(r=>r.t===t && !EP_SANS_MESSAGE.has(r.id))
      .map(r=>({r, rg:epRang(r.id, EP_NCPA, membres), st:epStats(r.id, membres)}))
      .filter(x=>x.rg && x.st.n>=10);
    if(!cand.length) return null;
    cand.sort((a,b)=>Math.abs(b.rg.pct-50)-Math.abs(a.rg.pct-50));
    return {theme:t, ...cand[0]};
  }).filter(Boolean);
}

function kpiRang(id, perim, etiquette){
  const membres = epMembres(perim), rg = epRang(id, EP_NCPA, membres), r = EP_RATIO(id);
  return kpi(etiquette || r.c, epFmt(id, rg?.v),
    rg ? `${rangTexte(rg)} · médiane ${epFmt(id, epStats(id, membres).med)}` : 'non disponible', {accent:id==='TX_RS'});
}

function pageSyntheseComparee(){
  const corps = document.getElementById('ts-messages');
  if(!EP){ corps.innerHTML = '<p class="flag"><b>Base EPCI indisponible.</b></p>'; return }
  const perim = document.getElementById('ts-perim').value || 'tour', lib = epLibPerim(perim);
  const n = epMembres(perim).length;
  document.getElementById('ts-sous-titre').textContent = `comparée aux ${fmt(n,0)} EPCI du périmètre « ${lib} »`;

  document.getElementById('ts-kpi').innerHTML =
    kpiRang('POP', 'france', 'Population') +
    kpiRang('TX_RS', perim) + kpiRang('FONC_TOUR', perim) + kpiRang('ICE', perim);

  corps.innerHTML = messagesSynthese(perim).map(m=>`<div class="message"><div class="theme">${m.theme}</div>
    <div class="corps"><b>${epFmt(m.r.id, m.rg.v)}</b> — ${m.r.l.charAt(0).toLowerCase()+m.r.l.slice(1)} :
      ${rangTexte(m.rg)} (médiane ${epFmt(m.r.id, m.st.med)}).
      <small>${m.r.per} · ${positionTexte(m.rg.pct)} dans le périmètre${m.theme==='Finances'?' · '+FINANCES_NOTE:''}</small></div></div>`).join('');

  const jum = epJumeaux('france', null, 5);
  document.getElementById('ts-jumeaux').innerHTML = jum.map((j,i)=>{ const e = EP.epci[j.siren];
    return `<div class="jum-mini" data-siren="${j.siren}"><span>${i+1}. <b>${e.n}</b> <span class="muted">(${e.dep})</span></span>
      <span class="muted">écart ${fmt(j.d,2)}</span></div>` }).join('') +
    `<p class="note">Rapprochés sur ${EP_RATIOS.filter(r=>r.t!=='Finances').length} indicateurs de territoire. Le détail et les réglages sont dans « EPCI jumeaux ».</p>`;
  document.querySelectorAll('#ts-jumeaux .jum-mini').forEach(d=>d.onclick=()=>{ duelVers(d.dataset.siren) });

  const f = epFaceAgglo(), G = EP.groupes;
  const cles = ['ICE','EQUIP_STRUCT','MED_SPE','DENS','TRAV_COM'].filter(id=>id in EP_IDX);
  document.getElementById('ts-agglo').innerHTML =
    `<p style="margin:2px 0 10px;font-size:14.5px">Sur ${f.compares} indicateurs, NCPA est plus proche de la médiane des CA pour
      <b style="color:var(--maree)">${f.cotesCA}</b> et de celle des CC pour <b>${f.compares-f.cotesCA}</b>.</p>
    <table style="font-size:13px"><thead><tr><th class="txt">Indice d'agglomération</th><th>NCPA</th><th>CA</th><th>CC</th><th class="txt">Plus proche</th></tr></thead><tbody>` +
    cles.map(id=>{ const l = f.lignes.find(x=>x.id===id), r = EP_RATIO(id);
      return `<tr><td class="txt">${r.c}</td><td style="color:var(--rouge);font-weight:600">${epFmt(id,l.v)}</td>
        <td>${epFmt(id,l.mca)}</td><td>${epFmt(id,l.mcc)}</td><td class="txt">${l.proche==='ca'?'CA':l.proche==='cc'?'CC':'—'}</td></tr>` }).join('') +
    `</tbody></table><p class="note">Médianes des ${G.ca} (${f.nca}) et des ${G.cc} (${f.ncc}). Une concentration d'emploi inférieure à 100 signale un territoire plus résidentiel que pôle d'emploi.</p>`;

  document.getElementById('ts-sources').innerHTML = 'Sources : ' +
    Object.values(EP.sources||{}).map(s=>`<a href="${s.url}" target="_blank" rel="noopener">${s.l}</a> (extraction du ${s.extraction||'—'})`).join(' · ') +
    ' — détail des calculs dans <a href="#territoires/tmethode">Méthode des comparaisons</a>.';
}

function initSyntheseComparee(){
  if(!EP) return;
  const s = document.getElementById('ts-perim');
  s.innerHTML = EP.perimetres.map(p=>`<option value="${p.id}">${p.l}</option>`).join('');
  s.value = 'tour';
  s.onchange = pageSyntheseComparee;
  document.getElementById('ts-print').onclick = ()=>{ if(typeof print==='function') print() };
}
