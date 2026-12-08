# Deployment readiness (local, v0.2.1)
Status: NOT deployed. No repo, push, Actions or publish without explicit approval.

## Checked and passing
- UI tests 40/40, engine tests 9/9.
- SEO: lang, dir, title, description, viewport, canonical, OG image, favicon, manifest, h1, robots.txt, sitemap.xml, 404.html, .nojekyll. All images have alt.
- Security: strict CSP meta (script-src 'self', no inline scripts or handlers, connect-src 'self'), no API keys or secrets in code (scan done; matches were CSS "tokens" and API text only), links go through a safeUrl check, innerHTML only on a static translated string.
- Cost: zero. All sources free, no keys.

## Not verified / risks
- 64 of 67 deal links are "unverifiable" (Cloudflare 403 on scripted checks); 3 confirmed 200; 0 broken. Not checked by hand.
- No iOS deals yet: Apple gives no price history, so drops appear only after our own history builds.
- Canonical/OG/sitemap point to https://YusufDeal.github.io/, which does not exist until the repo is created.
- Lighthouse and real-device mobile tests not run. CSP not verified on GitHub Pages (meta tag only; no response headers there).
- Data refresh needs GitHub Actions (cron) after approval, within free limits.
- Pushing needs a user-issued fine-grained token.
