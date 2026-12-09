import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { loginAs, makeRequest, resetAndSeedDb } from "./helpers";
import { POST as checkInPost } from "@/app/api/attendance/check-in/route";
import { POST as checkOutPost } from "@/app/api/attendance/check-out/route";
import { POST as bulkPost } from "@/app/api/attendance/admin/bulk/route";
import { GET as notificationsGet } from "@/app/api/attendance/notifications/route";

describe("Phase 6: Real-time Admin Notifications for Employee App Check-in/Check-out", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-20T01:05:00.000Z")); // 08:05 GMT+7
    await resetAndSeedDb();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("forbids employees, streams new APP check-in & check-out notifications using sinceId, and ignores admin manual bulk entries", async () => {
    const vpCookie = await loginAs("vp1@nongthinh.vn", "123456");
    const adminCookie = await loginAs("admin@nongthinh.vn", "123456");

    // Employee must be forbidden (403)
    const empRes = await notificationsGet(
      makeRequest("/api/attendance/notifications", { cookie: vpCookie })
    );
    expect(empRes.status).toBe(403);

    // Initially empty
    const initRes = await notificationsGet(
      makeRequest("/api/attendance/notifications", { cookie: adminCookie })
    );
    expect(initRes.status).toBe(200);
    const initData = await initRes.json();
    expect(initData.items).toHaveLength(0);
    expect(initData.latestId).toBe(0);

    // Employee checks in via APP
    const branchVP = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-VP" } });
    const inRes = await checkInPost(
      makeRequest("/api/attendance/check-in", {
        method: "POST",
        cookie: vpCookie,
        body: {
          actualBranchId: branchVP.id,
          gpsLat: branchVP.latitude,
          gpsLng: branchVP.longitude,
          note: "Check-in từ Safari iPhone",
        },
      })
    );
    expect(inRes.status).toBe(201);

    // Admin polls -> gets 1 CHECK_IN notification
    const poll1Res = await notificationsGet(
      makeRequest("/api/attendance/notifications", { cookie: adminCookie })
    );
    expect(poll1Res.status).toBe(200);
    const poll1 = await poll1Res.json();
    expect(poll1.items).toHaveLength(1);
    expect(poll1.items[0].type).toBe("CHECK_IN");
    expect(poll1.items[0].empCode).toBe("NV-001");
    expect(poll1.items[0].time).toBe("08:05");
    expect(poll1.items[0].branchName).toBe("VP Thủ Đức");
    expect(poll1.latestId).toBeGreaterThan(0);

    // Polling with sinceId returns no duplicates
    const pollSame = await (
      await notificationsGet(
        makeRequest(`/api/attendance/notifications?sinceId=${poll1.latestId}`, {
          cookie: adminCookie,
        })
      )
    ).json();
    expect(pollSame.items).toHaveLength(0);

    // Admin bulk marks workshop workers -> should NOT create employee app notifications
    const workers = await prisma.user.findMany({ where: { canUseApp: false } });
    await bulkPost(
      makeRequest("/api/attendance/admin/bulk", {
        method: "POST",
        cookie: adminCookie,
        body: {
          userIds: workers.map((w) => w.id),
          workDate: "2026-06-20",
          statusCode: "X",
          note: "Bulk xưởng",
        },
      })
    );

    const pollAfterBulk = await (
      await notificationsGet(
        makeRequest(`/api/attendance/notifications?sinceId=${poll1.latestId}`, {
          cookie: adminCookie,
        })
      )
    ).json();
    expect(pollAfterBulk.items).toHaveLength(0);

    // Employee checks out at 17:10 GMT+7 -> Admin gets 1 CHECK_OUT notification
    vi.setSystemTime(new Date("2026-06-20T10:10:00.000Z"));
    const outRes = await checkOutPost(
      makeRequest("/api/attendance/check-out", {
        method: "POST",
        cookie: vpCookie,
        body: {
          gpsLat: branchVP.latitude,
          gpsLng: branchVP.longitude,
        },
      })
    );
    expect(outRes.status).toBe(200);

    const poll2 = await (
      await notificationsGet(
        makeRequest(`/api/attendance/notifications?sinceId=${poll1.latestId}`, {
          cookie: adminCookie,
        })
      )
    ).json();
    expect(poll2.items).toHaveLength(1);
    expect(poll2.items[0].type).toBe("CHECK_OUT");
    expect(poll2.items[0].empCode).toBe("NV-001");
    expect(poll2.items[0].time).toBe("17:10");
  });
});
