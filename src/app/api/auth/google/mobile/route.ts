import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sanitizeUser, signToken } from "@/lib/auth";
import { findOrCreateGoogleUser } from "@/lib/google-auth";

const mobileGoogleSchema = z.object({
  idToken: z.string().min(10, "Thiếu Google ID token"),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = mobileGoogleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Google token không hợp lệ" },
        { status: 400 }
      );
    }

    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(
        parsed.data.idToken
      )}`
    );
    if (!verifyRes.ok) {
      return NextResponse.json(
        { error: "Không xác thực được Google ID token" },
        { status: 401 }
      );
    }

    const info = (await verifyRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
      aud?: string;
    };

    const expectedClientId = process.env.GOOGLE_CLIENT_ID?.trim();
    if (expectedClientId && info.aud && info.aud !== expectedClientId) {
      return NextResponse.json({ error: "Google Client ID không khớp" }, { status: 401 });
    }

    if (!info.sub || !info.email) {
      return NextResponse.json({ error: "Thiếu thông tin tài khoản Google" }, { status: 400 });
    }

    const user = await findOrCreateGoogleUser({
      googleId: info.sub,
      email: info.email,
      fullName: info.name || info.email.split("@")[0],
      avatarUrl: info.picture || null,
    });

    if (!user.isActive) {
      return NextResponse.json({ error: "Tài khoản đã bị khóa" }, { status: 403 });
    }

    const token = await signToken({
      userId: user.id,
      role: user.role === "ADMIN" ? "ADMIN" : "EMPLOYEE",
      empCode: user.empCode,
      fullName: user.fullName,
      canUseApp: user.canUseApp,
    });

    return NextResponse.json({
      user: sanitizeUser(user),
      accessToken: token,
    });
  } catch {
    return NextResponse.json({ error: "Lỗi đăng nhập Google" }, { status: 400 });
  }
}
