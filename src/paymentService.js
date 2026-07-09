import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

const STRIPE_TOLERANCE_MS = 1000 * 60 * 5;

const now = () => new Date().toISOString();

function configured(value) {
  const text = String(value || "").trim();
  return Boolean(text) && !text.includes("YOUR-") && !text.includes("REPLACE_") && !text.includes("replace-");
}

function stripeSignature(payload, secret, timestamp) {
  return createHmac("sha256", secret).update(`${timestamp}.${payload}`, "utf8").digest("hex");
}

function safeCompareHex(left, right) {
  try {
    const leftBuffer = Buffer.from(left, "hex");
    const rightBuffer = Buffer.from(right, "hex");
    return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
  } catch {
    return false;
  }
}

function parseStripeSignatureHeader(header) {
  return String(header || "")
    .split(",")
    .map((item) => item.trim().split("="))
    .reduce(
      (acc, [key, value]) => {
        if (key === "t") acc.timestamp = Number(value);
        if (key === "v1" && value) acc.signatures.push(value);
        return acc;
      },
      { timestamp: 0, signatures: [] }
    );
}

export function buildStripeSignatureHeader(payload, secret, timestamp = Math.floor(Date.now() / 1000)) {
  return `t=${timestamp},v1=${stripeSignature(payload, secret, timestamp)}`;
}

export function verifyStripeSignature({ payload, signatureHeader, secret, currentTime = Date.now() }) {
  if (!configured(secret)) {
    throw new Error("Stripe webhook secret is not configured.");
  }

  const parsed = parseStripeSignatureHeader(signatureHeader);
  if (!parsed.timestamp || parsed.signatures.length === 0) return false;

  const ageMs = Math.abs(currentTime - parsed.timestamp * 1000);
  if (ageMs > STRIPE_TOLERANCE_MS) return false;

  const expected = stripeSignature(payload, secret, parsed.timestamp);
  return parsed.signatures.some((signature) => safeCompareHex(signature, expected));
}

function paymentObjectSummary(event) {
  const object = event?.data?.object || {};
  return {
    objectId: object.id || null,
    objectType: object.object || null,
    amount:
      object.amount_total ?? object.amount_paid ?? object.amount_received ?? object.amount_refunded ?? object.amount ?? null,
    currency: object.currency || null,
    customer: object.customer || null,
    paymentStatus: object.payment_status || object.status || null
  };
}

export class PaymentService {
  constructor({ store, env = process.env }) {
    this.store = store;
    this.env = env;
  }

  async handleStripeWebhook({ payload, signatureHeader, currentTime = Date.now() }) {
    const valid = verifyStripeSignature({
      payload,
      signatureHeader,
      secret: this.env.STRIPE_WEBHOOK_SECRET,
      currentTime
    });

    if (!valid) {
      throw new Error("Invalid Stripe webhook signature.");
    }

    let event;
    try {
      event = JSON.parse(payload);
    } catch {
      throw new Error("Invalid Stripe webhook payload.");
    }

    return this.store.update((state) => {
      state.paymentEvents ||= [];
      const eventId = event.id || `stripe_${randomUUID().slice(0, 8)}`;
      const duplicate = state.paymentEvents.some((item) => item.eventId === eventId);
      const summary = {
        id: `payment_${randomUUID().slice(0, 8)}`,
        provider: "stripe",
        eventId,
        type: event.type || "unknown",
        livemode: event.livemode === true,
        object: paymentObjectSummary(event),
        receivedAt: now()
      };

      if (!duplicate) {
        state.paymentEvents.unshift(summary);
        state.paymentEvents = state.paymentEvents.slice(0, 100);
      }

      return {
        ok: true,
        received: true,
        duplicate,
        eventId,
        type: summary.type
      };
    });
  }
}
