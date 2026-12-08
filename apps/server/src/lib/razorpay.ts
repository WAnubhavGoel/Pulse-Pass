import { createHmac, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";

export const razorpayKeyId =
  process.env.RAZORPAY_KEY_ID || process.env.TEST_API_KEY || "";

const razorpayKeySecret =
  process.env.RAZORPAY_KEY_SECRET || process.env.TEST_KEY_SECRET || "";

const razorpayWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || "";

let razorpayClient: Razorpay | null = null;

function signaturesMatch(expected: string, actual: string): boolean {
  const expectedBuffer = Buffer.from(expected, "utf8");
  const actualBuffer = Buffer.from(actual, "utf8");

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, actualBuffer);
}

export function getRazorpayClient(): Razorpay {
  if (!razorpayKeyId || !razorpayKeySecret) {
    throw new Error(
      "Razorpay test credentials are not configured on the server."
    );
  }

  if (!razorpayClient) {
    razorpayClient = new Razorpay({
      key_id: razorpayKeyId,
      key_secret: razorpayKeySecret,
    });
  }

  return razorpayClient;
}

export function verifyCheckoutSignature(
  orderId: string,
  paymentId: string,
  signature: string
): boolean {
  if (!razorpayKeySecret || !orderId || !paymentId || !signature) {
    return false;
  }

  const expectedSignature = createHmac("sha256", razorpayKeySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  return signaturesMatch(expectedSignature, signature);
}

export function verifyWebhookSignature(
  rawBody: Buffer,
  signature: string
): boolean {
  if (!razorpayWebhookSecret || !signature || rawBody.length === 0) {
    return false;
  }

  const expectedSignature = createHmac("sha256", razorpayWebhookSecret)
    .update(rawBody)
    .digest("hex");

  return signaturesMatch(expectedSignature, signature);
}
