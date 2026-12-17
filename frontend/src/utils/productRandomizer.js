/**
 * Deterministic per-page-load product randomizer.
 * Generates a fresh random seed once per browser refresh/page load so
 * storefront lehenga rolls rotate on every refresh while staying stable
 * during client-side filtering, scrolling, and navigation within the session.
 */

export function createRandomSeed() {
  if (
    typeof globalThis !== "undefined" &&
    globalThis.crypto &&
    typeof globalThis.crypto.getRandomValues === "function"
  ) {
    const arr = new Uint32Array(1);
    globalThis.crypto.getRandomValues(arr);
    return arr[0] >>> 0;
  }
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}

export const PAGE_LOAD_RANDOM_SEED = createRandomSeed();

function hashString(str = "") {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextFloat() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getStableProductKey(item, fallbackIndex) {
  return String(
    item?._id ?? item?.id ?? item?.slug ?? item?.name ?? fallbackIndex
  );
}

export function shuffleProducts(
  items,
  { seed = PAGE_LOAD_RANDOM_SEED, salt = "" } = {}
) {
  if (!Array.isArray(items) || items.length === 0) return [];
  if (items.length === 1) return [...items];

  const copy = items
    .map((item, idx) => ({ item, key: getStableProductKey(item, idx) }))
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((entry) => entry.item);

  const combinedSeed = (Number(seed) ^ hashString(String(salt))) >>> 0;
  const rand = mulberry32(combinedSeed);

  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }

  return copy;
}
