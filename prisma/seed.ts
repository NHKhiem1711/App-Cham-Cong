import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { fileURLToPath } from "url";
import path from "path";

export async function seedDatabase(prisma: PrismaClient) {
  const defaultPasswordHash = await bcrypt.hash("123456", 10);

  // 1. Seed 3 Branches
  const branchVP = await prisma.branch.upsert({
    where: { code: "BR-VP" },
    update: {},
    create: {
      code: "BR-VP",
      name: "VP Thủ Đức",
      address: "TP. Thủ Đức, TP. Hồ Chí Minh",
      latitude: 10.8505,
      longitude: 106.7719,
      radiusMeters: 100,
      wifiSsid: "NongThinh-VP",
      isActive: true,
    },
  });

  const branchX1 = await prisma.branch.upsert({
    where: { code: "BR-X1" },
    update: {},
    create: {
      code: "BR-X1",
      name: "Xưởng 1 – Củ Chi",
      address: "Huyện Củ Chi, TP. Hồ Chí Minh",
      latitude: 10.9733,
      longitude: 106.4932,
      radiusMeters: 150,
      wifiSsid: "NongThinh-X1",
      isActive: true,
    },
  });

  const branchX2 = await prisma.branch.upsert({
    where: { code: "BR-X2" },
    update: {},
    create: {
      code: "BR-X2",
      name: "Xưởng 2 – Bình Chánh",
      address: "Huyện Bình Chánh, TP. Hồ Chí Minh",
      latitude: 10.7501,
      longitude: 106.5653,
      radiusMeters: 150,
      wifiSsid: "NongThinh-X2",
      isActive: true,
    },
  });

  // 2. Seed 2 Work Shifts
  let shiftVP = await prisma.workShift.findFirst({ where: { name: "Ca Văn phòng" } });
  if (!shiftVP) {
    shiftVP = await prisma.workShift.create({
      data: {
        name: "Ca Văn phòng",
        startTime: "08:00",
        endTime: "17:00",
        breakMinutes: 60,
        graceLateMinutes: 10,
        standardHours: 8.0,
      },
    });
  }

  let shiftXuong = await prisma.workShift.findFirst({ where: { name: "Ca Xưởng ngày" } });
  if (!shiftXuong) {
    shiftXuong = await prisma.workShift.create({
      data: {
        name: "Ca Xưởng ngày",
        startTime: "07:00",
        endTime: "16:00",
        breakMinutes: 60,
        graceLateMinutes: 10,
        standardHours: 8.0,
      },
    });
  }

  // 3. Seed 11 Users (1 Admin, 3 VP, 2 Tài xế, 5 Công nhân xưởng canUseApp: false)
  const usersToSeed = [
    {
      empCode: "AD-001",
      fullName: "Nguyễn Minh Quản Trị",
      email: "admin@nongthinh.vn",
      passwordHash: defaultPasswordHash,
      role: "ADMIN",
      department: "Ban Quản trị",
      position: "Quản trị Nhân sự & Kế toán",
      phone: "0901000001",
      joinDate: "2023-01-10",
      defaultBranchId: branchVP.id,
      defaultShiftId: shiftVP.id,
      canUseApp: true,
      dailyWage: 600000,
    },
    {
      empCode: "NV-001",
      fullName: "Trần Thị Lan Anh",
      email: "vp1@nongthinh.vn",
      passwordHash: defaultPasswordHash,
      role: "EMPLOYEE",
      department: "Văn phòng & XNK",
      position: "Chuyên viên Xuất nhập khẩu",
      phone: "0902000001",
      joinDate: "2024-03-01",
      defaultBranchId: branchVP.id,
      defaultShiftId: shiftVP.id,
      canUseApp: true,
      dailyWage: 450000,
    },
    {
      empCode: "NV-002",
      fullName: "Lê Quốc Bảo",
      email: "vp2@nongthinh.vn",
      passwordHash: defaultPasswordHash,
      role: "EMPLOYEE",
      department: "Văn phòng & XNK",
      position: "Nhân viên Kinh doanh",
      phone: "0902000002",
      joinDate: "2024-06-15",
      defaultBranchId: branchVP.id,
      defaultShiftId: shiftVP.id,
      canUseApp: true,
      dailyWage: 430000,
    },
    {
      empCode: "NV-003",
      fullName: "Phạm Ngọc Hân",
      email: "vp3@nongthinh.vn",
      passwordHash: defaultPasswordHash,
      role: "EMPLOYEE",
      department: "Văn phòng & XNK",
      position: "Kế toán kho",
      phone: "0902000003",
      joinDate: "2025-01-05",
      defaultBranchId: branchVP.id,
      defaultShiftId: shiftVP.id,
      canUseApp: true,
      dailyWage: 420000,
    },
    {
      empCode: "TX-001",
      fullName: "Võ Văn Hùng",
      email: "tx1@nongthinh.vn",
      passwordHash: defaultPasswordHash,
      role: "EMPLOYEE",
      department: "Tài xế",
      position: "Tài xế xe tải giao nhận",
      phone: "0903000001",
      joinDate: "2023-08-20",
      defaultBranchId: branchX1.id,
      defaultShiftId: shiftXuong.id,
      canUseApp: true,
      dailyWage: 460000,
    },
    {
      empCode: "TX-002",
      fullName: "Đặng Minh Tuấn",
      email: "tx2@nongthinh.vn",
      passwordHash: defaultPasswordHash,
      role: "EMPLOYEE",
      department: "Tài xế",
      position: "Tài xế giao hàng",
      phone: "0903000002",
      joinDate: "2024-09-01",
      defaultBranchId: branchX2.id,
      defaultShiftId: shiftXuong.id,
      canUseApp: true,
      dailyWage: 450000,
    },
    {
      empCode: "CN-001",
      fullName: "Nguyễn Văn Tèo",
      email: null,
      passwordHash: null,
      role: "EMPLOYEE",
      department: "Xưởng sản xuất",
      defaultBranchId: branchX1.id,
      defaultShiftId: shiftXuong.id,
      canUseApp: false,
      dailyWage: 380000,
    },
    {
      empCode: "CN-002",
      fullName: "Trần Văn Bình",
      email: null,
      passwordHash: null,
      role: "EMPLOYEE",
      department: "Xưởng sản xuất",
      defaultBranchId: branchX1.id,
      defaultShiftId: shiftXuong.id,
      canUseApp: false,
      dailyWage: 380000,
    },
    {
      empCode: "CN-003",
      fullName: "Lê Thị Hoa",
      email: null,
      passwordHash: null,
      role: "EMPLOYEE",
      department: "Xưởng sản xuất",
      defaultBranchId: branchX1.id,
      defaultShiftId: shiftXuong.id,
      canUseApp: false,
      dailyWage: 370000,
    },
    {
      empCode: "CN-004",
      fullName: "Huỳnh Văn Tài",
      email: null,
      passwordHash: null,
      role: "EMPLOYEE",
      department: "Xưởng sản xuất",
      defaultBranchId: branchX2.id,
      defaultShiftId: shiftXuong.id,
      canUseApp: false,
      dailyWage: 380000,
    },
    {
      empCode: "CN-005",
      fullName: "Phan Thị Mai",
      email: null,
      passwordHash: null,
      role: "EMPLOYEE",
      department: "Xưởng sản xuất",
      defaultBranchId: branchX2.id,
      defaultShiftId: shiftXuong.id,
      canUseApp: false,
      dailyWage: 370000,
    },
  ];

  for (const user of usersToSeed) {
    await prisma.user.upsert({
      where: { empCode: user.empCode },
      update: {},
      create: user,
    });
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const prisma = new PrismaClient();
  seedDatabase(prisma)
    .then(() => {
      console.log("Seed completed successfully.");
    })
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
