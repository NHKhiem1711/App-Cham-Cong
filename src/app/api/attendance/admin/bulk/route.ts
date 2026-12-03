import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

const bulkSchema = z.object({
  userIds: z.array(z.number().int().positive()).min(1, "Vui lòng chọn ít nhất 1 nhân sự"),
  workDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có định dạng YYYY-MM-DD"),
  actualBranchId: z.number().int().positive().nullable().optional(),
  statusCode: z.enum(["X", "X/2", "P", "KL"]),
  note: z.string().max(500).nullable().optional(),
  overwrite: z.boolean().default(false),
});

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;
  const admin = auth.user;

  try {
    const body = await req.json();
    const parsed = bulkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu chấm hàng loạt không hợp lệ" },
        { status: 400 }
      );
    }

    const { userIds, workDate, actualBranchId, statusCode, note, overwrite } = parsed.data;
    const uniqueUserIds = Array.from(new Set(userIds));

    const result = await prisma.$transaction(async (tx) => {
      const users = await tx.user.findMany({
        where: { id: { in: uniqueUserIds }, isActive: true },
        include: { defaultShift: true },
      });

      const existingRecords = await tx.attendanceRecord.findMany({
        where: {
          userId: { in: users.map((u) => u.id) },
          workDate,
        },
      });
      const existingMap = new Map(existingRecords.map((r) => [r.userId, r]));

      let createdCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;
      const savedRecords = [];

      for (const user of users) {
        const existing = existingMap.get(user.id);
        if (existing && !overwrite) {
          skippedCount++;
          continue;
        }

        const isLeave = statusCode === "P" || statusCode === "KL";
        const checkInTime = isLeave ? null : user.defaultShift.startTime;
        const checkOutTime = isLeave ? null : user.defaultShift.endTime;
        const targetBranchId = actualBranchId ?? user.defaultBranchId;

        if (existing) {
          const updated = await tx.attendanceRecord.update({
            where: { id: existing.id },
            data: {
              actualBranchId: targetBranchId,
              checkInTime,
              checkOutTime,
              statusCode,
              otHours: 0,
              lateMinutes: 0,
              source: "ADMIN_MANUAL",
              recordedById: admin.id,
              note: note?.trim() || null,
            },
          });

          await tx.attendanceAuditLog.create({
            data: {
              recordId: updated.id,
              action: "BULK_CREATE",
              oldData: JSON.stringify(existing),
              newData: JSON.stringify(updated),
              actorId: admin.id,
            },
          });

          updatedCount++;
          savedRecords.push(updated);
        } else {
          const created = await tx.attendanceRecord.create({
            data: {
              userId: user.id,
              workDate,
              actualBranchId: targetBranchId,
              checkInTime,
              checkOutTime,
              statusCode,
              otHours: 0,
              lateMinutes: 0,
              source: "ADMIN_MANUAL",
              recordedById: admin.id,
              note: note?.trim() || null,
            },
          });

          await tx.attendanceAuditLog.create({
            data: {
              recordId: created.id,
              action: "BULK_CREATE",
              oldData: null,
              newData: JSON.stringify(created),
              actorId: admin.id,
            },
          });

          createdCount++;
          savedRecords.push(created);
        }
      }

      return { createdCount, updatedCount, skippedCount, records: savedRecords };
    });

    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ error: "Không thể thực hiện chấm công hàng loạt" }, { status: 400 });
  }
}
