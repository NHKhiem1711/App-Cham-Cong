import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

const updateBranchSchema = z.object({
  code: z.string().min(1).max(30).optional(),
  name: z.string().min(1).max(120).optional(),
  address: z.string().nullable().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  radiusMeters: z.number().int().min(10).max(50000).optional(),
  wifiSsid: z.string().nullable().optional(),
  allowedIps: z.string().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
});

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const branchId = Number(id);
  if (!Number.isInteger(branchId) || branchId <= 0) {
    return NextResponse.json({ error: "ID chi nhánh không hợp lệ" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = updateBranchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu cập nhật không hợp lệ" },
        { status: 400 }
      );
    }

    const existing = await prisma.branch.findUnique({ where: { id: branchId } });
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy chi nhánh" }, { status: 404 });
    }

    if (parsed.data.code && parsed.data.code.trim() !== existing.code) {
      const dup = await prisma.branch.findUnique({
        where: { code: parsed.data.code.trim() },
      });
      if (dup) {
        return NextResponse.json({ error: "Mã chi nhánh đã tồn tại" }, { status: 400 });
      }
    }

    const updated = await prisma.branch.update({
      where: { id: branchId },
      data: parsed.data,
    });
    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Không thể cập nhật chi nhánh" }, { status: 400 });
  }
}
