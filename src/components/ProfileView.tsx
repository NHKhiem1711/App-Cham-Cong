"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Save,
  Lock,
  Briefcase,
  Building2,
  Clock,
  Calendar,
  Phone,
  MapPin,
  Mail,
  User as UserIcon,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import type { ProfileResponseDTO } from "@/types/attendance";
import { formatVnd } from "@/components/StatusBadge";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NT";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function ProfileView({ compact = false }: { compact?: boolean }) {
  const [data, setData] = useState<ProfileResponseDTO | null>(null);
  const [loading, setLoading] = useState(true);

  // Editable personal info
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [address, setAddress] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Avatar upload
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Change password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/profile", { cache: "no-store" });
      if (res.ok) {
        const json: ProfileResponseDTO = await res.json();
        setData(json);
        setFullName(json.user.fullName ?? "");
        setPhone(json.user.phone ?? "");
        setDateOfBirth(json.user.dateOfBirth ?? "");
        setAddress(json.user.address ?? "");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  async function handleAvatarSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setProfileMsg(null);
    try {
      const formData = new FormData();
      formData.append("avatar", file);
      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setProfileMsg({ ok: false, text: json.error || "Không thể tải ảnh đại diện" });
        return;
      }
      setData((prev) => (prev ? { ...prev, user: json } : prev));
      setProfileMsg({ ok: true, text: "Đã cập nhật ảnh đại diện thành công!" });
    } catch {
      setProfileMsg({ ok: false, text: "Lỗi kết nối khi tải ảnh đại diện" });
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMsg(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          phone: phone || null,
          dateOfBirth: dateOfBirth || null,
          address: address || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setProfileMsg({ ok: false, text: json.error || "Không thể lưu hồ sơ" });
        return;
      }
      setData((prev) => (prev ? { ...prev, user: json } : prev));
      setProfileMsg({ ok: true, text: "Đã lưu thông tin hồ sơ cá nhân!" });
    } catch {
      setProfileMsg({ ok: false, text: "Lỗi kết nối máy chủ" });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordMsg(null);
    if (newPassword.length < 6) {
      setPasswordMsg({ ok: false, text: "Mật khẩu mới phải từ 6 ký tự trở lên" });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ ok: false, text: "Mật khẩu xác nhận không khớp" });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch("/api/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPasswordMsg({ ok: false, text: json.error || "Không thể đổi mật khẩu" });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMsg({ ok: true, text: "Đổi mật khẩu thành công!" });
    } catch {
      setPasswordMsg({ ok: false, text: "Lỗi kết nối máy chủ" });
    } finally {
      setSavingPassword(false);
    }
  }

  if (loading || !data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
        Đang tải hồ sơ cá nhân...
      </div>
    );
  }

  const { user, monthlySummary } = data;

  return (
    <div className="space-y-5">
      {/* Hero Banner with Avatar Upload */}
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-brand-800 to-brand-900 p-5 text-white shadow-lg">
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
          <div className="relative">
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName}
                className="h-20 w-20 rounded-full border-4 border-white/25 object-cover shadow"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white/25 bg-emerald-500/30 text-2xl font-extrabold text-white shadow">
                {getInitials(user.fullName)}
              </div>
            )}
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
              title="Đổi ảnh đại diện"
              className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-white text-brand-800 shadow-md transition hover:bg-emerald-50 disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleAvatarSelect}
              className="hidden"
            />
          </div>

          <div className="text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h1 className="text-xl font-bold">{user.fullName}</h1>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-mono text-xs font-semibold">
                {user.empCode}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-emerald-100">
              {user.position || user.department} · {user.defaultBranch?.name}
            </p>
            {user.email && (
              <p className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-200/90">
                <Mail className="h-3.5 w-3.5" /> {user.email}
              </p>
            )}
          </div>
        </div>

        {/* Monthly Summary Strip */}
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl bg-white/10 p-3 text-center backdrop-blur-sm">
            <div className="text-[11px] text-emerald-200">Công tháng {monthlySummary.month}</div>
            <div className="mt-0.5 text-lg font-extrabold">{monthlySummary.payableDays} ngày</div>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 text-center backdrop-blur-sm">
            <div className="text-[11px] text-emerald-200">Đi trễ (T)</div>
            <div className="mt-0.5 text-lg font-extrabold">{monthlySummary.lateDays} lần</div>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 text-center backdrop-blur-sm">
            <div className="text-[11px] text-emerald-200">Tăng ca (OT)</div>
            <div className="mt-0.5 text-lg font-extrabold">{monthlySummary.totalOtHours}h</div>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 text-center backdrop-blur-sm">
            <div className="text-[11px] text-emerald-200">Tạm tính lương</div>
            <div className="mt-0.5 text-base font-extrabold">
              {formatVnd(monthlySummary.estimatedSalary)}
            </div>
          </div>
        </div>
      </div>

      <div className={`grid gap-5 ${compact ? "grid-cols-1" : "lg:grid-cols-2"}`}>
        {/* Work Info (Read-only from HR) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-slate-900">
            <Briefcase className="h-4 w-4 text-brand-700" />
            Thông tin công tác
          </h2>
          <dl className="divide-y divide-slate-100 text-sm">
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Mã nhân viên</dt>
              <dd className="font-mono font-semibold text-slate-900">{user.empCode}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Bộ phận</dt>
              <dd className="font-semibold text-slate-900">{user.department}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Chức vụ</dt>
              <dd className="font-medium text-slate-800">{user.position || "Chưa cập nhật"}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="flex items-center gap-1 text-slate-500">
                <Building2 className="h-3.5 w-3.5" /> Chi nhánh mặc định
              </dt>
              <dd className="font-medium text-slate-800">{user.defaultBranch?.name || "—"}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="flex items-center gap-1 text-slate-500">
                <Clock className="h-3.5 w-3.5" /> Ca làm việc
              </dt>
              <dd className="font-medium text-slate-800">
                {user.defaultShift
                  ? `${user.defaultShift.name} (${user.defaultShift.startTime}–${user.defaultShift.endTime})`
                  : "—"}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="flex items-center gap-1 text-slate-500">
                <Calendar className="h-3.5 w-3.5" /> Ngày vào làm
              </dt>
              <dd className="font-medium text-slate-800">{user.joinDate || "Chưa cập nhật"}</dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-slate-500">Đơn giá ngày công</dt>
              <dd className="font-bold text-brand-800">{formatVnd(user.dailyWage)}</dd>
            </div>
          </dl>
        </div>

        {/* Editable Personal Info */}
        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <UserIcon className="h-4 w-4 text-brand-700" />
            Thông tin cá nhân
          </h2>

          {profileMsg && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                profileMsg.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-700"
              }`}
            >
              {profileMsg.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{profileMsg.text}</span>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Họ và tên</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-600">
                <Phone className="h-3.5 w-3.5" /> Số điện thoại
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0901 234 567"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Ngày sinh</label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-600">
              <MapPin className="h-3.5 w-3.5" /> Địa chỉ liên hệ
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Số nhà, đường, quận/huyện..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-800 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-brand-900 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {savingProfile ? "Đang lưu..." : "Lưu thay đổi hồ sơ"}
          </button>
        </form>
      </div>

      {/* Change Password Card */}
      <form
        onSubmit={handleChangePassword}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Lock className="h-4 w-4 text-brand-700" />
          Đổi mật khẩu đăng nhập
        </h2>

        {passwordMsg && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
              passwordMsg.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
          >
            {passwordMsg.ok ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{passwordMsg.text}</span>
          </div>
        )}

        <div className={`grid gap-3 ${compact ? "grid-cols-1" : "md:grid-cols-3"}`}>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Mật khẩu hiện tại
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Mật khẩu mới (tối thiểu 6 ký tự)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Xác nhận mật khẩu mới
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPassword}
            className="inline-flex items-center gap-2 rounded-xl border border-brand-700 bg-brand-50 px-5 py-2.5 text-sm font-bold text-brand-800 hover:bg-brand-100 disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            {savingPassword ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
          </button>
        </div>
      </form>
    </div>
  );
}
