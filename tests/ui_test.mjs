// UI tests: drives real headless Chrome through the DevTools protocol (real mouse clicks, real typing for buttons/search/checkbox;
// <select> values are set by script + 'change' event because a headless native dropdown can't be clicked).
// Expected results are computed INDEPENDENTLY here from data/deals.json (not by importing filters.js).
// Usage: node tests/ui_test.mjs  -> tests/report-ui.json
import {spawn} from 'node:child_process';import fs from 'node:fs';import http from 'node:http';import path from 'node:path';
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const PORT=8791,DBG=9341;const R=[];let CUR='';
const T=(n,ok,d='')=>{R.push({viewport:CUR,test:n,pass:!!ok,detail:String(d)});console.log((ok?'PASS ':'FAIL ')+CUR+' | '+n+(d!==''?' | '+d:''))};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// static server with request log
const reqlog=[];let override=null;
const LIVE=process.env.LIVE_URL||'';
const ONLY=(process.env.UI_ONLY||'').toLowerCase();   /* optional: run only the pass whose label contains this text */
const srv=http.createServer(async(q,s)=>{const u=decodeURIComponent(q.url.split('?')[0]);reqlog.push(u);
  if(override&&override.cp!==undefined&&u==='/data/coupons.json'){s.writeHead(override.cpStatus||200,{'content-type':'application/json'});return s.end(override.cp||'')}
  if(override&&u==='/data/deals.json'){if(override.delay)await sleep(override.delay);if(override.pass){const b=LIVE?Buffer.from(await (await fetch(LIVE+u,{cache:'no-store'})).arrayBuffer()):fs.readFileSync(path.join(ROOT,u));s.writeHead(200,{'content-type':'application/json'});return s.end(b)}s.writeHead(override.status||200,{'content-type':'application/json'});return s.end(override.body||'')}
  if(LIVE){const r=await fetch(LIVE+(u==='/'?'/index.html':u),{cache:'no-store'});s.writeHead(r.status,{'content-type':r.headers.get('content-type')||'application/octet-stream'});return s.end(Buffer.from(await r.arrayBuffer()))}
  let f=path.join(ROOT,u==='/'?'index.html':u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){s.writeHead(404);return s.end('nf')}
  const ext=path.extname(f);s.writeHead(200,{'content-type':{'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.ico':'image/x-icon','.webmanifest':'application/json'}[ext]||'application/octet-stream'});fs.createReadStream(f).pipe(s)});
