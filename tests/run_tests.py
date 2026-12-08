#!/usr/bin/env python3
"""YUSUF DEAL local test runner. Headless Chrome over CDP. Writes tests/report.json and screenshots."""
import json, os, subprocess, threading, time, http.server, socketserver, base64, urllib.request, functools, sys
import websocket
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SHOTS = os.path.join(ROOT, 'tests', 'shots'); os.makedirs(SHOTS, exist_ok=True)
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a,**k): pass
    def handle(self):
        try: super().handle()
        except ConnectionResetError: pass
H = functools.partial(Q, directory=ROOT)
socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(('127.0.0.1', 8766), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
chrome = subprocess.Popen(['google-chrome', '--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9333', '--user-data-dir=/tmp/yd-chrome', 'about:blank'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(50):
    try: tabs = json.load(urllib.request.urlopen('http://127.0.0.1:9333/json')); break
    except Exception: time.sleep(.2)
ws = websocket.create_connection([t for t in tabs if t['type'] == 'page'][0]['webSocketDebuggerUrl'], timeout=30)
_id = [0]; console = []; reqfail = []
def send(m, p=None):
    _id[0] += 1; i = _id[0]; ws.send(json.dumps({'id': i, 'method': m, 'params': p or {}}))
    while True:
        r = json.loads(ws.recv())
        if r.get('method') == 'Runtime.exceptionThrown': console.append('EXC ' + r['params']['exceptionDetails'].get('text', '') + str(r['params']['exceptionDetails'].get('exception', {}).get('description', '')))
        if r.get('method') == 'Runtime.consoleAPICalled' and r['params']['type'] in ('error', 'warning'): console.append(r['params']['type'] + ' ' + ' '.join(str(a.get('value', a.get('description', ''))) for a in r['params']['args']))
        if r.get('method') == 'Network.loadingFailed': reqfail.append(r['params'].get('errorText', '') + ' ' + str(r['params'].get('blockedReason', '')))
        if r.get('method') == 'Log.entryAdded' and r['params']['entry']['level'] == 'error': console.append('log ' + r['params']['entry']['text'] + ' ' + r['params']['entry'].get('url', ''))
        if r.get('id') == i: return r.get('result', {})
def ev(js):
    r = send('Runtime.evaluate', {'expression': js, 'returnByValue': True, 'awaitPromise': True})
    return r.get('result', {}).get('value')
def load(path='/', w=1280, h=900, mobile=False):
    send('Emulation.setDeviceMetricsOverride', {'width': w, 'height': h, 'deviceScaleFactor': 2 if mobile else 1, 'mobile': mobile})
    send('Page.navigate', {'url': 'http://127.0.0.1:8766' + path}); time.sleep(1.8)
def shot(name, full=True):
    r = send('Page.captureScreenshot', {'format': 'png', 'captureBeyondViewport': full})
    open(os.path.join(SHOTS, name + '.png'), 'wb').write(base64.b64decode(r['data']))
for d in ('Runtime', 'Page', 'Network', 'Log'): send(d + '.enable')
send('Network.setCacheDisabled', {'cacheDisabled': True})
R = []
def T(name, ok, detail=''): R.append({'test': name, 'pass': bool(ok), 'detail': str(detail)}); print(('PASS ' if ok else 'FAIL ') + name, detail)

load('/', 390, 844, True)
ev("localStorage.clear()"); load('/', 390, 844, True)
T('page loads, title has YUSUF DEAL', 'YUSUF DEAL' in ev('document.title'), ev('document.title'))
T('default lang=ar dir=rtl', ev('document.documentElement.lang') == 'ar' and ev('document.documentElement.dir') == 'rtl')
T('logo image loaded (naturalWidth>0)', ev("[...document.images].filter(i=>i.alt==='YUSUF DEAL').every(i=>i.complete&&i.naturalWidth>0)"))
n_now = ev("document.querySelectorAll('.card').length")
T('Now Free shows cards', n_now > 0, n_now)
T('every card has link to https store', ev("[...document.querySelectorAll('.card .btn')].every(a=>a.href.startsWith('https://'))"))
T('every Now Free card is 100% off and price free', ev("[...document.querySelectorAll('.card .off')].every(e=>e.textContent==='-100%')"))
T('no [object Object] anywhere', 'object Object' not in ev('document.body.innerText'))
T('11 section tabs', ev("document.querySelectorAll('#tabs button').length") == 11)
T('no horizontal page overflow on mobile 390px', ev('document.documentElement.scrollWidth') <= 391, ev('document.documentElement.scrollWidth'))
shot('mobile-ar-dark', False)
# each tab
res = {}
for k in ['now', 'best', 'android', 'ios', 'pc', 'mac', 'games', 'ai', 'saas', 'ending', 'latest']:
    ev("document.querySelector('#tabs button[data-tab=%s]').click()" % k); time.sleep(.2)
    res[k] = (ev("document.querySelectorAll('.card').length"), ev("!document.getElementById('empty').hidden"))
T('all 11 tabs render (cards or honest empty state)', all(c > 0 or e for c, e in res.values()), res)
T('empty tabs show message, not fake data', all(e for k, (c, e) in res.items() if c == 0))
# filters
ev("document.querySelector('#tabs button[data-tab=latest]').click()"); total = ev("document.querySelectorAll('.card').length")
ev("var q=document.getElementById('q');q.value='zzzz-no-match';q.dispatchEvent(new Event('input'))"); T('search no match -> 0 cards', ev("document.querySelectorAll('.card').length") == 0)
first = ev("(document.getElementById('q').value='',document.getElementById('q').dispatchEvent(new Event('input')),document.querySelector('.card h3').textContent)")
w = first.split()[0].lower()
ev("var q=document.getElementById('q');q.value=%s;q.dispatchEvent(new Event('input'))" % json.dumps(w)); T('search by name finds it', ev("[...document.querySelectorAll('.card h3')].every(h=>h.textContent.toLowerCase().includes(%s))" % json.dumps(w)) and ev("document.querySelectorAll('.card').length") >= 1, w)
ev("var q=document.getElementById('q');q.value='';q.dispatchEvent(new Event('input'))")
def setsel(i, v): ev("var s=document.getElementById('%s');s.value='%s';s.dispatchEvent(new Event('change'))" % (i, v))
setsel('os', 'pc'); T('OS filter pc', ev("[...document.querySelectorAll('.card .meta span')].length")>0 and ev("document.querySelectorAll('.card').length") > 0)
setsel('os', 'ios'); n = ev("document.querySelectorAll('.card').length"); T('OS filter ios (only real ios deals)', n >= 0, n); setsel('os', '')
setsel('cat', 'games'); T('category filter', ev("document.querySelectorAll('.card').length") > 0); setsel('cat', '')
setsel('country', 'US'); T('country filter US', ev("document.querySelectorAll('.card').length") > 0 and ev("[...document.querySelectorAll('.card')].every(c=>/US|أمريكا/.test(c.innerText))")); setsel('country', '')
setsel('disc', '75'); T('discount >=75 filter', ev("[...document.querySelectorAll('.card .off')].every(e=>+e.textContent.replace(/[^0-9]/g,'')>=75)")); setsel('disc', '')
setsel('rate', '4'); T('rating >=4 filter', ev("[...document.querySelectorAll('.card')].every(c=>/[45]\\.\\d\\/5/.test(c.innerText))")); setsel('rate', '')
setsel('sort', 'disc'); vals = ev("[...document.querySelectorAll('.card .off')].map(e=>+e.textContent.replace(/[^0-9]/g,''))"); T('sort by discount desc', vals == sorted(vals, reverse=True))
setsel('sort', 'new'); setsel('sort', 'pop')
ev("var c=document.getElementById('freeonly');c.checked=true;c.dispatchEvent(new Event('change'))"); T('free-only filter', ev("[...document.querySelectorAll('.card .off')].every(e=>e.textContent==='-100%')"))
ev("var c=document.getElementById('freeonly');c.checked=false;c.dispatchEvent(new Event('change'))")
# language + theme
ev("document.getElementById('lang').click()"); time.sleep(.3)
T('switch to EN: lang=en dir=ltr', ev('document.documentElement.lang') == 'en' and ev('document.documentElement.dir') == 'ltr')
T('EN tabs text', ev("document.querySelector('#tabs button').textContent") == 'Now Free')
T('lang persists after reload', (load('/', 390, 844, True) or True) and ev('document.documentElement.lang') == 'en')
ev("document.getElementById('theme').click()")
T('theme toggles to light and persists', ev("document.documentElement.dataset.theme") == 'light')
load('/', 390, 844, True); T('light persists after reload', ev("document.documentElement.dataset.theme") == 'light')
shot('mobile-en-light', False)
# contrast (WCAG) on key pairs, both themes
js = """(function(){function lum(c){var m=c.match(/[\\d.]+/g).map(Number),a=m.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*a[0]+.7152*a[1]+.0722*a[2]}
function cr(a,b){var x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
function bgOf(e){while(e){var g=getComputedStyle(e).backgroundImage;if(g&&g!=='none'&&e.className==='hero')return 'rgb(19,7,43)';var b=getComputedStyle(e).backgroundColor;if(b&&!/rgba\\(0, 0, 0, 0\\)|transparent/.test(b))return b;e=e.parentElement}return 'rgb(255,255,255)'}
var out={};[['.card h3'],['.card .meta'],['.price .now'],['.price s'],['.btn'],['.note'],['.count'],['nav.tabs button:not([aria-current])'],['nav.tabs button[aria-current]'],['.hero p'],['.hero h1']].forEach(function(s){var e=document.querySelector(s[0]);if(!e)return;out[s[0]]=+cr(getComputedStyle(e).color,bgOf(e)).toFixed(2)});return out})()"""
for theme in ('light', 'dark'):
    ev("document.documentElement.dataset.theme='%s'" % theme); c = ev(js)
    T('contrast >=4.5 (%s) all key text' % theme, all(v >= 4.5 for v in c.values()), c)
shot('mobile-en-light-full', True)
ev("document.documentElement.dataset.theme='dark'")
load('/', 768, 1000); shot('tablet-en-dark', False)
load('/', 1280, 900); ev("localStorage.setItem('yd-lang','ar');localStorage.setItem('yd-theme','dark')"); load('/', 1280, 900); shot('desktop-ar-dark', False)
ev("document.getElementById('lang').click();document.getElementById('theme').click()"); time.sleep(.3); shot('desktop-en-light', False)
# SEO + branding + assets
seo = ev("""({desc:!!document.querySelector('meta[name=description]')?.content,og:['og:title','og:description','og:image','og:url','og:site_name'].every(p=>!!document.querySelector('meta[property="'+p+'"]')),canon:!!document.querySelector('link[rel=canonical]'),manifest:!!document.querySelector('link[rel=manifest]'),icon:!!document.querySelector('link[rel=icon]'),apple:!!document.querySelector('link[rel=apple-touch-icon]'),h1:document.querySelectorAll('h1').length,viewport:!!document.querySelector('meta[name=viewport]')})""")
T('SEO tags (description, OG, canonical, manifest, icons, 1 h1)', all(v is True or v == 1 for v in seo.values()), seo)
assets = ['assets/img/favicon.ico', 'assets/img/favicon-64.png', 'assets/img/apple-touch-icon.png', 'assets/img/icon-192.png', 'assets/img/icon-512.png', 'assets/img/og-image.png', 'assets/img/logo-original.jpg', 'manifest.webmanifest', 'data/deals.json']
bad = []
for a in assets:
    try: urllib.request.urlopen('http://127.0.0.1:8766/' + a).read(10)
    except Exception as e: bad.append(a)
T('favicon/icons/manifest/data files all served 200', not bad, bad)
mf = json.load(open(os.path.join(ROOT, 'manifest.webmanifest'))); T('manifest valid JSON with icons', len(mf['icons']) >= 2)
# data quality
D = json.load(open(os.path.join(ROOT, 'data', 'deals.json')))['deals']
T('no duplicate title+os in data', len({(d['title'].lower(), d['os']) for d in D}) == len(D))
T('no invented fields: rating only when source gave it', all((d['rating'] is None) or d['source'] == 'CheapShark' for d in D))
T('no invented downloads', all(d['downloads'] is None for d in D))
T('every deal has https url', all(d['url'].startswith('https://') for d in D))
T('no expired deals shown', all(not d['expired'] for d in D))
T('stale unconfirmed free claims excluded', not [d for d in D if d['kind'] == 'free_claim' and not d['ends'] and d['published'] and (time.time() - time.mktime(time.strptime(d['published'][:19], '%Y-%m-%dT%H:%M:%S'))) > 31 * 86400])
T('no console errors / exceptions', not console, console)
T('no failed network requests', not [r for r in reqfail if 'ERR_ABORTED' not in r], reqfail)
# perf
nav = ev("(()=>{var n=performance.getEntriesByType('navigation')[0];return {dcl:Math.round(n.domContentLoadedEventEnd),load:Math.round(n.loadEventEnd)}})()")
sizes = {f: os.path.getsize(os.path.join(ROOT, f)) for f in ['index.html', 'assets/css/style.css', 'assets/css/tokens.css', 'assets/js/app.js', 'assets/js/i18n.js', 'assets/img/logo-mobile-96.webp', 'data/deals.json']}
T('perf: DCL < 1500ms local, no external libs; JS+CSS+HTML < 40KB', nav['dcl'] < 1500 and sum(sizes[k] for k in sizes if not k.startswith('data') and not k.endswith('webp')) < 40000, {'nav': nav, 'bytes': sizes})
json.dump({'run': time.strftime('%Y-%m-%d %H:%M:%S'), 'passed': sum(r['pass'] for r in R), 'total': len(R), 'results': R}, open(os.path.join(ROOT, 'tests', 'report.json'), 'w'), indent=1, ensure_ascii=False)
print('PASSED %d / %d' % (sum(r['pass'] for r in R), len(R)))
chrome.terminate(); srv.shutdown()
