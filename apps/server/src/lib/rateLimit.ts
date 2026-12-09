import { redis } from "./redis.js";

const BOOKING_LIMIT_MAX = 5;
const BOOKING_LIMIT_WINDOW_SECONDS = 60;

// Run INCR and EXPIRE inside one Lua script so a connection drop between them
// cannot leave a user blocked permanently without a TTL.
const FIXED_WINDOW_LUA = `
local count = redis.call("INCR", KEYS[1])
if count == 1 then
  redis.call("EXPIRE", KEYS[1], tonumber(ARGV[1]))
end

local ttl = redis.call("TTL", KEYS[1])
if ttl < 0 then
  redis.call("EXPIRE", KEYS[1], tonumber(ARGV[1]))
  ttl = tonumber(ARGV[1])
end

return { count, ttl }
`;

export async function checkBookingRateLimit(
  userId: string,
  maxRequests = BOOKING_LIMIT_MAX,
  windowSeconds = BOOKING_LIMIT_WINDOW_SECONDS,
) {
  const key = `ratelimit:booking:${userId}`;
  const result = (await redis.eval(
    FIXED_WINDOW_LUA,
    1,
    key,
    String(windowSeconds),
  )) as [number | string, number | string];

  const count = Number(result[0]);
  const ttlSeconds = Math.max(1, Number(result[1]));

  return {
    allowed: count <= maxRequests,
    retryAfterSeconds: ttlSeconds,
  };
}
