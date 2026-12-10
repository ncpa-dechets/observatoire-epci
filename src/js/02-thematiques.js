/* ==========================================================================
   Briques d'interface
   ========================================================================== */
function kpi(lab, val, cap, opt){
  opt = opt||{};
  return `<div class="kpi${opt.accent?' accent':''}">
    <div class="lab">${lab}</div>
    <div class="val">${val}${opt.unit?` <small>${opt.unit}</small>`:''}</div>
    <div class="cap">${cap||''}</div></div>`;
}
function tendance(a, b, inverse){
  if(a==null||b==null||a===0) return '<span class="flat">–</span>';
  const d = (b-a)/Math.abs(a)*100, cls = Math.abs(d)<0.5?'flat':((d>0)!==!!inverse?'up':'down');
  return `<span class="trend ${cls}">${d>0?'▲':(d<0?'▼':'=')} ${fmt(Math.abs(d),1)} %</span>`;
}
const AN_REF = 2023;   // dernier millésime de recensement complet

/* ==========================================================================
   1. SYNTHÈSE
   ========================================================================== */
function pageSynthese(){
  const y = AN_REF;
  const pop = E('I001',y), rs = E('I041',y), log = E('I039',y);
  const lm = E('D_LITSM',y), ln = E('D_LITSN',y), lt = som(lm,ln), pointe = som(pop,lt);

  /* --- ruban signature --- */
  const mx = pointe || Math.max(pop||0,lt||0,1);
  const seg = (v,c,lab)=>`<div class="rub-seg" style="width:${v/mx*100}%;background:${c}" title="${lab}">${v/mx>0.13?lab:''}</div>`;
  document.getElementById('ruban').innerHTML = `
    <div class="eyebrow">Une capacité théorique, une fréquentation à mesurer</div>
    <h3 style="margin-top:5px">Population permanente et capacité d'accueil, ${y}</h3>
    <p class="kicker">Estimation : 5 lits par résidence secondaire, 2 par chambre d'hôtel et 3 par emplacement de camping. Ces conventions ne mesurent ni l'occupation effective, ni les visiteurs à la journée, ni la capacité des infrastructures.</p>
    <div class="rub-row">
      <div class="rub-lab"><b>Habitants permanents</b>recensement INSEE</div>
      <div class="rub-bar"><div class="rub-fill" style="width:100%">${seg(pop,C.rouge,'')}</div></div>
      <div class="rub-val">${fmt(pop,0)}<span>personnes</span></div>
    </div>
    <div class="rub-row">
      <div class="rub-lab"><b>Lits d'accueil</b>marchands et diffus</div>
      <div class="rub-bar"><div class="rub-fill" style="width:100%">
        ${seg(ln,C.vertF,'Résidences secondaires')}${seg(lm,C.maree,'Marchand')}</div></div>
      <div class="rub-val">${fmt(lt,0)}<span>lits</span></div>
    </div>
    <div class="rub-row">
      <div class="rub-lab"><b>Habitants + lits théoriques</b>scénario de pleine occupation</div>
      <div class="rub-bar"><div class="rub-fill" style="width:100%">
        ${seg(pop,C.rouge,'')}${seg(ln,C.vertF,'')}${seg(lm,C.maree,'')}</div></div>
      <div class="rub-val">${fmt(pointe,0)}<span>personnes</span></div>
    </div>
    <div class="mult">× ${fmt(rap(pointe,pop,1),1)} <small>la population permanente</small></div>
    <div class="legend">
      <span><i style="background:${C.rouge}"></i>Habitants permanents</span>
      <span><i style="background:${C.vertF}"></i>Lits en résidences secondaires (${fmt(ln,0)})</span>
      <span><i style="background:${C.maree}"></i>Lits marchands (${fmt(lm,0)})</span>
    </div>`;

  /* --- KPI --- */
  const revenuAn=dernierRevenuEPCI();
  document.getElementById('kpi-synth').innerHTML =
    kpi('Population municipale', fmt(pop,0),
        `${tendance(E('I001',2010), pop)} depuis 2010 · ${fmt(E('D_TVAM',y),2)} %/an`, {accent:1}) +
    kpi('Logements', fmt(log,0),
        `${fmt(rap(log,pop,1),2)} logement par habitant`) +
    kpi('Résidences secondaires', fmt(E('D_TXRS',y),1), 'du parc total', {unit:'%', accent:1}) +
    kpi('Emplois au lieu de travail', fmt(E('I095',y),0),
        `${fmt(E('I096',y),0)} emplois pour 100 actifs résidants`) +
    kpi('Lits par habitant', fmt(E('D_PRESS',y),2),
        'indice de pression touristique', {accent:1}) +
    kpi('Logements autorisés', fmt(E('I053',2024),0),
        `en 2024 · rapport commencés/autorisés : ${fmt(E('D_REAL',2024),0)} %`) +
    kpi('Niveau de vie médian EPCI', fmt(revenuAn==null?null:E('I073',revenuAn),0),
        revenuAn==null?'Valeur INSEE indisponible':`INSEE Filosofi 2 · ${revenuAn} · par unité de consommation`, {unit:'€/an'}) +
    kpi('Taux de chômage', fmt(E('I097',y),1), 'au sens du recensement', {unit:'%'});

  /* --- population EPCI --- */
  const ans = range(2010, 2023);
  lineChart(document.getElementById('c-pop'),
    [{n:'Population municipale', v:ans.map(a=>E('I001',a)), c:C.rouge}],
    {x:ans, zero:false, amp:0.3, legend:false, u:'hab'});

  /* --- parc --- */
  const anL = [2012,2017,2023];
  stackChart(document.getElementById('c-parc'), anL, [
    {n:'Résidences principales', v:anL.map(a=>E('I040',a)), c:C.rouge},
    {n:'Résidences secondaires', v:anL.map(a=>E('I041',a)), c:C.vertF},
    {n:'Logements vacants', v:anL.map(a=>E('I042',a)), c:C.or}
  ], {u:'logements'});

  /* --- construction --- */
  const anC = range(2013,2025);
  lineChart(document.getElementById('c-constr'), [
    {n:'Autorisés', v:anC.map(a=>E('I053',a)), c:C.rouge},
    {n:'Commencés', v:anC.map(a=>E('I054',a)), c:C.maree}
  ], {x:anC, u:'logements'});

  /* --- nuage synthèse --- */
  scatter(document.getElementById('c-scat-synth'),
    COM.map(c=>({n:NOM(c), x:g('D_TXRS',c,y), y:g('D_PRESS',c,y), r:g('I001',c,y),
                 c: g('D_TXRS',c,y)>55?C.rouge:(g('D_TXRS',c,y)>25?C.or:C.maree),
                 lab: g('D_PRESS',c,y)>=8}))
       .filter(p=>p.x!=null&&p.y!=null),
    {xl:'Part de résidences secondaires (%)', yl:'Lits par habitant', rl:'Population', h:340});

  /* --- concentration --- */
  concentration(document.getElementById('c-poids'), y);
}

