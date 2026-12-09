"use client";

import React, { useState, useEffect } from "react";
import { X, Trash2, Save, AlertTriangle, ShieldAlert, CalendarClock, RefreshCw } from "lucide-react";
import type { BranchDTO } from "@/types/attendance";

export interface EditAttendanceTarget {
  userId: number;
  empCode: string;
  fullName: string;
  workDate: string;
  defaultBranchId: number;
  defaultStartTime?: string;
  defaultEndTime?: string;
  canUseApp?: boolean;
  existing: {
    statusCode: "X" | "X/2" | "P" | "KL" | "T" | "L2" | "L2/2";
    checkInTime: string | null;
    checkOutTime: string | null;
    otHours: number;
    actualBranchId: number;
    note: string | null;
    source?: string;
    recordedById?: number;
    recordedByName?: string | null;
    recordedByEmpCode?: string | null;
    updatedAt?: string | null;
  } | null;
}

export interface CurrentAdminInfo {
  id: number;
  empCode: string;
  fullName: string;
}

interface Props {
  target: EditAttendanceTarget | null;
  branches: BranchDTO[];
  currentAdmin?: CurrentAdminInfo | null;
  onClose: () => void;
  onSaved: () => void;
}

function getTodayVN(): string {
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return vn.toISOString().slice(0, 10);
}

const FUTURE_ALLOWED = new Set(["P", "KL"]);

