import { createHash } from "node:crypto";
import type { Request, Response } from "express";
import { confirmBookingPayment } from "../lib/confirmBooking.js";
import { prisma } from "../lib/prisma.js";
import { verifyWebhookSignature } from "../lib/razorpay.js";

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

export async function razorpayWebhookHandler(req: Request, res: Response) {
  const rawBody = req.body;
  if (!Buffer.isBuffer(rawBody)) {
    res.status(400).json({
      error: {
        code: "INVALID_BODY",
        message: "Expected raw request body for webhook verification.",
      },
    });
    return;
  }

  const signature = req.header("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(rawBody, signature)) {
    res.status(400).json({
      error: {
        code: "INVALID_WEBHOOK_SIGNATURE",
        message: "Invalid webhook signature.",
      },
    });
    return;
  }

  let payload: {
    event?: unknown;
    payload?: {
      payment?: {
        entity?: {
          id?: unknown;
          order_id?: unknown;
          amount?: unknown;
        };
      };
      order?: {
        entity?: {
          id?: unknown;
          amount_paid?: unknown;
        };
      };
    };
  };

  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    res.status(400).json({
      error: {
        code: "INVALID_JSON",
        message: "Webhook body is not valid JSON.",
      },
    });
    return;
  }

  if (typeof payload.event !== "string" || !payload.event.trim()) {
    res.status(400).json({
      error: {
        code: "INVALID_WEBHOOK_EVENT",
        message: "Webhook payload is missing event type.",
      },
    });
    return;
  }

  const eventType = payload.event;
  const eventId =
    req.header("x-razorpay-event-id")?.trim() ||
    createHash("sha256").update(rawBody).digest("hex");

  try {
    await prisma.webhookEvent.create({
      data: {
        eventId,
        eventType,
        status: "RECEIVED",
      },
    });
  } catch (error) {
    if (!isUniqueConstraintError(error)) {
      throw error;
    }

    const existing = await prisma.webhookEvent.findUnique({
      where: { eventId },
    });

    if (!existing || existing.status !== "FAILED") {
      res.json({ ok: true, duplicate: true });
      return;
    }

    await prisma.webhookEvent.update({
      where: { eventId },
      data: { status: "RECEIVED" },
    });
  }

  try {
    if (eventType === "payment.captured" || eventType === "order.paid") {
      const paymentEntity = payload.payload?.payment?.entity;
      const orderEntity = payload.payload?.order?.entity;

      const razorpayPaymentId =
        typeof paymentEntity?.id === "string" ? paymentEntity.id : "";
      const razorpayOrderId =
        typeof paymentEntity?.order_id === "string"
          ? paymentEntity.order_id
          : typeof orderEntity?.id === "string"
            ? orderEntity.id
            : "";
      const paidAmount =
        typeof paymentEntity?.amount === "number"
          ? paymentEntity.amount
          : typeof orderEntity?.amount_paid === "number"
            ? orderEntity.amount_paid
            : undefined;

      if (!razorpayPaymentId || !razorpayOrderId) {
        await prisma.webhookEvent.update({
          where: { eventId },
          data: { status: "IGNORED" },
        });
        res.json({ ok: true, ignored: true });
        return;
      }

      const result = await confirmBookingPayment({
        razorpayOrderId,
        razorpayPaymentId,
        paidAmount,
        verifiedVia: "webhook",
      });

      const finalWebhookStatus =
        result.outcome === "confirmed" || result.outcome === "refund_required"
          ? "PROCESSED"
          : "IGNORED";

      await prisma.webhookEvent.update({
        where: { eventId },
        data: { status: finalWebhookStatus },
      });

      res.json({ ok: true, outcome: result.outcome });
      return;
    }

    if (eventType === "payment.failed") {
      const paymentEntity = payload.payload?.payment?.entity;
      const razorpayPaymentId =
        typeof paymentEntity?.id === "string" ? paymentEntity.id : "";
      const razorpayOrderId =
        typeof paymentEntity?.order_id === "string"
          ? paymentEntity.order_id
          : "";

      if (razorpayPaymentId && razorpayOrderId) {
        const booking = await prisma.booking.findUnique({
          where: { razorpayOrderId },
          select: { id: true, totalAmount: true },
        });

        if (booking) {
          const existingPayment = await prisma.payment.findUnique({
            where: { razorpayPaymentId },
          });

          if (!existingPayment) {
            await prisma.payment.create({
              data: {
                bookingId: booking.id,
                razorpayOrderId,
                razorpayPaymentId,
                amount:
                  typeof paymentEntity?.amount === "number"
                    ? paymentEntity.amount
                    : booking.totalAmount,
                status: "FAILED",
                verifiedVia: "webhook",
              },
            });
          }
        }
      }

      await prisma.webhookEvent.update({
        where: { eventId },
        data: { status: "PROCESSED" },
      });

      res.json({ ok: true });
      return;
    }

    await prisma.webhookEvent.update({
      where: { eventId },
      data: { status: "IGNORED" },
    });

    res.json({ ok: true, ignored: true });
  } catch (error) {
    await prisma.webhookEvent
      .update({
        where: { eventId },
        data: { status: "FAILED" },
      })
      .catch((updateError) => {
        console.error("Failed to mark webhook event as FAILED:", updateError);
      });

    console.error("Failed to process Razorpay webhook:", error);
    res.status(500).json({
      error: {
        code: "WEBHOOK_PROCESSING_FAILED",
        message: "Failed to process webhook event.",
      },
    });
  }
}
