"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Building2, Clock, Plus, Edit2, Save, X } from "lucide-react";
import type { BranchDTO, WorkShiftDTO } from "@/types/attendance";

type SubTab = "branches" | "shifts";

export default function AdminSettingsPage() {
  const [tab, setTab] = useState<SubTab>("branches");
  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [shifts, setShifts] = useState<WorkShiftDTO[]>([]);
  const [message, setMessage] = useState("");

  const [branchModal, setBranchModal] = useState<Partial<BranchDTO> | null>(null);
  const [shiftModal, setShiftModal] = useState<Partial<WorkShiftDTO> | null>(null);

  const loadAll = useCallback(async () => {
    const [bRes, sRes] = await Promise.all([
      fetch("/api/branches", { cache: "no-store" }),
      fetch("/api/shifts", { cache: "no-store" }),
    ]);
    if (bRes.ok) setBranches(await bRes.json());
    if (sRes.ok) setShifts(await sRes.json());
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function saveBranch(e: React.FormEvent) {
    e.preventDefault();
    if (!branchModal) return;
    const isEdit = Boolean(branchModal.id);
    const url = isEdit ? `/api/branches/${branchModal.id}` : "/api/branches";
    const res = await fetch(url, {
      method: isEdit ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: branchModal.code,
        name: branchModal.name,
        address: branchModal.address || null,
        latitude: Number(branchModal.latitude),
        longitude: Number(branchModal.longitude),
        radiusMeters: Number(branchModal.radiusMeters ?? 100),
        wifiSsid: branchModal.wifiSsid || null,
        allowedIps: branchModal.allowedIps || null,
        isActive: branchModal.isActive ?? true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(`Lỗi chi nhánh: ${data.error}`);
      return;
    }
    setMessage(isEdit ? "Đã cập nhật chi nhánh." : "Đã thêm chi nhánh mới.");
    setBranchModal(null);
    loadAll();
  }

  async function saveShift(e: React.FormEvent) {
    e.preventDefault();
    if (!shiftModal) return;
    const isEdit = Boolean(shiftModal.id);
    const url = isEdit ? `/api/shifts/${shiftModal.id}` : "/api/shifts";
    const res = await fetch(url, {
      method: isEdit ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: shiftModal.name,
        startTime: shiftModal.startTime,
        endTime: shiftModal.endTime,
        breakMinutes: Number(shiftModal.breakMinutes ?? 60),
        graceLateMinutes: Number(shiftModal.graceLateMinutes ?? 10),
        standardHours: Number(shiftModal.standardHours ?? 8),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(`Lỗi ca làm việc: ${data.error}`);
      return;
    }
    setMessage(isEdit ? "Đã cập nhật ca làm việc." : "Đã thêm ca làm việc mới.");
    setShiftModal(null);
    loadAll();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Cấu hình hệ thống</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Quản lý động Chi nhánh (tọa độ GPS, bán kính, Wi-Fi) và Ca làm việc (giờ vào/ra, phút ân hạn đi trễ).
        </p>
      </div>

      {message && (
        <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-900">
          {message}
        </div>
      )}

      {/* Subtabs (Branches & Shifts only) */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab("branches")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === "branches"
              ? "bg-brand-800 text-white"
              : "bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Building2 className="h-4 w-4" /> Chi nhánh ({branches.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("shifts")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === "shifts"
              ? "bg-brand-800 text-white"
              : "bg-white text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Clock className="h-4 w-4" /> Ca làm việc ({shifts.length})
        </button>
      </div>

      {/* BRANCHES TAB */}
      {tab === "branches" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setBranchModal({
                  code: "",
                  name: "",
                  address: "",
                  latitude: 10.85,
                  longitude: 106.77,
                  radiusMeters: 150,
                  wifiSsid: "",
                  allowedIps: "",
                  isActive: true,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-900"
            >
              <Plus className="h-4 w-4" /> Thêm chi nhánh
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {branches.map((b) => (
              <div
                key={b.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="rounded-md bg-brand-100 px-2 py-0.5 font-mono text-xs font-bold text-brand-800">
                      {b.code}
                    </span>
                    <h3 className="mt-2 text-base font-bold text-slate-900">{b.name}</h3>
                    <p className="text-xs text-slate-500">{b.address || "Chưa có địa chỉ"}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBranchModal(b)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-brand-800"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
                  <div>
                    GPS: <span className="font-mono">{b.latitude}, {b.longitude}</span>
                  </div>
                  <div>
                    Bán kính cho phép: <strong>{b.radiusMeters}m</strong>
                  </div>
                  <div>
                    Wi-Fi SSID: <span className="font-mono">{b.wifiSsid || "—"}</span>
                  </div>
                  <div>
                    IP mạng VP cho phép:{" "}
                    <span className="font-mono font-semibold text-brand-800">
                      {b.allowedIps || "Chỉ dùng GPS"}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SHIFTS TAB */}
      {tab === "shifts" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() =>
                setShiftModal({
                  name: "",
                  startTime: "08:00",
                  endTime: "17:00",
                  breakMinutes: 60,
                  graceLateMinutes: 10,
                  standardHours: 8,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-800 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-900"
            >
              <Plus className="h-4 w-4" /> Thêm ca làm việc
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Tên ca</th>
                  <th className="px-4 py-3">Giờ vào – ra</th>
                  <th className="px-4 py-3">Nghỉ trưa</th>
                  <th className="px-4 py-3">Ân hạn đi trễ</th>
                  <th className="px-4 py-3">Giờ chuẩn</th>
                  <th className="px-4 py-3 text-right">Sửa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shifts.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-3 font-semibold text-slate-900">{s.name}</td>
                    <td className="px-4 py-3 font-mono text-slate-700">
                      {s.startTime} – {s.endTime}
                    </td>
                    <td className="px-4 py-3">{s.breakMinutes} phút</td>
                    <td className="px-4 py-3 font-semibold text-amber-700">
                      {s.graceLateMinutes} phút
                    </td>
                    <td className="px-4 py-3">{s.standardHours} giờ</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setShiftModal(s)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-brand-700 hover:text-brand-800"
                      >
                        Sửa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BRANCH MODAL */}
      {branchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveBranch}
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {branchModal.id ? "Cập nhật chi nhánh" : "Thêm chi nhánh mới"}
              </h3>
              <button type="button" onClick={() => setBranchModal(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Mã CN</label>
                <input
                  required
                  value={branchModal.code ?? ""}
                  onChange={(e) => setBranchModal({ ...branchModal, code: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Bán kính (m)</label>
                <input
                  type="number"
                  required
                  value={branchModal.radiusMeters ?? 100}
                  onChange={(e) =>
                    setBranchModal({ ...branchModal, radiusMeters: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Tên chi nhánh</label>
              <input
                required
                value={branchModal.name ?? ""}
                onChange={(e) => setBranchModal({ ...branchModal, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Địa chỉ</label>
              <input
                value={branchModal.address ?? ""}
                onChange={(e) => setBranchModal({ ...branchModal, address: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Vĩ độ (Latitude)</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={branchModal.latitude ?? ""}
                  onChange={(e) =>
                    setBranchModal({ ...branchModal, latitude: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Kinh độ (Longitude)</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={branchModal.longitude ?? ""}
                  onChange={(e) =>
                    setBranchModal({ ...branchModal, longitude: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Wi-Fi SSID (hiển thị tham khảo)</label>
              <input
                value={branchModal.wifiSsid ?? ""}
                onChange={(e) => setBranchModal({ ...branchModal, wifiSsid: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">
                IP mạng văn phòng cho phép chấm công (phân tách dấu phẩy)
              </label>
              <input
                value={branchModal.allowedIps ?? ""}
                onChange={(e) => setBranchModal({ ...branchModal, allowedIps: e.target.value })}
                placeholder="VD: 113.161.88.10, 192.168.1.25"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
              <p className="mt-1 text-[11px] text-slate-400">
                Server kiểm tra IP thực tế của thiết bị thay vì cho nhân viên gõ tay tên Wi-Fi.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setBranchModal(null)}
                className="rounded-lg border px-4 py-2 text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white"
              >
                <Save className="h-4 w-4" /> Lưu
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SHIFT MODAL */}
      {shiftModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveShift}
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {shiftModal.id ? "Cập nhật ca làm việc" : "Thêm ca làm việc"}
              </h3>
              <button type="button" onClick={() => setShiftModal(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">Tên ca</label>
              <input
                required
                value={shiftModal.name ?? ""}
                onChange={(e) => setShiftModal({ ...shiftModal, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Giờ vào (HH:MM)</label>
                <input
                  type="time"
                  required
                  value={shiftModal.startTime ?? "08:00"}
                  onChange={(e) => setShiftModal({ ...shiftModal, startTime: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Giờ ra (HH:MM)</label>
                <input
                  type="time"
                  required
                  value={shiftModal.endTime ?? "17:00"}
                  onChange={(e) => setShiftModal({ ...shiftModal, endTime: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Nghỉ trưa (p)</label>
                <input
                  type="number"
                  value={shiftModal.breakMinutes ?? 60}
                  onChange={(e) =>
                    setShiftModal({ ...shiftModal, breakMinutes: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Ân hạn trễ (p)</label>
                <input
                  type="number"
                  value={shiftModal.graceLateMinutes ?? 10}
                  onChange={(e) =>
                    setShiftModal({ ...shiftModal, graceLateMinutes: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Giờ chuẩn</label>
                <input
                  type="number"
                  step="0.5"
                  value={shiftModal.standardHours ?? 8}
                  onChange={(e) =>
                    setShiftModal({ ...shiftModal, standardHours: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setShiftModal(null)}
                className="rounded-lg border px-4 py-2 text-sm"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-800 px-4 py-2 text-sm font-semibold text-white"
              >
                <Save className="h-4 w-4" /> Lưu
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
