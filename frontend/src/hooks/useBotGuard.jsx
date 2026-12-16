import React, { useCallback, useRef, useState } from "react";
import { HoneypotField, TurnstileWidget } from "../components/ui/BotGuardFields";

/**
 * Bot protection for public forms. Pairs with backend/src/middlewares/botGuard.middleware.js.
 *
 * - A hidden honeypot input that people never see but form-filling bots do.
 * - How long the form was open before it was sent (instant submits are bots).
 * - A Cloudflare Turnstile check, only when VITE_TURNSTILE_SITE_KEY is set.
 *
 * Usage:
 *   const { guardFields, getGuardFields, resetGuard } = useBotGuard();
 *   <form>{guardFields} ... </form>
 *   axios.post(url, { ...data, ...getGuardFields() });
 *   // after a failed submit: resetGuard();
 */

const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY || "";

export default function useBotGuard() {
  const [startedAt] = useState(() => Date.now());
  const [honeypot, setHoneypot] = useState("");
  const [token, setToken] = useState("");
  const widgetIdRef = useRef(null);

  const getGuardFields = useCallback(
    () => ({
      _hp: honeypot,
      _elapsed: String(Date.now() - startedAt),
      ...(TURNSTILE_SITE_KEY ? { _turnstile: token } : {}),
    }),
    [honeypot, startedAt, token]
  );

  // Turnstile tokens are single-use: get a fresh one after each submit.
  const resetGuard = useCallback(() => {
    if (!TURNSTILE_SITE_KEY) return;
    setToken("");
    if (window.turnstile && widgetIdRef.current != null) {
      window.turnstile.reset(widgetIdRef.current);
    }
  }, []);

  const guardFields = (
    <>
      <HoneypotField value={honeypot} onChange={setHoneypot} />
      {TURNSTILE_SITE_KEY ? (
        <TurnstileWidget onToken={setToken} widgetIdRef={widgetIdRef} />
      ) : null}
    </>
  );

  return {
    guardFields,
    getGuardFields,
    resetGuard,
    /** False while the Turnstile check is still running. */
    guardReady: !TURNSTILE_SITE_KEY || Boolean(token),
  };
}
