import Settings, { VALID_THEME_SCHEMES } from "../../models/settings.model.js";
import { writePublishedTheme } from "../../lib/publishedThemeStore.js";
import { generateDynamicUpiQr } from "../../lib/upiQr.js";

const ALLOWED_THEME_SCHEMES = new Set(VALID_THEME_SCHEMES);
const ALLOWED_THEME_MODES = new Set(["light", "dark"]);

// Get settings (single document, always returns one)
export const getSettings = async (req, res) => {
  try {
    const settings = await Settings.getSettings();
    writePublishedTheme({
      themeScheme: settings.themeScheme,
      themeMode: settings.themeMode,
    });
    res.status(200).json(settings);
  } catch (error) {
    console.error("Error in getSettings:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// Update settings
export const updateSettings = async (req, res) => {
  try {
    let settings = await Settings.findOne();

    if (!settings) {
      settings = await Settings.create({});
    }

    const allowedFields = [
      "storeName",
      "supportEmail",
      "currency",
      "currencySymbol",
      "freeShippingThreshold",
      "deliveryFee",
      "codEnabled",
      "stripeEnabled",
      "upiEnabled",
      "merchantUpiUri",
      "merchantUpiId",
      "merchantUpiName",
      "stripeKey",
      "emailNotifications",
      "admin2FA",
      "maintenanceMode",
      "storeDescription",
      "phone",
      "address",
      "legalEntityName",
      "gstin",
      "grievanceOfficerName",
      "grievanceOfficerDesignation",
      "grievanceOfficerEmail",
      "grievanceOfficerPhone",
      "countryOfOriginDefault",
      "themeScheme",
      "themeMode",
    ];

    if (
      req.body.themeScheme !== undefined &&
      !ALLOWED_THEME_SCHEMES.has(req.body.themeScheme)
    ) {
      return res.status(400).json({ message: "Invalid themeScheme value" });
    }
    if (
      req.body.themeMode !== undefined &&
      !ALLOWED_THEME_MODES.has(req.body.themeMode)
    ) {
      return res.status(400).json({ message: "Invalid themeMode value" });
    }

    const updates = {};
    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    if (updates.currency) {
      const symbolMap = {
        INR: "₹",
        USD: "$",
        EUR: "€",
      };
      updates.currencySymbol = symbolMap[updates.currency] || "₹";
    }

    Object.assign(settings, updates);
    await settings.save();

    writePublishedTheme({
      themeScheme: settings.themeScheme,
      themeMode: settings.themeMode,
    });

    res.status(200).json({
      message: "Settings updated successfully",
      settings,
    });
  } catch (error) {
    console.error("Error in updateSettings:", error.message);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const previewUpiQr = async (req, res) => {
  try {
    const settings = await Settings.getSettings();
    const {
      merchantUpiUri = settings?.merchantUpiUri || process.env.MERCHANT_UPI_URI || "",
      merchantUpiId = settings?.merchantUpiId || process.env.MERCHANT_UPI_ID || "",
      merchantUpiName = settings?.merchantUpiName || settings?.storeName || "Revakalp",
      sampleAmount = 199,
    } = req.body || {};

    const parsedAmount = Number(sampleAmount);
    const validAmount =
      Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 199;

    const preview = await generateDynamicUpiQr({
      merchantUpiUri,
      merchantUpiId,
      merchantUpiName,
      storeName: settings?.storeName || "Revakalp",
      orderNumber: `TEST-${Date.now().toString().slice(-6)}`,
      total: validAmount,
    });

    if (!preview) {
      return res.status(400).json({
        success: false,
        message: "Upload your UPI QR or enter a valid Merchant UPI ID (e.g. name@okicici) to preview.",
      });
    }

    return res.status(200).json({
      success: true,
      ...preview,
      sampleAmount: validAmount,
    });
  } catch (error) {
    console.error("Error generating preview UPI QR:", error.message);
    return res.status(500).json({
      success: false,
      message: "Failed to generate preview UPI QR",
    });
  }
};
