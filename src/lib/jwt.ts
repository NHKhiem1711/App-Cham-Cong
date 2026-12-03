import { SignJWT, jwtVerify } from "jose";

export const AUTH_COOKIE_NAME = "nt_session";

export interface SessionPayload {
  userId: number;
  role: "ADMIN" | "EMPLOYEE";
  empCode: string;
  fullName: string;
  canUseApp: boolean;
}

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.JWT_SECRET ||
    "nongthinh-attendance-dev-secret-key-change-in-production-2026";
  return new TextEncoder().encode(secret);
}

export async function signToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(getJwtSecret());
}

export async function verifyToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      typeof payload.userId !== "number" ||
      (payload.role !== "ADMIN" && payload.role !== "EMPLOYEE")
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      role: payload.role,
      empCode: String(payload.empCode ?? ""),
      fullName: String(payload.fullName ?? ""),
      canUseApp: Boolean(payload.canUseApp),
    };
  } catch {
    return null;
  }
}
