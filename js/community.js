// Phantom Trophy: classifica, gruppi, sfide, amici, chat, forum
/* ---------- discussione di una sfida (stile forum) ---------- */
const EMO=['👍','🔥','😂','🏆','😮','💪'];
let thPoll=null;
function ago(t){const m=Math.round((Date.now()-t)/60000);if(m<1)return 'adesso';if(m<60)return m+' min fa';const h=Math.round(m/60);if(h<24)return h+(h===1?' ora fa':' ore fa');const d=Math.round(h/24);return d<7?d+(d===1?' giorno fa':' giorni fa'):fmtDate(t)}
function commentsHtml(){
  const T=soc.th;
  if(!T)return '<p class="empty">Carico la discussione…</p>';
  if(!T.comments.length)return '<p class="hint" style="text-align:center;padding:18px 0">Ancora nessun messaggio. Scrivi il primo: una provocazione è sempre ben accetta</p>';
  return T.comments.map(c=>{
    const rs=Object.entries(c.reactions||{});
    return `<div class="cmi${c.mine?' me':''}"><div class="cmh">${avatar(c.avatar,'av',c.onlineId)}<div><b>${esc(c.onlineId)}</b><br><small>${ago(c.at)}</small></div>${c.mine||T.owner?`<button data-a="delc" data-v="${esc(c.id)}" aria-label="Cancella il commento">${soc.delc===c.id?'Tocca per cancellare':ic('trash')}</button>`:''}</div>
    <div class="cmt">${esc(c.text)}</div>
    <div class="rx">${rs.map(([e,r])=>`<button class="${r.me?'on':''}" data-a="react" data-v="${esc(c.id)}" data-e="${e}" aria-pressed="${r.me}">${e}<small>${r.n}</small></button>`).join('')}
    ${soc.rxOpen===c.id?`<span class="rxp">${EMO.map(e=>`<button data-a="react" data-v="${esc(c.id)}" data-e="${e}" aria-label="Reagisci con ${e}">${e}</button>`).join('')}</span>`:`<button class="add" data-a="rxopen" data-v="${esc(c.id)}" aria-label="Aggiungi una reazione">${ic('smile')}</button>`}</div></div>`}).join('');
}
function threadView(){
  const G=soc.group,c=G&&G.challenges.find(x=>x.id===soc.thread);
  if(!c){soc.thread=null;return ''}
  const lead=c.rows[0];
  return `<button class="back" data-a="thback">‹ Torna al gruppo</button>
  <div class="box ch"><div class="chh">${img(c.icon)?`<img src="${img(c.icon)}" alt="">`:''}<div><b>${esc(c.name)}</b><small>Discussione della sfida · ${esc(G.name)}</small></div></div>
  ${c.rows.slice(0,3).map((r,i)=>`<div class="cr"><span class="${r.plat?'crown':''}">${r.plat?(i===0?ic('crown'):ic('trophy')):i+1}</span><span>${esc(r.onlineId)}</span><b>${r.plat?'Platinato':r.progress+'%'}</b><span class="bar${r.plat?' goldbar':''}"><i style="width:${r.plat?100:r.progress}%"></i></span></div>`).join('')}
  ${c.rows.length>3?`<p class="hint">e altri ${c.rows.length-3}</p>`:''}</div>
  <div class="cm" id="clist">${commentsHtml()}</div>
  <form id="fcom" class="cbox"><textarea id="ctext" maxlength="1000" placeholder="Scrivi ai tuoi avversari…" aria-label="Il tuo messaggio" required rows="1"></textarea><button class="btn snd" aria-label="Invia">${ic('send')}</button></form>
  <p class="hint">Lo vedono solo i membri del gruppo. Niente insulti né dati personali: chi ha creato il gruppo può cancellare i messaggi.</p>`;
}
async function loadThread(quiet){
  const id=soc.thread,code=soc.gcode;if(!id)return;
  try{const r=await api('/api/social?action=comments&code='+encodeURIComponent(code)+'&id='+encodeURIComponent(id));if(soc.thread!==id)return;soc.th=r}
  catch(e){if(!quiet)alert(e.message);return}
  const l=$('#clist');if(l&&view==='classifica')l.innerHTML=commentsHtml();
}
function openThread(id){
  soc.thread=id;soc.th=null;soc.rxOpen=null;soc.delc=null;renderClass();window.scrollTo(0,0);loadThread();
  clearInterval(thPoll);thPoll=setInterval(()=>{if(!soc.thread||view!=='classifica'){clearInterval(thPoll);return}if(!document.hidden)loadThread(true)},15000);
}

/* ======================================================================
   COMMUNITY: amici, chat privata, forum, profili pubblici
   ====================================================================== */
const EMO2=['👍','🔥','😂','🏆','😮','💪'];
const FCATS={generale:'Generale',amici:'Cerco amici',aiuto:'Aiuto trofei',sfide:'Sfide e platini',offtopic:'Off-topic'};
let frPoll=null,chPoll=null,sumPoll=null;
function startSummary(){if(!auth)return;loadSummary();if(!sumPoll)sumPoll=setInterval(()=>{if(auth&&!document.hidden)loadSummary()},60000)}
// senza foto: l'iniziale del nome su una tinta che resta sempre la stessa per quella persona
const avatar=(u,cls='av',name='')=>img(u)?`<img class="${cls}" src="${img(u)}" alt="" loading="lazy">`:`<i class="${cls} ini" style="--h:${[...String(name)].reduce((a,c)=>(a*31+c.charCodeAt(0))%360,7)}" aria-hidden="true">${esc(([...String(name).trim()][0]||'').toUpperCase())}</i>`;
const vmark=v=>v?'<i class="vb" title="Account verificato">✓</i>':'';
const loginBox=t=>`<div class="box"><h3>${t}</h3><p class="hint">Entra o crea un account: bastano un nome utente e una password.</p><button class="btn" data-a="login">Entra o registrati</button></div>`;
function linkify(t){return esc(t).replace(/https:\/\/[^\s<]+/g,u=>`<a href="${u}" target="_blank" rel="noopener nofollow ugc">${u}</a>`)}
function rxBar(kind,obj,cid){
  const rs=Object.entries(obj.reactions||{}),key=kind+':'+(cid||'p');
  return `<div class="rx">${rs.map(([e,r])=>`<button class="${r.me?'on':''}" data-a="${kind}react" data-v="${esc(cid||'')}" data-e="${e}" aria-pressed="${r.me}">${e}<small>${r.n}</small></button>`).join('')}
  ${soc.rx2===key?`<span class="rxp">${EMO2.map(e=>`<button data-a="${kind}react" data-v="${esc(cid||'')}" data-e="${e}" aria-label="Reagisci con ${e}">${e}</button>`).join('')}</span>`:`<button class="add" data-a="rx2" data-v="${esc(key)}" aria-label="Aggiungi una reazione">${ic('smile')}</button>`}</div>`;
}

/* ---------- pallini rossi: richieste e messaggi non letti ---------- */
async function loadSummary(){
  if(!auth)return;
  try{soc.sum=await api('/api/friends?action=summary')}catch(e){return}
  badges2();
}
function badges2(){
  const n=auth&&soc.sum?(soc.sum.requests||0)+(soc.sum.unread||0):0;
  const b=$('#nCb');if(b){b.hidden=!n;b.textContent=n>9?'9+':n}
  if(navigator.setAppBadge){try{n?navigator.setAppBadge(n):navigator.clearAppBadge()}catch(e){}}
}

