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

/* Profil d'ensemble : une ligne par message, NCPA placée à son percentile dans le périmètre.
   Le point grossit et se fonce à mesure qu'il s'éloigne de la médiane ; aucune couleur
   « bien / mal ». Largeur fixe en px, réduite par max-width sur petit écran. */
const PROFIL = {w:900, ligne:30, haut:22, bas:30, x0:150, x1:680};
function profilSynthese(msgs){
  const P = PROFIL, H = P.haut + msgs.length*P.ligne + P.bas, x = p => P.x0 + p/100*(P.x1-P.x0);
  const y0 = P.haut - 8, y1 = P.haut + msgs.length*P.ligne;
  const txt = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  let s = `<svg class="profil" viewBox="0 0 ${P.w} ${H}" style="width:${P.w}px;max-width:100%" role="img"
    aria-label="Position de NCPA dans le périmètre, par thème">`;
  // zones des 10 % extrêmes, repères et médiane
  s += `<rect x="${x(0)}" y="${y0}" width="${x(10)-x(0)}" height="${y1-y0}" fill="${C.sable}"/>` +
       `<rect x="${x(90)}" y="${y0}" width="${x(100)-x(90)}" height="${y1-y0}" fill="${C.sable}"/>`;
  [0,10,90,100].forEach(p=>{ s += `<line x1="${x(p)}" x2="${x(p)}" y1="${y0}" y2="${y1}" stroke="${C.trait}"/>` });
  s += `<line x1="${x(50)}" x2="${x(50)}" y1="${y0}" y2="${y1}" stroke="${C.ardoise}" stroke-width="1.3" stroke-dasharray="4 3"/>`;
  s += `<text x="${x(5)}" y="${y0-4}" text-anchor="middle" class="profil-zone">10 % les plus bas</text>` +
       `<text x="${x(95)}" y="${y0-4}" text-anchor="middle" class="profil-zone">10 % les plus élevés</text>`;
  msgs.forEach((m,i)=>{
    const yc = P.haut + i*P.ligne + P.ligne/2, ec = Math.abs(m.rg.pct-50)/50, px = x(m.rg.pct);
    s += `<g><title>${txt(`${m.theme} — ${m.r.l} : ${epFmt(m.r.id, m.rg.v)}, ${rangTexte(m.rg).replace(/<\/?sup>/g,'')} (médiane ${epFmt(m.r.id, m.st.med)})`)}</title>
      <line x1="${P.x0}" x2="${P.x1}" y1="${yc}" y2="${yc}" stroke="${C.trait}"/>
      <text x="${P.x0-14}" y="${yc+4}" text-anchor="end" class="profil-theme">${txt(m.theme)}</text>
      <line x1="${x(50)}" x2="${px.toFixed(1)}" y1="${yc}" y2="${yc}" stroke="${C.rouge}" stroke-width="2" stroke-opacity="${(0.25+0.45*ec).toFixed(2)}"/>
      <circle class="profil-pt" cx="${px.toFixed(1)}" cy="${yc}" r="${(4+4*ec).toFixed(1)}" fill="${C.rouge}" fill-opacity="${(0.45+0.55*ec).toFixed(2)}" stroke="#fff" stroke-width="1.5"/>
      <text x="${P.x1+18}" y="${yc+4}" class="profil-val"><tspan font-weight="700">${txt(epFmt(m.r.id, m.rg.v))}</tspan><tspan dx="8" class="profil-ind">${txt(m.r.c)}</tspan></text></g>`;
  });
  s += `<text x="${x(0)}" y="${y1+20}" class="profil-axe">◂ plus bas</text>` +
       `<text x="${x(50)}" y="${y1+20}" text-anchor="middle" class="profil-axe">médiane du périmètre</text>` +
       `<text x="${x(100)}" y="${y1+20}" text-anchor="end" class="profil-axe">plus élevé ▸</text>`;
  return s + '</svg>';
}

/* ligne du tableau « agglomération » de la synthèse */
function ligneAgglo(l){
  const r = EP_RATIO(l.id);
  return `<tr><td class="txt">${r.c}</td><td style="color:var(--rouge);font-weight:600">${epFmt(l.id,l.v)}</td>
    <td>${epFmt(l.id,l.mca)}</td><td>${epFmt(l.id,l.mcc)}</td><td class="txt">${l.proche==='ca'?'CA':l.proche==='cc'?'CC':'—'}</td></tr>`;
}

