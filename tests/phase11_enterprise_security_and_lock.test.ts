import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { loginAs, makeRequest, resetAndSeedDb } from "./helpers";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as checkInPost } from "@/app/api/attendance/check-in/route";
import { POST as checkOutPost } from "@/app/api/attendance/check-out/route";
import { PUT as singlePut } from "@/app/api/attendance/admin/single/route";
import { POST as bulkPost } from "@/app/api/attendance/admin/bulk/route";
import { DELETE as unbindDeviceDelete } from "@/app/api/users/[id]/device/route";
import { POST as approveUserPost } from "@/app/api/users/[id]/approve/route";
import { GET as lockGet, POST as lockPost } from "@/app/api/payroll-locks/route";
import { POST as sendOtpPost } from "@/app/api/auth/otp/send/route";
import { POST as registerPhonePost } from "@/app/api/auth/register-phone/route";

function reqWithHeaders(
  url: string,
  options: {
    method?: string;
    cookie?: string;
    headers?: Record<string, string>;
    body?: unknown;
  } = {}
): NextRequest {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.cookie) headers["cookie"] = options.cookie;
  let body: string | undefined;
  if (options.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(options.body);
  }
  return new NextRequest(`http://localhost:3000${url}`, {
    method: options.method ?? "GET",
    headers,
    body,
  });
}

