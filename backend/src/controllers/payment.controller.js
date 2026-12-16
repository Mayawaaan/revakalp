import crypto from "crypto";
import mongoose from "mongoose";
import Cart from "../models/cart.model.js";
import Product from "../models/product.model.js";
import Settings from "../models/settings.model.js";
import Order from "../models/order.model.js";
import { calculateOrderTotals } from "../services/pricing.service.js";
import {
  reserveOrderItemsAtomic,
  releaseReservationById,
  extendReservations,
} from "../services/inventory.service.js";
import {
  QR_PAYMENT_WINDOW_MS,
  CHECKOUT_HOLD_MS,
  VERIFICATION_HOLD_MS,
  getUtrDeadline,
  getQrWindowState,
  cancelAbandonedQrOrder,
  expireStaleQrOrders,
  supersedeOpenQrSessions,
  getCheckoutAbuseBlock,
} from "../services/paymentWindow.service.js";
import { buildDynamicUpiUri, generateDynamicUpiQr } from "../lib/upiQr.js";

export { buildDynamicUpiUri };

async function cleanupFailedCheckout(reservations, createdOrder, reason) {
  for (const r of reservations) {
    await releaseReservationById(r.reservationToken, "released", reason);
  }
  if (createdOrder) {
    await Order.findByIdAndUpdate(createdOrder._id, {
      status: "Cancelled",
      paymentStatus: "verified_failure",
    }).catch(() => {});
  }
}

