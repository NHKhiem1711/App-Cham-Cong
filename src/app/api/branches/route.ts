import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAuth } from "@/lib/auth";

const createBranchSchema = z.object({
  code: z.string().min(1, "Mã chi nhánh bắt buộc").max(30),
  name: z.string().min(1, "Tên chi nhánh bắt buộc").max(120),
  address: z.string().nullable().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  radiusMeters: z.number().int().min(10).max(50000).default(100),
  wifiSsid: z.string().nullable().optional(),
  allowedIps: z.string().max(500).nullable().optional(),
  isActive: z.boolean().default(true),
});

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  const branches = await prisma.branch.findMany({
    orderBy: { id: "asc" },
  });
  return NextResponse.json(branches);
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const parsed = createBranchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu chi nhánh không hợp lệ" },
        { status: 400 }
      );
    }

    const existing = await prisma.branch.findUnique({
      where: { code: parsed.data.code.trim() },
    });
    if (existing) {
      return NextResponse.json(
        { error: `Mã chi nhánh ${parsed.data.code} đã tồn tại` },
        { status: 400 }
      );
    }

    const branch = await prisma.branch.create({
      data: {
        ...parsed.data,
        code: parsed.data.code.trim(),
        name: parsed.data.name.trim(),
      },
    });
    return NextResponse.json(branch, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Không thể tạo chi nhánh" }, { status: 400 });
  }
}
