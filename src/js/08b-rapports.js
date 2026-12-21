/* ==========================================================================
   14. RAPPORTS IMPRIMABLES
   Deux rapports A4, composés à la demande et paginés ici même :
   - « Parmi les territoires » → portrait de l'intercommunalité (données internes
     agrégées et positionnement parmi les EPCI) ;
   - « De l'intérieur » → portrait des communes cochées, thèmes au choix.
   L'aperçu est le document imprimé : chaque feuille fait 210 × 297 mm et porte ses
   propres marges. À l'impression, la page CSS passe à une marge nulle : le navigateur
   n'a plus de place pour ses en-têtes et pieds (date, adresse, titre de l'onglet).
   ========================================================================== */
const rEsc = s => String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
/* valeur d'une commune, ou de l'EPCI quand c est null */
const rVal = (k,c,y) => c==null ? E(k,y) : g(k,c,y);
const rEvol = (a,b) => (a==null||b==null||!a) ? null : (b-a)/a*100;
const rMoy = (k,c,a,b) => { const v = range(a,b).map(y=>rVal(k,c,y)).filter(x=>x!=null);
  return v.length ? v.reduce((s,x)=>s+x,0)/v.length : null };
const rCumul = (k,c,a,b) => som(...range(a,b).map(y=>rVal(k,c,y)));
const rAges = c => profilAges(c==null ? PYR.ncpa : c);
const R_PYR_AN = PYR.periode ? String(PYR.periode) : '';
const R_AN_POP = range(2010,2023), R_AN_RP = [2012,2017,2023], R_AN_CST = range(2013,2025),
      R_AN_TOUR = range(2015,2026), R_AN_REV = range(2012,2021);
const R_NOM_EPCI = "Normandie-Cabourg-Pays d'Auge";
function rFmt(v, i){
  if(v==null || isNaN(v)) return '–';
  const u = i.u||'';
  return fmt(v, i.d) + (u ? (u.startsWith('%') ? ' '+u : ' '+u) : '');
}
const rVide = (h, txt) => { h.innerHTML = `<p class="r-note">${txt}</p>` };
/* hauteur des graphiques : réduite dans les fiches communales (c renseigné) */
const rH = (c, h) => c==null ? h : Math.round(h*0.75);
/* Rupture de série camping 2022 → 2023 : plusieurs campings sortent d'un coup du fichier INSEE
   (Cabourg, Varaville, Touffréville, Bavent), sans retour les années suivantes. La note est
   calculée sur les données : elle n'apparaît que si le périmètre affiché est concerné. */
function rNoteCamping(c){
  const emp = (k,y) => g('I387',k,y), nb = (k,y) => g('I386',k,y);
  const sorties = (c==null ? COM : [c])
    .map(k=>({k, d:(emp(k,2023)??0)-(emp(k,2022)??0), n:(nb(k,2022)??0)-(nb(k,2023)??0)}))
    .filter(x=>x.n>0 && x.d<0).sort((a,b)=>a.d-b.d);
  if(!sorties.length) return '';
  const d = (rVal('I387',c,2023)??0) - (rVal('I387',c,2022)??0);
  const nC = sorties.reduce((s,x)=>s+x.n, 0);
  const lieux = c==null ? ` (${sorties.map(x=>DATA.communes[x.k]).join(', ')})` : '';
  return `Rupture de série 2022 → 2023 : ${fmt(nC,0)} camping${nC>1?'s':''} sort${nC>1?'ent':''} du recensement INSEE${rEsc(lieux)}, `
    + `soit ${fmt(Math.abs(d),0)} emplacements (≈ ${fmt(Math.abs(d)*3,0)} lits) de moins. `
    + `Probable effet de source (fin de classement, changement de catégorie) plutôt que fermetures : à confirmer localement.`;
}

/* --- thèmes : indicateurs (l ≤ 34 car., c = en-tête de tableau, n = millésime) et graphiques ---
   stock : effectif additif (pas de repère EPCI sur la bande, part de l'EPCI à la place)
   sq    : échelle en racine carrée pour les effectifs très dispersés
   cle   : indicateur classé dans les graphiques « par commune »
   ek    : clé dont l'agrégat EPCI peut n'être qu'une approximation (moyenne des communes) */