describe("Phase 11: Enterprise Go-Live Security (Anti-Spoofing, Device Binding, Approval & Payroll Lock)", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // 2026-05-15 08:05:00 GMT+7
    vi.setSystemTime(new Date("2026-05-15T01:05:00.000Z"));
    await resetAndSeedDb();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("blocks Fake GPS (isMockLocation), rejects client-typed wifiSsid spoofing, and verifies server-side branch allowedIps", async () => {
    const vpCookie = await loginAs("vp1@nongthinh.vn", "123456");
    const branchVP = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-VP" } });

    // Configure office IP for BR-VP
    await prisma.branch.update({
      where: { id: branchVP.id },
      data: { allowedIps: "113.161.88.10, 192.168.1.25" },
    });

    // 1. Mock/Fake GPS inside radius must be rejected with 403
    const mockRes = await checkInPost(
      reqWithHeaders("/api/attendance/check-in", {
        method: "POST",
        cookie: vpCookie,
        body: {
          actualBranchId: branchVP.id,
          gpsLat: branchVP.latitude,
          gpsLng: branchVP.longitude,
          isMockLocation: true,
        },
      })
    );
    expect(mockRes.status).toBe(403);

    // 2. Typing wifiSsid from outside GPS & outside office IP must be rejected (400)
    const spoofWifiRes = await checkInPost(
      reqWithHeaders("/api/attendance/check-in", {
        method: "POST",
        cookie: vpCookie,
        headers: { "x-forwarded-for": "14.161.99.99" },
        body: {
          actualBranchId: branchVP.id,
          gpsLat: 10.7,
          gpsLng: 106.5,
          wifiSsid: "NongThinh-VP",
        },
      })
    );
    expect(spoofWifiRes.status).toBe(400);

    // 3. Request coming from allowed office IP succeeds even if indoor GPS drifts outside radius
    const officeIpRes = await checkInPost(
      reqWithHeaders("/api/attendance/check-in", {
        method: "POST",
        cookie: vpCookie,
        headers: { "x-forwarded-for": "113.161.88.10" },
        body: {
          actualBranchId: branchVP.id,
          gpsLat: 10.7,
          gpsLng: 106.5,
          isMockLocation: false,
        },
      })
    );
    expect(officeIpRes.status).toBe(201);

    // 4. Check-out MUST also verify GPS / Fake GPS / Office IP (prevents checking out from home!)
    vi.setSystemTime(new Date("2026-05-15T10:00:00.000Z"));

    // 4a. Check-out without GPS -> 400
    const outNoGps = await checkOutPost(
      reqWithHeaders("/api/attendance/check-out", { method: "POST", cookie: vpCookie })
    );
    expect(outNoGps.status).toBe(400);

    // 4b. Check-out with Fake GPS -> 403
    const outMockGps = await checkOutPost(
      reqWithHeaders("/api/attendance/check-out", {
        method: "POST",
        cookie: vpCookie,
        body: {
          gpsLat: branchVP.latitude,
          gpsLng: branchVP.longitude,
          isMockLocation: true,
        },
      })
    );
    expect(outMockGps.status).toBe(403);

    // 4c. Check-out far from branch & outside office IP -> 400
    const outFar = await checkOutPost(
      reqWithHeaders("/api/attendance/check-out", {
        method: "POST",
        cookie: vpCookie,
        headers: { "x-forwarded-for": "14.161.99.99" },
        body: {
          gpsLat: 10.7,
          gpsLng: 106.5,
          isMockLocation: false,
        },
      })
    );
    expect(outFar.status).toBe(400);

    // 4d. Check-out within valid GPS radius -> 200 and stores checkOutGpsLat/Lng
    const outValid = await checkOutPost(
      reqWithHeaders("/api/attendance/check-out", {
        method: "POST",
        cookie: vpCookie,
        headers: { "x-forwarded-for": "14.161.99.99" },
        body: {
          gpsLat: branchVP.latitude,
          gpsLng: branchVP.longitude,
          isMockLocation: false,
        },
      })
    );
    expect(outValid.status).toBe(200);
    const outValidData = await outValid.json();
    expect(outValidData.checkOutGpsLat).toBe(branchVP.latitude);
    expect(outValidData.checkOutGpsLng).toBe(branchVP.longitude);
  });

  it("enforces bidirectional 1-Account = 1-Device binding and allows Admin to unbind device", async () => {
    const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
    const vp1 = await prisma.user.findUniqueOrThrow({ where: { email: "vp1@nongthinh.vn" } });

    // 1. VP1 logs in on Phone A -> binds Phone A
    const loginA = await loginPost(
      reqWithHeaders("/api/auth/login", {
        method: "POST",
        body: {
          identifier: "vp1@nongthinh.vn",
          password: "123456",
          deviceId: "nt-android-phone-aaaa",
          deviceName: "Vivo V2507A",
        },
      })
    );
    expect(loginA.status).toBe(200);

    // 2. VP1 tries to log in on Phone B -> blocked with 403
    const loginB = await loginPost(
      reqWithHeaders("/api/auth/login", {
        method: "POST",
        body: {
          identifier: "vp1@nongthinh.vn",
          password: "123456",
          deviceId: "nt-android-phone-bbbb",
        },
      })
    );
    expect(loginB.status).toBe(403);

    // 3. VP2 tries to use VP1's Phone A (buddy punching) -> blocked with 403
    const buddyPunch = await loginPost(
      reqWithHeaders("/api/auth/login", {
        method: "POST",
        body: {
          identifier: "vp2@nongthinh.vn",
          password: "123456",
          deviceId: "nt-android-phone-aaaa",
        },
      })
    );
    expect(buddyPunch.status).toBe(403);

    // 4. Admin unbinds VP1's device -> VP1 can now log in on Phone B
    const unbindRes = await unbindDeviceDelete(
      makeRequest(`/api/users/${vp1.id}/device`, { method: "DELETE", cookie: adminCookie }),
      { params: Promise.resolve({ id: String(vp1.id) }) }
    );
    expect(unbindRes.status).toBe(200);

    const loginBAfterUnbind = await loginPost(
      reqWithHeaders("/api/auth/login", {
        method: "POST",
        body: {
          identifier: "vp1@nongthinh.vn",
          password: "123456",
          deviceId: "nt-android-phone-bbbb",
        },
      })
    );
    expect(loginBAfterUnbind.status).toBe(200);
  });

  it("supports HR approval workflow for self-registered phone accounts", async () => {
    const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
    const otpData = await (
      await sendOtpPost(
        reqWithHeaders("/api/auth/otp/send", {
          method: "POST",
          body: { phone: "0988776655" },
        })
      )
    ).json();

    const regRes = await registerPhonePost(
      reqWithHeaders("/api/auth/register-phone", {
        method: "POST",
        body: {
          fullName: "Lê Nhân Viên Mới",
          phone: "0988776655",
          otpCode: otpData.devOtp,
          password: "secret123",
        },
      })
    );
    expect(regRes.status).toBe(201);
    const regData = await regRes.json();
    expect(regData.pendingApproval).toBe(true);

    // Admin approves via /api/users/:id/approve
    const approveRes = await approveUserPost(
      reqWithHeaders(`/api/users/${regData.user.id}/approve`, {
        method: "POST",
        cookie: adminCookie,
        body: { decision: "APPROVE", canUseApp: true },
      }),
      { params: Promise.resolve({ id: String(regData.user.id) }) }
    );
    expect(approveRes.status).toBe(200);

    // Now login works
    const loginRes = await loginPost(
      reqWithHeaders("/api/auth/login", {
        method: "POST",
        body: { identifier: "0988776655", password: "secret123" },
      })
    );
    expect(loginRes.status).toBe(200);
  });

  it("locks and unlocks monthly payroll periods, blocking all attendance writes while locked (423)", async () => {
    const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
    const vpCookie = await loginAs("vp1@nongthinh.vn", "123456");
    const worker = await prisma.user.findUniqueOrThrow({ where: { empCode: "CN-001" } });
    const branchVP = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-VP" } });

    // Lock 2026-05
    const lockRes = await lockPost(
      reqWithHeaders("/api/payroll-locks", {
        method: "POST",
        cookie: adminCookie,
        body: { month: "2026-05", action: "LOCK", reason: "Kế toán chốt lương tháng 5" },
      })
    );
    expect(lockRes.status).toBe(200);
    expect((await lockRes.json()).isLocked).toBe(true);

    // Verify GET lock status
    const statusRes = await lockGet(
      makeRequest("/api/payroll-locks?month=2026-05", { cookie: adminCookie })
    );
    expect((await statusRes.json()).isLocked).toBe(true);

    // Employee check-in in locked month -> 423 Locked
    const empCheckInLocked = await checkInPost(
      reqWithHeaders("/api/attendance/check-in", {
        method: "POST",
        cookie: vpCookie,
        body: {
          actualBranchId: branchVP.id,
          gpsLat: branchVP.latitude,
          gpsLng: branchVP.longitude,
        },
      })
    );
    expect(empCheckInLocked.status).toBe(423);

    // Admin single edit in locked month -> 423 Locked
    const singleLocked = await singlePut(
      reqWithHeaders("/api/attendance/admin/single", {
        method: "PUT",
        cookie: adminCookie,
        body: {
          userId: worker.id,
          workDate: "2026-05-14",
          statusCode: "X",
          actualBranchId: branchVP.id,
        },
      })
    );
    expect(singleLocked.status).toBe(423);

    // Admin bulk in locked month -> 423 Locked
    const bulkLocked = await bulkPost(
      reqWithHeaders("/api/attendance/admin/bulk", {
        method: "POST",
        cookie: adminCookie,
        body: {
          userIds: [worker.id],
          workDate: "2026-05-14",
          statusCode: "X",
        },
      })
    );
    expect(bulkLocked.status).toBe(423);

    // Unlock without reason -> 400
    const unlockBad = await lockPost(
      reqWithHeaders("/api/payroll-locks", {
        method: "POST",
        cookie: adminCookie,
        body: { month: "2026-05", action: "UNLOCK" },
      })
    );
    expect(unlockBad.status).toBe(400);

    // Unlock with reason -> 200, then single edit succeeds
    const unlockOk = await lockPost(
      reqWithHeaders("/api/payroll-locks", {
        method: "POST",
        cookie: adminCookie,
        body: { month: "2026-05", action: "UNLOCK", reason: "Bổ sung 1 ngày công thiếu" },
      })
    );
    expect(unlockOk.status).toBe(200);
    expect((await unlockOk.json()).isLocked).toBe(false);

    const singleAfterUnlock = await singlePut(
      reqWithHeaders("/api/attendance/admin/single", {
        method: "PUT",
        cookie: adminCookie,
        body: {
          userId: worker.id,
          workDate: "2026-05-14",
          statusCode: "X",
          checkInTime: "07:00",
          checkOutTime: "17:00",
          actualBranchId: branchVP.id,
        },
      })
    );
    expect(singleAfterUnlock.status).toBe(200);
  });
});
