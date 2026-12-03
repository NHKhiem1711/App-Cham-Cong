import { beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { loginAs, makeRequest, resetAndSeedDb } from "./helpers";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as profileGet, PUT as profilePut } from "@/app/api/profile/route";
import { POST as passwordPost } from "@/app/api/profile/password/route";
import { POST as avatarPost } from "@/app/api/profile/avatar/route";

describe("Phase 7: User Profile, Avatar Upload & Change Password (Web + Mobile)", () => {
  beforeEach(async () => {
    await resetAndSeedDb();
  });

  it("requires auth on /api/profile, returns profile + monthly summary, and updates allowed fields only", async () => {
    const unauth = await profileGet(makeRequest("/api/profile"));
    expect(unauth.status).toBe(401);

    const vpCookie = await loginAs("vp1@nongthinh.vn", "123456");
    const getRes = await profileGet(makeRequest("/api/profile", { cookie: vpCookie }));
    expect(getRes.status).toBe(200);
    const data = await getRes.json();
    expect(data.user.empCode).toBe("NV-001");
    expect(data.user.position).toBe("Chuyên viên Xuất nhập khẩu");
    expect(data.monthlySummary).toBeDefined();
    expect(typeof data.monthlySummary.workDays).toBe("number");

    // Update personal profile & verify privilege escalation fields are ignored
    const putRes = await profilePut(
      makeRequest("/api/profile", {
        method: "PUT",
        cookie: vpCookie,
        body: {
          fullName: "Trần Thị Lan Anh (Updated)",
          phone: "0988777666",
          address: "123 Võ Văn Ngân, TP. Thủ Đức",
          dateOfBirth: "1996-08-15",
          role: "ADMIN",
          dailyWage: 9999999,
        },
      })
    );
    expect(putRes.status).toBe(200);
    const updated = await putRes.json();
    expect(updated.fullName).toBe("Trần Thị Lan Anh (Updated)");
    expect(updated.phone).toBe("0988777666");
    expect(updated.address).toBe("123 Võ Văn Ngân, TP. Thủ Đức");
    expect(updated.dateOfBirth).toBe("1996-08-15");
    // Must NOT escalate role or wage
    expect(updated.role).toBe("EMPLOYEE");
    expect(updated.dailyWage).toBe(450000);
  });

  it("changes password after verifying currentPassword and works via Bearer token too", async () => {
    const loginRes = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "tx1@nongthinh.vn", password: "123456" }),
      })
    );
    const { accessToken } = await loginRes.json();

    // Wrong current password -> 400
    const badRes = await passwordPost(
      new NextRequest("http://localhost:3000/api/profile/password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ currentPassword: "wrong", newPassword: "newpass123" }),
      })
    );
    expect(badRes.status).toBe(400);

    // Valid password change -> 200
    const okRes = await passwordPost(
      new NextRequest("http://localhost:3000/api/profile/password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ currentPassword: "123456", newPassword: "newpass123" }),
      })
    );
    expect(okRes.status).toBe(200);

    // Old password fails, new password succeeds
    const oldLogin = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "tx1@nongthinh.vn", password: "123456" }),
      })
    );
    expect(oldLogin.status).toBe(401);

    const newLogin = await loginPost(
      new NextRequest("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "tx1@nongthinh.vn", password: "newpass123" }),
      })
    );
    expect(newLogin.status).toBe(200);
  });

  it("uploads avatar image and stores avatarUrl on user profile", async () => {
    const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
    const formData = new FormData();
    formData.append(
      "avatar",
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], "avatar.jpg", {
        type: "image/jpeg",
      })
    );

    const res = await avatarPost(
      makeRequest("/api/profile/avatar", {
        method: "POST",
        cookie: adminCookie,
        formData,
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.avatarUrl).toMatch(/^\/uploads\/avatar-/);
  });
});
