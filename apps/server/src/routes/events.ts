import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { getHeldSeatIds } from "../lib/seatLocks.js";

export const eventsRouter = Router();

eventsRouter.get("/", async (req, res) => {
  const query = typeof req.query.q === "string" ? req.query.q.trim() : "";

  const events = await prisma.event.findMany({
    where: {
      status: "PUBLISHED",
      ...(query
        ? {
            OR: [
              { title: { contains: query, mode: "insensitive" } },
              { venue: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { date: "asc" },
  });

  res.json({ events });
});

eventsRouter.get("/:eventId", async (req, res) => {
  const eventId = String(req.params.eventId);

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

  res.json({ event });
});

eventsRouter.get("/:eventId/seats", async (req, res) => {
  const eventId = String(req.params.eventId);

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
    where: { eventId },
    orderBy: [{ rowLabel: "asc" }, { seatNumber: "asc" }],
  });

  let heldSeatIds: Set<string>;
  try {
    heldSeatIds = await getHeldSeatIds(
      eventId,
      seats.map((seat) => seat.id),
    );
  } catch (error) {
    console.error("Failed to read seat holds from Redis:", error);
    res.status(503).json({
      error: {
        code: "REDIS_UNAVAILABLE",
        message: "Could not check live seat holds right now.",
      },
    });
    return;
  }

  const seatsWithHoldState = seats.map((seat) => ({
    id: seat.id,
    eventId: seat.eventId,
    rowLabel: seat.rowLabel,
    seatNumber: seat.seatNumber,
    price: seat.price,
    status:
      seat.status === "BOOKED"
        ? "BOOKED"
        : heldSeatIds.has(seat.id)
          ? "HELD"
          : "AVAILABLE",
  }));

  res.json({
    event,
    seats: seatsWithHoldState,
  });
});
