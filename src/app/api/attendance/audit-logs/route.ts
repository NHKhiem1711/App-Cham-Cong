import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { getVietnamDateParts } from "@/lib/time-utils";

export const dynamic = "force-dynamic";

interface ParsedSnapshot {
  workDate?: string;
  source?: string;
  actualBranchId?: number;
  userId?: number;
  statusCode?: string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  otHours?: number;
  note?: string | null;
}

function safeParseJson(raw: string | null): ParsedSnapshot | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ParsedSnapshot;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

  const sp = req.nextUrl.searchParams;
  const month = sp.get("month") || getVietnamDateParts().month;
  const sourceFilter = sp.get("source")?.trim() || "";
  const branchIdParam = sp.get("branchId")?.trim() || "";
  const branchIdFilter =
    branchIdParam && Number.isInteger(Number(branchIdParam)) ? Number(branchIdParam) : null;

  const logs = await prisma.attendanceAuditLog.findMany({
    include: {
      actor: {
        select: { id: true, empCode: true, fullName: true, role: true },
      },
      record: {
        include: {
          user: {
            select: { id: true, empCode: true, fullName: true, department: true },
          },
          actualBranch: true,
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 500,
  });

  // Lookup map for deleted records' users & branches
  const [users, branches] = await Promise.all([
    prisma.user.findMany({
      select: { id: true, empCode: true, fullName: true, department: true },
    }),
    prisma.branch.findMany(),
  ]);
  const userMap = new Map(users.map((u) => [u.id, u]));
  const branchMap = new Map(branches.map((b) => [b.id, b]));

  const enriched = logs
    .map((log) => {
      const newObj = safeParseJson(log.newData);
      const oldObj = safeParseJson(log.oldData);
      const snap = newObj ?? oldObj;

      const workDate = log.record?.workDate ?? snap?.workDate ?? "";
      const source = log.record?.source ?? snap?.source ?? (log.action === "DELETE" ? "ADMIN_MANUAL" : "");
      const branchId = log.record?.actualBranchId ?? snap?.actualBranchId ?? null;
      const targetUser =
        log.record?.user ?? (snap?.userId ? userMap.get(snap.userId) ?? null : null);
      const targetBranch =
        log.record?.actualBranch ?? (branchId ? branchMap.get(branchId) ?? null : null);

      return {
        id: log.id,
        recordId: log.recordId,
        action: log.action,
        workDate,
        source,
        branchId,
        targetUser,
        targetBranch,
        actor: log.actor,
        operatorName: log.operatorName ?? log.actor.fullName,
        reason: log.reason ?? null,
        ipAddress: log.ipAddress ?? null,
        userAgent: log.userAgent ?? null,
        oldData: oldObj,
        newData: newObj,
        createdAt: log.createdAt,
      };
    })
    .filter((entry) => {
      if (month && /^\d{4}-\d{2}$/.test(month) && !entry.workDate.startsWith(`${month}-`)) {
        return false;
      }
      if (sourceFilter && entry.source !== sourceFilter) {
        return false;
      }
      if (branchIdFilter !== null && entry.branchId !== branchIdFilter) {
        return false;
      }
      return true;
    });

  return NextResponse.json(enriched);
}
