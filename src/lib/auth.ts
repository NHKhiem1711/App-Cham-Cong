import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import type { Branch, User, WorkShift } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AUTH_COOKIE_NAME, signToken, verifyToken } from "@/lib/jwt";

export { AUTH_COOKIE_NAME, signToken, verifyToken };

export type UserWithRelations = User & {
  defaultBranch?: Branch;
  defaultShift?: WorkShift;
};

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function sanitizeUser<T extends { passwordHash?: string | null }>(
  user: T
): Omit<T, "passwordHash"> {
  const { passwordHash: _removed, ...safe } = user;
  void _removed;
  return safe;
}

function extractRequestToken(req: NextRequest): string | null {
  const cookieToken = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  if (cookieToken) return cookieToken;

  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }

  return null;
}

export async function getCurrentUser(req: NextRequest): Promise<UserWithRelations | null> {
  const token = extractRequestToken(req);
  if (!token) return null;

  const payload = await verifyToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    include: {
      defaultBranch: true,
      defaultShift: true,
    },
  });

  if (!user || !user.isActive) return null;
  return user;
}

export async function requireAuth(
  req: NextRequest
): Promise<{ user: UserWithRelations; errorResponse?: undefined } | { user?: undefined; errorResponse: NextResponse }> {
  const user = await getCurrentUser(req);
  if (!user) {
    return {
      errorResponse: NextResponse.json(
        { error: "Chưa đăng nhập hoặc phiên đăng nhập đã hết hạn" },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export async function requireAdmin(
  req: NextRequest
): Promise<{ user: UserWithRelations; errorResponse?: undefined } | { user?: undefined; errorResponse: NextResponse }> {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth;

  if (auth.user.role !== "ADMIN") {
    return {
      errorResponse: NextResponse.json(
        { error: "Chỉ Quản trị viên (Admin) mới có quyền thực hiện thao tác này" },
        { status: 403 }
      ),
    };
  }
  return { user: auth.user };
}
