// Phantom Trophy: notifiche, app installabile, tema, profilo e accesso
/* ---------- notifiche push ---------- */
const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const pushOk=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
let pushState={on:false,prefs:null,devices:0};
function b64u(s){const p='='.repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0))}
async function pushInfo(){
  if(!auth)return;
  try{const r=await api('/api/push?action=prefs');pushState.prefs=r.prefs;pushState.devices=r.devices}catch(e){}
  try{if(pushOk()){const reg=await navigator.serviceWorker.getRegistration();const s=reg&&await reg.pushManager.getSubscription();pushState.on=!!s&&Notification.permission==='granted'}}catch(e){}
  if(view==='profilo')renderProf();
}
async function enablePush(){
  if(!pushOk()){alert(isIOS&&!standalone()?'Su iPhone le notifiche funzionano solo dall\'app sulla schermata Home. Segui i passi qui sotto.':'Questo browser non supporta le notifiche.');return}
  try{
    const perm=await Notification.requestPermission();
    if(perm!=='granted'){alert('Notifiche non permesse. Puoi attivarle dalle impostazioni del telefono, alla voce di Phantom Trophy.');return}
    const reg=await navigator.serviceWorker.ready;
    const {publicKey}=await api('/api/push?action=key');
    let s=await reg.pushManager.getSubscription();
    if(!s)s=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(publicKey)});
    await api('/api/push?action=subscribe',{body:{sub:s.toJSON()}});
    pushState.on=true;await pushInfo();
  }catch(e){alert('Non sono riuscito ad attivare le notifiche: '+e.message)}
}
// spegne le notifiche su questo dispositivo, anche se il server non risponde
async function dropPush(){
  try{
    if(!pushOk())return;
    const reg=await navigator.serviceWorker.getRegistration(),s=reg&&await reg.pushManager.getSubscription();
    if(s)await Promise.allSettled([api('/api/push?action=unsubscribe',{body:{endpoint:s.endpoint}}),s.unsubscribe()]);
  }catch(e){}
}
async function disablePush(){await dropPush();pushState.on=false;renderProf()}
const NCATS={sfide:'Sfide: nuove sfide, sorpassi, vincitori, scadenze',commenti:'Messaggi nelle discussioni delle sfide',amici:'Amici: richieste e nuovi platini',chat:'Chat privata',forum:'Risposte ai tuoi post nel forum'};
function notifBox(){
  if(!auth)return '';
  const P=pushState.prefs;
  const how=isIOS&&!standalone()?`<div class="tip"><b>Su iPhone:</b><ol class="steps"><li>Apri il sito in <b>Safari</b> ed entra con il tuo account: così l'app si apre già collegata</li><li>Tocca <b>Condividi</b> (il quadrato con la freccia)</li><li>Scegli <b>Aggiungi alla schermata Home</b></li><li>Apri Phantom Trophy dall'icona e torna qui per attivare le notifiche</li></ol></div>`:'';
  return `<div class="box"><h3>Notifiche</h3>
  ${how||(pushState.on?`<p class="hint">Attive su questo dispositivo.</p><div class="row"><button class="btn ghost sm" data-a="ptest">Manda una prova</button><button class="btn ghost sm" data-a="poff">Disattiva qui</button></div>`:`<p class="hint">Ricevi un avviso quando un amico ti supera, ti scrive o ti chiede l'amicizia.</p><button class="btn" data-a="pon">${ic('bell')}Attiva le notifiche</button>`)}
  ${P?`<div class="opt">${Object.entries(NCATS).map(([k,v])=>`<label><input type="checkbox" data-np="${k}"${P[k]?' checked':''}><span>${v}</span></label>`).join('')}</div>`:''}</div>`;
}

/* ---------- installa l'app ---------- */
let installEv=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEv=e;if(view==='profilo')renderProf()});
function installBox(){
  if(standalone())return '';
  if(installEv)return `<div class="box"><h3>Installa l'app</h3><p class="hint">Icona sulla schermata Home, a schermo intero e anche senza internet.</p><button class="btn" data-a="install">${ic('down')}Installa Phantom Trophy</button></div>`;
  if(isIOS)return `<div class="box"><h3>Installa l'app sull'iPhone</h3><p class="hint">Icona sulla Home, schermo intero, notifiche e funziona anche senza internet:</p><ol class="steps"><li>Apri il sito in <b>Safari</b> ed entra con il tuo account: così l'app si apre già collegata</li><li>Tocca <b>Condividi</b> (il quadrato con la freccia in su)</li><li>Scegli <b>Aggiungi alla schermata Home</b> e poi <b>Aggiungi</b></li></ol></div>`;
  return '';
}

