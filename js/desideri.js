// Phantom Trophy: sezione Lista desideri e suggerimenti di giochi da platinare
const GENERI={azione:'Azione',avventura:'Avventura',openworld:'Mondo aperto',rpg:'Gioco di ruolo',souls:'Souls (difficili)',platform:'Platform',horror:'Horror',sparatutto:'Sparatutto',corse:'Corse',indie:'Indie',puzzle:'Rompicapo',storia:'Storia interattiva',coop:'In due',roguelike:'Roguelike'};
// il catalogo dei giochi è in js/catalogo.js

const LSG='platini-sugg-v1';
const SG_DEF={maxD:6,maxH:60,gen:[],noOnline:true,noMiss:false,ps5:false,mood:'bilanciato'};
let sgPrefs=null;try{sgPrefs=JSON.parse(localStorage.getItem(LSG)||'null')}catch(e){}
let sgOut=null,sgMore=false;
let wsort='prio';
const wishAsk={};

/* ---------- catalogo di PlayStation Plus ----------
   Lista ufficiale, riletta ogni giorno dal server; se non risponde si usa la copia salvata nel sito. */
const PLT={'':'Tutti',e:'Extra',p:'Premium',m:'Del mese'};
const PLG={ACTION:'Azione',ADVENTURE:'Avventura',ROLE_PLAYING_GAMES:'Gioco di ruolo',SHOOTER:'Sparatutto',HORROR:'Horror',RACING:'Corse',SPORTS:'Sport',FIGHTING:'Picchiaduro',PUZZLE:'Rompicapo',STRATEGY:'Strategia',SIMULATION:'Simulazione',FAMILY:'Per famiglie',PARTY:'Per feste',ARCADE:'Arcade',CASUAL:'Rilassante','MUSIC/RHYTHM':'Musica'};
// "Director's Cut", "Deluxe Edition"…: è lo stesso gioco, il nome corto lo trova lo stesso
const PLED=/( (director s cut|(standard|digital|deluxe|complete|definitive|gold|ultimate|premium|enhanced|special|legendary|goty|game of the year|cross gen)( (deluxe|edition|bundle))*))+$/;
let plus=null,plusP=null,plusErr=false,plOn=false,plQ='',plT='',plG='',plN=30;
function loadPlus(){
  if(plusP)return plusP;plusErr=false;
  const get=u=>fetch(u).then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>{if(!d||!Array.isArray(d.games)||!d.games.length)throw 0;return d});
  plusP=get('/api/titles?action=plus').catch(()=>get('/plus.json')).then(d=>{plus={at:d.at,L:d.games.map(([n,t,d,g,i])=>({n,t,d,g,i,f:fold(n)}))};plus.by=new Map(plus.L.map(x=>[x.f,x]));for(const x of plus.L){const k=x.f.replace(PLED,'').trim();if(k&&!plus.by.has(k))plus.by.set(k,x)}}).catch(()=>{plusP=null;plusErr=true}).then(()=>{if(view==='giochi'&&filt==='desideri')renderList()});
  return plusP;
}
const plusOf=n=>plus&&plus.by.get(fold(n))||null;
const plTag=x=>[x.t.includes('e')?'Extra':x.t.includes('p')?'Premium':'',x.t.includes('m')?'Gioco del mese':''].filter(Boolean).map(t=>`<em class="plt">${t}</em>`).join('');
const plusLine=x=>x.t.includes('m')?'È uno dei giochi del mese di PlayStation Plus.':`È nel catalogo di PlayStation Plus ${x.t.includes('e')?'Extra e Premium':'Premium'}.`;
function plBack(){plOn=false;renderList();window.scrollTo(0,0)}
function plRows(){
  const w=fold(plQ).split(' ').filter(Boolean),mine=new Map(list().map(g=>[fold(g.title),g]));
  const R=plus.L.filter(x=>(!plT||x.t.includes(plT))&&(!plG||x.g.includes(plG))&&w.every(k=>x.f.includes(k)));
  return `<p class="hint" style="margin:10px 0">${R.length} ${R.length===1?'gioco':'giochi'}</p>${R.length?`<div class="pll">${R.slice(0,plN).map(x=>{const g=mine.get(x.f);
    return `<div class="plr"><button class="plb" data-a="ginfo" data-v="${esc(x.n)}">${img(x.i)?`<img src="${img(x.i)}?w=180" alt="" loading="lazy" width="60" height="60">`:'<i class="gi"></i>'}<span><b>${esc(x.n)}</b><span class="wtags">${plTag(x)}${x.d?`<em>${[...x.d].map(d=>'PS'+d).join(' · ')}</em>`:''}</span></span></button>${g?`<span class="plin">${g.status==='plat'?'Platinato':g.status==='desideri'?'Nei desideri':'Ce l\'hai'}</span>`:`<button class="plad" data-a="pladd" data-v="${esc(x.n)}" aria-label="Aggiungi ${esc(x.n)} ai desideri">+</button>`}</div>`}).join('')}</div>`:'<p class="hint">Nessun gioco trovato. Prova con un altro nome o togli i filtri.</p>'}
  ${R.length>plN?`<button class="btn ghost" data-a="plmore" style="width:100%;margin-top:12px">Mostra altri</button>`:''}`;
}
function plusView(){
  const h=`<button class="back" data-a="plback">‹ Desideri</button><h2>Giochi di PlayStation Plus</h2>`;
  if(!plus){if(!plusErr)loadPlus();return h+(plusErr?'<div class="box"><p class="hint">Non riesco a caricare la lista.</p><button class="btn ghost" data-a="plretry">Riprova</button></div>':'<p class="hint">Carico la lista…</p>')}
  const G=Object.entries(PLG).filter(([k])=>plus.L.some(x=>x.g.includes(k)));
  return h+`<p class="hint">Catalogo ufficiale del ${esc(plus.at.split('-').reverse().join('/'))}. Con Premium hai anche tutti i giochi Extra.</p>
  <input id="plq" type="search" placeholder="Cerca un gioco del Plus" aria-label="Cerca un gioco del Plus" value="${esc(plQ)}" autocomplete="off">
  <div class="seg" style="margin:10px 0">${Object.entries(PLT).map(([k,l])=>`<button data-a="plt" data-v="${k}" aria-pressed="${plT===k}">${l}</button>`).join('')}</div>
  <select id="plg" aria-label="Genere"><option value="">Tutti i generi</option>${G.map(([k,l])=>`<option value="${k}"${plG===k?' selected':''}>${l}</option>`).join('')}</select>
  <div id="plres">${plRows()}</div>`;
}
function plTap(a,v){
  if(a==='plopen'){plOn=true;plN=30;renderList();window.scrollTo(0,0)}
  else if(a==='plback')plBack();
  else if(a==='plretry'){plusErr=false;renderList()}
  else if(a==='plt'){plT=v;plN=30;renderList()}
  else if(a==='plmore'){plN+=60;$('#plres').morph=plRows()}
  else if(a==='pladd'){const x=plusOf(v);if(x&&addWish(x.n,catFind(x.n),x.i&&x.i+'?w=240')){renderHead();$('#plres').morph=plRows()}}
}
document.addEventListener('input',e=>{if(e.target.id==='plq'){plQ=e.target.value;plN=30;$('#plres').morph=plRows()}});
document.addEventListener('change',e=>{if(e.target.id==='plg'){plG=e.target.value;plN=30;$('#plres').morph=plRows()}});

