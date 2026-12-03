export interface PayrollEmployeeInput {
  id: number;
  empCode: string;
  fullName: string;
  department: string;
  branchId: number;
  branchName: string;
  dailyWage: number;
  canUseApp: boolean;
  avatarUrl?: string | null;
  shiftName?: string;
  shiftStartTime?: string;
  shiftEndTime?: string;
  graceLateMinutes?: number;
}

export interface PayrollRecordInput {
  workDate: string; // YYYY-MM-DD
  statusCode: string; // "X" | "X/2" | "P" | "KL" | "T"
  otHours: number;
  lateMinutes?: number;
  source: string; // "APP" | "ADMIN_MANUAL"
  actualBranchId: number;
  actualBranchName: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  note: string | null;
}

export interface DayCellData {
  statusCode: string;
  otHours: number;
  lateMinutes: number;
  source: string;
  actualBranchId: number;
  actualBranchName: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  note: string | null;
  workedHours: number | null;
  effectiveWorkDays: number;
  insufficientHours: boolean;
}

export interface EmployeeMonthlyRow {
  userId: number;
  empCode: string;
  fullName: string;
  department: string;
  branchId: number;
  branchName: string;
  dailyWage: number;
  canUseApp: boolean;
  avatarUrl: string | null;
  shiftName: string;
  shiftStartTime: string;
  shiftEndTime: string;
  graceLateMinutes: number;
  days: Record<string, DayCellData | null>;
  workDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  lateDays: number;
  insufficientHoursDays: number;
  totalOtHours: number;
  payableDays: number;
  estimatedSalary: number;
}

export interface MonthlyReportTotals {
  workDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  lateDays: number;
  insufficientHoursDays: number;
  totalOtHours: number;
  payableDays: number;
  estimatedSalary: number;
}

export interface MonthlyReportResult {
  month: string;
  daysInMonth: number;
  rows: EmployeeMonthlyRow[];
  totals: MonthlyReportTotals;
}

/**
 * Business rule constants — centralized here so future payroll adjustments
 * never require modifying API Route Handlers or the database schema.
 */
export const PAYROLL_RULES = {
  STANDARD_HOURS_PER_DAY: 8,
  DEFAULT_BREAK_MINUTES: 60,
  BREAK_THRESHOLD_HOURS: 5.5,
  MIN_HOURS_FOR_FULL_DAY: 7.0,
  MIN_HOURS_FOR_HALF_DAY: 3.5,
  OT_MULTIPLIER: 1.5,
  STATUS_WORK_DAY_WEIGHT: {
    X: 1.0,
    T: 1.0,
    "X/2": 0.5,
    P: 0,
    KL: 0,
  } as Record<string, number>,
};

export function getDaysInMonth(month: string): number {
  const [yearStr, monthStr] = month.split("-");
  const year = Number(yearStr);
  const monthNum = Number(monthStr);
  if (!Number.isInteger(year) || !Number.isInteger(monthNum) || monthNum < 1 || monthNum > 12) {
    throw new Error(`Invalid month format: ${month}`);
  }
  return new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
}

