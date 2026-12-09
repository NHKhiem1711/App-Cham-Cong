import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { isWithinBranchRadius } from "@/lib/geo-service";
import { getVietnamDateParts } from "@/lib/time-utils";
import { extractClientIp, extractDeviceSummary } from "@/lib/request-meta";
import { checkPeriodLockedResponse, isIpAllowedForBranch } from "@/lib/payroll-lock";
import { saveAttendancePhoto } from "@/lib/photo-storage";

const checkOutSchema = z.object({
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

  const { workDate, timeHHMM } = getVietnamDateParts();
  const lockErr = await checkPeriodLockedResponse(workDate);
  if (lockErr) return lockErr;

  const existing = await prisma.attendanceRecord.findUnique({
    where: { userId_workDate: { userId: user.id, workDate } },
    include: { actualBranch: true },
  });

  if (!existing || !existing.checkInTime) {
    return NextResponse.json(
      { error: "Bạn chưa chấm công vào hôm nay nên không thể chấm công ra" },
      { status: 400 }
    );
  }

  if (existing.checkOutTime) {
    return NextResponse.json(
      { error: `Bạn đã chấm công ra lúc ${existing.checkOutTime} rồi` },
      { status: 400 }
    );
  }

  try {
    const contentType = req.headers.get("content-type") ?? "";
    let rawInput: Record<string, unknown> = {};
    let photoFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      rawInput = {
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
      const text = await req.text();
      rawInput = text.trim() ? JSON.parse(text) : {};
    }

    const parsed = checkOutSchema.safeParse(rawInput);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Chấm công ra bắt buộc phải có tọa độ định vị GPS hợp lệ." },
        { status: 400 }
      );
    }

    if (parsed.data.isMockLocation) {
      return NextResponse.json(
        {
          error:
            "Phát hiện thiết bị đang bật giả lập vị trí (Fake GPS). Vui lòng tắt Fake GPS để chấm công ra hợp lệ.",
          mockLocationDetected: true,
        },
        { status: 403 }
      );
    }

    const branch = existing.actualBranch;
    const geoCheck = isWithinBranchRadius(
      parsed.data.gpsLat,
      parsed.data.gpsLng,
      branch.latitude,
      branch.longitude,
      branch.radiusMeters
    );

    const clientIp = extractClientIp(req);
    const officeIpMatched = isIpAllowedForBranch(clientIp, branch.allowedIps);
    const isDriverWithPhoto = user.department === "Tài xế" && photoFile !== null;

    if (!geoCheck.allowed && !officeIpMatched && !isDriverWithPhoto) {
      const hint =
        user.department === "Tài xế"
          ? "Tài xế chấm công ra ngoài phạm vi chi nhánh bắt buộc phải chụp ảnh thực tế đính kèm."
          : `Vị trí chấm ra hiện tại cách ${branch.name} ${geoCheck.distanceMeters}m (vượt bán kính cho phép ${branch.radiusMeters}m) và không thuộc mạng IP văn phòng.`;
      return NextResponse.json(
        { error: hint, distanceMeters: geoCheck.distanceMeters },
        { status: 400 }
      );
    }

    let checkOutPhotoUrl: string | null = null;
    if (photoFile) {
      checkOutPhotoUrl = await saveAttendancePhoto(photoFile, "checkout");
    }

    const extraNote = parsed.data.note?.trim();
    const mergedNote = extraNote
      ? existing.note
        ? `${existing.note} | Ra ca: ${extraNote}`
        : `Ra ca: ${extraNote}`
      : existing.note;

    const verifyMethodNote =
      officeIpMatched && !geoCheck.allowed
        ? `Chấm ra hợp lệ qua IP văn phòng (${clientIp})`
        : isDriverWithPhoto && !geoCheck.allowed
          ? "Tài xế chấm ra ngoài vùng kèm ảnh thực tế"
          : `Chấm ra hợp lệ qua GPS (cách ${geoCheck.distanceMeters}m)`;

    const updated = await prisma.$transaction(async (tx) => {
      const rec = await tx.attendanceRecord.update({
        where: { id: existing.id },
        data: {
          checkOutTime: timeHHMM,
          checkOutGpsLat: parsed.data.gpsLat,
          checkOutGpsLng: parsed.data.gpsLng,
          checkOutPhotoUrl,
          note: mergedNote,
        },
        include: { actualBranch: true },
      });

      await tx.attendanceAuditLog.create({
        data: {
          recordId: rec.id,
          action: "UPDATE",
          oldData: JSON.stringify(existing),
          newData: JSON.stringify(rec),
          actorId: user.id,
          operatorName: user.fullName,
          reason: extraNote ? `${verifyMethodNote} · ${extraNote}` : verifyMethodNote,
          ipAddress: clientIp,
          userAgent: extractDeviceSummary(req),
        },
      });

      return rec;
    });

    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "Lỗi xử lý chấm công ra" }, { status: 400 });
  }
}
