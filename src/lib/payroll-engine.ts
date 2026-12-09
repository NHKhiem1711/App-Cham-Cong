export interface PayrollEmployeeInput {
  id: number;
  empCode: string;
  fullName: string;
  department: string;
  branchId: number;
  branchName: string;
  dailyWage: number;
  insuranceSalary?: number;
  canUseApp: boolean;
  avatarUrl?: string | null;
  shiftName?: string;
  shiftStartTime?: string;
  shiftEndTime?: string;
  graceLateMinutes?: number;
}

export interface PayrollAdjustmentInput {
  responsibilityAllowance?: number;
  phoneAllowance?: number;
  truckOtAllowance?: number;
  passTripCount?: number;
  salaryAdvance?: number;
  previousDebt?: number;
  debtDeduction?: number;
  note?: string | null;
}

export interface PayrollRecordInput {
  workDate: string; // YYYY-MM-DD
  statusCode: string; // "X" | "X/2" | "P" | "KL" | "T" | "L2" | "L2/2"
  otHours: number;
  lateMinutes?: number;
  source: string; // "APP" | "ADMIN_MANUAL"
  actualBranchId: number;
  actualBranchName: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  note: string | null;
  recordedById?: number;
  recordedByName?: string | null;
  recordedByEmpCode?: string | null;
  updatedAt?: string | null;
}

export interface DayCellData {
  statusCode: string;
  excelSymbol: string;
  isMonday: boolean;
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
  recordedById?: number;
  recordedByName?: string | null;
  recordedByEmpCode?: string | null;
  updatedAt?: string | null;
}

export interface EmployeeMonthlyRow {
  userId: number;
  empCode: string;
  fullName: string;
  department: string;
  branchId: number;
  branchName: string;
  dailyWage: number;
  insuranceSalary: number;
  canUseApp: boolean;
  avatarUrl: string | null;
  shiftName: string;
  shiftStartTime: string;
  shiftEndTime: string;
  graceLateMinutes: number;
  days: Record<string, DayCellData | null>;

  // Attendance counts
  workDays: number;
  holidayWorkDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  lateDays: number;
  insufficientHoursDays: number;
  mondayWorkDays: number;
  mondayAbsenceDays: number;
  excessAbsenceDays: number;
  totalOtHours: number;
  payableDays: number;

  // Earnings (1 + 2 + 3 + 4)
  basePay: number; // (1) Thành tiền ngày công
  holidayPay: number; // (2) Làm ngày lễ X2
  otPay: number; // (3) Tiền tăng ca (60k/h)
  responsibilityAllowance: number;
  phoneAllowance: number;
  mondayBonus: number; // Thứ 2 đi làm (+50k/ngày)
  truckOtAllowance: number;
  passTripCount: number;
  passTripAllowance: number; // Chạy pass xe (15k/tua)
  totalAllowances: number; // (4) Tổng phụ cấp

  // Deductions (5)
  salaryAdvance: number; // Tạm ứng
  mondayAbsencePenalty: number; // Nghỉ thứ 2 (-100k/ngày)
  excessAbsencePenalty: number; // Nghỉ quá 2 ngày/tháng (-60k/ngày)
  insuranceDeduction: number; // BHXH 10.5%
  previousDebt: number;
  debtDeduction: number; // Trừ nợ công ty
  remainingDebt: number;
  totalDeductions: number; // (5) Tổng khấu trừ
  adjustmentNote: string | null;

  // Net salary (1 + 2 + 3 + 4 - 5)
  netSalary: number;
  estimatedSalary: number;
}

export interface MonthlyReportTotals {
  workDays: number;
  holidayWorkDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  lateDays: number;
  insufficientHoursDays: number;
  totalOtHours: number;
  payableDays: number;
  basePay: number;
  holidayPay: number;
  otPay: number;
  mondayBonus: number;
  totalAllowances: number;
  mondayAbsencePenalty: number;
  excessAbsencePenalty: number;
  insuranceDeduction: number;
  salaryAdvance: number;
  debtDeduction: number;
  totalDeductions: number;
  netSalary: number;
  estimatedSalary: number;
}

export interface MonthlyReportResult {
  month: string;
  daysInMonth: number;
  rows: EmployeeMonthlyRow[];
  totals: MonthlyReportTotals;
}

