import { prisma } from "@/lib/prisma";
import { generateNextEmpCode } from "@/lib/phone-utils";
import { getVietnamDateParts } from "@/lib/time-utils";

export interface GoogleUserProfile {
  googleId: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export async function findOrCreateGoogleUser(profile: GoogleUserProfile) {
  const email = profile.email.trim().toLowerCase();

  let user = await prisma.user.findUnique({
    where: { googleId: profile.googleId },
    include: { defaultBranch: true, defaultShift: true },
  });

  if (!user) {
    user = await prisma.user.findUnique({
      where: { email },
      include: { defaultBranch: true, defaultShift: true },
    });
  }

  if (user) {
    if (!user.googleId || (!user.avatarUrl && profile.avatarUrl)) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: user.googleId ?? profile.googleId,
          avatarUrl: user.avatarUrl ?? profile.avatarUrl ?? null,
        },
        include: { defaultBranch: true, defaultShift: true },
      });
    }
    return user;
  }

  // Brand-new Google account -> auto-provision active EMPLOYEE with default branch & shift from DB
  const [defaultBranch, defaultShift, empCode] = await Promise.all([
    prisma.branch.findFirst({ where: { isActive: true }, orderBy: { id: "asc" } }),
    prisma.workShift.findFirst({ orderBy: { id: "asc" } }),
    generateNextEmpCode("NV"),
  ]);

  if (!defaultBranch || !defaultShift) {
    throw new Error("Hệ thống chưa có chi nhánh hoặc ca làm việc mặc định");
  }

  return prisma.user.create({
    data: {
      empCode,
      fullName: profile.fullName.trim() || email.split("@")[0],
      email,
      googleId: profile.googleId,
      avatarUrl: profile.avatarUrl ?? null,
      role: "EMPLOYEE",
      department: "Văn phòng & XNK",
      position: "Nhân viên",
      joinDate: getVietnamDateParts().workDate,
      defaultBranchId: defaultBranch.id,
      defaultShiftId: defaultShift.id,
      canUseApp: true,
      dailyWage: 380000,
      isActive: true,
    },
    include: { defaultBranch: true, defaultShift: true },
  });
}