function range(a,b){const r=[]; for(let i=a;i<=b;i++)r.push(i); return r}

/* opts.fige (rapport imprimé) : pas d'infobulle ; les petites communes forment un seul
   bloc et les trois premières sont nommées sous la barre, toujours lisibles */
function concentration(host, y, opts){
  opts = opts||{};
  const jeux = [
    {n:'Population', k:'I001', c:C.rouge, u:'hab.'},
    {n:'Résidences secondaires', k:'I041', c:C.vertF, u:'résidences secondaires'},
    {n:"Capacité d'accueil", k:'D_LITS', c:C.maree, u:'lits touristiques'},
    {n:'Emplois locaux', k:'I095', c:C.or, u:'emplois'}
  ].map(j=>{
    const v = vals(j.k,y).filter(o=>o.v>0).sort((a,b)=>b.v-a.v);
    const tot = v.reduce((a,o)=>a+o.v,0);
    return {...j, v, tot, p3: tot ? v.slice(0,3).reduce((a,o)=>a+o.v,0)/tot*100 : null};
  }).filter(j=>j.tot);
  if(!jeux.length){ host.innerHTML='<p class="note">Données indisponibles.</p>'; return; }

  /* phrase de lecture : la ressource la plus et la moins concentrée */
  const fort = [...jeux].sort((a,b)=>b.p3-a.p3)[0];
  const tops = j => j.v.slice(0,3).map(o=>o.n).join(', ');
  const phrase = `<p class="lead-poids">Les trois premières communes (${tops(jeux[0])}) `+
    `regroupent <b style="color:${jeux[0].c}">${fmt(jeux[0].p3,0)} %</b> de la ${jeux[0].n.toLowerCase()}. `+
    (fort!==jeux[0] ? `La ressource la plus concentrée est <b style="color:${fort.c}">${fort.n.toLowerCase()}</b> : `+
    `${fmt(fort.p3,0)} % se trouvent dans trois communes seulement (${tops(fort)}).` : '')+`</p>`;

  if(opts.fige) return concentrationFigee(host, jeux, phrase);
  const W=largeur(host), rowH=62, barH=28, m={t:6,r:4,l:4};
  const w=W-m.l-m.r, H=m.t+jeux.length*rowH+4;
  host.innerHTML = phrase;
  const s = svg(W,H); host.appendChild(s);
  const segs = [];
  let fixe = null;
  const surligner = c => segs.forEach(o=>{
    const on = c==null || o.c===c;
    o.r.setAttribute('opacity', on ? o.op : 0.15);
    o.r.setAttribute('stroke', c!=null && o.c===c ? C.encre : '#fff');
    o.r.setAttribute('stroke-width', c!=null && o.c===c ? 2 : 0.8);
    if(o.t) o.t.setAttribute('opacity', on ? 1 : 0.2);
  });

  jeux.forEach((j,k)=>{
    const y0 = m.t + k*rowH, yb = y0+20;
    el(s,'text',{x:m.l, y:y0+12, 'font-size':12.5, 'font-weight':700, fill:j.c}, j.n);
    el(s,'text',{x:m.l+w, y:y0+12, 'text-anchor':'end', 'font-size':11.5, fill:C.ardoise},
       `3 premières communes : ${fmt(j.p3,0)} %`);
    let x = m.l;
    j.v.forEach((o,i)=>{
      const ww = o.v/j.tot*w, part = o.v/j.tot*100;
      const top = i<3, op = top ? [1,0.78,0.58][i] : 1;
      const r = el(s,'rect',{x, y:yb, width:Math.max(ww,0.5), height:barH,
        fill: top ? j.c : '#D9D5CB', opacity:op, stroke:'#fff', 'stroke-width':0.8});
      r.style.cursor='pointer';
      let t = null;
      const lab = [`${o.n} ${fmt(part,0)} %`, `${fmt(part,0)} %`].find(l=>ww > l.length*6.4+10);
      if(top && lab)
        t = el(s,'text',{x:x+6, y:yb+barH/2+4, 'font-size':11.5, fill:'#fff', 'font-weight':600,
                         'pointer-events':'none'}, lab);
      segs.push({r, t, c:o.c, op});
      const html = `<b>${o.n}</b><br>${j.n} : ${fmt(o.v,0)} ${j.u}<br>`+
        `${fmt(part,1)} % du total EPCI · rang ${i+1} / ${j.v.length}`;
      /* attributs repris par le script d'un rapport exporté : même surlignage, sans le moteur */
      r.setAttribute('data-tip', html); r.setAttribute('data-grp', o.c); r.setAttribute('data-op', op);
      if(t){ t.setAttribute('data-grp', o.c); t.setAttribute('data-op', 1) }
      r.addEventListener('mousemove', e=>{ tipOn(e,html); if(fixe==null) surligner(o.c); });
      r.addEventListener('mouseleave', ()=>{ tipOff(); if(fixe==null) surligner(null); });
      r.addEventListener('click', ()=>{ fixe = fixe===o.c ? null : o.c; surligner(fixe ?? o.c); });
      x += ww;
    });
    /* étiquette des autres communes, si la place le permet */
    const reste = j.v.length-3, xr = m.l + j.p3/100*w, wr = w - j.p3/100*w;
    const labR = `${reste} autres · ${fmt(100-j.p3,0)} %`;
    if(reste>0 && wr > labR.length*6.2+10)
      el(s,'text',{x:xr+6, y:yb+barH/2+4, 'font-size':11, fill:C.encre, 'pointer-events':'none'}, labR);
  });
}