function kpiRang(id, perim, etiquette){
  const membres = epMembres(perim), rg = epRang(id, EP_NCPA, membres), r = EP_RATIO(id);
  return kpi(etiquette || r.c, epFmt(id, rg?.v),
    rg ? `${rangTexte(rg)} · médiane ${epFmt(id, epStats(id, membres).med)}` : 'non disponible', {accent:id==='TX_RS'});
}

function pageSyntheseComparee(){
  const corps = document.getElementById('ts-messages');
  if(!EP){ corps.innerHTML = '<p class="flag"><b>Base EPCI indisponible.</b></p>'; return }
  const perim = CTX.perim, lib = epLibPerim(perim);
  const n = epMembres(perim).length;
  document.getElementById('ts-sous-titre').textContent = `comparée aux ${fmt(n,0)} EPCI du périmètre « ${lib} »`;

  document.getElementById('ts-kpi').innerHTML =
    kpiRang('POP', 'france', 'Population') +
    kpiRang('TX_RS', perim) + kpiRang('FONC_TOUR', perim) + kpiRang('ICE', perim);

  const msgs = messagesSynthese(perim);
  document.getElementById('ts-profil').innerHTML = profilSynthese(msgs) +
    `<p class="note">Chaque point situe NCPA parmi les ${fmt(n,0)} EPCI du périmètre, pour l'indicateur détaillé ci-dessous. Plus il s'écarte du trait central, plus NCPA se distingue ; ni le haut ni le bas ne sont « mieux ».</p>`;
  corps.innerHTML = msgs.map(m=>`<div class="message"><div class="theme">${m.theme}</div>
    <div class="corps"><b>${epFmt(m.r.id, m.rg.v)}</b> — ${m.r.l.charAt(0).toLowerCase()+m.r.l.slice(1)} :
      ${rangTexte(m.rg)} (médiane ${epFmt(m.r.id, m.st.med)}).
      <small>${m.r.per} · ${positionTexte(m.rg.pct)} dans le périmètre${themeNote(m.theme)?' · '+themeNote(m.theme):''}</small></div></div>`).join('');

  const jum = epJumeaux('france', null, 5);
  document.getElementById('ts-jumeaux').innerHTML = jum.map((j,i)=>{ const e = EP.epci[j.siren];
    return `<div class="jum-mini" data-siren="${j.siren}"><span>${i+1}. <b>${e.n}</b> <span class="muted">(${e.dep})</span></span>
      <span class="muted">écart ${fmt(j.d,2)}</span></div>` }).join('') +
    `<p class="note">Rapprochés sur ${EP_RATIOS.filter(r=>!epGestion(r)).length} indicateurs de territoire. Le détail et les réglages sont dans « EPCI jumeaux ».</p>`;
  document.querySelectorAll('#ts-jumeaux .jum-mini').forEach(d=>d.onclick=()=>{ duelVers(d.dataset.siren) });

  const f = epFaceAgglo(), G = EP.groupes;
  const cles = ['ICE','EQUIP_STRUCT','MED_SPE','DENS','TRAV_COM'].filter(id=>id in EP_IDX);
  document.getElementById('ts-agglo').innerHTML =
    `<p style="margin:2px 0 10px;font-size:14.5px">Sur ${f.compares} indicateurs, NCPA est plus proche de la médiane des CA pour
      <b style="color:var(--maree)">${f.cotesCA}</b> et de celle des CC pour <b>${f.compares-f.cotesCA}</b>.</p>
    <table style="font-size:13px"><thead><tr><th class="txt">Indice d'agglomération</th><th>NCPA</th><th>CA</th><th>CC</th><th class="txt">Plus proche</th></tr></thead><tbody>` +
    cles.map(id=>ligneAgglo(f.lignes.find(x=>x.id===id))).join('') +
    (f.integration.length ? `<tr class="theme-row"><td class="txt" colspan="5">Intégration de l'EPCI <span style="text-transform:none;letter-spacing:0;font-weight:400">— hors décompte</span></td></tr>` +
      f.integration.map(ligneAgglo).join('') : '') +
    `</tbody></table><p class="note">Médianes des ${G.ca} (${f.nca}) et des ${G.cc} (${f.ncc}). Une concentration d'emploi inférieure à 100 signale un territoire plus résidentiel que pôle d'emploi. L'intégration décrit l'institution, pas le territoire : elle est montrée à part.</p>`;

  document.getElementById('ts-sources').innerHTML = 'Sources : ' +
    Object.values(EP.sources||{}).map(s=>`<a href="${s.url}" target="_blank" rel="noopener">${s.l}</a> (extraction du ${s.extraction||'—'})`).join(' · ') +
    ' — détail des calculs dans <a href="#territoires/tmethode">Méthode des comparaisons</a>.';
}

function initSyntheseComparee(){}
