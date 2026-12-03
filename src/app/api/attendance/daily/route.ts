import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, sanitizeUser } from "@/lib/auth";
import { getVietnamDateParts } from "@/lib/time-utils";
import { matchesUserSearch } from "@/lib/search-utils";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

  const sp = req.nextUrl.searchParams;
  const date = sp.get("date") || getVietnamDateParts().workDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Ngày phải có định dạng YYYY-MM-DD" }, { status: 400 });
  }

  const branchIdParam = sp.get("branchId");
  const department = sp.get("department")?.trim() || "";
  const search = sp.get("search")?.trim() || "";
  const onlyUnmarked = sp.get("onlyUnmarked") === "true";
  const onlyNoApp = sp.get("onlyNoApp") === "true";

  const userWhere: Record<string, unknown> = { isActive: true };
  if (branchIdParam && Number.isInteger(Number(branchIdParam))) {
    userWhere.defaultBranchId = Number(branchIdParam);
  }
  if (department) {
    userWhere.department = department;
  }
  if (onlyNoApp) {
    userWhere.canUseApp = false;
  }

  const rawUsers = await prisma.user.findMany({
    where: userWhere,
    include: {
      defaultBranch: true,
      defaultShift: true,
    },
    orderBy: [{ department: "asc" }, { empCode: "asc" }],
  });

  const users = search
    ? rawUsers.filter((u) => matchesUserSearch(u, search))
    : rawUsers;

  const userIds = users.map((u) => u.id);
  const records = await prisma.attendanceRecord.findMany({
    where: {
      workDate: date,
      userId: { in: userIds },
    },
    include: {
      actualBranch: true,
      recordedBy: {
        select: { id: true, empCode: true, fullName: true, role: true },
      },
    },
  });

  const recordMap = new Map(records.map((r) => [r.userId, r]));

  let appCount = 0;
  let adminCount = 0;
  let unmarkedCount = 0;

  const allItems = users.map((u) => {
    const rec = recordMap.get(u.id) ?? null;
    if (!rec) {
      unmarkedCount++;
    } else if (rec.source === "APP") {
      appCount++;
    } else {
      adminCount++;
    }
    return {
      user: sanitizeUser(u),
      record: rec,
    };
  });

  const items = onlyUnmarked ? allItems.filter((item) => item.record === null) : allItems;

  return NextResponse.json({
    date,
    kpi: {
      total: users.length,
      appCount,
      adminCount,
      unmarkedCount,
    },
    items,
  });
}
