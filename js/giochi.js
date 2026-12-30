// Phantom Trophy: giochi, trofei, roadmap, statistiche, traguardi
/* ---------- disegno ---------- */
/* ---------- animazioni ----------
   Partono solo quando si cambia pagina o scheda, mai per gli aggiornamenti in sottofondo. Lo stile è in app.css. */
const playT=new WeakMap();
function play(el,c){
  if(!el)return;
  clearTimeout(playT.get(el));el.classList.remove('a-fwd','a-back','a-tab','a-sw','a-bump');void el.offsetWidth;el.classList.add(c);
  playT.set(el,setTimeout(()=>el.classList.remove(c),700));
}
let lastView='';
const inner=v=>v==='det'||v==='utente';
function render(){
  renderHead();
  const V={giochi:'#vGiochi',stat:'#vStat',det:'#vDet',classifica:'#vClass',profilo:'#vProf',utente:'#vUser'};
  for(const [k,s] of Object.entries(V))$(s).hidden=view!==k;
  $('#top').hidden=view==='det'||view==='utente';$('#top').dataset.v=view;
  if(lastView!==view){play($(V[view]),inner(view)?'a-fwd':inner(lastView)?'a-back':'a-tab');lastView=view}
  const cur={giochi:'nG',det:'nG',classifica:'nC',utente:'nC',stat:'nS',profilo:'nP'}[view];
  for(const id of ['nG','nC','nS','nP'])$('#'+id).setAttribute('aria-current',id===cur?'page':'false');
  if(view==='giochi')renderList();else if(view==='stat')renderStats();else if(view==='det')renderDet();else if(view==='classifica')renderClass();else if(view==='utente')renderUser();else renderProf();
}
function renderHead(){
  const L=owned();
  const pl=L.filter(g=>g.status==='plat').length,co=heads(L).filter(g=>g.status==='corso').length,tr=L.reduce((a,g)=>a+psnEarned(g),0);
  $('#top').classList.toggle('busy',busy);
  const nOld=[...document.querySelectorAll('#hs b')].map(b=>b.textContent);
  $('#hs').morph=[[pl,pl===1?'Platino':'Platini'],[co,'In corso'],[tr,'Trofei presi']].map(([n,l])=>`<div><b>${n}</b><span>${l}</span></div>`).join('');
  if(view==='giochi')document.querySelectorAll('#hs b').forEach((b,i)=>{if(nOld[i]&&nOld[i]!==b.textContent)play(b,'a-bump')}); // un numero è cambiato
  const t={giochi:'<img class="logo" src="/logo-top.png" width="48" height="48" alt="">Phantom Trophy',stat:'Statistiche',classifica:'Community',profilo:'Profilo'}[view]||'<img class="logo" src="/logo-top.png" width="48" height="48" alt="">Phantom Trophy';
  {const h=$('#ht');if(h.dataset.t!==t){h.dataset.t=t;h.innerHTML=t}} // il logo non si ridisegna a ogni aggiornamento
  const me=$('#mebtn');
  me.toggleAttribute('data-in',!!auth);me.setAttribute('aria-label',auth?'Profilo di '+auth.user.onlineId:'Entra');
  if(auth)me.innerHTML=`${avatar(auth.user.avatar,'av',auth.user.onlineId)}<span>${esc(auth.user.onlineId)}${auth.user.verified?' <span class="v">✓</span>':''}</span>`;
  else me.innerHTML='<i class="av"></i><span>Entra</span>';
  badges2();
  $('#syncbtn').innerHTML=auth?`<button class="lnk${busy?' run':''}" data-a="sync"${busy?' disabled':''}>${ic('refresh')}${busy?'Aggiorno…':'Aggiorna'}</button>`:'';
}
function renderList(){
  $('#gseg').morph=gamesSeg();
  $('#vGiochi .tools').hidden=filt==='desideri';
  $('#info').hidden=!!auth||filt==='desideri'||list().length>0;delete document.documentElement.dataset.in; // presentazione: solo per chi non è entrato
  if(filt==='desideri'){$('#cards').morph=wishView();return}
  $('#chips').innerHTML=Object.entries({tutti:'Tutti',...ST}).filter(([k])=>k!=='desideri').map(([k,v])=>`<button class="chip" aria-pressed="${filt===k}" data-a="filt" data-v="${k}">${v}</button>`).join('');
  $('#sort').value=sort;
  const el=$('#cards');
  if(!list().length){el.morph=`<div class="empty"><h3>${psn&&psnNo==='hid'?'I tuoi trofei sono nascosti':'Nessun gioco ancora'}</h3><p>${psn&&psnNo==='hid'?'PlayStation non ci lascia vedere i trofei di <b>'+esc(psn.user)+'</b>. Sulla PS5 vai in Impostazioni › Utenti e account › Privacy, metti "Trofei" su "Chiunque" e poi tocca Aggiorna.':psn&&psnNo==='zero'?'Su PlayStation il profilo <b>'+esc(psn.user)+'</b> non ha ancora giochi con trofei. Se ne hai, controlla che sia il profilo con cui giochi.':psn?'Tocca Aggiorna per caricare i tuoi giochi dal PSN, oppure aggiungine uno con il +.':auth?'Collega PlayStation, Steam o Xbox dal Profilo: i tuoi giochi arrivano da soli, con tutti i trofei.':'Crea un account e collega PlayStation, Steam o Xbox: i tuoi giochi arrivano da soli, con tutti i trofei.'}</p><p>${psn?'':auth?'<button class="btn" data-a="nav" data-v="profilo">Collega un account</button> ':'<button class="btn" data-a="login">Entra o registrati</button> '}<button class="btn ghost" data-a="new">Aggiungi un gioco</button></p></div>`;return}
  pfSelect();
  const F=new Map(families().map(f=>[f[0],f]));
  let L=[...F.keys()].filter(g=>pf==='tutte'||srcOf(g)===pf);L=filt==='tutti'?L.filter(g=>g.status!=='desideri'):L.filter(g=>g.status===filt);
  if(q){const f=fold(q);L=L.filter(g=>fold(g.title).includes(f))}
  const W=new Map([...F].map(([g,f])=>[g,Math.max(...f.map(lastPlay))])),when=g=>W.get(g);
  const so={recenti:(a,b)=>when(b)-when(a),prio:(a,b)=>(a.prio-b.prio)||(prog(b)-prog(a)),prog:(a,b)=>prog(b)-prog(a),diff:(a,b)=>(a.diff||11)-(b.diff||11),nome:(a,b)=>a.title.localeCompare(b.title,'it')}[sort];
  L.sort((a,b)=>(sort!=='recenti'&&((a.status==='plat')-(b.status==='plat')))||so(a,b));
  const top=filt==='tutti'&&!q?hoursNews()+nextCard():'';
  if(!L.length){el.morph=top+'<p class="empty">Nessun gioco trovato.</p>';return}
  const pace=myPace();
  el.morph=top+L.map(g=>{
    const p=prog(g),[d,t]=cnt(g),ph=playedH(g),left=leftH(g,pace)||0,miss=g.trophies.filter(x=>x.miss&&!x.done).length;
    return `<button class="gc" data-a="open" data-id="${esc(g.id)}">${img(g.icon)?`<img src="${img(g.icon)}" alt="" loading="lazy">`:'<i class="gi"></i>'}<span><span class="gt"><b>${esc(verTitle(g,F.get(g)))}</b>${g.status==='plat'?`<span class="gp">${cup('platino','cupi')}</span>`:`<span class="gp">${hidProg(g)?'–':p+'<small>%</small>'}</span>`}</span><span class="bar${g.status==='plat'?' goldbar':''}"><i style="width:${p}%"></i></span><span class="gm">${g.status==='plat'?'<span class="ptx">Platinato</span>':['pausa','desideri'].includes(g.status)?`<span>${ST[g.status]}</span>`:''}${hidProg(g)?'<span>Progressi privati su Steam</span>':t?`<span>${d}/${t}</span>`:''}${g.platform?`<span class="pf pf-${srcOf(g)}">${esc(verPlat(F.get(g)))}</span>`:''}${g.diff?`<span>Diff. ${dTxt(g.diff)}/10</span>`:''}${ph&&!(g.hours&&left>0&&g.status!=='plat')?`<span>${ph} h giocate</span>`:''}${g.hours&&left>0&&g.status!=='plat'&&g.status!=='desideri'?`<span>${left===1?'manca circa 1 h':`mancano circa ${left} h`}</span>`:''}${miss?`<span class="warn">${miss} mancabil${miss===1?'e':'i'}</span>`:''}</span></span></button>`}).join('');
}
/* ---------- trofei segreti: coperti finché non tocchi Sblocca (poi passa il fantasma) ----------
   Quelli già presi si vedono. Cosa hai scoperto resta su questo dispositivo. */
