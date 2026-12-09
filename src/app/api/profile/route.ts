import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth, sanitizeUser } from "@/lib/auth";
import { getVietnamDateParts } from "@/lib/time-utils";
import { calculateEmployeeMonthlySummary } from "@/lib/payroll-engine";

export const dynamic = "force-dynamic";

const updateProfileSchema = z.object({
  fullName: z.string().min(1, "Họ tên không được để trống").max(120).optional(),
  phone: z.string().max(30).nullable().optional(),
  address: z.string().max(255).nullable().optional(),
  dateOfBirth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày sinh phải có định dạng YYYY-MM-DD")
    .nullable()
    .optional()
    .or(z.literal("")),
});

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;
  const user = auth.user;

  const { month } = getVietnamDateParts();
  const [records, adjustment] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: {
        userId: user.id,
        workDate: { startsWith: `${month}-` },
      },
      include: { actualBranch: true },
      orderBy: { workDate: "asc" },
    }),
    prisma.monthlyPayrollAdjustment.findUnique({
      where: { userId_month: { userId: user.id, month } },
    }),
  ]);

  const summary = calculateEmployeeMonthlySummary(
    {
      id: user.id,
      empCode: user.empCode,
      fullName: user.fullName,
      department: user.department,
      branchId: user.defaultBranchId,
      branchName: user.defaultBranch?.name ?? "",
      dailyWage: user.dailyWage,
      insuranceSalary: user.insuranceSalary,
      canUseApp: user.canUseApp,
    },
    records.map((r) => ({
      workDate: r.workDate,
      statusCode: r.statusCode,
      otHours: r.otHours,
      source: r.source,
      actualBranchId: r.actualBranchId,
      actualBranchName: r.actualBranch.name,
      checkInTime: r.checkInTime,
      checkOutTime: r.checkOutTime,
      note: r.note,
    })),
    month,
    adjustment
  );

  return NextResponse.json(
    {
      user: sanitizeUser(user),
      monthlySummary: {
        month,
        workDays: summary.workDays,
        holidayWorkDays: summary.holidayWorkDays,
        paidLeaveDays: summary.paidLeaveDays,
        unpaidLeaveDays: summary.unpaidLeaveDays,
        lateDays: summary.lateDays,
        totalOtHours: summary.totalOtHours,
        payableDays: summary.payableDays,
        basePay: summary.basePay,
        holidayPay: summary.holidayPay,
        otPay: summary.otPay,
        mondayBonus: summary.mondayBonus,
        totalAllowances: summary.totalAllowances,
        mondayAbsencePenalty: summary.mondayAbsencePenalty,
        excessAbsencePenalty: summary.excessAbsencePenalty,
        insuranceDeduction: summary.insuranceDeduction,
        salaryAdvance: summary.salaryAdvance,
        debtDeduction: summary.debtDeduction,
        totalDeductions: summary.totalDeductions,
        netSalary: summary.netSalary,
        estimatedSalary: summary.estimatedSalary,
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PUT(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu hồ sơ không hợp lệ" },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = {};
    if (parsed.data.fullName !== undefined) {
      updateData.fullName = parsed.data.fullName.trim();
    }
    if (parsed.data.phone !== undefined) {
      updateData.phone = parsed.data.phone?.trim() || null;
    }
    if (parsed.data.address !== undefined) {
      updateData.address = parsed.data.address?.trim() || null;
    }
    if (parsed.data.dateOfBirth !== undefined) {
      updateData.dateOfBirth = parsed.data.dateOfBirth || null;
    }

    const updated = await prisma.user.update({
      where: { id: auth.user.id },
      data: updateData,
      include: {
        defaultBranch: true,
        defaultShift: true,
      },
    });

    return NextResponse.json(sanitizeUser(updated));
  } catch {
    return NextResponse.json({ error: "Không thể cập nhật hồ sơ" }, { status: 400 });
  }
}
