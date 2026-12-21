/* ==========================================================================
   Comparaison inter-EPCI : moteur (fonctions pures, testées)
   Données : const EPCI, injectée par build_site.py depuis data/processed/epci_*.csv
   ========================================================================== */
const EP = (typeof EPCI!=='undefined' && EPCI && EPCI.epci) ? EPCI : null;
const EP_RATIOS = EP ? EP.ratios : [];
const EP_IDX = Object.fromEntries(EP_RATIOS.map((r,i)=>[r.id,i]));
const EP_NCPA = EP ? EP.ncpa : '200065563';
const EP_THEMES = [...new Set(EP_RATIOS.map(r=>r.t))];
const EP_RATIO = id => EP_RATIOS[EP_IDX[id]];
/* La ressemblance porte sur le territoire : les finances, l'intégration et les déchets, qui traduisent
   des choix de gestion et des compétences différentes, sont exclus par défaut de la distance des jumeaux. */
const EP_THEMES_GESTION = new Set(['Finances','Intégration','Déchets','Service déchets']);
/* Indicateurs d'intégration montrés à part dans les encadrés « agglomération » : ils décrivent
   l'institution, pas le territoire, et n'entrent pas dans le décompte CA / CC. */
const EP_AGGLO_INTEGRATION = ['CIF','PART_DRF_EPCI','PART_PERS_EPCI'];
const EP_THEMES_DECHETS = new Set(['Déchets','Service déchets']);
const EP_POIDS_DEFAUT = Object.fromEntries([...EP_THEMES_GESTION].map(t=>[t,0]));
const epGestion = r => EP_THEMES_GESTION.has(r.t);
const epPoidsDefaut = t => EP_POIDS_DEFAUT[t] ?? 1;
const epSource = id => EP?.sources?.[EP_RATIO(id)?.src] || {fichier:EP?.source, extraction:EP?.extraction};
const FINANCES_NOTE = 'Comptes consolidés (budget principal et budgets annexes). Les compétences exercées diffèrent d\'un EPCI à l\'autre : à comparer de préférence entre EPCI de même nature et de même régime fiscal.';
const DECHETS_NOTE = 'ADEME, enquête Collecte 2023 (coûts : matrices 2022). Seuls les EPCI qui exercent eux-mêmes la collecte sont décrits ; le total des déchets ménagers et assimilés (DMA) demande aussi la collecte séparée et les déchèteries. Par habitant : ratios publiés par l\'ADEME. Par habitant DGF : population DGF, qui compte en plus un habitant par résidence secondaire.';
const INTEGRATION_NOTE = "OFGL : CIF des critères DGF de l'exercice ; parts de l'EPCI calculées sur les comptes de l'ensemble intercommunal (EPCI et communes membres, budgets consolidés), avant neutralisation des flux entre eux. Le CIF des EPCI à fiscalité additionnelle (FA) ne se compare pas directement à celui des EPCI à fiscalité professionnelle unique (FPU).";
const themeNote = t => t==='Finances' ? FINANCES_NOTE : t==='Déchets' ? DECHETS_NOTE : t==='Intégration' ? INTEGRATION_NOTE : '';

