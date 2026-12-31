/* ==========================================================================
   Navigation & initialisation
   En-tête à deux niveaux : la rubrique (Synthèse, Parmi les territoires, De l'intérieur,
   Outils & méthode, Rapports), puis les onglets de ses pages ; dessous, une barre de réglages.
   L'adresse garde l'espace d'origine de chaque page (#territoires/…, #communes/…) : la rubrique
   ne sert qu'au menu, les liens déjà diffusés restent valables.
   ========================================================================== */
const RENDU = {accueil:pageAccueil, synthese:pageSynthese, demo:pageDemo, logement:pageLogement,
  construction:pageConstruction, emploi:pageEmploi, tourisme:pageTourisme,
  revenus:pageRevenus, duel:pageDuel, donnees:()=>{pageAtlas(); pageDonnees()},
  carte:()=>{initCarte(); if(GEO) montreCarte()},
  tsynthese:pageSyntheseComparee, situer:pageSituer, jumeaux:pageJumeaux,
  tduel:pageDuelEPCI, tdechets:pageDechets, tcarte:pageCarteEPCI, tmethode:methodeEPCI,
  trapport:pageRapportEPCI, rapport:pageRapportCommunes};
const FAIT = {};

/* L'adresse #espace/page[/SIREN][?perim=…&annee=…&ind=…] permet d'envoyer un lien direct.
   La page d'ouverture, seule de son espace, s'écrit simplement #synthese. */
const ESPACES = {
  synthese:['accueil'],
  territoires:['tsynthese','situer','jumeaux','tduel','tdechets','tcarte','trapport','tmethode'],
  communes:['synthese','demo','logement','construction','emploi','tourisme','revenus',
            'duel','carte','rapport','donnees']
};
/* rubriques du menu ; « tdechets » n'a pas d'onglet mais reste joignable par son adresse */
const RUBRIQUES = {
  synthese:['accueil'],
  territoires:['tsynthese','tcarte','tdechets'],
  communes:['synthese','demo','logement','construction','emploi','tourisme','revenus','carte'],
  outils:['situer','jumeaux','tduel','duel','donnees','tmethode'],
  rapports:['trapport','rapport']
};
const THEMATIQUES = {demo:'Démographie', logement:'Logement', construction:'Construction',
  emploi:'Emploi', tourisme:"Capacité d'accueil", revenus:'Revenus'};
const AVEC_PERIMETRE = new Set(['accueil','tsynthese','situer','jumeaux','tduel','tdechets','trapport']);
const AVEC_ANNEE = new Set(['duel','carte','donnees']);
/* anciennes adresses : l'atlas des communes est passé dans la page Données (déc. 2026) */
const ALIAS = {communes:'donnees'};
const PERIM_DEFAUT = 'tour';
const espaceDe = p => Object.keys(ESPACES).find(e=>ESPACES[e].includes(p));
const rubriqueDe = p => Object.keys(RUBRIQUES).find(r=>RUBRIQUES[r].includes(p));
/* dernière page vue : par espace (adresse incomplète), par rubrique (clic dans le menu) */
const DERNIERE = {synthese:'accueil', territoires:'tsynthese', communes:'synthese'};
const DERNIERE_RUBRIQUE = Object.fromEntries(Object.entries(RUBRIQUES).map(([r,l])=>[r,l[0]]));
const REDESSINE = new Set(['carte','tcarte','trapport','rapport']);
/* les feuilles des rapports ont une largeur fixe (A4) : rien à redessiner au redimensionnement */
const LARGEUR_FIXE = new Set(['trapport','rapport']);
let PAGE = null;

