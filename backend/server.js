import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import mongoSanitize from "express-mongo-sanitize";
import xssLib from "xss-clean/lib/xss.js";
import { connectDB } from "./src/lib/db.js";
import mongoose from "mongoose";
import { startQrExpirySweep } from "./src/services/paymentWindow.service.js";
import { isAllowedOrigin, parseAllowedOrigins } from "./src/lib/security.js";
import authRoutes from "./src/routes/auth.routes.js";
import collectionRoutes from "./src/routes/collection.routes.js";
import cartRoutes from "./src/routes/cart.routes.js";
import couponRoutes from "./src/routes/coupon.routes.js";
import wishlistRoutes from "./src/routes/wishlist.routes.js";
import productRoutes from "./src/routes/product.routes.js";
import orderRoutes from "./src/routes/order.routes.js";
import typeRoutes from "./src/routes/type.routes.js";
import settingsRoutes from "./src/routes/settings.routes.js";
import adminRoutes from "./src/routes/admin.routes.js";
import reviewRoutes from "./src/routes/review.routes.js";
import paymentRoutes from "./src/routes/payment.routes.js";
import seoRoutes from "./src/routes/seo.routes.js";
import complianceRoutes from "./src/routes/compliance.routes.js";
import mlRoutes from "./src/routes/ml.routes.js";
import {
  getActiveCampaigns,
  trackCampaignEvent,
} from "./src/controllers/adminControllers/admin.cms.controller.js";
import { recordStorefrontEvent } from "./src/controllers/adminControllers/admin.analytics.controller.js";
import fs from "fs";
import path from "path";

const PORT = Number(process.env.PORT) || 5000;
const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);

const uploadsDir = path.resolve("uploads");
// Built storefront (npm run build -> frontend/dist), served from this same app
// so revakalp.com hosts both the website and the /api backend.
const frontendDist = path.resolve("frontend", "dist");
const frontendIndex = path.join(frontendDist, "index.html");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}

const allowedOrigins = parseAllowedOrigins(
  process.env.CORS_ORIGIN,
  process.env.FRONTEND_URL
);

const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (isAllowedOrigin(origin, allowedOrigins)) {
      return callback(null, true);
    }
    if (process.env.NODE_ENV !== "production") {
      return callback(null, true);
    }
    const err = new Error("Origin not allowed by CORS");
    err.statusCode = 403;
    return callback(err, false);
  },
  credentials: true,
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "Cache-Control",
    "Pragma",
    "Accept",
    "X-Requested-With",
  ],
  optionsSuccessStatus: 204,
  maxAge: 600,
};

app.use(cors(corsOptions));

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "https://challenges.cloudflare.com", "https://www.googletagmanager.com", "https://www.google-analytics.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        connectSrc: ["'self'", "https:"],
        mediaSrc: ["'self'", "blob:", "https:"],
        frameSrc: ["'self'", "https://maps.google.com", "https://www.google.com", "https://challenges.cloudflare.com", "https://www.googletagmanager.com"],
        workerSrc: ["'self'", "blob:"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    frameguard: { action: "deny" },
    noSniff: true,
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);

app.use((req, res, next) => {
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(self)"
  );
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  next();
});

const { clean: xssClean } = xssLib;
const sanitizeRequest = (req, res, next) => {
  if (req.body && typeof req.body === "object") {
    req.body = mongoSanitize.sanitize(req.body);
  }
  if (req.query && typeof req.query === "object") {
    const safeQuery = xssClean(mongoSanitize.sanitize(req.query));
    Object.defineProperty(req, "query", {
      value: safeQuery,
      writable: true,
      configurable: true,
      enumerable: true,
    });
  }
  if (req.params && typeof req.params === "object") {
    req.params = mongoSanitize.sanitize(req.params);
  }
  next();
};

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests from this IP, please try again after 15 minutes" },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many authentication attempts, please try again shortly" },
});

const paymentLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many payment attempts, please wait a few minutes before retrying" },
});

const couponLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many coupon checks, please try again shortly" },
});

const grievanceLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many grievance submissions from this IP, please wait an hour" },
});

const mlLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many ML analysis requests, please try again shortly" },
});

const analyticsEventLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 180,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many telemetry events, please slow down" },
});

app.use("/api", apiLimiter);
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/signup", authLimiter);
app.use("/api/auth/forgot-password", authLimiter);
app.use("/api/auth/verify-otp-reset", authLimiter);
app.use("/api/payment/create-qr", paymentLimiter);
app.use("/api/payment/submit-utr", paymentLimiter);
app.use("/api/payment/cancel-order", paymentLimiter);
app.use("/api/orders/place", paymentLimiter);
app.use("/api/coupons/verify", couponLimiter);
app.use("/api/compliance/grievance", grievanceLimiter);

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(cookieParser());
app.use(sanitizeRequest);