const RT = [
  {id:'demo', l:'Démographie',
   src:'INSEE, recensements 2010 à 2023'+(R_PYR_AN?` ; structure par âge : recensement ${R_PYR_AN}`:''),
   ind:[
    {l:'Population municipale', c:'Population', u:'hab.', d:0, n:'2023', stock:true, sq:true, f:c=>rVal('I001',c,2023)},
    {l:'Évolution depuis 2010', c:'Évol. 2010–23', u:'%', d:1, n:'2010–2023', f:c=>rEvol(rVal('I001',c,2010), rVal('I001',c,2023))},
    {l:'Croissance annuelle moyenne', c:'Croiss./an', u:'%/an', d:2, n:'2010–2023', cle:true, f:c=>rVal('D_TVAM',c,2023)},
    {l:'Densité de population', c:'Densité', u:'hab./km²', d:0, n:'2023', sq:true, f:c=>rVal('D_DENSP',c,2023)},
    {l:'Âge médian', c:'Âge médian', u:'ans', d:1, n:R_PYR_AN, f:c=>rAges(c)?.md},
    {l:'Part des 65 ans ou plus', c:'65 ans +', u:'%', d:1, n:R_PYR_AN, f:c=>rAges(c)?.vieux}],
   gr:[
    {t:'Population municipale', s:'2010–2023, habitants', f:(h,c)=>lineChart(h,
      [{n:'Population', v:R_AN_POP.map(a=>rVal('I001',c,a)), c:C.rouge}],
      {x:R_AN_POP, zero:false, amp:0.3, legend:false, u:'hab', d:0, h:c==null?240:200})},
    {t:'Pyramide des âges', s:`${R_PYR_AN} · en % de la population`, large:true, f:(h,c)=>{
      const p = rAges(c); if(!p) return rVide(h,'Pyramide des âges non disponible.');
      pyramide(h, p, c==null ? profilAges('FRANCE') : rAges(null), c==null ? 'France' : 'EPCI', c==null ? 19 : 15) }}]},

  {id:'logement', l:'Logement', src:'INSEE, recensements 2012, 2017 et 2023',
   ind:[
    {l:'Nombre de logements', c:'Logements', u:'log.', d:0, n:'2023', stock:true, sq:true, f:c=>rVal('I039',c,2023)},
    {l:'Part des résidences secondaires', c:'% rés. second.', u:'%', d:1, n:'2023', cle:true, f:c=>rVal('D_TXRS',c,2023)},
    {l:'Part des logements vacants', c:'% vacants', u:'%', d:1, n:'2023', f:c=>rVal('D_TXVAC',c,2023)},
    {l:'Part des maisons', c:'% maisons', u:'%', d:1, n:'maisons, appartements et autres, 2023', f:c=>rap(rVal('I375',c,2023), som(rVal('I375',c,2023), rVal('I376',c,2023), rVal('I377',c,2023)), 100)},
    {l:'Évolution du parc depuis 2012', c:'Évol. parc', u:'%', d:1, n:'2012–2023', f:c=>rEvol(rVal('I039',c,2012), rVal('I039',c,2023))}],
   gr:[
    {t:'Composition du parc', s:'nombre de logements', f:(h,c)=>stackChart(h, R_AN_RP, [
      {n:'Rés. principales', v:R_AN_RP.map(a=>rVal('I040',c,a)), c:C.rouge},
      {n:'Rés. secondaires', v:R_AN_RP.map(a=>rVal('I041',c,a)), c:C.vertF},
      {n:'Vacants', v:R_AN_RP.map(a=>rVal('I042',c,a)), c:C.or}], {u:'logements', h:rH(c,230)})},
    {t:'Maisons et appartements', s:'nombre de logements', f:(h,c)=>stackChart(h, R_AN_RP, [
      {n:'Maisons', v:R_AN_RP.map(a=>rVal('I375',c,a)), c:C.maree},
      {n:'Appartements', v:R_AN_RP.map(a=>rVal('I376',c,a)), c:C.prune},
      {n:'Autres', v:R_AN_RP.map(a=>rVal('I377',c,a)), c:C.ardoise}], {u:'logements', h:rH(c,230)})}]},

  {id:'construction', l:'Construction neuve', src:'SDES, Sitadel2 : autorisations 2013–2025, mises en chantier 2013–2024. Une année sans donnée n\'est jamais estimée.',
   ind:[
    {l:'Logements autorisés', c:'Autorisés 2016–25', u:'log.', d:0, n:'cumul 2016–2025', stock:true, sq:true, f:c=>rCumul('I053',c,2016,2025)},
    {l:'Autorisés pour 1 000 habitants', c:'Autor./1 000 hab.', u:'', d:1, n:'moyenne annuelle 2019–2025', cle:true, f:c=>rMoy('D_AUT1K',c,2019,2025)},
    {l:'Logements commencés', c:'Commencés 2015–24', u:'log.', d:0, n:'cumul 2015–2024', stock:true, sq:true, f:c=>rCumul('I054',c,2015,2024)},
    {l:'Commencés / autorisés', c:'Commencés ÷ autor.', u:'%', d:0, n:'flux cumulés 2015–2024', f:c=>rap(rCumul('I054',c,2015,2024), rCumul('I053',c,2015,2024), 100)}],
   gr:[
    {t:'Logements autorisés et commencés', s:'par an', large:true, f:(h,c)=>lineChart(h, [
      {n:'Autorisés', v:R_AN_CST.map(a=>rVal('I053',c,a)), c:C.rouge},
      {n:'Commencés', v:R_AN_CST.map(a=>rVal('I054',c,a)), c:C.maree}], {x:R_AN_CST, u:'logements', d:0, h:rH(c,220)})}]},

  {id:'emploi', l:'Emploi et activité', src:'INSEE, recensements 2012, 2017 et 2023',
   ind:[
    {l:'Emplois au lieu de travail', c:'Emplois', u:'emplois', d:0, n:'2023', stock:true, sq:true, f:c=>rVal('I095',c,2023)},
    {l:"Concentration d'emploi", c:'Concentr. emploi', u:'', d:0, n:'emplois pour 100 actifs occupés résidants, 2023', cle:true, f:c=>rVal('I096',c,2023)},
    {l:"Taux d'activité des 15–64 ans", c:"Taux d'activité", u:'%', d:1, n:'2023', f:c=>rVal('I092',c,2023)},
    {l:'Taux de chômage', c:'Chômage', u:'%', d:1, n:'au sens du recensement, 2023', f:c=>rVal('I097',c,2023)},
    {l:'Temps partiel des salariés', c:'Temps partiel', u:'%', d:1, n:'au lieu de travail, 2023', f:c=>rVal('I383',c,2023)}],
   gr:[
    {t:'Activité, emploi, chômage', s:'en %', f:(h,c)=>lineChart(h, [
      {n:"Taux d'activité", v:R_AN_RP.map(a=>rVal('I092',c,a)), c:C.maree},
      {n:"Taux d'emploi", v:R_AN_RP.map(a=>rVal('I093',c,a)), c:C.vertF},
      {n:'Chômage', v:R_AN_RP.map(a=>rVal('I097',c,a)), c:C.rouge}], {x:R_AN_RP, u:'%', d:1, h:rH(c,230)})},
    {t:'Emplois et actifs occupés', s:'effectifs', f:(h,c)=>lineChart(h, [
      {n:'Emplois locaux', v:R_AN_RP.map(a=>rVal('I095',c,a)), c:C.rouge},
      {n:'Actifs occupés résidants', v:R_AN_RP.map(a=>rVal('I380',c,a)), c:C.maree}], {x:R_AN_RP, u:'personnes', d:0, h:rH(c,230)})}]},

  {id:'tourisme', l:"Capacité d'accueil", src:"INSEE, hébergement touristique 2015–2026 et recensement 2023. Capacité théorique : 2 lits par chambre d'hôtel, 3 par emplacement de camping, 5 par résidence secondaire ; elle ne mesure pas la fréquentation.",
   ind:[
    {l:"Capacité d'accueil théorique", c:'Capacité (lits)', u:'lits', d:0, n:'marchands et résidences secondaires, 2023', stock:true, sq:true, f:c=>rVal('D_LITS',c,2023)},
    {l:'Lits marchands', c:'Lits marchands', u:'lits', d:0, n:'hôtels, campings, autres, 2023', stock:true, sq:true, f:c=>rVal('D_LITSM',c,2023)},
    {l:'Lits en résidences secondaires', c:'Lits rés. second.', u:'lits', d:0, n:'5 lits par résidence, 2023', stock:true, sq:true, f:c=>rVal('D_LITSN',c,2023)},
    {l:'Lits par habitant permanent', c:'Lits / habitant', u:'', d:2, n:'indice de pression, 2023', cle:true, f:c=>rVal('D_PRESS',c,2023)},
    {l:'Part marchande de la capacité', c:'% marchand', u:'%', d:0, n:'2023', f:c=>rap(rVal('D_LITSM',c,2023), rVal('D_LITS',c,2023), 100)}],
   gr:[
    {t:'Lits marchands par type', s:'2015–2026', large:true, f:(h,c)=>{
      const cou = [
        {n:'Camping (× 3)', v:R_AN_TOUR.map(a=>mult(rVal('I387',c,a),3)), c:C.vertF},
        {n:'Hôtellerie (× 2)', v:R_AN_TOUR.map(a=>mult(rVal('I385',c,a),2)), c:C.rouge},
        {n:'Autres hébergements collectifs', v:R_AN_TOUR.map(a=>rVal('I390',c,a)), c:C.maree}];
      if(!cou.some(k=>k.v.some(v=>v>0))) return rVide(h, 'Aucun hébergement marchand recensé de 2015 à 2026.');
      stackChart(h, R_AN_TOUR, cou, {u:'lits', h:rH(c,220)});
      const note = rNoteCamping(c);
      if(note){ const p = document.createElement('p'); p.className = 'r-note'; p.innerHTML = note; h.appendChild(p) } }}]},

  {id:'revenus', l:'Revenus', src:"INSEE, Filosofi 2012–2021 (communes). Les petites communes n'ont pas toujours de chiffre publié (secret statistique). Les valeurs EPCI marquées ≈ sont des moyennes pondérées des communes renseignées.",
   ind:[
    {l:'Revenu médian par UC', c:'Revenu médian', u:'€/an', d:0, n:'2021', ek:'I073', cle:true, f:c=>rVal('I073',c,2021)},
    {l:'Taux de pauvreté', c:'Pauvreté', u:'%', d:1, n:'seuil de 60 %, 2021', ek:'I075', f:c=>rVal('I075',c,2021)},
    {l:'Ménages fiscaux imposés', c:'Ménages imposés', u:'%', d:1, n:'2021', ek:'I079', f:c=>rVal('I079',c,2021)},
    {l:'Rapport interdécile D9 / D1', c:'D9 / D1', u:'', d:1, n:'2021', ek:'I074', f:c=>rVal('I074',c,2021)}],
   gr:[
    {t:'Revenu médian disponible par unité de consommation', s:'2012–2021, €/an', large:true, f:(h,c)=>{
      const moy = {n:'Moyenne pondérée des communes ≈', v:R_AN_REV.map(a=>E('I073',a)), c:C.ardoise, dash:'4 3'};
      const series = c==null ? [
          {...moy, c:C.rouge, dash:''},
          {n:'Commune la plus élevée', v:R_AN_REV.map(a=>{const t=vals('I073',a); return t.length?Math.max(...t.map(o=>o.v)):null}), c:C.maree, dash:'4 3'},
          {n:'Commune la plus basse', v:R_AN_REV.map(a=>{const t=vals('I073',a); return t.length?Math.min(...t.map(o=>o.v)):null}), c:C.ardoise, dash:'4 3'}]
        : [{n:NOM(c), v:R_AN_REV.map(a=>g('I073',c,a)), c:C.rouge}, moy];
      if(!series[0].v.some(v=>v!=null)) return rVide(h, "Pas de revenu médian publié pour cette commune (secret statistique).");
      lineChart(h, series, {x:R_AN_REV, zero:false, amp:0.3, u:'€/an', d:0, h:rH(c,220)}) }}]}
];
const R_IDS = RT.map(t=>t.id);

