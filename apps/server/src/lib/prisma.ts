import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error("DATABASE_URL is missing. Add it to apps/server/.env.");
}

const adapter = new PrismaPg({
  connectionString: databaseUrl,
  // Close idle connections cleanly before Neon scales the DB to zero.
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 15_000,
});

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ?? new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
