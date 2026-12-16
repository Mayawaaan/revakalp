# Performance optimization — round 2

- **Status:** `implemented-locally` (not committed, not deployed). Authorized by the owner's request to "optimize and apply best practice like pre-rendering".
- **Evidence date:** 2026-12-16. Lighthouse could not be run in this environment, so figures are direct byte measurements, not lab scores. No field CWV data exists (no Search Console).

## What was measured
| Item | Before | After |
| --- | --- | --- |
| Product photo, card size (4 samples) | 12.4 MB originals | 409 KB (Cloudinary `f_auto,q_auto,c_limit,w_480`) |
| Product photo, detail size | ~3 MB each | ~200–260 KB at 800w (srcset up to 1440w) |
| Category/saree tiles (11) | 32 MB PNG | 2.4 MB WebP, same 1080×1920 resolution |
| Main JS bundle | 845 KB / 281 KB gzip | 678 KB / 222 KB gzip (−21%) |
| Text compression, asset caching | Brotli + 1-year immutable (already good) | unchanged |

## Changes
- `frontend/src/utils/image.js` (new): Cloudinary URL helper (format/quality/width) and responsive `srcset`/`sizes`; non-Cloudinary URLs pass through.
- Applied to product cards (via `ImageWithFallback`, so the owner's in-progress `ProductCard.jsx` edits were not touched), the product page (main image `fetchpriority="high"`, thumbnails, lightbox), search, cart, checkout summary, orders, tracking, past editions, campaign banner and review avatars.
- Tiles converted to WebP; PNG masters moved to `frontend/design-assets/` (kept in the repo, no longer deployed); 44 references updated.
- Heritage dossiers and India map paths moved out of the main bundle: `hooks/useHeritageTraditions.js` loads them on demand in the mega menu, mobile nav and search; full-catalog-only home sections are lazy.
- Generated product pages preload the main image with the same `srcset` the app requests; `og:image` is a 1200px JPEG instead of the 3 MB original.
- HTML `Cache-Control: no-cache` (was `no-store`), which keeps the back/forward cache usable; `preconnect` to Cloudinary.

## Verification
- Build OK; generated-page validator 0 errors across 120 URLs; product pages carry the image preload.
- Headless Chrome against live data: listing 154/154, product 14/14 and home 28/28 Cloudinary images optimized with `srcset`; home uses the WebP tile; React replaces the generated summary.
- ESLint clean on all changed files.

## Full pre-rendering (owner approved 2026-12-16)
- `frontend/scripts/prerender.mjs` (new, runs last in `npm run build`): loads all 120 sitemap URLs in the local Chrome/Edge (`puppeteer-core`, no browser download) against the live API, with reduced motion and capture mode, and writes each page's real rendered markup into its HTML. Writes to the live API are blocked during capture. Any page that fails a check keeps its text summary. `SKIP_PRERENDER=1` skips the step; `CHROME_PATH` picks the browser.
- `src/utils/prerender.js` + `main.jsx`: on a pre-rendered page the app mounts in a hidden layer beside the static markup and swaps in once it has rendered the same content and settled (or on first click/keypress, or after 6 s).
- Intro curtain skipped on pre-rendered visits and during capture; cookie banner and promo popup never baked in (they still appear normally once the app takes over).
- The store theme is written into `<html data-theme-default>` at build time, so first-time visitors are no longer hidden behind the `theme-pending` rule while `/api/settings` loads.

### Verification
- Build: 120/120 pages captured in 131 s; validator 0 errors (one title/canonical each, valid JSON-LD, real `#main-content` markup, no summary, no route fallback, no scripts in captured markup, theme baked in).
- Sizes: product page ~13 KB gzip; lehenga listing 543 KB raw / 26 KB gzip.
- First-visit test (mobile viewport, normal motion, empty storage) on home, a product and a heritage page: content visible with JavaScript disabled and within 400 ms with it enabled, in the store theme; no curtain; one `#root` after swap (1.7–2.6 s); no console errors. Screenshot at 400 ms matches the final page except the cookie banner, which appears as designed.
- ESLint clean.

### Trade-offs
- `npm run build` now takes ~2.5 minutes and needs Chrome/Edge and a reachable API.
- Prices and stock in the static markup are as of the build; the live app re-renders with current data within seconds. Rebuild after catalog changes.
- Until the swap (normally under 3 s), buttons in the static page are inert; links work.

## Not done (backlog)
- GSAP (~27 KB gzip) still loads on every page through the reveal/smooth-scroll hooks.
- Google Fonts CSS is render-blocking (5 EB Garamond + 4 Inter styles); self-hosting or trimming weights would help.
- Render API cold starts delay product data; a paid instance or keep-alive is an infrastructure choice.
- Tile and other non-hashed files are cached for a year as `immutable`: rename the file when replacing artwork.
