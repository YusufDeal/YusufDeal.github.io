#!/usr/bin/env python3
"""Network step. Fetches raw public data (no keys) into data/. Run before normalize.py.
Polite: one request per endpoint per run, descriptive User-Agent, no loops."""
import os, sys, time, json, urllib.request, urllib.parse
sys.path.insert(0, os.path.dirname(__file__))
import descriptions
D = os.path.join(os.path.dirname(__file__), '..', 'data')
UA = 'YusufDeal/0.3 (+https://YusufDeal.github.io; open-source deals aggregator)'
SOURCES = {
 'gamerpower-all.json': 'https://www.gamerpower.com/api/giveaways?sort-by=popularity',   # one call: all active giveaways (games, DLC/loot, beta)
 'epic-free.json': 'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US&allowCountries=US',
 'apple-top-paid.json': 'https://rss.applemarketingtools.com/api/v2/us/apps/top-paid/50/apps.json',
 'apple-top-paid-sa.json': 'https://rss.applemarketingtools.com/api/v2/sa/apps/top-paid/50/apps.json',   # official Apple chart, Saudi store
 'apple-top-paid-eg.json': 'https://rss.applemarketingtools.com/api/v2/eg/apps/top-paid/50/apps.json',   # official Apple chart, Egypt store
 'itch-on-sale.xml': 'https://itch.io/games/on-sale.xml',   # official itch.io browse feed (documented: append .xml to any browse page)
 # RSS feeds (Slickdeals, mydealz, Dealabs, Chollometro) removed from the pipeline: see data/sources-removed.json
}
def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=30) as r: return r.read()
CS_STORES = {1: 'Steam', 7: 'GOG', 15: 'Fanatical', 27: 'Gamesplanet', 3: 'GreenManGaming'}
CS_PAGES = 4   # 60 deals per page; 5 stores x 4 pages = 20 polite requests per run
KEEP = ('title', 'dealID', 'storeID', 'salePrice', 'normalPrice', 'isOnSale', 'savings', 'steamRatingPercent', 'steamRatingText',
        'steamRatingCount', 'metacriticScore', 'lastChange', 'thumb', 'steamAppID', 'gameID', 'dealRating')
def cheapshark_multi(status):
    out, ok = [], 0
    for sid, name in CS_STORES.items():
        for p in range(CS_PAGES):
            url = 'https://www.cheapshark.com/api/1.0/deals?storeID=%d&onSale=1&sortBy=Deal%%20Rating&pageSize=60&pageNumber=%d' % (sid, p)
            try:
                rows = json.loads(get(url)); ok += 1
                if not isinstance(rows, list) or not rows: break
                out += [{k: r.get(k) for k in KEEP} for r in rows]
            except Exception as e: status['cheapshark-%d-p%d' % (sid, p)] = 'FAILED: %s' % e; break
            time.sleep(0.6)
    if out:   # compact merged file; if every request failed keep the previous file
        json.dump(out, open(os.path.join(D, 'cheapshark-all.json'), 'w'), separators=(',', ':')); status['cheapshark-all.json'] = 'ok (%d deals, %d requests)' % (len(out), ok)
    else: status['cheapshark-all.json'] = 'FAILED: no data'
def main():
    status = {}
    for name, url in SOURCES.items():
        try:
            body = get(url)
            if not body.strip(): raise ValueError('empty response')
            open(os.path.join(D, name), 'wb').write(body); status[name] = 'ok'   # fetch first, write after: a failed request must never truncate the previous file
        except Exception as e: status[name] = 'FAILED: %s' % e   # keep the previous file if any
        time.sleep(0.5)
    cheapshark_multi(status)
    try: descriptions.steam_blurbs(status)
    except Exception as e: status['desc-steam.json'] = 'FAILED: %s' % e
    # Apple official lookup for the charted ids (price, developer, rating, icon)
    try:
        for cc, suffix in (('us', ''), ('sa', '-sa'), ('eg', '-eg')):   # one lookup per storefront, in its own currency
            try:
                if not os.path.exists(os.path.join(D, 'apple-top-paid%s.json' % suffix)): continue   # chart failed this run: no lookup, no stale overwrite
                ids = [a['id'] for a in json.load(open(os.path.join(D, 'apple-top-paid%s.json' % suffix)))['feed']['results']]
                body = get('https://itunes.apple.com/lookup?country=%s&id=' % cc + ','.join(ids))
                json.loads(body)
                open(os.path.join(D, 'itunes-lookup%s.json' % suffix), 'wb').write(body)
                status['itunes-lookup%s.json' % suffix] = 'ok'
            except Exception as e: status['itunes-lookup%s.json' % suffix] = 'FAILED: %s' % e
            time.sleep(0.5)
    except Exception as e: status['itunes-lookup.json'] = 'FAILED: %s' % e
    # Self-host GamerPower cover images (they hotlink ~46 KB per image otherwise). Cached per giveaway id.
    try:
        gpdir = os.path.join(D, 'gpimg'); os.makedirs(gpdir, exist_ok=True)
        gp = json.load(open(os.path.join(D, 'gamerpower-all.json')))
        got = 0
        for g in gp:
            img = g.get('image')
            if not img: continue
            fp = os.path.join(gpdir, '%s.jpg' % g['id'])
            if os.path.exists(fp) and os.path.getsize(fp) > 0: continue
            try:
                open(fp, 'wb').write(get(img)); got += 1
            except Exception: 
                try: os.remove(fp)
                except Exception: pass
            time.sleep(0.4)
        status['gpimg'] = 'ok (%d new, %d total)' % (got, len(os.listdir(gpdir)))
    except Exception as e: status['gpimg'] = 'FAILED: %s' % e
    prev = {}
    try: prev = json.load(open(os.path.join(D, 'fetch-status.json'))).get('last_ok', {})
    except Exception: pass
    now = time.strftime('%Y-%m-%dT%H:%MZ', time.gmtime())
    for k, v in status.items():
        if v.startswith('ok'): prev[k] = now
    json.dump(dict(status=status, last_ok=prev), open(os.path.join(D, 'fetch-status.json'), 'w'), indent=1); status = dict(status=status, last_ok=prev); print(json.dumps(status, indent=1))
if __name__ == '__main__': main()
