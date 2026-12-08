# YUSUF DEAL (local build v0.1.0)

Static site for GitHub Pages. UI is separate from the data engine.

- `index.html`, `assets/` : UI (vanilla HTML/CSS/JS, bilingual AR/EN, RTL/LTR, dark/light)
- `assets/css/tokens.css` : central color/typography/spacing tokens (change brand in one place)
- `data/deals.json` : what the UI reads. `data/rejected.json` : offers the engine refused to show, with the reason
- `engine/normalize.py` : adapters (GamerPower, CheapShark, Epic) -> unified schema -> dedupe -> expiry/stale checks.
  Add a source = add one adapter function and list it in `ADAPTERS`. No UI change needed.
- `tests/run_tests.py` : headless Chrome tests, writes `tests/report.json` and screenshots
- `OPEN_SOURCE_CREDITS.md` : licenses and terms

Run locally: `python3 -m http.server 8000` then open http://localhost:8000
Refresh data: fetch the raw JSON (see docs/DATA_SOURCES.md), then `python3 engine/normalize.py`.

Not done yet (needs approval): GitHub repo, push, Actions (scheduled refresh), publish.
