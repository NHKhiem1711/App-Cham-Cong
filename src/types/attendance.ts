export interface BranchDTO {
  id: number;
  code: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  wifiSsid: string | null;
  allowedIps?: string | null;
  isActive: boolean;
}

export interface WorkShiftDTO {
  id: number;
  name: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  graceLateMinutes: number;
  standardHours: number;
}

export interface UserDTO {
  id: number;
  empCode: string;
  fullName: string;
  email: string | null;
  role: "ADMIN" | "EMPLOYEE";
  department: string;
  position?: string | null;
  phone?: string | null;
  address?: string | null;
  dateOfBirth?: string | null;
  joinDate?: string | null;
  avatarUrl?: string | null;
  defaultBranchId: number;
  defaultShiftId: number;
  canUseApp: boolean;
  dailyWage: number;
  insuranceSalary?: number;
  isActive: boolean;
  approvalStatus?: "APPROVED" | "PENDING" | "REJECTED";
  boundDeviceId?: string | null;
  boundDeviceName?: string | null;
  boundAt?: string | null;
  defaultBranch?: BranchDTO;
  defaultShift?: WorkShiftDTO;
}

export interface ProfileResponseDTO {
  user: UserDTO;
  monthlySummary: {
    month: string;
    workDays: number;
    holidayWorkDays?: number;
    paidLeaveDays: number;
    unpaidLeaveDays: number;
    lateDays: number;
    totalOtHours: number;
    payableDays: number;
    basePay?: number;
    holidayPay?: number;
    otPay?: number;
    mondayBonus?: number;
    totalAllowances?: number;
    mondayAbsencePenalty?: number;
    excessAbsencePenalty?: number;
    insuranceDeduction?: number;
    salaryAdvance?: number;
    debtDeduction?: number;
    totalDeductions?: number;
    netSalary?: number;
    estimatedSalary: number;
  };
}

export interface AttendanceRecordDTO {
  id: number;
  userId: number;
  workDate: string;
  actualBranchId: number;
  checkInTime: string | null;
  checkOutTime: string | null;
  statusCode: "X" | "X/2" | "P" | "KL" | "T" | "L2" | "L2/2";
  otHours: number;
  lateMinutes: number;
  source: "APP" | "ADMIN_MANUAL";
  recordedById: number;
  gpsLat: number | null;
  gpsLng: number | null;
  photoUrl: string | null;
  checkOutGpsLat?: number | null;
  checkOutGpsLng?: number | null;
  checkOutPhotoUrl?: string | null;
  note: string | null;
  createdAt?: string;
  updatedAt?: string;
  actualBranch?: BranchDTO;
  recordedBy?: {
    id: number;
    empCode: string;
    fullName: string;
    role: string;
  };
}

export interface DailyAttendanceResponse {
  date: string;
  kpi: {
    total: number;
    appCount: number;
    adminCount: number;
    unmarkedCount: number;
  };
  items: {
    user: UserDTO;
    record: AttendanceRecordDTO | null;
  }[];
}

export interface MonthlyDayCell {
  statusCode: "X" | "X/2" | "P" | "KL" | "T" | "L2" | "L2/2";
  excelSymbol?: string;
  isMonday?: boolean;
  otHours: number;
  lateMinutes?: number;
  source: string;
  actualBranchId: number;
  actualBranchName: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  note: string | null;
  workedHours?: number | null;
  effectiveWorkDays?: number;
  insufficientHours?: boolean;
  recordedById?: number;
  recordedByName?: string | null;
  recordedByEmpCode?: string | null;
  updatedAt?: string | null;
}

export interface MonthlyRowDTO {
  userId: number;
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
  days: Record<string, MonthlyDayCell | null>;
  workDays: number;
  holidayWorkDays?: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  lateDays: number;
  insufficientHoursDays?: number;
  mondayWorkDays?: number;
  mondayAbsenceDays?: number;
  excessAbsenceDays?: number;
  totalOtHours: number;
  payableDays: number;
  basePay?: number;
  holidayPay?: number;
  otPay?: number;
  responsibilityAllowance?: number;
  phoneAllowance?: number;
  mondayBonus?: number;
  truckOtAllowance?: number;
  passTripCount?: number;
  passTripAllowance?: number;
  totalAllowances?: number;
  salaryAdvance?: number;
  mondayAbsencePenalty?: number;
  excessAbsencePenalty?: number;
  insuranceDeduction?: number;
  previousDebt?: number;
  debtDeduction?: number;
  remainingDebt?: number;
  totalDeductions?: number;
  adjustmentNote?: string | null;
  netSalary?: number;
  estimatedSalary: number;
}

export interface MonthlyReportDTO {
  month: string;
  daysInMonth: number;
  rows: MonthlyRowDTO[];
  totals: {
    workDays: number;
    holidayWorkDays?: number;
    paidLeaveDays: number;
    unpaidLeaveDays: number;
    lateDays: number;
    totalOtHours: number;
    payableDays: number;
    basePay?: number;
    holidayPay?: number;
    otPay?: number;
    mondayBonus?: number;
    totalAllowances?: number;
    mondayAbsencePenalty?: number;
    excessAbsencePenalty?: number;
    insuranceDeduction?: number;
    salaryAdvance?: number;
    debtDeduction?: number;
    totalDeductions?: number;
    netSalary?: number;
    estimatedSalary: number;
  };
}

export interface AuditLogDTO {
  id: number;
  recordId: number | null;
  action: "CREATE" | "UPDATE" | "BULK_CREATE" | "DELETE" | "RESTORE";
  workDate: string;
  source: string;
  branchId: number | null;
  targetUser: {
    id: number;
    empCode: string;
    fullName: string;
    department: string;
  } | null;
  targetBranch: BranchDTO | null;
  actor: {
    id: number;
    empCode: string;
    fullName: string;
    role: string;
  };
  operatorName: string | null;
  reason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  oldData: Record<string, unknown> | null;
  newData: Record<string, unknown> | null;
  createdAt: string;
}

export interface PayrollPeriodLockDTO {
  id: number;
  month: string;
  isLocked: boolean;
  lockedAt: string;
  reason: string | null;
  lockedBy: {
    id: number;
    empCode: string;
    fullName: string;
  };
}
