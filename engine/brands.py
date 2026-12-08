#!/usr/bin/env python3
"""Official Brand Deals engine (separate from the games/apps engine, so a failure here never touches the main deals).

Writes data/brands.json. Rules:
- only official brand pages or official public APIs; one polite request per URL, descriptive User-Agent, no keys
- a deal is created only from data the official source itself returns; unknown fields stay null (never invented)
- a "program" offer (free credit, student plan) is created only if its evidence text is found on the live official page right now
- each source fails independently; its last good deals are kept (flagged stale) and the failure is logged
Run:  python3 engine/brands.py   (needs network)
"""
import os, re, sys, json, time, html, hashlib, urllib.request, urllib.parse
from datetime import datetime, timezone, timedelta

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
D = os.path.join(ROOT, 'data')
UA = 'YusufDeal/0.4 (+https://YusufDeal.github.io; open-source deals aggregator; contact via the site)'
NOW = datetime.now(timezone.utc)
ISO = lambda d: d.strftime('%Y-%m-%dT%H:%M:%SZ')
KEEP_EXPIRED_DAYS = 14
STALE_HOURS = 48


def get(url, timeout=25, binary=False):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.8'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        b = r.read()
        return b if binary else b.decode('utf-8', 'replace')


def strip_query(u):
    p = urllib.parse.urlsplit(u)
    return urllib.parse.urlunsplit((p.scheme, p.netloc, p.path, '', ''))   # drops tracking params


def visible_text(h):
    t = re.sub(r'<script.*?</script>|<style.*?</style>', ' ', h, flags=re.S)
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', t)))


def meta_desc(h):
    m = re.findall(r'<meta[^>]+(?:name|property)="(?:description|og:description)"[^>]+content="([^"]*)"', h) + \
        re.findall(r'<meta[^>]+content="([^"]*)"[^>]+(?:name|property)="(?:description|og:description)"', h)
    return [html.unescape(x).strip() for x in m if x.strip()]


def clip(t, n=200):
    t = re.sub(r'\s+', ' ', t or '').strip()
    return t if len(t) <= n else t[:n].rsplit(' ', 1)[0].rstrip(',;:-') + '...'


def did(brand, product, url):
    return hashlib.sha1(('%s|%s|%s' % (brand, product.lower().strip(), strip_query(url).lower())).encode()).hexdigest()[:12]


def deal(brand, brand_name, product, ptype, dtype, url, source, source_url, **kw):
    d = {'id': did(brand, product, url), 'brand': brand, 'brand_name': brand_name, 'product': product, 'product_type': ptype,
         'deal_type': dtype, 'original_price': None, 'current_price': None, 'currency': None, 'discount': None, 'code': None,
         'starts': None, 'ends': None, 'regions': ['Global'], 'audience': ['Everyone'], 'url': url, 'source': source,
         'source_url': source_url, 'claim': None, 'last_verified': ISO(NOW)}
    d.update(kw)
    if d['original_price'] and d['current_price'] is not None and d['original_price'] > d['current_price'] and d['discount'] is None:
        d['discount'] = round((1 - d['current_price'] / d['original_price']) * 100)
    return d


# ---------------------------------------------------------------- adapters: each returns a list of deals or raises
def a_aws():
    """AWS Free Tier public directory API (robots.txt: Allow /api/dirs/items/search)."""
    out, page = [], 0
    while True:
        u = ('https://aws.amazon.com/api/dirs/items/search?item.directoryId=free-tier-products&sort_by=item.additionalFields.SortRank'
             '&sort_order=asc&size=100&page=%d&item.locale=en_US' % page)
        j = json.loads(get(u)); items = j.get('items') or []
        for it in items:
            f = it['item']['additionalFields']
            extra = html.unescape(re.sub(r'<[^>]+>', ' ', f.get('backDescriptionExtra') or '')).strip()
            name = (f.get('serviceName') or '').strip()
            if not name: continue
            low = (extra + ' ' + (f.get('serviceType') or '')).lower()
            if 'always free' in low: dt, aud = 'Free Plan', ['Everyone']
            elif 'month' in low or 'trial' in low: dt, aud = 'Free Trial', ['New Customers']
            else: continue                                   # unclear terms: not published
            cat = (f.get('category') or '').lower()
            ptype = 'AI Tools' if ('machine learning' in cat or 'artificial' in cat or 'ai' == cat) else 'Cloud Services'
            body = html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', f.get('backDescription') or ''))).strip()
            url = strip_query(f.get('frontCtaUrl') or f.get('campaignUrl') or 'https://aws.amazon.com/free/')
            out.append(deal('aws', 'AWS', name, ptype, dt, url, 'AWS Free Tier directory (official API)',
                            'https://aws.amazon.com/free/', claim=clip(extra + ': ' + body), audience=aud))
        if len(items) < 100: break
        page += 1; time.sleep(0.5)
        if page > 5: break
    if not out: raise RuntimeError('no items returned')
    return out


