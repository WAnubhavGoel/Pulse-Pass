import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";

let io: Server | null = null;

function eventRoom(eventId: string) {
  return `event:${eventId}`;
}

export function initSocket(httpServer: HttpServer, corsOrigin: string) {
  io = new Server(httpServer, {
    cors: {
      origin: corsOrigin,
      credentials: true,
    },
  });

  io.on("connection", (socket) => {
    socket.on("join:event", (eventId: unknown) => {
      if (typeof eventId === "string" && eventId.trim()) {
        void socket.join(eventRoom(eventId));
      }
    });

    socket.on("leave:event", (eventId: unknown) => {
      if (typeof eventId === "string" && eventId.trim()) {
        void socket.leave(eventRoom(eventId));
      }
    });
  });

  return io;
}

export function emitSeatLocked(
  eventId: string,
  seatIds: string[],
  expiresAt: string,
) {
  io?.to(eventRoom(eventId)).emit("seat:locked", {
    eventId,
    seatIds,
    expiresAt,
  });
}

export function emitSeatReleased(eventId: string, seatIds: string[]) {
  io?.to(eventRoom(eventId)).emit("seat:released", {
    eventId,
    seatIds,
  });
}

export function emitSeatBooked(eventId: string, seatIds: string[]) {
  io?.to(eventRoom(eventId)).emit("seat:booked", {
    eventId,
    seatIds,
  });
}
