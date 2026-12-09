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
import {
  generateMonthlyExcelBuffer,
  type ExcelDetailRow,
} from "@/lib/excel-exporter";
import { matchesUserSearch } from "@/lib/search-utils";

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
  let branchFilterLabel: string | undefined;

  if (branchIdParam && Number.isInteger(Number(branchIdParam))) {
    const branchId = Number(branchIdParam);
    userWhere.defaultBranchId = branchId;
    const branch = await prisma.branch.findUnique({ where: { id: branchId } });
    branchFilterLabel = branch?.name;
  }
  if (department) {
    userWhere.department = department;
  }

  const rawUsers = await prisma.user.findMany({
    where: userWhere,
    include: { defaultBranch: true },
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
        user: true,
        actualBranch: true,
        recordedBy: { select: { fullName: true, empCode: true } },
      },
      orderBy: [{ workDate: "asc" }, { userId: "asc" }],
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
  const detailRows: ExcelDetailRow[] = [];

  for (const r of records) {
    const list = recordsByUser.get(r.userId) ?? [];
    list.push({
      workDate: r.workDate,
      statusCode: r.statusCode,
      otHours: r.otHours,
      source: r.source,
      actualBranchId: r.actualBranchId,
      actualBranchName: r.actualBranch.name,
      checkInTime: r.checkInTime,
      checkOutTime: r.checkOutTime,
      note: r.note,
    });
    recordsByUser.set(r.userId, list);

    detailRows.push({
      workDate: r.workDate,
      empCode: r.user.empCode,
      fullName: r.user.fullName,
      department: r.user.department,
      actualBranchName: r.actualBranch.name,
      checkInTime: r.checkInTime,
      checkOutTime: r.checkOutTime,
      statusCode: r.statusCode,
      otHours: r.otHours,
      source: r.source,
      recordedByName: `${r.recordedBy.fullName} (${r.recordedBy.empCode})`,
      note: r.note,
    });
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
  }));

  const report = buildMonthlyReport(employeeInputs, recordsByUser, month, adjustmentsByUser);
  const buffer = await generateMonthlyExcelBuffer(report, detailRows, branchFilterLabel);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Bang_Cham_Cong_NongThinh_${month}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
