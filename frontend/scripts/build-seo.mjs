/**
 * Post-build SEO step (runs after `vite build`, see package.json "build").
 *
 * Writes into dist/:
 *   - index.html              homepage with its own head tags and a crawlable text summary
 *   - _pages/<route>.html     the same for every other indexable route (served by .htaccess /
 *                             backend/server.js without exposing the _pages/ folder)
 *   - app-shell.html          neutral SPA shell for client-only routes (cart, new products, ...)
 *   - 404.html                SPA shell served with a real 404 status for unknown URLs
 *   - sitemap.xml             canonical, content-bearing revakalp.com URLs only
 *   - llms.txt, llms-full.txt mode blocks resolved from STOREFRONT_LEHENGA_ONLY_MODE
 *
 * Mode-dependent copy and the category inventory come from the app's own modules
 * (loaded through Vite), so flipping STOREFRONT_LEHENGA_ONLY_MODE and rebuilding
 * updates every surface together. React still renders the full page in the browser;
 * the prerendered summary is replaced as soon as the app mounts.
 *
 * Env: SEO_SKIP_PRODUCTS=1 builds without fetching products (sitemap/pages omit them).
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, loadEnv } from "vite";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const PAGES_DIR = path.join(DIST, "_pages");
const RENDER_API_URL = "https://revakalp-2461.onrender.com";

// ---------------------------------------------------------------- helpers
const esc = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const jsonLdScript = (data) =>
  data
    ? `<script type="application/ld+json" id="revakalp-jsonld">${JSON.stringify(
        Array.isArray(data) ? { "@context": "https://schema.org", "@graph": data } : data
      ).replace(/</g, "\\u003c")}</script>`
    : "";

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

function resolveApiBase() {
  const env = loadEnv("production", ROOT, "");
  const raw = String(env.VITE_API_URL || "")
    .trim()
    .replace(/^['"]+|['"]+$/g, "")
    .replace(/\/+$/, "");
  if (!raw || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(raw)) return RENDER_API_URL;
  return raw;
}

async function fetchProducts(apiBase) {
  if (process.env.SEO_SKIP_PRODUCTS === "1") {
    console.warn("[build-seo] SEO_SKIP_PRODUCTS=1: building without product pages.");
    return [];
  }
  // Wait between attempts so a cold-starting or rate-limited API can recover. On 429
  // the server's Retry-After is honoured, capped so a build never stalls indefinitely.
  const MAX_ATTEMPTS = 4;
  const MAX_RATE_LIMIT_WAIT_MS = 11 * 60_000;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    let waitMs = 5_000 * attempt;
    try {
      const res = await fetch(`${apiBase}/api/products`, {
        signal: AbortSignal.timeout(90_000),
      });
      if (res.status === 429) {
        const retryAfter = Number(res.headers.get("retry-after"));
        if (Number.isFinite(retryAfter) && retryAfter > 0) {
          waitMs = Math.min((retryAfter + 2) * 1000, MAX_RATE_LIMIT_WAIT_MS);
        }
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const list = Array.isArray(data) ? data : data?.products;
      if (!Array.isArray(list)) throw new Error("unexpected /api/products shape");
      return list;
    } catch (err) {
      lastError = err;
      console.warn(`[build-seo] product fetch attempt ${attempt} failed: ${err.message}`);
      if (attempt < MAX_ATTEMPTS) {
        console.warn(`[build-seo] retrying in ${Math.round(waitMs / 1000)}s...`);
        await sleep(waitMs);
      }
    }
  }
  throw new Error(
    `[build-seo] could not load products from ${apiBase}/api/products (${lastError?.message}). ` +
      "Re-run when the API is awake, or set SEO_SKIP_PRODUCTS=1 to build without product pages."
  );
}

// ---------------------------------------------------------------- app modules
const vite = await createServer({
  root: ROOT,
  configFile: path.join(ROOT, "vite.config.js"),
  mode: "production",
  logLevel: "error",
  appType: "custom",
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
});

let copy, cats, heritage, seo, faqData, img;
try {
  copy = await vite.ssrLoadModule("/src/config/seoCopy.js");
  cats = await vite.ssrLoadModule("/src/config/storefrontCategories.js");
  heritage = await vite.ssrLoadModule("/src/data/heritageTraditions.js");
  seo = await vite.ssrLoadModule("/src/utils/seo.js");
  faqData = await vite.ssrLoadModule("/src/data/faqs.js");
  img = await vite.ssrLoadModule("/src/utils/image.js");
} finally {
  await vite.close();
}

const ORIGIN = copy.SITE_ORIGIN;
const LEHENGA_ONLY = cats.STOREFRONT_LEHENGA_ONLY_MODE;
const TRADITIONS = heritage.HERITAGE_TRADITIONS;
const abs = (p) => seo.resolveAbsoluteUrl(ORIGIN, p);

const apiBase = resolveApiBase();

// Current store theme, baked into <html> so first-time visitors see pre-rendered
// pages immediately (index.html's boot script uses it until /api/settings answers).
async function fetchThemeDefaults() {
  try {
    const res = await fetch(`${apiBase}/api/settings`, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) return null;
    const data = await res.json();
    if (!/^[a-z-]+$/.test(String(data?.themeScheme || ""))) return null;
    return { scheme: data.themeScheme, mode: data.themeMode === "dark" ? "dark" : "light" };
  } catch {
    return null;
  }
}
const themeDefaults = await fetchThemeDefaults();
if (!themeDefaults) console.warn("[build-seo] could not read store theme; first visits will wait for /api/settings.");
const products = (await fetchProducts(apiBase)).filter(
  (p) => p && p.status !== "draft" && cats.isStorefrontVisibleProduct(p)
);

// ---------------------------------------------------------------- page bodies
const NAV_LINKS = [
  ["/", "Home"],
  ...cats.ACTIVE_STOREFRONT_CATEGORIES.map((c) => [c.allRoute, c.label]),
  ["/heritage", "Indian Textile Atlas"],
  ["/about", "About"],
  ["/contact", "Contact"],
  ["/faq", "FAQ"],
];

const FOOTER_LINKS = [
  ["/delivery-information", "Delivery"],
  ["/returns-exchanges", "Cancellation & No-Return Policy"],
  ["/privacy-policy", "Privacy Policy"],
  ["/terms-conditions", "Terms & Conditions"],
  ["/grievance-redressal", "Grievance Redressal"],
];

const linkList = (links) =>
  `<ul>${links.map(([href, label]) => `<li><a href="${esc(href)}">${esc(label)}</a></li>`).join("")}</ul>`;

function imgTag(url, alt, opts) {
  const r = img.responsiveImageProps(url, opts);
  return `<img src="${esc(r.src)}"${r.srcSet ? ` srcset="${esc(r.srcSet)}" sizes="${esc(r.sizes)}"` : ""} alt="${esc(alt)}" fetchpriority="high">`;
}

// Same URL set the React product page requests, so the preload is reused rather than duplicated.
function imagePreload(url) {
  if (!url) return "";
  const r = img.responsiveImageProps(abs(url), img.PRODUCT_HERO_IMAGE);
  return `<link rel="preload" as="image" href="${esc(r.src)}"${
    r.srcSet ? ` imagesrcset="${esc(r.srcSet)}" imagesizes="${esc(r.sizes)}"` : ""
  } fetchpriority="high" />`;
}

const productCard = (p) =>
  `<li><a href="/product/${esc(p._id)}">${esc(p.name)}</a> — ${esc(inr(cats.getEffectivePrice(p)))}</li>`;

function frame(inner, breadcrumbs = []) {
  const crumbs = breadcrumbs.length
    ? `<nav aria-label="Breadcrumb"><ol>${breadcrumbs
        .map(([href, label]) =>
          href ? `<li><a href="${esc(href)}">${esc(label)}</a></li>` : `<li>${esc(label)}</li>`
        )
        .join("")}</ol></nav>`
    : "";
  return `<div data-prerender>
<header><a href="/"><strong>REVAKALP</strong></a> — Weaving Life Into Time<nav aria-label="Primary">${linkList(
    NAV_LINKS
  )}</nav></header>
${crumbs}
<main>${inner}</main>
<footer><p>Revakalp, 117-B, Rajendra Nagar, Indore, Madhya Pradesh 452012 · Mon–Sat 10:30 AM – 8:30 PM · +91 91096-76562 · contact@revakalp.com</p>${linkList(
    FOOTER_LINKS
  )}</footer>
</div>`;
}

const PRERENDER_STYLE = `<style id="prerender-style">[data-prerender]{max-width:60rem;margin:0 auto;padding:2rem 1.25rem;font-family:Inter,system-ui,sans-serif;line-height:1.6;color:#1f1a17}[data-prerender] ul,[data-prerender] ol{padding-left:1.25rem}[data-prerender] nav ul,[data-prerender] nav ol{display:flex;flex-wrap:wrap;gap:.75rem;list-style:none;padding:0}[data-prerender] img{max-width:100%;height:auto}[data-prerender] h1{font-family:"EB Garamond",Georgia,serif}</style>`;

// ---------------------------------------------------------------- route inventory
/** @type {Array<{path:string,title?:string,description:string,ogImage?:string,ogType?:string,jsonLd?:any,body:string,lastmod?:string,preloadImage?:string}>} */
const routes = [];

