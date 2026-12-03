import { beforeEach, describe, expect, it } from "vitest";
import { loginAs, makeRequest, resetAndSeedDb } from "./helpers";
import {
  calculateEmployeeMonthlySummary,
  calculateNetWorkedHours,
} from "@/lib/payroll-engine";
import { GET as dailyGet } from "@/app/api/attendance/daily/route";
import { GET as monthlyGet } from "@/app/api/reports/monthly/route";
import { GET as usersGet } from "@/app/api/users/route";

const SAMPLE_EMP = {
  id: 1,
  empCode: "NV-001",
  fullName: "Trần Thị Lan Anh",
  department: "Văn phòng & XNK",
  branchId: 1,
  branchName: "VP Thủ Đức",
  dailyWage: 400000,
  canUseApp: true,
};

describe("Phase 9: Payroll Minimum Hours Enforcement & Search Filters", () => {
  describe("payroll-engine.ts minimum worked hours rules", () => {
    it("calculates net worked hours deducting lunch break only when gross > 5.5h", () => {
      expect(calculateNetWorkedHours("08:00", "17:00")).toBe(8);
      expect(calculateNetWorkedHours("08:00", "12:00")).toBe(4);
      expect(calculateNetWorkedHours("08:00", "10:30")).toBe(2.5);
      expect(calculateNetWorkedHours("08:00", null)).toBeNull();
    });

    it("enforces minimum hours: >=7h full day, 3.5h..<7h half day, <3.5h zero, APP missing checkout zero", () => {
      const summary = calculateEmployeeMonthlySummary(
        SAMPLE_EMP,
        [
          // Day 01: 08:00-17:00 = 8h net -> 1.0 day
          {
            workDate: "2026-06-01",
            statusCode: "X",
            otHours: 0,
            source: "APP",
            actualBranchId: 1,
            actualBranchName: "VP Thủ Đức",
            checkInTime: "08:00",
            checkOutTime: "17:00",
            note: null,
          },
          // Day 02: marked X but worked only 08:00-12:00 (4h net, <7h, >=3.5h) -> capped at 0.5 day
          {
            workDate: "2026-06-02",
            statusCode: "X",
            otHours: 0,
            source: "APP",
            actualBranchId: 1,
            actualBranchName: "VP Thủ Đức",
            checkInTime: "08:00",
            checkOutTime: "12:00",
            note: "Về sớm",
          },
          // Day 03: marked X but worked only 08:00-10:30 (2.5h net, <3.5h) -> 0 day
          {
            workDate: "2026-06-03",
            statusCode: "X",
            otHours: 0,
            source: "APP",
            actualBranchId: 1,
            actualBranchName: "VP Thủ Đức",
            checkInTime: "08:00",
            checkOutTime: "10:30",
            note: null,
          },
          // Day 04: marked X/2 but worked only 2h (<3.5h) -> 0 day
          {
            workDate: "2026-06-04",
            statusCode: "X/2",
            otHours: 0,
            source: "ADMIN_MANUAL",
            actualBranchId: 1,
            actualBranchName: "VP Thủ Đức",
            checkInTime: "08:00",
            checkOutTime: "10:00",
            note: null,
          },
          // Day 05: APP check-in without check-out -> 0 day
          {
            workDate: "2026-06-05",
            statusCode: "X",
            otHours: 0,
            source: "APP",
            actualBranchId: 1,
            actualBranchName: "VP Thủ Đức",
            checkInTime: "08:00",
            checkOutTime: null,
            note: "Quên check-out",
          },
          // Day 06: Paid leave P (no times needed) -> 1.0 paidLeaveDay
          {
            workDate: "2026-06-06",
            statusCode: "P",
            otHours: 0,
            source: "ADMIN_MANUAL",
            actualBranchId: 1,
            actualBranchName: "VP Thủ Đức",
            checkInTime: null,
            checkOutTime: null,
            note: "Nghỉ phép",
          },
        ],
        "2026-06"
      );

      // Only Day 01 (1.0) + Day 02 (0.5) = 1.5 workDays
      expect(summary.workDays).toBe(1.5);
      expect(summary.paidLeaveDays).toBe(1);
      expect(summary.payableDays).toBe(2.5);
      expect(summary.insufficientHoursDays).toBe(4);
      expect(summary.days["02"]?.effectiveWorkDays).toBe(0.5);
      expect(summary.days["03"]?.effectiveWorkDays).toBe(0);
      expect(summary.days["05"]?.effectiveWorkDays).toBe(0);
    });
  });

  describe("API Search filtering across daily, monthly & users endpoints", () => {
    beforeEach(async () => {
      await resetAndSeedDb();
    });

    it("filters /api/attendance/daily, /api/reports/monthly and /api/users by search keyword", async () => {
      const adminCookie = await loginAs("admin@nongthinh.vn", "123456");

      const dailyByName = await (
        await dailyGet(
          makeRequest("/api/attendance/daily?date=2026-06-01&search=Lan%20Anh", {
            cookie: adminCookie,
          })
        )
      ).json();
      expect(dailyByName.items).toHaveLength(1);
      expect(dailyByName.items[0].user.empCode).toBe("NV-001");

      const dailyByCode = await (
        await dailyGet(
          makeRequest("/api/attendance/daily?date=2026-06-01&search=CN-003", {
            cookie: adminCookie,
          })
        )
      ).json();
      expect(dailyByCode.items).toHaveLength(1);
      expect(dailyByCode.items[0].user.empCode).toBe("CN-003");

      const monthlySearch = await (
        await monthlyGet(
          makeRequest("/api/reports/monthly?month=2026-06&search=H%C3%B9ng", {
            cookie: adminCookie,
          })
        )
      ).json();
      expect(monthlySearch.rows).toHaveLength(1);
      expect(monthlySearch.rows[0].empCode).toBe("TX-001");

      const usersSearch = await (
        await usersGet(
          makeRequest("/api/users?search=0903000001", { cookie: adminCookie })
        )
      ).json();
      expect(usersSearch).toHaveLength(1);
      expect(usersSearch[0].empCode).toBe("TX-001");
    });
  });
});
