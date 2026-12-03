import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { requireAuth, sanitizeUser } from "@/lib/auth";

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const formData = await req.formData();
    const file = formData.get("avatar");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Vui lòng chọn tệp ảnh đại diện" }, { status: 400 });
    }
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "Ảnh đại diện tối đa 5MB" }, { status: 400 });
    }

    const uploadDir = path.resolve(
      process.cwd(),
      process.env.UPLOAD_DIR || "./public/uploads"
    );
    await fs.mkdir(uploadDir, { recursive: true });

    const ext = path.extname(file.name || ".jpg") || ".jpg";
    const safeExt = ext.replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10) || ".jpg";
    const filename = `avatar-${auth.user.id}-${Date.now()}-${crypto
      .randomBytes(3)
      .toString("hex")}${safeExt}`;
    const fullPath = path.join(uploadDir, filename);

    await fs.writeFile(fullPath, Buffer.from(await file.arrayBuffer()));
    const avatarUrl = `/uploads/${filename}`;

    const updated = await prisma.user.update({
      where: { id: auth.user.id },
      data: { avatarUrl },
      include: {
        defaultBranch: true,
        defaultShift: true,
      },
    });

    return NextResponse.json(sanitizeUser(updated));
  } catch {
    return NextResponse.json({ error: "Không thể tải ảnh đại diện" }, { status: 400 });
  }
}