// Home
routes.push({
  path: "/",
  title: copy.HOME_SEO.title,
  description: copy.HOME_SEO.description,
  jsonLd: [seo.buildOrganizationSchema(ORIGIN), seo.buildWebSiteSchema(ORIGIN)],
  body: frame(`<h1>REVAKALP — ${esc(copy.HOME_SEO.title)}</h1>
<p>${esc(copy.BRAND_DESCRIPTION)}</p>
<h2>Shop</h2>${linkList(cats.ACTIVE_STOREFRONT_CATEGORIES.map((c) => [c.allRoute, c.label]))}
${products.length ? `<h2>Latest pieces</h2><ul>${products.slice(0, 12).map(productCard).join("")}</ul>` : ""}
<h2>Indian Textile Atlas</h2><p><a href="/heritage">Regional handloom traditions from all ${TRADITIONS.length} states</a></p>`),
});

// Category listing pages that are live in the current mode (mirrors ProductListPage title logic)
for (const cat of cats.ACTIVE_STOREFRONT_CATEGORIES) {
  const pageTitle = cat.id.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const items = products.filter((p) => cats.matchesCategory(p, cat.id));
  routes.push({
    path: cat.allRoute,
    title: pageTitle,
    description: `Browse ${pageTitle} — live inventory from Revakalp's Indore retail boutique.`,
    body: frame(
      `<h1>${esc(cat.label)}</h1><p>${esc(cat.subtitle || "")}</p>${
        items.length ? `<ul>${items.map(productCard).join("")}</ul>` : "<p>New pieces arrive regularly.</p>"
      }`,
      [["/", "Home"], [null, cat.label]]
    ),
  });
}
if (!LEHENGA_ONLY) {
  // /shop and /shop/saree only render (rather than redirect) outside lehenga-only mode
  routes.push({
    path: "/shop",
    title: "Collections",
    description:
      "Browse curated Revakalp collections — Sarees, Lehengas, Indo-Western, and Printed Tees, plus our upcoming Men's section.",
    body: frame(`<h1>Our Collections</h1>${linkList(cats.ACTIVE_STOREFRONT_CATEGORIES.map((c) => [c.allRoute, c.label]))}`, [
      ["/", "Home"],
      [null, "Collections"],
    ]),
  });
}

