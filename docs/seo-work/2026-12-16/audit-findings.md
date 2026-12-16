# Revakalp SEO / AEO / GEO audit — findings

- **Status:** completed (read-only). Formal AEO/GEO claims and first-party performance metrics remain blocked (see Limitations).
- **Scope:** `https://revakalp.com` (Hostinger LiteSpeed static host serving `frontend/dist`), API host `https://revakalp-2461.onrender.com`, repository `main` @ `b44fedb` plus uncommitted working-tree changes as of 2026-12-16.
- **Evidence date:** all live fetches 2026-12-16 (curl, no JS execution). Repo evidence cites file paths.
- **Owner:** seo router (this work). Next destination: [action-plan.md](action-plan.md).

## How crawlers see the site today (fact)

| URL on revakalp.com | Status | Content-Type | Body |
| --- | --- | --- | --- |
| `/` | 200 | text/html | 7,222 B SPA shell |
| `/shop/saree`, `/product/abc`, `/heritage/kanjivaram` | 200 | text/html | **same** 7,222 B shell |
| `/this-does-not-exist` | 200 | text/html | same shell (soft 404) |
| `/sitemap.xml` | 200 | **text/html** | same shell, **not XML** |
| `/favicon.ico` | 200 | text/html | same shell |
| `/robots.txt`, `/llms.txt`, `/llms-full.txt` | 200 | text/plain | real files |
| `/branding/icons/favicon.ico` (declared icon) | 200 | image/x-icon | OK |
| `https://www.revakalp.com/` | 200 | text/html | duplicate host, no redirect |
| `http://revakalp.com/` | 301 → https apex | — | OK |

Cause: `frontend/public/.htaccess` rewrites every non-file path to `index.html`; no `sitemap.xml` exists in `public/`. The Express sitemap/robots/llms routes in `backend/src/routes/seo.routes.js` only answer on the Render host.

API host (`revakalp-2461.onrender.com`): `/sitemap.xml` returns valid XML with 126 URLs (20 static + 29 heritage + 77 products), but **every `<loc>` uses `https://revakalp-2461.onrender.com/...`**, which 404s there (`Cannot GET /`). `STOREFRONT_URL` is evidently unset on Render.

## Findings

Severity: **Critical** = blocks discovery/indexing of the catalog; **Important** = material ranking/consistency risk; **Minor** = backlog.

### C1 — No working XML sitemap for revakalp.com (Critical · seo-sitemap / seo-technical)
- Fact: `robots.txt` declares `Sitemap: https://revakalp.com/sitemap.xml`, which serves HTML. The only real sitemap lists URLs on the wrong host.
- Effect: search engines have no machine-readable inventory of the 77 product pages; Search Console will report the sitemap as unreadable/HTML.
- Fix direction: emit `dist/sitemap.xml` at build time with `revakalp.com` URLs (static host serves real files before the SPA rewrite), and set `STOREFRONT_URL=https://revakalp.com` on Render so the dynamic route is correct too.

### C2 — Every URL ships the homepage's title, description and canonical in raw HTML (Critical · seo-technical / seo-page)
- Fact: `frontend/index.html` hard-codes `<link rel="canonical" href="https://revakalp.com/">`, the homepage title/description and `og:url`. `frontend/src/utils/seo.js` rewrites these only after JavaScript runs.
- Effect (inference, documented behaviour): Google renders JS, but it treats a raw-HTML canonical that JS later changes as a conflicting signal, so product/heritage pages risk consolidation into `/`. Crawlers that do not execute JS (Bing often, and OAI-SearchBot, PerplexityBot, ClaudeBot are documented/observed as fetch-only) see 126 identical pages with no product name, price, description or heritage text. The `llms.txt` effort cannot compensate for HTML that contains nothing.
- Fix direction: build-time prerender — write `dist/<route>/index.html` per indexable route with the correct `<title>`, description, canonical, OG tags, JSON-LD and a server-visible text summary (product name, price, availability, description; heritage dossier text). The existing `.htaccess` already serves a real directory index before falling back to the SPA. Remove the hard-coded canonical from the shared shell.

### I1 — Soft 404s (Important · seo-technical)
- Fact: unknown paths return 200 with the homepage head; `frontend/src/pages/NotFound.jsx` sets `noindex` only via JS.
- Fix direction: with prerendering, ship a `dist/404.html` and `ErrorDocument 404 /404.html`; keep the SPA rewrite only for known route patterns, or accept JS `noindex` as the interim mitigation.

### I2 — Site positioning contradicts the live catalog (Important · seo-research / seo-content / seo-geo)
- Fact: live API returns **77 products, all `Lehenga`, 0 sarees**; `frontend/src/config/storefrontCategories.js` (L112) sets `STOREFRONT_LEHENGA_ONLY_MODE = true`; the homepage's JS title already says "Bridal & Celebration Lehengas".
- But the raw HTML title/description/keywords, `og:*`, `frontend/public/llms.txt`, `llms-full.txt`, the Organization schema description, and the Express `llms.txt` all lead with "handloom sarees… Maheshwari, Banarasi, Chanderi, Kanjivaram".
- Effect: any non-rendering crawler or AI answer engine describes Revakalp as a saree store with nothing purchasable in that category — an entity-accuracy and conversion problem, and the wrong head-term target.
- Needs owner decision **D1** (how long lehenga-only mode lasts) before rewriting.

