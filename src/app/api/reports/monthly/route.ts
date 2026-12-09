import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { getVietnamDateParts } from "@/lib/time-utils";
import {
  buildMonthlyReport,
  type PayrollAdjustmentInput,
  type PayrollEmployeeInput,
  type PayrollRecordInput,
} from "@/lib/payroll-engine";
import { matchesUserSearch } from "@/lib/search-utils";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

  const sp = req.nextUrl.searchParams;
  const month = sp.get("month") || getVietnamDateParts().month;
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: "Tháng phải có định dạng YYYY-MM" }, { status: 400 });
  }

  const branchIdParam = sp.get("branchId")?.trim() || "";
  const department = sp.get("department")?.trim() || "";
  const search = sp.get("search")?.trim() || "";

  const userWhere: Record<string, unknown> = { isActive: true };
  if (branchIdParam && Number.isInteger(Number(branchIdParam))) {
    userWhere.defaultBranchId = Number(branchIdParam);
  }
  if (department) {
    userWhere.department = department;
  }

  const rawUsers = await prisma.user.findMany({
    where: userWhere,
    include: { defaultBranch: true, defaultShift: true },
    orderBy: [{ department: "asc" }, { empCode: "asc" }],
  });

  const users = search
    ? rawUsers.filter((u) => matchesUserSearch(u, search))
    : rawUsers;

  const [records, adjustments] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: {
        userId: { in: users.map((u) => u.id) },
        workDate: { startsWith: `${month}-` },
      },
      include: {
        actualBranch: true,
        recordedBy: {
          select: { id: true, empCode: true, fullName: true },
        },
      },
      orderBy: { workDate: "asc" },
    }),
    prisma.monthlyPayrollAdjustment.findMany({
      where: {
        userId: { in: users.map((u) => u.id) },
        month,
      },
    }),
  ]);

  const adjustmentsByUser = new Map<number, PayrollAdjustmentInput>(
    adjustments.map((a) => [a.userId, a])
  );

  const recordsByUser = new Map<number, PayrollRecordInput[]>();
  for (const r of records) {
    const list = recordsByUser.get(r.userId) ?? [];
    list.push({
      workDate: r.workDate,
      statusCode: r.statusCode,
      otHours: r.otHours,
      lateMinutes: r.lateMinutes,
      source: r.source,
      actualBranchId: r.actualBranchId,
      actualBranchName: r.actualBranch.name,
      checkInTime: r.checkInTime,
      checkOutTime: r.checkOutTime,
      note: r.note,
      recordedById: r.recordedById,
      recordedByName: r.recordedBy.fullName,
      recordedByEmpCode: r.recordedBy.empCode,
      updatedAt: r.updatedAt.toISOString(),
    });
    recordsByUser.set(r.userId, list);
  }

  const employeeInputs: PayrollEmployeeInput[] = users.map((u) => ({
    id: u.id,
    empCode: u.empCode,
    fullName: u.fullName,
    department: u.department,
    branchId: u.defaultBranchId,
    branchName: u.defaultBranch.name,
    dailyWage: u.dailyWage,
    insuranceSalary: u.insuranceSalary,
    canUseApp: u.canUseApp,
    avatarUrl: u.avatarUrl,
    shiftName: u.defaultShift.name,
    shiftStartTime: u.defaultShift.startTime,
    shiftEndTime: u.defaultShift.endTime,
    graceLateMinutes: u.defaultShift.graceLateMinutes,
  }));

  const report = buildMonthlyReport(employeeInputs, recordsByUser, month, adjustmentsByUser);
  return NextResponse.json(report);
}
