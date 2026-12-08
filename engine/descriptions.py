#!/usr/bin/env python3
"""Short product descriptions ("blurbs") from source data only. Nothing is invented:
- GamerPower items carry their own description text.
- CheapShark deals map to Steam app ids; Steam's official store endpoint returns the maker's short_description.
  Results are cached in data/desc-steam.json and topped up by a few dozen per run (polite, no key).
- iTunes lookup results carry the App Store description.
A deal with no reliable text simply gets no blurb and the card hides the line."""
import json, os, re, time, urllib.request, html
D = os.path.join(os.path.dirname(__file__), '..', 'data')
UA = 'YusufDeal/0.4 (+https://YusufDeal.github.io; open-source deals aggregator)'
CACHE = os.path.join(D, 'desc-steam.json')
PER_RUN = 40          # new Steam apps per run; the backlog converges over days without hammering the endpoint
MIN_LEN, MAX_LEN = 20, 200

def clean(text):
    """First sentence or two of real source text, HTML-stripped, capped at MAX_LEN on a word boundary."""
    if not text: return None
    t = html.unescape(re.sub(r'<[^>]+>', ' ', str(text)))
    t = re.sub(r'\s+', ' ', t).strip()
    if len(t) < MIN_LEN: return None
    parts = re.split(r'(?<=[.!?])\s+', t)
    out = parts[0]
    if len(out) < 80 and len(parts) > 1: out += ' ' + parts[1]
    if len(out) > MAX_LEN: out = out[:MAX_LEN].rsplit(' ', 1)[0].rstrip(' ,;:')
    return out if len(out) >= MIN_LEN else None

def _load(n):
    try: return json.load(open(os.path.join(D, n), encoding='utf-8'))
    except Exception: return None

def steam_blurbs(status):
    """Top up the Steam short_description cache. Cached nulls mark apps Steam no longer serves, so they are not retried."""
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    # Legacy entries are plain strings (blurb only); they are refetched once so the developer name lands too.
    have = {k for k, v in cache.items() if isinstance(v, dict) or v is None}
    want = []
    for d in _load('cheapshark-all.json') or []:
        sid = str(d.get('steamAppID') or '')
        if sid and sid != '0' and sid not in have: want.append(sid)
    got = 0
    for sid in want[:PER_RUN]:
        try:
            req = urllib.request.Request('https://store.steampowered.com/api/appdetails?appids=%s' % sid, headers={'User-Agent': UA})   # the filters= param returns an empty data array on this endpoint
            with urllib.request.urlopen(req, timeout=20) as r: j = json.loads(r.read())
            node = j.get(sid) or {}
            data = node.get('data')
            if node.get('success') and isinstance(data, dict):
                devs = data.get('developers') or []
                dev = str(devs[0]).strip()[:80] if devs and str(devs[0]).strip() else None
                cache[sid] = {'b': clean(data.get('short_description')), 'dev': dev}
            else: cache[sid] = None
            got += 1
        except Exception as e:
            status['desc-steam.json'] = 'last fetch error: %s' % e
            break   # on any failure stop this run's top-up; cached entries stay valid
        time.sleep(0.6)
    json.dump(cache, open(CACHE, 'w'), separators=(',', ':'))
    status['desc-steam.json'] = 'ok (%d cached, %d new, %d remaining)' % (len(cache), got, max(0, len(want) - got))
    return cache

def steam_cache():
    return json.load(open(CACHE)) if os.path.exists(CACHE) else {}

if __name__ == '__main__':
    st = {}; steam_blurbs(st); print(st)


def entry(cache, sid):
    """(blurb, developer) for a Steam app id from the cache, tolerating the legacy string format."""
    v = cache.get(str(sid or ''))
    if isinstance(v, dict): return v.get('b'), v.get('dev')
    if isinstance(v, str): return v, None
    return None, None
