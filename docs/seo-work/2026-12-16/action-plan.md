# Revakalp SEO action plan and decision record

- **Status:** D1 decided 2026-12-16; D2 approved 2026-12-16. Phase 1 + B1/B2 implemented locally (see implementation.md); release and provider operations not authorized.
- **Source findings:** [audit-findings.md](audit-findings.md) (2026-12-16).
- **Decision owner:** site owner (Revakalp). Implementation owner: frontend/backend developer. Release owner: whoever deploys `frontend/dist` to Hostinger and the backend to Render.
- **Authorization state:** implementation **authorized and done locally**; release **not authorized**; provider operations (Search Console / Bing sitemap submission) **not authorized**.

## Owner decisions needed

- **D1 — Positioning while lehenga-only mode is on. DECIDED 2026-12-16 by owner:** lehenga-only is temporary; sarees return once product photography is done (no fixed date). Consequences:
  - Current copy leads with bridal & celebration lehengas and mentions that sarees are returning; it does not claim saree stock.
  - Saree / indo-western / printed-tees URLs are kept unchanged (no redirects or deletions), excluded from the sitemap and `noindex` only while hidden.
  - All mode-dependent SEO output (default title and description, `llms.txt`, sitemap inventory, category `noindex`) is generated from `STOREFRONT_LEHENGA_ONLY_MODE`, so a saree relaunch is: flip the flag → rebuild → resubmit the sitemap.
  - The 29 heritage dossiers are indexed now, so they build visibility ahead of the saree relaunch; the saree head-term track becomes a relaunch track rather than a dropped target.
- **D2 — Implementation scope.** Approve the Phase 1 changes below for local implementation. They touch `robots.txt` and the shared HTML shell, which overlap your uncommitted admin-route work, so that work should be committed first or included deliberately.

## Phase 1 — make the catalog discoverable (Critical, no D1 dependency)

| # | Action | Files | Acceptance | Rollback |
| --- | --- | --- | --- | --- |
| A1 | Build-time `sitemap.xml` with `https://revakalp.com` URLs: canonical content-bearing static routes, 29 heritage slugs, active products with `lastmod` (fetched from the API at build). Excludes hidden categories and `/textile-atlas`. | new `frontend/scripts/build-seo.mjs`, `package.json` `build` script | `dist/sitemap.xml` is valid XML; every `<loc>` is on revakalp.com; live returns `application/xml` | Delete the file and revert the script |
| A2 | Set `STOREFRONT_URL=https://revakalp.com` on Render; apply the same URL filter to the Express route | Render env, `seo.routes.js` | API-host sitemap `<loc>`s use revakalp.com | Unset the env var |
| A3 | Build-time per-route HTML: `dist/<route>/index.html` with correct title, description, canonical, OG and JSON-LD, plus a server-visible text summary, for every sitemap URL. Remove the hard-coded canonical/`og:url` from the shared shell. | `build-seo.mjs`, `index.html` | `curl` (no JS) of a product URL shows its name, price and own canonical; SPA still hydrates and navigates normally | Revert the build step; `.htaccess` falls back to the SPA shell |
| A4 | `www` → apex 301; real 404 via `dist/404.html` + `ErrorDocument`; `.webmanifest` MIME; root `favicon.ico` | `.htaccess`, `public/` | `www` → 301; a made-up path → 404; manifest content type is `application/manifest+json` | Revert `.htaccess` |
| A5 | robots.txt: drop the Allow-only AI-bot groups (already covered by `*`) or copy the Disallows into them; make static and Express bodies identical; keep `/admin` absent per your change | `public/robots.txt`, `seo.routes.js` | One crawl policy; account paths disallowed for every named bot | Revert the file |

Order: A1+A2 → A3 → A4/A5 (independent). Verification after release: no-JS fetch of 5 sample URLs (home, category, product, heritage, policy), sitemap fetch, and robots parse.

## Phase 2 — align message with catalog (Important, D1 decided)

- **B1** Generate the static/default title, description, OG copy, `llms.txt`, `llms-full.txt` and the Organization description per mode: in lehenga-only mode, lead with lehengas and add "regional handloom sarees returning soon"; in full mode, use the current saree-inclusive copy. The heritage textiles remain the editorial pillar in both.
- **B2** `noindex` + sitemap exclusion for hidden categories, derived from `STOREFRONT_LEHENGA_ONLY_MODE`; both reverse automatically when the flag flips.
- **B5 (saree relaunch checklist)** Flip the flag → rebuild (the sitemap, prerendered pages and `llms.txt` regenerate) → deploy → no-JS spot-check of `/shop/saree/all` and one saree product → resubmit the sitemap in Search Console/Bing (provider operation) → add internal links from each heritage dossier to its matching saree type.
- **B3** Add 150–300 words of genuine category copy to `/shop/lehenga/all` (fabrics, occasions, sizing/alterations, Indore boutique fittings): this is the head-term landing page.
- **B4** Product schema: add `shippingDetails` and `returnFees`/`returnMethod` matching the Delivery and Returns pages.

## Phase 3 — measurement and authority (needs access)

- **C1** Verify revakalp.com in Google Search Console and Bing Webmaster Tools; submit the sitemap (provider operation, separate authorization). Baseline indexed pages, queries and CWV 2–4 weeks after Phase 1 ships.
- **C2** Google Business Profile for the Rajendra Nagar boutique: categories "Bridal shop" and "Clothing store", photos, hours that match the site, and a reviews request flow.
- **C3** Optional: Merchant Center free listings from the product API once product pages index.
- **C4** Optional: an AI-visibility baseline (brand + "bridal lehenga Indore" prompts) after B1 ships, so the before/after message change can be observed. This shows drift only; it is not causal proof.

## Deferred / backlog
- Descriptive product slugs (needs a redirect plan; revisit with query data).
- Bundle/CWV work pending field data.
- Owner-defined Markdown discovery profile (`/sitemap.md`, `.md` page mirrors): offered and not required. Revisit after A3, because the prerender step can emit those mirrors cheaply from the same data.

## Status model
Nothing is `implemented-locally` yet. Shipping Phase 1 proves delivery only; indexing and ranking stay `provider-outcome-pending` until they show up in Search Console.