async function prepareCheckoutOrder({
  userId,
  shippingAddress,
  paymentMethod,
  notes,
  settings,
  noteTag = "",
  qrExpiresAt = undefined,
  holdMs = undefined,
}) {
  if (!shippingAddress?.street || !shippingAddress?.city || !shippingAddress?.phone) {
    const err = new Error("Complete shipping address and phone are required");
    err.statusCode = 400;
    throw err;
  }

  const cart = await Cart.findOne({ userId });
  if (!cart || !cart.items || cart.items.length === 0) {
    const err = new Error("Your cart is empty");
    err.statusCode = 400;
    throw err;
  }

  const productIds = cart.items.map((item) => item.productId);
  const products = await Product.find({ _id: { $in: productIds } });
  const productMap = new Map(products.map((p) => [p._id.toString(), p]));

  const totals = calculateOrderTotals({
    cartItems: cart.items,
    productMap,
    discountPercentage: cart.discountPercentage || 0,
    settings,
    city: shippingAddress.city,
  });

  if (totals.missingProductIds.length > 0 || totals.lineItems.length === 0) {
    const err = new Error("Some items in your cart are no longer available.");
    err.statusCode = 400;
    throw err;
  }

  if (totals.expectedAmountPaise < 100) {
    const err = new Error("Order total is below the minimum gateway amount.");
    err.statusCode = 400;
    throw err;
  }

  const held = await reserveOrderItemsAtomic({
    lineItems: totals.lineItems,
    userId,
    channel: "web",
    ...(holdMs ? { holdMs } : {}),
  });

  const estimatedDelivery = new Date();
  estimatedDelivery.setDate(estimatedDelivery.getDate() + 7);
  const orderNumber = `ORD-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const resolvedNotes = noteTag
    ? notes
      ? `${notes}\n${noteTag}`
      : noteTag
    : notes;

  try {
    const createdOrder = await Order.create({
      orderNumber,
      userId,
      items: totals.lineItems.map(({ product: _p, ...rest }) => rest),
      shippingAddress,
      channel: "web",
      paymentMethod,
      paymentStatus: "initiated",
      expectedAmountPaise: totals.expectedAmountPaise,
      currency: "INR",
      couponCode: cart.couponCode || "",
      reservationIds: held.map((r) => r.reservationToken),
      subtotal: totals.subtotal,
      discount: totals.discount,
      deliveryFee: totals.deliveryFee,
      total: totals.total,
      status: "PendingPayment",
      estimatedDelivery,
      ...(qrExpiresAt ? { qrExpiresAt } : {}),
      notes: resolvedNotes,
    });

    return { createdOrder, totals, held, orderNumber };
  } catch (createErr) {
    await cleanupFailedCheckout(held, null, "Order record creation failed");
    throw createErr;
  }
}

export const createDynamicQrOrder = async (req, res) => {
  const reservations = [];
  let createdOrder = null;

  try {
    const settings = await Settings.getSettings();
    if (settings?.upiEnabled === false) {
      return res.status(400).json({
        success: false,
        message: "UPI QR payment is currently disabled",
      });
    }

    const merchantUpiUri = settings?.merchantUpiUri || process.env.MERCHANT_UPI_URI || "";
    const merchantUpiId = settings?.merchantUpiId || process.env.MERCHANT_UPI_ID || "";
    const merchantUpiName =
      settings?.merchantUpiName || settings?.storeName || "Revakalp";

    const configCheck = buildDynamicUpiUri({
      merchantUpiUri,
      merchantUpiId,
      merchantUpiName,
      storeName: settings?.storeName,
      orderNumber: "CHECK",
      total: 1,
    });

    if (!configCheck) {
      return res.status(503).json({
        success: false,
        message:
          "Your store UPI QR is not configured yet. Upload your UPI QR or enter your UPI ID in Admin -> Settings -> Payments.",
      });
    }

    const userId = req.user._id;
    const { shippingAddress, notes = "" } = req.body;

    await expireStaleQrOrders({ userId });
    const abuseBlock = await getCheckoutAbuseBlock(userId);
    if (abuseBlock) {
      return res.status(429).json({ success: false, message: abuseBlock });
    }
    // Free the stock held by this account's earlier, unpaid QR sessions.
    await supersedeOpenQrSessions(userId);

    const expiresAt = new Date(Date.now() + QR_PAYMENT_WINDOW_MS);
    const closeByUnix = Math.floor(expiresAt.getTime() / 1000);

    const prepared = await prepareCheckoutOrder({
      userId,
      shippingAddress,
      paymentMethod: "upi_qr",
      notes,
      settings,
      noteTag: "[DYNAMIC UPI QR]",
      qrExpiresAt: expiresAt,
      holdMs: CHECKOUT_HOLD_MS,
    });
    reservations.push(...prepared.held);
    createdOrder = prepared.createdOrder;
    const { totals, orderNumber } = prepared;

    const qrResult = await generateDynamicUpiQr({
      merchantUpiUri,
      merchantUpiId,
      merchantUpiName,
      storeName: settings?.storeName,
      orderNumber,
      total: totals.total,
    });

    createdOrder.gatewayQrId = `upi_qr_${orderNumber}`;
    await createdOrder.save();

    return res.status(200).json({
      success: true,
      mode: "direct_upi_qr",
      qrId: createdOrder.gatewayQrId,
      qrImageUrl: qrResult.qrImageUrl,
      upiUri: qrResult.upiUri,
      merchantUpiId: qrResult.merchantUpiId,
      merchantUpiName: qrResult.merchantUpiName,
      closeBy: closeByUnix * 1000,
      utrDeadline: getUtrDeadline(createdOrder)?.getTime() ?? null,
      internalOrderId: createdOrder._id,
      orderNumber,
      expectedTotal: totals.total,
    });
  } catch (error) {
    await cleanupFailedCheckout(
      reservations,
      createdOrder,
      "Dynamic QR order creation failed"
    );

    const statusCode =
      error.statusCode || (error.code === "OUT_OF_STOCK" ? 409 : 500);
    return res.status(statusCode).json({
      success: false,
      message: error.message || "Failed to generate dynamic payment QR",
      productId: error.productId,
    });
  }
};

export const checkQrPaymentStatus = async (req, res) => {
  try {
    const { internalOrderId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(internalOrderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    const order = await Order.findOne({
      _id: internalOrderId,
      userId: req.user._id,
    });
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    if (order.paymentStatus === "verified_success") {
      return res.status(200).json({
        success: true,
        paid: true,
        status: "paid",
        order,
      });
    }

    const windowState = getQrWindowState(order);
    if (windowState === "closed") {
      await cancelAbandonedQrOrder(order, "Payment window expired without a UTR");
    }

    if (order.status === "Cancelled") {
      return res.status(200).json({
        success: true,
        paid: false,
        status: "cancelled",
      });
    }

    return res.status(200).json({
      success: true,
      paid: false,
      status: windowState === "grace" ? "expired" : "pending",
      awaitingVerification: Boolean(order.utrNumber),
      closeBy: order.qrExpiresAt ? new Date(order.qrExpiresAt).getTime() : null,
      utrDeadline: getUtrDeadline(order)?.getTime() ?? null,
    });
  } catch (error) {
    console.error("Error checking QR payment status:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to check QR payment status",
    });
  }
};

export const submitUpiUtr = async (req, res) => {
  try {
    const { internalOrderId, utrNumber } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(internalOrderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    const cleanUtr = String(utrNumber || "")
      .replace(/\s+/g, "")
      .toUpperCase();
    if (!/^[A-Z0-9]{8,24}$/.test(cleanUtr)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid 8-24 character UPI UTR / Reference number",
      });
    }

    const order = await Order.findOne({
      _id: internalOrderId,
      userId: req.user._id,
    });
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    if (order.paymentStatus === "verified_success") {
      return res.status(200).json({
        success: true,
        pendingVerification: false,
        order,
      });
    }

    if (order.status === "PendingPayment" && getQrWindowState(order) === "closed") {
      await cancelAbandonedQrOrder(order, "Payment window expired without a UTR");
      return res.status(410).json({
        success: false,
        expired: true,
        message:
          "The payment window for this order has closed. If money was debited, contact us with your UTR and we'll sort it out.",
      });
    }

    if (order.status !== "PendingPayment") {
      return res.status(400).json({
        success: false,
        message:
          order.status === "Cancelled"
            ? "This order was cancelled. If money was debited, contact us with your UTR."
            : "This order is no longer waiting for payment.",
      });
    }

    const duplicateUtr = await Order.findOne({
      utrNumber: cleanUtr,
      _id: { $ne: order._id },
    });
    if (duplicateUtr) {
      return res.status(409).json({
        success: false,
        message: "This UTR / UPI reference number has already been used for another order.",
      });
    }

    order.utrNumber = cleanUtr;
    order.gatewayPaymentId = cleanUtr;
    order.paymentStatus = "pending";
    order.statusHistory.push({
      status: order.status,
      timestamp: new Date(),
      note: `Customer submitted UPI UTR ${cleanUtr} for verification`,
      actor: "user",
    });
    await order.save();

    // Keep the pieces held until an admin matches the payment.
    await extendReservations(order.reservationIds || [], VERIFICATION_HOLD_MS);

    await Cart.findOneAndUpdate(
      { userId: order.userId },
      { items: [], couponCode: "", discountPercentage: 0 }
    );

    return res.status(200).json({
      success: true,
      pendingVerification: true,
      message: "UTR recorded. Order placed pending payment verification.",
      order,
    });
  } catch (error) {
    console.error("Error submitting UPI UTR:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to submit UPI UTR reference",
    });
  }
};

export const cancelPendingPayment = async (req, res) => {
  try {
    const { internalOrderId, gatewayOrderId } = req.body || {};
    const query = { userId: req.user._id, status: "PendingPayment" };
    if (internalOrderId) {
      query._id = internalOrderId;
    } else if (gatewayOrderId) {
      query.gatewayOrderId = gatewayOrderId;
    } else {
      return res.status(400).json({
        success: false,
        message: "Order identifier is required",
      });
    }

    const order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Pending order not found",
      });
    }

    if (order.paymentStatus !== "verified_success") {
      for (const token of order.reservationIds || []) {
        await releaseReservationById(
          token,
          "released",
          "Checkout cancelled by user"
        );
      }
      order.paymentStatus = "verified_failure";
      order.status = "Cancelled";
      order.statusHistory.push({
        status: "Cancelled",
        timestamp: new Date(),
        note: "Payment cancelled by customer",
        actor: "user",
      });
      await order.save();
    }

    return res.status(200).json({
      success: true,
      message: "Pending payment cancelled and reserved stock released",
    });
  } catch (error) {
    console.error("Error cancelling pending payment:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to cancel pending payment",
    });
  }
};
