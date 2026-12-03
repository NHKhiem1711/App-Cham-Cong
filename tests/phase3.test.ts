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
      expect(summary.unpaidLeaveDays).toBe(1);
      expect(summary.payableDays).toBe(3.5);
      expect(summary.totalOtHours).toBe(2);
      // 3.5 * 400000 + 2 * (400000 / 8) * 1.5 = 1,400,000 + 150,000 = 1,550,000
      expect(summary.estimatedSalary).toBe(1550000);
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
        "Bang_Cham_Cong_Tong_Hop",
        "Nhat_Ky_Chi_Tiet",
      ]);

      const sheet1 = workbook.getWorksheet("Bang_Cham_Cong_Tong_Hop")!;
      // Row 5 is first employee row; for 31-day month: E..AI are days 01..31, AJ=workDays, AK=P, AL=KL, AM=T, AN=payableDays
      const workDaysCell = sheet1.getCell("AJ5").value as ExcelJS.CellFormulaValue;
      const paidLeaveCell = sheet1.getCell("AK5").value as ExcelJS.CellFormulaValue;
      const unpaidLeaveCell = sheet1.getCell("AL5").value as ExcelJS.CellFormulaValue;
      const payableCell = sheet1.getCell("AN5").value as ExcelJS.CellFormulaValue;

      expect(workDaysCell.formula).toMatch(/^COUNTIF\(E5:AI5,"X"\)/);
      expect(paidLeaveCell.formula).toBe('COUNTIF(E5:AI5,"P")');
      expect(unpaidLeaveCell.formula).toBe('COUNTIF(E5:AI5,"KL")');
      expect(payableCell.formula).toBe("AJ5+AK5");

      // Last row must be TỔNG CỘNG with SUM formulas
      const totalRowIndex = 5 + report.rows.length;
      expect(sheet1.getCell(`A${totalRowIndex}`).value).toBe("TỔNG CỘNG");
      const totalWorkDaysCell = sheet1.getCell(`AJ${totalRowIndex}`).value as ExcelJS.CellFormulaValue;
      expect(totalWorkDaysCell.formula).toMatch(/^SUM\(AJ5:AJ\d+\)$/);

      // Sheet 2 must contain the 3 detail records + 1 header row = 4 rows
      const sheet2 = workbook.getWorksheet("Nhat_Ky_Chi_Tiet")!;
      expect(sheet2.rowCount).toBe(4);
      expect(sheet2.getCell("C2").value).toBe("CN-001");
      expect(sheet2.getCell("K2").value).toBe("ADMIN_MANUAL");
    });
  });
});