/* --- service déchets : organisation et raison d'une valeur absente ----------- */
const epDechets = s => EP?.epci[s]?.ds || null;
const DS_LIB = {exercee:'exercée par l\'EPCI', syndicat:'confiée à un autre acteur', inconnue:'non renseignée', 'non exercee':'non exercée'};
/* Pourquoi un ratio déchets manque pour un EPCI : texte court, '' s'il ne manque pas. */
function epAbsentMention(siren, id){
  const r = EP_RATIO(id); if(!r || !EP_THEMES_DECHETS.has(r.t) || epV(siren,id)!=null) return '';
  const d = epDechets(siren); if(!d) return 'pas de donnée ADEME';
  if(d.c==='syndicat') return d.cp ? `collecte : ${d.cp}` : 'collecte confiée à un syndicat';
  if(d.x) return d.x;
  const cs = d.cs==='exercee', dech = d.dech==='exercee';
  if(/^(DMA|PART_OMR)/.test(id) && !(cs && dech)) return 'collecte séparée ou déchèteries non exercées';
  if(/^(CS|VERRE|EMBPAP)/.test(id) && !cs) return 'collecte séparée non exercée';
  if(/^(DECH|HAB_DECH)/.test(id) && !dech) return 'déchèteries non exercées';
  if(/DGF|PART_OMR/.test(id)) return 'tonnages ne couvrant pas tout le territoire';
  if(/^COUT/.test(id)) return 'matrice des coûts 2022 non publiée';
  return 'non publié par l\'ADEME';
}
/* organisation du service en une ligne : « collecte exercée · traitement : SYVEDAC · … » */
const typoAdeme = ty => ty ? ty.charAt(0)+ty.slice(1).toLowerCase() : '';
function epLigneService(siren){
  const d = epDechets(siren); if(!d) return 'organisation du service déchets non renseignée';
  const morceaux = [d.c==='syndicat' ? `collecte : ${d.cp||'autre acteur'}` : `collecte ${DS_LIB[d.c]||'non renseignée'}`];
  if(d.c==='exercee'){
    if(d.cs && d.cs!=='exercee') morceaux.push('collecte séparée non exercée');
    if(d.dech && d.dech!=='exercee') morceaux.push('déchèteries non exercées');
  }
  morceaux.push(d.t==='syndicat' ? `traitement : ${d.tp||'syndicat'}` : `traitement ${DS_LIB[d.t]||'non renseigné'}`);
  if(d.ty) morceaux.push(`typologie ADEME : ${typoAdeme(d.ty)}`);
  if(d.pl) morceaux.push(`PLPDMA : ${d.pl.toLowerCase()}`);
  if(d.f) morceaux.push(`financement : ${d.f}`);
  return morceaux.join(' · ');
}
/* valeur formatée, ou la raison de son absence pour les ratios déchets */
function epFmtOuMention(siren, id){
  const v = epV(siren,id); if(v!=null) return epFmt(id,v);
  const m = epAbsentMention(siren,id); if(!m) return '–';
  const court = m.startsWith('collecte : ') ? 'collecte par un syndicat' : m;   // nom complet en infobulle
  return `<small class="muted mention-absent" title="${m.replace(/"/g,'&quot;')}">${court}</small>`;
}

const epNom = s => EP?.epci[s]?.n || s;
function epV(siren, id){
  const e = EP?.epci[siren]; if(!e) return null;
  const v = e.v[EP_IDX[id]]; return v==null ? null : v;
}
/* Membres d'un périmètre ; NCPA y est toujours ajoutée pour pouvoir la situer. */
function epMembres(perim){
  if(!EP) return [];
  const l = Object.keys(EP.epci).filter(s=>perim==='france' || EP.epci[s].p.includes(perim));
  if(!l.includes(EP_NCPA) && EP.epci[EP_NCPA]) l.push(EP_NCPA);
  return l;
}
const epGroupe = g => EP ? Object.keys(EP.epci).filter(s=>EP.epci[s].g.includes(g)) : [];
const epLibPerim = p => (EP?.perimetres.find(x=>x.id===p)||{}).l || p;

function mediane(xs){
  const t = xs.filter(x=>x!=null).sort((a,b)=>a-b); if(!t.length) return null;
  const m = t.length>>1; return t.length%2 ? t[m] : (t[m-1]+t[m])/2;
}
function quantile(trie, q){
  if(!trie.length) return null;
  const p = (trie.length-1)*q, i = Math.floor(p);
  return i+1<trie.length ? trie[i]+(trie[i+1]-trie[i])*(p-i) : trie[i];
}
/* Rang 1 = valeur la plus élevée. Percentile = part des EPCI à valeur inférieure,
   les ex æquo comptant pour moitié (0 = la plus basse, 100 = la plus haute). */
function epRang(id, siren, sirens){ return epRangs(id, sirens)(siren) }
/* même calcul pour beaucoup d'EPCI : les valeurs ne sont lues et triées qu'une fois */
function epRangs(id, sirens){
  const xs = sirens.map(s=>epV(s,id)).filter(x=>x!=null).sort((a,b)=>a-b), n = xs.length;
  const combien = garde => { let a=0, b=n; while(a<b){ const m=(a+b)>>1; if(garde(xs[m])) a=m+1; else b=m } return a };
  return siren=>{
    const v = epV(siren,id); if(v==null) return null;
    const inf = combien(x=>x<v), sup = n-combien(x=>x<=v), eg = n-sup-inf;
    return {v, rang:sup+1, bas:inf+1, n, pct:n>1 ? (inf+(eg-1)/2)/(n-1)*100 : 50};
  };
}
function epStats(id, sirens){
  const xs = sirens.map(s=>epV(s,id)).filter(x=>x!=null).sort((a,b)=>a-b);
  return {xs, n:xs.length, med:quantile(xs,.5), p02:quantile(xs,.02), p98:quantile(xs,.98),
          min:xs[0], max:xs[xs.length-1]};
}