/* --- position d'une commune parmi les 38 ------------------------------------- */
const R_STATS = new Map();
function rStats(i){
  if(R_STATS.has(i)) return R_STATS.get(i);
  const vs = COM.map(c=>({c, v:i.f(c)})).filter(o=>o.v!=null && !isNaN(o.v));
  const tri = vs.map(o=>o.v).sort((a,b)=>a-b), n = tri.length;
  const st = {vs, n, min:tri[0], max:tri[n-1], med:n ? (tri[(n-1)>>1]+tri[n>>1])/2 : null, e:i.f(null)};
  R_STATS.set(i, st); return st;
}
const rRang = (i,c) => { const v = i.f(c); return v==null ? null : 1 + rStats(i).vs.filter(o=>o.v>v).length };
const rApprox = i => !!(i.ek && estApprox(i.ek, 2021));

/* Une ligne par indicateur : les 38 communes en points gris, la commune en rouge,
   l'ensemble de l'EPCI en trait noir (taux et ratios seulement). */
function rBandes(T, c){
  const W = 680, xl = 206, x0 = 220, x1 = 476, xt = 492, hL = 30, H = T.ind.length*hL + 4;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${rEsc(NOM(c))} parmi les communes de l'EPCI : ${rEsc(T.l)}">`;
  T.ind.forEach((i,k)=>{
    const st = rStats(i), v = i.f(c), y = k*hL + 15, rel = !i.stock;
    let lo = st.min, hi = st.max;
    if(rel && st.e!=null && st.n){ lo = Math.min(lo, st.e); hi = Math.max(hi, st.e) }
    const tr = i.sq ? (x=>Math.sqrt(Math.max(0,x))) : (x=>x), a = tr(lo), b = tr(hi);
    const X = x => (x0 + (b>a ? (tr(x)-a)/(b-a) : .5)*(x1-x0)).toFixed(1);
    s += `<text x="${xl}" y="${y+1}" text-anchor="end" font-size="11.5" fill="${C.encre}">${rEsc(i.l)}</text>`;
    if(i.n) s += `<text x="${xl}" y="${y+13}" text-anchor="end" font-size="9.5" fill="${C.ardoise}">${rEsc(i.n.length>44 ? i.n.slice(0,43)+'…' : i.n)}</text>`;
    s += `<line x1="${x0}" x2="${x1}" y1="${y}" y2="${y}" stroke="${C.trait}" stroke-width="5" stroke-linecap="round"/>`;
    if(st.n){
      st.vs.forEach(o=>{ if(o.c!==c) s += `<circle cx="${X(o.v)}" cy="${y}" r="3.3" fill="#ABA597" fill-opacity=".7"/>` });
      if(rel && st.e!=null) s += `<line x1="${X(st.e)}" x2="${X(st.e)}" y1="${y-9}" y2="${y+9}" stroke="${C.encre}" stroke-width="2.2"/>`;
      s += `<text x="${x0}" y="${y+17}" font-size="9" fill="${C.ardoise}">${rEsc(fmt(lo,i.d))}</text>` +
           `<text x="${x1}" y="${y+17}" text-anchor="end" font-size="9" fill="${C.ardoise}">${rEsc(fmt(hi,i.d))}</text>`;
    }
    if(v!=null) s += `<circle cx="${X(v)}" cy="${y}" r="6.2" fill="${C.rouge}" stroke="#fff" stroke-width="1.6"/>`;
    else s += `<rect x="${(x0+x1)/2-48}" y="${y-11}" width="96" height="22" rx="3" fill="#fff"/><text x="${(x0+x1)/2}" y="${y+4}" text-anchor="middle" font-size="10.5" fill="${C.ardoise}">non disponible</text>`;
    const rg = rRang(i,c);
    const ref = !rel ? (v!=null && st.e ? `${fmt(v/st.e*100,1)} % de l'EPCI` : '')
      : st.e!=null ? `EPCI${rApprox(i)?' ≈':''} ${rFmt(st.e,i)}` : '';
    s += `<text x="${xt}" y="${y+2}" font-size="13" font-weight="700" fill="${C.encre}">${rEsc(rFmt(v,i))}</text>` +
         `<text x="${xt}" y="${y+15}" font-size="9.5" fill="${C.ardoise}">${rg?`${rg}${rg===1?'re':'e'} sur ${st.n}`:''}${rg&&ref?' · ':''}${rEsc(ref)}</text>`;
  });
  return s + '</svg>';
}
const R_LEGENDE_BANDES = `<div class="r-leg"><span><i style="background:${C.rouge}"></i>la commune</span>
  <span><i style="background:#ABA597"></i>les autres communes de l'EPCI</span>
  <span><i class="trait"></i>ensemble de l'EPCI</span><span>classement : 1<sup>re</sup> = valeur la plus élevée</span></div>`;

/* --- carte des communes (contours embarqués) ------------------------------- */
let R_GEO = null;
function rGeo(){
  if(R_GEO!==null) return R_GEO;
  const G = typeof GEO_NCPA!=='undefined' ? GEO_NCPA : null;
  if(!G || !G.features) return (R_GEO = false);
  const polys = f => f.geometry.type==='Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  let x0=Infinity, x1=-Infinity, y0=Infinity, y1=-Infinity;
  G.features.forEach(f=>polys(f).forEach(p=>p[0].forEach(([x,y])=>{
    x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y) })));
  const k = Math.cos((y0+y1)/2*Math.PI/180), W = 1000, H = Math.round(W*(y1-y0)/((x1-x0)*k));
  const P = ([x,y]) => [(x-x0)/(x1-x0)*W, (y1-y)/(y1-y0)*H];
  R_GEO = {W, H, f:G.features.map(f=>{
    let d = '', grand = null, aire = -1;
    polys(f).forEach(p=>{
      p.forEach(r=>{ let prec = '';
        d += r.map((pt,i)=>{ const q = P(pt).map(z=>Math.round(z)).join(','); if(q===prec) return ''; prec = q; return (i?'L':'M')+q }).join('')+'Z' });
      const xs = p[0].map(P), ar = (Math.max(...xs.map(q=>q[0]))-Math.min(...xs.map(q=>q[0])))*(Math.max(...xs.map(q=>q[1]))-Math.min(...xs.map(q=>q[1])));
      if(ar>aire){ aire = ar; grand = xs }
    });
    return {c:String(f.properties.code_insee), d,
            cx:grand.reduce((s,q)=>s+q[0],0)/grand.length, cy:grand.reduce((s,q)=>s+q[1],0)/grand.length};
  })};
  return R_GEO;
}
/* Le fond des 38 communes est déclaré une seule fois dans la page (<defs>) et repris par
   <use> sur chaque carte : 38 fiches ne répètent pas 38 fois les contours. */
function rDefsCarte(){
  const G = rGeo(); if(!G || typeof document.body==='undefined' || document.getElementById('r-fond')?.tagName) return;
  const d = document.createElement('div');
  d.innerHTML = `<svg class="r-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs><g id="r-fond">${G.f.map(f=>`<path d="${f.d}"/>`).join('')}</g></defs></svg>`;
  document.body.appendChild(d.firstChild);
}
/* sel : codes surlignés ; px : largeur d'affichage, pour des traits et des noms lisibles ;
   noms : true (communes surlignées) ou liste de codes à nommer */
function rCarte(sel, px, noms, fond){
  const G = rGeo(); if(!G) return '';
  rDefsCarte();
  const fs = (10.5*G.W/px).toFixed(1), sw = (1.1*G.W/px).toFixed(1);
  let s = `<svg class="r-carte" viewBox="0 0 ${G.W} ${G.H}" role="img" aria-label="Carte des communes de l'EPCI">` +
    `<use href="#r-fond" fill="${fond||'#E3DFD5'}" stroke="#fff" stroke-width="${sw}" stroke-linejoin="round"/>`;
  G.f.forEach(f=>{ if(sel.has(f.c)) s += `<path d="${f.d}" fill="${C.rouge}" fill-opacity=".85" stroke="#fff" stroke-width="${sw}" stroke-linejoin="round"/>` });
  const nommees = noms===true ? sel : new Set(noms||[]);
  /* noms posés au centre de la commune, décalés en hauteur s'ils en chevauchent un autre */
  const poses = [];
  G.f.filter(f=>nommees.has(f.c)).sort((a,b)=>a.cy-b.cy).forEach(f=>{
    const nom = NOM(f.c), l = nom.length*fs*0.56, h = fs*1.15;
    let y = f.cy;
    const gene = y => poses.some(q=>Math.abs(q.x-f.cx) < (q.l+l)/2 && Math.abs(q.y-y) < h);
    for(let k=1; gene(y) && k<8; k++) y = f.cy + (k%2 ? 1 : -1)*Math.ceil(k/2)*h;
    poses.push({x:f.cx, y, l});
    s += `<text x="${f.cx.toFixed(0)}" y="${y.toFixed(0)}" text-anchor="middle" font-size="${fs}" font-weight="600" fill="${C.encre}" stroke="#fff" stroke-width="${(fs/3.5).toFixed(1)}" paint-order="stroke">${rEsc(nom)}</text>` });
  return s + '</svg>';
}

