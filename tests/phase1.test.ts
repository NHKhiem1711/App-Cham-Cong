import { beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { seedDatabase } from "../prisma/seed";
import { loginAs, makeRequest, resetAndSeedDb } from "./helpers";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { GET as branchesGet, POST as branchesPost } from "@/app/api/branches/route";
import { PUT as branchPut } from "@/app/api/branches/[id]/route";
import { GET as shiftsGet, POST as shiftsPost } from "@/app/api/shifts/route";
import { PUT as shiftPut } from "@/app/api/shifts/[id]/route";
import { GET as usersGet, POST as usersPost } from "@/app/api/users/route";
import { PUT as userPut } from "@/app/api/users/[id]/route";
import { middleware } from "@/middleware";

describe("Phase 1: Database Seed, Auth, Middleware & CRUD", () => {
  beforeEach(async () => {
    await resetAndSeedDb();
  });

  describe("Seed & 5 Core Tables", () => {
    it("seeds 3 branches, 2 shifts, 11 users and is idempotent", async () => {
      await seedDatabase(prisma);

      const [branches, shifts, users] = await Promise.all([
        prisma.branch.findMany(),
        prisma.workShift.findMany(),
        prisma.user.findMany(),
      ]);

      expect(branches).toHaveLength(3);
      expect(shifts).toHaveLength(2);
      expect(users).toHaveLength(11);

      const admins = users.filter((u) => u.role === "ADMIN");
      const vp = users.filter((u) => u.department === "Văn phòng & XNK" && u.role === "EMPLOYEE");
      const drivers = users.filter((u) => u.department === "Tài xế");
      const workers = users.filter((u) => u.department === "Xưởng sản xuất");

      expect(admins).toHaveLength(1);
      expect(admins[0].email).toBe("admin@nongthinh.vn");
      expect(vp).toHaveLength(3);
      expect(drivers).toHaveLength(2);
      expect(workers).toHaveLength(5);
      expect(workers.every((w) => w.canUseApp === false)).toBe(true);
      expect([...vp, ...drivers].every((e) => e.canUseApp === true)).toBe(true);
    });
  });

  describe("Auth API (HttpOnly JWT Cookie)", () => {
    it("logs in admin@nongthinh.vn / 123456 and sets HttpOnly cookie", async () => {
      const req = makeRequest("/api/auth/login", {
        method: "POST",
        body: { email: "admin@nongthinh.vn", password: "123456" },
      });
      const res = await loginPost(req);
      expect(res.status).toBe(200);
      const setCookie = res.headers.get("set-cookie") ?? "";
      expect(setCookie).toContain("HttpOnly");
      const data = await res.json();
      expect(data.user.role).toBe("ADMIN");
      expect(data.user.fullName).toBeTruthy();
      expect(data.user.canUseApp).toBe(true);
    });

    it("rejects wrong password with 401", async () => {
      const req = makeRequest("/api/auth/login", {
        method: "POST",
        body: { email: "admin@nongthinh.vn", password: "wrong" },
      });
      const res = await loginPost(req);
      expect(res.status).toBe(401);
    });

    it("returns 401 on /api/auth/me when unauthenticated or invalid token", async () => {
      const res1 = await meGet(makeRequest("/api/auth/me"));
      expect(res1.status).toBe(401);

      const res2 = await meGet(
        makeRequest("/api/auth/me", { cookie: "nt_session=invalid.jwt.token" })
      );
      expect(res2.status).toBe(401);
    });

    it("returns current user on /api/auth/me and clears cookie on logout", async () => {
      const cookie = await loginAs("vp1@nongthinh.vn", "123456");
      const res = await meGet(makeRequest("/api/auth/me", { cookie }));
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.email).toBe("vp1@nongthinh.vn");
      expect(data.role).toBe("EMPLOYEE");
      expect(data.canUseApp).toBe(true);

      const logoutRes = await logoutPost();
      expect(logoutRes.status).toBe(200);
      expect(logoutRes.headers.get("set-cookie") ?? "").toContain("Max-Age=0");
    });
  });

  describe("Middleware Route Protection", () => {
    it("redirects unauthenticated requests on /admin and /employee to /login", async () => {
      const adminRes = await middleware(new NextRequest("http://localhost:3000/admin"));
      expect(adminRes.status).toBe(307);
      expect(adminRes.headers.get("location")).toContain("/login");

      const empRes = await middleware(new NextRequest("http://localhost:3000/employee"));
      expect(empRes.status).toBe(307);
      expect(empRes.headers.get("location")).toContain("/login");
    });

    it("blocks employee from /admin and allows admin into /admin", async () => {
      const empCookie = await loginAs("vp1@nongthinh.vn", "123456");
      const empToAdmin = await middleware(
        new NextRequest("http://localhost:3000/admin", { headers: { cookie: empCookie } })
      );
      expect(empToAdmin.status).toBe(307);
      expect(empToAdmin.headers.get("location")).toContain("/employee");

      const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
      const adminToAdmin = await middleware(
        new NextRequest("http://localhost:3000/admin", { headers: { cookie: adminCookie } })
      );
      expect(adminToAdmin.status).toBe(200);
    });
  });

  describe("Branches CRUD", () => {
    it("enforces 401 unauth, 403 employee write, 200/201 admin CRUD", async () => {
      expect((await branchesGet(makeRequest("/api/branches"))).status).toBe(401);

      const empCookie = await loginAs("vp1@nongthinh.vn", "123456");
      expect((await branchesGet(makeRequest("/api/branches", { cookie: empCookie }))).status).toBe(200);
      expect(
        (
          await branchesPost(
            makeRequest("/api/branches", {
              method: "POST",
              cookie: empCookie,
              body: { code: "BR-X3", name: "X3", latitude: 10.9, longitude: 106.5 },
            })
          )
        ).status
      ).toBe(403);

      const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
      const createRes = await branchesPost(
        makeRequest("/api/branches", {
          method: "POST",
          cookie: adminCookie,
          body: {
            code: "BR-X3",
            name: "Xưởng 3 – Long An",
            address: "Đức Hòa, Long An",
            latitude: 10.89,
            longitude: 106.45,
            radiusMeters: 200,
            wifiSsid: "NongThinh-X3",
          },
        })
      );
      expect(createRes.status).toBe(201);
      const created = await createRes.json();
      expect(created.code).toBe("BR-X3");
      expect(created.radiusMeters).toBe(200);

      const dupRes = await branchesPost(
        makeRequest("/api/branches", {
          method: "POST",
          cookie: adminCookie,
          body: { code: "BR-X3", name: "Duplicate", latitude: 10.89, longitude: 106.45 },
        })
      );
      expect(dupRes.status).toBe(400);

      const updateRes = await branchPut(
        makeRequest(`/api/branches/${created.id}`, {
          method: "PUT",
          cookie: adminCookie,
          body: { name: "Xưởng 3 – Cập nhật", radiusMeters: 250 },
        }),
        { params: Promise.resolve({ id: String(created.id) }) }
      );
      expect(updateRes.status).toBe(200);
      const updated = await updateRes.json();
      expect(updated.name).toBe("Xưởng 3 – Cập nhật");
      expect(updated.radiusMeters).toBe(250);
    });
  });

  describe("Shifts CRUD", () => {
    it("forbids employee write and allows admin create & update", async () => {
      const empCookie = await loginAs("vp1@nongthinh.vn", "123456");
      expect((await shiftsGet(makeRequest("/api/shifts", { cookie: empCookie }))).status).toBe(200);
      expect(
        (
          await shiftsPost(
            makeRequest("/api/shifts", {
              method: "POST",
              cookie: empCookie,
              body: { name: "Ca đêm", startTime: "22:00", endTime: "06:00" },
            })
          )
        ).status
      ).toBe(403);

      const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
      const createRes = await shiftsPost(
        makeRequest("/api/shifts", {
          method: "POST",
          cookie: adminCookie,
          body: {
            name: "Ca Tăng cường",
            startTime: "06:30",
            endTime: "15:30",
            breakMinutes: 60,
            graceLateMinutes: 15,
            standardHours: 8.0,
          },
        })
      );
      expect(createRes.status).toBe(201);
      const shift = await createRes.json();
      expect(shift.graceLateMinutes).toBe(15);

      const updateRes = await shiftPut(
        makeRequest(`/api/shifts/${shift.id}`, {
          method: "PUT",
          cookie: adminCookie,
          body: { graceLateMinutes: 5 },
        }),
        { params: Promise.resolve({ id: String(shift.id) }) }
      );
      expect(updateRes.status).toBe(200);
      expect((await updateRes.json()).graceLateMinutes).toBe(5);
    });
  });

  describe("Users CRUD", () => {
    it("forbids employee and allows admin create worker & update canUseApp/branch/wage", async () => {
      const empCookie = await loginAs("vp1@nongthinh.vn", "123456");
      expect((await usersGet(makeRequest("/api/users", { cookie: empCookie }))).status).toBe(403);

      const adminCookie = await loginAs("admin@nongthinh.vn", "123456");
      const branches = await (await branchesGet(makeRequest("/api/branches", { cookie: adminCookie }))).json();
      const shifts = await (await shiftsGet(makeRequest("/api/shifts", { cookie: adminCookie }))).json();

      const createRes = await usersPost(
        makeRequest("/api/users", {
          method: "POST",
          cookie: adminCookie,
          body: {
            empCode: "CN-099",
            fullName: "Nguyễn Văn Công",
            role: "EMPLOYEE",
            department: "Xưởng sản xuất",
            defaultBranchId: branches[1].id,
            defaultShiftId: shifts[1].id,
            canUseApp: false,
            dailyWage: 400000,
          },
        })
      );
      expect(createRes.status).toBe(201);
      const user = await createRes.json();
      expect(user.empCode).toBe("CN-099");
      expect(user.canUseApp).toBe(false);
      expect(user.dailyWage).toBe(400000);

      const updateRes = await userPut(
        makeRequest(`/api/users/${user.id}`, {
          method: "PUT",
          cookie: adminCookie,
          body: {
            canUseApp: true,
            defaultBranchId: branches[2].id,
            dailyWage: 420000,
          },
        }),
        { params: Promise.resolve({ id: String(user.id) }) }
      );
      expect(updateRes.status).toBe(200);
      const updated = await updateRes.json();
      expect(updated.canUseApp).toBe(true);
      expect(updated.defaultBranchId).toBe(branches[2].id);
      expect(updated.dailyWage).toBe(420000);
    });
  });
});
