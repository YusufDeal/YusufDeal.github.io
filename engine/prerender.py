#!/usr/bin/env python3
"""Pre-render real deals and the brand list into index.html as plain HTML.
Why: if a browser blocks or breaks the page scripts, the page still shows real content. JS replaces this on load.
Only data from data/deals.json and data/brands.json is used. Nothing is invented."""
import json, re, html, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
E = lambda s: html.escape(str(s), quote=True)
ok = lambda u: isinstance(u, str) and u.startswith('https://')
def price(d):
    c = d.get('current_price'); cur = d.get('currency') or ''
    if c is None: return ''
    if c == 0: return 'Free / مجاني'
    return f'{c:g} {cur}'.strip()
def card(title, store, meta, url):
    t = E(title)
    a = f'<a href="{E(url)}" target="_blank" rel="noopener noreferrer">{t}</a>' if ok(url) else t
    return f'<article class="card sdeal"><h3>{a}</h3><p class="smeta">{E(store)}' + (f' · {E(meta)}' if meta else '') + '</p></article>'
deals = json.load(open(R/'data/deals.json'))['deals']
live = [d for d in deals if not d.get('expired') and d.get('title') and ok(d.get('url'))]
live.sort(key=lambda d: (d.get('kind') != 'free_claim', -(d.get('popularity') or 0)))
grid = '\n'.join(card(d['title'], d.get('store') or d.get('source') or '', price(d) + (f" · -{d['discount']}%" if d.get('discount') else ''), d['url']) for d in live[:24])
B = json.load(open(R/'data/brands.json'))
byb = {}
for d in B['deals']: byb.setdefault(d['brand'], []).append(d)
names = {b['id']: b['name'] for b in B['brands']}
bgrid = []
seen = set()
for d in sorted(B['deals'], key=lambda d: -(d.get('discount') or 0)):
    if d['brand'] in seen or not ok(d.get('url')): continue
    seen.add(d['brand'])
    bgrid.append(card(d['product'], names.get(d['brand'], d['brand']), price(d) if d.get('current_price') is not None else '', d['url']))
    if len(bgrid) >= 12: break
bl = []
for b in B['brands']:
    n = len(byb.get(b['id'], []))
    link = f'<a href="{E(b["official_url"])}" target="_blank" rel="noopener noreferrer">{E(b["name"])}</a>' if ok(b.get('official_url')) else E(b['name'])
    bl.append(f'<li>{link} · {n}</li>')
p = R/'index.html'; s = p.read_text(encoding='utf8')
def put(s, name, body):
    pat = re.compile(r'(<!--static:%s-->).*?(<!--/static:%s-->)' % (name, name), re.S)
    assert pat.search(s), name
    return pat.sub(lambda m: m.group(1) + '\n' + body + '\n' + m.group(2), s)
s = put(s, 'grid', grid); s = put(s, 'bdgrid', '\n'.join(bgrid)); s = put(s, 'bdbrands', '\n'.join(bl))
p.write_text(s, encoding='utf8'); print('prerendered', len(live[:24]), 'deals,', len(bgrid), 'brand deals,', len(bl), 'brands')
