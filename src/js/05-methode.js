/* ==========================================================================
   11. DONNÉES & MÉTHODE
   ========================================================================== */
function pageDonnees(){
  /* couverture */
  const keys = Object.keys(DATA.series);
  const ans = range(AN_MIN, AN_MAX);
  const host=document.getElementById('c-heat');
  const W=largeur(host), m={l:Math.min(230,Math.round(W*0.3)), t:22};
  const cw=Math.max(14,(W-m.l-10)/ans.length), ch=13;
  const H=m.t+keys.length*ch+10;
  const s=svg(W,H); host.innerHTML=''; host.appendChild(s);
  ans.forEach((a,i)=>{ if(i%2) return;
    el(s,'text',{x:m.l+i*cw+cw/2, y:14,'text-anchor':'middle','font-size':10,fill:C.ardoise}, String(a).slice(2))});
  keys.forEach((k,r)=>{
    el(s,'text',{x:m.l-6, y:m.t+r*ch+10,'text-anchor':'end','font-size':9.5,fill:C.encre},
       libDe(k).slice(0,42));
    ans.forEach((a,i)=>{
      const n=Object.values(DATA.series[k]).filter(d=>d[a]!=null).length;
      const c = n===0?'#EDEAE3' : (n>=38?'#7C8560' : (n>=19?'#A3B197':'#C6D2C4'));
      const rr=el(s,'rect',{x:m.l+i*cw, y:m.t+r*ch, width:cw-1.5, height:ch-1.5, fill:c, class:'hm-cell'});
      if(n){rr.style.cursor='crosshair'; bindTip(rr, `<b>${libDe(k)}</b><br>${a} · ${n} commune${n>1?'s':''} renseignée${n>1?'s':''}`)}
    });
  });

  /* règles d'agrégation */
  const mode = k=>{
    const r=AGG[k];
    if(k==='I073'||k==='I075') return ['Valeur EPCI INSEE si disponible au millésime ; sinon approximation communale historique','#2A6F7F'];
    if(k==='I056') return ['Surface pondérée par les autorisés ou les commencés selon le scénario','#2A6F7F'];
    if(!r) return ['Moyenne pondérée par la population','#8A6100'];
    if(r.m==='somme') return ['Somme des communes','#3F6B4E'];
    if(r.m==='ratio') return [`Recalculé : ${r.num} ÷ ${r.den}`, '#2A6F7F'];
    if(r.m==='calc') return ['Recalculé : (I091 − I379) ÷ I378', '#2A6F7F'];
    return [`Moyenne pondérée par ${r.p}${r.approx?' — approximation':''}`, r.approx?'#8A6100':'#5F6B6D'];
  };
  const grp={};
  Object.keys(DATA.indicateurs).forEach(k=>{const [t,c]=mode(k); (grp[t]=grp[t]||{c, l:[]}).l.push(k)});
  document.getElementById('tbl-agreg').innerHTML =
    '<table style="font-size:13px">'+Object.entries(grp).map(([t,o])=>
      `<tr><td class="txt" style="width:44%;color:${o.c};font-weight:600">${t}</td>
       <td class="txt" style="white-space:normal;color:var(--ardoise)">${o.l.length} indicateur${o.l.length>1?'s':''} — ${o.l.slice(0,7).join(', ')}${o.l.length>7?'…':''}</td></tr>`).join('')+'</table>'+
    '<p class="note">Les taux sont reconstitués à partir des effectifs quand ils existent. Les sommes exigent une valeur pour chaque commune. Les moyennes approximatives peuvent porter sur une couverture partielle, signalée dans l’atlas et le CSV. Le profil comparé utilise la médiane des communes, pas un agrégat EPCI. Les cases <b>≈</b> signalent une approximation.</p>';

  document.getElementById('tbl-derives').innerHTML =
    '<table style="font-size:13px">'+Object.entries(DERIVES).map(([k,d])=>
      `<tr><td class="txt" style="font-weight:600;width:52%">${d.l}</td>
       <td class="txt" style="color:var(--ardoise);white-space:normal">${FORMULES[k]||''}</td></tr>`).join('')+'</table>'+
    '<p class="note">Ces indicateurs ne sont pas stockés dans le classeur : ils sont recalculés à chaque affichage à partir des valeurs sources. Aucune écriture n\'est faite dans votre fichier.</p>';

  document.getElementById('vigilance').innerHTML = VIGILANCE.map(v=>
    `<div style="display:flex;gap:12px;padding:11px 0;border-bottom:1px solid var(--trait)">
      <div style="flex:0 0 26px;height:26px;border-radius:50%;background:${v.g?'#EAF0E7':'#FDF0F0'};
        color:${v.g?'#3F6B4E':C.rouge};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px">${v.g?'✓':'!'}</div>
      <div><b>${v.t}</b><br><span style="color:var(--ardoise);font-size:13.5px">${v.d}</span></div></div>`).join('');

  document.getElementById('tbl-sources').innerHTML =
    '<table style="font-size:13px"><thead><tr><th class="txt">Code</th><th class="txt">Source</th><th class="txt">Producteur</th><th>Valeurs</th></tr></thead><tbody>'+
    Object.entries(DATA.sources).map(([c,o])=>{
      const n=Object.keys(DATA.series).filter(k=>(DATA.indicateurs[k.split('::')[0]]||{}).src===c).length;
      return `<tr><td class="txt">${c}</td><td class="txt"><a href="${o.url}" target="_blank" rel="noopener">${o.s}</a></td><td class="txt">${o.p}</td><td>${n} séries</td></tr>`;
    }).join('')+'</tbody></table>'+
    '<p class="note">Revenus EPCI : <a href="https://www.insee.fr/fr/statistiques/2521169" target="_blank" rel="noopener">comparateur de territoires INSEE</a>. Les valeurs publiées et leur provenance sont conservées dans les exports.</p>'+
    (PYR.t ? `<p class="note">Pyramide des âges : <a href="https://api.insee.fr/melodi" target="_blank" rel="noopener">INSEE Melodi</a>, `+
      `jeu <code>DS_RP_TD_POPULATION_AGESEX_PRINC</code> (tableau POP1, recensement ${PYR.periode}), âge révolu par sexe pour l'EPCI, `+
      `ses communes et la France, regroupé en tranches de 5 ans ; extraction du ${PYR.extraction}.</p>` : '');
}