/* ---------- profilo pubblico ---------- */
let uprof=null,prevView='classifica',userY=0;
async function openUser(id){
  if(!auth){openLogin();return}
  if(view!=='utente'){prevView=view;userY=window.scrollY}
  uprof={id,data:null,err:''};view='utente';render();window.scrollTo(0,0);
  try{uprof.data=await api('/api/friends?action=user&id='+encodeURIComponent(id))}catch(e){uprof.err=e.message}
  if(view==='utente'&&uprof&&uprof.id===id)renderUser();
}
function renderUser(){
  const el=$('#vUser');
  if(!uprof){view='classifica';render();return}
  const back=`<button class="back" data-a="uback">‹ Indietro</button>`;
  if(uprof.err){el.morph=back+`<div class="box"><p class="hint">${esc(uprof.err)}</p></div>`;return}
  const D=uprof.data;if(!D){el.morph=back+'<p class="empty">Carico il profilo…</p>';return}
  if(uprof.game){el.morph=ugView();return}
  const u=D.user,rel=D.rel;
  const shut=D.priv&&!['me','friend'].includes(rel);
  const btns={me:`<p class="hint">Questo sei tu. ${D.priv?'Il tuo profilo è privato: così ti vedono solo gli amici.':'Così ti vedono gli altri.'}</p>`,
    friend:`<div class="row"><button class="btn" data-a="chat" data-v="${esc(u.accountId)}">${ic('chat')}Scrivi</button><button class="btn ghost" data-a="unfriend" data-v="${esc(u.accountId)}">${soc.unfAsk===u.accountId?'Tocca per confermare':'Rimuovi amico'}</button></div>`,
    in:`<div class="row"><button class="btn" data-a="facc" data-v="${esc(u.accountId)}">Accetta l'amicizia</button><button class="btn ghost" data-a="fdec" data-v="${esc(u.accountId)}">Rifiuta</button></div>`,
    out:`<button class="btn ghost" data-a="fcan" data-v="${esc(u.accountId)}">Richiesta inviata · Annulla</button>`,
    none:`<button class="btn" data-a="freq" data-v="${esc(u.accountId)}">Chiedi l'amicizia</button>`}[rel];
  const bd=(D.badges||[]).map(id=>BADGES.find(b=>b.id===id)).filter(Boolean);
  el.morph=back+`<div class="uh">${img(u.avatar)?`<div class="bgimg" style="background-image:url('${img(u.avatar)}')"></div>`:''}${avatar(u.avatar,'uav',u.onlineId)}<h2>${esc(u.onlineId)}${vmark(u.verified)}</h2>${u.verified?'':'<span class="nv">non verificato</span>'}
  ${shut?'':`<div class="kp" style="width:100%;margin:6px 0 0"><div><b>${u.plat||0}</b><span>platini</span></div><div><b>${(u.total||0).toLocaleString('it-IT')}</b><span>trofei</span></div><div><b>${D.friends}</b><span>amici</span></div></div>`}</div>
  ${shut?`<div class="box gen"><h3>${ic('lock')} Profilo privato</h3><p class="hint">Platini, trofei e giochi li vedono solo i suoi amici.</p></div>`:''}
  <div class="box">${btns}</div>
  ${Object.keys(D.links||{}).length?`<div class="box"><h3>Altre piattaforme</h3>${Object.entries(D.links).map(([p,l])=>`<div class="acc"><span class="acci">${(EXTP[p]||{}).i||'PS'}</span><div><b>${(EXTP[p]||{}).n||p} · ${esc(l.name)} <i class="vb">✓</i></b><small>${l.games} giochi · ${l.completed} completati al 100%${l.earned?` · ${l.earned.toLocaleString('it-IT')} obiettivi`:''}${l.gs?` · ${l.gs.toLocaleString('it-IT')} G`:''}</small></div></div>`).join('')}</div>`:''}
  ${bd.length?`<div class="box"><h3>Traguardi</h3><div class="bdg">${bd.map(b=>`<div class="bd on"><i>${b.icon}</i><b>${b.name}</b><small>${b.desc}</small></div>`).join('')}</div></div>`:''}
  ${D.plats.length?`<div class="box"><h3>Platini <small class="hint">${D.platCount}</small></h3><p class="hint">Tocca un gioco per aprirlo.</p><div class="pgrid">${D.plats.map(p=>`<button class="pc" data-a="ug" data-v="${esc(p.np)}">${img(p.icon)?`<img src="${img(p.icon)}" alt="" loading="lazy">`:'<i class="gi"></i>'}<b>${esc(p.name)}</b>${p.date?`<small>${fmtDate(p.date)}</small>`:''}</button>`).join('')}</div></div>`:''}
  ${D.inProgress.length?`<div class="box"><h3>Ci sta giocando</h3>${D.inProgress.map(t=>`<button class="br" data-a="ug" data-v="${esc(t.np)}"><span class="t">${esc(t.name)}</span><span class="bar"><i style="width:${t.progress}%"></i></span><em>${t.progress}%</em></button>`).join('')}</div>`:''}`;
}
async function relAction(action,id){
  try{const r=await api('/api/friends?action='+action,{body:{id}});
    if(uprof&&uprof.data&&uprof.id===id){uprof.data.rel=r.rel;}
    soc.fr=null;loadSummary();
    if(view==='utente'&&uprof&&uprof.data&&uprof.id===id&&uprof.data.priv){openUser(id);return} // profilo privato: cambia quello che si può vedere
    if(view==='utente')renderUser();else renderClass();
  }catch(e){alert(e.message)}
}

/* ---------- un gioco visto dal profilo di un altro ---------- */
const ugCache={};
const ugKey=np=>uprof.id+'|'+np;
const ugName=n=>String(n||'').replace(/[™®©]/g,'').replace(/^(trofei|trophies)( di| per| of)? /i,'').trim();
// lo stesso gioco nella mia lista: prima la stessa lista di trofei, poi l'altra versione (PS4/PS5), poi le altre piattaforme e i desideri
function ugMine(D){
  const same=games['np:'+D.np];if(same)return same;
  const k=verKey(D.name),L=list().filter(g=>verKey(g.title)===k);
  return L.find(g=>g.np)||L.find(g=>g.status!=='desideri')||L[0]||null;
}
async function ugOpen(np,force){
  if(!uprof||!uprof.data)return;
  const D=uprof.data,p=[...D.plats,...D.inProgress].find(x=>x.np===np);if(!p)return;
  const id=uprof.id,k=ugKey(np),first=!uprof.game;
  if(first)uprof.y=window.scrollY;
  uprof.game={np,name:p.name,icon:p.icon,f:'tutti',err:''};
  if(force)delete ugCache[k];
  renderUser();if(first){play($('#vUser'),'a-fwd');window.scrollTo(0,0)}
  if(ugCache[k]&&Date.now()-ugCache[k].at<10*60000)return;
  let err='';
  try{ugCache[k]={at:Date.now(),d:await api(`/api/friends?action=game&id=${encodeURIComponent(id)}&np=${encodeURIComponent(np)}`)}}catch(e){err=e.message}
  if(!uprof||uprof.id!==id||!uprof.game||uprof.game.np!==np)return;
  uprof.game.err=err;if(view==='utente')renderUser();
}
function ugBack(){if(!uprof)return;const y=uprof.y||0;uprof.game=null;renderUser();play($('#vUser'),'a-back');window.scrollTo(0,y)}
function ugSave(){
  const G=uprof&&uprof.game;if(!G)return;
  const n=ugName(G.name);
  if(!ugMine(G))addWish(n,catFind(n),G.icon);
  renderUser();
}
// i trofei segreti restano coperti se non li ho presi io, anche se li ha presi lui
function ugG(){
  const G=uprof&&uprof.game,c=G&&ugCache[ugKey(G.np)];if(!c)return null;
  const m=ugMine(G),same=m&&m.id==='np:'+G.np,own=new Set(m?m.trophies.filter(x=>x.done).map(x=>same?x.id:fold(x.name)):[]);
  return {id:'np:'+G.np,mine:m,trophies:c.d.trophies.map(x=>({...x,id:String(x.id),type:PT[x.type]||'bronzo',his:!!x.done,done:own.has(same?String(x.id):fold(x.name))}))};
}
const nOf=(n,s,p)=>`${n.toLocaleString('it-IT')} ${n===1?s:p}`;
function spanTxt(ms){
  const m=Math.round(ms/60000),h=Math.round(ms/3600000),d=Math.round(ms/86400000);
  return m<60?nOf(Math.max(1,m),'minuto','minuti'):h<48?nOf(h,'ora','ore'):nOf(d,'giorno','giorni');
}
/* In quanto tempo è arrivato al platino. I giorni vanno dal primo trofeo al platino.
   Il PSN dà solo le ore totali: valgono per il platino se dopo non ci ha quasi più giocato, altrimenti va detto. */
