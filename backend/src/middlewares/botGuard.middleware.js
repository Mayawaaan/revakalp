/**
 * Bot checks for public forms (login, signup, password reset, checkout).
 *
 * The storefront sends three extra fields with each protected form:
 * - `_hp`: a hidden "honeypot" input; people never see it, form-filling bots do.
 * - `_elapsed`: milliseconds between the form appearing and being submitted.
 * - `_turnstile`: a Cloudflare Turnstile token, only when Turnstile is enabled.
 *
 * Turnstile is enforced only when TURNSTILE_SECRET_KEY is set. The honeypot and
 * timing fields are optional unless BOT_GUARD_STRICT=true, so an older cached
 * storefront keeps working while a new one is being deployed.
 */

const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const BLOCKED_MESSAGE = "We couldn't verify this request. Please refresh the page and try again.";

function readField(body, key) {
  const value = body?.[key];
  return Array.isArray(value) ? value[0] : value;
}

function stripGuardFields(body) {
  if (!body || typeof body !== "object") return;
  delete body._hp;
  delete body._elapsed;
  delete body._turnstile;
}

async function verifyTurnstile(token, remoteIp, secret) {
  if (!token) return false;
  try {
    const form = new URLSearchParams({ secret, response: String(token) });
    if (remoteIp) form.set("remoteip", remoteIp);
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json();
    return data?.success === true;
  } catch (error) {
    console.error("Turnstile verification failed:", error.message);
    // Fail closed: an unverifiable token is treated as a failed check.
    return false;
  }
}

export function botGuard({ minElapsedMs = 1500 } = {}) {
  return async (req, res, next) => {
    const body = req.body || {};
    const honeypot = readField(body, "_hp");
    const elapsedRaw = readField(body, "_elapsed");
    const turnstileToken = readField(body, "_turnstile");
    const strict = process.env.BOT_GUARD_STRICT === "true";

    if (honeypot !== undefined && String(honeypot).trim() !== "") {
      stripGuardFields(body);
      return res.status(400).json({ message: BLOCKED_MESSAGE });
    }

    if (elapsedRaw === undefined || elapsedRaw === "") {
      if (strict) {
        return res.status(400).json({ message: BLOCKED_MESSAGE });
      }
    } else {
      const elapsed = Number(elapsedRaw);
      if (!Number.isFinite(elapsed) || elapsed < minElapsedMs) {
        stripGuardFields(body);
        return res.status(400).json({
          message: "That was a little too quick. Please wait a moment and try again.",
        });
      }
    }

    const secret = process.env.TURNSTILE_SECRET_KEY;
    if (secret) {
      const ok = await verifyTurnstile(turnstileToken, req.ip, secret);
      if (!ok) {
        stripGuardFields(body);
        return res.status(400).json({
          message: "Please complete the security check and try again.",
          botCheckFailed: true,
        });
      }
    }

    stripGuardFields(body);
    return next();
  };
}

export default botGuard;