function methodeEPCI(){
  const host=document.getElementById('methode-epci');
  if(!EP){ host.innerHTML='<p class="note">Base de comparaison absente de cette construction.</p>'; return }
  host.innerHTML =
    `<p style="font-size:13.5px;margin:4px 0 10px">Les ${fmt(Object.keys(EP.epci).length,0)} EPCI sont décrits par les mêmes ${EP_RATIOS.length} ratios,
    calculés par <code>scripts/build_epci.py</code> à partir de quatre sources :
    ${Object.values(EP.sources||{}).map(s=>`<a href="${s.url}" target="_blank" rel="noopener">${s.l}</a> (extraction du ${s.extraction||'—'})`).join(' ; ')}. Les définitions sont versionnées dans <code>data/config/comparaison.csv</code>, les périmètres dans <code>data/config/perimetres.json</code>.
    Aucune valeur n'est imputée : un ratio dont une composante manque reste absent.</p>` +
    '<table style="font-size:13px"><thead><tr><th class="txt">Thème</th><th class="txt">Ratio</th><th class="txt">Unité</th><th class="txt">Période</th><th class="txt">Source</th><th>EPCI renseignés</th></tr></thead><tbody>' +
    EP_RATIOS.map((r,i)=>`<tr><td class="txt">${r.t}</td><td class="txt" style="white-space:normal">${r.l}</td><td class="txt">${r.u}</td><td class="txt">${r.per}</td><td class="txt">${({insee:'INSEE comparateur',melodi:'INSEE Melodi',ofgl:'OFGL',sinoe:'ADEME SINOE'})[r.src]||''}</td>
      <td>${fmt(Object.values(EP.epci).filter(e=>e.v[i]!=null).length,0)}</td></tr>`).join('') + '</tbody></table>' +
    `<ul style="font-size:13.5px;padding-left:18px;margin:12px 0 0">
      ${EP.perimetres.map(p=>`<li><b>${p.l}</b> — ${p.desc}.</li>`).join('')}
      <li><b>Loi Littoral</b> — liste de l'<a href="https://www.observatoire-des-territoires.gouv.fr/loi-littoral-classement-des-communes" target="_blank" rel="noopener">Observatoire des territoires</a> (ANCT, d'après DGALN – SIDAUH), en géographie communale 2026. Elle inclut les communes riveraines des grands lacs et des estuaires.</li>
      <li><b>Rang et percentile</b> — rang 1 = valeur la plus élevée. Le percentile donne la part des EPCI du périmètre dont la valeur est plus basse : 0 pour la plus basse, 50 au milieu, 100 pour la plus haute. À 80, NCPA dépasse 80 % des EPCI.</li>
      <li><b>Jumeaux</b> — chaque valeur est exprimée par sa distance à la moyenne du périmètre, en écarts-types (<i>score z</i>), pour que des indicateurs d'unités différentes deviennent comparables ; ce score est plafonné à ±3 pour qu'une valeur extrême ne fausse pas le classement. La population et la densité sont comparées en ordres de grandeur (échelle logarithmique). Les écarts entre NCPA et chaque EPCI sont ensuite combinés en une seule distance (racine de la moyenne pondérée des écarts au carré), où chaque thème pèse autant quel que soit son nombre d'indicateurs. Un indicateur manquant est laissé de côté ; un EPCI n'est classé que si 70 % du poids au moins peut être comparé.</li>
      <li><b>Jumeaux</b> — les finances, l'intégration et les déchets ont un poids nul par défaut : ils reflètent des choix de gestion plus que le territoire lui-même.</li>
      <li><b>Équipements structurants</b> — sélection propre à l'observatoire, inspirée de la gamme supérieure de l'INSEE (hôpital de court séjour, urgences, maternité, lycées, enseignement supérieur, cinéma, conservatoire, hypermarché, gares d'intérêt national ou régional, tribunal judiciaire), listée dans <code>data/config/melodi.json</code>.</li>
      <li><b>Tourisme</b> — lits marchands : 2 par chambre d'hôtel, 3 par emplacement de camping, places-lits des autres hébergements ; taux de fonction touristique : on y ajoute 5 lits par résidence secondaire. Mêmes conventions que l'espace communes. C'est une capacité, pas une fréquentation.</li>
      <li><b>Finances</b> — ${FINANCES_NOTE} Montants par habitant, population totale de l'OFGL ; dernier exercice publié, l'investissement en moyenne sur trois exercices.</li>
      <li><b>Finances — ressources</b> — potentiel fiscal par habitant DGF et montant de la DGF de l'EPCI : critères de répartition des dotations (DGCL, via l'OFGL) de l'exercice ; effort fiscal agrégé : impôts levés par l'EPCI et ses communes rapportés à leur potentiel fiscal (critères du FPIC), 1 correspondant à un effort égal au potentiel.</li>
      <li><b>Intégration</b> — ${INTEGRATION_NOTE} Le CIF mesure la part de la fiscalité du territoire que lève l'EPCI, déduction faite de ce qu'il reverse aux communes (attributions de compensation, dotation de solidarité). Les frais de personnel de l'ensemble intercommunal par habitant neutralisent le partage des compétences entre l'EPCI et ses communes.</li>
      <li><b>Déchets — champ</b> — enquête Collecte 2023 de l'ADEME (SINOE®, données publiques). Un EPCI n'est décrit que s'il exerce lui-même la collecte des ordures ménagères et que la population couverte par l'enquête correspond à la sienne (de 90 à 115 % de sa population municipale). Le total des déchets ménagers et assimilés (DMA) et les apports en déchèterie demandent en plus les compétences correspondantes. Pour les autres EPCI, l'acteur qui assure la collecte pour la majorité de leur population est indiqué (syndicat le plus souvent) ; aucune valeur n'est imputée.</li>
      <li><b>Déchets — dénominateurs</b> — par habitant : ratios publiés par l'ADEME (sinoe.org), chaque flux rapporté à la population qu'il dessert. Par habitant DGF : tonnage ÷ population DGF de l'exercice (DGCL, via l'OFGL), qui ajoute un habitant par résidence secondaire ; calculé seulement si les tonnages déclarés couvrent bien tout le territoire de l'EPCI (contrôle : tonnage ÷ population de l'enquête doit retrouver le ratio publié par l'ADEME à 5 % près). Hors gravats. Les biodéchets ne sont pas comparés : leur classement (déchets verts en collecte séparée ou en déchèterie) varie d'une collectivité et d'une année à l'autre.</li>
      <li><b>Déchets — coûts</b> — coût aidé HT tous flux de la matrice des coûts 2022, dernière publiée pour NCPA. C'est ce qui reste à la charge de la collectivité : les dépenses du service, moins les recettes de vente des matériaux, les soutiens des éco-organismes et les aides. Matrices validées seulement.</li>
      <li><b>Limites</b> — les communautés d'agglomération (CA) et de communes (CC) de même taille servent de repère : être proche de leur médiane ne prouve pas que NCPA fonctionne comme une agglomération. La concentration d'emploi et les équipements en sont de meilleurs indices.</li>
    </ul>`;
}

