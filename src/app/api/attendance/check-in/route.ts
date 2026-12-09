import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { isWithinBranchRadius } from "@/lib/geo-service";
import { evaluateCheckInLateness, getVietnamDateParts } from "@/lib/time-utils";
import { extractClientIp, extractDeviceSummary } from "@/lib/request-meta";
import { checkPeriodLockedResponse, isIpAllowedForBranch } from "@/lib/payroll-lock";
import { saveAttendancePhoto } from "@/lib/photo-storage";

const checkInSchema = z.object({
  actualBranchId: z.coerce.number().int().positive("Vui lòng chọn chi nhánh"),
  gpsLat: z.coerce.number().min(-90).max(90),
  gpsLng: z.coerce.number().min(-180).max(180),
  isMockLocation: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => v === true || v === "true" || v === "1"),
  note: z.string().max(500).nullable().optional(),
});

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
        isMockLocation: formData.get("isMockLocation") ?? false,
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

    // Anti-spoofing: reject Fake GPS / Mock location
    if (parsed.data.isMockLocation) {
      return NextResponse.json(
        {
          error:
            "Phát hiện thiết bị đang bật giả lập vị trí (Fake GPS). Vui lòng tắt ứng dụng giả lập vị trí để chấm công hợp lệ.",
          mockLocationDetected: true,
        },
        { status: 403 }
      );
    }

    const { workDate, timeHHMM } = getVietnamDateParts();
    const lockErr = await checkPeriodLockedResponse(workDate);
    if (lockErr) return lockErr;

    const branch = await prisma.branch.findUnique({
      where: { id: parsed.data.actualBranchId },
    });
    if (!branch || !branch.isActive) {
      return NextResponse.json(
        { error: "Chi nhánh không tồn tại hoặc đã ngừng hoạt động" },
        { status: 400 }
      );
    }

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

    // Server-side network IP verification (cannot be spoofed by typing SSID text)
    const clientIp = extractClientIp(req);
    const officeIpMatched = isIpAllowedForBranch(clientIp, branch.allowedIps);
    const isDriverWithPhoto = user.department === "Tài xế" && photoFile !== null;

    if (!geoCheck.allowed && !officeIpMatched && !isDriverWithPhoto) {
      const hint =
        user.department === "Tài xế"
          ? "Tài xế chấm công ngoài phạm vi chi nhánh bắt buộc phải chụp ảnh thực tế đính kèm."
          : `Vị trí hiện tại cách ${branch.name} ${geoCheck.distanceMeters}m (vượt bán kính cho phép ${branch.radiusMeters}m) và không thuộc mạng IP văn phòng.`;
      return NextResponse.json(
        { error: hint, distanceMeters: geoCheck.distanceMeters },
        { status: 400 }
      );
    }

    let photoUrl: string | null = null;
    if (photoFile) {
      photoUrl = await saveAttendancePhoto(photoFile, "checkin");
    }

    const shift =
      user.defaultShift ??
      (await prisma.workShift.findUniqueOrThrow({ where: { id: user.defaultShiftId } }));

    const { statusCode, lateMinutes } = evaluateCheckInLateness(
      timeHHMM,
      shift.startTime,
      shift.graceLateMinutes
    );

    const verifyMethodNote = officeIpMatched && !geoCheck.allowed
      ? `Xác thực IP văn phòng (${clientIp})`
      : isDriverWithPhoto && !geoCheck.allowed
        ? "Tài xế chấm ngoài vùng kèm ảnh thực tế"
        : "Xác thực GPS hợp lệ";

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
          operatorName: user.fullName,
          reason: parsed.data.note?.trim()
            ? `${verifyMethodNote} · ${parsed.data.note.trim()}`
            : verifyMethodNote,
          ipAddress: clientIp,
          userAgent: extractDeviceSummary(req),
        },
      });

      return created;
    });

    return NextResponse.json(record, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Lỗi xử lý chấm công vào" }, { status: 400 });
  }
}