function concentrationFigee(host, jeux, phrase){
  const W=largeur(host), rowH=80, barH=26, m={t:6,r:4,l:4}, w=W-m.l-m.r;
  const H=m.t+jeux.length*rowH;
  host.innerHTML = phrase;
  const s = svg(W,H); host.appendChild(s);
  const OP = [1,0.72,0.48];
  jeux.forEach((j,k)=>{
    const y0 = m.t + k*rowH, yb = y0+20, yl = yb+barH+16;
    el(s,'text',{x:m.l, y:y0+12, 'font-size':12.5, 'font-weight':700, fill:j.c}, j.n);
    el(s,'text',{x:m.l+w, y:y0+12, 'text-anchor':'end', 'font-size':11.5, fill:C.ardoise},
       `3 premières communes : ${fmt(j.p3,0)} %`);
    const reste = j.v.length-3;
    const segs = j.v.slice(0,3).map((o,i)=>({n:o.n, p:o.v/j.tot*100, fill:j.c, op:OP[i], blanc:i<2}));
    if(reste>0) segs.push({n:`${reste} autre${reste>1?'s':''} commune${reste>1?'s':''}`, p:100-j.p3, fill:'#D9D5CB', op:1});
    let x = m.l, xl = m.l;
    segs.forEach(o=>{
      const ww = o.p/100*w;
      el(s,'rect',{x, y:yb, width:Math.max(ww,0.5), height:barH, fill:o.fill, opacity:o.op, stroke:'#fff', 'stroke-width':1});
      const lab = `${fmt(o.p,0)} %`;
      if(ww > lab.length*6.6+10)
        el(s,'text',{x:x+6, y:yb+barH/2+4, 'font-size':11.5, 'font-weight':600, fill:o.blanc?'#fff':C.encre}, lab);
      /* légende : pastille + nom + part, à la suite sous la barre */
      el(s,'rect',{x:xl, y:yl-9, width:10, height:10, rx:2, fill:o.fill, opacity:o.op});
      const txt = `${o.n} ${fmt(o.p,0)} %`;
      el(s,'text',{x:xl+14, y:yl, 'font-size':11, fill:C.encre}, txt);
      xl += 14 + txt.length*6 + 16;
      x += ww;
    });
  });
}

/* ==========================================================================
   2. DÉMOGRAPHIE
   ========================================================================== */
function pageDemo(){
  const ans = range(2010,2023);
  const pop23 = E('I001',2023), pop10 = E('I001',2010);
  const t = vals('D_TVAM',2023).sort((a,b)=>b.v-a.v);
  document.getElementById('kpi-demo').innerHTML =
    kpi('Population 2023', fmt(pop23,0), tendance(pop10,pop23)+' depuis 2010', {accent:1}) +
    kpi('Croissance annuelle', fmt(E('D_TVAM',2023),2), 'moyenne EPCI 2010–2023', {unit:'%/an'}) +
    kpi('Communes en croissance', t.filter(o=>o.v>0).length+' / 38', 'sur la période 2010–2023') +
    kpi('Écart entre communes', fmt(t[0].v,1)+' à '+fmt(t[t.length-1].v,1),
        `${t[0].n} · ${t[t.length-1].n}`, {unit:'%/an'});

  const base = E('I001',2010);
  lineChart(document.getElementById('c-demo-epci'), [
    {n:'Indice base 100 en 2010', v:ans.map(a=>E('I001',a)/base*100, ), c:C.rouge}
  ], {x:ans, zero:false, amp:0.3, legend:false, u:'indice', d:1});

  barRank(document.getElementById('c-demo-tvam'), t,
    {u:'%/an', d:2, rule:E('D_TVAM',2023), ruleLab:'EPCI', rowH:16});

  const gains = COM.map(c=>({c, n:NOM(c), v:(g('I001',c,2023)||0)-(g('I001',c,2010)||0)}))
                   .sort((a,b)=>b.v-a.v);
  barRank(document.getElementById('c-demo-gain'), gains, {u:'hab', d:0, rowH:16});

  smallMultiples(document.getElementById('c-demo-small'), ans);
  blocPyramide();
}

/* --- pyramide des âges (fetch_pyramide.py) : 21 tranches de 5 ans, 0-4 … 95-99, 100+ ----
   Barres en % de la population du territoire, pour comparer une commune de 90 habitants
   à l'EPCI ; contour de référence : la France pour l'EPCI, l'EPCI pour une commune. */
const TRANCHES = range(0,20).map(k=>k<20 ? `${k*5}-${k*5+4} ans` : '100 ans ou plus');
let PYR_CHOIX = null;
/* PYRAMIDE est injectée par build_site.py ; son absence (livrable ancien, tests) ne doit rien casser */
const PYR = typeof PYRAMIDE !== 'undefined' && PYRAMIDE ? PYRAMIDE : {};

