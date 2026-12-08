#!/usr/bin/env python3
"""Network step. Fetches raw public data (no keys) into data/. Run before normalize.py.
Polite: one request per endpoint per run, descriptive User-Agent, no loops."""
import os, sys, time, json, urllib.request, urllib.parse
D = os.path.join(os.path.dirname(__file__), '..', 'data')
UA = 'YusufDeal/0.3 (+https://YusufDeal.github.io; open-source deals aggregator)'
SOURCES = {
 'gamerpower-pc.json': 'https://www.gamerpower.com/api/giveaways?platform=pc&type=game&sort-by=popularity',
 'gamerpower-android.json': 'https://www.gamerpower.com/api/giveaways?platform=android&type=game',
 'gamerpower-ios.json': 'https://www.gamerpower.com/api/giveaways?platform=ios&type=game',
 'cheapshark-steam.json': 'https://www.cheapshark.com/api/1.0/deals?storeID=1&onSale=1&sortBy=Deal%20Rating&pageSize=60',
 'epic-free.json': 'https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US&allowCountries=US',
 'apple-top-paid.json': 'https://rss.applemarketingtools.com/api/v2/us/apps/top-paid/50/apps.json',
 'rss-slickdeals.xml': 'https://www.slickdeals.net/newsearch.php?mode=frontpage&searcharea=deals&searchin=first&rss=1',
 'rss-mydealz.xml': 'https://www.mydealz.de/rss',
 'rss-dealabs.xml': 'https://www.dealabs.com/rss',
 'rss-chollometro.xml': 'https://www.chollometro.com/rss',
}
def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=30) as r: return r.read()
def main():
    status = {}
    for name, url in SOURCES.items():
        try: open(os.path.join(D, name), 'wb').write(get(url)); status[name] = 'ok'
        except Exception as e: status[name] = 'FAILED: %s' % e   # keep the previous file if any
        time.sleep(0.5)
    # Apple official lookup for the charted ids (price, developer, rating, icon)
    try:
        ids = [a['id'] for a in json.load(open(os.path.join(D, 'apple-top-paid.json')))['feed']['results']]
        open(os.path.join(D, 'itunes-lookup.json'), 'wb').write(get('https://itunes.apple.com/lookup?country=us&id=' + ','.join(ids)))
        status['itunes-lookup.json'] = 'ok'
    except Exception as e: status['itunes-lookup.json'] = 'FAILED: %s' % e
    json.dump(status, open(os.path.join(D, 'fetch-status.json'), 'w'), indent=1); print(json.dumps(status, indent=1))
if __name__ == '__main__': main()