function platTime(T,play){
  const at=x=>Date.parse(x.date||'')||0,his=T.filter(x=>x.his&&at(x)),pl=his.find(x=>x.type==='platino');
  const s=play&&play.secs||0;
  if(!pl)return {secs:s};
  const first=Math.min(...his.map(at)),end=at(pl),near=his.filter(x=>Math.abs(at(x)-end)<10*60000).length; // tanti trofei tutti insieme
  const after=Date.parse(play&&play.last||'')||0;
  return {plat:true,first,end,span:end-first,moved:near>8&&near>=his.length*.6,secs:s,exact:!!s&&!!after&&after-end<36*3600000};
}
function ugTime(c,G,T,who){
  const d=c.d,t=platTime(T,d.play),n=esc(who),w=catFind(ugName(G.name))||votoDi(ugName(G.name)),m=ugMine(G),est=(m&&+m.hours)||(w&&+w.h)||0;
  if(d.hid==='friend')return `<div class="box"><h3>In quanto tempo?</h3><p class="hint">I trofei presi e il tempo per il platino si vedono solo tra amici: chiedi l'amicizia dal suo profilo.</p></div>`;
  if(d.hid)return `<div class="box"><h3>Trofei nascosti</h3><p class="hint">PlayStation non ci lascia vedere i trofei di ${n}. Qui sotto trovi comunque l'elenco del gioco.</p></div>`;
  const H=t.secs?fmtDur(t.secs):'',B=[];
  if(t.plat)B.push([spanTxt(t.span),'dal primo trofeo al platino']);
  if(H)B.push([(t.plat&&t.exact&&!t.moved?'~ ':'')+H,t.plat?(t.exact&&!t.moved?'di gioco per il platino':'di gioco in tutto'):'di gioco finora']);
  const me=uprof.data.rel==='me';
  const L=[t.plat?`Primo trofeo il ${fmtDate(t.first)}, platino il ${fmtDate(t.end)}.`:'',
    t.moved?`Quasi tutti i trofei sono arrivati in pochi minuti. Può essere un gioco velocissimo, oppure li ha trasferiti da un'altra versione: in quel caso il tempo vero non si può sapere.`:'',
    H&&t.plat&&!t.exact&&!t.moved?'Ci ha giocato anche dopo il platino, quindi le ore per prenderlo sono meno di queste.':'',
    !H&&!d.hours&&!me?`Le ore di gioco compaiono se ${n} sceglie di mostrarle agli amici.`:!H?'PlayStation non dice quante ore ci ha giocato.':'',
    est?`Di solito per il platino servono circa ${est} ore.`:''].filter(Boolean);
  return `<div class="box"><h3>${t.plat?'In quanto tempo l\'ha platinato':'Il suo tempo di gioco'}</h3>${B.length?`<div class="ugt">${B.map(([a,b])=>`<div><b>${a}</b><span>${b}</span></div>`).join('')}</div>`:''}${L.map(x=>`<p class="hint">${x}</p>`).join('')}</div>`;
}
function ugRow(g,x){
  const V=veiled(g,x),M=[];
  if(x.his)M.push(`<em class="ok">${x.date?fmtDate(x.date):'Preso'}</em>`);
  if(x.done)M.push('<em>Ce l\'hai anche tu</em>');
  if(x.hidden)M.push('<em>Segreto</em>');
  if(x.rate!=null)M.push(`<em>${fmtRate(x.rate)}%</em>`);
  const nm=V?'Trofeo segreto':x.name;
  return `<div class="tr ugr${x.his?' done':''}" data-t="${esc(x.id)}">${V?`<span class="tiw svl">${ic('lock')}</span>`:img(x.icon)?`<span class="tiw"><img class="ti" src="${img(x.icon)}" alt="" loading="lazy">${cup(x.type,'gem')}</span>`:`<span class="tiw svl">${cup(x.type,'cupi')}</span>`}<div class="tx"><b>${esc(nm)}</b>${!V&&x.desc?`<small>${esc(x.desc)}</small>`:''}${V?svBtn(x):''}${M.length?`<span class="tags">${M.join('')}</span>`:''}</div></div>`;
}
function ugView(){
  const G=uprof.game,who=uprof.data.user.onlineId,c=ugCache[ugKey(G.np)],m=ugMine(G),name=ugName(G.name),d=c&&c.d;
  const g=ugG(),T=g?g.trophies:[],hid=d&&d.hid,BT=T.filter(isBase),n=BT.filter(x=>x.his).length,p=!d?0:hid?d.game.progress:BT.length?Math.round(n/BT.length*100):0;
  const plat=d&&d.game.plat,wish=m&&m.status==='desideri';
  let mid='';
  if(G.err&&!d)mid=`<div class="box gen"><h3>Non riesco a caricare il gioco</h3><p class="hint">${esc(G.err)}</p><button class="btn" data-a="ugretry">Riprova</button></div>`;
  else if(!d)mid='<div class="box gen"><h3>Carico i trofei…</h3><span class="bar"><i class="run"></i></span></div>';
  else{
    const F=hid?'tutti':G.f,S=T.filter(x=>F==='presi'?x.his:F==='no'?!x.his:true),names=new Map((d.groups||[]).map(x=>[String(x.id),x.name]));
    const gr=[...new Set(S.filter(x=>!isBase(x)).map(x=>x.group))],B=S.filter(isBase),nv=T.filter(x=>veiled(g,x)).length,sec=L=>`<div class="tl">${L.map(x=>ugRow(g,x)).join('')}</div>`;
    mid=ugTime(c,G,T,who)+(hid?'':`<div class="chips">${[['tutti','Tutti'],['presi','Presi da '+esc(who)],['no','Non ancora presi']].map(([k,v])=>`<button class="chip" aria-pressed="${G.f===k}" data-a="ugf" data-v="${k}">${v}</button>`).join('')}</div>`)
    +(nv>1?`<button class="btn ghost svall" data-a="svelatutti">${ic('lock')}Sblocca tutti i ${nv} trofei segreti</button>`:'')
    +(S.length?(B.length?(gr.length?'<h3 class="sec">Gioco base <small>serve per il platino</small></h3>':'')+sec(B):'')+gr.map((k,i)=>`<h3 class="sec">DLC · ${esc(names.get(String(k))||'DLC '+(i+1))}</h3>${sec(S.filter(x=>x.group===k))}`).join(''):'<p class="empty">Nessun trofeo in questo filtro.</p>');
  }
  const act=m?`<p class="hint">${wish?'È nella tua lista dei desideri.':`Ce l'hai anche tu${hidProg(m)?'':m.status==='plat'?': platinato':`: sei al ${prog(m)}%`}.`}</p><div class="row"><button class="btn" data-a="open" data-id="${esc(m.id)}">${wish?'Apri il gioco':'Apri il mio gioco'}</button>`
    :`<p class="hint">Non è ancora nella tua lista.</p><div class="row"><button class="btn" data-a="ugsave">Salva nei desideri</button>`;
  return `<div class="dh">${img(G.icon)?`<div class="bgimg" style="background-image:url('${img(G.icon)}')"></div>`:''}<button class="back" data-a="ugback">‹ ${esc(who)}</button><div class="dtop">${img(G.icon)?`<img src="${img(G.icon)}" alt="">`:''}<div><h2>${esc(name)}</h2><small>${d&&d.game.platform?esc(d.game.platform)+' · ':''}dal profilo di ${esc(who)}</small></div></div>
  ${d?`<div class="big"><b>${p}%</b><span>${hid?(plat?'Platinato':'Giocato da '+esc(who)):`${n} di ${BT.length} trofei · ${plat?'Platinato':'In corso'}`}</span></div><div class="bar${plat?' goldbar':''}"><i style="width:${p}%"></i></div>`:''}</div>
  <div class="box ugact">${act}<button class="btn ghost" data-a="ginfo" data-v="${esc(m?m.title:name)}">Guida e prezzi</button></div></div>${mid}`;
}
/* le mie ore di gioco: gli amici le vedono solo se dico di sì */
// profilo pubblico o privato
const PVIS={pubblico:'Pubblico',privato:'Privato'};
const profBox=()=>{const p=auth.user.priv?'privato':'pubblico';return `<div class="box"><h3>Chi vede il tuo profilo</h3><div class="seg3">${Object.entries(PVIS).map(([k,l])=>`<button data-a="pvis" data-v="${k}" aria-pressed="${p===k}">${l}</button>`).join('')}</div><p class="hint">${p==='privato'?'Platini, trofei e giochi li vedono solo i tuoi amici. Gli altri vedono nome e foto, e non compari nella classifica generale. Nei gruppi in cui entri gli altri membri vedono i tuoi numeri e le sfide.':'Tutti gli iscritti possono vedere i tuoi platini e i giochi in corso, e compari nella classifica generale. I trofei gioco per gioco li vedono solo gli amici.'}</p></div>`};
async function setPriv(v){
  if(!auth||!PVIS[v])return;
  const old=auth.user.priv;auth.user.priv=v==='privato'?1:undefined;render();
  try{await api('/api/auth?action=profile',{body:{v}});if(auth){saveAuth();soc.board=null}}catch(e){if(auth){auth.user.priv=old;render()}alert(e.message)}
}
const HRS={amici:'I miei amici',io:'Solo io'};
const hoursBox=()=>auth.user.psn?`<div class="box"><h3>Chi vede le tue ore di gioco</h3><p class="hint">Quando un amico apre un tuo gioco vede i trofei presi e in quanti giorni hai platinato. Scegli se fargli vedere anche le ore.</p><div class="seg3">${Object.entries(HRS).map(([k,l])=>`<button data-a="hrs" data-v="${k}" aria-pressed="${(auth.user.hrs||'io')===k}">${l}</button>`).join('')}</div></div>`:'';
const hoursNews=()=>auth&&auth.user.psn&&!auth.user.hrs?`<div class="box"><h3>Vuoi mostrare le tue ore agli amici?</h3><p class="hint">Ora gli amici possono aprire i tuoi giochi e vedere i trofei presi e in quanti giorni hai platinato. Se vuoi, vedranno anche le ore di gioco. Puoi cambiare idea in Impostazioni › Account.</p><div class="row"><button class="btn ghost sm" data-a="hrs" data-v="io">No, solo io</button><button class="btn sm" data-a="hrs" data-v="amici">Sì, mostrale</button></div></div>`:'';
async function setHours(v){
  if(!auth||!HRS[v])return;
  const old=auth.user.hrs;auth.user.hrs=v;render();
  try{await api('/api/auth?action=hours',{body:{v}});if(auth)saveAuth()}catch(e){if(auth){auth.user.hrs=old;render()}alert(e.message)}
}

