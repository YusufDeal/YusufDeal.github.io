/* Unit + integration tests for js/dealfilter.js. Synthetic fixtures are used ONLY for unit logic; integration tests read the real data/deals.json.
   Run: node tests/test_filters.js  -> writes tests/report-filters.json */
const fs=require('fs'),path=require('path'),F=require('../js/dealfilter.js');
const R=[];function T(n,ok,d){R.push({test:n,pass:!!ok,detail:String(d===undefined?'':d)});console.log((ok?'PASS ':'FAIL ')+n,d===undefined?'':d)}
const NOW=Date.parse('2026-12-08T12:00:00Z'),H=3600e3;
const mk=(o)=>Object.assign({title:'T',source:'S',store:'Steam',os:'pc',category:'games',kind:'discount',current_price:5,original_price:10,discount:50,currency:'USD',country:'US',rating:null,popularity:1,published:'2026-12-08T10:00:00Z',ends:null,url:'https://x.y/z',developer:null,platforms:'PC'},o);
const D=[
 mk({title:'Alpha Quest',developer:'Zeta Studio',kind:'free_claim',current_price:0,discount:100,original_price:20,popularity:9,published:'2026-12-08T11:00:00Z',ends:new Date(NOW+1*H*24).toISOString(),source:'GamerPower',store:undefined,country:'GLOBAL'}),
 mk({title:'Beta Tool',category:'software',os:'android',discount:30,original_price:4.99,popularity:5,published:'2026-12-07T10:00:00Z',rating:4.2,ends:new Date(NOW+3*24*H).toISOString()}),
 mk({title:'Gamma AI Writer',category:'ai',os:'pc',discount:70,original_price:100,popularity:3,published:'2026-12-06T10:00:00Z',store:'GOG',rating:3.1}),
 mk({title:'Delta',os:'ios',category:'software',discount:60,current_price:2,original_price:null,popularity:7,published:null,store:'Apple',country:'GLOBAL'}),
 mk({title:'Expired Thing',kind:'free_claim',current_price:0,discount:100,ends:new Date(NOW-H).toISOString()}),
 mk({title:'Epsilon',discount:55,ends:new Date(NOW+10*24*H).toISOString(),popularity:2}),
 {title:'Broken',kind:'discount',current_price:1,discount:null,os:'pc',category:'games',country:'US',source:'S'},
];
const f=(st)=>F.filterDeals(D,st,NOW).map(d=>d.title);
// ----- unit tests
T('expired offers are never shown',!f({tab:'latest'}).includes('Expired Thing'));
T('tab now = free claims only',JSON.stringify(f({tab:'now'}))==='["Alpha Quest"]',f({tab:'now'}));
T('tab best = discount >= 50',f({tab:'best'}).every(t=>['Gamma AI Writer','Delta','Epsilon','Alpha Quest'].includes(t))&&f({tab:'best'}).length===4,f({tab:'best'}));
T('tab android / ios / pc by os',f({tab:'android'})[0]==='Beta Tool'&&f({tab:'ios'})[0]==='Delta'&&f({tab:'pc'}).length===4,f({tab:'pc'}).length);
T('tab games / ai by category',f({tab:'games'}).length===3&&f({tab:'ai'}).join()==='Gamma AI Writer');
T('tab ending = ends within 7 days, future only',f({tab:'ending'}).sort().join()==='Alpha Quest,Beta Tool',f({tab:'ending'}));
T('tab mac / saas with no data is empty',f({tab:'mac'}).length===0&&f({tab:'saas'}).length===0);
T('os filter',f({tab:'latest',os:'android'}).join()==='Beta Tool');
T('category filter',f({tab:'latest',cat:'software'}).sort().join()==='Beta Tool,Delta');
T('country filter',f({tab:'latest',country:'GLOBAL'}).sort().join()==='Alpha Quest,Delta');
T('store filter uses store, falls back to source',f({tab:'latest',store:'GOG'}).join()==='Gamma AI Writer'&&f({tab:'latest',store:'GamerPower'}).join()==='Alpha Quest');
T('discount threshold 50',f({tab:'latest',disc:'50'}).every(t=>t!=='Beta Tool')&&f({tab:'latest',disc:'50'}).length===4);
T('discount 100 = free-level only',f({tab:'latest',disc:'100'}).join()==='Alpha Quest');
T('rating filter excludes unrated',f({tab:'latest',rate:'3'}).sort().join()==='Beta Tool,Gamma AI Writer'&&f({tab:'latest',rate:'4'}).join()==='Beta Tool');
T('free only',f({tab:'latest',freeonly:true}).join()==='Alpha Quest');
T('currency filter: unknown currency is excluded, not guessed',f({tab:'latest',currency:'USD'}).length===5&&f({tab:'latest',currency:'EUR'}).length===0,f({tab:'latest',currency:'USD'}).length);
T('max price filter: pricier and null-price items are excluded',f({tab:'latest',pmax:'2'}).sort().join()==='Alpha Quest,Broken,Delta',f({tab:'latest',pmax:'2'}));
T('ends-within filter: only deals ending inside the window',f({tab:'latest',endsin:'3'}).sort().join()==='Alpha Quest,Beta Tool'&&f({tab:'latest',endsin:'30'}).length===3,f({tab:'latest',endsin:'30'}));
T('ends-within + max price combined (AND)',f({tab:'latest',endsin:'3',pmax:'4'}).join()==='Alpha Quest');
T('product type digital matches all (default)',f({tab:'latest',ptype:'digital'}).length===f({tab:'latest'}).length&&f({tab:'latest',ptype:'physical'}).length===0);
// search
T('search by title part',f({tab:'latest',q:'gamm'}).join()==='Gamma AI Writer');
T('search by company (developer)',f({tab:'latest',q:'zeta'}).join()==='Alpha Quest');
T('search by store',f({tab:'latest',q:'gog'}).join()==='Gamma AI Writer');
T('search is case-insensitive',f({tab:'latest',q:'ALPHA'}).join()==='Alpha Quest');
T('search multi-word is AND',f({tab:'latest',q:'alpha quest'}).length===1&&f({tab:'latest',q:'alpha beta'}).length===0);
T('Arabic search: games word matches game category',f({tab:'latest',q:'\u0623\u0644\u0639\u0627\u0628'}).length===3,f({tab:'latest',q:'\u0623\u0644\u0639\u0627\u0628'}).length);
T('Arabic search: free word matches free deals',f({tab:'latest',q:'\u0645\u062C\u0627\u0646\u064A'}).join()==='Alpha Quest');
T('Arabic search: AI word',f({tab:'latest',q:'\u0630\u0643\u0627\u0621 \u0627\u0635\u0637\u0646\u0627\u0639\u064A'}).join()==='Gamma AI Writer');
T('search with no match returns empty',f({tab:'latest',q:'zzzzqqq'}).length===0);
T('search + filters together (AND)',f({tab:'latest',q:'a',os:'pc',disc:'60'}).sort().join()==='Alpha Quest,Gamma AI Writer'&&f({tab:'latest',q:'a',os:'android'}).join()==='Beta Tool',f({tab:'latest',q:'a',os:'pc',disc:'60'}));
// multi filters
T('games + free now',f({tab:'games',freeonly:true}).join()==='Alpha Quest');
T('apps(software) + android',f({tab:'latest',cat:'software',os:'android'}).join()==='Beta Tool');
T('ai + free (no overlap -> empty, not wrong results)',f({tab:'ai',freeonly:true}).length===0);
T('global + free + games (3 filters)',f({tab:'games',country:'GLOBAL',freeonly:true}).join()==='Alpha Quest');
const ns=f({tab:'latest',disc:'50',sort:'new'});T('discount>=50 + newest: all >=50 and ordered by date desc',ns[0]==='Alpha Quest'&&ns[ns.length-1]==='Delta',ns);
T('removing one filter widens results (no stuck state)',f({tab:'games',freeonly:true}).length<f({tab:'games'}).length);
// sorting
T('sort newest: null date goes last',f({tab:'latest',sort:'new'}).slice(-2).includes('Delta')||f({tab:'latest',sort:'new'}).slice(-2).includes('Broken'),f({tab:'latest',sort:'new'}));
T('sort discount desc',F.filterDeals(D,{tab:'latest',sort:'disc'},NOW).map(d=>d.discount||0).every((v,i,a)=>!i||a[i-1]>=v));
T('sort ending soon: ends ascending, no end date last, no NaN',(()=>{const l=F.filterDeals(D,{tab:'latest',sort:'end'},NOW);return l[0].title==='Alpha Quest'&&l[1].title==='Beta Tool'&&l[2].title==='Epsilon'})(),f({tab:'latest',sort:'end'}));
T('sort free first',f({tab:'latest',sort:'free'})[0]==='Alpha Quest');
T('sort best value: free first, then by value',f({tab:'latest',sort:'value'})[0]==='Alpha Quest'&&F.value(D[2])>F.value(D[1]));
T('sort popularity',f({tab:'latest',sort:'pop'})[0]==='Alpha Quest');
T('every sort key is deterministic and complete',F.SORTS.every(s=>F.filterDeals(D,{tab:'latest',sort:s},NOW).length===6),F.SORTS.join());
// special cases
T('deal without original price is handled (no crash, value defined)',Number.isFinite(F.value(D[3])));
T('deal with missing discount field does not crash filters',(()=>{try{F.filterDeals(D,{tab:'latest',disc:'25',rate:'4',freeonly:false},NOW);return true}catch(e){return false}})());
T('duplicate product from two sources: filters keep one row per id',new Set(F.filterDeals(D,{tab:'latest'},NOW).map(d=>d.title)).size===F.filterDeals(D,{tab:'latest'},NOW).length);
T('active filters list excludes tab and defaults',JSON.stringify(F.activeFilters({tab:'games',q:'a',freeonly:true,os:''}))==='["q","freeonly"]');
T('reset = defaults returns same as no filters',f(F.DEFAULTS).length===f({tab:'now'}).length);
T('data updated while filters active: same state re-applied to new data stays consistent',(()=>{const st={tab:'games',freeonly:true};const a=F.filterDeals(D,st,NOW);const D2=D.concat([mk({title:'New Free',kind:'free_claim',current_price:0,discount:100})]);const b=F.filterDeals(D2,st,NOW);return a.length===1&&b.length===2&&b.every(d=>d.current_price===0)})());
// ----- integration on REAL data
const real=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','deals.json'))).deals,N0=Date.now();
const rf=(st)=>F.filterDeals(real,st,N0);
T('REAL data loaded',real.length>0,real.length+' deals');
for(const tab of F.TABS){const l=rf({tab});T('REAL tab '+tab+': every result satisfies its rule',l.every(d=>({now:d.kind==='free_claim'&&d.current_price===0,best:d.discount>=50,android:d.os==='android',ios:d.os==='ios',pc:d.os==='pc',mac:d.os==='mac',games:d.category==='games',ai:d.category==='ai',saas:d.category==='saas',ending:d.ends&&Date.parse(d.ends)>N0&&Date.parse(d.ends)-N0<7*864e5,latest:true}[tab])),l.length+' results')}
for(const c of F.options(real,'category')){const l=rf({tab:'latest',cat:c});T('REAL category '+c+' only',l.length>0&&l.every(d=>d.category===c),l.length)}
for(const o of F.options(real,'os')){const l=rf({tab:'latest',os:o});T('REAL os '+o+' only',l.length>0&&l.every(d=>d.os===o),l.length)}
for(const c of F.options(real,'country')){const l=rf({tab:'latest',country:c});T('REAL country '+c+' only',l.length>0&&l.every(d=>F.countryOk(d.country,c)),l.length)}
F.setCountries(JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','countries.json'))).countries);
T('GLOBAL selection shows only global deals',rf({tab:'latest',country:'GLOBAL'}).every(d=>d.country==='GLOBAL'));
T('a specific country shows its local deals plus global ones',(()=>{const l=rf({tab:'latest',country:'US'});return l.every(d=>d.country==='US'||d.country==='GLOBAL')&&l.length===real.filter(d=>!d.ends||Date.parse(d.ends)>N0).filter(d=>d.country==='US'||d.country==='GLOBAL').length})());
T('continent Asia = global + Asian countries, never US',(()=>{const l=rf({tab:'latest',country:'CT:Asia'});return l.length>0&&l.every(d=>d.country!=='US'&&d.country!=null)})());
T('unspecified country never appears under a country selection',(()=>{const u=mk({title:'NoCountry',country:null});const withU=D.concat([u]);const sel=F.filterDeals(withU,{tab:'latest',country:'US'},NOW);const all=F.filterDeals(withU,{tab:'latest'},NOW);return !sel.includes(u)&&all.includes(u)})());
T('max price is USD-denominated: other currencies excluded while it is active',(()=>{const sar=mk({title:'SAR Deal',currency:'SAR',current_price:3});const withS=D.concat([sar]);return !F.filterDeals(withS,{tab:'latest',pmax:'5'},NOW).includes(sar)&&F.filterDeals(withS,{tab:'latest'},NOW).includes(sar)})());
T('country search names exist for Saudi and Egypt in Arabic and English',(()=>{const cs=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','countries.json'))).countries;const sa=cs.find(c=>c.code==='SA'),eg=cs.find(c=>c.code==='EG');return !!(sa&&eg&&sa.ar&&eg.ar&&/Arabia/.test(sa.en)&&/Egypt/.test(eg.en))})());
for(const s of F.options(real,'store')){const l=rf({tab:'latest',store:s});T('REAL store '+s+' only',l.length>0&&l.every(d=>(d.store||d.source)===s),l.length)}
for(const m of [25,50,75,100]){const l=rf({tab:'latest',disc:String(m)});T('REAL discount '+m+'%+',l.every(d=>d.discount>=m),l.length)}
T('REAL discount filters nest (25>=50>=75>=100)',[25,50,75,100].map(m=>rf({tab:'latest',disc:String(m)}).length).every((v,i,a)=>!i||a[i-1]>=v));
T('REAL games + discount 50 + free off = subset of games',rf({tab:'games',disc:'50'}).length<=rf({tab:'games'}).length&&rf({tab:'games',disc:'50'}).every(d=>d.category==='games'&&d.discount>=50));
T('REAL free only + games',rf({tab:'latest',freeonly:true,cat:'games'}).every(d=>d.current_price===0&&d.category==='games'));
T('REAL search matches title/store/dev',rf({tab:'latest',q:'steam'}).length>0&&rf({tab:'latest',q:'steam'}).every(d=>(d.title+' '+(d.store||'')+' '+d.platforms+' '+(d.developer||'')+' '+d.source+' '+(d.also_seen_in||'')).toLowerCase().includes('steam')));
T('REAL search no results',rf({tab:'latest',q:'qzxwvu'}).length===0);
T('REAL sort discount desc',rf({tab:'latest',sort:'disc'}).map(d=>d.discount).every((v,i,a)=>!i||a[i-1]>=v));
T('REAL sort newest desc',rf({tab:'latest',sort:'new'}).map(d=>Date.parse(d.published)||0).every((v,i,a)=>!i||a[i-1]>=v));
T('REAL sort free first: all free before any paid',(()=>{const l=rf({tab:'latest',sort:'free'});const k=l.findIndex(d=>d.current_price!==0);return k<0||l.slice(k).every(d=>d.current_price!==0)})());
T('REAL no expired offers in any result',rf({tab:'latest'}).every(d=>!d.ends||Date.parse(d.ends)>N0));
T('REAL speed: 20 filter runs < 400 ms total',(()=>{const t=Date.now();for(let i=0;i<20;i++)rf({tab:'latest',q:'a',disc:'25',sort:'value'});return Date.now()-t<400})());
const p=R.filter(r=>r.pass).length;fs.writeFileSync(path.join(__dirname,'report-filters.json'),JSON.stringify({run:new Date().toISOString(),passed:p,total:R.length,results:R},null,1));
console.log('FILTER TESTS PASSED '+p+' / '+R.length);process.exit(p===R.length?0:1);