/**
 * Business rule constants aligned with company payroll workbook
 * (BCC VÀ LƯƠNG THÁNG 11.xlsx).
 */
export const PAYROLL_RULES = {
  STANDARD_HOURS_PER_DAY: 8,
  DEFAULT_BREAK_MINUTES: 60,
  BREAK_THRESHOLD_HOURS: 5.5,
  MIN_HOURS_FOR_FULL_DAY: 7.0,
  MIN_HOURS_FOR_HALF_DAY: 3.5,

  // Company-specific payroll rates from BCC VÀ LƯƠNG THÁNG 11.xlsx
  OT_HOURLY_RATE: 60_000, // 60,000đ / giờ tăng ca
  HOLIDAY_WORK_MULTIPLIER: 2, // Làm ngày lễ (L2 / L2/2) x2 lương ngày
  MONDAY_WORK_BONUS: 50_000, // Thưởng đi làm Thứ 2 đầu tuần (+50k/ngày)
  MONDAY_ABSENCE_PENALTY: 100_000, // Phạt nghỉ Thứ 2 không đi làm (-100k/ngày)
  EXCESS_ABSENCE_THRESHOLD: 2, // Cho phép tối đa 2 ngày nghỉ không lương/tháng (ngoài T2)
  EXCESS_ABSENCE_PENALTY: 60_000, // Phạt 60k/ngày nghỉ vượt quá 2 ngày/tháng
  INSURANCE_RATE: 0.105, // 10.5% mức lương đóng BHXH
  PASS_TRIP_RATE: 15_000, // 15,000đ / tua chạy pass xe

  STATUS_WORK_DAY_WEIGHT: {
    X: 1.0,
    T: 1.0,
    "X/2": 0.5,
    P: 0,
    KL: 0,
    L2: 0, // Holiday work credited separately at X2 rate
    "L2/2": 0,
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

export function isMondayDate(workDate: string): boolean {
  const parts = workDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return false;
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay() === 1;
}

export function toCompanyExcelSymbol(
  statusCode: string,
  workDate: string,
  effectiveWorkDays?: number
): string {
  const monday = isMondayDate(workDate);
  if (statusCode === "P") return "PN";
  if (statusCode === "L2") return "L2";
  if (statusCode === "L2/2") return "L2/2";
  if (statusCode === "KL") return monday ? "NL6" : "NL";
  if (statusCode === "X/2") return monday ? "X6/2" : "X/2";
  if (statusCode === "X" || statusCode === "T") {
    if (effectiveWorkDays !== undefined && effectiveWorkDays === 0.5) {
      return monday ? "X6/2" : "X/2";
    }
    if (monday) return "X6";
    return statusCode;
  }
  return statusCode;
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
 * - Leave / Holiday statuses (P, KL, L2, L2/2) -> handled separately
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
  return Math.round(
    payableDays * dailyWage + totalOtHours * PAYROLL_RULES.OT_HOURLY_RATE
  );
}

export function calculateEmployeeMonthlySummary(
  employee: PayrollEmployeeInput,
  records: PayrollRecordInput[],
  month: string,
  adjustment?: PayrollAdjustmentInput | null
): EmployeeMonthlyRow {
  const daysInMonth = getDaysInMonth(month);
  const days: Record<string, DayCellData | null> = {};
  for (let d = 1; d <= daysInMonth; d++) {
    days[String(d).padStart(2, "0")] = null;
  }

  let workDays = 0;
  let holidayWorkDays = 0;
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  let lateDays = 0;
  let insufficientHoursDays = 0;
  let mondayWorkDays = 0;
  let mondayAbsenceDays = 0;
  let mondayHalfAbsenceDays = 0;
  let totalOtHours = 0;

  for (const rec of records) {
    if (!rec.workDate.startsWith(`${month}-`)) continue;
    const dayKey = rec.workDate.slice(8, 10);
    const monday = isMondayDate(rec.workDate);
    const { workedHours, effectiveWorkDays, insufficientHours } =
      resolveEffectiveWorkDayWeight(rec);

    const excelSymbol = toCompanyExcelSymbol(rec.statusCode, rec.workDate, effectiveWorkDays);

    days[dayKey] = {
      statusCode: rec.statusCode,
      excelSymbol,
      isMonday: monday,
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
      recordedById: rec.recordedById,
      recordedByName: rec.recordedByName ?? null,
      recordedByEmpCode: rec.recordedByEmpCode ?? null,
      updatedAt: rec.updatedAt ?? null,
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
      if (monday) mondayAbsenceDays += 1;
    } else if (rec.statusCode === "L2") {
      holidayWorkDays += 1;
    } else if (rec.statusCode === "L2/2") {
      holidayWorkDays += 0.5;
    }

    // Half-day work counts 0.5 unpaid absence (matching Excel Col BT)
    if (rec.statusCode === "X/2") {
      unpaidLeaveDays += 0.5;
      if (monday) mondayHalfAbsenceDays += 0.5;
    }

    // Monday full-day attendance bonus (+50k/day, matching Excel Col CB: X6 / TX6 / XK6)
    if (monday && (rec.statusCode === "X" || rec.statusCode === "T") && effectiveWorkDays >= 1) {
      mondayWorkDays += 1;
    }

    totalOtHours += rec.otHours || 0;
  }

  workDays = roundToTwo(workDays);
  holidayWorkDays = roundToTwo(holidayWorkDays);
  unpaidLeaveDays = roundToTwo(unpaidLeaveDays);
  totalOtHours = roundToTwo(totalOtHours);

  const payableDays = roundToTwo(workDays + paidLeaveDays);
  const insuranceSalary = employee.insuranceSalary ?? 0;

  // Earnings (1 + 2 + 3 + 4)
  const basePay = Math.round(payableDays * employee.dailyWage);
  const holidayPay = Math.round(
    holidayWorkDays * PAYROLL_RULES.HOLIDAY_WORK_MULTIPLIER * employee.dailyWage
  );
  const otPay = Math.round(totalOtHours * PAYROLL_RULES.OT_HOURLY_RATE);

  const responsibilityAllowance = Math.round(adjustment?.responsibilityAllowance ?? 0);
  const phoneAllowance = Math.round(adjustment?.phoneAllowance ?? 0);
  const mondayBonus = mondayWorkDays * PAYROLL_RULES.MONDAY_WORK_BONUS;
  const truckOtAllowance = Math.round(adjustment?.truckOtAllowance ?? 0);
  const passTripCount = Math.max(0, Math.round(adjustment?.passTripCount ?? 0));
  const passTripAllowance = passTripCount * PAYROLL_RULES.PASS_TRIP_RATE;
  const totalAllowances =
    responsibilityAllowance +
    phoneAllowance +
    mondayBonus +
    truckOtAllowance +
    passTripAllowance;

  // Deductions (5) — matching Excel Cols CF..CJ
  const salaryAdvance = Math.round(adjustment?.salaryAdvance ?? 0);
  const mondayAbsencePenalty = mondayAbsenceDays * PAYROLL_RULES.MONDAY_ABSENCE_PENALTY;
  const nonMondayUnpaid = roundToTwo(
    Math.max(0, unpaidLeaveDays - mondayAbsenceDays - mondayHalfAbsenceDays)
  );
  const excessAbsenceDays =
    nonMondayUnpaid > PAYROLL_RULES.EXCESS_ABSENCE_THRESHOLD
      ? roundToTwo(nonMondayUnpaid - PAYROLL_RULES.EXCESS_ABSENCE_THRESHOLD)
      : 0;
  const excessAbsencePenalty = Math.round(
    excessAbsenceDays * PAYROLL_RULES.EXCESS_ABSENCE_PENALTY
  );
  const insuranceDeduction = Math.round(insuranceSalary * PAYROLL_RULES.INSURANCE_RATE);
  const previousDebt = Math.round(adjustment?.previousDebt ?? 0);
  const debtDeduction = Math.round(adjustment?.debtDeduction ?? 0);
  const remainingDebt = Math.max(0, previousDebt - debtDeduction);

  const totalDeductions =
    salaryAdvance +
    mondayAbsencePenalty +
    excessAbsencePenalty +
    insuranceDeduction +
    debtDeduction;

  const netSalary = Math.round(
    basePay + holidayPay + otPay + totalAllowances - totalDeductions
  );

  return {
    userId: employee.id,
    empCode: employee.empCode,
    fullName: employee.fullName,
    department: employee.department,
    branchId: employee.branchId,
    branchName: employee.branchName,
    dailyWage: employee.dailyWage,
    insuranceSalary,
    canUseApp: employee.canUseApp,
    avatarUrl: employee.avatarUrl ?? null,
    shiftName: employee.shiftName ?? "",
    shiftStartTime: employee.shiftStartTime ?? "07:00",
    shiftEndTime: employee.shiftEndTime ?? "17:00",
    graceLateMinutes: employee.graceLateMinutes ?? 10,
    days,
    workDays,
    holidayWorkDays,
    paidLeaveDays,
    unpaidLeaveDays,
    lateDays,
    insufficientHoursDays,
    mondayWorkDays,
    mondayAbsenceDays,
    excessAbsenceDays,
    totalOtHours,
    payableDays,
    basePay,
    holidayPay,
    otPay,
    responsibilityAllowance,
    phoneAllowance,
    mondayBonus,
    truckOtAllowance,
    passTripCount,
    passTripAllowance,
    totalAllowances,
    salaryAdvance,
    mondayAbsencePenalty,
    excessAbsencePenalty,
    insuranceDeduction,
    previousDebt,
    debtDeduction,
    remainingDebt,
    totalDeductions,
    adjustmentNote: adjustment?.note ?? null,
    netSalary,
    estimatedSalary: netSalary,
  };
}

export function buildMonthlyReport(
  employees: PayrollEmployeeInput[],
  recordsByUserId: Map<number, PayrollRecordInput[]>,
  month: string,
  adjustmentsByUserId?: Map<number, PayrollAdjustmentInput>
): MonthlyReportResult {
  const daysInMonth = getDaysInMonth(month);
  const rows = employees.map((emp) =>
    calculateEmployeeMonthlySummary(
      emp,
      recordsByUserId.get(emp.id) ?? [],
      month,
      adjustmentsByUserId?.get(emp.id) ?? null
    )
  );

  const totals: MonthlyReportTotals = {
    workDays: roundToTwo(rows.reduce((s, r) => s + r.workDays, 0)),
    holidayWorkDays: roundToTwo(rows.reduce((s, r) => s + r.holidayWorkDays, 0)),
    paidLeaveDays: rows.reduce((s, r) => s + r.paidLeaveDays, 0),
    unpaidLeaveDays: roundToTwo(rows.reduce((s, r) => s + r.unpaidLeaveDays, 0)),
    lateDays: rows.reduce((s, r) => s + r.lateDays, 0),
    insufficientHoursDays: rows.reduce((s, r) => s + r.insufficientHoursDays, 0),
    totalOtHours: roundToTwo(rows.reduce((s, r) => s + r.totalOtHours, 0)),
    payableDays: roundToTwo(rows.reduce((s, r) => s + r.payableDays, 0)),
    basePay: rows.reduce((s, r) => s + r.basePay, 0),
    holidayPay: rows.reduce((s, r) => s + r.holidayPay, 0),
    otPay: rows.reduce((s, r) => s + r.otPay, 0),
    mondayBonus: rows.reduce((s, r) => s + r.mondayBonus, 0),
    totalAllowances: rows.reduce((s, r) => s + r.totalAllowances, 0),
    mondayAbsencePenalty: rows.reduce((s, r) => s + r.mondayAbsencePenalty, 0),
    excessAbsencePenalty: rows.reduce((s, r) => s + r.excessAbsencePenalty, 0),
    insuranceDeduction: rows.reduce((s, r) => s + r.insuranceDeduction, 0),
    salaryAdvance: rows.reduce((s, r) => s + r.salaryAdvance, 0),
    debtDeduction: rows.reduce((s, r) => s + r.debtDeduction, 0),
    totalDeductions: rows.reduce((s, r) => s + r.totalDeductions, 0),
    netSalary: rows.reduce((s, r) => s + r.netSalary, 0),
    estimatedSalary: rows.reduce((s, r) => s + r.estimatedSalary, 0),
  };

  return {
    month,
    daysInMonth,
    rows,
    totals,
  };
}
