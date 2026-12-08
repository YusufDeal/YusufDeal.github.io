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
json.dump(lookup(4.99), open(lp, 'w')); o = S.itunes(hp, lp, t0)
T('first sight of a paid app is not a deal', o == [])
o = S.itunes(hp, lp, t0 + dt.timedelta(days=1)); T('same price again is not a deal', o == [])
json.dump(lookup(0), open(lp, 'w')); o = S.itunes(hp, lp, t0 + dt.timedelta(days=2))
T('paid 4.99 -> 0 detected as free claim', len(o) == 1 and o[0]['kind'] == 'free_claim' and o[0]['original_price'] == 4.99 and o[0]['discount'] == 100, o and (o[0]['original_price'], o[0]['discount']))
T('deal carries official developer, rating and https link', o[0]['developer'] == 'Dev' and o[0]['rating'] == 4.5 and o[0]['url'].startswith('https://apps.apple.com') and '?uo=4' not in o[0]['url'])
json.dump(lookup(1.99), open(lp, 'w')); o = S.itunes(hp, lp, t0 + dt.timedelta(days=3)); T('4.99 -> 1.99 detected as discount 60%', len(o) == 1 and o[0]['discount'] == 60 and o[0]['kind'] == 'discount')
json.dump(lookup(9.99), open(lp, 'w')); o = S.itunes(hp, lp, t0 + dt.timedelta(days=4)); T('price rise is not a deal', o == [])
c = S.rss_candidates(); T('RSS adapter returns candidates only (status unverified)', all(x['status'].startswith('unverified') for x in c), len(c))
site = json.load(open(os.path.join(os.path.dirname(__file__), '..', 'data', 'deals.json')))['deals']
T('RSS candidates are not in the site data', not ({x['title'] for x in c} & {d['title'] for d in site}))
T('no synthetic fixture leaked into data/', not [d for d in site if d['title'] == 'Test App'] and 'ios:us:1' not in json.load(open(os.path.join(os.path.dirname(__file__), '..', 'data', 'price-history.json'))))
json.dump({'run': dt.datetime.now().isoformat(timespec='seconds'), 'passed': sum(r['pass'] for r in R), 'total': len(R), 'results': R}, open(os.path.join(os.path.dirname(__file__), 'report-engine.json'), 'w'), indent=1)
print('ENGINE PASSED %d / %d' % (sum(r['pass'] for r in R), len(R)))