### I3 — Sitemap includes empty/hidden and duplicate URLs (Important · seo-sitemap / seo-architecture)
- In lehenga-only mode `/shop/saree` client-redirects and `/shop/saree/all`, `/shop/indo-western/all`, `/shop/printed-tees/all` render a hidden-category state while declaring themselves canonical (`frontend/src/pages/shop/ProductListPage.jsx` (L304–313)).
- `/textile-atlas` renders the same page as `/heritage` (canonical → `/heritage`) but is listed separately.
- `/shipping-policy` and `/cancellation-refund-policy` are aliases (correctly canonicalised, not in the sitemap — fine).
- Fix direction: sitemap = only canonical, content-bearing URLs for the current mode; hidden categories get `noindex` until relaunched.

### I4 — `www` host serves a full duplicate (Important · seo-technical)
- Fact: `https://www.revakalp.com/` → 200, not 301. The canonical tag partially mitigates, but only once C2 is fixed would it point correctly per page.
- Fix direction: 301 `www` → apex in `.htaccess` (or Hostinger panel).

### I5 — AI-crawler groups in robots.txt unintentionally lift all Disallows (Important · seo-technical)
- Fact: per RFC 9309, a crawler obeys only its most specific `User-agent` group. The `OAI-SearchBot`, `PerplexityBot` and `ClaudeBot` groups contain only `Allow` lines, so those bots are permitted on `/cart`, `/login`, `/orders`, faceted `?sort=` URLs, etc.
- Fix direction: either delete those groups (they are already allowed by `*`) or repeat the Disallow lines inside them. Static file and Express route also diverge; keep one source.
- Note: your uncommitted change removes `/admin` from both robots files, consistent with moving the admin to a private path (`frontend/src/config/adminRoute.js`). That intent is preserved by every recommendation here.

### I6 — Rendering depends on a cross-origin API that may cold-start (Important · seo-technical, risk not measured)
- Fact: product data, settings and theme load from `revakalp-2461.onrender.com`. If Render is on an idle-sleep plan, Googlebot's renderer may time out and index an empty product shell. Not measured today (no Search Console URL Inspection access).
- Prerendering (C2) removes this dependency for indexing.

### M1 — Product structured data gaps (Minor · seo-schema / seo-commerce)
- `frontend/src/pages/shop/ProductDetailsPage.jsx` (L124–190) emits Product + Offer + MerchantReturnPolicy + BreadcrumbList (good, truthful to visible data). Missing for merchant listings: `shippingDetails`, `returnFees`/`returnMethod`, `priceValidUntil` optional. Only valuable once C2 makes the markup present in raw HTML.
- No Merchant Center feed exists; free listings would be the next commerce step after indexing is fixed.

### M2 — Opaque product URLs (Minor, deferred · seo-architecture)
- `/product/6b04b1aabf66275da81cf386`. A descriptive slug helps users and snippets slightly; changing URLs is a migration. Defer until the catalog is indexed and query data exists.

### M3 — Bundle weight (Minor · seo-technical, CWV field data unknown)
- `dist/assets/index-*.js` 828 KB and `FabricStudy-*.js` 888 KB (uncompressed). Verify FabricStudy (three.js) loads only on heritage pages and check field CWV in Search Console before acting.

### M4 — Small hygiene items (Minor)
- `/favicon.ico` at root returns HTML; the declared `<link rel="icon">` works, so Google is fine — copy the icon to root for other clients.
- `site.webmanifest` served as `text/plain`; add `AddType application/manifest+json .webmanifest`.
- `<meta name="keywords">` is ignored by Google; harmless.
- `og:image` in raw HTML is relative; use an absolute URL.

## Checks that passed
- HTTPS redirect, favicon declared and resolving, 1200×630 OG image resolving, `lang="en"`, `robots` meta allows indexing with `max-image-preview:large`.
- Every storefront `<img>` (27) has an `alt` attribute.
- Per-route JS titles/descriptions/canonicals exist for all public pages; NotFound is `noindex`; transactional/account paths are disallowed for `*`.
- NAP is consistent across Organization schema, `llms.txt` and page copy (Rajendra Nagar, Indore 452012; +91 91096-76562).
- Truthful Product schema tied to visible price/stock; `aggregateRating` only when reviews exist.

## Query ownership — provisional (seo-research)
No Search Console or keyword-volume data was available, so these are qualitative query families from catalog and site evidence; volumes are **unverified**.

| Track | Query family (en-IN) | Owning page today |
| --- | --- | --- |
| Head-term leadership | bridal lehenga / designer lehenga online India | `/shop/lehenga/all` (needs server-visible content + category copy) |
| Head-term leadership | lehenga shop in Indore / bridal lehenga Indore | `/` + `/contact` (+ Google Business Profile) |
| Near-term | specific product names/colours ("ruby gold bridal lehenga") | `/product/:id` — blocked by C1/C2 |
| Near-term | brand "Revakalp" navigational | `/` — currently shows saree-first copy (I2) |
| Informational / AEO | "what is Paithani / Kanjivaram / Maheshwari saree" | `/heritage/:slug` (29 dossiers) — blocked by C2 |

The head-term track (national "bridal lehenga") competes against marketplaces and large brands; it stays a required strategic target, sequenced after indexing is fixed and backed by category content, local authority and reviews.

## Limitations
- No Google Search Console, Bing Webmaster Tools, GA4 or CWV field data: indexation status and real traffic are unknown.
- No AI-engine observations or pinned Research Pack: no claim is made about current AI-answer mentions or citations.
- No backlink data or Google Business Profile access.
- Rendered-DOM review was done from source code, not a headless render of each URL.