function profilAges(code){
  const t = PYR.t && PYR.t[code]; if(!t) return null;
  const tot = t.F.reduce((a,b)=>a+b,0) + t.M.reduce((a,b)=>a+b,0);
  const pc = a => a.map(v=>v/tot*100);
  const somme = (k0,k1) => range(k0,k1).reduce((a,k)=>a+t.F[k]+t.M[k],0);
  const jeunes = somme(0,3), vieux = somme(13,20);
  return {t, tot, F:pc(t.F), M:pc(t.M), md:t.md,
          jeunes:jeunes/tot*100, vieux:vieux/tot*100, iv: jeunes ? vieux/jeunes*100 : null};
}

function blocPyramide(){
  const host = document.getElementById('c-demo-pyramide');
  const choix = document.getElementById('pyr-choix');
  if(!PYR.t || !PYR.t[PYR.ncpa]){
    host.innerHTML = '<p class="note">Données de pyramide des âges non disponibles dans cette version.</p>';
    document.getElementById('pyr-ctrls').style.display = 'none';
    ['pyr-kpi','pyr-note','pyr-sous-titre'].forEach(id=>document.getElementById(id).innerHTML='');
    return;
  }
  if(!choix.options.length){
    choix.innerHTML = `<option value="${PYR.ncpa}">Ensemble de l'EPCI</option>` +
      COM.filter(c=>PYR.t[c]).map(c=>`<option value="${c}">${NOM(c)}</option>`).join('');
    choix.addEventListener('change', ()=>{PYR_CHOIX = choix.value; blocPyramide()});
  }
  const code = PYR_CHOIX || PYR.ncpa; choix.value = code;
  const estEpci = code===PYR.ncpa;
  const refCode = estEpci ? 'FRANCE' : PYR.ncpa, refNom = estEpci ? 'France' : 'EPCI';
  const nom = estEpci ? "l'EPCI" : NOM(code);
  const p = profilAges(code), r = profilAges(refCode);

  document.getElementById('pyr-sous-titre').textContent =
    `${estEpci ? 'EPCI' : NOM(code)}, ${fmt(p.tot,0)} habitants · recensement ${PYR.periode}, en % de la population`;
  const ecart = (a,b,d,u) => b==null ? '' : `${refNom} : ${fmt(b,d)}${u||''}`;
  document.getElementById('pyr-kpi').innerHTML =
    kpi('Âge médian', fmt(p.md,1), ecart(p.md,r&&r.md,1,' ans'), {unit:'ans', accent:1}) +
    kpi('Moins de 20 ans', fmt(p.jeunes,1), ecart(p.jeunes,r&&r.jeunes,1,' %'), {unit:'%'}) +
    kpi('65 ans ou plus', fmt(p.vieux,1), ecart(p.vieux,r&&r.vieux,1,' %'), {unit:'%'}) +
    kpi('Indice de vieillissement', fmt(p.iv,0), '65 ans ou plus pour 100 moins de 20 ans' +
        (r&&r.iv!=null ? ` · ${refNom} : ${fmt(r.iv,0)}` : ''));

  pyramide(host, p, r, refNom);

  document.getElementById('pyr-note').innerHTML =
    (p.tot < 500 ? `<b>${NOM(code)} compte moins de 500 habitants :</b> chaque tranche ne regroupe que quelques personnes, `
      + `et un écart au contour ${refNom} peut tenir à une seule famille. ` : '') +
    `Effectifs estimés par l'INSEE à partir du recensement ${PYR.periode} (tableau POP1), arrondis à l'unité. `+
    `Le contour noir donne la répartition ${estEpci ? 'de la France entière' : "de l'ensemble de l'EPCI"}, ramenée à la même population. `+
    `L'âge médian partage la population en deux moitiés égales. Survolez une tranche pour lire ses effectifs.`;
}