/* generi preferiti: quelli dei giochi che hai platinato o stai giocando */
function myGenres(){
  const c={},by=Object.fromEntries(CAT.map(x=>[fold(x.n),x]));
  for(const g of owned()){const x=by[fold(g.title)];if(!x)continue;const w=g.status==='plat'?2:1;x.g.forEach(k=>c[k]=(c[k]||0)+w)}
  return c;
}
function suggestGames(P){
  const have=new Set(list().map(g=>fold(g.title))),gc=myGenres(),gmax=Math.max(1,...Object.values(gc)),byFold=Object.fromEntries(owned().filter(g=>g.status==='plat').map(g=>[fold(g.title),g.title]));
  const res=[];
  for(const x of CAT){
    if(have.has(fold(x.n)))continue;
    if(x.d>P.maxD||(P.maxH&&x.h>P.maxH))continue;
    if(P.noOnline&&x.o)continue;
    if(P.noMiss&&x.m)continue;
    if(P.ps5&&x.p!=='ps5')continue;
    if(P.plus&&!plusOf(x.n))continue;
    if(P.gen.length&&!x.g.some(k=>P.gen.includes(k)))continue;
    let sc=0;
    sc+=x.g.filter(k=>P.gen.includes(k)).length*3;
    sc+=x.g.reduce((a,k)=>a+(gc[k]||0)/gmax,0)*2;
    if(P.mood==='veloce')sc+=(10-x.d)*0.8+Math.max(0,40-x.h)/8;
    else if(P.mood==='lungo')sc+=Math.min(x.h,150)/20;
    else if(P.mood==='sfida')sc+=x.d*1.2;
    else sc+=(10-Math.abs(x.d-4))*0.4;
    // perché te lo consiglio
    const why=[];
    const sim=x.g.find(k=>gc[k]);
    if(sim){const ex=CAT.find(y=>byFold[fold(y.n)]&&y.g.includes(sim));why.push(ex?`Simile a ${byFold[fold(ex.n)]}, che hai platinato`:`Ti piacciono i giochi ${GENERI[sim].toLowerCase()}`)}
    if(x.d<=3)why.push('Platino alla portata');else if(x.d>=7)why.push('Una vera sfida');
    if(x.h<=15)why.push('Si finisce in poco tempo');
    if(!x.o)why.push('Niente trofei online');
    if(!x.m)why.push('Nessun trofeo mancabile');
    res.push({...x,sc,why:why.slice(0,3)});
  }
  res.sort((a,b)=>b.sc-a.sc);
  return res.slice(0,12);
}
function addWish(title,extra,icon){
  if(list().some(g=>fold(g.title)===fold(title)))return false;
  const n=norm({title,status:'desideri',diff:extra&&extra.d||0,diffSrc:extra?'cat':'',hours:extra&&extra.h||0,hoursSrc:extra?'cat':'',prio:2,icon:icon||''},'m:'+nid());
  upd(n);return true;
}

