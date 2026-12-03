import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  AUTH_COOKIE_NAME,
  hashPassword,
  sanitizeUser,
  signToken,
} from "@/lib/auth";
import { generateNextEmpCode, normalizeVietnamPhone } from "@/lib/phone-utils";
import { getVietnamDateParts } from "@/lib/time-utils";

const registerPhoneSchema = z.object({
  fullName: z.string().min(2, "Họ tên phải từ 2 ký tự trở lên").max(120),
  phone: z.string().min(1, "Vui lòng nhập số điện thoại"),
  otpCode: z.string().regex(/^\d{6}$/, "Mã OTP phải gồm đúng 6 chữ số"),
  password: z.string().min(6, "Mật khẩu phải từ 6 ký tự trở lên").max(100),
  department: z.string().max(100).optional(),
  branchId: z.number().int().positive().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = registerPhoneSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Thông tin đăng ký không hợp lệ" },
        { status: 400 }
      );
    }

    const phone = normalizeVietnamPhone(parsed.data.phone);
    if (!phone) {
      return NextResponse.json(
        { error: "Số điện thoại không hợp lệ" },
        { status: 400 }
      );
    }

    const existingUser = await prisma.user.findFirst({ where: { phone } });
    if (existingUser) {
      return NextResponse.json(
        { error: "Số điện thoại này đã có tài khoản trên hệ thống" },
        { status: 400 }
      );
    }

    const validOtp = await prisma.otpCode.findFirst({
      where: {
        phone,
        code: parsed.data.otpCode,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { id: "desc" },
    });

    if (!validOtp) {
      return NextResponse.json(
        { error: "Mã OTP không chính xác hoặc đã hết hạn" },
        { status: 400 }
      );
    }

    const targetBranch = parsed.data.branchId
      ? await prisma.branch.findUnique({ where: { id: parsed.data.branchId } })
      : await prisma.branch.findFirst({ where: { isActive: true }, orderBy: { id: "asc" } });

    const defaultShift = await prisma.workShift.findFirst({ orderBy: { id: "asc" } });
    if (!targetBranch || !defaultShift) {
      return NextResponse.json(
        { error: "Hệ thống chưa cấu hình chi nhánh hoặc ca làm việc" },
        { status: 400 }
      );
    }

    const [empCode, passwordHash] = await Promise.all([
      generateNextEmpCode("NV"),
      hashPassword(parsed.data.password),
    ]);

    const user = await prisma.$transaction(async (tx) => {
      await tx.otpCode.update({
        where: { id: validOtp.id },
        data: { usedAt: new Date() },
      });

      return tx.user.create({
        data: {
          empCode,
          fullName: parsed.data.fullName.trim(),
          phone,
          email: null,
          passwordHash,
          role: "EMPLOYEE",
          department: parsed.data.department?.trim() || "Văn phòng & XNK",
          position: "Nhân viên",
          joinDate: getVietnamDateParts().workDate,
          defaultBranchId: targetBranch.id,
          defaultShiftId: defaultShift.id,
          canUseApp: true,
          dailyWage: 380000,
          isActive: true,
        },
        include: { defaultBranch: true, defaultShift: true },
      });
    });

    const token = await signToken({
      userId: user.id,
      role: "EMPLOYEE",
      empCode: user.empCode,
      fullName: user.fullName,
      canUseApp: user.canUseApp,
    });

    const response = NextResponse.json(
      { user: sanitizeUser(user), accessToken: token },
      { status: 201 }
    );

    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    return response;
  } catch {
    return NextResponse.json({ error: "Không thể hoàn tất đăng ký" }, { status: 400 });
  }
}
