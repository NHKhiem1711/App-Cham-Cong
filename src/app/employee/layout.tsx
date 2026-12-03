"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Sprout,
  Home,
  History,
  UserCircle,
  LogOut,
} from "lucide-react";
import type { UserDTO } from "@/types/attendance";

export default function EmployeeLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<UserDTO | null>(null);

  const isHome = pathname === "/employee";

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(setMe)
      .catch(() => setMe(null));
  }, [pathname]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="mx-auto flex min-h-screen max-w-md flex-col bg-[#f5f7f6] shadow-xl">
        {/* Compact Top Header for subpages (/history, /profile); Home renders full curved hero */}
        {!isHome && (
          <header className="sticky top-0 z-20 flex items-center justify-between bg-brand-800 px-4 py-3.5 text-white shadow">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
                <Sprout className="h-5 w-5 text-emerald-200" />
              </div>
              <div>
                <div className="text-sm font-bold leading-tight">Nông Thịnh</div>
                <div className="text-[11px] text-emerald-200">
                  {me ? `${me.fullName} (${me.empCode})` : "App Nhân viên"}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              title="Đăng xuất"
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Thoát
            </button>
          </header>
        )}

        {/* Main Scrollable Content */}
        <main className={isHome ? "flex-1 pb-24" : "flex-1 p-4 pb-24"}>
          {children}
        </main>

        {/* Bottom Mobile Tab Bar */}
        <nav className="fixed bottom-0 left-1/2 z-20 flex w-full max-w-md -translate-x-1/2 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(0,0,0,0.04)]">
          <Link
            href="/employee"
            className={`flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-xs font-semibold transition ${
              isHome ? "text-brand-800" : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <Home className="h-5 w-5" />
            <span>Trang chủ</span>
          </Link>
          <Link
            href="/employee/history"
            className={`flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-xs font-semibold transition ${
              pathname.startsWith("/employee/history")
                ? "text-brand-800"
                : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <History className="h-5 w-5" />
            <span>Lịch sử</span>
          </Link>
          <Link
            href="/employee/profile"
            className={`flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-xs font-semibold transition ${
              pathname.startsWith("/employee/profile")
                ? "text-brand-800"
                : "text-slate-400 hover:text-slate-600"
            }`}
          >
            <UserCircle className="h-5 w-5" />
            <span>Cá nhân</span>
          </Link>
        </nav>
      </div>
    </div>
  );
}
