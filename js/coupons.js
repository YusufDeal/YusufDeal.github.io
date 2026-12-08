/* YUSUF DEAL: Coupons & vouchers. Own data file (data/coupons.json) so a failure here never affects deals.
   Pure filter core (YDCoupons) also runs in node tests. A code marked 'confirmed' must carry last_verified
   evidence from an official source; everything else is shown as unverified or hidden when expired. */
(function(root){
'use strict';
var DAY=864e5;
function ts(s){var t=Date.parse(s);return isNaN(t)?null:t}
function norm(s){return String(s==null?'':s).toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[\u0623\u0625\u0622\u0623]/g,'\u0627').replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647')}
var DTYPES=['percent','fixed','free_delivery','first_order','bogo','gift','bank','other'];
var DEFAULTS={q:'',store:'',country:'',dtype:'',disc:'',aud:'',verified:'',sort:'new',showexp:''};
function status(c,now){var e=c.ends?ts(c.ends):null;if(e!==null&&e<=now)return 'expired';return 'active'}
function verified(c){return c.verified==='confirmed'&&c.last_verified?'confirmed':'unverified'}   /* no evidence date = not confirmed, whatever the field says */
function countryOk(cs,sel){if(!sel)return true;cs=cs||[];return cs.indexOf(sel)>=0||cs.indexOf('GLOBAL')>=0}
function hay(c){return norm([c.store,c.code,c.title,c.category,(c.terms||'')].join(' '))}
var SORTS={'new':function(a,b){return (ts(b.first_seen)||0)-(ts(a.first_seen)||0)},
  end:function(a,b){var x=a.ends?ts(a.ends):null,y=b.ends?ts(b.ends):null;if(x===null&&y===null)return 0;if(x===null)return 1;if(y===null)return -1;return x-y},
  disc:function(a,b){return (b.discount_value||0)-(a.discount_value||0)}};
function filterCoupons(list,st,now){
  now=now||Date.now();st=Object.assign({},DEFAULTS,st);
  var words=norm(st.q).split(/\s+/).filter(Boolean),md=+st.disc||0;
  var out=(list||[]).filter(function(c){
    var s=status(c,now);
    if(s==='expired'&&!st.showexp)return false;                 /* expired codes are hidden by default */
    if(words.length){var h=hay(c);for(var i=0;i<words.length;i++)if(h.indexOf(words[i])<0)return false}
    if(st.store&&c.store!==st.store)return false;
    if(!countryOk(c.country,st.country))return false;
    if(st.dtype&&c.discount_type!==st.dtype)return false;
    if(st.dtype==='first_order'&&c.audience==='existing')return false;
    if(md&&!(c.discount_type==='percent'&&c.discount_value>=md))return false;
    if(st.aud==='new'&&c.audience!=='new')return false;
    if(st.aud==='all'&&c.audience==='new')return false;
    if(st.verified==='confirmed'&&verified(c)!=='confirmed')return false;
    return true});
  return out.sort(SORTS[st.sort]||SORTS['new'])}
function activeFilters(st){st=Object.assign({},DEFAULTS,st);var a=[];['q','store','country','dtype','disc','aud','verified','showexp'].forEach(function(k){if(st[k])a.push(k)});return a}
function distinct(list,f){var seen={},l=[];(list||[]).forEach(function(c){(Array.isArray(c[f])?c[f]:[c[f]]).forEach(function(v){if(v&&!seen[v]){seen[v]=1;l.push(v)}})});return l.sort()}
var api={filterCoupons:filterCoupons,activeFilters:activeFilters,status:status,verified:verified,countryOk:countryOk,norm:norm,DTYPES:DTYPES,DEFAULTS:DEFAULTS,SORTS:Object.keys(SORTS),distinct:distinct};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.YDCoupons=api;

/* ---- page code (only when the section exists) ---- */
if(typeof document==='undefined'||!document.getElementById('cp'))return;
var $=function(i){return document.getElementById(i)};
var lang=document.documentElement.lang==='en'?'en':'ar';
function T(){return (window.I18N[lang]||{}).cp||{}}
var DATA=null,shown=24,PAGE=24;
function el(tag,cls,txt){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
function flag(cc){try{return String.fromCodePoint.apply(null,String(cc).toUpperCase().split('').map(function(c){return 127397+c.charCodeAt(0)}))}catch(e){return ''}}
function opts(sel,list){var s=$(sel),v=s.value;s.textContent='';list.forEach(function(o){var op=el('option',null,o[1]);op.value=o[0];s.appendChild(op)});if(v&&list.some(function(o){return o[0]===v}))s.value=v}
function dtypeLabel(t){var d=T().dt||{};return d[t]||t}
function buildFilters(){
  var t=T(),cs=DATA?DATA.coupons:[];
  opts('cp-store',[['',t.store||'']].concat(distinct(cs,'store').map(function(v){return [v,v]})));
  opts('cp-country',[['',t.allc||''],['SA','🇸🇦 '+(t.sa||'Saudi Arabia')],['EG','🇪🇬 '+(t.eg||'Egypt')]]);
  opts('cp-dtype',[['',t.dtype||'']].concat(DTYPES.map(function(v){return [v,dtypeLabel(v)]})));
  opts('cp-disc',[['',t.disc||''],['10','10%+'],['20','20%+'],['30','30%+'],['50','50%+']]);
  opts('cp-aud',[['',t.aud||''],['new',t.newc||''],['all',t.allc2||'']]);
  opts('cp-verified',[['',t.ver||''],['confirmed',t.verc||'']]);
  opts('cp-sort',[['new',(T().sort||{}).new||''],['end',(T().sort||{}).end||''],['disc',(T().sort||{}).disc||'']]);
  $('cp-showexp-label').textContent=t.showexp||'';$('cp-q').placeholder=t.q||'';
  $('cp-reset').textContent=t.reset||'';$('cpsrc').textContent=t.sources||'';
  $('cp-h').textContent=t.h||'Coupons';$('cp-sub').textContent=t.sub||''}
function state(){return {q:$('cp-q').value.trim(),store:$('cp-store').value,country:$('cp-country').value,dtype:$('cp-dtype').value,disc:$('cp-disc').value,aud:$('cp-aud').value,verified:$('cp-verified').value,sort:$('cp-sort').value,showexp:$('cp-showexp').checked?'1':''}}
function money(v,c){try{return new Intl.NumberFormat(lang,{style:'currency',currency:c||'SAR',maximumFractionDigits:2}).format(v)}catch(e){return v+' '+c}}
function rel(t){var d=(t-Date.now())/1000;try{var f=new Intl.RelativeTimeFormat(lang,{numeric:'auto'});var u=[['day',86400],['hour',3600],['minute',60]];for(var i=0;i<u.length;i++){if(Math.abs(d)>=u[i][1])return f.format(Math.round(d/u[i][1]),u[i][0])}return f.format(0,'minute')}catch(e){return ''}}
function discText(c){
  if(c.discount_type==='percent'&&c.discount_value!=null)return c.discount_value+'%';
  if(c.discount_type==='fixed'&&c.discount_value!=null)return money(c.discount_value,c.currency);
  return dtypeLabel(c.discount_type)}
function card(c){
  var t=T(),a=el('article','card cpcard');
  var h=el('div','cp-head');h.appendChild(el('strong',null,c.store));
  var v=verified(c);h.appendChild(el('span','cp-ver '+(v==='confirmed'?'ok':'no'),v==='confirmed'?t.verc:t.unver));
  a.appendChild(h);
  if(c.title)a.appendChild(el('p','cp-title',c.title));
  var cb=el('div','cp-code');
  var code=el('code',null,c.code);cb.appendChild(code);
  var cp=el('button','cp-copy',t.copy||'Copy');cp.type='button';
  cp.onclick=function(){var done=function(){cp.textContent=t.copied||'Copied';setTimeout(function(){cp.textContent=t.copy||'Copy'},1500)};
    if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(c.code).then(done,done);
    else{var x=el('textarea');x.value=c.code;document.body.appendChild(x);x.select();try{document.execCommand('copy')}catch(e){}x.remove();done()}};
  cb.appendChild(cp);a.appendChild(cb);
  var m=el('div','meta');
  m.appendChild(el('span','cp-disc',discText(c)));
  (c.country||[]).forEach(function(cc){m.appendChild(el('span','geo-tag',cc==='GLOBAL'?'🌐':flag(cc)))});
  if(c.category)m.appendChild(el('span',null,(T().cats||{})[c.category]||c.category));
  a.appendChild(m);
  var m2=el('div','meta');
  var e=c.ends?ts(c.ends):null;
  m2.appendChild(el('span',null,(t.ends||'Ends')+': '+(e?rel(e):t.noend||'n/a')));
  if(c.min_spend!=null)m2.appendChild(el('span',null,(t.min||'Min')+': '+money(c.min_spend,c.currency)));
  m2.appendChild(el('span',null,c.audience==='new'?t.newc:t.allc2));a.appendChild(m2);
  if(c.terms)a.appendChild(el('p','cp-terms',c.terms));
  var m3=el('div','meta');
  m3.appendChild(el('span',null,(t.lastv||'Last checked')+': '+(c.last_verified?rel(ts(c.last_verified)):t.never||'-')));
  a.appendChild(m3);
  if(c.source_url){var l=el('a','btn cp-use',t.use||'Use');l.href=c.source_url;l.rel='noopener nofollow';l.target='_blank';a.appendChild(l)}
  return a}
function render(){
  if(!DATA)return;var st=state(),l=filterCoupons(DATA.coupons,st),g=$('cp-grid');g.textContent='';
  var f=document.createDocumentFragment();l.slice(0,shown).forEach(function(c){f.appendChild(card(c))});g.appendChild(f);
  var t=T();$('cp-count').textContent=l.length+' '+(t.count||'');
  var em=$('cp-empty');em.hidden=l.length>0;
  if(!l.length)$('cp-emptymsg').textContent=activeFilters(st).length?(t.emptyf||''):(t.empty||'');
  var act=activeFilters(st);$('cp-reset').hidden=!act.length;
  $('cp-more-wrap').hidden=l.length<=shown}
function renderSources(){
  var t=T(),ul=$('cp-sources');ul.textContent='';
  (DATA.sources||[]).forEach(function(s){
    var li=el('li',null,s.store+' ('+s.country+') - '+(s.status==='ok'?(t.srcok||'available'):(t.srcno||'no lawful free source'))+(s.http?' ['+s.http+']':''));
    ul.appendChild(li)})}
function resetAll(){$('cp-q').value='';['cp-store','cp-country','cp-dtype','cp-disc','cp-aud','cp-verified'].forEach(function(k){$(k).value=''});$('cp-showexp').checked=false;shown=PAGE;render()}
function initCp(){
  ['cp-store','cp-country','cp-dtype','cp-disc','cp-aud','cp-verified','cp-sort'].forEach(function(i){$(i).addEventListener('change',function(){shown=PAGE;render()})});
  $('cp-showexp').addEventListener('change',function(){shown=PAGE;render()});
  var tm=null;$('cp-q').addEventListener('input',function(){clearTimeout(tm);tm=setTimeout(function(){shown=PAGE;render()},120)});
  $('cp-reset').onclick=resetAll;$('cp-more').onclick=function(){shown+=PAGE;render()};
  fetch('data/coupons.json',{cache:'no-cache'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json()}).then(function(j){DATA=j;$('cp-loading').hidden=true;buildFilters();renderSources();render()})
   .catch(function(){$('cp-loading').hidden=true;$('cp-error').hidden=false;$('cp-error').textContent=T().err||'Could not load coupons.'})}
document.addEventListener('yd-lang',function(){lang=document.documentElement.lang==='en'?'en':'ar';if(DATA){buildFilters();renderSources();render()}});
initCp();
})(this);
