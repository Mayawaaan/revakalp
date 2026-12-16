import { STOREFRONT_LEHENGA_ONLY_MODE } from "./storefrontCategories";

/**
 * Single source for mode-dependent search copy. Used by the React pages and by
 * scripts/build-seo.mjs (prerendered HTML, sitemap.xml, llms.txt), so flipping
 * STOREFRONT_LEHENGA_ONLY_MODE and rebuilding updates every surface together.
 */
export const SITE_NAME = "REVAKALP";
export const SITE_ORIGIN = "https://revakalp.com";
export const DEFAULT_OG_IMAGE = "/branding/social/revakalp-open-graph-1200x630.png";

export const HOME_SEO = STOREFRONT_LEHENGA_ONLY_MODE
  ? {
      title: "Weaving Life Into Time · Bridal & Celebration Lehengas",
      description:
        "Shop Revakalp Indore — curated bridal and celebration lehengas online and at our Rajendra Nagar boutique. Our regional handloom saree collection returns soon.",
    }
  : {
      title: "Weaving Life Into Time · Sarees, Lehengas & Indian Textiles",
      description:
        "Shop Revakalp Indore — curated Indian handloom sarees (Maheshwari, Banarasi, Chanderi, Kanjivaram, Paithani), bridal lehengas, Indo-Western wear, and printed tees.",
    };

export const BRAND_DESCRIPTION = STOREFRONT_LEHENGA_ONLY_MODE
  ? "Revakalp is an Indore boutique and pan-India online storefront curated by Anjali Katare since 2014, currently offering bridal and celebration lehengas, with its regional Indian handloom saree collection returning soon."
  : "Revakalp is an Indore boutique and pan-India online storefront curated by Anjali Katare since 2014, offering regional Indian handloom sarees, bridal lehengas, Indo-Western silhouettes, and everyday printed tees.";

export const DEFAULT_DESCRIPTION = HOME_SEO.description;
