import express from "express";
import {
  createDynamicQrOrder,
  checkQrPaymentStatus,
  submitUpiUtr,
  cancelPendingPayment,
} from "../controllers/payment.controller.js";
import { protectRoute } from "../middlewares/auth.middleware.js";

const router = express.Router();

router.post("/create-qr", protectRoute, createDynamicQrOrder);
router.get("/qr-status/:internalOrderId", protectRoute, checkQrPaymentStatus);
router.post("/submit-utr", protectRoute, submitUpiUtr);
router.post("/cancel-order", protectRoute, cancelPendingPayment);

export default router;