/* --- blocs, mise en page et pagination --------------------------------------
   Un bloc = {parts:[html | {t, s, f} | {cols:[...]}], saut} ; un bloc n'est jamais coupé :
   s'il déborde de la feuille, il passe entière à la suivante. */
function rMonte(parts, hotes){
  const d = document.createElement('div');
  parts.forEach(p=>{
    if(typeof p==='string'){ const e = document.createElement('div'); e.innerHTML = p; d.appendChild(e) }
    else if(p.cols){ const e = rMonte(p.cols.map(q=>({...q, col:true})), hotes); e.className = 'r-cols'; d.appendChild(e) }
    else {
      const e = document.createElement('div'); e.className = 'r-graphe';
      e.innerHTML = `<div class="r-gt">${rEsc(p.t)}${p.s?` <span>${rEsc(p.s)}</span>`:''}</div>`;
      const h = document.createElement('div'); e.appendChild(h); d.appendChild(e);
      hotes.push([h, p.f, p.col ? 'demi' : 'plein']);
    }
  });
  return d;
}
/* Place les blocs feuille après feuille. Avec fin(n, avancement), la mise en page se fait par
   tranches de 40 ms pour que l'aperçu reste réactif ; une nouvelle mise en page du même
   document interrompt la précédente. Sans fin, elle est faite d'un trait (tests). */
/* le bloc dépasse-t-il le bas de la feuille ? À l'impression, les lignes de tableau sortent
   environ 3 % plus hautes qu'à l'écran (les graphiques SVG, eux, gardent leur hauteur) :
   la marge réservée est proportionnelle à la hauteur des tableaux de la feuille. */
function rDeborde(corps, d){
  if(!d.getBoundingClientRect) return false;
  const tableaux = [...corps.querySelectorAll('table')].reduce((s,x)=>s+x.offsetHeight, 0);
  return d.getBoundingClientRect().bottom > corps.getBoundingClientRect().bottom - 6 - tableaux*0.04;
}
function rPagine(doc, blocs, numeroter, fin){
  doc.innerHTML = '';
  const jeton = doc.rJeton = (doc.rJeton||0) + 1;
  const feuilles = [], largeurs = {}; let corps = null, k = 0;
  const nouvelle = () => {
    const f = document.createElement('div'); f.className = 'feuille';
    corps = document.createElement('div'); corps.className = 'feuille-corps';
    f.appendChild(corps); doc.appendChild(f); feuilles.push(f);
  };
  const place = b => {
    if(!corps || (b.saut && corps.children.length)) nouvelle();
    const hotes = [], d = rMonte(b.parts, hotes);
    d.className = 'r-bloc'+(b.cls?' '+b.cls:'');
    corps.appendChild(d);
    /* largeur des graphiques mesurée une fois par gabarit (pleine largeur ou demi-colonne) :
       on évite de recalculer la mise en page de tout le document à chaque graphique */
    hotes.forEach(([h,f,col])=>{
      const w = largeurs[col] ?? (largeurs[col] = h.clientWidth);
      if(w) Object.defineProperty(h, 'clientWidth', {value:w, configurable:true});
      f(h);
    });
    if(corps.children.length>1 && rDeborde(corps, d)){
      corps.removeChild(d); nouvelle(); corps.appendChild(d);
    }
  };
  const termine = () => {
    if(numeroter && feuilles.length>1) feuilles.forEach((f,i)=>{
      const p = document.createElement('div'); p.className = 'feuille-pied'; p.textContent = `${i+1} / ${feuilles.length}`;
      f.appendChild(p);
    });
    return feuilles.length;
  };
  if(!fin){ blocs.forEach(place); return termine() }
  const etape = () => {
    if(doc.rJeton!==jeton) return;                     // une mise en page plus récente a pris le relais
    if(doc.offsetParent===null){ doc.rIncomplet = true; return }   // page quittée : reprise au retour
    const t0 = Date.now();
    while(k<blocs.length && Date.now()-t0<40) place(blocs[k++]);
    if(k<blocs.length){ fin(null, k/blocs.length); setTimeout(etape, 0) }
    else { doc.rIncomplet = false; fin(termine(), 1) }
  };
  doc.rIncomplet = true;
  etape();
  return null;
}
/* graphiques d'un thème : les « larges » sur toute la largeur, les autres deux par deux */
function rGraphes(T, c){
  const out = [], file = [];
  const vide = () => { if(file.length) out.push({parts:[file.length===2 ? {cols:file.splice(0)} : file.splice(0)[0]]}) };
  T.gr.forEach(gr=>{
    const p = {t:gr.t, s:gr.s, f:h=>gr.f(h,c)};
    if(gr.large){ vide(); out.push({parts:[p]}) }
    else { file.push(p); if(file.length===2) vide() }
  });
  vide();
  return out;
}
const rTuile = (l, v, n) => `<div class="r-kpi"><div class="l">${l}</div><div class="v">${v}</div>${n?`<div class="n">${n}</div>`:''}</div>`;
const rTitre = (t, src) => `<h2 class="r-sec">${rEsc(t)}</h2>${src?`<p class="r-src">${rEsc(src)}</p>`:''}`;

/* ==========================================================================
   Rapport EPCI
   ========================================================================== */
function rRuban(){
  const y = AN_REF, pop = E('I001',y), lm = E('D_LITSM',y), ln = E('D_LITSN',y), lt = som(lm,ln), tot = som(pop,lt);
  if(pop==null || lt==null) return '';
  const W = 680, L = 168, w = W-L-92, bh = 24, pas = 42, sc = v => v/tot*w;
  const lignes = [['Habitants permanents', `recensement ${y}`, [[pop,C.rouge]], pop, 'personnes'],
    ["Lits d'accueil", 'marchands et diffus', [[ln,C.vertF],[lm,C.maree]], lt, 'lits'],
    ['Habitants + lits', 'pleine occupation théorique', [[pop,C.rouge],[ln,C.vertF],[lm,C.maree]], tot, 'personnes']];
  let s = `<svg viewBox="0 0 ${W} ${3*pas+26}" role="img" aria-label="Population permanente et capacité d'accueil">`;
  lignes.forEach(([lab, sous, segs, v, u], k)=>{
    const y0 = k*pas + 4; let x = L;
    s += `<text x="${L-10}" y="${y0+11}" text-anchor="end" font-size="12" font-weight="700" fill="${C.encre}">${lab}</text>` +
         `<text x="${L-10}" y="${y0+24}" text-anchor="end" font-size="10" fill="${C.ardoise}">${sous}</text>` +
         `<rect x="${L}" y="${y0}" width="${w}" height="${bh}" rx="3" fill="${C.sable}"/>`;
    segs.forEach(([sv,col])=>{ s += `<rect x="${x.toFixed(1)}" y="${y0}" width="${sc(sv).toFixed(1)}" height="${bh}" fill="${col}"/>`; x += sc(sv) });
    s += `<text x="${L+w+8}" y="${y0+12}" font-size="13" font-weight="700" fill="${C.encre}">${fmt(v,0)}</text>` +
         `<text x="${L+w+8}" y="${y0+24}" font-size="10" fill="${C.ardoise}">${u}</text>`;
  });
  const yl = 3*pas+16;
  [[C.rouge,'Habitants permanents'],[C.vertF,`Lits en résidences secondaires (${fmt(ln,0)})`],[C.maree,`Lits marchands (${fmt(lm,0)})`]]
    .reduce((x,[col,lab])=>{ s += `<rect x="${x}" y="${yl-9}" width="11" height="11" rx="2" fill="${col}"/><text x="${x+16}" y="${yl}" font-size="10.5" fill="${C.ardoise}">${lab}</text>`;
      return x + 16 + lab.length*5.4 + 20 }, L);
  return s + `</svg><p class="r-mult">× ${fmt(rap(tot,pop,1),1)} <span>la population permanente, si tous les lits étaient occupés</span></p>`;
}