function ouvre(p, depuisAdresse){
  p = ALIAS[p] || p;
  const esp = espaceDe(p), rub = rubriqueDe(p); if(!esp) return;
  fermeMenu(); libereTip();
  if(!depuisAdresse) viseIndicateur(null);
  const guide = document.getElementById('guide');     // le guide posé sous la synthèse n'accompagne pas les autres pages
  if(p!=='accueil' && guide?.dataset?.place==='page') guide.close();
  PAGE = p; DERNIERE[esp] = p; DERNIERE_RUBRIQUE[rub] = p;
  const shell = document.querySelector('.shell');
  if(shell && shell.classList){ shell.classList.toggle('espace-territoires', esp!=='communes');
    shell.classList.toggle('espace-communes', esp==='communes') }
  document.querySelectorAll('.page').forEach(s=>s.classList.toggle('on', s.id==='p-'+p));
  document.querySelectorAll('#nav [data-p]').forEach(b=>{
    b.classList.toggle('on', b.dataset.p===p);
    if(b.getAttribute('role')==='tab') b.setAttribute('aria-selected', b.dataset.p===p);
  });
  const theme = document.getElementById('theme-btn');
  theme.classList.toggle('on', p in THEMATIQUES);
  document.getElementById('theme-cour').textContent = p in THEMATIQUES ? ' · '+THEMATIQUES[p] : '';
  document.querySelectorAll('.nav-espace').forEach(n=>n.classList.toggle('on', n.dataset.rubrique===rub));
  document.querySelectorAll('#espaces button').forEach(b=>{
    b.classList.toggle('on', b.dataset.rubrique===rub); b.setAttribute('aria-selected', b.dataset.rubrique===rub) });
  barreContexte(esp, p);
  hauteurEntete();
  compteurs(esp);
  if(!FAIT[p]){ RENDU[p] && RENDU[p](); FAIT[p]=1 }
  else if(REDESSINE.has(p)){ RENDU[p]() }
  if(!depuisAdresse) majAdresse();
  scrollTo({top:0, behavior:'instant'});
  if(p==='situer') montreIndicateur();
}

/* la carte des EPCI occupe la hauteur de fenêtre restant sous l'en-tête */
function hauteurEntete(){
  const ent = document.querySelector('.entete'), racine = document.documentElement;
  if(ent && racine?.style && ent.offsetHeight) racine.style.setProperty('--haut-entete', ent.offsetHeight+'px');
}

/* --- barre de réglages commune -------------------------------------------- */
function barreContexte(esp, p){
  const host = document.getElementById('contexte');
  if(esp!=='communes'){
    const src = EP ? 'Données INSEE, OFGL et ADEME · extraction '+(EP.sources?.melodi?.extraction||EP.extraction) : '';
    if(AVEC_PERIMETRE.has(p) && EP){
      const n = epMembres(CTX.perim).length, def = EP.perimetres.find(x=>x.id===CTX.perim)||{};
      host.innerHTML = `<label for="ctx-perim">${p==='tduel'?'Répartition de référence':'Comparer avec'}
          <select id="ctx-perim">${EP.perimetres.map(x=>`<option value="${x.id}"${x.id===CTX.perim?' selected':''}>${x.l}</option>`).join('')}</select></label>
        <span class="info" title="${def.desc||''}. Ce réglage s'applique à toutes les pages de l'espace.">${fmt(n,0)} EPCI comparés · réglage commun à la synthèse, Se situer, Jumeaux, Duel et Rapport</span>
        <span class="src">${src}</span>`;
      document.getElementById('ctx-perim').onchange = e=>changePerimetre(e.target.value);
    } else {
      host.innerHTML = `<span class="info">${p==='tcarte' ? 'La carte couvre les 1 255 EPCI de France ; les classes de couleur sont calculées sur la France entière.'
        : 'Sources, définitions et limites des indicateurs comparés.'}</span><span class="src">${src}</span>`;
    }
  } else if(AVEC_ANNEE.has(p)){
    host.innerHTML = `<label for="ctx-annee">Année
        <input type="range" id="ctx-annee" min="${AN_MIN}" max="${AN_MAX}" step="1" value="${CTX.annee}">
        <span class="yearval" id="ctx-annee-v">${CTX.annee}</span></label>
      <span class="info">s'applique au duel, à la carte et à l'atlas des communes</span>
      <span class="src">${COM.length} communes · ${AN_MIN}–${AN_MAX}</span>`;
    document.getElementById('ctx-annee').oninput = e=>changeAnnee(+e.target.value);
  } else {
    host.innerHTML = `<span class="info">Millésime de référence : ${AN_REF}, dernier recensement complet</span>
      <span class="src">${COM.length} communes · ${AN_MIN}–${AN_MAX}</span>`;
  }
}
/* un réglage commun a changé : les pages déjà rendues qui en dépendent seront recalculées */
function perimePerimetre(){ jumeauSel = null; AVEC_PERIMETRE.forEach(p=>{ FAIT[p]=0 }) }
function perimeAnnee(){ ['duel','donnees'].forEach(p=>{ FAIT[p]=0 }) }
function changePerimetre(v){
  if(!EP?.perimetres.some(x=>x.id===v)) return;
  CTX.perim = v;
  perimePerimetre();
  barreContexte(espaceDe(PAGE), PAGE);
  if(AVEC_PERIMETRE.has(PAGE)){ RENDU[PAGE](); FAIT[PAGE]=1 }
  majAdresse();
}
function changeAnnee(a){
  CTX.annee = a;
  const v = document.getElementById('ctx-annee-v'); if(v) v.textContent = a;
  perimeAnnee();
  if(PAGE==='duel'){ pageDuel(); FAIT.duel=1 }
  if(PAGE==='donnees'){ pageAtlas(); FAIT.donnees=1 }   // seul l'atlas dépend de l'année
  if(PAGE==='carte') dessineCarte();
  majAdresse();
}

