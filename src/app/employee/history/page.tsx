"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MapPin, Clock, Image as ImageIcon } from "lucide-react";
import type { AttendanceRecordDTO } from "@/types/attendance";
import { StatusBadge, SourceBadge } from "@/components/StatusBadge";

function getCurrentMonthVN(): string {
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 7);
}

export default function EmployeeHistoryPage() {
  const [month, setMonth] = useState(getCurrentMonthVN());
  const [records, setRecords] = useState<AttendanceRecordDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/attendance/me?month=${month}`);
      if (res.ok) setRecords(await res.json());
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const totalDays = records.reduce((sum, r) => {
    if (r.statusCode === "X" || r.statusCode === "T") return sum + 1;
    if (r.statusCode === "X/2") return sum + 0.5;
    return sum;
  }, 0);
  const lateDays = records.filter((r) => r.statusCode === "T").length;
  const totalOt = records.reduce((sum, r) => sum + (r.otHours || 0), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-slate-900">Lịch sử chấm công</h1>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium focus:border-brand-700 focus:outline-none"
        />
      </div>

      {/* Monthly Mini Summary */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-brand-200 bg-brand-50 p-3 text-center">
          <div className="text-[11px] font-semibold text-brand-700">Ngày công</div>
          <div className="mt-1 text-xl font-extrabold text-brand-900">{totalDays}</div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-center">
          <div className="text-[11px] font-semibold text-amber-700">Đi trễ (T)</div>
          <div className="mt-1 text-xl font-extrabold text-amber-900">{lateDays}</div>
        </div>
        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-center">
          <div className="text-[11px] font-semibold text-sky-700">Tổng OT</div>
          <div className="mt-1 text-xl font-extrabold text-sky-900">{totalOt}h</div>
        </div>
      </div>

      {/* Daily Records Cards */}
      <div className="space-y-2.5">
        {loading ? (
          <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-400">
            Đang tải lịch sử...
          </div>
        ) : !records.length ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-400">
            Chưa có dữ liệu chấm công trong tháng {month}.
          </div>
        ) : (
          records.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-bold text-slate-900">{r.workDate}</span>
                <div className="flex items-center gap-1.5">
                  <SourceBadge source={r.source} />
                  <StatusBadge code={r.statusCode} compact />
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-between text-xs text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-brand-700" />
                  Vào: <strong>{r.checkInTime ?? "--:--"}</strong> · Ra:{" "}
                  <strong>{r.checkOutTime ?? "--:--"}</strong>
                </span>
                {r.otHours > 0 && (
                  <span className="font-semibold text-sky-700">OT: {r.otHours}h</span>
                )}
              </div>

              <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  {r.actualBranch?.name ?? "—"}
                </span>
                {r.photoUrl && (
                  <a
                    href={r.photoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-brand-700"
                  >
                    <ImageIcon className="h-3.5 w-3.5" /> Ảnh
                  </a>
                )}
              </div>

              {r.note && (
                <div className="mt-2 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                  {r.note}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
