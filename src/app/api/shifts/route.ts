import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAuth } from "@/lib/auth";

const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

const createShiftSchema = z.object({
  name: z.string().min(1, "Tên ca bắt buộc").max(100),
  startTime: z.string().regex(timeRegex, "Giờ vào phải có định dạng HH:MM"),
  endTime: z.string().regex(timeRegex, "Giờ ra phải có định dạng HH:MM"),
  breakMinutes: z.number().int().min(0).max(240).default(60),
  graceLateMinutes: z.number().int().min(0).max(120).default(10),
  standardHours: z.number().positive().max(24).default(8.0),
});

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  const shifts = await prisma.workShift.findMany({
    orderBy: { id: "asc" },
  });
  return NextResponse.json(shifts);
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const parsed = createShiftSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu ca làm việc không hợp lệ" },
        { status: 400 }
      );
    }

    const shift = await prisma.workShift.create({
      data: {
        ...parsed.data,
        name: parsed.data.name.trim(),
      },
    });
    return NextResponse.json(shift, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Không thể tạo ca làm việc" }, { status: 400 });
  }
}
