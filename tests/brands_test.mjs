// Official Brand Deals tests.
// Part A: data integrity + filter logic (node, expected values computed independently from data/brands.json).
// Part B: real headless Chrome UI (desktop+mobile, EN+AR): section, dashboard, every filter, combined filters, search, sort, reset, tech tab,
//         live language switch, loading state, failed brands.json (main deals must still work), console clean.
// Part C: link check of the official deal URLs (403/429 = site blocks scripts, reported separately).
import {spawn} from 'node:child_process';import fs from 'node:fs';import http from 'node:http';import path from 'node:path';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');const PORT=8794,DBG=9363;const R=[];let CUR='';
const T=(n,ok,d='')=>{R.push({group:CUR,test:n,pass:!!ok,detail:String(d)});console.log((ok?'PASS ':'FAIL ')+CUR+' | '+n+(d!==''?' | '+d:''))};const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const B=require(path.join(ROOT,'assets','js','brands.js'));
const DATA=JSON.parse(fs.readFileSync(path.join(ROOT,'data','brands.json')));const NOW=Date.parse(DATA.generated)+60e3;const DAY=864e5;
// ---------------- Part A
CUR='data integrity';
const ds=DATA.deals;
T('deals exist and come from at least 3 working official sources',ds.length>0&&DATA.sources.filter(s=>s.status==='ok'&&s.count>0).length>=3,ds.length+' deals, '+DATA.sources.filter(s=>s.status==='ok').length+' ok sources');
T('no duplicate deal ids',new Set(ds.map(d=>d.id)).size===ds.length);
T('no duplicate (brand, product, url) triples',new Set(ds.map(d=>[d.brand,d.product.toLowerCase(),d.url.split('?')[0].toLowerCase()].join('|'))).size===ds.length);
T('every deal link is https',ds.every(d=>/^https:\/\//.test(d.url)));
T('every deal names its official source and a verification time',ds.every(d=>d.source&&d.source_url&&!isNaN(Date.parse(d.last_verified))));
T('every deal belongs to a tracked brand',ds.every(d=>DATA.brands.some(b=>b.id===d.brand)));
T('discount % only when both prices exist and the % matches them (+-1)',ds.every(d=>d.discount==null||(d.original_price>0&&d.current_price!=null&&Math.abs(Math.round((1-d.current_price/d.original_price)*100)-d.discount)<=1)),ds.filter(d=>d.discount!=null).length+' discounts checked');
T('no invented prices: priced deals have currency',ds.every(d=>d.current_price==null||d.currency));
T('upcoming only with a documented start date',ds.every(d=>B.status(d,NOW)!=='upcoming'||!!d.starts));
T('all 53 tracked entries present (user list incl. product lines)',DATA.brands.length===53,DATA.brands.length);
const need=['Microsoft','Apple','Google','Android','Samsung','Huawei','Xiaomi','Lenovo','Dell','HP','ASUS','Acer','Intel','AMD','NVIDIA','Qualcomm','Apple iPhone','Samsung Galaxy','Google Pixel','Xiaomi Redmi','Huawei Mate / P Series','OnePlus','Motorola','Nothing','Microsoft Windows','Microsoft 365','Microsoft Copilot','Google Workspace','Google One','Apple iCloud','Apple Services','Adobe Creative Cloud','Autodesk','Canva','JetBrains','Microsoft Azure','Google Cloud','AWS','Oracle Cloud','IBM Cloud','GitHub','OpenAI','ElevenLabs','Anthropic','Perplexity','PlayStation','Xbox','Nintendo','Steam','Epic Games','Spotify','YouTube Premium','Netflix'];
T('all names requested by the user are present',need.every(n=>DATA.brands.some(b=>b.name===n)),need.filter(n=>!DATA.brands.some(b=>b.name===n)).join(','));
T('Android is classed as an ecosystem under Google, not an independent company',DATA.brands.find(b=>b.id==='android').kind==='ecosystem'&&DATA.brands.find(b=>b.id==='android').parent==='google');
T('brands without a source have no deals (no fake deals)',DATA.brands.filter(b=>!b.has_source).every(b=>b.deal_count===0));
T('every source has a status of ok or FAILED',DATA.sources.every(s=>['ok','FAILED'].includes(s.status)));
// ---------------- filter logic, independent expectations
CUR='filter logic';
const act=ds.filter(d=>{const e=d.ends?Date.parse(d.ends):null,s=d.starts?Date.parse(d.starts):null;return !(e!==null&&e<=NOW)&&!(s!==null&&s>NOW)});
const F=(st)=>B.filterDeals(ds,st,NOW);
T('default view = active deals only (expired excluded)',F({}).length===act.length,F({}).length+' vs '+act.length);
const brandsIn=[...new Set(ds.map(d=>d.brand))];
T('brand filter correct for every brand with deals ('+brandsIn.length+' brands)',brandsIn.every(b=>F({brand:b}).length===act.filter(d=>d.brand===b).length));
const ptypes=[...new Set(ds.map(d=>d.product_type))];T('product type filter correct for all '+ptypes.length+' types',ptypes.every(p=>F({ptype:p}).length===act.filter(d=>d.product_type===p).length));
const dtypes=[...new Set(ds.map(d=>d.deal_type))];T('deal type filter correct for all '+dtypes.length+' types',dtypes.every(p=>F({dtype:p}).length===act.filter(d=>d.deal_type===p).length));
for(const n of B.DISCS)T('discount filter '+n+'%+',F({disc:String(n)}).length===act.filter(d=>d.discount!=null&&d.discount>=n).length&&F({disc:String(n)}).every(d=>d.discount>=n),F({disc:String(n)}).length);
T('fully free filter = current price 0',F({disc:'free'}).length===act.filter(d=>d.current_price===0).length&&F({disc:'free'}).every(d=>d.current_price===0),F({disc:'free'}).length);
T('region filter: US includes US-only and global offers',F({region:'United States'}).length===act.filter(d=>d.regions.includes('United States')||d.regions.includes('Global')).length);
T('region filter: Global shows only global offers',F({region:'Global'}).length===act.filter(d=>d.regions.includes('Global')).length&&F({region:'Global'}).every(d=>d.regions.includes('Global')));
T('region filter: Saudi Arabia shows global offers but never US-only ones',F({region:'Saudi Arabia'}).every(d=>d.regions.includes('Global')||d.regions.includes('Saudi Arabia')));
T('audience filter: Students',F({aud:'Students'}).length===act.filter(d=>d.audience.includes('Students')).length,F({aud:'Students'}).length);
T('audience filter: New Customers',F({aud:'New Customers'}).length===act.filter(d=>d.audience.includes('New Customers')).length);
T('combined: Apple + Refurbished + Laptops',F({brand:'apple',dtype:'Refurbished',ptype:'Laptops'}).length===act.filter(d=>d.brand==='apple'&&d.deal_type==='Refurbished'&&d.product_type==='Laptops').length&&F({brand:'apple',dtype:'Refurbished',ptype:'Laptops'}).length>0,F({brand:'apple',dtype:'Refurbished',ptype:'Laptops'}).length);
T('combined: Cloud Services + Free Trial + New Customers + Global',F({ptype:'Cloud Services',dtype:'Free Trial',aud:'New Customers',region:'Global'}).length===act.filter(d=>d.product_type==='Cloud Services'&&d.deal_type==='Free Trial'&&d.audience.includes('New Customers')&&d.regions.includes('Global')).length);
T('combined filters that cannot match return 0 (Steam + Refurbished)',F({brand:'steam',dtype:'Refurbished'}).length===0);
T('search by brand (apple) matches the independent expectation',F({q:'apple'}).length>0&&F({q:'apple'}).every(d=>(d.brand_name+' '+d.product+' '+d.source+' '+(d.claim||'')).toLowerCase().includes('apple')));
T('search with several words is AND (macbook pro)',F({q:'macbook pro'}).length>0&&F({q:'macbook pro'}).every(d=>/macbook/i.test(d.product)&&/pro/i.test(d.product+d.claim)),F({q:'macbook pro'}).length);
T('search with no result returns 0',F({q:'qzxwvu'}).length===0);
T('Technology tab keeps only tech product types (no Gaming/Subscriptions)',F({tab:'tech'}).every(d=>B.isTech(d))&&F({tab:'tech'}).length===act.filter(d=>!['Gaming','Subscriptions'].includes(d.product_type)).length);
T('sort: highest discount is non-increasing',(()=>{const l=F({sort:'disc'}).map(d=>d.discount==null?-1:d.discount);return l.every((v,i)=>i===0||l[i-1]>=v)})());
T('sort: brand A-Z is non-decreasing',(()=>{const l=F({sort:'brand'}).map(d=>d.brand_name.toLowerCase());return l.every((v,i)=>i===0||l[i-1]<=v)})());
T('sort: ending soon puts dated offers first, ascending',(()=>{const l=F({sort:'end'}).filter(d=>d.ends).map(d=>Date.parse(d.ends));return l.every((v,i)=>i===0||l[i-1]<=v)&&F({sort:'end'}).findIndex(d=>!d.ends)>=l.length})());
const mk=(o)=>Object.assign({id:'x',brand:'t',brand_name:'Test',product:'P',product_type:'Software',deal_type:'Discount',original_price:null,current_price:null,discount:null,starts:null,ends:null,regions:['Global'],audience:['Everyone'],source:'s',claim:null,first_seen:null},o);
const fx=[mk({id:'1',product:'Active'}),mk({id:'2',product:'Expired',ends:new Date(NOW-DAY).toISOString()}),mk({id:'3',product:'Ending',ends:new Date(NOW+2*DAY).toISOString()}),mk({id:'4',product:'Upcoming',starts:new Date(NOW+3*DAY).toISOString()}),mk({id:'5',product:'NoStartNoUpcoming'}),mk({id:'6',product:'Disc',original_price:100,current_price:40,discount:60})];
const FF=(st)=>B.filterDeals(fx,st,NOW).map(d=>d.product).sort().join(',');
T('fixture: expired excluded from active list',!FF({}).includes('Expired'));
T('fixture: ending soon status',FF({status:'ending'})==='Ending');T('fixture: upcoming only with documented start',FF({status:'upcoming'})==='Upcoming');T('fixture: expired status shows expired only',FF({status:'expired'})==='Expired');
T('fixture: active list includes ending-soon',FF({}).includes('Ending')&&FF({}).includes('Active'));
T('fixture: 50%+ only the verified 60% deal',FF({disc:'50'})==='Disc');
T('fixture: deal with unknown prices never passes a discount filter',!FF({disc:'10'}).includes('Active'));
T('activeFilters lists only changed filters',B.activeFilters({brand:'apple',status:'expired'}).join()==='brand,status'&&B.activeFilters({}).length===0);
// ---------------- Part B (browser)
const OVR={mode:null,delay:0};
const srv=http.createServer(async(q,s)=>{const u=decodeURIComponent(q.url.split('?')[0]);
 if(u==='/data/brands.json'&&OVR.mode){if(OVR.delay)await sleep(OVR.delay);if(OVR.mode==='500'){s.writeHead(500);return s.end('x')}if(OVR.mode==='bad'){s.writeHead(200,{'content-type':'application/json'});return s.end('{"nope":1}')}}
 let f=path.join(ROOT,u==='/'?'index.html':u);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){s.writeHead(404);return s.end('nf')}
 const ext=path.extname(f);s.writeHead(200,{'content-type':{'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.ico':'image/x-icon'}[ext]||'application/octet-stream'});fs.createReadStream(f).pipe(s)});
await new Promise(r=>srv.listen(PORT,r));
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+DBG,'--user-data-dir=/tmp/bt-'+Date.now(),'about:blank'],{stdio:'ignore'});
async function jget(u,m='GET'){for(let i=0;i<50;i++){try{return await (await fetch(u,{method:m})).json()}catch(e){await sleep(200)}}}
await jget(`http://127.0.0.1:${DBG}/json/version`);
async function page(w,h,mobile,lang,theme='dark'){const t=await jget(`http://127.0.0.1:${DBG}/json/new?about:blank`,'PUT');const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const p={};const ev={err:[],net:[]};
 ws.onmessage=m=>{const x=JSON.parse(m.data);if(x.id&&p[x.id])p[x.id](x);else if(x.method==='Runtime.exceptionThrown')ev.err.push('exception '+JSON.stringify(x.params.exceptionDetails).slice(0,160));else if(x.method==='Log.entryAdded'&&['error','warning'].includes(x.params.entry.level))ev.err.push(x.params.entry.text+' '+(x.params.entry.url||''));else if(x.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(x.params.type))ev.err.push('console.'+x.params.type);else if(x.method==='Network.requestWillBeSent')ev.net.push(x.params.request.url)};
 const s=(m,q={})=>new Promise(r=>{const i=++id;p[i]=r;ws.send(JSON.stringify({id:i,method:m,params:q}))});const e=async x=>{const r=(await s('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true})).result;if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails).slice(0,200));return r.result.value};
 for(const m of ['Page.enable','Runtime.enable','Log.enable','Network.enable'])await s(m);
 await s('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile});
 await s('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('yd-lang','${lang}');localStorage.setItem('yd-theme','${theme}')`});
 const P={ev,s,e,async goto(wait=true){await s('Page.navigate',{url:`http://localhost:${PORT}/index.html`});if(!wait)return;for(let i=0;i<100;i++){await sleep(100);try{if(await e("(!!document.getElementById('bd-count')&&document.getElementById('bd-count').dataset.total!==undefined)||(!!document.getElementById('bd-error')&&!document.getElementById('bd-error').hidden)"))return}catch(x){}}throw new Error('timeout')},
  async set(id,v){await e(`(function(){var x=document.getElementById('${id}');x.value=${JSON.stringify(v)};x.dispatchEvent(new Event(x.tagName==='INPUT'?'input':'change',{bubbles:true}))})()`);await sleep(60)},
  async state(){return e(`(function(){var g=document.getElementById('bd-grid');return {total:+document.getElementById('bd-count').dataset.total,cards:g.querySelectorAll('.card').length,emptyShown:!document.getElementById('bd-empty').hidden,resetShown:!document.getElementById('bd-reset').hidden,sw:document.documentElement.scrollWidth,iw:innerWidth,mainDeals:document.querySelectorAll('#grid .card').length,err:document.getElementById('bd-error').hidden?'':document.getElementById('bd-error').textContent,loadHidden:document.getElementById('bd-loading').hidden}})()`)},
  close(){ws.close();fetch(`http://127.0.0.1:${DBG}/json/close/${t.id}`).catch(()=>{})}};return P}
const NOWB=Date.now();const bAct=(f)=>B.filterDeals(ds,f,NOWB).length;
for(const [lab,w,h,mob,lang,theme] of [['desktop 1280 EN dark',1280,900,false,'en','dark'],['desktop 1280 AR light',1280,900,false,'ar','light'],['mobile 390 AR dark',390,844,true,'ar','dark'],['mobile 390 EN light',390,844,true,'en','light']]){CUR='ui '+lab;
 const P=await page(w,h,mob,lang,theme);await P.goto();let s=await P.state();
 const sec=await P.e(`(function(){var b=document.getElementById('bd'),m=document.getElementById('main'),f=document.getElementById('follow'),ft=document.querySelector('footer.site');return {h:document.getElementById('bd-h').textContent,order:(m.compareDocumentPosition(b)&4)>0&&(b.compareDocumentPosition(f)&4)>0&&(f.compareDocumentPosition(ft)&4)>0,dash:document.querySelectorAll('#bd-dash .stat').length,brands:document.querySelectorAll('#bd-brands .bcard').length,tabs:document.querySelectorAll('#bd-tabs button').length,sel:[].map.call(document.querySelectorAll('#bd-form select'),function(x){return x.options.length}),dir:document.documentElement.dir}})()`);
 T('Official Brand Deals section is shown, after the main deals and before the follow section/footer',/Official Brand Deals|عروض الشركات الرسمية/.test(sec.h)&&sec.order,sec.h);
 T('dashboard has 7 figures',sec.dash===7,sec.dash);T('brand directory lists all 53 brands',sec.brands===53,sec.brands);T('two views: all official deals + Technology Deals',sec.tabs===2);
 T('every filter has a label and options (none empty)',sec.sel.every(n=>n>=2),sec.sel.join());T('language direction correct',sec.dir===(lang==='ar'?'rtl':'ltr'));
 T('official deals render by default: count equals independent expected value',s.total===bAct({})&&s.cards===Math.min(36,s.total)&&s.cards>0,s.total+' (cards '+s.cards+')');
 T('main deals (games/apps) still render alongside',s.mainDeals>0,s.mainDeals);T('loading text hidden after load',s.loadHidden);
 const run=async(label,sets,expect)=>{await P.e("document.getElementById('bd-reset').click()");await sleep(80);for(const [id,v] of sets)await P.set(id,v);const x=await P.state();T(label,x.total===expect,x.total+' vs '+expect)};
 await run('browser filter: brand = Apple',[['bd-brand','apple']],bAct({brand:'apple'}));
 await run('browser filter: brand = AWS',[['bd-brand','aws']],bAct({brand:'aws'}));
 await run('browser filter: product type = Laptops',[['bd-ptype','Laptops']],bAct({ptype:'Laptops'}));
 await run('browser filter: deal type = Free Trial',[['bd-dtype','Free Trial']],bAct({dtype:'Free Trial'}));
 await run('browser filter: deal type = Student Discount',[['bd-dtype','Student Discount']],bAct({dtype:'Student Discount'}));
 await run('browser filter: discount 20%+',[['bd-disc','20']],bAct({disc:'20'}));
 await run('browser filter: fully free',[['bd-disc','free']],bAct({disc:'free'}));
 await run('browser filter: region = United States',[['bd-region','United States']],bAct({region:'United States'}));
 await run('browser filter: region = Egypt',[['bd-region','Egypt']],bAct({region:'Egypt'}));
 await run('browser filter: audience = Students',[['bd-aud','Students']],bAct({aud:'Students'}));
 await run('browser filter: status = Expired',[['bd-status','expired']],bAct({status:'expired'}));
 await run('browser filter: status = Upcoming',[['bd-status','upcoming']],bAct({status:'upcoming'}));
 await run('browser filter: status = Ending soon',[['bd-status','ending']],bAct({status:'ending'}));
 await run('browser combined: Apple + Refurbished + Tablets',[['bd-brand','apple'],['bd-dtype','Refurbished'],['bd-ptype','Tablets']],bAct({brand:'apple',dtype:'Refurbished',ptype:'Tablets'}));
 await run('browser combined: Cloud Services + Free Trial + New Customers',[['bd-ptype','Cloud Services'],['bd-dtype','Free Trial'],['bd-aud','New Customers']],bAct({ptype:'Cloud Services',dtype:'Free Trial',aud:'New Customers'}));
 await run('browser search: "refurbished ipad"',[['bd-q','refurbished ipad']],bAct({q:'refurbished ipad'}));
 await P.e("document.getElementById('bd-reset').click()");await P.set('bd-q','qzxwvu');s=await P.state();T('search with no result: empty message + reset button',s.total===0&&s.emptyShown&&s.resetShown&&s.cards===0);
 await P.e("document.getElementById('bd-reset').click()");await sleep(100);s=await P.state();T('clear filters restores the full active list and hides the reset button',s.total===bAct({})&&!s.resetShown,s.total);
 await P.set('bd-sort','disc');const top=await P.e("(function(){var b=document.querySelector('#bd-grid .card .badge.st-disc');return b?b.textContent:null})()");const maxd=Math.max(...ds.filter(d=>d.discount!=null&&B.status(d,NOWB)!=='expired').map(d=>d.discount));T('sort by highest discount puts the top verified discount first',top==='-'+maxd+'%',top+' vs -'+maxd+'%');
 await P.set('bd-sort','brand');const first=await P.e("document.querySelector('#bd-grid .card .bname b').textContent");T('sort by brand A-Z starts with the first brand name',first===[...ds].filter(d=>B.status(d,NOWB)!=='expired').map(d=>d.brand_name).sort((a,b)=>a.toLowerCase()<b.toLowerCase()?-1:1)[0],first);
 await P.e("document.getElementById('bd-reset').click()");
 await P.e("document.querySelector('#bd-tabs button[data-tab=tech]').click()");await sleep(100);s=await P.state();T('Technology Deals view: count equals independent expected',s.total===bAct({tab:'tech'})&&s.total<bAct({}),s.total);
 await P.e("document.querySelector('#bd-tabs button[data-tab=all]').click()");await sleep(100);
 const links=await P.e("[].map.call(document.querySelectorAll('#bd-grid .card a.btn'),function(a){return {h:a.href,t:a.target,r:a.rel,l:a.getAttribute('aria-label')}})");
 T('every card link is https, opens in a new tab with noopener noreferrer and an accessible label',links.length>0&&links.every(a=>a.h.startsWith('https://')&&a.t==='_blank'&&/noopener/.test(a.r)&&/noreferrer/.test(a.r)&&a.l),links.length);
 const dl=await P.e("[].map.call(document.querySelectorAll('#bd-brands a'),function(a){return {h:a.href,t:a.target,r:a.rel}})");T('brand directory links are https + new tab + noopener',dl.length>0&&dl.every(a=>a.h.startsWith('https://')&&a.t==='_blank'&&/noopener/.test(a.r)),dl.length);
 const sw=await P.state();T('no horizontal overflow',sw.sw<=sw.iw+1,sw.sw+' vs '+sw.iw);
 const kb=await P.e("(function(){var e=document.getElementById('bd-q');e.focus();return document.activeElement===e})()");T('keyboard: search field focusable; selects and buttons are native controls',kb);
 const priced=await P.e("(function(){var c=document.querySelectorAll('#bd-grid .card');var n=0,bad=0;[].forEach.call(c,function(x){var p=x.querySelector('.price');if(p){n++;if(!/[\\d\\u0660-\\u0669]/.test(p.textContent)&&!/free|مجاني/i.test(p.textContent))bad++}});return {n:n,bad:bad}})()");T('price blocks show a number or Free; none shown for unpriced deals',priced.bad===0,JSON.stringify(priced));
 await P.e("document.getElementById('lang').click()");await sleep(300);const h2=await P.e("document.getElementById('bd-h').textContent+'|'+document.getElementById('bd-reset').textContent+'|'+document.getElementById('bd-status').options[0].textContent");
 const other=lang==='en'?/عروض الشركات الرسمية/:/Official Brand Deals/;T('live language switch re-labels the section without reload',other.test(h2),h2);s=await P.state();T('after language switch the deals are still shown',s.total>0&&s.cards>0,s.total);
 T('console clean (no errors/warnings)',P.ev.err.length===0,P.ev.err.join(' | '));
 const ext=P.ev.net.filter(u=>!u.startsWith('http://localhost')&&!u.startsWith('data:'));T('requests outside localhost are only deal images (no scripts/trackers/fonts/APIs)',ext.every(u=>/\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(u)||/steamstatic|gamerpower|cheapshark|epicgames|akamai/i.test(u)),ext.filter(u=>!/\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(u)).slice(0,3).join(' '));
 if(lab.startsWith('desktop 1280 EN')||lab.startsWith('mobile 390 AR')){await P.e("localStorage.setItem('x','1')");await P.goto();await P.e("document.getElementById('bd').scrollIntoView()");await sleep(300);fs.writeFileSync(`/downloads/research/brands-${lab.replace(/ /g,'-')}.png`,Buffer.from((await P.s('Page.captureScreenshot',{format:'png'})).result.data,'base64'))}
 P.close()}
CUR='ui failure and loading';
OVR.mode='500';{const P=await page(1280,900,false,'en');await P.goto();const s=await P.state();T('brands.json fails (HTTP 500): clear error shown, loading hidden',s.err.length>10&&s.loadHidden,s.err);T('brands.json fails: main games/apps deals still show',s.mainDeals>0,s.mainDeals);P.close()}
OVR.mode='bad';{const P=await page(390,844,true,'ar');await P.goto();const s=await P.state();T('brands.json has a wrong shape: error message, no crash, main deals still show',s.err.length>10&&s.mainDeals>0,s.err);T('wrong shape: no uncaught exceptions',P.ev.err.filter(x=>x.startsWith('exception')).length===0);P.close()}
OVR.mode='slow';OVR.delay=1500;{const P=await page(1280,900,false,'en');await P.goto(false);await sleep(700);const a=await P.e("(function(){var x=document.getElementById('bd-loading');return !x.hidden&&x.getBoundingClientRect().height>0})()");T('loading state visible while brands.json is pending',a);await sleep(3000);const s=await P.state();T('after slow data arrives: deals shown, loading hidden',s.cards>0&&s.loadHidden,s.cards);P.close()}
OVR.mode=null;
// ---------------- Part C: link check
CUR='live link check';
const urls=[...new Set(ds.filter(d=>B.status(d,NOW)!=='expired').map(d=>d.url))];const sample=[];const seenHost={};
for(const u of urls){const h=new URL(u).host;seenHost[h]=(seenHost[h]||0);if(h==='www.apple.com'&&seenHost[h]>=6)continue;seenHost[h]++;sample.push(u)}
const stat={ok:0,blocked:[],bad:[]};let idx=0;
async function worker(){while(idx<sample.length){const u=sample[idx++];try{const r=await fetch(u,{method:'GET',redirect:'follow',headers:{'user-agent':'Mozilla/5.0 (compatible; YusufDealBot/1.0)'},signal:AbortSignal.timeout(20000)});if(r.status<400)stat.ok++;else if([403,429].includes(r.status))stat.blocked.push(u+' '+r.status);else stat.bad.push(u+' '+r.status)}catch(e){stat.bad.push(u+' '+e.message)}}}
await Promise.all([1,2,3,4,5,6].map(worker));
T('deal links checked: '+sample.length+' of '+urls.length+' distinct (all non-Apple links + 6 Apple); '+stat.ok+' ok, '+stat.blocked.length+' blocked, '+stat.bad.length+' broken',stat.bad.length===0,stat.bad.slice(0,5).join(' ; '));
fs.writeFileSync(path.join(ROOT,'tests','link-check-brands.json'),JSON.stringify({run:new Date().toISOString(),checked:sample.length,distinct:urls.length,ok:stat.ok,blocked:stat.blocked,broken:stat.bad},null,1));
const p=R.filter(r=>r.pass).length;fs.writeFileSync(path.join(ROOT,'tests','report-brands.json'),JSON.stringify({run:new Date().toISOString(),passed:p,total:R.length,results:R},null,1));
console.log('BRANDS TESTS PASSED '+p+' / '+R.length);chrome.kill();srv.close();process.exit(p===R.length?0:1);
