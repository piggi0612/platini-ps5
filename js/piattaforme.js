// Phantom Trophy: account collegati (Steam, Xbox, RetroAchievements) e prezzi nei negozi
const EXTP={steam:{n:'Steam',i:'St',pre:'st'},xbox:{n:'Xbox',i:'Xb',pre:'xb'},ra:{n:'RetroAchievements',i:'RA',pre:'ra'}};
let xst=null; // stato delle piattaforme dal server
const extBusy={},extLoading={};

let xstErr='';
async function loadExtStatus(){
  if(!auth)return;
  xstErr='';
  try{xst=(await api('/api/ext?action=status')).providers;if(auth&&!auth.user.verified&&Object.keys(EXTP).some(linked)){auth.user.verified=true;saveAuth();soc.forum=null}}catch(e){xst=null;xstErr=e.message||'Il server non ha risposto.'}
  if(view==='profilo')renderProf();
}
const linked=p=>xst&&xst[p]&&xst[p].linked;

/* ---------- giochi delle altre piattaforme ---------- */
async function syncExt(p,quiet){
  if(!auth||extBusy[p]||!linked(p))return;
  extBusy[p]=true;
  const acc=auth.user.accountId;
  try{
    const {titles}=await api('/api/ext?action=titles&p='+p);
    if(!auth||auth.user.accountId!==acc)return;
    const pre=EXTP[p].pre,mine=new Set(titles.map(t=>t.id));
    for(const id in games)if(id.startsWith(pre+':')&&!mine.has(id))delete games[id];
    for(const t of titles){
      let g=games[t.id];
      if(!g)g=norm({title:t.name,status:'dafare',prio:2},t.id);
      const xe={...(g.xe||{}),last:t.last||null,secs:t.secs||(g.xe||{}).secs||0};
      if(t.total){xe.total=t.total;xe.earned=t.earned}
      if(t.appid)xe.appid=t.appid;
      if(t.gs!=null){xe.gs=t.gs;xe.gsTotal=t.gsTotal}
      if(t.mastered)xe.mastered=true;
      const changed=(g.xe||{}).earned!==xe.earned||(g.xe||{}).last!==xe.last;
      Object.assign(g,{icon:t.icon||g.icon,platform:p==='ra'?'Retro':EXTP[p].n,progress:t.progress||g.progress||0,xe,psnUpdated:t.last||g.psnUpdated});
      if(changed&&g.trophies.length)g.tUpdated=null; // da ricaricare
      if(!g.title||g.title==='Senza titolo')g.title=t.name;
      autoStatus(g);games[t.id]=g;
    }
    save();
    if(!quiet)setSync(`${EXTP[p].n}: ${titles.length} giochi aggiornati`);
  }catch(e){if(!quiet)setSync(`${EXTP[p].n}: ${e.message}`,1)}
  finally{extBusy[p]=false}
  render();
  extBackground(p);
}
async function syncAllExt(){
  if(!auth)return;
  if(!xst)await loadExtStatus();
  for(const p of Object.keys(EXTP))if(linked(p))await syncExt(p,true);
}
// giochi Steam caricati quando il sito non leggeva ancora la descrizione dei segreti: si ricaricano una volta sola
const noSecret=g=>g.id.startsWith('st:')&&!(g.xe||{}).sd&&g.trophies.some(x=>x.hidden&&!x.desc);
// giochi senza obiettivi: si ricontrolla una volta al giorno, non di continuo
const noAch=g=>!g.trophies.length&&Date.now()-((g.xe||{}).none||0)<86400000;
async function syncExtGame(g,force){
  const p=extOf(g);if(!p||!auth||extLoading[g.id])return;
  if(!force&&(g.trophies.length?g.tUpdated&&!noSecret(g):loading[g.id]||noAch(g)))return;
  extLoading[g.id]=1;loading[g.id]={state:'run',quiet:true};if(view==='det'&&open===g.id)renderDet();
  try{
    const r=await api(`/api/ext?action=game&p=${p}&id=${encodeURIComponent(g.id.split(':')[1])}&e=${(g.xe||{}).earned??''}`);
    const g2=games[g.id];if(!g2)return;
    const miss=new Set(g2.trophies.filter(x=>x.miss).map(x=>x.id)),mu=new Set(g2.trophies.filter(x=>x.mu).map(x=>x.id));
    const had=new Map(r.priv?g2.trophies.filter(x=>x.done).map(x=>[x.id,x.date]):[]); // progressi diventati privati: resta ciò che si sapeva
    g2.trophies=(r.trophies||[]).map(x=>({id:String(x.id),name:x.name,nameEn:'',desc:x.desc||'',type:TY[x.type]?x.type:'bronzo',miss:miss.has(String(x.id)),mu:mu.has(String(x.id)),done:!!x.done,date:x.date||null,rate:x.rate,hidden:!!x.hidden,group:'default',icon:x.icon||''}));
    if(had.size)for(const x of g2.trophies)if(had.has(x.id)){x.done=true;x.date=had.get(x.id)}
    tradG(g2);
    g2.xe={...(g2.xe||{}),sd:1,priv:!!r.priv&&g2.trophies.length>0,earned:g2.trophies.filter(x=>x.done).length,total:g2.trophies.length,none:g2.trophies.length?0:Date.now()};
    g2.progress=g2.trophies.length?Math.round(g2.xe.earned/g2.xe.total*100):0;
    g2.tUpdated=r.priv?null:Date.now(); // se privati si riprova al prossimo aggiornamento
    autoDiff(g2);autoStatus(g2);save();
    delete loading[g.id];
  }catch(e){loading[g.id]={state:'err',msg:e.message}}
  finally{delete extLoading[g.id]}
  if(view==='det'&&open===g.id)renderDet();else if(view==='giochi')renderList();
}
/* in sottofondo carica gli obiettivi dei giochi giocati di recente (Xbox ha pochi accessi all'ora: ne carichiamo meno) */
let extBg={};
async function extBackground(p){
  if(extBg[p])return;extBg[p]=1;
  const pre=EXTP[p].pre,max=p==='xbox'?8:30;
  const todo=list().filter(g=>g.id.startsWith(pre+':')&&!noAch(g)&&(!g.trophies.length||!g.tUpdated||noSecret(g))).sort((a,b)=>String(b.psnUpdated||'').localeCompare(String(a.psnUpdated||''))).slice(0,max);
  for(const g of todo){if(!auth)break;await syncExtGame(g);await new Promise(r=>setTimeout(r,800))}
  // con i progressi appena letti il server ricalcola i giochi completati per la classifica
  if(todo.length&&auth&&linked(p)){await api('/api/ext?action=titles&p='+p).catch(()=>null);soc.board=null;soc.fboard=null}
  extBg[p]=0;
}

