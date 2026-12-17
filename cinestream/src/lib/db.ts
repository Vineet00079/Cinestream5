import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

/**
 * Prisma 7+ runtime database client.
 *
 * In Prisma 7 the connection string is no longer read from the schema
 * automatically — it's passed to the PrismaClient constructor via a
 * driver adapter. We use `@prisma/adapter-better-sqlite3` for SQLite.
 *
 * The DATABASE_URL env var (loaded from `.env`) must be a
 * `file:/absolute/path/to/db.sqlite` URL.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Add it to .env (e.g. file:/home/z/my-project/db/custom.db)"
    );
  }
  // The adapter accepts a `file:` URL or a bare path. better-sqlite3
  // requires a path on disk, so strip the `file:` prefix if present.
  const path = url.startsWith("file:") ? url.slice("file:".length) : url;
  const adapter = new PrismaBetterSqlite3({ url: path });
  return new PrismaClient({ adapter });
}

export const db =
  globalForPrisma.prisma ??
  createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