/* ---------- tema chiaro / scuro ---------- */
const LTH='platini-theme',LCO='platini-colore';
// colore dell'app: quello salvato nell'account, altrimenti quello scelto su questo dispositivo
// i nomi interni (verde, blu) sono quelli già salvati negli account
const STILI={verde:'Xbox',blu:'Play',steam:'Steam',retro:'Retro'};
function appColor(){let c='';try{c=localStorage.getItem(LCO)}catch(e){}c=(auth&&auth.user.color)||c;return STILI[c]?c:'verde'}
// colori usati nei disegni: Steam e Retro partono dal blu e cambiano tinta
const K=(verde,blu)=>{const c=appColor();return c==='verde'?verde:c==='blu'?blu:tinta(blu,c==='steam'?202:264)};
function tinta(hex,h){
  const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255),M=Math.max(r,g,b),m=Math.min(r,g,b),l=(M+m)/2,s=M===m?0:(M-m)/(1-Math.abs(2*l-1)),a=s*Math.min(l,1-l);
  return '#'+[0,8,4].map(n=>{const k=(n+h/30)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0')}).join('')+hex.slice(7);
}
function setColor(c){
  try{localStorage.setItem(LCO,c)}catch(e){}
  if(auth){auth.user.color=c;saveAuth();api('/api/auth?action=color',{body:{color:c}}).catch(()=>setSync('Stile cambiato solo su questo dispositivo: non riesco a salvarlo online.',1))}
  applyTheme();
}
const colorPick=()=>`<div class="colp" role="group" aria-label="Stile dell'app">${Object.entries(STILI).map(([k,v])=>`<button type="button" data-a="color" data-v="${k}" aria-pressed="${appColor()===k}"><i></i>${v}</button>`).join('')}</div>`;
function theme(){let t='scuro';try{t=localStorage.getItem(LTH)||'scuro'}catch(e){}return t}
function applyTheme(){
  const t=theme(),light=t==='chiaro'||(t==='auto'&&window.matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.dataset.theme=light?'light':'';document.documentElement.dataset.color=appColor();
  if(auth&&auth.user.color)try{localStorage.setItem(LCO,auth.user.color)}catch(e){}
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=light?'#f2f6f4':'#050706';
}
window.matchMedia('(prefers-color-scheme: light)').addEventListener('change',applyTheme);
// animazione di apertura (il disegno è in index.html e app.css): si può spegnere o rivedere
const introOn=()=>{try{return localStorage.getItem('platini-intro')!=='no'}catch(e){return true}};
// dall'icona sulla Home l'app spesso non si ricarica: quando ci rientri dopo un po' l'animazione parte lo stesso
let introHid=0;
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){introHid=Date.now();return}
  if(standalone()&&introHid&&Date.now()-introHid>30000&&introOn()&&!matchMedia('(prefers-reduced-motion:reduce)').matches&&!document.documentElement.dataset.intro){document.documentElement.dataset.intro='1';introPlay()}
  introHid=0;
});
const introBox=()=>`<div class="box"><h3>Animazione di apertura</h3><p class="hint">Il fantasma esce dal logo ogni volta che apri l'app. Per saltarla basta un tocco.</p><div class="seg3">${[['si','Attiva'],['no','Spenta']].map(([k,l])=>`<button aria-pressed="${introOn()===(k==='si')}" data-a="introset" data-v="${k}">${l}</button>`).join('')}</div><button class="btn ghost sm" data-a="introplay" style="margin-top:10px">Rivedila</button></div>`;
function themeBox(){const t=theme();return `<div class="box"><h3>Stile</h3>${colorPick()}</div><div class="box"><h3>Tema</h3><div class="seg3">${[['scuro','Scuro'],['chiaro','Chiaro'],['auto','Automatico']].map(([k,v])=>`<button data-a="theme" data-v="${k}" aria-pressed="${t===k}">${v}</button>`).join('')}</div></div>`}

