# Implementation receipt — Phase 1 + mode-tied copy

- **Status:** `implemented-locally`. Release (deploy to Hostinger/Render) and provider operations (Search Console/Bing submission) are **not authorized** and not done.
- **Authorization:** owner approved local implementation on 2026-12-16 ("ok") after D1 (sarees return after the photoshoot).
- **Decision/plan:** [action-plan.md](action-plan.md) actions A1, A3, A4, A5, B1, B2. A2 (set `STOREFRONT_URL` on Render) needs the owner's Render dashboard.
- **Candidate:** working tree on `main` @ `b44fedb`, `gitDirty=1`. Uncommitted owner work (admin route hiding) was preserved; robots.txt and `seo.routes.js` edits build on it and keep `/admin` absent.

## Changed files

| File | Change |
| --- | --- |
| `frontend/scripts/build-seo.mjs` (new) | Post-build step: per-route HTML in `dist/_pages/`, home in `dist/index.html`, `app-shell.html`, `404.html`, `sitemap.xml`, and resolved `llms*.txt` mode blocks. Loads the app's own modules through Vite. |
| `frontend/package.json` | `build` = `vite build && node scripts/build-seo.mjs` |
| `frontend/src/config/seoCopy.js` (new) | Mode-dependent home/brand copy keyed to `STOREFRONT_LEHENGA_ONLY_MODE` |
| `frontend/src/utils/seo.js` | Uses shared copy; exports `resolveAbsoluteUrl`; new `buildProductSchema` (absolute image URLs) |
| `frontend/src/pages/shop/ProductDetailsPage.jsx` | Uses `buildProductSchema` (same output, now shared with the prerender) |
| `frontend/src/pages/home/Home.jsx` | Uses `HOME_SEO` |
| `frontend/src/pages/shop/ProductListPage.jsx` | `noindex` for hidden (lehenga-only) and men's coming-soon categories |
| `frontend/src/data/faqs.js` (new), `pages/footer/FAQ.jsx` | FAQ list moved to data module (unchanged content) |
| `frontend/index.html` | Removed hard-coded canonical and `og:url`; neutral default title/description; absolute OG/Twitter image |
| `frontend/public/.htaccess` | www→apex 301; trailing-slash 301; `/textile-atlas`→`/heritage` 301; prerendered-page rewrite via `%{DOCUMENT_ROOT}/_pages`; app shell for client-only routes; real 404 via `/404.html`; `_pages/` blocked; manifest MIME; no-cache for all `.html` |
| `frontend/public/robots.txt` | AI crawlers merged into the `*` group so account/checkout Disallows apply to them |
| `frontend/public/llms.txt`, `llms-full.txt` | Mode markers around catalog-dependent lines |
| `frontend/public/favicon.ico` (new) | Copy of the brand favicon at the root |
| `backend/src/routes/seo.routes.js` | Serves built `sitemap.xml`/`robots.txt`/`llms.txt` when `frontend/dist` exists; fallback sitemap drops `/textile-atlas`, `/shop`, `/shop/saree` and lists category pages only when they have products; robots mirrors the static file |
| `backend/server.js` | Storefront fallback mirrors `.htaccess` (prerendered pages, app shell, 404, redirects, `_pages` blocked) |

## Local acceptance (2026-12-16)

- `npm run build`: `mode=lehenga-only · 120 pages (77 products, 29 heritage)`.
- Generated-file validator: 120 sitemap URLs, all `https://revakalp.com`; no hidden-category, `/shop` or `/textile-atlas` URLs; every URL has a file with exactly one title, description, canonical (equal to its URL) and `og:url`; all JSON-LD parses; every page loads the same app entry bundle; `app-shell.html` has no canonical; `404.html` is `noindex`; no mode markers remain in `llms*.txt`. **0 errors.**
- Local Express harness with identical fallback logic: `/`, `/heritage/kanjivaram`, product → 200 with their own titles; trailing slash and `/textile-atlas` → 301; unknown product ID and `/cart` → 200 app shell; `/nonsense-page`, `/heritage/nope`, admin path → 404 (app still boots); `/_pages/faq.html` → 404; `/sitemap.xml` → `application/xml`.
- Headless Chrome: React mounts and replaces the prerendered summary on product, heritage and 404 pages; the JS canonical and robots tags apply. The admin path renders your NotFound guard for signed-out visitors, so the 404 status matches it.
- ESLint on changed files: clean. Backend `npm test`: 30/30 pass.

## Not verified locally
- `.htaccess` on Hostinger LiteSpeed (no local LiteSpeed). If `%{DOCUMENT_ROOT}` does not resolve to the deployed folder, the prerender rule is skipped and the site behaves as before (SPA shell); check after deploy.
- The real API from a localhost origin (CORS), so product data was not shown in the headless render. That doesn't affect the generated HTML, which is built from the API at build time.

## Rollback
Revert the listed files (or restore `frontend/public/.htaccess` alone to fall back to the old SPA behaviour on Hostinger). `dist/` is a build output and is not tracked.

## Post-deploy verification (when release is authorized)
No-JS `curl` of `/`, `/shop/lehenga/all`, one product, one heritage page, `/faq`; `www`→301; made-up URL→404; `/sitemap.xml` is `application/xml` with 120 URLs; `/_pages/faq.html`→404; robots.txt body matches the repo. Then submit the sitemap in Search Console/Bing (separate authorization).
