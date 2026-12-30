// Phantom Trophy: dati, salvataggio, server, PSN
/* ---------- aggiornamento dello schermo senza far lampeggiare le immagini ----------
   Invece di ridisegnare tutto, cambia solo gli elementi diversi: le foto già caricate restano al loro posto. */
function morphAttrs(a,b){
  for(const at of [...a.attributes])if(!b.hasAttribute(at.name))a.removeAttribute(at.name);
  for(const at of b.attributes)if(a.getAttribute(at.name)!==at.value)a.setAttribute(at.name,at.value);
}
const mkey=e=>e.getAttribute('data-id')||e.getAttribute('data-t')||(e.getAttribute('data-a')==='user'?e.getAttribute('data-v'):null);
function morphKids(a,b){
  const bn=[...b.childNodes];
  for(let i=0;i<bn.length;i++){
    let x=a.childNodes[i];const y=bn[i];
    // elementi con un nome (giochi, trofei, persone): se hanno cambiato posto li sposta invece di ridisegnarli
    const k=y.nodeType===1?mkey(y):null;
    if(k&&x&&(x.nodeType!==1||mkey(x)!==k)){
      for(let j=i+1;j<a.childNodes.length;j++){const z=a.childNodes[j];if(z.nodeType===1&&z.nodeName===y.nodeName&&mkey(z)===k){a.insertBefore(z,x);x=z;break}}
    }
    if(!x){a.appendChild(y);continue}
    if(x.nodeType!==y.nodeType||x.nodeName!==y.nodeName){a.replaceChild(y,x);continue}
    if(x.nodeType!==1){if(x.nodeValue!==y.nodeValue)x.nodeValue=y.nodeValue;continue}
    // un'immagine diversa: meglio un elemento nuovo che cambiare quella vecchia
    if(x.nodeName==='IMG'&&x.getAttribute('src')!==y.getAttribute('src')){a.replaceChild(y,x);continue}
    const typing=x===document.activeElement;
    morphAttrs(x,y);
    if(x.nodeName==='TEXTAREA'){if(!typing&&x.value!==y.value)x.value=y.value;continue}
    if(x.nodeName==='INPUT'){if(!typing){if(x.type==='checkbox'||x.type==='radio')x.checked=y.hasAttribute('checked');else if(x.value!==(y.getAttribute('value')||''))x.value=y.getAttribute('value')||''}continue}
    if(x.nodeName==='svg'||x.nodeName==='SVG'){if(x.innerHTML!==y.innerHTML)a.replaceChild(y,x);continue}
    morphKids(x,y);
    if(x.nodeName==='SELECT'&&!typing){const o=[...y.options].find(o=>o.hasAttribute('selected'));x.value=o?o.value:(x.options[0]?x.options[0].value:'')}
  }
  while(a.childNodes.length>bn.length)a.removeChild(a.lastChild);
}
function morph(el,html){
  if(!el.firstChild){el.innerHTML=html;return}
  const t=document.createElement('template');t.innerHTML=html;morphKids(el,t.content);
}
Object.defineProperty(Element.prototype,'morph',{set(html){morph(this,html)},configurable:true});
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const img=u=>/^https?:\/\//i.test(u||'')?esc(String(u).replace(/^http:\/\//i,'https://')):'';
const TY={platino:'Platino',oro:'Oro',argento:'Argento',bronzo:'Bronzo'};
const PT={platinum:'platino',gold:'oro',silver:'argento',bronze:'bronzo'};
const ST={dafare:'Da iniziare',corso:'In corso',pausa:'In pausa',plat:'Platinato',desideri:'Desideri'};
const PR={1:'Alta',2:'Media',3:'Bassa'};
const LS='platini-ps5-v1',LP='platini-psn-v1',LA='platini-auth-v1';
let pf='tutte',games={},psn=null,auth=null,view='giochi',open=null,tab='trofei',filt='tutti',sort='recenti',tf='tutti',tsort='gioco',q='',delAsk=false,busy=false,nextIdx=0,justDone=null;
let soc={seg:'tutti',board:null,boardErr:'',groups:null,group:null,gcode:null,err:'',leaveAsk:false};
/* ---------- icone: un solo stile, al posto delle emoji ---------- */
const IC={
  game:'<rect x="3" y="7" width="18" height="11" rx="5"/><path d="M8 11v3M6.5 12.5h3M15 12h.01M17 14h.01"/>',star:'<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.8z"/>',
  globe:'<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/>',users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.8 3.3-5.5 6.5-5.5s5.7 1.7 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .8 3.1 2.5 3.5 5.2"/>',
  chat:'<path d="M4 5h16v11H11l-5 4v-4H4z"/>',edit:'<path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"/>',spark:'<path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6-5.6-1.9 5.6-1.9zM19 16v4M17 18h4"/>',
  note:'<path d="M5 3.5h14v17H5zM8.5 8.5h7M8.5 12h7M8.5 15.5h4"/>',lock:'<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',refresh:'<path d="M20 11a8 8 0 0 0-14.5-3.5L4 9M4 4.5V9h4.5M4 13a8 8 0 0 0 14.5 3.5L20 15M20 19.5V15h-4.5"/>',
  clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',photo:'<path d="M4 7.5h3.5L9 5h6l1.5 2.5H20V19H4z"/><circle cx="12" cy="13" r="3.5"/>',bell:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4"/>',down:'<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/>',
  cart:'<path d="M3 4h2.5l2.2 11h10L20 8H6.5"/><circle cx="9" cy="19" r="1.3"/><circle cx="16.5" cy="19" r="1.3"/>',play:'<path d="M8 5.5v13l10.5-6.5z"/>',flag:'<path d="M6 21V4M6 4.5h11l-2.5 4 2.5 4H6"/>',trash:'<path d="M4.5 6.5h15M9 6.5V4h6v2.5M6.5 6.5l1 14h9l1-14M10 10.5v6M14 10.5v6"/>',
  pin:'<path d="M9 3.5h6l-.5 6 3 3.5h-11l3-3.5zM12 13v7.5"/>',save:'<path d="M5 4h11l3.5 3.5V20H5zM8.5 4v5h6V4M8.5 20v-6h7v6"/>',copy:'<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 5.5v-1.5H4v11.5h1.5"/>',check:'<path d="M5 12.5l4.5 4.5L19.5 7"/>',
  target:'<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.01"/>',trophy:'<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',crown:'<path d="M4 18.5h16L21 7.5l-5 4-4-6.5-4 6.5-5-4z"/>',fire:'<path d="M12 3c1 4 5.5 6 5.5 11a5.5 5.5 0 0 1-11 0c0-2.5 1.5-4 2.5-5 .3 1.8 1 2.5 1.8 3C11.5 9 10.5 6 12 3z"/>',
  send:'<path d="M12 19.5V5M5.5 11.5L12 5l6.5 6.5"/>',warn:'<path d="M12 4l9 16H3zM12 10v4.5M12 17.3h.01"/>',moon:'<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7"/>',smile:'<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14c1.8 2.5 5.2 2.5 7 0M9 9.5h.01M15 9.5h.01"/>'};
