/* ==========================================================================
   Guide d'accueil
   Présentation affichée à chaque chargement, sauf si le visiteur a coché « Ne plus afficher » :
   posée sous les douze chiffres quand le site s'ouvre sur la synthèse, en fenêtre quand il s'ouvre
   sur un lien vers une autre page. Le bouton « Guide » la rouvre en fenêtre à tout moment.
   Chaque carte est un raccourci vers une page : le texte se modifie dans GUIDE ci-dessous.
   ========================================================================== */
const GUIDE_CLE = 'observatoire-ncpa-guide';   // 'masque' : ne plus l'ouvrir au chargement ; toute autre valeur : l'ouvrir
const GUIDE_ICONES = {
  synthese:'<path d="M5 5h14M5 10h14M5 15h9M5 20h6"/>',
  situer:'<path d="M4 20v-7h4v7M10 20V5h4v15M16 20v-4h4v4"/>',
  jumeaux:'<circle cx="8.5" cy="12" r="5"/><circle cx="15.5" cy="12" r="5"/>',
  duel:'<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
  carte:'<path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z M9 4v13.5 M15 6.5V20"/>',
  rapport:'<path d="M7 9V3h10v6M6.5 17H4v-7.5h16V17h-2.5M7 13.5h10V21H7z"/>',
  themes:'<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
  donnees:'<path d="M3 5h18v14H3zM3 10h18M3 14.5h18M9 5v14"/>'
};
const GUIDE = [
  {espace:'territoires', titre:'Parmi les territoires', sous:'NCPA comparée aux 1 255 EPCI de France',
   intro:'Les mêmes indicateurs INSEE, OFGL et ADEME, calculés de la même façon pour toutes les intercommunalités.',
   pages:[
    {p:'tsynthese', ic:'synthese', t:'Ce qui distingue NCPA', d:"Le profil d'ensemble, en quelques messages rédigés automatiquement à partir des données."},
    {p:'tcarte', ic:'carte', t:'Carte des EPCI', d:"Les 1 255 EPCI colorés selon l'indicateur de votre choix ; un clic ouvre la fiche."}
  ]},
  {espace:'communes', titre:"De l'intérieur", sous:'Les 38 communes de NCPA',
   intro:"Les séries communales depuis 2010 : population, logement, construction, emploi, accueil touristique, revenus.",
   pages:[
    {p:'synthese', ic:'synthese', t:"Vue d'ensemble", d:"Population permanente, capacité d'hébergement et poids de chaque commune."},
    {p:'demo', ic:'themes', t:'Thématiques', d:'Six dossiers : démographie, logement, construction, emploi, capacité d\'accueil, revenus.'},
    {p:'carte', ic:'carte', t:'Carte des communes', d:'Les communes colorées selon un indicateur, année par année.'}
  ]},
  {espace:'outils', titre:'Outils & méthode', sous:'pour approfondir et vérifier',
   intro:'Les outils de comparaison, les données complètes et la façon dont les chiffres sont calculés.',
   pages:[
    {p:'situer', ic:'situer', t:'Se situer', d:'Rang et percentile de NCPA sur une cinquantaine d\'indicateurs, thème par thème.'},
    {p:'jumeaux', ic:'jumeaux', t:'EPCI jumeaux', d:'Les dix intercommunalités au profil le plus proche ; des curseurs pondèrent chaque thème.'},
    {p:'tduel', ic:'duel', t:"Duel d'EPCI", d:"NCPA face à n'importe quel EPCI de France, indicateur par indicateur."},
    {p:'duel', ic:'duel', t:'Duel de communes', d:'Deux communes côte à côte, situées par rapport aux 38 communes.'},
    {p:'donnees', ic:'donnees', t:'Données et couverture', d:'Toutes les valeurs communales, leurs sources et leurs lacunes, exportables en CSV.'},
    {p:'tmethode', ic:'synthese', t:'Méthode des comparaisons', d:'Sources, calculs et limites des indicateurs comparés entre EPCI.'}
  ]},
  {espace:'rapports', titre:'Rapports', sous:'à imprimer ou à envoyer',
   intro:'Des documents A4 composés à partir de cases à cocher, à imprimer ou à exporter en page web.',
   pages:[
    {p:'trapport', ic:'rapport', t:"L'intercommunalité", d:'Le portrait de NCPA : chiffres clés, communes agrégées, position parmi les EPCI.'},
    {p:'rapport', ic:'rapport', t:'Les communes', d:'Une comparaison des communes choisies, puis une fiche imprimable par commune.'}
  ]}
];

