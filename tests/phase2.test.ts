import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { loginAs, makeRequest, resetAndSeedDb } from "./helpers";
import { calculateDistanceMeters, isWithinBranchRadius } from "@/lib/geo-service";
import { POST as checkInPost } from "@/app/api/attendance/check-in/route";
import { POST as checkOutPost } from "@/app/api/attendance/check-out/route";
import { GET as myAttendanceGet } from "@/app/api/attendance/me/route";
import { GET as dailyGet } from "@/app/api/attendance/daily/route";
import { POST as bulkPost } from "@/app/api/attendance/admin/bulk/route";
import {
  PUT as singlePut,
  DELETE as singleDelete,
} from "@/app/api/attendance/admin/single/route";
import { GET as auditLogsGet } from "@/app/api/attendance/audit-logs/route";

describe("Phase 2: Geo Service, Employee Check-in/out, Admin Manual & Audit Logs", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // 2026-05-15 08:05:00 GMT+7 (within 10m grace period for 08:00 VP shift)
    vi.setSystemTime(new Date("2026-05-15T01:05:00.000Z"));
    await resetAndSeedDb();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("Geo Service (Haversine)", () => {
    it("calculates ~0m for same coordinates and accurate distance for nearby points", () => {
      const same = calculateDistanceMeters(10.8505, 106.7719, 10.8505, 106.7719);
      expect(same).toBeLessThan(0.1);

      // ~111m north (0.001 degree latitude)
      const north = calculateDistanceMeters(10.8505, 106.7719, 10.8515, 106.7719);
      expect(north).toBeGreaterThan(105);
      expect(north).toBeLessThan(115);

      const inside = isWithinBranchRadius(10.8507, 106.7719, 10.8505, 106.7719, 100);
      expect(inside.allowed).toBe(true);

      const outside = isWithinBranchRadius(10.86, 106.7719, 10.8505, 106.7719, 100);
      expect(outside.allowed).toBe(false);
    });
  });

  describe("Employee Check-in / Check-out", () => {
    it("checks in on-time within GPS radius, prevents duplicate check-in, and checks out", async () => {
      const vpCookie = await loginAs("vp1@nongthinh.vn", "123456");
      const branchVP = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-VP" } });

      const res1 = await checkInPost(
        makeRequest("/api/attendance/check-in", {
          method: "POST",
          cookie: vpCookie,
          body: {
            actualBranchId: branchVP.id,
            gpsLat: branchVP.latitude,
            gpsLng: branchVP.longitude,
            note: "Chấm công sáng",
          },
        })
      );
      expect(res1.status).toBe(201);
      const record = await res1.json();
      expect(record.statusCode).toBe("X");
      expect(record.lateMinutes).toBe(0);
      expect(record.source).toBe("APP");
      expect(record.workDate).toBe("2026-05-15");
      expect(record.checkInTime).toBe("08:05");

      // Duplicate check-in on same day must be blocked
      const dupRes = await checkInPost(
        makeRequest("/api/attendance/check-in", {
          method: "POST",
          cookie: vpCookie,
          body: {
            actualBranchId: branchVP.id,
            gpsLat: branchVP.latitude,
            gpsLng: branchVP.longitude,
          },
        })
      );
      expect(dupRes.status).toBe(409);

      // Advance time to 17:10 GMT+7 and check out with valid GPS within branch radius
      vi.setSystemTime(new Date("2026-05-15T10:10:00.000Z"));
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
      const checkedOut = await outRes.json();
      expect(checkedOut.checkOutTime).toBe("17:10");
      expect(checkedOut.checkOutGpsLat).toBe(branchVP.latitude);

      // Second check-out must fail
      const outDup = await checkOutPost(
        makeRequest("/api/attendance/check-out", {
          method: "POST",
          cookie: vpCookie,
          body: {
            gpsLat: branchVP.latitude,
            gpsLng: branchVP.longitude,
          },
        })
      );
      expect(outDup.status).toBe(400);

      // Personal monthly history
      const meRes = await myAttendanceGet(
        makeRequest("/api/attendance/me?month=2026-05", { cookie: vpCookie })
      );
      expect(meRes.status).toBe(200);
      const history = await meRes.json();
      expect(history).toHaveLength(1);
      expect(history[0].checkOutTime).toBe("17:10");
    });

    it("marks statusCode T when checking in after startTime + graceLateMinutes", async () => {
      // 08:25 GMT+7 -> 25 min late (> 10 min grace)
      vi.setSystemTime(new Date("2026-05-15T01:25:00.000Z"));
      const vpCookie = await loginAs("vp1@nongthinh.vn", "123456");
      const branchVP = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-VP" } });

      const res = await checkInPost(
        makeRequest("/api/attendance/check-in", {
          method: "POST",
          cookie: vpCookie,
          body: {
            actualBranchId: branchVP.id,
            gpsLat: branchVP.latitude,
            gpsLng: branchVP.longitude,
          },
        })
      );
      expect(res.status).toBe(201);
      const data = await res.json();
      expect(data.statusCode).toBe("T");
      expect(data.lateMinutes).toBe(25);
    });

    it("rejects VP outside GPS radius, allows Driver outside radius only with photo", async () => {
      const vpCookie = await loginAs("vp1@nongthinh.vn", "123456");
      const branchVP = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-VP" } });

      // VP outside GPS radius -> 400
      const vpFar = await checkInPost(
        makeRequest("/api/attendance/check-in", {
          method: "POST",
          cookie: vpCookie,
          body: {
            actualBranchId: branchVP.id,
            gpsLat: 10.9,
            gpsLng: 106.9,
          },
        })
      );
      expect(vpFar.status).toBe(400);

      // Driver outside GPS radius WITHOUT photo -> 400
      const txCookie = await loginAs("tx1@nongthinh.vn", "123456");
      const branchX1 = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-X1" } });

      const txNoPhoto = await checkInPost(
        makeRequest("/api/attendance/check-in", {
          method: "POST",
          cookie: txCookie,
          body: {
            actualBranchId: branchX1.id,
            gpsLat: 10.7,
            gpsLng: 106.7,
          },
        })
      );
      expect(txNoPhoto.status).toBe(400);

      // Driver outside GPS radius WITH photo (FormData) -> 201
      const formData = new FormData();
      formData.append("actualBranchId", String(branchX1.id));
      formData.append("gpsLat", "10.7");
      formData.append("gpsLng", "106.7");
      formData.append("note", "Giao hàng tại cảng Cát Lái");
      formData.append(
        "photo",
        new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], "delivery.jpg", {
          type: "image/jpeg",
        })
      );

      const txWithPhoto = await checkInPost(
        makeRequest("/api/attendance/check-in", {
          method: "POST",
          cookie: txCookie,
          formData,
        })
      );
      expect(txWithPhoto.status).toBe(201);
      const txRecord = await txWithPhoto.json();
      expect(txRecord.photoUrl).toContain("/uploads/");
      expect(txRecord.source).toBe("APP");
    });
  });

  describe("Admin Daily List, Bulk Check-in, Single Upsert/Delete & Audit Logs", () => {
    it("bulk check-in fills shift times, skips APP records when overwrite=false, and creates Audit Logs", async () => {
      const vpCookie = await loginAs("vp1@nongthinh.vn", "123456");
      const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
      const branchVP = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-VP" } });

      // VP1 checks in via APP first
      const appCheckIn = await checkInPost(
        makeRequest("/api/attendance/check-in", {
          method: "POST",
          cookie: vpCookie,
          body: {
            actualBranchId: branchVP.id,
            gpsLat: branchVP.latitude,
            gpsLng: branchVP.longitude,
          },
        })
      );
      expect(appCheckIn.status).toBe(201);

      const vp1 = await prisma.user.findUniqueOrThrow({ where: { email: "vp1@nongthinh.vn" } });
      const workers = await prisma.user.findMany({ where: { canUseApp: false } });
      expect(workers).toHaveLength(5);

      // Admin bulk marks VP1 + 5 workers with overwrite: false
      const bulkRes = await bulkPost(
        makeRequest("/api/attendance/admin/bulk", {
          method: "POST",
          cookie: adminCookie,
          body: {
            userIds: [vp1.id, ...workers.map((w) => w.id)],
            workDate: "2026-05-15",
            statusCode: "X",
            note: "Chấm công xưởng hàng loạt",
            overwrite: false,
          },
        })
      );
      expect(bulkRes.status).toBe(200);
      const bulkData = await bulkRes.json();
      expect(bulkData.createdCount).toBe(5);
      expect(bulkData.skippedCount).toBe(1);

      // VP1 must still have source=APP and original checkInTime 08:05
      const vp1Record = await prisma.attendanceRecord.findUniqueOrThrow({
        where: { userId_workDate: { userId: vp1.id, workDate: "2026-05-15" } },
      });
      expect(vp1Record.source).toBe("APP");
      expect(vp1Record.checkInTime).toBe("08:05");

      // Workshop workers must have shift times 07:00 - 16:00 and source ADMIN_MANUAL
      const workerRecord = await prisma.attendanceRecord.findUniqueOrThrow({
        where: { userId_workDate: { userId: workers[0].id, workDate: "2026-05-15" } },
      });
      expect(workerRecord.source).toBe("ADMIN_MANUAL");
      expect(workerRecord.checkInTime).toBe("07:00");
      expect(workerRecord.checkOutTime).toBe("16:00");

      // Daily list KPIs check
      const dailyRes = await dailyGet(
        makeRequest("/api/attendance/daily?date=2026-05-15", { cookie: adminCookie })
      );
      expect(dailyRes.status).toBe(200);
      const daily = await dailyRes.json();
      expect(daily.kpi.total).toBe(11);
      expect(daily.kpi.appCount).toBe(1);
      expect(daily.kpi.adminCount).toBe(5);
      expect(daily.kpi.unmarkedCount).toBe(5);

      // Filter onlyNoApp + onlyUnmarked
      const filteredRes = await dailyGet(
        makeRequest("/api/attendance/daily?date=2026-05-15&onlyNoApp=true&onlyUnmarked=true", {
          cookie: adminCookie,
        })
      );
      expect(filteredRes.status).toBe(200);
      expect((await filteredRes.json()).items).toHaveLength(0);

      // Audit logs should include 5 BULK_CREATE entries
      const logsRes = await auditLogsGet(
        makeRequest("/api/attendance/audit-logs?month=2026-05&source=ADMIN_MANUAL", {
          cookie: adminCookie,
        })
      );
      expect(logsRes.status).toBe(200);
      const logs = await logsRes.json();
      expect(logs.filter((l: { action: string }) => l.action === "BULK_CREATE")).toHaveLength(5);
    });

    it("supports single upsert (with oldData/newData audit) and delete (with DELETE audit)", async () => {
      const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
      const worker = await prisma.user.findUniqueOrThrow({ where: { empCode: "CN-001" } });
      const branchX2 = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-X2" } });

      // Create via single PUT (cross-branch reinforcement)
      const createRes = await singlePut(
        makeRequest("/api/attendance/admin/single", {
          method: "PUT",
          cookie: adminCookie,
          body: {
            userId: worker.id,
            workDate: "2026-05-14",
            statusCode: "X",
            checkInTime: "07:00",
            checkOutTime: "18:00",
            otHours: 2,
            actualBranchId: branchX2.id,
            note: "Tăng cường Xưởng 2",
          },
        })
      );
      expect(createRes.status).toBe(200);
      const created = await createRes.json();
      expect(created.actualBranchId).toBe(branchX2.id);
      expect(created.otHours).toBe(2);

      // Update via single PUT
      const updateRes = await singlePut(
        makeRequest("/api/attendance/admin/single", {
          method: "PUT",
          cookie: adminCookie,
          body: {
            userId: worker.id,
            workDate: "2026-05-14",
            statusCode: "X/2",
            checkInTime: "07:00",
            checkOutTime: "11:30",
            otHours: 0,
            actualBranchId: branchX2.id,
            note: "Về sớm nửa buổi",
          },
        })
      );
      expect(updateRes.status).toBe(200);

      // Delete via single DELETE
      const delRes = await singleDelete(
        makeRequest(`/api/attendance/admin/single?userId=${worker.id}&workDate=2026-05-14`, {
          method: "DELETE",
          cookie: adminCookie,
        })
      );
      expect(delRes.status).toBe(200);

      const logs = await prisma.attendanceAuditLog.findMany({
        orderBy: { id: "asc" },
      });
      const actions = logs.map((l) => l.action);
      expect(actions).toContain("CREATE");
      expect(actions).toContain("UPDATE");
      expect(actions).toContain("DELETE");

      const updateLog = logs.find((l) => l.action === "UPDATE")!;
      expect(JSON.parse(updateLog.oldData!).statusCode).toBe("X");
      expect(JSON.parse(updateLog.newData!).statusCode).toBe("X/2");

      const deleteLog = logs.find((l) => l.action === "DELETE")!;
      expect(JSON.parse(deleteLog.oldData!).statusCode).toBe("X/2");
      expect(deleteLog.newData).toBeNull();
    });
  });
});
