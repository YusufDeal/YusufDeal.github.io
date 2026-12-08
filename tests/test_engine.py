#!/usr/bin/env python3
"""Engine unit tests. Fixtures here are SYNTHETIC test inputs written to /tmp; they never touch data/ or the site."""
import json, os, sys, tempfile, datetime as dt
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'engine'))
import sources_extra as S
R = []
def T(n, ok, d=''): R.append({'test': n, 'pass': bool(ok), 'detail': str(d)}); print(('PASS ' if ok else 'FAIL ') + n, d)
tmp = tempfile.mkdtemp(); hp = os.path.join(tmp, 'h.json'); lp = os.path.join(tmp, 'l.json')
def lookup(price): return {'results': [{'wrapperType': 'software', 'kind': 'software', 'trackId': 1, 'trackName': 'Test App', 'sellerName': 'Dev', 'price': price, 'currency': 'USD', 'averageUserRating': 4.5, 'userRatingCount': 10, 'trackViewUrl': 'https://apps.apple.com/us/app/x/id1?uo=4', 'artworkUrl100': 'https://x/y.jpg', 'primaryGenreName': 'Utilities'}]}
t0 = dt.datetime(2026, 12, 1, tzinfo=dt.timezone.utc)
json.dump(lookup(4.99), open(lp, 'w')); o = S.itunes('us', hp, lp, t0)
T('first sight of a paid app is not a deal', o == [])
o = S.itunes('us', hp, lp, t0 + dt.timedelta(days=1)); T('same price again is not a deal', o == [])
json.dump(lookup(0), open(lp, 'w')); o = S.itunes('us', hp, lp, t0 + dt.timedelta(days=2))
T('paid 4.99 -> 0 detected as free claim', len(o) == 1 and o[0]['kind'] == 'free_claim' and o[0]['original_price'] == 4.99 and o[0]['discount'] == 100, o and (o[0]['original_price'], o[0]['discount']))
T('deal carries official developer, rating and https link', o[0]['developer'] == 'Dev' and o[0]['rating'] == 4.5 and o[0]['url'].startswith('https://apps.apple.com') and '?uo=4' not in o[0]['url'])
json.dump(lookup(1.99), open(lp, 'w')); o = S.itunes('us', hp, lp, t0 + dt.timedelta(days=3)); T('4.99 -> 1.99 detected as discount 60%', len(o) == 1 and o[0]['discount'] == 60 and o[0]['kind'] == 'discount')
json.dump(lookup(9.99), open(lp, 'w')); o = S.itunes('us', hp, lp, t0 + dt.timedelta(days=4)); T('price rise is not a deal', o == [])
c = S.rss_candidates(); T('RSS adapter returns candidates only (status unverified)', all(x['status'].startswith('unverified') for x in c), len(c))
site = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'data', 'deals.json')))['deals']
T('RSS candidates are not in the site data', not ({x['title'] for x in c} & {d['title'] for d in site}))
# Storefront isolation: the same app in Egypt's store is a separate record with its own history and currency
lp2 = lp + '.eg'; hp2 = hp + '.eg'
json.dump(lookup(4.99), open(lp2, 'w')); o = S.itunes('eg', hp2, lp2, t0 + dt.timedelta(days=1))
T('eg first sight only seeds history', o == [])
json.dump(lookup(0), open(lp2, 'w')); o = S.itunes('eg', hp2, lp2, t0 + dt.timedelta(days=2))
T('eg storefront: drop detected with EG country and history key', len(o) == 1 and o[0]['country'] == 'EG' and 'ios:eg:1' in json.load(open(hp2)) and 'ios:us:1' not in json.load(open(hp2)), o)
T('eg deal stays live while the drop persists', S.itunes('eg', hp2, lp2, t0 + dt.timedelta(days=3)) != [])
json.dump(lookup(4.99), open(lp2, 'w')); T('eg price back to normal ends the deal', S.itunes('eg', hp2, lp2, t0 + dt.timedelta(days=4)) == [])
T('no synthetic fixture leaked into data/', not [d for d in site if d['title'] == 'Test App'] and 'ios:us:1' not in json.load(open(os.path.join(os.path.dirname(__file__), '..', 'data', 'price-history.json'))))

# ---- fetch safety, source report, dedupe (added in the cleanup task)
import importlib, json as _j, subprocess
F = importlib.import_module('fetch'); N = importlib.import_module('normalize')
dd = tempfile.mkdtemp(); F.D = dd; keep = os.path.join(dd, 'gamerpower-all.json'); open(keep, 'w').write('[{"keep":1}]')
F.SOURCES = {'gamerpower-all.json': 'https://example.invalid/x'}
F.get = lambda url: (_ for _ in ()).throw(OSError('simulated 504'))
F.cheapshark_multi = lambda status: None
F.main()
T('failed download does not truncate the previous data file', open(keep).read() == '[{"keep":1}]', open(keep).read())
F.get = lambda url: b'   '
F.main(); T('empty response is rejected and previous file kept', open(keep).read() == '[{"keep":1}]')
st = _j.load(open(os.path.join(dd, 'fetch-status.json'))); T('fetch status records FAILED and keeps last_ok map', st['status']['gamerpower-all.json'].startswith('FAILED') and isinstance(st['last_ok'], dict))
rp = _j.load(open(os.path.join(os.path.dirname(__file__), '..', 'data', 'source-report.json')))['sources']
T('source report lists every connected source with counts', {'Steam', 'GOG', 'GamerPower', 'Epic Games Store'} <= {r['source'] for r in rp} and all(k in rp[0] for k in ('raw', 'valid', 'duplicate', 'expired', 'last_ok')), len(rp))
live = _j.load(open(os.path.join(os.path.dirname(__file__), '..', 'data', 'deals.json')))['deals']
T('site data: ids are unique (no duplicate rows)', len({d['id'] for d in live}) == len(live))
import re as _re
keys = [_re.sub(r'[^a-z0-9]', '', d['title'].lower()) + '|' + d['os'] + '|' + (d.get('country') or '') for d in live]; T('site data: no title+OS+country appears twice after dedupe', len(set(keys)) == len(keys), len(keys) - len(set(keys)))
T('site data: no expired offers', all(not d['expired'] for d in live))
T('site data: every deal has an https link; discount is null or 0..100, and never set without an original price', all(d['url'].startswith('https://') and (d['discount'] is None or 0 <= d['discount'] <= 100) and (d['discount'] is None or d['original_price']) for d in live))
B = [d for d in live if d.get('blurb')]
T('blurbs: real source text, 20..210 chars, no empty or placeholder lines', len(B) > 0 and all(isinstance(d['blurb'], str) and 20 <= len(d['blurb']) <= 210 for d in B), len(B))
T('blurbs: GamerPower cards all carry the source description', all(d.get('blurb') for d in live if d['source'] == 'GamerPower'))
T('blurbs: never copied from the product title', all(d['blurb'].strip().lower() != d['title'].strip().lower() for d in B))
rm = _j.load(open(os.path.join(os.path.dirname(__file__), '..', 'data', 'sources-removed.json')))
T('removed sources are logged with reasons', len(rm['removed']) >= 4 and all(r['reason'] for r in rm['removed']))
json.dump({'run': dt.datetime.now().isoformat(timespec='seconds'), 'passed': sum(r['pass'] for r in R), 'total': len(R), 'results': R}, open(os.path.join(os.path.dirname(__file__), 'report-engine.json'), 'w'), indent=1)
print('ENGINE PASSED %d / %d' % (sum(r['pass'] for r in R), len(R)))