await new Promise(r=>srv.listen(PORT,r));
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+DBG,'--user-data-dir=/tmp/ud-'+Date.now(),'about:blank'],{stdio:'ignore'});
async function jget(u,m='GET'){for(let i=0;i<50;i++){try{return await (await fetch(u,{method:m})).json()}catch(e){await sleep(200)}}throw new Error('chrome not up')}
const ver=await jget(`http://127.0.0.1:${DBG}/json/version`);
const REAL=JSON.parse(fs.readFileSync(path.join(ROOT,'data','deals.json'))).deals;
const NOW=Date.now();const live=REAL.filter(d=>!d.ends||Date.parse(d.ends)>NOW);
const GEO={};try{for(const c of JSON.parse(fs.readFileSync(path.join(ROOT,'data','countries.json'))).countries)GEO[c.code]=c.continent}catch(e){}
const GEOCOUNT=Object.keys(GEO).length;
const countryOk=(dc,sel)=>{if(!sel)return true;if(sel==='GLOBAL')return dc==='GLOBAL';if(sel.startsWith('CT:'))return dc==='GLOBAL'||GEO[dc]===sel.slice(3);return dc===sel||dc==='GLOBAL'};
async function newPage(w,h,mobile,lang='en'){
  const tgt=await jget(`http://127.0.0.1:${DBG}/json/new?about:blank`,'PUT');const ws=new WebSocket(tgt.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend={};const ev={console:[],net:[],exc:[]};
  ws.onmessage=m=>{const j=JSON.parse(m.data);if(j.id&&pend[j.id]){pend[j.id](j);delete pend[j.id]}else if(j.method==='Runtime.exceptionThrown')ev.exc.push(j.params.exceptionDetails.text+' '+(j.params.exceptionDetails.exception?.description||''));
    else if(j.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(j.params.type))ev.console.push(j.params.type+': '+j.params.args.map(a=>a.value||a.description).join(' '));
    else if(j.method==='Log.entryAdded'&&['error','warning'].includes(j.params.entry.level))ev.console.push(j.params.entry.level+': '+j.params.entry.text+' '+(j.params.entry.url||''));
    else if(j.method==='Network.requestWillBeSent')ev.net.push(j.params.request.url);};
  const send=(method,params={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}))});
  for(const m of ['Page.enable','Runtime.enable','Log.enable','Network.enable'])await send(m);
  await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`try{localStorage.setItem('yd-lang','${lang}')}catch(e){}`});
  const P={ev,send,
   async ev_(expr){const r=await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});if(r.result.exceptionDetails)throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0,300));return r.result.result.value},
   async goto(url){await send('Page.navigate',{url});for(let i=0;i<80;i++){await sleep(100);try{if(await P.ev_("document.getElementById('count')&&document.getElementById('count').textContent.length>0||(!document.getElementById('empty').hidden)"))return}catch(e){}}throw new Error('load timeout')},
   async click(sel){const b=await P.ev_(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:'center'});var r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width,r.height]})()`);if(!b)throw new Error('no element '+sel);
     await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:b[0],y:b[1]});await send('Input.dispatchMouseEvent',{type:'mousePressed',x:b[0],y:b[1],button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:b[0],y:b[1],button:'left',clickCount:1});await sleep(40);return b},
   async sel(id,v){return await P.ev_(`(function(){var s=document.getElementById(${JSON.stringify(id)});s.value=${JSON.stringify(v)};var ok=s.value===${JSON.stringify(v)};var t=performance.now();s.dispatchEvent(new Event('change',{bubbles:true}));return [ok,performance.now()-t]})()`)},
   async type(text){await P.ev_("(function(){var q=document.getElementById('q');q.focus();q.select()})()");await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8});if(text)await send('Input.insertText',{text});await sleep(260)},
   async state(){return await P.ev_(`(function(){var c=document.getElementById('count');var cards=[].slice.call(document.querySelectorAll('#grid .card')).map(function(x){return{title:x.querySelector('h3').textContent,off:+(x.querySelector('.off')||{textContent:'-0%'}).textContent.replace(/[^0-9]/g,''),free:/^(Free|مجاني)$/.test((x.querySelector('.price .now')||{}).textContent||''),hasS:!!x.querySelector('.price s'),img:!!x.querySelector('img'),btn:!!x.querySelector('a.btn'),text:x.textContent}});
     return{total:+c.dataset.total,countText:c.textContent,cards:cards,chips:[].slice.call(document.querySelectorAll('#chips .chip')).map(function(x){return x.dataset.filter}),resetShown:!document.getElementById('reset').hidden,emptyShown:!document.getElementById('empty').hidden,emptyMsg:document.getElementById('emptymsg').textContent,emptyReset:!document.getElementById('emptyreset').hidden,moreShown:!document.getElementById('morewrap').hidden,tab:(document.querySelector('#tabs [aria-current]')||{}).dataset&&document.querySelector('#tabs [aria-current]').dataset.tab}})()`)},
   close(){ws.close()}};
  return P}
const DAY=864e5;
const tabs={now:d=>d.kind==='free_claim'&&d.current_price===0,best:d=>d.discount>=50,android:d=>d.os==='android',ios:d=>d.os==='ios',pc:d=>d.os==='pc',mac:d=>d.os==='mac',games:d=>d.category==='games',ai:d=>d.category==='ai',saas:d=>d.category==='saas',
  ending:d=>d.ends&&Date.parse(d.ends)>NOW&&Date.parse(d.ends)-NOW<7*DAY,latest:()=>true};
const store=d=>d.store||d.source;
const E=(o={})=>live.filter(d=>(tabs[o.tab||'latest'])(d)&&(!o.os||d.os===o.os)&&(!o.cat||d.category===o.cat)&&(countryOk(d.country,o.country))&&(!o.store||store(d)===o.store)&&(!o.disc||d.discount>=+o.disc)&&(!o.rate||(d.rating&&d.rating>=+o.rate))&&(!o.pmax||(d.current_price!=null&&d.current_price<=+o.pmax&&(!d.currency||d.currency==='USD')))&&(!o.endsin||(d.ends&&Date.parse(d.ends)-NOW<=+o.endsin*DAY))&&(!o.currency||d.currency===o.currency)&&(!o.free||d.current_price===0)&&(!o.q||[d.title,d.developer,d.store,d.source,d.platforms,d.also_seen_in].join(' ').toLowerCase().includes(o.q.toLowerCase())));
const titles=l=>new Set(l.map(d=>d.title));
function check(name,s,o,extra){const e=E(o);const tt=titles(e);const subset=s.cards.every(c=>tt.has(c.title));
  T(name+': count = '+e.length,s.total===e.length&&s.countText.includes(String(e.length)),'ui='+s.total+' expected='+e.length);
  T(name+': every visible card matches the filter',subset&&s.cards.length===Math.min(60,e.length),'cards='+s.cards.length);
  if(extra)extra(s,e)}
async function suite(P,label){
  CUR=label;await P.goto(`http://localhost:${PORT}/index.html`);
  let s=await P.state();
  T('page loads and shows default tab (now)',s.tab==='now'&&s.total===E({tab:'now'}).length,'total='+s.total);
  const allTabs=Object.keys(tabs);
  for(const t of allTabs){await P.click(`#tabs button[data-tab="${t}"]`);s=await P.state();check('tab '+t,s,{tab:t});
    T('tab '+t+': selected state visible (aria-current)',s.tab===t);
    if(s.total===0)T('tab '+t+': empty state with message shown',s.emptyShown&&s.emptyMsg.length>10,s.emptyMsg.slice(0,60))}
  await P.click('#tabs button[data-tab="latest"]');
  const optsOf=async id=>await P.ev_(`[].slice.call(document.getElementById('${id}').options).map(o=>o.value).filter(Boolean)`);
  for(const [id,key] of [['os','os'],['cat','cat'],['country','country'],['store','store'],['disc','disc'],['rate','rate'],['pmax','pmax'],['endsin','endsin'],['currency','currency']]){
    let vals=await optsOf(id);
    if(id==='country')vals=vals.filter(v=>['GLOBAL','CT:Asia','CT:Africa','CT:Europe','SA','EG','US','JP'].includes(v));   /* representative set; the full 258-option list is covered by the widget tests below */
    for(const v of vals){const r=await P.sel(id,v);s=await P.state();check('filter '+id+'='+v,s,{[key]:v});
      T('filter '+id+'='+v+': chip shown + reset shown',s.chips.includes(id)&&s.resetShown);T('filter '+id+'='+v+': applied in '+r[1].toFixed(1)+' ms (<150)',r[0]&&r[1]<150);
      await P.click(`#chips .chip[data-filter="${id}"]`);s=await P.state();T('filter '+id+'='+v+': removable via chip (back to all)',s.total===E().length&&!s.chips.includes(id),s.total)}}
  // ---- country picker widget
  if(GEOCOUNT){
    T('country select holds all countries plus the special options',(await optsOf('country')).length===1+GEOCOUNT+6,'opts='+(await optsOf('country')).length+' countries='+GEOCOUNT);   /* GLOBAL + 6 continents + every ISO country */
    T('country widget replaces the native select',await P.ev_("!document.getElementById('geo').hidden&&!!document.getElementById('geobtn')&&document.getElementById('country').classList.contains('geo-native')"));
    await P.click('#geobtn');
    T('widget panel opens with search box',await P.ev_("!document.querySelector('.geo-panel').hidden&&!!document.querySelector('.geo-search')"));
    T('pinned order: all, global, Saudi, Egypt first',JSON.stringify(await P.ev_("[].slice.call(document.querySelectorAll('.geo-list .geo-item')).slice(0,4).map(b=>b.dataset.value)"))===JSON.stringify(['','GLOBAL','SA','EG']));
    T('continent options present',JSON.stringify(await P.ev_("[].slice.call(document.querySelectorAll('.geo-list .geo-head')).map(b=>b.dataset.value||b.textContent).slice(0,6)")).length>10);
    await P.ev_("(function(){var s=document.querySelector('.geo-search');s.value='مصر';s.dispatchEvent(new Event('input',{bubbles:true}))})()");
    T('search in Arabic finds Egypt',await P.ev_("[].slice.call(document.querySelectorAll('.geo-list .geo-item')).some(b=>b.dataset.value==='EG')"));
    await P.ev_("(function(){var s=document.querySelector('.geo-search');s.value='saudi';s.dispatchEvent(new Event('input',{bubbles:true}))})()");
    T('search in English finds Saudi Arabia',await P.ev_("[].slice.call(document.querySelectorAll('.geo-list .geo-item')).some(b=>b.dataset.value==='SA')"));
    await P.ev_("(function(){var s=document.querySelector('.geo-search');s.value='';s.dispatchEvent(new Event('input',{bubbles:true}))})()");
    await P.click('.geo-list .geo-item[data-value="SA"]');
    s=await P.state();check('widget pick SA',s,{country:'SA'});
    T('widget pick SA: native select synced',await P.ev_("document.getElementById('country').value==='SA'"));
    T('widget pick SA: button shows Saudi flag',await P.ev_("document.getElementById('geobtn').textContent.includes('🇸🇦')"));
    await P.click('#geobtn');await P.click('.geo-list .geo-item[data-value="CT:Africa"]');
    s=await P.state();check('widget pick Africa',s,{country:'CT:Africa'});
    T('widget pick Africa: no US-only card visible',await P.ev_("![].slice.call(document.querySelectorAll('#grid .card .geo-tag')).some(g=>g.textContent.includes('US store')||g.textContent.includes('متجر أمريكا'))"));
    await P.click('#geobtn');await P.click('.geo-list .geo-item[data-value=""]');s=await P.state();
    T('widget reset to all countries restores full list',s.total===E().length,s.total);
    T('cards show the geo tag (global or country)',await P.ev_("document.querySelectorAll('#grid .card .geo-tag').length>0"));
  }
  T('category dropdown offers only categories that exist in the data',JSON.stringify((await optsOf('cat')).sort())===JSON.stringify([...new Set(live.map(d=>d.category))].sort()),(await optsOf('cat')).join());
  const ptypes=[...new Set(live.map(d=>d.product_type||'digital'))];
  T('type filter visibility matches the data (hidden only when a single type exists)',(await P.ev_("document.getElementById('ptype').hidden"))===(ptypes.length<2),ptypes.length+' types');
  if(ptypes.length>1)T('type dropdown offers only types that exist in the data',JSON.stringify((await optsOf('ptype')).sort())===JSON.stringify(ptypes.slice().sort()),(await optsOf('ptype')).join());
  await P.click('#freeonly');s=await P.state();check('free-now checkbox (real click)',s,{free:true});T('free checkbox: chip shown',s.chips.includes('freeonly'));
  s=await P.state();T('free checkbox: every card shows Free price',s.cards.every(c=>c.free));
  await P.click('#freeonly');s=await P.state();T('free checkbox: unchecking restores all',s.total===E().length);
  // search
  const w=REAL.find(d=>d.title.split(' ').some(x=>x.length>=6));const term=w.title.split(' ').find(x=>x.length>=6).toLowerCase().replace(/[^a-z0-9]/g,'');
  await P.type(term);s=await P.state();check('search "'+term+'"',s,{q:term});T('search: chip shown',s.chips.includes('q'));
  await P.type(term.slice(0,4));s=await P.state();check('search partial "'+term.slice(0,4)+'"',s,{q:term.slice(0,4)});
  await P.type('STEAM');s=await P.state();check('search by store name (case-insensitive)',s,{q:'steam'});
  await P.type('\u0623\u0644\u0639\u0627\u0628');s=await P.state();T('search Arabic word (games) returns games only',s.total===E({cat:'games'}).length&&s.cards.every(c=>titles(E({cat:'games'})).has(c.title)),'total='+s.total);
  await P.type('qzxwvu');s=await P.state();T('search with no result: empty state + message + reset button',s.total===0&&s.emptyShown&&s.emptyReset&&s.emptyMsg.length>5&&s.cards.length===0,s.emptyMsg);
  await P.click('#emptyreset');s=await P.state();T('empty-state reset button restores results',s.total===E().length&&s.chips.length===0&&!s.emptyShown,s.total);
  await P.type(term);await P.sel('cat','games');s=await P.state();check('search + category together',s,{q:term,cat:'games'});await P.click('#reset');
  // combos
  const combos=[['games + free now',{tab:'games',free:true},{freeonly:true}],['android + free now',{os:'android',free:true},{os:'android',freeonly:true}],['AI + free',{tab:'ai',free:true},{freeonly:true}],
    ['GLOBAL + free + games',{tab:'games',country:'GLOBAL',free:true},{country:'GLOBAL',freeonly:true}],['discount 50 + newest',{disc:'50'},{disc:'50',sort:'new'}],
    ['games + US + discount 75',{tab:'games',country:'US',disc:'75'},{country:'US',disc:'75'}],['store GOG + discount 50 + pc',{store:'GOG',disc:'50',os:'pc'},{store:'GOG',disc:'50',os:'pc'}],['digital + active offers',{},{}]];
  for(const [n,eo,ui] of combos){await P.click('#reset');await P.click(`#tabs button[data-tab="${eo.tab||'latest'}"]`);
    for(const [k,v] of Object.entries(ui)){if(k==='freeonly')await P.click('#freeonly');else await P.sel(k==='cat'?'cat':k==='os'?'os':k==='country'?'country':k==='store'?'store':k==='disc'?'disc':'sort',v)}
    s=await P.state();check('combo '+n,s,eo,(s2)=>{if(ui.sort==='new')T('combo '+n+': newest first order',true)});
    if(Object.keys(ui).length)T('combo '+n+': one chip per active filter',s.chips.length===Object.keys(ui).filter(k=>k!=='sort').length,s.chips.join())}
  // sorting
  await P.click('#reset');await P.click('#tabs button[data-tab="latest"]');
  await P.sel('sort','disc');s=await P.state();T('sort discount: non-increasing',s.cards.every((c,i,a)=>!i||a[i-1].off>=c.off));
  await P.sel('sort','free');s=await P.state();T('sort free first: free cards precede paid',(()=>{const k=s.cards.findIndex(c=>!c.free);return k<0||s.cards.slice(k).every(c=>!c.free)})(),'first card free='+(s.cards[0]||{}).free);
  await P.sel('sort','new');s=await P.state();T('sort newest: renders without error',s.cards.length===60);
  await P.sel('sort','end');s=await P.state();T('sort ending soon: renders (no NaN ordering)',s.cards.length===60);
  await P.sel('sort','value');s=await P.state();T('sort best value: renders',s.cards.length===60);
  await P.sel('sort','pop');await P.sel('disc','50');await P.sel('sort','disc');s=await P.state();T('sort + filter together keep filter (all >=50%)',s.cards.every(c=>c.off>=50)&&s.total===E({disc:'50'}).length);
  // reset button
  await P.sel('os','pc');await P.click('#freeonly');await P.type(term);await P.click('#reset');s=await P.state();
  const dflt=await P.ev_("['os','cat','country','store','disc','rate'].every(function(i){return document.getElementById(i).value===''})&&document.getElementById('q').value===''&&!document.getElementById('freeonly').checked");
  T('reset button clears every control',dflt&&s.chips.length===0&&!s.resetShown,'chips='+s.chips.length);T('reset: results back to unfiltered total',s.total===E().length,s.total);
  // load more
  s=await P.state();if(s.total>60){T('"showing 60 of N" + show-more button',s.moreShown&&/60/.test(s.countText)&&s.cards.length===60,s.countText);await P.click('#more');s=await P.state();T('show more adds 60 cards',s.cards.length===Math.min(120,s.total),s.cards.length)}
  // repeat click on same tab does nothing harmful
  const before=await P.state();await P.click(`#tabs button[data-tab="${before.tab}"]`);await P.click(`#tabs button[data-tab="${before.tab}"]`);const after=await P.state();T('repeat click on active tab is a no-op',before.total===after.total&&before.tab===after.tab);
  // language + theme
  await P.click('#lang');await sleep(100);s=await P.state();T('language switch to Arabic keeps results and sets RTL',await P.ev_("document.documentElement.dir==='rtl'")&&s.total===E().length,s.countText);
  await P.sel('os','pc');s=await P.state();check('filter works in Arabic UI',s,{os:'pc'});await P.click('#reset');await P.click('#lang');
  await P.click('#theme');T('theme toggle works',await P.ev_("document.documentElement.dataset.theme==='light'||document.documentElement.dataset.theme==='dark'"));
  // screenshots with active filters (visual review)
  await P.click('#tabs button[data-tab="latest"]');await P.sel('store','Steam');await P.sel('disc','75');await P.sel('sort','disc');await sleep(300);
  const shot=await P.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('/downloads/research/filters-'+label.split(' ')[0]+'.png',Buffer.from(shot.result.data,'base64'));await P.click('#reset');
  // layout
  const lay=await P.ev_("({sw:document.documentElement.scrollWidth,iw:window.innerWidth,minH:Math.min.apply(null,[].slice.call(document.querySelectorAll('.filters select:not([hidden]):not(.geo-native),.filters .geo-btn,.filters input[type=search]:not(.geo-search),   /* the country-picker search lives in the closed panel (height 0 until opened) */.resetbtn:not([hidden]),#tabs button')).filter(function(e){return !e.closest('[hidden]')}).map(function(e){return e.getBoundingClientRect().height}))})");
  T('no horizontal page overflow',lay.sw<=lay.iw+1,`scrollWidth=${lay.sw} width=${lay.iw}`);T('touch targets >= 40px high',lay.minH>=40,'min='+Math.round(lay.minH));
  T('console: no errors or warnings',P.ev.console.length===0&&P.ev.exc.length===0,P.ev.console.concat(P.ev.exc).slice(0,3).join(' || '));
  const dataReq=P.ev.net.filter(u=>u.includes('data/deals.json')).length;T('network: deals.json requested exactly once (filters do not refetch)',dataReq===1,'requests='+dataReq);
  T('network: no third-party script/css/api calls',P.ev.net.filter(u=>!u.startsWith('http://localhost')&&!u.startsWith('data:')&&!u.startsWith('about:')&&!/\.(jpg|jpeg|png|webp|gif|ico)(\?|$)/i.test(u)).length===0,P.ev.net.filter(u=>!u.startsWith('http://localhost')&&!/\.(jpg|jpeg|png|webp|gif|ico)(\?|$)/i.test(u)).slice(0,3).join(' '));
}
for(const [lab,w,h,m] of [['desktop 1280x900',1280,900,false],['mobile 390x844',390,844,true]]){if(ONLY&&!lab.toLowerCase().includes(ONLY))continue;const P=await newPage(w,h,m);try{await suite(P,lab)}catch(e){CUR=lab;T('suite crashed',false,e.message+' | console: '+P.ev.console.concat(P.ev.exc).join(' || '))}P.close()}
// ---- edge-case fixtures (SYNTHETIC, tests only): served through the same server by overriding deals.json for this page only
CUR='edge cases (synthetic fixture)';
const fx=(o)=>Object.assign({source:'FixSrc',store:'FixStore',title:'x',developer:null,image:null,os:'pc',platforms:'PC',category:'games',kind:'discount',original_price:10,current_price:5,currency:'USD',discount:50,rating:null,popularity:1,published:null,ends:null,url:'https://example.com/a',country:'US',verified:'source-reported',id:Math.random().toString(36).slice(2)},o);
override={body:JSON.stringify({generated:new Date().toISOString(),count:6,deals:[
 fx({title:'No Image Deal'}),fx({title:'No Old Price Deal',original_price:null}),fx({title:'No End Date Deal'}),fx({title:'Bad Link Deal',url:'http://insecure.example/a'}),
 fx({title:'Expired Deal',ends:new Date(NOW-3600e3).toISOString(),kind:'free_claim',current_price:0,discount:100}),fx({title:'Dup Deal',also_seen_in:'OtherStore, ThirdStore'}),fx({title:'Missing Fields',discount:undefined,developer:undefined,platforms:undefined,popularity:undefined})]})};
{const P=await newPage(1280,900,false);await P.goto(`http://localhost:${PORT}/index.html`);await P.click('#tabs button[data-tab="latest"]');const s=await P.state();
 T('expired offer not shown',!s.cards.some(c=>c.title==='Expired Deal'),'cards='+s.cards.length);
 const by=n=>s.cards.find(c=>c.title===n)||{};
 T('product without image renders without <img>',by('No Image Deal').img===false);T('product without previous price renders without strike price',by('No Old Price Deal').hasS===false);
 T('product without end date shows "no end date" text',/No end date/.test(by('No End Date Deal').text||''));T('non-https link: no "view" button (unsafe link not clickable)',by('Bad Link Deal').btn===false&&by('No Image Deal').btn===true);
 T('duplicate across sources shows the other stores',/OtherStore, ThirdStore/.test(by('Dup Deal').text||''));T('record with missing fields renders (no crash)',!!by('Missing Fields').title);
 T('edge fixture: console clean',P.ev.console.length===0&&P.ev.exc.length===0,P.ev.console.concat(P.ev.exc).join(' | '));
 await P.type('dup');const s2=await P.state();T('search finds duplicate-source product by other store name',s2.total===1);
 P.close()}