// Products
for (const p of products) {
  const id = p._id;
  const images = (Array.isArray(p.image) ? p.image : Array.isArray(p.images) ? p.images : [p.image]).filter(Boolean);
  const stock = cats.getAvailableStock(p);
  const price = cats.getEffectivePrice(p);
  const catSlug = p.category ? String(p.category).toLowerCase() : "";
  routes.push({
    path: `/product/${id}`,
    title: p.name || "Product Details",
    description: p.description
      ? String(p.description).slice(0, 155)
      : "Discover Revakalp ethnic wear, sarees, lehengas, and festive silhouettes.",
    // Social crawlers get a fixed JPEG rather than a negotiated format
    ogImage: images[0] ? img.cloudinaryUrl(images[0], 1200).replace("/f_auto,", "/f_jpg,") : undefined,
    ogType: "product",
    preloadImage: images[0],
    lastmod: p.updatedAt ? new Date(p.updatedAt).toISOString() : undefined,
    jsonLd: [
      seo.buildProductSchema(ORIGIN, p, { images, availableStock: stock, effectivePrice: price, reviews: [] }),
      seo.buildBreadcrumbSchema(ORIGIN, [
        { name: "Home", path: "/" },
        { name: "Collections", path: "/shop" },
        ...(catSlug ? [{ name: p.category, path: `/shop/${encodeURIComponent(catSlug)}/all` }] : []),
        { name: p.name, path: `/product/${id}` },
      ]),
    ],
    body: frame(
      `<h1>${esc(p.name)}</h1>
<p><strong>${esc(inr(price))}</strong> · ${stock > 0 ? "In stock" : "Out of stock"}${p.code ? ` · Code ${esc(p.code)}` : ""}</p>
${images[0] ? imgTag(abs(images[0]), p.name, img.PRODUCT_HERO_IMAGE) : ""}
${p.description ? `<p>${esc(p.description)}</p>` : ""}
${p.specs?.care ? `<p>Care: ${esc(p.specs.care)}</p>` : ""}
<p>Shipped pan-India within 3–5 business days · All sales final (no returns or exchanges) · AI-enhanced studio imagery; minor variations may occur · <a href="/contact">Visit or contact our Indore boutique</a></p>`,
      [["/", "Home"], ...(catSlug ? [[`/shop/${catSlug}/all`, p.category]] : []), [null, p.name]]
    ),
  });
}

