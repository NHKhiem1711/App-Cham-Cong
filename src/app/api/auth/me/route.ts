import { NextRequest, NextResponse } from "next/server";
import { requireAuth, sanitizeUser } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;
  return NextResponse.json(sanitizeUser(auth.user));
}
