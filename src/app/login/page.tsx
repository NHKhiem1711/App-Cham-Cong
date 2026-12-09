"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Sprout,
  Lock,
  User as UserIcon,
  Phone,
  KeyRound,
  ArrowRight,
  ShieldCheck,
  Smartphone,
  Truck,
  CheckCircle2,
  Info,
} from "lucide-react";
import { InstallAppCard } from "@/components/InstallAppCard";

interface PublicBranch {
  id: number;
  code: string;
  name: string;
}

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  google_not_configured:
    "Chưa cấu hình GOOGLE_CLIENT_ID và GOOGLE_CLIENT_SECRET trong file .env.",
  google_state_invalid: "Phiên đăng nhập Google không hợp lệ, vui lòng thử lại.",
  google_token_failed: "Không thể xác thực mã đăng nhập từ Google.",
  google_profile_failed: "Không lấy được thông tin tài khoản từ Google.",
  google_email_missing: "Tài khoản Google không cung cấp địa chỉ email.",
  account_disabled: "Tài khoản của bạn đã bị khóa bởi quản trị viên.",
  google_failed: "Đăng nhập Google thất bại, vui lòng thử lại.",
};

function GoogleIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");

  // Login state
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Google OAuth status
  const [googleConfigured, setGoogleConfigured] = useState<boolean | null>(null);
  const [showGoogleGuide, setShowGoogleGuide] = useState(false);
  const [originUrl, setOriginUrl] = useState("http://localhost:3000");

  // Register by phone state
  const [regName, setRegName] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regOtp, setRegOtp] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regDepartment, setRegDepartment] = useState("Văn phòng & XNK");
  const [regBranchId, setRegBranchId] = useState<number>(1);
  const [branches, setBranches] = useState<PublicBranch[]>([]);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [otpHint, setOtpHint] = useState<string>("");
  const [devOtpCode, setDevOtpCode] = useState<string>("");
  const [pendingNotice, setPendingNotice] = useState<string>("");

  function getOrCreateWebDeviceId(): string {
    try {
      const key = "nt_web_device_id";
      let id = window.localStorage.getItem(key);
      if (!id) {
        id = `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
        window.localStorage.setItem(key, id);
      }
      return id;
    } catch {
      return "";
    }
  }

  useEffect(() => {
    setOriginUrl(window.location.origin);
    const params = new URLSearchParams(window.location.search);
    const errKey = params.get("error");
    if (errKey && GOOGLE_ERROR_MESSAGES[errKey]) {
      setError(GOOGLE_ERROR_MESSAGES[errKey]);
      if (errKey === "google_not_configured") setShowGoogleGuide(true);
    }

    fetch("/api/auth/google/status")
      .then((r) => (r.ok ? r.json() : { configured: false }))
      .then((d) => setGoogleConfigured(Boolean(d.configured)))
      .catch(() => setGoogleConfigured(false));

    fetch("/api/branches/public")
      .then((r) => (r.ok ? r.json() : []))
      .then((list: PublicBranch[]) => {
        setBranches(list);
        if (list.length > 0) setRegBranchId(list[0].id);
      })
      .catch(() => {});
  }, []);

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const deviceId = getOrCreateWebDeviceId();
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier,
          password,
          ...(deviceId ? { deviceId } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Đăng nhập thất bại");
        return;
      }
      if (data.user.role === "ADMIN") {
        router.push("/admin");
      } else {
        router.push("/employee");
      }
      router.refresh();
    } catch {
      setError("Không thể kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  }

  function handleGoogleClick() {
    setError("");
    if (googleConfigured === false) {
      setShowGoogleGuide(true);
      return;
    }
    window.location.href = "/api/auth/google";
  }

  async function handleSendOtp() {
    setError("");
    setOtpHint("");
    setDevOtpCode("");
    if (!regPhone.trim()) {
      setError("Vui lòng nhập số điện thoại trước khi gửi mã OTP");
      return;
    }
    setSendingOtp(true);
    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: regPhone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể gửi mã OTP");
        return;
      }
      setOtpHint(`Đã gửi mã OTP 6 số đến ${data.phone} (hiệu lực 5 phút).`);
      if (data.devOtp) {
        setDevOtpCode(data.devOtp);
        setRegOtp(data.devOtp);
      }
    } catch {
      setError("Lỗi kết nối khi gửi OTP");
    } finally {
      setSendingOtp(false);
    }
  }

  async function handleRegisterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/auth/register-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: regName,
          phone: regPhone,
          otpCode: regOtp,
          password: regPassword,
          department: regDepartment,
          branchId: regBranchId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Đăng ký thất bại");
        return;
      }
      if (data.pendingApproval) {
        setPendingNotice(
          data.message ||
            "Đăng ký thành công! Tài khoản đang chờ Quản trị viên / HR duyệt trước khi đăng nhập."
        );
        setMode("login");
        setIdentifier(regPhone);
        setPassword("");
        return;
      }
      router.push("/employee");
      router.refresh();
    } catch {
      setError("Không thể kết nối máy chủ");
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(demoId: string) {
    setMode("login");
    setIdentifier(demoId);
    setPassword("123456");
    setError("");
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-brand-900 via-brand-800 to-emerald-950 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
        {/* Header */}
        <div className="bg-brand-800 px-8 py-6 text-center text-white">
          <div className="mx-auto mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
            <Sprout className="h-7 w-7 text-emerald-200" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Đất Lành Nông Thịnh</h1>
          <p className="mt-1 text-xs text-emerald-100">
            Hệ thống Chấm công Đa Chi Nhánh · Web & App
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 p-1.5">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
            }}
            className={`rounded-xl py-2.5 text-sm font-bold transition ${
              mode === "login"
                ? "bg-white text-brand-800 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError("");
              setShowGoogleGuide(false);
            }}
            className={`rounded-xl py-2.5 text-sm font-bold transition ${
              mode === "register"
                ? "bg-white text-brand-800 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Đăng ký bằng SĐT
          </button>
        </div>

        <div className="p-6 sm:p-7">
          {pendingNotice && (
            <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
              {pendingNotice}
            </div>
          )}
          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {mode === "login" ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Email hoặc Số điện thoại
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="admin@nongthinh.vn hoặc 0902000001"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 text-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-10 pr-4 text-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-800 py-3 text-sm font-bold text-white shadow-md shadow-brand-900/20 transition hover:bg-brand-900 disabled:opacity-60"
              >
                {loading ? "Đang đăng nhập..." : "Đăng nhập hệ thống"}
                <ArrowRight className="h-4 w-4" />
              </button>

              {/* Divider */}
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="mx-3 shrink-0 text-xs font-medium text-slate-400">
                  hoặc tiếp tục với
                </span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              {/* Google Sign-In Button */}
              <button
                type="button"
                onClick={handleGoogleClick}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
              >
                <GoogleIcon />
                <span>Đăng nhập bằng Google</span>
              </button>

              {showGoogleGuide && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                  <div className="mb-1 flex items-center gap-1.5 font-bold">
                    <Info className="h-4 w-4 shrink-0 text-amber-700" />
                    Kích hoạt đăng nhập Google trong 2 phút:
                  </div>
                  <ol className="list-decimal space-y-1 pl-4">
                    <li>
                      Vào Google Cloud Console → <strong>APIs &amp; Services → Credentials</strong> → tạo <strong>OAuth 2.0 Client ID (Web)</strong>.
                    </li>
                    <li>
                      Thêm Authorized Redirect URI:{" "}
                      <code className="break-all rounded bg-amber-100 px-1 py-0.5 font-mono text-[11px]">
                        {originUrl}/api/auth/google/callback
                      </code>
                    </li>
                    <li>
                      Điền <code>GOOGLE_CLIENT_ID</code> và <code>GOOGLE_CLIENT_SECRET</code> vào file <code>.env</code> rồi khởi động lại <code>npm run dev</code>.
                    </li>
                  </ol>
                </div>
              )}

              <div className="border-t border-slate-100 pt-3">
                <p className="mb-2 text-center text-xs font-medium uppercase tracking-wider text-slate-400">
                  Tài khoản dùng thử nhanh (MK: 123456)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => fillDemo("admin@nongthinh.vn")}
                    className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-700 transition hover:border-brand-600 hover:bg-brand-50 hover:text-brand-800"
                  >
                    <ShieldCheck className="h-4 w-4 text-brand-700" />
                    <span>Admin HR</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemo("0902000001")}
                    className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-700 transition hover:border-brand-600 hover:bg-brand-50 hover:text-brand-800"
                  >
                    <Smartphone className="h-4 w-4 text-brand-700" />
                    <span>NV VP (SĐT)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemo("tx1@nongthinh.vn")}
                    className="flex flex-col items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-semibold text-slate-700 transition hover:border-brand-600 hover:bg-brand-50 hover:text-brand-800"
                  >
                    <Truck className="h-4 w-4 text-brand-700" />
                    <span>Tài xế</span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Họ và tên
                </label>
                <div className="relative">
                  <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-brand-700 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Số điện thoại
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      required
                      value={regPhone}
                      onChange={(e) => setRegPhone(e.target.value)}
                      placeholder="0912345678"
                      className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm focus:border-brand-700 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={sendingOtp}
                    onClick={handleSendOtp}
                    className="shrink-0 rounded-xl border border-brand-700 bg-brand-50 px-3.5 text-xs font-bold text-brand-800 hover:bg-brand-100 disabled:opacity-50"
                  >
                    {sendingOtp ? "Đang gửi..." : "Gửi mã OTP"}
                  </button>
                </div>
              </div>

              {otpHint && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <div>{otpHint}</div>
                    {devOtpCode && (
                      <div className="mt-0.5 font-mono font-bold text-brand-900">
                        Mã OTP (chế độ test local): {devOtpCode}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Mã OTP (6 số)
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={regOtp}
                      onChange={(e) => setRegOtp(e.target.value.replace(/\D/g, ""))}
                      placeholder="123456"
                      className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 font-mono text-sm tracking-widest focus:border-brand-700 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Mật khẩu (≥ 6 ký tự)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-brand-700 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Chi nhánh
                  </label>
                  <select
                    value={regBranchId}
                    onChange={(e) => setRegBranchId(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-xs focus:border-brand-700 focus:outline-none"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Bộ phận
                  </label>
                  <select
                    value={regDepartment}
                    onChange={(e) => setRegDepartment(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2.5 text-xs focus:border-brand-700 focus:outline-none"
                  >
                    <option value="Văn phòng & XNK">Văn phòng & XNK</option>
                    <option value="Tài xế">Tài xế</option>
                    <option value="Xưởng sản xuất">Xưởng sản xuất</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-800 py-3 text-sm font-bold text-white shadow-md shadow-brand-900/20 transition hover:bg-brand-900 disabled:opacity-60"
              >
                {loading ? "Đang gửi đăng ký..." : "Gửi đăng ký chờ HR duyệt"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}

          <InstallAppCard />
        </div>
      </div>

      <p className="mt-5 text-xs text-emerald-200/80">
        © 2026 Đất Lành Nông Thịnh · nongthinh.vn
      </p>
    </div>
  );
}