// Heritage atlas + 29 dossiers
routes.push({
  path: "/heritage",
  title: "Indian Textile Atlas · All 29 States",
  description:
    "Explore regional saree & handloom textile traditions from every Indian state at Revakalp — official map, Markdown textile dossiers, and 3D micro-weave previews.",
  body: frame(
    `<h1>Indian Textile Atlas</h1><p>Regional handloom and saree traditions from all ${TRADITIONS.length} states.</p>
<ul>${TRADITIONS.map(
      (t) => `<li><a href="/heritage/${esc(t.slug)}">${esc(t.name)} (${esc(t.state)})</a> — ${esc(t.tagline || "")}</li>`
    ).join("")}</ul>`,
    [["/", "Home"], [null, "Indian Textile Atlas"]]
  ),
});

TRADITIONS.forEach((t, idx) => {
  const prev = TRADITIONS[(idx - 1 + TRADITIONS.length) % TRADITIONS.length];
  const next = TRADITIONS[(idx + 1) % TRADITIONS.length];
  const sections = (t.sections || [])
    .map(
      (s) =>
        `<section><h2>${esc(s.title)}</h2>${(s.paragraphs || []).map((para) => `<p>${esc(para)}</p>`).join("")}</section>`
    )
    .join("");
  const motifs = (t.motifs || []).length
    ? `<h2>Motifs</h2><ul>${t.motifs
        .map((m) => `<li><strong>${esc(m.name)}</strong>${m.description ? ` — ${esc(m.description)}` : ""}</li>`)
        .join("")}</ul>`
    : "";
  const care = (t.careGuidance || []).length
    ? `<h2>Care</h2><ul>${t.careGuidance.map((c) => `<li>${esc(c)}</li>`).join("")}</ul>`
    : "";
  const shopLink =
    !LEHENGA_ONLY && t.shopRoute ? `<p><a href="${esc(t.shopRoute)}">Shop ${esc(t.name)} sarees</a></p>` : "";
  routes.push({
    path: `/heritage/${t.slug}`,
    title: `${t.name} (${t.state}) — Indian Textile Guide`,
    description: t.summary,
    ogType: "article",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: `${t.sareeTitle || t.name} — ${t.state} Handloom Heritage`,
        description: t.summary,
        author: { "@type": "Organization", name: "REVAKALP" },
        publisher: { "@type": "Organization", name: "REVAKALP" },
        mainEntityOfPage: `${ORIGIN}/heritage/${t.slug}`,
      },
      seo.buildBreadcrumbSchema(ORIGIN, [
        { name: "Home", path: "/" },
        { name: "Indian Textile Atlas", path: "/heritage" },
        { name: `${t.name} (${t.state})`, path: `/heritage/${t.slug}` },
      ]),
    ],
    body: frame(
      `<h1>${esc(t.name)} — ${esc(t.state)}</h1>
${t.tagline ? `<p><em>${esc(t.tagline)}</em></p>` : ""}
<p>${esc(t.summary)}</p>
<ul>${[
        ["Weave", t.weaveStructure],
        ["Warp", t.warpFiber],
        ["Weft", t.weftFiber],
        ["Loom", t.loomType],
      ]
        .filter(([, v]) => v)
        .map(([k, v]) => `<li>${k}: ${esc(v)}</li>`)
        .join("")}</ul>
${sections}${motifs}${care}${shopLink}
<p><a href="/heritage/${esc(prev.slug)}">← ${esc(prev.name)}</a> · <a href="/heritage">All states</a> · <a href="/heritage/${esc(
        next.slug
      )}">${esc(next.name)} →</a></p>`,
      [["/", "Home"], ["/heritage", "Indian Textile Atlas"], [null, `${t.name} (${t.state})`]]
    ),
  });
});

