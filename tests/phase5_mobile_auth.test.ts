import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { resetAndSeedDb } from "./helpers";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { GET as branchesGet } from "@/app/api/branches/route";
import { POST as checkInPost } from "@/app/api/attendance/check-in/route";
import { POST as checkOutPost } from "@/app/api/attendance/check-out/route";
import { GET as myAttendanceGet } from "@/app/api/attendance/me/route";

function bearerRequest(
  path: string,
  token: string,
  options: { method?: string; body?: unknown; formData?: FormData } = {}
): NextRequest {
  const headers = new Headers({
    Authorization: `Bearer ${token}`,
  });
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

describe("Phase 5: Mobile Bearer Token Auth (Flutter) alongside Web HttpOnly Cookie", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-15T01:02:00.000Z")); // 2026-06-15 08:02 GMT+7
    await resetAndSeedDb();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns accessToken on login while still setting HttpOnly cookie, and authenticates mobile API calls via Bearer header", async () => {
    const loginRes = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "tx1@nongthinh.vn", password: "123456" }),
      })
    );
    expect(loginRes.status).toBe(200);
    expect(loginRes.headers.get("set-cookie") ?? "").toContain("HttpOnly");

    const loginData = await loginRes.json();
    expect(typeof loginData.accessToken).toBe("string");
    expect(loginData.accessToken.length).toBeGreaterThan(20);

    const token = loginData.accessToken as string;

    // Invalid Bearer token rejected with 401
    const badRes = await meGet(bearerRequest("/api/auth/me", "invalid.bearer.token"));
    expect(badRes.status).toBe(401);

    // Valid Bearer token works for /api/auth/me and /api/branches (without any Cookie!)
    const meRes = await meGet(bearerRequest("/api/auth/me", token));
    expect(meRes.status).toBe(200);
    expect((await meRes.json()).empCode).toBe("TX-001");

    const brRes = await branchesGet(bearerRequest("/api/branches", token));
    expect(brRes.status).toBe(200);
    const branches = await brRes.json();
    expect(branches).toHaveLength(3);

    // Driver checks in outside radius with photo via Bearer + FormData
    const branchX1 = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-X1" } });
    const form = new FormData();
    form.append("actualBranchId", String(branchX1.id));
    form.append("gpsLat", "10.75");
    form.append("gpsLng", "106.70");
    form.append("note", "Check-in từ App Flutter");
    form.append(
      "photo",
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], "flutter.jpg", {
        type: "image/jpeg",
      })
    );

    const inRes = await checkInPost(
      bearerRequest("/api/attendance/check-in", token, { method: "POST", formData: form })
    );
    expect(inRes.status).toBe(201);
    const inData = await inRes.json();
    expect(inData.source).toBe("APP");
    expect(inData.photoUrl).toContain("/uploads/");

    // Check out & fetch monthly history via Bearer (driver outside radius with photo)
    vi.setSystemTime(new Date("2026-06-15T10:00:00.000Z"));
    const outForm = new FormData();
    outForm.append("gpsLat", "10.7500");
    outForm.append("gpsLng", "106.7000");
    outForm.append(
      "photo",
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], "flutter-out.jpg", {
        type: "image/jpeg",
      })
    );
    const outRes = await checkOutPost(
      bearerRequest("/api/attendance/check-out", token, { method: "POST", formData: outForm })
    );
    expect(outRes.status).toBe(200);
    const outData = await outRes.json();
    expect(outData.checkOutTime).toBe("17:00");
    expect(outData.checkOutPhotoUrl).toContain("/uploads/");

    const histRes = await myAttendanceGet(
      bearerRequest("/api/attendance/me?month=2026-06", token)
    );
    expect(histRes.status).toBe(200);
    expect(await histRes.json()).toHaveLength(1);
  });
});
