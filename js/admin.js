// Phantom Trophy: pagina di chi gestisce il sito (Impostazioni › Admin).
// Qui c'è solo il disegno: i dati li dà il server, e solo all'account giusto (api/admin.js).
let adm=null,admAt=0,admBusy=false,admAsk=null;
async function loadAdm(force){
  if(admBusy||!auth||!auth.user.admin||(!force&&adm&&Date.now()-admAt<60000))return;
  admBusy=true;
  try{const r=await api('/api/admin?action=home');if(auth)adm=r}catch(e){adm={err:e.message}}
  admBusy=false;admAt=Date.now();
  if(view==='profilo'&&(setPg==='admin'||setPg==='menu'))renderProf();
}
async function admDo(action,id){
  try{await api('/api/admin?action='+action,{body:{id}});adm=null;loadAdm(true)}catch(e){alert(e.message)}
  renderProf();
}
const ADMT={forum:'Forum',note:'Nota',profilo:'Profilo'};
const admPf=k=>k==='psn'?'PlayStation':(EXTP[k]||{}).n||k;
function admReport(r){
  const C=r.content,what=r.type==='profilo'?`Profilo segnalato: <b>${esc(r.about)}</b>`:C?`${esc(C.title)} · di <b>${esc(r.author)}</b>${C.hidden?' · nascosto':''}`:'Il contenuto non c\'è più';
  return `<div class="box"><span class="pmeta"><span class="pill">${ADMT[r.type]||'Altro'}</span><small>${r.at?ago(r.at):''}</small></span>
  <p class="adw">${what}</p>${C?`<blockquote class="adq">${esc(C.text)}</blockquote>`:''}
  <p class="hint">${r.reason?`Motivo: ${esc(r.reason)}`:'Nessun motivo scritto.'}${r.by?` · segnalato da ${esc(r.by)}`:''}</p>
  <div class="row"><button class="btn ghost sm" data-a="admdone" data-v="${esc(r.id)}">Segna come vista</button>${C?`<button class="btn danger sm" data-a="admdel" data-v="${esc(r.id)}">${admAsk===r.id?'Tocca ancora':'Cancella'}</button>`:''}</div></div>`;
}
function admService(s){
  const sub=[s.text,s.left!=null?`${s.left} richieste rimaste in quell'ora`:'',s.at?`ultima richiesta ${ago(s.at)}`:''].filter(Boolean).join(' · ')||'Risponde';
  return `<div class="adr"><i class="ad${s.ok==null?'n':s.ok?'y':'x'}" role="img" aria-label="${s.ok==null?'Sconosciuto':s.ok?'Funziona':'Problema'}"></i><div><b>${esc(s.name)}</b><small>${esc(sub)}</small></div></div>`;
}
function admCron(c){
  if(!c)return {name:'Aggiornamento della notte',ok:null,text:'Lo vedrai dopo il prossimo, verso le 5 del mattino'};
  if(!c.end)return {name:'Aggiornamento della notte',ok:Date.now()-c.start<6e5?null:false,text:Date.now()-c.start<6e5?'In corso':`Si è interrotto, era partito ${ago(c.start)}`};
  const old=Date.now()-c.end>26*36e5;
  return {name:'Aggiornamento della notte',ok:!old&&c.users>=c.of,text:`${ago(c.end)} · ${c.users} iscritti su ${c.of}${old?' · manca quello di stanotte':''}`};
}
function admView(){
  loadAdm();
  if(!adm)return '<p class="empty">Carico…</p>';
  if(adm.err)return `<div class="box"><p class="hint">${esc(adm.err)}</p><button class="btn ghost" data-a="admload">Riprova</button></div>`;
  const N=adm.numbers,n=v=>(+v||0).toLocaleString('it-IT');
  return `<div class="kp adk"><div><b>${n(N.users)}</b><span>iscritti</span></div><div><b>${n(N.posts)}</b><span>post</span></div><div><b>${n(N.groups)}</b><span>gruppi</span></div><div><b>${n(N.catalog)}</b><span>giochi in catalogo</span></div></div>
  <h3 class="sec">Segnalazioni <small>${adm.reports.length}</small></h3>
  ${adm.reports.length?adm.reports.map(admReport).join(''):'<div class="box"><p class="hint">Nessuna segnalazione da vedere.</p></div>'}
  <h3 class="sec">Stato del sito</h3><div class="box adl">${[...adm.services,admCron(adm.cron)].map(admService).join('')}</div>
  <h3 class="sec">Iscritti <small>${adm.users.length}</small></h3>
  <div class="lb">${adm.users.map(u=>`<div class="lr" data-a="user" data-v="${esc(u.accountId)}" role="button" tabindex="0">${avatar(u.avatar,'av',u.onlineId)}<span class="nm"><b>${esc(u.onlineId)}</b><small>${u.since?'dal '+fmtDate(u.since)+' · ':''}${u.links.map(admPf).join(', ')||'nessun account collegato'}</small></span><span class="pt"><b>${n(u.plat)}</b><small>platini</small></span></div>`).join('')}</div>
  <button class="btn ghost" data-a="admload" style="width:100%">Aggiorna</button>
  <p class="hint" style="margin:12px 0 20px">Questa pagina la vedi solo tu. Chat private e note personali qui non ci sono.</p>`;
}
