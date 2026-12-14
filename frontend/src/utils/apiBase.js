// The storefront and the API are served from the same domain (revakalp.com),
// so in production every request goes to a relative "/api/..." path.
// Set VITE_API_URL at build time only if the API lives on a different host.
const LOCAL_BACKEND_FALLBACK = "http://localhost:5000";
const LOCAL_URL_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

export function getApiBaseUrl() {
  const isBrowser = typeof window !== "undefined";
  const host = isBrowser ? window.location.hostname : "";
  const isLocalHost = host === "localhost" || host === "127.0.0.1";

  const raw = String(import.meta.env.VITE_API_URL || "")
    .trim()
    .replace(/^['"]+|['"]+$/g, "")
    .replace(/\/+$/, "");

  if (raw && raw !== "undefined" && raw !== "null") {
    // Never let a localhost API URL leak into a deployed build
    if (isBrowser && !isLocalHost && LOCAL_URL_RE.test(raw)) {
      return "";
    }
    return raw;
  }

  if (isLocalHost) {
    return LOCAL_BACKEND_FALLBACK;
  }

  // Same origin: requests resolve to https://revakalp.com/api/...
  return "";
}

export const API_BASE = getApiBaseUrl();
