import test, { describe } from "node:test";
import assert from "node:assert/strict";

import Order from "../src/models/order.model.js";
import Settings from "../src/models/settings.model.js";
import StockReservation from "../src/models/stockReservation.model.js";
import {
  QR_PAYMENT_WINDOW_MS,
  UTR_GRACE_MS,
  getQrWindowState,
} from "../src/services/paymentWindow.service.js";
import {
  createDynamicQrOrder,
  checkQrPaymentStatus,
  submitUpiUtr,
} from "../src/controllers/payment.controller.js";
import { botGuard } from "../src/middlewares/botGuard.middleware.js";

const ORDER_ID = "64b7f0c2a1b2c3d4e5f60718";
const USER_ID = "64b7f0c2a1b2c3d4e5f60001";

function mockRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function pendingQrOrder(overrides = {}) {
  return {
    _id: ORDER_ID,
    userId: USER_ID,
    status: "PendingPayment",
    paymentMethod: "upi_qr",
    paymentStatus: "initiated",
    utrNumber: "",
    reservationIds: ["rsv_a"],
    statusHistory: [],
    qrExpiresAt: new Date(Date.now() + QR_PAYMENT_WINDOW_MS),
    save: async function save() {
      return this;
    },
    ...overrides,
  };
}

describe("QR payment window", () => {
  test("window is five minutes, then a grace period for the UTR, then closed", () => {
    assert.equal(QR_PAYMENT_WINDOW_MS, 5 * 60 * 1000);
    const expiresAt = Date.now();
    const order = { qrExpiresAt: new Date(expiresAt) };
    assert.equal(getQrWindowState(order, expiresAt - 1000), "open");
    assert.equal(getQrWindowState(order, expiresAt + 1000), "grace");
    assert.equal(getQrWindowState(order, expiresAt + UTR_GRACE_MS + 1000), "closed");
    assert.equal(
      getQrWindowState({ ...order, utrNumber: "434512345678" }, expiresAt + UTR_GRACE_MS + 1000),
      "open",
      "a submitted UTR stops the clock"
    );
  });

  test("status reports 'expired' during the UTR grace period", async (t) => {
    const order = pendingQrOrder({ qrExpiresAt: new Date(Date.now() - 60_000) });
    t.mock.method(Order, "findOne", async () => order);

    const res = mockRes();
    await checkQrPaymentStatus({ params: { internalOrderId: ORDER_ID }, user: { _id: USER_ID } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.status, "expired");
    assert.ok(res.body.utrDeadline > Date.now());
  });

  test("status cancels the order and frees stock once the grace period is over", async (t) => {
    const order = pendingQrOrder({
      qrExpiresAt: new Date(Date.now() - QR_PAYMENT_WINDOW_MS - UTR_GRACE_MS - 1000),
    });
    t.mock.method(Order, "findOne", async () => order);
    const released = [];
    t.mock.method(StockReservation, "findOneAndUpdate", async (filter) => {
      released.push(filter.reservationToken);
      return null;
    });
    t.mock.method(Order, "findOneAndUpdate", async () => ({
      status: "Cancelled",
      paymentStatus: "verified_failure",
    }));

    const res = mockRes();
    await checkQrPaymentStatus({ params: { internalOrderId: ORDER_ID }, user: { _id: USER_ID } }, res);
    assert.equal(res.body.status, "cancelled");
    assert.deepEqual(released, ["rsv_a"]);
  });

  test("a UTR after the grace period is refused with 410", async (t) => {
    const order = pendingQrOrder({
      qrExpiresAt: new Date(Date.now() - QR_PAYMENT_WINDOW_MS - UTR_GRACE_MS - 1000),
    });
    t.mock.method(Order, "findOne", async () => order);
    t.mock.method(StockReservation, "findOneAndUpdate", async () => null);
    t.mock.method(Order, "findOneAndUpdate", async () => ({
      status: "Cancelled",
      paymentStatus: "verified_failure",
    }));

    const res = mockRes();
    await submitUpiUtr(
      { body: { internalOrderId: ORDER_ID, utrNumber: "434512345678" }, user: { _id: USER_ID } },
      res
    );
    assert.equal(res.statusCode, 410);
    assert.equal(res.body.expired, true);
  });

  test("a UTR inside the grace period is accepted and the stock hold is extended", async (t) => {
    const order = pendingQrOrder({ qrExpiresAt: new Date(Date.now() - 60_000) });
    t.mock.method(Order, "findOne", async (filter) => (filter.utrNumber ? null : order));
    let extendedTo = null;
    t.mock.method(StockReservation, "updateMany", async (_filter, update) => {
      extendedTo = update.$set.expiresAt;
      return { modifiedCount: 1 };
    });
    const { default: Cart } = await import("../src/models/cart.model.js");
    t.mock.method(Cart, "findOneAndUpdate", async () => ({}));

    const res = mockRes();
    await submitUpiUtr(
      { body: { internalOrderId: ORDER_ID, utrNumber: "4345 1234 5678" }, user: { _id: USER_ID } },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.pendingVerification, true);
    assert.equal(order.utrNumber, "434512345678");
    assert.equal(order.paymentStatus, "pending");
    assert.ok(extendedTo.getTime() > Date.now() + 24 * 60 * 60 * 1000);
  });

  test("create-qr refuses an account that hit the hourly QR cap", async (t) => {
    t.mock.method(Settings, "getSettings", async () => ({
      upiEnabled: true,
      merchantUpiId: "revakalp@okaxis",
      storeName: "Revakalp",
    }));
    t.mock.method(Order, "find", () => ({ limit: async () => [] }));
    t.mock.method(Order, "countDocuments", async (filter) =>
      filter.createdAt ? 8 : 0
    );

    const res = mockRes();
    await createDynamicQrOrder(
      {
        body: { shippingAddress: { street: "1", city: "Indore", phone: "9999999999" } },
        user: { _id: USER_ID },
      },
      res
    );
    assert.equal(res.statusCode, 429);
  });
});

describe("Bot guard middleware", () => {
  async function run(guard, body) {
    const req = { body, ip: "203.0.113.5" };
    const res = mockRes();
    let passed = false;
    await guard(req, res, () => {
      passed = true;
    });
    return { req, res, passed };
  }

  test("blocks a filled honeypot", async () => {
    const { res, passed } = await run(botGuard(), { email: "a@b.co", _hp: "http://spam" });
    assert.equal(passed, false);
    assert.equal(res.statusCode, 400);
  });

  test("blocks forms submitted faster than a person can", async () => {
    const { res, passed } = await run(botGuard({ minElapsedMs: 1500 }), { _hp: "", _elapsed: "300" });
    assert.equal(passed, false);
    assert.equal(res.statusCode, 400);
  });

  test("passes a normal submission and strips the guard fields", async () => {
    const { req, passed } = await run(botGuard(), {
      email: "a@b.co",
      _hp: "",
      _elapsed: "5200",
    });
    assert.equal(passed, true);
    assert.deepEqual(req.body, { email: "a@b.co" });
  });

  test("allows a request without guard fields unless strict mode is on", async () => {
    assert.equal((await run(botGuard(), { email: "a@b.co" })).passed, true);
    process.env.BOT_GUARD_STRICT = "true";
    try {
      assert.equal((await run(botGuard(), { email: "a@b.co" })).passed, false);
    } finally {
      delete process.env.BOT_GUARD_STRICT;
    }
  });

  test("checks the Turnstile token when a secret key is configured", async (t) => {
    process.env.TURNSTILE_SECRET_KEY = "test-secret";
    try {
      t.mock.method(globalThis, "fetch", async (_url, init) => ({
        json: async () => ({ success: String(init.body.get("response")) === "good-token" }),
      }));
      const ok = await run(botGuard(), { _elapsed: "4000", _turnstile: "good-token" });
      assert.equal(ok.passed, true);
      const bad = await run(botGuard(), { _elapsed: "4000", _turnstile: "forged" });
      assert.equal(bad.passed, false);
      assert.equal(bad.res.body.botCheckFailed, true);
      const missing = await run(botGuard(), { _elapsed: "4000" });
      assert.equal(missing.passed, false);
    } finally {
      delete process.env.TURNSTILE_SECRET_KEY;
    }
  });
});