/* ---------- link dalle notifiche ---------- */
function openLink(u){
  let p;try{p=new URL(u,location.origin).searchParams}catch(e){return}
  const v=p.get('v'),id=p.get('id'),code=p.get('code');
  if(!v||!auth)return;
  if(v==='link'){const ok=p.get('ok'),err=p.get('err');view='profilo';setPg='collegati';render();if(err)alert(err);loadExtStatus().then(()=>{if(ok&&EXTP[ok]){setSync(EXTP[ok].n+' collegato! Carico i tuoi giochi…');syncExt(ok)}});return}
  if(v==='amici'){view='classifica';soc.seg='amici';soc.chat=null;soc.fr=null;render()}
  else if(v==='chat'&&id)openChat(id);
  else if(v==='forum'){if(id)openPost(id);else{view='classifica';soc.seg='forum';soc.fpost=null;render()}}
  else if(v==='user'&&id)openUser(id);
  else if((v==='group'||v==='thread')&&code){view='classifica';soc.seg='gruppi';soc.thread=null;render();loadGroup(code).then(()=>{if(v==='thread'&&id&&soc.group)openThread(id)})}
}
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('/sw.js').catch(()=>null);
  navigator.serviceWorker.addEventListener('message',e=>{if(e.data&&e.data.type==='open')openLink(e.data.url)});
}

/* ======================================================================
   MIGLIORIE: prossimo trofeo, lista desideri, coppe, trofei nuovi
   ====================================================================== */
