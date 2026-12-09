import { randomUUID } from "node:crypto";
import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import {
  HOLD_TTL_MS,
  acquireSeatLocks,
  releaseSeatLocks,
} from "../lib/seatLocks.js";
import { emitSeatLocked, emitSeatReleased } from "../lib/socket.js";
import { expireBookingIfPending, scheduleBookingExpiry } from "../lib/expiry.js";
import { checkBookingRateLimit } from "../lib/rateLimit.js";
import { getRazorpayClient, razorpayKeyId } from "../lib/razorpay.js";
import { requireAuth } from "../middleware/requireAuth.js";

export const bookingsRouter = Router();

bookingsRouter.use(requireAuth);

bookingsRouter.post("/", async (req, res) => {
  const user = res.locals.user as { id: string };

  try {
    const rateLimit = await checkBookingRateLimit(user.id);
    if (!rateLimit.allowed) {
      res.setHeader("Retry-After", String(rateLimit.retryAfterSeconds));
      res.status(429).json({
        error: {
          code: "RATE_LIMITED",
          message: `Too many booking attempts. Try again in ${rateLimit.retryAfterSeconds} seconds.`,
        },
      });
      return;
    }
  } catch (error) {
    console.error("Failed to check booking rate limit in Redis:", error);
    res.status(503).json({
      error: {
        code: "REDIS_UNAVAILABLE",
        message: "Booking service is temporarily unavailable. Please try again.",
      },
    });
    return;
  }

  const { eventId, seatIds, idempotencyKey } = req.body ?? {};

  if (typeof eventId !== "string" || !eventId.trim()) {
    res.status(400).json({
      error: {
        code: "INVALID_REQUEST",
        message: "eventId is required.",
      },
    });
    return;
  }

  if (typeof idempotencyKey !== "string" || !idempotencyKey.trim()) {
    res.status(400).json({
      error: {
        code: "INVALID_REQUEST",
        message: "idempotencyKey is required.",
      },
    });
    return;
  }

  if (!Array.isArray(seatIds) || seatIds.length === 0) {
    res.status(400).json({
      error: {
        code: "INVALID_REQUEST",
        message: "Select at least one seat.",
      },
    });
    return;
  }

  const uniqueSeatIds = Array.from(
    new Set(
      seatIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0),
    ),
  );

  if (uniqueSeatIds.length === 0 || uniqueSeatIds.length !== seatIds.length) {
    res.status(400).json({
      error: {
        code: "INVALID_SEATS",
        message: "seatIds must be unique non-empty strings.",
      },
    });
    return;
  }

  const existingBooking = await prisma.booking.findUnique({
    where: {
      userId_idempotencyKey: {
        userId: user.id,
        idempotencyKey,
      },
    },
    include: {
      event: true,
      bookingSeats: { include: { seat: true } },
      payments: true,
    },
  });

  if (existingBooking) {
    res.json({ booking: existingBooking, razorpayKeyId });
    return;
  }

  const event = await prisma.event.findUnique({
    where: { id: eventId },
  });

  if (!event || event.status !== "PUBLISHED") {
    res.status(404).json({
      error: {
        code: "EVENT_NOT_FOUND",
        message: "Event not found.",
      },
    });
    return;
  }

  const seats = await prisma.seat.findMany({
    where: {
      id: { in: uniqueSeatIds },
      eventId,
    },
  });

  if (seats.length !== uniqueSeatIds.length) {
    res.status(400).json({
      error: {
        code: "INVALID_SEATS",
        message: "One or more selected seats do not belong to this event.",
      },
    });
    return;
  }

  const alreadyBooked = seats.some((seat) => seat.status === "BOOKED");
  if (alreadyBooked) {
    res.status(409).json({
      error: {
        code: "SEAT_UNAVAILABLE",
        message: "One or more selected seats are already booked.",
      },
    });
    return;
  }

  // Always compute totals on the server from DB seat prices.
  const totalAmount = seats.reduce((sum, seat) => sum + seat.price, 0);

  // Use a fresh booking ID as the Redis lock token so overlapping attempts
  // by the same user cannot release each other's holds.
  const bookingId = randomUUID();
  const expiresAt = new Date(Date.now() + HOLD_TTL_MS);

  let lockAcquired = false;
  try {
    lockAcquired = await acquireSeatLocks(
      eventId,
      uniqueSeatIds,
      bookingId,
      HOLD_TTL_MS,
    );
  } catch (error) {
    console.error("Failed to acquire seat locks in Redis:", error);
    res.status(503).json({
      error: {
        code: "REDIS_UNAVAILABLE",
        message: "Could not hold seats right now. Please try again.",
      },
    });
    return;
  }

  if (!lockAcquired) {
    res.status(409).json({
      error: {
        code: "SEAT_UNAVAILABLE",
        message: "One or more seats are currently held by another user.",
      },
    });
    return;
  }

  let createdBookingId: string | null = null;

  try {
    const booking = await prisma.booking.create({
      data: {
        id: bookingId,
        userId: user.id,
        eventId,
        totalAmount,
        status: "PENDING",
        idempotencyKey,
        expiresAt,
        bookingSeats: {
          create: seats.map((seat) => ({
            seatId: seat.id,
            price: seat.price,
          })),
        },
      },
      select: {
        id: true,
        totalAmount: true,
      },
    });
    createdBookingId = booking.id;

    const razorpay = getRazorpayClient();
    const order = await razorpay.orders.create({
      amount: booking.totalAmount,
      currency: "INR",
      receipt: booking.id,
    });

    const updatedBooking = await prisma.booking.update({
      where: { id: booking.id },
      data: { razorpayOrderId: order.id },
      include: {
        event: true,
        bookingSeats: { include: { seat: true } },
        payments: true,
      },
    });

    scheduleBookingExpiry(updatedBooking.id, expiresAt);
    emitSeatLocked(eventId, uniqueSeatIds, expiresAt.toISOString());

    res.status(201).json({ booking: updatedBooking, razorpayKeyId });
  } catch (error) {
    if (createdBookingId) {
      await prisma.booking
        .update({
          where: { id: createdBookingId },
          data: { status: "CANCELLED" },
        })
        .catch((err) => {
          console.error(
            "Failed to cancel booking after Razorpay order error:",
            err,
          );
        });
    }

    // Release only the Redis locks created by this attempt if DB write or order creation failed.
    await releaseSeatLocks(eventId, uniqueSeatIds, bookingId).catch((err) => {
      console.error("Failed to clean up Redis locks after booking error:", err);
    });

    console.error("Failed to create pending booking:", error);
    res.status(createdBookingId ? 502 : 500).json({
      error: {
        code: createdBookingId
          ? "PAYMENT_ORDER_FAILED"
          : "BOOKING_CREATE_FAILED",
        message: createdBookingId
          ? "Could not initialize payment order. Please try again."
          : "Could not create booking. Please try again.",
      },
    });
  }
});