function pyramide(host, p, r, refNom, rowH = 17){
  const W = largeur(host), n = 21, etroit = W < 560;
  const m = {t:etroit?58:40, r:14, b:30, l:14}, mil = etroit?52:74;   // mil : colonne centrale des âges
  const H = m.t + n*rowH + m.b;
  const demi = (W - m.l - m.r - mil)/2;
  const xC = m.l + demi, xD = xC + mil;                   // bord gauche des femmes
  const s = svg(W,H); host.innerHTML=''; host.appendChild(s);
  let hi = 0;
  [p, r].forEach(o=>{ if(o) [...o.F, ...o.M].forEach(v=>hi=Math.max(hi,v)) });
  const nk = nice(hi), sc = v => v/nk.hi*demi;
  const Y = k => m.t + (n-1-k)*rowH;                      // 100 ans ou plus en haut

  // graduations symétriques
  for(let v=0, i=0; v<=nk.hi+1e-9; v+=nk.step, i++){
    [xC - sc(v), xD + sc(v)].forEach(x=>{
      el(s,'line',{x1:x, x2:x, y1:m.t-4, y2:m.t+n*rowH, stroke:C.trait, 'stroke-width':1});
      if(!etroit || i%2===0)
        el(s,'text',{x, y:m.t+n*rowH+16, 'text-anchor':'middle', 'font-size':11, fill:C.ardoise}, fmt(v, Number.isInteger(v)?0:1)+' %');
    });
  }
  el(s,'text',{x:xC-4, y:m.t-12, 'text-anchor':'end', 'font-size':12.5, 'font-weight':700, fill:C.maree}, 'Hommes');
  el(s,'text',{x:xD+4, y:m.t-12, 'font-size':12.5, 'font-weight':700, fill:C.or}, 'Femmes');
  if(r){   // sur écran étroit, la légende passe sur sa propre ligne au-dessus de « Hommes / Femmes »
    const yL = etroit ? m.t-34 : m.t-12, lib = `contour : ${refNom}`;
    el(s,'line',{x1:W-m.r-lib.length*6.2-22, x2:W-m.r-lib.length*6.2-6, y1:yL-4, y2:yL-4, stroke:C.encre, 'stroke-width':1.6});
    el(s,'text',{x:W-m.r, y:yL, 'text-anchor':'end', 'font-size':11.5, fill:C.ardoise}, lib);
  }

  const surlignes = [];
  for(let k=0; k<n; k++){
    const y = Y(k);
    const fond = el(s,'rect',{x:m.l, y, width:W-m.l-m.r, height:rowH, fill:C.sable, opacity:0, 'data-fond':k});
    surlignes.push(fond);
    el(s,'rect',{x:xC - sc(p.M[k]), y:y+1.5, width:sc(p.M[k]), height:rowH-3, rx:2, fill:C.maree});
    el(s,'rect',{x:xD, y:y+1.5, width:sc(p.F[k]), height:rowH-3, rx:2, fill:C.or});
    if(k%2===0 || k===n-1)
      el(s,'text',{x:(xC+xD)/2, y:y+rowH/2+4, 'text-anchor':'middle', 'font-size':11, fill:C.ardoise},
         k<20 ? `${k*5}-${k*5+4}` : '100+');
  }
  // contour de référence en escalier, de 100 ans ou plus à 0-4 ans
  if(r){
    const marche = (cote) => {
      let d = '';
      for(let k=n-1; k>=0; k--){
        const x = cote<0 ? xC - sc(r.M[k]) : xD + sc(r.F[k]);
        d += (d ? 'L' : 'M') + x + ',' + Y(k) + ' L' + x + ',' + (Y(k)+rowH) + ' ';
      }
      el(s,'path',{d, fill:'none', stroke:C.encre, 'stroke-width':1.6, 'stroke-linejoin':'round'});
    };
    marche(-1); marche(1);
  }
  // zones de survol, au-dessus de tout
  for(let k=0; k<n; k++){
    const z = el(s,'rect',{x:m.l, y:Y(k), width:W-m.l-m.r, height:rowH, fill:'transparent', 'data-ligne':k});
    z.style.cursor = 'crosshair';
    const ligne = (lab, eff, part, ref) =>
      `${lab} : ${fmt(Math.round(eff),0)} · ${fmt(part,1)} %` + (ref!=null ? ` <span style="opacity:.7">(${refNom} ${fmt(ref,1)} %)</span>` : '');
    const html = `<b>${TRANCHES[k]}</b><br>` + ligne('Hommes', p.t.M[k], p.M[k], r&&r.M[k]) + '<br>' +
                 ligne('Femmes', p.t.F[k], p.F[k], r&&r.F[k]);
    z.setAttribute('data-tip', html);
    z.addEventListener('mousemove', e=>{
      surlignes.forEach((f,i)=>f.setAttribute('opacity', i===k?1:0));
      tipOn(e, html);
    });
    z.addEventListener('mouseleave', ()=>{ surlignes.forEach(f=>f.setAttribute('opacity',0)); tipOff(); });
  }
}

/* Petits multiples : une vignette par commune, même échelle verticale pour toutes,
   triées de la plus forte croissance à la plus forte baisse. Ligne fine rouge = EPCI. */
function smallMultiples(host, ans){
  const W=largeur(host), PETITE=300;
  const cols = Math.max(2, Math.min(8, Math.floor(W/170)));
  const cw = W/cols, ch = 92, pad = {l:8, r:10, t:24, b:12};
  const series = COM.map(c=>({c, n:NOM(c), tv:g('D_TVAM',c,2023), p23:g('I001',c,2023), p10:g('I001',c,2010),
    v:ans.map(a=>{ const b=g('I001',c,2010), x=g('I001',c,a); return (b&&x)?x/b*100:null })}))
    .sort((a,b)=>(b.tv??-1e9)-(a.tv??-1e9));
  const epci = ans.map(a=>E('I001',a)/E('I001',2010)*100);
  let hi=100, lo=100;
  [...series.flatMap(se=>se.v), ...epci].forEach(v=>{ if(v!=null){ hi=Math.max(hi,v); lo=Math.min(lo,v) } });
  hi += (hi-lo)*.04; lo -= (hi-lo)*.04;
  const rows = Math.ceil(series.length/cols), H = rows*ch + 4;
  const s=svg(W,H); host.innerHTML=''; host.appendChild(s);
  const w = cw-pad.l-pad.r, h = ch-pad.t-pad.b;
  const chemin = (v, x0, y0) => { let d=''; v.forEach((y,i)=>{ if(y!=null) d += (d?'L':'M')+(x0+i/(ans.length-1)*w).toFixed(1)+','+(y0+(hi-y)/(hi-lo)*h).toFixed(1)+' ' }); return d };
  series.forEach((se,k)=>{
    const x0 = (k%cols)*cw + pad.l, y0 = Math.floor(k/cols)*ch + pad.t;
    const Y = y => y0+(hi-y)/(hi-lo)*h, fin = se.v[se.v.length-1];
    const hausse = fin!=null && fin>=100, col = hausse ? C.maree : C.or;
    const petite = se.p23!=null && se.p23<PETITE;
    const g0 = el(s,'g',{}); g0.style.cursor='crosshair';
    el(g0,'rect',{x:x0-pad.l+2, y:y0-pad.t+2, width:cw-4, height:ch-4, rx:6, fill:C.sable});
    /* nom tronqué à la place disponible, croissance annuelle à droite */
    const tvTxt = se.tv==null ? '–' : (se.tv>0?'+':'')+fmt(se.tv,1)+' %/an';
    const place = Math.max(6, Math.floor((cw-pad.l-pad.r-tvTxt.length*6.4-8)/6.6));
    const nom = se.n.length>place ? se.n.slice(0,place-1)+'…' : se.n;
    el(g0,'text',{x:x0, y:y0-9, 'font-size':11.5, 'font-weight':600, fill:petite?C.ardoise:C.encre}, nom);
    el(g0,'text',{x:x0+w, y:y0-9, 'text-anchor':'end', 'font-size':11, 'font-weight':700, fill:col}, tvTxt);
    /* repère 100 (niveau de 2010) et trajectoire de l'EPCI */
    el(g0,'line',{x1:x0, x2:x0+w, y1:Y(100), y2:Y(100), stroke:C.trait, 'stroke-width':1});
    el(g0,'path',{d:chemin(epci,x0,y0), fill:'none', stroke:C.rouge, 'stroke-width':1, opacity:.55});
    /* trajectoire communale, aire jusqu'au niveau 2010 */
    const d = chemin(se.v, x0, y0);
    if(d){
      const i0 = se.v.findIndex(v=>v!=null), i1 = se.v.length-1-[...se.v].reverse().findIndex(v=>v!=null);
      const xa = x0+i0/(ans.length-1)*w, xb = x0+i1/(ans.length-1)*w;
      el(g0,'path',{d:d+`L${xb.toFixed(1)},${Y(100).toFixed(1)} L${xa.toFixed(1)},${Y(100).toFixed(1)} Z`, fill:col, opacity:.14});
      const p = el(g0,'path',{d, fill:'none', stroke:col, 'stroke-width':2});
      if(petite) p.setAttribute('stroke-dasharray','3 2');
    }
    el(g0,'text',{x:x0, y:y0+h+10, 'font-size':9.5, fill:C.ardoise}, fmt(se.p23,0)+' hab.');
    bindTip(g0, `<b>${se.n}</b><br>2010 : ${fmt(se.p10,0)} hab<br>2023 : ${fmt(se.p23,0)} hab<br>`+
      `indice 2023 : ${fmt(fin,1)} (base 100 en 2010)<br>croissance : ${tvTxt}`+
      (petite?'<br><i>moins de 300 habitants : variations à lire avec prudence</i>':''));
  });
}

