import { useEffect, useState } from "react";

/**
 * Loads the 29 heritage dossiers on demand so global UI (mega menu, mobile nav,
 * search) does not pull ~170 KB of Markdown and map paths into the main bundle.
 * The module is fetched once and shared by every caller.
 */
let cached = null;
let pending = null;

export function loadHeritageTraditions() {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = import("../data/heritageTraditions").then((mod) => {
      cached = mod;
      return mod;
    });
  }
  return pending;
}

export default function useHeritageTraditions(enabled = true) {
  const [mod, setMod] = useState(cached);

  useEffect(() => {
    if (!enabled || mod) return undefined;
    let active = true;
    loadHeritageTraditions().then((loaded) => {
      if (active) setMod(loaded);
    });
    return () => {
      active = false;
    };
  }, [enabled, mod]);

  return {
    traditions: mod?.HERITAGE_TRADITIONS || [],
    featured: mod?.FEATURED_HERITAGE_TRADITIONS || [],
  };
}
