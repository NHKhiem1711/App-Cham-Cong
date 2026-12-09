"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw, Search, Clock, Table2, Lock, Unlock, X, Banknote, SlidersHorizontal } from "lucide-react";
import type {
  BranchDTO,
  MonthlyDayCell,
  MonthlyReportDTO,
  MonthlyRowDTO,
  PayrollPeriodLockDTO,
} from "@/types/attendance";
import { StatusBadge, formatVnd } from "@/components/StatusBadge";
import {
  EditAttendanceModal,
  type CurrentAdminInfo,
  type EditAttendanceTarget,
} from "@/components/EditAttendanceModal";

type ViewMode = "timeline" | "compact" | "payroll";

const WEEKDAY_LABELS = [
  "Chủ nhật",
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
];

const AVATAR_COLORS = [
  "bg-amber-500",
  "bg-emerald-600",
  "bg-sky-600",
  "bg-violet-600",
  "bg-rose-500",
  "bg-teal-600",
];

function getCurrentMonthVN(): string {
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 7);
}

function getTodayVN(): string {
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

function getDayMeta(month: string, dayStr: string): { label: string; isWeekend: boolean } {
  const [y, m] = month.split("-").map(Number);
  const d = Number(dayStr);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return {
    label: WEEKDAY_LABELS[dow] ?? "",
    isWeekend: dow === 0 || dow === 6,
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "NV";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function toMinutes(hhmm: string | null | undefined): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function analyzeTimelineCell(cell: MonthlyDayCell, row: MonthlyRowDTO) {
  const shiftStart = row.shiftStartTime || "08:00";
  const shiftEnd = row.shiftEndTime || "17:00";
  const grace = row.graceLateMinutes ?? 10;

  const shiftLabel = `${shiftStart.slice(0, 2)}-${shiftEnd.slice(0, 2)}`;

  if (cell.statusCode === "P") {
    return {
      dotClass: "bg-violet-500",
      title: "Nghỉ phép (P)",
      inText: "Có lương",
      outText: "",
      inRed: false,
      outRed: false,
    };
  }
  if (cell.statusCode === "KL") {
    return {
      dotClass: "bg-rose-500",
      title: "Không lương (KL)",
      inText: "0 công",
      outText: "",
      inRed: true,
      outRed: false,
    };
  }

  const startMin = toMinutes(shiftStart) ?? 480;
  const endMin = toMinutes(shiftEnd) ?? 1020;
  const inMin = toMinutes(cell.checkInTime);
  const outMin = toMinutes(cell.checkOutTime);

  const isMissingOut = Boolean(cell.checkInTime) && !cell.checkOutTime;
  const isMissingIn = !cell.checkInTime;
  const isLateIn =
    cell.statusCode === "T" ||
    (inMin !== null && inMin > startMin + grace);
  const isEarlyOut = outMin !== null && outMin < endMin;

  let dotClass = "bg-emerald-500"; // Đủ công & đúng giờ
  if (isMissingIn || isMissingOut) {
    dotClass = "bg-slate-400"; // Quên chấm vào/ra
  } else if (isLateIn || isEarlyOut || cell.insufficientHours || cell.statusCode === "X/2") {
    dotClass = "bg-amber-400"; // Đi trễ / về sớm / thiếu giờ
  }

  return {
    dotClass,
    title: `${shiftLabel} (${cell.statusCode})`,
    inText: cell.checkInTime ?? "-:-",
    outText: cell.checkOutTime ?? "-:-",
    inRed: isLateIn || isMissingIn,
    outRed: isEarlyOut || isMissingOut,
  };
}

export default function AdminMonthlyMatrixPage() {
  const [viewMode, setViewMode] = useState<ViewMode>("timeline");
  const [month, setMonth] = useState(getCurrentMonthVN());
  const [search, setSearch] = useState("");
  const [branchId, setBranchId] = useState("");
  const [department, setDepartment] = useState("");

  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [currentAdmin, setCurrentAdmin] = useState<CurrentAdminInfo | null>(null);
  const [report, setReport] = useState<MonthlyReportDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [editTarget, setEditTarget] = useState<EditAttendanceTarget | null>(null);
  const [periodLock, setPeriodLock] = useState<PayrollPeriodLockDTO | null>(null);
  const [lockModalAction, setLockModalAction] = useState<"LOCK" | "UNLOCK" | null>(null);
  const [lockReason, setLockReason] = useState("");
  const [lockSubmitting, setLockSubmitting] = useState(false);
  const [lockError, setLockError] = useState("");
  const [lockToast, setLockToast] = useState("");

  // Monthly Payroll Adjustment Modal
  const [adjRow, setAdjRow] = useState<MonthlyRowDTO | null>(null);
  const [adjForm, setAdjForm] = useState({
    responsibilityAllowance: 0,
    phoneAllowance: 0,
    truckOtAllowance: 0,
    passTripCount: 0,
    salaryAdvance: 0,
    previousDebt: 0,
    debtDeduction: 0,
    note: "",
  });
  const [adjSaving, setAdjSaving] = useState(false);

  function openAdjModal(row: MonthlyRowDTO) {
    if (isMonthLocked) {
      setLockToast(`Kỳ công tháng ${month} đã chốt khóa, không thể chỉnh phụ cấp/tạm ứng.`);
      return;
    }
    setAdjRow(row);
    setAdjForm({
      responsibilityAllowance: row.responsibilityAllowance ?? 0,
      phoneAllowance: row.phoneAllowance ?? 0,
      truckOtAllowance: row.truckOtAllowance ?? 0,
      passTripCount: row.passTripCount ?? 0,
      salaryAdvance: row.salaryAdvance ?? 0,
      previousDebt: row.previousDebt ?? 0,
      debtDeduction: row.debtDeduction ?? 0,
      note: row.adjustmentNote ?? "",
    });
  }

  async function handleSaveAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!adjRow) return;
    setAdjSaving(true);
    try {
      const res = await fetch("/api/reports/payroll-adjustments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: adjRow.userId,
          month,
          responsibilityAllowance: Number(adjForm.responsibilityAllowance) || 0,
          phoneAllowance: Number(adjForm.phoneAllowance) || 0,
          truckOtAllowance: Number(adjForm.truckOtAllowance) || 0,
          passTripCount: Number(adjForm.passTripCount) || 0,
          salaryAdvance: Number(adjForm.salaryAdvance) || 0,
          previousDebt: Number(adjForm.previousDebt) || 0,
          debtDeduction: Number(adjForm.debtDeduction) || 0,
          note: adjForm.note.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLockToast(`Lỗi: ${data.error || "Không thể lưu phụ cấp"}`);
        return;
      }
      setLockToast(`Đã cập nhật phụ cấp / khấu trừ tháng ${month} cho ${adjRow.fullName}.`);
      setAdjRow(null);
      await fetchReport();
    } finally {
      setAdjSaving(false);
    }
  }

  useEffect(() => {
    fetch("/api/branches")
      .then((r) => (r.ok ? r.json() : []))
      .then(setBranches);
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => {
        if (me) setCurrentAdmin({ id: me.id, empCode: me.empCode, fullName: me.fullName });
      });
  }, []);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ month });
      if (search.trim()) qs.set("search", search.trim());
      if (branchId) qs.set("branchId", branchId);
      if (department) qs.set("department", department);
      const [res, lockRes] = await Promise.all([
        fetch(`/api/reports/monthly?${qs.toString()}`, { cache: "no-store" }),
        fetch(`/api/payroll-locks?month=${month}`, { cache: "no-store" }),
      ]);
      if (res.ok) {
        setReport(await res.json());
      }
      if (lockRes.ok) {
        const lockData = await lockRes.json();
        setPeriodLock(lockData.isLocked ? lockData.lock : null);
      }
    } finally {
      setLoading(false);
    }
  }, [month, search, branchId, department]);

  const isMonthLocked = Boolean(periodLock?.isLocked);

  async function handleLockSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!lockModalAction) return;
    if (lockModalAction === "UNLOCK" && lockReason.trim().length < 3) {
      setLockError("Vui lòng nhập lý do mở khóa kỳ công (tối thiểu 3 ký tự).");
      return;
    }
    setLockSubmitting(true);
    setLockError("");
    try {
      const res = await fetch("/api/payroll-locks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          month,
          action: lockModalAction,
          reason: lockReason.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLockError(data.error || "Không thể cập nhật trạng thái khóa kỳ công");
        return;
      }
      setPeriodLock(data.isLocked ? data.lock : null);
      setLockToast(
        lockModalAction === "LOCK"
          ? `Đã chốt và khóa kỳ công tháng ${month}. Không thể sửa/xóa dữ liệu công trong tháng này.`
          : `Đã mở khóa kỳ công tháng ${month}.`
      );
      setLockModalAction(null);
      setLockReason("");
    } catch {
      setLockError("Lỗi kết nối máy chủ");
    } finally {
      setLockSubmitting(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(fetchReport, 200);
    return () => clearTimeout(timer);
  }, [fetchReport]);

  useEffect(() => {
    function handleLiveUpdate() {
      fetchReport();
    }
    window.addEventListener("nt:attendance-updated", handleLiveUpdate);
    return () => window.removeEventListener("nt:attendance-updated", handleLiveUpdate);
  }, [fetchReport]);

  const exportUrl = (() => {
    const qs = new URLSearchParams({ month });
    if (search.trim()) qs.set("search", search.trim());
    if (branchId) qs.set("branchId", branchId);
    if (department) qs.set("department", department);
    return `/api/reports/export-excel?${qs.toString()}`;
  })();

  const dayList = report
    ? Array.from({ length: report.daysInMonth }, (_, i) => String(i + 1).padStart(2, "0"))
    : [];

  function openCellModal(row: MonthlyRowDTO, dayStr: string, cell: MonthlyDayCell | null) {
    if (isMonthLocked) {
      setLockToast(
        `Kỳ công tháng ${month} đã chốt khóa bởi ${periodLock?.lockedBy.fullName}. Hãy mở khóa trước nếu cần điều chỉnh.`
      );
      return;
    }
    setEditTarget({
      userId: row.userId,
      empCode: row.empCode,
      fullName: row.fullName,
      workDate: `${month}-${dayStr}`,
      defaultBranchId: row.branchId,
      defaultStartTime: row.shiftStartTime ?? "07:00",
      defaultEndTime: row.shiftEndTime ?? "17:00",
      canUseApp: row.canUseApp,
      existing: cell
        ? {
            statusCode: cell.statusCode,
            checkInTime: cell.checkInTime,
            checkOutTime: cell.checkOutTime,
            otHours: cell.otHours,
            actualBranchId: cell.actualBranchId,
            note: cell.note,
            source: cell.source,
            recordedById: cell.recordedById,
            recordedByName: cell.recordedByName ?? null,
            recordedByEmpCode: cell.recordedByEmpCode ?? null,
            updatedAt: cell.updatedAt ?? null,
          }
        : null,
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bảng chấm công tháng 01–31</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Bấm trực tiếp vào từng ô ngày để xem/chỉnh giờ vào–ra. File Excel xuất ra giữ nguyên 2 sheet &amp; công thức =COUNTIF / =SUM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 2-Mode Switcher */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setViewMode("timeline")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                viewMode === "timeline"
                  ? "bg-white text-brand-800 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              Chi tiết giờ vào–ra
            </button>
            <button
              type="button"
              onClick={() => setViewMode("compact")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                viewMode === "compact"
                  ? "bg-white text-brand-800 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Ký hiệu gọn (X/T/P)
            </button>
            <button
              type="button"
              onClick={() => setViewMode("payroll")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                viewMode === "payroll"
                  ? "bg-white text-brand-800 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Banknote className="h-3.5 w-3.5" />
              Bảng thanh toán lương
            </button>
          </div>

          <button
            type="button"
            onClick={fetchReport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Tải lại
          </button>
          <button
            type="button"
            onClick={() => {
              setLockError("");
              setLockReason("");
              setLockModalAction(isMonthLocked ? "UNLOCK" : "LOCK");
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold shadow-sm transition ${
              isMonthLocked
                ? "border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                : "border border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100"
            }`}
          >
            {isMonthLocked ? (
              <>
                <Unlock className="h-4 w-4" />
                Mở khóa tháng
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                Chốt &amp; Khóa tháng
              </>
            )}
          </button>
          <a
            href={exportUrl}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-800 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-brand-900"
          >
            <Download className="h-4 w-4" />
            Xuất Excel (.xlsx)
          </a>
        </div>
      </div>

      {isMonthLocked && periodLock && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0 text-rose-600" />
            <span>
              <strong>Kỳ công tháng {month} ĐÃ CHỐT KHÓA</strong> bởi{" "}
              <strong>{periodLock.lockedBy.fullName}</strong> lúc{" "}
              {new Date(periodLock.lockedAt).toLocaleString("vi-VN")}
              {periodLock.reason ? ` (${periodLock.reason})` : ""}. Mọi thao tác chấm mới/chỉnh sửa/xóa đều bị chặn.
            </span>
          </div>
        </div>
      )}

      {lockToast && (
        <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-900">
          {lockToast}
        </div>
      )}

      {/* Filters */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-xs font-semibold text-slate-600">Tìm kiếm</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tên nhân viên, mã NV..."
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-700 focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Kỳ công (Tháng)</label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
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
              <option value="">Toàn công ty</option>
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
        </div>

        {/* Legend bar matching active view mode */}
        {viewMode === "timeline" ? (
          <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Đúng giờ / Đủ công
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              Đi trễ / Về sớm / Thiếu giờ
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-400" />
              Chưa chấm ra (-:-)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-violet-500" />
              Nghỉ phép (P)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
              Không lương (KL)
            </span>
            <span className="ml-auto text-[11px] text-slate-400">
              Giờ màu <span className="font-semibold text-rose-600">đỏ</span> = trễ giờ vào / về sớm / thiếu chấm ra
            </span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <StatusBadge code="X" compact /> Đủ công
            </span>
            <span className="inline-flex items-center gap-1">
              <StatusBadge code="T" compact /> Đi trễ
            </span>
            <span className="inline-flex items-center gap-1">
              <StatusBadge code="X/2" compact /> Nửa công
            </span>
            <span className="inline-flex items-center gap-1">
              <StatusBadge code="P" compact /> Nghỉ phép
            </span>
            <span className="inline-flex items-center gap-1">
              <StatusBadge code="KL" compact /> Không lương
            </span>
          </div>
        )}
      </div>

      {/* MODE 1: TIMELINE SHIFT & CHECK-IN/OUT MATRIX (like reference screenshot) */}
      {viewMode === "timeline" ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90">
                  <th className="sticky left-0 z-20 min-w-[230px] border-r border-slate-200 bg-slate-50 px-4 py-3 text-left text-xs font-bold text-slate-700">
                    Nhân viên
                  </th>
                  {dayList.map((d) => {
                    const meta = getDayMeta(month, d);
                    return (
                      <th
                        key={d}
                        className={`min-w-[118px] border-r border-slate-200/80 px-2 py-2.5 text-center ${
                          meta.isWeekend ? "bg-rose-50/40" : ""
                        }`}
                      >
                        <div
                          className={`text-[11px] font-medium ${
                            meta.isWeekend ? "text-rose-500" : "text-slate-500"
                          }`}
                        >
                          {meta.label}
                        </div>
                        <div
                          className={`mt-0.5 text-sm font-extrabold ${
                            meta.isWeekend ? "text-rose-600" : "text-slate-800"
                          }`}
                        >
                          {d}
                        </div>
                      </th>
                    );
                  })}
                  <th className="min-w-[82px] border-r border-slate-200 bg-brand-50/70 px-3 py-3 text-right font-bold text-brand-900">
                    Tổng công
                  </th>
                  <th className="min-w-[68px] border-r border-slate-200 bg-brand-50/70 px-2.5 py-3 text-right font-bold text-brand-900">
                    OT (h)
                  </th>
                  <th className="min-w-[120px] bg-brand-50/70 px-3 py-3 text-right font-bold text-brand-900">
                    Tạm tính lương
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td colSpan={dayList.length + 4} className="px-4 py-10 text-center text-slate-400">
                      Đang tải chi tiết chấm công tháng...
                    </td>
                  </tr>
                ) : !report?.rows.length ? (
                  <tr>
                    <td colSpan={dayList.length + 4} className="px-4 py-10 text-center text-slate-400">
                      Chưa có dữ liệu nhân sự khớp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  report.rows.map((row, rowIdx) => {
                    const avatarColor = AVATAR_COLORS[rowIdx % AVATAR_COLORS.length];
                    return (
                      <tr key={row.userId} className="group hover:bg-slate-50/60">
                        {/* Sticky Employee Column with Circular Avatar */}
                        <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-4 py-3 group-hover:bg-slate-50">
                          <div className="flex items-center gap-3">
                            {row.avatarUrl ? (
                              <img
                                src={row.avatarUrl}
                                alt={row.fullName}
                                className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-slate-100"
                              />
                            ) : (
                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm ${avatarColor}`}
                              >
                                {getInitials(row.fullName)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold uppercase tracking-tight text-slate-900">
                                {row.fullName}
                              </div>
                              <div className="truncate font-mono text-[11px] text-slate-400">
                                {row.empCode} · {row.branchName}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Day Cells with Dot + Shift + Actual Check-in/out */}
                        {dayList.map((d) => {
                          const cell = row.days[d];
                          const meta = getDayMeta(month, d);
                          const isFutureCell = `${month}-${d}` > getTodayVN();
                          if (!cell) {
                            return (
                              <td
                                key={d}
                                onClick={() => openCellModal(row, d, null)}
                                title={
                                  isFutureCell
                                    ? `Ngày tương lai ${month}-${d} — chỉ cho nhập trước nghỉ phép (P / KL)`
                                    : `Bấm để chấm công ngày ${month}-${d}`
                                }
                                className={`cursor-pointer border-r border-slate-100 px-2.5 py-3 text-center transition hover:bg-brand-50/60 ${
                                  isFutureCell
                                    ? "bg-slate-100/50"
                                    : meta.isWeekend
                                      ? "bg-slate-50/40"
                                      : ""
                                }`}
                              >
                                <span className="text-slate-200">—</span>
                              </td>
                            );
                          }

                          const info = analyzeTimelineCell(cell, row);
                          return (
                            <td
                              key={d}
                              onClick={() => openCellModal(row, d, cell)}
                              title={`${cell.statusCode} · ${cell.checkInTime ?? "-:-"} - ${
                                cell.checkOutTime ?? "-:-"
                              } (${cell.source})${
                                cell.workedHours != null ? ` · ${cell.workedHours}h thực làm` : ""
                              }${
                                cell.insufficientHours
                                  ? ` · Siết tối thiểu: ${cell.effectiveWorkDays} công`
                                  : ""
                              }`}
                              className={`cursor-pointer border-r border-slate-100 px-2.5 py-2.5 align-top transition hover:bg-brand-50/60 ${
                                cell.insufficientHours ? "bg-rose-50/40" : ""
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`h-2 w-2 shrink-0 rounded-full ${info.dotClass}`}
                                />
                                <span className="truncate text-[11px] font-bold text-slate-800">
                                  {info.title}
                                </span>
                              </div>
                              <div className="mt-1 pl-3.5 font-mono text-[11px] leading-tight">
                                <span
                                  className={
                                    info.inRed
                                      ? "font-semibold text-rose-600"
                                      : "text-slate-500"
                                  }
                                >
                                  {info.inText}
                                </span>
                                {info.outText && (
                                  <>
                                    <span className="text-slate-400"> - </span>
                                    <span
                                      className={
                                        info.outRed
                                          ? "font-semibold text-rose-600"
                                          : "text-slate-500"
                                      }
                                    >
                                      {info.outText}
                                    </span>
                                  </>
                                )}
                              </div>
                              {cell.otHours > 0 && (
                                <div className="mt-1 pl-3.5">
                                  <span className="inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-brand-800">
                                    +{cell.otHours}h OT
                                  </span>
                                </div>
                              )}
                            </td>
                          );
                        })}

                        <td className="border-r border-slate-100 bg-brand-50/40 px-3 py-2.5 text-right text-sm font-bold text-brand-900">
                          {row.payableDays}
                        </td>
                        <td className="border-r border-slate-100 bg-brand-50/40 px-2.5 py-2.5 text-right font-semibold text-slate-700">
                          {row.totalOtHours}
                        </td>
                        <td className="whitespace-nowrap bg-brand-50/40 px-3 py-2.5 text-right font-bold text-brand-900">
                          {formatVnd(row.estimatedSalary)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {report && report.rows.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-brand-800 bg-brand-100/80 font-bold text-brand-950">
                    <td colSpan={1 + dayList.length} className="px-4 py-3 text-right uppercase">
                      TỔNG CỘNG TOÀN BẢNG ({report.rows.length} nhân sự)
                    </td>
                    <td className="px-3 py-3 text-right">{report.totals.payableDays}</td>
                    <td className="px-2.5 py-3 text-right">{report.totals.totalOtHours}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      {formatVnd(report.totals.estimatedSalary)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      ) : viewMode === "payroll" ? (
        /* MODE 3: COMPANY PAYROLL TABLE (Matching BCC VÀ LƯƠNG THÁNG 11.xlsx) */
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-brand-50/60 px-4 py-2.5 text-xs text-brand-900">
            <strong>Quy tắc tính lương chuẩn công ty:</strong> OT <strong>60.000đ/h</strong> · Thưởng đi làm Thứ 2 <strong>+50.000đ</strong> · Phạt nghỉ Thứ 2 <strong>-100.000đ</strong> · Nghỉ quá 2 ngày/tháng <strong>-60.000đ/ngày</strong> · Làm lễ <strong>X2</strong> · BHXH <strong>10.5%</strong> · Pass xe <strong>15.000đ/tua</strong>.
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-xs">
              <thead>
                <tr className="bg-brand-900 text-white">
                  <th className="sticky left-0 z-10 bg-brand-900 px-3 py-3 text-left font-semibold">Nhân sự</th>
                  <th className="px-2.5 py-3 text-right font-semibold">Lương ngày</th>
                  <th className="px-2.5 py-3 text-right font-semibold">Công</th>
                  <th className="px-2.5 py-3 text-right font-semibold">Thành tiền (1)</th>
                  <th className="px-2.5 py-3 text-right font-semibold">Lễ X2 (2)</th>
                  <th className="px-2.5 py-3 text-right font-semibold">OT 60k/h (3)</th>
                  <th className="px-2.5 py-3 text-right font-semibold">Thưởng T2</th>
                  <th className="px-2.5 py-3 text-right font-semibold">Tổng PC (4)</th>
                  <th className="bg-rose-900/90 px-2.5 py-3 text-right font-semibold">Tạm ứng</th>
                  <th className="bg-rose-900/90 px-2.5 py-3 text-right font-semibold">Phạt T2 / &gt;2ng</th>
                  <th className="bg-rose-900/90 px-2.5 py-3 text-right font-semibold">BHXH 10.5%</th>
                  <th className="bg-rose-900/90 px-2.5 py-3 text-right font-semibold">Trừ nợ</th>
                  <th className="bg-emerald-800 px-3 py-3 text-right font-bold">Thực lãnh</th>
                  <th className="px-3 py-3 text-right font-semibold">Phụ cấp / Ứng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={14} className="px-4 py-10 text-center text-slate-400">
                      Đang tổng hợp bảng thanh toán lương...
                    </td>
                  </tr>
                ) : !report?.rows.length ? (
                  <tr>
                    <td colSpan={14} className="px-4 py-10 text-center text-slate-400">
                      Chưa có dữ liệu nhân sự.
                    </td>
                  </tr>
                ) : (
                  report.rows.map((row) => {
                    const penalties = (row.mondayAbsencePenalty ?? 0) + (row.excessAbsencePenalty ?? 0);
                    return (
                      <tr key={row.userId} className="hover:bg-slate-50">
                        <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2.5">
                          <div className="font-bold text-slate-900">{row.fullName}</div>
                          <div className="text-[11px] text-slate-400">
                            {row.empCode} · {row.department}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5 text-right text-slate-600">
                          {formatVnd(row.dailyWage)}
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-bold text-slate-900">
                          {row.payableDays}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5 text-right font-medium text-slate-800">
                          {formatVnd(row.basePay ?? 0)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5 text-right text-amber-800">
                          {(row.holidayPay ?? 0) > 0 ? formatVnd(row.holidayPay ?? 0) : "—"}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5 text-right text-sky-800">
                          {(row.otPay ?? 0) > 0 ? (
                            <div>
                              <div>{formatVnd(row.otPay ?? 0)}</div>
                              <div className="text-[10px] text-slate-400">{row.totalOtHours}h</div>
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5 text-right text-emerald-700">
                          {(row.mondayBonus ?? 0) > 0 ? `+${formatVnd(row.mondayBonus ?? 0)}` : "—"}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5 text-right font-medium text-emerald-800">
                          {formatVnd(row.totalAllowances ?? 0)}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5 text-right text-rose-700">
                          {(row.salaryAdvance ?? 0) > 0 ? formatVnd(row.salaryAdvance ?? 0) : "—"}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5 text-right text-rose-700">
                          {penalties > 0 ? formatVnd(penalties) : "—"}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5 text-right text-rose-700">
                          {(row.insuranceDeduction ?? 0) > 0 ? formatVnd(row.insuranceDeduction ?? 0) : "—"}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-2.5 text-right text-rose-700">
                          {(row.debtDeduction ?? 0) > 0 ? formatVnd(row.debtDeduction ?? 0) : "—"}
                        </td>
                        <td className="whitespace-nowrap bg-emerald-50/70 px-3 py-2.5 text-right text-sm font-extrabold text-brand-900">
                          {formatVnd(row.netSalary ?? row.estimatedSalary)}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openAdjModal(row)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-brand-700 hover:text-brand-800"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Điều chỉnh
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {report && report.rows.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-brand-800 bg-brand-100/80 font-bold text-brand-950">
                    <td colSpan={2} className="px-3 py-3 text-right uppercase">
                      TỔNG CỘNG ({report.rows.length} NV)
                    </td>
                    <td className="px-2.5 py-3 text-right">{report.totals.payableDays}</td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-right">{formatVnd(report.totals.basePay ?? 0)}</td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-right">{formatVnd(report.totals.holidayPay ?? 0)}</td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-right">{formatVnd(report.totals.otPay ?? 0)}</td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-right">{formatVnd(report.totals.mondayBonus ?? 0)}</td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-right">{formatVnd(report.totals.totalAllowances ?? 0)}</td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-right">{formatVnd(report.totals.salaryAdvance ?? 0)}</td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-right">
                      {formatVnd((report.totals.mondayAbsencePenalty ?? 0) + (report.totals.excessAbsencePenalty ?? 0))}
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-right">{formatVnd(report.totals.insuranceDeduction ?? 0)}</td>
                    <td className="whitespace-nowrap px-2.5 py-3 text-right">{formatVnd(report.totals.debtDeduction ?? 0)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right text-sm">
                      {formatVnd(report.totals.netSalary ?? report.totals.estimatedSalary)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      ) : (
        /* MODE 2: COMPACT SYMBOL MATRIX (X / T / X/2 / P / KL — preserved 100%) */
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-xs">
              <thead>
                <tr className="bg-brand-900 text-white">
                  <th className="sticky left-0 z-10 border-r border-brand-800 bg-brand-900 px-3 py-3 text-left font-semibold">
                    Mã NV
                  </th>
                  <th className="sticky left-[72px] z-10 min-w-[160px] border-r border-brand-800 bg-brand-900 px-3 py-3 text-left font-semibold">
                    Họ tên
                  </th>
                  <th className="border-r border-brand-800 px-3 py-3 text-left font-semibold">
                    Bộ phận
                  </th>
                  {dayList.map((d) => (
                    <th
                      key={d}
                      className="min-w-[36px] border-r border-brand-800/50 px-1 py-3 text-center font-semibold"
                    >
                      {d}
                    </th>
                  ))}
                  <th className="bg-brand-800 px-2.5 py-3 text-right font-semibold">Công làm</th>
                  <th className="bg-brand-800 px-2.5 py-3 text-right font-semibold">Phép (P)</th>
                  <th className="bg-brand-800 px-2.5 py-3 text-right font-semibold">KL</th>
                  <th className="bg-brand-800 px-2.5 py-3 text-right font-semibold">Trễ</th>
                  <th className="bg-brand-800 px-2.5 py-3 text-right font-semibold">Tổng công</th>
                  <th className="bg-brand-800 px-2.5 py-3 text-right font-semibold">OT (h)</th>
                  <th className="bg-brand-800 px-3 py-3 text-right font-semibold">Tạm tính lương</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={dayList.length + 10}
                      className="px-4 py-10 text-center text-slate-400"
                    >
                      Đang tổng hợp bảng công tháng...
                    </td>
                  </tr>
                ) : !report?.rows.length ? (
                  <tr>
                    <td
                      colSpan={dayList.length + 10}
                      className="px-4 py-10 text-center text-slate-400"
                    >
                      Chưa có dữ liệu nhân sự.
                    </td>
                  </tr>
                ) : (
                  report.rows.map((row) => (
                    <tr key={row.userId} className="hover:bg-slate-50">
                      <td className="sticky left-0 z-10 border-r border-slate-200 bg-white px-3 py-2 font-mono font-semibold text-slate-700">
                        {row.empCode}
                      </td>
                      <td className="sticky left-[72px] z-10 border-r border-slate-200 bg-white px-3 py-2 font-semibold text-slate-900">
                        <div>{row.fullName}</div>
                        <div className="text-[11px] font-normal text-slate-400">
                          {row.branchName}
                        </div>
                      </td>
                      <td className="whitespace-nowrap border-r border-slate-100 px-3 py-2 text-slate-600">
                        {row.department}
                      </td>
                      {dayList.map((d) => {
                        const cell = row.days[d];
                        const isFutureCell = `${month}-${d}` > getTodayVN();
                        return (
                          <td
                            key={d}
                            onClick={() => openCellModal(row, d, cell)}
                            title={
                              cell
                                ? `${cell.statusCode} · ${cell.checkInTime ?? "--"}–${
                                    cell.checkOutTime ?? "--"
                                  } (${cell.source}${
                                    cell.recordedByName ? ` · ${cell.recordedByName}` : ""
                                  })${
                                    cell.workedHours != null
                                      ? ` · ${cell.workedHours}h thực làm`
                                      : ""
                                  }${
                                    cell.insufficientHours
                                      ? ` · Thiếu giờ tối thiểu -> tính ${cell.effectiveWorkDays} công`
                                      : ""
                                  }`
                                : isFutureCell
                                  ? `Ngày tương lai ${month}-${d} — chỉ cho nhập trước P / KL`
                                  : `Bấm để chấm ngày ${month}-${d}`
                            }
                            className={`cursor-pointer border-r border-slate-100 px-1 py-1.5 text-center transition hover:bg-brand-50 ${
                              cell?.insufficientHours
                                ? "bg-rose-50/70"
                                : isFutureCell && !cell
                                  ? "bg-slate-100/50"
                                  : ""
                            }`}
                          >
                            {cell ? (
                              <StatusBadge code={cell.statusCode} compact />
                            ) : (
                              <span className="text-slate-300">·</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="bg-slate-50/70 px-2.5 py-2 text-right font-semibold text-slate-800">
                        {row.workDays}
                      </td>
                      <td className="bg-slate-50/70 px-2.5 py-2 text-right text-violet-700">
                        {row.paidLeaveDays}
                      </td>
                      <td className="bg-slate-50/70 px-2.5 py-2 text-right text-rose-700">
                        {row.unpaidLeaveDays}
                      </td>
                      <td className="bg-slate-50/70 px-2.5 py-2 text-right text-amber-700">
                        {row.lateDays}
                      </td>
                      <td className="bg-brand-50/60 px-2.5 py-2 text-right font-bold text-brand-900">
                        {row.payableDays}
                      </td>
                      <td className="bg-slate-50/70 px-2.5 py-2 text-right text-slate-700">
                        {row.totalOtHours}
                      </td>
                      <td className="whitespace-nowrap bg-brand-50/60 px-3 py-2 text-right font-bold text-brand-900">
                        {formatVnd(row.estimatedSalary)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {report && report.rows.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-brand-800 bg-brand-100/80 font-bold text-brand-950">
                    <td colSpan={3 + dayList.length} className="px-4 py-3 text-right uppercase">
                      TỔNG CỘNG TOÀN BẢNG ({report.rows.length} nhân sự)
                    </td>
                    <td className="px-2.5 py-3 text-right">{report.totals.workDays}</td>
                    <td className="px-2.5 py-3 text-right">{report.totals.paidLeaveDays}</td>
                    <td className="px-2.5 py-3 text-right">{report.totals.unpaidLeaveDays}</td>
                    <td className="px-2.5 py-3 text-right">{report.totals.lateDays}</td>
                    <td className="px-2.5 py-3 text-right">{report.totals.payableDays}</td>
                    <td className="px-2.5 py-3 text-right">{report.totals.totalOtHours}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      {formatVnd(report.totals.estimatedSalary)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      <EditAttendanceModal
        target={editTarget}
        branches={branches}
        currentAdmin={currentAdmin}
        onClose={() => setEditTarget(null)}
        onSaved={fetchReport}
      />

      {/* Monthly Payroll Adjustments Modal (Allowances, Advance, Debt) */}
      {adjRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Phụ cấp &amp; Khấu trừ tháng {month}
                </h3>
                <p className="text-xs text-slate-500">
                  {adjRow.empCode} · {adjRow.fullName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjRow(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveAdjustment} className="space-y-3 p-6 text-sm">
              <div className="text-xs font-bold uppercase text-brand-800">Các khoản phụ cấp (+)</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Tiền trách nhiệm (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={adjForm.responsibilityAllowance}
                    onChange={(e) => setAdjForm({ ...adjForm, responsibilityAllowance: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Điện thoại (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={adjForm.phoneAllowance}
                    onChange={(e) => setAdjForm({ ...adjForm, phoneAllowance: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Tăng ca chạy xe (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={adjForm.truckOtAllowance}
                    onChange={(e) => setAdjForm({ ...adjForm, truckOtAllowance: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Số tua pass xe (15k/tua)</label>
                  <input
                    type="number"
                    min={0}
                    value={adjForm.passTripCount}
                    onChange={(e) => setAdjForm({ ...adjForm, passTripCount: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
              </div>

              <div className="pt-2 text-xs font-bold uppercase text-rose-700">Các khoản tạm ứng &amp; trừ nợ (-)</div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-slate-600">Tạm ứng lương</label>
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    value={adjForm.salaryAdvance}
                    onChange={(e) => setAdjForm({ ...adjForm, salaryAdvance: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Nợ cũ CTY</label>
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    value={adjForm.previousDebt}
                    onChange={(e) => setAdjForm({ ...adjForm, previousDebt: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-600">Trừ nợ tháng này</label>
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    value={adjForm.debtDeduction}
                    onChange={(e) => setAdjForm({ ...adjForm, debtDeduction: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-600">Ghi chú bảng lương</label>
                <input
                  type="text"
                  value={adjForm.note}
                  onChange={(e) => setAdjForm({ ...adjForm, note: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setAdjRow(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={adjSaving}
                  className="rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-900 disabled:opacity-50"
                >
                  {adjSaving ? "Đang lưu..." : "Lưu điều chỉnh"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lock / Unlock Payroll Period Modal */}
      {lockModalAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {lockModalAction === "LOCK"
                    ? `Chốt & Khóa kỳ công tháng ${month}`
                    : `Mở khóa kỳ công tháng ${month}`}
                </h3>
                <p className="text-xs text-slate-500">
                  {lockModalAction === "LOCK"
                    ? "Sau khi khóa, không thể chấm mới, chỉnh sửa hay xóa công trong tháng này."
                    : "Bắt buộc ghi rõ lý do mở khóa để lưu vết đối chiếu."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLockModalAction(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleLockSubmit} className="space-y-4 p-6">
              {lockError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {lockError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {lockModalAction === "LOCK" ? "Ghi chú chốt công" : "Lý do mở khóa *"}{" "}
                </label>
                <input
                  type="text"
                  required={lockModalAction === "UNLOCK"}
                  value={lockReason}
                  onChange={(e) => setLockReason(e.target.value)}
                  placeholder={
                    lockModalAction === "LOCK"
                      ? "VD: Kế toán đã chốt bảng lương tháng..."
                      : "VD: Điều chỉnh thiếu 1 ngày phép đã duyệt cho NV-002..."
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setLockModalAction(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={lockSubmitting}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                    lockModalAction === "LOCK"
                      ? "bg-rose-700 hover:bg-rose-800"
                      : "bg-amber-600 hover:bg-amber-700"
                  }`}
                >
                  {lockModalAction === "LOCK" ? (
                    <Lock className="h-4 w-4" />
                  ) : (
                    <Unlock className="h-4 w-4" />
                  )}
                  {lockSubmitting
                    ? "Đang xử lý..."
                    : lockModalAction === "LOCK"
                      ? "Xác nhận khóa tháng"
                      : "Xác nhận mở khóa"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