function rGardeEPCI(){
  const y = AN_REF, pop = E('I001',y), an = dernierRevenuEPCI();
  return `<div class="r-garde">
    <div class="r-eyebrow">Observatoire NCPA · portrait de territoire</div>
    <h1 class="r-h1">${R_NOM_EPCI}</h1>
    <p class="r-sous">Communauté de communes · ${COM.length} communes · ${fmt(pop,0)} habitants en ${y}</p>
    <div class="r-garde-carte">${rCarte(new Set(), 520, vals('I001',y).sort((a,b)=>b.v-a.v).slice(0,6).map(o=>o.c), C.mareeC)}</div>
    <div class="r-kpis">
      ${rTuile('Population', fmt(pop,0), `${(E('I001',2010)&&pop)?(pop>=E('I001',2010)?'+':'')+fmt(rEvol(E('I001',2010),pop),1)+' % depuis 2010':''}`)}
      ${rTuile('Superficie', fmt(SUP_EPCI,0)+' km²', `${fmt(E('D_DENSP',y),0)} hab./km²`)}
      ${rTuile('Logements', fmt(E('I039',y),0), `${fmt(E('D_TXRS',y),1)} % de résidences secondaires`)}
      ${rTuile("Capacité d'accueil", fmt(E('D_LITS',y),0)+' lits', `${fmt(E('D_PRESS',y),2)} lit par habitant permanent`)}
      ${rTuile('Emplois', fmt(E('I095',y),0), `${fmt(E('I096',y),0)} pour 100 actifs occupés résidants`)}
      ${rTuile('Chômage', fmt(E('I097',y),1)+' %', 'au sens du recensement')}
      ${rTuile('Niveau de vie médian', an==null?'–':fmt(E('I073',an),0)+' €', an==null?'':`par an et par UC · INSEE ${an}`)}
      ${rTuile('Logements autorisés', fmt(E('I053',2024),0), `en 2024 · ${fmt(rCumul('I053',null,2016,2025)/10,0)} par an depuis 2016`)}
    </div>
    <p class="r-note">Recensement ${y} sauf mention contraire. Les données de chaque thème et leurs sources sont détaillées dans les pages suivantes.</p>
  </div>`;
}

function rThemeEPCI(T, cfg){
  const blocs = [];
  let tuiles = T.ind.map(i=>rTuile(i.l, rFmt(i.f(null),i), (rApprox(i)?'≈ communes renseignées · ':'')+(i.n||'')));
  if(T.id==='revenus'){
    const an = dernierRevenuEPCI();
    if(an!=null) tuiles = [rTuile('Niveau de vie médian EPCI', rFmt(E('I073',an),{u:'€/an',d:0}), `INSEE Filosofi 2, ${an}, valeur publiée`),
      rTuile('Taux de pauvreté EPCI', rFmt(E('I075',an),{u:'%',d:1}), `INSEE Filosofi 2, ${an}, valeur publiée`), ...tuiles];
  }
  blocs.push({saut:true, parts:[rTitre(T.l, T.src) + `<div class="r-kpis r-kpis-3">${tuiles.join('')}</div>`]});
  if(cfg.graphes) blocs.push(...rGraphes(T, null));
  if(cfg.detail){
    const i = T.ind.find(x=>x.cle), st = rStats(i);
    const items = st.vs.map(o=>({n:NOM(o.c), v:o.v})).sort((a,b)=>b.v-a.v);
    blocs.push({parts:[{t:`${i.l} par commune`, s:i.n+(st.n<COM.length?` · ${st.n} communes renseignées`:''),
      f:h=>barRank(h, items, {u:i.u, d:i.d, rowH:15, c:C.maree, l:150,
        ...(st.e!=null ? {rule:st.e, ruleLab:'EPCI'+(rApprox(i)?' ≈':'')} : {})})}]});
  }
  return blocs;
}

function rPositionnement(cfg){
  const blocs = [];
  if(!EP){ blocs.push({saut:true, parts:[rTitre('Parmi les intercommunalités') + '<p class="r-note">Base EPCI indisponible dans cette version.</p>']}); return blocs }
  const perim = CTX.perim, membres = epMembres(perim), lib = epLibPerim(perim), n = membres.length;
  const intro = `<p class="r-intro">Comparaison avec les ${fmt(n,0)} EPCI du périmètre « ${rEsc(lib)} », sur des indicateurs calculés de la même façon pour toute la France (INSEE, OFGL, ADEME). Rang 1 = valeur la plus élevée.</p>`;
  let premier = true;
  const tete = () => { if(!premier) return ''; premier = false; return rTitre('Parmi les intercommunalités') + intro };
  if(cfg.synthese){
    const msgs = messagesSynthese(perim);
    blocs.push({saut:true, parts:[tete() + `<h3 class="r-h3">Ce qui distingue NCPA</h3>` + profilSynthese(msgs) +
      `<p class="r-note">Chaque point situe NCPA dans le périmètre pour l'indicateur où elle se distingue le plus dans le thème. Ni le haut ni le bas ne sont « mieux ».</p>`]});
    blocs.push({parts:[`<div class="r-messages">` + msgs.map(m=>`<div class="r-message"><b class="t">${rEsc(m.theme)}</b>
      <span><b>${epFmt(m.r.id, m.rg.v)}</b>, ${rEsc(m.r.l.charAt(0).toLowerCase()+m.r.l.slice(1))} : ${rangTexte(m.rg)} (médiane ${epFmt(m.r.id, m.st.med)}). <small>${rEsc(m.r.per)} · ${positionTexte(m.rg.pct)}</small></span></div>`).join('') + '</div>']});
    const f = epFaceAgglo(), G = EP.groupes;
    const cles = ['ICE','EQUIP_STRUCT','MED_SPE','DENS','TRAV_COM'].filter(id=>id in EP_IDX);
    blocs.push({parts:[`<h3 class="r-h3">Fonctionne-t-elle comme une agglomération ?</h3>
      <p class="r-intro">Sur ${f.compares} indicateurs de territoire, NCPA est plus proche de la médiane des communautés d'agglomération pour <b>${f.cotesCA}</b> et de celle des communautés de communes pour <b>${f.compares-f.cotesCA}</b> (EPCI de 25 000 à 80 000 habitants).</p>
      <table class="r-table"><thead><tr><th class="txt">Indicateur</th><th>NCPA</th><th>Médiane CA</th><th>Médiane CC</th><th class="txt">Plus proche</th></tr></thead><tbody>` +
      cles.map(id=>ligneAgglo(f.lignes.find(x=>x.id===id))).join('') +
      `</tbody></table><p class="r-note">${rEsc(G.ca)} : ${f.nca} EPCI ; ${rEsc(G.cc)} : ${f.ncc} EPCI.</p>`]});
  }
  if(cfg.jumeaux){
    const jum = epJumeaux('france', null, 8);
    blocs.push({saut:premier, parts:[tete() + `<h3 class="r-h3">Les EPCI qui lui ressemblent le plus</h3>
      <p class="r-intro">Profil du territoire (démographie, logement, économie, rayonnement, tourisme, revenus), finances, intégration et déchets exclus, France entière. Plus l'écart est faible, plus les profils se ressemblent ; deux EPCI tirés au hasard sont à 1,3 environ.</p>
      <table class="r-table"><thead><tr><th>Rang</th><th class="txt">EPCI</th><th class="txt">Département</th><th>Population</th><th>Écart</th><th class="txt">Le plus proche sur</th></tr></thead><tbody>` +
      jum.map((j,k)=>{ const e = EP.epci[j.siren];
        return `<tr><td>${k+1}</td><td class="txt"><b>${rEsc(e.n)}</b></td><td class="txt">${rEsc(e.dep)}</td><td>${fmt(e.pop,0)}</td><td>${fmt(j.d,2)}</td>
          <td class="txt r-petit">${j.proches.map(id=>rEsc(EP_RATIO(id).c)).join(', ')}</td></tr>` }).join('') + '</tbody></table>']});
  }
  EP_THEMES.filter(t=>cfg.comp.has(t)).forEach(t=>{
    const lignes = EP_RATIOS.filter(r=>r.t===t).map(r=>{
      const st = epStats(r.id, membres), rg = epRang(r.id, EP_NCPA, membres);
      return `<tr><td class="txt"><b>${rEsc(r.c)}</b><small>${rEsc(r.per||'')}</small></td>
        <td class="r-v">${epFmtOuMention(EP_NCPA, r.id)}</td><td>${epFmt(r.id, st.med)}</td>
        <td>${rg ? `${ordinal(rg.rang)} / ${fmt(rg.n,0)}` : '–'}</td>
        <td class="r-bande">${st.n ? bande(r.id, st, [{v:rg?.v, c:C.rouge}]) : ''}</td></tr>`;
    }).join('');
    const extra = t==='Service déchets' ? `<p class="r-intro">${rEsc(epLigneService(EP_NCPA))}</p>` : '';
    blocs.push({saut:premier, parts:[tete() + `<h3 class="r-h3">${rEsc(t)}</h3>${extra}
      <table class="r-table"><thead><tr><th class="txt">Indicateur</th><th>NCPA</th><th>Médiane</th><th>Rang</th><th class="txt">Répartition des EPCI du périmètre</th></tr></thead><tbody>${lignes}</tbody></table>` +
      (themeNote(t) ? `<p class="r-note">${rEsc(themeNote(t))}</p>` : '')]});
  });
  if(blocs.length) blocs.push({parts:[`<p class="r-note">Lecture des répartitions : histogramme des EPCI du périmètre (2 % extrêmes de chaque côté écartés), médiane en tirets, NCPA en rouge.</p>`]});
  return blocs;
}