/* ==========================================================================
   3. LOGEMENT
   ========================================================================== */
function pageLogement(){
  const y=2023, anL=[2012,2017,2023];
  document.getElementById('kpi-log').innerHTML =
    kpi('Logements', fmt(E('I039',y),0), tendance(E('I039',2012),E('I039',y))+' depuis 2012') +
    kpi('Résidences secondaires', fmt(E('D_TXRS',y),1), fmt(E('I041',y),0)+' logements', {unit:'%', accent:1}) +
    kpi('Logements vacants', fmt(E('D_TXVAC',y),1), fmt(E('I042',y),0)+' logements', {unit:'%'}) +
    kpi('Communes à majorité secondaire', vals('D_TXRS',y).filter(o=>o.v>50).length+' / 38', 'plus de 50 % du parc', {accent:1});

  stackChart(document.getElementById('c-log-stack'), anL, [
    {n:'Résidences principales', v:anL.map(a=>E('I040',a)), c:C.rouge},
    {n:'Résidences secondaires', v:anL.map(a=>E('I041',a)), c:C.vertF},
    {n:'Vacants', v:anL.map(a=>E('I042',a)), c:C.or}
  ], {u:'logements'});

  stackChart(document.getElementById('c-log-type'), anL, [
    {n:'Maisons', v:anL.map(a=>E('I375',a)), c:C.maree},
    {n:'Appartements', v:anL.map(a=>E('I376',a)), c:C.prune},
    {n:'Autres', v:anL.map(a=>E('I377',a)), c:C.ardoise}
  ], {u:'logements'});

  barRank(document.getElementById('c-log-rs'),
    vals('D_TXRS',y).sort((a,b)=>b.v-a.v).map(o=>({...o, hi:o.v>50})),
    {u:'%', d:1, rule:50, ruleLab:'50 %', c:C.vertF});

  barRank(document.getElementById('c-log-vac'),
    vals('D_TXVAC',y).sort((a,b)=>b.v-a.v), {u:'%', d:1, rule:E('D_TXVAC',y), ruleLab:'EPCI', c:C.or, rowH:16});

  scatter(document.getElementById('c-log-scat'),
    COM.map(c=>({n:NOM(c), x:g('D_TXRS',c,y), y:g('D_TXVAC',c,y), r:g('I039',c,y)}))
       .filter(p=>p.x!=null&&p.y!=null),
    {xl:'Résidences secondaires (%)', yl:'Vacance (%)', rl:'Logements', h:300});
}

/* ==========================================================================
   4. CONSTRUCTION
   ========================================================================== */
function pageConstruction(){
  const ans = range(2013,2025);
  const der = 2024;
  document.getElementById('kpi-constr').innerHTML =
    kpi('Logements autorisés', fmt(E('I053',der),0), 'en '+der+' · '+tendance(E('I053',2013),E('I053',der))+' vs 2013', {accent:1}) +
    kpi('Logements commencés', fmt(E('I054',der),0), 'en '+der) +
    kpi('Rapport commencés / autorisés', fmt(E('D_REAL',der),0), 'flux de '+der+' · autorisations et chantiers de cohortes différentes', {unit:'%', accent:1}) +
    kpi('Cumul 2013–2024', fmt(som(...range(2013,2024).map(y=>E('I053',y))),0),
        'logements autorisés sur 12 ans');

  lineChart(document.getElementById('c-cst-serie'), [
    {n:'Autorisés', v:ans.map(a=>E('I053',a)), c:C.rouge},
    {n:'Commencés', v:ans.map(a=>E('I054',a)), c:C.maree},
    {n:'Permis déposés', v:ans.map(a=>E('I374',a)), c:C.ardoise, dash:'4 3'}
  ], {x:ans, u:'unités'});

  lineChart(document.getElementById('c-cst-taux'),
    [{n:'Commencés ÷ autorisés', v:ans.map(a=>E('D_REAL',a)), c:C.vertF}],
    {x:ans, legend:false, u:'%', d:0, rule:100, ruleLab:'équilibre'});

  stackChart(document.getElementById('c-cst-mix'), ans, [
    {n:'Individuel', v:ans.map(a=>E('I055::part_individuel',a)), c:C.vertF},
    {n:'Collectif', v:ans.map(a=>E('I055::part_collectif_hors_residence',a)), c:C.maree},
    {n:'Résidence', v:ans.map(a=>E('I055::part_residence',a)), c:C.prune}
  ], {pct:true, u:'%'});

  lineChart(document.getElementById('c-cst-surf'), [
    {n:'Autorisés', v:ans.map(a=>E('I056::autorises',a)), c:C.rouge},
    {n:'Commencés', v:ans.map(a=>E('I056::commences',a)), c:C.maree}
  ], {x:ans, zero:false, u:'m²', d:0});

  const moy = COM.map(c=>{
    let s=0,n=0; range(2019,2025).forEach(y=>{const v=g('D_AUT1K',c,y); if(v!=null){s+=v;n++}});
    return {c, n:NOM(c), v:n?s/n:null};
  }).filter(o=>o.v!=null).sort((a,b)=>b.v-a.v);
  barRank(document.getElementById('c-cst-com'), moy, {u:'log./1000 hab', d:1, c:C.rouge});
}

