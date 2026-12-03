import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const singleUpsertSchema = z.object({
  userId: z.number().int().positive(),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có định dạng YYYY-MM-DD"),
  statusCode: z.enum(["X", "X/2", "P", "KL", "T"]),
  checkInTime: z.string().regex(timeRegex).nullable().optional().or(z.literal("")),
  checkOutTime: z.string().regex(timeRegex).nullable().optional().or(z.literal("")),
  otHours: z.number().min(0).max(24).default(0),
  actualBranchId: z.number().int().positive(),
  note: z.string().max(500).nullable().optional(),
});

export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;
  const admin = auth.user;

  try {
    const body = await req.json();
    const parsed = singleUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu chấm công không hợp lệ" },
        { status: 400 }
      );
    }

    const { userId, workDate, statusCode, otHours, actualBranchId, note } = parsed.data;
    const checkInTime = parsed.data.checkInTime || null;
    const checkOutTime = parsed.data.checkOutTime || null;

    const saved = await prisma.$transaction(async (tx) => {
      const existing = await tx.attendanceRecord.findUnique({
        where: { userId_workDate: { userId, workDate } },
      });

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
          include: { actualBranch: true },
        });

        await tx.attendanceAuditLog.create({
          data: {
            recordId: updated.id,
            action: "UPDATE",
            oldData: JSON.stringify(existing),
            newData: JSON.stringify(updated),
            actorId: admin.id,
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
        include: { actualBranch: true },
      });

      await tx.attendanceAuditLog.create({
        data: {
          recordId: created.id,
          action: "CREATE",
          oldData: null,
          newData: JSON.stringify(created),
          actorId: admin.id,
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

  const sp = req.nextUrl.searchParams;
  const userId = Number(sp.get("userId"));
  const workDate = sp.get("workDate") || "";

  if (!Number.isInteger(userId) || userId <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(workDate)) {
    return NextResponse.json(
      { error: "Thiếu userId hoặc workDate (YYYY-MM-DD) hợp lệ" },
      { status: 400 }
    );
  }

  const existing = await prisma.attendanceRecord.findUnique({
    where: { userId_workDate: { userId, workDate } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Không tìm thấy bản ghi chấm công để xóa" }, { status: 404 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.attendanceAuditLog.create({
      data: {
        recordId: null,
        action: "DELETE",
        oldData: JSON.stringify(existing),
        newData: null,
        actorId: admin.id,
      },
    });

    await tx.attendanceRecord.delete({
      where: { id: existing.id },
    });
  });

  return NextResponse.json({ deleted: true });
}