/* ---------- amici ---------- */
async function loadFriends(){
  try{soc.fr=await api('/api/friends?action=list');soc.frErr=''}catch(e){soc.fr={friends:[],incoming:[],outgoing:[]};soc.frErr=e.message}
  if(view==='classifica'&&soc.seg==='amici'&&!soc.chat)renderClass();
  if(!soc.psnTried){soc.psnTried=true;psnSync(false)}
}
const VIA={psn:'PlayStation',steam:'Steam',xbox:'Xbox'};
const HIDDEN={psn:'<b>PlayStation</b>: la tua lista amici è nascosta. Sulla PS5 vai in Impostazioni › Utenti e account › Privacy › "Chi può vedere la tua lista amici" e scegli "Chiunque".',
  steam:'<b>Steam</b>: la tua lista amici è privata. Su Steam vai in Profilo › Modifica profilo › Privacy e metti "Lista degli amici" su Pubblico.',
  xbox:'<b>Xbox</b>: la tua lista amici non è visibile. Nelle impostazioni di privacy Xbox permetti a tutti di vederla.'};
async function psnSync(force){
  try{const r=await api('/api/friends?action=psnsync',{body:{force}});
    if(r.skipped&&!force)return;
    const M=[],n=r.added.length;
    if(!r.checked.length&&!r.hidden.length&&!r.failed.length)M.push('Collega PlayStation, Steam o Xbox dal Profilo per trovare i tuoi amici.');
    else if(n)M.push(`Aggiunt${n===1?'o 1 amico':`i ${n} amici`}: ${r.added.map(a=>`${esc(a.name)} (${VIA[a.via]||''})`).join(', ')}.`);
    else if(r.checked.length)M.push(`Nessun nuovo amico già registrato (controllato: ${r.checked.map(p=>VIA[p]).join(', ')}). Invita i tuoi amici!`);
    r.hidden.forEach(p=>M.push(HIDDEN[p]));
    if(r.failed.length)M.push(`${r.failed.map(p=>VIA[p]).join(' e ')} non ha risposto: riprova più tardi.`);
    soc.psnMsg=M.join('<br>');
    if(n){soc.fr=null;soc.feed=null;soc.fboard=null}
    if(view==='classifica'&&soc.seg==='amici'&&!soc.chat){if(!soc.fr)loadFriends();else renderClass()}
  }catch(e){soc.psnMsg=esc(e.message);if(view==='classifica'&&soc.seg==='amici')renderClass()}
}
function frRow(s,extra){return `<div class="fr">${avatar(s.avatar,'av',s.onlineId)}<button class="frn" data-a="user" data-v="${esc(s.accountId)}"><b>${esc(s.onlineId)}${vmark(s.verified)}</b><small>${s.priv?'Profilo privato':`${s.plat||0} platini · ${(s.total||0).toLocaleString('it-IT')} trofei`}</small></button>${extra||''}</div>`}
function amiciView(){
  if(!auth)return loginBox('Amici e chat');
  if(soc.chat)return chatView();
  if(!soc.fr){loadFriends();return '<p class="empty">Carico i tuoi amici…</p>'}
  if(!soc.feed&&!soc.feedLoading){soc.feedLoading=true;loadFeed().finally(()=>soc.feedLoading=false)}
  const F=soc.fr,share=`Ti aspetto su Phantom Trophy! Crea un account su https://platini-ps5.vercel.app e aggiungimi: ${auth.user.onlineId}`;
  return `${soc.frErr?`<div class="box"><p class="hint">${esc(soc.frErr)}</p></div>`:''}
  <form id="ffs" class="box"><h3>Trova amici</h3><div class="srow"><input id="fq" maxlength="20" placeholder="Nome utente esatto" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Nome utente da cercare"><button class="btn">Cerca</button></div>
  ${soc.fs?(soc.fs.length?soc.fs.map(s=>frRow(s,`<button class="btn sm" data-a="user" data-v="${esc(s.accountId)}">Vedi</button>`)).join(''):'<p class="hint">Nessun utente registrato con questo nome.</p>'):''}
  <p class="hint">Gli amici si chiedono solo qui sul sito. Gli amici che hai su PlayStation, Steam e Xbox si aggiungono da soli, se sono già registrati e hanno collegato lo stesso account.</p>
  <div class="row"><button type="button" class="btn ghost sm" data-a="psnsync">${ic('refresh')}Sincronizza i tuoi amici</button><button type="button" class="btn ghost sm" data-a="copy" data-v="${esc(share)}">Invita un amico</button></div>
  ${soc.psnMsg?`<p class="hint">${soc.psnMsg}</p>`:''}</form>
  ${F.friends.length?feedBox():''}
  ${F.incoming.length?`<h3 class="sec">Richieste ricevute <small>${F.incoming.length}</small></h3><div class="fl">${F.incoming.map(s=>frRow(s,`<button class="btn sm" data-a="facc" data-v="${esc(s.accountId)}">Accetta</button><button class="x" data-a="fdec" data-v="${esc(s.accountId)}" aria-label="Rifiuta">×</button>`)).join('')}</div>`:''}
  <h3 class="sec">I tuoi amici <small>${F.friends.length}</small></h3>
  <div class="fl">${F.friends.length?F.friends.map(s=>`<button class="fr frb" data-a="chat" data-v="${esc(s.accountId)}">${avatar(s.avatar,'av',s.onlineId)}<span class="frn"><b>${esc(s.onlineId)}${vmark(s.verified)}${VIA[s.via]?` <span class="psn">${VIA[s.via]}</span>`:''}</b><small>${s.last?`${s.last.mine?'Tu: ':''}${esc(s.last.text)}`:`${s.plat||0} platini · tocca per scrivere`}</small></span>${s.unread?`<span class="ub">${s.unread}</span>`:s.last?`<small class="hint">${ago(s.last.at)}</small>`:''}</button>`).join(''):'<p class="hint">Ancora nessun amico. Cerca un nome qui sopra, sfoglia il Forum o la Classifica e tocca un utente per chiedergli l\'amicizia.</p>'}</div>
  ${F.outgoing.length?`<h3 class="sec">Richieste inviate</h3><div class="fl">${F.outgoing.map(s=>frRow(s,`<button class="btn ghost sm" data-a="fcan" data-v="${esc(s.accountId)}">Annulla</button>`)).join('')}</div>`:''}`;
}