/* ---------- filtro per piattaforma ---------- */
function pfSelect(){
  const have=new Set(list().map(srcOf));
  const w=$('#pfw');if(!w)return;
  w.hidden=have.size<2;
  const opts=[['tutte','Tutte le piattaforme'],...['psn','steam','xbox','ra','manual'].filter(k=>have.has(k)).map(k=>[k,PLAT_LBL[k]])];
  if(pf!=='tutte'&&!have.has(pf))pf='tutte';
  $('#pf').innerHTML=opts.map(([k,v])=>`<option value="${k}"${pf===k?' selected':''}>${v}</option>`).join('');
}

/* ---------- account collegati nel Profilo ---------- */
function accountsBox(){
  if(!auth)return '';
  if(!xst&&xstErr)return `<div class="box"><h3>Account collegati</h3><p class="hint">${esc(xstErr)}</p><button class="btn ghost" data-a="xstretry">Riprova</button></div>`;
  if(!xst){loadExtStatus();return '<div class="box"><h3>Account collegati</h3><p class="hint">Carico…</p></div>'}
  const row=(p)=>{const P=xst[p],L=P.linked,E=EXTP[p];
    return `<div class="acc"><span class="acci">${E.i}</span><div><b>${E.n}</b>${L?`<small>${esc(L.name)} <i class="vb">✓</i> collegato e verificato</small>`:P.ready?`<small>${CODEP[p]?'Verifica con un codice '+CODEP[p].where:'Accesso ufficiale '+E.n+': la password la scrivi solo da loro'}</small>`:'<small>In arrivo: non ancora attivo sul sito</small>'}</div>
    ${L?`<button class="btn ghost sm" data-a="xsync" data-v="${p}">Aggiorna</button><button class="x" data-a="xunlink" data-v="${p}" aria-label="Scollega ${E.n}">${xUnAsk===p?'Sicuro?':'×'}</button>`:P.ready?`<button class="btn sm" data-a="xlink" data-v="${p}">Collega</button>`:''}</div>`};
  return `<div class="box"><h3>Account collegati</h3>
  <p class="hint">Collegane almeno uno e verificalo per entrare nel forum. In classifica contano i platini di tutti.</p>
  ${(()=>{const P=auth.user.psn;return `<div class="acc"><span class="acci">PS</span><div><b>PlayStation</b><small>${P?`${esc(P.name)}${P.verified?' <i class="vb">✓</i> collegato e verificato':' · non verificato'}`:'Verifica con un codice nella descrizione del profilo'}</small></div>
    ${P?`${P.verified?'<button class="btn ghost sm" data-a="sync">Aggiorna</button>':'<button class="btn sm" data-a="vstart">Verifica</button>'}<button class="x" data-a="xunlink" data-v="psn" aria-label="Scollega PlayStation">${xUnAsk==='psn'?'Sicuro?':'×'}</button>`:'<button class="btn sm" data-a="vstart">Collega</button>'}</div>`})()}
  ${['steam','xbox','ra'].map(row).join('')}
  <p class="hint">Giochi e obiettivi delle piattaforme collegate compaiono nella lista Giochi. Nintendo non ha un sistema di trofei, quindi non si può collegare.</p></div>`;
}
let xUnAsk=null;
/* piattaforme che si verificano con un codice scritto nel proprio profilo */
const CODEP={
  ra:{where:'nel motto del profilo',ask:'Il tuo nome utente su RetroAchievements',
    how:'<li>Apri il tuo profilo su <a href="https://retroachievements.org/settings" target="_blank" rel="noopener">retroachievements.org › Impostazioni</a></li><li>Nel campo <b>Motto</b> scrivi questo codice e salva:</li>'},
  xbox:{where:'nella biografia Xbox',ask:'Il tuo gamertag Xbox',
    how:'<li>Apri il tuo profilo Xbox (dall\'app Xbox o dalla console) e scegli di modificarlo o personalizzarlo</li><li>Nella <b>Biografia</b> scrivi questo codice e salva:</li>'}
};
async function xLink(p){
  if(CODEP[p]){openCodeLink(p);return}
  try{const r=await api('/api/ext?action=start',{body:{p}});location.href=r.url}catch(e){alert(e.message)}
}
function openCodeLink(p,step){
  const C=CODEP[p],N=EXTP[p].n;
  $('#miscBody').innerHTML=step?`<i class="grab"></i><h2>Verifica ${N}</h2>
  <ol class="steps">${C.how}</ol>
  <div class="codebig">${esc(step.code)}</div><p class="hint">Account: <b>${esc(step.user)}</b>. Il codice vale 30 minuti; dopo la verifica puoi toglierlo.</p><p class="hint" id="ram"></p>
  <div class="row"><button class="btn ghost" data-a="mclose">Annulla</button><button class="btn" data-a="racheck" data-v="${p}">Ho salvato, controlla</button></div>`
  :`<i class="grab"></i><h2>Collega ${N}</h2><form id="fra" data-p="${p}" style="display:grid;gap:12px"><label>${C.ask}<input id="rau" required autocomplete="off" autocapitalize="off" spellcheck="false"></label>
  <p class="hint">Per dimostrare che l'account è tuo ti darò un codice da mettere ${C.where}.</p><p class="hint" id="ram"></p>
  <div class="row"><button type="button" class="btn ghost" data-a="mclose">Annulla</button><button class="btn">Continua</button></div></form>`;
  $('#miscSheet').hidden=false;
}

