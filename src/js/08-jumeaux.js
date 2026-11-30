/* ==========================================================================
   11. JUMEAUX : LES EPCI QUI RESSEMBLENT LE PLUS À NCPA
   ========================================================================== */
let jumeauSel = null;

function poidsJumeaux(){
  const p = {};
  EP_THEMES.forEach((t,i)=>{
    const s = document.getElementById('jum-poids-'+i);
    p[t] = s && s.value!=='' ? +s.value : 1;
    const v = document.getElementById('jum-poids-'+i+'-v'); if(v) v.textContent = fmt(p[t],1);
  });
  return p;
}

function pageJumeaux(){
  const host = document.getElementById('jum-liste');
  if(!EP){ host.innerHTML = '<p class="flag"><b>Base EPCI indisponible.</b> Lancer fetch_insee.py puis build_epci.py.</p>'; return }
  const perim = document.getElementById('jum-perim').value || 'france';
  const liste = epJumeaux(perim, poidsJumeaux(), 10);
  if(!liste.length){ host.innerHTML = '<p class="flag">Aucun EPCI comparable avec ces réglages : remettre au moins un thème à un poids non nul.</p>'; return }
  if(!liste.some(j=>j.siren===jumeauSel)) jumeauSel = liste[0].siren;
  const puce = (id, cls) => `<span class="chip ${cls}" style="cursor:default" title="${EP_RATIO(id).l}">${EP_RATIO(id).c}</span>`;
  host.innerHTML = `<div class="tbl-wrap" style="max-height:none"><table class="jumeaux"><thead><tr>
    <th>#</th><th class="txt">EPCI</th><th class="txt">Dép.</th><th>Population</th><th class="txt">Écart à NCPA</th>
    <th class="txt">Ce qui rapproche</th><th class="txt">Ce qui éloigne</th></tr></thead><tbody>` +
    liste.map((j,i)=>{ const e = EP.epci[j.siren];
      return `<tr data-siren="${j.siren}" class="${j.siren===jumeauSel?'hi':''}" style="cursor:pointer">
        <td>${i+1}</td><td class="txt"><b>${e.n}</b><small class="data-meta">${e.nat}${e.lit?' · littorale':''}</small></td>
        <td class="txt">${e.dep}</td><td>${fmt(e.pop,0)}</td>
        <td class="txt bar-cell" style="min-width:130px"><i style="width:${Math.min(1,j.d/1.5)*100}%"></i><span>${fmt(j.d,2)}</span></td>
        <td class="txt"><div class="chips" style="margin:0">${j.proches.map(id=>puce(id,'')).join('')}</div></td>
        <td class="txt"><div class="chips" style="margin:0">${j.eloignes.map(id=>puce(id,'loin')).join('')}</div></td></tr>`;
    }).join('') + '</tbody></table></div>';
  host.querySelectorAll('tr[data-siren]').forEach(tr=>tr.onclick=()=>{ jumeauSel = tr.dataset.siren; pageJumeaux() });
  detailJumeau(perim, liste.find(j=>j.siren===jumeauSel));
}

function detailJumeau(perim, j){
  const host = document.getElementById('jum-detail'); if(!j) { host.innerHTML=''; return }
  const e = EP.epci[j.siren];
  host.innerHTML = `<h3>NCPA et ${e.n} <span class="sub">${e.nat} · dép. ${e.dep} · ${fmt(e.pop,0)} hab. — écart global ${fmt(j.d,2)}</span></h3>` +
    tableauCompare(perim, j.siren, 'jumeau');
}

function csvJumeaux(){
  const perim = document.getElementById('jum-perim').value || 'france', poids = poidsJumeaux();
  const rows = [['rang','siren','territoire','nature','departement','population','perimetre','ecart_global',
    'id_ratio','libelle','periode','valeur_ncpa','valeur_epci','ecart_sigma','poids_theme','source','extraction']];
  epJumeaux(perim, poids, 10).forEach((j,i)=>{ const e = EP.epci[j.siren];
    EP_RATIOS.forEach(r=>{ const dz = j.detail.find(x=>x.id===r.id)?.dz;
      rows.push([i+1, j.siren, e.n, e.nat, e.dep, e.pop, epLibPerim(perim), csvNum(j.d), r.id, r.l, r.per,
        csvNum(epV(EP_NCPA,r.id)), csvNum(epV(j.siren,r.id)), csvNum(dz), csvNum(poids[r.t]), epSource(r.id).fichier, epSource(r.id).extraction]);
    });
  });
  return rows;
}

function initJumeaux(){
  if(!EP) return;
  const s = document.getElementById('jum-perim');
  s.innerHTML = EP.perimetres.map(p=>`<option value="${p.id}">${p.l}</option>`).join('');
  s.value = 'france';
  s.onchange = ()=>{ jumeauSel = null; pageJumeaux() };
  document.getElementById('jum-poids').innerHTML = EP_THEMES.map((t,i)=>
    `<div class="field"><label for="jum-poids-${i}">${t}</label>
      <div style="display:flex;align-items:center;gap:9px"><input type="range" id="jum-poids-${i}" min="0" max="2" step="0.5" value="${epPoidsDefaut(t)}" style="width:110px">
      <span class="yearval" id="jum-poids-${i}-v" style="min-width:30px">${epPoidsDefaut(t)}</span></div></div>`).join('');
  EP_THEMES.forEach((t,i)=>{ const r = document.getElementById('jum-poids-'+i); if(r) r.oninput = pageJumeaux });
  document.getElementById('jum-reset').onclick = ()=>{
    EP_THEMES.forEach((t,i)=>{ const r = document.getElementById('jum-poids-'+i); if(r) r.value = epPoidsDefaut(t) });
    pageJumeaux();
  };
  document.getElementById('jum-csv').onclick = ()=>
    telecharger(`observatoire_NCPA_jumeaux_${s.value||'france'}.csv`, csvJumeaux());
}