const ic=(n,c='')=>`<svg class="ic${c?' '+c:''}" viewBox="0 0 24 24" aria-hidden="true">${IC[n]||''}</svg>`;
const loading={};
const nid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const list=()=>Object.values(games);
const owned=()=>list().filter(g=>g.status!=='desideri');
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const sumC=c=>c?(+c.bronze||0)+(+c.silver||0)+(+c.gold||0)+(+c.platinum||0):0;
const isBase=x=>!x.group||x.group==='default';
const base=g=>g.trophies.filter(isBase);
const extOf=g=>{const m=/^(st|xb|ra):/.exec(g.id||'');return m?{st:'steam',xb:'xbox',ra:'ra'}[m[1]]:null};
const PLAT_LBL={psn:'PlayStation',steam:'Steam',xbox:'Xbox',ra:'Retro',manual:'Aggiunti da te'};
const srcOf=g=>g.np?'psn':extOf(g)||'manual';
const shareKey=g=>g.np||(extOf(g)?g.id:null);
const stale=g=>(!!g.np||!!extOf(g))&&!g.trophies.length;
const psnEarned=g=>g.np?sumC(g.earned):extOf(g)&&!g.trophies.length?((g.xe||{}).earned||0):g.trophies.filter(x=>x.done).length;
function cnt(g){
  if(stale(g))return g.np?[sumC(g.earned),sumC(g.defined)]:[(g.xe||{}).earned||0,(g.xe||{}).total||0];
  if(g.trophies.length){const b=base(g);return [b.filter(x=>x.done).length,b.length]}
  return [0,0];
}
// Steam tiene privati i progressi e non ne conosciamo nessuno: non è "0%", è "non si sa"
const hidProg=g=>!!(g.xe||{}).priv&&!g.trophies.some(x=>x.done);
function prog(g){const [d,t]=cnt(g);return t?Math.round(d/t*100):0}
/* ---------- versioni PS4 e PS5 dello stesso gioco ----------
   Sul PSN sono due liste di trofei separate: restano separate nei dati, ma nell'app sono un gioco solo. */
const verKeys=new Map();
function verKey(t){
  let k=verKeys.get(t);
  if(k==null){k=fold(String(t||'').replace(/[™®©]/g,'')).replace(/\b(ps ?[45]|playstation ?[45])( edition)?\b/g,' ').replace(/^(trofei|trophies)( di| per| of)? /,'').replace(/\s+/g,' ').trim();verKeys.set(t,k)}
  return k;
}
// stesso titolo ma trofei diversi (per esempio originale e remake) = giochi diversi
function sameGame(a,b){
  if(!a.trophies.length||!b.trophies.length)return true;
  const [x,y]=a.trophies.length<b.trophies.length?[a,b]:[b,a],N=new Set(y.trophies.map(t=>fold(t.name)));
  return x.trophies.filter(t=>N.has(fold(t.name))).length>=x.trophies.length/2;
}
// gruppi di versioni: la prima è quella più avanti (platinata, poi percentuale più alta)
function families(){
  const by=new Map(),out=[];
  for(const g of list()){
    if(!g.np||g.status==='desideri'){out.push([g]);continue}
    const k=verKey(g.title)||g.id,A=by.get(k)||[];by.set(k,A);
    const f=A.find(f=>sameGame(f[0],g));
    if(f)f.push(g);else{const n=[g];A.push(n);out.push(n)}
  }
  for(const f of out)if(f.length>1)f.sort((a,b)=>((b.status==='plat')-(a.status==='plat'))||prog(b)-prog(a)||String(b.psnUpdated||'').localeCompare(String(a.psnUpdated||'')));
  return out;
}
const vers=g=>families().find(f=>f.includes(g))||[g];
const heads=L=>{const H=new Set(families().map(f=>f[0]));return L.filter(g=>H.has(g))};
// nome senza "PlayStation 4 Edition", solo quando le versioni sono unite
const verTitle=(g,f)=>f.length<2?g.title:g.title.replace(/\s*[:–-]?\s*\(?\b(PlayStation\s*®?\s*[45]|PS[45])(?![0-9])(\s+Edition)?\)?/gi,'').trim()||g.title;
const platOrd=p=>({PS5:0,PS4:1}[p]??2);
const verPlat=f=>[...new Set(f.flatMap(g=>String(g.platform||'').split(',')).filter(Boolean))].sort((a,b)=>platOrd(a)-platOrd(b)).join(' · ');
const setSync=(t,err)=>{const e=$('#sync');e.dataset.k=/^Aggiornato dal PSN/.test(t||'')?'psn':'';e.textContent=t||'';e.className=err?'err':''};
const fmtRate=r=>r.toLocaleString('it-IT',{maximumFractionDigits:r<1?2:1});
const fmtDate=d=>new Date(d).toLocaleDateString('it-IT',{day:'numeric',month:'short',year:'numeric'});

