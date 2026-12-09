import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { checkPeriodLockedResponse } from "@/lib/payroll-lock";

const adjustmentSchema = z.object({
  userId: z.number().int().positive(),
  month: z.string().regex(/^\d{4}-\d{2}$/, "Tháng phải có định dạng YYYY-MM"),
  responsibilityAllowance: z.number().int().min(0).default(0),
  phoneAllowance: z.number().int().min(0).default(0),
  truckOtAllowance: z.number().int().min(0).default(0),
  passTripCount: z.number().int().min(0).default(0),
  salaryAdvance: z.number().int().min(0).default(0),
  previousDebt: z.number().int().min(0).default(0),
  debtDeduction: z.number().int().min(0).default(0),
  note: z.string().max(500).nullable().optional(),
});

export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const parsed = adjustmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu phụ cấp / khấu trừ không hợp lệ" },
        { status: 400 }
      );
    }

    const { userId, month, ...fields } = parsed.data;
    const lockErr = await checkPeriodLockedResponse(month);
    if (lockErr) return lockErr;

    const saved = await prisma.monthlyPayrollAdjustment.upsert({
      where: { userId_month: { userId, month } },
      update: {
        ...fields,
        note: fields.note?.trim() || null,
      },
      create: {
        userId,
        month,
        ...fields,
        note: fields.note?.trim() || null,
      },
    });

    return NextResponse.json(saved);
  } catch {
    return NextResponse.json(
      { error: "Không thể lưu phụ cấp / khấu trừ tháng" },
      { status: 400 }
    );
  }
}
