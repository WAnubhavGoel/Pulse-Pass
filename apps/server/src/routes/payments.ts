import { Router } from "express";
import { confirmBookingPayment } from "../lib/confirmBooking.js";
import { prisma } from "../lib/prisma.js";
import { razorpayKeyId, verifyCheckoutSignature } from "../lib/razorpay.js";
import { requireAuth } from "../middleware/requireAuth.js";

export const paymentsRouter = Router();

paymentsRouter.use(requireAuth);

paymentsRouter.post("/verify", async (req, res) => {
  const user = res.locals.user as { id: string };
  const {
    bookingId,
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  } = req.body ?? {};

  if (
    typeof bookingId !== "string" ||
    !bookingId.trim() ||
    typeof razorpay_order_id !== "string" ||
    !razorpay_order_id.trim() ||
    typeof razorpay_payment_id !== "string" ||
    !razorpay_payment_id.trim() ||
    typeof razorpay_signature !== "string" ||
    !razorpay_signature.trim()
  ) {
    res.status(400).json({
      error: {
        code: "INVALID_REQUEST",
        message:
          "bookingId, razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.",
      },
    });
    return;
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      userId: true,
      razorpayOrderId: true,
    },
  });

  if (!booking) {
    res.status(404).json({
      error: {
        code: "BOOKING_NOT_FOUND",
        message: "Booking not found.",
      },
    });
    return;
  }

  if (booking.userId !== user.id) {
    res.status(403).json({
      error: {
        code: "FORBIDDEN",
        message: "You do not have access to this booking.",
      },
    });
    return;
  }

  if (!booking.razorpayOrderId || booking.razorpayOrderId !== razorpay_order_id) {
    res.status(400).json({
      error: {
        code: "ORDER_MISMATCH",
        message: "Payment order does not match this booking.",
      },
    });
    return;
  }

  const isSignatureValid = verifyCheckoutSignature(
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature
  );

  if (!isSignatureValid) {
    res.status(400).json({
      error: {
        code: "INVALID_SIGNATURE",
        message: "Could not verify payment signature.",
      },
    });
    return;
  }

  try {
    const result = await confirmBookingPayment({
      bookingId: booking.id,
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature: razorpay_signature,
      verifiedVia: "callback",
    });

    if (result.outcome === "refund_required") {
      res.status(409).json({
        booking: result.booking,
        razorpayKeyId,
        error: {
          code: "REFUND_REQUIRED",
          message:
            "Payment was captured after the seats were no longer available. This booking is marked for refund.",
        },
      });
      return;
    }

    if (result.outcome !== "confirmed" || !result.booking) {
      res.status(400).json({
        error: {
          code: "PAYMENT_VERIFY_FAILED",
          message: "Could not confirm booking payment.",
        },
      });
      return;
    }

    res.json({ booking: result.booking, razorpayKeyId });
  } catch (error) {
    console.error("Failed to verify payment:", error);
    res.status(500).json({
      error: {
        code: "PAYMENT_VERIFY_ERROR",
        message: "Could not verify payment. Please refresh your booking.",
      },
    });
  }
});
