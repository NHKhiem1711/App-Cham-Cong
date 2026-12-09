import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const root = process.cwd();
const schemaPath = path.join(root, "prisma", "schema.prisma");
const dbUrl = process.env.DATABASE_URL || "";
const isPostgres =
  dbUrl.startsWith("postgres://") || dbUrl.startsWith("postgresql://");

function run(cmd) {
  console.log(`[vercel-build] Running: ${cmd}`);
  execSync(cmd, { stdio: "inherit", env: process.env });
}

if (isPostgres) {
  console.log("[vercel-build] Detected PostgreSQL DATABASE_URL -> switching Prisma datasource to postgresql");
  let schema = fs.readFileSync(schemaPath, "utf8");
  const directUrlLine = process.env.DIRECT_URL
    ? '  directUrl = env("DIRECT_URL")\n'
    : "";

  schema = schema.replace(
    /datasource db \{[\s\S]*?\}/,
    `datasource db {\n  provider  = "postgresql"\n  url       = env("DATABASE_URL")\n${directUrlLine}}`
  );
  fs.writeFileSync(schemaPath, schema, "utf8");
} else {
  console.log("[vercel-build] Using local SQLite Prisma datasource");
}

run("npx prisma generate");

if (isPostgres) {
  run("npx prisma db push --skip-generate");
  if (process.env.AUTO_SEED_ON_BUILD !== "false") {
    try {
      run("npx tsx prisma/seed.ts");
    } catch (err) {
      console.warn("[vercel-build] Seed warning (continuing build):", err?.message || err);
    }
  }
}

run("npx next build");
