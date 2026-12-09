import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, sanitizeUser } from "@/lib/auth";

const approveSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  canUseApp: z.boolean().optional(),
});

export async function POST(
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
    const parsed = approveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Vui lòng chọn APPROVE hoặc REJECT" },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      return NextResponse.json({ error: "Không tìm thấy nhân sự" }, { status: 404 });
    }

    const isApprove = parsed.data.decision === "APPROVE";
    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        approvalStatus: isApprove ? "APPROVED" : "REJECTED",
        isActive: isApprove,
        canUseApp: isApprove ? (parsed.data.canUseApp ?? true) : false,
      },
      include: {
        defaultBranch: true,
        defaultShift: true,
      },
    });

    return NextResponse.json({
      approved: isApprove,
      user: sanitizeUser(updated),
    });
  } catch {
    return NextResponse.json({ error: "Không thể xử lý duyệt tài khoản" }, { status: 400 });
  }
}
