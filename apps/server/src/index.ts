import "dotenv/config";
import http from "node:http";
import express from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth.js";

const port = Number(process.env.PORT ?? 4000);
const frontendUrl = process.env.FRONTEND_URL ?? "http://localhost:3000";

const app = express();

app.use(
  cors({
    origin: frontendUrl,
    credentials: true,
  }),
);

// Mount Better Auth before express.json() so it can read the raw auth request body.
app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

const server = http.createServer(app);

server.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
