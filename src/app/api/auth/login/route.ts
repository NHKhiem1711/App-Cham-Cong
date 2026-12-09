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
import { extractDeviceSummary } from "@/lib/request-meta";

const loginSchema = z
  .object({
    identifier: z.string().trim().optional(),
    email: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    password: z.string().min(1, "Vui lòng nhập mật khẩu"),
    deviceId: z.string().trim().min(6).max(120).optional(),
    deviceName: z.string().trim().max(120).optional(),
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
        where: { phone: normalizedPhone },
        include: { defaultBranch: true, defaultShift: true },
      });
    }

    if (!user || !user.passwordHash) {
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

    if (user.approvalStatus === "PENDING") {
      return NextResponse.json(
        {
          error:
            "Tài khoản của bạn đang chờ Quản trị viên / HR duyệt. Vui lòng liên hệ phòng nhân sự để kích hoạt.",
          pendingApproval: true,
        },
        { status: 403 }
      );
    }

    if (user.approvalStatus === "REJECTED") {
      return NextResponse.json(
        { error: "Yêu cầu đăng ký tài khoản của bạn đã bị từ chối." },
        { status: 403 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { error: "Tài khoản của bạn đã bị tạm khóa bởi Quản trị viên." },
        { status: 403 }
      );
    }

    // 1 Account = 1 Device binding for EMPLOYEE accounts (anti-buddy-punching)
    const incomingDeviceId = parsed.data.deviceId;
    if (user.role === "EMPLOYEE" && incomingDeviceId) {
      if (user.boundDeviceId && user.boundDeviceId !== incomingDeviceId) {
        return NextResponse.json(
          {
            error: `Tài khoản này đã được gắn cố định với thiết bị khác (${
              user.boundDeviceName || "thiết bị đã đăng ký"
            }). Nếu bạn đổi điện thoại, vui lòng báo Quản trị viên gỡ khóa thiết bị.`,
            deviceMismatch: true,
          },
          { status: 403 }
        );
      }

      if (!user.boundDeviceId) {
        // Ensure no other active employee already owns this same physical device
        const otherOwner = await prisma.user.findFirst({
          where: {
            id: { not: user.id },
            role: "EMPLOYEE",
            isActive: true,
            boundDeviceId: incomingDeviceId,
          },
          select: { id: true, empCode: true, fullName: true },
        });
        if (otherOwner) {
          return NextResponse.json(
            {
              error: `Thiết bị này đã được gắn với tài khoản ${otherOwner.empCode} (${otherOwner.fullName}). Không được dùng chung 1 điện thoại để chấm công hộ.`,
              deviceAlreadyBound: true,
            },
            { status: 403 }
          );
        }

        const deviceLabel = parsed.data.deviceName || extractDeviceSummary(req);
        user = await prisma.user.update({
          where: { id: user.id },
          data: {
            boundDeviceId: incomingDeviceId,
            boundDeviceName: deviceLabel,
            boundAt: new Date(),
          },
          include: { defaultBranch: true, defaultShift: true },
        });
      }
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
