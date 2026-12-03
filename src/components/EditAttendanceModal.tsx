"use client";

import React, { useState, useEffect } from "react";
import { X, Trash2, Save } from "lucide-react";
import type { BranchDTO } from "@/types/attendance";

export interface EditAttendanceTarget {
  userId: number;
  empCode: string;
  fullName: string;
  workDate: string;
  defaultBranchId: number;
  defaultStartTime?: string;
  defaultEndTime?: string;
  existing: {
    statusCode: "X" | "X/2" | "P" | "KL" | "T";
    checkInTime: string | null;
    checkOutTime: string | null;
    otHours: number;
    actualBranchId: number;
    note: string | null;
  } | null;
}

interface Props {
  target: EditAttendanceTarget | null;
  branches: BranchDTO[];
  onClose: () => void;
  onSaved: () => void;
}

export function EditAttendanceModal({ target, branches, onClose, onSaved }: Props) {
  const [statusCode, setStatusCode] = useState<"X" | "X/2" | "P" | "KL" | "T">("X");
  const [actualBranchId, setActualBranchId] = useState<number>(1);
  const [checkInTime, setCheckInTime] = useState<string>("");
  const [checkOutTime, setCheckOutTime] = useState<string>("");
  const [otHours, setOtHours] = useState<string>("0");
  const [note, setNote] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!target) return;
    setError("");
    if (target.existing) {
      setStatusCode(target.existing.statusCode);
      setActualBranchId(target.existing.actualBranchId);
      setCheckInTime(target.existing.checkInTime ?? "");
      setCheckOutTime(target.existing.checkOutTime ?? "");
      setOtHours(String(target.existing.otHours ?? 0));
      setNote(target.existing.note ?? "");
    } else {
      setStatusCode("X");
      setActualBranchId(target.defaultBranchId);
      setCheckInTime(target.defaultStartTime ?? "07:00");
      setCheckOutTime(target.defaultEndTime ?? "16:00");
      setOtHours("0");
      setNote("");
    }
  }, [target]);

  if (!target) return null;

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!target) return;
    setSaving(true);
    setError("");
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
          otHours: Number(otHours) || 0,
          note: note.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Không thể lưu bản ghi");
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
    if (!target || !target.existing) return;
    if (!confirm(`Xóa bản ghi công ngày ${target.workDate} của ${target.fullName}?`)) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(
        `/api/attendance/admin/single?userId=${target.userId}&workDate=${target.workDate}`,
        { method: "DELETE" }
      );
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
      <div className="w-full max-w-lg rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              {target.existing ? "Chỉnh sửa chấm công" : "Chấm công thủ công"}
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
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              Ký hiệu công
            </label>
            <div className="grid grid-cols-5 gap-2">
              {(["X", "X/2", "T", "P", "KL"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setStatusCode(code)}
                  className={`rounded-lg border py-2 text-sm font-bold transition ${
                    statusCode === code
                      ? "border-brand-800 bg-brand-800 text-white shadow-sm"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {code}
                </button>
              ))}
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
              Ghi chú đối chiếu
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Tăng cường Xưởng 2, nghỉ phép có đơn..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            {target.existing ? (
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
