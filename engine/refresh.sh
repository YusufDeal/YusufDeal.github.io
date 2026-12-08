#!/usr/bin/env bash
# Refresh data. Commits (and pushes) only if the real data changed. Used by the GitHub Action; safe to run locally with PUSH=0.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 engine/fetch.py >/dev/null
python3 engine/normalize.py
# Official Brand Deals runs on its own: if it fails, the main deals still publish and the failure is logged
python3 engine/brands.py || echo "brands engine failed (main deals unaffected)"
# Coupons registry probe: own data file, own failure domain
python3 engine/coupons.py || echo "coupons probe failed (deals unaffected)"
changed=$(python3 - << 'PY'
import json, subprocess
def head(p):
    try: return json.loads(subprocess.check_output(['git', 'show', 'HEAD:' + p], stderr=subprocess.DEVNULL))
    except Exception: return None
def now(p): return json.load(open(p))
def core(p, d):
    if isinstance(d, dict) and (p.endswith('deals.json') or p.endswith('brands.json')): d = {k: v for k, v in d.items() if k != 'generated'}
    if isinstance(d, dict) and p.endswith('coupons.json'):
        d = dict(d); d.pop('generated', None)
        d['sources'] = [{k: v for k, v in s.items() if k not in ('checked_at', 'http')} for s in d.get('sources', [])]
    return d
diff = [p for p in ('data/deals.json', 'data/price-history.json', 'data/source-report.json', 'data/deal-history.json', 'data/brands.json', 'data/coupons.json') if core(p, head(p)) != core(p, now(p))]
print(' '.join(diff))
PY
)
if [ -z "$changed" ]; then
  echo "no data change: nothing to commit"
  git checkout -- data 2>/dev/null || true
  exit 0
fi
echo "changed: $changed"
n=$(python3 -c "import json;print(json.load(open('data/deals.json'))['count'])")
python3 engine/prerender.py || echo "prerender failed (page still works via scripts)"
git add data index.html
git -c user.name="yusufdeal-bot" -c user.email="yusufdeal-bot@users.noreply.github.com" commit -q -m "data: refresh deals ($n deals) $(date -u +%Y-%m-%dT%H:%MZ)"
if [ "${PUSH:-1}" = "1" ]; then git push -q; fi