bookingsRouter.get("/me", async (req, res) => {
  const user = res.locals.user as { id: string };

  const bookings = await prisma.booking.findMany({
    where: { userId: user.id },
    include: {
      event: true,
      bookingSeats: { include: { seat: true } },
      payments: true,
    },
    orderBy: { createdAt: "desc" },
  });

  res.json({ bookings });
});

bookingsRouter.get("/:bookingId", async (req, res) => {
  const user = res.locals.user as { id: string };
  const bookingId = String(req.params.bookingId);

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      event: true,
      bookingSeats: { include: { seat: true } },
      payments: true,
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

  if (booking.status === "PENDING" && booking.expiresAt <= new Date()) {
    await expireBookingIfPending(booking.id);
    const expiredBooking = await prisma.booking.findUnique({
      where: { id: booking.id },
      include: {
        event: true,
        bookingSeats: { include: { seat: true } },
        payments: true,
      },
    });
    res.json({ booking: expiredBooking ?? booking, razorpayKeyId });
    return;
  }

  res.json({ booking, razorpayKeyId });
});

bookingsRouter.post("/:bookingId/release", async (req, res) => {
  const user = res.locals.user as { id: string };
  const bookingId = String(req.params.bookingId);

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      event: true,
      bookingSeats: { include: { seat: true } },
      payments: true,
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

  if (booking.status === "CONFIRMED") {
    res.status(409).json({
      error: {
        code: "BOOKING_ALREADY_CONFIRMED",
        message: "Confirmed bookings cannot be released.",
      },
    });
    return;
  }

  if (booking.status !== "PENDING") {
    res.json({ booking });
    return;
  }

  const updatedBooking = await prisma.booking.update({
    where: { id: booking.id },
    data: { status: "CANCELLED" },
    include: {
      event: true,
      bookingSeats: { include: { seat: true } },
      payments: true,
    },
  });

  const seatIds = booking.bookingSeats.map((item) => item.seatId);
  const releasedCount = await releaseSeatLocks(
    booking.eventId,
    seatIds,
    booking.id,
  ).catch((err) => {
    console.error("Failed to release Redis locks:", err);
    return 0;
  });

  if (releasedCount > 0) {
    emitSeatReleased(booking.eventId, seatIds);
  }

  res.json({ booking: updatedBooking });
});
