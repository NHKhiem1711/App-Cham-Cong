import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

interface RecordSnapshot {
  workDate?: string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  statusCode?: string;
  actualBranchId?: number;
  photoUrl?: string | null;
  note?: string | null;
  source?: string;
}

function parseSnap(raw: string | null): RecordSnapshot | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as RecordSnapshot;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

  const sp = req.nextUrl.searchParams;
  const sinceIdRaw = sp.get("sinceId");
  const sinceId =
    sinceIdRaw && Number.isInteger(Number(sinceIdRaw)) && Number(sinceIdRaw) > 0
      ? Number(sinceIdRaw)
      : 0;

  const limitRaw = Number(sp.get("limit") ?? 25);
  const limit = Number.isInteger(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 50) : 25;

  const logs = await prisma.attendanceAuditLog.findMany({
    where: {
      actor: { role: "EMPLOYEE" },
      action: { in: ["CREATE", "UPDATE"] },
      ...(sinceId > 0 ? { id: { gt: sinceId } } : {}),
    },
    include: {
      actor: {
        select: { id: true, empCode: true, fullName: true, department: true },
      },
      record: {
        include: {
          actualBranch: true,
        },
      },
    },
    orderBy: { id: "desc" },
    take: limit,
  });

  const branches = await prisma.branch.findMany();
  const branchMap = new Map(branches.map((b) => [b.id, b.name]));

  const items = logs
    .map((log) => {
      const snap = parseSnap(log.newData);
      if (snap?.source && snap.source !== "APP") return null;

      const type = log.action === "CREATE" ? "CHECK_IN" : "CHECK_OUT";
      const time =
        type === "CHECK_IN"
          ? snap?.checkInTime ?? log.record?.checkInTime ?? ""
          : snap?.checkOutTime ?? log.record?.checkOutTime ?? "";

      const branchName =
        log.record?.actualBranch?.name ??
        (snap?.actualBranchId ? branchMap.get(snap.actualBranchId) ?? "" : "");

      return {
        id: log.id,
        type,
        empCode: log.actor.empCode,
        employeeName: log.actor.fullName,
        department: log.actor.department,
        branchName,
        workDate: snap?.workDate ?? log.record?.workDate ?? "",
        time,
        statusCode: snap?.statusCode ?? log.record?.statusCode ?? "X",
        photoUrl: snap?.photoUrl ?? log.record?.photoUrl ?? null,
        note: snap?.note ?? log.record?.note ?? null,
        createdAt: log.createdAt,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const latestId = items.length > 0 ? items[0].id : sinceId;

  return NextResponse.json(
    { latestId, items },
    { headers: { "Cache-Control": "no-store" } }
  );
}
