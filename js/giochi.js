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
  const top=filt==='tutti'&&!q?nextCard():'';
  if(!L.length){el.morph=top+'<p class="empty">Nessun gioco trovato.</p>';return}
  el.morph=top+L.map(g=>{
    const p=prog(g),[d,t]=cnt(g),ph=playedH(g),left=Math.max(0,g.hours-ph),miss=g.trophies.filter(x=>x.miss&&!x.done).length;
    return `<button class="gc" data-a="open" data-id="${esc(g.id)}">${img(g.icon)?`<img src="${img(g.icon)}" alt="" loading="lazy">`:'<i class="gi"></i>'}<span><span class="gt"><b>${esc(verTitle(g,F.get(g)))}</b>${g.status==='plat'?`<span class="gp">${cup('platino','cupi')}</span>`:`<span class="gp">${p}<small>%</small></span>`}</span><span class="bar${g.status==='plat'?' goldbar':''}"><i style="width:${p}%"></i></span><span class="gm">${g.status==='plat'?'<span class="ptx">Platinato</span>':['pausa','desideri'].includes(g.status)?`<span>${ST[g.status]}</span>`:''}${t?`<span>${d}/${t}</span>`:''}${g.platform?`<span class="pf pf-${srcOf(g)}">${esc(verPlat(F.get(g)))}</span>`:''}${g.diff?`<span>Diff. ${g.diff}/10</span>`:''}${ph&&!(g.hours&&left>0&&g.status!=='plat')?`<span>${ph} h giocate</span>`:''}${g.hours&&left>0&&g.status!=='plat'&&g.status!=='desideri'?`<span>mancano ${left} h</span>`:''}${miss?`<span class="warn">${miss} mancabil${miss===1?'e':'i'}</span>`:''}</span></span></button>`}).join('');
}
function trRow(g,x){
  const meta=[];
  if(x.miss)meta.push('<em class="m">Mancabile</em>');
  if(x.hidden)meta.push('<em>Segreto</em>');
  if(x.rate!=null)meta.push(`<em>${fmtRate(x.rate)}%</em>`);
  if(x.done&&x.date)meta.push(`<em class="ok">${fmtDate(x.date)}</em>`);
  const fresh=newSeen&&newSeen.has(x.id);if(fresh)meta.unshift('<em class="nw">Nuovo!</em>');
  {const mine=g.tnotes[x.id],others=shareKey(g)&&notesCache[shareKey(g)]&&notesCache[shareKey(g)].data.trophies[x.id];if(mine||others)meta.push(`<em class="nt">${ic('note')}${others?' '+others.length:''}</em>`)}
  const check=g.np||extOf(g)?(img(x.icon)?`<span class="tiw"><img class="ti" src="${img(x.icon)}" alt="" loading="lazy">${cup(x.type,'gem')}</span>`:`<i class="ck" aria-hidden="true" ${x.done?'aria-checked="true"':''}></i>`)
    :`<button class="ck" role="checkbox" aria-checked="${x.done}" aria-label="Ottenuto: ${esc(x.name)}" data-a="tog" data-t="${esc(x.id)}"></button>`;
  return `<div class="tr${x.done?' done':''}${x.id===justDone?' pop':''}${fresh?' fresh':''}" data-a="tr" data-t="${esc(x.id)}" role="button" tabindex="0" aria-label="Dettagli del trofeo ${esc(x.name)}">${check}<div class="tx"><b>${(g.np||extOf(g))&&img(x.icon)?'':cup(x.type,'cupi')}${esc(x.name)}</b>${x.desc?`<small>${esc(x.desc)}</small>`:''}${meta.length?`<span class="tags">${meta.join('')}</span>`:''}</div><button class="mk" aria-pressed="${x.miss}" data-a="miss" data-t="${esc(x.id)}" aria-label="Segna come mancabile" title="Segna come mancabile">M</button></div>`;
}
function guideBox(g){
  const G=g.guide,link=G&&G.url?` <a href="${esc(G.url)}" target="_blank" rel="noopener">Apri la guida</a>`:'';
  let t;
  if(!G)t='Cerco nella guida PowerPyx quali trofei sono mancabili…';
  else if(!G.found)t='Non ho trovato una guida PowerPyx per questo gioco: segna tu i mancabili con M.';
  else if(G.count===0)t='Secondo la guida PowerPyx <b>non ci sono trofei mancabili</b>.'+link;
  else if(G.ids.length)t=`Secondo la guida PowerPyx i trofei mancabili sono <b>${G.count||G.ids.length}</b>: li ho segnati in rosso.${G.count&&G.ids.length<G.count?` Ne ho riconosciuti ${G.ids.length}: controlla gli altri nella guida.`:''}`+link;
  else if(G.count==null&&G.note)t=`Nella guida PowerPyx, alla voce mancabili, c'è scritto: <i>"${esc(G.note)}"</i>. Controlla nella guida quali sono e segnali con M.`+link;
  else t=`La guida PowerPyx dice che ci sono <b>${G.count??'alcuni'}</b> trofei mancabili, ma non sono riuscito a capire quali: leggili nella guida e segnali con M.`+link;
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
  if(g.np&&psn&&g.trophies.length&&guideOld(g)&&!guideBusy.has(g.id)&&!loading[g.id])syncGuide(g).then(()=>{if(view==='det'&&open===g.id)renderDet()});
  const p=prog(g),[d,t]=cnt(g);
  const by=g.trophies.length?Object.keys(TY).map(k=>{const a=base(g).filter(x=>x.type===k);return a.length?`<span class="tc">${cup(k,'cupi')}${a.filter(x=>x.done).length}/${a.length}</span>`:''}).join(''):'';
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
    else if((g.xe||{}).priv)gb=`<div class="box gen"><h3>Progressi privati su Steam</h3><p class="hint">Qui sotto c'è l'elenco completo, segreti compresi, ma Steam non dice quali hai già sbloccato. Su Steam vai in Profilo › Modifica profilo › Privacy, metti "Dettagli dei giochi" su Pubblico, poi tocca Ricarica in fondo alla pagina.</p></div>`;
    let T=g.trophies;if(tf==='mancanti')T=T.filter(x=>!x.done);if(tf==='mancabili')T=T.filter(x=>x.miss);if(tf==='dlc')T=T.filter(x=>!isBase(x));
    if(tsort!=='gioco'){T=[...T].sort((a,b)=>tsort==='rari'?(a.rate??101)-(b.rate??101):(b.rate??-1)-(a.rate??-1))}
    const hasDlc=g.trophies.some(x=>!isBase(x)),hasRate=g.trophies.some(x=>x.rate!=null);
    body=gb+`<div class="chips">${[['tutti','Tutti'],['mancanti','Mancanti'],['mancabili','Mancabili'],...(hasDlc?[['dlc','Solo DLC']]:[])].map(([k,v])=>`<button class="chip" aria-pressed="${tf===k}" data-a="tf" data-v="${k}">${v}</button>`).join('')}</div>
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
      ${(()=>{const pt=ptOf(g);return pt?`<div class="ptbox"><b>${fmtDur(pt.s)}</b><span>di gioco secondo ${srcOf(g)==='psn'?'il PSN':PLAT_LBL[srcOf(g)]}${pt.n?` · avviato ${pt.n} volt${pt.n===1?'a':'e'}`:''}${pt.l?` · ultima volta ${fmtDate(Date.parse(pt.l))}`:''}</span>${g.hours?`<span class="bar"><i style="width:${Math.min(100,Math.round(pt.s/36/g.hours))}%"></i></span><small>${Math.round(pt.s/3600)} h su circa ${g.hours} h stimate per il platino</small>`:''}</div>`:g.np&&auth?`<p class="hint">${ptErr?esc(ptErr):'Le ore di gioco arrivano dal PSN al prossimo aggiornamento (solo giochi PS4 e PS5 usati da quando esiste il conteggio).'}</p>`:''})()}
      <label class="cb"><input type="checkbox" data-f="online"${g.online?' checked':''}> Ci sono trofei online</label>
    </div>
    <div class="box"><button class="btn danger" data-a="delg">${delAsk?'Tocca di nuovo per toglierlo dalla lista':'Togli questo gioco dalla lista'}</button>${g.np?'<p class="hint">Se lo togli, al prossimo aggiornamento dal PSN tornerà nella lista.</p>':''}</div>`;
  }else{
    const qq=s=>encodeURIComponent(s),tt=(g.guide&&g.guide.title)||g.title;
    body=`<div class="box"><h3>Guide al platino</h3><div class="links">
      <a href="${g.guide&&g.guide.url?esc(g.guide.url):`https://www.powerpyx.com/?s=${qq(tt)}`}" target="_blank" rel="noopener">PowerPyx</a>
      <a href="https://psnprofiles.com/search/guides?q=${qq(tt)}" target="_blank" rel="noopener">PSNProfiles</a>
      <a href="https://www.youtube.com/results?search_query=${qq(tt+' platinum trophy guide')}" target="_blank" rel="noopener">YouTube</a>
      <a href="https://www.google.com/search?q=${qq(g.title+' guida trofei platino')}" target="_blank" rel="noopener">Google</a></div></div>
    <div class="box"><h3>Le mie note sul gioco</h3><textarea data-f="notes" rows="7" placeholder="Es. trofei da fare prima del capitolo 5, impostazioni consigliate, ordine delle cose da fare…">${esc(g.notes)}</textarea>
      ${shareKey(g)&&auth?notePub(g,null):`<p class="hint">${shareKey(g)?'Entra con il tuo account per condividere le note.':'Le note dei giochi aggiunti a mano restano solo tue.'}</p>`}</div>
    ${shareKey(g)&&auth?communityNotes(g,null):''}${pricesBox(g.title,(g.xe||{}).appid,srcOf(g))}
    <div class="box"><h3>Link salvati</h3>${g.links.map(l=>`<div class="lk"><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.name||l.url)}</a><button class="x" data-a="dell" data-t="${esc(l.id)}" aria-label="Elimina link">×</button></div>`).join('')||'<p class="hint">Nessun link salvato. Incolla qui il link della guida che segui.</p>'}
      <form id="flk"><input id="lkn" placeholder="Nome (es. Guida PowerPyx)" autocomplete="off"><input id="lku" type="url" placeholder="https://…" required autocomplete="off"><button class="btn">Salva link</button></form></div>`;
  }
  $('#vDet').morph=`<div class="dh">${img(g.icon)?`<div class="bgimg" style="background-image:url('${img(g.icon)}')"></div>`:''}<button class="back" data-a="back">‹ ${({stat:'Statistiche',classifica:'Community',profilo:'Profilo',utente:'Indietro'})[detFrom]||'Giochi'}</button><div class="dtop">${img(g.icon)?`<img src="${img(g.icon)}" alt="">`:''}<div><h2 id="dt">${esc(verTitle(g,vers(g)))}</h2>${g.platform?`<small>${esc(g.platform.replace(',',' · '))}${g.np?' · dal PSN':''}</small>`:''}</div></div><div class="big"><b>${p}%</b><span>${t?`${d} di ${t} trofei · `:''}${ST[g.status]}</span></div><div class="bar${g.status==='plat'?' goldbar':''}"><i style="width:${p}%"></i></div><div class="tcs">${by}</div></div>${verSwitch(g)}
  <nav class="tabs">${[['trofei','Trofei'],['roadmap','Roadmap'],['info','Info'],['note','Guide']].map(([k,v])=>`<button aria-pressed="${tab===k}" data-a="tab" data-v="${k}">${v}</button>`).join('')}</nav>${body}`;
}

/* ---------- roadmap: ordine consigliato per il platino ---------- */
const LR='platini-roadmap-v1';
let rmPrefs=null;try{rmPrefs=JSON.parse(localStorage.getItem(LR)||'null')}catch(e){}
/* Come nasce l'ordine:
   1. la guida dice quali trofei arrivano con la storia, da quale capitolo si può fare ogni altro trofeo e in che zona;
   2. la storia è divisa in capitoli, e accanto a ogni capitolo ci sono le cose che si sbloccano lì;
   3. quello che si può già fare è raggruppato: per zona, missioni secondarie, collezionabili, sfide;
   4. i traguardi che sommano tutto il resto (100% del gioco) stanno in fondo, prima del platino.
   Senza guida si usano le descrizioni e quanti giocatori hanno il trofeo. */
const RX={
  story:/\b(capitolo|prologo|epilogo|tutorial|atto [0-9ivx]+|missione principale|chapter|prologue|epilogue|(completa|concludi|finisci|termina|complete|finish|beat) (il gioco|la storia|la campagna|the (game|story|campaign)))\b/i,
  side:/\b(second[ao]ri[aeo]?|sconosciut|strangers?|side (quest|mission)|incaric|favor[ei]|ultima missione per|missioni? (di|del|per)\b|contratt[oi]|taglie)/i,
  all:/\b(tutt[ieao]|ogni|ciascun[ao]?|all|every|each)\b|100 ?%/i,
  collect:/\b(raccogli|trova (tutt|ogni|\d)|colleziona|collezionabil|scopri (tutt|ogni|\d)|ottieni ogni|acquista tutt|completa (tutt|ogni)|collect|find (every|all)|set di)|\b(tutt[ie] (i|gli|le))\b/i,
  many:/(?<!meno di |in |entro )\b[1-9]\d+(\.\d{3})*\b(?! ?(%|\$|€|minut|second|or[ae]\b))/i,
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
// "Cap. 3 · Vice City" accanto al trofeo, se la tappa non lo dice già
function whenTag(g,x,st){
  const w=whenOf(g,x),L=[];if(w.a||x.done||st.key==='final'||st.key==='plat'||RX.story.test(x.desc))return '';
  const over=!g.trophies.some(y=>whenOf(g,y).a&&!y.done); // storia finita: è già tutto sbloccato
  if(over);else if(w.c>1&&st.key!=='chap')L.push('dal capitolo '+w.c);else if(w.m>1)L.push('dalla missione '+w.m);else if(w.f&&st.key!=='after')L.push('dopo la storia');
  if(w.z&&st.n!==w.z)L.push(w.z);
  return L.length?`<small class="wt">${esc(L.join(' · '))}</small>`:'';
}
// senza guida: il posto è il nome proprio in fondo alla descrizione ("… nel Bayou di Fawtick")
const placeOf=x=>{const m=/\b(?:nel|nello|nella|nelle|nei|negli|nell['’]|in|al|allo|alla|ad?|del|dello|della|dell['’]|in the|at|in)\s*([A-ZÀ-Ý][^.,;:!?()"]{2,40})\.?\s*$/.exec(x.desc||'');return m?m[1].trim():''};
function buildRoadmap(g,P){
  const T=g.trophies.filter(x=>P.dlc||isBase(x)),W=Object.fromEntries(T.map(x=>[x.id,whenOf(g,x)])),guided=T.some(x=>W[x.id].a||W[x.id].c||W[x.id].m);
  const hardFirst=P.style==='hard',rate=x=>x.rate??50,txt=x=>x.name+' '+x.desc,id=x=>+x.id||0;
  const easy=(a,b)=>rate(b)-rate(a)||id(a)-id(b),rare=(a,b)=>rate(a)-rate(b)||id(a)-id(b);
  // i trofei a livelli (10, 50, 100…) restano vicini e in ordine: il primo viene sempre prima
  const stem=x=>fold(String(x.desc||'').replace(/\d[\d.]*/g,'#')),num=x=>+(String(x.desc||'').match(/\d[\d.]*/)||['0'])[0].replace(/\./g,'');
  const sorted=(A,by)=>{const U=new Map();for(const x of A){const k=/\d/.test(x.desc||'')?stem(x):x.id;U.has(k)?U.get(k).push(x):U.set(k,[x])}
    return [...U.values()].map(u=>u.sort((a,b)=>num(a)-num(b))).sort((a,b)=>by([...a].sort(by)[0],[...b].sort(by)[0])).flat()};
  const main=hardFirst?rare:easy;

  // zone: dalla guida, altrimenti dalle descrizioni
  const zone={};
  for(const x of T){const z=guided?(RX.all.test(x.desc)?'':W[x.id].z):placeOf(x);if(z&&x.type!=='platino')(zone[z]=zone[z]||[]).push(x)}
  for(const z in zone)if(zone[z].length<2)delete zone[z];
  const zoneOf=new Map(Object.entries(zone).flatMap(([z,A])=>A.map(x=>[x.id,z])));
  // "tutti i superpredatori" quando ce n'è uno per zona: è la somma degli altri
  const words=x=>fold(x.desc).split(' ').filter(w=>w.length>6).map(w=>w.slice(0,8)),inZones=!guided&&Object.keys(zone).length>2?Object.values(zone).flat().map(words):[];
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
  const doZones=()=>{
    const Z=Object.entries(zone).map(([z,A])=>[z,A.filter(x=>!used.has(x.id)&&!late(x)&&!is('story','final','online')(x))]).filter(([,A])=>A.filter(x=>!x.done).length>1||A.length>1&&A.every(x=>x.done));
    const avg=A=>A.reduce((s,x)=>s+rate(x),0)/A.length;
    Z.sort(([,a],[,b])=>!guided?Math.min(...a.map(id))-Math.min(...b.map(id)):hardFirst?avg(a)-avg(b):avg(b)-avg(a));
    // nella zona "completa tutto" viene per ultimo: comprende gli altri
    for(const [z,A] of Z)add('zone',sorted(A.filter(x=>!RX.all.test(x.desc)),main).concat(sorted(A.filter(x=>RX.all.test(x.desc)),main)),z);
  };
  const group=(k,by)=>add(k,sorted(left(x=>is(k)(x)&&!late(x)),by||main));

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
    doStory();group('grow',easy);doZones();for(const k of ['side','collect','other'])group(k);
  }else if(P.style==='long'){doZones();group('collect');group('side');doStory();group('grow',easy);group('other');group('hard')}
  else{doStory();group('grow',easy);doZones();group('side');group('other');group('collect');group('hard')}
  if(P.online==='last')group('online');
  add('after',left(late).sort(main));
  add('final',left(x=>!is('plat')(x)).sort((a,b)=>(RX.final.test(a.desc)-RX.final.test(b.desc))||easy(a,b)));
  add('plat',left(is('plat')));
  // due tappe con lo stesso nome diventano una sola
  const one=new Map();for(const st of steps){const k=st.key+'|'+(st.n||'');one.has(k)?one.get(k).items.push(...st.items):one.set(k,st)}
  return [...one.values()];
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
    ?`<div class="box rmsaved"><h3>Roadmap salvata</h3><p class="hint">Salvata il ${fmtDate(g.rmap.saved)} · ordine ${prefLabel(P)}. ${done}/${all} trofei fatti.${auth?' La ritrovi su tutti i tuoi dispositivi.':''}</p>${g.rmap.v>=2?'':'<p class="hint"><b>L\'ordine è stato migliorato.</b> Questa roadmap è quella vecchia: tocca "Rifai" per avere la nuova.</p>'}
      <div class="row"><button class="btn ${edit?'':'ghost '}sm" data-a="rmedit">${edit?ic('check')+'Fine modifiche':ic('edit')+'Cambia l\'ordine'}</button><button class="btn ghost sm" data-a="rmcopy">${ic('copy')}Copia come testo</button></div>
      <div class="row"><button class="btn ghost sm" data-a="rmredo">${rmAsk==='redo'?'Tocca di nuovo: rifaccio l\'ordine':ic('refresh')+'Rifai con le preferenze attuali'}</button><button class="btn ghost sm" data-a="rmdel">${rmAsk==='del'?'Tocca di nuovo per eliminarla':'Elimina il salvataggio'}</button></div></div>`
    :`<p class="hint">Ordine pensato ${prefLabel(P)}. <button data-a="rmprefs" style="color:var(--blue2);font-weight:700;padding:0;text-decoration:underline">Cambia preferenze</button></p>
      <button class="btn" data-a="rmsave" style="width:100%;margin-bottom:12px">${ic('save')}Salva questa roadmap</button>`;
  let n=0;
  return head+`<div class="rm">${steps.map((st,si)=>{n++;const [t,d]=stepInfo(st);const dn=st.items.filter(x=>x.done).length,al=st.items.length,ok=dn===al;
    const fold=ok&&!edit; // le tappe finite restano chiuse: si aprono toccandole
    return `<${fold?'details':'div'} class="rs${fold?' done':''}"><${fold?'summary':'div'} class="rsh"><span class="rsn">${ok?ic('check'):n}</span><div><b>${esc(t)}</b><small>${fold?'Fatta':esc(d)} · ${dn}/${al}</small></div></${fold?'summary':'div'}>
    ${st.items.map(x=>edit
      ?`<div class="rsi${x.done?' ok':''}"><i class="dot t-${x.type}"></i><span>${esc(x.name)}</span><button class="mv" data-a="rmmv" data-t="${esc(x.id)}" data-v="-1" aria-label="Sposta su">↑</button><button class="mv" data-a="rmmv" data-t="${esc(x.id)}" data-v="1" aria-label="Sposta giù">↓</button></div>`
      :`<div class="rsi${x.done?' ok':''}" data-a="tr" data-t="${esc(x.id)}" role="button" tabindex="0">${img(x.icon)?`<span class="tiw sm"><img class="ti" src="${img(x.icon)}" alt="" loading="lazy">${cup(x.type,'gem')}</span>`:cup(x.type,'cupi')}<span>${esc(x.name)}${x.desc?`<small>${esc(x.desc)}</small>`:''}${whenTag(g,x,st)}</span>${x.miss?'<em style="color:var(--err)">mancabile</em>':''}${x.rate!=null?`<em>${fmtRate(x.rate)}%</em>`:''}</div>`).join('')}</${fold?'details':'div'}>`}).join('')}</div>
  ${edit?'<p class="hint">Usa ↑ e ↓ per spostare i trofei, anche da una tappa all\'altra. Le modifiche si salvano da sole.</p>':''}
  <p class="hint">${g.guide&&g.guide.when&&Object.keys(g.guide.when).length?'Capitoli, zone e ordine vengono dalla guida di PowerPyx, la percentuale da quanti giocatori hanno il trofeo.':'Per questo gioco non ho una guida: l\'ordine viene dalle descrizioni dei trofei e da quanti giocatori li hanno.'} È un aiuto, non una regola.${g.guide&&g.guide.url?` Per l'ordine scritto da un esperto guarda la <a href="${esc(g.guide.url)}" target="_blank" rel="noopener">roadmap di PowerPyx</a>.`:''}</p>`;
}
function saveRoadmap(g,P){
  const steps=buildRoadmap(g,P).map(st=>({key:st.key,...(st.n?{n:st.n}:{}),ids:st.items.map(x=>x.id)}));
  g.rmap={v:2,saved:Date.now(),prefs:{...P},steps};upd(g);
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
  return `Roadmap platino: ${g.title}\n`+steps.map(st=>{n++;const [t]=stepInfo(st);return `\n${n}. ${t}\n`+st.items.map(x=>`  ${x.done?'✅':'⬜'} ${x.name}${x.miss?' (mancabile)':''}`).join('\n')}).join('\n')+'\n\nCreata con Phantom Trophy · https://platini-ps5.vercel.app';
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
  const L=heads(owned()).filter(g=>g.status!=='plat'&&g.trophies.length&&g.trophies.some(x=>!x.done&&isBase(x)));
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
  <button class="ncb" data-a="nexttr" data-id="${esc(g.id)}" data-t="${esc(x.id)}">${img(x.icon)?`<span class="tiw"><img class="ti" src="${img(x.icon)}" alt="">${cup(x.type,'gem')}</span>`:cup(x.type,'cupl')}
  <span class="ncx"><small>${esc(g.title)} · ${g.rmap?'dalla tua roadmap':'tappa'}: ${t}</small><b>${esc(x.name)}</b>${x.desc?`<em>${esc(x.desc)}</em>`:''}<span class="tags">${x.miss?'<em class="m">Mancabile</em>':''}${x.rate!=null?`<em>${fmtRate(x.rate)}% dei giocatori</em>`:''}</span></span></button></div>`;
}

