import express from "express";
import {
  checkAuth,
  login,
  logout,
  signup,
  updateProfile,
  forgotPassword,
  resetPassword,
  refreshAccessToken,
  exportMyData,
  deleteMyAccount,
} from "../controllers/auth.controller.js";
import { protectRoute } from "../middlewares/auth.middleware.js";
import upload from "../middlewares/upload.middleware.js";
import rateLimit from "express-rate-limit";
import { botGuard } from "../middlewares/botGuard.middleware.js";

const router = express.Router();

const emailKey = (prefix) => (req) =>
  `${prefix}:${String(req.body?.email || "").trim().toLowerCase()}`;

// Per-account limits on top of the per-IP limits in server.js, so a botnet
// spread over many IPs still cannot hammer one account or one inbox.
const loginAccountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  keyGenerator: emailKey("login"),
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: "Too many failed sign-in attempts for this account. Please wait 15 minutes or reset your password.",
  },
});

const otpAccountLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  keyGenerator: emailKey("otp"),
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many reset codes requested for this email. Please try again in an hour." },
});

router.post(
  "/signup",
  upload.single("profilePic"),
  botGuard({ minElapsedMs: 2000 }),
  signup
);
router.post("/login", botGuard({ minElapsedMs: 700 }), loginAccountLimiter, login);
router.post("/logout", logout);
router.post("/refresh", refreshAccessToken);
router.post("/forgot-password", botGuard({ minElapsedMs: 1000 }), otpAccountLimiter, forgotPassword);
router.post("/verify-otp-reset", botGuard({ minElapsedMs: 1000 }), resetPassword);

router.put(
  "/update-profile",
  protectRoute,
  upload.single("profilePic"),
  (req, res, next) => {
    if (!req.body.fullName && !req.file) {
      return res.status(400).json({ message: "Nothing to update" });
    }
    next();
  },
  updateProfile
);

router.get("/check", protectRoute, checkAuth);
router.get("/my-data", protectRoute, exportMyData);
router.delete("/delete-account", protectRoute, deleteMyAccount);

export default router;
