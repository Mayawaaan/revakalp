import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";
import useBodyScrollLock from "../../hooks/useBodyScrollLock";
import useStore from "../../store/store";

export default function LiveQrPaymentModal({
  isOpen,
  session,
  storeName = "REVAKALP",
  currencySymbol = "₹",
  onConfirmed,
  onCancel,
}) {
  useBodyScrollLock(isOpen);

  const submitUpiUtr = useStore((s) => s.submitUpiUtr);
  const showToast = useStore((s) => s.showToast);

  const [submittingUtr, setSubmittingUtr] = useState(false);
  const [utrInput, setUtrInput] = useState("");
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(900);

  useEffect(() => {
    if (!isOpen || !session) return undefined;
    setUtrInput("");
    setCopiedUpi(false);

    const updateCountdown = () => {
      if (!session.closeBy) {
        setSecondsLeft(900);
        return;
      }
      const diff = Math.max(0, Math.floor((session.closeBy - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    updateCountdown();

    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [isOpen, session]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !submittingUtr) {
        onCancel?.();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, submittingUtr, onCancel]);

  if (!isOpen || !session) return null;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const amountText = `${currencySymbol}${Number(session.expectedTotal || 0).toLocaleString(
    "en-IN"
  )}`;

  const handleCopyUpi = () => {
    if (!session.merchantUpiId) return;
    navigator.clipboard?.writeText(session.merchantUpiId);
    setCopiedUpi(true);
    showToast("UPI ID copied", "success");
    setTimeout(() => setCopiedUpi(false), 1800);
  };

  const handleUtrSubmit = async (e) => {
    e.preventDefault();
    const cleaned = utrInput.replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z0-9]{8,24}$/.test(cleaned)) {
      showToast("Enter the 12-digit UTR / UPI reference number from your UPI app", "error");
      return;
    }

    setSubmittingUtr(true);
    try {
      const res = await submitUpiUtr({
        internalOrderId: session.internalOrderId,
        utrNumber: cleaned,
      });
      if (res?.order) {
        onConfirmed?.(res.order, true);
      }
    } catch (err) {
      showToast(err?.message || "Failed to submit UTR reference", "error");
    } finally {
      setSubmittingUtr(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scan Dynamic UPI QR to Pay"
      className="fixed inset-0 z-[130] flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-[#1A1718]/70 backdrop-blur-xs"
        onClick={() => {
          if (!submittingUtr) onCancel?.();
        }}
      />

      <div className="relative z-10 w-full max-w-md rounded-[4px] overflow-hidden bg-[#FBF7EE] border border-[#D4AF63]/60 shadow-2xl flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="bg-[#2B0E17] text-[#F7F1E5] px-5 py-4 border-b border-[#D4AF63]/30 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[2px] bg-[#D4AF63] text-[#2B0E17] text-[10px] font-bold uppercase tracking-[0.18em]">
                <ShieldCheck className="w-3 h-3" /> Instant Order QR
              </span>
              <h3 className="font-serif text-xl text-[#F7F1E5] mt-2">{storeName}</h3>
              <p className="text-[11px] text-[#F7F1E5]/75">
                Order {session.orderNumber}
              </p>
            </div>

            <button
              type="button"
              disabled={submittingUtr}
              onClick={onCancel}
              aria-label="Cancel QR payment"
              className="w-8 h-8 rounded-[2px] flex items-center justify-center text-[#F7F1E5]/75 hover:text-[#F1D889] hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-40"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 pt-3 border-t border-white/12 flex items-baseline justify-between gap-2">
            <div>
              <span className="text-[11px] uppercase tracking-[0.16em] text-[#F1D889]/85 block">
                Exact Amount Locked
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-[#F7F1E5]/75 mt-0.5 tabular-nums">
                <Clock className="w-3 h-3 text-[#D4AF63]" /> Expires in {mins}:{secs}
              </span>
            </div>
            <span className="text-2xl font-serif font-semibold text-[#F1D889] tabular-nums">
              {amountText}
            </span>
          </div>
        </div>

        {/* Body */}
        <div
          data-lenis-prevent=""
          data-lenis-prevent-wheel=""
          data-lenis-prevent-touch=""
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain rk-filter-scroll p-5 space-y-4 text-center"
        >
          <p className="text-xs text-[#1A1718]/75">
            Scan with <strong>GPay, PhonePe, Paytm, BHIM</strong> or any UPI app.
            The amount ({amountText}) is pre-filled for this order only.
          </p>

          <div className="mx-auto w-60 max-w-full p-3 rounded-[4px] bg-white border border-[#38131E]/18 shadow-sm">
            {session.qrImageUrl ? (
              <img
                src={session.qrImageUrl}
                alt={`UPI QR Code for Order ${session.orderNumber}`}
                className="w-full h-auto aspect-square object-contain mx-auto"
              />
            ) : (
              <div className="aspect-square flex items-center justify-center text-xs text-[#38131E]">
                QR image unavailable
              </div>
            )}
          </div>

          <div className="space-y-3 text-left pt-1">
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[2px] bg-white border border-[#38131E]/15">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#38131E]/65 font-semibold">
                  Payee UPI ID
                </p>
                <p className="text-xs font-mono font-semibold text-[#1A1718] truncate">
                  {session.merchantUpiId}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyUpi}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[2px] border border-[#38131E]/22 bg-[#F7F1E5] text-[11px] font-medium text-[#38131E] hover:border-[#38131E] cursor-pointer shrink-0"
              >
                {copiedUpi ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copiedUpi ? "Copied" : "Copy"}
              </button>
            </div>

            {session.upiUri && (
              <a
                href={session.upiUri}
                className="sm:hidden w-full min-h-[42px] px-4 py-2 rounded-[2px] border border-[#38131E]/30 bg-white text-[#38131E] text-xs uppercase tracking-[0.16em] font-semibold flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Open Installed UPI App
              </a>
            )}

            <form onSubmit={handleUtrSubmit} className="space-y-2.5 pt-1">
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#38131E] font-semibold">
                Enter 12-digit UTR / UPI Reference Number *
              </label>
              <input
                type="text"
                required
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value)}
                placeholder="e.g. 434512345678"
                className="w-full px-3.5 py-2.5 rounded-[2px] border border-[#38131E]/25 bg-white text-sm font-mono text-[#1A1718] focus:outline-none focus:ring-1 focus:ring-[#D4AF63]"
              />
              <button
                type="submit"
                disabled={submittingUtr}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-[2px] bg-[#38131E] hover:bg-[#2B0E17] text-[#F1D889] text-xs uppercase tracking-[0.18em] font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {submittingUtr ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Confirming…
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" /> Submit Payment Reference
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-[#F7F1E5] border-t border-[#38131E]/12 flex items-center justify-between text-[11px] text-[#1A1718]/65 shrink-0">
          <span>Fresh QR generated for this order</span>
          <button
            type="button"
            disabled={submittingUtr}
            onClick={onCancel}
            className="text-red-700 font-semibold hover:underline cursor-pointer disabled:opacity-50"
          >
            Cancel Payment
          </button>
        </div>
      </div>
    </div>
  );
}
