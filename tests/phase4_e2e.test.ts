import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { loginAs, makeRequest, resetAndSeedDb } from "./helpers";
import { POST as checkInPost } from "@/app/api/attendance/check-in/route";
import { POST as checkOutPost } from "@/app/api/attendance/check-out/route";
import { GET as dailyGet } from "@/app/api/attendance/daily/route";
import { POST as bulkPost } from "@/app/api/attendance/admin/bulk/route";
import { GET as exportExcelGet } from "@/app/api/reports/export-excel/route";

describe("Phase 4: Full E2E Flow (Employee App -> Admin Daily -> Bulk 5 Workers -> Excel Export)", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-10T01:00:00.000Z")); // 2026-06-10 08:00 GMT+7
    await resetAndSeedDb();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("completes full business workflow across both portals and produces valid 2-sheet Excel", async () => {
    // 1. Employee checks in & checks out via App
    const vpCookie = await loginAs("vp1@nongthinh.vn", "123456");
    const branchVP = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-VP" } });

    const inRes = await checkInPost(
      makeRequest("/api/attendance/check-in", {
        method: "POST",
        cookie: vpCookie,
        body: {
          actualBranchId: branchVP.id,
          gpsLat: branchVP.latitude,
          gpsLng: branchVP.longitude,
          note: "Check-in sáng E2E",
        },
      })
    );
    expect(inRes.status).toBe(201);

    vi.setSystemTime(new Date("2026-06-10T10:05:00.000Z")); // 17:05 GMT+7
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

    // 2. Admin sees Employee's APP record immediately in Daily dashboard
    const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
    const dailyBefore = await (
      await dailyGet(makeRequest("/api/attendance/daily?date=2026-06-10", { cookie: adminCookie }))
    ).json();
    expect(dailyBefore.kpi.appCount).toBe(1);
    expect(dailyBefore.kpi.adminCount).toBe(0);

    // 3. Admin bulk marks all 5 workshop workers (canUseApp: false)
    const workers = await prisma.user.findMany({ where: { canUseApp: false } });
    expect(workers).toHaveLength(5);

    const bulkRes = await bulkPost(
      makeRequest("/api/attendance/admin/bulk", {
        method: "POST",
        cookie: adminCookie,
        body: {
          userIds: workers.map((w) => w.id),
          workDate: "2026-06-10",
          statusCode: "X",
          note: "Chấm công 5 công nhân xưởng",
          overwrite: false,
        },
      })
    );
    expect(bulkRes.status).toBe(200);
    expect((await bulkRes.json()).createdCount).toBe(5);

    const dailyAfter = await (
      await dailyGet(makeRequest("/api/attendance/daily?date=2026-06-10", { cookie: adminCookie }))
    ).json();
    expect(dailyAfter.kpi.appCount).toBe(1);
    expect(dailyAfter.kpi.adminCount).toBe(5);

    // 4. Admin downloads Excel (.xlsx) and verifies formulas & both sheets
    const excelRes = await exportExcelGet(
      makeRequest("/api/reports/export-excel?month=2026-06", { cookie: adminCookie })
    );
    expect(excelRes.status).toBe(200);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await excelRes.arrayBuffer());

    const paySheet = wb.getWorksheet("thanhtoanluong")!;
    const matrixSheet = wb.getWorksheet("Bang_Cham_Cong_Tong_Hop")!;
    const detailSheet = wb.getWorksheet("Nhat_Ky_Chi_Tiet")!;

    // June has 30 days -> 60 day cols F(6)..BM(65); BN(66) is Tổng ngày công
    const workFormula = matrixSheet.getCell("BN7").value as ExcelJS.CellFormulaValue;
    expect(workFormula.formula).toContain('COUNTIF(F7:BM7,"X")');
    expect((paySheet.getCell("U7").value as ExcelJS.CellFormulaValue).formula).toBe(
      "F7+H7+J7+SUM(K7:O7)-SUM(P7:T7)"
    );

    // Sheet 3 has header + 6 records (1 APP + 5 ADMIN_MANUAL)
    expect(detailSheet.rowCount).toBe(7);
  });
});