/* ==========================================================================
   5. EMPLOI
   ========================================================================== */
function pageEmploi(){
  const y=2023, anL=[2012,2017,2023];
  document.getElementById('kpi-emp').innerHTML =
    kpi("Emplois au lieu de travail", fmt(E('I095',y),0),
        tendance(E('I095',2012),E('I095',y))+' depuis 2012', {accent:1}) +
    kpi('Actifs occupés résidants', fmt(E('I380',y),0), 'habitants qui travaillent') +
    kpi("Concentration d'emploi", fmt(E('I096',y),0), 'emplois pour 100 actifs résidants', {accent:1}) +
    kpi('Taux de chômage', fmt(E('I097',y),1), 'au sens du recensement, 2023', {unit:'%'});

  lineChart(document.getElementById('c-emp-serie'), [
    {n:"Taux d'activité", v:anL.map(a=>E('I092',a)), c:C.maree},
    {n:"Taux d'emploi", v:anL.map(a=>E('I093',a)), c:C.vertF},
    {n:'Taux de chômage', v:anL.map(a=>E('I097',a)), c:C.rouge}
  ], {x:anL, u:'%', d:1});

  lineChart(document.getElementById('c-emp-eff'), [
    {n:'Emplois locaux', v:anL.map(a=>E('I095',a)), c:C.rouge},
    {n:'Actifs occupés résidants', v:anL.map(a=>E('I380',a)), c:C.maree},
    {n:'Population 15–64 ans', v:anL.map(a=>E('I378',a)), c:C.ardoise, dash:'4 3'}
  ], {x:anL, u:'personnes', d:0});

  barRank(document.getElementById('c-emp-conc'),
    vals('I096',y).sort((a,b)=>b.v-a.v).map(o=>({...o, hi:o.v>100})),
    {u:'indice', d:0, rule:100, ruleLab:'équilibre', c:C.maree});

  barRank(document.getElementById('c-emp-cho'),
    vals('I097',y).sort((a,b)=>b.v-a.v), {u:'%', d:1, rule:E('I097',y), ruleLab:'EPCI', c:C.rouge, rowH:16});
  barRank(document.getElementById('c-emp-tp'),
    vals('I383',y).sort((a,b)=>b.v-a.v), {u:'%', d:1, rule:E('I383',y), ruleLab:'EPCI', c:C.prune, rowH:16});
}

/* ==========================================================================
   6. TOURISME
   ========================================================================== */
function pageTourisme(){
  const y=2023, ans=range(2015,2026);
  document.getElementById('flag-tour').innerHTML =
    `<b>Vérifié dans le classeur :</b> l'indicateur I390 « autres hébergements collectifs : places-lits »
     est déjà le total de I392 (villages vacances), I394 (résidences de tourisme) et I396 (auberges).
     L'identité est exacte sur les 456 couples commune × année testés. Les additionner reviendrait à
     compter deux fois environ 3 800 lits. Le calcul ci-dessous ne retient que le total.`;

  const lm=E('D_LITSM',y), ln=E('D_LITSN',y);
  document.getElementById('kpi-tour').innerHTML =
    kpi("Capacité d'accueil", fmt(som(lm,ln),0), 'estimation de lits, marchands et diffus confondus', {accent:1}) +
    kpi('Lits marchands', fmt(lm,0), fmt(rap(lm,som(lm,ln),100),0)+' % de la capacité théorique') +
    kpi('Emplacements de camping', fmt(E('I387',y),0), fmt(E('I386',y),0)+' campings recensés') +
    kpi("Chambres d'hôtel", fmt(E('I385',y),0), fmt(E('I384',y),0)+' hôtels recensés');

  stackChart(document.getElementById('c-tour-stack'), ans, [
    {n:'Camping (× 3)', v:ans.map(a=>mult(E('I387',a),3)), c:C.vertF},
    {n:'Hôtellerie (× 2)', v:ans.map(a=>mult(E('I385',a),2)), c:C.rouge},
    {n:'Autres hébergements collectifs', v:ans.map(a=>E('I390',a)), c:C.maree}
  ], {u:'lits'});

  lineChart(document.getElementById('c-tour-etab'), [
    {n:'Hôtels', v:ans.map(a=>E('I384',a)), c:C.rouge},
    {n:'Campings', v:ans.map(a=>E('I386',a)), c:C.vertF},
    {n:'Autres hébergements', v:ans.map(a=>E('I388',a)), c:C.maree}
  ], {x:ans, u:'établissements', d:0});

  barRank(document.getElementById('c-tour-com'),
    vals('D_LITS',y).sort((a,b)=>b.v-a.v).map(o=>({...o,
      sub:`dont ${fmt(g('D_LITSM',o.c,y),0)} lits marchands`})),
    {u:'lits', d:0, c:C.vertF});

  barRank(document.getElementById('c-tour-press'),
    vals('D_PRESS',y).sort((a,b)=>b.v-a.v).map(o=>({...o, hi:o.v>5})),
    {u:'lits/hab', d:2, rule:E('D_PRESS',y), ruleLab:'EPCI', c:C.maree, rowH:16});

  const top = vals('D_LITS',y).sort((a,b)=>b.v-a.v).slice(0,10);
  const host = document.getElementById('c-tour-mix');
  const W=largeur(host), rowH=26, H=top.length*rowH+30, m={l:Math.min(150,Math.round(W*0.32)),r:64};
  const s=svg(W,H); host.innerHTML=''; host.appendChild(s);
  top.forEach((o,i)=>{
    const yy=i*rowH+14, lm2=g('D_LITSM',o.c,y)||0, ln2=g('D_LITSN',o.c,y)||0;
    const w=(W-m.l-m.r), tt=lm2+ln2||1;
    el(s,'text',{x:m.l-8,y:yy+13,'text-anchor':'end','font-size':11.5}, o.n);
    let x=m.l;
    [[ln2,C.vertF,'Résidences secondaires'],[lm2,C.maree,'Marchand']].forEach(([v,c,lab])=>{
      const bw=v/tt*w;
      const r=el(s,'rect',{x, y:yy+2, width:Math.max(bw,.5), height:rowH-10, fill:c});
      r.style.cursor='crosshair';
      bindTip(r,`<b>${o.n}</b><br>${lab} : ${fmt(v,0)} lits (${fmt(v/tt*100,0)} %)`);
      x+=bw;
    });
    el(s,'text',{x:x+6,y:yy+13,'font-size':11,fill:C.ardoise}, fmt(lm2/(lm2+ln2)*100,0)+' % march.');
  });
}

