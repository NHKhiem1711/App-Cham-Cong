"use client";

import React from "react";

const STATUS_STYLES: Record<string, { bg: string; text: string; label: string }> = {
  X: { bg: "bg-emerald-100 border-emerald-200", text: "text-emerald-800", label: "X · Đủ công" },
  T: { bg: "bg-amber-100 border-amber-200", text: "text-amber-800", label: "T · Đi trễ" },
  "X/2": { bg: "bg-sky-100 border-sky-200", text: "text-sky-800", label: "X/2 · Nửa công" },
  P: { bg: "bg-violet-100 border-violet-200", text: "text-violet-800", label: "P · Nghỉ phép" },
  KL: { bg: "bg-rose-100 border-rose-200", text: "text-rose-800", label: "KL · Không lương" },
  L2: { bg: "bg-yellow-100 border-yellow-300", text: "text-yellow-900", label: "L2 · Làm lễ (X2)" },
  "L2/2": { bg: "bg-yellow-50 border-yellow-200", text: "text-yellow-800", label: "L2/2 · Lễ 1/2 (X2)" },
};

export function StatusBadge({
  code,
  compact = false,
}: {
  code: string | null | undefined;
  compact?: boolean;
}) {
  if (!code) {
    return (
      <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
        {compact ? "—" : "Chưa chấm"}
      </span>
    );
  }
  const style = STATUS_STYLES[code] ?? {
    bg: "bg-slate-100 border-slate-200",
    text: "text-slate-700",
    label: code,
  };
  return (
    <span
      className={`inline-flex items-center justify-center rounded-md border px-2 py-0.5 text-xs font-semibold ${style.bg} ${style.text}`}
    >
      {compact ? code : style.label}
    </span>
  );
}

export function SourceBadge({ source }: { source: string | null | undefined }) {
  if (!source) {
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
        Chưa chấm
      </span>
    );
  }
  if (source === "APP") {
    return (
      <span className="inline-flex items-center rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-semibold text-brand-800">
        APP
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
      ADMIN
    </span>
  );
}

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(amount) + " ₫";
}