export function roundToTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseTimeToMinutes(timeHHMM: string | null | undefined): number | null {
  if (!timeHHMM || !/^\d{2}:\d{2}$/.test(timeHHMM)) return null;
  const [h, m] = timeHHMM.split(":").map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Computes net worked hours between checkInTime and checkOutTime.
 * Deducts lunch break (default 60m) only when gross duration exceeds 5.5 hours.
 */
export function calculateNetWorkedHours(
  checkInTime: string | null | undefined,
  checkOutTime: string | null | undefined,
  breakMinutes: number = PAYROLL_RULES.DEFAULT_BREAK_MINUTES
): number | null {
  const inMin = parseTimeToMinutes(checkInTime);
  const outMin = parseTimeToMinutes(checkOutTime);
  if (inMin === null || outMin === null) return null;

  const grossMinutes = outMin - inMin;
  if (grossMinutes <= 0) return 0;

  const grossHours = grossMinutes / 60;
  const netMinutes =
    grossHours > PAYROLL_RULES.BREAK_THRESHOLD_HOURS
      ? Math.max(0, grossMinutes - breakMinutes)
      : grossMinutes;

  return roundToTwo(netMinutes / 60);
}

/**
 * Enforces minimum worked hours on work statuses (X, T, X/2):
 * - Both checkIn & checkOut present:
 *   - < 3.5h net -> 0 work day (insufficientHours = true)
 *   - 3.5h .. < 7.0h net -> capped at 0.5 work day (insufficientHours = true if baseWeight > 0.5)
 *   - >= 7.0h net -> full baseWeight
 * - APP check-in without check-out -> 0 work day (insufficientHours = true)
 * - Paid/unpaid leave (P, KL) -> 0 work day (leave handled separately)
 */
export function resolveEffectiveWorkDayWeight(rec: PayrollRecordInput): {
  workedHours: number | null;
  effectiveWorkDays: number;
  insufficientHours: boolean;
} {
  const baseWeight = PAYROLL_RULES.STATUS_WORK_DAY_WEIGHT[rec.statusCode] ?? 0;
  const workedHours = calculateNetWorkedHours(rec.checkInTime, rec.checkOutTime);

  if (baseWeight === 0) {
    return { workedHours, effectiveWorkDays: 0, insufficientHours: false };
  }

  if (workedHours !== null) {
    if (workedHours < PAYROLL_RULES.MIN_HOURS_FOR_HALF_DAY) {
      return { workedHours, effectiveWorkDays: 0, insufficientHours: true };
    }
    if (workedHours < PAYROLL_RULES.MIN_HOURS_FOR_FULL_DAY) {
      const capped = Math.min(baseWeight, 0.5);
      return {
        workedHours,
        effectiveWorkDays: capped,
        insufficientHours: capped < baseWeight,
      };
    }
    return { workedHours, effectiveWorkDays: baseWeight, insufficientHours: false };
  }

  // APP record missing check-out cannot be credited until completed or adjusted by Admin
  if (rec.source === "APP" && !rec.checkOutTime) {
    return { workedHours: 0, effectiveWorkDays: 0, insufficientHours: true };
  }

  return { workedHours: null, effectiveWorkDays: baseWeight, insufficientHours: false };
}

export function calculateEstimatedSalary(
  payableDays: number,
  totalOtHours: number,
  dailyWage: number
): number {
  const hourlyRate = dailyWage / PAYROLL_RULES.STANDARD_HOURS_PER_DAY;
  return Math.round(
    payableDays * dailyWage + totalOtHours * hourlyRate * PAYROLL_RULES.OT_MULTIPLIER
  );
}

export function calculateEmployeeMonthlySummary(
  employee: PayrollEmployeeInput,
  records: PayrollRecordInput[],
  month: string
): EmployeeMonthlyRow {
  const daysInMonth = getDaysInMonth(month);
  const days: Record<string, DayCellData | null> = {};
  for (let d = 1; d <= daysInMonth; d++) {
    days[String(d).padStart(2, "0")] = null;
  }

  let workDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let lateDays = 0;
  let insufficientHoursDays = 0;
  let totalOtHours = 0;

  for (const rec of records) {
    if (!rec.workDate.startsWith(`${month}-`)) continue;
    const dayKey = rec.workDate.slice(8, 10);
    const { workedHours, effectiveWorkDays, insufficientHours } =
      resolveEffectiveWorkDayWeight(rec);

    days[dayKey] = {
      statusCode: rec.statusCode,
      otHours: rec.otHours,
      lateMinutes: rec.lateMinutes ?? 0,
      source: rec.source,
      actualBranchId: rec.actualBranchId,
      actualBranchName: rec.actualBranchName,
      checkInTime: rec.checkInTime,
      checkOutTime: rec.checkOutTime,
      note: rec.note,
      workedHours,
      effectiveWorkDays,
      insufficientHours,
    };

    workDays += effectiveWorkDays;
    if (insufficientHours) {
      insufficientHoursDays += 1;
    }

    if (rec.statusCode === "T") {
      lateDays += 1;
    } else if (rec.statusCode === "P") {
      paidLeaveDays += 1;
    } else if (rec.statusCode === "KL") {
      unpaidLeaveDays += 1;
    }

    totalOtHours += rec.otHours || 0;
  }

  workDays = roundToTwo(workDays);
  totalOtHours = roundToTwo(totalOtHours);
  const payableDays = roundToTwo(workDays + paidLeaveDays);
  const estimatedSalary = calculateEstimatedSalary(
    payableDays,
    totalOtHours,
    employee.dailyWage
  );

  return {
    userId: employee.id,
    empCode: employee.empCode,
    fullName: employee.fullName,
    department: employee.department,
    branchId: employee.branchId,
    branchName: employee.branchName,
    dailyWage: employee.dailyWage,
    canUseApp: employee.canUseApp,
    avatarUrl: employee.avatarUrl ?? null,
    shiftName: employee.shiftName ?? "",
    shiftStartTime: employee.shiftStartTime ?? "08:00",
    shiftEndTime: employee.shiftEndTime ?? "17:00",
    graceLateMinutes: employee.graceLateMinutes ?? 10,
    days,
    workDays,
    paidLeaveDays,
    unpaidLeaveDays,
    lateDays,
    insufficientHoursDays,
    totalOtHours,
    payableDays,
    estimatedSalary,
  };
}

export function buildMonthlyReport(
  employees: PayrollEmployeeInput[],
  recordsByUserId: Map<number, PayrollRecordInput[]>,
  month: string
): MonthlyReportResult {
  const daysInMonth = getDaysInMonth(month);
  const rows = employees.map((emp) =>
    calculateEmployeeMonthlySummary(emp, recordsByUserId.get(emp.id) ?? [], month)
  );

  const totals: MonthlyReportTotals = {
    workDays: roundToTwo(rows.reduce((s, r) => s + r.workDays, 0)),
    paidLeaveDays: rows.reduce((s, r) => s + r.paidLeaveDays, 0),
    unpaidLeaveDays: rows.reduce((s, r) => s + r.unpaidLeaveDays, 0),
    lateDays: rows.reduce((s, r) => s + r.lateDays, 0),
    insufficientHoursDays: rows.reduce((s, r) => s + r.insufficientHoursDays, 0),
    totalOtHours: roundToTwo(rows.reduce((s, r) => s + r.totalOtHours, 0)),
    payableDays: roundToTwo(rows.reduce((s, r) => s + r.payableDays, 0)),
    estimatedSalary: rows.reduce((s, r) => s + r.estimatedSalary, 0),
  };

  return {
    month,
    daysInMonth,
    rows,
    totals,
  };
}
