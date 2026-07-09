import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { JsonStore } from "../src/store.js";
import { buildStripeSignatureHeader, PaymentService, verifyStripeSignature } from "../src/paymentService.js";

async function createPaymentService(env = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qin-payments-"));
  const store = new JsonStore(path.join(dir, "state.json"));
  return { store, payments: new PaymentService({ store, env }) };
}

test("verifyStripeSignature accepts a fresh matching Stripe signature", () => {
  const payload = JSON.stringify({ id: "evt_test", type: "payment_intent.succeeded" });
  const secret = "whsec_test";
  const timestamp = Math.floor(Date.now() / 1000);
  const header = buildStripeSignatureHeader(payload, secret, timestamp);

  assert.equal(
    verifyStripeSignature({
      payload,
      signatureHeader: header,
      secret,
      currentTime: timestamp * 1000
    }),
    true
  );
});

test("PaymentService records signed Stripe webhook events once", async () => {
  const env = { STRIPE_WEBHOOK_SECRET: "whsec_test" };
  const { store, payments } = await createPaymentService(env);
  const payload = JSON.stringify({
    id: "evt_checkout_done",
    type: "checkout.session.completed",
    livemode: false,
    data: {
      object: {
        id: "cs_test_123",
        object: "checkout.session",
        amount_total: 9900,
        currency: "usd",
        payment_status: "paid"
      }
    }
  });
  const signatureHeader = buildStripeSignatureHeader(payload, env.STRIPE_WEBHOOK_SECRET);

  const first = await payments.handleStripeWebhook({ payload, signatureHeader });
  const second = await payments.handleStripeWebhook({ payload, signatureHeader });
  const state = await store.read();

  assert.equal(first.ok, true);
  assert.equal(first.duplicate, false);
  assert.equal(second.duplicate, true);
  assert.equal(state.paymentEvents.length, 1);
  assert.equal(state.paymentEvents[0].eventId, "evt_checkout_done");
  assert.equal(state.paymentEvents[0].object.objectId, "cs_test_123");
});

test("PaymentService rejects unsigned Stripe webhook events", async () => {
  const { payments } = await createPaymentService({ STRIPE_WEBHOOK_SECRET: "whsec_test" });

  await assert.rejects(
    () =>
      payments.handleStripeWebhook({
        payload: JSON.stringify({ id: "evt_bad", type: "payment_intent.failed" }),
        signatureHeader: "t=123,v1=not-real"
      }),
    /Invalid Stripe webhook signature/
  );
});
