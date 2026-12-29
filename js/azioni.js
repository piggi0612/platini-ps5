// Phantom Trophy: tocchi, moduli e avvio (va caricato per ultimo)
/* ---------- tasto Indietro del telefono ----------
   Ogni schermata o pannello aperto è un passo nella cronologia: Indietro chiude l'ultimo aperto, e solo dalla prima schermata si esce. */
function uBack(){uprof=null;view=prevView==='utente'?'classifica':prevView;render();window.scrollTo(0,userY)}
function dBack(){view=detFrom;delAsk=false;render();window.scrollTo(0,detY)}
function chBack(){soc.chat=null;soc.chatData=null;soc.fr=null;clearInterval(chPoll);renderClass();loadSummary()}
function fBack(){soc.fpost=null;soc.fpd=null;soc.forum=null;renderClass()}
function gBack(){soc.thread=null;soc.gcode=null;soc.group=null;soc.groups=null;renderClass()}
function thBack(){soc.thread=null;soc.th=null;clearInterval(thPoll);loadGroup(soc.gcode)}
const PANELS=['#cel','#miscSheet','#trSheet','#loginSheet','#sheet'];
const classLayers=()=>soc.seg==='amici'&&soc.chat?[chBack]:soc.seg==='forum'&&soc.fpost?[fBack]:soc.seg==='gruppi'&&soc.gcode?(soc.thread?[gBack,thBack]:[gBack]):[];
const viewLayers=v=>v==='giochi'?(plOn&&filt==='desideri'?[plBack]:[]):v==='det'?[...viewLayers(detFrom),dBack]:v==='utente'?[...viewLayers(prevView==='utente'?'classifica':prevView),uBack,...(uprof&&uprof.game?[ugBack]:[])]:[()=>go('giochi'),...(v==='classifica'?classLayers():v==='profilo'&&setPg?[()=>setGo(''),...(SETP[setPg]?[()=>setGo('menu')]:[])]:[])];
const layers=()=>[...viewLayers(view),...PANELS.filter(s=>!$(s).hidden).reverse().map(s=>()=>{$(s).hidden=true})];
const navDepth=()=>(history.state&&history.state.d)||0;
let navAt=navDepth(),navWait=0,navT=0;
function navSync(){
  if(navWait)return;
  const d=layers().length;
  while(navAt<d)history.pushState({d:++navAt},'');
  if(navAt>d){
    if(!navCan(navAt-d)){history.replaceState({d},'');navAt=d;return}
    history.go(d-navAt);navCheck(d,0);
  }
}
// con la cronologia piena il browser può aver scartato le nostre voci: in quel caso non si torna indietro, si uscirebbe dal sito
function navCan(n){
  const N=window.navigation;if(!N||!N.entries||!N.currentEntry)return true;
  const e=N.entries()[N.currentEntry.index-n];
  return !!e&&!!e.url&&new URL(e.url).pathname===location.pathname;
}
// tornare indietro richiede un attimo: finché non è successo non si chiede di nuovo, altrimenti si uscirebbe dal sito
function navCheck(to,n){
  navWait=setTimeout(()=>{
    if(navDepth()!==to&&n<20){navCheck(to,n+1);return}
    navWait=0;navAt=navDepth();navLater();
  },300);
}
// si aspetta che la schermata sia pronta, così passare da un pannello a un gioco conta come un passo solo
function navLater(){clearTimeout(navT);navT=setTimeout(navSync,0)}
window.addEventListener('popstate',e=>{
  navAt=navDepth();
  if(navWait){clearTimeout(navWait);navWait=0;navLater();return}
  for(let i=0;i<8;i++){const L=layers();if(L.length<=navAt)break;L[L.length-1]()}
  navLater();
});
function navStart(){
  try{history.scrollRestoration='manual'}catch(e){}
  if(!history.state)history.replaceState({d:0},'');
  const o=new MutationObserver(navLater);
  for(const s of [...PANELS,'#vGiochi','#vStat','#vDet','#vClass','#vProf','#vUser'])o.observe($(s),{attributes:true,attributeFilter:['hidden']});
  o.observe($('#vClass'),{childList:true,subtree:true}); // chat, post e gruppi cambiano dentro la stessa schermata
  document.addEventListener('click',navLater);
  navLater();
}
/* ---------- azioni ---------- */
let detFrom='giochi',detY=0; // da quale pagina si è aperto il gioco, e a che punto era
function go(v){if(v==='det'&&view!=='det'){detFrom=view==='utente'&&prevView==='det'?'giochi':view;detY=window.scrollY}view=v;if(v!=='det')setPg='';delAsk=false;render();window.scrollTo(0,0)}
function openSheet(){$('#fnew').reset();hideSug();$('#sheet').hidden=false;$('#nt').focus();loadCat()}
async function copyText(t,btn){try{await navigator.clipboard.writeText(t);if(btn){const o=btn.textContent;btn.textContent='Copiato ✓';setTimeout(()=>btn.textContent=o,1800)}}catch(e){prompt('Copia questo testo:',t)}}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-a]');if(!b)return;
  const a=b.dataset.a,v=b.dataset.v,g=games[open];
  if(a!=='delg'&&delAsk)delAsk=false;
  if(a!=='leave'&&soc.leaveAsk)soc.leaveAsk=false;
  if(a!=='rmredo'&&a!=='rmdel')rmAsk=null;
  if(a==='filt'){filt=v;renderList();play($('#cards'),'a-sw')}
  else if(a==='open'){$('#miscSheet').hidden=true;open=b.dataset.id;tab='trofei';tf='tutti';go('det')}
  else if(a==='ver'){if(games[b.dataset.id]){open=b.dataset.id;delAsk=false;renderDet()}}
  else if(a==='back')dBack();
  else if(a==='nav'){go(v);if(v==='classifica'&&auth)loadSummary()}
  else if(a==='new')openSheet();
  else if(a==='close')$('#sheet').hidden=true;
  else if(a==='login')openLogin(v);
  else if(a==='lmode'){login.mode=v;login.msg='';login.user=$('#lu')?$('#lu').value:login.user;drawLogin()}
  else if(a==='delacc')openDelete();
  else if(a==='rmprefs')openRmPrefs();
  else if(a==='rmsave'&&g){saveRoadmap(g,rmPrefs);rmEdit=null;renderDet()}
  else if(a==='rmedit'&&g){rmEdit=rmEdit===g.id?null:g.id;renderDet()}
  else if(a==='rmmv'&&g&&g.rmap){moveRm(g,b.dataset.t,+v);renderDet()}
  else if(a==='rmcopy'&&g&&g.rmap)copyText(roadmapText(g),b);
  else if(a==='rmredo'&&g){if(rmAsk!=='redo'){rmAsk='redo';renderDet();return}rmAsk=null;if(!rmPrefs){openRmPrefs();return}saveRoadmap(g,rmPrefs);renderDet()}
  else if(a==='rmdel'&&g){if(rmAsk!=='del'){rmAsk='del';renderDet();return}rmAsk=null;rmEdit=null;g.rmap=null;upd(g);renderDet()}
  else if(a==='vstart')openVerify();
  else if(a==='rename')openRename();
  else if(a==='pic')$('#pfile').click();
  else if(a==='picdel')savePic('');
  else if(a==='bplat'){soc.bp=v;soc.board=null;renderClass()}
  else if(a==='vcheck'){
    b.disabled=true;$('#vmsg').style.color='inherit';$('#vmsg').textContent='Controllo il tuo profilo PSN…';
    try{const r=await api('/api/auth?action=vcheck',{method:'POST'});
      if(r.verified){if(r.stats)auth.stats=r.stats;const nuovo=setUser(r.user);if(nuovo)syncTitles();soc.board=null;soc.fboard=null;soc.group=null;soc.forum=null;$('#miscBody').innerHTML='<i class="grab"></i><h2>PlayStation collegato ✓</h2><p>Il profilo è verificato: giochi e trofei arrivano da soli. Puoi togliere il codice dalla descrizione del profilo PSN.</p><button class="btn" data-a="mclose">Fatto</button>';renderProf()}
      else{$('#vmsg').style.color='var(--err)';$('#vmsg').textContent=r.message;b.disabled=false}}
    catch(err){$('#vmsg').style.color='var(--err)';$('#vmsg').textContent=err.message;b.disabled=false}
  }
  else if(a==='xstretry'){b.disabled=true;await loadExtStatus()}
  else if(a==='report')openReport();
  else if(a==='lclose'){$('#loginSheet').hidden=true;if(v){go(v);if(v==='profilo')setGo('collegati')}else render()}
  else if(a==='setpg')setGo(v);
  else if(a==='admload'){b.disabled=true;adm=null;admAsk=null;loadAdm(true);renderProf()}
  else if(a==='admuser')admUser(v);
  else if(a==='admera')admErase(v);
  else if(a==='admeraok'){b.disabled=true;const u=adm&&adm.users&&adm.users.find(x=>x.accountId===v);if(u)await admAct('erase',{account:v,name:u.onlineId},'Account eliminato.');b.disabled=false}
  else if(a==='admres')admAct('restore',{account:v},'Account riattivato.');
  else if(a==='admdone')admDo('done',v);
  else if(a==='admdel'){if(admAsk!==v){admAsk=v;renderProf();return}admAsk=null;admDo('remove',v)}
  else if(a==='color'){setColor(v);b.parentElement.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));if(view==='profilo')renderProf()}
  else if(a==='mclose')$('#miscSheet').hidden=true;
  else if(a==='logout'){$('#miscBody').innerHTML='<i class="grab"></i><h2>Sei sicuro di voler uscire?</h2><p class="hint">I tuoi dati restano salvati: li ritrovi quando rientri con il tuo account.</p><div class="row"><button class="btn ghost" data-a="mclose">Annulla</button><button class="btn danger" data-a="logoutok">Esci</button></div>';$('#miscSheet').hidden=false}
  else if(a==='logoutok'){b.disabled=true;$('#miscSheet').hidden=true;if(dirty.size)await pushCloud();await dropPush();pushState={on:false,prefs:null,devices:0};try{await api('/api/auth?action=logout',{method:'POST'})}catch(err){}logoutLocal();render()}
  else if(a==='sync'){syncTitles();if(auth)syncStats(true)}
  else if(a==='idea'){const i=$('#chq');if(i){i.value=v;i.scrollIntoView({behavior:'smooth',block:'center'});const sg=$('#chsug');if(sg){sg.hidden=true;sg.innerHTML=''}}}
  else if(a==='chpick'){$('#chq').value=v;$('#chsug').hidden=true;$('#chsug').innerHTML=''}
  else if(a==='pick'){$('#nt').value=v;hideSug()}
  else if(a==='copy')copyText(v,b);
  else if(a==='copybk')copyText(JSON.stringify(games),b);
  else if(a==='restore'){
    try{const o=JSON.parse($('#bk').value);let n=0;for(const k in o){if(o[k]&&o[k].title){const id=String(o[k].id||k);games[id]=norm(o[k],id);markDirty(id);n++}}save();$('#bmsg').textContent=n?`Ripristinati ${n} giochi.`:'Nessun gioco trovato nel backup.';renderHead()}
    catch(err){$('#bmsg').textContent='Il testo incollato non è un backup valido.'}
  }
  else if(a==='seg'){if(v==='amici'){soc.chat=null;soc.fr=null;soc.feed=null}if(v==='forum'){soc.fpost=null;soc.forum=null}soc.seg=v;renderClass();play($('#vClass'),'a-sw');if(auth)loadSummary()}
  else if(a==='user'){if(v){$('#miscSheet').hidden=true;openUser(v)}}
  else if(a==='nextother'){nextIdx++;renderList()}
  else if(a==='nexttr'){open=b.dataset.id;tab='trofei';tf='tutti';go('det');openTrophy(b.dataset.t)}
  else if(a==='newwish'){openSheet();$('#nw').checked=true}
  else if(a==='gseg'){plOn=false;filt=v==='desideri'?'desideri':'tutti';renderList();play($('#cards'),'a-sw');window.scrollTo(0,0)}
  else if(a==='sgopen')openSugg();
  else if(a==='ginfo')openGameInfo(v);
  else if(/^pl(open|back|retry|t|more|add)$/.test(a))plTap(a,v);
  else if(a==='xlink')xLink(v);
  else if(a==='xsync'){b.textContent='Aggiorno…';await syncExt(v);loadExtStatus()}
  else if(a==='xunlink'){if(xUnAsk!==v){xUnAsk=v;renderProf();return}xUnAsk=null;if(v==='psn'){try{const r=await api('/api/auth?action=psnunlink',{method:'POST'});if(r.stats)auth.stats=r.stats;setUser(r.user);soc.board=null;soc.fboard=null;soc.forum=null;render()}catch(err){alert(err.message)}return}try{await api('/api/ext?action=unlink',{body:{p:v}});const pre=EXTP[v].pre;for(const id in games)if(id.startsWith(pre+':'))delete games[id];save();soc.board=null;soc.fboard=null;soc.forum=null;await loadExtStatus();await refreshMe();render()}catch(err){alert(err.message)}}
  else if(a==='xgame'){const gg=games[open];if(gg)syncExtGame(gg,true)}
  else if(a==='racheck'){b.disabled=true;try{await api('/api/ext?action=racheck',{body:{p:v}});$('#miscSheet').hidden=true;await loadExtStatus();setSync(EXTP[v].n+' collegato! Carico i tuoi giochi…');syncExt(v)}catch(err){$('#ram').textContent=err.message;b.disabled=false}}
  else if(a==='pubto'||a==='pub'||a==='puboff'){const gg=games[open],tid=b.dataset.k||null;if(!gg)return;const k=gg.id+'|'+(tid||''),n=noteOf(gg,tid);
    if(a==='pubto'){npTo[k]=v;npDraw(gg,tid)}else npSend(gg,tid,a==='puboff'?'io':npTo[k]||(n.v!=='io'?n.v:'tutti'))}
  else if(a==='vidup'||a==='viddel'||a==='vidrep'){
    const gg=games[open],tid=b.dataset.t;if(!gg)return;const K=shareKey(gg),kk=vidKey(gg,tid),L=vidsOf(gg,tid),it=L.find(x=>x.id===v);if(!it)return;
    if(a==='viddel'&&b.dataset.ask!=='1'){b.dataset.ask='1';b.textContent='Tocca ancora per toglierlo';return}
    b.disabled=true;
    try{
      if(a==='vidup'){const on=!it.liked,r=await api('/api/social?action=votevideo',{body:{np:K,tid,vid:v,on}});it.liked=on||undefined;it.up=r.up;delete vidMsg[kk]}
      else if(a==='viddel'){await api('/api/social?action=delvideo',{body:{np:K,tid,vid:v}});vidSet(gg,{...notesCache[K].data.videos,[tid]:L.filter(x=>x!==it)});vidMsg[kk]={t:'Video tolto.'}}
      else{await api('/api/social?action=reportvideo',{body:{np:K,tid,vid:v}});vidMsg[kk]={t:'Segnalato, grazie: lo controlla chi gestisce il sito.'}}
    }catch(err){vidMsg[kk]={t:err.message,err:1}}
    vidDraw(gg,tid)}
  else if(a==='nrep'){const gg=games[open];try{await api('/api/social?action=reportnote',{body:{np:gg&&shareKey(gg),by:v,tid:b.dataset.t||null}});b.textContent='Segnalata ✓';b.disabled=true}catch(err){alert(err.message)}}
  else if(a==='ginfoadd'){const x=catFind(v);addWish(v,x);const r=sgOut&&sgOut.find(c=>fold(c.n)===fold(v));if(r)r.added=true;openGameInfo(v);if(view==='utente')renderUser();renderList()}
  else if(a==='sgmore'){sgMore=!sgMore;renderList()}
  else if(a==='sgadd'){const x=CAT.find(c=>c.n===v);if(x&&addWish(x.n,x)){const r=sgOut&&sgOut.find(c=>c.n===v);if(r)r.added=true}renderList()}
  else if(a==='sgaddf'){addWish(v);renderList()}
  else if(a==='wstart'){const w=games[b.dataset.id];if(w){w.status='dafare';upd(w);$('#miscSheet').hidden=true;if(view==='utente')renderUser();renderList()}}
  else if(a==='wdel'){const id=b.dataset.id;if(!wishAsk[id]){wishAsk[id]=1;renderList();return}delete wishAsk[id];const w=games[id];if(w){delete games[id];save();markDirty(id)}renderList()}
  else if(a==='feedall'){soc.feedAll=!soc.feedAll;renderClass()}
  else if(a==='bmode'){soc.bmode=v;if(v==='amici')soc.fboard=null;renderClass()}
  else if(a==='pjoin'){try{const r=await api('/api/social?action=join',{body:{code:v}});soc.pub=null;soc.groups=null;loadGroup(r.code)}catch(err){alert(err.message)}}
  else if(a==='gpub'){try{await api('/api/social?action=setpublic',{body:{code:soc.gcode,public:!soc.group.public}});soc.pub=null;loadGroup(soc.gcode)}catch(err){alert(err.message)}}
  else if(a==='uback')uBack();
  else if(a==='ug')ugOpen(v);
  else if(a==='ugback')ugBack();
  else if(a==='ugretry')ugOpen(uprof.game.np,1);
  else if(a==='ugf'){uprof.game.f=v;renderUser()}
  else if(a==='ugsave')ugSave();
  else if(a==='hrs')setHours(v);
  else if(a==='pvis')setPriv(v);
  else if(/^ov/.test(a))ovTap(a,v,b);
  else if(a==='freq')relAction('request',v);
  else if(a==='facc')relAction('accept',v);
  else if(a==='fdec')relAction('decline',v);
  else if(a==='fcan')relAction('cancel',v);
  else if(a==='unfriend'){if(soc.unfAsk!==v){soc.unfAsk=v;renderUser();return}soc.unfAsk=null;relAction('remove',v)}
  else if(a==='psnsync'){soc.psnMsg='Controllo i tuoi amici…';renderClass();psnSync(true)}
  else if(a==='chat')openChat(v);
  else if(a==='chback')chBack();
  else if(a==='fcat'){soc.fcat=v;soc.forum=null;renderClass()}
  else if(a==='fnew')openNewPost();
  else if(a==='fopen')openPost(v);
  else if(a==='fback')fBack();
  else if(a==='fmore')loadForum(true);
  else if(a==='rx2'){soc.rx2=soc.rx2===v?null:v;renderClass()}
  else if(a==='fpreact'){soc.rx2=null;try{await api('/api/forum?action=react',{body:{id:soc.fpost,cid:v||undefined,emoji:b.dataset.e}})}catch(err){alert(err.message)}loadPost()}
  else if(a==='fdelp'){if(!soc.fdelAsk){soc.fdelAsk=true;renderClass();return}try{await api('/api/forum?action=delete',{body:{id:soc.fpost}});soc.fpost=null;soc.forum=null;renderClass()}catch(err){alert(err.message)}}
  else if(a==='fdelc'){if(soc.fdelc!==v){soc.fdelc=v;renderClass();return}soc.fdelc=null;try{await api('/api/forum?action=delcomment',{body:{id:soc.fpost,cid:v}})}catch(err){alert(err.message)}loadPost()}
  else if(a==='frep')openFReport(v);
  else if(a==='pon')enablePush();
  else if(a==='poff')disablePush();
  else if(a==='ptest'){try{await api('/api/push?action=test',{method:'POST'});b.textContent='Inviata ✓'}catch(err){alert(err.message)}}
  else if(a==='install'){if(installEv){installEv.prompt();installEv=null;renderProf()}}
  else if(a==='svela'||a==='svelatutti'){const gg=view==='utente'&&b.closest('#vUser')?ugG():games[b.closest('.ncb')?b.closest('.ncb').dataset.id:open];if(gg)svela(gg,a==='svela'?[b.dataset.t]:gg.trophies.filter(x=>veiled(gg,x)).map(x=>x.id),b)}
  else if(a==='introset'){try{v==='no'?localStorage.setItem('platini-intro','no'):localStorage.removeItem('platini-intro')}catch(err){}renderProf()}
  else if(a==='introplay'){document.documentElement.dataset.intro='1';introPlay()}
  else if(a==='theme'){try{localStorage.setItem(LTH,v)}catch(err){}applyTheme();renderProf()}
  else if(a==='wrapped')makeWrapped();
  else if(a==='wshare'){try{await navigator.share({files:[window.__wfile],title:'I miei platini',text:'I miei trofei su Phantom Trophy 🏆'})}catch(err){}}
  else if(a==='celclose'){$('#cel').hidden=true}
  else if(a==='celshare'){$('#cel').hidden=true;const gg=games[v];gg?platCard(gg):makeWrapped()}
  else if(a==='platcard'){const gg=games[v];if(gg)platCard(gg)}
  else if(a==='group')loadGroup(v);
  else if(a==='gback')gBack();
  else if(a==='leave'){
    if(!soc.leaveAsk){soc.leaveAsk=true;renderClass();return}
    try{await api('/api/social?action=leave',{body:{code:soc.gcode}})}catch(err){soc.err=err.message}
    soc.gcode=null;soc.group=null;soc.groups=null;soc.leaveAsk=false;renderClass();
  }
  else if(a==='thread')openThread(v);
  else if(a==='thback')thBack();
  else if(a==='rxopen'){soc.rxOpen=soc.rxOpen===v?null:v;$('#clist').innerHTML=commentsHtml()}
  else if(a==='react'){
    const e=b.dataset.e,c=soc.th&&soc.th.comments.find(x=>x.id===v);
    if(c){const r=c.reactions[e]||{n:0,me:false};r.me=!r.me;r.n+=r.me?1:-1;if(r.n>0)c.reactions[e]=r;else delete c.reactions[e];soc.rxOpen=null;$('#clist').innerHTML=commentsHtml()}
    try{await api('/api/social?action=react',{body:{code:soc.gcode,id:soc.thread,cid:v,emoji:e}})}catch(err){alert(err.message)}
    loadThread(true);
  }
  else if(a==='delc'){
    if(soc.delc!==v){soc.delc=v;$('#clist').innerHTML=commentsHtml();return}
    soc.delc=null;try{await api('/api/social?action=delcomment',{body:{code:soc.gcode,id:soc.thread,cid:v}})}catch(err){alert(err.message)}
    loadThread();
  }
  else if(a==='endch'){try{await api('/api/social?action=endchallenge',{body:{code:soc.gcode,id:v}});loadGroup(soc.gcode)}catch(err){alert(err.message)}}
  else if(a==='trclose')$('#trSheet').hidden=true;
  else if(a==='trmiss'&&g){const x=g.trophies.find(t=>t.id===trOpen);if(x){x.miss=!x.miss;x.mu=true;upd(g);openTrophy(trOpen);renderDet()}}
  else if(a==='trtog'&&g){const x=g.trophies.find(t=>t.id===trOpen);if(x){x.done=!x.done;autoStatus(g);upd(g);openTrophy(trOpen);renderDet()}}
  else if(!g)return;
  else if(a==='tr')openTrophy(b.dataset.t);
  else if(a==='tab'){const cambia=tab!==v;tab=v;renderDet();if(cambia)play($('#vDet'),'a-sw')}
  else if(a==='tf'){tf=v;renderDet()}
  else if(a==='psntr'){if(isMine(g)){syncCat(g,true);return}if(extOf(g)){syncExtGame(g,true);return}g.guide=null;g.tv=0;syncTrophies(g,true)}
  else if(a==='tog'){const x=g.trophies.find(x=>x.id===b.dataset.t);if(x){x.done=!x.done;if(x.done){x.date=x.date||new Date().toISOString();justDone=x.id;ding(x.type)}autoStatus(g);upd(g);renderDet();justDone=null;if(x.done&&x.type==='platino')setTimeout(()=>celebrate(g,1),450)}}
  else if(a==='miss'){const x=g.trophies.find(x=>x.id===b.dataset.t);if(x){x.miss=!x.miss;x.mu=true;upd(g);renderDet()}}
  else if(a==='dell'){g.links=g.links.filter(l=>l.id!==b.dataset.t);upd(g);renderDet()}
  else if(a==='delg'){if(!delAsk){delAsk=true;renderDet()}else{delAsk=false;for(const x of vers(g)){delete games[x.id];markDirty(x.id)}save();open=null;go('giochi')}}
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){for(const s of ['#sheet','#loginSheet','#trSheet','#miscSheet'])$(s).hidden=true}
  if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('.tr,.rsi,.lr')){e.preventDefault();openTrophy(e.target.dataset.t)}
});
document.addEventListener('submit',async e=>{
  {const f=e.target;
  if(f.id==='fpsn'){e.preventDefault();$('#vmsg').textContent='Cerco il profilo…';openVerify($('#psnn').value.trim());return}
  if(f.id==='frn'){e.preventDefault();$('#rngo').disabled=true;
    try{const r=await api('/api/auth?action=rename',{body:{user:$('#rnn').value}});setUser(r.user);soc.board=null;soc.fboard=null;soc.fr=null;$('#miscSheet').hidden=true;setSync('Nome cambiato: da ora entri come '+r.user.onlineId+'.');render()}
    catch(err){$('#rnm').style.color='var(--err)';$('#rnm').textContent=err.message;$('#rngo').disabled=false}return}
  if(f.id==='fra'){e.preventDefault();const cp=f.dataset.p;try{const r=await api('/api/ext?action=rastart',{body:{p:cp,user:$('#rau').value.trim()}});openCodeLink(cp,r)}catch(err){$('#ram').textContent=err.message}return}
  if(f.id==='fsg'){e.preventDefault();
    sgPrefs={mood:(f.querySelector('input[name=mood]:checked')||{}).value||'bilanciato',maxD:+$('#sgd').value,maxH:+$('#sgh').value,gen:[...f.querySelectorAll('input[name=gen]:checked')].map(x=>x.value),noOnline:$('#sgo').checked,noMiss:$('#sgm').checked,ps5:$('#sgp').checked,plus:$('#sgpl').checked};
    try{localStorage.setItem(LSG,JSON.stringify(sgPrefs))}catch(err){}
    if(sgPrefs.plus&&!plus){await loadPlus();if(!plus){alert('Non riesco a caricare la lista del Plus. Riprova tra poco.');return}}
    plOn=false;sgOut=suggestGames(sgPrefs);sgMore=false;$('#miscSheet').hidden=true;filt='desideri';go('giochi');window.scrollTo(0,0);
    if(auth&&!soc.feed)loadFeed().then(()=>{if(view==='giochi'&&filt==='desideri')renderList()});
    return}
  if(f.id==='fpg'){e.preventDefault();soc.pubq=$('#pgq').value.trim();soc.pub=null;loadPub();return}
  if(f.id==='ffs'){e.preventDefault();const q=$('#fq').value.trim();if(!q)return;try{soc.fs=(await api('/api/friends?action=search&q='+encodeURIComponent(q))).results}catch(err){soc.fs=[]}renderClass();return}
  if(f.id==='fmsg'){e.preventDefault();const ta=$('#mtext'),text=ta.value.trim();if(!text||!soc.chat)return;const bt=f.querySelector('.btn');bt.disabled=true;
    try{const r=await api('/api/friends?action=send',{body:{id:soc.chat,text}});ta.value='';if(soc.chatData){soc.chatData.messages.push(r.message);$('#msgs').innerHTML=msgsHtml();$('#msgs').lastElementChild.classList.add('a-msg');$('#msgs').lastElementChild.scrollIntoView({block:'end'})}}catch(err){alert(err.message)}bt.disabled=false;ta.focus();return}
  if(f.id==='fnp'){e.preventDefault();$('#npgo').disabled=true;
    try{const r=await api('/api/forum?action=create',{body:{title:$('#npt').value,cat:$('#npc').value,text:$('#npx').value}});$('#miscSheet').hidden=true;soc.forum=null;openPost(r.id)}catch(err){$('#npm').textContent=err.message;$('#npgo').disabled=false}return}
  if(f.id==='fpc'){e.preventDefault();const ta=$('#pctext'),text=ta.value.trim();if(!text)return;const bt=f.querySelector('.btn');bt.disabled=true;
    try{await api('/api/forum?action=comment',{body:{id:soc.fpost,text}});await loadPost();const l=document.querySelector('.cm');if(l&&l.lastElementChild)l.lastElementChild.scrollIntoView({block:'center'})}catch(err){alert(err.message);bt.disabled=false}return}
  if(f.id==='fvid'){e.preventDefault();const gg=games[open];if(gg)vidAdd(gg,f.dataset.t,$('#vlink').value);return}
  if(f.id==='frp'){e.preventDefault();try{await api('/api/forum?action=report',{body:{id:soc.fpost,cid:f.dataset.cid||undefined,reason:$('#frr').value}});$('#miscBody').innerHTML='<i class="grab"></i><h2>Grazie</h2><p>Segnalazione inviata. Se più persone la segnalano, viene nascosta.</p><button class="btn" data-a="mclose">Chiudi</button>'}catch(err){alert(err.message)}return}
  }
  e.preventDefault();const f=e.target,g=games[open];
  if(f.id==='fnew'){
    const title=$('#nt').value.trim();if(!title)return;
    const wish=$('#nw').checked;
    const n=norm({title,status:wish?'desideri':'dafare',diff:0,hours:0,prio:$('#np').value},'m:'+nid());
    upd(n);$('#sheet').hidden=true;if(wish){filt='desideri';go('giochi');return}open=n.id;tab='trofei';tf='tutti';go('det');
  }else if(f.id==='flog'){
    const u=$('#lu').value.trim(),pw=$('#lp').value,reg=login.mode==='register';login.user=u;
    if(reg&&pw!==$('#lp2').value){loginErr('Le due password non sono uguali.');return}
    $('#lgo').disabled=true;$('#lmsg').style.color='inherit';$('#lmsg').textContent=reg?'Creo il tuo account…':'Entro…';
    try{const r=await api('/api/auth?action='+(reg?'register':'login'),{body:reg?{user:u,password:pw,color:appColor(),privacy:$('#lpriv').checked,age14:$('#lage').checked}:{user:u,password:pw}});await finishLogin(r)}
    catch(err){loginErr(err.message)}
  }else if(f.id==='fdel'){
    $('#dgo').disabled=true;$('#dmsg').textContent='Cancello…';
    try{await api('/api/auth?action=delete',{body:{password:$('#dp').value}});const acc=auth.user.accountId;logoutLocal();try{localStorage.removeItem(LS+':'+acc)}catch(e){}switchProfile(null);$('#miscSheet').hidden=true;go('profilo');setSync('Account cancellato.')}
    catch(err){$('#dmsg').textContent=err.message;$('#dgo').disabled=false}
  }else if(f.id==='frm'){
    const v=n=>(f.querySelector(`input[name=${n}]:checked`)||{}).value;
    rmPrefs={style:v('style')||'story',miss:v('miss')||'first',online:v('online')||'first',dlc:v('dlc')==='true'};
    try{localStorage.setItem(LR,JSON.stringify(rmPrefs))}catch(e){}
    $('#miscSheet').hidden=true;tab='roadmap';renderDet();
  }else if(f.id==='frep'){
    $('#rgo').disabled=true;
    try{await api('/api/auth?action=report',{body:{user:$('#ru').value.trim(),message:$('#rm').value}});$('#miscBody').innerHTML='<i class="grab"></i><h2>Grazie</h2><p>Segnalazione inviata.</p><button class="btn" data-a="mclose">Chiudi</button>'}
    catch(err){$('#rmsg').textContent=err.message;$('#rgo').disabled=false}
  }else if(f.id==='fgc'){
    try{const r=await api('/api/social?action=create',{body:{name:$('#gcn').value,public:$('#gcp').checked}});soc.pub=null;loadGroup(r.code)}catch(err){soc.err=err.message;renderClass()}
  }else if(f.id==='fgj'){
    const c=$('#gjc').value.trim().toUpperCase();if(!c)return;
    try{const r=await api('/api/social?action=join',{body:{code:c}});loadGroup(r.code)}catch(err){soc.err=err.message;soc.groups=soc.groups||[];renderClass()}
  }else if(f.id==='fcom'){
    const ta=$('#ctext'),text=ta.value.trim();if(!text)return;
    const b=f.querySelector('.btn');b.disabled=true;
    try{await api('/api/social?action=comment',{body:{code:soc.gcode,id:soc.thread,text}});ta.value='';await loadThread();const l=$('#clist');if(l&&l.lastElementChild)l.lastElementChild.scrollIntoView({block:'center'})}
    catch(err){alert(err.message)}
    b.disabled=false;
  }else if(f.id==='fch'){
    if($('#cht').value==='tr'){try{await api('/api/social?action=challenge',{body:{code:soc.gcode,type:'tr',metric:$('#chm').value,days:+$('#chtd').value}});loadGroup(soc.gcode)}catch(err){alert(err.message)}return}
    const name=$('#chq').value.trim();if(!name)return;
    const mine=list().find(g=>g.np&&fold(g.title)===fold(name));
    try{await api('/api/social?action=challenge',{body:{code:soc.gcode,np:mine?mine.np:null,name:mine?mine.title:name,icon:mine?mine.icon:'',days:+$('#chd').value}});loadGroup(soc.gcode)}catch(err){alert(err.message)}
  }else if(f.id==='flk'&&g){
    const url=$('#lku').value.trim();if(!/^https:\/\//i.test(url)){$('#lku').setCustomValidity('Il link deve iniziare con https://');$('#lku').reportValidity();return}
    g.links.push({id:nid(),name:$('#lkn').value.trim(),url});upd(g);renderDet();
  }
});
document.addEventListener('input',e=>{
  if(e.target.id==='trnote'){const g=games[open];if(!g||!trOpen)return;noteType(g,trOpen,e.target.value);return}
  if(e.target.id==='vlink'){const g=games[open],f=e.target.form;if(g&&f)vidDraft[vidKey(g,f.dataset.t)]=e.target.value;return}
  if(e.target.id==='sgd'){$('#sgdv').textContent=e.target.value;return}
  const id=e.target.id;
  if(id==='lku')e.target.setCustomValidity('');
  if(id==='nt'){suggest();return}
  if(id==='chq'){chSuggest();return}
  if(id==='q'){q=e.target.value;renderList();return}
  const f=e.target.dataset&&e.target.dataset.f,g=games[open];if(!f||!g)return;
  if(f==='title'){g.title=e.target.value;$('#dt').textContent=g.title||'Senza titolo';upd(g)}
  else if(f==='notes')noteType(g,null,e.target.value)
  else if(f==='diff')$('#dv').textContent=e.target.value;
});
document.addEventListener('change',e=>{
  if(e.target.id==='pfile'){const f=e.target.files&&e.target.files[0];e.target.value='';if(f)squarePic(f).then(savePic).catch(err=>alert(err.message));return}
  if(e.target.id==='cht'){const tr=e.target.value==='tr';$('#chmet').hidden=!tr;$('#chgame').hidden=tr;$('#chq').required=!tr;return}
  if(e.target.id==='tsort'){tsort=e.target.value;renderDet();return}
  if(e.target.id==='pf'){pf=e.target.value;renderList();return}
  if(e.target.id==='wsort'){wsort=e.target.value;renderList();return}
  if(e.target.dataset&&e.target.dataset.np&&pushState.prefs){pushState.prefs[e.target.dataset.np]=e.target.checked;api('/api/push?action=prefs',{body:{prefs:pushState.prefs}}).catch(err=>alert(err.message));return}
  if(e.target.id==='sort'){sort=e.target.value;renderList();return}
  const f=e.target.dataset&&e.target.dataset.f,g=games[open];if(!f||!g)return;
  if(f==='online')g.online=e.target.checked;
  else if(f==='status'){g.status=ST[e.target.value]?e.target.value:g.status;g.statusSet=true}
  else if(f==='prio')g.prio=+e.target.value||2;
  else if(f==='played')g[f]=Math.max(0,Math.round(+e.target.value||0));
  else if(f==='title'){if(!g.title.trim())g.title='Senza titolo'}
  else return;
  // stato, priorità e "online" valgono per il gioco, quindi anche per l'altra versione
  if(['status','prio','online'].includes(f))for(const x of vers(g)){if(x===g)continue;x.prio=g.prio;x.online=g.online;if(f==='status'&&x.status!=='plat'&&!['plat','desideri'].includes(g.status)){x.status=g.status;x.statusSet=true}upd(x)}
  upd(g);renderDet();
});
for(const id of ['#sheet','#loginSheet','#trSheet','#miscSheet'])$(id).addEventListener('click',e=>{if(e.target===e.currentTarget||e.target.classList.contains('grab'))e.currentTarget.hidden=true});
/* i pannelli si chiudono trascinandoli in basso, come nelle app del telefono: solo quando il contenuto è già in cima */
for(const id of ['#sheet','#loginSheet','#trSheet','#miscSheet']){
  const S=$(id),P=S.querySelector('.sh');let y0=0,x0=0,dy=0,t0=0,on=0; // on: 0 fermo, 1 da decidere, 2 trascino
  const end=close=>{
    if(on!==2){on=0;return}
    on=0;P.style.transition='';
    if(!close){P.style.transform='';return}
    if(P.contains(document.activeElement))document.activeElement.blur();
    P.style.transform='translateY(100%)';S.hidden=true;setTimeout(()=>{P.style.transform=''},260);
  };
  P.addEventListener('touchstart',e=>{
    if(e.touches.length>1){end(false);return}
    const t=e.target;on=0;dy=0;
    if(t.type==='range'||t===document.activeElement&&/^(TEXTAREA|INPUT|SELECT)$/.test(t.tagName))return; // lì il dito serve ad altro
    for(let n=t;n;n=n.parentElement){if(n.scrollTop>0)return;if(n===P)break}
    y0=e.touches[0].clientY;x0=e.touches[0].clientX;t0=Date.now();on=1;
  },{passive:true});
  P.addEventListener('touchmove',e=>{
    if(!on)return;
    const y=e.touches[0].clientY-y0,x=e.touches[0].clientX-x0;
    if(on===1){if(Math.abs(y)<4&&Math.abs(x)<4)return;if(y<=0||Math.abs(x)>y||!e.cancelable){on=0;return}on=2;P.style.transition='none'}
    e.preventDefault();dy=Math.max(0,y);P.style.transform=`translateY(${dy}px)`;
  },{passive:false});
  P.addEventListener('touchend',()=>end(dy>Math.min(140,P.offsetHeight*.3)||dy>40&&dy/(Date.now()-t0)>.5));
  P.addEventListener('touchcancel',()=>end(false));
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')pushCloud()});

/* ---------- avvio ---------- */
applyTheme();load();render();navStart();
startSummary();if(auth)loadExtStatus().then(()=>{if(xst&&Object.keys(EXTP).some(p=>linked(p))&&!list().some(g=>extOf(g)))syncAllExt()});
if(/[?&]v=/.test(location.search)){const u=location.href;history.replaceState(history.state,'','/');setTimeout(()=>openLink(u),50)}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&auth){loadSummary();if(psn&&Date.now()-(psn.last||0)>5*60*1000)syncTitles()}});
if(auth){pullCloud();refreshMe();pubStart()}else resumeLogin().then(ok=>{pubStart()});
if(psn&&Date.now()-(psn.last||0)>5*60*1000)syncTitles();else{loadAllInBackground();syncStats()}


/* iPhone: dopo aver aperto un link esterno (Store, YouTube, guida) e essere tornati,
   a volte la pagina non scorre più. Chiudiamo il pannello prima di uscire e, al ritorno, sistemiamo lo scorrimento. */
document.addEventListener('click',e=>{const l=e.target.closest&&e.target.closest('a[target=_blank]');const s=l&&l.closest('.sheet');if(s)setTimeout(()=>{s.hidden=true},50)},true);
function fixScroll(){
  const y=window.scrollY;
  document.body.style.overflow='hidden';document.documentElement.style.overflow='hidden';
  requestAnimationFrame(()=>{document.body.style.overflow='';document.documentElement.style.overflow='';void document.body.offsetHeight;window.scrollTo(0,y)});
}
window.addEventListener('pageshow',fixScroll);
window.addEventListener('focus',fixScroll);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')fixScroll()});
