import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { seedDatabase } from "../prisma/seed";
import { POST as loginHandler } from "@/app/api/auth/login/route";
import { AUTH_COOKIE_NAME } from "@/lib/auth";

export async function resetAndSeedDb() {
  await prisma.otpCode.deleteMany();
  await prisma.monthlyPayrollAdjustment.deleteMany();
  await prisma.payrollPeriodLock.deleteMany();
  await prisma.attendanceAuditLog.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.user.deleteMany();
  await prisma.workShift.deleteMany();
  await prisma.branch.deleteMany();
  await seedDatabase(prisma);
}

export async function loginAs(email: string, password: string): Promise<string> {
  const req = new NextRequest("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const res = await loginHandler(req);
  if (res.status !== 200) {
    throw new Error(`Login failed for ${email}: status ${res.status} ${await res.text()}`);
  }
  const setCookie = res.headers.get("set-cookie") ?? "";
  const match = setCookie.match(new RegExp(`${AUTH_COOKIE_NAME}=([^;]+)`));
  if (!match) {
    throw new Error(`Missing ${AUTH_COOKIE_NAME} cookie in login response`);
  }
  return `${AUTH_COOKIE_NAME}=${match[1]}`;
}

export function makeRequest(
  path: string,
  options: {
    method?: string;
    cookie?: string;
    body?: unknown;
    formData?: FormData;
  } = {}
): NextRequest {
  const headers = new Headers();
  if (options.cookie) {
    headers.set("cookie", options.cookie);
  }
  if (options.formData) {
    return new NextRequest(`http://localhost:3000${path}`, {
      method: options.method ?? "POST",
      headers,
      body: options.formData,
    });
  }
  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
    return new NextRequest(`http://localhost:3000${path}`, {
      method: options.method ?? "POST",
      headers,
      body: JSON.stringify(options.body),
    });
  }
  return new NextRequest(`http://localhost:3000${path}`, {
    method: options.method ?? "GET",
    headers,
  });
}
