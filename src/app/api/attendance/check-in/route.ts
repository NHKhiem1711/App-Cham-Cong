import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { isWithinBranchRadius } from "@/lib/geo-service";
import { evaluateCheckInLateness, getVietnamDateParts } from "@/lib/time-utils";

const checkInSchema = z.object({
  actualBranchId: z.coerce.number().int().positive("Vui lòng chọn chi nhánh"),
  gpsLat: z.coerce.number().min(-90).max(90),
  gpsLng: z.coerce.number().min(-180).max(180),
  wifiSsid: z.string().nullable().optional(),
  note: z.string().max(500).nullable().optional(),
});

async function saveUploadedPhoto(file: File): Promise<string> {
  const uploadDir = path.resolve(
    process.cwd(),
    process.env.UPLOAD_DIR || "./public/uploads"
  );
  await fs.mkdir(uploadDir, { recursive: true });

  const ext = path.extname(file.name || ".jpg") || ".jpg";
  const safeExt = ext.replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10) || ".jpg";
  const filename = `checkin-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${safeExt}`;
  const fullPath = path.join(uploadDir, filename);

  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(fullPath, buffer);

  return `/uploads/${filename}`;
}

export async function POST(req: NextRequest) {
  const auth = await requireAuth(req);
  if (auth.errorResponse) return auth.errorResponse;
  const user = auth.user;

  if (user.role !== "EMPLOYEE" || !user.canUseApp) {
    return NextResponse.json(
      { error: "Tài khoản của bạn không thuộc diện tự chấm công trên App" },
      { status: 403 }
    );
  }

  try {
    const contentType = req.headers.get("content-type") ?? "";
    let rawInput: Record<string, unknown> = {};
    let photoFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      rawInput = {
        actualBranchId: formData.get("actualBranchId"),
        gpsLat: formData.get("gpsLat"),
        gpsLng: formData.get("gpsLng"),
        wifiSsid: formData.get("wifiSsid") ? String(formData.get("wifiSsid")) : undefined,
        note: formData.get("note") ? String(formData.get("note")) : undefined,
      };
      const maybeFile = formData.get("photo");
      if (maybeFile instanceof File && maybeFile.size > 0) {
        photoFile = maybeFile;
      }
    } else {
      rawInput = await req.json();
    }

    const parsed = checkInSchema.safeParse(rawInput);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Dữ liệu chấm công không hợp lệ" },
        { status: 400 }
      );
    }

    const branch = await prisma.branch.findUnique({
      where: { id: parsed.data.actualBranchId },
    });
    if (!branch || !branch.isActive) {
      return NextResponse.json(
        { error: "Chi nhánh không tồn tại hoặc đã ngừng hoạt động" },
        { status: 400 }
      );
    }

    const { workDate, timeHHMM } = getVietnamDateParts();

    const existing = await prisma.attendanceRecord.findUnique({
      where: { userId_workDate: { userId: user.id, workDate } },
    });
    if (existing) {
      return NextResponse.json(
        { error: `Bạn đã chấm công vào ngày ${workDate} lúc ${existing.checkInTime ?? "trước đó"}` },
        { status: 409 }
      );
    }

    const geoCheck = isWithinBranchRadius(
      parsed.data.gpsLat,
      parsed.data.gpsLng,
      branch.latitude,
      branch.longitude,
      branch.radiusMeters
    );

    const wifiMatched =
      Boolean(branch.wifiSsid) &&
      Boolean(parsed.data.wifiSsid) &&
      parsed.data.wifiSsid?.trim() === branch.wifiSsid?.trim();

    const isDriverWithPhoto = user.department === "Tài xế" && photoFile !== null;

    if (!geoCheck.allowed && !wifiMatched && !isDriverWithPhoto) {
      const hint =
        user.department === "Tài xế"
          ? "Tài xế chấm công ngoài phạm vi chi nhánh bắt buộc phải chụp ảnh thực tế đính kèm."
          : `Vị trí hiện tại cách ${branch.name} ${geoCheck.distanceMeters}m (vượt bán kính cho phép ${branch.radiusMeters}m).`;
      return NextResponse.json({ error: hint, distanceMeters: geoCheck.distanceMeters }, { status: 400 });
    }

    let photoUrl: string | null = null;
    if (photoFile) {
      photoUrl = await saveUploadedPhoto(photoFile);
    }

    const shift =
      user.defaultShift ??
      (await prisma.workShift.findUniqueOrThrow({ where: { id: user.defaultShiftId } }));

    const { statusCode, lateMinutes } = evaluateCheckInLateness(
      timeHHMM,
      shift.startTime,
      shift.graceLateMinutes
    );

    const record = await prisma.$transaction(async (tx) => {
      const created = await tx.attendanceRecord.create({
        data: {
          userId: user.id,
          workDate,
          actualBranchId: branch.id,
          checkInTime: timeHHMM,
          checkOutTime: null,
          statusCode,
          otHours: 0,
          lateMinutes,
          source: "APP",
          recordedById: user.id,
          gpsLat: parsed.data.gpsLat,
          gpsLng: parsed.data.gpsLng,
          photoUrl,
          note: parsed.data.note?.trim() || null,
        },
        include: {
          actualBranch: true,
        },
      });

      await tx.attendanceAuditLog.create({
        data: {
          recordId: created.id,
          action: "CREATE",
          oldData: null,
          newData: JSON.stringify(created),
          actorId: user.id,
        },
      });

      return created;
    });

    return NextResponse.json(record, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Lỗi xử lý chấm công vào" }, { status: 400 });
  }
}
