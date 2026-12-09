import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { loginAs, makeRequest, resetAndSeedDb } from "./helpers";
import {
  PUT as singlePut,
  DELETE as singleDelete,
} from "@/app/api/attendance/admin/single/route";
import { POST as bulkPost } from "@/app/api/attendance/admin/bulk/route";
import { GET as auditLogsGet } from "@/app/api/attendance/audit-logs/route";
import { POST as restorePost } from "@/app/api/attendance/audit-logs/[id]/restore/route";

function makeCustomReq(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    cookie?: string;
    headers?: Record<string, string>;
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

describe("Phase 10: Future Date Guard, Multi-Admin Audit (Operator/Reason/IP/Device) & Restore", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // 2026-05-15 09:00:00 GMT+7
    vi.setSystemTime(new Date("2026-05-15T02:00:00.000Z"));
    await resetAndSeedDb();

    // Seed a second Admin account (Admin 2)
    const branchVP = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-VP" } });
    const shiftVP = await prisma.workShift.findFirstOrThrow();
    const passwordHash = await bcrypt.hash("123456", 10);
    await prisma.user.create({
      data: {
        empCode: "AD-002",
        fullName: "Trần Thị Phó Quản Trị",
        email: "admin2@nongthinh.vn",
        passwordHash,
        role: "ADMIN",
        department: "Ban Quản trị",
        defaultBranchId: branchVP.id,
        defaultShiftId: shiftVP.id,
        canUseApp: true,
        dailyWage: 550000,
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("blocks work attendance (X, X/2, T) on future dates while allowing past backdating and future leave (P, KL)", async () => {
    const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
    const worker = await prisma.user.findUniqueOrThrow({ where: { empCode: "CN-001" } });
    const branchX1 = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-X1" } });

    // Future work status X -> 400
    const futureSingleX = await singlePut(
      makeRequest("/api/attendance/admin/single", {
        method: "PUT",
        cookie: adminCookie,
        body: {
          userId: worker.id,
          workDate: "2026-05-16",
          statusCode: "X",
          checkInTime: "07:00",
          checkOutTime: "16:00",
          actualBranchId: branchX1.id,
        },
      })
    );
    expect(futureSingleX.status).toBe(400);

    // Future bulk work status X -> 400
    const futureBulkX = await bulkPost(
      makeRequest("/api/attendance/admin/bulk", {
        method: "POST",
        cookie: adminCookie,
        body: {
          userIds: [worker.id],
          workDate: "2026-05-20",
          statusCode: "X",
        },
      })
    );
    expect(futureBulkX.status).toBe(400);

    // Future planned leave P -> 200
    const futureSingleP = await singlePut(
      makeRequest("/api/attendance/admin/single", {
        method: "PUT",
        cookie: adminCookie,
        body: {
          userId: worker.id,
          workDate: "2026-05-18",
          statusCode: "P",
          actualBranchId: branchX1.id,
          note: "Đơn xin nghỉ phép trước",
        },
      })
    );
    expect(futureSingleP.status).toBe(200);

    // Past backdating X -> 200
    const pastSingleX = await singlePut(
      makeRequest("/api/attendance/admin/single", {
        method: "PUT",
        cookie: adminCookie,
        body: {
          userId: worker.id,
          workDate: "2026-05-10",
          statusCode: "X",
          checkInTime: "07:00",
          checkOutTime: "16:00",
          actualBranchId: branchX1.id,
          note: "Chấm bù ngày 10/05",
        },
      })
    );
    expect(pastSingleX.status).toBe(200);
  });

  it("enforces reason, optimistic lock, IP/device/operatorName audit logging across 2 admins, and supports Restore", async () => {
    const admin1Cookie = await loginAs("admin@nongthinh.vn", "123456");
    const admin2Cookie = await loginAs("admin2@nongthinh.vn", "123456");
    const worker = await prisma.user.findUniqueOrThrow({ where: { empCode: "CN-001" } });
    const branchX1 = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-X1" } });

    // 1. Admin 1 marks CN-001 as X on 2026-05-15
    const createRes = await singlePut(
      makeCustomReq("/api/attendance/admin/single", {
        method: "PUT",
        cookie: admin1Cookie,
        headers: {
          "x-forwarded-for": "192.168.1.10",
          "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0",
        },
        body: {
          userId: worker.id,
          workDate: "2026-05-15",
          statusCode: "X",
          checkInTime: "07:00",
          checkOutTime: "16:00",
          actualBranchId: branchX1.id,
          note: "Admin 1 chấm đủ công",
        },
      })
    );
    expect(createRes.status).toBe(200);
    const createdRec = await createRes.json();

    // 2. Admin 2 tries to overwrite Admin 1's record WITHOUT editReason -> 400
    const noReasonRes = await singlePut(
      makeCustomReq("/api/attendance/admin/single", {
        method: "PUT",
        cookie: admin2Cookie,
        body: {
          userId: worker.id,
          workDate: "2026-05-15",
          statusCode: "X/2",
          checkInTime: "07:00",
          checkOutTime: "11:30",
          actualBranchId: branchX1.id,
          expectedUpdatedAt: createdRec.updatedAt,
        },
      })
    );
    expect(noReasonRes.status).toBe(400);

    // 3. Admin 2 tries to overwrite with stale expectedUpdatedAt -> 409 Conflict
    const staleRes = await singlePut(
      makeCustomReq("/api/attendance/admin/single", {
        method: "PUT",
        cookie: admin2Cookie,
        body: {
          userId: worker.id,
          workDate: "2026-05-15",
          statusCode: "X/2",
          checkInTime: "07:00",
          checkOutTime: "11:30",
          actualBranchId: branchX1.id,
          editReason: "Sửa ca chiều",
          expectedUpdatedAt: "2020-01-01T00:00:00.000Z",
        },
      })
    );
    expect(staleRes.status).toBe(409);

    // 4. Admin 2 overwrites WITH operatorName, editReason, valid expectedUpdatedAt, and IP/UA
    const updateRes = await singlePut(
      makeCustomReq("/api/attendance/admin/single", {
        method: "PUT",
        cookie: admin2Cookie,
        headers: {
          "x-forwarded-for": "192.168.1.88, 10.0.0.1",
          "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/130.0.0.0",
        },
        body: {
          userId: worker.id,
          workDate: "2026-05-15",
          statusCode: "X/2",
          checkInTime: "07:00",
          checkOutTime: "11:30",
          actualBranchId: branchX1.id,
          note: "Về sớm buổi chiều",
          operatorName: "Trần Thị Phó Quản Trị (Ca chiều)",
          editReason: "Quản đốc báo CN-001 xin về sớm 11h30",
          expectedUpdatedAt: createdRec.updatedAt,
        },
      })
    );
    expect(updateRes.status).toBe(200);

    // 5. Admin 1 tries to delete Admin 2's updated record without reason -> 400
    const delNoReason = await singleDelete(
      makeCustomReq(`/api/attendance/admin/single?userId=${worker.id}&workDate=2026-05-15`, {
        method: "DELETE",
        cookie: admin1Cookie,
      })
    );
    expect(delNoReason.status).toBe(400);

    // 6. Inspect Audit Logs: verify operatorName, reason, ipAddress, userAgent
    const logsRes = await auditLogsGet(
      makeRequest("/api/attendance/audit-logs?month=2026-05", { cookie: admin1Cookie })
    );
    expect(logsRes.status).toBe(200);
    const logs = await logsRes.json();
    const updateLog = logs.find((l: { action: string }) => l.action === "UPDATE");
    expect(updateLog).toBeDefined();
    expect(updateLog.operatorName).toBe("Trần Thị Phó Quản Trị (Ca chiều)");
    expect(updateLog.reason).toBe("Quản đốc báo CN-001 xin về sớm 11h30");
    expect(updateLog.ipAddress).toBe("192.168.1.88");
    expect(updateLog.userAgent).toBe("Edge · Windows");

    // 7. Admin 1 discovers Admin 2 edited by mistake and RESTORES from updateLog
    const restoreRes = await restorePost(
      makeCustomReq(`/api/attendance/audit-logs/${updateLog.id}/restore`, {
        method: "POST",
        cookie: admin1Cookie,
        headers: {
          "x-real-ip": "192.168.1.10",
          "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Safari/605.1.15",
        },
        body: {
          operatorName: "Nguyễn Minh Quản Trị",
          reason: "Admin 2 nhầm người, CN-001 vẫn làm đủ cả ngày",
        },
      }),
      { params: Promise.resolve({ id: String(updateLog.id) }) }
    );
    expect(restoreRes.status).toBe(200);
    const restoredRec = await restoreRes.json();
    expect(restoredRec.statusCode).toBe("X");
    expect(restoredRec.checkOutTime).toBe("16:00");

    // Verify RESTORE audit log saved properly
    const logsAfterRestore = await (
      await auditLogsGet(
        makeRequest("/api/attendance/audit-logs?month=2026-05", { cookie: admin1Cookie })
      )
    ).json();
    const restoreLog = logsAfterRestore.find((l: { action: string }) => l.action === "RESTORE");
    expect(restoreLog).toBeDefined();
    expect(restoreLog.ipAddress).toBe("192.168.1.10");
    expect(restoreLog.userAgent).toBe("Safari · macOS");
    expect(restoreLog.reason).toContain("Admin 2 nhầm người");
  });
});
