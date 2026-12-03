import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, requireAuth, verifyPassword } from "@/lib/auth";

const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại"),
  newPassword: z.string().min(6, "Mật khẩu mới phải từ 6 ký tự trở lên").max(100),
});

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const parsed = passwordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu đổi mật khẩu không hợp lệ" },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { id: auth.user.id } });
    if (!user || !user.passwordHash) {
      return NextResponse.json(
        { error: "Tài khoản này chưa thiết lập mật khẩu đăng nhập" },
        { status: 400 }
      );
    }

    const isMatch = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
    if (!isMatch) {
      return NextResponse.json(
        { error: "Mật khẩu hiện tại không chính xác" },
        { status: 400 }
      );
    }

    const newHash = await hashPassword(parsed.data.newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    return NextResponse.json({ success: true, message: "Đổi mật khẩu thành công" });
  } catch {
    return NextResponse.json({ error: "Không thể đổi mật khẩu" }, { status: 400 });
  }
}
