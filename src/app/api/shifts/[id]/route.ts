import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const updateShiftSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  startTime: z.string().regex(timeRegex).optional(),
  endTime: z.string().regex(timeRegex).optional(),
  breakMinutes: z.number().int().min(0).max(240).optional(),
  graceLateMinutes: z.number().int().min(0).max(120).optional(),
  standardHours: z.number().positive().max(24).optional(),
});

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const shiftId = Number(id);
  if (!Number.isInteger(shiftId) || shiftId <= 0) {
    return NextResponse.json({ error: "ID ca làm việc không hợp lệ" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = updateShiftSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu cập nhật không hợp lệ" },
        { status: 400 }
      );
    }

    const existing = await prisma.workShift.findUnique({ where: { id: shiftId } });
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy ca làm việc" }, { status: 404 });
    }

    const updated = await prisma.workShift.update({
      where: { id: shiftId },
      data: parsed.data,
    });
    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Không thể cập nhật ca làm việc" }, { status: 400 });
  }
}
