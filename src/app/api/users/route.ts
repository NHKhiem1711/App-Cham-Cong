import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireAdmin, sanitizeUser } from "@/lib/auth";
import { matchesUserSearch } from "@/lib/search-utils";

export const dynamic = "force-dynamic";

const createUserSchema = z.object({
  empCode: z.string().min(1, "Mã nhân viên bắt buộc").max(30),
  fullName: z.string().min(1, "Họ tên bắt buộc").max(120),
  email: z.string().email("Email không hợp lệ").nullable().optional().or(z.literal("")),
  password: z.string().min(4).nullable().optional().or(z.literal("")),
  role: z.enum(["ADMIN", "EMPLOYEE"]).default("EMPLOYEE"),
  department: z.string().min(1, "Bộ phận bắt buộc").max(100),
  position: z.string().max(120).nullable().optional(),
  phone: z.string().max(30).nullable().optional(),
  address: z.string().max(255).nullable().optional(),
  dateOfBirth: z.string().max(20).nullable().optional(),
  joinDate: z.string().max(20).nullable().optional(),
  defaultBranchId: z.number().int().positive(),
  defaultShiftId: z.number().int().positive(),
  canUseApp: z.boolean().default(true),
  dailyWage: z.number().int().min(0).default(380000),
  insuranceSalary: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

  const sp = req.nextUrl.searchParams;
  const search = sp.get("search")?.trim() || "";
  const branchIdParam = sp.get("branchId")?.trim() || "";
  const department = sp.get("department")?.trim() || "";
  const canUseAppParam = sp.get("canUseApp")?.trim() || "";
  const approvalStatusParam = sp.get("approvalStatus")?.trim() || "";

  const where: Record<string, unknown> = {};
  if (branchIdParam && Number.isInteger(Number(branchIdParam))) {
    where.defaultBranchId = Number(branchIdParam);
  }
  if (department) {
    where.department = department;
  }
  if (canUseAppParam === "true") where.canUseApp = true;
  if (canUseAppParam === "false") where.canUseApp = false;
  if (approvalStatusParam) where.approvalStatus = approvalStatusParam;

  const rawUsers = await prisma.user.findMany({
    where,
    include: {
      defaultBranch: true,
      defaultShift: true,
    },
    orderBy: { id: "asc" },
  });

  const users = search
    ? rawUsers.filter((u) => matchesUserSearch(u, search))
    : rawUsers;

  return NextResponse.json(users.map(sanitizeUser));
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu nhân sự không hợp lệ" },
        { status: 400 }
      );
    }

    const empCode = parsed.data.empCode.trim();
    const email = parsed.data.email ? parsed.data.email.trim().toLowerCase() : null;

    const existingCode = await prisma.user.findUnique({ where: { empCode } });
    if (existingCode) {
      return NextResponse.json({ error: `Mã nhân viên ${empCode} đã tồn tại` }, { status: 400 });
    }

    if (email) {
      const existingEmail = await prisma.user.findUnique({ where: { email } });
      if (existingEmail) {
        return NextResponse.json({ error: `Email ${email} đã tồn tại` }, { status: 400 });
      }
    }

    const passwordHash = parsed.data.password
      ? await hashPassword(parsed.data.password)
      : null;

    const user = await prisma.user.create({
      data: {
        empCode,
        fullName: parsed.data.fullName.trim(),
        email,
        passwordHash,
        role: parsed.data.role,
        department: parsed.data.department.trim(),
        position: parsed.data.position?.trim() || null,
        phone: parsed.data.phone?.trim() || null,
        address: parsed.data.address?.trim() || null,
        dateOfBirth: parsed.data.dateOfBirth || null,
        joinDate: parsed.data.joinDate || null,
        defaultBranchId: parsed.data.defaultBranchId,
        defaultShiftId: parsed.data.defaultShiftId,
        canUseApp: parsed.data.canUseApp,
        dailyWage: parsed.data.dailyWage,
        insuranceSalary: parsed.data.insuranceSalary,
        isActive: parsed.data.isActive,
      },
      include: {
        defaultBranch: true,
        defaultShift: true,
      },
    });

    return NextResponse.json(sanitizeUser(user), { status: 201 });
  } catch {
    return NextResponse.json({ error: "Không thể tạo nhân sự" }, { status: 400 });
  }
}