function guideMemoire(v){
  try{
    if(typeof localStorage==='undefined') return null;
    if(v===undefined) return localStorage.getItem(GUIDE_CLE);
    localStorage.setItem(GUIDE_CLE, v);
  }catch(_){ /* stockage indisponible (navigation privée…) : le guide s'ouvrira à chaque chargement */ }
  return null;
}

/* contexte : 'page' (posé sous la synthèse), 'lien' (ouvert sur une page demandée) ou 'fenetre' (bouton) */
function guideHTML(contexte){
  const carte = x => `<button type="button" class="guide-carte" data-guide-p="${x.p}">
      <span class="t"><span class="ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GUIDE_ICONES[x.ic]}</svg></span>${x.t}</span>
      <span class="d">${x.d}</span><span class="go">Ouvrir →</span></button>`;
  const espaces = GUIDE.map(e=>`<section class="guide-espace ${e.espace}">
      <h3>${e.titre} <small>${e.sous}</small></h3><p>${e.intro}</p>
      <div class="guide-cartes">${e.pages.map(carte).join('')}</div></section>`).join('');
  const masque = guideMemoire()==='masque';
  return `<div class="guide-tete">
      <div class="eyebrow" style="color:var(--maree)">Bienvenue</div>
      <h2 id="guide-titre">Observatoire des EPCI</h2>
      <p>Des données publiques (INSEE, ADEME, OFGL, ministères) pour regarder le territoire sous deux angles :
        <b>parmi les intercommunalités françaises</b>, puis <b>de l'intérieur</b>, commune par commune.
        La <b>Synthèse</b> donne les douze chiffres à suivre ; chacun mène au détail. Les boutons en haut de l'écran passent d'une rubrique à l'autre.</p>
      <button type="button" class="guide-fermer" data-guide-fermer aria-label="Fermer le guide">×</button>
    </div>
    <div class="guide-corps">${espaces}
      <div class="guide-astuces">
        <div><b>Un réglage commun</b>La barre grise sous les onglets (périmètre de comparaison, année) s'applique à toutes les pages concernées.</div>
        <div><b>Partager une vue</b>« Copier le lien », en haut de l'écran ou sur une carte de la synthèse, donne l'adresse exacte, réglages compris.</div>
        <div><b>D'où viennent les chiffres ?</b>Les pages <a href="#territoires/tmethode" data-guide-p="tmethode">Méthode</a> et
          <a href="#communes/donnees" data-guide-p="donnees">Données</a> détaillent sources, calculs et limites.</div>
      </div>
    </div>
    <div class="guide-pied">
      ${contexte==='page' ? '<button type="button" class="btn principal" data-guide-fermer>Fermer le guide</button>'
        : `${contexte==='lien'
          ? '<button type="button" class="btn principal" data-guide-fermer>Continuer vers la page demandée</button>'
          : '<button type="button" class="btn principal" data-guide-p="accueil">Aller à la synthèse</button>'}
      <button type="button" class="btn" data-guide-fermer>Explorer librement</button>`}
      <label><input type="checkbox" id="guide-masque"${masque?' checked':''}> Ne plus afficher ce guide à l'ouverture du site</label>
    </div>`;
}

function ouvreGuide(contexte){
  const d = document.getElementById('guide');
  if(!d || typeof d.showModal!=='function') return;
  if(d.open){ if(d.dataset.place!=='page') return; d.close() }   // posé dans la page : il repasse en fenêtre
  fermeMenu(); libereTip();
  d.innerHTML = guideHTML(contexte);
  d.dataset.place = contexte;
  /* « open » plutôt que show() : la page ne doit ni défiler ni perdre le focus au profit du guide */
  if(contexte==='page'){ d.open = true; return }
  d.showModal();
  const premier = d.querySelector('.guide-pied .principal'); if(premier) premier.focus();
}

function initGuide(){
  const d = document.getElementById('guide'), b = document.getElementById('act-guide');
  if(b) b.onclick = ()=>ouvreGuide('fenetre');
  if(!d || typeof d.showModal!=='function') return;
  d.addEventListener('click', e=>{
    if(e.target===d){ if(d.dataset.place!=='page') d.close(); return }   // clic sur le fond assombri
    const cible = e.target.closest('[data-guide-p],[data-guide-fermer]'); if(!cible) return;
    e.preventDefault();
    d.close();
    if(cible.dataset.guideP) ouvre(cible.dataset.guideP);
  });
  d.addEventListener('change', e=>{ if(e.target.id==='guide-masque') guideMemoire(e.target.checked ? 'masque' : 'visible') });
  if(guideMemoire()!=='masque'){
    ouvreGuide(PAGE==='accueil' ? 'page' : 'lien');
  }
}
initGuide();
