import { Redis } from "ioredis";

const redisUrl = process.env.REDIS_URL;

if (!redisUrl) {
  throw new Error("REDIS_URL is missing. Add it to apps/server/.env.");
}

const globalForRedis = globalThis as unknown as {
  redis: Redis | undefined;
};

export const redis =
  globalForRedis.redis ??
  new Redis(redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 3,
  });

// Prevent unhandled error events from crashing the process on transient network drops.
redis.on("error", (error) => {
  console.error("Redis connection error:", error.message);
});

if (process.env.NODE_ENV !== "production") {
  globalForRedis.redis = redis;
}