export function EditAttendanceModal({
  target,
  branches,
  currentAdmin,
  onClose,
  onSaved,
}: Props) {
  const [statusCode, setStatusCode] = useState<"X" | "X/2" | "P" | "KL" | "T" | "L2" | "L2/2">("X");
  const [actualBranchId, setActualBranchId] = useState<number>(1);
  const [checkInTime, setCheckInTime] = useState<string>("");
  const [checkOutTime, setCheckOutTime] = useState<string>("");
  const [otHours, setOtHours] = useState<string>("0");
  const [note, setNote] = useState<string>("");
  const [operatorName, setOperatorName] = useState<string>("");
  const [editReason, setEditReason] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [hasConflict, setHasConflict] = useState(false);

  const isFutureDate = target ? target.workDate > getTodayVN() : false;

  useEffect(() => {
    if (!target) return;
    setError("");
    setHasConflict(false);
    setOperatorName(currentAdmin?.fullName ?? "");
    setEditReason("");

    const future = target.workDate > getTodayVN();
    if (target.existing) {
      setStatusCode(target.existing.statusCode);
      setActualBranchId(target.existing.actualBranchId);
      setCheckInTime(target.existing.checkInTime ?? "");
      setCheckOutTime(target.existing.checkOutTime ?? "");
      setOtHours(String(target.existing.otHours ?? 0));
      setNote(target.existing.note ?? "");
    } else {
      setStatusCode(future ? "P" : "X");
      setActualBranchId(target.defaultBranchId);
      setCheckInTime(future ? "" : (target.defaultStartTime ?? "07:00"));
      setCheckOutTime(future ? "" : (target.defaultEndTime ?? "17:00"));
      setOtHours("0");
      setNote(
        target.canUseApp === false
          ? "Quản lý chấm hộ (nhân viên không dùng điện thoại)"
          : ""
      );
    }
  }, [target, currentAdmin]);

  if (!target) return null;

  const existing = target.existing;
  const isOverwritingOther = Boolean(
    existing &&
      (existing.source === "APP" ||
        (existing.recordedById && currentAdmin && existing.recordedById !== currentAdmin.id))
  );

  const recordedByLabel = existing
    ? existing.source === "APP"
      ? `App nhân viên (${existing.recordedByName || target.fullName})`
      : existing.recordedByName
        ? `${existing.recordedByName}${existing.recordedByEmpCode ? ` (${existing.recordedByEmpCode})` : ""}`
        : "Quản trị viên khác"
    : null;

  const updatedAtLabel = existing?.updatedAt
    ? new Date(existing.updatedAt).toLocaleString("vi-VN")
    : null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;

    if (isFutureDate && !FUTURE_ALLOWED.has(statusCode)) {
      setError("Ngày tương lai chỉ cho phép nhập trước nghỉ phép (P) hoặc nghỉ không lương (KL).");
      return;
    }

    if (isOverwritingOther && editReason.trim().length < 3) {
      setError(
        "Bản ghi này đã do người khác / App chấm trước đó. Vui lòng nhập lý do chỉnh sửa (tối thiểu 3 ký tự)."
      );
      return;
    }

    setSaving(true);
    setError("");
    setHasConflict(false);
    try {
      const res = await fetch("/api/attendance/admin/single", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: target.userId,
          workDate: target.workDate,
          statusCode,
          actualBranchId: Number(actualBranchId),
          checkInTime: statusCode === "P" || statusCode === "KL" ? null : checkInTime || null,
          checkOutTime: statusCode === "P" || statusCode === "KL" ? null : checkOutTime || null,
          otHours: statusCode === "P" || statusCode === "KL" ? 0 : Number(otHours) || 0,
          note: note.trim() || null,
          operatorName: operatorName.trim() || currentAdmin?.fullName || null,
          editReason: editReason.trim() || null,
          expectedUpdatedAt: existing?.updatedAt ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể lưu bản ghi");
        if (res.status === 409 || data.conflict) {
          setHasConflict(true);
        }
        return;
      }
      onSaved();
      onClose();
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!target || !existing) return;

    if (isOverwritingOther && editReason.trim().length < 3) {
      setError(
        "Bản ghi này do người khác / App chấm trước đó. Vui lòng nhập lý do xóa vào ô 'Lý do chỉnh sửa / xóa' trước khi xóa."
      );
      return;
    }

    if (!confirm(`Xóa bản ghi công ngày ${target.workDate} của ${target.fullName}?`)) return;
    setSaving(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        userId: String(target.userId),
        workDate: target.workDate,
      });
      const op = operatorName.trim() || currentAdmin?.fullName || "";
      if (op) qs.set("operatorName", op);
      if (editReason.trim()) qs.set("reason", editReason.trim());

      const res = await fetch(`/api/attendance/admin/single?${qs.toString()}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error || "Không thể xóa bản ghi");
        return;
      }
      onSaved();
      onClose();
    } catch {
      setError("Lỗi kết nối máy chủ");
    } finally {
      setSaving(false);
    }
  }

  const isLeave = statusCode === "P" || statusCode === "KL";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {existing ? "Chỉnh sửa chấm công" : "Chấm công thủ công"}
            </h3>
            <p className="text-sm text-slate-500">
              {target.empCode} · {target.fullName} · Ngày{" "}
              <span className="font-semibold text-brand-800">{target.workDate}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-6">
          {/* Future Date Guard Notice */}
          {isFutureDate && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <div className="font-bold">Ngày tương lai ({target.workDate})</div>
                <p className="mt-0.5 leading-relaxed">
                  Không được chấm trước công đi làm (<strong>X, X/2, T</strong>). Chỉ cho phép nhập
                  trước <strong>Nghỉ phép (P)</strong> hoặc <strong>Không lương (KL)</strong>.
                </p>
              </div>
            </div>
          )}

          {/* Existing Record / Cross-Admin Overwrite Warning */}
          {existing && (
            <div
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                isOverwritingOther
                  ? "border-rose-200 bg-rose-50 text-rose-900"
                  : "border-sky-200 bg-sky-50 text-sky-900"
              }`}
            >
              {isOverwritingOther ? (
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
              )}
              <div>
                <div className="font-bold">
                  {isOverwritingOther
                    ? "Cảnh báo: Bạn đang sửa công đã được người khác / App chấm!"
                    : "Thông tin bản ghi hiện tại"}
                </div>
                <p className="mt-0.5 leading-relaxed">
                  Người chấm gần nhất: <strong>{recordedByLabel}</strong>
                  {updatedAtLabel ? ` lúc ${updatedAtLabel}` : ""}. Mọi thay đổi sẽ tự động lưu lại{" "}
                  <strong>tên người thao tác</strong>, <strong>lý do</strong> và{" "}
                  <strong>địa chỉ IP + thiết bị</strong> vào Nhật ký đối chiếu.
                </p>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              <div>{error}</div>
              {hasConflict && (
                <button
                  type="button"
                  onClick={() => {
                    onSaved();
                    onClose();
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-800"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Tải lại dữ liệu mới nhất
                </button>
              )}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              Ký hiệu công
            </label>
            <div className="grid grid-cols-7 gap-1.5">
              {(["X", "X/2", "T", "P", "KL", "L2", "L2/2"] as const).map((code) => {
                const disabledForFuture = isFutureDate && !FUTURE_ALLOWED.has(code);
                return (
                  <button
                    key={code}
                    type="button"
                    disabled={disabledForFuture}
                    onClick={() => setStatusCode(code)}
                    title={
                      disabledForFuture
                        ? "Không thể chấm công đi làm cho ngày tương lai"
                        : undefined
                    }
                    className={`rounded-lg border py-2 text-sm font-bold transition ${
                      disabledForFuture
                        ? "cursor-not-allowed border-slate-100 bg-slate-100 text-slate-300"
                        : statusCode === code
                          ? "border-brand-800 bg-brand-800 text-white shadow-sm"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700">
              Chi nhánh / Xưởng làm việc thực tế
            </label>
            <select
              value={actualBranchId}
              onChange={(e) => setActualBranchId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/20"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>

          {!isLeave && (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Giờ vào
                </label>
                <input
                  type="time"
                  value={checkInTime}
                  onChange={(e) => setCheckInTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Giờ ra
                </label>
                <input
                  type="time"
                  value={checkOutTime}
                  onChange={(e) => setCheckOutTime(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Giờ OT
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="16"
                  value={otHours}
                  onChange={(e) => setOtHours(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-semibold text-slate-700">
              {target.canUseApp === false
                ? "Ghi chú chấm hộ (nhân viên không có điện thoại)"
                : "Ghi chú bảng công"}
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                target.canUseApp === false
                  ? "VD: Quản lý chấm hộ — xác nhận có mặt tại xưởng ca 07:00–17:00..."
                  : "VD: Tăng cường Xưởng 2, nghỉ phép có đơn..."
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
            />
          </div>

          {/* Audit Accountability Fields */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Lưu vết đối chiếu (IP &amp; thiết bị tự động ghi nhận)
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên người đang thao tác (tài khoản online)
              </label>
              <input
                type="text"
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                placeholder={currentAdmin?.fullName || "Nhập họ tên người thao tác..."}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-700 focus:outline-none"
              />
            </div>
            {existing && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Lý do chỉnh sửa / xóa{" "}
                  {isOverwritingOther ? (
                    <span className="text-rose-600">* (Bắt buộc)</span>
                  ) : (
                    <span className="font-normal text-slate-400">(Khuyến nghị)</span>
                  )}
                </label>
                <input
                  type="text"
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  required={isOverwritingOther}
                  placeholder="VD: Quản đốc xác nhận NV có đi làm ca sáng nhưng quên chấm ra..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-brand-700 focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            {existing ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleDelete}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                Xóa công
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-900 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving ? "Đang lưu..." : "Lưu chấm công"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
