/* YUSUF DEAL filter logic. Pure functions: no DOM, so the same code runs in the browser and in node tests. */
(function(root){
'use strict';
var DAY=864e5;
function ts(s){var t=Date.parse(s);return isNaN(t)?null:t}
/* Normalise for search: lower case, strip Arabic diacritics, unify alef/ya/ta-marbuta forms. */
function norm(s){return String(s==null?'':s).toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[\u0623\u0625\u0622]/g,'\u0627').replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647')}
/* Words people may type in Arabic or English for fields that have no Arabic text in the data. */
var ALIAS={games:'games game \u0644\u0639\u0628\u0647 \u0627\u0644\u0639\u0627\u0628',software:'software apps app \u0628\u0631\u0646\u0627\u0645\u062C \u0628\u0631\u0627\u0645\u062C \u062A\u0637\u0628\u064A\u0642 \u062A\u0637\u0628\u064A\u0642\u0627\u062A',
  ai:'ai \u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A',pc:'pc windows \u0643\u0645\u0628\u064A\u0648\u062A\u0631',android:'android \u0627\u0646\u062F\u0631\u0648\u064A\u062F \u0623\u0646\u062F\u0631\u0648\u064A\u062F',ios:'ios iphone \u0622\u064A\u0641\u0648\u0646 \u0627\u064A\u0641\u0648\u0646',mac:'mac macos \u0645\u0627\u0643',
  free:'free \u0645\u062C\u0627\u0646\u064A \u0645\u062C\u0627\u0646\u0627 \u0645\u062C\u0627\u0646\u0627\u064B',discount:'discount sale \u062E\u0635\u0645 \u062A\u062E\u0641\u064A\u0636'};
function hay(d){return norm([d.title,d.developer,d.store,d.source,d.platforms,d.also_seen_in,d.os,d.category,ALIAS[d.category],ALIAS[d.os],d.current_price===0?ALIAS.free:ALIAS.discount].join(' '))}
function endMs(d){return d.ends?ts(d.ends):null}
function isActive(d,now){var e=endMs(d);return !(e!==null&&e<=now)}   /* expired offers are never shown, even if the data file is old */
function isFree(d){return d.current_price===0}
function ptype(d){return d.product_type||'digital'}
var TABS={now:function(d){return d.kind==='free_claim'&&isFree(d)},best:function(d){return d.discount>=50},
  android:function(d){return d.os==='android'},ios:function(d){return d.os==='ios'},pc:function(d){return d.os==='pc'},mac:function(d){return d.os==='mac'},
  games:function(d){return d.category==='games'},ai:function(d){return d.category==='ai'},saas:function(d){return d.category==='saas'},
  ending:function(d,now){var e=endMs(d);return e!==null&&e>now&&e-now<7*DAY},latest:function(){return true}};
var TAB_SORT={now:'pop',best:'value',ending:'end',latest:'new'};
/* Deal value 0..25 (design from the sources report): free = 25, else 15*(discount/100) + 10*min(original/60,1). */
function value(d){if(isFree(d))return 25;return 15*(Math.min(d.discount||0,100)/100)+10*Math.min((d.original_price||0)/60,1)}
function cmpNum(a,b){return a-b}
var SORTS={pop:function(a,b){return (b.popularity||0)-(a.popularity||0)},
  'new':function(a,b){return (ts(b.published)||0)-(ts(a.published)||0)},
  disc:function(a,b){return (b.discount||0)-(a.discount||0)||value(b)-value(a)},
  end:function(a,b){var x=endMs(a),y=endMs(b);if(x===null&&y===null)return 0;if(x===null)return 1;if(y===null)return -1;return cmpNum(x,y)},
  free:function(a,b){return (isFree(b)?1:0)-(isFree(a)?1:0)||(b.discount||0)-(a.discount||0)},
  value:function(a,b){return value(b)-value(a)||(b.discount||0)-(a.discount||0)||(b.popularity||0)-(a.popularity||0)}};
var DEFAULTS={tab:'now',q:'',os:'',cat:'',country:'',store:'',ptype:'',disc:'',rate:'',pmax:'',endsin:'',currency:'',freeonly:false,sort:'pop'};
/* Country filtering. st.country is '' (all), 'GLOBAL', 'CT:<continent>' or an ISO 3166-1 alpha-2 code.
A GLOBAL deal is available in every country, so it matches a specific country or continent too, and stays
labelled global on its card. A deal with no country data (null) is 'unspecified': it only appears under
'all countries', never presented as available somewhere we have no evidence for. */
var GEO=null;
function setCountries(list){GEO={};(list||[]).forEach(function(c){if(c&&c.code)GEO[c.code]=c.continent||''})}
function countryOk(dc,sel){
  if(!sel)return true;
  if(sel==='GLOBAL')return dc==='GLOBAL';
  if(sel.indexOf('CT:')===0){var ct=sel.slice(3);return dc==='GLOBAL'||!!(dc&&GEO&&GEO[dc]===ct)}
  return dc===sel||dc==='GLOBAL'}

function filterDeals(deals,st,now){
  now=now||Date.now();st=Object.assign({},DEFAULTS,st);
  var tabf=TABS[st.tab]||TABS.latest,words=norm(st.q).split(/\s+/).filter(Boolean),md=+st.disc||0,mr=+st.rate||0;
  var out=deals.filter(function(d){
    if(!isActive(d,now))return false;
    if(!tabf(d,now))return false;
    if(words.length){var h=hay(d);for(var i=0;i<words.length;i++)if(h.indexOf(words[i])<0)return false}   /* every word must match (AND) */
    if(st.os&&d.os!==st.os)return false;
    if(st.cat&&d.category!==st.cat)return false;
    if(!countryOk(d.country,st.country))return false;
    if(st.store&&(d.store||d.source)!==st.store)return false;
    if(st.ptype&&ptype(d)!==st.ptype)return false;
    if(md&&!((d.discount||0)>=md))return false;
    if(mr&&!(d.rating&&d.rating>=mr))return false;
    if(st.currency&&d.currency!==st.currency)return false;
    if(st.pmax){if(d.current_price==null||d.current_price>+st.pmax)return false;if(d.currency&&d.currency!=='USD')return false}   /* unpublished prices are excluded, not guessed; the max-price amounts are USD, so other currencies are excluded rather than compared as if they were dollars */
    if(st.endsin){var ee=endMs(d);if(ee===null||ee-now>+st.endsin*DAY)return false}
    if(st.freeonly&&!isFree(d))return false;
    return true});
  var cmp=SORTS[st.sort]||SORTS.pop;return out.sort(cmp);
}
/* Filters that differ from their default (the tab is navigation, not a chip). */
function activeFilters(st){st=Object.assign({},DEFAULTS,st);var a=[];['q','os','cat','country','store','ptype','disc','rate','pmax','endsin','currency'].forEach(function(k){if(st[k])a.push(k)});if(st.freeonly)a.push('freeonly');return a}
function options(deals,field){var seen={},l=[];deals.forEach(function(d){var v=field==='store'?(d.store||d.source):field==='ptype'?ptype(d):d[field];if(v&&!seen[v]){seen[v]=1;l.push(v)}});return l.sort()}
var api={filterDeals:filterDeals,activeFilters:activeFilters,options:options,value:value,norm:norm,DEFAULTS:DEFAULTS,TAB_SORT:TAB_SORT,TABS:Object.keys(TABS),SORTS:Object.keys(SORTS),isActive:isActive,setCountries:setCountries,countryOk:countryOk};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.YDFilter=api;
})(this);
;(function(){if(typeof document==='undefined')return;var h=document.documentElement;h.setAttribute('data-ran',(h.getAttribute('data-ran')||'')+' dealfilter')})();
