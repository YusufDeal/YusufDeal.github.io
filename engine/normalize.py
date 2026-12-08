#!/usr/bin/env python3
"""YUSUF DEAL aggregation engine (local, no keys). Reads raw source JSON, writes data/deals.json.
Each source is an adapter returning a list of unified deal dicts. Add a source = add one function to ADAPTERS."""
import json, sys, os, re, time, hashlib
sys.path.insert(0, os.path.dirname(__file__))
import sources_extra
from datetime import datetime, timezone
D = os.path.join(os.path.dirname(__file__), '..', 'data')
NOW = datetime.now(timezone.utc)
def load(n):
    try: return json.load(open(os.path.join(D, n), encoding='utf-8'))
    except Exception: return None
def money(s):
    try: return float(re.sub(r'[^0-9.]', '', s))
    except Exception: return None
def iso(s):
    try: return datetime.strptime(s, '%Y-%m-%d %H:%M:%S').replace(tzinfo=timezone.utc).isoformat()
    except Exception: return None

def gamerpower(fname):
    out = []
    for g in load(fname) or []:
        if not isinstance(g, dict) or g.get('status') != 'Active': continue
        plats = g.get('platforms', '')
        os_ = 'pc' if 'PC' in plats else 'android' if 'Android' in plats else 'ios' if 'iOS' in plats else 'pc'
        out.append(dict(source='GamerPower', source_url='https://www.gamerpower.com', title=re.sub(r'\s*\((?:[^)]*)\)?\s*Giveaway$|\s*Giveaway$', '', g['title']).strip(),
            developer=None, image=g.get('image') or g.get('thumbnail'), os=os_, platforms=plats,
            category='games', gp_type={'Game': 'game', 'DLC': 'dlc_loot', 'Loot': 'dlc_loot', 'Early Access': 'early_access', 'Beta': 'early_access'}.get(g.get('type'), 'other'),
            kind='free_claim', original_price=money(g.get('worth')), current_price=0.0, currency='USD', discount=100,
            rating=None, downloads=None, popularity=g.get('users'), published=iso(g.get('published_date')),
            ends=iso(g['end_date']) if g.get('end_date') not in (None, 'N/A') else None,
            url=g.get('open_giveaway_url'), country='GLOBAL', verified='source-reported',
            note='Free claim reported by GamerPower; confirm on the store page before relying on it.'))
    return out

CS_STORE = {'1': 'Steam', '7': 'GOG', '15': 'Fanatical', '27': 'Gamesplanet', '3': 'GreenManGaming'}
MIN_DISCOUNT = 25      # editorial thresholds (adjustable): hide tiny discounts and sub-$4.99 originals
MIN_ORIGINAL = 4.99
def cheapshark():
    out = []
    for d in load('cheapshark-all.json') or []:
        if not isinstance(d, dict) or d.get('isOnSale') != '1': continue
        sale, norm = float(d['salePrice']), float(d['normalPrice'])
        if norm <= 0: continue
        pct = round((1 - sale / norm) * 100)
        if sale > 0 and (pct < MIN_DISCOUNT or norm < MIN_ORIGINAL): continue
        store = CS_STORE.get(str(d.get('storeID')), 'Store %s' % d.get('storeID'))
        out.append(dict(source='CheapShark', store=store, source_url='https://www.cheapshark.com', title=d['title'], developer=None,
            image=d.get('thumb'), os='pc', platforms='PC (%s)' % store, category='games',
            kind='free_claim' if sale == 0 else 'discount', original_price=norm, current_price=sale, currency='USD', discount=pct,
            rating=int(d['steamRatingPercent']) / 20 if d.get('steamRatingPercent') not in (None, '0') else None,
            rating_label=d.get('steamRatingText'), rating_count=int(d.get('steamRatingCount') or 0) or None,
            downloads=None, popularity=int(d.get('steamRatingCount') or 0),
            published=datetime.fromtimestamp(int(d['lastChange']), timezone.utc).isoformat() if d.get('lastChange') else None,
            ends=None, url='https://www.cheapshark.com/redirect?dealID=' + d['dealID'], country='US', verified='source-reported',
            note='Price in USD via CheapShark (%s); other countries can differ.' % store))
    return out

