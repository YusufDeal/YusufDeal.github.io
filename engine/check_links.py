#!/usr/bin/env python3
"""Link validation. GETs each deal link (follows redirects), records final status in data/link-check.json.
Run before building the release. Needs network; politely sequential."""
import json, os, time, urllib.request, urllib.error
D = os.path.join(os.path.dirname(__file__), '..', 'data')
UA = 'Mozilla/5.0 (compatible; YusufDeal/0.1; link check)'
def check(url):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA})
        with urllib.request.urlopen(req, timeout=25) as r: return r.status, r.geturl()
    except urllib.error.HTTPError as e: return e.code, ('cf-challenge' if e.headers.get('cf-mitigated') else url)
    except Exception as e: return 0, str(e)[:80]
def main():
    deals = json.load(open(os.path.join(D, 'deals.json')))['deals']; res = {}
    for d in deals:
        s, final = check(d['url']); res[d['id']] = {'title': d['title'], 'url': d['url'], 'status': s, 'final': final, 'ok': 200 <= s < 400, 'class': 'ok' if 200 <= s < 400 else 'unverifiable' if (final == 'cf-challenge' or s in (403, 429)) else 'broken'}; time.sleep(0.3)
    json.dump({'checked': time.strftime('%Y-%m-%dT%H:%M:%S'), 'results': res}, open(os.path.join(D, 'link-check.json'), 'w'), indent=1)
    bad = [v for v in res.values() if v['class'] == 'broken']; from collections import Counter; print('checked', len(res), Counter(v['class'] for v in res.values()), 'broken', len(bad)); [print(' ', b['status'], b['title'], b['url']) for b in bad]
if __name__ == '__main__': main()
