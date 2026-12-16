import express from "express";
import fs from "fs";
import path from "path";
import Product from "../models/product.model.js";

const router = express.Router();

const STATIC_PATHS = [
  { path: "/", changefreq: "daily", priority: "1.0" },
  { path: "/heritage", changefreq: "weekly", priority: "0.9" },
  { path: "/past-editions", changefreq: "weekly", priority: "0.7" },
  { path: "/about", changefreq: "monthly", priority: "0.7" },
  { path: "/contact", changefreq: "monthly", priority: "0.7" },
  { path: "/faq", changefreq: "monthly", priority: "0.75" },
  { path: "/delivery-information", changefreq: "monthly", priority: "0.6" },
  { path: "/returns-exchanges", changefreq: "monthly", priority: "0.6" },
  { path: "/privacy-policy", changefreq: "yearly", priority: "0.4" },
  { path: "/terms-conditions", changefreq: "yearly", priority: "0.4" },
  { path: "/cookie-policy", changefreq: "yearly", priority: "0.4" },
  { path: "/grievance-redressal", changefreq: "yearly", priority: "0.5" },
  { path: "/legal-compliance", changefreq: "yearly", priority: "0.5" },
];

const HERITAGE_SLUGS = [
  "andhra-pradesh",
  "arunachal-pradesh",
  "assam",
  "bandhani-leheriya",
  "bihar",
  "goa",
  "gujarat",
  "haryana",
  "himachal-pradesh",
  "jharkhand",
  "kanjivaram",
  "karnataka",
  "kerala",
  "kosa-silk",
  "maheshwari",
  "manipur",
  "meghalaya",
  "mizoram",
  "nagaland",
  "odisha",
  "paithani",
  "pashmina",
  "punjab",
  "sikkim",
  "telangana",
  "tripura",
  "uttarakhand",
  "uttar-pradesh",
  "west-bengal",
];

// Category listing pages are only listed while they have active products
// (the storefront hides empty categories and marks them noindex).
const CATEGORY_LIST_PATHS = {
  lehenga: "/shop/lehenga/all",
  saree: "/shop/saree/all",
  "indo-western": "/shop/indo-western/all",
  "printed-tees": "/shop/printed-tees/all",
};

// When the storefront build (frontend/dist) is present, its generated
// sitemap.xml / robots.txt / llms.txt are the single source of truth.
const frontendDist = path.resolve("frontend", "dist");
const sendBuiltFile = (res, name, contentType) => {
  const file = path.join(frontendDist, name);
  if (!fs.existsSync(file)) return false;
  res.setHeader("Content-Type", contentType);
  res.sendFile(file);
  return true;
};

const getBaseUrl = (req) =>
  (process.env.STOREFRONT_URL || `${req.protocol}://${req.get("host")}`).replace(
    /\/+$/,
    ""
  );

router.get("/sitemap.xml", async (req, res) => {
  if (sendBuiltFile(res, "sitemap.xml", "application/xml; charset=utf-8")) return;
  try {
    const baseUrl = getBaseUrl(req);

    const products = await Product.find({ status: { $ne: "draft" } })
      .select("_id updatedAt category")
      .lean();

    const liveCategories = new Set(
      products.map((p) => String(p.category || "").trim().toLowerCase())
    );
    const categoryPaths = Object.entries(CATEGORY_LIST_PATHS)
      .filter(([slug]) => liveCategories.has(slug))
      .map(([, listPath]) => listPath);

    const urls = [
      ...STATIC_PATHS.map(
        (entry) =>
          `<url><loc>${baseUrl}${entry.path}</loc><changefreq>${entry.changefreq}</changefreq><priority>${entry.priority}</priority></url>`
      ),
      ...categoryPaths.map(
        (listPath) =>
          `<url><loc>${baseUrl}${listPath}</loc><changefreq>daily</changefreq><priority>0.9</priority></url>`
      ),
      ...HERITAGE_SLUGS.map(
        (slug) =>
          `<url><loc>${baseUrl}/heritage/${slug}</loc><changefreq>monthly</changefreq><priority>0.8</priority></url>`
      ),
      ...products.map(
        (p) =>
          `<url><loc>${baseUrl}/product/${p._id}</loc>${
            p.updatedAt
              ? `<lastmod>${new Date(p.updatedAt).toISOString()}</lastmod>`
              : ""
          }<changefreq>daily</changefreq><priority>0.85</priority></url>`
      ),
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join(
      "\n"
    )}\n</urlset>`;

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    return res.status(200).send(xml);
  } catch {
    return res.status(500).send("Unable to generate sitemap");
  }
});

router.get("/robots.txt", (req, res) => {
  if (sendBuiltFile(res, "robots.txt", "text/plain; charset=utf-8")) return;
  const baseUrl = getBaseUrl(req);
  // Mirrors frontend/public/robots.txt: AI crawlers share the "*" group so the
  // account/checkout Disallow rules apply to them too.
  const body = [
    "User-agent: *",
    "User-agent: OAI-SearchBot",
    "User-agent: PerplexityBot",
    "User-agent: ClaudeBot",
    "User-agent: Google-Extended",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /cart",
    "Disallow: /place-order",
    "Disallow: /order-success",
    "Disallow: /my-profile",
    "Disallow: /orders",
    "Disallow: /wishlist",
    "Disallow: /login",
    "Disallow: /signup",
    "Disallow: /forgot-password",
    "Disallow: /reset-password",
    "Disallow: /track/",
    "Disallow: /*?*sort=",
    "Disallow: /*?*maxPrice=",
    "Disallow: /*?*inStock=",
    "",
    `Sitemap: ${baseUrl}/sitemap.xml`,
  ].join("\n");

  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  return res.status(200).send(body);
});

router.get("/llms.txt", (req, res) => {
  if (sendBuiltFile(res, "llms.txt", "text/markdown; charset=utf-8")) return;
  const baseUrl = getBaseUrl(req);
  const body = [
    "# REVAKALP",
    "",
    "> Indian ethnic wear boutique from Indore, Madhya Pradesh (est. 2014): bridal and celebration lehengas, a regional handloom saree collection, and a 29-state Indian textile atlas.",
    "",
    `- Storefront: ${baseUrl}/`,
    `- Collections: ${baseUrl}/shop`,
    `- Lehengas: ${baseUrl}/shop/lehenga/all`,
    `- 29-State Heritage Atlas: ${baseUrl}/heritage`,
    `- FAQ: ${baseUrl}/faq`,
    `- About: ${baseUrl}/about`,
    `- Sitemap: ${baseUrl}/sitemap.xml`,
  ].join("\n");

  res.setHeader("Content-Type", "text/markdown; charset=utf-8");
  return res.status(200).send(body);
});

export default router;