const FORMULES = {
  D_TXRS:'I041 ÷ I039 × 100', D_TXVAC:'I042 ÷ I039 × 100',
  D_LITSM:'I385 × 2 + I387 × 3 + I390 — I392, I394 et I396 sont exclus car déjà compris dans I390',
  D_LITSN:'I041 × 5 lits par résidence secondaire',
  D_LITS:'lits marchands + lits non marchands',
  D_PRESS:'capacité totale ÷ population municipale',
  D_POINTE:'population municipale + capacité totale',
  D_TVAM:'(P(n) ÷ P(2010))^(1/(n−2010)) − 1',
  D_REAL:'I054 ÷ I053 × 100 — rapport de flux annuels, pas un suivi de cohorte de permis', D_AUT1K:'I053 ÷ I001 × 1 000', D_DENSL:'I039 ÷ I001',
  D_SUP:'superficie cadastrale du fond communal IGN, convertie des hectares en km²',
  D_DENSP:'I001 ÷ superficie', D_DENSL2:'I039 ÷ superficie', D_DENSLIT:'capacité totale ÷ superficie'
};
const VIGILANCE = [
  {g:1, t:'Cohérence du parc de logements vérifiée',
   d:'I039 = I040 + I041 + I042 sur les 114 couples commune × année, à 10⁻⁵ près. Aucune correction nécessaire.'},
  {g:1, t:'Cohérence de l\'offre touristique vérifiée',
   d:'I388 et I390 sont bien les totaux de leurs sous-catégories sur les 456 couples testés. Le calcul de capacité ne les additionne pas.'},
  {g:0, t:'Deux échelles cohabitent pour les indicateurs en pourcentage',
   d:'I092, I093, I094, I097, I099 et I383 sont stockés en fraction (0,717 pour 71,7 %) alors que I055, I075, I076, I078 et I079 sont en pourcentage (0 à 100). Même unité déclarée « % », deux conventions. Le tableau de bord normalise à l\'affichage, mais un export brut vers Power BI ou QGIS reproduira l\'incohérence. À trancher dans le référentiel.'},
  {g:0, t:'Cinq indicateurs entièrement vides',
   d:'I397 à I401 (statut d\'occupation des résidences principales) comptent 570 lignes sans aucune valeur. À compléter ou à retirer du classeur : une ligne sans valeur est indiscernable d\'une donnée manquante non identifiée.'},
  {g:0, t:'Rupture de nomenclature Filosofi',
   d:'I078 mélange part_salaires_traitements, part_indemnites_chomage et part_salaires_traitements_et_chomage selon les millésimes. Les séries ne sont pas raccordables telles quelles avant et après ce changement.'},
  {g:0, t:'Deux mesures divergentes des actifs occupés',
   d:'I380 (actifs occupés résidants) et I091 − I379 (population active moins chômeurs) devraient donner le même effectif. L\'écart atteint 273 personnes à l\'échelle de l\'EPCI en 2023, soit 2,2 %, et 48 personnes sur une seule commune. Les deux viennent de tableaux INSEE différents. Le taux d\'emploi EPCI est reconstitué avec I091 − I379, qui reproduit les valeurs communales à 0,012 point près.'},
  {g:0, t:'Colonne fiabilité non discriminante',
   d:'La fiabilité des valeurs communales est uniformément déclarée « Confirmé » dans la source. Les mentions observé, calculé, estimation et report décrivent le traitement effectué ; elles ne constituent pas une validation indépendante des données.'},
  {g:1, t:'Superficies récupérées dans le fond communal',
   d:'Le GeoJSON IGN porte la propriété superficie_cadastrale, ce qui débloque les densités : 276,4 km² pour l\'EPCI. Attention, il s\'agit de la surface cadastrée, qui exclut l\'estran et certains plans d\'eau : elle diffère légèrement de la surface INSEE. À recopier dans une colonne de l\'onglet Communes pour que le classeur soit autonome.'},
  {g:0, t:'Millésimes non alignés entre thématiques',
   d:'Seuls les stocks du recensement peuvent être reportés entre millésimes ; une absence à un millésime renseigné ailleurs dans la série reste absente. Les flux annuels et les revenus ne sont jamais reportés. Les indicateurs dérivés conservent les années de leurs composantes, visibles dans l’atlas, le comparateur, la carte et les exports.'},
  {g:0, t:'Rupture Filosofi 2 en 2023',
   d:'Les revenus EPCI publiés à partir de 2023 ne sont pas directement comparables à Filosofi 2012–2021. Ils sont présentés séparément des graphiques historiques ; aucune évolution entre les deux dispositifs n’est calculée.'},
  {g:0, t:'Ratio de conversion des lits à valider',
   d:'5 lits par résidence secondaire, 2 par chambre d\'hôtel, 3 par emplacement de camping : ce sont les conventions usuelles, pas des mesures locales. Vos données internes — tonnages de déchets, taxe de séjour, consommation d\'eau — permettraient de les caler sur le territoire réel.'}
];
