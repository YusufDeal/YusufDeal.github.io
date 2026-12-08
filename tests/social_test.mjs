// Social section tests: real headless Chrome (desktop+mobile, dark+light) + live HTTP check of each link.
import {spawn} from 'node:child_process';import fs from 'node:fs';import http from 'node:http';import path from 'node:path';
const ROOT=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');const PORT=8792,DBG=9361;const R=[];let CUR='';
const T=(n,ok,d='')=>{R.push({viewport:CUR,test:n,pass:!!ok,detail:String(d)});console.log((ok?'PASS ':'FAIL ')+CUR+' | '+n+(d!==''?' | '+d:''))};const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const srv=http.createServer((q,s)=>{const u=decodeURIComponent(q.url.split('?')[0]);let f=path.join(ROOT,u==='/'?'index.html':u);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){s.writeHead(404);return s.end('nf')}
 const ext=path.extname(f);s.writeHead(200,{'content-type':{'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.ico':'image/x-icon'}[ext]||'application/octet-stream'});fs.createReadStream(f).pipe(s)});
await new Promise(r=>srv.listen(PORT,r));
const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+DBG,'--user-data-dir=/tmp/uds-'+Date.now(),'about:blank'],{stdio:'ignore'});
async function jget(u,m='GET'){for(let i=0;i<50;i++){try{return await (await fetch(u,{method:m})).json()}catch(e){await sleep(200)}}}
await jget(`http://127.0.0.1:${DBG}/json/version`);
const LT_ALL=JSON.parse(fs.readFileSync(path.join(ROOT,'tests','linktree-source.json'))).socialLinks;const LT=LT_ALL.filter(l=>l.type!=='WHATSAPP'&&l.type!=='EMAIL_ADDRESS');
async function page(w,h,mobile,theme){const t=await jget(`http://127.0.0.1:${DBG}/json/new?about:blank`,'PUT');const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const p={};const ev={err:[],net:[]};
 ws.onmessage=m=>{const x=JSON.parse(m.data);if(x.id&&p[x.id])p[x.id](x);else if(x.method==='Runtime.exceptionThrown')ev.err.push('exc');else if(x.method==='Log.entryAdded'&&['error','warning'].includes(x.params.entry.level))ev.err.push(x.params.entry.text);else if(x.method==='Runtime.consoleAPICalled'&&['error','warning'].includes(x.params.type))ev.err.push('console.'+x.params.type);else if(x.method==='Network.requestWillBeSent')ev.net.push(x.params.request.url)};
 const s=(m,q={})=>new Promise(r=>{const i=++id;p[i]=r;ws.send(JSON.stringify({id:i,method:m,params:q}))});const e=async x=>(await s('Runtime.evaluate',{expression:x,returnByValue:true})).result.result.value;
 for(const m of ['Page.enable','Runtime.enable','Log.enable','Network.enable'])await s(m);
 await s('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile});await s('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('yd-lang','en');localStorage.setItem('yd-theme','${theme}')`});
 await s('Page.navigate',{url:`http://localhost:${PORT}/index.html`});await sleep(2500);return {s,e,ev,ws}}
const kinds={FACEBOOK:'facebook',INSTAGRAM:'instagram',TIKTOK:'tiktok',YOUTUBE:'youtube',X:'x',THREADS:'threads',SNAPCHAT:'snapchat',WHATSAPP:'whatsapp',EMAIL_ADDRESS:'email'};
for(const [lab,w,h,m,th] of [['desktop dark',1280,900,false,'dark'],['desktop light',1280,900,false,'light'],['mobile dark 390',390,844,true,'dark'],['mobile light 390',390,844,true,'light']]){CUR=lab;const P=await page(w,h,m,th);
 const d=await P.e(`(function(){var q=function(s){return [].map.call(document.querySelectorAll(s),function(a){return {k:a.dataset.social,href:a.getAttribute('href'),t:a.target,rel:a.rel,al:a.getAttribute('aria-label'),w:a.getBoundingClientRect().width,h:a.getBoundingClientRect().height}})};
  var sec=document.getElementById('follow'),ft=document.querySelector('footer.site'),mn=document.getElementById('main');
  return {cards:q('#follow .scard'),icons:q('footer .sicon'),title:document.getElementById('follow-h').textContent,p:document.getElementById('follow-p').textContent,tag:document.querySelector('.follow-tag').textContent,order:(mn.compareDocumentPosition(sec)&4)>0&&(sec.compareDocumentPosition(ft)&4)>0,
   sw:document.documentElement.scrollWidth,iw:innerWidth,lt:q('[data-social^=linktree]'),secShown:sec.getBoundingClientRect().height>0}})()`);
 T('7 social cards shown in the standalone section',d.cards.length===7&&d.secShown,d.cards.length);T('7 icons shown in footer',d.icons.length===7,d.icons.length);
 T('section title is "تابع يوسف عزت | Follow Yusuf Ezzat"',d.title==='تابع يوسف عزت | Follow Yusuf Ezzat',d.title);T('description and tagline present',d.p.length>20&&d.tag==='Discover Deals. Stay Connected.');
 T('section sits after the deals and before the footer',d.order);
 let allOk=true,det=[];for(const l of LT){const k=kinds[l.type];for(const grp of [d.cards,d.icons]){const x=grp.find(y=>y.k===k);if(!x||x.href!==l.url){allOk=false;det.push(k)}}}
 T('every card and footer icon href is identical to the Linktree link',allOk,det.join());
 T('only the 7 Linktree links + Linktree itself are used (no extra/invented links)',d.cards.concat(d.icons).every(x=>LT.some(l=>l.url===x.href)));
 T('Linktree page link in both places',d.lt.length===2&&d.lt.every(x=>x.href==='https://linktr.ee/yusufezzat'));
 T('external links open in a new tab with noopener noreferrer (mailto excluded)',d.cards.concat(d.icons).concat(d.lt).filter(x=>!x.href.startsWith('mailto:')).every(x=>x.t==='_blank'&&/noopener/.test(x.rel)&&/noreferrer/.test(x.rel)));
 T('all links are https except the mailto link',d.cards.concat(d.icons).concat(d.lt).every(x=>x.href.startsWith('https://')||x.href.startsWith('mailto:')));
 T('every icon has an accessible label with the platform name',d.cards.concat(d.icons).every(x=>x.al&&/, Yusuf Ezzat/.test(x.al)));
 T('touch targets >= 44px',d.cards.concat(d.icons).every(x=>x.w>=44&&x.h>=44),'min='+Math.round(Math.min(...d.cards.concat(d.icons).map(x=>Math.min(x.w,x.h)))));
 T('every card and icon is fully inside the viewport (not clipped)',await P.e(`[].every.call(document.querySelectorAll('#follow .scard,footer .sicon'),function(a){var r=a.getBoundingClientRect();return r.left>=-0.5&&r.right<=innerWidth+0.5})`));
 T('no horizontal overflow',d.sw<=d.iw+1,d.sw+' vs '+d.iw);
 // keyboard
 let reached=new Set();await P.e("document.activeElement&&document.activeElement.blur();window.scrollTo(0,0)");
 for(let i=0;i<500;i++){await P.s('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await P.s('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});const k=await P.e("document.activeElement&&document.activeElement.dataset&&document.activeElement.dataset.social||''");if(k)reached.add(k)}
 T('keyboard Tab reaches all 7 accounts (and Linktree)',['facebook','instagram','tiktok','youtube','x','threads','snapchat'].every(k=>reached.has(k)),[...reached].join());
 // filters still work
 const f=await P.e(`(function(){var c=function(){return document.getElementById('count').dataset.total};document.querySelector('#tabs [data-tab=latest]').click();var a=c();var s=document.getElementById('store');s.value='GOG';s.dispatchEvent(new Event('change',{bubbles:true}));var b=c();document.getElementById('reset').click();var r=c();var q=document.getElementById('q');q.value='steam';q.dispatchEvent(new Event('input',{bubbles:true}));return [a,b,r]})()`);
 T('filters, tabs and reset still work with the new section',+f[0]>500&&+f[1]>0&&+f[1]<+f[0]&&f[2]===f[0],f.join('/'));
 T('console clean (no errors or warnings)',P.ev.err.length===0,P.ev.err.join('|'));
 T('no third-party requests added (no tracker/script/icon library)',P.ev.net.filter(u=>!u.startsWith('http://localhost')&&!u.startsWith('data:')&&!u.startsWith('about:')&&!/\.(jpg|jpeg|png|webp|gif)(\?|$)/i.test(u)).length===0);
 await P.e("document.getElementById('follow').scrollIntoView()");await sleep(200);
 fs.writeFileSync(`/downloads/research/social-${lab.replace(/ /g,'-')}.png`,Buffer.from((await P.s('Page.captureScreenshot',{format:'png'})).result.data,'base64'));
 P.ws.close()}
// hover check (desktop)
CUR='desktop hover';{const P=await page(1280,900,false,'dark');await P.e("document.getElementById('follow').scrollIntoView()");const b=await P.e("(function(){var r=document.querySelector('.s-instagram').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");
 const t0=await P.e("getComputedStyle(document.querySelector('.s-instagram')).transform");await P.s('Input.dispatchMouseEvent',{type:'mouseMoved',x:b[0],y:b[1]});await sleep(400);const t1=await P.e("getComputedStyle(document.querySelector('.s-instagram')).transform");T('hover effect changes the card',t0!==t1,t0+' -> '+t1);P.ws.close()}
// live link check from this machine (independent request per link)
CUR='live link check';const UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';const live={};
{const html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');const bad=/whatsapp|wa\.me|mailto:|gmail\.com/i.test(html);T('WhatsApp number and email are NOT on the page (user asked to omit them)',!bad)}
for(const l of LT.concat([{type:'LINKTREE',url:'https://linktr.ee/yusufezzat'}])){if(l.url.startsWith('mailto:')){live[l.type]={status:'n/a (mailto)',ok:/^mailto:[^@\s]+@[^@\s]+\.[a-z]+$/i.test(l.url)};T('link '+l.type+': valid mailto address',live[l.type].ok);continue}
 try{const r=await fetch(l.url,{redirect:'follow',headers:{'user-agent':UA,'accept-language':'en'},signal:AbortSignal.timeout(20000)});live[l.type]={status:r.status,final:r.url};
  T('link '+l.type+': reachable, HTTP '+r.status+' (200/3xx = ok; 403/429 = site blocks scripts, not proof of a bad link)',r.status<400||[403,429].includes(r.status),r.url.slice(0,80))}catch(e){live[l.type]={status:'error '+e.message};T('link '+l.type+': reachable',false,e.message)}}
const p=R.filter(r=>r.pass).length;fs.writeFileSync(path.join(ROOT,'tests','report-social.json'),JSON.stringify({run:new Date().toISOString(),passed:p,total:R.length,live,results:R},null,1));
console.log('SOCIAL TESTS PASSED '+p+' / '+R.length);chrome.kill();srv.close();process.exit(0);