/* ---------- chat privata ---------- */
function chatView(){
  const C=soc.chatData;
  const f=C&&C.friend;
  return `<button class="back" data-a="chback">‹ Amici</button>
  <div class="chathead">${f?avatar(f.avatar,'av',f.onlineId):'<i class="av"></i>'}<button class="frn" data-a="user" data-v="${esc(soc.chat)}"><b>${f?esc(f.onlineId)+vmark(f.verified):'…'}</b><small>${f?`${f.plat||0} platini · vedi il profilo`:''}</small></button></div>
  <div class="msgs" id="msgs">${msgsHtml()}</div>
  <form id="fmsg" class="cbox"><textarea id="mtext" maxlength="1000" placeholder="Scrivi un messaggio…" aria-label="Il tuo messaggio" required rows="1"></textarea><button class="btn snd" aria-label="Invia">${ic('send')}</button></form>
  <p class="hint">Messaggi privati: li vedete solo voi due.</p>`;
}
function msgsHtml(){
  const C=soc.chatData;
  if(!C)return '<p class="empty">Carico i messaggi…</p>';
  if(!C.messages.length)return '<p class="hint" style="text-align:center;padding:20px 0">Nessun messaggio. Rompi il ghiaccio: chiedigli a che platino sta lavorando.</p>';
  let lastDay='';
  return C.messages.map(m=>{const d=new Date(m.at).toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'});const sep=d!==lastDay?`<div class="day">${d}</div>`:'';lastDay=d;
    return sep+`<div class="msg${m.mine?' mine':''}"><span>${linkify(m.text)}</span><small>${new Date(m.at).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})}</small></div>`}).join('');
}
async function openChat(id){
  if(!auth){openLogin();return}
  view='classifica';soc.seg='amici';soc.chat=id;soc.chatData=null;render();window.scrollTo(0,0);
  await loadChat(true);
  clearInterval(chPoll);chPoll=setInterval(()=>{if(!soc.chat||view!=='classifica'||soc.seg!=='amici'){clearInterval(chPoll);return}if(!document.hidden)loadChat(false)},5000);
}
async function loadChat(scroll){
  const id=soc.chat;if(!id)return;
  let r;try{r=await api('/api/friends?action=chat&id='+encodeURIComponent(id))}catch(e){if(scroll){alert(e.message);soc.chat=null;renderClass()}return}
  if(soc.chat!==id)return;
  const lastId=C=>C&&C.messages.length?C.messages[C.messages.length-1].id:'';
  const before=soc.chatData?soc.chatData.messages.length:-1,last=lastId(soc.chatData);
  soc.chatData=r;
  if(view!=='classifica'||soc.seg!=='amici')return;
  const box=$('#msgs');
  if(!box){renderClass();}
  else if(before!==r.messages.length||last!==lastId(r)){box.innerHTML=msgsHtml();scroll=true;box.lastElementChild.classList.add('a-msg')}
  const head=document.querySelector('.chathead');if(head&&scroll===true&&before<0)renderClass();
  if(scroll){const l=$('#msgs');if(l&&l.lastElementChild)l.lastElementChild.scrollIntoView({block:'end'})}
  if(before<0)loadSummary();
}