/* ==========================================================================
   7. REVENUS
   ========================================================================== */
function pageRevenus(){
  const nMed = vals('I073',2021).length, nPauv = vals('I075',2021).length;
  const an=dernierRevenuEPCI();
  document.getElementById('flag-rev').innerHTML =
    `<b>Deux séries distinctes :</b> les valeurs EPCI ${an??'récentes'} sont publiées directement par l'INSEE.
     <b>Filosofi 2 (à partir de 2023) n'est pas directement comparable à Filosofi 2012–2021.</b>
     Aucun taux d'évolution ne relie ces deux dispositifs.
     <a href="https://www.insee.fr/fr/statistiques/8984752" target="_blank" rel="noopener">Méthode et rupture de série INSEE</a>.<br>
     Les graphiques historiques ci-dessous s'arrêtent en 2021 : ${nMed} communes renseignées pour la médiane,
     ${nPauv} pour la pauvreté. Les moyennes pondérées marquées <b>≈</b> ne sont pas les indicateurs officiels de l'EPCI.
     Les données absentes ou couvertes par le secret statistique ne sont pas remplacées par des années antérieures.`;

  const med = vals('I073',2021).sort((a,b)=>b.v-a.v);
  document.getElementById('kpi-rev').innerHTML =
    kpi('Niveau de vie médian EPCI', fmt(an==null?null:E('I073',an),0),
        an==null?'Valeur INSEE indisponible':`INSEE Filosofi 2 · ${an} · par unité de consommation`, {unit:'€/an', accent:1}) +
    kpi('Taux de pauvreté EPCI', fmt(an==null?null:E('I075',an),1),
        an==null?'Valeur INSEE indisponible':`INSEE Filosofi 2 · ${an} · seuil de 60 %`, {unit:'%'}) +
    kpi('Part des retraites', fmt(E('I078::part_pensions_retraites_rentes',2021),1),
        'historique 2021 · communes documentées ≈', {unit:'%', accent:1}) +
    kpi('Ménages imposés', fmt(E('I079',2021),1), 'historique 2021 · communes documentées ≈', {unit:'%'});

  const ans = range(2012,2021);
  lineChart(document.getElementById('c-rev-serie'), [
    {n:'Moyenne des médianes communales ≈', v:ans.map(a=>E('I073',a)), c:C.rouge},
    {n:'Commune la plus élevée', v:ans.map(a=>{const t=vals('I073',a); return t.length?Math.max(...t.map(o=>o.v)):null}), c:C.maree, dash:'4 3'},
    {n:'Commune la plus basse', v:ans.map(a=>{const t=vals('I073',a); return t.length?Math.min(...t.map(o=>o.v)):null}), c:C.ardoise, dash:'4 3'}
  ], {x:ans, zero:false, u:'€/an', d:0});

  const parts = ['part_revenus_activite','part_pensions_retraites_rentes','part_revenus_patrimoine_autres',
                 'part_prestations_sociales','part_impots'];
  const noms = {part_revenus_activite:"Revenus d'activité", part_pensions_retraites_rentes:'Pensions et retraites',
                part_revenus_patrimoine_autres:'Patrimoine et autres', part_prestations_sociales:'Prestations sociales',
                part_impots:'Impôts (négatif)'};
  barRank(document.getElementById('c-rev-comp'),
    parts.map(p=>({n:noms[p], v:E('I078::'+p,2021)})).filter(o=>o.v!=null).sort((a,b)=>b.v-a.v),
    {u:'%', d:1, l:160, rowH:30, c:C.vertF});

  const ref = E('I073',2021);
  barRank(document.getElementById('c-rev-com'),
    med.map(o=>({n:o.n, v:o.v-ref, sub:`niveau de vie : ${fmt(o.v,0)} €/an`})),
    {u:'€/an', d:0, c:C.prune});
}
