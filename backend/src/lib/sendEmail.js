import dns from "dns";
import nodemailer from "nodemailer";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore on older Node runtimes
}

let cachedTransporter = null;
let cachedConfigKey = "";

const getSmtpConfig = () => {
  const host = String(process.env.SMTP_HOST || "smtp.gmail.com").trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = String(
    process.env.SMTP_EMAIL || process.env.EMAIL_USER || ""
  ).trim();
  const pass = String(
    process.env.SMTP_PASSWORD || process.env.EMAIL_PASS || ""
  ).trim();
  const fromName = String(process.env.FROM_NAME || "Revakalp").trim();
  const fromEmail = String(
    process.env.FROM_EMAIL || user || "revakalp.official@gmail.com"
  ).trim();

  return { host, port, user, pass, fromName, fromEmail };
};

const getTransporter = () => {
  const { host, port, user, pass } = getSmtpConfig();
  const configKey = `${host}:${port}:${user}`;

  if (cachedTransporter && cachedConfigKey === configKey) {
    return cachedTransporter;
  }

  cachedConfigKey = configKey;
  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    pool: true,
    maxConnections: 3,
    maxMessages: 50,
    family: 4,
    lookup: (hostname, options, callback) => {
      dns.lookup(hostname, { ...options, family: 4 }, callback);
    },
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 10000,
    auth: {
      user,
      pass,
    },
  });

  return cachedTransporter;
};

export const sendEmail = async (options) => {
  const { fromName, fromEmail } = getSmtpConfig();
  const transporter = getTransporter();

  try {
    const message = {
      from: `${fromName} <${fromEmail}>`,
      to: options.email,
      subject: options.subject,
      text: options.message,
      ...(options.html ? { html: options.html } : {}),
    };

    const info = await transporter.sendMail(message);
    console.log("Email sent:", info.messageId);
    return info;
  } catch (smtpError) {
    cachedTransporter = null;
    console.error("Email send error:", smtpError?.message || smtpError);
    throw smtpError;
  }
};