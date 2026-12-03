"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCheck,
  LogIn,
  LogOut,
  X,
  Image as ImageIcon,
  Radio,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";

export interface AttendanceNotificationItem {
  id: number;
  type: "CHECK_IN" | "CHECK_OUT";
  empCode: string;
  employeeName: string;
  department: string;
  branchName: string;
  workDate: string;
  time: string;
  statusCode: string;
  photoUrl: string | null;
  note: string | null;
  createdAt: string;
}

const READ_ID_STORAGE_KEY = "nt_admin_read_notif_id";

function playChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.3);
  } catch {
    // Browser autoplay policy may block audio before first user gesture — ignore safely
  }
}

export function AdminNotificationCenter() {
  const [items, setItems] = useState<AttendanceNotificationItem[]>([]);
  const [toasts, setToasts] = useState<AttendanceNotificationItem[]>([]);
  const [readId, setReadId] = useState<number>(0);
  const [open, setOpen] = useState(false);

  const latestIdRef = useRef<number>(0);
  const initializedRef = useRef<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const stored = Number(localStorage.getItem(READ_ID_STORAGE_KEY) || "0");
      if (Number.isFinite(stored) && stored > 0) {
        setReadId(stored);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const poll = useCallback(async () => {
    try {
      const qs = initializedRef.current
        ? `?sinceId=${latestIdRef.current}`
        : "?limit=25";
      const res = await fetch(`/api/attendance/notifications${qs}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data: { latestId: number; items: AttendanceNotificationItem[] } =
        await res.json();

      if (!initializedRef.current) {
        initializedRef.current = true;
        latestIdRef.current = data.latestId;
        setItems(data.items);
        return;
      }

      if (data.items.length > 0) {
        latestIdRef.current = Math.max(latestIdRef.current, data.latestId);
        setItems((prev) => {
          const existingIds = new Set(prev.map((x) => x.id));
          const fresh = data.items.filter((x) => !existingIds.has(x.id));
          return [...fresh, ...prev].slice(0, 30);
        });

        setToasts((prev) => {
          const existingIds = new Set(prev.map((x) => x.id));
          const fresh = data.items.filter((x) => !existingIds.has(x.id));
          return [...fresh, ...prev].slice(0, 4);
        });

        playChime();

        // Auto-dismiss each incoming toast after 10 seconds
        for (const item of data.items) {
          setTimeout(() => dismissToast(item.id), 10_000);
        }

        // Notify Admin pages to refresh their tables live without F5
        window.dispatchEvent(
          new CustomEvent("nt:attendance-updated", { detail: data.items })
        );
      }
    } catch {
      // Network hiccup — next poll will recover
    }
  }, [dismissToast]);

  useEffect(() => {
    poll();
    const timer = setInterval(poll, 3500);
    return () => clearInterval(timer);
  }, [poll]);

  const unreadCount = items.filter((i) => i.id > readId).length;

  function markAllRead() {
    const newest = items[0]?.id ?? latestIdRef.current;
    setReadId(newest);
    try {
      localStorage.setItem(READ_ID_STORAGE_KEY, String(newest));
    } catch {
      // Ignore
    }
  }

  function handleToggleBell() {
    setOpen((prev) => !prev);
  }

  return (
    <>
      {/* Bell + Dropdown */}
      <div ref={containerRef} className="relative flex items-center gap-3">
        <div className="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-brand-800 sm:inline-flex">
          <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-600" />
          <span>Theo dõi chấm công trực tiếp</span>
        </div>

        <button
          type="button"
          onClick={handleToggleBell}
          aria-label="Thông báo chấm công"
          className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-brand-700 hover:text-brand-800"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-600 px-1 text-[11px] font-bold text-white shadow">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>

        {open && (
          <div className="absolute right-0 top-12 z-50 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:w-96">
            <div className="flex items-center justify-between border-b border-slate-100 bg-brand-900 px-4 py-3 text-white">
              <div>
                <div className="text-sm font-bold">Thông báo chấm công App</div>
                <div className="text-[11px] text-emerald-200">
                  Cập nhật tự động mỗi vài giây
                </div>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/25"
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Đã đọc
                </button>
              )}
            </div>

            <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
              {items.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-slate-400">
                  Chưa có lượt chấm công nào từ App Nhân viên.
                </div>
              ) : (
                items.map((item) => {
                  const isUnread = item.id > readId;
                  return (
                    <Link
                      key={item.id}
                      href="/admin"
                      onClick={() => {
                        setOpen(false);
                        markAllRead();
                      }}
                      className={`block px-4 py-3 transition hover:bg-slate-50 ${
                        isUnread ? "bg-emerald-50/50" : "bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                              item.type === "CHECK_IN"
                                ? "bg-emerald-100 text-brand-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {item.type === "CHECK_IN" ? (
                              <LogIn className="h-4 w-4" />
                            ) : (
                              <LogOut className="h-4 w-4" />
                            )}
                          </span>
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              {item.employeeName}{" "}
                              <span className="font-mono text-xs font-normal text-slate-500">
                                ({item.empCode})
                              </span>
                            </div>
                            <div className="text-xs text-slate-600">
                              Vừa{" "}
                              <strong
                                className={
                                  item.type === "CHECK_IN"
                                    ? "text-brand-800"
                                    : "text-amber-700"
                                }
                              >
                                {item.type === "CHECK_IN"
                                  ? "Chấm công VÀO"
                                  : "Chấm công RA"}
                              </strong>{" "}
                              lúc <strong>{item.time || "--:--"}</strong>
                            </div>
                          </div>
                        </div>
                        <StatusBadge code={item.statusCode} compact />
                      </div>

                      <div className="mt-1.5 flex items-center justify-between pl-9 text-[11px] text-slate-500">
                        <span>
                          {item.branchName} · {item.workDate}
                        </span>
                        {item.photoUrl && (
                          <span className="inline-flex items-center gap-0.5 font-medium text-brand-700">
                            <ImageIcon className="h-3 w-3" /> Có ảnh
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Live Floating Toast Stack (top-right) */}
      {toasts.length > 0 && (
        <div className="fixed right-4 top-16 z-50 flex w-80 flex-col gap-2.5 sm:w-96 lg:top-4">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="flex items-start gap-3 rounded-2xl border-l-4 border-brand-700 bg-white p-4 shadow-2xl ring-1 ring-slate-200"
            >
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  t.type === "CHECK_IN"
                    ? "bg-emerald-100 text-brand-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {t.type === "CHECK_IN" ? (
                  <LogIn className="h-5 w-5" />
                ) : (
                  <LogOut className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-brand-800">
                    {t.type === "CHECK_IN"
                      ? "Nhân viên vừa chấm công VÀO"
                      : "Nhân viên vừa chấm công RA"}
                  </span>
                  <button
                    type="button"
                    onClick={() => dismissToast(t.id)}
                    className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-0.5 text-sm font-bold text-slate-900">
                  {t.employeeName} ({t.empCode})
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span>
                    Lúc <strong>{t.time || "--:--"}</strong> · {t.branchName}
                  </span>
                  <StatusBadge code={t.statusCode} compact />
                </div>
                {t.note && (
                  <div className="mt-1 truncate text-xs italic text-slate-500">
                    &ldquo;{t.note}&rdquo;
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
