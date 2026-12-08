# Data sources

Raw fetches (public, no keys; send a descriptive User-Agent to CheapShark):
- GamerPower: `https://www.gamerpower.com/api/giveaways?platform=pc|android|ios&type=game`
- CheapShark: `https://www.cheapshark.com/api/1.0/deals?storeID=1&onSale=1&sortBy=Deal%20Rating&pageSize=60`
- Epic: `https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US&allowCountries=US`

Quality rules in `engine/normalize.py`:
1. Duplicates (same normalized title + OS) are merged; the better deal wins and the other source is noted.
2. Past `ends` date: dropped. Free claim with no end date and no update for 30+ days: dropped as unconfirmed (see `data/rejected.json`).
3. No rating, download count or developer unless the source supplied it.
4. Links must be https. CheapShark links keep its redirect, as its terms ask.
5. Price history and per-country price differences: not built yet (needs a scheduled job, which needs Actions approval). Today every price is the US store price and is labeled so.

## v0.2.0 additions
- Apple (applemarketingtools RSS top-paid + iTunes Lookup API): official Apple endpoints, no key. Limit about 20 calls/min, we batch lookups. Apple gives no price history, so a drop is reported only when our own price-history.json shows a higher earlier price. Until history builds up, no iOS deal appears (empty state is honest).
- Deal RSS feeds (Slickdeals, mydealz, Dealabs, Chollometro): used only for headline candidates in data/candidates.json. Never shown on the site and never counted as verified. Titles and links only, with attribution.
- Link check (engine/check_links.py): ok / broken / unverifiable. Cloudflare answers scripted checks with 403 on CheapShark and GamerPower redirect links, so those are "unverifiable", not broken. Only broken links are dropped.

## Automatic refresh (v0.3.0)
Hourly (minute 23 UTC) GitHub Action. One request per endpoint per run, descriptive User-Agent with the site URL. GamerPower: attribution kept on site. CheapShark: its redirect links are used. Epic's endpoint is undocumented and may change. Link checking is not run in CI (too many requests); it runs manually. A commit is made only when deals, price history or candidates changed.
