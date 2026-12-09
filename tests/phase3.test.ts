import { beforeEach, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { loginAs, makeRequest, resetAndSeedDb } from "./helpers";
import {
  calculateEmployeeMonthlySummary,
  getDaysInMonth,
} from "@/lib/payroll-engine";
import { GET as monthlyReportGet } from "@/app/api/reports/monthly/route";
import { GET as exportExcelGet } from "@/app/api/reports/export-excel/route";
import { PUT as singlePut } from "@/app/api/attendance/admin/single/route";

describe("Phase 3: Payroll Engine, Monthly Report API & ExcelJS Export", () => {
  beforeEach(async () => {
    await resetAndSeedDb();
  });

  describe("Payroll Engine Pure Calculations", () => {
    it("computes days in month accurately including leap years", () => {
      expect(getDaysInMonth("2026-05")).toBe(31);
      expect(getDaysInMonth("2026-04")).toBe(30);
      expect(getDaysInMonth("2026-02")).toBe(28);
      expect(getDaysInMonth("2024-02")).toBe(29);
    });

    it("calculates X, T, X/2, P, KL, OT and estimatedSalary per SPEC formula", () => {
      const summary = calculateEmployeeMonthlySummary(
        {
          id: 1,
          empCode: "CN-001",
          fullName: "Nguyễn Văn Tèo",
          department: "Xưởng sản xuất",
          branchId: 2,
          branchName: "Xưởng 1 – Củ Chi",
          dailyWage: 400000,
          canUseApp: false,
        },
        [
          {
            workDate: "2026-05-01",
            statusCode: "X",
            otHours: 2,
            source: "ADMIN_MANUAL",
            actualBranchId: 2,
            actualBranchName: "Xưởng 1 – Củ Chi",
            checkInTime: "07:00",
            checkOutTime: "18:00",
            note: null,
          },
          {
            workDate: "2026-05-02",
            statusCode: "T",
            otHours: 0,
            source: "APP",
            actualBranchId: 2,
            actualBranchName: "Xưởng 1 – Củ Chi",
            checkInTime: "07:20",
            checkOutTime: "16:00",
            note: null,
          },
          {
            workDate: "2026-05-03",
            statusCode: "X/2",
            otHours: 0,
            source: "ADMIN_MANUAL",
            actualBranchId: 2,
            actualBranchName: "Xưởng 1 – Củ Chi",
            checkInTime: "07:00",
            checkOutTime: "11:30",
            note: null,
          },
          {
            workDate: "2026-05-04",
            statusCode: "P",
            otHours: 0,
            source: "ADMIN_MANUAL",
            actualBranchId: 2,
            actualBranchName: "Xưởng 1 – Củ Chi",
            checkInTime: null,
            checkOutTime: null,
            note: "Nghỉ phép",
          },
          {
            workDate: "2026-05-05",
            statusCode: "KL",
            otHours: 0,
            source: "ADMIN_MANUAL",
            actualBranchId: 2,
            actualBranchName: "Xưởng 1 – Củ Chi",
            checkInTime: null,
            checkOutTime: null,
            note: "Nghỉ việc riêng",
          },
        ],
        "2026-05"
      );

      // X (1.0) + T (1.0) + X/2 (0.5) = 2.5
      expect(summary.workDays).toBe(2.5);
      expect(summary.lateDays).toBe(1);
      expect(summary.paidLeaveDays).toBe(1);
      // KL (1.0) + X/2 (0.5) = 1.5 unpaid
      expect(summary.unpaidLeaveDays).toBe(1.5);
      expect(summary.payableDays).toBe(3.5);
      expect(summary.totalOtHours).toBe(2);
      // 3.5 * 400,000 + 2 * 60,000 (company OT rate) = 1,400,000 + 120,000 = 1,520,000
      expect(summary.basePay).toBe(1400000);
      expect(summary.otPay).toBe(120000);
      expect(summary.estimatedSalary).toBe(1520000);
      expect(summary.days["01"]?.statusCode).toBe("X");
      expect(summary.days["06"]).toBeNull();
    });
  });

  describe("Monthly Report API & ExcelJS 2-Sheet Workbook with Real Formulas", () => {
    it("returns monthly matrix JSON and exports valid 2-sheet .xlsx with COUNTIF & SUM formulas", async () => {
      const empCookie = await loginAs("vp1@nongthinh.vn", "123456");
      expect(
        (await monthlyReportGet(makeRequest("/api/reports/monthly?month=2026-05", { cookie: empCookie }))).status
      ).toBe(403);

      const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
      const worker = await prisma.user.findUniqueOrThrow({ where: { empCode: "CN-001" } });
      const branchX1 = await prisma.branch.findUniqueOrThrow({ where: { code: "BR-X1" } });

      // Seed 3 attendance records for CN-001 in 2026-05
      const entries = [
        { workDate: "2026-05-01", statusCode: "X", otHours: 2, checkInTime: "07:00", checkOutTime: "18:00" },
        { workDate: "2026-05-02", statusCode: "X/2", otHours: 0, checkInTime: "07:00", checkOutTime: "11:30" },
        { workDate: "2026-05-03", statusCode: "P", otHours: 0, checkInTime: null, checkOutTime: null },
      ];
      for (const e of entries) {
        const res = await singlePut(
          makeRequest("/api/attendance/admin/single", {
            method: "PUT",
            cookie: adminCookie,
            body: {
              userId: worker.id,
              actualBranchId: branchX1.id,
              ...e,
              note: "Test báo cáo",
            },
          })
        );
        expect(res.status).toBe(200);
      }

      // Check monthly JSON report
      const reportRes = await monthlyReportGet(
        makeRequest("/api/reports/monthly?month=2026-05", { cookie: adminCookie })
      );
      expect(reportRes.status).toBe(200);
      const report = await reportRes.json();
      expect(report.month).toBe("2026-05");
      expect(report.daysInMonth).toBe(31);
      const workerRow = report.rows.find((r: { empCode: string }) => r.empCode === "CN-001");
      expect(workerRow.workDays).toBe(1.5);
      expect(workerRow.paidLeaveDays).toBe(1);
      expect(workerRow.payableDays).toBe(2.5);
      expect(workerRow.totalOtHours).toBe(2);

      // Export Excel & inspect using ExcelJS
      const excelRes = await exportExcelGet(
        makeRequest("/api/reports/export-excel?month=2026-05", { cookie: adminCookie })
      );
      expect(excelRes.status).toBe(200);
      expect(excelRes.headers.get("content-type")).toContain(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );

      const arrayBuffer = await excelRes.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuffer);

      expect(workbook.worksheets.map((ws) => ws.name)).toEqual([
        "thanhtoanluong",
        "Bang_Cham_Cong_Tong_Hop",
        "Nhat_Ky_Chi_Tiet",
      ]);

      const paySheet = workbook.getWorksheet("thanhtoanluong")!;
      // Row 7 is first employee row on thanhtoanluong
      const basePayFormula = paySheet.getCell("F7").value as ExcelJS.CellFormulaValue;
      const otPayFormula = paySheet.getCell("J7").value as ExcelJS.CellFormulaValue;
      const netSalaryFormula = paySheet.getCell("U7").value as ExcelJS.CellFormulaValue;
      expect(basePayFormula.formula).toBe("ROUND(E7*D7,0)");
      expect(otPayFormula.formula).toBe("ROUND(I7*60000,0)");
      expect(netSalaryFormula.formula).toBe("F7+H7+J7+SUM(K7:O7)-SUM(P7:T7)");

      const matrixSheet = workbook.getWorksheet("Bang_Cham_Cong_Tong_Hop")!;
      // 31-day month * 2 cols/day = 62 day cols (F=6 .. BO=67), so BP=68 is Tổng ngày công
      const workDaysCell = matrixSheet.getCell("BP7").value as ExcelJS.CellFormulaValue;
      const otHoursCell = matrixSheet.getCell("BT7").value as ExcelJS.CellFormulaValue;
      expect(workDaysCell.formula).toContain('COUNTIF(F7:BO7,"X")');
      expect(workDaysCell.formula).toContain('COUNTIF(F7:BO7,"X6")');
      expect(otHoursCell.formula).toBe("SUM(F7:BO7)");

      // Last row must be TỔNG CỘNG with SUM formulas
      const totalRowIndex = 7 + report.rows.length;
      expect(paySheet.getCell(`A${totalRowIndex}`).value).toBe("TỔNG CỘNG");
      const totalNetCell = paySheet.getCell(`U${totalRowIndex}`).value as ExcelJS.CellFormulaValue;
      expect(totalNetCell.formula).toMatch(/^SUM\(U7:U\d+\)$/);

      // Sheet 3 must contain the 3 detail records + 1 header row = 4 rows
      const detailSheet = workbook.getWorksheet("Nhat_Ky_Chi_Tiet")!;
      expect(detailSheet.rowCount).toBe(4);
      expect(detailSheet.getCell("C2").value).toBe("CN-001");
      expect(detailSheet.getCell("K2").value).toBe("ADMIN_MANUAL");
    });
  });
});
