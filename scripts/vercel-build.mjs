import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const root = process.cwd();
const schemaPath = path.join(root, "prisma", "schema.prisma");
const rawDbUrl = process.env.DATABASE_URL || "";
const cleanDbUrl = rawDbUrl.trim().replace(/^DATABASE_URL=/, "").replace(/^["']|["']$/g, "");
const rawDirectUrl = process.env.DIRECT_URL || "";
const cleanDirectUrl = rawDirectUrl.trim().replace(/^DIRECT_URL=/, "").replace(/^["']|["']$/g, "");

const isPostgres =
  process.env.VERCEL === "1" ||
  cleanDbUrl.startsWith("postgres://") ||
  cleanDbUrl.startsWith("postgresql://");

console.log(
  `[vercel-build] VERCEL=${process.env.VERCEL || "0"} | dbUrlLen=${rawDbUrl.length} | startsWithQuote=${/^["']/.test(rawDbUrl.trim())} | startsWithKey=${/^DATABASE_URL=/i.test(rawDbUrl.trim())} | isPostgres=${isPostgres} | hasDirectUrl=${cleanDirectUrl.length > 0}`
);

const buildEnv = {
  ...process.env,
  ...(cleanDbUrl ? { DATABASE_URL: cleanDbUrl } : {}),
  ...(cleanDirectUrl ? { DIRECT_URL: cleanDirectUrl } : {}),
};

function run(cmd) {
  console.log(`[vercel-build] Running: ${cmd}`);
  execSync(cmd, { stdio: "inherit", env: buildEnv });
}

if (isPostgres) {
  console.log("[vercel-build] Detected PostgreSQL/Vercel environment -> switching Prisma datasource to postgresql");
  let schema = fs.readFileSync(schemaPath, "utf8");
  const directUrlLine = cleanDirectUrl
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
