"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Sprout,
  ClipboardCheck,
  CalendarRange,
  History,
  Users,
  Settings,
  User as UserIcon,
  ChevronDown,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import type { UserDTO } from "@/types/attendance";
import { AdminNotificationCenter } from "@/components/AdminNotificationCenter";

const NAV_ITEMS = [
  { href: "/admin", label: "Chấm công thủ công", icon: ClipboardCheck, exact: true },
  { href: "/admin/monthly", label: "Bảng công tháng", icon: CalendarRange, exact: false },
  { href: "/admin/audit", label: "Nhật ký đối chiếu", icon: History, exact: false },
  { href: "/admin/users", label: "Quản lý nhân sự", icon: Users, exact: false },
  { href: "/admin/settings", label: "Cấu hình hệ thống", icon: Settings, exact: false },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<UserDTO | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((u) => setMe(u))
      .catch(() => setMe(null));
  }, [pathname]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  async function handleLogout() {
    setProfileMenuOpen(false);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Mobile Header */}
      <div className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between bg-brand-900 px-4 text-white lg:hidden">
        <div className="flex items-center gap-2 font-bold">
          <Sprout className="h-5 w-5 text-emerald-300" />
          <span>Nông Thịnh Admin</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="rounded-lg p-1.5 hover:bg-white/10"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Overlay for mobile sidebar */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar (4 main tabs only) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-screen w-64 shrink-0 flex-col bg-brand-900 text-white transition-transform lg:sticky lg:top-0 lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-white/10 px-6 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-800 ring-1 ring-emerald-400/30">
            <Sprout className="h-6 w-6 text-emerald-300" />
          </div>
          <div>
            <div className="text-base font-bold leading-tight">Nông Thịnh</div>
            <div className="text-xs text-emerald-200/80">Quản trị Chấm công</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-brand-800 text-white shadow-sm ring-1 ring-emerald-400/30"
                    : "text-emerald-100/80 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold text-emerald-50 transition hover:bg-rose-600 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex flex-1 flex-col pt-14 lg:pt-0">
        {/* Top Header Bar: Notification Bell + Top-right User Profile Dropdown */}
        <header className="sticky top-14 z-20 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur-sm sm:px-6 lg:top-0 lg:px-8">
          <div className="text-xs font-semibold text-slate-500">
            Đất Lành Nông Thịnh · Bảng điều khiển Quản trị
          </div>

          <div className="flex items-center gap-3">
            <AdminNotificationCenter />

            <div className="h-7 w-px bg-slate-200" />

            {/* Top-right Profile Trigger (matches reference screenshot) */}
            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-2.5 rounded-xl px-2 py-1 text-left transition hover:bg-slate-100"
              >
                <div className="hidden text-right sm:block">
                  <div className="text-sm font-semibold leading-tight text-slate-900">
                    {me?.fullName ?? "Quản trị viên"}
                  </div>
                  <div className="text-xs text-slate-500">
                    {me?.position || "Quản trị viên"}
                  </div>
                </div>

                {me?.avatarUrl ? (
                  <img
                    src={me.avatarUrl}
                    alt={me.fullName}
                    className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-emerald-200"
                  />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-brand-800">
                    <UserIcon className="h-5 w-5" />
                  </div>
                )}

                <ChevronDown
                  className={`h-4 w-4 text-slate-400 transition-transform ${
                    profileMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 top-12 z-50 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 shadow-xl">
                  <div className="border-b border-slate-100 px-4 py-2.5">
                    <div className="truncate text-sm font-bold text-slate-900">
                      {me?.fullName ?? "Quản trị viên"}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {me?.email || me?.empCode || "ADMIN"}
                    </div>
                  </div>

                  <Link
                    href="/admin/profile"
                    onClick={() => setProfileMenuOpen(false)}
                    className={`flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium transition hover:bg-slate-50 ${
                      pathname.startsWith("/admin/profile")
                        ? "bg-emerald-50 text-brand-800"
                        : "text-slate-700"
                    }`}
                  >
                    <UserIcon className="h-4 w-4 text-brand-700" />
                    <span>Hồ sơ cá nhân</span>
                  </Link>

                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-sm font-medium text-rose-600 transition hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}