def a_steam():
    """Steam official storefront API (featured specials, US prices)."""
    j = json.loads(get('https://store.steampowered.com/api/featuredcategories?cc=us'))
    out = []
    for it in (j.get('specials') or {}).get('items', []):
        if not it.get('discounted') or not it.get('original_price') or it.get('final_price') is None: continue
        o, c = it['original_price'] / 100.0, it['final_price'] / 100.0
        ends = ISO(datetime.fromtimestamp(it['discount_expiration'], timezone.utc)) if it.get('discount_expiration') else None
        out.append(deal('steam', 'Steam', it['name'], 'Gaming', 'Discount', 'https://store.steampowered.com/app/%s/' % it['id'],
                        'Steam storefront API (official)', 'https://store.steampowered.com/specials', original_price=o, current_price=c,
                        currency=it.get('currency') or 'USD', discount=it.get('discount_percent'), ends=ends, regions=['United States']))
    if not out: raise RuntimeError('no discounted specials returned')
    return out


def a_epic():
    """Epic Games Store official free-games endpoint (already fetched by engine/fetch.py into data/epic-free.json)."""
    p = os.path.join(D, 'epic-free.json')
    j = json.load(open(p))
    out = []
    for e in j['data']['Catalog']['searchStore']['elements']:
        pr = e.get('promotions') or {}
        slug = e.get('productSlug') or next((m.get('pageSlug') for m in (e.get('offerMappings') or []) if m.get('pageSlug')), None) \
            or next((m.get('pageSlug') for m in (e.get('catalogNs', {}).get('mappings') or []) if m.get('pageSlug')), None)
        url = 'https://store.epicgames.com/en-US/p/' + slug.split('/')[0] if slug else 'https://store.epicgames.com/en-US/free-games'
        for key, up in (('promotionalOffers', False), ('upcomingPromotionalOffers', True)):
            for blk in (pr.get(key) or []):
                for o in blk.get('promotionalOffers', []):
                    if (o.get('discountSetting') or {}).get('discountPercentage') != 0: continue   # 0 means 100% off
                    price = ((e.get('price') or {}).get('totalPrice') or {})
                    orig = price.get('originalPrice'); orig = orig / 100.0 if orig else None
                    out.append(deal('epic', 'Epic Games', e['title'], 'Gaming', 'Limited-time Offer', url, 'Epic Games Store free-games API (official)',
                                    'https://store.epicgames.com/en-US/free-games', original_price=orig, current_price=0.0, currency=price.get('currencyCode'),
                                    discount=100 if orig else None, starts=o.get('startDate'), ends=o.get('endDate'), regions=['United States']))
    if not out: raise RuntimeError('no promotional offers in epic-free.json')
    return out


def _apple_type(n):
    n = n.lower()
    if 'iphone' in n: return 'Smartphones'
    if 'ipad' in n: return 'Tablets'
    if 'macbook' in n: return 'Laptops'
    if 'watch' in n: return 'Smart Watches'
    if 'imac' in n or 'mac mini' in n or 'mac studio' in n or 'mac pro' in n: return 'Desktops'
    return 'Accessories'


