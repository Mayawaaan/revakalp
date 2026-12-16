/**
 * Pre-rendering flags.
 *
 * - Capture mode: scripts/prerender.mjs loads each page in headless Chrome with
 *   window.__RK_PRERENDER_CAPTURE__ = true to snapshot its final markup. Overlays
 *   that must not be baked into static HTML (intro curtain, cookie banner, popups)
 *   render nothing in this mode.
 * - Pre-rendered visit: a real visitor landed on a page whose HTML already contains
 *   the rendered markup (set in main.jsx). The intro curtain is skipped and the
 *   live app swaps in from a hidden layer once it has caught up.
 */
export const IS_PRERENDER_CAPTURE =
  typeof window !== "undefined" && window.__RK_PRERENDER_CAPTURE__ === true;

export function isPrerenderedVisit() {
  return typeof window !== "undefined" && window.__RK_PRERENDERED__ === true;
}

/** Text length used to judge when the live app has rendered the same content. */
const textLength = (el) => (el.textContent || "").replace(/\s+/g, " ").trim().length;

/**
 * Mounts the app beside static pre-rendered markup and swaps it in once it has
 * rendered comparable content and its entrance animations have settled, on the
 * visitor's first click or keypress, or after a safety timeout.
 */
export function prepareMountNode(rootEl) {
  if (IS_PRERENDER_CAPTURE || !rootEl || !rootEl.firstElementChild) return rootEl;

  window.__RK_PRERENDERED__ = true;
  const appEl = document.createElement("div");
  appEl.setAttribute("aria-hidden", "true");
  appEl.style.cssText =
    "position:absolute;top:0;left:0;width:100%;visibility:hidden;pointer-events:none;";
  rootEl.after(appEl);

  const target = textLength(rootEl) * 0.85;
  const SETTLE_MS = 1200;
  const MAX_WAIT_MS = 6000;
  let swapped = false;
  let settleTimer = null;

  const swap = () => {
    if (swapped) return;
    swapped = true;
    observer.disconnect();
    clearTimeout(settleTimer);
    clearTimeout(maxTimer);
    ["pointerdown", "keydown"].forEach((type) =>
      window.removeEventListener(type, swap, true)
    );
    rootEl.remove();
    appEl.removeAttribute("aria-hidden");
    appEl.removeAttribute("style");
    appEl.id = "root";
    // Let scroll/animation libraries re-measure against the now-visible layout
    window.dispatchEvent(new Event("resize"));
  };

  const check = () => {
    if (swapped || settleTimer) return;
    const ready =
      textLength(appEl) >= target && !appEl.querySelector("[data-route-fallback]");
    if (ready) settleTimer = setTimeout(swap, SETTLE_MS);
  };

  const observer = new MutationObserver(() => requestAnimationFrame(check));
  observer.observe(appEl, { childList: true, subtree: true, characterData: true });
  const maxTimer = setTimeout(swap, MAX_WAIT_MS);
  ["pointerdown", "keydown"].forEach((type) =>
    window.addEventListener(type, swap, { capture: true, once: true })
  );

  return appEl;
}