/* ---------- forum ---------- */
function forumView(){
  if(!auth)return loginBox('Forum della community');
  if(!auth.user.verified)return `<div class="box"><h3>Forum della community</h3><p class="hint">Per leggere e scrivere nel forum basta avere <b>almeno un account collegato e verificato</b>: PlayStation, Steam o Xbox. Ci vuole un minuto.</p><button class="btn" data-a="nav" data-v="profilo">Collega un account</button></div>`;
  if(soc.fpost)return postView();
  const F=soc.forum;
  if(!F){loadForum(false);return '<p class="empty">Carico il forum…</p>'}
  return `<div class="chips">${[['','Tutti'],...Object.entries(FCATS)].map(([k,v])=>`<button class="chip" data-a="fcat" data-v="${k}" aria-pressed="${(soc.fcat||'')===k}">${v}</button>`).join('')}</div>
  <button class="btn" data-a="fnew" style="width:100%;margin-bottom:12px">${ic('edit')}Nuovo post</button>
  ${F.err?`<div class="box"><p class="hint">${esc(F.err)}</p></div>`:''}
  <div class="fl">${F.posts.length?F.posts.map(p=>`<button class="post" data-a="fopen" data-v="${esc(p.id)}"><span class="pmeta"><span class="pill">${esc(FCATS[p.cat]||'')}</span><small>${ago(p.active)}</small></span><b>${esc(p.title)}</b><span class="pex">${esc(p.excerpt)}</span><span class="pft">${avatar(p.avatar,'av sm',p.onlineId)}<span>${esc(p.onlineId)}${vmark(p.verified)}</span><span class="pr">${Object.entries(p.reactions||{}).map(([e,r])=>`${e}${r.n}`).join(' ')} ${ic('chat')}${p.comments}</span></span>${p.hidden?'<span class="warn">Nascosto dopo alcune segnalazioni (lo vedi solo tu)</span>':''}</button>`).join(''):'<p class="hint">Ancora nessun post qui. Scrivi il primo!</p>'}</div>
  ${F.more?'<button class="btn ghost" data-a="fmore" style="width:100%;margin-top:10px">Carica altri</button>':''}
  <p class="hint" style="margin-top:12px">Regole: rispetto per tutti, niente insulti, spam o dati personali. I contenuti segnalati da 3 persone vengono nascosti.</p>`;
}
async function loadForum(more){
  const off=more&&soc.forum?soc.forum.posts.length:0;
  try{const r=await api(`/api/forum?action=list&cat=${encodeURIComponent(soc.fcat||'')}&offset=${off}`);
    soc.forum={posts:(more&&soc.forum?soc.forum.posts:[]).concat(r.posts),more:r.more,err:''};
  }catch(e){soc.forum={posts:[],more:false,err:e.message}}
  if(view==='classifica'&&soc.seg==='forum'&&!soc.fpost)renderClass();
}
function postView(){
  const D=soc.fpd;
  const back='<button class="back" data-a="fback">‹ Forum</button>';
  if(!D)return back+'<p class="empty">Carico il post…</p>';
  if(D.err)return back+`<div class="box"><p class="hint">${esc(D.err)}</p></div>`;
  const p=D.post;
  return back+`<article class="box"><span class="pmeta"><span class="pill">${esc(FCATS[p.cat]||'')}</span><small>${ago(p.at)}</small></span><h2 style="font-size:28px">${esc(p.title)}</h2>
  <div class="cmh">${avatar(p.avatar,'av',p.onlineId)}<button class="frn" data-a="user" data-v="${esc(p.by)}"><b>${esc(p.onlineId)}${vmark(p.verified)}</b><small>vedi il profilo · chiedi l'amicizia</small></button></div>
  <div class="cmt">${linkify(p.text)}</div>${rxBar('fp',p,'')}
  <div class="row">${p.mine?`<button class="btn danger" data-a="fdelp">${soc.fdelAsk?'Tocca di nuovo per cancellare':'Cancella il post'}</button>`:`<button class="btn ghost sm" data-a="frep" data-v="">${ic('flag')}Segnala</button>`}</div></article>
  <h3 class="sec">Risposte <small>${D.comments.length}</small></h3>
  <div class="cm">${D.comments.length?D.comments.map(c=>`<div class="cmi${c.mine?' me':''}"><div class="cmh">${avatar(c.avatar,'av',c.onlineId)}<button class="frn" data-a="user" data-v="${esc(c.by)}"><b>${esc(c.onlineId)}${vmark(c.verified)}</b><small>${ago(c.at)}</small></button>${c.canDelete?`<button data-a="fdelc" data-v="${esc(c.id)}" aria-label="Cancella">${soc.fdelc===c.id?'Tocca per cancellare':ic('trash')}</button>`:`<button data-a="frep" data-v="${esc(c.id)}" aria-label="Segnala">${ic('flag')}</button>`}</div><div class="cmt">${linkify(c.text)}</div>${rxBar('fp',c,c.id)}</div>`).join(''):'<p class="hint">Ancora nessuna risposta.</p>'}</div>
  <form id="fpc" class="cbox"><textarea id="pctext" maxlength="1500" placeholder="Rispondi…" aria-label="La tua risposta" required rows="1"></textarea><button class="btn snd" aria-label="Rispondi">${ic('send')}</button></form>`;
}
async function openPost(id){
  view='classifica';soc.seg='forum';soc.fpost=id;soc.fpd=null;soc.rx2=null;soc.fdelAsk=false;soc.fdelc=null;render();window.scrollTo(0,0);
  await loadPost();
}
async function loadPost(){
  const id=soc.fpost;if(!id)return;
  try{const r=await api('/api/forum?action=post&id='+encodeURIComponent(id));if(soc.fpost===id)soc.fpd=r}catch(e){soc.fpd={err:e.message}}
  if(view==='classifica'&&soc.seg==='forum'&&soc.fpost===id)renderClass();
}
function openNewPost(){
  $('#miscBody').innerHTML=`<i class="grab"></i><h2>Nuovo post</h2><form id="fnp" style="display:grid;gap:12px">
  <label>Titolo<input id="npt" required maxlength="100" placeholder="Es. Cerco compagno per i trofei online di…"></label>
  <label>Sezione<select id="npc">${Object.entries(FCATS).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
  <label>Testo<textarea id="npx" required maxlength="3000" rows="7" placeholder="Scrivi qui…"></textarea></label>
  <p class="hint">Lo vedono tutti gli utenti con un account verificato. Niente dati personali (telefono, indirizzo…).</p><p class="hint" id="npm"></p>
  <div class="row"><button type="button" class="btn ghost" data-a="mclose">Annulla</button><button class="btn" id="npgo">Pubblica</button></div></form>`;
  $('#miscSheet').hidden=false;$('#npt').focus();
}
function openFReport(cid){
  $('#miscBody').innerHTML=`<i class="grab"></i><h2>Segnala</h2><form id="frp" style="display:grid;gap:12px" data-cid="${esc(cid||'')}">
  <label>Perché lo segnali?<select id="frr"><option>Insulti o molestie</option><option>Spam o pubblicità</option><option>Dati personali di qualcuno</option><option>Contenuto inappropriato</option><option>Altro</option></select></label>
  <div class="row"><button type="button" class="btn ghost" data-a="mclose">Annulla</button><button class="btn">Invia segnalazione</button></div></form>`;
  $('#miscSheet').hidden=false;
}

/* ---------- attività degli amici ---------- */
async function loadFeed(){
  try{soc.feed=(await api('/api/friends?action=feed')).items}catch(e){soc.feed=[]}
  if(view==='classifica'&&soc.seg==='amici'&&!soc.chat)renderClass();
}
function feedBox(){
  const F=soc.feed;
  if(!F)return '<div class="box"><h3>Cosa fanno i tuoi amici</h3><p class="hint">Carico…</p></div>';
  if(!F.length)return '';
  const show=soc.feedAll?F:F.slice(0,5);
  return `<div class="box"><h3>Cosa fanno i tuoi amici</h3><div class="feed">${show.map(i=>`<button class="fi" data-a="user" data-v="${esc(i.who)}">${img(i.icon)?`<img src="${img(i.icon)}" alt="" loading="lazy">`:'<i class="gi"></i>'}<span><b>${esc(i.onlineId)}${vmark(i.verified)}</b> ${i.type==='plat'?`ha platinato <b>${esc(i.name)}</b>`:`sta giocando a <b>${esc(i.name)}</b> · ${i.progress}%`}<small>${ago(i.at)}</small></span></button>`).join('')}</div>
  ${F.length>5?`<button class="btn ghost sm" data-a="feedall" style="width:100%">${soc.feedAll?'Mostra meno':`Vedi tutto (${F.length})`}</button>`:''}</div>`;
}

/* ---------- classifica tra amici ---------- */
async function loadFBoard(){
  try{soc.fboard=(await api('/api/friends?action=board')).board}catch(e){soc.fboard=[];soc.boardErr=e.message}
  if(view==='classifica'&&soc.seg==='tutti')renderClass();
}
function boardToggle(){return auth?`<div class="seg3" style="grid-template-columns:1fr 1fr;margin-bottom:12px">${[['tutti','Tutti'],['amici','Solo amici']].map(([k,v])=>`<button data-a="bmode" data-v="${k}" aria-pressed="${(soc.bmode||'tutti')===k}">${v}</button>`).join('')}</div>`:''}

/* ---------- gruppi pubblici ---------- */
async function loadPub(){
  try{soc.pub=(await api('/api/social?action=public&q='+encodeURIComponent(soc.pubq||''))).groups}catch(e){soc.pub=[]}
  if(view==='classifica'&&soc.seg==='gruppi'&&!soc.gcode)renderClass();
}
function pubBox(){
  if(!soc.pub){loadPub();return ''}
  return `<form id="fpg" class="box"><h3>Gruppi pubblici</h3><div class="srow"><input id="pgq" placeholder="Cerca per nome, es. Souls" value="${esc(soc.pubq||'')}" autocomplete="off"><button class="btn">Cerca</button></div>
  <div class="gl" style="margin-top:10px">${soc.pub.length?soc.pub.map(g=>`<div class="gbtn"><b>${esc(g.name)}</b><small>${g.members} ${g.members===1?'persona':'persone'} · ${g.challenges} sfid${g.challenges===1?'a':'e'}</small>${g.mine?`<button type="button" class="btn ghost sm" data-a="group" data-v="${esc(g.code)}">Apri</button>`:g.full?'<small>pieno</small>':`<button type="button" class="btn sm" data-a="pjoin" data-v="${esc(g.code)}">Entra</button>`}</div>`).join(''):`<p class="hint">${soc.pubq?'Nessun gruppo pubblico con questo nome.':'Ancora nessun gruppo pubblico: creane uno qui sotto e spunta "Pubblico".'}</p>`}</div></form>`;
}

