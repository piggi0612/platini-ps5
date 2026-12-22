// Platini PS5: sezione Lista desideri e suggerimenti di giochi da platinare
// Catalogo di giochi PS4/PS5 noti per i trofei. Le difficoltà (su 10) e le ore sono stime indicative
// prese dalle guide più diffuse: quando aggiungi un gioco, l'app controlla i valori sulla guida PowerPyx.
// d=difficoltà  h=ore per il platino  g=generi  o=trofei online  m=trofei mancabili  p=console
const GENERI={azione:'Azione',avventura:'Avventura',openworld:'Mondo aperto',rpg:'Gioco di ruolo',souls:'Souls (difficili)',platform:'Platform',horror:'Horror',sparatutto:'Sparatutto',corse:'Corse',indie:'Indie',puzzle:'Rompicapo',storia:'Storia interattiva',coop:'In due',roguelike:'Roguelike'};
const CAT=[
 ['ASTRO BOT',3,25,['platform'],0,0,'ps5'],["Astro's Playroom",2,7,['platform'],0,0,'ps5'],
 ["Marvel's Spider-Man 2",3,30,['azione','openworld'],0,0,'ps5'],["Marvel's Spider-Man Remastered",3,35,['azione','openworld'],0,0,'ps5'],["Marvel's Spider-Man: Miles Morales",3,17,['azione','openworld'],0,0,'ps5'],
 ['Ratchet & Clank: Rift Apart',3,20,['platform','azione'],0,0,'ps5'],['Ratchet & Clank',3,20,['platform','azione'],0,0,'ps4'],
 ['Sackboy: A Big Adventure',6,50,['platform','coop'],0,0,'ps5'],['It Takes Two',2,15,['coop','avventura','platform'],0,1,'ps5'],
 ['Stray',3,10,['avventura','indie'],0,1,'ps5'],['Ghost of Tsushima',3,60,['azione','openworld'],0,0,'ps5'],
 ['God of War',4,45,['azione','avventura'],0,0,'ps4'],['God of War Ragnarök',4,50,['azione','avventura'],0,0,'ps5'],
 ['Horizon Zero Dawn',4,60,['openworld','rpg','azione'],0,0,'ps4'],['Horizon Forbidden West',4,70,['openworld','rpg','azione'],0,0,'ps5'],
 ['The Last of Us Part I',5,40,['azione','horror','storia'],0,1,'ps5'],['The Last of Us Part II',5,60,['azione','horror','storia'],0,1,'ps4'],
 ["Uncharted 4: A Thief's End",5,40,['azione','avventura'],0,1,'ps4'],['Uncharted: The Lost Legacy',4,20,['azione','avventura'],0,0,'ps4'],
 ['Days Gone',4,60,['openworld','azione','horror'],0,0,'ps4'],['Returnal',7,40,['roguelike','sparatutto'],0,0,'ps5'],
 ["Demon's Souls",6,60,['souls','rpg'],0,1,'ps5'],['Elden Ring',6,100,['souls','rpg','openworld'],0,1,'ps5'],['Dark Souls III',6,70,['souls','rpg'],0,1,'ps4'],
 ['Bloodborne',6,60,['souls','rpg','horror'],0,1,'ps4'],['Sekiro: Shadows Die Twice',7,60,['souls','azione'],0,1,'ps4'],['Lies of P',6,60,['souls','rpg'],0,1,'ps5'],
 ['Black Myth: Wukong',6,80,['souls','azione'],0,1,'ps5'],['Stellar Blade',4,50,['azione'],0,0,'ps5'],['Rise of the Ronin',4,70,['azione','openworld'],0,0,'ps5'],
 ['Hollow Knight',8,70,['platform','indie','souls'],0,0,'ps4'],['Celeste',7,25,['platform','indie'],0,0,'ps4'],['Cuphead',8,25,['platform','indie','coop'],0,0,'ps4'],
 ['Hades',5,50,['roguelike','indie','azione'],0,0,'ps5'],['Dead Cells',9,150,['roguelike','indie','platform'],0,0,'ps4'],['Cult of the Lamb',3,30,['roguelike','indie'],0,0,'ps5'],
 ['Final Fantasy VII Remake Intergrade',6,100,['rpg'],0,1,'ps5'],['Final Fantasy VII Rebirth',7,130,['rpg','openworld'],0,1,'ps5'],['Final Fantasy XVI',4,80,['rpg','azione'],0,0,'ps5'],
 ['Persona 5 Royal',3,120,['rpg','storia'],0,1,'ps4'],['Yakuza: Like a Dragon',4,100,['rpg'],0,1,'ps5'],['Like a Dragon: Infinite Wealth',4,120,['rpg'],0,1,'ps5'],
 ['Resident Evil 2',6,25,['horror','azione'],0,0,'ps5'],['Resident Evil 3',6,20,['horror','azione'],0,0,'ps5'],['Resident Evil 4',6,50,['horror','azione'],0,0,'ps5'],
 ['Resident Evil Village',5,30,['horror','azione'],0,0,'ps5'],['Resident Evil 7 biohazard',5,25,['horror'],0,0,'ps4'],['Dead Space',5,30,['horror','sparatutto'],0,0,'ps5'],
 ['Alan Wake 2',3,30,['horror','storia'],0,1,'ps5'],['Silent Hill 2',4,40,['horror'],0,1,'ps5'],['Until Dawn',3,20,['horror','storia'],0,1,'ps4'],['The Quarry',3,20,['horror','storia'],0,1,'ps5'],
 ['Detroit: Become Human',2,25,['storia'],0,0,'ps4'],['Heavy Rain',2,15,['storia'],0,0,'ps4'],
 ['A Plague Tale: Innocence',3,15,['avventura','storia'],0,1,'ps5'],['A Plague Tale: Requiem',3,25,['avventura','storia'],0,1,'ps5'],['Kena: Bridge of Spirits',4,25,['avventura','azione'],0,0,'ps5'],
 ['Star Wars Jedi: Fallen Order',4,40,['azione','avventura'],0,0,'ps4'],['Star Wars Jedi: Survivor',4,50,['azione','avventura'],0,0,'ps5'],['Hogwarts Legacy',2,50,['openworld','rpg'],0,0,'ps5'],
 ["Assassin's Creed Valhalla",3,120,['openworld','rpg'],0,0,'ps5'],["Assassin's Creed Odyssey",3,100,['openworld','rpg'],0,0,'ps4'],["Assassin's Creed Mirage",2,30,['openworld','azione'],0,0,'ps5'],
 ['Red Dead Redemption 2',5,150,['openworld','azione','storia'],0,1,'ps4'],['Grand Theft Auto V',6,120,['openworld','azione'],1,0,'ps5'],['Cyberpunk 2077',3,80,['openworld','rpg'],0,1,'ps5'],
 ['The Witcher 3: Wild Hunt',5,120,['openworld','rpg'],0,1,'ps5'],['Batman: Arkham Knight',6,80,['azione','openworld'],0,0,'ps4'],["Marvel's Guardians of the Galaxy",3,40,['azione','avventura'],0,1,'ps5'],
 ['Crash Bandicoot N. Sane Trilogy',6,40,['platform'],0,0,'ps4'],["Crash Bandicoot 4: It's About Time",9,100,['platform'],0,0,'ps5'],['Spyro Reignited Trilogy',3,35,['platform'],0,0,'ps4'],
 ['Rayman Legends',6,45,['platform','coop'],0,0,'ps4'],['Prince of Persia: The Lost Crown',6,50,['platform','azione'],0,0,'ps5'],['Blasphemous',5,35,['platform','indie','souls'],0,1,'ps4'],
 ['Kingdom Hearts III',5,80,['rpg','azione'],0,0,'ps4'],['NieR:Automata',3,50,['rpg','azione'],0,0,'ps4'],['Dragon Quest XI S',4,120,['rpg'],0,0,'ps4'],['Tales of Arise',4,100,['rpg'],0,1,'ps5'],
 ['Monster Hunter: World',5,200,['rpg','azione','coop'],0,0,'ps4'],['Gran Turismo 7',5,120,['corse'],1,0,'ps5'],['Need for Speed Unbound',3,60,['corse','openworld'],1,0,'ps5'],
 ['Inside',3,6,['indie','puzzle','platform'],0,0,'ps4'],['Little Nightmares',3,8,['indie','horror','platform'],0,1,'ps4'],['Little Nightmares II',3,10,['indie','horror','platform'],0,1,'ps4'],
 ['Limbo',6,6,['indie','puzzle','platform'],0,0,'ps4'],['Unpacking',2,5,['indie','puzzle'],0,0,'ps5'],['Tetris Effect: Connected',3,15,['puzzle'],0,0,'ps5'],['Untitled Goose Game',3,8,['indie','puzzle'],0,0,'ps4'],
 ['Spiritfarer',3,35,['indie','avventura'],0,0,'ps4'],['Gris',2,5,['indie','platform'],0,1,'ps4'],['Journey',3,8,['indie','avventura'],0,0,'ps4'],
 ['What Remains of Edith Finch',1,3,['storia','indie'],0,1,'ps4'],['Firewatch',2,6,['storia','indie'],0,1,'ps4'],['Life is Strange',2,15,['storia'],0,1,'ps4'],['Life is Strange: True Colors',2,15,['storia'],0,1,'ps5'],
 ['Death Stranding',5,80,['avventura','openworld'],0,0,'ps5'],['Wolfenstein II: The New Colossus',6,40,['sparatutto'],0,1,'ps4'],['Far Cry 5',3,35,['sparatutto','openworld','coop'],0,0,'ps4'],
 ['Far Cry 6',3,50,['sparatutto','openworld'],0,0,'ps5'],['Borderlands 3',4,60,['sparatutto','rpg','coop'],0,0,'ps5'],['Sifu',7,30,['azione','indie'],0,0,'ps5'],['Ghostrunner',6,20,['azione','platform'],0,0,'ps5'],
 ['Mafia: Definitive Edition',4,25,['azione','storia'],0,1,'ps4'],['Sleeping Dogs: Definitive Edition',3,40,['azione','openworld'],0,0,'ps4'],['Shadow of the Colossus',4,25,['avventura','azione'],0,0,'ps4'],
 ['The Last Guardian',2,15,['avventura','puzzle'],0,0,'ps4'],['Gravity Rush 2',3,50,['azione','openworld'],0,0,'ps4'],['Bugsnax',2,20,['avventura','indie'],0,0,'ps5'],
 ['Dave the Diver',3,40,['indie','avventura'],0,0,'ps5'],['Stardew Valley',4,100,['indie','rpg'],0,0,'ps4'],['Terraria',5,150,['indie','coop'],0,0,'ps4'],
 ['LEGO Star Wars: The Skywalker Saga',2,70,['avventura','coop'],0,0,'ps5'],["LEGO Marvel Super Heroes 2",2,40,['avventura','coop'],0,0,'ps4'],
 ['Overcooked! 2',5,30,['coop','puzzle'],0,0,'ps4'],['Hidden Through Time',2,3,['puzzle','indie'],0,0,'ps4'],['My Name is Mayo',1,1,['indie'],0,0,'ps4'],
].map(([n,d,h,g,o,m,p])=>({n,d,h,g,o:!!o,m:!!m,p}));