/* ---------- prezzi e negozi ---------- */
const priceCache={};
const eur=v=>v==null?'–':v===0?'Gratis':v.toLocaleString('it-IT',{style:'currency',currency:'EUR'});
function storeLinks(name,src){
  const q=encodeURIComponent(name);
  const official={
    psn:[['PlayStation Store',`https://store.playstation.com/it-it/search/${q}`],['PSPrices (offerte PS)',`https://psprices.com/region-it/search/?q=${q}`]],
    xbox:[['Microsoft Store',`https://www.xbox.com/it-IT/search/results/games?q=${q}`]],
    steam:[['Steam',`https://store.steampowered.com/search/?term=${q}`]],
  };
  const off=src==='psn'||src==='manual'?official.psn:src==='xbox'?official.xbox:official.steam;
  const keys=[['Instant Gaming',`https://www.instant-gaming.com/it/ricerca/?q=${q}`],['CDKeys',`https://www.cdkeys.com/catalogsearch/result/?q=${q}`],['Eneba',`https://www.eneba.com/it/store/all?text=${q}`],['Kinguin',`https://www.kinguin.net/listing?phrase=${q}`],['Gamivo',`https://www.gamivo.com/search/${q}`],['G2A',`https://www.g2a.com/it/search?query=${q}`],['GG.deals (confronta)',`https://gg.deals/search/?title=${q}`]];
  const a=([n,u])=>`<a href="${u}" target="_blank" rel="noopener nofollow">${n}</a>`;
  return `<div class="links">${off.map(a).join('')}</div><h4 class="hint" style="margin:10px 0 4px">Negozi di chiavi scontate</h4><div class="links">${keys.map(a).join('')}</div>`;
}
function pricesBox(name,appid,src){
  if(!name)return '';
  const k=fold(name)+'|'+(appid||'');
  const c=priceCache[k];
  if(!c){priceCache[k]={loading:1};api(`/api/guide?action=prices&name=${encodeURIComponent(name)}${appid?'&appid='+appid:''}`).then(r=>{priceCache[k]=r}).catch(e=>{priceCache[k]={err:e.message}}).finally(()=>{if(view==='det')renderDet();const b=$('#gpr');if(b)b.outerHTML=pricesBox(name,appid,src)})}
  const P=c&&!c.loading?c:null,S=P&&P.steam,B=P&&P.best;
  return `<div class="box prices" id="gpr"><h3>Dove comprarlo e a quanto</h3>
  ${!P?'<p class="hint">Cerco i prezzi…</p>':P.err?`<p class="hint">${esc(P.err)}</p>`:!P.found?'<p class="hint">Non ho trovato questo gioco su Steam, quindi niente confronto prezzi: usa i link qui sotto.</p>'
  :`<div class="pr">${S?`<a class="prc" href="${esc(S.url)}" target="_blank" rel="noopener"><span>Steam${src==='psn'?' (versione PC)':''}</span><b>${eur(S.final)}</b>${S.discount?`<em>-${S.discount}%</em>`:''}</a>`:''}
    ${B&&B.retail!=null?`<a class="prc" href="${esc(B.url)}" target="_blank" rel="noopener"><span>Miglior negozio ufficiale</span><b>${eur(B.retail)}</b></a>`:''}
    ${B&&B.keyshops!=null?`<a class="prc hot" href="${esc(B.url)}" target="_blank" rel="noopener"><span>Miglior keyshop</span><b>${eur(B.keyshops)}</b></a>`:''}</div>
    ${B&&(B.histRetail!=null||B.histKeyshops!=null)?`<p class="hint">Prezzo più basso di sempre: ${B.histRetail!=null?`${eur(B.histRetail)} nei negozi ufficiali`:''}${B.histRetail!=null&&B.histKeyshops!=null?', ':''}${B.histKeyshops!=null?`${eur(B.histKeyshops)} nei keyshop`:''}.</p>`:''}
    ${!P.compare?'<p class="hint">Il confronto con tutti i negozi arriva appena il sito ha la chiave di GG.deals.</p>':''}
    ${src==='psn'?'<p class="hint">I prezzi trovati sono della versione PC: per PlayStation controlla Store e PSPrices.</p>':''}`}
  ${storeLinks(name,src)}
  <p class="hint">I keyshop sono venditori di terze parti: prima di comprare controlla piattaforma (PC, PS5…) e regione della chiave.</p></div>`;
}