function rSources(epci){
  const l = Object.values(DATA.sources).map(s=>`<li>${rEsc(s.s)}${s.p?` (${rEsc(s.p)})`:''}</li>`);
  if(R_PYR_AN && PYR.source) l.push(`<li>Structure par âge : INSEE, recensement ${rEsc(R_PYR_AN)}</li>`);
  if(epci && EP) Object.values(EP.sources||{}).forEach(s=>l.push(`<li>${rEsc(s.l)} (extraction du ${rEsc(s.extraction||'–')})</li>`));
  l.push('<li>Contours communaux et superficies : IGN</li>');
  return {saut:false, cls:'r-fin', parts:[`<h2 class="r-sec">Sources et conventions</h2><ul class="r-sources">${l.join('')}</ul>
    <p class="r-note">Une valeur absente est notée « – » : elle n'est jamais remplacée par zéro. Les effectifs du recensement d'un millésime sans observation peuvent être repris du dernier recensement ; les flux annuels (construction, hébergement) et les revenus ne le sont jamais. La capacité d'accueil est une capacité théorique, pas une mesure de fréquentation.</p>`]};
}

function rBlocsEPCI(cfg){
  const blocs = [{parts:[rGardeEPCI()]}];
  blocs.push({parts:[`<h3 class="r-h3">Population permanente et capacité d'accueil, ${AN_REF}</h3>` + rRuban()]});
  if(cfg.graphes) blocs.push({parts:[rTitre('Poids des communes', `Part de chaque commune dans le total de l'EPCI, ${AN_REF}`),
    {t:'Qui pèse quoi dans l\'EPCI ?', s:R_EXPORT ? 'les trois premières communes en couleur ; survolez ou cliquez une commune' : 'les trois premières communes en couleur, les autres regroupées', f:h=>concentration(h, AN_REF, {fige:!R_EXPORT})}]});
  RT.filter(t=>cfg.themes.has(t.id)).forEach(t=>blocs.push(...rThemeEPCI(t, cfg)));
  blocs.push(...rPositionnement(cfg));
  blocs.push(rSources(true));
  return blocs;
}

/* ==========================================================================
   Rapport communes
   ========================================================================== */
function rTableau(T, sel){
  const tete = `<tr><th class="txt">Commune</th>${T.ind.map(i=>`<th>${rEsc(i.c)}${i.u?`<small>${rEsc(i.u)}</small>`:''}</th>`).join('')}</tr>`;
  const ligne = (nom, f, cls) => `<tr${cls?` class="${cls}"`:''}><td class="txt">${nom}</td>${T.ind.map(i=>`<td>${fmt(f(i),i.d)}</td>`).join('')}</tr>`;
  return `<table class="r-table r-comp"><thead>${tete}</thead><tbody>` +
    sel.map(c=>ligne(rEsc(NOM(c)), i=>i.f(c))).join('') +
    ligne(`Ensemble de l'EPCI${T.ind.some(rApprox)?' ≈':''}`, i=>i.f(null), 'r-ref') +
    ligne(`Médiane des ${COM.length} communes`, i=>rStats(i).med, 'r-ref r-med') + '</tbody></table>';
}

function rGardeCommunes(sel, themes){
  const tous = sel.length===COM.length, un = sel.length===1;
  return `<div class="r-garde">
    <div class="r-eyebrow">Observatoire NCPA · ${R_NOM_EPCI}</div>
    <h1 class="r-h1">${un ? rEsc(NOM(sel[0])) : 'Portrait des communes'}</h1>
    <p class="r-sous">${un ? 'Portrait communal' : tous ? `Les ${COM.length} communes de l'intercommunalité` : `${sel.length} communes de l'intercommunalité`}</p>
    <div class="r-garde-carte">${tous ? rCarte(new Set(), 520, vals('I001',AN_REF).sort((a,b)=>b.v-a.v).slice(0,6).map(o=>o.c), '#E3A7AB')
                                       : rCarte(new Set(sel), 520, sel.length<=14)}</div>
    ${!un && !tous ? `<p class="r-liste">${sel.map(c=>rEsc(NOM(c))).join(' · ')}</p>` : ''}
    <p class="r-intro"><b>Thèmes abordés :</b> ${themes.map(t=>rEsc(t.l.toLowerCase())).join(', ')}.</p>
    <p class="r-note">Chaque commune est située parmi les ${COM.length} communes de l'EPCI et comparée à l'ensemble de l'intercommunalité. Recensement ${AN_REF} sauf mention contraire ; sources en fin de document.</p>
  </div>`;
}

function rFiche(c, themes, cfg){
  const pop = g('I001',c,AN_REF), blocs = [];
  blocs.push({saut:true, parts:[`<div class="r-fiche-tete"><div>
      <div class="r-eyebrow">Fiche communale · ${R_NOM_EPCI}</div>
      <h2 class="r-h1 r-h1-fiche">${rEsc(NOM(c))}</h2>
      <p class="r-sous">Code INSEE ${rEsc(c)} · ${fmt(pop,0)} habitants en ${AN_REF}${SUP[c]?` · ${fmt(SUP[c],1)} km²`:''} · ${fmt(rap(pop,E('I001',AN_REF),100),1)} % de la population de l'EPCI</p>
    </div><div class="r-fiche-carte">${rCarte(new Set([c]), 170, false)}</div></div>${R_LEGENDE_BANDES}`]});
  themes.forEach(T=>{
    blocs.push({parts:[`<h3 class="r-h3 r-h3-theme">${rEsc(T.l)}</h3>` + rBandes(T, c)]});
    if(cfg.graphes) blocs.push(...rGraphes(T, c));
  });
  return blocs;
}

function rBlocsCommunes(cfg){
  const sel = COM.filter(c=>cfg.communes.has(c)), themes = RT.filter(t=>cfg.themes.has(t.id));
  if(!sel.length || !themes.length) return [];
  const blocs = [];
  if(cfg.garde) blocs.push({parts:[rGardeCommunes(sel, themes)]});
  if(cfg.tableau && sel.length>1){
    const tete = rTitre('Comparaison des communes', `${sel.length} communes, comparées à l'ensemble de l'EPCI et à la médiane des ${COM.length} communes`);
    themes.forEach((T,k)=>{
      blocs.push({saut:k===0, parts:[(k===0 ? tete : '') + `<h3 class="r-h3">${rEsc(T.l)}</h3>` + rTableau(T, sel) + `<p class="r-src">${rEsc(T.src)}</p>`]});
      if(cfg.graphes){
        const i = T.ind.find(x=>x.cle), st = rStats(i);
        const items = sel.map(c=>({n:NOM(c), v:i.f(c)})).filter(o=>o.v!=null).sort((a,b)=>b.v-a.v);
        if(items.length>1) blocs.push({parts:[{t:i.l, s:i.n, f:h=>barRank(h, items, {u:i.u, d:i.d, rowH:16, c:C.maree, l:150,
          ...(st.e!=null ? {rule:st.e, ruleLab:'EPCI'+(rApprox(i)?' ≈':'')} : {})})}]});
      }
    });
  }
  if(cfg.fiches) sel.forEach(c=>blocs.push(...rFiche(c, themes, cfg)));
  blocs.push(rSources(false));
  return blocs;
}