/* --- normalisation : score z sur le périmètre, après log pour les grandeurs de taille --- */
const epT = (r, v) => v==null ? null : (r.log ? (v>0 ? Math.log(v) : null) : v);
function epParams(sirens){
  return EP_RATIOS.map(r=>{
    const xs = sirens.map(s=>epT(r, epV(s,r.id))).filter(x=>x!=null);
    const m = xs.reduce((a,b)=>a+b,0)/(xs.length||1);
    const sd = Math.sqrt(xs.reduce((a,x)=>a+(x-m)**2,0)/((xs.length-1)||1));
    return {m, sd: sd>0 ? sd : null};
  });
}
function epZ(siren, i, params){
  const r = EP_RATIOS[i], t = epT(r, epV(siren, r.id)), p = params[i];
  if(t==null || !p.sd) return null;
  return Math.max(-3, Math.min(3, (t-p.m)/p.sd));
}
/* poids par thème (curseurs), répartis à parts égales entre les ratios du thème */
function epPoids(poidsTheme){
  const nb = {}; EP_RATIOS.forEach(r=>nb[r.t]=(nb[r.t]||0)+1);
  return EP_RATIOS.map(r=>(poidsTheme?.[r.t] ?? epPoidsDefaut(r.t))/nb[r.t]);
}
/* Distance euclidienne pondérée, rapportée au poids effectivement comparé :
   une valeur absente n'avantage ni ne pénalise. Nulle si moins de 70 % du poids est comparable. */
function epDistance(a, b, params, poids){
  let s=0, w=0, wt=0; const detail=[];
  EP_RATIOS.forEach((r,i)=>{
    if(!poids[i]) return; wt += poids[i];
    const za = epZ(a,i,params), zb = epZ(b,i,params);
    if(za==null || zb==null) return;
    s += poids[i]*(za-zb)**2; w += poids[i];
    detail.push({id:r.id, dz:zb-za, contrib:poids[i]*(za-zb)**2});
  });
  if(!wt || w/wt < 0.7) return null;
  return {d:Math.sqrt(s/w), detail};
}
function epJumeaux(perim, poidsTheme, n){
  const ref = epMembres(perim), params = epParams(ref), poids = epPoids(poidsTheme);
  return ref.filter(s=>s!==EP_NCPA).map(s=>{
    const r = epDistance(EP_NCPA, s, params, poids); if(!r) return null;
    const tri = [...r.detail].sort((x,y)=>Math.abs(x.dz)-Math.abs(y.dz));
    return {siren:s, d:r.d, detail:r.detail,
            proches:tri.slice(0,3).map(x=>x.id), eloignes:tri.slice(-3).reverse().map(x=>x.id)};
  }).filter(Boolean).sort((x,y)=>x.d-y.d).slice(0, n||10);
}

/* --- encadré « NCPA face aux agglomérations » --------------------------------- */
/* NCPA face aux médianes des CA et des CC de même taille, pour un indicateur */
function epLigneAgglo(id, ca = epGroupe('ca'), cc = epGroupe('cc')){
  const v = epV(EP_NCPA,id), mca = mediane(ca.map(s=>epV(s,id))), mcc = mediane(cc.map(s=>epV(s,id)));
  const proche = (v==null||mca==null||mcc==null) ? null
    : Math.abs(v-mca)<Math.abs(v-mcc) ? 'ca' : Math.abs(v-mca)>Math.abs(v-mcc) ? 'cc' : 'egal';
  return {id, v, mca, mcc, proche};
}
function epFaceAgglo(){
  const ca = epGroupe('ca'), cc = epGroupe('cc');
  const lignes = EP_RATIOS.filter(r=>!epGestion(r)).map(r=>epLigneAgglo(r.id, ca, cc));
  const integration = EP_AGGLO_INTEGRATION.filter(id=>id in EP_IDX).map(id=>epLigneAgglo(id, ca, cc));
  return {lignes, integration, nca:ca.length, ncc:cc.length, cotesCA:lignes.filter(l=>l.proche==='ca').length,
          compares:lignes.filter(l=>l.proche).length};
}

const epFmt = (id, v) => { const r=EP_RATIO(id); return v==null ? '–' : fmtU(v, r.u, r.d) };
function telecharger(nom, lignes){
  const out = lignes.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';')).join('\n')+'\n';
  const b = new Blob(['﻿'+out], {type:'text/csv;charset=utf-8'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b); a.download = nom; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
const csvNum = v => v==null ? '' : String(Math.round(v*1e4)/1e4).replace('.',',');
