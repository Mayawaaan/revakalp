import express from "express";
import {
  getUserOrders,
  getOrderById,
  placeOrder,
  reorderItems,
  adminGetAllOrders,
  adminUpdateOrderStatus,
  trackOrder,
  getInvoice,
} from "../controllers/order.controller.js";
import { protectRoute } from "../middlewares/auth.middleware.js";
import { protectAdminRoute } from "../middlewares/admin.middleware.js";
import rateLimit from "express-rate-limit";
import { botGuard } from "../middlewares/botGuard.middleware.js";

const router = express.Router();

// Per-account cap on COD orders, on top of the per-IP payment limit in server.js.
const placeOrderAccountLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 6,
  keyGenerator: (req) => `place:${String(req.user?._id || "anon")}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many orders placed in a short time. Please contact us if you need help." },
});

// Admin routes first so /:orderId never shadows /all
router.get("/all", protectRoute, protectAdminRoute, adminGetAllOrders);
router.put("/status/:orderId", protectRoute, protectAdminRoute, adminUpdateOrderStatus);

// User routes
router.get("/", protectRoute, getUserOrders);
router.post(
  "/place",
  protectRoute,
  placeOrderAccountLimiter,
  botGuard({ minElapsedMs: 1000 }),
  placeOrder
);
router.post("/reorder/:orderId", protectRoute, reorderItems);
router.get("/:orderId/track", protectRoute, trackOrder);
router.get("/:orderId/invoice", protectRoute, getInvoice);
router.get("/:orderId", protectRoute, getOrderById);

export default router;
