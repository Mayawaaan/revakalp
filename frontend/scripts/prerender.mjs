/**
 * Full-page pre-rendering (runs after scripts/build-seo.mjs, see package.json "build").
 *
 * Loads every URL in dist/sitemap.xml in headless Chrome against the live API and
 * replaces the page's text summary with the app's actual rendered markup, so
 * visitors and crawlers get the real page before any JavaScript runs. The app then
 * mounts beside that markup and swaps in when ready (src/utils/prerender.js).
 *
 * Capture runs with prefers-reduced-motion (final animation states, no intro curtain)
 * and window.__RK_PRERENDER_CAPTURE__ (no cookie banner or promo popup). A page that
 * fails any check keeps its build-seo summary, so the build never ships a broken page.
 *
 * Uses the locally installed Chrome/Edge via puppeteer-core (no browser download).
 * Env: SKIP_PRERENDER=1 skips this step · CHROME_PATH=<exe> picks the browser ·
 *      PRERENDER_CONCURRENCY (default 4).
 */
import fs from "node:fs";
import fsp from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const PAGES_DIR = path.join(DIST, "_pages");
const CONCURRENCY = Math.max(1, Number(process.env.PRERENDER_CONCURRENCY) || 4);
const log = (...args) => console.log("[prerender]", ...args);

if (process.env.SKIP_PRERENDER === "1") {
  log("SKIP_PRERENDER=1: keeping text-summary pages.");
  process.exit(0);
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.PUPPETEER_EXECUTABLE_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Google/Chrome/Application/chrome.exe"),
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p)) || null;
}

const browserPath = findBrowser();
if (!browserPath) {
  console.warn("[prerender] no Chrome/Edge found (set CHROME_PATH). Keeping text-summary pages.");
  process.exit(0);
}

// ------------------------------------------------------------ local server
// Mirrors frontend/public/.htaccess: real files, /_pages/<route>.html, else the app shell.
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
  ".webmanifest": "application/manifest+json",
};

function resolveFile(urlPath) {
  let rel;
  try {
    rel = decodeURIComponent(urlPath).replace(/^\/+/, "");
  } catch {
    rel = "";
  }
  if (!rel) return path.join(DIST, "index.html");
  const direct = path.resolve(DIST, rel);
  if (direct.startsWith(DIST + path.sep) && fs.existsSync(direct) && fs.statSync(direct).isFile()) return direct;
  const page = path.resolve(PAGES_DIR, `${rel.replace(/\/+$/, "")}.html`);
  if (page.startsWith(PAGES_DIR + path.sep) && fs.existsSync(page)) return page;
  return path.join(DIST, "app-shell.html");
}

const server = http.createServer((req, res) => {
  const file = resolveFile(new URL(req.url, "http://localhost").pathname);
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;

// ------------------------------------------------------------ capture
const { default: puppeteer } = await import("puppeteer-core");
const browser = await puppeteer.launch({
  executablePath: browserPath,
  headless: true,
  // The build-time browser calls the live API from a localhost origin
  args: ["--disable-web-security", "--no-first-run", "--no-default-browser-check"],
});

const sitemap = await fsp.readFile(path.join(DIST, "sitemap.xml"), "utf8");
const routes = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
const fileFor = (route) =>
  route === "/" ? path.join(DIST, "index.html") : path.join(PAGES_DIR, `${route.replace(/^\//, "")}.html`);

const ROOT_RE = /<div id="root">[\s\S]*<\/div>(\s*<\/body>)/;
const BLOCKED = /google-analytics\.com|googletagmanager\.com|doubleclick\.net|facebook\.net|connect\.facebook/;

// ------------------------------------------------------------ API cache
// Every captured page boots the whole app, which re-requests the same catalog data
// (/api/products, /api/types/*, /api/settings, /api/auth/check, ...). Fetch each API
// URL once from Node and replay it to every page, so a build makes a few hundred
// requests instead of thousands and does not exhaust the API's per-IP rate limit
// (which would also lock the developer's own browser out of the live site).
// The headless browser has no cookies, so responses are identical for every page.
const apiCache = new Map();
const MAX_RATE_LIMIT_WAIT_MS = 11 * 60_000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let apiFetches = 0;

const isApiRequest = (url) => {
  try {
    const u = new URL(url);
    return u.origin !== ORIGIN && u.pathname.startsWith("/api/");
  } catch {
    return false;
  }
};

async function fetchApi(url, headers) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    apiFetches += 1;
    const res = await fetch(url, {
      headers: { accept: headers.accept || "application/json" },
      signal: AbortSignal.timeout(90_000),
    });
    if (res.status === 429 && attempt < 3) {
      const retryAfter = Number(res.headers.get("retry-after"));
      const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min((retryAfter + 2) * 1000, MAX_RATE_LIMIT_WAIT_MS)
        : 10_000 * attempt;
      log(`API rate limit hit on ${new URL(url).pathname}; waiting ${Math.round(waitMs / 1000)}s`);
      await sleep(waitMs);
      continue;
    }
    return {
      status: res.status,
      contentType: res.headers.get("content-type") || "application/json",
      body: Buffer.from(await res.arrayBuffer()),
    };
  }
  throw new Error("unreachable");
}

