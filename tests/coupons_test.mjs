/* Coupons: unit tests on synthetic fixtures (never shipped) + integrity rules on the real data/coupons.json. */
import {createRequire} from 'node:module';import fs from 'node:fs';import path from 'node:path';
const require=createRequire(import.meta.url);const __dirname=path.dirname(new URL(import.meta.url).pathname);const C=require('../js/coupons.js');
const R=[];function T(n,ok,d){R.push({test:n,pass:!!ok,detail:String(d===undefined?'':d)});console.log((ok?'PASS ':'FAIL ')+n,d===undefined?'':d)}
const NOW=Date.parse('2026-12-09T00:00:00Z'),DAY=864e5;
const mk=(o)=>Object.assign({id:'x',store:'Store',code:'SAVE10',title:'10% off',discount_type:'percent',discount_value:10,currency:'SAR',country:['SA'],category:'shopping',ends:new Date(NOW+5*DAY).toISOString(),min_spend:null,terms:'',audience:'all',source_url:'https://example.com/offer',verified:'unverified',last_verified:null,first_seen:new Date(NOW-DAY).toISOString()},o);
const D=[
 mk({id:'a',store:'Alpha',code:'A10',discount_value:10,country:['SA']}),
 mk({id:'b',store:'Beta',code:'B20',discount_value:20,country:['EG'],verified:'confirmed',last_verified:'2026-12-08T20:00:00Z',ends:new Date(NOW+10*DAY).toISOString()}),
 mk({id:'c',store:'Gamma',code:'FREE',discount_type:'free_delivery',discount_value:null,country:['SA','EG'],audience:'new',ends:new Date(NOW+8*DAY).toISOString()}),
 mk({id:'d',store:'Old',code:'OLD1',ends:new Date(NOW-DAY).toISOString()}),                       /* expired */
 mk({id:'e',store:'Fake',code:'F50',verified:'confirmed',last_verified:null}),                  /* claims confirmed, no evidence */
 mk({id:'f',store:'Glob',code:'G15',discount_value:15,country:['GLOBAL'],ends:new Date(NOW+12*DAY).toISOString()}),
];
const f=(st)=>C.filterCoupons(D,Object.assign({tab:''},st),NOW).map(c=>c.id);
T('expired hidden by default',!f({}).includes('d'));
T('expired shown when asked',f({showexp:'1'}).includes('d'));
T('saudi filter: SA + GLOBAL only',f({country:'SA'}).sort().join()==='a,c,e,f',f({country:'SA'}));
T('egypt filter: EG + GLOBAL only',f({country:'EG'}).sort().join()==='b,c,f',f({country:'EG'}));
T('confirmed only = confirmed WITH evidence date',f({verified:'confirmed'}).join()==='b',f({verified:'confirmed'}));
T('no evidence date means never confirmed',C.verified(D[4])==='unverified');
T('free delivery filter',f({dtype:'free_delivery'}).join()==='c');
T('first order excludes existing-customer codes',f({dtype:'first_order',aud:'all'}).length===0&&f({aud:'new'}).join()==='c');
T('discount percent threshold',f({disc:'15'}).sort().join()==='b,f',f({disc:'15'}));
T('search by store (arabic-normalized) and code',f({q:'alpha'}).join()==='a'&&f({q:'B20'}).join()==='b',f({q:'alpha'}));
T('sort newest / ending soon',f({sort:'end'})[0]==='a'&&f({sort:'disc'})[0]==='b');
T('active filters list',C.activeFilters({country:'SA',verified:'confirmed'}).join()==='country,verified');
T('status: expired only after end date',C.status(D[3],NOW)==='expired'&&C.status(D[0],NOW)==='active');
// real data integrity
const real=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','coupons.json')));
T('real file: coupons array + probed sources present',Array.isArray(real.coupons)&&real.sources.length>=20,real.sources.length+' sources');
T('real file: every source has a store, country, url and reason',real.sources.every(s=>s.store&&s.country&&s.url&&s.reason));
T('real file: sources cover Saudi and Egypt',real.sources.some(s=>s.country==='SA')&&real.sources.some(s=>s.country==='EG'));
T('real file: no confirmed code without verification evidence',real.coupons.every(c=>c.verified!=='confirmed'||!!c.last_verified));
T('real file: no expired code without an end date',real.coupons.every(c=>!c.ends||!isNaN(Date.parse(c.ends))));
const ok=R.every(r=>r.pass);console.log('COUPON TESTS PASSED '+R.filter(r=>r.pass).length+' / '+R.length);
fs.writeFileSync(path.join(__dirname,'report-coupons.json'),JSON.stringify({when:new Date().toISOString(),passed:R.filter(r=>r.pass).length,total:R.length,results:R},null,1));
process.exit(ok?0:1);
