export const protectAdminRoute = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: "Unauthorized - Authentication required" });
  }
  if (req.user.role !== "admin") {
    return res.status(403).json({ message: "Forbidden - Admin access required" });
  }

  const allowedRaw = String(process.env.ADMIN_ALLOWED_EMAILS || "").trim();
  if (allowedRaw) {
    const allowedEmails = allowedRaw
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);
    const userEmail = String(req.user.email || "").trim().toLowerCase();
    if (allowedEmails.length > 0 && !allowedEmails.includes(userEmail)) {
      return res.status(403).json({ message: "Forbidden - Admin access required" });
    }
  }

  return next();
};
