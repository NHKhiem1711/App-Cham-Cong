"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import type { AuditLogDTO, BranchDTO } from "@/types/attendance";
import { SourceBadge } from "@/components/StatusBadge";

function getCurrentMonthVN(): string {
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 7);
}

const ACTION_BADGE: Record<string, string> = {
  CREATE: "bg-emerald-100 text-emerald-800",
  BULK_CREATE: "bg-sky-100 text-sky-800",
  UPDATE: "bg-amber-100 text-amber-800",
  DELETE: "bg-rose-100 text-rose-800",
};

function summarizeData(data: Record<string, unknown> | null): string {
  if (!data) return "—";
  const parts: string[] = [];
  if (data.statusCode) parts.push(`Công: ${data.statusCode}`);
  if (data.checkInTime || data.checkOutTime) {
    parts.push(`${data.checkInTime ?? "--"}–${data.checkOutTime ?? "--"}`);
  }
  if (Number(data.otHours) > 0) parts.push(`OT: ${data.otHours}h`);
  if (data.note) parts.push(`"${data.note}"`);
  return parts.join(" · ") || "—";
}

export default function AdminAuditLogsPage() {
  const [month, setMonth] = useState(getCurrentMonthVN());
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  const [branchId, setBranchId] = useState("");

  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [logs, setLogs] = useState<AuditLogDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/branches")
      .then((r) => (r.ok ? r.json() : []))
      .then(setBranches);
  }, []);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ month });
      if (source) qs.set("source", source);
      if (branchId) qs.set("branchId", branchId);
      const res = await fetch(`/api/attendance/audit-logs?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) setLogs(await res.json());
    } finally {
      setLoading(false);
    }
  }, [month, source, branchId]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  useEffect(() => {
    function handleLiveUpdate() {
      fetchLogs();
    }
    window.addEventListener("nt:attendance-updated", handleLiveUpdate);
    return () => window.removeEventListener("nt:attendance-updated", handleLiveUpdate);
  }, [fetchLogs]);

  const filteredLogs = search.trim()
    ? logs.filter((log) => {
        const q = search.trim().toLocaleLowerCase("vi");
        return [
          log.targetUser?.fullName ?? "",
          log.targetUser?.empCode ?? "",
          log.actor.fullName,
          log.actor.empCode,
          log.workDate,
          log.action,
          String(log.newData?.note ?? ""),
          String(log.oldData?.note ?? ""),
        ].some((s) => s.toLocaleLowerCase("vi").includes(q));
      })
    : logs;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Nhật ký đối chiếu (Audit Log)</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Lưu vết minh bạch mọi thao tác chấm công App, chấm hàng loạt, chỉnh sửa và xóa công.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchLogs}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Làm mới
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="min-w-[210px] flex-1">
          <label className="mb-1 block text-xs font-semibold text-slate-600">Tìm kiếm</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tên NV, mã NV, người thao tác, ghi chú..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-700 focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Tháng</label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Nguồn chấm</label>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
          >
            <option value="">Tất cả nguồn</option>
            <option value="APP">App Nhân viên (APP)</option>
            <option value="ADMIN_MANUAL">Admin chấm hộ (ADMIN_MANUAL)</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Chi nhánh</label>
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
          >
            <option value="">Tất cả chi nhánh</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Logs Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Thời điểm</th>
                <th className="px-4 py-3">Hành động</th>
                <th className="px-4 py-3">Nhân sự & Ngày công</th>
                <th className="px-4 py-3">Chi nhánh</th>
                <th className="px-4 py-3">Nguồn</th>
                <th className="px-4 py-3">Người thao tác</th>
                <th className="px-4 py-3">Dữ liệu cũ → Mới</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Đang tải nhật ký...
                  </td>
                </tr>
              ) : !filteredLogs.length ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                    Chưa có nhật ký nào khớp điều kiện lọc.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-500">
                      {new Date(log.createdAt).toLocaleString("vi-VN")}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-xs font-bold ${
                          ACTION_BADGE[log.action] ?? "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {log.targetUser
                          ? `${log.targetUser.fullName} (${log.targetUser.empCode})`
                          : "—"}
                      </div>
                      <div className="text-xs text-slate-500">Ngày công: {log.workDate || "—"}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{log.targetBranch?.name ?? "—"}</td>
                    <td className="px-4 py-3">
                      <SourceBadge source={log.source} />
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      <div className="font-medium">{log.actor.fullName}</div>
                      <div className="text-xs text-slate-400">{log.actor.empCode}</div>
                    </td>
                    <td className="max-w-[320px] px-4 py-3 text-xs">
                      {log.oldData && (
                        <div className="text-rose-700 line-through">
                          {summarizeData(log.oldData)}
                        </div>
                      )}
                      {log.newData && (
                        <div className="font-medium text-emerald-800">
                          {summarizeData(log.newData)}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