function cachedApi(url, headers) {
  let entry = apiCache.get(url);
  if (!entry) {
    entry = fetchApi(url, headers).then((result) => {
      // Keep only stable answers; let rate-limit and server errors be retried by later pages
      if (result.status === 429 || result.status >= 500) apiCache.delete(url);
      return result;
    });
    entry.catch(() => apiCache.delete(url));
    apiCache.set(url, entry);
  }
  return entry;
}

async function capture(route) {
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 1280, height: 900 });
    await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    await page.evaluateOnNewDocument(() => {
      window.__RK_PRERENDER_CAPTURE__ = true;
    });
    await page.setRequestInterception(true);
    page.on("request", (req) => {
      const url = req.url();
      // Read-only capture: no analytics, tracking or other writes against the live API
      if (BLOCKED.test(url) || (req.method() !== "GET" && !url.startsWith(ORIGIN))) {
        req.abort().catch(() => {});
      } else if (isApiRequest(url)) {
        cachedApi(url, req.headers())
          .then((r) =>
            req.respond({
              status: r.status,
              contentType: r.contentType,
              headers: {
                "access-control-allow-origin": ORIGIN,
                "access-control-allow-credentials": "true",
              },
              body: r.body,
            })
          )
          .catch(() => req.abort().catch(() => {}));
      } else {
        req.continue().catch(() => {});
      }
    });

    await page.goto(`${ORIGIN}${route}`, { waitUntil: "networkidle0", timeout: 90_000 });
    await page.waitForFunction(() => !document.querySelector("[data-route-fallback]"), { timeout: 30_000 });
    // Scroll through once so in-view content renders, then return to the top
    await page.evaluate(async () => {
      const step = Math.max(400, Math.floor(window.innerHeight * 0.8));
      for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 50));
      }
      window.scrollTo(0, 0);
    });
    await page.waitForNetworkIdle({ idleTime: 500, timeout: 20_000 }).catch(() => {});
    await new Promise((r) => setTimeout(r, 300));

    const snap = await page.evaluate(() => {
      const root = document.getElementById("root");
      const text = (root?.textContent || "").replace(/\s+/g, " ").trim();
      return {
        html: root?.innerHTML || "",
        title: document.title,
        textLength: text.length,
        maintenance: /We.ll Be Right Back/.test(text),
      };
    });

    if (snap.maintenance) throw new Error("store is in maintenance mode");
    if (snap.title.startsWith("Page Not Found")) throw new Error("app rendered Not Found");
    if (/^Product Details \|/.test(snap.title)) throw new Error("product data did not load");
    if (snap.textLength < 200 || snap.html.includes("data-route-fallback")) throw new Error("page did not finish rendering");

    const markup = snap.html.replace(/<script\b[\s\S]*?<\/script>/gi, "");
    const file = fileFor(route);
    const html = await fsp.readFile(file, "utf8");
    // #root is the last element in <body> (see index.html), so its closing tag is the last </div>
    if (!ROOT_RE.test(html)) throw new Error("could not find #root in the generated page");
    const finalHtml = html
      .replace(/\s*<style id="prerender-style">[\s\S]*?<\/style>/, "")
      .replace(ROOT_RE, (_, tail) => `<div id="root">${markup}</div>${tail}`);
    await fsp.writeFile(file, finalHtml);
    return { route, ok: true, bytes: markup.length };
  } catch (err) {
    return { route, ok: false, error: err.message };
  } finally {
    await page.close().catch(() => {});
  }
}

const started = Date.now();
const results = [];
// Capture one page first to wake the API (Render instances can cold-start)
results.push(await capture(routes[0]));

let next = 1;
async function worker() {
  while (next < routes.length) {
    const route = routes[next++];
    results.push(await capture(route));
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, worker));
await browser.close();
server.close();

const failed = results.filter((r) => !r.ok);
log(
  `${results.length - failed.length}/${routes.length} pages captured in ${Math.round((Date.now() - started) / 1000)}s` +
    ` using ${apiFetches} API requests (${apiCache.size} unique URLs)` +
    (failed.length ? `; ${failed.length} kept their text summary:` : "")
);
for (const f of failed) log(`  ${f.route}: ${f.error}`);
if (failed.length > routes.length * 0.2) {
  console.warn("[prerender] more than 20% of pages fell back to summaries — check the API before deploying.");
}