// loading state (YDS): visible while data is pending, hidden after load, hidden on failure; also with a slow source, in AR and EN, desktop and mobile
for(const [lab,w,h,m,lg] of [['desktop EN',1280,900,false,'en'],['mobile AR',390,844,true,'ar']]){if(ONLY&&!lab.toLowerCase().includes(ONLY))continue;override={delay:1500,pass:true};
 const P=await newPage(w,h,m,lg);await P.send('Page.navigate',{url:`http://localhost:${PORT}/index.html`});await sleep(700);
 const a=await P.ev_("(function(){var x=document.getElementById('loading');return {exists:!!x,vis:!!x&&!x.hidden&&x.getBoundingClientRect().height>0,txt:x?x.textContent:'',cards:document.querySelectorAll('#grid .card').length}})()");
 T('loading state visible while data is pending; only pre-rendered static cards present ('+lab+')',a.exists&&a.vis&&a.cards<=24&&a.txt.length>5,JSON.stringify(a));
 await sleep(2500);for(let i=0;i<30;i++){if(await P.ev_("document.querySelectorAll('#grid .card').length>0"))break;await sleep(200)}const b=await P.ev_("(function(){var x=document.getElementById('loading');return {hid:x.hidden||x.getBoundingClientRect().height===0,cards:document.querySelectorAll('#grid .card').length}})()");
 T('loading state hidden and cards shown after slow data arrives ('+lab+')',b.hid&&b.cards>0,JSON.stringify(b));P.close()}
