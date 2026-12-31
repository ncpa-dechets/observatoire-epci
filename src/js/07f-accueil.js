/* ==========================================================================
   16. SYNTHÈSE : page d'ouverture du site
   Douze indicateurs de pilotage, rangés par question. Aucune valeur n'est saisie ici : elles
   viennent de la base inter-EPCI (« Se situer ») et, pour les évolutions, des séries communales.
   Une évolution n'est donnée que si les deux millésimes existent et se comparent ; sinon la
   carte dit pourquoi elle manque.
   ========================================================================== */
/* dernière année où les autorisations de toutes les communes sont connues */
const AUT_AN = [...MILLESIMES.I053].sort((a,b)=>b-a).find(an=>E('I053',an)!=null);
const dernierAn = k => Math.max(...MILLESIMES[k]);
/* évolution d'un agrégat EPCI entre deux millésimes : relative (%) ou en points */
const evolution = (k, a0, a1, points) => ({de:E(k,a0), a:E(k,a1), depuis:a0, points});
const SANS_SERIE = {
  taux:'la valeur est elle-même une évolution',
  revenus:'série commencée en 2023, sans raccord avec la précédente',
  finances:'un seul exercice dans la base du site',
  dechets:'une seule enquête dans la base du site'
};

/* tend : évolution, ou texte expliquant son absence ; u : unité si elle n'est pas dans la valeur */
const CARTES_CLES = {
  POP       :{l:'Population', u:'habitants', page:'demo', tend:()=>evolution('I001',2010,AN_REF)},
  TCAM_POP  :{l:'Croissance de la population', u:'par an', page:'demo', tend:()=>SANS_SERIE.taux},
  TX_RS     :{l:'Résidences secondaires', u:'des logements', page:'logement', tend:()=>evolution('D_TXRS',2012,AN_REF,true)},
  FONC_TOUR :{l:'Lits touristiques', u:'pour 100 habitants', page:'tourisme', tend:()=>evolution('D_PRESS',2017,dernierAn('I385'))},
  AUTORISES :{l:'Logements autorisés', u:'logements', page:'construction', tend:()=>evolution('I053',2013,AUT_AN)},
  TCAM_LOG  :{l:'Croissance du parc de logements', u:'par an', page:'logement', tend:()=>SANS_SERIE.taux},
  ICE       :{l:"Concentration d'emploi", u:'emplois pour 100 actifs', page:'emploi', tend:()=>evolution('I096',2012,AN_REF,true)},
  CHOMAGE   :{l:'Taux de chômage', u:'au sens du recensement', page:'emploi', tend:()=>evolution('I097',2012,AN_REF,true)},
  MED_SL    :{l:'Niveau de vie médian', u:'par an', page:'revenus', tend:()=>SANS_SERIE.revenus},
  TX_EPARGNE:{l:"Taux d'épargne brute", u:'des recettes', tend:()=>SANS_SERIE.finances},
  DESENDET  :{l:'Capacité de désendettement', u:"années d'épargne", tend:()=>SANS_SERIE.finances},
  DMA_HAB   :{l:'Déchets ménagers collectés', u:'kg par habitant', tend:()=>SANS_SERIE.dechets}
};

/* NCPA face à la médiane du périmètre. Sous 5 points de percentile d'écart, ou si les deux valeurs
   s'écrivent pareil, on dit « proche » : la phrase ne force pas une différence. */
function faceMediane(id, perim){
  const membres = epMembres(perim), rg = epRang(id, EP_NCPA, membres); if(!rg) return null;
  const med = epStats(id, membres).med;
  const proche = Math.abs(rg.pct-50)<5 || epFmt(id,rg.v)===epFmt(id,med);
  return {...rg, med, sens:proche ? 0 : rg.pct>50 ? 1 : -1};
}
const selonSens = (m, plus, moins, egal) => m.sens>0 ? plus : m.sens<0 ? moins : egal;