/* ---------- sfide a tempo ---------- */
const MUNIT={points:'punti',gold:'ori',total:'trofei'};
function trChallenge(c,G,meAcc){
  const ended=c.ends&&Date.now()>c.ends,max=Math.max(1,...c.rows.map(r=>r.value)),win=ended&&c.rows[0]&&c.rows[0].value>0?c.rows[0]:null,u=MUNIT[c.metric]||'punti';
  return `<div class="box ch"><div class="chh"><span class="chi">${ic('clock')}</span><div><b>${esc(c.name)}</b><small>${ended?'Finita il ':'Finisce il '}${fmtDate(c.ends)}${win?` · vince ${esc(win.onlineId)}`:''}</small></div></div>
  ${c.rows.map((r,i)=>`<div class="cr"><span class="${i===0&&r.value>0?'crown':''}">${i===0&&r.value>0?(ended?ic('crown'):ic('fire')):i+1}</span><span>${esc(r.onlineId)}${r.started?'':' <span class="hint">· parte da adesso</span>'}</span><b>+${r.value.toLocaleString('it-IT')} ${u}</b><span class="bar${i===0&&r.value>0?' goldbar':''}"><i style="width:${Math.round(r.value/max*100)}%"></i></span></div>`).join('')}
  <p class="hint">Contano i ${MUNIT[c.metric]==='punti'?'punti trofeo (platino 300, oro 90, argento 30, bronzo 15)':c.metric==='gold'?'trofei d\'oro':'trofei di qualsiasi tipo'} presi da quando è iniziata la sfida. I numeri si aggiornano più volte al giorno.</p>
  <button class="thbtn" data-a="thread" data-v="${esc(c.id)}">${ic('chat')}Discussione della sfida${c.comments?`<span>${c.comments}</span>`:''}</button>
  ${c.by===meAcc||G.owner?`<button class="btn ghost" data-a="endch" data-v="${esc(c.id)}" style="min-height:38px;font-size:14px">Togli la sfida</button>`:''}</div>`;
}

/* ---------- classifica, gruppi, sfide ---------- */
// in classifica: tutte le piattaforme insieme o una sola
const BP={all:['Tutte','platini'],psn:['PlayStation','platini'],steam:['Steam','al 100%'],xbox:['Xbox','al 100%'],ra:['Retro','al 100%']};
const platOf=(s,p)=>p==='all'?s.plat||0:(s.px||{})[p]||0;
function boardFilter(){const c=soc.bp||'all';return `<div class="chips">${Object.entries(BP).map(([k,v])=>`<button class="chip" data-a="bplat" data-v="${k}" aria-pressed="${c===k}">${v[0]}</button>`).join('')}</div>`}
const boardHint=p=>p==='all'?'Contano i platini PlayStation e i giochi completati al 100% su Steam, Xbox e RetroAchievements.':p==='psn'?'Ordinati per platini, poi per punti trofeo (platino 300, oro 90, argento 30, bronzo 15).':'Contano i giochi completati al 100%, poi gli obiettivi sbloccati.';
function lrow(s,i,meAcc,p='all'){
  const px=Object.entries(s.px||{}).filter(([k,n])=>n>0&&BP[k]);
  const sub=p==='all'&&px.length>1?px.map(([k,n])=>`${BP[k][0]} ${n}`).join(' · '):p==='all'||p==='psn'?`${(s.total||0).toLocaleString('it-IT')} trofei · ${(s.points||0).toLocaleString('it-IT')} punti`:`${s.plat||0} platini in tutto`;
  return `<div class="lr${s.accountId===meAcc?' me':''}" data-a="user" data-v="${esc(s.accountId)}" role="button" tabindex="0"><span class="rk">${i+1}</span>${avatar(s.avatar,'av',s.onlineId)}<span class="nm"><b>${esc(s.onlineId)}${s.verified?'<i class="vb" title="Account verificato">✓</i>':'<span class="nv">non verificato</span>'}</b><small>${sub}</small></span><span class="pt"><b>${platOf(s,p)}</b><small>${BP[p][1]}</small></span></div>`;
}
async function loadBoard(){
  soc.boardErr='';const p=soc.bp||'all';
  try{const r=await api('/api/social?action=board&p='+p);if((soc.bp||'all')!==p)return;soc.board=r}catch(e){soc.boardErr=e.message;soc.board={board:[],me:null}}
  if(view==='classifica')renderClass();
}
async function loadGroups(){
  try{const r=await api('/api/social?action=groups');soc.groups=r.groups;soc.err=''}catch(e){soc.groups=[];soc.err=e.message}
  if(view==='classifica')renderClass();
}
async function loadGroup(code){
  soc.gcode=code;soc.group=null;soc.leaveAsk=false;renderClass();
  try{soc.group=await api('/api/social?action=group&code='+encodeURIComponent(code));soc.err=''}catch(e){soc.err=e.message;soc.gcode=null}
  if(view==='classifica')renderClass();
}
function renderClass(){
  const el=$('#vClass');
  const sb=auth&&soc.sum?(soc.sum.requests||0)+(soc.sum.unread||0):0;
  const seg=`<div class="seg">${[['tutti','Classifica'],['gruppi','Sfide'],['amici','Amici'],['forum','Forum']].map(([k,v])=>`<button aria-pressed="${soc.seg===k}" data-a="seg" data-v="${k}">${v}${k==='amici'&&sb?`<i class="sb">${sb>9?'9+':sb}</i>`:''}</button>`).join('')}</div>`;
  const meAcc=auth&&auth.user.accountId;
  if(soc.seg==='amici'){el.morph=seg+amiciView();if(soc.chat){const l=$('#msgs');if(l&&l.lastElementChild)l.lastElementChild.scrollIntoView({block:'end'})}return}
  if(soc.seg==='forum'){el.morph=seg+forumView();return}
  if(soc.seg==='tutti'){
    const p=soc.bp||'all',top=seg+boardToggle()+boardFilter();
    if(auth&&soc.bmode==='amici'){
      if(!soc.fboard){el.morph=top+'<p class="empty">Carico la classifica dei tuoi amici…</p>';loadFBoard();return}
      const all=soc.fboard,fb=(p==='all'?[...all]:all.filter(x=>(x.px||{})[p]!=null)).sort((a,b)=>platOf(b,p)-platOf(a,p)||(b.points||0)-(a.points||0)),mi=fb.findIndex(x=>x.accountId===meAcc);
      el.morph=top+(all.length<2?`<div class="box"><p class="hint">Aggiungi degli amici per vedere la vostra classifica.</p><button class="btn" data-a="seg" data-v="amici">Trova amici</button></div>`:`<div class="box next">${mi>=0?`<h3>Sei ${mi+1}° su ${fb.length} tra i tuoi amici</h3>`:`<h3>Non hai collegato ${BP[p][0]}</h3>`}<p>${boardHint(p)}</p></div>`)+`<div class="lb">${fb.map((x,i)=>lrow(x,i,meAcc,p)).join('')}</div>`;
      return;
    }
    if(!soc.board){el.morph=top+'<p class="empty">Carico la classifica…</p>';loadBoard();return}
    const b=soc.board.board||[];
    el.morph=top+(soc.boardErr?`<div class="box"><p class="hint">${esc(soc.boardErr)}</p></div>`:'')
      +(auth?`<div class="box next">${soc.board.me&&soc.board.me.rank?`<h3>Sei ${soc.board.me.rank}° su ${soc.board.me.total}</h3>`:''}<p>${soc.board.me&&soc.board.me.priv?'Il tuo profilo è privato, quindi qui non compari. Puoi cambiarlo in Profilo › Impostazioni › Account.':boardHint(p)}</p></div>`:`<div class="box"><h3>Entra in classifica</h3><p class="hint">Crea un account con nome utente e password, poi collega PlayStation, Steam o Xbox.</p><button class="btn" data-a="login">Entra o registrati</button></div>`)
      +`<div class="lb">${b.length?b.map((s,i)=>lrow(s,i,meAcc,p)).join(''):(soc.boardErr?'':'<p class="empty">Ancora nessuno in questa classifica.</p>')}</div>`;
    return;
  }
  if(!auth){el.morph=seg+`<div class="box"><h3>Gruppi e sfide con gli amici</h3><p class="hint">Crea un gruppo, manda il codice agli amici e fate a gara a chi platina prima. Per usarli entra o crea un account.</p><button class="btn" data-a="login">Entra o registrati</button></div>`;return}
  if(soc.gcode&&soc.thread){el.morph=seg+threadView();return}
  if(soc.gcode){
    const G=soc.group;
    if(!G){el.morph=seg+'<p class="empty">Carico il gruppo…</p>';return}
    const share=`Entra nel mio gruppo "${G.name}" su Phantom Trophy! Vai su https://platini-ps5.vercel.app › Community › Sfide › Entra in un gruppo, codice: ${G.code}`;
    const myNp=heads(list()).filter(g=>g.np).sort((a,b)=>a.title.localeCompare(b.title,'it'));
    el.morph=seg+`<button class="back" data-a="gback">‹ I miei gruppi</button>
    <div class="box"><h3>${esc(G.name)}${G.public?' <span class="pill">pubblico</span>':''}</h3>${G.owner?`<button class="btn ghost sm" data-a="gpub" style="margin-bottom:8px">${G.public?'Rendilo privato (solo con codice)':'Rendilo pubblico'}</button>`:''}<p class="hint">Codice invito</p><div class="codebig">${esc(G.code)}</div><button class="btn" data-a="copy" data-v="${esc(share)}">Copia l'invito da mandare agli amici</button></div>
    <h3 class="sec">Classifica del gruppo</h3><div class="lb">${G.members.map((s,i)=>lrow(s,i,meAcc)).join('')}</div>
    <h3 class="sec">Sfide</h3>
    ${G.challenges.length?G.challenges.map(c=>{
      if(c.type==='tr')return trChallenge(c,G,meAcc);
      const ended=c.ends&&Date.now()>c.ends,win=c.rows.find(r=>r.plat);
      return `<div class="box ch"><div class="chh">${img(c.icon)?`<img src="${img(c.icon)}" alt="">`:''}<div><b>${esc(c.name)}</b><small>${c.ends?(ended?'Finita il ':'Scade il ')+fmtDate(c.ends):'Senza scadenza'}${win?` · ${esc(win.onlineId)} ha platinato per primo`:''}</small></div></div>
      ${c.rows.map((r,i)=>`<div class="cr"><span class="${r.plat?'crown':''}">${r.plat?(i===0?ic('crown'):ic('trophy')):i+1}</span><span>${esc(r.onlineId)}${r.started?'':' <span class="hint">· non ancora iniziato</span>'}</span><b>${r.plat?'Platinato':r.progress+'%'}</b><span class="bar${r.plat?' goldbar':''}"><i style="width:${r.plat?100:r.progress}%"></i></span></div>`).join('')}
      <button class="thbtn" data-a="thread" data-v="${esc(c.id)}">${ic('chat')}Discussione della sfida${c.comments?`<span>${c.comments}</span>`:''}</button>
      ${c.by===meAcc||G.owner?`<button class="btn ghost" data-a="endch" data-v="${esc(c.id)}" style="min-height:38px;font-size:14px">Togli la sfida</button>`:''}</div>`}).join(''):'<p class="hint" style="margin-bottom:12px">Nessuna sfida ancora: creane una qui sotto.</p>'}
    ${ideasBox(G)}
    <form id="fch" class="box"><h3>Nuova sfida</h3>
      <label class="hint">Tipo di sfida<select id="cht"><option value="plat">Chi platina prima un gioco</option><option value="tr">Sfida a tempo sui trofei</option></select></label>
      <div id="chmet" hidden><label class="hint">Chi fa di più<select id="chm"><option value="points">Punti trofeo</option><option value="gold">Trofei d'oro</option><option value="total">Trofei (qualsiasi)</option></select></label>
      <label class="hint">Durata<select id="chtd"><option value="3">3 giorni</option><option value="7" selected>1 settimana</option><option value="14">2 settimane</option><option value="30">1 mese</option></select></label>
      <p class="hint">Contano i trofei presi da adesso alla fine, in qualsiasi gioco.</p></div>
      <div id="chgame">
      <label class="hint">Gioco<input id="chq" required placeholder="Scrivi il nome, es. Astro Bot" autocomplete="off" role="combobox" aria-controls="chsug" aria-expanded="false"></label>
      <div id="chsug" class="sug" role="listbox" hidden></div>
      <label class="hint">Durata<select id="chd"><option value="0">Senza scadenza</option><option value="7">1 settimana</option><option value="14">2 settimane</option><option value="30" selected>1 mese</option><option value="60">2 mesi</option><option value="90">3 mesi</option></select></label>
      <p class="hint">Vince chi prende il platino per primo. Se nessuno ci riesce, conta la percentuale.</p></div>
      <button class="btn">Lancia la sfida</button></form>
    <button class="btn danger" data-a="leave">${soc.leaveAsk?'Tocca di nuovo per uscire dal gruppo':'Esci dal gruppo'}</button>`;
    return;
  }
  if(!soc.groups){el.morph=seg+'<p class="empty">Carico i tuoi gruppi…</p>';loadGroups();return}
  el.morph=seg+(soc.err?`<div class="box"><p class="hint">${esc(soc.err)}</p></div>`:'')
    +`<div class="gl">${soc.groups.length?soc.groups.map(g=>`<button class="gbtn" data-a="group" data-v="${esc(g.code)}"><b>${esc(g.name)}</b><small>${g.members} ${g.members===1?'persona':'persone'} · ${g.challenges} sfid${g.challenges===1?'a':'e'}</small><span>›</span></button>`).join(''):'<p class="hint">Non sei ancora in nessun gruppo.</p>'}</div>
    <form id="fgc" class="box" style="margin-top:14px"><h3>Crea un gruppo</h3><input id="gcn" placeholder="Nome del gruppo, es. I cacciatori di platini" maxlength="40" autocomplete="off"><label class="cb"><input type="checkbox" id="gcp"> Pubblico: chiunque può trovarlo ed entrare</label><button class="btn">Crea</button></form>
    ${pubBox()}
    <form id="fgj" class="box"><h3>Entra in un gruppo</h3><input id="gjc" placeholder="Codice invito, es. K7M2QX" maxlength="6" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase;letter-spacing:2px"><button class="btn ghost">Entra</button></form>`;
}

