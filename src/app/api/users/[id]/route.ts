import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireAdmin, sanitizeUser } from "@/lib/auth";

const updateUserSchema = z.object({
  empCode: z.string().min(1).max(30).optional(),
  fullName: z.string().min(1).max(120).optional(),
  email: z.string().email().nullable().optional().or(z.literal("")),
  password: z.string().min(4).optional().or(z.literal("")),
  role: z.enum(["ADMIN", "EMPLOYEE"]).optional(),
  department: z.string().min(1).max(100).optional(),
  position: z.string().max(120).nullable().optional(),
  phone: z.string().max(30).nullable().optional(),
  address: z.string().max(255).nullable().optional(),
  dateOfBirth: z.string().max(20).nullable().optional(),
  joinDate: z.string().max(20).nullable().optional(),
  defaultBranchId: z.number().int().positive().optional(),
  defaultShiftId: z.number().int().positive().optional(),
  canUseApp: z.boolean().optional(),
  dailyWage: z.number().int().min(0).optional(),
  insuranceSalary: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const userId = Number(id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return NextResponse.json({ error: "ID nhân sự không hợp lệ" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu cập nhật không hợp lệ" },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy nhân sự" }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};
    if (parsed.data.empCode !== undefined) updateData.empCode = parsed.data.empCode.trim();
    if (parsed.data.fullName !== undefined) updateData.fullName = parsed.data.fullName.trim();
    if (parsed.data.email !== undefined) {
      updateData.email = parsed.data.email ? parsed.data.email.trim().toLowerCase() : null;
    }
    if (parsed.data.password) {
      updateData.passwordHash = await hashPassword(parsed.data.password);
    }
    if (parsed.data.role !== undefined) updateData.role = parsed.data.role;
    if (parsed.data.department !== undefined) updateData.department = parsed.data.department.trim();
    if (parsed.data.position !== undefined) updateData.position = parsed.data.position?.trim() || null;
    if (parsed.data.phone !== undefined) updateData.phone = parsed.data.phone?.trim() || null;
    if (parsed.data.address !== undefined) updateData.address = parsed.data.address?.trim() || null;
    if (parsed.data.dateOfBirth !== undefined) updateData.dateOfBirth = parsed.data.dateOfBirth || null;
    if (parsed.data.joinDate !== undefined) updateData.joinDate = parsed.data.joinDate || null;
    if (parsed.data.defaultBranchId !== undefined) {
      updateData.defaultBranchId = parsed.data.defaultBranchId;
    }
    if (parsed.data.defaultShiftId !== undefined) {
      updateData.defaultShiftId = parsed.data.defaultShiftId;
    }
    if (parsed.data.canUseApp !== undefined) updateData.canUseApp = parsed.data.canUseApp;
    if (parsed.data.dailyWage !== undefined) updateData.dailyWage = parsed.data.dailyWage;
    if (parsed.data.insuranceSalary !== undefined) updateData.insuranceSalary = parsed.data.insuranceSalary;
    if (parsed.data.isActive !== undefined) updateData.isActive = parsed.data.isActive;

    const updated = await prisma.user.update({
      where: { id: userId },
      data: updateData,
      include: {
        defaultBranch: true,
        defaultShift: true,
      },
    });

    return NextResponse.json(sanitizeUser(updated));
  } catch {
    return NextResponse.json({ error: "Không thể cập nhật nhân sự" }, { status: 400 });
  }
}
