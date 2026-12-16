import Order from "../models/order.model.js";
import { releaseReservationById } from "./inventory.service.js";

/** How long a generated UPI QR can be paid. */
export const QR_PAYMENT_WINDOW_MS = 5 * 60 * 1000;

/**
 * Extra time after the QR closes during which a customer who paid at the last
 * moment can still type in their UTR. After this the order is cancelled and
 * its stock hold is released.
 */
export const UTR_GRACE_MS = 5 * 60 * 1000;

/** Stock hold for a checkout: the QR window plus the UTR grace period. */
export const CHECKOUT_HOLD_MS = QR_PAYMENT_WINDOW_MS + UTR_GRACE_MS;

/**
 * Stock hold after a customer submits a UTR: the order is waiting for an admin to
 * match the payment, so its pieces must not be sold to someone else meanwhile.
 */
export const VERIFICATION_HOLD_MS = 7 * 24 * 60 * 60 * 1000;

/** Abuse caps for one account. */
export const MAX_QR_SESSIONS_PER_HOUR = 8;
export const MAX_ORDERS_AWAITING_VERIFICATION = 3;

export function getUtrDeadline(order) {
  if (!order?.qrExpiresAt) return null;
  return new Date(new Date(order.qrExpiresAt).getTime() + UTR_GRACE_MS);
}

/**
 * Describes where a pending QR order stands on the payment clock.
 * - open: QR can still be paid
 * - grace: QR closed, UTR still accepted
 * - closed: past the UTR deadline with no UTR, so the order should be cancelled
 */
export function getQrWindowState(order, now = Date.now()) {
  if (!order?.qrExpiresAt || order.utrNumber) return "open";
  const expiresAt = new Date(order.qrExpiresAt).getTime();
  if (now < expiresAt) return "open";
  if (now < expiresAt + UTR_GRACE_MS) return "grace";
  return "closed";
}

/** Cancels one abandoned QR order and releases its stock hold. Idempotent. */
export async function cancelAbandonedQrOrder(order, note) {
  if (!order || order.status !== "PendingPayment") return false;
  if (order.paymentStatus === "verified_success") return false;

  for (const token of order.reservationIds || []) {
    await releaseReservationById(token, "released", note);
  }

  const updated = await Order.findOneAndUpdate(
    {
      _id: order._id,
      status: "PendingPayment",
      paymentStatus: { $ne: "verified_success" },
    },
    {
      $set: { status: "Cancelled", paymentStatus: "verified_failure" },
      $push: {
        statusHistory: {
          status: "Cancelled",
          timestamp: new Date(),
          note,
          actor: "system",
        },
      },
    },
    { new: true }
  );

  if (updated) {
    order.status = updated.status;
    order.paymentStatus = updated.paymentStatus;
  }
  return Boolean(updated);
}

function abandonedQrFilter(extra = {}) {
  return {
    status: "PendingPayment",
    paymentMethod: "upi_qr",
    paymentStatus: "initiated",
    $or: [{ utrNumber: { $exists: false } }, { utrNumber: "" }],
    ...extra,
  };
}

/**
 * Cancels every QR order whose payment window and UTR grace period have both
 * passed without a UTR. Safe to run repeatedly and from several places.
 */
export async function expireStaleQrOrders({ userId = null, limit = 200 } = {}) {
  const cutoff = new Date(Date.now() - UTR_GRACE_MS);
  const filter = abandonedQrFilter({ qrExpiresAt: { $lt: cutoff } });
  if (userId) filter.userId = userId;

  const stale = await Order.find(filter).limit(limit);
  let cancelled = 0;
  for (const order of stale) {
    if (await cancelAbandonedQrOrder(order, "Payment window expired without a UTR")) {
      cancelled += 1;
    }
  }
  return cancelled;
}

/**
 * Cancels the account's earlier QR sessions that never received a UTR, so one
 * customer cannot pile up stock holds by generating QR after QR.
 */
export async function supersedeOpenQrSessions(userId) {
  const open = await Order.find(abandonedQrFilter({ userId })).limit(50);
  for (const order of open) {
    await cancelAbandonedQrOrder(order, "Replaced by a newer payment QR");
  }
  return open.length;
}

/** Returns a message when the account has hit a checkout abuse cap. */
export async function getCheckoutAbuseBlock(userId) {
  const since = new Date(Date.now() - 60 * 60 * 1000);
  const [recentSessions, awaitingVerification] = await Promise.all([
    Order.countDocuments({
      userId,
      paymentMethod: "upi_qr",
      createdAt: { $gte: since },
    }),
    Order.countDocuments({
      userId,
      status: "PendingPayment",
      paymentStatus: "pending",
    }),
  ]);

  if (recentSessions >= MAX_QR_SESSIONS_PER_HOUR) {
    return "Too many payment attempts in the last hour. Please try again later or contact us for help.";
  }
  if (awaitingVerification >= MAX_ORDERS_AWAITING_VERIFICATION) {
    return "You already have orders waiting for payment verification. We'll confirm them shortly; please contact us if you need help.";
  }
  return null;
}

let sweepTimer = null;

/**
 * Runs expireStaleQrOrders on an interval. `isReady` lets the caller skip runs
 * while the database is disconnected.
 */
export function startQrExpirySweep({ intervalMs = 60 * 1000, isReady = () => true } = {}) {
  if (sweepTimer) return sweepTimer;
  sweepTimer = setInterval(async () => {
    if (!isReady()) return;
    try {
      const cancelled = await expireStaleQrOrders();
      if (cancelled > 0) {
        console.log(`Payment sweep: cancelled ${cancelled} expired QR order(s)`);
      }
    } catch (error) {
      console.error("Payment sweep failed:", error.message);
    }
  }, intervalMs);
  sweepTimer.unref?.();
  return sweepTimer;
}