/* ---------- la sezione ---------- */
function gamesSeg(){
  const n=list().filter(g=>g.status==='desideri').length;
  return `<div class="seg gseg"><button aria-pressed="${filt!=='desideri'}" data-a="gseg" data-v="giochi">I miei giochi</button><button aria-pressed="${filt==='desideri'}" data-a="gseg" data-v="desideri">Desideri${n?` <small>${n}</small>`:''}</button></div>`;
}
function wishView(){
  if(plOn)return plusView();
  const W=list().filter(g=>g.status==='desideri');
  wishFetch(W);
  const so={prio:(a,b)=>a.prio-b.prio||(a.diff||11)-(b.diff||11),facili:(a,b)=>(a.diff||11)-(b.diff||11),brevi:(a,b)=>(a.hours||999)-(b.hours||999),recenti:(a,b)=>b.created-a.created}[wsort];
  W.sort(so);
  const tot=W.reduce((a,g)=>a+(+g.hours||0),0);
  const P=sgPrefs||SG_DEF;
  return `<div class="whero"><div><b>Lista desideri</b><span>${W.length?`${W.length} ${W.length===1?'gioco':'giochi'} · circa ${tot.toLocaleString('it-IT')} ore di platini`:'I giochi che vuoi platinare in futuro'}</span></div></div>
  <div class="wopts"><button class="wopt" data-a="newwish"><i>${ic('edit')}</i><b>Aggiungi un gioco</b><small>Scrivi il nome di un gioco</small></button><button class="wopt hot" data-a="sgopen"><i>${ic('spark')}</i><b>Suggeriscimi dei giochi</b><small>In base a come ti piace platinare</small></button></div>
  <button class="wopt plo" data-a="plopen"><i>${ic('game')}</i><span><b>Giochi di PlayStation Plus</b><small>Tutto il catalogo Extra e Premium</small></span></button>
  ${sgOut?sugView(P):''}
  ${W.length?`<div class="wtools"><h3 class="sec">I tuoi desideri</h3><label class="srt">Ordina<select id="wsort"><option value="prio"${wsort==='prio'?' selected':''}>Priorità</option><option value="facili"${wsort==='facili'?' selected':''}>Più facili</option><option value="brevi"${wsort==='brevi'?' selected':''}>Più brevi</option><option value="recenti"${wsort==='recenti'?' selected':''}>Aggiunti di recente</option></select></label></div>
  <div class="wl">${W.map(wishCard).join('')}</div>`:`<p class="hint" style="text-align:center;margin-top:16px">Ancora nessun desiderio. Scegli una delle strade qui sopra.</p>`}`;
}
function wishCard(g){
  const G=g.guide&&g.guide.wish?g.guide:null,loading=!G&&wishBusy.has(g.id);
  return `<div class="wc"><button class="wct" data-a="ginfo" data-v="${esc(g.title)}">${img(g.icon)?`<img src="${img(g.icon)}" alt="" loading="lazy">`:`<i class="gi">${ic('star')}</i>`}<span><b>${esc(g.title)}</b>
  <span class="wtags">${g.diff?`<em class="d${g.diff>=7?'h':g.diff<=3?'e':''}">Difficoltà ${dTxt(g.diff)}/10</em>`:''}${g.hours?`<em>~${g.hours} h</em>`:''}<em>Priorità ${['','alta','media','bassa'][g.prio]||'media'}</em></span>
  <small>${loading?'Cerco la guida…':G?(G.found?'Dati dalla guida':'Nessuna guida trovata: uso le stime del catalogo'):''}</small></span></button>
  <div class="row">${G&&G.url?`<a class="btn ghost sm" href="${esc(G.url)}" target="_blank" rel="noopener">Guida</a>`:''}<button class="btn sm" data-a="wstart" data-id="${esc(g.id)}">Ce l'ho, inizio</button><button class="btn ghost sm" data-a="wdel" data-id="${esc(g.id)}">${wishAsk[g.id]?'Tocca per togliere':'Togli'}</button></div></div>`;
}
function sugView(P){
  const R=sgOut;
  const fr=(soc.feed||[]).filter(i=>i.type==='plat'&&!list().some(g=>fold(g.title)===fold(i.name)));
  const frU=[...new Map(fr.map(i=>[fold(i.name),i])).values()].slice(0,6);
  return `<div class="box sugbox"><div class="sgh"><h3>Suggeriti per te</h3><button class="btn ghost sm" data-a="sgopen">Cambia criteri</button></div>
  <p class="hint">${[P.mood==='veloce'?'facili e veloci':P.mood==='lungo'?'lunghi da gustare':P.mood==='sfida'?'per chi ama le sfide':'bilanciati',`difficoltà fino a ${P.maxD}/10`,P.maxH?`fino a ${P.maxH} ore`:'',P.gen.length?P.gen.map(k=>GENERI[k]).join(', '):'',P.noOnline?'niente online':'',P.noMiss?'niente mancabili':'',P.ps5?'solo PS5':'',P.plus?'solo giochi del Plus':''].filter(Boolean).join(' · ')}</p>
  ${R.length?`<div class="sgl">${R.slice(0,sgMore?12:5).map(x=>`<div class="sg"><button class="sgt" data-a="ginfo" data-v="${esc(x.n)}"><b>${esc(x.n)} <span class="more">ⓘ</span></b><span class="wtags"><em class="d${x.d>=7?'h':x.d<=3?'e':''}">${x.d}/10</em><em>~${x.h} h</em><em>${x.p.toUpperCase()}</em></span></button>${x.t?`<p class="sgd">${esc(x.t)}</p>`:''}
    <small>${x.g.map(k=>GENERI[k]).join(' · ')}</small>${x.why.length?`<ul>${x.why.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:''}
    <div class="row"><button class="btn ghost sm" data-a="ginfo" data-v="${esc(x.n)}">Più info</button><button class="btn sm${x.added?' ghost':''}" data-a="sgadd" data-v="${esc(x.n)}"${x.added?' disabled':''}>${x.added?'Aggiunto':'Aggiungi'}</button></div></div>`).join('')}</div>${R.length>5?`<button class="btn ghost sm" data-a="sgmore" style="width:100%;margin-top:10px">${sgMore?'Mostra meno':`Mostra altri ${R.length-5}`}</button>`:''}`
  :'<p class="hint">Nessun gioco con questi criteri. Prova ad alzare la difficoltà o le ore, o a scegliere più generi.</p>'}
  ${frU.length?`<h3 class="sec" style="margin-top:14px">Platinati dai tuoi amici</h3><div class="chips" style="flex-wrap:wrap">${frU.map(i=>`<button class="chip" data-a="sgaddf" data-v="${esc(i.name)}">${esc(i.name)} <small>· ${esc(i.onlineId)}</small></button>`).join('')}</div>`:''}
  <p class="hint" style="margin-top:10px">Difficoltà e ore sono stime indicative: quando aggiungi un gioco controllo i dati sulla guida PowerPyx.</p></div>`;
}
function openSugg(){
  const P=sgPrefs||SG_DEF;
  $('#miscBody').innerHTML=`<i class="grab"></i><h2>Che platino cerchi?</h2>
  <form id="fsg" style="display:grid;gap:14px">
  <h3>1. Che tipo di platino?</h3><div class="opt">${[['veloce','Facile e veloce','Per aumentare il conteggio'],['bilanciato','Bilanciato','Né troppo facile né troppo lungo'],['lungo','Lungo da gustare','Un gioco in cui perdersi'],['sfida','Una vera sfida','Per i platini di cui vantarsi']].map(([v,t,d])=>`<label><input type="radio" name="mood" value="${v}"${P.mood===v?' checked':''}><span>${t}<small>${d}</small></span></label>`).join('')}</div>
  <h3>2. Difficoltà massima: <span id="sgdv">${P.maxD}</span>/10</h3><input type="range" id="sgd" min="1" max="10" value="${P.maxD}" aria-label="Difficoltà massima">
  <h3>3. Tempo massimo</h3><select id="sgh">${[[15,'Fino a 15 ore'],[30,'Fino a 30 ore'],[60,'Fino a 60 ore'],[100,'Fino a 100 ore'],[0,'Nessun limite']].map(([v,t])=>`<option value="${v}"${+P.maxH===v?' selected':''}>${t}</option>`).join('')}</select>
  <h3>4. Generi che ti piacciono <small class="hint">(nessuno = tutti)</small></h3><div class="gch">${Object.entries(GENERI).map(([k,v])=>`<label><input type="checkbox" name="gen" value="${k}"${P.gen.includes(k)?' checked':''}><span>${v}</span></label>`).join('')}</div>
  <h3>5. Altro</h3><div class="opt">
  <label><input type="checkbox" id="sgo"${P.noOnline?' checked':''}><span>Niente trofei online<small>I server possono chiudere</small></span></label>
  <label><input type="checkbox" id="sgm"${P.noMiss?' checked':''}><span>Niente trofei mancabili<small>Gioca tranquillo, senza guida</small></span></label>
  <label><input type="checkbox" id="sgp"${P.ps5?' checked':''}><span>Solo giochi PS5</span></label>
  <label><input type="checkbox" id="sgpl"${P.plus?' checked':''}><span>Solo giochi del PlayStation Plus<small>Extra e Premium</small></span></label></div>
  <div class="row"><button type="button" class="btn ghost" data-a="mclose">Annulla</button><button class="btn gold">Trova giochi</button></div></form>`;
  $('#miscSheet').hidden=false;
}

/* ---------- scheda informazioni di un gioco ---------- */
const ginfoCache={};
function catFind(name){const f=fold(name);return CAT.find(x=>fold(x.n)===f)||null}
function openGameInfo(name){
  const x=catFind(name),mine=list().find(g=>fold(g.title)===fold(name));
  const fr=[...new Map((soc.feed||[]).filter(i=>i.type==='plat'&&fold(i.name)===fold(name)).map(i=>[i.who,i])).values()];
  const q=encodeURIComponent(name);
  $('#miscBody').innerHTML=`<i class="grab"></i><div class="gih">${mine&&img(mine.icon)?`<img src="${img(mine.icon)}" alt="">`:''}<div><h2>${esc(name)}</h2>${x?`<span class="wtags">${x.g.map(k=>`<em>${GENERI[k]}</em>`).join('')}<em>${x.p.toUpperCase()}</em></span>`:''}</div></div>
  ${x&&x.t?`<p class="gidesc">${esc(x.t)}</p>`:''}
  ${x?`<div class="gik"><div><b>${x.d}/10</b><span>difficoltà</span></div><div><b>~${x.h} h</b><span>per il platino</span></div><div><b>${x.o?'Sì':'No'}</b><span>trofei online</span></div><div><b>${x.m?'Sì':'No'}</b><span>mancabili</span></div></div><p class="hint">Stime indicative. Qui sotto i dati della guida.</p>`:''}
  <p class="giplus" id="giplus">${plusOf(name)?plusLine(plusOf(name)):''}</p>
  <div class="box gipx" id="gipx"><h3>Dalla guida</h3><p class="hint">Cerco la guida…</p></div>
  ${fr.length?`<div class="box"><h3>L'hanno platinato i tuoi amici</h3>${fr.map(i=>`<button class="fi" data-a="user" data-v="${esc(i.who)}"><span><b>${esc(i.onlineId)}</b> · ${ago(i.at)}</span></button>`).join('')}</div>`:''}
  ${pricesBox(name,null,'manual')}
  <div class="gilinks"><a class="btn ghost sm" href="https://www.youtube.com/results?search_query=${q}+trailer+ita" target="_blank" rel="noopener">${ic('play')}Trailer</a><a class="btn ghost sm" href="https://www.youtube.com/results?search_query=${q}+guida+platino" target="_blank" rel="noopener">${ic('play')}Video guida platino</a><a class="btn ghost sm" href="https://store.playstation.com/it-it/search/${q}" target="_blank" rel="noopener">${ic('cart')}PlayStation Store</a></div>
  <div class="row" style="margin-top:12px">${mine?(mine.status==='desideri'?`<button class="btn ghost" data-a="open" data-id="${esc(mine.id)}">Priorità e note</button><button class="btn" data-a="wstart" data-id="${esc(mine.id)}">Ce l'ho, inizio</button>`:`<button class="btn" data-a="open" data-id="${esc(mine.id)}">Apri il gioco</button>`):`<button class="btn ghost" data-a="mclose">Chiudi</button><button class="btn" data-a="ginfoadd" data-v="${esc(name)}">Aggiungi ai desideri</button>`}</div>`;
  $('#miscSheet').hidden=false;
  if(!plus)loadPlus().then(()=>{const el=$('#giplus'),p=plusOf(name);if(el&&p)el.textContent=plusLine(p)});
  ginfoGuide(name);
}
async function ginfoGuide(name){
  let r=ginfoCache[fold(name)];
  if(!r){try{r=await api('/api/guide?name='+encodeURIComponent(name));ginfoCache[fold(name)]=r}catch(e){r={found:false,err:e.message}}}
  const el=$('#gipx');if(!el)return;
  if(!r.found){el.innerHTML=`<h3>Dalla guida</h3><p class="hint">${r.err?esc(r.err):'Non ho trovato una guida PowerPyx per questo gioco.'}</p>`;return}
  const rows=[['Difficoltà',r.difficulty!=null?r.difficulty+'/10':null],['Tempo per il platino',r.hours],['Trofei offline',r.offline],['Trofei online',r.online],['Partite minime',r.playthroughs],['Trofei mancabili',r.missable],['Trofei buggati',r.glitched],['La difficoltà conta?',r.diffTrophies],['I trucchi bloccano i trofei?',r.cheats]].filter(x=>x[1]);
  el.innerHTML=`<h3>Dalla guida</h3><dl class="gidl">${rows.map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl><p class="hint">Presi dalla guida.</p><a class="btn ghost sm" href="${esc(r.url)}" target="_blank" rel="noopener">Apri la guida completa</a>`;
}
