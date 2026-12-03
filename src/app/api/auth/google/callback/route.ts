import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE_NAME, signToken } from "@/lib/auth";
import { findOrCreateGoogleUser, isGoogleOAuthConfigured } from "@/lib/google-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", origin));
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const savedState = req.cookies.get("nt_google_state")?.value;

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(new URL("/login?error=google_state_invalid", origin));
  }

  try {
    const redirectUri = `${origin}/api/auth/google/callback`;
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(new URL("/login?error=google_token_failed", origin));
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return NextResponse.redirect(new URL("/login?error=google_token_failed", origin));
    }

    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    if (!userInfoRes.ok) {
      return NextResponse.redirect(new URL("/login?error=google_profile_failed", origin));
    }

    const profile = (await userInfoRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email) {
      return NextResponse.redirect(new URL("/login?error=google_email_missing", origin));
    }

    const user = await findOrCreateGoogleUser({
      googleId: profile.sub,
      email: profile.email,
      fullName: profile.name || profile.email.split("@")[0],
      avatarUrl: profile.picture || null,
    });

    if (!user.isActive) {
      return NextResponse.redirect(new URL("/login?error=account_disabled", origin));
    }

    const jwt = await signToken({
      userId: user.id,
      role: user.role === "ADMIN" ? "ADMIN" : "EMPLOYEE",
      empCode: user.empCode,
      fullName: user.fullName,
      canUseApp: user.canUseApp,
    });

    const targetPath = user.role === "ADMIN" ? "/admin" : "/employee";
    const response = NextResponse.redirect(new URL(targetPath, origin));

    response.cookies.set(AUTH_COOKIE_NAME, jwt, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24,
    });
    response.cookies.set("nt_google_state", "", {
      httpOnly: true,
      path: "/",
      maxAge: 0,
    });

    return response;
  } catch {
    return NextResponse.redirect(new URL("/login?error=google_failed", origin));
  }
}
