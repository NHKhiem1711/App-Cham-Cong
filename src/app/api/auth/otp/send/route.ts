import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { normalizeVietnamPhone } from "@/lib/phone-utils";

const sendOtpSchema = z.object({
  phone: z.string().min(1, "Vui lòng nhập số điện thoại"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = sendOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Số điện thoại không hợp lệ" },
        { status: 400 }
      );
    }

    const phone = normalizeVietnamPhone(parsed.data.phone);
    if (!phone) {
      return NextResponse.json(
        { error: "Số điện thoại Việt Nam phải gồm 10–11 chữ số (VD: 0901234567)" },
        { status: 400 }
      );
    }

    const existingUser = await prisma.user.findFirst({ where: { phone } });
    if (existingUser) {
      return NextResponse.json(
        { error: `Số điện thoại ${phone} đã được đăng ký tài khoản. Vui lòng đăng nhập.` },
        { status: 400 }
      );
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await prisma.otpCode.create({
      data: { phone, code, expiresAt },
    });

    // In local/test without SMS gateway, expose devOtp; NEVER expose in production
    const smsProviderConfigured = Boolean(process.env.SMS_API_KEY?.trim());
    const allowDevOtp = !smsProviderConfigured && process.env.NODE_ENV !== "production";
    if (allowDevOtp) {
      console.log(`[Nông Thịnh OTP] SĐT ${phone} -> Mã xác thực: ${code}`);
    }

    return NextResponse.json({
      sent: true,
      phone,
      expiresInSeconds: 300,
      ...(allowDevOtp ? { devOtp: code } : {}),
    });
  } catch {
    return NextResponse.json({ error: "Không thể gửi mã OTP" }, { status: 400 });
  }
}