/* ---------- idee per le sfide ---------- */
// giochi PS5 noti per avere un platino divertente e alla portata
const FUN_PLATS=[
  ['ASTRO BOT','Allegro, pieno di sorprese e senza trofei frustranti'],
  ["Marvel's Spider-Man 2",'Volteggiare per New York è un piacere: il platino arriva giocando'],
  ['Ratchet & Clank: Rift Apart','Azione e armi folli, platino rilassato'],
  ["Sackboy: A Big Adventure",'Perfetto da fare in coppia con un amico'],
  ['It Takes Two','Si gioca in due: ideale per una sfida tra amici'],
  ['Stray','Breve e originale: giochi nei panni di un gatto'],
  ['Ghost of Tsushima',"Un mondo bellissimo da esplorare, platino senza stress"],
  ['Kena: Bridge of Spirits','Avventura colorata con qualche sfida in più']
];
function ideasBox(G){
  const ideas=G.ideas||[];
  return `<div class="box"><h3>Idee per la prossima sfida</h3>
  ${ideas.length?`<p class="hint">Giochi che avete iniziato in più persone e che nessuno ha ancora platinato:</p><div class="gl">${ideas.map(i=>`<button class="gbtn" data-a="idea" data-v="${esc(i.name)}">${img(i.icon)?`<img src="${img(i.icon)}" alt="" style="width:44px;height:44px;border-radius:10px;object-fit:cover">`:''}<b>${esc(i.name)}</b><small>${i.players} di voi · media ${i.avg}%</small></button>`).join('')}</div>`:'<p class="hint">Quando più persone del gruppo avranno iniziato lo stesso gioco, lo vedrai qui.</p>'}
  <p class="hint" style="margin-top:6px">Platini consigliati, divertenti e alla portata:</p>
  <div class="chips" style="flex-wrap:wrap">${FUN_PLATS.map(([n,why])=>`<button class="chip" data-a="idea" data-v="${esc(n)}" title="${esc(why)}">${esc(n)}</button>`).join('')}</div>
  <p class="hint">Tocca un'idea per metterla nella sfida qui sotto.</p></div>`;
}

