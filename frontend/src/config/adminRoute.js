const DEFAULT_ADMIN_PATH = "/rk-studio-portal";

function normalizeAdminPath(rawPath) {
  const cleaned = String(rawPath || DEFAULT_ADMIN_PATH)
    .trim()
    .replace(/^['"]+|['"]+$/g, "")
    .replace(/^\/+|\/+$/g, "");

  return cleaned ? `/${cleaned}` : DEFAULT_ADMIN_PATH;
}

export const ADMIN_BASE_PATH = normalizeAdminPath(
  import.meta.env.VITE_ADMIN_PATH
);

export function adminPath(subPath = "") {
  const cleanSub = String(subPath || "").replace(/^\/+/, "");
  return cleanSub ? `${ADMIN_BASE_PATH}/${cleanSub}` : ADMIN_BASE_PATH;
}

export function isAdminPathname(pathname = "") {
  const current = String(pathname || "");
  return (
    current === ADMIN_BASE_PATH ||
    current.startsWith(`${ADMIN_BASE_PATH}/`)
  );
}

export function isAuthorizedAdminUser(user) {
  if (!user || user.role !== "admin") return false;

  const allowedRaw = String(import.meta.env.VITE_ADMIN_EMAILS || "").trim();
  if (!allowedRaw) return true;

  const allowedEmails = allowedRaw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (allowedEmails.length === 0) return true;
  return allowedEmails.includes(String(user.email || "").trim().toLowerCase());
}