def epic():
    out = []
    j = load('epic-free.json')
    try: els = j['data']['Catalog']['searchStore']['elements']
    except Exception: return out
    for e in els:
        po = ((e.get('promotions') or {}).get('promotionalOffers') or [])
        if not po or not po[0].get('promotionalOffers'): continue
        p = po[0]['promotionalOffers'][0]
        tp = e['price']['totalPrice']
        if tp.get('discountPrice') != 0 or tp.get('originalPrice', 0) <= 0: continue
        slug = e.get('productSlug') or e.get('urlSlug')
        img = next((i['url'] for i in e.get('keyImages', []) if i.get('type') in ('OfferImageWide', 'Thumbnail')), (e.get('keyImages') or [{}])[0].get('url'))
        out.append(dict(source='Epic Games Store', source_url='https://store.epicgames.com/free-games', title=e['title'],
            developer=(e.get('seller') or {}).get('name'), image=img, os='pc', platforms='PC (Epic)', category='games', kind='free_claim',
            original_price=tp['originalPrice'] / 100, current_price=0.0, currency=tp.get('currencyCode', 'USD'), discount=100,
            rating=None, downloads=None, popularity=None, published=p.get('startDate'), ends=p.get('endDate'),
            url='https://store.epicgames.com/en-US/p/' + slug if slug else 'https://store.epicgames.com/free-games',
            country='US', verified='source-reported', note='Epic free-games feed (undocumented endpoint).'))
    return out

ADAPTERS = [sources_extra.itunes, lambda: gamerpower('gamerpower-all.json'), cheapshark, epic]

def main():
    deals, report = [], []
    for a in ADAPTERS:
        try: r = a()
        except Exception as ex: r = []; report.append(str(ex))
        deals += r
    seen, uniq = {}, []
    for d in deals:   # dedupe by normalized title + os; keep the better (higher discount, then cheaper); remember every other place
        k = re.sub(r'[^a-z0-9]', '', d['title'].lower()) + '|' + d['os']
        lab = d.get('store') or d['source']
        if k in seen:
            o = uniq[seen[k]]; alts = set(filter(None, (o.get('also_seen_in') or '').split(', ')))
            if (d['discount'], -d['current_price']) > (o['discount'], -o['current_price']):
                alts.add(o.get('store') or o['source']); alts.discard(lab); d['also_seen_in'] = ', '.join(sorted(alts)); uniq[seen[k]] = d
            else:
                alts.add(lab); o['also_seen_in'] = ', '.join(sorted(alts - {o.get('store') or o['source']}))
            continue
        seen[k] = len(uniq); uniq.append(d)
    for d in uniq:
        d['id'] = hashlib.sha1((d['title'] + d['os'] + d['source'] + (d.get('store') or '')).encode()).hexdigest()[:10]
        if d['ends']:
            try: d['expired'] = datetime.fromisoformat(d['ends'].replace('Z', '+00:00')) < NOW
            except Exception: d['expired'] = False
        else: d['expired'] = False
    STALE_DAYS = 30  # free claim with no end date and no update for 30+ days is treated as unconfirmed
    keep, rejected = [], []
    for d in uniq:
        why = None
        if d['expired']: why = 'expired'
        elif not d.get('url'): why = 'no link'
        elif d['kind'] == 'free_claim' and not d['ends'] and d['published']:
            age = (NOW - datetime.fromisoformat(d['published'].replace('Z', '+00:00'))).days
            if age > STALE_DAYS: why = 'unconfirmed: free claim with no end date, published %d days ago' % age
        if why: d['rejected_reason'] = why; rejected.append(d)
        else: keep.append(d)
    uniq = keep
    lc = load('link-check.json')
    if lc:   # drop deals whose link is confirmed broken
        bad = {k for k, v in lc['results'].items() if v.get('class', 'ok' if v['ok'] else 'broken') == 'broken'}   # 403/Cloudflare challenge = unverifiable, not broken
        for d in [x for x in uniq if x['id'] in bad]: d['rejected_reason'] = 'link check failed'; rejected.append(d)
        uniq = [x for x in uniq if x['id'] not in bad]
    sources_extra.update_history(uniq, NOW)
    json.dump(sources_extra.rss_candidates(), open(os.path.join(D, 'candidates.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(dict(generated=NOW.isoformat(), count=len(rejected), deals=rejected), open(os.path.join(D, 'rejected.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    json.dump(dict(generated=NOW.isoformat(), count=len(uniq), errors=report, deals=uniq), open(os.path.join(D, 'deals.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('deals', len(uniq), 'raw', len(deals), 'errors', report)
if __name__ == '__main__': main()