// Static content pages (titles/descriptions mirror each page's useSeoMeta call)
const STATIC_PAGES = [
  ["/about", "Our Story · Indore Boutique Since 2014", "Founded in 2014 in Rajendra Nagar, Indore by Anjali Katare — learn how Revakalp inspects and curates Indian handloom sarees, lehengas, and contemporary wear."],
  ["/contact", "Contact Us · Indore Boutique", "Reach Revakalp in Rajendra Nagar, Indore for saree sizing, fabric inquiries, bridal shopping visits, or order support."],
  ["/past-editions", "Past Editions & Sold Archive", "Browse completed single-piece creations and sold-out archival pieces from Revakalp, with links to comparable live silhouettes."],
  ["/delivery-information", "Delivery & Shipping Policy", "Dispatch timelines, Indore local delivery waiver, pan-India shipping fees, and GST tax invoice information from Revakalp."],
  ["/returns-exchanges", "Cancellation & No-Return Policy", "Revakalp cancellation, all-sales-final no-return/no-exchange policy, and defective delivery review terms in line with Consumer Protection (E-Commerce) Rules, 2020."],
  ["/privacy-policy", "Privacy Policy", "How Revakalp handles and protects personal data under India's Digital Personal Data Protection Act, 2023 (DPDPA) and IT Act rules."],
  ["/terms-conditions", "Terms & Conditions", "Terms of use and sale governing purchases on Revakalp under the Indian Contract Act, IT Act, and Consumer Protection (E-Commerce) Rules, 2020."],
  ["/cookie-policy", "Cookie Policy", "Details on strictly necessary authentication cookies and opt-in storefront analytics storage used on Revakalp."],
  ["/grievance-redressal", "Grievance Redressal", "Statutory Grievance Redressal mechanism under Consumer Protection (E-Commerce) Rules, 2020, IT Rules, 2021, and DPDPA 2023."],
  ["/legal-compliance", "Legal Disclosures & Security", "Seller identity, Consumer Protection (E-Commerce) Rules disclosures, security practices, and legal policies for Revakalp Indore."],
];
for (const [p, title, description] of STATIC_PAGES) {
  routes.push({
    path: p,
    title,
    description,
    body: frame(`<h1>${esc(title)}</h1><p>${esc(description)}</p>`, [["/", "Home"], [null, title]]),
  });
}

const FAQS = faqData.FAQS;
routes.push({
  path: "/faq",
  title: "Frequently Asked Questions",
  description:
    "Answers about Revakalp collections, hand-checked quality, Indore boutique hours, 3–5 day shipping, cancellations, and payment options.",
  jsonLd: seo.buildFaqSchema(FAQS),
  body: frame(
    `<h1>Frequently Asked Questions</h1>${FAQS.map((f) => `<h2>${esc(f.q)}</h2><p>${esc(f.a)}</p>`).join("")}`,
    [["/", "Home"], [null, "FAQ"]]
  ),
});

// ---------------------------------------------------------------- HTML generation
const template = await fs.readFile(path.join(DIST, "index.html"), "utf8");

function stripSeoHead(html) {
  return html
    .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    .replace(/<meta\s+(?:name|property)="(?:description|keywords|robots|og:[^"]+|twitter:[^"]+)"[\s\S]*?\/?>\s*/gi, "")
    .replace(/<link\s+rel="canonical"[\s\S]*?\/?>\s*/gi, "")
    .replace(/<!--\s*Per-page canonical[\s\S]*?-->\s*/i, "")
    .replace(/<!--\s*Open Graph & Twitter Cards\s*-->\s*/i, "");
}

const BASE_HTML = (() => {
  const html = stripSeoHead(template);
  if (!themeDefaults) return html;
  return html.replace(
    /<html lang="en">/,
    `<html lang="en" data-theme-default="${esc(themeDefaults.scheme)}" data-mode-default="${esc(themeDefaults.mode)}">`
  );
})();
if (!/<meta name="viewport"[^>]*>/.test(BASE_HTML) || !BASE_HTML.includes('<div id="root"></div>')) {
  throw new Error("[build-seo] dist/index.html no longer matches the expected template markers");
}

