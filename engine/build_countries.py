#!/usr/bin/env python3
"""Build data/countries.json: every ISO 3166-1 country with English + Arabic names and its continent.
Source: mledoze/countries (world-countries, Open Data Commons ODbL) - an open dataset, no key.
The six filter continents follow the UN region/subregion grouping; Central America and the Caribbean
count as North America, Antarctica stays its own group (no filter chip, listed for completeness)."""
import json, os, urllib.request
D = os.path.join(os.path.dirname(__file__), '..', 'data')
SRC = 'https://raw.githubusercontent.com/mledoze/countries/master/countries.json'
UA = 'YusufDeal/0.4 (+https://YusufDeal.github.io; open-source deals aggregator)'
def continent(region, sub):
    if region == 'Americas': return 'South America' if sub == 'South America' else 'North America'
    if region in ('Africa', 'Asia', 'Europe', 'Oceania'): return region
    return 'Antarctica'
def main():
    req = urllib.request.Request(SRC, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=30) as r: world = json.loads(r.read())
    out = []
    for c in world:
        code = c.get('cca2'); en = (c.get('name') or {}).get('common')
        ar = ((c.get('translations') or {}).get('ara') or {}).get('common') or en
        if not code or not en: continue
        out.append(dict(code=code, en=en, ar=ar, continent=continent(c.get('region'), c.get('subregion') or '')))
    out.sort(key=lambda x: x['en'])
    json.dump(dict(_source=SRC, _license='ODbL (mledoze/countries)', count=len(out), countries=out),
              open(os.path.join(D, 'countries.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('countries:', len(out), '| continents:', sorted({c['continent'] for c in out}))
if __name__ == '__main__': main()
