import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { getVietnamDateParts } from "@/lib/time-utils";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;
  const user = auth.user;

  if (user.role !== "EMPLOYEE" || !user.canUseApp) {
    return NextResponse.json(
      { error: "Tài khoản của bạn không thuộc diện tự chấm công trên App" },
      { status: 403 }
    );
  }

  const { workDate, timeHHMM } = getVietnamDateParts();
  const existing = await prisma.attendanceRecord.findUnique({
    where: { userId_workDate: { userId: user.id, workDate } },
    include: { actualBranch: true },
  });

  if (!existing || !existing.checkInTime) {
    return NextResponse.json(
      { error: "Bạn chưa chấm công vào hôm nay nên không thể chấm công ra" },
      { status: 400 }
    );
  }

  if (existing.checkOutTime) {
    return NextResponse.json(
      { error: `Bạn đã chấm công ra lúc ${existing.checkOutTime} rồi` },
      { status: 400 }
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const rec = await tx.attendanceRecord.update({
      where: { id: existing.id },
      data: { checkOutTime: timeHHMM },
      include: { actualBranch: true },
    });

    await tx.attendanceAuditLog.create({
      data: {
        recordId: rec.id,
        action: "UPDATE",
        oldData: JSON.stringify(existing),
        newData: JSON.stringify(rec),
        actorId: user.id,
      },
    });

    return rec;
  });

  return NextResponse.json(updated);
}
