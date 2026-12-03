import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  AUTH_COOKIE_NAME,
  sanitizeUser,
  signToken,
  verifyPassword,
} from "@/lib/auth";
import { normalizeVietnamPhone } from "@/lib/phone-utils";

const loginSchema = z
  .object({
    identifier: z.string().trim().optional(),
    email: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    password: z.string().min(1, "Vui lòng nhập mật khẩu"),
  })
  .refine(
    (d) => Boolean(d.identifier || d.email || d.phone),
    "Vui lòng nhập email hoặc số điện thoại"
  );

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu đăng nhập không hợp lệ" },
        { status: 400 }
      );
    }

    const rawId = (
      parsed.data.identifier ||
      parsed.data.email ||
      parsed.data.phone ||
      ""
    ).trim();

    let user = null;
    if (rawId.includes("@")) {
      user = await prisma.user.findUnique({
        where: { email: rawId.toLowerCase() },
        include: { defaultBranch: true, defaultShift: true },
      });
    } else {
      const normalizedPhone = normalizeVietnamPhone(rawId);
      if (!normalizedPhone) {
        return NextResponse.json(
          { error: "Email hoặc số điện thoại không hợp lệ" },
          { status: 400 }
        );
      }
      user = await prisma.user.findFirst({
        where: { phone: normalizedPhone, isActive: true },
        include: { defaultBranch: true, defaultShift: true },
      });
    }

    if (!user || !user.passwordHash || !user.isActive) {
      return NextResponse.json(
        { error: "Tài khoản hoặc mật khẩu không chính xác" },
        { status: 401 }
      );
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Tài khoản hoặc mật khẩu không chính xác" },
        { status: 401 }
      );
    }

    const token = await signToken({
      userId: user.id,
      role: user.role === "ADMIN" ? "ADMIN" : "EMPLOYEE",
      empCode: user.empCode,
      fullName: user.fullName,
      canUseApp: user.canUseApp,
    });

    const response = NextResponse.json({
      user: sanitizeUser(user),
      accessToken: token,
    });

    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    return response;
  } catch {
    return NextResponse.json({ error: "Lỗi xử lý đăng nhập" }, { status: 400 });
  }
}
