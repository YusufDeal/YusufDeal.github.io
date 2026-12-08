/* YUSUF DEAL: Official Brand Deals. Own data file (data/brands.json) and own fetch, so a failure here never affects the main deals.
   Pure filter logic is exposed as YDBrands (also used by node tests). The page code only runs when the section exists. */
(function(root){
'use strict';
var DAY=864e5;
var TECH={Smartphones:1,Laptops:1,Desktops:1,Tablets:1,'Smart Watches':1,Accessories:1,Software:1,'Operating Systems':1,'Cloud Services':1,'AI Tools':1};
var REGIONS=['Saudi Arabia','Egypt','United States','United Kingdom','United Arab Emirates','Global','Other'];
var MAIN_REGIONS={'Saudi Arabia':1,Egypt:1,'United States':1,'United Kingdom':1,'United Arab Emirates':1,Global:1};
var AUDIENCES=['Everyone','Students','Teachers','Developers','Businesses','Startups','New Customers','Existing Customers'];
var DISCS=[10,20,30,40,50,70];
var DEFAULTS={tab:'all',q:'',brand:'',ptype:'',dtype:'',disc:'',region:'',aud:'',status:'active',sort:'new'};
function ts(s){var t=Date.parse(s);return isNaN(t)?null:t}
function norm(s){return String(s==null?'':s).toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[\u0623\u0625\u0622]/g,'\u0627').replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647')}
/* Status is derived from documented dates only. Upcoming needs a documented start date. */
function status(d,now){var e=d.ends?ts(d.ends):null,s=d.starts?ts(d.starts):null;
  if(e!==null&&e<=now)return 'expired';if(s!==null&&s>now)return 'upcoming';if(e!==null&&e-now<7*DAY)return 'ending';return 'active'}
function isTech(d){return !!TECH[d.product_type]}
function regionMatch(d,r){var rs=d.regions||[];
  if(r==='Other')return rs.some(function(x){return !MAIN_REGIONS[x]});
  if(r==='Global')return rs.indexOf('Global')>=0;
  return rs.indexOf(r)>=0||rs.indexOf('Global')>=0}   /* a global offer is available in every country */
function hay(d){return norm([d.brand_name,d.product,d.product_type,d.deal_type,d.claim,(d.regions||[]).join(' '),(d.audience||[]).join(' '),d.source].join(' '))}
function brandCmp(a,b){var x=a.brand_name.toLowerCase(),y=b.brand_name.toLowerCase();if(x!==y)return x<y?-1:1;return a.product<b.product?-1:a.product>b.product?1:0}
var SORTS={
  'new':function(a,b){var x=ts(a.first_seen),y=ts(b.first_seen);if(x===null&&y===null)return brandCmp(a,b);if(x===null)return 1;if(y===null)return -1;return y-x||brandCmp(a,b)},
  disc:function(a,b){var x=a.discount==null?-1:a.discount,y=b.discount==null?-1:b.discount;return y-x||brandCmp(a,b)},
  end:function(a,b){var x=a.ends?ts(a.ends):null,y=b.ends?ts(b.ends):null;if(x===null&&y===null)return brandCmp(a,b);if(x===null)return 1;if(y===null)return -1;return x-y||brandCmp(a,b)},
  brand:brandCmp};
function filterDeals(deals,st,now){
  now=now||Date.now();st=Object.assign({},DEFAULTS,st);
  var words=norm(st.q).split(/\s+/).filter(Boolean),md=st.disc==='free'?-1:(+st.disc||0);
  var out=deals.filter(function(d){
    var s=status(d,now);
    if(st.status==='active'){if(s!=='active'&&s!=='ending')return false}
    else if(st.status&&st.status!=='all'&&s!==st.status)return false;
    if(st.tab==='tech'&&!isTech(d))return false;
    if(st.brand&&d.brand!==st.brand)return false;
    if(st.ptype&&d.product_type!==st.ptype)return false;
    if(st.dtype&&d.deal_type!==st.dtype)return false;
    if(md===-1){if(d.current_price!==0)return false}
    else if(md&&!(d.discount!=null&&d.discount>=md))return false;       /* a discount % is only ever shown/filtered when both prices were verified */
    if(st.region&&!regionMatch(d,st.region))return false;
    if(st.aud&&(d.audience||[]).indexOf(st.aud)<0)return false;
    if(words.length){var h=hay(d);for(var i=0;i<words.length;i++)if(h.indexOf(words[i])<0)return false}
    return true});
  return out.sort(SORTS[st.sort]||SORTS['new']);
}
function activeFilters(st){st=Object.assign({},DEFAULTS,st);var a=[];['q','brand','ptype','dtype','disc','region','aud'].forEach(function(k){if(st[k])a.push(k)});if(st.status!==DEFAULTS.status)a.push('status');return a}
function distinct(deals,f){var seen={},l=[];deals.forEach(function(d){var v=d[f];if(v&&!seen[v]){seen[v]=1;l.push(v)}});return l.sort()}
function dashboard(data,now){
  now=now||Date.now();var ds=data.deals||[],act=0,end=0,nw=0,gen=ts(data.generated),stale=[];
  ds.forEach(function(d){var s=status(d,now);if(s==='active'||s==='ending')act++;if(s==='ending')end++;
    var f=ts(d.first_seen);if(f!==null&&now-f<3*DAY&&(s==='active'||s==='ending'))nw++});
  (data.brands||[]).forEach(function(b){if(!b.has_source)return;var lv=ts(b.last_verified);if(lv===null||now-lv>(data.stale_after_hours||48)*36e5)stale.push(b.name)});
  (data.sources||[]).forEach(function(s){if(s.status!=='ok'){(s.feeds||[]).forEach(function(id){var b=(data.brands||[]).filter(function(x){return x.id===id})[0];if(b&&stale.indexOf(b.name)<0)stale.push(b.name)})}});
  var sm=data.summary||{};
  return {brands:sm.brands_tracked||(data.brands||[]).length,sourcesOk:sm.sources_ok,sourcesTotal:sm.sources_total,active:act,fresh:data.first_run?null:nw,ending:end,stale:stale,generated:gen,withSource:sm.brands_with_source}}
var api={filterDeals:filterDeals,activeFilters:activeFilters,status:status,isTech:isTech,dashboard:dashboard,distinct:distinct,regionMatch:regionMatch,norm:norm,DEFAULTS:DEFAULTS,REGIONS:REGIONS,AUDIENCES:AUDIENCES,DISCS:DISCS,SORTS:Object.keys(SORTS)};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return}
root.YDBrands=api;
if(typeof document==='undefined'||!document.getElementById('bd'))return;

/* ---------------------------------------------------------------- page code */
var $=function(i){return document.getElementById(i)};
var lang=document.documentElement.lang==='en'?'en':'ar';
var L={en:{h:'Official Brand Deals',sub:'Offers published by the brands themselves, read from their official pages and public APIs. Fields a source does not publish stay empty. Nothing is estimated.',
  tabs:{all:'All official deals',tech:'Technology Deals'},q:'Search brand or product',all:{brand:'All brands',ptype:'All product types',dtype:'All deal types',disc:'Any discount',region:'All regions',aud:'All audiences'},
  free:'Fully free',status:{active:'Active',ending:'Ending soon',upcoming:'Upcoming',expired:'Expired',all:'All statuses'},
  sort:{'new':'Newest first',disc:'Highest discount',end:'Ending soon',brand:'Brand A to Z'},reset:'Clear filters',more:'Show more',count:'official deals',
  loading:'Loading official deals...',err:'Could not load the official brand deals. The rest of the site is not affected. Try again later.',
  empty:'No official deals match these filters. Clear a filter to see more.',view:'View on the official site',src:'Source',verified:'Checked',regions:'Regions',audience:'Audience',
  ends:'Ends',starts:'Starts',noend:'No end date published',dash:{brands:'Brands tracked',sources:'Active sources',active:'Active deals',fresh:'New (3 days)',ending:'Ending soon',stale:'Brands not updated',last:'Last fetch'},
  na:'n/a',none:'None',brandsH:'Brands we track',nosrc:'No verified deal source yet',official:'Official page',offverified:'link verified',offunv:'link not verified',deals:'deals',
  tech:{Smartphones:'Smartphones',Laptops:'Laptops',Desktops:'Desktops',Tablets:'Tablets','Smart Watches':'Smart Watches',Accessories:'Accessories',Software:'Software','Operating Systems':'Operating Systems','Cloud Services':'Cloud Services','AI Tools':'AI Tools',Gaming:'Gaming',Subscriptions:'Subscriptions'}},
 ar:{h:'عروض الشركات الرسمية',sub:'عروض منشورة من الشركات نفسها، مقروءة من صفحاتها الرسمية وواجهاتها العامة. أي معلومة لا يعلنها المصدر تبقى فارغة، ولا شيء مقدَّر.',
  tabs:{all:'كل العروض الرسمية',tech:'عروض التكنولوجيا'},q:'ابحث بالشركة أو المنتج',all:{brand:'كل الشركات',ptype:'كل أنواع المنتجات',dtype:'كل أنواع العروض',disc:'أي خصم',region:'كل المناطق',aud:'كل الفئات'},
  free:'مجاني بالكامل',status:{active:'نشط',ending:'ينتهي قريبًا',upcoming:'قادم',expired:'منتهي',all:'كل الحالات'},
  sort:{'new':'الأحدث أولًا',disc:'أعلى خصم',end:'ينتهي قريبًا',brand:'الشركة أ-ي'},reset:'مسح الفلاتر',more:'عرض المزيد',count:'عرض رسمي',
  loading:'جارٍ تحميل العروض الرسمية…',err:'تعذر تحميل عروض الشركات الرسمية. باقي الموقع لا يتأثر. حاول لاحقًا.',
  empty:'لا توجد عروض رسمية مطابقة لهذه الفلاتر. امسح فلترًا لعرض المزيد.',view:'عرض في الموقع الرسمي',src:'المصدر',verified:'آخر فحص',regions:'المناطق',audience:'الفئة',
  ends:'ينتهي',starts:'يبدأ',noend:'لا يوجد تاريخ انتهاء معلن',dash:{brands:'شركات متابَعة',sources:'مصادر فعالة',active:'عروض نشطة',fresh:'جديدة (3 أيام)',ending:'تنتهي قريبًا',stale:'شركات غير محدّثة',last:'آخر جلب'},
  na:'غير متوفر',none:'لا يوجد',brandsH:'الشركات التي نتابعها',nosrc:'لا يوجد مصدر عروض موثّق بعد',official:'الصفحة الرسمية',offverified:'الرابط موثّق',offunv:'الرابط غير موثّق',deals:'عرض',
  tech:{Smartphones:'هواتف ذكية',Laptops:'لابتوبات',Desktops:'أجهزة مكتبية',Tablets:'أجهزة لوحية','Smart Watches':'ساعات ذكية',Accessories:'إكسسوارات',Software:'برمجيات','Operating Systems':'أنظمة تشغيل','Cloud Services':'خدمات سحابية','AI Tools':'أدوات ذكاء اصطناعي',Gaming:'ألعاب',Subscriptions:'اشتراكات'}}};
var T=L[lang],DATA=null,st=Object.assign({},DEFAULTS),shown=36,PAGE=36;
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function safeUrl(u){return typeof u==='string'&&/^https:\/\//i.test(u)?u:null}
function fmtP(v,c){if(v==null)return null;try{return new Intl.NumberFormat(lang==='ar'?'ar-EG':'en-US',{style:'currency',currency:c||'USD'}).format(v)}catch(e){return (c||'')+' '+v}}
function fmtD(s){var t=ts(s);if(t===null)return null;try{return new Date(t).toLocaleDateString(lang==='ar'?'ar-EG':'en-US',{year:'numeric',month:'short',day:'numeric'})}catch(e){return s.slice(0,10)}}
function fill(id,first,list,label){var s=$(id),v=s.value;s.textContent='';var o=el('option',null,first);o.value='';s.appendChild(o);
  list.forEach(function(x){var op=el('option',null,label?label(x):x);op.value=x;s.appendChild(op)});if(v&&list.indexOf(v)>=0)s.value=v}
function build(){
  $('bd-h').textContent=T.h;$('bd-sub').textContent=T.sub;$('bd-q').placeholder=T.q;$('bd-q').setAttribute('aria-label',T.q);
  var tabs=$('bd-tabs');tabs.textContent='';['all','tech'].forEach(function(k){var b=el('button',null,T.tabs[k]);b.type='button';b.dataset.tab=k;if(st.tab===k)b.setAttribute('aria-current','true');
    b.onclick=function(){st.tab=k;shown=PAGE;build();render()};tabs.appendChild(b)});
  var ds=DATA?DATA.deals:[];
  var brands=[];var seen={};ds.forEach(function(d){if(!seen[d.brand]){seen[d.brand]=1;brands.push(d.brand)}});
  var names={};ds.forEach(function(d){names[d.brand]=d.brand_name});brands.sort(function(a,b){return names[a]<names[b]?-1:1});
  fill('bd-brand',T.all.brand,brands,function(x){return names[x]});
  fill('bd-ptype',T.all.ptype,distinct(ds,'product_type'),function(x){return T.tech[x]||x});
  fill('bd-dtype',T.all.dtype,distinct(ds,'deal_type'));
  var dsel=$('bd-disc'),dv=dsel.value;dsel.textContent='';var o0=el('option',null,T.all.disc);o0.value='';dsel.appendChild(o0);
  DISCS.forEach(function(n){var o=el('option',null,n+'%+');o.value=String(n);dsel.appendChild(o)});var of=el('option',null,T.free);of.value='free';dsel.appendChild(of);dsel.value=dv;
  fill('bd-region',T.all.region,REGIONS);fill('bd-aud',T.all.aud,AUDIENCES);
  var ss=$('bd-status'),sv=ss.value||'active';ss.textContent='';['active','ending','upcoming','expired','all'].forEach(function(k){var o=el('option',null,T.status[k]);o.value=k;ss.appendChild(o)});ss.value=sv;
  var so=$('bd-sort'),ov=so.value||'new';so.textContent='';SORTS_LIST.forEach(function(k){var o=el('option',null,T.sort[k]);o.value=k;so.appendChild(o)});so.value=ov;
  $('bd-reset').textContent=T.reset;$('bd-more').textContent=T.more;$('bd-loading').textContent=T.loading;
  dash();dirs()}
var SORTS_LIST=['new','disc','end','brand'];
function dash(){if(!DATA)return;var d=dashboard(DATA,Date.now()),g=$('bd-dash');g.textContent='';
  function stat(k,v){var s=el('div','stat');s.appendChild(el('b',null,v));s.appendChild(el('span',null,T.dash[k]));g.appendChild(s)}
  stat('brands',String(d.brands));stat('sources',d.sourcesOk+'/'+d.sourcesTotal);stat('active',String(d.active));stat('fresh',d.fresh==null?T.na:String(d.fresh));stat('ending',String(d.ending));
  stat('stale',d.stale.length?String(d.stale.length):'0');stat('last',d.generated?fmtD(DATA.generated):T.na);
  var n=$('bd-stale');n.textContent='';if(d.stale.length){n.hidden=false;n.textContent=T.dash.stale+': '+d.stale.join(', ')}else n.hidden=true}
function dirs(){if(!DATA)return;var g=$('bd-brands');g.textContent='';
  DATA.brands.forEach(function(b){var c=el('li','bcard');var m=el('span','mono',b.name.replace(/[^A-Za-z0-9]/g,'').slice(0,2).toUpperCase()||b.name.slice(0,1));m.setAttribute('aria-hidden','true');c.appendChild(m);
    var t=el('div','bt');t.appendChild(el('b',null,b.name));
    t.appendChild(el('span',null,b.deal_count?b.deal_count+' '+T.deals:T.nosrc));
    var u=safeUrl(b.official_url);if(u){var a=el('a',null,T.official+' ('+(b.official_status==='verified'?T.offverified:T.offunv)+')');a.href=u;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label',b.name+': '+T.official+' (opens in a new tab)');t.appendChild(a)}
    c.appendChild(t);g.appendChild(c)})}
function card(d){
  var c=el('article','card bdeal'),b=el('div','body');
  var top=el('div','btop');var m=el('span','mono',d.brand_name.replace(/[^A-Za-z0-9]/g,'').slice(0,2).toUpperCase()||d.brand_name.slice(0,1));m.setAttribute('aria-hidden','true');top.appendChild(m);
  var bn=el('div','bname');bn.appendChild(el('b',null,d.brand_name));bn.appendChild(el('span',null,(T.tech[d.product_type]||d.product_type)+' · '+d.deal_type));top.appendChild(bn);b.appendChild(top);
  b.appendChild(el('h3',null,d.product));
  var s=status(d,Date.now());var pl=el('div','bbadges');pl.appendChild(el('span','badge st-'+s,T.status[s]));if(d.discount!=null)pl.appendChild(el('span','badge st-disc','-'+d.discount+'%'));b.appendChild(pl);
  var pr=el('div','price');if(d.current_price!=null){pr.appendChild(el('strong',null,d.current_price===0?T.free:fmtP(d.current_price,d.currency)));
    if(d.original_price!=null&&d.original_price>d.current_price){var o=el('s',null,fmtP(d.original_price,d.currency));pr.appendChild(o)}}else pr=null;if(pr)b.appendChild(pr);
  if(d.claim)b.appendChild(el('p','claim',d.claim));
  var meta=el('p','bmeta');var parts=[];
  if(d.starts&&fmtD(d.starts))parts.push(T.starts+': '+fmtD(d.starts));parts.push(d.ends&&fmtD(d.ends)?T.ends+': '+fmtD(d.ends):T.noend);
  parts.push(T.regions+': '+(d.regions||[]).join(', '));parts.push(T.audience+': '+(d.audience||[]).join(', '));parts.push(T.src+': '+d.source);if(fmtD(d.last_verified))parts.push(T.verified+': '+fmtD(d.last_verified));
  meta.textContent=parts.join(' · ');b.appendChild(meta);
  var u=safeUrl(d.url);if(u){var a=el('a','btn',T.view);a.href=u;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label',d.product+': '+T.view+' (opens in a new tab)');b.appendChild(a)}
  c.appendChild(b);return c}
function readState(){st.q=$('bd-q').value;st.brand=$('bd-brand').value;st.ptype=$('bd-ptype').value;st.dtype=$('bd-dtype').value;st.disc=$('bd-disc').value;st.region=$('bd-region').value;st.aud=$('bd-aud').value;st.status=$('bd-status').value;st.sort=$('bd-sort').value}
function render(){
  if(!DATA)return;var l=filterDeals(DATA.deals,st,Date.now()),g=$('bd-grid');g.textContent='';var f=document.createDocumentFragment();
  l.slice(0,shown).forEach(function(d){f.appendChild(card(d))});g.appendChild(f);
  $('bd-count').textContent=l.length+' '+T.count;$('bd-count').dataset.total=l.length;
  $('bd-empty').hidden=l.length>0;$('bd-emptymsg').textContent=T.empty;
  $('bd-more-wrap').hidden=shown>=l.length;
  var act=activeFilters(st).length;$('bd-reset').hidden=!act}
function hideLoad(){var x=$('bd-loading');if(x)x.hidden=true}
function init(){
  ['bd-q','bd-brand','bd-ptype','bd-dtype','bd-disc','bd-region','bd-aud','bd-status','bd-sort'].forEach(function(id){var e=$(id);e.addEventListener(id==='bd-q'?'input':'change',function(){readState();shown=PAGE;render()})});
  $('bd-reset').onclick=function(){st=Object.assign({},DEFAULTS,{tab:st.tab});['bd-q','bd-brand','bd-ptype','bd-dtype','bd-disc','bd-region','bd-aud'].forEach(function(id){$(id).value=''});$('bd-status').value='active';$('bd-sort').value='new';shown=PAGE;render()};
  $('bd-more').onclick=function(){shown+=PAGE;render()};
  new MutationObserver(function(){var l=document.documentElement.lang==='en'?'en':'ar';if(l!==lang){lang=l;T=L[l];build();render()}}).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  build();
  fetch('data/brands.json',{cache:'no-cache'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json()}).then(function(j){
    if(!j||!Array.isArray(j.deals)||!Array.isArray(j.brands))throw new Error('bad shape');DATA=j;build();render();hideLoad()})
   .catch(function(){hideLoad();$('bd-error').hidden=false;$('bd-error').textContent=T.err});
}
init();
})(this);
;(function(){if(typeof document==='undefined')return;var h=document.documentElement;h.setAttribute('data-ran',(h.getAttribute('data-ran')||'')+' brands')})();
