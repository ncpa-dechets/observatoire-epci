const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8').replace(/\r\n/g,'\n');
const data = JSON.parse(html.match(/const DATA = (.*);\r?\n/)[1]);
const surfaces = JSON.parse(html.match(/const SUPERFICIES = (.*);\r?\n/)[1]);
const epci = JSON.parse(html.match(/const EPCI = (.*);\r?\n/)[1]);
const pyramide = JSON.parse(html.match(/const PYRAMIDE = (.*);\r?\n/)[1]);
const modules = fs.readdirSync(path.join(root,'src/js')).filter(f=>f.endsWith('.js')).sort()
  .map(f=>fs.readFileSync(path.join(root,'src/js',f),'utf8').replace(/\r\n/g,'\n'));

// Un double de DOM minimal permet d'exécuter les fonctions de restitution.
// Ces tests vérifient les valeurs et attributs produits, pas la mise en page navigateur.
class Element {
  constructor(){
    this.style={}; this.attrs={}; this.children=[]; this.dataset={}; this.options=[];
    this.classList={toggle(){},add(){},remove(){}}; this.clientWidth=1000; this.value='';
  }
  set innerHTML(value){this.markup=value;this.children=[]}
  get innerHTML(){return this.markup||''}
  setAttribute(k,v){this.attrs[k]=String(v)}
  appendChild(e){this.children.push(e);return e}
  addEventListener(){}
  querySelectorAll(){return []}
}
// opts.pyramide : remplace la pyramide du livrable ; null = constante PYRAMIDE absente
// opts.memoire : Map tenant lieu de localStorage ; le guide d'accueil devient alors une vraie fenêtre
// opts.hash : adresse à l'ouverture ; navigue(hash) simule un lien collé dans l'onglet déjà ouvert
function app(mutator=()=>{}, opts={}){
  const fixture=structuredClone(data);mutator(fixture);
  const nodes=new Map();
  const node=id=>{if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id)};
  const ecouteurs=[];
  const context=vm.createContext({console,document:{getElementById:node,querySelector:node,
    querySelectorAll:()=>[],createElement:()=>new Element(),createElementNS:()=>new Element()},
    addEventListener(type,f){ecouteurs.push([type,f])},scrollTo(){},setTimeout,clearTimeout,Blob,URL,URLSearchParams});
  if('hash' in opts) context.location={hash:opts.hash};
  if(opts.memoire){
    context.localStorage={getItem:k=>opts.memoire.get(k)??null,setItem:(k,v)=>opts.memoire.set(k,String(v)),
      removeItem:k=>opts.memoire.delete(k)};
    const guide=node('guide'), actions={};
    Object.assign(guide,{open:false,showModal(){this.open=true},close(){this.open=false;actions.close?.()},
      addEventListener:(type,f)=>{actions[type]=f},querySelector:()=>null,
      coche:checked=>actions.change({target:{id:guide.innerHTML.match(/type="checkbox" id="([^"]+)"/)[1],checked}})});
  }
  vm.runInContext(`const DATA=${JSON.stringify(fixture)}; const SUPERFICIES=${JSON.stringify(surfaces)}; const EPCI=${JSON.stringify(epci)};`,context);
  const pyr='pyramide' in opts ? opts.pyramide : pyramide;
  if(pyr) vm.runInContext(`const PYRAMIDE=${JSON.stringify(pyr)};`,context);
  vm.runInContext(modules.join('\n'),context);
  const navigue=hash=>{context.location={hash};ecouteurs.filter(([type])=>type==='hashchange').forEach(([,f])=>f())};
  const emet=(type,e)=>ecouteurs.filter(([x])=>x===type).forEach(([,f])=>f(e));
  return {run:code=>vm.runInContext(code,context),node,navigue,emet};
}
function close(actual,expected){assert.ok(Math.abs(actual-expected)<0.001,`${actual} != ${expected}`)}

test('un seul livrable contient les données et les modules actuels',()=>{
  const entry=fs.readFileSync(path.join(root,'index.html'),'utf8');
  assert.ok(!entry.includes('const DATA'));
  assert.ok(entry.includes('href="dist/index.html"'));
  modules.forEach(source=>assert.ok(html.includes(source)));
  assert.ok(!html.includes('@@SCRIPTS@@'));
  const a=app();
  close(a.run("g('I097','14117',2023)"),14);
  assert.equal(a.run("g('I041','14117',2023)"),8774);
});

test('les flux annuels et les revenus ne sont pas reportés',()=>{
  const a=app();
  assert.equal(a.run("E('I054',2024)"),222);
  assert.equal(a.run("E('I054',2025)"),null);
  assert.equal(a.run("E('D_REAL',2025)"),null);
  assert.equal(a.run("g('I073','14117',2023)"),null);
  assert.equal(a.run("g('I385','14117',2027)"),null);
});

test('les stocks reportés conservent les millésimes de leurs composantes',()=>{
  const a=app();
  assert.equal(a.run("gInfo('D_TXRS','14117',2026).an"),2023);
  assert.equal(a.run("gInfo('D_TXRS','14117',2026).report"),true);
  assert.equal(a.run("gInfo('D_AUT1K','14117',2025).annees.join('|')"),'2023|2025');
  assert.equal(a.run("gInfo('D_AUT1K','14117',2025).report"),true);
  close(a.run("g('D_TVAM','14117',2026)"),a.run("g('D_TVAM','14117',2023)"));
  close(a.run("E('D_TVAM',2026)"),a.run("E('D_TVAM',2023)"));
});

test('une lacune à un millésime connu ne récupère pas une valeur antérieure',()=>{
  const a=app(d=>delete d.series.I001['14117']['2023']);
  assert.equal(a.run("g('I001','14117',2023)"),null);
  assert.equal(a.run("g('I001','14117',2026)"),null);
  assert.equal(a.run("E('I001',2023)"),null);
  assert.equal(a.run("E('D_DENSP',2023)"),null);
  a.run("ouvre('synthese')");
  assert.match(a.node('kpi-synth').innerHTML,/Population municipale<\/div>\s*<div class="val">–/);
});

test('une absence touristique ne devient ni un zéro ni un total partiel',()=>{
  const a=app();
  for(const k of ['D_LITSM','D_LITS','D_PRESS','D_POINTE']){
    assert.equal(a.run(`g('${k}','14117',2010)`),null);
    assert.equal(a.run(`E('${k}',2010)`),null);
  }
  const missing=app(d=>delete d.series.I385['14117']['2023']);
  assert.equal(missing.run("g('D_LITSM','14117',2023)"),null);
  assert.equal(missing.run("E('D_LITS',2023)"),null);
  const zero=app(d=>{for(const k of ['I385','I387','I390'])d.series[k]['14117']['2023']=0});
  assert.equal(zero.run("g('D_LITSM','14117',2023)"),0);
});

test('les surfaces des logements commencés sont pondérées par les commencés',()=>{
  const a=app();
  close(a.run("E('I056::commences',2023)"),97.15325670498085);
  close(a.run("E('I056::commences',2024)"),85.86486486486487);
  assert.equal(a.run("E('I056::commences',2025)"),null);
});

test('les valeurs EPCI INSEE sont utilisées au bon millésime',()=>{
  const a=app();
  assert.equal(a.run("E('I073',2023)"),26780);
  assert.equal(a.run("E('I075',2023)"),10.6);
  assert.equal(a.run("EInfo('I073',2023).statut"),'publié INSEE');
  assert.equal(a.run("estApprox('I073',2023)"),false);
  assert.equal(a.run("estApprox('I073',2021)"),true);
  assert.equal(a.run("E('I073',2022)"),null);
  assert.equal(a.run("E('I073',2026)"),null);
  a.run('pageRevenus()');
  assert.match(a.node('flag-rev').innerHTML,/pas directement comparable/);
  assert.match(a.node('kpi-rev').innerHTML,/26[\s\u202f]780/);
});

test('sans base EPCI, aucune approximation ne remplace le chiffre officiel récent',()=>{
  const a=app(d=>{d.epci={};d.series.I073['14117']['2023']=30000});a.run('pageRevenus()');
  assert.match(a.node('kpi-rev').innerHTML,/Valeur INSEE indisponible/);
  assert.equal(a.run('dernierRevenuEPCI()'),null);
  assert.equal(a.run("E('I073',2023)"),null);
});

test('le repère du comparateur reste dans les bornes communales',()=>{
  const a=app();
  assert.equal(a.run(`SOCLE.every(k=>{const v=vals(k,2023).map(o=>o.v),m=medianeCommunes(k,2023);
    return !v.length || m>=Math.min(...v)&&m<=Math.max(...v)})`),true);
  a.run('pageDuel()');
  const lines=a.node('c-duel-profil').children[0].children.filter(e=>e.attrs['stroke-dasharray']==='3 2');
  assert.ok(lines.length>0);
  lines.forEach(e=>assert.ok(+e.attrs.x1>=168&&+e.attrs.x1<=926));
});

test('la carte efface les couleurs et infobulles pour un indicateur sans aucune donnée',()=>{
  const a=app(d=>{Object.keys(d.series.I073).forEach(c=>{d.series.I073[c]={}})});
  a.run(`let updates=0;GEO={features:[{properties:{code_insee:'14117'}}]};CARTE_PRETE=true;
    LMAP={getSource:()=>({setData:()=>updates++})};
    document.getElementById('map-ind').value='D_TXRS';
    CTX.annee=2023;dessineCarte();
    document.getElementById('map-ind').value='I073';dessineCarte();`);
  assert.equal(a.run('updates'),2);
  assert.equal(a.run('GEO.features[0].properties._fill'),null);
  assert.match(a.run('GEO.features[0].properties._tip'),/Donnée absente/);
  assert.match(a.node('map-legend').innerHTML,/Aucune donnée/);
});

test('la carte montre le dernier millésime disponible quand l’année choisie est vide, et le signale',()=>{
  const a=app();
  /* revenus communaux : 2012–2021, rien en 2023 */
  const ans=a.run("anneesCarte('I073').join(',')").split(',').map(Number);
  assert.ok(!ans.includes(2023));
  const dernier=Math.max(...ans);
  assert.equal(a.run("anCarte('I073',2023)"),dernier);
  assert.equal(a.run("anCarte('I073',2018)"),Math.max(...ans.filter(x=>x<2018)));
  assert.equal(a.run("anCarte('I073',2010)"),Math.min(...ans));
  assert.equal(a.run(`anCarte('I073',${dernier})`),dernier);
  a.run(`GEO={features:[{properties:{code_insee:'14117'}}]};CARTE_PRETE=true;
    LMAP={getSource:()=>({setData:()=>{}}),setLayoutProperty:()=>{}};
    document.getElementById('map-ind').value='I073';CTX.annee=2023;dessineCarte();`);
  assert.ok(a.run('GEO.features[0].properties._fill'));
  assert.match(a.node('map-legend').innerHTML,new RegExp(`Pas de donnée en 2023 .*carte de <b>${dernier}</b>`));
  /* la liste des indicateurs affiche la période couverte */
  a.run("remplitIndicateurs(themeCarte('I073'),'I073')");
  assert.match(a.node('map-ind').innerHTML,new RegExp(`· ${Math.min(...ans)}–${dernier}`));
});

test('la carte range chaque indicateur dans une thématique du classeur',()=>{
  const a=app();
  /* aucun indicateur calculé ne reste hors thématique */
  assert.equal(a.run("INDIC_CARTE().filter(k=>!/^\\d+\\./.test(themeCarte(k))).join(',')"),'');
  assert.equal(a.run("themeCarte('D_TXRS')"),a.run("themeDe('I039')"));
  assert.equal(a.run("themeCarte('D_LITS')"),a.run("themeDe('I385')"));
  /* la liste des indicateurs ne montre que la thématique choisie, en deux groupes */
  a.run("remplitIndicateurs(themeCarte('D_LITS'),'D_PRESS')");
  const html=a.node('map-ind').innerHTML;
  assert.match(html,/cercles proportionnels[\s\S]*D_LITS/);
  assert.match(html,/aplats de couleur[\s\S]*D_PRESS/);
  assert.doesNotMatch(html,/"D_TXRS"/);
  assert.equal(a.node('map-ind').value,'D_PRESS');
  a.run("remplitIndicateurs(themeCarte('D_TXRS'),'D_PRESS')");
  assert.notEqual(a.node('map-ind').value,'D_PRESS');
});

test('la carte représente les effectifs par cercles proportionnels et les taux par aplats',()=>{
  const a=app();
  assert.equal(a.run("estStock('I001')"),true);
  assert.equal(a.run("estStock('D_LITS')"),true);
  assert.equal(a.run("estStock('D_TXRS')"),false);
  assert.equal(a.run("estStock('I073')"),false);
  a.run(`let vis=null;GEO={features:[{properties:{code_insee:'14117'}},{properties:{code_insee:'14009'}}]};CARTE_PRETE=true;
    CENTRES={features:[{properties:{_code:'14117'}},{properties:{_code:'14009'}}]};
    LMAP={getSource:()=>({setData:()=>{}}),setLayoutProperty:(l,p,v)=>{vis=v}};
    document.getElementById('map-ind').value='I001';CTX.annee=2023;dessineCarte();`);
  assert.equal(a.run('vis'),'visible');
  assert.equal(a.run('GEO.features[0].properties._fill'),null);
  const r=a.run('CENTRES.features.map(f=>f.properties._r)');
  assert.ok(r.every(x=>x>0 && x<=30));
  /* surface proportionnelle : rapport des rayons = racine du rapport des valeurs */
  const v=a.run("[g('I001','14117',2023),g('I001','14009',2023)]");
  close(r[0]/r[1], Math.sqrt(v[0]/v[1]));
  assert.match(a.node('map-legend').innerHTML,/<circle/);
  a.run(`document.getElementById('map-ind').value='D_TXRS';dessineCarte();`);
  assert.equal(a.run('vis'),'none');
  assert.ok(a.run('GEO.features[0].properties._fill'));
});

test('le CSV conserve année demandée, sources, millésimes réels et valeurs absentes',()=>{
  const a=app();
  const csv=a.run("csvAtlas(2025,['I054','D_AUT1K'])");
  const rows=csv.trim().split('\n');
  assert.equal(rows.length,1+39*2);
  assert.match(rows[0],/millesimes_sources/);
  assert.match(rows[0],/sources/);
  assert.match(rows.find(r=>r.includes('"14117"')&&r.includes('"I054"')),/"absent"/);
  assert.match(rows.find(r=>r.includes('"14117"')&&r.includes('"D_AUT1K"')),/"2023\|2025";"calculé";"oui"/);
  assert.match(a.run("csvAtlas(2023,['I073'])"),/"26780";"€\/an";"2023";"publié INSEE"/);
});

test('le bandeau applique les proportions une seule fois et les compteurs viennent des données',()=>{
  const a=app();
  a.run("ouvre('synthese')");
  const widths=[...a.node('ruban').innerHTML.matchAll(/class="rub-fill" style="width:([^%]+)%"/g)].map(m=>+m[1]);
  assert.deepEqual(widths,[100,100,100]);
  const segments=[...a.node('ruban').innerHTML.matchAll(/class="rub-seg" style="width:([^%]+)%/g)].map(m=>+m[1]);
  close(segments[0],31981/139722.5455*100);
  assert.ok(a.node('data-counts').innerHTML.includes(Object.keys(data.indicateurs).length+' indicateurs'));
  assert.ok(a.node('data-counts').innerHTML.includes(data.nb_valeurs.toLocaleString('fr-FR')));
});

test('une barre empilée incomplète ne présente pas un total partiel',()=>{
  const a=app();
  a.run("stackChart(document.getElementById('test-stack'),[2023],[{n:'A',v:[10]},{n:'B',v:[null]}],{legend:false})");
  const graph=a.node('test-stack').children[0];
  assert.ok(graph.children.some(e=>e.textContent==='–'));
  assert.ok(!graph.children.some(e=>e.style.cursor==='crosshair'));
});

test('toutes les restitutions hors carte s’exécutent et aucun SVG ne contient NaN ou Infinity',()=>{
  const a=app();
  a.run(`for(const [nom,rendu] of Object.entries(RENDU)){if(nom!=='carte')rendu()}`);
  a.run("atlasVue='tout';pageAtlas()");
  const inspect=e=>{for(const v of Object.values(e.attrs))assert.ok(!/NaN|Infinity/.test(v),v);e.children.forEach(inspect)};
  for(const id of ['c-pop','c-constr','c-cst-surf','c-duel-profil','c-heat'])inspect(a.node(id));
});

test('pyramide des âges : 21 tranches, totaux de l’EPCI égaux aux communes, rendu sans NaN',()=>{
  const t=pyramide.t, somme=o=>o.F.concat(o.M).reduce((a,b)=>a+b,0);
  assert.ok(t[pyramide.ncpa] && t.FRANCE);
  for(const o of Object.values(t)){assert.equal(o.F.length,21);assert.equal(o.M.length,21)}
  const communes=Object.keys(data.communes).filter(c=>t[c]);
  assert.equal(communes.length,Object.keys(data.communes).length);
  // tranches arrondies au dixième : tolérance de 0,1 %, comme dans fetch_pyramide.py
  const epciTot=somme(t[pyramide.ncpa]), comTot=communes.reduce((a,c)=>a+somme(t[c]),0);
  assert.ok(Math.abs(epciTot/comTot-1)<0.001,`${epciTot} != ${comTot}`);
  const a=app();
  const inspect=e=>{for(const v of Object.values(e.attrs))assert.ok(!/NaN|Infinity/.test(v),v);e.children.forEach(inspect)};
  a.run('pageDemo()');
  assert.match(a.node('pyr-kpi').innerHTML,/France : /);
  inspect(a.node('c-demo-pyramide'));
  const petite=communes.sort((x,y)=>somme(t[x])-somme(t[y]))[0];
  a.run(`PYR_CHOIX='${petite}'; blocPyramide()`);
  assert.match(a.node('pyr-kpi').innerHTML,/EPCI : /);
  assert.match(a.node('pyr-note').innerHTML,/moins de 500 habitants/);
  inspect(a.node('c-demo-pyramide'));
  const p=a.run(`profilAges('${pyramide.ncpa}')`);
  close(p.F.concat(p.M).reduce((x,y)=>x+y,0),100);
});

test('pyramide des âges : sans données, la page Démographie se rend et l’annonce',()=>{
  const a=app(()=>{},{pyramide:null});
  a.run('pageDemo()');
  assert.match(a.node('c-demo-pyramide').innerHTML,/non disponibles/);
  assert.equal(a.node('pyr-ctrls').style.display,'none');
  assert.equal(a.node('pyr-kpi').innerHTML,'');
});

/* --- comparaison inter-EPCI ------------------------------------------------ */
test('médiane, quantile et percentile sur un jeu connu',()=>{
  const a=app();
  assert.equal(a.run('mediane([3,null,1,2])'),2);
  assert.equal(a.run('mediane([4,1,3,2])'),2.5);
  close(a.run('quantile([0,10,20,30,40],0.25)'),10);
  const r=a.run("epRang('POP',EP_NCPA,epMembres('france'))");
  const xs=Object.values(epci.epci).map(e=>e.v[0]).filter(x=>x!=null);
  assert.equal(r.rang, xs.filter(x=>x>r.v).length+1);
  assert.equal(r.n, xs.length);
  assert.ok(r.pct>=0 && r.pct<=100);
});

test('NCPA figure dans chaque périmètre, qui compte au moins 20 EPCI',()=>{
  const a=app();
  for(const p of epci.perimetres){
    const m=a.run(`epMembres('${p.id}')`);
    assert.ok(m.includes('200065563'),p.id);
    assert.ok(m.length>=20,`${p.id} : ${m.length}`);
  }
  assert.ok(a.run("epGroupe('ca').every(s=>EP.epci[s].nat==='CA')"));
});

test('la valeur de NCPA affichée est celle du comparateur INSEE',()=>{
  const lignes=fs.readFileSync(path.join(root,'data/processed/epci_insee.csv'),'utf8').split('\n')
    .filter(l=>l.startsWith('200065563,EPCI,DS_RP_LOGEMENT_PRINC.DWELLINGS') && l.includes(',2023,'));
  const val=m=>+lignes.find(l=>l.split(',')[2]===m).split(',')[4];
  const attendu=val('DS_RP_LOGEMENT_PRINC.DWELLINGS_OCS_DW_SEC_DW_OCC')/val('DS_RP_LOGEMENT_PRINC.DWELLINGS')*100;
  const a=app();
  close(a.run("epV(EP_NCPA,'TX_RS')"), attendu);
  assert.equal(a.run("epV(EP_NCPA,'MED_SL')"),26780);
});

test('jumeaux : distance nulle à soi-même, NCPA exclue, classement sensible aux poids',()=>{
  const a=app();
  assert.equal(a.run("epDistance(EP_NCPA,EP_NCPA,epParams(epMembres('france')),epPoids()).d"),0);
  const egaux=a.run("epJumeaux('france',null,10)");
  assert.equal(egaux.length,10);
  assert.ok(!egaux.some(j=>j.siren==='200065563'));
  egaux.slice(1).forEach((j,i)=>assert.ok(j.d>=egaux[i].d));
  const seul=t=>`Object.fromEntries(EP_THEMES.map(x=>[x, x==='${t}'?2:0]))`;
  const eco=a.run(`epJumeaux('france',${seul('Économie')},10)`);
  assert.notDeepEqual(eco.map(j=>j.siren),egaux.map(j=>j.siren));
  eco.forEach(j=>j.detail.forEach(x=>assert.equal(a.run(`EP_RATIO('${x.id}').t`),'Économie')));
  assert.equal(a.run(`epJumeaux('france',${seul('aucun')},10).length`),0);
});

test('jumeaux : les finances, l’intégration et les déchets sont exclus par défaut de la ressemblance',()=>{
  const a=app();
  const gestion=['Finances','Intégration','Déchets','Service déchets'];
  const defaut=a.run("epJumeaux('france',null,10)").map(j=>j.siren);
  const explicite=a.run(`epJumeaux('france',Object.fromEntries(EP_THEMES.map(t=>[t,${JSON.stringify(gestion)}.includes(t)?0:1])),10)`).map(j=>j.siren);
  assert.deepEqual(defaut,explicite);
  assert.ok(a.run(`epJumeaux('france',null,1)[0].detail.every(x=>!${JSON.stringify(gestion)}.includes(EP_RATIO(x.id).t))`));
  assert.ok(a.run("EP_THEMES.includes('Déchets') && EP_THEMES.includes('Service déchets')"));
  assert.ok(a.run("EP_THEMES.includes('Finances') && EP_THEMES.includes('Rayonnement') && EP_THEMES.includes('Tourisme')"));
});

test('les valeurs Melodi et OFGL de NCPA sont celles des sources',()=>{
  const lire=(f,m)=>fs.readFileSync(path.join(root,'data/processed',f),'utf8').split('\n')
    .filter(l=>l.startsWith('200065563,EPCI,'+m+','));
  const ofgl=lire('epci_finances.csv','OFGL.DRF').map(l=>l.split(',')).sort((x,y)=>x[3]-y[3]).pop();
  const a=app();
  close(a.run("epV(EP_NCPA,'DRF_HAB')"), Math.round(+ofgl[4]*1e4)/1e4);
  const v=m=>+lire('epci_melodi.csv',m)[0].split(',')[4];
  close(a.run("epV(EP_NCPA,'ICE')"), Math.round(v('MELODI.EMP_LT')/v('MELODI.NAV_TOTAL')*100*1e4)/1e4);
});

test('intégration : CIF et parts de l’EPCI de NCPA conformes à l’OFGL, montrés à part face aux agglomérations',()=>{
  const lignes=fs.readFileSync(path.join(root,'data/processed/epci_integration.csv'),'utf8').split('\n')
    .filter(l=>l.startsWith('200065563,EPCI,')).map(l=>l.split(','));
  const dernier=m=>lignes.filter(l=>l[2]===m).sort((x,y)=>x[3]-y[3]).pop();
  const a=app();
  const cif=dernier('OFGL.CIF');
  close(a.run("epV(EP_NCPA,'CIF')"), Math.round(+cif[4]*100*1e4)/1e4);
  assert.equal(a.run("EP_RATIO('CIF').per"), cif[3]);
  const g=dernier('OFGL.EI_PERS_GFP'), c=dernier('OFGL.EI_PERS_COM');
  assert.equal(g[3],c[3]);
  close(a.run("epV(EP_NCPA,'PART_PERS_EPCI')"), Math.round(+g[4]/(+g[4]+ +c[4])*100*1e4)/1e4);
  assert.equal(a.run("EP_RATIO('CIF').t"),'Intégration');
  assert.ok(a.run("themeNote('Intégration').length>50"));
  const f=a.run('epFaceAgglo()');
  assert.deepEqual([...f.integration.map(l=>l.id)],['CIF','PART_DRF_EPCI','PART_PERS_EPCI']);
  assert.ok(f.lignes.every(l=>a.run(`EP_RATIO('${l.id}').t`)!=='Intégration'));
  f.integration.forEach(l=>assert.ok(l.v!=null && l.mca!=null && l.mcc!=null, l.id));
  a.run("ouvre('tsynthese')");
  assert.match(a.node('ts-agglo').innerHTML,/Intégration de l'EPCI[\s\S]*CIF/);
  assert.ok(!/NaN|undefined/.test(a.node('ts-agglo').innerHTML));
});

test('les exports inter-EPCI sont en format long et complets',()=>{
  const a=app();
  a.run("CTX.perim='ca'");
  const s=a.run('csvSituer()'), n=a.run("epMembres('ca').length");
  assert.deepEqual([...s[0].slice(0,6)],['siren','territoire','nature','departement','perimetre','id_ratio']);
  assert.equal(s.length-1, n*epci.ratios.length);
  a.run("CTX.perim='tour'");
  const j=a.run('csvJumeaux()');
  assert.equal(j.length-1, 10*epci.ratios.length);
  assert.ok(j.slice(1).every(r=>r[6]==='Littorales et touristiques'));
});

test('les onglets inter-EPCI se rendent sans NaN ni Infinity',()=>{
  const a=app();
  a.run('initSituer();initJumeaux();pageSituer();pageJumeaux()');
  for(const id of ['situer-corps','situer-agglo','situer-kpi','jum-liste','jum-detail']){
    const h=a.node(id).innerHTML;
    assert.ok(h.length>200,id);
    assert.ok(!/NaN|Infinity|undefined/.test(h),id);
  }
  assert.ok(a.node('situer-corps').innerHTML.includes('31 981') || a.node('situer-corps').innerHTML.includes('31 981'));
});

/* --- deux espaces, synthèse comparative, duel, carte ------------------------ */
test('deux espaces : chaque page appartient à un seul espace, adresse lue et réécrite',()=>{
  const a=app();
  assert.equal(a.run('PAGE'),'accueil');          // la synthèse est la page d'ouverture
  const pages=a.run('Object.values(ESPACES).flat()');
  assert.equal(new Set(pages).size,pages.length);
  assert.equal(a.run('Object.keys(RENDU).filter(p=>!espaceDe(p)).length'),0);
  assert.equal(a.run("pageDeAdresse('#communes/demo')"),'demo');
  assert.equal(a.run("pageDeAdresse('#communes/jumeaux')"),'synthese');   // page d'un autre espace
  assert.equal(a.run("pageDeAdresse('#inconnu/x')"),null);
  assert.equal(a.run("pageDeAdresse('#territoires/tduel/200069532')"),'tduel');
  assert.equal(a.run('duelSiren'),'200069532');
  a.run("ouvre('tduel')");
  assert.ok(a.node('td-tableau').innerHTML.includes('CA Lisieux Normandie'));
  a.run("ouvre('demo')"); assert.equal(a.run('DERNIERE.communes'),'demo');
  assert.equal(a.run('DERNIERE.territoires'),'tduel');
});

test('synthèse comparative : un message par thème, rangs cohérents, sans NaN',()=>{
  const a=app();
  a.run("ouvre('tsynthese')");
  for(const id of ['ts-kpi','ts-messages','ts-jumeaux','ts-agglo','ts-sources']){
    const h=a.node(id).innerHTML; assert.ok(h.length>100,id); assert.ok(!/NaN|Infinity|undefined/.test(h),id);
  }
  const m=a.run("messagesSynthese('tour')");
  assert.equal(m.length, a.run('EP_THEMES.length'));
  m.forEach(x=>{
    const rg=a.run(`epRang('${x.r.id}',EP_NCPA,epMembres('tour'))`);
    assert.deepEqual([x.rg.rang,x.rg.bas,x.rg.n],[rg.rang,rg.bas,rg.n]);
    assert.ok(!a.run(`EP_SANS_MESSAGE.has('${x.r.id}')`));
  });
  assert.ok(a.run("epFaceAgglo().lignes.every(l=>!EP_THEMES_GESTION.has(EP_RATIO(l.id).t))"));
});

test('profil de synthèse : une ligne par message, point placé au percentile',()=>{
  const a=app();
  for(const perim of ['france','tour']){
    a.run("ouvre('tsynthese')"); a.run(`changePerimetre('${perim}')`);
    const h=a.node('ts-profil').innerHTML;
    assert.ok(h.includes('<svg'),perim); assert.ok(!/NaN|Infinity|undefined/.test(h),perim);
    const m=a.run(`messagesSynthese('${perim}')`);
    const cx=[...h.matchAll(/class="profil-pt" cx="([^"]+)"/g)].map(x=>+x[1]);
    assert.equal(cx.length,m.length,perim);
    const [x0,x1]=a.run('[PROFIL.x0,PROFIL.x1]');
    m.forEach((x,i)=>assert.ok(Math.abs(cx[i]-(x0+x.rg.pct/100*(x1-x0)))<0.1,`${perim} ${x.theme}`));
  }
  // un percentile extrême reste dans la piste
  const h=a.run("profilSynthese([{theme:'Test',r:EP_RATIO('TX_RS'),rg:{v:1,pct:0,rang:9,bas:1,n:9},st:{med:1}},{theme:'Test2',r:EP_RATIO('TX_RS'),rg:{v:1,pct:100,rang:1,bas:9,n:9},st:{med:1}}])");
  const cx=[...h.matchAll(/class="profil-pt" cx="([^"]+)"/g)].map(x=>+x[1]);
  assert.deepEqual(cx,[...a.run('[PROFIL.x0,PROFIL.x1]')]);
});

test('duel : n’importe quel EPCI s’affiche sans NaN, recherche par nom',()=>{
  const a=app();
  const sirens=Object.keys(epci.epci).filter(s=>s!=='200065563');
  for(const s of [sirens[0], sirens[Math.floor(sirens.length/2)], sirens[sirens.length-1]]){
    a.run(`duelVers('${s}')`);
    const h=a.node('td-tableau').innerHTML+a.node('td-kpi').innerHTML;
    assert.ok(h.includes(epci.epci[s].n.replace(/&/g,'&amp;').slice(0,10)) || h.includes(epci.epci[s].n.slice(0,10)));
    assert.ok(!/NaN|Infinity|undefined/.test(h), s);
  }
  assert.equal(a.run("sirenDeChoix('CA Lisieux Normandie (14)')"),'200069532');
  assert.equal(a.run("sirenDeChoix('cc coeur côte fleurie')"),'241400415');
  assert.equal(a.run('csvDuel().length-1'), epci.ratios.length);
  assert.ok(a.run("voisinsCalvados().every(s=>EP.epci[s].dep==='14' && s!==EP_NCPA)"));
});

test('carte : les contours couvrent la base EPCI et les classes sont ordonnées',()=>{
  const geo=JSON.parse(fs.readFileSync(path.join(root,'data/processed/epci_contours.geojson'),'utf8'));
  const codes=new Set(geo.features.map(f=>f.properties.s));
  const base=Object.keys(epci.epci);
  assert.ok(base.filter(s=>codes.has(s)).length/base.length>=0.99);
  assert.ok(html.includes('const GEO_EPCI = {"type":"FeatureCollection"'));
  const a=app();
  for(const k of ['TX_RS','__ressemblance']){
    const c=a.run(`classesCarte('${k}')`);
    c.seuils.slice(1).forEach((s,i)=>assert.ok(s>=c.seuils[i]));
    assert.ok(Object.keys(c.valeurs).length>1000);
  }
  assert.ok(!('200065563' in a.run("classesCarte('__ressemblance').valeurs")));
});

test('barre de réglages : un périmètre commun à l’espace territoires, gardé dans l’adresse',()=>{
  const a=app();
  assert.equal(a.run('CTX.perim'),'tour');
  a.run("ouvre('situer')");
  assert.ok(a.node('contexte').innerHTML.includes('id="ctx-perim"'));
  assert.ok(a.node('contexte').innerHTML.includes('value="tour" selected'));
  a.run("changePerimetre('ca')");
  assert.equal(a.run('CTX.perim'),'ca');
  assert.equal(a.run('FAIT.jumeaux'),0);              // les autres pages se recalculeront
  assert.ok(a.node('situer-kpi').innerHTML.includes(a.run("String(epMembres('ca').length)")));
  a.run("changePerimetre('inconnu')"); assert.equal(a.run('CTX.perim'),'ca');
  a.run("ouvre('tcarte')"); assert.ok(!a.node('contexte').innerHTML.includes('ctx-perim'));
  assert.equal(a.run("pageDeAdresse('#territoires/jumeaux?perim=france')"),'jumeaux');
  assert.equal(a.run('CTX.perim'),'france');
  assert.equal(a.run("pageDeAdresse('#communes/carte?annee=2015')"),'carte');
  assert.equal(a.run('CTX.annee'),2015);
  assert.equal(a.run("pageDeAdresse('#communes/carte?annee=1800')"),'carte');
  assert.equal(a.run('CTX.annee'),2015);
});

test('barre de réglages : une année commune à l’atlas, au duel et à la carte des communes',()=>{
  const a=app();
  a.run("ouvre('donnees')");
  assert.equal(a.run('PAGE'),'donnees');
  assert.ok(a.node('contexte').innerHTML.includes('id="ctx-annee"'));
  a.run("changeAnnee(2015)");
  assert.equal(a.run('CTX.annee'),2015);
  assert.ok(a.node('atlas').innerHTML!==undefined);
  assert.match(a.run("csvAtlas(CTX.annee,['I001'])"),/"2015"/);
  a.run("ouvre('demo')");
  assert.ok(a.node('contexte').innerHTML.includes('Millésime de référence'));
  assert.ok(a.node('theme-cour').textContent.includes('Démographie'));
  a.run("ouvre('synthese')");
  assert.equal(a.node('theme-cour').textContent,'');
});

test('carte des EPCI : fiche, emprise, encarts d’outre-mer et légende sans NaN',()=>{
  const a=app();
  a.run(`var GEO_EPCI=${fs.readFileSync(path.join(root,'data/processed/epci_contours.geojson'),'utf8')};`);
  a.run("ouvre('tcarte')");
  for(const id of ['emap-legende','tc-fiche','tc-encarts']){
    const h=a.node(id).innerHTML; assert.ok(h.length>100,id); assert.ok(!/NaN|Infinity|undefined/.test(h),id);
  }
  assert.ok(a.node('tc-fiche').innerHTML.includes('CC Normandie-Cabourg-Pays d'));
  assert.equal((a.node('tc-encarts').innerHTML.match(/data-dep=/g)||[]).length,5);
  const e=a.run("emprise(EP_NCPA)");
  assert.ok(e[0][0]<-0.1 && e[1][0]>-0.1 && e[0][1]<49.3 && e[1][1]>49.2);   // autour de Cabourg
  a.run("choisirEPCI('200069532',false)");
  assert.ok(a.node('tc-fiche').innerHTML.includes('CA Lisieux Normandie'));
  assert.ok(a.node('tc-fiche').innerHTML.includes('Comparer à NCPA'));
  a.run("ECLASSES_OFF.add(0); appliquerCouleurs()");
  assert.ok(a.node('emap-legende').innerHTML.includes('class="off"'));
  const c=a.run("classesCarte('__ressemblance')");
  assert.equal(c.classe['200065563'],-1);
});

/* --- déchets (ADEME SINOE) ------------------------------------------------- */
test('déchets : ratios de NCPA conformes aux tonnages SINOE et à la population DGF',()=>{
  const lire=(f,m)=>{ const l=fs.readFileSync(path.join(root,'data/processed',f),'utf8').split(/\r?\n/)
    .find(x=>x.startsWith('200065563,EPCI,'+m+',2023,')); return +l.split(',')[4] };
  const a=app();
  close(a.run("epV(EP_NCPA,'DMA_HAB')"), Math.round(lire('epci_sinoe.csv','SINOE.PERF_DMA_HG')*1e4)/1e4);
  const dgf=lire('epci_sinoe.csv','SINOE.T_DMA_HG')/lire('epci_population_dgf.csv','DGF.POP')*1000;
  close(a.run("epV(EP_NCPA,'DMA_DGF')"), Math.round(dgf*1e4)/1e4);
  // le facteur k de la page Déchets redonne le ratio DGF calculé sur les tonnages
  const k=a.run('epDechets(EP_NCPA).k'), t=lire('epci_sinoe.csv','SINOE.T_DMA_HG'), p=lire('epci_sinoe.csv','SINOE.POP_COLL');
  assert.ok(Math.abs(t/p*1000*k - dgf) < 0.05);
  assert.equal(a.run("epDechets(EP_NCPA).c"),'exercee');
  assert.ok(/SYVEDAC/.test(a.run("epDechets(EP_NCPA).tp")));
});

test('déchets : un EPCI sans compétence n’a pas de valeur mais une mention',()=>{
  const a=app();
  const s=a.run("Object.keys(EP.epci).find(s=>epDechets(s)?.c==='syndicat' && epDechets(s)?.cp)");
  assert.ok(s);
  assert.equal(a.run(`epV('${s}','DMA_HAB')`),null);
  assert.match(a.run(`epAbsentMention('${s}','DMA_HAB')`),/^collecte : /);
  assert.equal(a.run(`epAbsentMention(EP_NCPA,'DMA_HAB')`),'');
  assert.equal(a.run(`epAbsentMention('${s}','POP')`),'');
  assert.ok(a.run(`epFmtOuMention('${s}','OMR_HAB')`).includes('collecte : '));
  // couverture : environ deux EPCI sur trois ont des OMR, aucun sans organisation renseignée côté NCPA
  const n=a.run("Object.keys(EP.epci).filter(s=>epV(s,'OMR_HAB')!=null).length");
  assert.ok(n>700 && n<900, n);
});

test('déchets : la page se rend sans NaN, médianes cohérentes, export long',()=>{
  const a=app();
  a.run("initDechets(); CTX.perim='tour'; pageDechets()");
  for(const id of ['dech-kpi','dech-fiche','dech-orga','dech-flux']){
    const h=a.node(id).innerHTML;
    assert.ok(h.length>100,id);
    assert.ok(!/NaN|Infinity|undefined/.test(h),id);
  }
  assert.ok(a.node('dech-fiche').innerHTML.includes('SYVEDAC'));
  const T=a.run("dechTableau('tour','hab')");
  const fr=a.run("epStats('DMA_HAB',Object.keys(EP.epci).filter(s=>s!==EP_NCPA))");
  close(T[0].meds.find(m=>m.g.id==='france').med, fr.med);
  a.run("dechDen='dgf'; pageDechets()");
  assert.ok(!/NaN|Infinity|undefined/.test(a.node('dech-flux').innerHTML));
  const rows=a.run('csvDechets()');
  assert.equal(rows.length-1, 2*T.length*T[0].meds.length);
  assert.equal(a.run("pageDeAdresse('#territoires/tdechets?perim=ca')"),'tdechets');
});

test('atlas : l’ancienne adresse mène à la page Données, qui l’accueille désormais',()=>{
  const a=app();
  assert.equal(a.run("pageDeAdresse('#communes/communes?annee=2015')"),'donnees');
  assert.equal(a.run('CTX.annee'),2015);
  a.run("ouvre('communes')"); assert.equal(a.run('PAGE'),'donnees');
  assert.ok(a.node('atlas').innerHTML!==undefined);
});

test('duel : la ligne service déchets est présente pour les deux EPCI',()=>{
  const a=app();
  a.run("initDuelEPCI(); duelSiren='241400415'; pageDuelEPCI()");
  const h=a.node('td-tableau').innerHTML;
  assert.ok(h.includes('Service déchets'));
  assert.ok(h.includes('SYVEDAC'));
  assert.ok(!/NaN|undefined/.test(h));
});

test('déchets : écarts à la médiane, échelle et phrase de lecture',()=>{
  const a=app();
  a.run("initDechets(); CTX.perim='tour'");
  for(const ref of ['perim','typo','dep','france']) for(const den of ['hab','dgf']){
    const L=a.run(`dechEcarts(dechTableau('tour','${den}'),'${ref}')`);
    L.forEach(l=>{ if(l.ecart!=null) close(l.ecart,(l.ncpa/l.med-1)*100) });
    const M=a.run(`dechEchelle(dechEcarts(dechTableau('tour','${den}'),'${ref}'))`);
    assert.ok(L.every(l=>l.ecart==null || Math.abs(l.ecart)<M), `${ref} ${den}`);
    a.run(`dechRef='${ref}'; dechDen='${den}'; pageDechets()`);
    const h=a.node('dech-flux').innerHTML;
    assert.ok(!/NaN|Infinity|undefined|la la /.test(h), `${ref} ${den}`);
    assert.ok(/NCPA produit/.test(h) && /dv-barre/.test(h));
  }
});

test('déchets : la bascule INSEE / DGF est dans le bloc des flux et change les valeurs',()=>{
  const a=app();
  a.run("initDechets(); CTX.perim='tour'; dechRef='france'; dechDen='hab'; pageDechets()");
  const h1=a.node('dech-flux').innerHTML;
  assert.ok(/data-den="hab"/.test(h1) && /data-den="dgf"/.test(h1) && /data-ref="france"/.test(h1));
  assert.ok(/<b>973<\/b>/.test(h1) && /Par habitant,/.test(h1));
  a.run("dechDen='dgf'; pageDechets()");
  const h2=a.node('dech-flux').innerHTML;
  assert.ok(/<b>618<\/b>/.test(h2) && /Par habitant DGF,/.test(h2));
  assert.ok(/data-ref="france"/.test(h2) && /class="btn on" data-ref="france"/.test(h2));   // le choix de médiane est conservé
  assert.ok(/class="btn on" data-den="dgf"/.test(h2));
});

test('rapports : le portrait EPCI se compose sans valeur manquante mal écrite',()=>{
  const a=app();
  const texte=e=>(e.markup||'')+e.children.map(texte).join('');
  const n=a.run("rPagine(document.getElementById('rap-e-doc'), rBlocsEPCI(RAP.e), true)");
  assert.ok(n>=1);
  const h=texte(a.node('rap-e-doc'));
  assert.ok(!/NaN|Infinity|undefined/.test(h));
  for(const t of ['Normandie-Cabourg-Pays d','Démographie','Capacité d','Parmi les intercommunalités','Finances','Sources et conventions'])
    assert.ok(h.includes(t), t);
  a.run("RAP.e.themes=new Set(['logement']); RAP.e.comp=new Set(); RAP.e.synthese=false; RAP.e.jumeaux=false");
  a.run("rPagine(document.getElementById('rap-e-doc'), rBlocsEPCI(RAP.e), true)");
  const h2=texte(a.node('rap-e-doc'));
  assert.ok(h2.includes('Part des résidences secondaires') && !h2.includes('Pyramide') && !h2.includes('Parmi les intercommunalités'));
});

test('rapports : seules les communes et les thèmes cochés figurent dans le rapport communes',()=>{
  const a=app();
  const texte=e=>(e.markup||'')+e.children.map(texte).join('');
  a.run("RAP.c.communes=new Set(['14117','14225']); RAP.c.themes=new Set(['demo','tourisme'])");
  a.run("rPagine(document.getElementById('rap-c-doc'), rBlocsCommunes(RAP.c), true)");
  const h=texte(a.node('rap-c-doc'));
  assert.ok(!/NaN|Infinity|undefined/.test(h));
  assert.ok(h.includes('>Cabourg<') && h.includes('>Dives-sur-Mer<'));
  assert.ok(!h.includes('Dozulé'));
  assert.ok(h.includes('Lits par habitant permanent') && !h.includes('Revenu médian') && !h.includes('Taux de chômage'));
  assert.ok(h.includes("Ensemble de l'EPCI") && h.includes('Médiane des 38 communes'));
  // classement : 1re = valeur la plus élevée ; Dives-sur-Mer est la commune la plus peuplée
  assert.equal(a.run("rRang(RT[0].ind[0],'14225')"),1);
  assert.equal(a.run("rStats(RT[0].ind[0]).n"),38);
  // une seule commune : pas de tableau comparatif, une fiche
  a.run("RAP.c.communes=new Set(['14117'])");
  const b=a.run("rBlocsCommunes(RAP.c).map(x=>x.parts.filter(p=>typeof p==='string').join('')).join('')");
  assert.ok(!b.includes('Comparaison des communes') && b.includes('Fiche communale'));
  assert.equal(a.run("rBlocsCommunes({...RAP.c, communes:new Set()}).length"),0);
  assert.equal(a.run("rBlocsCommunes({...RAP.c, themes:new Set()}).length"),0);
});

test('rapports : chaque espace a sa page, joignable par adresse',()=>{
  const a=app();
  assert.equal(a.run("pageDeAdresse('#territoires/trapport?perim=ca')"),'trapport');
  assert.equal(a.run('CTX.perim'),'ca');
  assert.equal(a.run("pageDeAdresse('#communes/rapport')"),'rapport');
  assert.equal(a.run("espaceDe('trapport')+'/'+espaceDe('rapport')"),'territoires/communes');
});

test('rapports : export HTML autonome, infobulles relues sans le moteur',()=>{
  const a=app();
  // chaque infobulle est aussi gardée en attribut, pour le fichier exporté
  assert.equal(a.run("(()=>{const e=document.createElement('div'); bindTip(e,'<b>Cabourg</b>'); return e.attrs['data-tip']})()"),'<b>Cabourg</b>');
  // en export, la barre de concentration reprend sa version interactive
  const sous=x=>a.run(`(()=>{R_EXPORT=${x}; const b=rBlocsEPCI(RAP.e).find(b=>b.parts.some(p=>p.t&&p.t.startsWith('Qui pèse'))); R_EXPORT=false; return b.parts.find(p=>p.t).s})()`);
  assert.ok(sous(true).includes('survolez') && !sous(false).includes('survolez'));
  const h=a.run("rPageExport('Portrait de NCPA', '<p>corps</p>', '#2A6F7F', 'comparaison : test')");
  assert.ok(h.startsWith('<!DOCTYPE html>') && h.includes('<title>Portrait de NCPA</title>') && h.includes('<p>corps</p>'));
  assert.ok(h.includes('id="tip"') && h.includes('--accent:#2A6F7F') && h.includes('comparaison : test'));
  // les modules sont insérés dans une balise <script> : un « </script> » en clair la fermerait
  modules.forEach(m=>assert.ok(!/<\/script/i.test(m)));
  // autonome : aucune ressource externe chargée
  assert.ok(!/<script[^>]+src=|<link[^>]+href=/.test(h));
  // le script embarqué s'exécute seul et pose ses écouteurs
  const script=h.match(/<script>([\s\S]*)<\/script>/)[1];
  const types=[];
  vm.runInNewContext(script,{document:{getElementById:()=>({style:{}}),addEventListener:t=>types.push(t)}});
  assert.deepEqual(types.sort(),['click','mousemove','mouseout','mouseover']);
});

/* --- adresses : l'écran suit toujours les réglages du lien ------------------- */
test('adresse : un autre périmètre sur la page ouverte redessine la page',()=>{
  const a=app();
  a.run("ouvre('situer')");
  a.navigue('#territoires/situer?perim=ca');
  const n=a.run("String(epMembres('ca').length)");
  assert.ok(a.node('situer-kpi').innerHTML.includes(n));
  assert.ok(a.node('contexte').innerHTML.includes('value="ca" selected'));
  assert.ok(a.run('csvSituer()').slice(1).every(r=>r[4]===a.run("epLibPerim('ca')")));
});

test('adresse : un autre périmètre vers une page déjà visitée la recalcule',()=>{
  const a=app();
  a.run("ouvre('situer');ouvre('jumeaux')");
  a.navigue('#territoires/situer?perim=ca');
  assert.equal(a.run('PAGE'),'situer');
  assert.ok(a.node('situer-kpi').innerHTML.includes(a.run("String(epMembres('ca').length)")));
});

test('adresse : un lien sans périmètre désigne le périmètre par défaut',()=>{
  const a=app();
  a.run("ouvre('situer');changePerimetre('ca')");
  a.navigue('#territoires/situer');
  assert.equal(a.run('CTX.perim'),a.run('PERIM_DEFAUT'));
  assert.ok(a.node('contexte').innerHTML.includes('value="tour" selected'));
});

test('adresse : la page Méthode, sans périmètre, laisse le réglage en place',()=>{
  const a=app();
  a.run("ouvre('situer');changePerimetre('ca')");
  a.navigue('#territoires/tmethode');
  assert.equal(a.run('CTX.perim'),'ca');
});

test('adresse : une autre année recalcule le duel des communes déjà visité',()=>{
  const a=app();
  a.run("ouvre('duel');ouvre('demo');FAIT.duel=1;var rendus=0;RENDU.duel=()=>{rendus++}");
  a.navigue('#communes/duel?annee=2015');
  assert.equal(a.run('CTX.annee'),2015);
  assert.equal(a.run('rendus'),1);
});

test('adresse : un lien de duel remplace l’EPCI affiché',()=>{
  const a=app();
  a.run("duelVers('241400415')");
  a.navigue('#territoires/tduel/200069532');
  assert.ok(a.node('td-tableau').innerHTML.includes('CA Lisieux Normandie'));
  assert.equal(a.node('td-choix').value,'CA Lisieux Normandie (14)');
});

test('duel : un nom choisi dans la liste change l’EPCI affiché',()=>{
  const a=app();
  a.run("ouvre('tduel')");
  a.node('td-choix').value='CA Lisieux Normandie (14)';
  a.node('td-choix').onchange();
  assert.ok(a.node('td-tableau').innerHTML.includes('CA Lisieux Normandie'));
});

test('adresse : une adresse abîmée ouvre quand même une page',()=>{
  for(const [hash,page] of [['#territoires/situer?perim=%','situer'],['#territoires/tduel/constructor','tduel'],
    ['#territoires/tduel/200065563','tduel'],['#constructor','accueil'],['#%','accueil']]){
    const a=app(undefined,{hash});
    assert.equal(a.run('PAGE'),page,hash);
    if(page==='tduel') assert.equal(a.run('duelSiren'),a.run('DUEL_DEFAUT'),hash);
  }
});

test('export Se situer : le coût ne croît pas avec le carré du nombre d’EPCI',()=>{
  const a=app();
  a.run("CTX.perim='france';var lectures=0;epV=(f=>(s,id)=>{lectures++;return f(s,id)})(epV)");
  const lignes=a.run('csvSituer().length-1');
  assert.ok(a.run('lectures')<=5*lignes,`${a.run('lectures')} lectures pour ${lignes} lignes`);
});

test('export Se situer : rangs et percentiles conformes à leur définition, ex æquo compris',()=>{
  const a=app();
  a.run("CTX.perim='ca'");
  const lignes=a.run('csvSituer()').slice(1);
  let exAequo=0;
  for(const id of ['POP','TX_RS','EQUIP_STRUCT','MED_SPE','LITS_MARCH']){
    const xs=lignes.filter(r=>r[5]===id&&r[9]!=='').map(r=>[Number(String(r[9]).replace(',','.')),r]);
    assert.ok(xs.length>50,id);
    for(const [v,r] of xs){
      const sup=xs.filter(([x])=>x>v).length, inf=xs.filter(([x])=>x<v).length, eg=xs.length-sup-inf;
      if(eg>1) exAequo++;
      assert.equal(r[11],sup+1); assert.equal(r[12],xs.length);
      assert.ok(Math.abs(Number(String(r[13]).replace(',','.'))-(inf+(eg-1)/2)/(xs.length-1)*100)<0.01);
    }
  }
  assert.ok(exAequo>0,'le jeu doit contenir des ex æquo');
});

test('face aux agglomérations : la note ne dit pas absentes des données affichées au-dessus',()=>{
  const a=app();
  a.run("ouvre('situer')");
  const h=a.node('situer-agglo').innerHTML, note=h.slice(h.lastIndexOf('<p class="note">'));
  for(const id of ['EQUIP_STRUCT','MED_GEN','TRAV_COM','ICE']) assert.ok(h.includes(a.run(`EP_RATIO('${id}').c`)),id);
  const manque=note.match(/il manque encore([^.]*)\./i);
  assert.ok(manque,'la note dit ce qui manque');
  assert.ok(/saison/.test(manque[1]));
  assert.ok(!/équipement|navette|santé/.test(manque[1]));
});

test('MapLibre embarqué : version corrigée de la faille CVE-2026-85061',()=>{
  const v=html.match(/maplibre-gl-js\/blob\/v(\d+)\.(\d+)\.(\d+)\/LICENSE/);
  assert.ok(v,'numéro de version présent dans la bibliothèque');
  const [M,m,p]=v.slice(1).map(Number);
  assert.ok(M===5 ? (m>24||(m===24&&p>=1)) : M>6||(M===6&&(m>4||(m===4&&p>=1))),v[0]);
});

/* --- guide d'accueil : affiché par défaut, masqué seulement sur demande --------- */
test('guide : il revient au chargement suivant quand on le ferme sans cocher la case',()=>{
  const memoire=new Map();
  const a=app(undefined,{memoire});
  assert.equal(a.node('guide').open,true);
  assert.match(a.node('guide').innerHTML,/type="checkbox"[^>]*> Ne plus afficher ce guide/);
  assert.ok(!/type="checkbox"[^>]*checked/.test(a.node('guide').innerHTML));
  a.node('guide').close();
  assert.equal(app(undefined,{memoire}).node('guide').open,true);
});

test('guide : case cochée, il ne s’ouvre plus seul mais le bouton Guide le rouvre',()=>{
  const memoire=new Map();
  const a=app(undefined,{memoire});
  a.node('guide').coche(true); a.node('guide').close();
  const b=app(undefined,{memoire});
  assert.equal(b.node('guide').open,false);
  b.node('act-guide').onclick();
  assert.equal(b.node('guide').open,true);
  assert.match(b.node('guide').innerHTML,/type="checkbox"[^>]*checked/);
  b.node('guide').coche(false); b.node('guide').close();
  assert.equal(app(undefined,{memoire}).node('guide').open,true);
});

test('guide : un visiteur de l’ancienne version, qui l’avait seulement fermé, le revoit',()=>{
  assert.equal(app(undefined,{memoire:new Map([['observatoire-ncpa-guide','vu']])}).node('guide').open,true);
});

/* --- synthèse d'ouverture, rubriques, phrases de conclusion, toucher -------------- */
const cartes=h=>h.split('<article ').slice(1).map(c=>({id:c.match(/data-cle="([^"]+)"/)[1], h:c.split('</article>')[0]}));
const horsBalises=h=>h.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');

test('synthèse : douze cartes complètes, chacune avec un lien vers le détail et une copie du lien',()=>{
  const a=app();
  assert.ok(html.includes('id="p-accueil"') && html.includes('id="ac-corps"'));
  const h=a.node('ac-corps').innerHTML, c=cartes(h);
  assert.equal(c.length,12); assert.equal(new Set(c.map(x=>x.id)).size,12);
  assert.ok(!/NaN|Infinity|undefined|null/.test(h));
  for(const t of ['Démographie','Pression touristique','Construction','Emploi','Revenus','Finances','Déchets']) assert.ok(h.includes(t),t);
  for(const {id,h:x} of c){
    for(const k of ['cle-val','cle-tend','cle-pos','cle-date','cle-actions']) assert.ok(x.includes(`class="${k}"`),`${id} ${k}`);
    assert.doesNotMatch(x,/cle-val">–/,id);
    assert.match(x,/Voir le détail<\/a>/,id);
    assert.equal(x.match(/data-lien="([^"]+)"/)[1], x.match(/<a href="([^"]+)"/)[1], id);
  }
});

test('synthèse : valeurs, rangs et médianes sont ceux de « Se situer », pour chaque périmètre',()=>{
  const a=app();
  for(const {id:p} of epci.perimetres){
    a.run(`changePerimetre('${p}')`);
    for(const {id,h} of cartes(a.node('ac-corps').innerHTML)){
      if(id==='AUTORISES'){
        assert.equal(a.run('AUT_AN'),2025); assert.ok(h.includes(`<div class="cle-val">${a.run("fmt(E('I053',2025),0)")} <`));
        assert.match(h,/Pas de position/); assert.match(h,/non consignée/); continue;
      }
      const [v,rang,med,ext]=a.run(`[epFmt('${id}',epV(EP_NCPA,'${id}')), rangTexte(epRang('${id}',EP_NCPA,epMembres('${p}'))),
        epFmt('${id}',epStats('${id}',epMembres('${p}')).med), epSource('${id}').extraction]`);
      assert.ok(h.includes(`<div class="cle-val">${v} <`),`${p} ${id}`);
      assert.ok(h.includes(`${rang} · médiane ${med}</div>`),`${p} ${id}`);
      assert.ok(h.includes('Extraction du '+ext.split('-').reverse().join('/')),`${p} ${id}`);
    }
  }
});

test('synthèse : pas de tendance inventée, l’absence est expliquée',()=>{
  const a=app(), t=Object.fromEntries(cartes(a.node('ac-corps').innerHTML).map(c=>[c.id,c.h.match(/class="cle-tend">(.*?)<\/div>/s)[1]]));
  for(const id of ['TCAM_POP','TCAM_LOG','MED_SL','TX_EPARGNE','DESENDET','DMA_HAB']) assert.match(t[id],/^<span class="cle-sans">Pas de tendance : \S/,id);
  assert.match(t.MED_SL,/sans raccord/);
  assert.match(horsBalises(t.POP),/▲ \+4,0 % depuis 2010/);
  // les séries communales prolongent bien l'indicateur affiché : même valeur au dernier millésime
  close(a.run("E('D_TXRS',2023)"),a.run("epV(EP_NCPA,'TX_RS')")); close(a.run("E('I097',2023)"),a.run("epV(EP_NCPA,'CHOMAGE')"));
  assert.ok(Math.abs(a.run("E('D_PRESS',dernierAn('I385'))*100-epV(EP_NCPA,'FONC_TOUR')"))<0.01);
  assert.ok(Math.abs(a.run("E('I096',2023)-epV(EP_NCPA,'ICE')"))<0.05);
  const sans=app(d=>delete d.series.I001['14117']['2010']);
  assert.match(cartes(sans.node('ac-corps').innerHTML).find(c=>c.id==='POP').h,/Pas de tendance : donnée absente/);
});

test('synthèse : les phrases suivent le périmètre comparé',()=>{
  const a=app(), phrase=p=>{a.run(`changePerimetre('${p}')`); return a.node('ac-corps').innerHTML.match(/class="conclusion">(.*?)<\/p>/)[1]};
  for(const {id:p} of epci.perimetres){
    const r=a.run(`epRang('TCAM_POP',EP_NCPA,epMembres('${p}'))`), ph=phrase(p);
    assert.ok(ph.includes(Math.abs(r.pct-50)<5?'même rythme':r.pct>50?'plus vite':'moins vite'),`${p} : ${ph}`);
  }
});

test('synthèse : le lien de chaque carte ouvre la bonne vue avec ses réglages',()=>{
  const a=app(); a.run("changePerimetre('ca')");
  for(const {id,h} of cartes(a.node('ac-corps').innerHTML)){
    const lien=h.match(/data-lien="([^"]+)"/)[1], b=app(undefined,{hash:lien});
    if(id==='AUTORISES'){ assert.equal(b.run('PAGE'),'construction'); continue }
    assert.deepEqual([...b.run('[PAGE,CTX.perim,situerInd]')],['situer','ca',id]);
    assert.ok(b.node('situer-corps').innerHTML.includes(`<tr id="situer-${id}" class="hi">`),id);
  }
});

test('synthèse : adresse #synthese, périmètre compris, et retour arrière jusqu’à l’adresse nue',()=>{
  const a=app(undefined,{hash:'#synthese?perim=ca'});
  assert.deepEqual([...a.run('[PAGE,CTX.perim]')],['accueil','ca']);
  a.navigue('#territoires/situer?ind=TX_RS'); assert.equal(a.run('PAGE'),'situer');
  a.navigue(''); assert.deepEqual([...a.run('[PAGE,CTX.perim]')],['accueil','tour']);
  a.navigue('#territoires/situer?ind=constructor'); assert.equal(a.run('situerInd'),null);
});

test('rubriques : cinq entrées, chaque page dans une seule, outils sortis du premier niveau',()=>{
  const entete=html.match(/<div class="espaces"[\s\S]*?<\/div>/)[0];
  assert.deepEqual([...entete.matchAll(/<button data-rubrique="(\w+)"[^>]*>([^<]+)</g)].map(m=>[m[1],m[2]]),
    [['synthese','Synthèse'],['territoires','Parmi les territoires'],['communes',"De l'intérieur"],['outils','Outils &amp; méthode'],['rapports','Rapports']]);
  const a=app(), pages=a.run('Object.values(RUBRIQUES).flat()');
  assert.deepEqual([...pages].sort(),[...a.run('Object.values(ESPACES).flat()')].sort());
  assert.equal(new Set(pages).size,pages.length);
  const barre=r=>html.match(new RegExp(`<div class="nav-espace" data-rubrique="${r}"[\\s\\S]*?(?=<div class="nav-espace"|</nav>)`))[0];
  for(const p of ['situer','jumeaux','tduel','donnees','tmethode']){
    assert.ok(barre('outils').includes(`data-p="${p}"`),p);
    for(const r of ['territoires','communes','rapports']) assert.ok(!barre(r).includes(`data-p="${p}"`),`${p} ${r}`);
  }
});

test('anciennes adresses : chaque page garde la sienne',()=>{
  const a=app();
  for(const [esp,p] of [...['tsynthese','situer','jumeaux','tduel','tdechets','tcarte','trapport','tmethode'].map(p=>['territoires',p]),
    ...['synthese','demo','logement','construction','emploi','tourisme','revenus','duel','carte','rapport','donnees'].map(p=>['communes',p])])
    assert.equal(a.run(`pageDeAdresse('#${esp}/${p}')`),p);
});

test('guide : à l’ouverture, il est posé sous la synthèse et ne la masque pas ; sur un lien, il reste une fenêtre',()=>{
  const a=app(undefined,{memoire:new Map()});
  assert.equal(a.node('guide').dataset.place,'page');
  a.run("ouvre('demo')"); assert.equal(a.node('guide').open,false);
  const b=app(undefined,{memoire:new Map(),hash:'#communes/demo'});
  assert.equal(b.node('guide').dataset.place,'lien'); assert.equal(b.node('guide').open,true);
});

test('thématiques : une phrase de conclusion par bloc, méthode repliée par défaut',()=>{
  const ids=[...html.matchAll(/<p class="conclusion" id="([^"]+)"/g)].map(m=>m[1]);
  assert.ok(ids.length>=28,ids.length);
  const a=app(); a.run("['synthese','demo','logement','construction','emploi','tourisme','revenus'].forEach(p=>ouvre(p))");
  for(const id of ids){ const t=a.node(id).innerHTML; assert.ok(t.length>30,`${id} : ${t}`); assert.ok(!/NaN|Infinity|undefined|null|(^|\D)–|–(\D|$)/.test(t),`${id} : ${t}`) }
  assert.ok((html.match(/<details class="methode"><summary>/g)||[]).length>=15);
  assert.ok(!/<details class="methode" open/.test(html));
  // une donnée manquante efface la phrase au lieu d'en écrire une fausse
  const sans=app(d=>delete d.series.I001['14117']['2023']); sans.run("ouvre('demo')");
  assert.equal(sans.node('cc-demo-epci').innerHTML,'');
});

test('infobulle : un toucher la fige, le survol ne la remplace plus, un second toucher la libère',()=>{
  const a=app();
  a.run(`TIP.getBoundingClientRect=()=>({width:10,height:10}); var innerWidth=800, innerHeight=600;
    var ev=type=>({clientX:5,clientY:5,button:0,pointerType:type});
    var cible={closest:s=>s==='[data-tip]'?{getAttribute:()=>'<b>Cabourg</b>'}:null};`);
  const tape=(cible)=>{ a.emet('pointerdown',a.run("ev('touch')")); a.emet('pointerup',Object.assign(a.run("ev('touch')"),{target:a.run(cible)})) };
  a.run('var el1=cible.closest("[data-tip]"); cible.closest=s=>s==="[data-tip]"?el1:null');
  tape('cible'); assert.equal(a.node('tip').style.opacity,1); assert.equal(a.node('tip').innerHTML,'<b>Cabourg</b>');
  a.run("tipOn(ev('mouse'),'autre'); tipOff()");
  assert.equal(a.node('tip').innerHTML,'<b>Cabourg</b>'); assert.equal(a.node('tip').style.opacity,1);
  tape('cible'); assert.equal(a.node('tip').style.opacity,0);
  tape('cible'); a.emet('keydown',{key:'Escape'}); assert.equal(a.node('tip').style.opacity,0);
  // un titre natif, invisible au doigt, s'affiche aussi, texte échappé
  a.run("var titre={closest:s=>s==='[title]'?{getAttribute:()=>'a < b'}:null}");
  tape('titre'); assert.equal(a.node('tip').innerHTML,'a &lt; b');
  assert.ok(html.includes('Molette de la souris / pincer pour zoomer') && !html.includes('Molette : zoom'));
});
