// Prisma 7 configuration.
//
// Prisma 7 moved the datasource `url` out of `prisma/schema.prisma` and into
// this `prisma.config.ts` file. The schema now only declares the provider
// (sqlite) and the model definitions — connection strings live here so the
// CLI can read them at migration/introspection time.
//
// At runtime, the database URL is passed to the PrismaClient constructor
// via a driver adapter (`@prisma/adapter-better-sqlite3`). See `src/lib/db.ts`
// for the runtime setup.
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
