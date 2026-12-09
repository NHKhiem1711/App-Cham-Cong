import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function getMonthLock(month: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) return null;
  return prisma.payrollPeriodLock.findUnique({
    where: { month },
    include: {
      lockedBy: {
        select: { id: true, empCode: true, fullName: true },
      },
    },
  });
}

export async function checkPeriodLockedResponse(
  workDateOrMonth: string
): Promise<NextResponse | null> {
  const month = workDateOrMonth.slice(0, 7);
  const lock = await getMonthLock(month);
  if (!lock || !lock.isLocked) return null;

  return NextResponse.json(
    {
      error: `Kỳ công tháng ${month} đã được chốt khóa bởi ${lock.lockedBy.fullName} (${lock.lockedBy.empCode}). Không thể chấm mới, chỉnh sửa hoặc xóa dữ liệu trong kỳ đã khóa.`,
      locked: true,
      month,
    },
    { status: 423 }
  );
}

export function isIpAllowedForBranch(
  clientIp: string,
  allowedIpsRaw: string | null | undefined
): boolean {
  if (!allowedIpsRaw || !clientIp) return false;
  const list = allowedIpsRaw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.length === 0) return false;
  return list.includes(clientIp.trim());
}
