# Changelog
## 0.1.0 (2026-12-08, local only)
- Brand: official logo kept unaltered; derived icons, favicon, OG image; token-based design system.
- UI: 11 sections, 8 filters, bilingual, dark/light, mobile first.
- Engine: 3 adapters, dedupe, expiry and stale checks.
- Tests: 40/40 local checks (tests/report.json).

## 0.2.0 (local)
- Apple iTunes adapter, RSS candidates, link checker, engine/fetch.py.
- tests/test_engine.py (9 tests, synthetic inputs in /tmp only).

## 0.2.1 (local)
- SEO files (robots, sitemap, 404, .nojekyll), CSP, removed inline script/handler. docs/READINESS_REPORT.md.

## 0.3.0
- Hourly GitHub Action (.github/workflows/refresh.yml) runs engine/refresh.sh: fetch, normalize, commit only if data changed. No keys, stdlib only.