/* ==========================================================================
   Réglages, rendu, impression
   ========================================================================== */
const RAP = {
  e:{themes:new Set(R_IDS), detail:true, synthese:true, jumeaux:true, comp:new Set(EP_THEMES), graphes:true, num:true},
  c:{communes:new Set(COM), themes:new Set(R_IDS), garde:true, tableau:true, fiches:true, graphes:true, num:true}
};
const rCase = (champ, valeur, lib, coche) =>
  `<label class="rap-case"><input type="checkbox" data-champ="${champ}"${valeur!=null?` value="${rEsc(valeur)}"`:''}${coche?' checked':''}><span>${lib}</span></label>`;
const R_BOUTON = `<button class="btn rap-imprimer" data-act="imprimer">Imprimer ou enregistrer en PDF</button>
  <button class="btn rap-exporter" data-act="exporter" title="Une page web autonome : infobulles au survol, lisible hors connexion">Exporter en HTML interactif</button>`;

function rConfigE(){
  const s = RAP.e;
  return `<h4>Le territoire</h4>${RT.map(t=>rCase('themes', t.id, t.l, s.themes.has(t.id))).join('')}
    ${rCase('detail', null, 'Classement des communes dans chaque thème', s.detail)}
    <h4>Parmi les EPCI</h4>` + (EP ? `${rCase('synthese', null, 'Synthèse et face aux agglomérations', s.synthese)}
    ${rCase('jumeaux', null, 'EPCI jumeaux', s.jumeaux)}
    <div class="rap-sous">Indicateurs comparés</div>${EP_THEMES.map(t=>rCase('comp', t, t, s.comp.has(t))).join('')}
    <p class="rap-info">Périmètre de comparaison : barre de réglage ci-dessus.</p>` : '<p class="rap-info">Base EPCI indisponible.</p>') +
    `<h4>Mise en forme</h4>${rCase('graphes', null, 'Graphiques', s.graphes)}${rCase('num', null, 'Numéros de page', s.num)}
    ${R_BOUTON}<p class="rap-info" id="rap-e-info"></p>`;
}
function rConfigC(){
  const s = RAP.c;
  return `<h4>Communes <span class="rap-compte">${s.communes.size} / ${COM.length}</span></h4>
    <div class="rap-liens"><button data-act="tout">Toutes</button><button data-act="rien">Aucune</button></div>
    <div class="rap-communes">${COM.map(c=>rCase('communes', c, rEsc(NOM(c)), s.communes.has(c))).join('')}</div>
    <h4>Thèmes</h4>${RT.map(t=>rCase('themes', t.id, t.l, s.themes.has(t.id))).join('')}
    <h4>Contenu</h4>${rCase('garde', null, 'Page de garde avec carte', s.garde)}
    ${rCase('tableau', null, 'Tableaux comparatifs des communes', s.tableau)}
    ${rCase('fiches', null, 'Une fiche par commune', s.fiches)}
    <h4>Mise en forme</h4>${rCase('graphes', null, 'Graphiques', s.graphes)}${rCase('num', null, 'Numéros de page', s.num)}
    ${R_BOUTON}<p class="rap-info" id="rap-c-info"></p>`;
}

let rMinuteur = null;
function rBranche(hote, etat, rendu, config, exporte){
  hote.innerHTML = config();
  hote.onchange = e=>{
    const x = e.target, ch = x.dataset && x.dataset.champ; if(!ch) return;
    if(etat[ch] instanceof Set){ x.checked ? etat[ch].add(x.value) : etat[ch].delete(x.value) }
    else etat[ch] = x.checked;
    const n = hote.querySelector && hote.querySelector('.rap-compte');
    if(n && etat.communes) n.textContent = `${etat.communes.size} / ${COM.length}`;
    clearTimeout(rMinuteur); rMinuteur = setTimeout(rendu, 150);
  };
  hote.onclick = e=>{
    const b = e.target.closest && e.target.closest('[data-act]'); if(!b) return;
    const a = b.dataset.act;
    if(a==='imprimer'){ if(typeof print==='function') print(); return }
    if(a==='exporter'){                 // 38 fiches communales : quelques secondes de composition
      if(!exporte || b.disabled) return;
      const lib = b.textContent; b.disabled = true; b.textContent = 'Export en cours…';
      setTimeout(()=>{ try{ exporte() } finally { b.disabled = false; b.textContent = lib } }, 30);
      return;
    }
    if(a==='tout') etat.communes = new Set(COM);
    if(a==='rien') etat.communes = new Set();
    hote.innerHTML = config(); clearTimeout(rMinuteur); rMinuteur = setTimeout(rendu, 50);
  };
  hote.dataset.pret = '1';
}
/* signature des réglages : la page n'est recomposée au retour que si elle a changé */
const rSignature = (etat, extra) => JSON.stringify(Object.entries(etat).map(([k,v])=>[k, v instanceof Set ? [...v].sort() : v])) + (extra||'');
function rRendu(cle, blocs, numeroter, vide, signature){
  const doc = document.getElementById(`rap-${cle}-doc`), cfg = document.getElementById(`rap-${cle}-config`);
  const info = document.getElementById(`rap-${cle}-info`), bouton = cfg.querySelector && cfg.querySelector('.rap-imprimer'),
        boutonX = cfg.querySelector && cfg.querySelector('.rap-exporter');
  doc.rSignature = signature;
  if(!blocs.length){ doc.rJeton = (doc.rJeton||0)+1; doc.rIncomplet = false; doc.innerHTML = `<p class="rap-vide">${vide}</p>`;
    if(boutonX) boutonX.disabled = true;
    if(info) info.textContent = ''; return }
  const fin = (n, av) => {
    if(bouton) bouton.disabled = n==null;
    if(boutonX) boutonX.disabled = n==null;
    if(info) info.textContent = n==null ? `Mise en page… ${Math.round(av*100)} %` : `${n} feuille${n>1?'s':''} A4`;
  };
  if(typeof requestAnimationFrame==='undefined') fin(rPagine(doc, blocs, numeroter), 1);
  else rPagine(doc, blocs, numeroter, fin);
}
const rSigE = () => rSignature(RAP.e, CTX.perim), rSigC = () => rSignature(RAP.c);
const rRenduE = () => rRendu('e', rBlocsEPCI(RAP.e), RAP.e.num, '', rSigE());
const rRenduC = () => rRendu('c', rBlocsCommunes(RAP.c), RAP.c.num,
  'Cochez au moins une commune et un thème pour composer le rapport.', rSigC());
function rOuvre(cle, etat, rendu, config, sig){
  const h = document.getElementById(`rap-${cle}-config`), doc = document.getElementById(`rap-${cle}-doc`);
  if(!h.dataset.pret) rBranche(h, etat, rendu, config, ()=>rExporte(cle));
  if(doc.rIncomplet!==false || doc.rSignature!==sig()) rendu();
}
const pageRapportEPCI = () => rOuvre('e', RAP.e, rRenduE, rConfigE, rSigE);
const pageRapportCommunes = () => rOuvre('c', RAP.c, rRenduC, rConfigC, rSigC);

/* Impression : seules les feuilles sortent, sans marge de page (donc sans en-tête ni pied
   ajoutés par le navigateur). Le titre de l'onglet devient le nom proposé pour le PDF. */
const R_TITRES = {trapport:`Portrait de ${R_NOM_EPCI}`, rapport:`Portrait des communes - ${R_NOM_EPCI}`};
let rTitreAvant = null;
addEventListener('beforeprint', ()=>{
  if(!(PAGE in R_TITRES)) return;
  document.body.classList.add('impr-rapport');
  if(!document.getElementById('rap-page-css')){
    const st = document.createElement('style'); st.id = 'rap-page-css';
    st.textContent = '@page{size:A4 portrait; margin:0}';
    document.head.appendChild(st);
  }
  rTitreAvant = document.title; document.title = R_TITRES[PAGE];
});
addEventListener('afterprint', ()=>{
  document.body.classList.remove('impr-rapport');
  const st = document.getElementById('rap-page-css'); if(st) st.remove();
  if(rTitreAvant!=null){ document.title = rTitreAvant; rTitreAvant = null }
});