let newSeen=null;
// i colori delle coppe (cgplatino, cgoro…) stanno una volta sola in index.html
function cup(t,cls){const id='cg'+(['platino','oro','argento'].includes(t)?t:'bronzo');
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-label="${TY[t]||''}" role="img"><path fill="url(#${id})" d="M30 18h40v7h12c0 15-7 24-17 26-3 7-7 10-10 12v10h10v8H35v-8h10V63c-3-2-7-5-10-12-10-2-17-11-17-26h12zm0 14h-5c1 8 3 12 7 14-1-4-2-9-2-14zm40 0c0 5-1 10-2 14 4-2 6-6 7-14z"/></svg>`}

/* suono breve quando segni un trofeo */
function ding(type){
  try{const A=new (window.AudioContext||window.webkitAudioContext)(),t=A.currentTime;
    const notes={platino:[784,1047,1319],oro:[784,1175],argento:[659,988],bronzo:[523,784]}[type]||[523,784];
    notes.forEach((f,i)=>{const o=A.createOscillator(),g=A.createGain();o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(0,t+i*.08);g.gain.linearRampToValueAtTime(.18,t+i*.08+.015);g.gain.exponentialRampToValueAtTime(.001,t+i*.08+.5);o.connect(g).connect(A.destination);o.start(t+i*.08);o.stop(t+i*.08+.55)});
  }catch(e){}
  if(navigator.vibrate)navigator.vibrate(30);
}

/* trofei presi dal PSN dall'ultima volta che hai aperto il gioco */
const SEENK=()=>'platini-seen-v1:'+(psn&&psn.accountId||'local');
const freshBy={};
function seenNew(g){
  if(!g.np||!g.trophies.length)return null;
  const f=freshBy[g.id];if(f&&Date.now()-f.at<15*60*1000&&f.n===g.trophies.filter(x=>x.done).length)return f.set;
  let m={};try{m=JSON.parse(localStorage.getItem(SEENK())||'{}')}catch(e){}
  const done=g.trophies.filter(x=>x.done).map(x=>x.id);
  const prev=m[g.id];
  m[g.id]=done;try{localStorage.setItem(SEENK(),JSON.stringify(m))}catch(e){}
  if(!prev)return null; // prima volta: niente "nuovo"
  const s=new Set(prev),n=new Set(done.filter(id=>!s.has(id)));
  freshBy[g.id]={at:Date.now(),n:done.length,set:n.size?n:null};
  return n.size?n:null;
}

/* ---------- profilo e accesso ---------- */
/* Il profilo mostra solo chi sei; tutto il resto sta in Impostazioni.
   setPg: '' = profilo, 'menu' = elenco, altrimenti la pagina aperta */
let setPg='';
const SETP={account:'Account',collegati:'Account collegati',stream:'Overlay per le dirette',aspetto:'Aspetto',notifiche:'Notifiche',installa:"Installa l'app",backup:'Backup',aiuto:'Aiuto e privacy',admin:'Admin'};
const setOk=k=>k==='admin'?!!(auth&&auth.user.admin):(auth||!['account','collegati','stream','notifiche'].includes(k))&&(k!=='installa'||!!installBox());
function setGo(p){const su=!p||(p==='menu'&&!!SETP[setPg]);setPg=p;xUnAsk=null;renderProf();play($('#vProf'),su?'a-back':'a-fwd');window.scrollTo(0,0)}
function linkedNames(){
  if(!auth)return [];
  const P=auth.user.psn,L=P?[`PlayStation${P.verified?'':' (da verificare)'}`]:[];
  for(const p of ['steam','xbox','ra'])if(linked(p))L.push(EXTP[p].n);
  return L;
}
function profHome(){
  if(!auth)return `<div class="box"><h3>Entra o registrati</h3><p class="hint">Bastano un nome utente e una password. PlayStation, Steam e Xbox li colleghi dopo.</p>
    <div class="row"><button class="btn" data-a="login" data-v="login">Entra</button><button class="btn ghost" data-a="login" data-v="register">Registrati</button></div></div>
    <button class="btn ghost" data-a="setpg" data-v="menu" style="width:100%">Impostazioni</button>`;
  if(!xst&&!xstErr)loadExtStatus();
  const u=auth.user,S=auth.stats,L=linkedNames(),n=v=>(+v||0).toLocaleString('it-IT');
  return `<div class="pf0"><button class="pic" data-a="pic" aria-label="${u.pic?'Cambia foto':'Scegli una foto'}">${avatar(u.avatar,'uav',u.onlineId)}</button><h2>${esc(u.onlineId)}${vmark(u.verified)}</h2>
    ${L.length?`<p class="pfl">${L.map(x=>`<span>${esc(x)}</span>`).join('')}</p>`:''}</div>
    ${S?`<div class="kp" style="margin:12px 0"><div><b>${n(S.plat)}</b><span>platini</span></div><div><b>${n(S.total)}</b><span>trofei</span></div><div><b>${n(S.points)}</b><span>punti</span></div></div>`:''}
    ${xst&&!L.length?`<div class="box"><h3>Collega un account</h3><p class="hint">Con PlayStation, Steam o Xbox i tuoi giochi e trofei arrivano da soli.</p><button class="btn" data-a="setpg" data-v="collegati">Collega</button></div>`:''}
    <button class="btn ghost" data-a="setpg" data-v="menu" style="width:100%;margin-top:6px">Impostazioni</button>`;
}
function setMenu(){
  const L=linkedNames(),sub={account:auth&&esc(auth.user.onlineId),collegati:L.length?L.length+(L.length===1?' collegato':' collegati'):'Nessuno',
    aspetto:STILI[appColor()]+', '+({scuro:'scuro',chiaro:'chiaro',auto:'automatico'}[theme()]||'scuro'),notifiche:pushState.on?'Attive':'Spente'};
  const keys=Object.keys(SETP).filter(setOk);
  if(auth&&auth.user.admin){loadAdm();sub.admin=adm&&adm.reports?(adm.reports.length?adm.reports.length+' da vedere':'Tutto a posto'):''}
  return `<button class="back" data-a="setpg" data-v="">‹ Profilo</button><h2>Impostazioni</h2>
  <div class="setl">${keys.map(k=>`<button data-a="setpg" data-v="${k}">${SETP[k]}${sub[k]?`<span>${sub[k]}</span><i aria-hidden="true">›</i>`:'<span></span><i aria-hidden="true">›</i>'}</button>`).join('')}${auth?'<button class="out" data-a="logout">Esci</button>':''}</div>`;
}
const SETV={
  account:()=>`<div class="box"><h3>Foto e nome</h3><div class="row"><button class="btn ghost sm" data-a="pic">${auth.user.pic?'Cambia foto':'Scegli una foto'}</button><button class="btn ghost sm" data-a="rename">Cambia nome</button></div>${auth.user.pic?'<button data-a="picdel" class="hint" style="padding:6px 0;text-decoration:underline">Togli la foto</button>':''}
    <p class="hint">Note, priorità e mancabili sono salvati online: li ritrovi su ogni dispositivo dove entri.</p></div>
    ${profBox()}${hoursBox()}<div class="box"><h3>Cancella account</h3><p class="hint">Cancella il tuo account e tutti i dati salvati sul sito. Non si può annullare.</p><button class="btn danger" data-a="delacc">Cancella account</button></div>`,
  collegati:()=>accountsBox(),
  stream:()=>ovBox(),
  aspetto:()=>themeBox()+introBox(),
  notifiche:()=>notifBox(),
  installa:()=>installBox(),
  backup:()=>`<div class="box"><p class="hint">Copia tutti i dati di questo profilo per conservarli, oppure incolla un backup per ripristinarlo (non cancella niente).</p>
    <button class="btn ghost" data-a="copybk">Copia backup</button><textarea id="bk" rows="4" placeholder="Incolla qui un backup" aria-label="Backup da ripristinare"></textarea>
    <button class="btn ghost" data-a="restore">Ripristina backup</button><p class="hint" id="bmsg"></p></div>`,
  admin:()=>admView(),
  aiuto:()=>`<div class="box"><h3>Trofei PlayStation non visibili?</h3><p class="hint">Sulla PS5 vai in Impostazioni › Utenti e account › Privacy e metti "Trofei" su "Chiunque", poi tocca Aggiorna.</p></div>
    <div class="box"><h3>Qualcuno si spaccia per te?</h3><button class="btn ghost" data-a="report">Segnala</button></div>
    <p class="hint" style="text-align:center;margin:10px 0 20px">Phantom Trophy · dati da PlayStation, Steam e Xbox · mancabili dalle guide PowerPyx · <a href="/privacy.html" target="_blank" rel="noopener">Privacy</a><br>Sito non ufficiale, non collegato a Sony, Valve o Microsoft.</p>`
};
function renderProf(){
  if(auth&&!pushState.asked){pushState.asked=true;pushInfo()}
  if(SETP[setPg]&&!setOk(setPg))setPg='menu';
  $('#top').dataset.p=setPg?'on':'';
  $('#vProf').morph=(SETP[setPg]?`<button class="back" data-a="setpg" data-v="menu">‹ Impostazioni</button><h2>${SETP[setPg]}</h2>${SETV[setPg]()}`:setPg?setMenu():profHome())+(auth?'<input type="file" id="pfile" accept="image/*" hidden>':'');
}
let login={mode:'login',msg:'',user:''};
async function finishLogin(r){
  auth={token:r.token,user:r.user,stats:r.stats};saveAuth();startSummary();applyTheme();
  const u=auth.user;
  switchProfile(psnFrom(u,psn&&u.psn&&psn.accountId===String(u.psn.id)?psn.last:0));xst=null;
  login={mode:'done',msg:''};drawLogin();soc.board=null;soc.groups=null;
  render();await pullCloud();adoptLocal();await loadExtStatus();syncTitles();
  if(pubGame)openPub();
}
/* Chi arriva da una pagina pubblica (/gioco/…) vede metà roadmap: dopo l'accesso si apre qui quella intera. */
let pubGame='';
function pubStart(){
  const s=new URLSearchParams(location.search).get('gioco')||'';if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)||s.length>120)return;
  history.replaceState(history.state,'','/');pubGame=s;
  if(auth)openPub();else openLogin('register');
}
async function openPub(){
  const k=pubGame.replace(/-/g,' ');pubGame='';
  if(!rmPrefs){rmPrefs={...RM_DEFAULT};try{localStorage.setItem(LR,JSON.stringify(rmPrefs))}catch(e){}}
  let g=list().find(g=>verKey(g.title)===k);
  if(!g){
    let n=k;try{n=(await api('/api/titles?action=catalog&name='+encodeURIComponent(k))).title||k}catch(e){}
    g=list().find(g=>verKey(g.title)===k); // nel frattempo può essere arrivato dal PSN
    if(!g){g=norm({title:n,status:'dafare',prio:2},'m:'+nid());upd(g)}
  }
  $('#loginSheet').hidden=true;open=g.id;go('det');tab='roadmap';renderDet();
  if(isMine(g))await syncCat(g);
}
function openLogin(mode){login={mode:mode||'login',msg:'',user:''};drawLogin();$('#loginSheet').hidden=false}
// mostra l'errore lasciando nel modulo quello che era già scritto
function loginErr(m){
  login.msg=m;const el=$('#lmsg'),go=$('#lgo');
  if(login.mode==='done'||!el||!go){drawLogin();return}
  el.style.color='var(--err)';el.textContent=m;go.disabled=false;el.scrollIntoView({block:'nearest'});
}
function drawLogin(){
  const L=login,b=$('#loginBody');
  if(L.mode==='done'){b.innerHTML=`<i class="grab"></i><h2>Fatto!</h2><p>Sei entrato come <b>${esc(auth.user.onlineId)}</b>. ${auth.user.verified||auth.user.psn?'I tuoi dati sono salvati online e sei in classifica.':'Ora collega PlayStation, Steam o Xbox: i tuoi giochi e trofei arrivano da soli.'}</p>${pubGame?'<p class="hint">Apro la roadmap…</p>':''}<button class="btn" data-a="lclose" data-v="${auth.user.verified||auth.user.psn?'':'profilo'}">${auth.user.verified||auth.user.psn?'Inizia':'Collega un account'}</button>`;return}
  const reg=L.mode==='register';
  b.innerHTML=`<i class="grab"></i>
  <div class="seg"><button type="button" aria-pressed="${!reg}" data-a="lmode" data-v="login">Entra</button><button type="button" aria-pressed="${reg}" data-a="lmode" data-v="register">Registrati</button></div>
  ${pubGame?`<p class="hint"><b>Registrati per vedere la roadmap intera.</b> È gratis: bastano un nome utente e una password.</p>`:''}
  <form id="flog" style="display:grid;gap:12px">
    <label>Nome utente<input id="lu" required maxlength="${reg?20:40}" value="${esc(L.user||'')}" placeholder="${reg?'Scegli quello che vuoi':'Il tuo nome utente'}" autocomplete="username" autocapitalize="off" spellcheck="false"></label>
    <label>Password<input id="lp" type="password" required minlength="${reg?8:1}" autocomplete="${reg?'new-password':'current-password'}" placeholder="${reg?'Almeno 8 caratteri':''}"></label>
    ${reg?`<label>Ripeti la password<input id="lp2" type="password" required minlength="8" autocomplete="new-password"></label>
    <div style="display:grid;gap:6px;font-weight:600;font-size:14px;color:var(--mut)">Stile dell'app (lo puoi cambiare quando vuoi)${colorPick()}</div>
    <label class="cb"><input type="checkbox" id="lage" required> <span>Ho almeno <b>14 anni</b></span></label>
    <label class="cb"><input type="checkbox" id="lpriv" required> <span>Ho letto l'<a href="/privacy.html" target="_blank" rel="noopener">informativa privacy</a></span></label>
    <p class="hint" style="color:var(--warnink);font-weight:600">Non usare la password di PlayStation, Steam o Xbox: inventane una nuova, solo per questo sito.</p>
    <div class="norec"><b>La password non si può recuperare</b><span>Se la dimentichi o la perdi, non c'è nessun modo per riaverla e perderai l'accesso all'account. Scrivila in un posto sicuro.</span></div>
    <label class="cb"><input type="checkbox" id="lnorec" required> <span>Ho capito: se perdo la password <b>non potrò recuperarla</b>.</span></label>`:`<p class="hint">È la password che hai scelto registrandoti qui, <b>non</b> quella di PlayStation, Steam o Xbox. Se ti eri registrato con il nome PSN, il tuo nome utente è quello.</p>`}
    <p class="hint" id="lmsg" role="status" style="color:${L.msg?'var(--err)':'inherit'}">${esc(L.msg)}</p>
    <div class="row"><button type="button" class="btn ghost" data-a="lclose">Annulla</button><button class="btn" id="lgo">${reg?'Registrati':'Entra'}</button></div>
  </form>`;
}
function openDelete(){
  $('#miscBody').innerHTML=`<i class="grab"></i><h2>Cancella account</h2><p>Verranno cancellati per sempre: il tuo account, note, mancabili, priorità, giochi aggiunti a mano, la posizione in classifica e la partecipazione ai gruppi.</p><p class="hint">Non si può annullare. I dati PSN restano su PlayStation: qui sparisce solo quello che hai salvato in questo sito.</p>
  <form id="fdel" style="display:grid;gap:12px"><label>Scrivi la tua password per confermare<input id="dp" type="password" required autocomplete="current-password"></label><p class="hint" id="dmsg"></p>
  <div class="row"><button type="button" class="btn ghost" data-a="mclose">Annulla</button><button class="btn danger" id="dgo">Cancella per sempre</button></div></form>`;
  $('#miscSheet').hidden=false;
}
function openRename(){
  $('#miscBody').innerHTML=`<i class="grab"></i><h2>Cambia nome utente</h2><form id="frn" style="display:grid;gap:12px"><label>Nuovo nome<input id="rnn" required minlength="3" maxlength="20" value="${esc(auth.user.onlineId)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
  <p class="hint">Da 3 a 20 caratteri. È il nome con cui entri e che vedono gli altri: la password resta la stessa. Puoi cambiarlo 3 volte al giorno.</p><p class="hint" id="rnm"></p>
  <div class="row"><button type="button" class="btn ghost" data-a="mclose">Annulla</button><button class="btn" id="rngo">Salva</button></div></form>`;
  $('#miscSheet').hidden=false;
}
/* la foto si rimpicciolisce qui, sul dispositivo: sul server arriva solo un quadrato di 256 pixel, senza i dati nascosti (posizione, fotocamera) */
async function squarePic(file){
  const url=URL.createObjectURL(file);
  try{
    const im=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('Questa immagine non si apre: prova con una foto JPG o PNG.'));i.src=url});
    const n=Math.min(im.naturalWidth,im.naturalHeight);if(!n)throw new Error('Questa immagine non si apre: prova con una foto JPG o PNG.');
    const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle='#0f1628';x.fillRect(0,0,256,256);x.imageSmoothingQuality='high';
    x.drawImage(im,(im.naturalWidth-n)/2,(im.naturalHeight-n)/2,n,n,0,0,256,256);
    return c.toDataURL('image/jpeg',.85);
  }finally{URL.revokeObjectURL(url)}
}
async function savePic(data){
  setSync(data?'Salvo la foto…':'Tolgo la foto…');
  try{const r=await api('/api/auth?action=avatar',{body:{data}});setUser(r.user);soc.board=null;soc.fboard=null;setSync(data?'Foto aggiornata.':'Foto tolta.');render()}
  catch(e){setSync('');alert(e.message)}
}
/* collega (o verifica) il PSN con un codice nella descrizione del profilo */
async function openVerify(name){
  const T=auth.user.psn?'Verifica PlayStation':'Collega PlayStation';
  if(!auth.user.psn&&!name){
    $('#miscBody').innerHTML=`<i class="grab"></i><h2>${T}</h2><form id="fpsn" style="display:grid;gap:12px"><label>Il tuo nome PSN (ID online)<input id="psnn" required minlength="3" maxlength="16" placeholder="Es. Jacopo_Gamer" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <p class="hint">Per dimostrare che il profilo è tuo ti darò un codice da mettere nella sua descrizione. La password di PlayStation non serve: non scriverla mai qui.</p><p class="hint" id="vmsg"></p>
    <div class="row"><button type="button" class="btn ghost" data-a="mclose">Annulla</button><button class="btn">Continua</button></div></form>`;
    $('#miscSheet').hidden=false;return;
  }
  try{
    const r=await api('/api/auth?action=vstart',{body:name?{user:name}:{}});
    if(r.verified){setUser(r.user);$('#miscSheet').hidden=true;renderProf();return}
    $('#miscBody').innerHTML=`<i class="grab"></i><h2>${T}</h2>
    <p class="hint">Questo è il codice per <b>${esc(r.name)}</b>:</p>
    <div class="codebig">${esc(r.code)}</div><button class="btn ghost" data-a="copy" data-v="${esc(r.code)}">Copia il codice</button>
    <ol class="steps"><li>Sulla <b>PS5</b>: nella Home seleziona la tua immagine del profilo in alto a destra › <b>Profilo</b> › <b>Modifica profilo</b>.</li><li>Apri <b>Informazioni</b> (la descrizione del profilo), scrivi il codice e conferma. Puoi lasciare anche il resto del testo.</li><li>Torna qui e tocca <b>Verifica</b>.</li></ol>
    <p class="hint" id="vmsg"></p>
    <div class="row"><button type="button" class="btn ghost" data-a="mclose">Più tardi</button><button class="btn" data-a="vcheck" id="vgo">Verifica</button></div>
    <p class="hint">Il codice vale 30 minuti. Dopo la verifica puoi toglierlo dal profilo.</p>`;
    $('#miscSheet').hidden=false;
  }catch(e){const m=$('#vmsg');if(name&&m){m.style.color='var(--err)';m.textContent=e.message;return}$('#miscBody').innerHTML=`<i class="grab"></i><h2>${T}</h2><p class="hint">${esc(e.message)}</p><button class="btn ghost" data-a="mclose">Chiudi</button>`;$('#miscSheet').hidden=false}
}
function openReport(){
  $('#miscBody').innerHTML=`<i class="grab"></i><h2>Segnala un profilo</h2><p class="hint">Qualcuno usa il tuo profilo PlayStation? Crea un account e collegalo con il codice: se non l'aveva verificato, passa a te. Per il resto segnalalo qui: chi gestisce il sito controllerà.</p>
  <form id="frep" style="display:grid;gap:12px"><label>Nome utente da segnalare<input id="ru" required autocomplete="off" autocapitalize="off" spellcheck="false"></label><label>Cosa succede e come possiamo ricontattarti (facoltativo)<textarea id="rm" rows="3" maxlength="500"></textarea></label><p class="hint" id="rmsg"></p>
  <div class="row"><button type="button" class="btn ghost" data-a="mclose">Annulla</button><button class="btn" id="rgo">Invia</button></div></form>`;
  $('#miscSheet').hidden=false;
}


/* ---------- suggerimenti nomi ---------- */
let cat=null,catP=null;
function loadCat(){
  if(catP)return catP;
  catP=fetch('/games.json').then(r=>{if(!r.ok)throw 0;return r.json()}).then(a=>{cat=a.map(n=>[n,fold(n)]);if(!$('#sheet').hidden&&$('#nt').value)suggest()}).catch(()=>{catP=null});
  return catP;
}
function chSuggest(){
  const el=$('#chsug'),inp=$('#chq');if(!el||!inp)return;
  const qq=fold(inp.value);
  if(qq.length<2){el.hidden=true;el.innerHTML='';inp.setAttribute('aria-expanded','false');return}
  const words=qq.split(' '),match=f=>words.every(w=>f.includes(w));
  const own=heads(list()).filter(g=>g.np&&match(fold(g.title))).sort((a,b)=>a.title.length-b.title.length).slice(0,5).map(g=>g.title);
  const seen=new Set(own.map(fold));
  let more=[];
  if(cat){for(const [n,f] of cat){if(seen.has(f)||!match(f))continue;more.push([f.startsWith(qq)?0:1,n.length,n])}more.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);more=more.slice(0,8-own.length).map(x=>x[2])}
  else loadCat().then(()=>chSuggest());
  if(!own.length&&!more.length){el.innerHTML='<p>Nessun gioco trovato: puoi lanciare la sfida con il nome scritto così.</p>';el.hidden=false;return}
  el.innerHTML=own.map(n=>`<button type="button" role="option" data-a="chpick" data-v="${esc(n)}">${esc(n)} <small class="hint">· nella tua lista</small></button>`).join('')+more.map(n=>`<button type="button" role="option" data-a="chpick" data-v="${esc(n)}">${esc(n)}</button>`).join('');
  el.hidden=false;inp.setAttribute('aria-expanded','true');
}
function hideSug(){const s=$('#sug');s.hidden=true;s.innerHTML='';$('#nt').setAttribute('aria-expanded','false')}
function suggest(){
  const qq=fold($('#nt').value),s=$('#sug');
  if(qq.length<2){hideSug();return}
  if(!cat){s.innerHTML='<p>Carico l\'elenco dei giochi…</p>';s.hidden=false;return}
  const words=qq.split(' '),res=[];
  for(const [n,f] of cat){if(!words.every(w=>f.includes(w)))continue;res.push([f===qq?0:f.startsWith(qq)?1:(' '+f).includes(' '+qq)?2:3,n.length,n])}
  res.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const top=res.slice(0,8);
  if(!top.length){s.innerHTML='<p>Nessun gioco trovato con questo nome: puoi crearlo lo stesso.</p>';s.hidden=false;return}
  s.innerHTML=top.map(([,,n])=>`<button type="button" role="option" data-a="pick" data-v="${esc(n)}">${esc(n)}</button>`).join('');
  s.hidden=false;$('#nt').setAttribute('aria-expanded','true');
}