def a_apple():
    """Apple Certified Refurbished: schema.org Product/Offer JSON-LD on the official store pages (price is the real current price)."""
    out, last_err = [], None
    for path in ('mac', 'ipad', 'iphone'):
        src = 'https://www.apple.com/shop/refurbished/' + path
        try: h = get(src, timeout=40)
        except Exception as e: last_err = e; continue
        for blob in re.findall(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', h, re.S):
            try: j = json.loads(blob)
            except Exception: continue
            if not isinstance(j, dict) or j.get('@type') != 'Product': continue
            offs = j.get('offers') or []
            offs = offs if isinstance(offs, list) else [offs]
            if not offs or offs[0].get('price') is None or not j.get('url'): continue
            name = re.sub(r'^Refurbished\s+', '', j['name']).strip()
            out.append(deal('apple', 'Apple', name, _apple_type(name), 'Refurbished', j['url'], 'Apple Refurbished Store (official page data)', src,
                            current_price=float(offs[0]['price']), currency=offs[0].get('priceCurrency'), regions=['United States'],
                            claim='Apple Certified Refurbished. Original price is not published in the page data, so no discount is shown.'))
        time.sleep(1.0)
    if not out: raise RuntimeError('no refurbished products parsed: %s' % last_err)
    return out


# Program offers: created only when the evidence text is found on the live official page.
PROGRAMS = [
 dict(brand='gcloud', name='Google Cloud', product='Google Cloud Free Program ($300 credit)', ptype='Cloud Services', dtype='Free Trial', aud=['New Customers'],
      url='https://cloud.google.com/free', ev=r'\$300 in free credit[^.]{0,80}'),
 dict(brand='azure', name='Microsoft Azure', product='Azure free account', ptype='Cloud Services', dtype='Free Trial', aud=['New Customers'],
      url='https://azure.microsoft.com/en-us/pricing/free-services/', ev=r'free for 12 months and [0-9]+\+ other services free always[^.]{0,80}'),
 dict(brand='ibm', name='IBM Cloud', product='IBM Cloud free tier', ptype='Cloud Services', dtype='Free Plan', aud=['Everyone'],
      url='https://www.ibm.com/products/cloud/free', ev=r'Try over [0-9]+ always-free products with no time limit'),
 dict(brand='github', name='GitHub', product='GitHub Student Developer Pack', ptype='Software', dtype='Student Discount', aud=['Students', 'Developers'],
      url='https://education.github.com/pack', ev=r'developer tools, free for students'),
 dict(brand='microsoft', name='Microsoft', product='Microsoft Education: free software for eligible students', ptype='Software', dtype='Student Discount', aud=['Students'],
      url='https://www.microsoft.com/en-us/education/students', ev=r'Eligible students can get free software such as [A-Za-z, ]+'),
]


def a_programs():
    out, fails = [], []
    for p in PROGRAMS:
        try:
            h = get(p['url'], timeout=40)
            txt = ' '.join(meta_desc(h)) + ' ' + visible_text(h)
            m = re.search(p['ev'], txt)
            if not m: fails.append(p['product'] + ': evidence text not found on the live page (not published)'); continue
            out.append(deal(p['brand'], p['name'], p['product'], p['ptype'], p['dtype'], p['url'], 'Official program page (evidence text verified live)', p['url'],
                            audience=p['aud'], claim=clip(m.group(0), 240)))
        except Exception as e: fails.append('%s: %s' % (p['product'], e))
        time.sleep(1.0)
    # Spotify Premium Student: both prices must be on the official page, otherwise no discount is shown
    try:
        u = 'https://www.spotify.com/us/student/'; txt = visible_text(get(u))
        n = re.search(r'Normally \$([0-9]+\.[0-9]{2})/mon', txt); c = re.search(r'free for 1 month, (?:just|then) \$([0-9]+\.[0-9]{2})', txt)
        if n and c:
            out.append(deal('spotify', 'Spotify', 'Spotify Premium Student', 'Subscriptions', 'Student Discount', u, 'Official program page (prices verified live)', u,
                            original_price=float(n.group(1)), current_price=float(c.group(1)), currency='USD', regions=['United States'], audience=['Students'],
                            claim='Free for 1 month, then $%s per month (normally $%s). US page.' % (c.group(1), n.group(1))))
        else: fails.append('Spotify Student: prices not found on the live page')
    except Exception as e: fails.append('Spotify Student: %s' % e)
    if not out: raise RuntimeError('; '.join(fails) or 'no program offers')
    return out, fails


ADAPTERS = [   # (id, brand ids it feeds, label, official page, function)
 ('aws-free-tier', 'AWS Free Tier directory API', 'https://aws.amazon.com/free/', a_aws),
 ('steam-specials', 'Steam storefront API (featured specials)', 'https://store.steampowered.com/specials', a_steam),
 ('epic-free', 'Epic Games free-games API', 'https://store.epicgames.com/en-US/free-games', a_epic),
 ('apple-refurb', 'Apple Refurbished Store pages (JSON-LD)', 'https://www.apple.com/shop/refurbished', a_apple),
 ('programs', 'Official program pages (evidence checked live)', None, a_programs),
]
NOT_AUTOMATED = {   # brands we checked but cannot read lawfully/reliably by a script: stated, not hidden
 'samsung': 'Offers page lists current prices only (no original price or end date), so no discount can be verified.',
 'google': 'Store offers page is rendered by script and shows no machine-readable original price.',
 'lenovo': 'Deals page has no machine-readable prices in the page data.',
 'dell': 'The site returned 403 to automated requests.', 'autodesk': 'The site returned 403 to automated requests.',
 'oracle': 'robots.txt was not readable by automated requests (403), so it is not fetched.',
}


def main():
    reg = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'brands_registry.json')))
    try: prev = json.load(open(os.path.join(D, 'brands.json')))
    except Exception: prev = None
    prev_deals = {d['id']: d for d in (prev or {}).get('deals', [])}
    prev_src = {s['id']: s for s in (prev or {}).get('sources', [])}
    prev_reg = {b['id']: b for b in (prev or {}).get('brands', [])}
    deals, sources = {}, []

    for sid, label, page, fn in ADAPTERS:
        t0 = time.time(); st = {'id': sid, 'label': label, 'page': page, 'status': 'ok', 'note': None, 'count': 0, 'last_ok': None}
        try:
            r = fn(); notes = None
            if isinstance(r, tuple): r, notes = r
            for d in r: d['source_id'] = sid; deals[d['id']] = d
            st['count'] = len(r); st['last_ok'] = ISO(NOW); st['note'] = '; '.join(notes) if notes else None
            st['feeds'] = sorted({d['brand'] for d in r})
        except Exception as e:
            st['status'] = 'FAILED'; st['note'] = str(e)[:300]; st['last_ok'] = (prev_src.get(sid) or {}).get('last_ok')
            kept = [d for d in prev_deals.values() if d.get('source_id') == sid]
            for d in kept: deals.setdefault(d['id'], d)   # keep the last good deals, they get flagged stale by their old last_verified
            st['count'] = len(kept); st['kept_from_previous_run'] = len(kept)
            st['feeds'] = (prev_src.get(sid) or {}).get('feeds', [])
            print('SOURCE FAILED', sid, e, file=sys.stderr)
        sources.append(st)
    for d in deals.values():
        d.setdefault('source_id', 'unknown')

    # first_seen: carried from the previous run; unknown (null) on the very first run so nothing is wrongly shown as "new"
    for d in deals.values():
        p = prev_deals.get(d['id'])
        d['first_seen'] = p.get('first_seen') if p else (ISO(NOW) if prev else None)
    # keep recently expired dated offers from the previous run (status filter "Expired"); drop the rest
    for pid, p in prev_deals.items():
        if pid in deals or not p.get('ends'): continue
        try: e = datetime.strptime(p['ends'][:19], '%Y-%m-%dT%H:%M:%S').replace(tzinfo=timezone.utc)
        except Exception: continue
        if e <= NOW and NOW - e <= timedelta(days=KEEP_EXPIRED_DAYS): deals[pid] = p

    # registry: verify each brand's official page (first candidate that answers 200), one request per brand
    def probe(b):
        res = {'status': 'unverified', 'url': b['candidates'][0], 'http': None}
        for u in b['candidates']:
            try:
                req = urllib.request.Request(u, headers={'User-Agent': UA}); r = urllib.request.urlopen(req, timeout=12); r.read(1)
                return {'status': 'verified', 'url': r.geturl(), 'http': r.status}
            except urllib.error.HTTPError as e: res = {'status': 'unverified', 'url': u, 'http': e.code}
            except Exception: res = {'status': 'unverified', 'url': u, 'http': None}
        return res
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=6) as ex: probes = list(ex.map(probe, reg))   # different sites, one request each: still polite
    brands = []
    for b, res in zip(reg, probes):
        if res['status'] != 'verified' and (prev_reg.get(b['id']) or {}).get('official_status') == 'verified':
            res = {'status': 'verified', 'url': prev_reg[b['id']]['official_url'], 'http': 'previous run'}   # a single failed probe does not erase a verified link
        bd = [d for d in deals.values() if d['brand'] == b['id']]
        brands.append({'id': b['id'], 'name': b['name'], 'group': b['group'], 'kind': b['kind'], 'parent': b['parent'],
                       'official_url': res['url'], 'official_status': res['status'], 'official_http': res['http'],
                       'has_source': any(s['status'] == 'ok' and b['id'] in s.get('feeds', []) for s in sources) or bool(bd),
                       'source_note': NOT_AUTOMATED.get(b['id']), 'deal_count': len(bd),
                       'last_verified': max([d['last_verified'] for d in bd], default=None)})
    summary = {'brands_tracked': len(brands), 'brands_with_source': sum(1 for b in brands if b['has_source']),
               'sources_total': len(sources), 'sources_ok': sum(1 for s in sources if s['status'] == 'ok'), 'deals': len(deals), 'official_urls_verified': sum(1 for b in brands if b['official_status'] == 'verified')}
    out = {'generated': ISO(NOW), 'first_run': prev is None, 'stale_after_hours': STALE_HOURS, 'summary': summary, 'sources': sources, 'brands': brands,
           'deals': sorted(deals.values(), key=lambda d: (d['brand'], d['product']))}
    json.dump(out, open(os.path.join(D, 'brands.json'), 'w'), ensure_ascii=False, indent=0)
    print(json.dumps(summary))
    return 0


if __name__ == '__main__':
    sys.exit(main())