function renderPage({ title, description, canonicalPath, ogImage, ogType = "website", jsonLd, body = "", noindex = false, preloadImage }) {
  const fullTitle = title ? `${title} | REVAKALP` : "REVAKALP — Weaving Life Into Time";
  const image = abs(ogImage || copy.DEFAULT_OG_IMAGE);
  const canonical = canonicalPath ? abs(canonicalPath) : null;
  const head = [
    `<title>${esc(fullTitle)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    `<meta name="robots" content="${noindex ? "noindex, nofollow" : "index, follow, max-image-preview:large"}" />`,
    canonical ? `<link rel="canonical" href="${esc(canonical)}" />` : "",
    `<meta property="og:type" content="${esc(ogType)}" />`,
    `<meta property="og:site_name" content="REVAKALP" />`,
    `<meta property="og:locale" content="en_IN" />`,
    canonical ? `<meta property="og:url" content="${esc(canonical)}" />` : "",
    `<meta property="og:title" content="${esc(fullTitle)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:image" content="${esc(image)}" />`,
    `<meta property="og:image:alt" content="${esc(`${fullTitle} — Revakalp Indore`)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(fullTitle)}" />`,
    `<meta name="twitter:description" content="${esc(description)}" />`,
    `<meta name="twitter:image" content="${esc(image)}" />`,
    imagePreload(preloadImage),
    jsonLdScript(jsonLd),
    body ? PRERENDER_STYLE : "",
  ]
    .filter(Boolean)
    .map((line) => `    ${line}`)
    .join("\n");
  return BASE_HTML.replace(/(<meta name="viewport"[^>]*>)/, `$1\n${head}`).replace(
    '<div id="root"></div>',
    `<div id="root">${body}</div>`
  );
}

const outFile = (routePath) =>
  routePath === "/" ? path.join(DIST, "index.html") : path.join(PAGES_DIR, `${routePath.replace(/^\//, "")}.html`);

await fs.rm(PAGES_DIR, { recursive: true, force: true });

// Shells first (index.html is overwritten by the homepage below)
await fs.writeFile(
  path.join(DIST, "app-shell.html"),
  renderPage({ description: copy.DEFAULT_DESCRIPTION })
);
await fs.writeFile(
  path.join(DIST, "404.html"),
  renderPage({ title: "Page Not Found", description: copy.DEFAULT_DESCRIPTION, noindex: true })
);

const seen = new Set();
for (const route of routes) {
  if (seen.has(route.path)) throw new Error(`[build-seo] duplicate route ${route.path}`);
  seen.add(route.path);
  const file = outFile(route.path);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, renderPage({ ...route, canonicalPath: route.path }));
}

// ---------------------------------------------------------------- sitemap.xml
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  "<!-- Generated by frontend/scripts/build-seo.mjs: canonical, indexable revakalp.com pages only. -->",
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...routes.map(
    (r) => `  <url><loc>${esc(abs(r.path))}</loc>${r.lastmod ? `<lastmod>${r.lastmod}</lastmod>` : ""}</url>`
  ),
  "</urlset>",
  "",
].join("\n");
await fs.writeFile(path.join(DIST, "sitemap.xml"), sitemap);

// ---------------------------------------------------------------- llms.txt mode blocks
const MODE = LEHENGA_ONLY ? "lehenga-only" : "full";
for (const name of ["llms.txt", "llms-full.txt"]) {
  const file = path.join(DIST, name);
  const src = await fs.readFile(file, "utf8").catch(() => null);
  if (src === null) continue;
  const out = src.replace(
    /<!-- mode:(lehenga-only|full) -->\r?\n([\s\S]*?)<!-- \/mode -->\r?\n?/g,
    (_, blockMode, content) => (blockMode === MODE ? content : "")
  );
  if (out.includes("<!-- mode:") || out.includes("<!-- /mode -->")) {
    throw new Error(`[build-seo] unbalanced mode markers in public/${name}`);
  }
  await fs.writeFile(file, out);
}

console.log(
  `[build-seo] mode=${MODE} · ${routes.length} pages (${products.length} products, ${TRADITIONS.length} heritage) · sitemap.xml · app-shell.html · 404.html`
);
