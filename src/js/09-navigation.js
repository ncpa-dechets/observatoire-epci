/* ==========================================================================
   Navigation & initialisation
   ========================================================================== */
const RENDU = {synthese:pageSynthese, demo:pageDemo, logement:pageLogement,
  construction:pageConstruction, emploi:pageEmploi, tourisme:pageTourisme,
  revenus:pageRevenus, communes:pageAtlas, duel:pageDuel, donnees:pageDonnees,
  carte:()=>{initCarte(); if(GEO) montreCarte()},
  tsynthese:pageSyntheseComparee, situer:pageSituer, jumeaux:pageJumeaux,
  tduel:pageDuelEPCI, tcarte:pageCarteEPCI, tmethode:methodeEPCI};
const FAIT = {};

/* Deux espaces : « parmi les territoires » (comparaisons) et « de l'intérieur » (communes).
   L'adresse #espace/page permet d'envoyer un lien direct vers une page. */
const ESPACES = {
  territoires:{pages:['tsynthese','situer','jumeaux','tduel','tcarte','tmethode'],
               eyebrow:'Observatoire · parmi les territoires'},
  communes:{pages:['synthese','demo','logement','construction','emploi','tourisme','revenus',
                   'communes','duel','carte','donnees'], eyebrow:'Observatoire · de l\'intérieur'}
};
const espaceDe = p => Object.keys(ESPACES).find(e=>ESPACES[e].pages.includes(p));
const DERNIERE = {territoires:'tsynthese', communes:'synthese'};
const REDESSINE = new Set(['carte','tcarte']);
let PAGE = null;

function ouvre(p, depuisAdresse){
  const esp = espaceDe(p); if(!esp) return;
  PAGE = p; DERNIERE[esp] = p;
  const shell = document.querySelector('.shell');
  if(shell && shell.classList){ shell.classList.toggle('espace-territoires', esp==='territoires');
    shell.classList.toggle('espace-communes', esp==='communes') }
  document.querySelectorAll('.page').forEach(s=>s.classList.toggle('on', s.id==='p-'+p));
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on', b.dataset.p===p));
  document.querySelectorAll('.nav-espace').forEach(n=>n.classList.toggle('on', n.dataset.espace===esp));
  document.querySelectorAll('#espaces button').forEach(b=>{
    b.classList.toggle('on', b.dataset.espace===esp); b.setAttribute('aria-selected', b.dataset.espace===esp) });
  document.getElementById('rail-eyebrow').textContent = ESPACES[esp].eyebrow;
  compteurs(esp);
  if(!FAIT[p]){ RENDU[p] && RENDU[p](); FAIT[p]=1 }
  else if(REDESSINE.has(p)){ RENDU[p]() }
  if(!depuisAdresse) majAdresse();
  scrollTo({top:0, behavior:'instant'});
}
/* le duel garde l'EPCI choisi dans l'adresse : #territoires/tduel/241400415 */
function majAdresse(){
  if(typeof history==='undefined' || !history.replaceState || !PAGE) return;
  const suite = PAGE==='tduel' && duelSiren ? '/'+duelSiren : '';
  history.replaceState(null, '', '#'+espaceDe(PAGE)+'/'+PAGE+suite);
}
function pageDeAdresse(h){
  const [esp, p, extra] = String(h||'').replace(/^#/,'').split('/');
  if(p==='tduel' && extra && EP?.epci[extra]) duelSiren = extra;
  if(p && espaceDe(p)===esp) return p;
  if(ESPACES[esp]) return DERNIERE[esp];
  return null;
}
document.getElementById('nav').addEventListener('click', e=>{
  const b=e.target.closest('button'); if(b) ouvre(b.dataset.p);
});
document.getElementById('espaces').addEventListener('click', e=>{
  const b=e.target.closest('button'); if(b) ouvre(DERNIERE[b.dataset.espace]);
});
addEventListener('hashchange', ()=>{ const p=pageDeAdresse(location.hash); if(p && p!==PAGE) ouvre(p, true) });

let tRedim;
addEventListener('resize', ()=>{
  clearTimeout(tRedim);
  tRedim = setTimeout(()=>{
    RENDU[PAGE] && RENDU[PAGE]();
    if(LMAP) LMAP.resize();
    if(EMAP) EMAP.resize();
  }, 220);
});

function initSliders(){
  [['atlas-annee',2023],['duel-annee',2023],['map-annee',2023]].forEach(([id,def])=>{
    const s=document.getElementById(id);
    s.min=AN_MIN; s.max=AN_MAX; s.value=def; s.step=1;
    document.getElementById(id+'-v').textContent = def;
  });
  document.getElementById('atlas-annee').oninput = pageAtlas;
  document.getElementById('atlas-filtre').oninput = pageAtlas;
  document.getElementById('atlas-csv').onclick = exportCSV;
  document.querySelectorAll('[data-vue]').forEach(b=>b.onclick=()=>{
    atlasVue=b.dataset.vue;
    document.querySelectorAll('[data-vue]').forEach(x=>x.classList.toggle('on', x===b));
    pageAtlas();
  });
  const opts = COM.map(c=>`<option value="${c}">${NOM(c)}</option>`).join('');
  const a=document.getElementById('duel-a'), b=document.getElementById('duel-b');
  a.innerHTML=opts; b.innerHTML=opts;
  a.value='14117'; b.value='14225';
  a.onchange=b.onchange=pageDuel;
  document.getElementById('duel-annee').oninput = pageDuel;
  initSituer();
  initJumeaux();
  initSyntheseComparee();
  initDuelEPCI();
  initCarteEPCI();
}
initSliders();
function compteurs(esp){
  document.getElementById('data-counts').innerHTML = esp==='territoires' && EP
    ? `${NF.format(Object.keys(EP.epci).length)} EPCI comparés · ${EP_RATIOS.length} indicateurs<br>${EP_THEMES.length} thèmes · même calcul pour tous`
    : `${COM.length} communes · ${AN_MIN}–${AN_MAX}<br>${Object.keys(DATA.indicateurs).length} indicateurs communaux renseignés · ${NF.format(DATA.nb_valeurs)} valeurs`;
}
ouvre(pageDeAdresse(typeof location!=='undefined' ? location.hash : '') || 'tsynthese', true);
