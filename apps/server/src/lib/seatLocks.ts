import { redis } from "./redis.js";

export const HOLD_TTL_MS = 10 * 60 * 1000;

// Hash-tag {eventId} keeps every seat lock for one event in the same Redis slot
// so multi-key Lua scripts run atomically even on clustered Redis.
export function seatLockKey(eventId: string, seatId: string) {
  return `lock:event:{${eventId}}:seat:${seatId}`;
}

const ACQUIRE_LOCKS_LUA = `
for i = 1, #KEYS do
  if redis.call("EXISTS", KEYS[i]) == 1 then
    return 0
  end
end

for i = 1, #KEYS do
  redis.call("SET", KEYS[i], ARGV[1], "PX", tonumber(ARGV[2]))
end

return 1
`;

const RELEASE_LOCKS_LUA = `
local released = 0

for i = 1, #KEYS do
  if redis.call("GET", KEYS[i]) == ARGV[1] then
    redis.call("DEL", KEYS[i])
    released = released + 1
  end
end

return released
`;

export async function acquireSeatLocks(
  eventId: string,
  seatIds: string[],
  token: string,
  ttlMs = HOLD_TTL_MS,
): Promise<boolean> {
  if (seatIds.length === 0) {
    return false;
  }

  const keys = seatIds.map((seatId) => seatLockKey(eventId, seatId));
  const result = await redis.eval(
    ACQUIRE_LOCKS_LUA,
    keys.length,
    ...keys,
    token,
    String(ttlMs),
  );

  return Number(result) === 1;
}

export async function releaseSeatLocks(
  eventId: string,
  seatIds: string[],
  token: string,
): Promise<number> {
  if (seatIds.length === 0) {
    return 0;
  }

  const keys = seatIds.map((seatId) => seatLockKey(eventId, seatId));
  const result = await redis.eval(
    RELEASE_LOCKS_LUA,
    keys.length,
    ...keys,
    token,
  );

  return Number(result);
}

export async function getHeldSeatIds(
  eventId: string,
  seatIds: string[],
): Promise<Set<string>> {
  if (seatIds.length === 0) {
    return new Set();
  }

  const keys = seatIds.map((seatId) => seatLockKey(eventId, seatId));
  const values = await redis.mget(...keys);
  const held = new Set<string>();

  for (let i = 0; i < seatIds.length; i++) {
    if (values[i] !== null) {
      held.add(seatIds[i]);
    }
  }

  return held;
}
