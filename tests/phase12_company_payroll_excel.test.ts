import { beforeEach, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { loginAs, makeRequest, resetAndSeedDb } from "./helpers";
import { calculateEmployeeMonthlySummary, type PayrollRecordInput } from "@/lib/payroll-engine";
import { PUT as adjustmentPut } from "@/app/api/reports/payroll-adjustments/route";
import { PUT as singlePut } from "@/app/api/attendance/admin/single/route";
import { GET as monthlyGet } from "@/app/api/reports/monthly/route";
import { GET as exportExcelGet } from "@/app/api/reports/export-excel/route";

function makeDay(workDate: string, statusCode: string, otHours = 0): PayrollRecordInput {
  return {
    workDate,
    statusCode,
    otHours,
    source: "ADMIN_MANUAL",
    actualBranchId: 2,
    actualBranchName: "Xưởng 1",
    checkInTime: statusCode === "KL" || statusCode === "P" ? null : "07:00",
    checkOutTime: statusCode === "KL" || statusCode === "P" ? null : "17:00",
    note: null,
  };
}

describe("Phase 12: Company Excel Payroll Rules (BCC VÀ LƯƠNG THÁNG 11.xlsx parity)", () => {
  beforeEach(async () => {
    await resetAndSeedDb();
  });

  it("matches exact net salary of Row 11 (THỔ TUYỀN = 5,992,500₫) from BCC VÀ LƯƠNG THÁNG 11.xlsx", () => {
    // Nov 2026 Mondays: 02, 09, 16, 23, 30
    // 4 Mondays worked (X6 -> +200k), 1 Monday absent (NL6 -> -100k)
    // Total 21.5 work days (21 full + 1 half = 21.5), 14.5h OT (*60k = 870k)
    // Non-Monday unpaid: 1 NL + 0.5 (X/2) = 1.5 <= 2 -> excessAbsencePenalty = 0
    const records: PayrollRecordInput[] = [
      // 4 Mondays worked (02, 09, 16, 23) + 1 Monday absent (30)
      makeDay("2026-11-02", "X", 2),
      makeDay("2026-11-09", "X", 2),
      makeDay("2026-11-16", "X", 2),
      makeDay("2026-11-23", "X", 2),
      makeDay("2026-11-30", "KL", 0),
      // 17 non-Monday full days + 1 half day + 1 non-Monday KL
      makeDay("2026-11-03", "X", 2),
      makeDay("2026-11-04", "X", 2),
      makeDay("2026-11-05", "X", 2.5),
      makeDay("2026-11-06", "X"),
      makeDay("2026-11-07", "X"),
      makeDay("2026-11-10", "X"),
      makeDay("2026-11-11", "X"),
      makeDay("2026-11-12", "X"),
      makeDay("2026-11-13", "X"),
      makeDay("2026-11-14", "X"),
      makeDay("2026-11-17", "X"),
      makeDay("2026-11-18", "X"),
      makeDay("2026-11-19", "X"),
      makeDay("2026-11-20", "X"),
      makeDay("2026-11-21", "X"),
      makeDay("2026-11-24", "X"),
      makeDay("2026-11-25", "X"),
      makeDay("2026-11-26", "X/2"),
      makeDay("2026-11-27", "KL"),
    ];

    const summary = calculateEmployeeMonthlySummary(
      {
        id: 1,
        empCode: "CN-001",
        fullName: "THỔ TUYỀN",
        department: "Xưởng sản xuất",
        branchId: 2,
        branchName: "Xưởng 1",
        dailyWage: 400000,
        insuranceSalary: 5500000,
        canUseApp: false,
      },
      records,
      "2026-11",
      {
        responsibilityAllowance: 1000000,
        phoneAllowance: 0,
        truckOtAllowance: 0,
        passTripCount: 0,
        salaryAdvance: 2000000,
        previousDebt: 14000000,
        debtDeduction: 2000000,
      }
    );

    expect(summary.payableDays).toBe(21.5);
    expect(summary.basePay).toBe(8600000);
    expect(summary.totalOtHours).toBe(14.5);
    expect(summary.otPay).toBe(870000);
    expect(summary.mondayWorkDays).toBe(4);
    expect(summary.mondayBonus).toBe(200000);
    expect(summary.mondayAbsenceDays).toBe(1);
    expect(summary.mondayAbsencePenalty).toBe(100000);
    expect(summary.excessAbsencePenalty).toBe(0);
    expect(summary.insuranceDeduction).toBe(577500);
    expect(summary.remainingDebt).toBe(12000000);
    expect(summary.netSalary).toBe(5992500);
    expect(summary.days["02"]?.excelSymbol).toBe("X6");
    expect(summary.days["30"]?.excelSymbol).toBe("NL6");
  });

  it("calculates excess absence penalty (>2 non-Monday unpaid days * 60k), holiday X2 (L2), pass trips (15k), and exports valid 3-sheet Excel", async () => {
    const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
    const worker = await prisma.user.findUniqueOrThrow({ where: { empCode: "CN-001" } });
    const branchX1 = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-X1" } });

    await prisma.user.update({
      where: { id: worker.id },
      data: { dailyWage: 400000, insuranceSalary: 5800000 },
    });

    // Save attendance in 2026-11 (past month relative to 2026-12):
    // 2026-11-02 (Mon): X + 2h OT -> +50k Mon bonus, +120k OT
    // 2026-11-03 (Tue): L2 (Holiday X2) -> +800k holidayPay
    // 2026-11-04, 05, 06 (3 non-Monday KL): 3 - 2 = 1 excess day -> -60k penalty
    const days = [
      { workDate: "2026-11-02", statusCode: "X", checkInTime: "07:00", checkOutTime: "17:00", otHours: 2 },
      { workDate: "2026-11-03", statusCode: "L2", checkInTime: "07:00", checkOutTime: "17:00", otHours: 0 },
      { workDate: "2026-11-04", statusCode: "KL", checkInTime: null, checkOutTime: null, otHours: 0 },
      { workDate: "2026-11-05", statusCode: "KL", checkInTime: null, checkOutTime: null, otHours: 0 },
      { workDate: "2026-11-06", statusCode: "KL", checkInTime: null, checkOutTime: null, otHours: 0 },
    ];
    for (const d of days) {
      const r = await singlePut(
        makeRequest("/api/attendance/admin/single", {
          method: "PUT",
          cookie: adminCookie,
          body: { userId: worker.id, actualBranchId: branchX1.id, ...d },
        })
      );
      expect(r.status).toBe(200);
    }

    // Save monthly adjustments (passTripCount=4 -> +60k, salaryAdvance=500k)
    const adjRes = await adjustmentPut(
      makeRequest("/api/reports/payroll-adjustments", {
        method: "PUT",
        cookie: adminCookie,
        body: {
          userId: worker.id,
          month: "2026-11",
          responsibilityAllowance: 200000,
          passTripCount: 4,
          salaryAdvance: 500000,
        },
      })
    );
    expect(adjRes.status).toBe(200);

    const monthlyRes = await monthlyGet(
      makeRequest("/api/reports/monthly?month=2026-11", { cookie: adminCookie })
    );
    expect(monthlyRes.status).toBe(200);
    const monthly = await monthlyRes.json();
    const row = monthly.rows.find((r: { empCode: string }) => r.empCode === "CN-001");
    expect(row.basePay).toBe(400000);
    expect(row.holidayPay).toBe(800000);
    expect(row.otPay).toBe(120000);
    expect(row.mondayBonus).toBe(50000);
    expect(row.passTripAllowance).toBe(60000);
    expect(row.excessAbsenceDays).toBe(1);
    expect(row.excessAbsencePenalty).toBe(60000);
    expect(row.insuranceDeduction).toBe(609000);
    // Net = 400k + 800k + 120k + (200k + 50k + 60k) - (500k + 60k + 609k) = 1,630,000 - 1,169,000 = 461,000
    expect(row.netSalary).toBe(461000);

    // Export Excel and verify thanhtoanluong sheet
    const excelRes = await exportExcelGet(
      makeRequest("/api/reports/export-excel?month=2026-11", { cookie: adminCookie })
    );
    expect(excelRes.status).toBe(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await excelRes.arrayBuffer());
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "thanhtoanluong",
      "Bang_Cham_Cong_Tong_Hop",
      "Nhat_Ky_Chi_Tiet",
    ]);
  });
});