/* « Les autorisations reculent depuis leur pic de 2022… » : partagée avec la page Construction */
function phraseAutorisations(){
  const s = [...MILLESIMES.I053].sort().map(an=>({an, v:E('I053',an)})).filter(o=>o.v!=null);
  if(s.length<2) return '';
  const der = s[s.length-1], pic = s.reduce((a,b)=>b.v>=a.v?b:a);
  if(pic===der) return `Les autorisations de logements atteignent leur plus haut niveau depuis ${s[0].an} : ${fmt(der.v,0)} en ${der.an}.`;
  return `Les autorisations de logements sont sous leur pic de ${pic.an} : ${fmt(pic.v,0)} cette année-là, ${fmt(der.v,0)} en ${der.an}.`;
}

/* une question par bloc ; la phrase répond en langage courant, à partir des mêmes valeurs que les cartes */
const QUESTIONS_CLES = [
  {t:'Démographie', q:'La population augmente-t-elle ?', ids:['POP','TCAM_POP'], phrase:p=>{
    const m = faceMediane('TCAM_POP',p); if(!m) return '';
    if(m.v<=0) return `NCPA ne gagne pas d'habitants : ${epFmt('TCAM_POP',m.v)} par an, contre ${epFmt('TCAM_POP',m.med)} pour la médiane.`;
    return `NCPA gagne des habitants, ${selonSens(m,'plus vite que','moins vite que','à peu près au même rythme que')} la médiane.` }},
  {t:'Pression touristique', q:'Quel est le poids du tourisme ?', ids:['TX_RS','FONC_TOUR'], phrase:p=>{
    const m = faceMediane('TX_RS',p); if(!m) return '';
    return `${m.v>50 ? "Plus d'un logement sur deux est une résidence secondaire" : `${epFmt('TX_RS',m.v)} des logements sont des résidences secondaires`}, ${selonSens(m,'davantage que','moins que','une part proche de')} la médiane.` }},
  {t:'Construction', q:'Construit-on davantage ?', ids:['AUTORISES','TCAM_LOG'], phrase:phraseAutorisations},
  {t:'Emploi', q:"Y a-t-il assez d'emplois sur place ?", ids:['ICE','CHOMAGE'], phrase:p=>{
    const i = faceMediane('ICE',p), c = faceMediane('CHOMAGE',p); if(!i || !c) return '';
    return `Il y a ${i.v<100 ? "moins d'emplois que d'actifs occupés" : "au moins autant d'emplois que d'actifs occupés"} ; le chômage est ${selonSens(c,'au-dessus de','en dessous de','proche de')} la médiane.` }},
  {t:'Revenus', q:'Quel est le niveau de vie ?', ids:['MED_SL'], phrase:p=>{
    const m = faceMediane('MED_SL',p); if(!m) return '';
    return `Le niveau de vie est ${selonSens(m,'plus élevé que','moins élevé que','proche de')} la médiane.` }},
  {t:'Finances', q:"Quelles marges financières pour l'EPCI ?", ids:['TX_EPARGNE','DESENDET'], phrase:p=>{
    const e = faceMediane('TX_EPARGNE',p), d = faceMediane('DESENDET',p); if(!e || !d) return '';
    return `NCPA épargne ${selonSens(e,'une plus grande part','une plus petite part','une part comparable')} de ses recettes que la médiane ; sa dette représente ${selonSens(d,"davantage d'années d'épargne","moins d'années d'épargne","un nombre voisin d'années d'épargne")}.` }},
  {t:'Déchets', q:'Combien de déchets collectés ?', ids:['DMA_HAB'], phrase:p=>{
    const m = faceMediane('DMA_HAB',p), dgf = epV(EP_NCPA,'DMA_DGF'); if(!m) return '';
    return `${selonSens(m,'Plus','Moins','À peu près autant')} que la médiane${dgf==null ? '' : ` ; ${fmt(dgf,0)} kg si l'on compte aussi un habitant par résidence secondaire`}.` }}
];

/* adresse de la page détaillée, réglages compris, dans la même écriture que majAdresse */
function adresseCle(id, perim){
  if(!(id in EP_IDX)) return '#communes/'+CARTES_CLES[id].page;
  return '#territoires/situer?'+(perim!==PERIM_DEFAUT ? 'perim='+perim+'&' : '')+'ind='+id;
}
function tendanceCle(t){
  if(typeof t==='string') return `<span class="cle-sans">Pas de tendance : ${t}</span>`;
  const d = t.de==null || t.a==null ? null : t.points ? t.a-t.de : t.de===0 ? null : (t.a-t.de)/Math.abs(t.de)*100;
  if(d==null) return '<span class="cle-sans">Pas de tendance : donnée absente</span>';
  const v = fmt(Math.abs(d),1), nul = v===fmt(0,1);
  return `<b>${nul ? '=' : d>0 ? '▲ +' : '▼ −'}${nul ? ' stable' : v+(t.points ? (Math.abs(d)>=2 ? ' points' : ' point') : ' %')}</b> depuis ${t.depuis}`;
}
const dateCle = iso => /^\d{4}-\d\d-\d\d$/.test(iso||'') ? iso.split('-').reverse().join('/') : null;

function carteCle(id, perim){
  const c = CARTES_CLES[id], r = id in EP_IDX ? EP_RATIO(id) : null;
  let val, per, pos, date;
  if(r){
    const m = faceMediane(id, perim), x = m && m.pct.toFixed(1);
    val = epFmt(id, epV(EP_NCPA,id)); per = r.per; date = dateCle(epSource(id).extraction);
    pos = m ? `<span class="cle-piste" aria-hidden="true"><i style="left:${x}%"></i></span>${rangTexte(m)} · médiane ${epFmt(id,m.med)}`
            : 'Position : donnée absente';
  } else {
    val = fmt(E('I053',AUT_AN),0); per = AUT_AN; date = null;
    pos = 'Pas de position : cet indicateur n\'existe pas pour les autres EPCI de la base';
  }
  const detail = adresseCle(id, perim);
  return `<article class="cle" data-cle="${id}">
    <h4>${c.l} <small>${per}</small></h4>
    <div class="cle-val">${val} <small>${c.u}</small></div>
    <div class="cle-tend">${tendanceCle(c.tend())}</div>
    <div class="cle-pos">${pos}</div>
    <div class="cle-date">${date ? 'Extraction du '+date : 'Date d\'extraction non consignée (classeur de saisie)'}</div>
    <div class="cle-actions"><a href="${detail}" aria-label="Voir le détail : ${c.l}">Voir le détail</a>${
      r && c.page ? `<a href="#communes/${c.page}" aria-label="Voir par commune : ${c.l}">Par commune</a>` : ''}
      <button type="button" data-lien="${detail}" aria-label="Copier le lien : ${c.l}">Copier le lien</button></div></article>`;
}

function pageAccueil(){
  const host = document.getElementById('ac-corps'), perim = CTX.perim;
  if(!EP){ host.innerHTML = '<p class="flag"><b>Base EPCI indisponible.</b> Les pages « De l\'intérieur » restent consultables.</p>'; return }
  host.innerHTML = QUESTIONS_CLES.map(b=>`<section class="cle-bloc${b.ids.length>1?' large':''}">
      <div class="cle-tete"><span class="eyebrow">${b.t}</span><h3>${b.q}</h3></div><p class="conclusion">${b.phrase(perim)}</p>
      <div class="cle-cartes">${b.ids.map(id=>carteCle(id, perim)).join('')}</div></section>`).join('');
}

function initAccueil(){
  document.getElementById('ac-corps').addEventListener('click', e=>{
    const b = e.target.closest('[data-lien]');
    if(b) copierLien(b, location.href.split('#')[0]+b.dataset.lien);
  });
}
