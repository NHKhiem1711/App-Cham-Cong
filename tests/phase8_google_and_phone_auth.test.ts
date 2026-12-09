import { beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { resetAndSeedDb } from "./helpers";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as sendOtpPost } from "@/app/api/auth/otp/send/route";
import { POST as registerPhonePost } from "@/app/api/auth/register-phone/route";
import { GET as googleStatusGet } from "@/app/api/auth/google/status/route";
import { findOrCreateGoogleUser } from "@/lib/google-auth";
import { normalizeVietnamPhone } from "@/lib/phone-utils";

describe("Phase 8: Phone Login, Phone OTP Registration & Google OAuth", () => {
  beforeEach(async () => {
    await resetAndSeedDb();
  });

  describe("Phone normalization & login by phone", () => {
    it("normalizes Vietnamese phone numbers (+84, spaces, dashes) cleanly", () => {
      expect(normalizeVietnamPhone("+84 902-000-001")).toBe("0902000001");
      expect(normalizeVietnamPhone("0902 000 001")).toBe("0902000001");
      expect(normalizeVietnamPhone("84902000001")).toBe("0902000001");
      expect(normalizeVietnamPhone("123")).toBeNull();
    });

    it("logs in existing seeded employee using phone number + password", async () => {
      const res = await loginPost(
        new NextRequest("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier: "0902 000 001", password: "123456" }),
        })
      );
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.user.empCode).toBe("NV-001");
      expect(typeof data.accessToken).toBe("string");
      expect(res.headers.get("set-cookie") ?? "").toContain("HttpOnly");
    });
  });

  describe("Phone OTP Registration flow", () => {
    it("sends OTP, rejects invalid OTP, registers new phone user and logs them in", async () => {
      // Reject already-registered phone
      const dupOtp = await sendOtpPost(
        new NextRequest("http://localhost:3000/api/auth/otp/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: "0902000001" }),
        })
      );
      expect(dupOtp.status).toBe(400);

      // Send OTP for a brand-new phone number
      const otpRes = await sendOtpPost(
        new NextRequest("http://localhost:3000/api/auth/otp/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: "0912345678" }),
        })
      );
      expect(otpRes.status).toBe(200);
      const otpData = await otpRes.json();
      expect(otpData.phone).toBe("0912345678");
      expect(otpData.devOtp).toMatch(/^\d{6}$/);

      // Wrong OTP must be rejected
      const badReg = await registerPhonePost(
        new NextRequest("http://localhost:3000/api/auth/register-phone", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: "Nguyễn Đăng Ký",
            phone: "0912345678",
            otpCode: "000000",
            password: "password123",
          }),
        })
      );
      expect(badReg.status).toBe(400);

      // Valid OTP creates PENDING account awaiting HR approval (no immediate token/cookie)
      const okReg = await registerPhonePost(
        new NextRequest("http://localhost:3000/api/auth/register-phone", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: "Nguyễn Đăng Ký",
            phone: "0912345678",
            otpCode: otpData.devOtp,
            password: "password123",
          }),
        })
      );
      expect(okReg.status).toBe(201);
      const regData = await okReg.json();
      expect(regData.pendingApproval).toBe(true);
      expect(regData.user.fullName).toBe("Nguyễn Đăng Ký");
      expect(regData.user.phone).toBe("0912345678");
      expect(regData.user.role).toBe("EMPLOYEE");
      expect(regData.user.approvalStatus).toBe("PENDING");
      expect(regData.user.isActive).toBe(false);
      expect(regData.user.empCode).toMatch(/^NV-\d{3}$/);
      expect(regData.accessToken).toBeUndefined();

      // Login before Admin approval must be blocked with 403
      const loginPending = await loginPost(
        new NextRequest("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier: "0912345678", password: "password123" }),
        })
      );
      expect(loginPending.status).toBe(403);

      // After Admin approves, user can log in immediately
      await prisma.user.update({
        where: { id: regData.user.id },
        data: { approvalStatus: "APPROVED", isActive: true, canUseApp: true },
      });

      const loginAgain = await loginPost(
        new NextRequest("http://localhost:3000/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ identifier: "0912345678", password: "password123" }),
        })
      );
      expect(loginAgain.status).toBe(200);
    });
  });

  describe("Google OAuth Account Linking & Auto-provisioning", () => {
    it("reports Google OAuth configuration status", async () => {
      const res = await googleStatusGet();
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(typeof data.configured).toBe("boolean");
    });

    it("links existing seeded user by email (preserving ADMIN role) and creates new EMPLOYEE for brand-new Google account", async () => {
      // Existing admin email -> links googleId and preserves ADMIN role
      const linkedAdmin = await findOrCreateGoogleUser({
        googleId: "google-sub-admin-1",
        email: "admin@nongthinh.vn",
        fullName: "Admin Google",
        avatarUrl: "https://example.com/admin.jpg",
      });
      expect(linkedAdmin.role).toBe("ADMIN");
      expect(linkedAdmin.googleId).toBe("google-sub-admin-1");
      expect(linkedAdmin.empCode).toBe("AD-001");

      // New Google user -> creates new EMPLOYEE with auto-generated empCode
      const newGoogleUser = await findOrCreateGoogleUser({
        googleId: "google-sub-new-99",
        email: "newstaff@gmail.com",
        fullName: "Phạm Thị Google",
        avatarUrl: "https://example.com/new.jpg",
      });
      expect(newGoogleUser.role).toBe("EMPLOYEE");
      expect(newGoogleUser.canUseApp).toBe(true);
      expect(newGoogleUser.email).toBe("newstaff@gmail.com");
      expect(newGoogleUser.avatarUrl).toBe("https://example.com/new.jpg");

      // Second login with same googleId returns the same record
      const again = await findOrCreateGoogleUser({
        googleId: "google-sub-new-99",
        email: "newstaff@gmail.com",
        fullName: "Phạm Thị Google",
        avatarUrl: "https://example.com/new.jpg",
      });
      expect(again.id).toBe(newGoogleUser.id);

      const count = await prisma.user.count({ where: { email: "newstaff@gmail.com" } });
      expect(count).toBe(1);
    });
  });
});
