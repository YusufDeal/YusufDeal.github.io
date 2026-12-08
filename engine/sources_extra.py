"""Extra adapters: Apple iTunes (official, with local price history) and RSS discovery (candidates only)."""
import json, os, re
import xml.etree.ElementTree as ET
import descriptions
from datetime import datetime, timezone
D = os.path.join(os.path.dirname(__file__), '..', 'data')
def _load(n):
    try: return json.load(open(os.path.join(D, n), encoding='utf-8'))
    except Exception: return None

def itunes(country='us', history_path=None, lookup_path=None, now=None):
    """Official Apple data. A drop is reported ONLY when our own recorded history shows a higher earlier price
    for the same app and the same country. First sight of an app proves nothing, so it only seeds history."""
    suffix = '' if country == 'us' else '-' + country
    hp = history_path or os.path.join(D, 'price-history.json')
    hist = json.load(open(hp)) if os.path.exists(hp) else {}
    j = _load(lookup_path) if lookup_path else _load('itunes-lookup%s.json' % suffix)
    now = now or datetime.now(timezone.utc)
    out = []
    for r in (j or {}).get('results', []):
        if r.get('kind') != 'software' and r.get('wrapperType') != 'software': continue
        key = 'ios:%s:%s' % (country, r['trackId']); price = r.get('price')
        if price is None: continue
        h = hist.setdefault(key, [])
        prev_max = max([p['price'] for p in h], default=None)
        if not h or h[-1]['price'] != price: h.append({'t': now.isoformat(), 'price': price})
        if prev_max is not None and price < prev_max:
            disc = round((1 - price / prev_max) * 100)
            started = next((p['t'] for p in reversed(h) if p['price'] == price), now.isoformat())
            out.append(dict(source='Apple App Store (iTunes API)', source_url='https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/iTuneSearchAPI/', title=r['trackName'],
                developer=r.get('sellerName'), image=r.get('artworkUrl512') or r.get('artworkUrl100'), os='ios', platforms='iPhone / iPad', category='software' if r.get('primaryGenreName') not in ('Games',) else 'games',
                kind='free_claim' if price == 0 else 'discount', original_price=prev_max, current_price=float(price), currency=r.get('currency', 'USD'), discount=disc,
                rating=round(r['averageUserRating'], 2) if r.get('averageUserRating') else None, rating_count=r.get('userRatingCount'), downloads=None,
                popularity=r.get('userRatingCount'), published=started, ends=None, url=r.get('trackViewUrl', '').replace('?uo=4', ''), country=country.upper(), verified='official-api+own-history', blurb=descriptions.clean(r.get('description')),
                note='Price drop seen by comparing two official Apple API readings.'))
    json.dump(hist, open(hp, 'w'), indent=1)
    return out

def itch(path=None, now=None):
    """itch.io official on-sale feed. Every item carries the seller's own current price, full price and sale end,
    so the discount is computed from two published prices and never from the title text."""
    import email.utils
    now = now or datetime.now(timezone.utc)
    try: items = ET.parse(path or os.path.join(D, 'itch-on-sale.xml')).getroot().findall('.//item')
    except Exception: return []
    out = []
    for it in items:
        t = lambda tag: (it.findtext(tag) or '').strip()
        try:
            cur = float(t('price').replace('$', '')); full = float(t('fullPrice').replace('$', ''))
        except Exception: continue
        title = t('plainTitle') or re.sub(r'\s*\[[^]]*\]', '', t('title')).strip()
        link = t('link')
        if not title or not link.startswith('https://') or full <= 0 or cur >= full: continue
        ends = None
        try: ends = email.utils.parsedate_to_datetime(t('saleends')).isoformat()
        except Exception: pass
        pub = None
        try: pub = email.utils.parsedate_to_datetime(t('updateDate') or t('pubDate')).isoformat()
        except Exception: pass
        dev = None
        m = re.match(r'https://([^.]+)\.itch\.io/', link)
        if m: dev = m.group(1)
        out.append(dict(source='itch.io', source_url='https://itch.io/games/on-sale', title=title,
            developer=dev, image=t('imageurl') or None, os='pc', platforms='PC (itch.io)', category='games',
            kind='free_claim' if cur == 0 else 'discount', original_price=full, current_price=cur,
            currency=t('currency') or 'USD', discount=round((1 - cur / full) * 100),
            rating=None, downloads=None, popularity=None, published=pub, ends=ends,
            url=link, country='GLOBAL', verified='source-reported', blurb=descriptions.clean(t('description')),
            note='Official itch.io sales feed; confirm the price on the game page.'))
    return out

DIGITAL = re.compile(r'\b(steam|epic games|gog|ios app|iphone app|android app|google play|app store|apk|software|licen[cs]e|lifetime|vpn|antivirus|humble|itch\.io|game pass|eshop|playstation|xbox)\b', re.I)
def rss_candidates():
    """Discovery only. Feeds list mostly physical goods and rarely give an original price for apps, so hits
    are written to data/candidates.json for review and are NOT shown on the site."""
    cands = []
    for f, name in [('rss-slickdeals.xml', 'Slickdeals'), ('rss-mydealz.xml', 'mydealz'), ('rss-dealabs.xml', 'Dealabs'), ('rss-chollometro.xml', 'Chollometro')]:
        try: items = ET.parse(os.path.join(D, f)).getroot().findall('.//item')
        except Exception: continue
        for it in items:
            t = it.findtext('title') or ''; cats = ' '.join(c.text or '' for c in it.findall('category'))
            if DIGITAL.search(t + ' ' + cats): cands.append(dict(source=name, title=t, link=it.findtext('link'), published=it.findtext('pubDate'), status='unverified: no structured original price'))
    return cands


HIST_KEEP_DAYS = 90
def update_history(deals, now, path=None):
    """Compact archive of seen deals: first/last seen and price changes per deal id. Entries unseen for 90 days are pruned
    so the repo does not grow without limit. Feeds future 'lowest price seen' and freshness scoring; invents nothing."""
    p = path or os.path.join(D, 'deal-history.json')
    h = json.load(open(p)) if os.path.exists(p) else {}
    t = now.isoformat(timespec='minutes')
    for d in deals:
        e = h.setdefault(d['id'], dict(title=d['title'], store=d.get('store') or d['source'], os=d['os'], first=t, prices=[]))
        e['last'] = t
        if d['current_price'] is not None:   # offers with unpublished prices are tracked for freshness only
            if not e['prices'] or e['prices'][-1][1] != d['current_price']: e['prices'].append([t, d['current_price']])
            e['min'] = min(x[1] for x in e['prices'])
    cutoff = (now - __import__('datetime').timedelta(days=HIST_KEEP_DAYS)).isoformat(timespec='minutes')
    h = {k: v for k, v in h.items() if v['last'] >= cutoff}
    json.dump(h, open(p, 'w'), separators=(',', ':'))
    return h

def itunes_sa(now=None): return itunes('sa', now=now)
def itunes_eg(now=None): return itunes('eg', now=now)