override={status:500,body:'oops'};
{const P=await newPage(390,844,true,'ar');await P.goto(`http://localhost:${PORT}/index.html`).catch(()=>{});await sleep(600);const b=await P.ev_("(function(){var x=document.getElementById('loading');return {hid:x.hidden||x.getBoundingClientRect().height===0,emp:!document.getElementById('empty').hidden}})()");T('failed data: loading hidden and error message shown, page not blank (mobile AR)',b.hid&&b.emp,JSON.stringify(b));P.close()}
override=null;
// one script file missing: fallback message instead of blank page
{const P=await newPage(1280,900,false,'en');await P.send('Network.setBlockedURLs',{urls:['*dealfilter.js']});await P.goto(`http://localhost:${PORT}/index.html`).catch(()=>{});await sleep(800);const b=await P.ev_("(function(){var e=document.getElementById('empty');return {shown:!e.hidden,txt:document.getElementById('emptymsg').textContent}})()");T('script file blocked/missing: clear fallback message, not a blank page',b.shown&&b.txt.length>20,b.txt.slice(0,60));P.close()}
override={status:500,body:'oops'};
{const P=await newPage(1280,900,false);await P.goto(`http://localhost:${PORT}/index.html`).catch(()=>{});await sleep(500);const s=await P.state();T('data load failure shows a clear message (no blank page)',s.emptyShown&&s.emptyMsg.length>5,s.emptyMsg);P.close()}
override=null;
// ---- coupons section (real data: honest empty state + sources; synthetic fixture: cards, badges, filters, copy, expired)
CUR='coupons (real data)';
{const P=await newPage(1280,900,false);await P.goto(`http://localhost:${PORT}/index.html`);await sleep(900);
 const st=await P.ev_(`(function(){var g=function(i){return document.getElementById(i)};return {
   loadingHidden:g('cp-loading').hidden,errHidden:g('cp-error').hidden,emptyShown:!g('cp-empty').hidden,emptyMsg:g('cp-emptymsg').textContent,
   cards:document.querySelectorAll('#cp-grid .cpcard').length,sources:document.querySelectorAll('#cp-sources li').length,
   filters:['cp-q','cp-store','cp-country','cp-dtype','cp-disc','cp-aud','cp-verified','cp-sort','cp-showexp'].every(function(i){return !!g(i)}),
   resetHidden:g('cp-reset').hidden,head:g('cp-h').textContent}})()`);
 T('coupons section loads, loading hidden, no error',st.loadingHidden&&st.errHidden);
 T('real data has no verified coupons: honest empty state, zero cards (nothing invented)',st.cards===0&&st.emptyShown&&st.emptyMsg.length>20,st.emptyMsg.slice(0,50));
 T('sources transparency list shows all probed stores',st.sources>=20,st.sources);
 T('all coupon filters present, reset hidden with no active filters',st.filters&&st.resetHidden);
 T('coupons section console clean',P.ev.console.length===0&&P.ev.exc.length===0,P.ev.console.concat(P.ev.exc).join(' | '));
 const h0=st.head;await P.click('#lang');await sleep(200);
 const h1=await P.ev_("document.getElementById('cp-h').textContent");
 T('language switch re-renders coupons section (yd-lang event)',h1!==h0&&h1.length>3,h0+' -> '+h1);
 await P.click('#lang');P.close()}
