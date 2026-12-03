import { beforeAll, afterAll } from "vitest";
import { execSync } from "child_process";
import path from "path";
import fs from "fs";
import { prisma } from "@/lib/prisma";

beforeAll(() => {
  const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: "file:./test.db" };
  const localSchemaEngine = path.resolve(
    process.cwd(),
    "node_modules/@prisma/engines/schema-engine-windows.exe"
  );
  const localQueryEngine = path.resolve(
    process.cwd(),
    "node_modules/@prisma/engines/query_engine-windows.dll.node"
  );
  if (fs.existsSync(localSchemaEngine)) {
    env.PRISMA_SCHEMA_ENGINE_BINARY = localSchemaEngine;
  }
  if (fs.existsSync(localQueryEngine)) {
    env.PRISMA_QUERY_ENGINE_LIBRARY = localQueryEngine;
  }

  execSync("npx prisma db push --skip-generate --accept-data-loss", {
    env,
    stdio: "pipe",
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});