/* ---------- lista desideri ---------- */
function wishHead(){
  return `<div class="box wishh"><h3>Lista desideri</h3><p class="hint">I giochi che vuoi platinare in futuro. Per ognuno cerco nella guida PowerPyx la difficoltà e le ore stimate, così scegli il prossimo.</p><button class="btn" data-a="newwish">+ Aggiungi un desiderio</button></div>`;
}
const wishBusy=new Set();
function wishHours(h){const n=String(h||'').match(/\d+/g);if(!n)return 0;const a=n.map(Number).slice(0,2);return Math.round(a.reduce((x,y)=>x+y,0)/a.length)}
async function wishFetch(L){
  for(const g of L){
    if(g.guide&&g.guide.wish&&g.diffSrc&&Date.now()-(g.guide.at||0)<14*86400000)continue;
    if(wishBusy.has(g.id))continue;wishBusy.add(g.id);
    api('/api/guide?name='+encodeURIComponent(g.title)).then(r=>{
      const g2=games[g.id];if(!g2)return;
      g2.guide={wish:true,at:Date.now(),found:!!r.found,url:r.url||'',difficulty:r.difficulty??null,hours:r.hours||null};
      if(r.difficulty&&!(extOf(g2)&&g2.diffSrc==='rarity')){g2.diff=Math.round(r.difficulty);g2.diffSrc='guide'}
      if(r.hours&&wishHours(r.hours)){g2.hours=wishHours(r.hours);g2.hoursSrc='guide'}
      if(!r.found){const c=catFind(g2.title);if(c){if(!g2.diff&&!extOf(g2)){g2.diff=c.d;g2.diffSrc='cat'}if(!g2.hours){g2.hours=c.h;g2.hoursSrc='cat'}}}
      upd(g2);if(view==='giochi')renderList();else if(view==='det'&&open===g2.id)renderDet();
    }).catch(()=>{}).finally(()=>wishBusy.delete(g.id));
  }
}