/* ---------- overlay per le dirette (Impostazioni › Overlay per le dirette) ----------
   La pagina trasparente è overlay.html; qui si sceglie cosa mostra e si copia il link per OBS. */
const OVC={verde:'#39ff88',oro:'#ffc940',viola:'#b98aff',azzurro:'#52ccff',rosso:'#ff5d6c',rosa:'#ff78c8'};
const OVS={completo:['Completo','Cornice della webcam, barra dei trofei e avvisi.'],barra:['Barra','Barra dei trofei e avvisi, senza la cornice.'],avvisi:['Solo avvisi','Lo schermo resta libero: compare solo quando prendi un trofeo.']};
let ov=null,ovErr='',ovD=null,ovMsg='',ovAsk='',ovShow=false,ovBusy=false,ovWho='';const ovTried=new Set();
async function loadOv(){
  if(ovBusy||!auth)return;ovBusy=true;ovErr='';const me=auth.user.accountId;
  try{const r=await api('/api/me?action=ov');if(!auth||auth.user.accountId!==me)return;ov=r.ov||false}catch(e){ovErr=e.message}finally{ovBusy=false}
  if(view==='profilo'&&setPg==='stream')renderProf();
}
const ovGames=()=>Object.values(games).filter(g=>g.np&&!hidProg(g)).sort((a,b)=>(a.status==='plat')-(b.status==='plat')||String(b.psnUpdated||'').localeCompare(String(a.psnUpdated||'')));
function ovDraft(){
  if(ovD&&ovD.me===auth.user.accountId)return ovD;
  const G=ovGames(),o=ov||{};
  return ovD={me:auth.user.accountId,np:(ov&&G.some(g=>g.np===o.np)?o.np:(G[0]||{}).np)||'',name:o.name||auth.user.onlineId,color:o.color||'verde',style:o.style||'completo',cam:o.cam||'sx',sound:ov?o.sound:true,secret:!!o.secret};
}
const ovSame=()=>!!ov&&['np','name','color','style','cam','sound','secret'].every(k=>ov[k]===ovD[k]);
const ovGame=()=>ovGames().find(g=>g.np===ovD.np);
/** Ordine dei trofei della roadmap: serve all'overlay per dire qual è il prossimo. */
function ovQueue(g){
  if(!g||!g.trophies.length)return [];
  try{return (g.rmap?savedSteps(g):buildRoadmap(g,rmPrefs||RM_DEFAULT)).flatMap(s=>s.items).filter(x=>x.type!=='platino').map(x=>x.id)}catch(e){return []}
}
const ovLink=()=>location.origin+'/overlay.html#'+ov.k;
/** Manda le scelte all'anteprima, anche prima di salvarle. */
function ovPreview(play){
  const f=$('#ovf');if(!f||!f.contentWindow||!ovD)return;
  if(play){f.contentWindow.postMessage({play},location.origin);return}
  const g=ovGame();if(!g)return;const TT={platino:'platinum',oro:'gold',argento:'silver',bronzo:'bronze'};
  const list=g.trophies.length?g.trophies.map(x=>{const c=x.hidden&&!ovD.secret;return{id:x.id,type:TT[x.type]||'bronze',dlc:isBase(x)?undefined:1,name:c?'':x.name,desc:c?'':x.desc,rate:x.rate}}):[...Array(40)].map((_,i)=>({id:String(i),type:i?'bronze':'platinum',name:i?'Trofeo di esempio':'Platino',desc:'Qui comparirà la descrizione.'}));
  f.contentWindow.postMessage({set:{...ovD,title:g.title},list,queue:ovQueue(g),got:g.trophies.length?g.trophies.filter(x=>x.done).map(x=>x.id):[...Array(12)].map((_,i)=>String(i+1))},location.origin);
}
addEventListener('message',e=>{const f=$('#ovf');if(e.origin===location.origin&&f&&e.source===f.contentWindow&&e.data&&e.data.ovReady)ovPreview()});
function ovBox(){
  const P=auth.user.psn;
  if(!P||!P.verified)return `<div class="box"><h3>Mostra i tuoi trofei in diretta</h3><p class="hint">L'overlay legge i trofei dalla PlayStation. Prima collega e verifica il tuo account.</p><button class="btn" data-a="setpg" data-v="collegati">Collega PlayStation</button></div>`;
  const who=auth.user.accountId+':'+P.id;if(who!==ovWho){ovWho=who;ov=null;ovD=null;ovErr=ovMsg=ovAsk='';ovShow=false} // altro account: si riparte da zero
  if(ov===null){if(!ovErr)loadOv();return ovErr?`<div class="box"><p class="hint">${esc(ovErr)}</p><button class="btn ghost" data-a="ovretry">Riprova</button></div>`:'<div class="box"><p class="hint">Carico il tuo overlay…</p></div>'}
  const G=ovGames();if(!G.length)return `<div class="box"><p class="hint">Non vedo ancora giochi PlayStation nel tuo profilo. Vai su Giochi e tocca Aggiorna, poi torna qui.</p></div>`;
  const D=ovDraft(),g=ovGame(),seg=(k,o)=>`<div class="seg3">${Object.entries(o).map(([v,l])=>`<button data-a="ovset" data-id="${k}" data-v="${v}" aria-pressed="${String(D[k])===v}">${l}</button>`).join('')}</div>`;
  if(g&&!g.trophies.length&&!loading[g.id]&&!ovTried.has(g.id)){ovTried.add(g.id);syncTrophies(g).then(()=>{if(setPg==='stream')ovPreview()}).catch(()=>{})}
  return `<p class="hint" style="margin:0 0 12px">Un riquadro da mettere sopra la tua diretta: mostra i trofei del gioco e festeggia quando ne prendi uno.</p>
  <div class="ovp"><iframe id="ovf" src="/overlay.html#prova" title="Anteprima dell'overlay" scrolling="no"></iframe></div>
  <div class="row" style="margin-bottom:16px"><button class="btn ghost sm" data-a="ovplay" data-v="trofeo">Prova un trofeo</button><button class="btn ghost sm" data-a="ovplay" data-v="platino">Prova il platino</button></div>
  <div class="box"><label for="ovg"><h3>Gioco</h3></label><select id="ovg">${G.map(x=>`<option value="${esc(x.np)}"${x.np===D.np?' selected':''}>${esc(x.title)}${x.platform?' · '+esc(x.platform):''}</option>`).join('')}</select>
  <label for="ovn"><h3 style="margin-top:16px">Nome in diretta</h3></label><input id="ovn" maxlength="24" value="${esc(D.name)}" autocomplete="off">
  <h3 style="margin-top:16px">Colore</h3><div class="ovc">${Object.entries(OVC).map(([k,c])=>`<button data-a="ovset" data-id="color" data-v="${k}" aria-pressed="${D.color===k}" aria-label="${k}"><i style="background:${c}"></i></button>`).join('')}</div>
  <h3 style="margin-top:16px">Cosa mostrare</h3>${seg('style',Object.fromEntries(Object.entries(OVS).map(([k,x])=>[k,x[0]])))}<p class="hint">${OVS[D.style][1]}</p>
  ${D.style==='completo'?`<h3>Lato della webcam</h3>${seg('cam',{sx:'Sinistra',dx:'Destra'})}`:''}
  <h3 style="margin-top:16px">Suoni degli avvisi</h3>${seg('sound',{true:'Accesi',false:'Spenti'})}
  <h3 style="margin-top:16px">Nomi dei trofei segreti</h3>${seg('secret',{false:'Coperti',true:'Visibili'})}<p class="hint">Coperti: in diretta si legge "Trofeo segreto", così non fai spoiler a chi guarda.</p>
  <button class="btn" data-a="ovsave" style="width:100%;margin-top:8px"${ovSame()?' disabled':''}>${ov?ovSame()?'Salvato':'Salva le modifiche':'Crea il mio overlay'}</button><p class="hint" id="ovm" role="status">${esc(ovMsg)}</p></div>
  ${ov?`<div class="box"><h3>Mettilo in OBS</h3><p class="hint">1. Apri questa pagina sul computer della diretta e copia il link.<br>2. In OBS: Fonti › + › Browser.<br>3. Incolla il link in URL. Larghezza 1920, altezza 1080.<br>4. Metti la fonte Browser sopra il gioco. Con la cornice, sistema la webcam sotto l'overlay, dentro il riquadro.</p>
  <button class="btn" data-a="ovcopy" style="width:100%">Copia il link</button>${ovShow?`<p class="ovl">${esc(ovLink())}</p>`:'<button class="hint ovu" data-a="ovshow">Mostra il link</button>'}
  <p class="hint">Il link è solo tuo: non farlo vedere in diretta. Se qualcuno lo copia, crea un link nuovo.</p>
  <h3 style="margin-top:16px">Prova dentro OBS</h3><p class="hint">L'avviso compare in OBS entro 20 secondi circa.</p><div class="row"><button class="btn ghost sm" data-a="ovtest" data-v="trofeo">Manda un trofeo</button><button class="btn ghost sm" data-a="ovtest" data-v="platino">Manda il platino</button></div>
  <h3 style="margin-top:16px">Link</h3>${ovAsk?`<p class="hint">${ovAsk==='ovnew'?'Il link di adesso smette di funzionare: dovrai incollare quello nuovo in OBS.':'L\'overlay sparisce da OBS e il link viene cancellato.'}</p><div class="row"><button class="btn ghost sm" data-a="ovask" data-v="">Annulla</button><button class="btn danger sm" data-a="ovdo" data-v="${ovAsk}">${ovAsk==='ovnew'?'Crea link nuovo':'Spegni overlay'}</button></div>`:'<div class="row"><button class="btn ghost sm" data-a="ovask" data-v="ovnew">Crea link nuovo</button><button class="btn ghost sm" data-a="ovask" data-v="ovoff">Spegni overlay</button></div>'}</div>`:''}
  <p class="hint" style="margin:0 0 20px">Funziona con i giochi PlayStation. Il PSN può passarci i trofei con un po' di ritardo.</p>`;
}
async function ovDo(a,body,ok){
  ovMsg='';try{const r=await api('/api/me?action='+a,{body});if(r.ov!==undefined){ov=r.ov||false;if(!ov)ovD=null}ovAsk='';ovMsg=ok}catch(e){ovMsg=e.message}
  if(view==='profilo'&&setPg==='stream'){renderProf();ovPreview()}
}
async function ovTap(a,v,b){
  if(a==='ovretry'){ovErr='';renderProf();loadOv();return}
  if(a==='ovset'){const k=b.dataset.id;ovD[k]=k==='sound'||k==='secret'?v==='true':v;ovMsg='';renderProf();ovPreview();return}
  if(a==='ovplay'){ovPreview(v);return}
  if(a==='ovcopy'){copyText(ovLink(),b);return}
  if(a==='ovshow'){ovShow=true;renderProf();return}
  if(a==='ovask'){ovAsk=v;renderProf();return}
  b.disabled=true;
  if(a==='ovsave'){const g=ovGame();if(!g){b.disabled=false;return}await ovDo('ov',{...ovD,svc:g.svc,queue:ovQueue(g)},ov?'Salvato: in OBS cambia da solo entro 20 secondi circa.':'Overlay creato: qui sotto trovi il link per OBS.');if(ov){ovD=null;ovDraft();renderProf()}}
  else if(a==='ovtest'){await ovDo('ovtest',{t:v},'');b.textContent=ovMsg?'Non inviato':'Inviato ✓';setTimeout(()=>{if(b.isConnected){b.textContent=v==='platino'?'Manda il platino':'Manda un trofeo'}},2500)}
  else if(a==='ovdo'){ovShow=false;await ovDo(v,{},v==='ovnew'?'Link nuovo creato: copialo e incollalo in OBS.':'Overlay spento.')}
  b.disabled=false;
}
document.addEventListener('change',e=>{if(e.target.id==='ovg'&&ovD){ovD.np=e.target.value;ovMsg='';renderProf();ovPreview()}});
document.addEventListener('input',e=>{if(e.target.id==='ovn'&&ovD){ovD.name=e.target.value;ovPreview();const s=$('#vProf [data-a=ovsave]');if(s){s.disabled=ovSame();s.textContent=ov?ovSame()?'Salvato':'Salva le modifiche':'Crea il mio overlay'}}});