/* ==========================================================================
   Export HTML interactif
   Le rapport est recomposé hors écran en page continue (pas de feuilles A4), puis
   enregistré dans un fichier autonome : styles du site, graphiques SVG, et un petit
   script qui relit les attributs data-tip / data-grp / data-ligne posés par les
   graphiques. Le fichier est un instantané : il ne contient ni données ni moteur.
   ========================================================================== */
let R_EXPORT = false;              // vrai pendant la composition d'un export
const R_X_LARGEUR = 860;           // largeur de composition (px), rembourrage compris

/* script du fichier exporté : il n'utilise rien du tableau de bord */
function rScriptExport(){
  var tip = document.getElementById('tip');
  var proche = function(e, sel){ return e.target && e.target.closest ? e.target.closest(sel) : null };
  function montre(e, c){
    tip.innerHTML = c.getAttribute('data-tip'); tip.style.opacity = 1;
    var r = tip.getBoundingClientRect(), x = e.clientX+14, y = e.clientY-10;
    if(x+r.width > innerWidth-8) x = e.clientX-r.width-14;
    if(y+r.height > innerHeight-8) y = innerHeight-r.height-8;
    tip.style.left = x+'px'; tip.style.top = y+'px';
  }
  function surligne(svg, g){
    svg.querySelectorAll('[data-grp]').forEach(function(o){
      var on = g==null || o.getAttribute('data-grp')===g, txt = o.tagName.toLowerCase()==='text';
      o.setAttribute('opacity', on ? o.getAttribute('data-op') : (txt ? 0.2 : 0.15));
      if(!txt){ o.setAttribute('stroke', g!=null && on ? '#1B211F' : '#fff'); o.setAttribute('stroke-width', g!=null && on ? 2 : 0.8) }
    });
  }
  function lignes(svg, k){
    svg.querySelectorAll('[data-fond]').forEach(function(f){ f.setAttribute('opacity', f.getAttribute('data-fond')===k ? 1 : 0) });
  }
  document.addEventListener('mousemove', function(e){
    var c = proche(e, '[data-tip]');
    if(c) montre(e, c); else tip.style.opacity = 0;
  });
  document.addEventListener('mouseover', function(e){
    var c = proche(e, '[data-grp],[data-ligne]'); if(!c) return;
    var svg = c.closest('svg');
    if(c.hasAttribute('data-ligne')) lignes(svg, c.getAttribute('data-ligne'));
    else if(!svg.hasAttribute('data-fixe')) surligne(svg, c.getAttribute('data-grp'));
  });
  document.addEventListener('mouseout', function(e){
    var c = proche(e, '[data-grp],[data-ligne]'); if(!c || c.contains(e.relatedTarget)) return;
    var svg = c.closest('svg');
    if(c.hasAttribute('data-ligne')) lignes(svg, null);
    else if(!svg.hasAttribute('data-fixe')) surligne(svg, null);
  });
  /* clic : fixe ou libère une commune ; sur écran tactile, affiche aussi l'infobulle */
  document.addEventListener('click', function(e){
    var t = proche(e, '[data-tip]'); if(t) montre(e, t); else tip.style.opacity = 0;
    var c = proche(e, '[data-grp]'); if(!c) return;
    var svg = c.closest('svg'), g = c.getAttribute('data-grp');
    if(svg.getAttribute('data-fixe')===g) svg.removeAttribute('data-fixe'); else svg.setAttribute('data-fixe', g);
    surligne(svg, g);
  });
}

const R_X_CSS = `
body{background:var(--sable)}
.rx{max-width:${R_X_LARGEUR}px; margin:0 auto; padding:26px 16px 50px}
.rx-tete{display:flex; justify-content:space-between; gap:16px; align-items:baseline; flex-wrap:wrap;
  font-size:12.5px; color:var(--ardoise); margin:0 4px 12px}
.rx-tete b{color:var(--accent); font-size:10.5px; letter-spacing:.16em; text-transform:uppercase}
.rx-doc{background:#fff; border-radius:10px; box-shadow:var(--ombre); padding:38px 44px;
  font-size:12.5px; line-height:1.45; color:var(--encre)}
.rx-doc .r-bloc{margin-bottom:18px; overflow-x:auto}
.rx-doc .rx-saut{margin-top:46px}
.rx-doc svg{overflow:hidden}
.rx-doc [data-tip]{cursor:crosshair}
.rx-doc [data-grp]{cursor:pointer}
.rx-pied{font-size:11.5px; color:var(--ardoise); margin:14px 4px 0}
.r-defs{position:absolute}
@media(max-width:720px){
  .rx-doc{padding:22px 16px} .r-cols{grid-template-columns:1fr} .r-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}
  .r-fiche-tete{flex-direction:column}
}
@media print{ .tip{display:none} body{background:#fff} .rx-doc{box-shadow:none} }`;

/* compose les blocs hors écran, à largeur fixe, et rend le balisage obtenu
   (à appeler avec R_EXPORT vrai, comme la construction des blocs) */
function rComposeExport(blocs){
  const hote = document.createElement('div');
  hote.className = 'rx-doc';
  /* même boîte que .rx-doc dans le fichier exporté (ce style n'existe pas dans le tableau de bord) */
  hote.style.cssText = `position:absolute; left:-20000px; top:0; width:${R_X_LARGEUR-32}px; padding:38px 44px; box-sizing:border-box; font-size:12.5px; line-height:1.45; visibility:hidden`;
  document.body.appendChild(hote);
  try{
    blocs.forEach((b,i)=>{
      const hotes = [], d = rMonte(b.parts, hotes);
      d.className = 'r-bloc'+(b.cls?' '+b.cls:'')+(b.saut && i ? ' rx-saut' : '');
      hote.appendChild(d);
      hotes.forEach(([h,f])=>f(h));
    });
    return hote.innerHTML;
  } finally { hote.remove() }
}

/* fichier complet ; corps = balisage du rapport. La balise fermante du script est écrite
   <\/script> : en clair, elle fermerait le script du tableau de bord lui-même. */
function rPageExport(titre, corps, accent, mention){
  const css = (document.getElementById('css-site') || {}).textContent || '';
  const fond = corps.includes('#r-fond') ? (document.getElementById('r-fond')?.closest('svg')?.outerHTML || '') : '';
  const jour = new Date().toLocaleDateString('fr-FR', {day:'numeric', month:'long', year:'numeric'});
  const version = typeof BUILD!=='undefined' ? ` · version ${rEsc(BUILD.version)} du ${rEsc(BUILD.date)}` : '';
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${rEsc(titre)}</title>
<style>${css}${R_X_CSS}</style>
</head>
<body>
${fond}
<main class="rx"${accent ? ` style="--accent:${rEsc(accent)}"` : ''}>
  <div class="rx-tete"><b>Observatoire NCPA · rapport interactif</b><span>Exporté le ${jour}${mention ? ' · '+rEsc(mention) : ''}</span></div>
  <article class="rx-doc">${corps}</article>
  <p class="rx-pied">Survolez les graphiques pour lire les valeurs ; sur la barre « Qui pèse quoi », un clic fixe une commune. Ce fichier est un instantané : ses chiffres sont ceux de l'observatoire à la date d'export${version}.</p>
</main>
<div class="tip" id="tip"></div>
<script>(${rScriptExport})();<\/script>
</body>
</html>`;
}

function rExporte(cle){
  let corps = null;
  R_EXPORT = true;
  try{
    const blocs = cle==='e' ? rBlocsEPCI(RAP.e) : rBlocsCommunes(RAP.c);
    if(blocs.length) corps = rComposeExport(blocs);
  } finally { R_EXPORT = false }
  if(corps==null) return;
  const titre = R_TITRES[cle==='e' ? 'trapport' : 'rapport'];
  const doc = document.getElementById(`rap-${cle}-doc`);
  const accent = doc && typeof getComputedStyle==='function' ? getComputedStyle(doc).getPropertyValue('--accent').trim() : '';
  const nc = RAP.c.communes.size;
  const mention = cle==='e' ? (EP ? `comparaison : ${epLibPerim(CTX.perim)}` : '') : `${nc} commune${nc>1?'s':''}`;
  const html = rPageExport(titre, corps, accent, mention);
  const jour = new Date().toISOString().slice(0,10);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([html], {type:'text/html;charset=utf-8'}));
  a.download = `${titre.replace(/[\\/:*?"<>|]/g,'-')} - ${jour}.html`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
}