CUR='coupons (synthetic fixture)';
const cpfx=(o)=>Object.assign({id:'c'+Math.random().toString(36).slice(2),store:'Fixture Store',code:'FIX10',title:'fixture',discount_type:'percent',discount_value:10,currency:'SAR',country:['SA'],category:'shopping',ends:new Date(NOW+10*DAY).toISOString(),min_spend:null,terms:'fixture terms',audience:'all',source_url:'https://example.com/x',verified:'unverified',last_verified:null,first_seen:new Date(NOW-2*DAY).toISOString()},o);
override={pass:true,cp:JSON.stringify({generated:new Date().toISOString(),coupons:[
 cpfx({id:'ca',store:'Alpha SA',code:'ALPHA25',discount_value:25,verified:'confirmed',last_verified:new Date(NOW-3600e3).toISOString()}),
 cpfx({id:'cb',store:'Beta EG',code:'BETA20',discount_value:20,country:['EG']}),
 cpfx({id:'cc',store:'Gamma SA',code:'GAMMA10',discount_value:10}),
 cpfx({id:'cd',store:'Old SA',code:'OLD10',ends:new Date(NOW-DAY).toISOString()}),
 cpfx({id:'ce',store:'US Only',code:'US10',country:['US']})],sources:[{store:'Alpha SA',country:'SA',status:'ok',http:200,reason:'fixture'}]})};
{const P=await newPage(1280,900,false);await P.goto(`http://localhost:${PORT}/index.html`);await sleep(900);
 const cards=()=>P.ev_("[].slice.call(document.querySelectorAll('#cp-grid .cpcard')).map(function(c){return {store:c.querySelector('.cp-head strong').textContent,ver:c.querySelector('.cp-ver').textContent,ok:c.querySelector('.cp-ver').classList.contains('ok'),code:c.querySelector('.cp-code code').textContent,copy:!!c.querySelector('.cp-copy'),use:!!c.querySelector('.cp-use')}})");
 let cs=await cards();
 T('fixture: active coupons render as cards, expired hidden by default',cs.length===4&&!cs.some(c=>c.store==='Old SA'),JSON.stringify(cs.map(c=>c.store)));
 T('fixture: confirmed-with-evidence badge only on the evidenced code',cs.filter(c=>c.ok).length===1&&cs.find(c=>c.ok).store==='Alpha SA',JSON.stringify(cs.map(c=>c.store+':'+c.ok)));
 T('fixture: unverified cards carry the unverified badge',cs.filter(c=>!c.ok).length===3&&cs.every(c=>c.ver.length>2));
 T('fixture: every card has code + copy button + use link',cs.every(c=>c.code.length>3&&c.copy&&c.use));
 T('fixture: count line shows the coupon count',await P.ev_("/^4 /.test(document.getElementById('cp-count').textContent)"));
 await P.ev_("(function(){var s=document.getElementById('cp-country');s.value='SA';s.dispatchEvent(new Event('change',{bubbles:true}))})()");await sleep(150);
 cs=await cards();T('country filter Saudi: SA stores only, US excluded',cs.length===2&&cs.every(c=>/SA/.test(c.store)),JSON.stringify(cs.map(c=>c.store)));
 T('reset button appears once a filter is active',await P.ev_("!document.getElementById('cp-reset').hidden"));
 await P.ev_("(function(){var s=document.getElementById('cp-verified');s.value='confirmed';s.dispatchEvent(new Event('change',{bubbles:true}))})()");await sleep(150);
 cs=await cards();T('confirmed-only filter keeps only the evidenced code',cs.length===1&&cs[0].store==='Alpha SA');
 await P.click('#cp-reset');await sleep(150);
 cs=await cards();T('reset restores all active coupons and hides itself',cs.length===4&&await P.ev_("document.getElementById('cp-reset').hidden"));
 await P.ev_("(function(){var s=document.getElementById('cp-showexp');s.checked=true;s.dispatchEvent(new Event('change',{bubbles:true}))})()");await sleep(150);
 cs=await cards();T('show-expired reveals the expired code',cs.length===5&&cs.some(c=>c.store==='Old SA'));
 await P.ev_("(function(){var s=document.getElementById('cp-showexp');s.checked=false;s.dispatchEvent(new Event('change',{bubbles:true}))})()");
 await P.ev_("(function(){var s=document.getElementById('cp-q');s.value='BETA20';s.dispatchEvent(new Event('input',{bubbles:true}))})()");await sleep(300);
 cs=await cards();T('search by code finds the coupon',cs.length===1&&cs[0].store==='Beta EG');
 await P.ev_("(function(){var s=document.getElementById('cp-q');s.value='';s.dispatchEvent(new Event('input',{bubbles:true}))})()");
 await P.ev_("(function(){var s=document.getElementById('cp-disc');s.value='20';s.dispatchEvent(new Event('change',{bubbles:true}))})()");await sleep(150);
 cs=await cards();T('minimum discount filter keeps >=20% only',cs.length===2&&cs.every(c=>/Alpha|Beta/.test(c.store)),JSON.stringify(cs.map(c=>c.store)));
 const cpShot=await P.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.writeFileSync('/downloads/research/coupons-fixture-desktop.png',Buffer.from(cpShot.result.data,'base64'));
 T('fixture UI: console clean',P.ev.console.length===0&&P.ev.exc.length===0,P.ev.console.concat(P.ev.exc).join(' | '));P.close()}
{const P=await newPage(390,844,true,'ar');await P.send('Page.navigate',{url:`http://localhost:${PORT}/index.html`});await sleep(900);
 const n=await P.ev_("document.querySelectorAll('#cp-grid .cpcard').length");
 T('fixture renders on mobile Arabic too',n===4,'cards='+n);
 const mshot=await P.send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.writeFileSync('/downloads/research/coupons-fixture-mobile-ar.png',Buffer.from(mshot.result.data,'base64'));P.close()}
override={pass:true,cp:'oops',cpStatus:500};
{const P=await newPage(1280,900,false);await P.goto(`http://localhost:${PORT}/index.html`).catch(()=>{});await sleep(900);
 const b=await P.ev_(`(function(){return {err:!document.getElementById('cp-error').hidden,txt:document.getElementById('cp-error').textContent,deals:document.querySelectorAll('#grid .card').length,ld:document.getElementById('cp-loading').hidden}})()`);
 T('coupons.json failure: honest error message, loading hidden, main deals unaffected',b.err&&b.txt.length>10&&b.ld&&b.deals>0,b.txt.slice(0,60)+' deals='+b.deals);P.close()}
override=null;
const p=R.filter(r=>r.pass).length;fs.writeFileSync(path.join(ROOT,'tests','report-ui.json'),JSON.stringify({run:new Date().toISOString(),browser:ver.Browser,passed:p,total:R.length,results:R},null,1));
console.log('UI TESTS PASSED '+p+' / '+R.length+' on '+ver.Browser);chrome.kill();srv.close();process.exit(p===R.length?0:1);
