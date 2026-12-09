# PulsePass

Real-time event ticket booking app built with Next.js App Router, Express + Socket.io, PostgreSQL (Prisma 7), Redis (`ioredis`), Better Auth, and Razorpay Test Mode.

## Architecture

- **`apps/web`** — Next.js 16 frontend (`next dev` on port `3000`) with App Router pages (`/`, `/events/[eventId]`, `/bookings`, `/bookings/[bookingId]`, `/sign-in`, `/sign-up`, `/account`). Proxies `/api/*` requests to Express via Next.js rewrites (`API_SERVER_URL`).
- **`apps/server`** — Express 5 + Socket.io backend (port `4000`) owning PostgreSQL, Redis, Better Auth, Razorpay orders/webhooks, and real-time room broadcasts.

## Core Flows & Failure Cases Handled

1. **Atomic Multi-Seat Holds (`apps/server/src/lib/seatLocks.ts`)**
   - Uses a Redis Lua script (`ACQUIRE_LOCKS_LUA`) with a `{eventId}` hash-tag so locking multiple seats checks `EXISTS` across all selected seats before calling `SET ... PX 600000` (10 minutes).
   - Either all selected seats lock under a unique `bookingId` token or none do (`409 SEAT_UNAVAILABLE`), preventing partial locks and inter-user race conditions.
   - Releasing locks runs a compare-and-delete Lua script (`RELEASE_LOCKS_LUA`) so a failed or expired attempt can never delete another booking's lock.

2. **Automatic Hold Expiry (`apps/server/src/lib/expiry.ts` & `apps/server/src/routes/bookings.ts`)**
   - Schedules an in-process timer at hold creation, exposes lazy cleanup on `GET /api/bookings/:bookingId`, and sweeps stale `PENDING` bookings on server boot via `expireStaleBookings()`.
   - When a hold expires, the booking moves to `EXPIRED`, matching Redis locks are deleted, and Socket.io broadcasts `seat:released`.

3. **Real-Time Seat Sync (`apps/server/src/lib/socket.ts` & `apps/web/src/components/seat-map.tsx`)**
   - Browsers join `event:<eventId>` rooms over Socket.io and receive `seat:locked`, `seat:released`, and `seat:booked` updates live.
   - Reconnecting reloads `GET /api/events/:eventId/seats` from PostgreSQL + Redis so missed events self-heal.

4. **Booking Rate Limiting (`apps/server/src/lib/rateLimit.ts`)**
   - Applies an atomic Redis Lua Fixed-Window counter (`INCR` + `EXPIRE`) keyed by authenticated `userId` on `POST /api/bookings` (`5` requests per `60` seconds).
   - Exceeding the limit returns `429 RATE_LIMITED` with a `Retry-After` header before touching PostgreSQL, seat locks, or Razorpay.

5. **Idempotent Booking & Razorpay Payment Verification (`apps/server/src/lib/confirmBooking.ts`, `payments.ts`, `webhooks.ts`)**
   - `POST /api/bookings` enforces `(userId, idempotencyKey)` uniqueness, computes ticket totals server-side from database seat prices (paise), and creates the Razorpay order (`receipt: booking.id`). If order creation fails, the pending booking is marked `CANCELLED` and Redis locks are released (`502 PAYMENT_ORDER_FAILED`).
   - `POST /api/payments/verify` verifies the HMAC-SHA256 checkout signature (`razorpay_order_id|razorpay_payment_id`) with `timingSafeEqual`.
   - `POST /api/webhooks/razorpay` is mounted with `express.raw({ type: "application/json" })` before `express.json()`, verifies `x-razorpay-signature` against raw request bytes, and deduplicates deliveries via `WebhookEvent.eventId`.
   - Both verification paths share `confirmBookingPayment(...)`: inside `prisma.$transaction`, it first claims `PENDING -> CONFIRMED` with `updateMany` (serializing concurrent callback and webhook requests via PostgreSQL row locks), verifies all seats are still `AVAILABLE` before setting them `BOOKED`, and rolls back + flags `REFUND_REQUIRED` (`409`) if seats were already taken after expiry.

6. **Authentication (`apps/server/src/lib/auth.ts`)**
   - Better Auth mounted before `express.json()` at `/api/auth/*splat`, supporting Email/Password and Google OAuth with account linking (`allowDifferentEmails: false`).

## Local Setup

### 1. Prerequisites
- Node.js 20+
- PostgreSQL database (e.g. Neon)
- Redis instance (e.g. Upstash `rediss://...`)
- Razorpay Test Mode keys (`rzp_test_...`)

### 2. Configure Environment Variables

Copy `apps/server/.env.example` to `apps/server/.env`:
```env
PORT=4000
FRONTEND_URL="http://localhost:3000"
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/DATABASE?sslmode=require"
REDIS_URL="rediss://default:TOKEN@HOST:6379"
BETTER_AUTH_SECRET="REPLACE_WITH_OPENSSL_RAND_BASE64_32"
BETTER_AUTH_URL="http://localhost:3000"
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
RAZORPAY_KEY_ID=""
RAZORPAY_KEY_SECRET=""
RAZORPAY_WEBHOOK_SECRET=""
```

Copy `apps/web/.env.example` to `apps/web/.env.local` (optional; `NEXT_PUBLIC_RAZORPAY_KEY_ID` defaults from the server response too):
```env
API_SERVER_URL="http://localhost:4000"
NEXT_PUBLIC_SOCKET_URL="http://localhost:4000"
NEXT_PUBLIC_RAZORPAY_KEY_ID=""
```

### 3. Install, Migrate, Seed, and Run

In terminal 1 (`apps/server`):
```bash
cd apps/server
npm install
npm run db:generate
npx prisma migrate deploy
npm run db:seed
npm run dev
```

In terminal 2 (`apps/web`):
```bash
cd apps/web
npm install
npm run dev
```

Open `http://localhost:3000`.

## Two-User Race-Condition & Checkout Demo

1. Open `http://localhost:3000` in **Window A** (User 1) and an Incognito/second browser **Window B** (User 2), both signed into the same event's seat map.
2. Select the same seat in both windows, then click **Hold Selected Seats** in Window A first:
   - Window A navigates to `/bookings/[bookingId]` with a 10-minute countdown timer and **Pay Now (Test Mode)**.
   - Window B immediately sees that seat flip to **Held** over Socket.io (`seat:locked`).
3. If Window B attempts to hold an already-locked seat via API before refresh, Redis returns `409 SEAT_UNAVAILABLE` with zero DB side effects.
4. Complete checkout in Window A using Razorpay Test Mode (e.g. UPI `success@razorpay` or test card `4100 2800 0000 1007` with future expiry, random CVV, and any 4+ digit OTP):
   - Window A confirms the booking (`CONFIRMED`).
   - Window B immediately updates those seats to permanently booked (`seat:booked`).
5. Rapidly clicking hold more than 5 times within 60 seconds triggers `429 RATE_LIMITED`.
