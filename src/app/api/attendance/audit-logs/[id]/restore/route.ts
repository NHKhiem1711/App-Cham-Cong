import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { extractClientIp, extractDeviceSummary } from "@/lib/request-meta";
import { checkPeriodLockedResponse } from "@/lib/payroll-lock";

const restoreSchema = z.object({
  operatorName: z.string().max(120).nullable().optional(),
  reason: z.string().trim().min(3, "Vui lòng nhập lý do khôi phục (tối thiểu 3 ký tự)").max(500),
});

interface SnapshotRecord {
  userId: number;
  workDate: string;
  actualBranchId: number;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  statusCode: string;
  otHours?: number;
  lateMinutes?: number;
  source?: string;
  recordedById?: number;
  gpsLat?: number | null;
  gpsLng?: number | null;
  photoUrl?: string | null;
  note?: string | null;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;
  const admin = auth.user;

  const { id } = await context.params;
  const logId = Number(id);
  if (!Number.isInteger(logId) || logId <= 0) {
    return NextResponse.json({ error: "ID nhật ký không hợp lệ" }, { status: 400 });
  }

  const ipAddress = extractClientIp(req);
  const userAgent = extractDeviceSummary(req);

  try {
    const body = await req.json();
    const parsed = restoreSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu khôi phục không hợp lệ" },
        { status: 400 }
      );
    }

    const log = await prisma.attendanceAuditLog.findUnique({ where: { id: logId } });
    if (!log || !log.oldData) {
      return NextResponse.json(
        { error: "Không tìm thấy dữ liệu cũ (oldData) để khôi phục từ dòng nhật ký này" },
        { status: 404 }
      );
    }

    const snap = JSON.parse(log.oldData) as SnapshotRecord;
    if (!snap.userId || !snap.workDate || !snap.actualBranchId || !snap.statusCode) {
      return NextResponse.json(
        { error: "Dữ liệu cũ trong nhật ký không đầy đủ để khôi phục" },
        { status: 400 }
      );
    }

    const lockErr = await checkPeriodLockedResponse(snap.workDate);
    if (lockErr) return lockErr;

    const resolvedOperatorName = parsed.data.operatorName?.trim() || admin.fullName;

    // Validate recordedById still exists, fallback to current admin
    let targetRecordedById = snap.recordedById ?? admin.id;
    const originalRecorder = await prisma.user.findUnique({
      where: { id: targetRecordedById },
      select: { id: true },
    });
    if (!originalRecorder) {
      targetRecordedById = admin.id;
    }

    const restored = await prisma.$transaction(async (tx) => {
      const current = await tx.attendanceRecord.findUnique({
        where: { userId_workDate: { userId: snap.userId, workDate: snap.workDate } },
      });

      const restoreFields = {
        actualBranchId: snap.actualBranchId,
        checkInTime: snap.checkInTime ?? null,
        checkOutTime: snap.checkOutTime ?? null,
        statusCode: snap.statusCode,
        otHours: Number(snap.otHours) || 0,
        lateMinutes: Number(snap.lateMinutes) || 0,
        source: snap.source || "ADMIN_MANUAL",
        recordedById: targetRecordedById,
        gpsLat: snap.gpsLat ?? null,
        gpsLng: snap.gpsLng ?? null,
        photoUrl: snap.photoUrl ?? null,
        note: snap.note ?? null,
      };

      const saved = current
        ? await tx.attendanceRecord.update({
            where: { id: current.id },
            data: restoreFields,
            include: { actualBranch: true },
          })
        : await tx.attendanceRecord.create({
            data: {
              userId: snap.userId,
              workDate: snap.workDate,
              ...restoreFields,
            },
            include: { actualBranch: true },
          });

      await tx.attendanceAuditLog.create({
        data: {
          recordId: saved.id,
          action: "RESTORE",
          oldData: current ? JSON.stringify(current) : null,
          newData: JSON.stringify(saved),
          actorId: admin.id,
          operatorName: resolvedOperatorName,
          reason: `Khôi phục từ log #${log.id}: ${parsed.data.reason}`,
          ipAddress,
          userAgent,
        },
      });

      return saved;
    });

    return NextResponse.json(restored);
  } catch {
    return NextResponse.json({ error: "Không thể khôi phục bản ghi chấm công" }, { status: 400 });
  }
}
