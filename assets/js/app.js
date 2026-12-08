(function(){
'use strict';
if(!window.YDFilter||!window.I18N){var e0=document.getElementById('empty'),m0=document.getElementById('emptymsg');if(e0&&m0){e0.hidden=false;m0.textContent='تعذر تحميل أحد ملفات الموقع. عطّل مانع الإعلانات لهذا الموقع أو حدّث الصفحة (Ctrl+Shift+R). | A site file failed to load. Disable your ad blocker for this site or hard refresh (Ctrl+Shift+R).'}return}
var $=function(i){return document.getElementById(i)};
var lang=document.documentElement.lang==='en'?'en':'ar', T=window.I18N[lang];
var DATA=null, tab='now', shown=60, PAGE=60, F=window.YDFilter;
var TABS=F.TABS;
var COUNTRIES=null,CNAMES={},CONT_ORDER=['Asia','Africa','Europe','North America','South America','Oceania','Antarctica'];
function flag(cc){try{return String.fromCodePoint.apply(null,String(cc).toUpperCase().split('').map(function(c){return 127397+c.charCodeAt(0)}))}catch(e){return ''}}
function cname(cc){return CNAMES[cc]||cc}
function rebuildNames(){CNAMES={};(COUNTRIES||[]).forEach(function(c){CNAMES[c.code]=lang==='ar'?c.ar:c.en})}
var DAY=864e5;
function ts(s){var t=Date.parse(s);return isNaN(t)?null:t}
function safeUrl(u){try{var x=new URL(u);return x.protocol==='https:'?x.href:null}catch(e){return null}}
var RTF={};function rel(t){var d=(t-Date.now())/1000,u=[['day',86400],['hour',3600],['minute',60]],f=RTF[lang]||(RTF[lang]=new Intl.RelativeTimeFormat(lang,{numeric:'auto'}));
  for(var i=0;i<u.length;i++){if(Math.abs(d)>=u[i][1])return f.format(Math.round(d/u[i][1]),u[i][0])}return f.format(0,'minute')}
var FMT={};function money(v,c){var k=lang+'|'+(c||'USD');try{return (FMT[k]||(FMT[k]=new Intl.NumberFormat(lang,{style:'currency',currency:c||'USD'}))).format(v)}catch(e){return v+' '+c}}
function el(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
function setLang(l){lang=l;T=window.I18N[l];document.documentElement.lang=l;document.documentElement.dir=l==='ar'?'rtl':'ltr';
  try{localStorage.setItem('yd-lang',l)}catch(e){} $('langlabel').textContent=l==='ar'?'EN':'عربي';rebuildNames();buildStatic();render();try{document.dispatchEvent(new Event('yd-lang'))}catch(e){}}
function setTheme(t){document.documentElement.dataset.theme=t;try{localStorage.setItem('yd-theme',t)}catch(e){}}
function hideLoad(){var x=$('loading');if(x)x.hidden=true}
function opts(sel,list){var s=$(sel),v=s.value;s.textContent='';list.forEach(function(o){var op=el('option',null,o[1]);op.value=o[0];s.appendChild(op)});if(v&&list.some(function(o){return o[0]===v}))s.value=v}
function buildStatic(){
  $('h1').innerHTML=T.h1;$('sub').textContent=T.sub;$('q').placeholder=T.q;$('freelabel').textContent=T.freeonly;
  $('fdesc').textContent=T.fdesc;$('follow-p').textContent=T.follow;$('fsrc').textContent=T.fsrc;$('fcopy').textContent=T.fcopy;
  var nav=$('tabs');nav.textContent='';TABS.forEach(function(k){var b=el('button',null,T.tabs[k]);b.type='button';b.dataset.tab=k;
    if(k===tab)b.setAttribute('aria-current','true');b.onclick=function(){if(tab===k)return;tab=k;if(F.TAB_SORT[k])$('sort').value=F.TAB_SORT[k];shown=PAGE;buildStatic();render()};nav.appendChild(b)});
  var D=DATA?DATA.deals:[];
  opts('os',[['',T.os]].concat(F.options(D,'os').map(function(v){return [v,T.osn[v]||v]})));
  opts('cat',[['',T.cat]].concat(F.options(D,'category').map(function(v){return [v,T.cats[v]||v]})));
  opts('store',[['',T.store]].concat(F.options(D,'store').map(function(v){return [v,v]})));
  var pts=F.options(D,'ptype');opts('ptype',[['',T.ptype]].concat(pts.map(function(v){return [v,T.pt[v]||(T.ptx&&T.ptx[v])||v]})));$('ptype').hidden=pts.length<2;   /* a type filter with one value would do nothing */
  if(COUNTRIES){
    var clist=[['',T.allc],['GLOBAL','🌐 '+(T.cn.GLOBAL||'Global')]].concat(CONT_ORDER.filter(function(c){return c!=='Antarctica'}).map(function(c){return ['CT:'+c,T.cont[c]||c]}));
    (COUNTRIES||[]).slice().sort(function(a,b){return cname(a.code).localeCompare(cname(b.code),lang)}).forEach(function(c){clist.push([c.code,flag(c.code)+' '+cname(c.code)])});
    opts('country',clist)
  }else opts('country',[['',T.country]].concat(F.options(D,'country').map(function(v){return [v,T.cn[v]||v]})));
  buildGeo();
  opts('disc',[['',T.disc],['25','25%+'],['50','50%+'],['75','75%+'],['100','100%']]);
  opts('rate',[['',T.rate],['3','3+'],['4','4+'],['4.5','4.5+']]);
  opts('pmax',[['',T.pmax],['5',T.upto+'$5'],['15',T.upto+'$15'],['30',T.upto+'$30'],['60',T.upto+'$60']]);
  opts('endsin',[['',T.endsin],['3',T.e3],['7',T.e7],['30',T.e30]]);
  var cur=F.options(D,'currency');opts('currency',[['',T.currency]].concat(cur.map(function(v){return [v,v]})));$('currency').hidden=cur.length<2;
  opts('sort',F.SORTS.map(function(k){return [k,T.sort[k]]}));
  $('reset').textContent=T.reset;$('emptyreset').textContent=T.reset;$('more').textContent=T.more;
}
function geoLabel(v){
  if(!v)return T.allc;
  if(v==='GLOBAL')return '🌐 '+(T.cn.GLOBAL||'Global');
  if(v.indexOf('CT:')===0)return T.cont[v.slice(3)]||v.slice(3);
  return flag(v)+' '+cname(v)}
function buildGeo(){
  var wrap=$('geo');if(!wrap)return;
  if(!COUNTRIES){wrap.hidden=true;$('country').classList.remove('geo-native');return}
  $('country').classList.add('geo-native');wrap.hidden=false;wrap.textContent='';
  var btn=el('button','geo-btn',geoLabel($('country').value));btn.type='button';btn.id='geobtn';btn.setAttribute('aria-haspopup','listbox');btn.setAttribute('aria-expanded','false');
  var panel=el('div','geo-panel');panel.hidden=true;panel.setAttribute('role','listbox');
  var si=el('input','geo-search');si.type='search';si.placeholder=T.csearch;si.setAttribute('aria-label',T.csearch);
  var list=el('div','geo-list');
  function close(){panel.hidden=true;btn.setAttribute('aria-expanded','false')}
  function pick(v){$('country').value=v;btn.textContent=geoLabel(v);close();var ev;try{ev=new Event('change',{bubbles:true})}catch(e){ev=document.createEvent('Event');ev.initEvent('change',true,true)}$('country').dispatchEvent(ev)}
  function item(v,label,cls){var b=el('button',cls||'geo-item',label);b.type='button';b.setAttribute('role','option');b.dataset.value=v;
    if(v===$('country').value)b.setAttribute('aria-selected','true');b.onclick=function(){pick(v)};return b}
  function fill(q){
    list.textContent='';q=F.norm(q||'');
    if(q){(COUNTRIES||[]).filter(function(c){return F.norm(c.ar).indexOf(q)>=0||F.norm(c.en).indexOf(q)>=0})
        .sort(function(a,b){return cname(a.code).localeCompare(cname(b.code),lang)})
        .forEach(function(c){list.appendChild(item(c.code,flag(c.code)+' '+cname(c.code)))});
      if(!list.children.length)list.appendChild(el('div','geo-none',T.emptyf));return}
    list.appendChild(item('',T.allc,'geo-item geo-top'));
    list.appendChild(item('GLOBAL','🌐 '+(T.cn.GLOBAL||'Global'),'geo-item geo-top'));
    list.appendChild(el('div','geo-sep'));
    ['SA','EG'].forEach(function(cc){var c=(COUNTRIES||[]).find(function(x){return x.code===cc});if(c)list.appendChild(item(cc,flag(cc)+' '+cname(cc),'geo-item geo-pin'))});
    list.appendChild(el('div','geo-sep'));
    CONT_ORDER.forEach(function(ct){
      var cs=(COUNTRIES||[]).filter(function(c){return c.continent===ct});if(!cs.length)return;
      var h=ct==='Antarctica'?el('div','geo-head',T.cont[ct]||ct):item('CT:'+ct,T.cont[ct]||ct,'geo-item geo-head');
      list.appendChild(h);
      cs.sort(function(a,b){return cname(a.code).localeCompare(cname(b.code),lang)}).forEach(function(c){list.appendChild(item(c.code,flag(c.code)+' '+cname(c.code)))})})}
  btn.onclick=function(){panel.hidden=!panel.hidden;btn.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden){si.value='';fill('');si.focus()}};
  si.addEventListener('input',function(){fill(si.value)});
  si.addEventListener('keydown',function(e){if(e.key==='Escape')close()});
  document.addEventListener('click',function(e){if(!wrap.contains(e.target))close()});
  panel.appendChild(si);panel.appendChild(list);wrap.appendChild(btn);wrap.appendChild(panel)}
function state(){return {tab:tab,q:$('q').value.trim(),os:$('os').value,cat:$('cat').value,country:$('country').value,store:$('store').value,ptype:$('ptype').value,
  disc:$('disc').value,rate:$('rate').value,pmax:$('pmax').value,endsin:$('endsin').value,currency:$('currency').value,freeonly:$('freeonly').checked,sort:$('sort').value}}
function filtered(){return F.filterDeals(DATA.deals,state(),Date.now())}
var CTRL=['os','cat','country','store','ptype','disc','rate','pmax','endsin','currency'];
function chipLabel(k,st){var o=$(k);if(k==='freeonly')return T.freechip;if(k==='q')return '"'+st.q+'"';var op=o.options[o.selectedIndex];return op?op.textContent:st[k]}
function resetAll(){$('q').value='';CTRL.forEach(function(k){$(k).value=''});$('freeonly').checked=false;shown=PAGE;render()}
function clearOne(k){if(k==='q')$('q').value='';else if(k==='freeonly')$('freeonly').checked=false;else $(k).value='';shown=PAGE;render()}
function card(d){
  var c=el('article','card'),im=el('div','img'),url=safeUrl(d.url);
  if(d.image&&safeUrl(d.image)){var i=el('img');i.src=safeUrl(d.image);i.alt='';i.loading='lazy';i.decoding='async';i.onerror=function(){i.remove()};im.appendChild(i)}
  var bg=el('div','badges');
  if(d.current_price===0)bg.appendChild(el('span','badge b-free',T.free));else if(d.discount>=75)bg.appendChild(el('span','badge b-hot',T.hot));
  if(d.deal_type)bg.appendChild(el('span','badge b-type',(T.dt&&T.dt[d.deal_type])||d.deal_type));
  var e=d.ends?ts(d.ends):null;if(e&&e-Date.now()<2*DAY&&e>Date.now())bg.appendChild(el('span','badge b-end',T.end));
  im.appendChild(bg);c.appendChild(im);
  var b=el('div','body');b.appendChild(el('h3',null,d.title));
  if(d.blurb){var bl=el('p','blurb',d.blurb);bl.lang='en';bl.dir='ltr';b.appendChild(bl)}
  var m=el('div','meta');m.appendChild(el('span',null,d.developer||T.dev));m.appendChild(el('span',null,d.platforms||T.osn[d.os]));
  var geo=el('span','geo-tag',d.country==='GLOBAL'?'🌐 '+(T.cn.GLOBAL||'Global'):(d.country&&CNAMES[d.country]?flag(d.country)+' '+cname(d.country):T.unspec));m.appendChild(geo);b.appendChild(m);
  var p=el('div','price');p.appendChild(el('span','now',d.current_price==null?T.priceNa:(d.current_price===0?T.free:money(d.current_price,d.currency))));
  if(d.original_price)p.appendChild(el('s',null,money(d.original_price,d.currency)));
  if(d.discount!=null)p.appendChild(el('span','off','-'+d.discount+'%'));b.appendChild(p);
  var m2=el('div','meta');
  m2.appendChild(el('span',null,T.rating+': '+(d.rating?d.rating.toFixed(1)+'/5'+(d.rating_label?' ('+d.rating_label+')':''):'n/a')));
  m2.appendChild(el('span',null,d.downloads?String(d.downloads):T.dl));b.appendChild(m2);
  var m3=el('div','meta');var pt=d.published?ts(d.published):null;
  m3.appendChild(el('span',null,T.posted+': '+(pt?rel(pt):'n/a')));m3.appendChild(el('span',null,e?T.ends+': '+rel(e):T.noend));b.appendChild(m3);
  b.appendChild(el('div','note',T.src+': '+d.source+(d.also_seen_in?' + '+d.also_seen_in:'')));
  if(url){var a=el('a','btn',T.view);a.href=url;a.rel='noopener nofollow';a.target='_blank';b.appendChild(a)}
  c.appendChild(b);return c}
function render(){
  if(!DATA)return;var st0=state(),l=filtered(),g=$('grid');g.textContent='';var f=document.createDocumentFragment();
  l.slice(0,shown).forEach(function(d){f.appendChild(card(d))});g.appendChild(f);
  $('count').textContent=Math.min(shown,l.length)<l.length?T.showing+' '+Math.min(shown,l.length)+' '+T.of+' '+l.length+' '+T.count:l.length+' '+T.count;
  $('count').dataset.total=String(l.length);
  var act=F.activeFilters(st0),ch=$('chips');ch.textContent='';
  act.forEach(function(k){var b=el('button','chip');b.type='button';b.dataset.filter=k;b.setAttribute('aria-label',T.remove+': '+chipLabel(k,st0));
    b.appendChild(el('span',null,'\u00D7'));b.appendChild(el('em',null,chipLabel(k,st0)));b.onclick=function(){clearOne(k)};ch.appendChild(b)});
  $('reset').hidden=!act.length;$('morewrap').hidden=l.length<=shown;
  var em=$('empty');em.hidden=l.length>0;$('emptymsg').textContent=l.length?'':(act.length?T.emptyf:T.empty);$('emptyreset').hidden=!act.length||l.length>0;
  var st=$('stats');st.textContent='';var srcs={};DATA.deals.forEach(function(d){srcs[d.store||d.source]=1});
  [[DATA.deals.length,T.stats.deals],[DATA.deals.filter(function(d){return d.current_price===0}).length,T.stats.free],[Object.keys(srcs).length,T.stats.src]].forEach(function(s){
    var x=el('div','stat');x.appendChild(el('b',null,String(s[0])));x.appendChild(el('span',null,s[1]));st.appendChild(x)});
  $('fgen').textContent=T.fgen+': '+new Date(DATA.generated).toLocaleString(lang)}
function init(){
  $('lang').onclick=function(){setLang(lang==='ar'?'en':'ar')};
  $('theme').onclick=function(){setTheme(document.documentElement.dataset.theme==='light'?'dark':'light')};
  var tm=null;
  $('q').addEventListener('input',function(){clearTimeout(tm);tm=setTimeout(function(){shown=PAGE;render()},120)});
  CTRL.concat(['sort','freeonly']).forEach(function(i){$(i).addEventListener('change',function(){shown=PAGE;render()})});
  $('reset').onclick=resetAll;$('emptyreset').onclick=resetAll;$('more').onclick=function(){shown+=PAGE;render()};
  $('langlabel').textContent=lang==='ar'?'EN':'عربي';buildStatic();
  fetch('data/countries.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():null}).then(function(cj){
    if(cj&&cj.countries&&cj.countries.length){COUNTRIES=cj.countries;rebuildNames();F.setCountries(COUNTRIES);if(DATA)buildStatic()}}).catch(function(){});
  fetch('data/deals.json',{cache:'no-cache'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json()}).then(function(j){DATA=j;buildStatic();render();hideLoad()})
   .catch(function(){hideLoad();$('empty').hidden=false;$('emptymsg').textContent=T.errload});
}
init();
})();

document.addEventListener('submit',function(e){e.preventDefault()});
;(function(){if(typeof document==='undefined')return;var h=document.documentElement;h.setAttribute('data-ran',(h.getAttribute('data-ran')||'')+' app')})();
