import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAuth } from "@/lib/auth";
import { getMonthLock } from "@/lib/payroll-lock";
import { getVietnamDateParts } from "@/lib/time-utils";

export const dynamic = "force-dynamic";

const lockActionSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/, "Tháng phải có định dạng YYYY-MM"),
  action: z.enum(["LOCK", "UNLOCK"]),
  reason: z.string().max(500).nullable().optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  const month = req.nextUrl.searchParams.get("month") || getVietnamDateParts().month;
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: "Tháng phải có định dạng YYYY-MM" }, { status: 400 });
  }

  const lock = await getMonthLock(month);
  return NextResponse.json({
    month,
    isLocked: Boolean(lock?.isLocked),
    lock,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;
  const admin = auth.user;

  try {
    const body = await req.json();
    const parsed = lockActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu khóa kỳ công không hợp lệ" },
        { status: 400 }
      );
    }

    const { month, action } = parsed.data;
    const reason = parsed.data.reason?.trim() || null;

    if (action === "UNLOCK" && (!reason || reason.length < 3)) {
      return NextResponse.json(
        { error: "Vui lòng nhập lý do mở khóa kỳ công (tối thiểu 3 ký tự)." },
        { status: 400 }
      );
    }

    const saved = await prisma.payrollPeriodLock.upsert({
      where: { month },
      update: {
        isLocked: action === "LOCK",
        lockedById: admin.id,
        lockedAt: new Date(),
        reason: reason || (action === "LOCK" ? "Chốt sổ bảng công tháng" : null),
      },
      create: {
        month,
        isLocked: action === "LOCK",
        lockedById: admin.id,
        lockedAt: new Date(),
        reason: reason || (action === "LOCK" ? "Chốt sổ bảng công tháng" : null),
      },
      include: {
        lockedBy: {
          select: { id: true, empCode: true, fullName: true },
        },
      },
    });

    return NextResponse.json({
      month,
      isLocked: saved.isLocked,
      lock: saved,
    });
  } catch {
    return NextResponse.json({ error: "Không thể cập nhật trạng thái khóa kỳ công" }, { status: 400 });
  }
}
