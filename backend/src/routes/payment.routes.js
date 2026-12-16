import express from "express";
import rateLimit from "express-rate-limit";
import {
  createDynamicQrOrder,
  checkQrPaymentStatus,
  submitUpiUtr,
  cancelPendingPayment,
} from "../controllers/payment.controller.js";
import { protectRoute } from "../middlewares/auth.middleware.js";
import { botGuard } from "../middlewares/botGuard.middleware.js";

const router = express.Router();

// Per-account limits (the per-IP limits live in server.js).
const userKey = (prefix) => (req) => `${prefix}:${String(req.user?._id || "anon")}`;

const qrAccountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 6,
  keyGenerator: userKey("qr"),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many payment QRs generated. Please wait a few minutes and try again." },
});

const utrAccountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  keyGenerator: userKey("utr"),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many payment reference attempts. Please wait a few minutes and try again." },
});

router.post(
  "/create-qr",
  protectRoute,
  qrAccountLimiter,
  botGuard({ minElapsedMs: 1000 }),
  createDynamicQrOrder
);
router.get("/qr-status/:internalOrderId", protectRoute, checkQrPaymentStatus);
router.post("/submit-utr", protectRoute, utrAccountLimiter, submitUpiUtr);
router.post("/cancel-order", protectRoute, cancelPendingPayment);

export default router;
