"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MapPin,
  Camera,
  CheckCircle2,
  Fingerprint,
  Navigation,
  RefreshCw,
  LogOut,
  FileEdit,
  CalendarDays,
  UserCircle,
  X,
} from "lucide-react";
import type { AttendanceRecordDTO, BranchDTO, UserDTO } from "@/types/attendance";
import { InstallAppCard } from "@/components/InstallAppCard";

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function getVietnamDateAndMonth(): { today: string; month: string } {
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const iso = vn.toISOString();
  return { today: iso.slice(0, 10), month: iso.slice(0, 7) };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NT";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function EmployeeCheckInPage() {
  const router = useRouter();
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [me, setMe] = useState<UserDTO | null>(null);
  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [todayRecord, setTodayRecord] = useState<AttendanceRecordDTO | null>(null);

  const [selectedBranchId, setSelectedBranchId] = useState<number>(1);
  const [branchPickerOpen, setBranchPickerOpen] = useState(false);
  const [extrasOpen, setExtrasOpen] = useState(false);

  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>("Đang định vị GPS...");
  const [fetchingGps, setFetchingGps] = useState(false);
  const [note, setNote] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const [clock, setClock] = useState<string>("");
  const [dateLabel, setDateLabel] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    function tick() {
      const now = new Date();
      setClock(
        now.toLocaleTimeString("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
      setDateLabel(
        now.toLocaleDateString("vi-VN", {
          timeZone: "Asia/Ho_Chi_Minh",
          weekday: "long",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        })
      );
    }
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  const loadData = useCallback(async () => {
    const { today, month } = getVietnamDateAndMonth();
    const [meRes, brRes, histRes] = await Promise.all([
      fetch("/api/auth/me", { cache: "no-store" }),
      fetch("/api/branches", { cache: "no-store" }),
      fetch(`/api/attendance/me?month=${month}`, { cache: "no-store" }),
    ]);

    if (meRes.ok) {
      const user: UserDTO = await meRes.json();
      setMe(user);
      setSelectedBranchId(user.defaultBranchId);
    }
    if (brRes.ok) {
      setBranches(await brRes.json());
    }
    if (histRes.ok) {
      const list: AttendanceRecordDTO[] = await histRes.json();
      const found = list.find((r) => r.workDate === today) ?? null;
      setTodayRecord(found);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const requestGps = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("Trình duyệt chưa hỗ trợ GPS — hãy mở bằng Safari hoặc Chrome.");
      return;
    }
    setFetchingGps(true);
    setGpsStatus("Đang định vị GPS...");

    const onSuccess = (pos: GeolocationPosition) => {
      setGps({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setGpsStatus(
        `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`
      );
      setFetchingGps(false);
    };

    const onFinalError = (err: GeolocationPositionError) => {
      setFetchingGps(false);
      if (err.code === err.PERMISSION_DENIED) {
        setGpsStatus(
          "Chưa cấp quyền Vị trí: vào Cài đặt iPhone → Quyền riêng tư → Dịch vụ định vị → Safari → Khi dùng ứng dụng."
        );
      } else if (err.code === err.TIMEOUT) {
        setGpsStatus("Định vị hơi chậm — hãy bấm lại nút 'Định vị' hoặc bước ra chỗ thoáng.");
      } else {
        setGpsStatus("Không lấy được GPS — hãy bật Vị trí (Location Services) rồi bấm 'Định vị'.");
      }
    };

    // Two-stage geolocation: high accuracy first, then graceful Wi-Fi/cell fallback for indoor iOS Safari
    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (firstErr) => {
        if (firstErr.code === firstErr.PERMISSION_DENIED) {
          onFinalError(firstErr);
          return;
        }
        navigator.geolocation.getCurrentPosition(onSuccess, onFinalError, {
          enableHighAccuracy: false,
          timeout: 15000,
          maximumAge: 30000,
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
    );
  }, []);

  useEffect(() => {
    requestGps();
  }, [requestGps]);

  const activeBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) ?? null,
    [branches, selectedBranchId]
  );

  const distanceMeters = useMemo(() => {
    if (!gps || !activeBranch) return null;
    return haversineMeters(gps.lat, gps.lng, activeBranch.latitude, activeBranch.longitude);
  }, [gps, activeBranch]);

  const withinRadius =
    distanceMeters !== null && activeBranch !== null
      ? distanceMeters <= activeBranch.radiusMeters
      : null;

  const isDriver = me?.department === "Tài xế";
  const isVerifiedLocation = Boolean(withinRadius || (isDriver && photoFile));

  function handlePhotoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setPhotoFile(file);
    if (file) {
      setPhotoPreview(URL.createObjectURL(file));
    } else {
      setPhotoPreview(null);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function handlePrimaryFingerprintTap() {
    if (submitting) return;
    // Already completed both check-in and check-out
    if (todayRecord && todayRecord.checkOutTime) return;

    // Checked in -> perform Check-out (requires GPS / office IP / driver photo)
    if (todayRecord && !todayRecord.checkOutTime) {
      if (!gps) {
        setFeedback({
          type: "err",
          text: "Chưa lấy được tọa độ GPS để chấm công ra. Hãy bấm 'Định vị' rồi thử lại.",
        });
        return;
      }
      setSubmitting(true);
      setFeedback(null);
      try {
        const formData = new FormData();
        formData.append("gpsLat", String(gps.lat));
        formData.append("gpsLng", String(gps.lng));
        if (note.trim()) formData.append("note", note.trim());
        if (photoFile) formData.append("photo", photoFile);

        const res = await fetch("/api/attendance/check-out", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          setFeedback({ type: "err", text: data.error || "Chấm công ra thất bại" });
          return;
        }
        setTodayRecord(data);
        setPhotoFile(null);
        setPhotoPreview(null);
        setNote("");
        setFeedback({
          type: "ok",
          text: `Chấm công RA CA thành công lúc ${data.checkOutTime}!`,
        });
      } catch {
        setFeedback({ type: "err", text: "Lỗi kết nối máy chủ" });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Not checked in yet -> perform Check-in
    if (!gps) {
      setFeedback({
        type: "err",
        text: "Chưa lấy được tọa độ GPS. Hãy bấm 'Định vị' và cấp quyền Vị trí để chấm công.",
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("actualBranchId", String(selectedBranchId));
      formData.append("gpsLat", String(gps.lat));
      formData.append("gpsLng", String(gps.lng));
      if (note.trim()) formData.append("note", note.trim());
      if (photoFile) formData.append("photo", photoFile);

      const res = await fetch("/api/attendance/check-in", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "err", text: data.error || "Chấm công vào thất bại" });
        return;
      }
      setTodayRecord(data);
      setPhotoFile(null);
      setPhotoPreview(null);
      setNote("");
      setFeedback({
        type: "ok",
        text: `Chấm công VÀO CA thành công lúc ${data.checkInTime} (${data.statusCode})!`,
      });
    } catch {
      setFeedback({ type: "err", text: "Lỗi kết nối máy chủ" });
    } finally {
      setSubmitting(false);
    }
  }

  const isCheckedIn = Boolean(todayRecord && !todayRecord.checkOutTime);
  const isCompleted = Boolean(todayRecord && todayRecord.checkOutTime);

  return (
    <div className="space-y-4">
      {/* Curved Deep Green Top Hero */}
      <div className="rounded-b-[32px] bg-gradient-to-b from-[#0a5c32] via-[#12693b] to-[#166534] px-4 pb-11 pt-5 text-white shadow-md">
        {/* Top Greeting Row */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {me?.avatarUrl ? (
              <img
                src={me.avatarUrl}
                alt={me.fullName}
                className="h-11 w-11 shrink-0 rounded-2xl border border-white/25 object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/20 bg-white/15 text-sm font-extrabold tracking-wide text-white">
                {getInitials(me?.fullName ?? "NT")}
              </div>
            )}
            <div className="min-w-0">
              <div className="text-[11px] text-emerald-100/90">
                Xin chào, chúc ngày làm việc hiệu quả!
              </div>
              <div className="truncate text-base font-bold leading-tight text-white">
                {me?.fullName ?? "Nhân viên Nông Thịnh"}
              </div>
              <div className="truncate text-[11px] text-emerald-200/90">
                {me ? `${me.empCode} • ${me.department}` : "Đang tải..."}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Đăng xuất"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white transition hover:bg-white/25"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        {/* Auto-detected Branch Card */}
        <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/10 px-3 py-2.5 backdrop-blur-sm">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-brand-800 shadow-sm">
              <MapPin className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-200">
                Chi nhánh chấm công
              </div>
              <div className="truncate text-sm font-bold text-white">
                {activeBranch?.name ?? "Đang tải chi nhánh..."}
              </div>
            </div>
          </div>

          {!todayRecord && (
            <button
              type="button"
              onClick={() => setBranchPickerOpen(true)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25"
            >
              <RefreshCw className="h-3 w-3" />
              Đổi điểm
            </button>
          )}
        </div>

        {/* Live Digital Clock */}
        <div className="mt-4 text-center">
          <div className="font-mono text-4xl font-extrabold tracking-widest text-white">
            {clock || "--:--:--"}
          </div>
          <div className="mt-1 text-xs font-medium capitalize text-emerald-100/90">
            {dateLabel}
          </div>
        </div>
      </div>

      {/* Overlapping Floating White GPS / Wi-Fi Verification Card */}
      <div className="px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div
          role="button"
          tabIndex={0}
          onClick={requestGps}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") requestGps();
          }}
          className="-mt-9 flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white px-3.5 py-3 shadow-md active:scale-[0.99]"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-brand-800">
              {fetchingGps ? (
                <RefreshCw className="h-5 w-5 animate-spin" />
              ) : (
                <Navigation className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    isVerifiedLocation ? "bg-emerald-500" : "bg-amber-400"
                  }`}
                />
                <span className="truncate">
                  {activeBranch?.wifiSsid
                    ? `GPS · ${activeBranch.wifiSsid}`
                    : "Xác thực vị trí GPS"}
                </span>
              </div>
              <div className="text-[11px] leading-snug text-slate-500">
                {distanceMeters !== null && activeBranch
                  ? `${
                      withinRadius ? "Hợp lệ" : "Ngoài vùng"
                    } tại ${activeBranch.name} • Cách ${distanceMeters}m (${activeBranch.radiusMeters}m)`
                  : gpsStatus}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              requestGps();
            }}
            className={`shrink-0 rounded-xl px-2.5 py-1.5 text-xs font-bold transition ${
              isVerifiedLocation
                ? "bg-emerald-100 text-brand-800"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {fetchingGps
              ? "Đang tìm..."
              : withinRadius
                ? "GPS OK"
                : isDriver && photoFile
                  ? "Có ảnh"
                  : "Định vị"}
          </button>
        </div>

        {/* iOS Safari / Zalo WebView guide when needed */}
        <div className="mt-3">
          <InstallAppCard compact />
        </div>

        {/* Feedback Alert */}
        {feedback && (
          <div
            className={`mt-3 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold ${
              feedback.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* CENTERPIECE CIRCULAR FINGERPRINT CHECK-IN / CHECK-OUT BUTTON */}
        <div className="my-6 flex flex-col items-center justify-center">
          <div className="relative flex items-center justify-center">
            {/* Soft outer pulse ring */}
            {!isCompleted && (
              <div
                className={`absolute h-52 w-52 rounded-full opacity-25 ${
                  isCheckedIn
                    ? "animate-pulse bg-amber-300"
                    : "animate-pulse bg-emerald-300"
                }`}
              />
            )}

            <button
              type="button"
              disabled={submitting || isCompleted}
              onClick={handlePrimaryFingerprintTap}
              className={`relative flex h-44 w-44 flex-col items-center justify-center rounded-full border-[6px] border-white text-white shadow-[0_16px_38px_rgba(22,101,52,0.32)] transition duration-150 active:scale-95 disabled:cursor-default ${
                isCompleted
                  ? "bg-gradient-to-b from-emerald-600 to-brand-800 opacity-95"
                  : isCheckedIn
                  ? "bg-gradient-to-b from-amber-500 to-amber-700 shadow-[0_16px_38px_rgba(217,119,6,0.35)] hover:from-amber-600 hover:to-amber-800"
                  : "bg-gradient-to-b from-[#157a44] to-[#0f5b32] hover:from-[#166534] hover:to-[#14532d]"
              }`}
            >
              {isCompleted ? (
                <CheckCircle2 className="mb-1.5 h-12 w-12 text-emerald-100" />
              ) : (
                <Fingerprint className="mb-1.5 h-12 w-12 stroke-[1.75] text-white" />
              )}

              <span className="whitespace-pre-line text-center text-base font-extrabold uppercase leading-tight tracking-wide">
                {submitting
                  ? "ĐANG XỬ LÝ"
                  : isCompleted
                  ? "HOÀN THÀNH"
                  : isCheckedIn
                  ? "CHẤM CÔNG\nRA CA"
                  : "CHẤM CÔNG\nVÀO CA"}
              </span>

              <span className="mt-1 text-[11px] font-medium text-white/85">
                {isCompleted ? "Hẹn gặp lại ngày mai" : "1 chạm xác nhận"}
              </span>
            </button>
          </div>

          {isDriver && !todayRecord && (
            <p className="mt-2.5 text-center text-[11px] font-medium text-slate-500">
              Tài xế giao nhận ngoài chi nhánh vui lòng bấm <strong>Chụp ảnh</strong> bên dưới trước khi chấm.
            </p>
          )}
        </div>

        {/* 2-Column Today's Check-in / Check-out Time Card */}
        <div className="grid grid-cols-2 divide-x divide-slate-100 rounded-2xl border border-slate-100 bg-white py-4 shadow-sm">
          <div className="px-3 text-center">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Giờ vào hôm nay
            </div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-slate-800">
              {todayRecord?.checkInTime ?? "--:--"}
            </div>
            <div
              className={`mt-0.5 text-xs font-semibold ${
                todayRecord?.statusCode === "T"
                  ? "text-amber-600"
                  : todayRecord?.checkInTime
                  ? "text-emerald-700"
                  : "text-slate-400"
              }`}
            >
              {todayRecord?.checkInTime
                ? todayRecord.statusCode === "T"
                  ? `Đi trễ (${todayRecord.lateMinutes}p)`
                  : "Đúng giờ (X)"
                : "Chưa chấm"}
            </div>
          </div>

          <div className="px-3 text-center">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
              Giờ ra hôm nay
            </div>
            <div className="mt-1 font-mono text-2xl font-extrabold text-slate-800">
              {todayRecord?.checkOutTime ?? "--:--"}
            </div>
            <div
              className={`mt-0.5 text-xs font-semibold ${
                todayRecord?.checkOutTime ? "text-emerald-700" : "text-slate-400"
              }`}
            >
              {todayRecord?.checkOutTime ? "Đã chấm ra" : "Chưa chấm"}
            </div>
          </div>
        </div>

        {/* Photo Preview if chosen */}
        {photoPreview && !todayRecord && (
          <div className="relative mt-3 overflow-hidden rounded-2xl border border-emerald-200 bg-white p-2 shadow-sm">
            <img
              src={photoPreview}
              alt="Ảnh chấm công"
              className="h-32 w-full rounded-xl object-cover"
            />
            <button
              type="button"
              onClick={() => {
                setPhotoFile(null);
                setPhotoPreview(null);
              }}
              className="absolute right-3 top-3 rounded-full bg-black/60 p-1 text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Hidden Camera File Input */}
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handlePhotoChange}
          className="hidden"
        />

        {/* 4 Quick Action Tiles (matching reference mockup bottom grid) */}
        <div className="mt-4 grid grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-100 bg-white px-2 py-3 text-center shadow-sm transition hover:border-brand-600"
          >
            <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-brand-800">
              <Camera className="h-5 w-5" />
              {photoFile && (
                <span className="absolute -right-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-emerald-500" />
              )}
            </span>
            <span className="text-[11px] font-semibold text-slate-700">Chụp ảnh</span>
          </button>

          <button
            type="button"
            onClick={() => setExtrasOpen((v) => !v)}
            className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl border bg-white px-2 py-3 text-center shadow-sm transition ${
              extrasOpen ? "border-brand-700 ring-1 ring-brand-700/20" : "border-slate-100"
            }`}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <FileEdit className="h-5 w-5" />
            </span>
            <span className="text-[11px] font-semibold text-slate-700">Ghi chú</span>
          </button>

          <Link
            href="/employee/history"
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-100 bg-white px-2 py-3 text-center shadow-sm transition hover:border-brand-600"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
              <CalendarDays className="h-5 w-5" />
            </span>
            <span className="text-[11px] font-semibold text-slate-700">Bảng công</span>
          </Link>

          <Link
            href="/employee/profile"
            className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-100 bg-white px-2 py-3 text-center shadow-sm transition hover:border-brand-600"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
              <UserCircle className="h-5 w-5" />
            </span>
            <span className="text-[11px] font-semibold text-slate-700">Hồ sơ</span>
          </Link>
        </div>

        {/* Collapsible Extras Panel (Note only — Wi-Fi IP verified server-side) */}
        {extrasOpen && (
          <div className="mt-3 space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700">
                Ghi chú chấm công
              </span>
              <button
                type="button"
                onClick={() => setExtrasOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú chấm công (VD: Giao hàng cảng Cát Lái...)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-brand-700 focus:outline-none"
            />
            <p className="text-[11px] text-slate-400">
              Vị trí được xác thực tự động qua GPS thật hoặc IP mạng văn phòng tại máy chủ.
            </p>
          </div>
        )}
      </div>

      {/* Branch Picker Bottom Sheet Modal */}
      {branchPickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          onClick={() => setBranchPickerOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Chọn chi nhánh chấm công</h3>
              <button
                type="button"
                onClick={() => setBranchPickerOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2">
              {branches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setSelectedBranchId(b.id);
                    setBranchPickerOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                    selectedBranchId === b.id
                      ? "border-brand-700 bg-brand-50 text-brand-900"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold">{b.name}</div>
                    <div className="text-xs text-slate-500">
                      {b.code} · Bán kính {b.radiusMeters}m
                    </div>
                  </div>
                  {selectedBranchId === b.id && (
                    <CheckCircle2 className="h-5 w-5 text-brand-700" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