/* ---------- scheda del trofeo ---------- */
let trOpen=null;
function openTrophy(id){
  const g=games[open];if(!g)return;const x=g.trophies.find(t=>t.id===id);if(!x)return;
  trOpen=id;
  const qq=s=>encodeURIComponent(s);
  const tt=(g.guide&&g.guide.title)||g.title,en=x.nameEn||x.name;
  const yt=`https://www.youtube.com/results?search_query=${qq(tt+' '+en+(g.np?' trophy guide':' achievement guide'))}`;
  const pp=g.guide&&g.guide.url?`${g.guide.url}#:~:text=${qq(en)}`:`https://www.powerpyx.com/?s=${qq(tt+' trophy guide')}`;
  const dlc=!isBase(x)?(g.groups.find(r=>r.id===x.group)||{}).name:null;
  $('#trBody').innerHTML=`<i class="grab"></i>
  <div class="trh">${img(x.icon)?`<img src="${img(x.icon)}" alt="">`:`${cup(x.type,'cupl')}`}<div><span class="tags"><em>${TY[x.type]}</em>${x.hidden?'<em>Segreto</em>':''}${dlc!=null?`<em>DLC${dlc?' · '+esc(dlc):''}</em>`:''}</span><h2>${esc(x.name)}</h2>${x.nameEn&&x.nameEn!==x.name?`<small class="hint">${esc(x.nameEn)}</small>`:''}</div></div>
  <div class="box"><h3>Come si ottiene</h3><p style="margin:0;font-size:17px">${x.desc?esc(x.desc):'Nessuna descrizione.'}</p>
  ${x.rate!=null?`<p class="hint">Lo ha ottenuto il <b>${fmtRate(x.rate)}%</b> dei giocatori${x.rate<5?': è un trofeo raro.':'.'}</p>`:''}
  ${x.done?`<p class="hint" style="color:var(--ok)">✓ Ottenuto${x.date?' il '+fmtDate(x.date):''}</p>`:''}
  ${x.miss?'<p class="hint" style="color:var(--err);font-weight:700">Mancabile: fallo prima di andare avanti nella storia, controlla la guida.</p>':''}</div>
  <div class="box"><h3>La tua nota</h3><textarea id="trnote" rows="3" maxlength="2000" placeholder="Es. dove si trova, come l'hai fatto, a cosa stare attenti…">${esc((g.tnotes[x.id]||{}).t||'')}</textarea>
  ${shareKey(g)&&auth?notePub(g,x.id):''}</div>
  ${shareKey(g)&&auth?communityNotes(g,x.id):''}
  <a class="btn" href="${esc(yt)}" target="_blank" rel="noopener">${ic('play')}Video guida su YouTube</a>
  <a class="btn ghost" href="${esc(pp)}" target="_blank" rel="noopener">Guida scritta su PowerPyx</a>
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
  const left=L.filter(g=>g.status!=='plat').reduce((a,g)=>a+Math.max(0,g.hours-playedH(g)),0);
  const ptL=L.map(g=>[g,ptOf(g)]).filter(x=>x[1]&&x[1].s>0).sort((a,b)=>b[1].s-a[1].s),ptTot=ptL.reduce((a,x)=>a+x[1].s,0);
  const topP=ptL.slice(0,8).map(([g,pt])=>`<button class="br brl" data-a="open" data-id="${esc(g.id)}" aria-label="Apri ${esc(g.title)}"><span class="t">${esc(g.title)}</span><span class="bar"><i style="width:${Math.round(pt.s/ptL[0][1].s*100)}%"></i></span><em>${Math.round(pt.s/3600)} h ›</em></button>`).join('');
  const platPt=ptL.filter(x=>x[0].status==='plat'),avgPlat=platPt.length?Math.round(platPt.reduce((a,x)=>a+x[1].s,0)/platPt.length/3600):0;
  const cand=L.filter(g=>g.status!=='plat'&&cnt(g)[1]).sort((a,b)=>prog(b)-prog(a))[0];
  const tcount=k=>{let d=0,t=0;const map={platino:'platinum',oro:'gold',argento:'silver',bronzo:'bronze'}[k];for(const g of A){if(g.np){t+=+(g.defined||{})[map]||0;d+=+(g.earned||{})[map]||0}else{const a=g.trophies.filter(x=>x.type===k);t+=a.length;d+=a.filter(x=>x.done).length}}return [d,t]};
  const byT=Object.keys(TY).map(k=>{const [d,t]=tcount(k);return `<div class="br"><span class="t">${cup(k,'cupi')}${TY[k]}</span><span class="bar"><i style="width:${t?d/t*100:0}%"></i></span><em>${d}/${t}</em></div>`}).join('');
  const byG=[...L].filter(g=>g.status!=='plat'&&prog(g)>0).sort((a,b)=>prog(b)-prog(a)).slice(0,15).map(g=>`<button class="br brl" data-a="open" data-id="${esc(g.id)}" aria-label="Apri ${esc(g.title)}"><span class="t">${esc(g.title)}</span><span class="bar"><i style="width:${prog(g)}%"></i></span><em>${prog(g)}% ›</em></button>`).join('');
  let nx='';
  if(cand){const [d,t]=cnt(cand),m=cand.trophies.filter(x=>x.miss&&!x.done).length;
    nx=`<div class="box next"><h3>Il platino più vicino</h3><p><b>${esc(cand.title)}</b>: sei al ${prog(cand)}%, mancano ${t-d} trofe${t-d===1?'o':'i'}${cand.hours?` e circa ${Math.max(0,cand.hours-playedH(cand))} ore`:''}.${m?` Attento: ${m} mancabil${m===1?'e':'i'} ancora da fare.`:''}</p><button class="btn sm" style="justify-self:start" data-a="open" data-id="${esc(cand.id)}">Apri il gioco</button></div>`}
  const s=auth&&auth.stats;
  el.morph=`<div class="hero"><b>${pl}</b><span>${pl===1?'platino ottenuto':'platini ottenuti'}</span></div>
  <div class="kp"><div><b>${tot}</b><span>trofei presi</span></div><div><b>${left}</b><span>ore ai prossimi platini</span></div><div><b>${s?s.points.toLocaleString('it-IT'):L.length}</b><span>${s?'punti trofeo':'giochi in lista'}</span></div></div>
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
  <div class="row"><button class="btn gold" data-a="celshare">${ic('photo')}Condividi</button><button class="btn ghost" data-a="celclose">Chiudi</button></div></div>`;
  el.hidden=false;chime();if(navigator.vibrate)navigator.vibrate([60,40,120]);
}


/* ---------- difficoltà e ore: solo dati calcolati dall'app ---------- */
function objBox(g){
  const ds=g.diffSrc==='rarity'&&g.diffRate!=null?`Calcolata dalla rarità: il ${g.trophies.some(x=>x.type==='platino')?'platino':'trofeo più raro'} ce l'ha il ${fmtRate(g.diffRate)}% dei giocatori.`
    :g.diffSrc==='guide'?'Dalla guida PowerPyx.':g.diffSrc==='cat'?'Stima del catalogo dell\'app.':g.np||extOf(g)?'Si calcola appena carico i trofei.':'Cerco i dati nella guida PowerPyx…';
  const pd=g.guide&&g.guide.pdiff!=null&&g.diffSrc==='rarity'?` Secondo PowerPyx: ${g.guide.pdiff}/10.`:'';
  const hs=g.hoursSrc==='guide'&&g.guide&&g.guide.hours?`Dalla guida PowerPyx: ${esc(g.guide.hours)}.`:g.hoursSrc==='guide'?'Dalla guida PowerPyx.':g.hoursSrc==='cat'?'Stima del catalogo dell\'app.':'Non ancora disponibili: arrivano dalla guida, se esiste.';
  return `<div class="objd"><div><b>${g.diff?g.diff+'/10':'–'}</b><span>difficoltà del platino</span></div><div><b>${g.hours?'~'+g.hours+' h':'–'}</b><span>ore per il platino</span></div></div>
  <p class="hint">Difficoltà: ${ds}${pd}<br>Ore: ${hs}</p>`;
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
