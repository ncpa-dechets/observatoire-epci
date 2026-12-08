/* ==========================================================================
   13. DUEL : NCPA FACE À UN EPCI CHOISI
   ========================================================================== */
const DUEL_DEFAUT = '241400415';   // CC Cœur Côte Fleurie, voisine immédiate
let duelSiren = null;

const epLibelleChoix = s => `${EP.epci[s].n} (${EP.epci[s].dep})`;
function sirenDeChoix(txt){
  if(!EP || !txt) return null;
  const t = txt.trim().toLowerCase();
  const tous = Object.keys(EP.epci).filter(s=>s!==EP_NCPA);
  return tous.find(s=>epLibelleChoix(s).toLowerCase()===t)
      || tous.find(s=>EP.epci[s].n.toLowerCase()===t)
      || (/^\d{9}$/.test(t) && EP.epci[t] ? t : null);
}
function voisinsCalvados(){
  return Object.keys(EP.epci).filter(s=>s!==EP_NCPA && EP.epci[s].dep==='14')
    .sort((a,b)=>(EP.epci[b].pop||0)-(EP.epci[a].pop||0));
}
/* ouvre le duel sur un EPCI donné (depuis la synthèse, la carte ou un lien) */
function duelVers(siren){
  if(!EP?.epci[siren] || siren===EP_NCPA) return;
  duelSiren = siren;
  document.getElementById('td-choix').value = epLibelleChoix(siren);
  if(PAGE==='tduel') pageDuelEPCI(); else { FAIT.tduel = 0; ouvre('tduel') }
}

function pageDuelEPCI(){
  const host = document.getElementById('td-tableau');
  if(!EP){ host.innerHTML = '<p class="flag"><b>Base EPCI indisponible.</b></p>'; return }
  const choisi = sirenDeChoix(document.getElementById('td-choix').value);
  if(choisi) duelSiren = choisi;
  if(!duelSiren || !EP.epci[duelSiren]) duelSiren = EP.epci[DUEL_DEFAUT] ? DUEL_DEFAUT : voisinsCalvados()[0];
  const perim = CTX.perim, e = EP.epci[duelSiren];
  document.querySelectorAll('#td-voisins .chip').forEach(c=>c.classList.toggle('on', c.dataset.siren===duelSiren));
  if(document.getElementById('td-choix').value!==epLibelleChoix(duelSiren)) document.getElementById('td-choix').value = epLibelleChoix(duelSiren);
  if(PAGE==='tduel') majAdresse();

  const tuile = id => { const a = epV(EP_NCPA,id), b = epV(duelSiren,id), r = EP_RATIO(id);
    return kpi(r.c, `<span style="color:${C.duelA}">${epFmt(id,a)}</span> <small>/</small> <span style="color:${C.duelB}">${epFmt(id,b)}</span>`,
      `${pastilleDuel('A',C.duelA)} NCPA / ${pastilleDuel('B',C.duelB,true)} ${e.n} · ${r.per}`) };
  document.getElementById('td-kpi').innerHTML = ['POP','TX_RS','ICE','DRF_HAB'].filter(id=>id in EP_IDX).map(tuile).join('');

  const dist = epDistance(EP_NCPA, duelSiren, epParamsDe(perim), epPoids());
  host.innerHTML = `<h3>NCPA et ${e.n} <span class="sub">${e.nat} · dép. ${e.dep} · ${fmt(e.pop,0)} hab. · ${e.lit?e.lit+' commune'+(e.lit>1?'s':'')+' littorale'+(e.lit>1?'s':''):'non littorale'}${dist?` · écart global ${fmt(dist.d,2)} (finances et déchets exclus)`:''}</span></h3>` +
    `<p class="note service-dechets" style="margin:-4px 0 12px">Service déchets · ${pastilleDuel('A',C.duelA)} NCPA : ${epLigneService(EP_NCPA)}<br>
      ${pastilleDuel('B',C.duelB,true)} ${e.n} : ${epLigneService(duelSiren)}</p>` +
    tableauCompare(perim, duelSiren, 'EPCI choisi');
}

function csvDuel(){
  const perim = CTX.perim, s = duelSiren, membres = epMembres(perim);
  const rows = [['siren_ncpa','siren_compare','territoire_compare','perimetre','id_ratio','libelle','periode','unite',
    'valeur_ncpa','valeur_compare','ecart_sigma','mediane_perimetre','source','extraction']];
  EP_RATIOS.forEach(r=>rows.push([EP_NCPA, s, EP.epci[s].n, epLibPerim(perim), r.id, r.l, r.per, r.u,
    csvNum(epV(EP_NCPA,r.id)), csvNum(epV(s,r.id)), csvNum(epEcartZ(perim,s,r.id)), csvNum(epStats(r.id,membres).med),
    epSource(r.id).fichier, epSource(r.id).extraction]));
  return rows;
}

function initDuelEPCI(){
  if(!EP) return;
  document.getElementById('td-liste').innerHTML = Object.keys(EP.epci).filter(s=>s!==EP_NCPA)
    .sort((a,b)=>EP.epci[a].n.localeCompare(EP.epci[b].n,'fr')).map(s=>`<option value="${epLibelleChoix(s)}">`).join('');
  const c = document.getElementById('td-choix');
  c.onchange = ()=>{ if(sirenDeChoix(c.value)) pageDuelEPCI() };
  const v = document.getElementById('td-voisins');
  v.innerHTML = voisinsCalvados().map(s=>`<span class="chip" data-siren="${s}" title="${fmt(EP.epci[s].pop,0)} hab.">${EP.epci[s].n.replace(/^(CC|CA|CU) /,'')}</span>`).join('');
  v.onclick = ev=>{ const ch = ev.target.closest('.chip'); if(ch) duelVers(ch.dataset.siren) };
  document.getElementById('td-csv').onclick = ()=>
    telecharger(`observatoire_NCPA_duel_${duelSiren}.csv`, csvDuel());
}
