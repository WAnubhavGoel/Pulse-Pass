import { prisma } from "./prisma.js";
import { releaseSeatLocks } from "./seatLocks.js";
import { emitSeatReleased } from "./socket.js";

export async function expireBookingIfPending(bookingId: string) {
  try {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { bookingSeats: true },
    });

    if (!booking || booking.status !== "PENDING") {
      return;
    }

    if (booking.expiresAt > new Date()) {
      return;
    }

    const updated = await prisma.booking.updateMany({
      where: {
        id: booking.id,
        status: "PENDING",
      },
      data: {
        status: "EXPIRED",
      },
    });

    if (updated.count === 0) {
      return;
    }

    const seatIds = booking.bookingSeats.map((item) => item.seatId);
    await releaseSeatLocks(booking.eventId, seatIds, booking.id).catch((err) => {
      console.error("Failed to release expired Redis locks:", err);
    });

    emitSeatReleased(booking.eventId, seatIds);
  } catch (error) {
    console.error("Failed to expire booking:", error);
  }
}

export function scheduleBookingExpiry(bookingId: string, expiresAt: Date) {
  const delayMs = Math.max(0, expiresAt.getTime() - Date.now()) + 1000;
  const timer = setTimeout(() => {
    void expireBookingIfPending(bookingId);
  }, delayMs);

  // Let Node exit cleanly even if timers are still pending.
  timer.unref();
}

export async function expireStaleBookings() {
  try {
    const now = new Date();
    const pendingBookings = await prisma.booking.findMany({
      where: { status: "PENDING" },
      select: { id: true, expiresAt: true },
    });

    for (const booking of pendingBookings) {
      if (booking.expiresAt <= now) {
        await expireBookingIfPending(booking.id);
      } else {
        scheduleBookingExpiry(booking.id, booking.expiresAt);
      }
    }
  } catch (error) {
    console.error("Failed to clean up stale bookings:", error);
  }
}