app.use("/api/auth", authRoutes);
app.use("/api/collections", collectionRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/coupons", couponRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/types", typeRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/payment", paymentRoutes);
app.use("/api/compliance", complianceRoutes);
app.use("/api/ml", mlLimiter, mlRoutes);
app.get("/api/cms/active", getActiveCampaigns);
app.post("/api/cms/:id/track", trackCampaignEvent);
app.post("/api/analytics/event", analyticsEventLimiter, recordStorefrontEvent);
app.use("/", seoRoutes);

// Unknown API routes return JSON, never the storefront HTML
app.use("/api", (req, res) => {
  res.status(404).json({ message: "Not found" });
});

// Storefront: static assets + single-page-app fallback for client-side routes.
// Mirrors frontend/public/.htaccess: prerendered pages in dist/_pages, the app
// shell for client-only routes, and a real 404 (that still boots the app) otherwise.
if (fs.existsSync(frontendIndex)) {
  const pagesDir = path.join(frontendDist, "_pages");
  const appShell = path.join(frontendDist, "app-shell.html");
  const notFoundPage = path.join(frontendDist, "404.html");
  const CLIENT_ONLY_ROUTE =
    /^\/(?:(?:shop|cart|place-order|order-success|orders|my-profile|wishlist|login|signup|forgot-password|reset-password|explore-jobs|shipping-policy|cancellation-refund-policy)\/?$|(?:product|shop|track)\/)/;

  // The prerender folder is an implementation detail, never a public URL
  app.use((req, res, next) => {
    if (/^\/+_pages(?:\/|$)/.test(req.path)) {
      return res.status(404).json({ message: "Not found" });
    }
    return next();
  });

  app.use(
    express.static(frontendDist, {
      index: false,
      setHeaders(res, filePath) {
        if (filePath.endsWith(".html")) {
          res.setHeader("Cache-Control", "no-cache");
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        } else {
          res.setHeader("Cache-Control", "public, max-age=86400");
        }
      },
    })
  );

  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    res.setHeader("Cache-Control", "no-cache");

    if (req.path === "/") return res.sendFile(frontendIndex);
    if (req.path === "/textile-atlas") return res.redirect(301, "/heritage");
    if (req.path.length > 1 && req.path.endsWith("/")) {
      const query = req.originalUrl.slice(req.path.length);
      return res.redirect(301, req.path.replace(/\/+$/, "") + query);
    }

    let relative = "";
    try {
      relative = decodeURIComponent(req.path).replace(/^\/+/, "");
    } catch {
      relative = "";
    }
    const prerendered = path.resolve(pagesDir, `${relative}.html`);
    if (prerendered.startsWith(pagesDir + path.sep) && fs.existsSync(prerendered)) {
      return res.sendFile(prerendered);
    }

    const hasShell = fs.existsSync(appShell);
    if (CLIENT_ONLY_ROUTE.test(req.path) || !hasShell) {
      return res.sendFile(hasShell ? appShell : frontendIndex);
    }
    return res.status(404).sendFile(fs.existsSync(notFoundPage) ? notFoundPage : appShell);
  });
} else {
  console.warn(
    `Storefront build not found at ${frontendIndex}. Run "npm run build" to serve the website.`
  );
}

// Global error handler — never expose internal stack traces to clients
app.use((err, req, res, _next) => {
  if (err?.name === "MulterError") {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        message: "Image file is too large. Maximum allowed size is 15 MB per image.",
      });
    }
    if (err.code === "LIMIT_FILE_COUNT") {
      return res.status(400).json({
        message: "Too many files selected. Maximum 10 images per upload.",
      });
    }
    return res.status(400).json({ message: err.message || "Invalid file upload" });
  }
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Malformed JSON request body" });
  }
  if (err?.statusCode === 400 || err?.statusCode === 403 || err?.statusCode === 413) {
    return res.status(err.statusCode).json({ message: err.message || "Request error" });
  }
  console.error("Unhandled server error:", err?.message || err);
  return res.status(500).json({ message: "Internal Server Error" });
});

app.listen(PORT, () => {
  console.log("Revakalp server listening on port " + PORT);

  connectDB();
  // Cancel unpaid QR orders whose 5-minute window (plus UTR grace) has passed.
  startQrExpirySweep({ isReady: () => mongoose.connection.readyState === 1 });
  if (!process.env.MONGO_URI) {
    console.error("MONGO_URI environment variable is NOT loaded.");
  }
  if (!process.env.JWT_SECRET) {
    console.error("JWT_SECRET environment variable is NOT loaded.");
  }
});
