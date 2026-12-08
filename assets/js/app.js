(function(){
'use strict';
var $=function(i){return document.getElementById(i)};
var lang=document.documentElement.lang==='en'?'en':'ar', T=window.I18N[lang];
var DATA=null, tab='now';
var TABS=['now','best','android','ios','pc','mac','games','ai','saas','ending','latest'];
var NOWMS=Date.now(), DAY=864e5;
function ts(s){var t=Date.parse(s);return isNaN(t)?null:t}
function safeUrl(u){try{var x=new URL(u);return x.protocol==='https:'?x.href:null}catch(e){return null}}
function rel(t){var d=(t-Date.now())/1000,u=[['day',86400],['hour',3600],['minute',60]],f=new Intl.RelativeTimeFormat(lang,{numeric:'auto'});
  for(var i=0;i<u.length;i++){if(Math.abs(d)>=u[i][1])return f.format(Math.round(d/u[i][1]),u[i][0])}return f.format(0,'minute')}
function money(v,c){try{return new Intl.NumberFormat(lang,{style:'currency',currency:c||'USD'}).format(v)}catch(e){return v+' '+c}}
function el(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
function setLang(l){lang=l;T=window.I18N[l];document.documentElement.lang=l;document.documentElement.dir=l==='ar'?'rtl':'ltr';
  try{localStorage.setItem('yd-lang',l)}catch(e){} $('langlabel').textContent=l==='ar'?'EN':'عربي';buildStatic();render()}
function setTheme(t){document.documentElement.dataset.theme=t;try{localStorage.setItem('yd-theme',t)}catch(e){}}
function opts(sel,list){var s=$(sel),v=s.value;s.textContent='';list.forEach(function(o){var op=el('option',null,o[1]);op.value=o[0];s.appendChild(op)});if(v&&list.some(function(o){return o[0]===v}))s.value=v}
function buildStatic(){
  $('h1').innerHTML=T.h1;$('sub').textContent=T.sub;$('q').placeholder=T.q;$('freelabel').textContent=T.freeonly;
  $('fdesc').textContent=T.fdesc;$('fsrc').textContent=T.fsrc;$('fcopy').textContent=T.fcopy;
  var nav=$('tabs');nav.textContent='';TABS.forEach(function(k){var b=el('button',null,T.tabs[k]);b.type='button';b.dataset.tab=k;
    if(k===tab)b.setAttribute('aria-current','true');b.onclick=function(){tab=k;buildStatic();render()};nav.appendChild(b)});
  opts('os',[['',T.os],['pc',T.osn.pc],['android',T.osn.android],['ios',T.osn.ios],['mac',T.osn.mac]]);
  opts('cat',[['',T.cat],['games',T.cats.games],['software',T.cats.software]]);
  var cs=[['',T.country]];if(DATA){var seen={};DATA.deals.forEach(function(d){if(!seen[d.country]){seen[d.country]=1;cs.push([d.country,T.cn[d.country]||d.country])}})}
  opts('country',cs);
  opts('disc',[['',T.disc],['25','25%+'],['50','50%+'],['75','75%+'],['100','100%']]);
  opts('rate',[['',T.rate],['3','3+'],['4','4+'],['4.5','4.5+']]);
  opts('sort',[['pop',T.sort.pop],['new',T.sort.new],['disc',T.sort.disc],['end',T.sort.end]]);
}
function inTab(d){var e=d.ends?ts(d.ends):null;
  switch(tab){case'now':return d.kind==='free_claim'&&d.current_price===0;case'best':return d.discount>=50;
   case'android':case'ios':case'pc':case'mac':return d.os===tab;case'games':return d.category==='games';
   case'ai':case'saas':return d.category===tab;case'ending':return e&&e>NOWMS&&e-NOWMS<7*DAY;default:return true}}
function filtered(){
  var q=$('q').value.trim().toLowerCase(),os=$('os').value,cat=$('cat').value,co=$('country').value,
      md=+$('disc').value||0,mr=+$('rate').value||0,fo=$('freeonly').checked,sort=$('sort').value;
  var l=DATA.deals.filter(function(d){
    if(!inTab(d))return false;if(q&&d.title.toLowerCase().indexOf(q)<0)return false;
    if(os&&d.os!==os)return false;if(cat&&d.category!==cat)return false;if(co&&d.country!==co)return false;
    if(md&&d.discount<md)return false;if(mr&&!(d.rating&&d.rating>=mr))return false;if(fo&&d.current_price!==0)return false;return true});
  var key={pop:function(d){return -(d.popularity||0)},new:function(d){return -(ts(d.published)||0)},disc:function(d){return -d.discount},
    end:function(d){return d.ends?ts(d.ends):Infinity}}[sort];
  return l.sort(function(a,b){return key(a)-key(b)});
}
function card(d){
  var c=el('article','card'),im=el('div','img'),url=safeUrl(d.url);
  if(d.image&&safeUrl(d.image)){var i=el('img');i.src=safeUrl(d.image);i.alt='';i.loading='lazy';i.decoding='async';i.onerror=function(){i.remove()};im.appendChild(i)}
  var bg=el('div','badges');
  if(d.current_price===0)bg.appendChild(el('span','badge b-free',T.free));else if(d.discount>=75)bg.appendChild(el('span','badge b-hot',T.hot));
  var e=d.ends?ts(d.ends):null;if(e&&e-NOWMS<2*DAY&&e>NOWMS)bg.appendChild(el('span','badge b-end',T.end));
  im.appendChild(bg);c.appendChild(im);
  var b=el('div','body');b.appendChild(el('h3',null,d.title));
  var m=el('div','meta');m.appendChild(el('span',null,d.developer||T.dev));m.appendChild(el('span',null,d.platforms||T.osn[d.os]));
  m.appendChild(el('span',null,T.cn[d.country]||d.country));b.appendChild(m);
  var p=el('div','price');p.appendChild(el('span','now',d.current_price===0?T.free:money(d.current_price,d.currency)));
  if(d.original_price)p.appendChild(el('s',null,money(d.original_price,d.currency)));
  p.appendChild(el('span','off','-'+d.discount+'%'));b.appendChild(p);
  var m2=el('div','meta');
  m2.appendChild(el('span',null,T.rating+': '+(d.rating?d.rating.toFixed(1)+'/5'+(d.rating_label?' ('+d.rating_label+')':''):'n/a')));
  m2.appendChild(el('span',null,d.downloads?String(d.downloads):T.dl));b.appendChild(m2);
  var m3=el('div','meta');var pt=d.published?ts(d.published):null;
  m3.appendChild(el('span',null,T.posted+': '+(pt?rel(pt):'n/a')));m3.appendChild(el('span',null,e?T.ends+': '+rel(e):T.noend));b.appendChild(m3);
  b.appendChild(el('div','note',T.src+': '+d.source+(d.also_seen_in?' + '+d.also_seen_in:'')));
  if(url){var a=el('a','btn',T.view);a.href=url;a.rel='noopener nofollow';a.target='_blank';b.appendChild(a)}
  c.appendChild(b);return c}
function render(){
  if(!DATA)return;var l=filtered(),g=$('grid');g.textContent='';var f=document.createDocumentFragment();l.forEach(function(d){f.appendChild(card(d))});g.appendChild(f);
  $('count').textContent=l.length+' '+T.count;var em=$('empty');em.hidden=l.length>0;em.textContent=l.length?'':T.empty;
  var st=$('stats');st.textContent='';var srcs={};DATA.deals.forEach(function(d){srcs[d.store||d.source]=1});
  [[DATA.deals.length,T.stats.deals],[DATA.deals.filter(function(d){return d.current_price===0}).length,T.stats.free],[Object.keys(srcs).length,T.stats.src]].forEach(function(s){
    var x=el('div','stat');x.appendChild(el('b',null,String(s[0])));x.appendChild(el('span',null,s[1]));st.appendChild(x)});
  $('fgen').textContent=T.fgen+': '+new Date(DATA.generated).toLocaleString(lang)}
function init(){
  $('lang').onclick=function(){setLang(lang==='ar'?'en':'ar')};
  $('theme').onclick=function(){setTheme(document.documentElement.dataset.theme==='light'?'dark':'light')};
  ['q','os','cat','country','disc','rate','sort','freeonly'].forEach(function(i){$(i).addEventListener(i==='q'?'input':'change',render)});
  $('langlabel').textContent=lang==='ar'?'EN':'عربي';buildStatic();
  fetch('data/deals.json',{cache:'no-cache'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json()}).then(function(j){DATA=j;buildStatic();render()})
   .catch(function(){$('empty').hidden=false;$('empty').textContent=T.empty});
}
init();
})();

document.addEventListener('submit',function(e){e.preventDefault()});
