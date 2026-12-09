"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, Search, RotateCcw, Monitor, Globe, X } from "lucide-react";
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
  RESTORE: "bg-violet-100 text-violet-800",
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
  const [currentAdminName, setCurrentAdminName] = useState("");

  // Restore modal state
  const [restoreTarget, setRestoreTarget] = useState<AuditLogDTO | null>(null);
  const [restoreOperator, setRestoreOperator] = useState("");
  const [restoreReason, setRestoreReason] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    fetch("/api/branches")
      .then((r) => (r.ok ? r.json() : []))
      .then(setBranches);
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        if (me?.fullName) setCurrentAdminName(me.fullName);
      });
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

  function openRestoreModal(log: AuditLogDTO) {
    setRestoreTarget(log);
    setRestoreOperator(currentAdminName);
    setRestoreReason("");
    setRestoreError("");
  }

  async function handleConfirmRestore(e: React.FormEvent) {
    e.preventDefault();
    if (!restoreTarget) return;
    if (restoreReason.trim().length < 3) {
      setRestoreError("Vui lòng nhập lý do khôi phục (tối thiểu 3 ký tự).");
      return;
    }
    setRestoring(true);
    setRestoreError("");
    try {
      const res = await fetch(`/api/attendance/audit-logs/${restoreTarget.id}/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operatorName: restoreOperator.trim() || currentAdminName || null,
          reason: restoreReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRestoreError(data.error || "Không thể khôi phục bản ghi");
        return;
      }
      setToast(
        `Đã khôi phục công ngày ${restoreTarget.workDate} của ${
          restoreTarget.targetUser?.fullName ?? "nhân sự"
        } về trạng thái cũ thành công.`
      );
      setRestoreTarget(null);
      await fetchLogs();
    } catch {
      setRestoreError("Lỗi kết nối máy chủ");
    } finally {
      setRestoring(false);
    }
  }

  const filteredLogs = search.trim()
    ? logs.filter((log) => {
        const q = search.trim().toLocaleLowerCase("vi");
        return [
          log.targetUser?.fullName ?? "",
          log.targetUser?.empCode ?? "",
          log.actor.fullName,
          log.actor.empCode,
          log.operatorName ?? "",
          log.reason ?? "",
          log.ipAddress ?? "",
          log.userAgent ?? "",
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
            Lưu vết minh bạch người trực tiếp thao tác, lý do chỉnh sửa, địa chỉ IP, thiết bị và hỗ trợ khôi phục bản cũ.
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

      {toast && (
        <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-900">
          {toast}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="min-w-[230px] flex-1">
          <label className="mb-1 block text-xs font-semibold text-slate-600">Tìm kiếm</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tên NV, người thao tác, IP, lý do..."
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
                <th className="px-4 py-3">Nhân sự &amp; Ngày công</th>
                <th className="px-4 py-3">Nguồn</th>
                <th className="px-4 py-3">Người thao tác</th>
                <th className="px-4 py-3">IP &amp; Thiết bị</th>
                <th className="px-4 py-3">Dữ liệu cũ → Mới &amp; Lý do</th>
                <th className="px-4 py-3 text-right">Khôi phục</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    Đang tải nhật ký...
                  </td>
                </tr>
              ) : !filteredLogs.length ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    Chưa có nhật ký nào khớp điều kiện lọc.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log) => {
                  const canRestore = Boolean(
                    log.oldData && (log.action === "UPDATE" || log.action === "DELETE" || log.action === "BULK_CREATE")
                  );
                  const displayOperator = log.operatorName || log.actor.fullName;
                  const differentOperator =
                    log.operatorName && log.operatorName.trim() !== log.actor.fullName.trim();

                  return (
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
                        <div className="text-xs text-slate-500">
                          Ngày: {log.workDate || "—"} · {log.targetBranch?.name ?? "—"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <SourceBadge source={log.source} />
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div className="font-semibold text-slate-900">{displayOperator}</div>
                        <div className="text-xs text-slate-400">
                          {differentOperator
                            ? `TK: ${log.actor.fullName} (${log.actor.empCode})`
                            : log.actor.empCode}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        <div className="inline-flex items-center gap-1 font-mono font-medium text-slate-700">
                          <Globe className="h-3.5 w-3.5 text-slate-400" />
                          {log.ipAddress || "—"}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                          <Monitor className="h-3 w-3 text-slate-400" />
                          {log.userAgent || "—"}
                        </div>
                      </td>
                      <td className="max-w-[300px] px-4 py-3 text-xs">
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
                        {log.reason && (
                          <div className="mt-1 rounded bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                            Lý do: {log.reason}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canRestore ? (
                          <button
                            type="button"
                            onClick={() => openRestoreModal(log)}
                            className="inline-flex items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1.5 text-xs font-semibold text-violet-800 hover:bg-violet-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Khôi phục
                          </button>
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Restore Modal */}
      {restoreTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Khôi phục dữ liệu chấm công cũ
                </h3>
                <p className="text-xs text-slate-500">
                  {restoreTarget.targetUser?.fullName} · Ngày {restoreTarget.workDate} (Log #
                  {restoreTarget.id})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRestoreTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmRestore} className="space-y-4 p-6">
              <div className="rounded-xl border border-violet-200 bg-violet-50 p-3 text-xs text-violet-900">
                <div className="font-bold">Dữ liệu sẽ được khôi phục về:</div>
                <div className="mt-1 font-medium">{summarizeData(restoreTarget.oldData)}</div>
              </div>

              {restoreError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {restoreError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Tên người trực tiếp khôi phục
                </label>
                <input
                  type="text"
                  value={restoreOperator}
                  onChange={(e) => setRestoreOperator(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Lý do khôi phục <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={restoreReason}
                  onChange={(e) => setRestoreReason(e.target.value)}
                  placeholder="VD: Admin 2 sửa nhầm công của Admin 1..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setRestoreTarget(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={restoring}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-700 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" />
                  {restoring ? "Đang khôi phục..." : "Xác nhận khôi phục"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
