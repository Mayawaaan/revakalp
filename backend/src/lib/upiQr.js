import QRCode from "qrcode";

/**
 * Builds an NPCI-compliant per-order Dynamic UPI URI (`upi://pay?...`).
 * If a merchant's scanned static UPI QR URI is provided and matches the configured VPA
 * (or no separate VPA is supplied), its merchant metadata (`mc`, `mode`, `orgid`,
 * `purpose`, `aid`, `paytmqr`, etc.) is preserved while static signature/amount fields
 * are stripped and replaced with exact per-order `am`, `cu`, `tr`, and `tn`.
 */
export function buildDynamicUpiUri({
  merchantUpiUri = "",
  merchantUpiId = "",
  merchantUpiName = "",
  storeName = "Revakalp",
  orderNumber = "",
  total = 0,
}) {
  const rawUri = String(merchantUpiUri || "").trim();
  const configuredId = String(merchantUpiId || "").trim();
  const configuredName = String(merchantUpiName || "").trim();
  const fallbackName = String(storeName || "Revakalp").trim() || "Revakalp";

  let params = new URLSearchParams();
  let preservedMerchantQr = false;

  if (/^upi:\/\/pay\?/i.test(rawUri)) {
    const queryIndex = rawUri.indexOf("?");
    const parsed = new URLSearchParams(rawUri.slice(queryIndex + 1));
    const uriPa = (parsed.get("pa") || "").trim();

    if (
      uriPa &&
      (!configuredId || uriPa.toLowerCase() === configuredId.toLowerCase())
    ) {
      preservedMerchantQr = true;
      params = parsed;

      // Strip static QR fields and signatures so UPI apps accept the dynamic amount/ref
      for (const field of ["am", "mam", "tr", "tn", "tid", "sign"]) {
        params.delete(field);
      }

      if (configuredName) {
        params.set("pn", configuredName);
      } else if (!params.get("pn")) {
        params.set("pn", fallbackName);
      }
    }
  }

  if (!preservedMerchantQr) {
    params = new URLSearchParams();
    params.set("pa", configuredId);
    params.set("pn", configuredName || fallbackName);
  }

  const resolvedUpiId = String(params.get("pa") || "").trim();
  if (!resolvedUpiId || !resolvedUpiId.includes("@")) {
    return null;
  }

  const resolvedName =
    String(params.get("pn") || "").trim() || configuredName || fallbackName;
  const txnRef = String(orderNumber || "")
    .replace(/[^A-Za-z0-9]/g, "")
    .slice(0, 35);

  params.set("pa", resolvedUpiId);
  params.set("pn", resolvedName);
  params.set("am", Number(total || 0).toFixed(2));
  params.set("cu", "INR");
  if (txnRef) {
    params.set("tr", txnRef);
  }
  params.set("tn", `Order ${orderNumber}`);

  return {
    upiUri: `upi://pay?${params.toString()}`,
    merchantUpiId: resolvedUpiId,
    merchantUpiName: resolvedName,
    preservedMerchantQr,
  };
}

export async function generateDynamicUpiQr(opts) {
  const built = buildDynamicUpiUri(opts);
  if (!built) return null;

  const qrImageUrl = await QRCode.toDataURL(built.upiUri, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#1A1718", light: "#FFFFFF" },
  });

  return {
    ...built,
    qrImageUrl,
  };
}
