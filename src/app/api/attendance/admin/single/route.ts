import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import {
  extractClientIp,
  extractDeviceSummary,
  isFutureWorkDate,
  isStatusAllowedForFutureDate,
} from "@/lib/request-meta";
import { checkPeriodLockedResponse } from "@/lib/payroll-lock";

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const singleUpsertSchema = z.object({
  userId: z.number().int().positive(),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có định dạng YYYY-MM-DD"),
  statusCode: z.enum(["X", "X/2", "P", "KL", "T", "L2", "L2/2"]),
  checkInTime: z.string().regex(timeRegex).nullable().optional().or(z.literal("")),
  checkOutTime: z.string().regex(timeRegex).nullable().optional().or(z.literal("")),
  otHours: z.number().min(0).max(24).default(0),
  actualBranchId: z.number().int().positive(),
  note: z.string().max(500).nullable().optional(),
  operatorName: z.string().max(120).nullable().optional(),
  editReason: z.string().max(500).nullable().optional(),
  expectedUpdatedAt: z.string().nullable().optional(),
});

export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;
  const admin = auth.user;

  const ipAddress = extractClientIp(req);
  const userAgent = extractDeviceSummary(req);

  try {
    const body = await req.json();
    const parsed = singleUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu chấm công không hợp lệ" },
        { status: 400 }
      );
    }

    const {
      userId,
      workDate,
      statusCode,
      otHours,
      actualBranchId,
      note,
      expectedUpdatedAt,
    } = parsed.data;

    const lockErr = await checkPeriodLockedResponse(workDate);
    if (lockErr) return lockErr;

    if (isFutureWorkDate(workDate) && !isStatusAllowedForFutureDate(statusCode)) {
      return NextResponse.json(
        {
          error: `Không thể chấm công đi làm (${statusCode}) cho ngày tương lai (${workDate}). Ngày tương lai chỉ cho phép nhập trước nghỉ phép (P) hoặc nghỉ không lương (KL).`,
        },
        { status: 400 }
      );
    }

    const checkInTime = parsed.data.checkInTime || null;
    const checkOutTime = parsed.data.checkOutTime || null;
    const resolvedOperatorName = parsed.data.operatorName?.trim() || admin.fullName;
    const explicitReason = parsed.data.editReason?.trim() || null;

    const existing = await prisma.attendanceRecord.findUnique({
      where: { userId_workDate: { userId, workDate } },
      include: {
        recordedBy: {
          select: { id: true, empCode: true, fullName: true, role: true },
        },
      },
    });

    if (existing) {
      // Optimistic lock check to prevent silent overwrites when 2 admins edit concurrently
      if (expectedUpdatedAt && existing.updatedAt.toISOString() !== expectedUpdatedAt) {
        const updatedTimeLabel = existing.updatedAt.toLocaleTimeString("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        return NextResponse.json(
          {
            error: `Bản ghi vừa được ${existing.recordedBy.fullName} (${existing.recordedBy.empCode}) cập nhật lúc ${updatedTimeLabel}. Vui lòng tải lại để xem dữ liệu mới nhất trước khi sửa.`,
            conflict: true,
          },
          { status: 409 }
        );
      }

      // Require explicit reason when overwriting another admin's or employee App's record
      const isOverwritingOtherRecorder =
        existing.recordedById !== admin.id || existing.source === "APP";
      if (isOverwritingOtherRecorder && (!explicitReason || explicitReason.length < 3)) {
        const sourceLabel =
          existing.source === "APP"
            ? `App nhân viên (${existing.recordedBy.fullName})`
            : `Admin khác (${existing.recordedBy.fullName})`;
        return NextResponse.json(
          {
            error: `Bản ghi này đã được ${sourceLabel} chấm trước đó. Vui lòng nhập lý do chỉnh sửa (tối thiểu 3 ký tự) để lưu vết đối chiếu.`,
          },
          { status: 400 }
        );
      }
    }

    const auditReason = explicitReason || note?.trim() || null;

    const saved = await prisma.$transaction(async (tx) => {
      if (existing) {
        const updated = await tx.attendanceRecord.update({
          where: { id: existing.id },
          data: {
            statusCode,
            checkInTime,
            checkOutTime,
            otHours,
            actualBranchId,
            source: "ADMIN_MANUAL",
            recordedById: admin.id,
            note: note?.trim() || null,
          },
          include: {
            actualBranch: true,
            recordedBy: {
              select: { id: true, empCode: true, fullName: true, role: true },
            },
          },
        });

        await tx.attendanceAuditLog.create({
          data: {
            recordId: updated.id,
            action: "UPDATE",
            oldData: JSON.stringify(existing),
            newData: JSON.stringify(updated),
            actorId: admin.id,
            operatorName: resolvedOperatorName,
            reason: auditReason,
            ipAddress,
            userAgent,
          },
        });

        return updated;
      }

      const created = await tx.attendanceRecord.create({
        data: {
          userId,
          workDate,
          statusCode,
          checkInTime,
          checkOutTime,
          otHours,
          lateMinutes: 0,
          actualBranchId,
          source: "ADMIN_MANUAL",
          recordedById: admin.id,
          note: note?.trim() || null,
        },
        include: {
          actualBranch: true,
          recordedBy: {
            select: { id: true, empCode: true, fullName: true, role: true },
          },
        },
      });

      await tx.attendanceAuditLog.create({
        data: {
          recordId: created.id,
          action: "CREATE",
          oldData: null,
          newData: JSON.stringify(created),
          actorId: admin.id,
          operatorName: resolvedOperatorName,
          reason: auditReason,
          ipAddress,
          userAgent,
        },
      });

      return created;
    });

    return NextResponse.json(saved);
  } catch {
    return NextResponse.json({ error: "Không thể lưu bản ghi chấm công" }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;
  const admin = auth.user;

  const ipAddress = extractClientIp(req);
  const userAgent = extractDeviceSummary(req);

  const sp = req.nextUrl.searchParams;
  const userId = Number(sp.get("userId"));
  const workDate = sp.get("workDate") || "";
  const operatorName = sp.get("operatorName")?.trim() || admin.fullName;
  const reason = sp.get("reason")?.trim() || null;

  if (!Number.isInteger(userId) || userId <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(workDate)) {
    return NextResponse.json(
      { error: "Thiếu userId hoặc workDate (YYYY-MM-DD) hợp lệ" },
      { status: 400 }
    );
  }

  const lockErr = await checkPeriodLockedResponse(workDate);
  if (lockErr) return lockErr;

  const existing = await prisma.attendanceRecord.findUnique({
    where: { userId_workDate: { userId, workDate } },
    include: {
      recordedBy: {
        select: { id: true, empCode: true, fullName: true, role: true },
      },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy bản ghi chấm công để xóa" }, { status: 404 });
  }

  const isDeletingOtherRecorder =
    existing.recordedById !== admin.id || existing.source === "APP";
  if (isDeletingOtherRecorder && (!reason || reason.length < 3)) {
    const sourceLabel =
      existing.source === "APP"
        ? `App nhân viên (${existing.recordedBy.fullName})`
        : `Admin khác (${existing.recordedBy.fullName})`;
    return NextResponse.json(
      {
        error: `Bản ghi này do ${sourceLabel} chấm trước đó. Vui lòng nhập lý do xóa (tối thiểu 3 ký tự) để lưu vết đối chiếu.`,
      },
      { status: 400 }
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.attendanceAuditLog.create({
      data: {
        recordId: null,
        action: "DELETE",
        oldData: JSON.stringify(existing),
        newData: null,
        actorId: admin.id,
        operatorName,
        reason,
        ipAddress,
        userAgent,
      },
    });

    await tx.attendanceRecord.delete({
      where: { id: existing.id },
    });
  });

  return NextResponse.json({ deleted: true });
}