const LSG='platini-sugg-v1';
const SG_DEF={maxD:6,maxH:60,gen:[],noOnline:true,noMiss:false,ps5:false,mood:'bilanciato'};
let sgPrefs=null;try{sgPrefs=JSON.parse(localStorage.getItem(LSG)||'null')}catch(e){}
let sgOut=null,sgMore=false;
let wsort='prio';
const wishAsk={};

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
function addWish(title,extra){
  if(list().some(g=>fold(g.title)===fold(title)))return false;
  const n=norm({title,status:'desideri',diff:extra&&extra.d||'',diffSet:false,hours:extra&&extra.h||'',prio:2},'m:'+nid());
  upd(n);return true;
}

/* ---------- la sezione ---------- */
function gamesSeg(){
  const n=list().filter(g=>g.status==='desideri').length;
  return `<div class="seg gseg"><button aria-pressed="${filt!=='desideri'}" data-a="gseg" data-v="giochi">🎮 I miei giochi</button><button aria-pressed="${filt==='desideri'}" data-a="gseg" data-v="desideri">⭐ Desideri${n?` <small>${n}</small>`:''}</button></div>`;
}
function wishView(){
  const W=list().filter(g=>g.status==='desideri');
  wishFetch(W);
  const so={prio:(a,b)=>a.prio-b.prio||(a.diff||11)-(b.diff||11),facili:(a,b)=>(a.diff||11)-(b.diff||11),brevi:(a,b)=>(a.hours||999)-(b.hours||999),recenti:(a,b)=>b.created-a.created}[wsort];
  W.sort(so);
  const tot=W.reduce((a,g)=>a+(+g.hours||0),0);
  const P=sgPrefs||SG_DEF;
  return `<div class="whero"><div><b>⭐ Lista desideri</b><span>${W.length?`${W.length} ${W.length===1?'gioco':'giochi'} · circa ${tot.toLocaleString('it-IT')} ore di platini`:'I giochi che vuoi platinare in futuro'}</span></div></div>
  <div class="wopts"><button class="wopt" data-a="newwish"><i>✍️</i><b>Aggiungi a mano</b><small>Scrivi il nome di un gioco</small></button><button class="wopt hot" data-a="sgopen"><i>✨</i><b>Suggeriscimi dei giochi</b><small>In base a come ti piace platinare</small></button></div>
  ${sgOut?sugView(P):''}
  ${W.length?`<div class="wtools"><h3 class="sec">I tuoi desideri</h3><label class="srt">Ordina<select id="wsort"><option value="prio"${wsort==='prio'?' selected':''}>Priorità</option><option value="facili"${wsort==='facili'?' selected':''}>Più facili</option><option value="brevi"${wsort==='brevi'?' selected':''}>Più brevi</option><option value="recenti"${wsort==='recenti'?' selected':''}>Aggiunti di recente</option></select></label></div>
  <div class="wl">${W.map(wishCard).join('')}</div>`:`<p class="hint" style="text-align:center;margin-top:16px">Ancora nessun desiderio. Scegli una delle due strade qui sopra.</p>`}`;
}
function wishCard(g){
  const G=g.guide&&g.guide.wish?g.guide:null,loading=!G&&wishBusy.has(g.id);
  return `<div class="wc"><button class="wct" data-a="open" data-id="${esc(g.id)}">${img(g.icon)?`<img src="${img(g.icon)}" alt="" loading="lazy">`:'<i class="gi">⭐</i>'}<span><b>${esc(g.title)}</b>
  <span class="wtags">${g.diff?`<em class="d${g.diff>=7?'h':g.diff<=3?'e':''}">Difficoltà ${g.diff}/10</em>`:''}${g.hours?`<em>⏱️ ~${g.hours} h</em>`:''}<em>Priorità ${['','alta','media','bassa'][g.prio]||'media'}</em></span>
  <small>${loading?'Cerco la guida…':G?(G.found?'Dati dalla guida PowerPyx':'Nessuna guida PowerPyx: inserisci tu difficoltà e ore'):''}</small></span></button>
  <div class="row">${G&&G.url?`<a class="btn ghost sm" href="${esc(G.url)}" target="_blank" rel="noopener">Guida</a>`:''}<button class="btn sm" data-a="wstart" data-id="${esc(g.id)}">🎮 Ce l'ho, inizio</button><button class="btn ghost sm" data-a="wdel" data-id="${esc(g.id)}">${wishAsk[g.id]?'Tocca per togliere':'Togli'}</button></div></div>`;
}
function sugView(P){
  const R=sgOut;
  const fr=(soc.feed||[]).filter(i=>i.type==='plat'&&!list().some(g=>fold(g.title)===fold(i.name)));
  const frU=[...new Map(fr.map(i=>[fold(i.name),i])).values()].slice(0,6);
  return `<div class="box sugbox"><div class="sgh"><h3>✨ Suggeriti per te</h3><button class="btn ghost sm" data-a="sgopen">Cambia criteri</button></div>
  <p class="hint">${[P.mood==='veloce'?'facili e veloci':P.mood==='lungo'?'lunghi da gustare':P.mood==='sfida'?'per chi ama le sfide':'bilanciati',`difficoltà fino a ${P.maxD}/10`,P.maxH?`fino a ${P.maxH} ore`:'',P.gen.length?P.gen.map(k=>GENERI[k]).join(', '):'',P.noOnline?'niente online':'',P.noMiss?'niente mancabili':'',P.ps5?'solo PS5':''].filter(Boolean).join(' · ')}</p>
  ${R.length?`<div class="sgl">${R.slice(0,sgMore?12:5).map(x=>`<div class="sg"><div class="sgt"><b>${esc(x.n)}</b><span class="wtags"><em class="d${x.d>=7?'h':x.d<=3?'e':''}">${x.d}/10</em><em>~${x.h} h</em><em>${x.p.toUpperCase()}</em></span></div>
    <small>${x.g.map(k=>GENERI[k]).join(' · ')}</small>${x.why.length?`<ul>${x.why.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:''}
    <button class="btn sm${x.added?' ghost':''}" data-a="sgadd" data-v="${esc(x.n)}"${x.added?' disabled':''}>${x.added?'✓ Aggiunto':'⭐ Aggiungi ai desideri'}</button></div>`).join('')}</div>${R.length>5?`<button class="btn ghost sm" data-a="sgmore" style="width:100%;margin-top:10px">${sgMore?'Mostra meno':`Mostra altri ${R.length-5}`}</button>`:''}`
  :'<p class="hint">Nessun gioco con questi criteri. Prova ad alzare la difficoltà o le ore, o a scegliere più generi.</p>'}
  ${frU.length?`<h3 class="sec" style="margin-top:14px">Platinati dai tuoi amici</h3><div class="chips" style="flex-wrap:wrap">${frU.map(i=>`<button class="chip" data-a="sgaddf" data-v="${esc(i.name)}">⭐ ${esc(i.name)} <small>· ${esc(i.onlineId)}</small></button>`).join('')}</div>`:''}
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
  <label><input type="checkbox" id="sgp"${P.ps5?' checked':''}><span>Solo giochi PS5</span></label></div>
  <div class="row"><button type="button" class="btn ghost" data-a="mclose">Annulla</button><button class="btn gold">Trova giochi</button></div></form>`;
  $('#miscSheet').hidden=false;
}
