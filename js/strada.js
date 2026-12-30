// Phantom Trophy: come si costruisce la roadmap. Lo usano sia l'app sia il server (pagine pubbliche dei giochi, lib/pagina.js):
// per questo non deve dipendere dagli altri file.
const rmFold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const rmBase=x=>!x.group||x.group==='default';
/* Come nasce l'ordine:
   1. la guida dice quali trofei arrivano con la storia, da quale capitolo si può fare ogni altro trofeo e in che zona;
   2. la storia è divisa in capitoli, e accanto a ogni capitolo ci sono le cose che si sbloccano lì;
   3. quello che si può già fare è raggruppato: per zona, missioni secondarie, collezionabili, sfide;
   4. la crescita del personaggio segue le zone: un livello alto o dieci boss non si propongono a chi ha appena iniziato;
   5. i traguardi che sommano tutto il resto (100% del gioco) stanno in fondo, prima del platino.
   Senza guida si usano le descrizioni e quanti giocatori hanno il trofeo. */
const RX={
  story:/\b(capitolo|prologo|epilogo|tutorial|atto [0-9ivx]+|missione principale|chapter|prologue|epilogue|(completa|concludi|finisci|termina|complete|finish|beat) (il gioco|la storia|la campagna|the (game|story|campaign)))\b/i,
  side:/\b(second[ao]ri[aeo]?|sconosciut|strangers?|side (quest|mission)|incaric|favor[ei]|ultima missione per|missioni? (di|del|per)\b|contratt[oi]|taglie)/i,
  all:/\b(tutt[ieao]|ogni|ciascun[ao]?|all|every|each)\b|100 ?%/i,
  collect:/\b(raccogli|trova (tutt|ogni|\d)|colleziona|collezionabil|scopri (tutt|ogni|\d)|ottieni ogni|acquista tutt|completa (tutt|ogni)|collect|find (every|all)|set di)|\b(tutt[ie] (i|gli|le))\b/i,
  // quantità da raggiungere, ma non tempi, soldi o percentuali (niente "(?<!": gli iPhone vecchi non lo capiscono)
  many:{test:d=>/\b[1-9]\d+(\.\d{3})*\b(?! ?(%|\$|€|minut|second|or[ae]\b))/i.test(String(d).replace(/\b(meno di|in|entro) \d[\d.]*/gi,' '))},
  quest:/^completa ["“«]/i,
  hard:/\b(difficolt[aà]|senza (morire|subire|essere|farti)|difficile|estrem[ao]|incubo|hardcore|speedrun|in meno di|perfett[oa]|medagli[ae] d'oro|no damage|without (dying|taking)|hard mode)\b/i,
  online:/\b(online|multigiocatore|multiplayer|partit[ae] classificat|cooperativ|co-op|pvp|matchmaking)/i,
  grow:/^\s*(raggiungi|sali|arriva|reach|evolviti|sopravvivi (alla|di nuovo))\b/i,
  final:/(gioco|game|completamento|completion)[^.]{0,20}100 ?%|100 ?%[^.]{0,12}(completamento|completion|(il|del|the) (gioco|game))|(prendi|ottieni) tutti gli altri/i
};
const STEP_INFO={
  miss:['Trofei mancabili','Attento a questi: se li perdi potresti dover ricominciare.'],
  online:['Trofei online','I server possono chiudere: non lasciarli per anni.'],
  story:['Storia','Vai avanti con la storia: questi arrivano quasi da soli.'],
  chap:['Capitolo','La storia, e accanto quello che si sblocca in questo punto.'],
  zone:['Zona','Tutto quello che c\'è da fare qui, in un giro solo.'],
  side:['Missioni secondarie','Personaggi e incarichi da seguire fino in fondo.'],
  grow:['Crescita del personaggio','Salgono mentre giochi.'],
  power:['Con il personaggio potenziato','Traguardi per chi è già forte: prima fai crescere il personaggio.'],
  collect:['Collezionabili e attività','Le cose lunghe: meglio farne un po\' alla volta.'],
  hard:['Le sfide più dure','Quelle che hanno in meno giocatori, dalla più rara.'],
  other:['Tutto il resto','Trofei veloci da fare quando vuoi.'],
  after:['Dopo la storia','Si sbloccano solo a storia finita.'],
  final:['Arrivano facendo il resto','Sommano quello che hai già fatto: controllali alla fine.'],
  nuovi:['Trofei nuovi','Arrivati dopo che hai salvato la roadmap.'],
  easy:['Dal più facile al più difficile','In ordine di quanti giocatori li hanno ottenuti.'],
  plat:['Il platino','Arriva da solo quando hai tutti gli altri.']
};
function stepInfo(st){const [t,d]=STEP_INFO[st.key]||STEP_INFO.other;return [st.n||t,d]}
const whenOf=(g,x)=>(g.guide&&g.guide.when&&g.guide.when[x.id])||{};
// senza guida: il posto è il nome proprio in fondo alla descrizione ("… nel Bayou di Fawtick")
const placeOf=x=>{const m=/\b(?:nel|nello|nella|nelle|nei|negli|nell['’]|in|al|allo|alla|ad?|del|dello|della|dell['’]|in the|at|in)\s*([A-ZÀ-Ý][^.,;:!?()"]{2,40})\.?\s*$/.exec(x.desc||'');return m?m[1].trim():''};
function buildRoadmap(g,P){
  const T=g.trophies.filter(x=>P.dlc||rmBase(x)),W=Object.fromEntries(T.map(x=>[x.id,whenOf(g,x)])),guided=T.some(x=>W[x.id].a||W[x.id].c||W[x.id].m);
  const hardFirst=P.style==='hard',rate=x=>x.rate??50,txt=x=>x.name+' '+x.desc,id=x=>+x.id||0;
  const easy=(a,b)=>rate(b)-rate(a)||id(a)-id(b),rare=(a,b)=>rate(a)-rate(b)||id(a)-id(b);
  // i trofei a livelli (10, 50, 100…) restano in ordine, e vicini solo se hanno una difficoltà simile: dal livello 1 al 10 può passare mezzo gioco
  const stem=x=>rmFold(String(x.desc||'').replace(/\d[\d.]*/g,'#')),num=x=>+(String(x.desc||'').match(/\d[\d.]*/)||['0'])[0].replace(/\./g,'');
  const sorted=(A,by)=>{const U=new Map();for(const x of A){const k=/\d/.test(x.desc||'')?stem(x):x.id;U.has(k)?U.get(k).push(x):U.set(k,[x])}
    const runs=u=>by===rare?[u]:u.reduce((R,x)=>{const r=R[R.length-1];r&&rate(x)>=rate(r[r.length-1])*.6?r.push(x):R.push([x]);return R},[]);
    return [...U.values()].flatMap(u=>runs(u.sort((a,b)=>num(a)-num(b)))).sort((a,b)=>by([...a].sort(by)[0],[...b].sort(by)[0])).flat()};
  const main=hardFirst?rare:easy;

  // zone: dalla guida, altrimenti dalle descrizioni
  const zone={};
  for(const x of T){const z=guided?(RX.all.test(x.desc)?'':W[x.id].z):placeOf(x);if(z&&x.type!=='platino')(zone[z]=zone[z]||[]).push(x)}
  for(const z in zone)if(zone[z].length<2)delete zone[z];
  const zoneOf=new Map(Object.entries(zone).flatMap(([z,A])=>A.map(x=>[x.id,z])));
  // "tutti i superpredatori" quando ce n'è uno per zona: è la somma degli altri
  const words=x=>rmFold(x.desc).split(' ').filter(w=>w.length>6).map(w=>w.slice(0,8)),inZones=!guided&&Object.keys(zone).length>2?Object.values(zone).flat().map(words):[];
  const sums=x=>inZones.length&&!zoneOf.has(x.id)&&RX.all.test(x.desc)&&words(x).some(w=>inZones.filter(A=>A.includes(w)).length>2);

  const kind={};
  for(const x of T){
    const w=W[x.id],t=txt(x),d=x.desc||'';
    kind[x.id]=x.type==='platino'?'plat':RX.online.test(t)?'online'
      :w.a&&!RX.collect.test(d)||RX.story.test(d)&&!RX.hard.test(d)&&!RX.all.test(d)||!guided&&rate(x)>=60?'story'
      :RX.final.test(d)||w.n||sums(x)?'final'
      :RX.grow.test(d)?'grow':RX.side.test(d)||RX.quest.test(d)?'side':RX.hard.test(d)&&!RX.many.test(d)?'hard':RX.collect.test(d)||RX.many.test(d)||/\b(ogni|tutt[ao])\b/i.test(d)?'collect':'other';
  }
  const is=(...k)=>x=>k.includes(kind[x.id]);
  const steps=[],used=new Set(),left=f=>T.filter(x=>!used.has(x.id)&&f(x));
  const add=(key,A,n)=>{A=A.filter(x=>!used.has(x.id));if(!A.length)return;A.forEach(x=>used.add(x.id));steps.push({key,items:A,...(n?{n}:{})})};

  // la storia va sempre in avanti: più giocatori hanno il trofeo, prima arriva
  const story=T.filter(is('story')).sort((a,b)=>(W[a.id].m&&W[b.id].m?W[a.id].m-W[b.id].m:0)||easy(a,b));
  let c=0;const chapOf={};for(const x of story){c=Math.max(c,W[x.id].e?c:W[x.id].c||c);chapOf[x.id]=c||1}
  const chaps=[...new Set(story.map(x=>chapOf[x.id]))].sort((a,b)=>a-b),split=guided&&chaps.length>1;
  const over=!!story.length&&(guided?story[story.length-1].done:story.some(x=>x.done&&/\b(storia|gioco|campagna|epilogo|story|game|campaign)\b/i.test(x.desc)));
  const reach=over?Infinity:Math.max(0,...story.filter(x=>x.done).map(x=>chapOf[x.id])),reachM=over?Infinity:Math.max(0,...story.filter(x=>x.done).map(x=>W[x.id].m||0));
  // si può già fare? altrimenti si mette accanto al punto della storia in cui si sblocca
  const locked=x=>{const w=W[x.id];return !x.done&&!w.f&&(split&&w.c?w.c>reach:w.m?w.m>reachM:false)};
  const late=x=>!x.done&&W[x.id].f&&!over;

  const doStory=()=>{
    if(!split){
      const S=story.filter(x=>!used.has(x.id)),B=left(x=>is('side','hard','other','grow')(x)&&W[x.id].m&&locked(x)),out=[];
      const m=x=>W[x.id].m||0;B.sort((a,b)=>m(a)-m(b));
      for(const x of S){while(B.length&&m(x)&&m(B[0])<m(x))out.push(B.shift());out.push(x)}
      add('story',[...out,...B]);return;
    }
    chaps.forEach((n,i)=>{
      const next=chaps[i+1]||Infinity,near=left(x=>is('side','hard','other','grow')(x)&&W[x.id].c>=n&&W[x.id].c<next&&locked(x));
      add('chap',[...story.filter(x=>chapOf[x.id]===n),...near.sort((a,b)=>!W[a.id].z-!W[b.id].z||String(W[a.id].z||'').localeCompare(String(W[b.id].z||''))||main(a,b))],'Capitolo '+n);
    });
  };
  const zones=()=>{
    const Z=Object.entries(zone).map(([z,A])=>[z,A.filter(x=>!used.has(x.id)&&!late(x)&&!is('story','final','online')(x))]).filter(([,A])=>A.filter(x=>!x.done).length>1||A.length>1&&A.every(x=>x.done));
    const avg=A=>A.reduce((s,x)=>s+rate(x),0)/A.length;
    Z.sort(([,a],[,b])=>!guided?Math.min(...a.map(id))-Math.min(...b.map(id)):hardFirst?avg(a)-avg(b):avg(b)-avg(a));
    return Z;
  };
  /* Livelli, età, fama: quanti giocatori ci arrivano dice a che punto del gioco succede.
     Con le zone in fila, ognuno va all'inizio della zona che si fa quando ci sei arrivato; quelli più in là di tutto aspettano la fine. */
  const mid={};
  const doGrow=()=>{
    const G=sorted(left(x=>is('grow')(x)&&!late(x)),easy),Z=guided?[]:zones(),first=[];
    const eff=Z.map((_,i)=>Math.max(...Z.slice(i).flatMap(([,A])=>A.map(rate))));
    const R=T.filter(is('side','collect','other')).map(rate).sort((a,b)=>a-b),half=R.length>2?R[R.length>>1]:0;
    for(const x of G){
      if(x.done||(Z.length?rate(x)>=eff[0]:rate(x)>=half)){first.push(x);continue}
      const i=Z.findIndex(([,A],i)=>rate(x)>=eff[i]&&A.some(y=>!y.done));
      if(i>=0)(mid[Z[i][0]]=mid[Z[i][0]]||[]).push(x);
    }
    add('grow',first);
  };
  const doZones=()=>{
    // nella zona "completa tutto" viene per ultimo: comprende gli altri
    for(const [z,A] of zones())add('zone',(mid[z]||[]).concat(sorted(A.filter(x=>!RX.all.test(x.desc)),main),sorted(A.filter(x=>RX.all.test(x.desc)),main)),z);
  };
  const group=(k,by,key)=>add(key||k,sorted(left(x=>is(k)(x)&&!late(x)),by||main));

  if(P.miss==='first')add('miss',left(x=>x.miss).sort((a,b)=>(W[a.id].c||99)-(W[b.id].c||99)||main(a,b)));
  if(P.online==='first')group('online');
  if(P.online==='mix')T.forEach(x=>{if(kind[x.id]==='online')kind[x.id]='other'});
  if(P.style==='easy')add('easy',sorted(left(x=>!is('plat','final')(x)&&!(P.online==='last'&&is('online')(x))),easy));
  else if(hardFirst){
    // le più rare tra quelle che si possono fare adesso: un terzo dei trofei, al massimo dodici.
    // "Tutti", "100%" e simili non sono un punto di partenza finché la storia non è finita.
    const A=left(x=>is('hard','collect','side','other')(x)&&!locked(x)&&!late(x)&&!(zoneOf.has(x.id)&&!guided)&&(over||!RX.all.test(x.desc)&&(guided||is('hard')(x)||rate(x)<5))),todo=A.filter(x=>!x.done).sort(rare);
    add('hard',sorted(todo.slice(0,Math.min(12,Math.ceil(todo.length/3))),rare));
    for(const x of T)if(kind[x.id]==='hard')kind[x.id]='other';
    doStory();doGrow();doZones();for(const k of ['side','collect','other'])group(k);group('grow',easy,'power');
  }else if(P.style==='long'){
    if(!guided){add('story',story.filter(x=>rate(x)>=60),'Per cominciare');doGrow()}
    doZones();group('collect');group('side');doStory();if(guided)doGrow();group('other');group('grow',easy,'power');group('hard')
  }
  else{doStory();doGrow();doZones();group('side');group('other');group('collect');group('grow',easy,'power');group('hard')}
  if(P.online==='last')group('online');
  add('after',left(late).sort(main));
  add('final',left(x=>!is('plat')(x)).sort((a,b)=>(RX.final.test(a.desc)-RX.final.test(b.desc))||easy(a,b)));
  add('plat',left(is('plat')));
  // due tappe con lo stesso nome diventano una sola
  const one=new Map();for(const st of steps){const k=st.key+'|'+(st.n||'');one.has(k)?one.get(k).items.push(...st.items):one.set(k,st)}
  return [...one.values()];
}
// "40-60 ore" → 50; "150+ ore (50-60 da solo, 100+ online)" → 150: i numeri tra parentesi sono solo dettagli
function wishHours(h){
  const s=String(h||'').replace(/(\d)[.,](\d{3})\b/g,'$1$2'),t=/\d/.test(s.split('(')[0])?s.split('(')[0]:s,m=/(\d+)(?:\s*(?:-|–|—|a|o|to|or)\s*(\d+))?/.exec(t);
  return m?Math.round(m[2]&&+m[2]>+m[1]?(+m[1]+ +m[2])/2:+m[1]):0;
}

/* ---------- difficoltà del platino ----------
   Non conta quanti l'hanno preso: Elden Ring lo platinano in tanti perché lo comprano gli appassionati, non perché è facile.
   Si parte da quanto è duro (voto delle guide, da 1 a 10) e il voto può solo salire:
   1. se serve tantissimo tempo; 2. se tanti trofei dipendono da altri giocatori; 3. se tanti chiedono prove estreme (difficoltà massima, senza morire, a tempo).
   Un gioco breve ma durissimo non scende. Il risultato va di mezzo punto in mezzo punto; 10 solo se è già 10 per le guide. */
const HSC=[[0,1],[5,1],[10,2],[20,3],[35,4],[55,5],[80,6],[120,7],[200,8],[300,9],[500,10]];
function timeScore(h){for(let i=1;i<HSC.length;i++)if(h<=HSC[i][0]){const [a,x]=HSC[i-1],[b,y]=HSC[i];return x+(y-x)*(h-a)/(b-a)}return 10}
const half=v=>Math.round(v*2)/2;
/** { d: difficoltà, tempo, online, prove: di quanto sale per ogni motivo }. T = trofei del gioco, se si conoscono */
function diffInfo(hard,h,T){
  if(!hard)return {d:0,tempo:0,online:0,prove:0};
  const L=(T||[]).filter(x=>rmBase(x)&&x.type!=='platino'),n=L.length,part=(re,k)=>n<8?0:Math.min(.75,k*L.filter(x=>re.test(x.name+' '+x.desc)).length/n);
  const tempo=h>0?Math.max(0,(timeScore(h)-hard)*.3):0,online=part(RX.online,1.5),prove=part(RX.hard,3);
  return {d:hard>=9.5?10:Math.min(9.5,Math.max(1,half(hard+tempo+online+prove))),tempo,online,prove};
}
const diffOf=(hard,h,T)=>diffInfo(hard,h,T).d;

/* ---------- ore che mancano al platino ----------
   "Ore del platino meno ore giocate" non funziona: chi gioca tanto online risultava a zero con metà dei trofei da prendere.
   1. Ogni trofeo vale quanto è raro: quelli comuni arrivano da soli, quelli rari portano via il grosso del tempo.
      Dai trofei che mancano viene la parte di strada ancora da fare.
   2. Le ore giocate in più rispetto ai trofei presi valgono come lavoro già iniziato, ma tolgono al massimo un terzo abbondante.
   3. Chi va più veloce della media ha un piccolo sconto.
   4. pace: quanto ci mette di solito questo giocatore rispetto alle guide (1 = come le guide).
   Finché manca un trofeo non si scende mai sotto un'ora. */
const effort=x=>Math.log(100/Math.max(.1,Math.min(95,x.rate??20)));
function restPart(T){const L=T.filter(x=>x.type!=='platino'),sum=A=>A.reduce((a,x)=>a+effort(x),0),t=sum(L);return t?sum(L.filter(x=>!x.done))/t:T.some(x=>!x.done)?1:0}
function hoursLeft(total,rest,played,pace){
  if(!(total>0))return null;
  if(!(rest>0))return 0;
  const H=total*(pace||1),A=H*rest,done=H-A,extra=(played||0)-done;
  let left=A;
  if(extra>0)left=A-Math.min(extra*.75,A*.35);
  else if(done>=5&&played>=done*.3)left=A*(.5+.5*played/done);
  const r=left>=100?10:left>=30?5:1;
  return Math.max(1,Math.round(left/r)*r);
}
/** Quanto ci mette di solito: la via di mezzo tra i platini già presi. pairs = [[ore giocate, ore della guida]] */
function paceOf(pairs){
  const R=pairs.filter(([p,h])=>p>0&&h>=3).map(([p,h])=>p/h).filter(r=>r>.3&&r<3).sort((a,b)=>a-b),n=R.length;
  if(n<4)return 1;
  const m=n%2?R[(n-1)/2]:(R[n/2-1]+R[n/2])/2;
  return Math.min(1.5,Math.max(.75,1+(m-1)*.7));
}
globalThis.Strada={buildRoadmap,stepInfo,diffOf,diffInfo,wishHours,restPart,hoursLeft,paceOf};