/* --- adresse ---------------------------------------------------------------- */
function majAdresse(){
  if(typeof history==='undefined' || !history.replaceState || !PAGE) return;
  const esp = espaceDe(PAGE);
  const suite = PAGE==='tduel' && duelSiren ? '/'+duelSiren : '';
  const q = [];
  if(esp!=='communes' && CTX.perim!==PERIM_DEFAUT) q.push('perim='+CTX.perim);
  if(PAGE==='situer' && situerInd) q.push('ind='+situerInd);
  if(esp==='communes' && CTX.annee!==AN_REF) q.push('annee='+CTX.annee);
  history.replaceState(null, '', '#'+(PAGE==='accueil' ? esp : esp+'/'+PAGE)+suite+(q.length?'?'+q.join('&'):''));
}
/* Lit une adresse et applique ses réglages. majAdresse n'écrit pas les valeurs par défaut :
   sur une page qui dépend d'un réglage, son absence désigne donc la valeur par défaut. */
function pageDeAdresse(h){
  const [chemin, requete] = String(h||'').replace(/^#/,'').split('?');
  const [esp, p0, extra] = chemin.split('/');
  if(!Object.hasOwn(ESPACES, esp)) return null;
  const p = Object.hasOwn(ALIAS, p0) ? ALIAS[p0] : p0 || (esp==='synthese' ? 'accueil' : p0);
  const q = new URLSearchParams(requete||'');       // tolère un « % » isolé, contrairement à decodeURIComponent
  const perim = q.get('perim') ?? (AVEC_PERIMETRE.has(p) ? PERIM_DEFAUT : null);
  const annee = q.get('annee') ?? (AVEC_ANNEE.has(p) ? AN_REF : null);
  if(EP?.perimetres.some(x=>x.id===perim)) CTX.perim = perim;
  if(annee!=null && +annee>=AN_MIN && +annee<=AN_MAX) CTX.annee = +annee;
  if(p==='situer') viseIndicateur(q.get('ind'));
  if(p==='tduel' && extra!==EP_NCPA && EP && Object.hasOwn(EP.epci, extra)) duelSiren = extra;
  return espaceDe(p)===esp ? p : DERNIERE[esp];
}
/* lien collé ou suivi dans l'onglet déjà ouvert : l'écran doit suivre les réglages de l'adresse */
function suitAdresse(){
  const perim = CTX.perim, annee = CTX.annee, duel = duelSiren, ind = situerInd;
  /* retour arrière jusqu'à l'adresse nue du site : c'est la synthèse */
  const p = pageDeAdresse(/^#?$/.test(location.hash) ? '#synthese' : location.hash); if(!p) return;
  if(CTX.perim!==perim) perimePerimetre();
  if(CTX.annee!==annee) perimeAnnee();
  if(duelSiren!==duel) FAIT.tduel = 0;
  if(p!==PAGE || CTX.perim!==perim || CTX.annee!==annee || duelSiren!==duel || situerInd!==ind) ouvre(p, true);
}

/* --- menu « Thématiques » --------------------------------------------------- */
function ouvreMenu(focusPremier){
  const b = document.getElementById('theme-btn'), m = document.getElementById('theme-menu');
  const r = b.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(r.left, innerWidth-230))+'px'; m.style.top = (r.bottom+4)+'px';
  m.classList.add('ouvert'); b.setAttribute('aria-expanded','true');
  if(focusPremier) (m.querySelector('button.on')||m.querySelector('button')).focus();
}
function fermeMenu(){
  const m = document.getElementById('theme-menu'); if(!m) return;
  m.classList.remove('ouvert'); document.getElementById('theme-btn').setAttribute('aria-expanded','false');
}
const menuOuvert = () => document.getElementById('theme-menu').classList.contains('ouvert');

document.getElementById('nav').addEventListener('click', e=>{
  const b = e.target.closest('button'); if(!b) return;
  if(b.id==='theme-btn'){ menuOuvert() ? fermeMenu() : ouvreMenu(false); return }
  if(b.dataset.p) ouvre(b.dataset.p);
});
/* clavier : flèches entre onglets, flèche bas pour ouvrir le menu, Échap pour le fermer */
document.getElementById('nav').addEventListener('keydown', e=>{
  const dansMenu = e.target.closest('.deroul-menu');
  if(dansMenu){
    const items = [...dansMenu.querySelectorAll('button')], i = items.indexOf(e.target);
    if(e.key==='ArrowDown'){ e.preventDefault(); items[(i+1)%items.length].focus() }
    else if(e.key==='ArrowUp'){ e.preventDefault(); items[(i-1+items.length)%items.length].focus() }
    else if(e.key==='Escape' || e.key==='Tab'){ fermeMenu(); document.getElementById('theme-btn').focus() }
    return;
  }
  if(e.target.id==='theme-btn' && e.key==='ArrowDown'){ e.preventDefault(); ouvreMenu(true); return }
  const barre = e.target.closest('.nav-espace'); if(!barre) return;
  const tabs = [...barre.querySelectorAll(':scope > button, :scope > .deroulant > .deroul-btn')];
  const i = tabs.indexOf(e.target); if(i<0) return;
  const cible = {ArrowRight:i+1, ArrowLeft:i-1, Home:0, End:tabs.length-1}[e.key];
  if(cible==null) return;
  e.preventDefault(); fermeMenu(); tabs[(cible+tabs.length)%tabs.length].focus();
});
addEventListener('click', e=>{ if(menuOuvert() && !e.target.closest('.deroulant')) fermeMenu() });
addEventListener('scroll', ()=>{ if(menuOuvert()) fermeMenu() }, {passive:true});

document.getElementById('espaces').addEventListener('click', e=>{
  const b=e.target.closest('button'); if(b) ouvre(DERNIERE_RUBRIQUE[b.dataset.rubrique]);
});
/* clavier : flèches, Début et Fin d'une rubrique à l'autre, comme entre les onglets */
document.getElementById('espaces').addEventListener('keydown', e=>{
  const tabs = [...document.querySelectorAll('#espaces button')], i = tabs.indexOf(e.target); if(i<0) return;
  const cible = {ArrowRight:i+1, ArrowLeft:i-1, Home:0, End:tabs.length-1}[e.key];
  if(cible==null) return;
  e.preventDefault(); tabs[(cible+tabs.length)%tabs.length].focus();
});
addEventListener('hashchange', suitAdresse);

/* --- actions : copier le lien, imprimer -------------------------------------- */
function copierLien(b, url){
  const ok = ()=>{ b.textContent = 'Lien copié'; b.classList.add('copie-ok');
    setTimeout(()=>{ b.textContent = 'Copier le lien'; b.classList.remove('copie-ok') }, 2000) };
  if(navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(ok, ()=>copieSecours(url, ok));
  else copieSecours(url, ok);
}
function copieSecours(url, ok){
  const t = document.createElement('textarea'); t.value = url; document.body.appendChild(t); t.select();
  try{ document.execCommand('copy'); ok() }catch(_){ /* l'adresse reste visible dans la barre du navigateur */ }
  t.remove();
}
document.getElementById('act-lien').onclick = e=>copierLien(e.currentTarget, location.href);
document.getElementById('act-print').onclick = ()=>{ if(typeof print==='function') print() };

/* sur papier, rien ne se déplie : les encadrés « Méthode et limites » s'ouvrent le temps d'imprimer */
let replies = [];
addEventListener('beforeprint', ()=>{ replies = [...document.querySelectorAll('.page.on .methode:not([open])')]; replies.forEach(d=>{ d.open = true }) });
addEventListener('afterprint', ()=>{ replies.forEach(d=>{ d.open = false }); replies = [] });

let tRedim;
addEventListener('resize', ()=>{
  clearTimeout(tRedim);
  fermeMenu();
  tRedim = setTimeout(()=>{
    hauteurEntete();
    if(!LARGEUR_FIXE.has(PAGE)) RENDU[PAGE] && RENDU[PAGE]();
    if(LMAP) LMAP.resize();
    if(EMAP) EMAP.resize();
  }, 220);
});

function initSliders(){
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
  initAccueil();
  initSituer();
  initJumeaux();
  initSyntheseComparee();
  initDuelEPCI();
  initDechets();
  initCarteEPCI();
}
initSliders();
function compteurs(esp){
  document.getElementById('data-counts').innerHTML = esp!=='communes' && EP
    ? `${NF.format(Object.keys(EP.epci).length)} EPCI comparés · ${EP_RATIOS.length} indicateurs · ${EP_THEMES.length} thèmes · même calcul pour tous.`
    : `${COM.length} communes · ${AN_MIN}–${AN_MAX} · ${Object.keys(DATA.indicateurs).length} indicateurs communaux renseignés · ${NF.format(DATA.nb_valeurs)} valeurs.`;
}
ouvre(pageDeAdresse(typeof location!=='undefined' ? location.hash : '') || 'accueil', true);
