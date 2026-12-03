import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { getVietnamDateParts } from "@/lib/time-utils";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  const { month: defaultMonth } = getVietnamDateParts();
  const month = req.nextUrl.searchParams.get("month") || defaultMonth;
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: "Tháng phải có định dạng YYYY-MM" }, { status: 400 });
  }

  const records = await prisma.attendanceRecord.findMany({
    where: {
      userId: auth.user.id,
      workDate: { startsWith: `${month}-` },
    },
    include: {
      actualBranch: true,
    },
    orderBy: { workDate: "desc" },
  });

  return NextResponse.json(records);
}
