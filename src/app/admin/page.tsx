"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Users,
  Smartphone,
  UserCheck,
  Clock,
  CheckSquare,
  Edit3,
  RefreshCw,
  Search,
  Image as ImageIcon,
  CalendarClock,
} from "lucide-react";
import type { BranchDTO, DailyAttendanceResponse } from "@/types/attendance";
import { StatusBadge, SourceBadge } from "@/components/StatusBadge";
import {
  EditAttendanceModal,
  type CurrentAdminInfo,
  type EditAttendanceTarget,
} from "@/components/EditAttendanceModal";

function getTodayVN(): string {
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

export default function AdminManualAttendancePage() {
  const [date, setDate] = useState<string>(getTodayVN());
  const [search, setSearch] = useState<string>("");
  const [branchId, setBranchId] = useState<string>("");
  const [department, setDepartment] = useState<string>("");
  const [onlyUnmarked, setOnlyUnmarked] = useState(false);
  const [onlyNoApp, setOnlyNoApp] = useState(false);

  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [currentAdmin, setCurrentAdmin] = useState<CurrentAdminInfo | null>(null);
  const [daily, setDaily] = useState<DailyAttendanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // Bulk form state
  const [bulkStatus, setBulkStatus] = useState<"X" | "X/2" | "P" | "KL">("X");
  const [bulkBranchId, setBulkBranchId] = useState<string>("");
  const [bulkNote, setBulkNote] = useState<string>("Chấm công hàng loạt");
  const [bulkOverwrite, setBulkOverwrite] = useState(false);
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [toast, setToast] = useState<string>("");

  const [editTarget, setEditTarget] = useState<EditAttendanceTarget | null>(null);

  const fetchBranches = useCallback(async () => {
    const res = await fetch("/api/branches");
    if (res.ok) setBranches(await res.json());
  }, []);

  const fetchDaily = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ date });
      if (search.trim()) qs.set("search", search.trim());
      if (branchId) qs.set("branchId", branchId);
      if (department) qs.set("department", department);
      if (onlyUnmarked) qs.set("onlyUnmarked", "true");
      if (onlyNoApp) qs.set("onlyNoApp", "true");

      const res = await fetch(`/api/attendance/daily?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data: DailyAttendanceResponse = await res.json();
        setDaily(data);
        setSelectedIds([]);
      }
    } finally {
      setLoading(false);
    }
  }, [date, search, branchId, department, onlyUnmarked, onlyNoApp]);

  useEffect(() => {
    fetchBranches();
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        if (me) setCurrentAdmin({ id: me.id, empCode: me.empCode, fullName: me.fullName });
      });
  }, [fetchBranches]);

  const isFutureDate = date > getTodayVN();

  useEffect(() => {
    if (isFutureDate && (bulkStatus === "X" || bulkStatus === "X/2")) {
      setBulkStatus("P");
    }
  }, [isFutureDate, bulkStatus]);

  useEffect(() => {
    const timer = setTimeout(fetchDaily, 200);
    return () => clearTimeout(timer);
  }, [fetchDaily]);

  // Auto-refresh daily list whenever an employee checks in/out on App
  useEffect(() => {
    function handleLiveUpdate() {
      fetchDaily();
    }
    window.addEventListener("nt:attendance-updated", handleLiveUpdate);
    return () => window.removeEventListener("nt:attendance-updated", handleLiveUpdate);
  }, [fetchDaily]);

  function toggleSelect(userId: number) {
    setSelectedIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  }

  function selectAllVisible() {
    if (!daily) return;
    if (selectedIds.length === daily.items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(daily.items.map((i) => i.user.id));
    }
  }

  function selectUnmarkedWorkers() {
    if (!daily) return;
    const ids = daily.items
      .filter((i) => !i.user.canUseApp && i.record === null)
      .map((i) => i.user.id);
    setSelectedIds(ids);
  }

  async function handleBulkSubmit() {
    if (selectedIds.length === 0) return;
    setBulkSubmitting(true);
    setToast("");
    try {
      const res = await fetch("/api/attendance/admin/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userIds: selectedIds,
          workDate: date,
          actualBranchId: bulkBranchId ? Number(bulkBranchId) : null,
          statusCode: bulkStatus,
          note: bulkNote,
          operatorName: currentAdmin?.fullName,
          overwrite: bulkOverwrite,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast(`Lỗi: ${data.error || "Không thể chấm hàng loạt"}`);
        return;
      }
      setToast(
        `Đã chấm hàng loạt xong: Tạo mới ${data.createdCount}, cập nhật ${data.updatedCount}, bỏ qua ${data.skippedCount} (giữ nguyên dữ liệu đã chấm).`
      );
      await fetchDaily();
    } finally {
      setBulkSubmitting(false);
    }
  }

  const kpi = daily?.kpi ?? { total: 0, appCount: 0, adminCount: 0, unmarkedCount: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Chấm công thủ công theo ngày</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Theo dõi nhân viên tự chấm App và chấm công hàng loạt/lẻ cho công nhân xưởng.
          </p>
        </div>
        <button
          type="button"
          onClick={fetchDaily}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Làm mới
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase tracking-wide">Tổng nhân sự</span>
            <Users className="h-4 w-4 text-slate-400" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{kpi.total}</div>
        </div>
        <div className="rounded-2xl border border-brand-200 bg-brand-50/60 p-4 shadow-sm">
          <div className="flex items-center justify-between text-brand-800">
            <span className="text-xs font-semibold uppercase tracking-wide">Đã chấm App</span>
            <Smartphone className="h-4 w-4 text-brand-700" />
          </div>
          <div className="mt-2 text-2xl font-bold text-brand-900">{kpi.appCount}</div>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 shadow-sm">
          <div className="flex items-center justify-between text-amber-800">
            <span className="text-xs font-semibold uppercase tracking-wide">Admin chấm hộ</span>
            <UserCheck className="h-4 w-4 text-amber-700" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-900">{kpi.adminCount}</div>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 shadow-sm">
          <div className="flex items-center justify-between text-rose-800">
            <span className="text-xs font-semibold uppercase tracking-wide">Chưa chấm</span>
            <Clock className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-900">{kpi.unmarkedCount}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[210px] flex-1">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Tìm kiếm</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tên nhân viên, mã NV, SĐT..."
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-700 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Ngày chấm công</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
            />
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
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Bộ phận</label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
            >
              <option value="">Tất cả bộ phận</option>
              <option value="Xưởng sản xuất">Xưởng sản xuất</option>
              <option value="Văn phòng & XNK">Văn phòng & XNK</option>
              <option value="Tài xế">Tài xế</option>
              <option value="Ban Quản trị">Ban Quản trị</option>
            </select>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={onlyNoApp}
              onChange={(e) => setOnlyNoApp(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-800 focus:ring-brand-700"
            />
            Chỉ công nhân không dùng App
          </label>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={onlyUnmarked}
              onChange={(e) => setOnlyUnmarked(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-800 focus:ring-brand-700"
            />
            Chỉ người chưa chấm
          </label>

          <button
            type="button"
            onClick={selectUnmarkedWorkers}
            className="ml-auto inline-flex items-center gap-1.5 rounded-xl border border-brand-700 bg-brand-50 px-3.5 py-2 text-sm font-semibold text-brand-800 hover:bg-brand-100"
          >
            <CheckSquare className="h-4 w-4" />
            Chọn nhanh CN xưởng chưa chấm
          </button>
        </div>
      </div>

      {/* Future Date Banner */}
      {isFutureDate && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <CalendarClock className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Bạn đang xem ngày tương lai (<strong>{date}</strong>). Hệ thống khóa chấm công đi làm (
            <strong>X, X/2, T</strong>) và chỉ cho phép nhập trước <strong>Nghỉ phép (P)</strong>{" "}
            hoặc <strong>Nghỉ không lương (KL)</strong>.
          </span>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-900">
          {toast}
        </div>
      )}

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-brand-700 bg-brand-900 p-4 text-white shadow-lg">
          <div className="text-sm font-bold">
            Đã chọn <span className="rounded-md bg-white/20 px-2 py-0.5">{selectedIds.length}</span>{" "}
            nhân sự
          </div>

          <select
            value={bulkStatus}
            onChange={(e) => setBulkStatus(e.target.value as "X" | "X/2" | "P" | "KL")}
            className="rounded-lg border border-white/20 bg-brand-800 px-3 py-1.5 text-sm font-semibold text-white"
          >
            <option value="X" disabled={isFutureDate}>
              X — Đủ công {isFutureDate ? "(Khóa ngày tương lai)" : ""}
            </option>
            <option value="X/2" disabled={isFutureDate}>
              X/2 — Nửa công {isFutureDate ? "(Khóa ngày tương lai)" : ""}
            </option>
            <option value="P">P — Nghỉ phép</option>
            <option value="KL">KL — Không lương</option>
          </select>

          <select
            value={bulkBranchId}
            onChange={(e) => setBulkBranchId(e.target.value)}
            className="rounded-lg border border-white/20 bg-brand-800 px-3 py-1.5 text-sm text-white"
          >
            <option value="">Giữ chi nhánh mặc định từng người</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                Tăng cường: {b.name}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={bulkNote}
            onChange={(e) => setBulkNote(e.target.value)}
            placeholder="Ghi chú chấm hàng loạt..."
            className="min-w-[180px] flex-1 rounded-lg border border-white/20 bg-brand-800 px-3 py-1.5 text-sm text-white placeholder:text-emerald-200/70"
          />

          <label className="flex items-center gap-1.5 text-xs text-emerald-100">
            <input
              type="checkbox"
              checked={bulkOverwrite}
              onChange={(e) => setBulkOverwrite(e.target.checked)}
              className="h-4 w-4 rounded"
            />
            Ghi đè dữ liệu cũ
          </label>

          <button
            type="button"
            disabled={bulkSubmitting}
            onClick={handleBulkSubmit}
            className="rounded-xl bg-emerald-400 px-4 py-2 text-sm font-bold text-brand-950 shadow hover:bg-emerald-300 disabled:opacity-60"
          >
            {bulkSubmitting ? "Đang chấm..." : "Xác nhận chấm hàng loạt"}
          </button>
        </div>
      )}

      {/* Attendance Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={
                      Boolean(daily?.items.length) &&
                      selectedIds.length === (daily?.items.length ?? 0)
                    }
                    onChange={selectAllVisible}
                    className="h-4 w-4 rounded border-slate-300 text-brand-800"
                  />
                </th>
                <th className="px-4 py-3">Nhân sự</th>
                <th className="px-4 py-3">Bộ phận / Ca</th>
                <th className="px-4 py-3">Chi nhánh thực tế</th>
                <th className="px-4 py-3">Giờ vào – ra</th>
                <th className="px-4 py-3">Ký hiệu</th>
                <th className="px-4 py-3">OT</th>
                <th className="px-4 py-3">Nguồn</th>
                <th className="px-4 py-3">Ghi chú</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    Đang tải danh sách chấm công...
                  </td>
                </tr>
              ) : !daily?.items.length ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    Không có nhân sự nào khớp bộ lọc.
                  </td>
                </tr>
              ) : (
                daily.items.map(({ user, record }) => (
                  <tr
                    key={user.id}
                    className={`transition hover:bg-slate-50 ${
                      selectedIds.includes(user.id) ? "bg-brand-50/40" : ""
                    }`}
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(user.id)}
                        onChange={() => toggleSelect(user.id)}
                        className="h-4 w-4 rounded border-slate-300 text-brand-800"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{user.fullName}</div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <span>{user.empCode}</span>
                        {!user.canUseApp && (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            Không dùng App
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-700">{user.department}</div>
                      <div className="text-xs text-slate-400">
                        {user.defaultShift?.name} ({user.defaultShift?.startTime}–
                        {user.defaultShift?.endTime})
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {record?.actualBranch?.name ?? user.defaultBranch?.name ?? "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {record
                        ? `${record.checkInTime ?? "--:--"} – ${record.checkOutTime ?? "--:--"}`
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge code={record?.statusCode} />
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">
                      {record && record.otHours > 0 ? `${record.otHours}h` : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <SourceBadge source={record?.source} />
                        {record?.photoUrl && (
                          <a
                            href={record.photoUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Xem ảnh chấm công vào"
                            className="text-brand-700 hover:text-brand-900"
                          >
                            <ImageIcon className="h-4 w-4" />
                          </a>
                        )}
                        {record?.checkOutPhotoUrl && (
                          <a
                            href={record.checkOutPhotoUrl}
                            target="_blank"
                            rel="noreferrer"
                            title="Xem ảnh chấm công ra"
                            className="text-amber-700 hover:text-amber-900"
                          >
                            <ImageIcon className="h-4 w-4" />
                          </a>
                        )}
                      </div>
                      {record?.recordedBy && (
                        <div className="mt-1 text-[11px] text-slate-500">
                          Bởi: <span className="font-medium text-slate-700">{record.recordedBy.fullName}</span>
                        </div>
                      )}
                    </td>
                    <td className="max-w-[180px] truncate px-4 py-3 text-xs text-slate-500">
                      {record?.note ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setEditTarget({
                            userId: user.id,
                            empCode: user.empCode,
                            fullName: user.fullName,
                            workDate: date,
                            defaultBranchId: user.defaultBranchId,
                            defaultStartTime: user.defaultShift?.startTime,
                            defaultEndTime: user.defaultShift?.endTime,
                            canUseApp: user.canUseApp,
                            existing: record
                              ? {
                                  statusCode: record.statusCode,
                                  checkInTime: record.checkInTime,
                                  checkOutTime: record.checkOutTime,
                                  otHours: record.otHours,
                                  actualBranchId: record.actualBranchId,
                                  note: record.note,
                                  source: record.source,
                                  recordedById: record.recordedById,
                                  recordedByName: record.recordedBy?.fullName ?? null,
                                  recordedByEmpCode: record.recordedBy?.empCode ?? null,
                                  updatedAt: record.updatedAt ?? null,
                                }
                              : null,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-brand-700 hover:text-brand-800"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        {record ? "Sửa" : "Chấm lẻ"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <EditAttendanceModal
        target={editTarget}
        branches={branches}
        currentAdmin={currentAdmin}
        onClose={() => setEditTarget(null)}
        onSaved={fetchDaily}
      />
    </div>
  );
}
