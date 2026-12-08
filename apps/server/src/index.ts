import "dotenv/config";
import http from "node:http";
import express from "express";
import cors from "cors";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth.js";
import { expireStaleBookings } from "./lib/expiry.js";
import { prisma } from "./lib/prisma.js";
import { initSocket } from "./lib/socket.js";
import { requireAuth } from "./middleware/requireAuth.js";
import { eventsRouter } from "./routes/events.js";
import { bookingsRouter } from "./routes/bookings.js";
import { paymentsRouter } from "./routes/payments.js";
import { razorpayWebhookHandler } from "./routes/webhooks.js";

const port = Number(process.env.PORT ?? 4000);
const frontendUrl = process.env.FRONTEND_URL ?? "http://localhost:3000";

const app = express();

// Trust proxy headers from Next.js rewrites and Render's reverse proxy.
app.set("trust proxy", true);

app.use(
  cors({
    origin: frontendUrl,
    credentials: true,
  }),
);

// Mount Better Auth before express.json() so it can read the raw auth request body.
app.all("/api/auth/*splat", toNodeHandler(auth));

// Razorpay webhooks verify the exact raw request body before JSON parsing.
app.post(
  "/api/webhooks/razorpay",
  express.raw({ type: "application/json" }),
  razorpayWebhookHandler
);

app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api/events", eventsRouter);
app.use("/api/bookings", bookingsRouter);
app.use("/api/payments", paymentsRouter);

app.get("/api/me", requireAuth, async (_req, res) => {
  const user = res.locals.user as {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image?: string | null;
  };

  const accounts = await prisma.account.findMany({
    where: { userId: user.id },
    select: { providerId: true },
  });

  res.json({
    user,
    linkedProviders: accounts.map((account) => account.providerId),
  });
});

app.post("/api/me/password", requireAuth, async (req, res) => {
  const newPassword = req.body?.newPassword;

  if (typeof newPassword !== "string" || newPassword.length < 8) {
    res.status(400).json({
      error: {
        code: "INVALID_PASSWORD",
        message: "Password must be at least 8 characters.",
      },
    });
    return;
  }

  try {
    await auth.api.setPassword({
      body: { newPassword },
      headers: fromNodeHeaders(req.headers),
    });
    res.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not set password.";
    res.status(400).json({
      error: {
        code: "SET_PASSWORD_FAILED",
        message,
      },
    });
  }
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("Unhandled server error:", err);
  res.status(500).json({
    error: {
      code: "INTERNAL_ERROR",
      message: "Something went wrong on the server. Please try again.",
    },
  });
});

const server = http.createServer(app);
initSocket(server, frontendUrl);

server.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
  void expireStaleBookings();
});