function cleanTnotes(o){
  const out={};if(!o||typeof o!=='object')return out;
  for(const [k,v] of Object.entries(o).slice(0,500)){if(!v||!String(v.t||'').trim())continue;out[String(k).slice(0,12)]={t:String(v.t).slice(0,2000),v:['amici','tutti'].includes(v.v)?v.v:'io',...(v.m?{m:1}:{})}}
  return out;
}
function cleanWhen(o){
  const out={};if(!o||typeof o!=='object')return out;
  for(const [k,v] of Object.entries(o).slice(0,300)){if(!v||typeof v!=='object')continue;const e={};for(const n of ['a','c','m','e','f','n'])if(+v[n]>0)e[n]=+v[n];if(v.z)e.z=String(v.z).slice(0,40);out[String(k).slice(0,12)]=e}
  return out;
}
function cleanRmap(r){
  if(!r||typeof r!=='object'||!Array.isArray(r.steps))return null;
  const P=r.prefs||{};
  return {v:+r.v||0,saved:+r.saved||Date.now(),prefs:{style:String(P.style||'story'),miss:String(P.miss||'first'),online:String(P.online||'first'),dlc:!!P.dlc},
    steps:r.steps.slice(0,20).map(x=>({key:String(x&&x.key||'other').slice(0,12),...(x&&x.n?{n:String(x.n).slice(0,48)}:{}),ids:(Array.isArray(x&&x.ids)?x.ids:[]).slice(0,400).map(String)}))};
}
function norm(g,id){
  // difficoltà e ore valgono solo se calcolate dall'app (rarità, guida o catalogo)
  const o=tradG(norm0(g,id));
  if(!o.hoursSrc)o.hours=0;
  if(o.trophies.length||o.guide)autoDiff(o);else if(!o.diffSrc)o.diff=0;
  return o;
}
// testi scritti a mano per i giochi solo in inglese o tradotti male (js/traduzioni.js)
const tradG=g=>{const T=globalThis.Traduzioni,c=g.cat;if(T){T.trofei(g.np||(c?(c.src==='steam'?'st:':'')+c.id:g.id),g.trophies);if(g.guide){g.guide.hours=T.ore(g.guide.hours);g.guide.note=T.nota(g.guide.note)}}return g};
function norm0(g,id){
  return {id,title:String(g.title||'Senza titolo'),status:ST[g.status]?g.status:'dafare',statusSet:!!g.statusSet,diffSet:false,diffRate:g.diffRate==null?null:+g.diffRate,diff:Math.min(10,Math.max(0,Math.round((+g.diff||0)*2)/2)),hours:Math.max(0,+g.hours||0),played:Math.max(0,+g.played||0),prio:PR[g.prio]?+g.prio:2,online:!!g.online,notes:String(g.notes||''),nvis:['amici','tutti'].includes(g.nvis)?g.nvis:'io',nmod:g.nmod?1:0,tnotes:cleanTnotes(g.tnotes),diffSrc:String(g.diffSrc||''),hoursSrc:String(g.hoursSrc||''),
    links:(Array.isArray(g.links)?g.links:[]).filter(l=>/^https:\/\//i.test(l&&l.url||'')).map(l=>({id:String(l.id||nid()),name:String(l.name||''),url:String(l.url)})),
    trophies:(Array.isArray(g.trophies)?g.trophies:[]).map(x=>({id:String(x.id??nid()),name:String(x.name||'Trofeo'),nameEn:String(x.nameEn||''),desc:String(x.desc||''),type:TY[x.type]?x.type:'bronzo',miss:!!x.miss,mu:!!x.mu,done:!!x.done,date:x.date||null,rate:x.rate==null?null:+x.rate,hidden:!!x.hidden,group:String(x.group||'default'),icon:String(x.icon||'')})),
    np:/^(st|xb|ra):/.test(id)?null:g.np||null,svc:g.svc==='trophy'?'trophy':'trophy2',icon:String(g.icon||''),platform:String(g.platform||''),progress:+g.progress||0,defined:g.defined||null,earned:g.earned||null,psnUpdated:g.psnUpdated||null,tUpdated:g.tUpdated||null,xe:g.xe&&typeof g.xe==='object'?g.xe:null,
    guide:g.guide&&typeof g.guide==='object'?g.guide:null,groups:Array.isArray(g.groups)?g.groups.map(x=>({id:String(x.id),name:String(x.name||''),icon:String(x.icon||'')})):[],
    cmiss:Array.isArray(g.cmiss)?g.cmiss.map(String):null,cmu:Array.isArray(g.cmu)?g.cmu.map(String):null,
    rmap:cleanRmap(g.rmap),
    cat:g.cat&&typeof g.cat==='object'?{src:g.cat.src==='steam'?'steam':'psn',id:String(g.cat.id||''),platform:String(g.cat.platform||'')}:null,catNo:+g.catNo||0,cdone:Array.isArray(g.cdone)?g.cdone.map(String):null,
    tv:+g.tv||0,created:+g.created||Date.now(),updated:+g.updated||0};
}

/* ---------- salvataggio sul telefono (una lista per ogni account del sito) ---------- */
let ownerId=null; // account a cui appartengono i giochi in memoria
const gkey=()=>ownerId?LS+':'+ownerId:LS;
// profilo PSN collegato all'account (può non esserci)
const psnFrom=(u,last)=>u&&u.psn?{user:u.psn.name,accountId:String(u.psn.id),avatar:u.psn.avatar||'',last:last||0}:null;
function setUser(u){if(auth&&u&&u.color&&u.color!==auth.user.color)setTimeout(applyTheme,0);
  auth.user=u;saveAuth();
  const p=psnFrom(u,psn&&u.psn&&psn.accountId===String(u.psn.id)?psn.last:0);
  if((p&&p.accountId)===(psn&&psn.accountId)){if(p)psn=p;return false}
  psn=p;try{p?localStorage.setItem(LP,JSON.stringify(p)):localStorage.removeItem(LP)}catch(e){}
  if(!p){for(const id in games)if(games[id].np)delete games[id];save()}
  ptLoad();return true;
}
async function refreshMe(){
  if(!auth)return;
  try{const r=await api('/api/auth?action=me');if(!auth)return;if(r.stats)auth.stats=r.stats;const ch=setUser(r.user);render();if(ch&&psn)syncTitles()}catch(e){}
}
/* Safari dà a ogni sito circa 2,5 milioni di caratteri: con tanti giochi l'elenco dei trofei non ci stava.
   Si salva quindi in forma compatta: ogni trofeo è una riga di valori, e la parte uguale degli indirizzi delle icone si scrive una volta sola. */
const PKT=['platino','oro','argento','bronzo'];
function packGame(g,bare){
  const o={};for(const k in g){const v=g[k];if(k==='trophies'||v==null||v===''||v===false||v===0||Array.isArray(v)&&!v.length)continue;o[k]=v}
  const T=g.trophies||[];if(!T.length)return o;
  if(bare){o.cmiss=T.filter(x=>x.miss).map(x=>x.id);o.cmu=T.filter(x=>x.mu).map(x=>x.id);if(g.cat)o.cdone=T.filter(x=>x.done).map(x=>x.id);delete o.tUpdated;return o}
  const I=T.map(x=>x.icon||'').filter(Boolean);let p=I[0]||'';for(const u of I){let n=0;while(n<p.length&&u[n]===p[n])n++;p=p.slice(0,n)}
  if(p.length>8)o.ip=p;else p='';
  o.T=T.map(x=>{const a=[x.id,x.name,x.nameEn===x.name?1:x.nameEn||0,x.desc||0,Math.max(0,PKT.indexOf(x.type)),(x.miss?1:0)|(x.mu?2:0)|(x.done?4:0)|(x.hidden?8:0),x.icon?x.icon.slice(p.length):0,x.rate??'',x.date||0,x.group==='default'?0:x.group];while(a.length>8&&a[a.length-1]===0)a.pop();if(a.length===8&&a[7]==='')a.pop();return a});
  return o;
}
function unpackGame(o){
  if(!o||!Array.isArray(o.T))return o;
  const p=o.ip||'',{T,ip,...g}=o;
  g.trophies=T.map(a=>({id:a[0],name:a[1],nameEn:a[2]===1?a[1]:a[2]||'',desc:a[3]||'',type:PKT[a[4]],miss:!!(a[5]&1),mu:!!(a[5]&2),done:!!(a[5]&4),hidden:!!(a[5]&8),icon:a[6]?p+a[6]:a[6]===''?p:'',rate:a[7]===''||a[7]==null?null:a[7],date:a[8]||null,group:a[9]||'default'}));
  return g;
}
function readGames(k){const out={};try{const o=JSON.parse(localStorage.getItem(k)||'{}')||{};for(const id in o)out[id]=norm(unpackGame(o[id]),id)}catch(e){}return out}
// se non basta ancora, dei giochi fermi da più tempo si tiene tutto tranne l'elenco dei trofei, che si riscarica da solo quando li apri. Quelli scritti a mano restano sempre interi.
function save(){
  const can=g=>g.np||extOf(g)||g.cat,L=Object.values(games),old=L.filter(g=>g.trophies.length&&can(g)).sort((a,b)=>String(a.psnUpdated||'').localeCompare(String(b.psnUpdated||'')));
  for(const f of [0,.25,.5,.75,1]){
    const bare=new Set(old.slice(0,Math.ceil(old.length*f))),o={};for(const g of L)o[g.id]=packGame(g,bare.has(g));
    try{localStorage.setItem(gkey(),JSON.stringify(o));return true}catch(e){}
  }
  setSync(auth?'Lo spazio che il browser dà al sito è finito: le tue note sono salvate online, il resto si riscarica.':'Lo spazio che il browser dà al sito è finito: entra con un account per non perdere niente.',1);return false;
}
function upd(g){g.updated=Date.now();games[g.id]=g;save();markDirty(g.id)}
function load(){
  try{psn=JSON.parse(localStorage.getItem(LP)||'null')}catch(e){psn=null}
  try{auth=JSON.parse(localStorage.getItem(LA)||'null')}catch(e){auth=null}
  if(!auth&&psn){psn=null;try{localStorage.removeItem(LP)}catch(e){}}
  if(auth&&auth.user){
    const u=auth.user;ownerId=u.accountId;
    // accessi salvati prima: allora l'account del sito era quello PSN
    if(u.psn===undefined)u.psn={id:u.accountId,name:u.onlineId,avatar:u.avatar,verified:!!u.verified};
    const p=psnFrom(u);if(!p||!psn||psn.accountId!==p.accountId)psn=p;
  }
  games=readGames(gkey());ptLoad();
  if(auth&&!Object.keys(games).length){const old=readGames(LS);if(Object.keys(old).length){games=old;save();try{localStorage.removeItem(LS)}catch(e){}}}
}
function switchProfile(next){psnNo='';
  save();psn=next;ownerId=auth?auth.user.accountId:null;
  try{next?localStorage.setItem(LP,JSON.stringify(next)):localStorage.removeItem(LP)}catch(e){}
  games=readGames(gkey());ptLoad();
  for(const k in loading)delete loading[k];
  open=null;filt='tutti';q='';const qi=$('#q');if(qi)qi.value='';
  if(view==='det')view='giochi';
}
// giochi aggiunti prima di entrare: passano nell'account (se non ci sono già)
function adoptLocal(){
  if(!auth||!ownerId)return;
  const old=readGames(LS),have=new Set(list().map(g=>verKey(g.title)));let n=0;
  for(const id in old){
    const g=old[id];if(g.np)continue;
    if(!games[id]&&!have.has(verKey(g.title))){g.updated=Date.now();games[id]=g;have.add(verKey(g.title));markDirty(id);n++}
    delete old[id];
  }
  try{Object.keys(old).length?localStorage.setItem(LS,JSON.stringify(old)):localStorage.removeItem(LS)}catch(e){}
  if(n){save();render()}
}
function autoStatus(g){
  if(g.status==='desideri'&&!g.trophies.some(x=>x.done))return;
  if(g.np&&g.earned&&+g.earned.platinum>0){g.status='plat';return}
  if(stale(g)){if(g.earned&&+g.earned.platinum>0||g.progress>=100)g.status='plat';else if(g.status==='plat')g.status='corso';else if(g.progress>0&&g.status==='dafare')g.status='corso';return}
  const [d,t]=cnt(g),plat=g.trophies.find(x=>x.type==='platino');
  if(t&&(d===t||(plat&&plat.done)))g.status='plat';else if(g.status==='plat')g.status='corso';else if(d>0&&g.status==='dafare')g.status='corso';
}

/* ---------- chiamate al server ---------- */
async function api(path,opts={}){
  const h={};if(auth&&auth.token)h.Authorization='Bearer '+auth.token;
  if(opts.body)h['Content-Type']='application/json';
  let r;try{r=await fetch(path,{method:opts.method||(opts.body?'POST':'GET'),headers:h,body:opts.body?JSON.stringify(opts.body):undefined})}catch(e){throw new Error('Nessuna connessione a internet.')}
  let j={};try{j=await r.json()}catch(e){}
  if(r.status===401&&auth){logoutLocal();render()}
  if(!r.ok)throw Object.assign(new Error(j.message||'Il server non ha risposto. Riprova tra poco.'),{code:j.error});
  return j;
}

/* ---------- dati online (con l'accesso) ---------- */
const dirty=new Set();let pushT=null;
function markDirty(id){if(!auth)return;dirty.add(id);clearTimeout(pushT);pushT=setTimeout(pushCloud,1500)}
function overlay(g){
  // i trofei del catalogo non si salvano nei dati personali: bastano quelli segnati
  if(!g.np&&g.cat)return {...g,trophies:[],groups:[],guide:null,cdone:g.trophies.length?g.trophies.filter(x=>x.done).map(x=>x.id):g.cdone,
    cmiss:g.trophies.length?g.trophies.filter(x=>x.miss).map(x=>x.id):g.cmiss,cmu:g.trophies.length?g.trophies.filter(x=>x.mu).map(x=>x.id):g.cmu};
  if(!g.np)return {...g,trophies:g.trophies,guide:null};
  return {np:g.np,title:g.title,status:g.status,statusSet:g.statusSet,diff:g.diff,diffSet:g.diffSet,hours:g.hours,played:g.played,prio:g.prio,online:g.online,notes:g.notes,nvis:g.nvis,nmod:g.nmod?1:0,tnotes:g.tnotes,links:g.links,rmap:g.rmap||null,
    cmiss:g.trophies.length?g.trophies.filter(x=>x.miss).map(x=>x.id):(g.cmiss||[]),cmu:g.trophies.length?g.trophies.filter(x=>x.mu).map(x=>x.id):(g.cmu||[]),updated:g.updated};
}
async function pushCloud(){
  if(!auth||!dirty.size)return;
  const ids=[...dirty];dirty.clear();
  const out={};ids.forEach(id=>{out[id]=games[id]?overlay(games[id]):null});
  try{await api('/api/me',{body:{games:out}})}catch(e){ids.forEach(id=>dirty.add(id));setSync('Non riesco a salvare online: riprovo più tardi.',1)}
}
async function pullCloud(){
  if(!auth)return;
  try{
    const d=await api('/api/me');
    let n=0;
    for(const [id,o] of Object.entries(d.games||{})){
      const cur=games[id];
      if(o.deleted){if(cur&&(+o.updated||0)>(cur.updated||0)){delete games[id];n++}continue}
      if(cur&&(cur.updated||0)>=(+o.updated||0))continue;
      if(id.startsWith('m:')){games[id]=norm(o,id);n++;continue}
      const ext=!id.startsWith('np:'); // Steam, Xbox e Retro: la copia online ha già tutto il gioco
      if(ext&&!cur){games[id]=norm(o,id);n++;continue}
      const g=cur||norm({np:id.slice(3),title:o.title},id);
      Object.assign(g,{title:o.title||g.title,status:ST[o.status]?o.status:g.status,statusSet:!!o.statusSet,played:+o.played||0,prio:PR[o.prio]?+o.prio:2,online:!!o.online,notes:String(o.notes||''),nvis:['amici','tutti'].includes(o.nvis)?o.nvis:'io',nmod:o.nmod?1:0,tnotes:cleanTnotes(o.tnotes),links:Array.isArray(o.links)?o.links:[],rmap:cleanRmap(o.rmap),updated:+o.updated||0});
      const pick=(k,f)=>new Set((o[k]||(ext&&Array.isArray(o.trophies)?o.trophies.filter(x=>x&&x[f]).map(x=>x.id):[])).map(String));
      const ms=pick('cmiss','miss'),mu=pick('cmu','mu');
      if(g.trophies.length)g.trophies.forEach(x=>{if(mu.has(x.id)){x.mu=true;x.miss=ms.has(x.id)}else if(ms.has(x.id))x.miss=true});
      else{g.cmiss=[...ms];g.cmu=[...mu]}
      games[id]=g;n++;
    }
    // invia ciò che c'è solo su questo telefono
    for(const id in games)if((games[id].updated||0)>0&&(!d.games||!d.games[id]||(games[id].updated>(+d.games[id].updated||0))))dirty.add(id);
    save();if(dirty.size)pushCloud();
    if(n)render();
  }catch(e){setSync(e.message,1)}
}
let statsAt=0;
async function syncStats(force){
  if(!auth)return;
  const k='platini-stats:'+auth.user.accountId;let last=0;try{last=+localStorage.getItem(k)||0}catch(e){}
  if(!force&&(Date.now()-statsAt<10*60*1000||Date.now()-last<30*60*1000))return;
  statsAt=Date.now();
  try{const r=await api('/api/me?action=sync',{method:'POST'});if(!auth)return;try{localStorage.setItem(k,String(Date.now()))}catch(e){}auth.stats=r.stats;saveAuth();if(view==='classifica'){soc.board=null;renderClass()}}catch(e){}
}
function saveAuth(){
  const go=()=>auth?localStorage.setItem(LA,JSON.stringify(auth)):localStorage.removeItem(LA);
  try{go()}catch(e){try{localStorage.removeItem(gkey());go();save()}catch(e){}} // l'accesso viene prima dei giochi: quelli si riscaricano
}
// l'app sulla schermata Home non vede i dati di Safari, ma riceve i suoi cookie (iOS 17.2 e successivi): se c'è un accesso aperto lo riprende da lì
async function resumeLogin(){
  if(auth||!/(?:^|; )pt_in=1/.test(document.cookie))return false;
  try{const r=await api('/api/auth?action=resume',{method:'POST'});if(!r.token||auth)return false;await finishLogin(r);$('#loginSheet').hidden=true;return true}catch(e){return false}
}
function logoutLocal(){adm=null;document.cookie='pt_in=; Max-Age=0; Path=/; Secure; SameSite=Lax';clearTimeout(pushT);dirty.clear();auth=null;saveAuth();if(psn||ownerId)switchProfile(null);soc={seg:'tutti',board:null,boardErr:'',groups:null,group:null,gcode:null,err:'',leaveAsk:false}}

/* ---------- difficoltà automatica ---------- */
// quanto è duro il gioco: { v: voto 1-10, src } dalla guida, altrimenti dal catalogo dell'app o dai voti cercati a mano. null = non ancora valutato.
// La percentuale di chi ha il platino non si usa mai. v 0 = il platino non risulta più ottenibile.
function hardOf(g){
  const G=g.guide||{},p=+(G.pdiff??G.difficulty)||0;if(p)return {v:p,src:'guide'};
  const c=catFind(g.title)||catFind(ytGame(g));if(c&&c.s)return {v:c.s,src:'cat',h:c.h};
  const w=votoDi(g.title)||votoDi(ytGame(g));return w?{v:w.s,src:'cat',h:w.h}:null; // v null = si sanno solo le ore
}
function autoDiff(g){
  const rates=g.trophies.map(x=>x.rate).filter(r=>typeof r==='number'&&!isNaN(r));
  if(rates.length){const plat=g.trophies.find(x=>x.type==='platino'&&typeof x.rate==='number');g.diffRate=plat?plat.rate:Math.min(...base(g).map(x=>x.rate).filter(r=>typeof r==='number'),...rates)}
  const k=hardOf(g);if(!k){g.diff=0;g.diffSrc='';return}
  if(k.src==='cat'&&!g.hours&&k.h){g.hours=k.h;g.hoursSrc='cat'}
  if(k.v==null){g.diff=0;g.diffSrc='';return}
  g.diff=diffOf(k.v,g.hours,g.trophies);g.diffSrc=k.src;
}
let bgRunning=false;
async function loadAllInBackground(){
  if(bgRunning||!psn)return;bgRunning=true;
  const todo=list().filter(g=>g.np&&(!g.trophies.length||g.tUpdated!==g.psnUpdated||g.tv!==3||hollow(g)||guideOld(g)))
    .sort((a,b)=>((a.status==='plat')-(b.status==='plat'))||String(b.psnUpdated||'').localeCompare(String(a.psnUpdated||''))).slice(0,80);
  const acc=psn.accountId;
  for(const g of todo){
    if(!psn||psn.accountId!==acc||!games[g.id])break;
    if(!g.trophies.length||g.tUpdated!==g.psnUpdated||g.tv!==3||hollow(g))await syncTrophies(g,false,true);else await syncGuide(g);
    await new Promise(r=>setTimeout(r,1200));
  }
  bgRunning=false;
}

/* ---------- trofei mancabili dalla guida PowerPyx ---------- */
const guideBusy=new Set(),guideTry={},GUIDE_V=9; // guideTry: ultimo tentativo, per non richiederla di continuo se non risponde
const guideOld=g=>!g.guide||g.guide.v!==GUIDE_V;
const srcName=G=>/knoef\.info/.test((G&&G.url)||'')?'knoef.info':'PowerPyx';
async function syncGuide(g){
  if(!g.np||guideBusy.has(g.id))return;
  guideBusy.add(g.id);guideTry[g.id]=Date.now();
  try{
    const acc=psn&&psn.accountId;
    const r=await api(`/api/guide?np=${encodeURIComponent(g.np)}&svc=${g.svc}&v=${GUIDE_V}`);
    const g2=games[g.id];if(!g2||!psn||psn.accountId!==acc){guideBusy.delete(g.id);return}
    if(r.hours){const h=wishHours(r.hours);if(h){g2.hours=h;g2.hoursSrc='guide'}}
    else if(g2.hoursSrc==='guide'){g2.hours=0;g2.hoursSrc=''} // erano di una guida che non vale più
    g2.guide={pdiff:r.difficulty??null,found:!!r.found,title:String(r.title||''),url:/^https:\/\//.test(r.url||'')?r.url:null,count:typeof r.missableCount==='number'?r.missableCount:null,note:String(r.missableNote||''),hours:r.hours?String(r.hours):null,ids:(r.missable||[]).map(String),when:cleanWhen(r.when),checked:Date.now(),v:GUIDE_V};
    g2.trophies.forEach(x=>{if(!x.mu)x.miss=false});
    if(r.found){
      const ids=new Set(g2.guide.ids);
      g2.trophies.forEach(x=>{if(!x.mu&&ids.has(String(x.id)))x.miss=true});
      if(g2.guide.url&&!g2.links.some(l=>l.url===g2.guide.url))g2.links.push({id:nid(),name:'Guida ai trofei '+srcName(g2.guide),url:g2.guide.url});
    }
    autoDiff(g2);save();
  }catch(e){}
  guideBusy.delete(g.id);
}

/* ---------- ore di gioco dal PSN ---------- */
const LT='platini-pt-v1';
let ptMap=null,ptErr='';
const ptKey=()=>psn&&psn.accountId?LT+':'+psn.accountId:null;
function ptLoad(){ptMap=null;const k=ptKey();if(!k)return;try{ptMap=JSON.parse(localStorage.getItem(k)||'null')}catch(e){}}
const ptClean=s=>fold(String(s||'').replace(/[™®©]/g,'').replace(/\b(ps4|ps5|playstation ?[45]|edition|remastered|digital deluxe|deluxe|standard|trophies|trofei)\b/gi,' '));
function ptOf(g){
  if(g.xe&&g.xe.secs)return {s:g.xe.secs,n:0,l:g.xe.last};
  if(!ptMap||!ptMap.g)return null;
  const a=ptClean(g.title);if(!a)return null;
  if(ptMap.g[a])return ptMap.g[a];
  let best=null;
  for(const k in ptMap.g)if(k.length>3&&(k.startsWith(a)||a.startsWith(k))&&(!best||ptMap.g[k].s>best.s))best=ptMap.g[k];
  return best;
}
// ultima volta che ci hai giocato: vale la più recente tra l'ultima partita e l'ultimo trofeo.
// Per le ore basta un nome simile, qui no: deve essere lo stesso, altrimenti un gioco prenderebbe la data di un altro della serie.
function lastPlay(g){
  const o=!extOf(g)&&ptMap&&ptMap.g&&ptMap.g[ptClean(g.title).replace(/^(di|per|of) /,'')];
  return Math.max(o?o.r||Date.parse(o.l)||0:0,Date.parse(g.psnUpdated||'')||0)||+g.created||0;
}
function playedH(g){const p=ptOf(g);return p?Math.round(p.s/3600):(g.played||0)}
// difficoltà con la virgola: 6,5
const dTxt=v=>String(Math.round(v*10)/10).replace('.',',');
// quanto ci mette di solito chi usa l'app, dai platini che ha già preso
const myPace=()=>paceOf(list().filter(g=>g.status==='plat'&&g.hours).map(g=>[playedH(g),g.hours]));
/** Ore che mancano al platino (vedi hoursLeft in strada.js). null = non si sa: niente stima delle ore, progressi privati o platino non più ottenibile */
function leftH(g,pace=myPace()){
  if(!g.hours||g.status==='plat'||hidProg(g))return null;
  const [d,t]=cnt(g),B=base(g),live=B.length&&B.filter(x=>x.done).length===d&&B.length===t;
  return hoursLeft(g.hours,live?restPart(B):t?1-Math.pow(d/t,1.6):1,playedH(g),pace);
}
function fmtDur(s){const h=Math.floor(s/3600),m=Math.round(s%3600/60);return h?`${h} h${m?` ${m} min`:''}`:`${m} min`}
async function syncPlaytime(){
  const k=ptKey();if(!auth||!k)return;
  try{
    const r=await api('/api/titles?action=playtime');
    if(ptKey()!==k)return;
    const g={};
    for(const x of r.games||[])for(const n of [x.name,x.lname,x.concept]){const c=ptClean(n);if(!c)continue;const o=g[c];const r=Math.max(o&&o.r||0,Date.parse(x.last)||0);if(!o||x.secs>o.s)g[c]={s:x.secs,n:x.plays,f:x.first,l:x.last,r};else o.r=r}
    ptMap={at:Date.now(),g};ptErr='';try{localStorage.setItem(k,JSON.stringify(ptMap))}catch(e){}
  }catch(e){ptErr=e.message}
  render();
}

/* ---------- PSN ---------- */
async function connect(user){
  const p=await api('/api/titles?action=profile&user='+encodeURIComponent(user));
  const prev=psn&&psn.accountId===p.accountId?psn:null;
  switchProfile({user:p.onlineId,accountId:p.accountId,avatar:p.avatar,last:prev?prev.last:0});
  render();await syncTitles();
}
let psnNo=''; // perché l'elenco è vuoto: 'hid' trofei nascosti, 'zero' nessun gioco
async function syncTitles(){
  if(!psn){if(auth){syncAllExt();syncStats()}return}
  if(busy)return;
  busy=true;setSync('Aggiorno giochi e trofei dal PSN…');renderHead();
  let novita=false; // trofei nuovi: classifica e amici si aggiornano subito
  try{
    const acc=psn.accountId;
    const {titles}=await api('/api/titles?accountId='+encodeURIComponent(acc));
    if(!psn||psn.accountId!==acc){busy=false;return}
    psnNo=titles.length?'':'zero';
    let nuovi=0,tolti=0,presi=0;
    const mine=new Set(titles.map(t=>'np:'+t.np));
    for(const id in games)if(games[id].np&&!mine.has(id)){delete games[id];tolti++}
    const byName={};list().forEach(g=>{if(!g.np)byName[fold(g.title)]=g});
    for(const t of titles){
      if(!/PS5|PS4/.test(t.platform||''))continue;
      const id='np:'+t.np;
      let g=games[id];
      if(!g){
        const m=byName[fold(t.name)];
        if(m){delete games[m.id];if(m.cat&&m.cat.id!==t.np)m.trophies=[];m.cat=null;m.cdone=null;m.guide=null;g=m;g.id=id;dirty.add(m.id)}
        else{g=norm({title:t.name,status:'dafare',prio:2},id);nuovi++}
      }
      if(sumC(g.earned)!==sumC(t.earned))presi++;
      Object.assign(g,{np:t.np,svc:t.svc,icon:t.icon||g.icon,platform:t.platform,progress:+t.progress||0,defined:t.defined,earned:t.earned,psnUpdated:t.updated});
      if(!g.title||g.title==='Senza titolo')g.title=t.name;
      autoStatus(g);games[id]=g;
    }
    novita=presi>0||tolti>0;
    psn.last=Date.now();try{localStorage.setItem(LP,JSON.stringify(psn))}catch(e){}
    save();
    setSync(`Aggiornato dal PSN alle ${new Date().toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'})}${nuovi?` · ${nuovi} giochi nuovi`:''}${tolti?` · tolti ${tolti} giochi di un altro profilo`:''}`);
  }catch(e){if(e.code==='private')psnNo='hid';setSync(e.message,1)}
  busy=false;render();syncPlaytime();checkNewPlats();
  loadAllInBackground();syncStats(novita);syncAllExt();
}
/* ---------- trofei dal catalogo del sito, per i giochi non ancora avviati ---------- */
const isMine=g=>!g.np&&!extOf(g);
async function syncCat(g,force){
  if(!isMine(g)||!auth||loading[g.id])return;
  if(g.trophies.length&&!g.cat)return; // liste scritte a mano in passato: non si toccano
  if(!force&&(g.trophies.length||Date.now()-g.catNo<86400000))return;
  loading[g.id]={state:'run'};if(view==='det'&&open===g.id)renderDet();
  try{
    const r=await api('/api/titles?action=catalog&name='+encodeURIComponent(g.title));
    const g2=games[g.id];if(!g2){delete loading[g.id];return}
    if(r.found){
      const same=!g2.cat||g2.cat.id===r.id,ids=(f,k)=>new Set(!same?[]:g2.trophies.length?g2.trophies.filter(x=>x[f]).map(x=>x.id):(g2[k]||[]));
      const ms=new Set(((r.guide||{}).missable||[]).map(String)),done=ids('done','cdone'),miss=ids('miss','cmiss'),mu=ids('mu','cmu'),dates=new Map(g2.trophies.map(x=>[x.id,x.date]));
      g2.trophies=r.trophies.map(x=>{const id=String(x.id);return {id,name:x.name,nameEn:x.nameEn||'',desc:x.desc||'',type:PT[x.type]||'bronzo',miss:miss.has(id)||ms.has(id)&&!mu.has(id),mu:mu.has(id),done:done.has(id),date:done.has(id)?dates.get(id)||null:null,rate:x.rate,hidden:!!x.hidden,group:x.group||'default',icon:x.icon||''}});
      g2.groups=(r.groups||[]).map(x=>({id:String(x.id),name:String(x.name||''),icon:String(x.icon||'')}));
      g2.cat={src:r.src,id:r.id,platform:r.platform};g2.catNo=0;g2.cdone=null;g2.cmiss=null;g2.cmu=null;
      if(r.guide)g2.guide={...(g2.guide||{}),found:true,url:/^https:\/\//.test(r.guide.url||'')?r.guide.url:'',title:String(r.guide.title||''),when:cleanWhen(r.guide.when)};
      tradG(g2);autoDiff(g2);
    }else g2.catNo=Date.now();
    save();delete loading[g.id];
  }catch(e){loading[g.id]={state:'err',msg:e.message}}
  if(view==='det'&&open===g.id)renderDet();else if(view==='giochi')renderList();
}
// il PSN dice che ne hai presi, ma nella lista non ce n'è nemmeno uno: la lettura è andata male, va rifatta
const hollow=(g,T=g.trophies)=>!!T.length&&sumC(g.earned)>0&&!T.some(x=>x.done);
async function syncTrophies(g,force,quiet){
  if(!g.np||!psn||loading[g.id])return;
  if(!force&&g.trophies.length&&g.tUpdated&&g.tUpdated===g.psnUpdated&&g.tv===3&&!hollow(g))return;
  loading[g.id]={state:'run',quiet:!!quiet};if(view==='det'&&open===g.id)renderDet();
  try{
    const acc=psn.accountId;
    const r=await api(`/api/trophies?accountId=${encodeURIComponent(acc)}&np=${encodeURIComponent(g.np)}&svc=${g.svc}`);
    const g2=games[g.id];if(!g2||!psn||psn.accountId!==acc){delete loading[g.id];return}
    if(!(r.trophies||[]).length&&g2.trophies.length||hollow(g2,r.trophies||[]))throw new Error('Il PSN ha risposto a metà: riprova tra poco. I trofei che vedevi prima restano salvati.');
    const miss=new Set(g2.trophies.length?g2.trophies.filter(x=>x.miss).map(x=>String(x.id)):(g2.cmiss||[]));
    const mu=new Set(g2.trophies.length?g2.trophies.filter(x=>x.mu).map(x=>String(x.id)):(g2.cmu||[]));
    g2.trophies=(r.trophies||[]).map(x=>({id:String(x.id),name:x.name,nameEn:x.nameEn||'',desc:x.desc,type:PT[x.type]||'bronzo',miss:miss.has(String(x.id)),mu:mu.has(String(x.id)),done:!!x.done,date:x.date,rate:x.rate,hidden:!!x.hidden,group:x.group,icon:x.icon}));
    g2.cmiss=null;g2.cmu=null;
    g2.groups=(r.groups||[]).map(x=>({id:String(x.id),name:String(x.name||''),icon:String(x.icon||'')}));
    g2.tUpdated=g2.psnUpdated;g2.tv=3;
    tradG(g2);autoDiff(g2);autoStatus(g2);save();
    delete loading[g.id];
    if(guideOld(g2))await syncGuide(g2);
  }catch(e){if(quiet){delete loading[g.id];return}loading[g.id]={state:'err',msg:e.message}}
  if(view==='det'&&open===g.id)renderDet();else if(view==='giochi')renderList();
}