const LSV='platini-svelati';let svelati={};try{svelati=JSON.parse(localStorage.getItem(LSV)||'{}')||{}}catch(e){}
const veiled=(g,x)=>!!x.hidden&&!x.done&&!(svelati[g.id]||[]).includes(x.id);
const vName=(g,x)=>veiled(g,x)?'Trofeo segreto':x.name,vDesc=(g,x)=>veiled(g,x)?'':x.desc,vIcon=(g,x)=>veiled(g,x)?'':x.icon;
const svBtn=x=>`<button class="svb" data-a="svela" data-t="${esc(x.id)}" aria-label="Sblocca il trofeo segreto">${ic('lock')}Sblocca</button>`;
function reveal(g,ids){svelati[g.id]=[...new Set([...(svelati[g.id]||[]),...ids])];try{localStorage.setItem(LSV,JSON.stringify(svelati))}catch(e){}}
// il fantasma attraversa il trofeo da sinistra a destra e al suo passaggio lo scopre
function ghostPass(el,then){
  const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,b=el&&el.getBoundingClientRect();
  if(calm||!b||!b.width){then();return}
  const f=document.createElement('div');f.className='fant';f.setAttribute('aria-hidden','true');const h=Math.max(130,Math.min(230,b.height*1.7));
  f.style.cssText=`top:${b.top+b.height/2-h*.56}px;height:${h}px;--w:${innerWidth}px`;f.innerHTML='<i></i><img src="/intro-fantasma.webp" alt="">';document.body.append(f);
  if(navigator.vibrate)navigator.vibrate(25);
  setTimeout(then,430);setTimeout(()=>f.remove(),1150);
}
function svela(g,ids,from){
  const el=from.closest('.tr,.rsi,.ncb,.sh .box,.svall')||from,sheet=!!from.closest('#trBody');
  if(ghostPass.on)return;ghostPass.on=1;
  ghostPass(el,()=>{ghostPass.on=0;reveal(g,ids);
    if(view==='det'&&open===g.id)renderDet();else if(view==='giochi')renderList();else if(view==='utente')renderUser();
    if(sheet&&trOpen)openTrophy(trOpen);
    const S=new Set(ids);document.querySelectorAll('.tr[data-t],.rsi[data-t],.ncb[data-t]').forEach(e=>{if(S.has(e.dataset.t))play(e,'svel')});if(sheet)play($('#trBody'),'svel');
  });
}
function trRow(g,x){
  const meta=[],V=veiled(g,x);if(V)x={...x,name:'Trofeo segreto',desc:'',icon:''};
  if(x.miss)meta.push('<em class="m">Mancabile</em>');
  if(x.hidden)meta.push('<em>Segreto</em>');
  if(x.rate!=null)meta.push(`<em>${fmtRate(x.rate)}%</em>`);
  if(x.done&&x.date)meta.push(`<em class="ok">${fmtDate(x.date)}</em>`);
  const fresh=newSeen&&newSeen.has(x.id);if(fresh)meta.unshift('<em class="nw">Nuovo!</em>');
  {const mine=g.tnotes[x.id],others=shareKey(g)&&notesCache[shareKey(g)]&&notesCache[shareKey(g)].data.trophies[x.id];if(mine||others)meta.push(`<em class="nt">${ic('note')}${others?' '+others.length:''}</em>`);const nv=vidsOf(g,x.id).length;if(nv&&!V)meta.push(`<em class="nt">${ic('play')} ${nv}</em>`)}
  const check=V?`<span class="tiw svl">${ic('lock')}</span>`:g.np||extOf(g)?(img(x.icon)?`<span class="tiw"><img class="ti" src="${img(x.icon)}" alt="" loading="lazy">${cup(x.type,'gem')}</span>`:`<i class="ck" aria-hidden="true" ${x.done?'aria-checked="true"':''}></i>`)
    :`<button class="ck" role="checkbox" aria-checked="${x.done}" aria-label="Ottenuto: ${esc(x.name)}" data-a="tog" data-t="${esc(x.id)}"></button>`;
  return `<div class="tr${x.done?' done':''}${x.id===justDone?' pop':''}${fresh?' fresh':''}" data-a="tr" data-t="${esc(x.id)}" role="button" tabindex="0" aria-label="Dettagli del trofeo ${esc(x.name)}">${check}<div class="tx"><b>${(g.np||extOf(g))&&img(x.icon)?'':cup(x.type,'cupi')}${esc(x.name)}</b>${x.desc?`<small>${esc(x.desc)}</small>`:''}${V?svBtn(x):''}${meta.length?`<span class="tags">${meta.join('')}</span>`:''}</div><button class="mk" aria-pressed="${x.miss}" data-a="miss" data-t="${esc(x.id)}" aria-label="Segna come mancabile" title="Segna come mancabile">M</button></div>`;
}
function guideBox(g){
  const G=g.guide,link=G&&G.url?` <a href="${esc(G.url)}" target="_blank" rel="noopener">Apri la guida</a>`:'';
  let t;
  if(!G)t='Cerco nelle guide quali trofei sono mancabili…';
  else if(!G.found)t='Non ho trovato una guida per questo gioco: segna tu i mancabili con M.';
  else if(G.count===0)t=`Secondo la guida ${srcName(G)} <b>non ci sono trofei mancabili</b>.`+link;
  else if(G.ids.length)t=`Secondo la guida ${srcName(G)} i trofei mancabili sono <b>${G.count||G.ids.length}</b>: li ho segnati in rosso.${G.count&&G.ids.length<G.count?` Ne ho riconosciuti ${G.ids.length}: controlla gli altri nella guida.`:''}`+link;
  else if(G.count==null&&G.note)t=`Nella guida ${srcName(G)}, alla voce mancabili, c'è scritto: <i>"${esc(G.note)}"</i>. Controlla nella guida quali sono e segnali con M.`+link;
  else t=`La guida ${srcName(G)} dice che ci sono <b>${G.count??'alcuni'}</b> trofei mancabili, ma non sono riuscito a capire quali: leggili nella guida e segnali con M.`+link;
  return `<p class="hint">${t} Tocca un trofeo per vedere come si ottiene e la video guida.</p>`;
}
function trophySections(g,T,st){
  const empty=st&&st.state==='run'?'':`<p class="empty">${g.trophies.length?'Nessun trofeo in questo filtro.':isMine(g)?(auth?'Non ho ancora la lista di questo gioco: compare da sola appena un iscritto lo avvia su PlayStation. Se lo avvii tu, si collega da solo.':'Entra o registrati per vedere i trofei di questo gioco.'):''}</p>`;
  const dlcIds=[...new Set(g.trophies.filter(x=>!isBase(x)).map(x=>x.group))];
  const baseT=T.filter(isBase);
  if(tf==='dlc'){const ids=dlcIds;let h='';ids.forEach((id,i)=>{const vis=T.filter(x=>x.group===id);if(!vis.length)return;const gr=g.groups.find(x=>x.id===id);h+=`<h3 class="sec">DLC · ${esc(gr&&gr.name?gr.name:'DLC '+(i+1))}</h3><div class="tl">${vis.map(x=>trRow(g,x)).join('')}</div>`});return h||empty}
  if(!dlcIds.length)return `<div class="tl">${baseT.length?baseT.map(x=>trRow(g,x)).join(''):empty}</div>`;
  let h=`<h3 class="sec">Gioco base <small>serve per il platino</small></h3><div class="tl">${baseT.length?baseT.map(x=>trRow(g,x)).join(''):'<p class="empty">Nessun trofeo in questo filtro.</p>'}</div>`;
  dlcIds.forEach((id,i)=>{
    const all=g.trophies.filter(x=>x.group===id),vis=T.filter(x=>x.group===id),d=all.filter(x=>x.done).length;
    const gr=g.groups.find(x=>x.id===id),name=gr&&gr.name?gr.name:`DLC ${i+1}`;
    h+=`<details class="dlc"${vis.length&&tf!=='tutti'?' open':''}><summary>${img(gr&&gr.icon)?`<img src="${img(gr.icon)}" alt="" loading="lazy">`:''}<span><b>DLC · ${esc(name)}</b><small>${d}/${all.length} trofei · non serve per il platino</small><span class="bar"><i style="width:${all.length?d/all.length*100:0}%"></i></span></span></summary><div class="tl">${vis.length?vis.map(x=>trRow(g,x)).join(''):'<p class="empty">Nessun trofeo in questo filtro.</p>'}</div></details>`;
  });
  return h;
}
// dentro il gioco: scelta tra la lista trofei PS5 e quella PS4
function verSwitch(g){
  const f=vers(g);if(f.length<2)return '';
  const V=[...f].sort((a,b)=>platOrd(verPlat([a]).split(' ')[0])-platOrd(verPlat([b]).split(' ')[0])||(a.id<b.id?1:-1));
  const n={},tot={};V.forEach(x=>{const k=verPlat([x]);tot[k]=(tot[k]||0)+1});
  return `<div class="vsw" role="group" aria-label="Versione del gioco">${V.map(x=>{const k=verPlat([x]);n[k]=(n[k]||0)+1;return `<button aria-pressed="${x===g}" data-a="ver" data-id="${esc(x.id)}">${esc(k)}${tot[k]>1?' · lista '+n[k]:''}<small>${x.status==='plat'?cup('platino','cupi'):''}${prog(x)}%</small></button>`}).join('')}</div>`;
}
function renderDet(){
  const g=games[open];
  if(!g){view='giochi';render();return}
  if(g.np&&psn)syncTrophies(g);
  if(g.np&&psn&&g.trophies.length&&guideOld(g)&&!guideBusy.has(g.id)&&Date.now()-(guideTry[g.id]||0)>60000&&!loading[g.id])syncGuide(g).then(()=>{if(view==='det'&&open===g.id)renderDet()});
  const p=prog(g),[d,t]=cnt(g);
  const by=g.trophies.length?Object.keys(TY).map(k=>{const a=base(g).filter(x=>x.type===k);return a.length?`<span class="tc">${cup(k,'cupi')}${hidProg(g)?'':a.filter(x=>x.done).length+'/'}${a.length}</span>`:''}).join(''):'';
  if(!g.np&&auth)wishFetch([g]);
  if(isMine(g)&&auth&&!g.trophies.length&&!loading[g.id])syncCat(g);
  if(extOf(g)&&!g.trophies.length&&auth)syncExtGame(g);
  if(shareKey(g)&&auth)loadNotes(g);
  let body='';
  newSeen=tab==='trofei'?seenNew(g):null;
  if(tab==='trofei'){
    const st=loading[g.id];
    let gb='';
    if(st&&st.state==='run')gb=`<div class="box gen"><h3>Carico ${extOf(g)?'gli obiettivi da '+PLAT_LBL[srcOf(g)]:'i trofei dal PSN'}…</h3><span class="bar"><i class="run"></i></span></div>`;
    else if(st&&st.state==='err')gb=`<div class="box gen"><h3>Non riesco a caricare i trofei</h3><p class="hint">${esc(st.msg)}</p><button class="btn" data-a="psntr">Riprova</button></div>`;
    else if(g.np&&!psn)gb=`<div class="box gen"><p class="hint">Entra e collega PlayStation per vedere i trofei di questo gioco.</p><button class="btn" data-a="login">Entra o registrati</button></div>`;
    else if((g.xe||{}).priv)gb=`<div class="box gen"><h3>Progressi privati su Steam</h3><p class="hint">Qui sotto c'è l'elenco completo, segreti compresi, ma Steam non dice quali hai già sbloccato. Su Steam vai in Profilo › Modifica profilo › Privacy e metti su Pubblico sia "Il mio profilo" sia "Dettagli dei giochi", poi tocca Ricarica in fondo alla pagina.</p></div>`;
    let T=g.trophies;if(tf==='mancanti')T=T.filter(x=>!x.done);if(tf==='mancabili')T=T.filter(x=>x.miss);if(tf==='dlc')T=T.filter(x=>!isBase(x));
    if(tsort!=='gioco'){T=[...T].sort((a,b)=>tsort==='rari'?(a.rate??101)-(b.rate??101):(b.rate??-1)-(a.rate??-1))}
    const hasDlc=g.trophies.some(x=>!isBase(x)),hasRate=g.trophies.some(x=>x.rate!=null);
    body=gb+`<div class="chips">${[['tutti','Tutti'],['mancanti','Da prendere'],['mancabili','Mancabili'],...(hasDlc?[['dlc','Solo DLC']]:[])].map(([k,v])=>`<button class="chip" aria-pressed="${tf===k}" data-a="tf" data-v="${k}">${v}</button>`).join('')}</div>${(n=>n>1?`<button class="btn ghost svall" data-a="svelatutti">${ic('lock')}Sblocca tutti i ${n} trofei segreti</button>`:'')(g.trophies.filter(x=>veiled(g,x)).length)}
    ${hasRate?`<label class="tsort">Ordina<select id="tsort"><option value="gioco"${tsort==='gioco'?' selected':''}>Ordine del gioco</option><option value="rari"${tsort==='rari'?' selected':''}>Più rari prima</option><option value="facili"${tsort==='facili'?' selected':''}>Più facili prima</option></select></label>`:''}
    ${g.np&&g.trophies.length?guideBox(g):''}
    ${trophySections(g,T,st)}`;
    if(isMine(g)&&g.cat)body=`<div class="box gen"><h3>${g.cat.src==='psn'?`Trofei PlayStation${g.cat.platform?' · '+esc(g.cat.platform):''}`:'Elenco da Steam'}</h3><p class="hint">${g.cat.src==='psn'?'Quando avvii il gioco sulla console i trofei presi si segnano da soli.':'Nessun iscritto ha ancora questo gioco su PlayStation: questi sono gli obiettivi della versione Steam, su PlayStation possono essere diversi (per esempio il platino qui non c\'è).'}</p></div>`+body;
    if(isMine(g)&&auth&&!(st&&st.state==='run')&&(g.cat||!g.trophies.length))body+=`<button class="btn ghost" data-a="psntr" style="width:100%;margin-bottom:14px">${g.cat?'Aggiorna la lista':'Cerca di nuovo i trofei'}</button>`;
    else if(extOf(g)&&!(st&&st.state==='run'))body+=`${st&&st.state==='err'?`<p class="hint">${esc(st.msg)}</p>`:''}<button class="btn ghost" data-a="xgame" style="width:100%;margin-bottom:14px">Ricarica gli obiettivi da ${PLAT_LBL[srcOf(g)]}</button>`;
    else if(psn&&g.np&&!(st&&st.state==='run'))body+=`<button class="btn ghost" data-a="psntr" style="width:100%;margin-bottom:14px">Ricarica i trofei dal PSN</button>`;
  }else if(tab==='roadmap'){
    body=(loading[g.id]&&loading[g.id].state==='run'?'<div class="box gen"><h3>Carico i trofei…</h3><span class="bar"><i class="run"></i></span></div>':'')+roadmapView(g);
  }else if(tab==='info'){
    body=`<div class="box form">
      <label>Titolo<input data-f="title" value="${esc(g.title)}" autocomplete="off"></label>
      <label>Stato<select data-f="status">${Object.entries(ST).map(([k,v])=>`<option value="${k}"${g.status===k?' selected':''}>${v}</option>`).join('')}</select></label>
      <label>Priorità<select data-f="prio">${Object.entries(PR).map(([k,v])=>`<option value="${k}"${g.prio===+k?' selected':''}>${v}</option>`).join('')}</select></label>
      ${objBox(g)}
      ${ptOf(g)?'':`<label>Ore già giocate<input type="number" inputmode="numeric" min="0" data-f="played" value="${g.played||''}"></label>`}
      ${(()=>{const pt=ptOf(g);return pt?`<div class="ptbox"><b>${fmtDur(pt.s)}</b><span>di gioco secondo ${srcOf(g)==='psn'?'il PSN':PLAT_LBL[srcOf(g)]}${pt.n?` · avviato ${pt.n} volt${pt.n===1?'a':'e'}`:''}${pt.l?` · ultima volta ${fmtDate(Date.parse(pt.l))}`:''}</span>${g.hours?`<small>${Math.round(pt.s/3600)} h giocate in tutto. Per il platino di solito ne servono circa ${g.hours}.</small>`:''}</div>`:g.np&&auth?`<p class="hint">${ptErr?esc(ptErr):'Le ore di gioco arrivano dal PSN al prossimo aggiornamento (solo giochi PS4 e PS5 usati da quando esiste il conteggio).'}</p>`:''})()}
      <label class="cb"><input type="checkbox" data-f="online"${g.online?' checked':''}> Ci sono trofei online</label>
    </div>
    <div class="box"><button class="btn danger" data-a="delg">${delAsk?'Tocca di nuovo per toglierlo dalla lista':'Togli questo gioco dalla lista'}</button>${g.np?'<p class="hint">Se lo togli, al prossimo aggiornamento dal PSN tornerà nella lista.</p>':''}</div>`;
  }else{
    const qq=s=>encodeURIComponent(s),tt=(g.guide&&g.guide.title)||g.title;
    body=`${shareKey(g)&&auth?gameVideos(g):''}<div class="box"><h3>Guide al platino</h3><div class="links">
      <a href="${g.guide&&g.guide.url?esc(g.guide.url):`https://www.powerpyx.com/?s=${qq(tt)}`}" target="_blank" rel="noopener">PowerPyx</a>
      <a href="https://psnprofiles.com/search/guides?q=${qq(tt)}" target="_blank" rel="noopener">PSNProfiles</a>
      <a href="${esc(ytSearch(ytGame(g)+' platinum trophy guide'))}" target="_blank" rel="noopener">YouTube</a>
      <a href="https://www.google.com/search?q=${qq(g.title+' guida trofei platino')}" target="_blank" rel="noopener">Google</a></div></div>
    <div class="box"><h3>Le mie note sul gioco</h3><textarea data-f="notes" rows="7" placeholder="Es. trofei da fare prima del capitolo 5, impostazioni consigliate, ordine delle cose da fare…">${esc(g.notes)}</textarea>
      ${shareKey(g)&&auth?notePub(g,null):`<p class="hint">${shareKey(g)?'Entra con il tuo account per condividere le note.':'Le note dei giochi aggiunti a mano restano solo tue.'}</p>`}</div>
    ${shareKey(g)&&auth?communityNotes(g,null):''}${pricesBox(g.title,(g.xe||{}).appid,srcOf(g))}
    <div class="box"><h3>Link salvati</h3>${g.links.map(l=>`<div class="lk"><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.name||l.url)}</a><button class="x" data-a="dell" data-t="${esc(l.id)}" aria-label="Elimina link">×</button></div>`).join('')||'<p class="hint">Nessun link salvato. Incolla qui il link della guida che segui.</p>'}
      <form id="flk"><input id="lkn" placeholder="Nome (es. Guida PowerPyx)" autocomplete="off"><input id="lku" type="url" placeholder="https://…" required autocomplete="off"><button class="btn">Salva link</button></form></div>`;
  }
  $('#vDet').morph=`<div class="dh">${img(g.icon)?`<div class="bgimg" style="background-image:url('${img(g.icon)}')"></div>`:''}<button class="back" data-a="back">‹ ${({stat:'Statistiche',classifica:'Community',profilo:'Profilo',utente:'Indietro'})[detFrom]||'Giochi'}</button><div class="dtop">${img(g.icon)?`<img src="${img(g.icon)}" alt="">`:''}<div><h2 id="dt">${esc(verTitle(g,vers(g)))}</h2>${g.platform?`<small>${esc(g.platform.replace(',',' · '))}${g.np?' · dal PSN':''}</small>`:''}</div></div><div class="big"><b>${hidProg(g)?'–':p+'%'}</b><span>${hidProg(g)?`${t} trofei · progressi privati su Steam`:`${t?`${d} di ${t} trofei · `:''}${ST[g.status]}`}</span></div><div class="bar${g.status==='plat'?' goldbar':''}"><i style="width:${p}%"></i></div><div class="tcs">${by}</div>${g.status==='plat'?`<button class="btn ghost sm" data-a="platcard" data-v="${esc(g.id)}" style="margin-top:12px">${ic('photo')}Card del platino da condividere</button>`:''}</div>${verSwitch(g)}
  <nav class="tabs">${[['trofei','Trofei'],['roadmap','Roadmap'],['info','Info'],['note','Guide']].map(([k,v])=>`<button aria-pressed="${tab===k}" data-a="tab" data-v="${k}">${v}</button>`).join('')}</nav>${body}`;
}

/* ---------- roadmap: ordine consigliato per il platino ---------- */
const LR='platini-roadmap-v1';
let rmPrefs=null;try{rmPrefs=JSON.parse(localStorage.getItem(LR)||'null')}catch(e){}
// "Cap. 3 · Vice City" accanto al trofeo, se la tappa non lo dice già
function whenTag(g,x,st){
  const w=whenOf(g,x),L=[];if(w.a||x.done||st.key==='final'||st.key==='plat'||RX.story.test(x.desc))return '';
  const over=!g.trophies.some(y=>whenOf(g,y).a&&!y.done); // storia finita: è già tutto sbloccato
  if(over);else if(w.c>1&&st.key!=='chap')L.push('dal capitolo '+w.c);else if(w.m>1)L.push('dalla missione '+w.m);else if(w.f&&st.key!=='after')L.push('dopo la storia');
  if(w.z&&st.n!==w.z)L.push(w.z);
  return L.length?`<small class="wt">${esc(L.join(' · '))}</small>`:'';
}
let rmEdit=null,rmAsk=null;
function savedSteps(g){
  const R=g.rmap,byId=Object.fromEntries(g.trophies.map(x=>[x.id,x])),used=new Set();
  const steps=R.steps.map(st=>({key:st.key,n:st.n,items:st.ids.map(id=>{const x=byId[id];if(x)used.add(id);return x}).filter(Boolean)}));
  const fresh=g.trophies.filter(x=>!used.has(x.id)&&(R.prefs.dlc||isBase(x))&&x.type!=='platino');
  if(fresh.length){const pi=steps.findIndex(st=>st.key==='plat');steps.splice(pi<0?steps.length:pi,0,{key:'nuovi',items:fresh})}
  return steps.filter(st=>st.items.length);
}
function prefLabel(P){
  const lbl={story:'seguendo la storia',easy:'dal più facile',long:'prima le cose lunghe',hard:'prima le più difficili'}[P.style]||'';
  return `<b>${lbl}</b>${P.miss==='first'?', mancabili subito':''}${P.online==='first'?', online per primi':P.online==='last'?', online alla fine':''}${P.dlc?', DLC inclusi':''}`;
}
function roadmapView(g){
  if(!g.trophies.length)return `<div class="box"><p class="hint">${g.np?'Sto caricando i trofei: la roadmap arriva appena sono pronti.':'Appena ci sono i trofei di questo gioco arriva anche la roadmap.'}</p></div>`;
  const saved=!!g.rmap;
  if(!saved&&!rmPrefs)return `<div class="box"><h3>La tua roadmap</h3><p class="hint">Prima di creare l'ordine dei trofei rispondi a qualche domanda su come ti piace platinare: la roadmap si adatta a te.</p><button class="btn" data-a="rmprefs">Rispondi (30 secondi)</button></div>`;
  const P=saved?g.rmap.prefs:rmPrefs,steps=saved?savedSteps(g):buildRoadmap(g,P),edit=saved&&rmEdit===g.id;
  const all=steps.reduce((a,st)=>a+st.items.length,0),done=steps.reduce((a,st)=>a+st.items.filter(x=>x.done).length,0);
  const head=saved
    ?`<div class="box rmsaved"><h3>Roadmap salvata</h3><p class="hint">Salvata il ${fmtDate(g.rmap.saved)} · ordine ${prefLabel(P)}. ${done}/${all} trofei fatti.${auth?' La ritrovi su tutti i tuoi dispositivi.':''}</p>${g.rmap.v>=3?'':'<p class="hint"><b>L\'ordine è stato migliorato.</b> Questa roadmap è quella vecchia: tocca "Rifai" per avere la nuova.</p>'}
      <div class="row"><button class="btn ${edit?'':'ghost '}sm" data-a="rmedit">${edit?ic('check')+'Fine modifiche':ic('edit')+'Cambia l\'ordine'}</button><button class="btn ghost sm" data-a="rmcopy">${ic('copy')}Copia come testo</button></div>
      <div class="row"><button class="btn ghost sm" data-a="rmredo">${rmAsk==='redo'?'Tocca di nuovo: rifaccio l\'ordine':ic('refresh')+'Rifai con le preferenze attuali'}</button><button class="btn ghost sm" data-a="rmdel">${rmAsk==='del'?'Tocca di nuovo per eliminarla':'Elimina il salvataggio'}</button></div></div>`
    :`<p class="hint">Ordine pensato ${prefLabel(P)}. <button data-a="rmprefs" style="color:var(--blue2);font-weight:700;padding:0;text-decoration:underline">Cambia preferenze</button></p>
      <button class="btn" data-a="rmsave" style="width:100%;margin-bottom:12px">${ic('save')}Salva questa roadmap</button>`;
  let n=0;
  return head+`<div class="rm">${steps.map((st,si)=>{n++;const [t,d]=stepInfo(st);const dn=st.items.filter(x=>x.done).length,al=st.items.length,ok=dn===al;
    const fold=ok&&!edit; // le tappe finite restano chiuse: si aprono toccandole
    return `<${fold?'details':'div'} class="rs${fold?' done':''}"><${fold?'summary':'div'} class="rsh"><span class="rsn">${ok?ic('check'):n}</span><div><b>${esc(t)}</b><small>${fold?'Fatta':esc(d)} · ${dn}/${al}</small></div></${fold?'summary':'div'}>
    ${st.items.map(x=>edit
      ?`<div class="rsi${x.done?' ok':''}"><i class="dot t-${x.type}"></i><span>${esc(vName(g,x))}</span><button class="mv" data-a="rmmv" data-t="${esc(x.id)}" data-v="-1" aria-label="Sposta su">↑</button><button class="mv" data-a="rmmv" data-t="${esc(x.id)}" data-v="1" aria-label="Sposta giù">↓</button></div>`
      :`<div class="rsi${x.done?' ok':''}" data-a="tr" data-t="${esc(x.id)}" role="button" tabindex="0">${img(vIcon(g,x))?`<span class="tiw sm"><img class="ti" src="${img(vIcon(g,x))}" alt="" loading="lazy">${cup(x.type,'gem')}</span>`:cup(x.type,'cupi')}<span>${esc(vName(g,x))}${vDesc(g,x)?`<small>${esc(x.desc)}</small>`:''}${veiled(g,x)?svBtn(x):''}${whenTag(g,x,st)}</span>${x.miss?'<em style="color:var(--err)">mancabile</em>':''}${x.rate!=null?`<em>${fmtRate(x.rate)}%</em>`:''}</div>`).join('')}</${fold?'details':'div'}>`}).join('')}</div>
  ${edit?'<p class="hint">Usa ↑ e ↓ per spostare i trofei, anche da una tappa all\'altra. Le modifiche si salvano da sole.</p>':''}
  <p class="hint">${g.guide&&g.guide.when&&Object.keys(g.guide.when).length?'Capitoli, zone e ordine vengono dalla guida di '+srcName(g.guide)+', la percentuale da quanti giocatori hanno il trofeo.':'Per questo gioco non ho una guida: l\'ordine viene dalle descrizioni dei trofei e da quanti giocatori li hanno.'} È un aiuto, non una regola.${g.guide&&g.guide.url?` Per l'ordine scritto da un esperto guarda la <a href="${esc(g.guide.url)}" target="_blank" rel="noopener">roadmap di ${srcName(g.guide)}</a>.`:''}</p>`;
}
function saveRoadmap(g,P){
  const steps=buildRoadmap(g,P).map(st=>({key:st.key,...(st.n?{n:st.n}:{}),ids:st.items.map(x=>x.id)}));
  g.rmap={v:3,saved:Date.now(),prefs:{...P},steps};upd(g);
}
function moveRm(g,id,dir){
  const S=g.rmap.steps;
  // tiene allineati i passi salvati con quelli mostrati (trofei nuovi compresi)
  const shown=savedSteps(g);S.length=0;shown.forEach(st=>S.push({key:st.key,...(st.n?{n:st.n}:{}),ids:st.items.map(x=>x.id)}));
  const si=S.findIndex(st=>st.ids.includes(id));if(si<0)return;
  const ids=S[si].ids,ii=ids.indexOf(id),j=ii+dir;
  if(j>=0&&j<ids.length){[ids[ii],ids[j]]=[ids[j],ids[ii]]}
  else if(dir<0&&si>0){ids.splice(ii,1);S[si-1].ids.push(id)}
  else if(dir>0&&si<S.length-1){ids.splice(ii,1);S[si+1].ids.unshift(id)}
  else return;
  g.rmap.steps=S.filter(st=>st.ids.length);upd(g);
}
function roadmapText(g){
  const steps=savedSteps(g);let n=0;
  return `Roadmap platino: ${g.title}\n`+steps.map(st=>{n++;const [t]=stepInfo(st);return `\n${n}. ${t}\n`+st.items.map(x=>`  ${x.done?'✅':'⬜'} ${vName(g,x)}${x.miss?' (mancabile)':''}`).join('\n')}).join('\n')+'\n\nCreata con Phantom Trophy · https://platini-ps5.vercel.app';
}
function openRmPrefs(){
  const P=rmPrefs||{style:'story',miss:'first',online:'first',dlc:false};
  const q=(name,opts)=>`<div class="opt">${opts.map(([v,t,d])=>`<label><input type="radio" name="${name}" value="${v}"${String(P[name])===String(v)?' checked':''}><span>${t}<small>${d}</small></span></label>`).join('')}</div>`;
  $('#miscBody').innerHTML=`<i class="grab"></i><h2>Come ti piace platinare?</h2>
  <form id="frm" style="display:grid;gap:14px">
  <h3>1. Da dove vuoi partire?</h3>${q('style',[['story','Seguendo la storia','Prima giochi, poi sistemi il resto'],['easy','Dal più facile','Tanti trofei subito, i difficili alla fine'],['long','Prima le cose lunghe','Zone, collezionabili e missioni secondarie'],['hard','Prima i più difficili','Quelli che hanno in meno giocatori, poi il resto']])}
  <h3>2. Trofei mancabili?</h3>${q('miss',[['first','Subito (consigliato)','Così non rischi di perderli'],['mix','Quando capitano','Nell\'ordine normale']])}
  <h3>3. Trofei online?</h3>${q('online',[['first','Per primi','I server potrebbero chiudere'],['mix','Quando capitano',''],['last','Alla fine','']])}
  <h3>4. DLC?</h3>${q('dlc',[['false','Solo il gioco base','Quello che serve per il platino'],['true','Includi anche i DLC','Per il 100%']])}
  <div class="row"><button type="button" class="btn ghost" data-a="mclose">Annulla</button><button class="btn">Crea la roadmap</button></div></form>`;
  $('#miscSheet').hidden=false;
}

/* ---------- stasera fai questo ---------- */
const RM_DEFAULT={style:'story',miss:'first',online:'first',dlc:false};
function nextList(){
  const L=heads(owned()).filter(g=>g.status!=='plat'&&g.trophies.length&&!hidProg(g)&&g.trophies.some(x=>!x.done&&isBase(x)));
  const last=g=>{const p=ptOf(g);return Math.max(p&&p.l?Date.parse(p.l):0,Date.parse(g.psnUpdated||'')||0,g.updated||0)};
  L.sort((a,b)=>(b.status==='corso')-(a.status==='corso')||last(b)-last(a));
  const out=[];
  for(const g of L){
    const steps=g.rmap?savedSteps(g):buildRoadmap(g,rmPrefs||RM_DEFAULT);
    for(const st of steps){const x=st.items.find(t=>!t.done&&t.type!=='platino');if(x){out.push({g,x,st});break}}
    if(out.length>=8)break;
  }
  return out;
}
function nextCard(){
  const N=nextList();if(!N.length)return '';
  const it=N[nextIdx%N.length],{g,x}=it,[t]=stepInfo(it.st);
  return `<div class="nextc"><div class="nch"><span>Stasera fai questo</span>${N.length>1?`<button data-a="nextother">Un altro ›</button>`:''}</div>
  <button class="ncb" data-a="nexttr" data-id="${esc(g.id)}" data-t="${esc(x.id)}">${img(vIcon(g,x))?`<span class="tiw"><img class="ti" src="${img(vIcon(g,x))}" alt="">${cup(x.type,'gem')}</span>`:cup(x.type,'cupl')}
  <span class="ncx"><small>${esc(g.title)} · ${g.rmap?'dalla tua roadmap':'tappa'}: ${t}</small><b>${esc(vName(g,x))}</b>${veiled(g,x)?'<em>Toccalo per scoprirlo.</em>':x.desc?`<em>${esc(x.desc)}</em>`:''}<span class="tags">${x.miss?'<em class="m">Mancabile</em>':''}${x.rate!=null?`<em>${fmtRate(x.rate)}% dei giocatori</em>`:''}</span></span></button></div>`;
}

/* ---------- lista desideri ---------- */
function wishHead(){
  return `<div class="box wishh"><h3>Lista desideri</h3><p class="hint">I giochi che vuoi platinare in futuro. Per ognuno cerco nelle guide la difficoltà e le ore stimate, così scegli il prossimo.</p><button class="btn" data-a="newwish">+ Aggiungi un desiderio</button></div>`;
}
const wishBusy=new Set();
async function wishFetch(L){
  for(const g of L){
    if(g.guide&&g.guide.wish&&g.diffSrc&&Date.now()-(g.guide.at||0)<14*86400000)continue;
    if(wishBusy.has(g.id))continue;wishBusy.add(g.id);
    api('/api/guide?name='+encodeURIComponent(g.title)).then(r=>{
      const g2=games[g.id];if(!g2)return;
      g2.guide={when:(g2.guide||{}).when,title:(g2.guide||{}).title,wish:true,at:Date.now(),found:!!r.found,url:r.url||(g2.guide||{}).url||'',difficulty:r.difficulty??null,hours:r.hours||null};
      if(r.hours&&wishHours(r.hours)){g2.hours=wishHours(r.hours);g2.hoursSrc='guide'}
      if(!r.found){const c=catFind(g2.title);if(c&&!g2.hours){g2.hours=c.h;g2.hoursSrc='cat'}}
      autoDiff(g2);
      upd(g2);if(view==='giochi')renderList();else if(view==='det'&&open===g2.id)renderDet();
    }).catch(()=>{}).finally(()=>wishBusy.delete(g.id));
  }
}

/* ---------- video: ricerca precisa su YouTube e video consigliati dai giocatori ----------
   Cercando si usa il nome con cui i video si chiamano davvero: gioco abbreviato e nome inglese del trofeo tra virgolette. */
const ytSearch=q=>'https://www.youtube.com/results?search_query='+encodeURIComponent(q);
const NUMR={II:2,III:3,IV:4,V:5,VI:6,VII:7,VIII:8,IX:9};
function ytGame(g){
  const t=((g.guide&&g.guide.title)||g.title).replace(/[™®©]/g,'').replace(/^(Trofei|Trophies)( di| per| of)?\s+/i,'').replace(/\s*[:–-]?\s*\(?\b(PlayStation\s*[45]|PS[45])(\s+Edition)?\)?/gi,'').replace(/\s+(Trophies|Trophy Set)$/i,'').replace(/\s+/g,' ').trim();
  return /^Grand Theft Auto/i.test(t)?t.replace(/^Grand Theft Auto/i,'GTA').replace(/\s(II|III|IV|V|VI)\b/,(m,n)=>' '+NUMR[n]):t;
}
const ytName=s=>String(s||'').replace(/["“”]/g,'').trim();
const vidsOf=(g,tid)=>{const c=notesCache[shareKey(g)];return ((c&&c.data.videos)||{})[tid]||[]};
const vidMsg={},vidDraft={},vidBusy={};
const vidKey=(g,tid)=>g.id+'|'+tid;
const vidUrl=v=>`https://youtu.be/${encodeURIComponent(v.id)}${v.s?'?t='+(+v.s):''}`;
function vidCard(v,tid,mini){
  const m=v.s?` · dal minuto ${Math.floor(v.s/60)}:${String(v.s%60).padStart(2,'0')}`:'';
  return `<div class="vid"><a href="${esc(vidUrl(v))}" target="_blank" rel="noopener"><span class="vth"><img src="https://i.ytimg.com/vi/${encodeURIComponent(v.id)}/mqdefault.jpg" alt="" loading="lazy">${ic('play')}</span><span><b>${esc(v.title||'Video su YouTube')}</b><small>${esc(v.channel)}${m}</small>${v.by?`<small>Consigliato da ${v.mine?'te':esc(v.by)}</small>`:''}</span></a>
  ${mini?'':`<div class="vac"><button data-a="vidup" data-v="${esc(v.id)}" data-t="${esc(tid)}" aria-pressed="${!!v.liked}">👍 Mi è servito · ${v.up}</button>${v.mine?`<button data-a="viddel" data-v="${esc(v.id)}" data-t="${esc(tid)}">Togli</button>`:`<button data-a="vidrep" data-v="${esc(v.id)}" data-t="${esc(tid)}" aria-label="Segnala il video">${ic('flag')}</button>`}</div>`}</div>`;
}
function videoBox(g,x){
  const L=vidsOf(g,x.id),k=vidKey(g,x.id),what=g.np||!extOf(g)?'trophy':'achievement',en=ytName(x.nameEn||x.name),it=ytName(x.name),can=!!shareKey(g)&&!!auth,m=vidMsg[k];
  return `<div class="box vids" data-vids="${esc(x.id)}"><h3>Video</h3>
  ${L.length?`<p class="hint">Consigliati dagli altri giocatori.</p>${L.map(v=>vidCard(v,x.id)).join('')}`:''}
  <a class="btn${L.length?' ghost':''}" href="${esc(ytSearch(`${ytGame(g)} "${en}" ${what}`))}" target="_blank" rel="noopener">${ic('play')}Cerca su YouTube</a>
  ${it&&it!==en?`<a class="btn ghost" href="${esc(ytSearch(`${ytGame(g)} trofeo ${it}`))}" target="_blank" rel="noopener">Cerca video in italiano</a>`:''}
  ${can?`<form id="fvid" data-t="${esc(x.id)}"><label>Hai trovato un video utile?<input id="vlink" type="url" inputmode="url" placeholder="Incolla qui il link di YouTube" autocomplete="off" value="${esc(vidDraft[k]||'')}"></label><button class="btn ghost"${vidBusy[k]?' disabled':''}>${vidBusy[k]?'Un momento…':'Consiglialo a tutti'}</button></form>`:shareKey(g)?'<p class="hint">Entra con il tuo account per vedere e consigliare i video migliori.</p>':''}
  ${m?`<p class="hint vmsg${m.err?' perr':''}" role="status">${esc(m.t)}</p>`:''}</div>`;
}
// ridisegna solo i video: la nota che stai scrivendo non si tocca
function vidDraw(g,tid){
  const x=g.trophies.find(t=>t.id===tid);if(!x||open!==g.id)return;
  document.querySelectorAll('#trBody [data-vids]').forEach(e=>{if(e.dataset.vids===tid)e.outerHTML=videoBox(g,x)});
}
function vidSet(g,videos){const K=shareKey(g),c=notesCache[K];if(c)c.data={...c.data,videos};else notesCache[K]={at:Date.now(),data:{game:[],trophies:{},videos}}}
async function vidAdd(g,tid,link){
  const k=vidKey(g,tid);if(vidBusy[k]||!link.trim())return;
  vidBusy[k]=1;vidDraft[k]=link;delete vidMsg[k];vidDraw(g,tid);
  try{
    const r=await api('/api/social?action=addvideo',{body:{np:shareKey(g),tid,link}});vidSet(g,r.videos);delete vidDraft[k];
    vidMsg[k]={t:r.dup?(r.mine?'Questo video lo avevi già consigliato tu.':'Questo video c\'è già. Grazie lo stesso: ho aggiunto il tuo "Mi è servito".'):'Pubblicato, grazie! Ora lo vedono tutti gli iscritti.'};
  }catch(e){vidMsg[k]={t:e.message,err:1}}
  delete vidBusy[k];vidDraw(g,tid);
}
// tutti i video del gioco in un posto solo (scheda Guide)
function gameVideos(g){
  const c=notesCache[shareKey(g)];if(!c)return '';
  const T=g.trophies.filter(x=>vidsOf(g,x.id).length),S=T.filter(x=>!veiled(g,x)),hid=T.length-S.length;
  return `<div class="box vids"><h3>Video consigliati dai giocatori${S.length?` <small class="hint">${S.length} trofe${S.length===1?'o':'i'}</small>`:''}</h3>
  ${S.length?S.map(x=>`<div class="vtr"><button data-a="tr" data-t="${esc(x.id)}">${cup(x.type,'cupi')}<b>${esc(x.name)}</b>${x.done?'<small>✓ fatto</small>':''}</button>${vidCard(vidsOf(g,x.id)[0],x.id,1)}${vidsOf(g,x.id).length>1?`<button class="vmore" data-a="tr" data-t="${esc(x.id)}">${vidsOf(g,x.id).length===2?'Vedi un altro video':`Vedi altri ${vidsOf(g,x.id).length-1} video`}</button>`:''}</div>`).join(''):`<p class="hint">Ancora nessun video. Apri un trofeo e incolla il link di quello che ti è servito.</p>`}
  ${hid?`<p class="hint">Ce ne sono anche per ${hid} trofe${hid===1?'o segreto':'i segreti'}: li vedi dopo averli sbloccati.</p>`:''}</div>`;
}
/* ---------- scheda del trofeo ---------- */
let trOpen=null;
function openTrophy(id){
  const g=games[open];if(!g)return;const x=g.trophies.find(t=>t.id===id);if(!x)return;
  trOpen=id;
  const qq=s=>encodeURIComponent(s);
  const tt=(g.guide&&g.guide.title)||g.title,en=x.nameEn||x.name;
  const pp=g.guide&&g.guide.url?`${g.guide.url}#:~:text=${qq(en)}`:`https://www.powerpyx.com/?s=${qq(tt+' trophy guide')}`;
  const dlc=!isBase(x)?(g.groups.find(r=>r.id===x.group)||{}).name:null;
  if(veiled(g,x)){ // ancora segreto: niente nome, descrizione, note o guide, che lo svelerebbero
    $('#trBody').innerHTML=`<i class="grab"></i>
  <div class="trh">${cup(x.type,'cupl')}<div><span class="tags"><em>${TY[x.type]}</em><em>Segreto</em></span><h2>Trofeo segreto</h2></div></div>
  <div class="box svbox"><h3>Vuoi scoprirlo?</h3><p class="hint">Nome e descrizione sono coperti per non rovinarti la storia.${x.rate!=null?` Lo ha ottenuto il <b>${fmtRate(x.rate)}%</b> dei giocatori.`:''}</p>
  ${x.miss?'<p class="hint" style="color:var(--err);font-weight:700">Attenzione: è mancabile. Conviene scoprirlo per non perderlo.</p>':''}<button class="btn" data-a="svela" data-t="${esc(x.id)}">${ic('lock')}Sblocca</button></div>
  <button class="btn ghost" data-a="trclose">Chiudi</button>`;$('#trSheet').hidden=false;return;
  }
  $('#trBody').innerHTML=`<i class="grab"></i>
  <div class="trh">${img(x.icon)?`<img src="${img(x.icon)}" alt="">`:`${cup(x.type,'cupl')}`}<div><span class="tags"><em>${TY[x.type]}</em>${x.hidden?'<em>Segreto</em>':''}${dlc!=null?`<em>DLC${dlc?' · '+esc(dlc):''}</em>`:''}</span><h2>${esc(x.name)}</h2>${x.nameEn&&x.nameEn!==x.name?`<small class="hint">${esc(x.nameEn)}</small>`:''}</div></div>
  <div class="box"><h3>Come si ottiene</h3><p style="margin:0;font-size:17px">${x.desc?esc(x.desc):'Nessuna descrizione.'}</p>
  ${x.rate!=null?`<p class="hint">Lo ha ottenuto il <b>${fmtRate(x.rate)}%</b> dei giocatori${x.rate<5?': è un trofeo raro.':'.'}</p>`:''}
  ${x.done?`<p class="hint" style="color:var(--ok)">✓ Ottenuto${x.date?' il '+fmtDate(x.date):''}</p>`:''}
  ${x.miss?'<p class="hint" style="color:var(--err);font-weight:700">Mancabile: fallo prima di andare avanti nella storia, controlla la guida.</p>':''}</div>
  ${videoBox(g,x)}
  <div class="box"><h3>La tua nota</h3><textarea id="trnote" rows="3" maxlength="2000" placeholder="Es. dove si trova, come l'hai fatto, a cosa stare attenti…">${esc((g.tnotes[x.id]||{}).t||'')}</textarea>
  ${shareKey(g)&&auth?notePub(g,x.id):''}</div>
  ${shareKey(g)&&auth?communityNotes(g,x.id):''}
  <a class="btn ghost" href="${esc(pp)}" target="_blank" rel="noopener">Guida scritta su ${srcName(g.guide)}</a>
  <div class="row"><button class="btn ghost" data-a="trmiss">${x.miss?'Togli "mancabile"':'Segna come mancabile'}</button>${g.np||extOf(g)?'':`<button class="btn ghost" data-a="trtog">${x.done?'Segna come non ottenuto':'Segna come ottenuto'}</button>`}</div>
  <button class="btn ghost" data-a="trclose">Chiudi</button>`;
  $('#trSheet').hidden=false;
}

/* ---------- statistiche ---------- */
function renderStats(){
  const A=owned(),L=heads(A),el=$('#vStat'); // A: ogni lista trofei; L: un gioco solo per PS4 e PS5
  if(!L.length){el.morph='<div class="empty"><h3>Ancora nessun dato</h3><p>Collega PlayStation, Steam o Xbox: qui vedrai i tuoi progressi.</p></div>';return}
  const pl=A.filter(g=>g.status==='plat').length;
  const tot=A.reduce((a,g)=>a+psnEarned(g),0);
  const pace=myPace(),near=L.filter(g=>g.status!=='plat'&&g.status!=='desideri'&&leftH(g,pace)).sort((a,b)=>prog(b)-prog(a)).slice(0,5),left=near.reduce((a,g)=>a+leftH(g,pace),0);
  const ptL=L.map(g=>[g,ptOf(g)]).filter(x=>x[1]&&x[1].s>0).sort((a,b)=>b[1].s-a[1].s),ptTot=ptL.reduce((a,x)=>a+x[1].s,0);
  const topP=ptL.slice(0,8).map(([g,pt])=>`<button class="br brl" data-a="open" data-id="${esc(g.id)}" aria-label="Apri ${esc(g.title)}"><span class="t">${esc(g.title)}</span><span class="bar"><i style="width:${Math.round(pt.s/ptL[0][1].s*100)}%"></i></span><em>${Math.round(pt.s/3600)} h ›</em></button>`).join('');
  const platPt=ptL.filter(x=>x[0].status==='plat'),avgPlat=platPt.length?Math.round(platPt.reduce((a,x)=>a+x[1].s,0)/platPt.length/3600):0;
  const cand=L.filter(g=>g.status!=='plat'&&cnt(g)[1]).sort((a,b)=>prog(b)-prog(a))[0];
  const tcount=k=>{let d=0,t=0;const map={platino:'platinum',oro:'gold',argento:'silver',bronzo:'bronze'}[k];for(const g of A){if(g.np){t+=+(g.defined||{})[map]||0;d+=+(g.earned||{})[map]||0}else{const a=g.trophies.filter(x=>x.type===k);t+=a.length;d+=a.filter(x=>x.done).length}}return [d,t]};
  const byT=Object.keys(TY).map(k=>{const [d,t]=tcount(k);return `<div class="br"><span class="t">${cup(k,'cupi')}${TY[k]}</span><span class="bar"><i style="width:${t?d/t*100:0}%"></i></span><em>${d}/${t}</em></div>`}).join('');
  const byG=[...L].filter(g=>g.status!=='plat'&&prog(g)>0).sort((a,b)=>prog(b)-prog(a)).slice(0,15).map(g=>`<button class="br brl" data-a="open" data-id="${esc(g.id)}" aria-label="Apri ${esc(g.title)}"><span class="t">${esc(g.title)}</span><span class="bar"><i style="width:${prog(g)}%"></i></span><em>${prog(g)}% ›</em></button>`).join('');
  let nx='';
  if(cand){const [d,t]=cnt(cand),m=cand.trophies.filter(x=>x.miss&&!x.done).length;
    nx=`<div class="box next"><h3>Il platino più vicino</h3><p><b>${esc(cand.title)}</b>: sei al ${prog(cand)}%, mancano ${t-d} trofe${t-d===1?'o':'i'}${leftH(cand,pace)?` e circa ${nOf(leftH(cand,pace),'ora','ore')}`:''}.${m?` Attento: ${m} mancabil${m===1?'e':'i'} ancora da fare.`:''}</p><button class="btn sm" style="justify-self:start" data-a="open" data-id="${esc(cand.id)}">Apri il gioco</button></div>`}
  const s=auth&&auth.stats;
  el.morph=`<div class="hero"><b>${pl}</b><span>${pl===1?'platino ottenuto':'platini ottenuti'}</span></div>
  <div class="kp"><div><b>${tot}</b><span>trofei presi</span></div><div><b>${left?left.toLocaleString('it-IT'):'–'}</b><span>${near.length===1?'ore al platino più vicino':near.length?`ore ai ${near.length} platini più vicini`:'ore ai prossimi platini'}</span></div><div><b>${s?s.points.toLocaleString('it-IT'):L.length}</b><span>${s?'punti trofeo':'giochi in lista'}</span></div></div>
  ${nx}
  <div class="box"><h3>Trofei per tipo</h3>${byT}</div>
  ${ptTot?`<div class="box"><h3>Ore di gioco</h3><div class="kp" style="margin:0 0 10px"><div><b>${Math.round(ptTot/3600).toLocaleString('it-IT')}</b><span>ore in totale</span></div><div><b>${avgPlat||'–'}</b><span>ore medie per platino</span></div><div><b>${ptL.length}</b><span>giochi con ore</span></div></div>${topP}</div>`:''}
  ${byG?`<div class="box"><h3>Platini in corso</h3>${byG}</div>`:''}`+statsExtra(A);
  syncBadges();
}

/* ---------- traguardi ---------- */
const BADGES=[
  {id:'plat1',icon:'🏆',name:'Primo platino',desc:'Il primo non si scorda mai',t:c=>c.plat>=1},
  {id:'plat10',icon:'🥉',name:'Cacciatore',desc:'10 platini',t:c=>c.plat>=10},
  {id:'plat25',icon:'🥈',name:'Veterano',desc:'25 platini',t:c=>c.plat>=25},
  {id:'plat50',icon:'🥇',name:'Leggenda',desc:'50 platini',t:c=>c.plat>=50},
  {id:'plat100',icon:'👑',name:'Mito',desc:'100 platini',t:c=>c.plat>=100},
  {id:'tr1000',icon:'🎯',name:'Mille trofei',desc:'1.000 trofei presi',t:c=>c.total>=1000},
  {id:'tr5000',icon:'💠',name:'Collezionista',desc:'5.000 trofei presi',t:c=>c.total>=5000},
  {id:'rare',icon:'💎',name:'Ultra raro',desc:'Un platino che ha meno del 5% dei giocatori',t:c=>c.rarest!=null&&c.rarest<5},
  {id:'rare1',icon:'🔮',name:'Élite',desc:'Un platino che ha meno dell\'1% dei giocatori',t:c=>c.rarest!=null&&c.rarest<1},
  {id:'fast',icon:'⚡',name:'Lampo',desc:'Un platino in meno di 7 giorni',t:c=>c.fastest!=null&&c.fastest<7},
  {id:'h100',icon:'⏱️',name:'Maratoneta',desc:'100 ore su un solo gioco',t:c=>c.maxH>=100},
  {id:'h1000',icon:'🕹️',name:'Mille ore',desc:'1.000 ore di gioco in tutto',t:c=>c.totH>=1000},
  {id:'verified',icon:'✅',name:'Verificato',desc:'Almeno un account collegato e verificato',t:c=>c.verified},
];
function platDate(g){const p=g.trophies.find(x=>x.type==='platino'&&x.done&&x.date);return p?Date.parse(p.date):(g.status==='plat'&&g.psnUpdated?Date.parse(g.psnUpdated):null)}
function badgeCtx(){
  const L=owned(),pl=L.filter(g=>g.status==='plat'),s=auth&&auth.stats;
  let rarest=null,fastest=null;
  for(const g of pl){
    const p=g.trophies.find(x=>x.type==='platino');
    if(p&&p.rate!=null&&(rarest==null||p.rate<rarest))rarest=p.rate;
    const ds=g.trophies.filter(x=>x.done&&x.date).map(x=>Date.parse(x.date)).filter(Boolean);
    if(p&&p.date&&ds.length){const d=(Date.parse(p.date)-Math.min(...ds))/86400000;if(fastest==null||d<fastest)fastest=d}
  }
  const hs=heads(L).map(g=>{const p=ptOf(g);return p?p.s/3600:0});
  return {plat:s?s.plat:pl.length,total:s?s.total:L.reduce((a,g)=>a+psnEarned(g),0),rarest,fastest,maxH:Math.max(0,...hs),totH:hs.reduce((a,b)=>a+b,0),verified:!!(auth&&auth.user.verified),platGames:pl};
}
function myBadges(){const c=badgeCtx();return BADGES.map(b=>({...b,on:!!b.t(c)}))}
let badgeSent='';
async function syncBadges(){
  if(!auth)return;
  const ids=myBadges().filter(b=>b.on).map(b=>b.id),k=JSON.stringify(ids);
  try{badgeSent=badgeSent||localStorage.getItem('platini-bdg:'+auth.user.accountId)||''}catch(e){}
  if(k===badgeSent)return;
  try{await api('/api/me?action=badges',{body:{badges:ids}});badgeSent=k;localStorage.setItem('platini-bdg:'+auth.user.accountId,k)}catch(e){}
}

/* ---------- statistiche in più: traguardi, calendario, immagine ---------- */
const MESI=['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
function statsExtra(L){
  const B=myBadges(),on=B.filter(b=>b.on).length;
  const pl=L.filter(g=>g.status==='plat').map(g=>[g,platDate(g)]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]);
  const by={};for(const [g,d] of pl){const x=new Date(d),k=x.getFullYear()+'-'+String(x.getMonth()).padStart(2,'0');(by[k]=by[k]||[]).push(g)}
  let lastY='';
  const cal=Object.keys(by).sort().reverse().map(k=>{const [y,m]=k.split('-');const head=y!==lastY?`<div class="yr">${y} <small>${pl.filter(x=>new Date(x[1]).getFullYear()===+y).length} platini</small></div>`:'';lastY=y;
    return head+`<div class="mo"><span>${MESI[+m]}</span><div>${by[k].map(g=>`<button class="mi" data-a="open" data-id="${esc(g.id)}" title="${esc(g.title)}">${img(g.icon)?`<img src="${img(g.icon)}" alt="${esc(g.title)}" loading="lazy">`:`<i class="gi"></i>`}<small>${esc(g.title)}</small></button>`).join('')}</div></div>`}).join('');
  return `<div class="box"><h3>Traguardi <small class="hint">${on}/${B.length}</small></h3><div class="bdg">${B.map(b=>`<div class="bd${b.on?' on':''}"><i>${b.icon}</i><b>${b.name}</b><small>${b.desc}</small></div>`).join('')}</div></div>
  ${cal?`<div class="box"><h3>I tuoi platini nel tempo</h3><div class="cal">${cal}</div></div>`:''}
  <button class="btn ghost" data-a="wrapped" style="width:100%;margin-bottom:14px">${ic('photo')}Crea l'immagine da condividere</button>`;
}
/* Card di un platino, a tutto schermo per le storie (1080×1920). Il testo resta fuori dalle fasce coperte dai tasti di Instagram e TikTok. */
async function platCard(g){
  const old=$('#miscSheet').hidden;$('#miscBody').innerHTML='<i class="grab"></i><h2>Preparo la card…</h2><span class="bar"><i class="run"></i></span>';if(old)$('#miscSheet').hidden=false;
  const W=1080,H=1920,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d'),f=vers(g)[0]||g;
  try{await document.fonts.load('700 80px "Saira Condensed"');await document.fonts.load('600 40px Figtree')}catch(e){}
  const S='"Saira Condensed",sans-serif',F='Figtree,sans-serif',mid=W/2;
  const T=(t,px,y,col,font=S,w=700)=>{x.font=`${w} ${px}px ${font}`;x.fillStyle=col;x.textAlign='center';x.fillText(t,mid,y)};
  x.fillStyle='#050907';x.fillRect(0,0,W,H);
  const gl=x.createRadialGradient(mid,640,20,mid,640,900);gl.addColorStop(0,'#2a6b48');gl.addColorStop(.45,'#0f2a1c');gl.addColorStop(1,'#05090700');x.fillStyle=gl;x.fillRect(0,0,W,H);
  let sd=7;const rnd=()=>(sd=sd*16807%2147483647)/2147483647; // sempre gli stessi coriandoli
  for(let i=0;i<90;i++){const cx=rnd()*W,cy=rnd()*H*.8,cr=rnd()*6;if(cx>150&&cx<930&&cy>310)continue; // mai sopra la coppa e le scritte
    x.save();x.translate(cx,cy);x.rotate(cr);x.fillStyle=['#39ff88','#ffc940','#f0f5f2','#35c46b'][i%4]+'cc';x.fillRect(0,0,9+rnd()*9,18+rnd()*12);x.restore()}
  // coppa di platino, grande
  x.save();x.translate(mid-250,330);x.scale(5,5);const cg=x.createLinearGradient(0,18,0,81);cg.addColorStop(0,'#ffffff');cg.addColorStop(1,'#9fb4dd');x.fillStyle=cg;
  x.fill(new Path2D('M30 18h40v7h12c0 15-7 24-17 26-3 7-7 10-10 12v10h10v8H35v-8h10V63c-3-2-7-5-10-12-10-2-17-11-17-26h12zm0 14h-5c1 8 3 12 7 14-1-4-2-9-2-14zm40 0c0 5-1 10-2 14 4-2 6-6 7-14z'),'evenodd');x.restore();
  T(f.trophies.some(t=>t.type==='platino')||f.np?'PLATINO':'COMPLETATO',f.trophies.some(t=>t.type==='platino')||f.np?210:160,970,'#f2f6ff');
  // titolo del gioco, al massimo su due righe
  const name=verTitle(f,vers(f)).replace(/[™®©]/g,'').replace(/^(Trofei|Trophies)( di| per| of)? /,'').trim();let px=92,rows;
  for(;;){x.font=`700 ${px}px ${S}`;rows=[];let r='';for(const w of name.split(' ')){const t=r?r+' '+w:w;if(r&&x.measureText(t).width>900){rows.push(r);r=w}else r=t}rows.push(r);if(rows.length<3&&rows.every(r=>x.measureText(r).width<=900)||px<42)break;px-=4}
  let y=1080;for(const r of rows.slice(0,3)){T(r,px,y,'#ffffff');y+=px*1.08}
  const pt=f.trophies.find(t=>t.type==='platino'),p=ptOf(f),d=platDate(f),box=[];
  if(pt&&pt.rate!=null)box.push([fmtRate(pt.rate)+'%','dei giocatori ce l\'ha']);
  if(p&&p.s>3600)box.push([Math.round(p.s/3600)+' h','di gioco']);
  const c=badgeCtx();if(c.plat)box.push([String(c.plat),c.plat===1?'platino in totale':'platini in totale']);
  const bw=290,gap=20,x0=mid-(box.length*bw+(box.length-1)*gap)/2;y=Math.max(y+10,1210);
  box.forEach(([n,l],i)=>{const bx=x0+i*(bw+gap);x.fillStyle='#ffffff14';x.beginPath();x.roundRect?x.roundRect(bx,y,bw,150,28):x.rect(bx,y,bw,150);x.fill();x.textAlign='center';x.fillStyle='#fff';x.font=`700 74px ${S}`;x.fillText(n,bx+bw/2,y+80);x.fillStyle='#b9cdc2';x.font=`600 27px ${F}`;x.fillText(l,bx+bw/2,y+124)});
  y+=box.length?232:20;const who=[auth&&auth.user.onlineId,d?fmtDate(d):''].filter(Boolean).join(' · ');if(who)T(who,38,y,'#d9e4de',F,600);
  T('PHANTOM TROPHY',46,1520,'#39ff88');T('platini-ps5.vercel.app',32,1566,'#9db3a6',F,600);
  showCard(await new Promise(r=>cv.toBlob(r,'image/png')),'platino.png','La card del tuo platino','Card del platino di '+name);
}
// mostra un'immagine pronta con i tasti per condividerla o salvarla
function showCard(blob,fname,title,alt){
  const file=new File([blob],fname,{type:'image/png'}),url=URL.createObjectURL(blob),can=navigator.canShare&&navigator.canShare({files:[file]});
  $('#miscBody').innerHTML=`<i class="grab"></i><h2>${title}</h2><img src="${url}" alt="${esc(alt)}" style="width:100%;max-height:60vh;object-fit:contain;border-radius:16px">
  <p class="hint">${can?'Tocca Condividi per metterla nelle storie o mandarla su WhatsApp.':'Tieni premuto sull\'immagine per salvarla, oppure scaricala.'}</p>
  <div class="row">${can?'<button class="btn" data-a="wshare">Condividi</button>':''}<a class="btn ghost" href="${url}" download="${fname}" style="display:grid;place-items:center;text-decoration:none">Scarica</a></div><button class="btn ghost" data-a="mclose">Chiudi</button>`;
  $('#miscSheet').hidden=false;window.__wfile=file;
}
async function makeWrapped(){
  $('#miscBody').innerHTML='<i class="grab"></i><h2>Preparo l\'immagine…</h2><span class="bar"><i class="run"></i></span>';$('#miscSheet').hidden=false;
  const L=heads(owned()),c=badgeCtx(),s=auth&&auth.stats;
  const W=1080,H=1350,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');
  try{await document.fonts.load('700 80px "Saira Condensed"');await document.fonts.load('600 40px Figtree')}catch(e){}
  const bg=x.createLinearGradient(0,0,W,H);bg.addColorStop(0,K('#0c3a22','#0b2a6b'));bg.addColorStop(.55,K('#0e1b14','#070d22'));bg.addColorStop(1,K('#050706','#05070f'));x.fillStyle=bg;x.fillRect(0,0,W,H);
  const gl=x.createRadialGradient(W*.8,120,10,W*.8,120,700);gl.addColorStop(0,K('#35c46b55','#2f8cff55'));gl.addColorStop(1,K('#35c46b00','#2f8cff00'));x.fillStyle=gl;x.fillRect(0,0,W,H);
  for(let i=0;i<90;i++){x.fillStyle=`rgba(200,220,255,${Math.random()*.5})`;x.beginPath();x.arc(Math.random()*W,Math.random()*H,Math.random()*2.2,0,7);x.fill()}
  const T=(t,px,y,col,w='700',f='"Saira Condensed"',al='left',xx=80)=>{x.font=`${w} ${px}px ${f},sans-serif`;x.fillStyle=col;x.textAlign=al;x.fillText(t,xx,y)};
  const fit=(t,max,px)=>{x.font=`700 ${px}px "Saira Condensed",sans-serif`;while(x.measureText(t).width>max&&px>30){px-=2;x.font=`700 ${px}px "Saira Condensed",sans-serif`}return px};
  T('PHANTOM TROPHY',40,110,K('#7fe0a3','#8cc0ff'),'700');
  T((auth&&auth.user.onlineId)||'Il mio profilo',fit((auth&&auth.user.onlineId)||'Il mio profilo',920,96),200,'#ffffff');
  T('Il mio bottino di trofei · '+new Date().getFullYear(),38,256,K('#c8d7ce','#b9c7e6'),'600','Figtree');
  const pl=c.plat;
  T(String(pl),300,560,K('#f0f8f3','#e9f0ff'));
  x.shadowColor=K('#d6e3dc','#c9d8f0');x.shadowBlur=40;T(String(pl),300,560,K('#f0f8f3','#e9f0ff'));x.shadowBlur=0;
  T(pl===1?'PLATINO':'PLATINI',64,640,K('#d6e3dc','#c9d8f0'));
  const tiles=[[(c.total||0).toLocaleString('it-IT'),'trofei presi'],[Math.round(c.totH).toLocaleString('it-IT'),'ore di gioco'],[String(L.length),'giochi']];
  tiles.forEach(([n,l],i)=>{const tx=80+i*320;x.fillStyle='#ffffff10';x.strokeStyle='#ffffff22';x.lineWidth=2;x.beginPath();x.roundRect(tx,700,290,170,28);x.fill();x.stroke();T(n,fit(n,250,80),800,'#ffffff','700','"Saira Condensed"','left',tx+24);T(l,32,846,K('#b1c4b9','#9fb0d6'),'600','Figtree','left',tx+24)});
  const most=L.map(g=>[g,ptOf(g)]).filter(z=>z[1]).sort((a,b)=>b[1].s-a[1].s)[0];
  const rare=c.platGames.map(g=>[g,(g.trophies.find(t=>t.type==='platino')||{}).rate]).filter(z=>z[1]!=null).sort((a,b)=>a[1]-b[1])[0];
  let y=960;
  const line=(label,val)=>{T(label,30,y,K('#7fe0a3','#8cc0ff'),'700','Figtree');T(val,fit(val,920,58),y+62,'#ffffff');y+=150};
  if(rare)line('IL PLATINO PIÙ RARO',`${rare[0].title} · ${fmtRate(rare[1])}%`);
  if(most)line('IL GIOCO PIÙ GIOCATO',`${most[0].title} · ${Math.round(most[1].s/3600)} ore`);
  if(!rare&&!most)line('IL PROSSIMO OBIETTIVO','Il prossimo platino 🏆');
  T('platini-ps5.vercel.app',30,H-60,K('#85aa95','#7f8db0'),'600','Figtree');
  const blob=await new Promise(r=>cv.toBlob(r,'image/png'));
  const file=new File([blob],'phantom-trophy.png',{type:'image/png'});
  const url=URL.createObjectURL(blob);
  $('#miscBody').innerHTML=`<i class="grab"></i><h2>La tua immagine</h2><img src="${url}" alt="Riepilogo dei tuoi trofei" style="width:100%;border-radius:16px">
  <p class="hint">${navigator.canShare&&navigator.canShare({files:[file]})?'Tocca Condividi per mandarla su Instagram, WhatsApp e dove vuoi.':'Tieni premuto sull\'immagine per salvarla, oppure scaricala.'}</p>
  <div class="row">${navigator.canShare&&navigator.canShare({files:[file]})?'<button class="btn" data-a="wshare">Condividi</button>':''}<a class="btn ghost" href="${url}" download="phantom-trophy.png" style="display:grid;place-items:center;text-decoration:none">Scarica</a></div><button class="btn ghost" data-a="mclose">Chiudi</button>`;
  $('#miscSheet').hidden=false;
  window.__wfile=file;
}

/* ---------- festa del platino ---------- */
function celKey(){return auth?'platini-cel-v1:'+auth.user.accountId:null}
function checkNewPlats(){
  const k=celKey();if(!k)return;
  const plats=list().filter(g=>g.status==='plat').map(g=>g.id);
  let seen=null;try{seen=JSON.parse(localStorage.getItem(k)||'null')}catch(e){}
  if(!seen){try{localStorage.setItem(k,JSON.stringify(plats))}catch(e){}return}
  const fresh=plats.filter(id=>!seen.includes(id));
  try{localStorage.setItem(k,JSON.stringify(plats))}catch(e){}
  if(fresh.length)celebrate(games[fresh[0]],fresh.length);
}
function chime(){
  try{const A=new (window.AudioContext||window.webkitAudioContext)(),t=A.currentTime;
    [523.25,659.25,783.99,1046.5,1318.5].forEach((f,i)=>{const o=A.createOscillator(),g=A.createGain();o.type=i<4?'triangle':'sine';o.frequency.value=f;g.gain.setValueAtTime(0,t+i*.11);g.gain.linearRampToValueAtTime(.22,t+i*.11+.02);g.gain.exponentialRampToValueAtTime(.001,t+i*.11+1.4);o.connect(g).connect(A.destination);o.start(t+i*.11);o.stop(t+i*.11+1.5)});
  }catch(e){}
}
function celebrate(g,n){
  if(!g)return;
  const el=$('#cel');
  el.innerHTML=`<div class="conf">${Array.from({length:40},(_,i)=>`<i style="left:${Math.random()*100}%;animation-delay:${Math.random()*1.2}s;background:${[K('#d6e3dc','#c9d8f0'),'#ffd76b',K('#35c46b','#2f8cff'),'#ffffff',K('#7fe0a3','#8cc0ff')][i%5]}"></i>`).join('')}</div>
  <div class="celc"><div class="ctr"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#9fb4d8"/></linearGradient></defs><path fill="url(#cg)" d="M30 18h40v7h12c0 15-7 24-17 26-3 7-7 10-10 12v10h10v8H35v-8h10V63c-3-2-7-5-10-12-10-2-17-11-17-26h12zm0 14h-5c1 8 3 12 7 14-1-4-2-9-2-14zm40 0c0 5-1 10-2 14 4-2 6-6 7-14z"/></svg></div>
  <b>PLATINO!</b>${img(g.icon)?`<img src="${img(g.icon)}" alt="">`:''}<span>${esc(g.title)}</span>${n>1?`<small>e altri ${n-1} nuovi platini</small>`:''}
  <div class="row"><button class="btn gold" data-a="celshare" data-v="${esc(g.id)}">${ic('photo')}Condividi</button><button class="btn ghost" data-a="celclose">Chiudi</button></div></div>`;
  el.hidden=false;chime();if(navigator.vibrate)navigator.vibrate([60,40,120]);
}


/* ---------- difficoltà e ore: solo dati calcolati dall'app ---------- */
function objBox(g){
  const k=hardOf(g),n1=dTxt,I=k&&k.v?diffInfo(k.v,g.hours,g.trophies):null,L=leftH(g),pace=myPace();
  const up=I&&g.diff>k.v?[[I.tempo,'ci vuole tanto tempo'],[I.online,'servono altri giocatori online'],[I.prove,'ci sono prove molto dure']].filter(x=>x[0]>=.15).sort((a,b)=>b[0]-a[0]).map(x=>x[1]):[];
  const ds=k&&k.v===0?'oggi il platino non risulta più ottenibile (server chiusi o trofei bloccati).'
    :!k||!g.diff?'non ancora valutato: non ho trovato un voto affidabile.'
    :`quanto è duro ${n1(k.v)}/10 (${k.src==='guide'?'voto della guida':'dal catalogo dell\'app, preso dalle guide'})${up.length?`, alzato perché ${up.length>1?up.slice(0,-1).join(', ')+' e '+up[up.length-1]:up[0]}`:''}.`;
  const pd=g.diffRate!=null?` Il ${g.trophies.some(x=>x.type==='platino')?'platino':'trofeo più raro'} ce l'ha il ${fmtRate(g.diffRate)}% dei giocatori, ma questo dice quanto è raro, non quanto è difficile: non conta.`:'';
  const hs=g.hoursSrc==='guide'&&g.guide&&g.guide.hours?`Dalla guida: ${esc(g.guide.hours)}.`:g.hoursSrc==='guide'?'Dalla guida.':g.hoursSrc==='cat'?'Dal catalogo dell\'app, preso dalle guide.':'Non ancora disponibili: arrivano dalla guida, se esiste.';
  return `<div class="objd"><div><b>${g.diff?dTxt(g.diff)+'/10':'–'}</b><span>difficoltà del platino</span></div><div><b>${g.hours?'~'+g.hours+' h':'–'}</b><span>ore in tutto per il platino</span></div>${L?`<div class="objl"><b>circa ${L} h</b><span>ti ${L===1?'manca':'mancano'} al platino</span></div>`:''}</div>
  <p class="hint">Difficoltà: ${ds}${pd}<br>Ore: ${hs}${L?` Quelle che ti mancano dipendono dai trofei ancora da prendere: i più rari pesano di più. Le ore già giocate aiutano, ma solo in parte${pace>1.05?', e tengo conto che di solito ci metti un po\' più delle guide':pace<.95?', e tengo conto che di solito ci metti un po\' meno delle guide':''}.`:''}</p>`;
}

/* ---------- note: mie e degli altri giocatori ---------- */
const notesCache={},noteTimers={};
const VIS={io:[ic('lock'),'Solo io'],amici:[ic('users'),'Amici'],tutti:[ic('globe'),'Tutti']};
/* La nota si salva da sola ma la vede solo chi l'ha scritta, finché non tocca Pubblica.
   v = chi vede quella pubblicata ("io" = nessuno), m = testo cambiato dopo averla pubblicata. */
const npTo={},npErr={},npBusy={};
const noteOf=(g,tid)=>tid?g.tnotes[tid]||{t:'',v:'io'}:{t:g.notes,v:g.nvis,m:g.nmod};
function noteSet(g,tid,n){if(!tid){g.notes=n.t;g.nvis=n.v;g.nmod=n.m?1:0}else if(n.t.trim())g.tnotes[tid]={t:n.t,v:n.v,...(n.m?{m:1}:{})};else delete g.tnotes[tid];upd(g)}
function notePub(g,tid){
  const n=noteOf(g,tid),k=g.id+'|'+(tid||''),on=n.v!=='io',to=npTo[k]||(on?n.v:'tutti'),has=!!n.t.trim(),same=on&&!n.m&&to===n.v,who=n.v==='tutti'?'tutti':'i tuoi amici';
  const st=npErr[k]?`<span class="perr">${esc(npErr[k])}</span>`:on?(n.m?`Hai cambiato il testo: ${who==='tutti'?'gli altri vedono':'i tuoi amici vedono'} ancora quello di prima.`:`<b class="pon">✓ Pubblicata</b> · la ${who==='tutti'?'vedono tutti':'vedono i tuoi amici'}`):has?'Salvata. Per ora la vedi solo tu.':'Scrivi qualcosa: finché non la pubblichi la vedi solo tu.';
  return `<div class="pub" data-pub="${esc(tid||'')}"><p class="hint" role="status">${st}</p>
  <div class="vis" role="group" aria-label="Chi può vedere la nota"><span>Pubblica per:</span>${['tutti','amici'].map(v=>`<button type="button" data-a="pubto" data-k="${esc(tid||'')}" data-v="${v}" aria-pressed="${to===v}">${VIS[v][0]}${VIS[v][1]}</button>`).join('')}</div>
  <div class="row">${on?`<button type="button" class="btn ghost" data-a="puboff" data-k="${esc(tid||'')}"${npBusy[k]?' disabled':''}>Togli</button>`:''}<button type="button" class="btn" data-a="pub" data-k="${esc(tid||'')}"${!has||same||npBusy[k]?' disabled':''}>${npBusy[k]?'Un momento…':on?'Aggiorna':'Pubblica'}</button></div></div>`;
}
// ridisegna solo i tasti: la tastiera resta aperta e il testo non si muove
function npDraw(g,tid){if(open===g.id)document.querySelectorAll('[data-pub]').forEach(e=>{if(e.dataset.pub===(tid||''))e.outerHTML=notePub(g,tid)})}
async function npSend(g,tid,v){
  const k=g.id+'|'+(tid||''),t=noteOf(g,tid).t;if(npBusy[k])return;
  clearTimeout(noteTimers[k]);npBusy[k]=1;delete npErr[k];npDraw(g,tid);
  try{
    await api('/api/social?action=setnote',{body:{np:shareKey(g),tid,text:v==='io'?'':t,vis:v}});
    const g2=games[g.id]||g,n=noteOf(g2,tid);noteSet(g2,tid,{t:n.t,v:n.t.trim()?v:'io',m:v!=='io'&&n.t!==t});delete npTo[k];
  }catch(e){npErr[k]=(v==='io'?'Non tolta: ':'Non pubblicata: ')+e.message}
  delete npBusy[k];npDraw(games[g.id]||g,tid);
}
// mentre scrivi: si salva da sola; se la nota era pubblicata, gli altri vedono la vecchia finché non tocchi Aggiorna. Se la svuoti sparisce anche per loro.
function noteType(g,tid,t){
  const n=noteOf(g,tid),on=n.v!=='io';delete npErr[g.id+'|'+(tid||'')];
  if(on&&!t.trim()){noteSet(g,tid,{t,v:'io'});shareNote(g,tid)}else noteSet(g,tid,{t,v:n.v,m:on});
  npDraw(g,tid);
}
async function loadNotes(g,force){
  const K=shareKey(g);if(!K)return;
  const c=notesCache[K];if(!force&&c&&(c.busy||Date.now()-c.at<5*60*1000))return;
  notesCache[K]={...(c||{data:{game:[],trophies:{}}}),busy:true};
  try{const r=await api('/api/social?action=notes&np='+encodeURIComponent(K));notesCache[K]={at:Date.now(),data:r}}
  catch(e){notesCache[K]={at:Date.now(),data:{game:[],trophies:{}},err:e.message}}
  if(view==='det'&&open===g.id){renderDet();if(!$('#trSheet').hidden&&trOpen)openTrophy(trOpen)}
}
function communityNotes(g,tid){
  const c=notesCache[shareKey(g)];
  const L=c?(tid?c.data.trophies[tid]:c.data.game)||[]:null;
  return `<div class="box cnotes"><h3>Note degli altri giocatori${L&&L.length?` <small class="hint">${L.length}</small>`:''}</h3>
  ${!L?'<p class="hint">Carico…</p>':L.length?L.map(n=>`<div class="cn"><div class="cmh">${avatar(n.avatar,'av',n.onlineId)}<button class="frn" data-a="user" data-v="${esc(n.by)}"><b>${esc(n.onlineId)}${vmark(n.verified)}${n.friend?' <span class="psn">AMICO</span>':''}</b><small>${ago(n.at)} · ${VIS[n.vis]?VIS[n.vis][0]:''}</small></button><button data-a="nrep" data-v="${esc(n.by)}" data-t="${esc(tid||'')}" aria-label="Segnala la nota">${ic('flag')}</button></div><div class="cmt">${linkify(n.text)}</div></div>`).join('')
  :`<p class="hint">Ancora nessuna nota condivisa${tid?' su questo trofeo':''}. Scrivi la tua e tocca "Pubblica" per aiutare gli altri.</p>`}</div>`;
}
function shareNote(g,tid,now){
  if(!shareKey(g)||!auth)return;
  const k=g.id+'|'+(tid||'');clearTimeout(noteTimers[k]);
  const go=()=>{const n=tid?g.tnotes[tid]||{t:'',v:'io'}:{t:g.notes,v:g.nvis};
    api('/api/social?action=setnote',{body:{np:shareKey(g),tid,text:n.t,vis:n.v}}).catch(e=>alert('Nota non condivisa: '+e.message))};
  if(now)go();else noteTimers[k]=setTimeout(go,1200);
}
