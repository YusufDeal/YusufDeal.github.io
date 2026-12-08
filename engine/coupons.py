#!/usr/bin/env python3
"""Coupons/vouchers pipeline for YUSUF DEAL.

Honesty model (his brief, section 5): a code is only ever 'confirmed' when an official source
shows it active. Every listed store below was probed for a lawful machine-readable source
(public API, official RSS, or a coupon feed whose terms allow republication). Stores without
one are recorded as unavailable - their pages loading in a browser is not a license to scrape,
and Amazon/Noon/Jumia/Talabat terms explicitly forbid extraction. Until a lawful source exists,
coupons[] stays empty and the site says so. This file is the single registry to extend.
"""
import json, os, time, urllib.request
from datetime import datetime, timezone
D = os.path.join(os.path.dirname(__file__), '..', 'data')
UA = 'Mozilla/5.0 (X11; Linux x86_64) YusufDeal/0.4 (+https://YusufDeal.github.io; open-source deals aggregator)'
# store, country, probe URL, why it currently yields no codes
REGISTRY = [
    ('Amazon.sa',            'SA', 'https://www.amazon.sa/gp/goldbox',            'no public coupons API/RSS; terms forbid extraction'),
    ('Noon Saudi',           'SA', 'https://www.noon.com/saudi-en/',              'unreachable from scripts; no public coupons feed'),
    ('Jarir',                'SA', 'https://www.jarir.com/sa-en',                 'bot-blocked (403); no public coupons feed'),
    ('Extra',                'SA', 'https://www.extra.com/en-sa/offers/c/1',      'page loads; offers are not coupon codes; terms forbid extraction'),
    ('Carrefour Saudi',      'SA', 'https://www.carrefourksa.com/',               'SPA with private API; no public coupons feed'),
    ('Namshi',               'SA', 'https://www.namshi.com/saudi-en/offers/',     'unreachable from scripts; no public coupons feed'),
    ('HungerStation',        'SA', 'https://hungerstation.com/sa-en',             'vouchers are in-app only; no public feed'),
    ('Jahez',                'SA', 'https://jahez.sa/',                           'unreachable from scripts; app-only offers'),
    ('The Chefz',            'SA', 'https://thechefz.co/',                        'app-only offers; no public feed'),
    ('Talabat Saudi',        'SA', 'https://www.talabat.com/saudi',               'bot-blocked (403); vouchers in-app only'),
    ('Alsaif Gallery',       'SA', 'https://www.alsaifgallery.com/sa_en',         'no public coupons feed found'),
    ('Amazon.eg',            'EG', 'https://www.amazon.eg/gp/goldbox',            'no public coupons API/RSS; terms forbid extraction'),
    ('Noon Egypt',           'EG', 'https://www.noon.com/egypt-en/',              'unreachable from scripts; no public coupons feed'),
    ('Jumia Egypt',          'EG', 'https://www.jumia.com.eg/mlp-deals/',         'bot-blocked (403); no public coupons feed'),
    ('B.TECH',               'EG', 'https://btech.com/en/offers',                 'page loads; offers are not coupon codes; terms forbid extraction'),
    ('Carrefour Egypt',      'EG', 'https://www.carrefouregypt.com/mafegy/en/offers', 'page loads; offers are not coupon codes; terms forbid extraction'),
    ('Talabat Egypt',        'EG', 'https://www.talabat.com/egypt',               'bot-blocked (403); vouchers in-app only'),
    ('elmenus',              'EG', 'https://www.elmenus.com/',                    'app-only offers; no public feed'),
    ('Rabbit',               'EG', 'https://www.rabbitmart.com/',                 'app-only offers; no public feed'),
    ('Breadfast',            'EG', 'https://breadfast.com/',                      'page loads; no public coupons feed'),
]
def probe(url):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA}, method='HEAD')
        with urllib.request.urlopen(req, timeout=12) as r: return r.status
    except urllib.error.HTTPError as e: return e.code
    except Exception: return None
def main():
    now = datetime.now(timezone.utc)
    sources = []
    for store, cc, url, reason in REGISTRY:
        code = probe(url)
        sources.append(dict(store=store, country=cc, url=url, http=code,
            status='no_lawful_source', reason=reason, checked_at=now.isoformat()))
        time.sleep(0.4)
    prev = {}
    if os.path.exists(os.path.join(D, 'coupons.json')):
        try: prev = json.load(open(os.path.join(D, 'coupons.json')))
        except Exception: pass
    json.dump(dict(generated=now.isoformat(),
        coupons=prev.get('coupons', []),   # codes enter only from a lawful official source; nothing is generated here
        sources=sources), open(os.path.join(D, 'coupons.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('coupons sources probed:', len(sources), '| codes:', len(prev.get('coupons', [])))
if __name__ == '__main__': main()
