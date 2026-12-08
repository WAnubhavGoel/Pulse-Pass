import { prisma } from "./prisma.js";
import { releaseSeatLocks } from "./seatLocks.js";
import { emitSeatBooked } from "./socket.js";

const SEATS_NOT_AVAILABLE_ERROR = "SEATS_NOT_AVAILABLE";
const AMOUNT_MISMATCH_ERROR = "AMOUNT_MISMATCH";

type ConfirmBookingInput = {
  bookingId?: string;
  razorpayOrderId?: string;
  razorpayPaymentId: string;
  razorpaySignature?: string;
  paidAmount?: number;
  verifiedVia: "callback" | "webhook";
};

const bookingInclude = {
  event: true,
  bookingSeats: { include: { seat: true } },
  payments: true,
} as const;

async function findTargetBooking(bookingId?: string, razorpayOrderId?: string) {
  if (bookingId) {
    return prisma.booking.findUnique({
      where: { id: bookingId },
      include: { bookingSeats: true },
    });
  }

  if (razorpayOrderId) {
    return prisma.booking.findUnique({
      where: { razorpayOrderId },
      include: { bookingSeats: true },
    });
  }

  return null;
}

async function markBookingRefundRequired(
  bookingId: string,
  razorpayOrderId: string,
  razorpayPaymentId: string,
  razorpaySignature: string | undefined,
  amount: number,
  verifiedVia: "callback" | "webhook"
) {
  await prisma.$transaction(async (tx) => {
    await tx.booking.updateMany({
      where: {
        id: bookingId,
        status: { in: ["PENDING", "EXPIRED", "CANCELLED"] },
      },
      data: { status: "REFUND_REQUIRED" },
    });

    const existingPayment = await tx.payment.findUnique({
      where: { razorpayPaymentId },
    });

    if (!existingPayment) {
      await tx.payment.create({
        data: {
          bookingId,
          razorpayOrderId,
          razorpayPaymentId,
          razorpaySignature: razorpaySignature ?? null,
          amount,
          status: "REFUND_REQUIRED",
          verifiedVia,
        },
      });
    }
  });
}

export async function confirmBookingPayment(input: ConfirmBookingInput) {
  const target = await findTargetBooking(
    input.bookingId,
    input.razorpayOrderId
  );

  if (!target) {
    return { outcome: "not_found" as const, booking: null };
  }

  if (
    input.razorpayOrderId &&
    target.razorpayOrderId &&
    target.razorpayOrderId !== input.razorpayOrderId
  ) {
    return { outcome: "order_mismatch" as const, booking: null };
  }

  const resolvedOrderId = input.razorpayOrderId ?? target.razorpayOrderId ?? "";
  const seatIds = target.bookingSeats.map((item) => item.seatId);

  let outcome: "confirmed" | "refund_required" | "amount_mismatch" =
    "confirmed";
  let justConfirmed = false;

  try {
    const txResult = await prisma.$transaction(async (tx) => {
      const existingPayment = await tx.payment.findUnique({
        where: { razorpayPaymentId: input.razorpayPaymentId },
      });

      if (existingPayment) {
        return {
          outcome:
            existingPayment.status === "REFUND_REQUIRED"
              ? ("refund_required" as const)
              : ("confirmed" as const),
          justConfirmed: false,
        };
      }

      // Claiming PENDING -> CONFIRMED first serializes concurrent callback and
      // webhook requests on the same booking row.
      const claimedBooking = await tx.booking.updateMany({
        where: { id: target.id, status: "PENDING" },
        data: { status: "CONFIRMED" },
      });

      if (claimedBooking.count === 0) {
        const settledPayment = await tx.payment.findUnique({
          where: { razorpayPaymentId: input.razorpayPaymentId },
        });

        if (settledPayment) {
          return {
            outcome:
              settledPayment.status === "REFUND_REQUIRED"
                ? ("refund_required" as const)
                : ("confirmed" as const),
            justConfirmed: false,
          };
        }

        const currentBooking = await tx.booking.findUnique({
          where: { id: target.id },
        });

        if (!currentBooking) {
          return { outcome: "refund_required" as const, justConfirmed: false };
        }

        if (currentBooking.status === "CONFIRMED") {
          await tx.payment.create({
            data: {
              bookingId: currentBooking.id,
              razorpayOrderId: resolvedOrderId,
              razorpayPaymentId: input.razorpayPaymentId,
              razorpaySignature: input.razorpaySignature ?? null,
              amount: input.paidAmount ?? currentBooking.totalAmount,
              status: "REFUND_REQUIRED",
              verifiedVia: input.verifiedVia,
            },
          });
          return { outcome: "confirmed" as const, justConfirmed: false };
        }

        await tx.booking.update({
          where: { id: currentBooking.id },
          data: { status: "REFUND_REQUIRED" },
        });

        await tx.payment.create({
          data: {
            bookingId: currentBooking.id,
            razorpayOrderId: resolvedOrderId,
            razorpayPaymentId: input.razorpayPaymentId,
            razorpaySignature: input.razorpaySignature ?? null,
            amount: input.paidAmount ?? currentBooking.totalAmount,
            status: "REFUND_REQUIRED",
            verifiedVia: input.verifiedVia,
          },
        });

        return { outcome: "refund_required" as const, justConfirmed: false };
      }

      if (
        input.paidAmount !== undefined &&
        input.paidAmount !== target.totalAmount
      ) {
        throw new Error(AMOUNT_MISMATCH_ERROR);
      }

      const claimedSeats = await tx.seat.updateMany({
        where: {
          id: { in: seatIds },
          status: "AVAILABLE",
        },
        data: {
          status: "BOOKED",
        },
      });

      // Throw so Prisma rolls back any partial seat updates and the PENDING -> CONFIRMED flip.
      if (claimedSeats.count !== seatIds.length) {
        throw new Error(SEATS_NOT_AVAILABLE_ERROR);
      }

      await tx.payment.create({
        data: {
          bookingId: target.id,
          razorpayOrderId: resolvedOrderId,
          razorpayPaymentId: input.razorpayPaymentId,
          razorpaySignature: input.razorpaySignature ?? null,
          amount: target.totalAmount,
          status: "CAPTURED",
          verifiedVia: input.verifiedVia,
        },
      });

      return { outcome: "confirmed" as const, justConfirmed: true };
    });

    outcome = txResult.outcome;
    justConfirmed = txResult.justConfirmed;
  } catch (error) {
    if (error instanceof Error && error.message === SEATS_NOT_AVAILABLE_ERROR) {
      await markBookingRefundRequired(
        target.id,
        resolvedOrderId,
        input.razorpayPaymentId,
        input.razorpaySignature,
        input.paidAmount ?? target.totalAmount,
        input.verifiedVia
      );
      outcome = "refund_required";
    } else if (
      error instanceof Error &&
      error.message === AMOUNT_MISMATCH_ERROR
    ) {
      outcome = "amount_mismatch";
    } else {
      throw error;
    }
  }

  if (justConfirmed) {
    await releaseSeatLocks(target.eventId, seatIds, target.id).catch((err) => {
      console.error("Failed to release Redis locks after booking confirmation:", err);
    });
    emitSeatBooked(target.eventId, seatIds);
  }

  const updatedBooking = await prisma.booking.findUnique({
    where: { id: target.id },
    include: bookingInclude,
  });

  return { outcome, booking: updatedBooking };
}
