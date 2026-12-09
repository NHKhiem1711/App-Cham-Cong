"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search, Save, X, Users, RefreshCw, Smartphone, CheckCircle2, XCircle, Unlock } from "lucide-react";
import type { BranchDTO, UserDTO, WorkShiftDTO } from "@/types/attendance";
import { formatVnd } from "@/components/StatusBadge";

export default function AdminUsersPage() {
  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [shifts, setShifts] = useState<WorkShiftDTO[]>([]);
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  // Filters
  const [search, setSearch] = useState("");
  const [branchId, setBranchId] = useState("");
  const [department, setDepartment] = useState("");
  const [canUseAppFilter, setCanUseAppFilter] = useState("");
  const [approvalFilter, setApprovalFilter] = useState("");

  const [userModal, setUserModal] = useState<
    (Partial<UserDTO> & { password?: string }) | null
  >(null);

  useEffect(() => {
    Promise.all([fetch("/api/branches"), fetch("/api/shifts")])
      .then(async ([bRes, sRes]) => {
        if (bRes.ok) setBranches(await bRes.json());
        if (sRes.ok) setShifts(await sRes.json());
      })
      .catch(() => {});
  }, []);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (branchId) qs.set("branchId", branchId);
      if (department) qs.set("department", department);
      if (canUseAppFilter) qs.set("canUseApp", canUseAppFilter);
      if (approvalFilter) qs.set("approvalStatus", approvalFilter);

      const res = await fetch(`/api/users?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) setUsers(await res.json());
    } finally {
      setLoading(false);
    }
  }, [search, branchId, department, canUseAppFilter, approvalFilter]);

  useEffect(() => {
    const timer = setTimeout(loadUsers, 200);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  async function saveUser(e: React.FormEvent) {
    e.preventDefault();
    if (!userModal) return;
    const isEdit = Boolean(userModal.id);
    const url = isEdit ? `/api/users/${userModal.id}` : "/api/users";
    const res = await fetch(url, {
      method: isEdit ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        empCode: userModal.empCode,
        fullName: userModal.fullName,
        email: userModal.email || null,
        phone: userModal.phone || null,
        position: userModal.position || null,
        joinDate: userModal.joinDate || null,
        password: userModal.password || undefined,
        role: userModal.role || "EMPLOYEE",
        department: userModal.department,
        defaultBranchId: Number(userModal.defaultBranchId),
        defaultShiftId: Number(userModal.defaultShiftId),
        canUseApp: Boolean(userModal.canUseApp),
        dailyWage: Number(userModal.dailyWage ?? 380000),
        insuranceSalary: Number(userModal.insuranceSalary ?? 0),
        isActive: userModal.isActive ?? true,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(`Lỗi nhân sự: ${data.error}`);
      return;
    }
    setMessage(isEdit ? "Đã cập nhật hồ sơ nhân sự." : "Đã thêm nhân sự mới.");
    setUserModal(null);
    loadUsers();
  }

  async function toggleCanUseApp(u: UserDTO) {
    const res = await fetch(`/api/users/${u.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ canUseApp: !u.canUseApp }),
    });
    if (res.ok) {
      setMessage(`Đã ${!u.canUseApp ? "bật" : "tắt"} quyền tự chấm App cho ${u.fullName}.`);
      loadUsers();
    }
  }

  async function handleApproveDecision(u: UserDTO, decision: "APPROVE" | "REJECT") {
    const res = await fetch(`/api/users/${u.id}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, canUseApp: true }),
    });
    if (res.ok) {
      setMessage(
        decision === "APPROVE"
          ? `Đã duyệt và kích hoạt tài khoản ${u.fullName} (${u.empCode}).`
          : `Đã từ chối yêu cầu đăng ký của ${u.fullName}.`
      );
      loadUsers();
    }
  }

  async function handleUnbindDevice(u: UserDTO) {
    if (!confirm(`Gỡ khóa thiết bị đang gắn cho ${u.fullName} (${u.empCode}) để nhân viên đăng nhập trên máy mới?`)) {
      return;
    }
    const res = await fetch(`/api/users/${u.id}/device`, { method: "DELETE" });
    if (res.ok) {
      setMessage(`Đã gỡ khóa thiết bị của ${u.fullName} (${u.empCode}).`);
      loadUsers();
    }
  }

  const pendingCount = users.filter((u) => u.approvalStatus === "PENDING").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Users className="h-6 w-6 text-brand-800" />
            Quản lý nhân sự
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Quản lý hồ sơ nhân viên, công nhân xưởng, bật/tắt quyền App và đơn giá ngày công.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadUsers}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </button>
          <button
            type="button"
            onClick={() =>
              setUserModal({
                empCode: "",
                fullName: "",
                email: "",
                phone: "",
                position: "",
                password: "",
                role: "EMPLOYEE",
                department: "Xưởng sản xuất",
                defaultBranchId: branches[0]?.id ?? 1,
                defaultShiftId: shifts[0]?.id ?? 1,
                canUseApp: false,
                dailyWage: 380000,
                insuranceSalary: 0,
                isActive: true,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-800 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-brand-900"
          >
            <Plus className="h-4 w-4" /> Thêm nhân sự
          </button>
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-900">
          {message}
        </div>
      )}

      {pendingCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>
            Có <strong>{pendingCount}</strong> tài khoản tự đăng ký đang <strong>chờ HR duyệt</strong> trước khi được chấm công.
          </span>
          <button
            type="button"
            onClick={() => setApprovalFilter(approvalFilter === "PENDING" ? "" : "PENDING")}
            className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
          >
            {approvalFilter === "PENDING" ? "Hiện tất cả" : "Lọc tài khoản chờ duyệt"}
          </button>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="min-w-[240px] flex-1">
          <label className="mb-1 block text-xs font-semibold text-slate-600">
            Tìm kiếm nhân sự
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên, mã NV, SĐT, email..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-brand-700 focus:outline-none"
            />
          </div>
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

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Hình thức chấm</label>
          <select
            value={canUseAppFilter}
            onChange={(e) => setCanUseAppFilter(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
          >
            <option value="">Tất cả</option>
            <option value="true">Có dùng App</option>
            <option value="false">Admin chấm hộ</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Trạng thái duyệt</label>
          <select
            value={approvalFilter}
            onChange={(e) => setApprovalFilter(e.target.value)}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-brand-700 focus:outline-none"
          >
            <option value="">Tất cả</option>
            <option value="PENDING">Chờ duyệt</option>
            <option value="APPROVED">Đã duyệt</option>
            <option value="REJECTED">Từ chối</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Mã / Họ tên</th>
                <th className="px-4 py-3">Liên hệ</th>
                <th className="px-4 py-3">Bộ phận & Chức vụ</th>
                <th className="px-4 py-3">Chi nhánh / Ca mặc định</th>
                <th className="px-4 py-3">Dùng App</th>
                <th className="px-4 py-3">Thiết bị gắn</th>
                <th className="px-4 py-3 text-right">Đơn giá ngày</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    Đang tải danh sách nhân sự...
                  </td>
                </tr>
              ) : !users.length ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                    Không tìm thấy nhân sự nào khớp điều kiện lọc.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className={`hover:bg-slate-50 ${u.approvalStatus === "PENDING" ? "bg-amber-50/40" : ""}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                        <span>{u.fullName}</span>
                        {u.approvalStatus === "PENDING" && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            Chờ duyệt
                          </span>
                        )}
                        {u.approvalStatus === "REJECTED" && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
                            Từ chối
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-xs text-slate-500">{u.empCode}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <div>{u.phone || "—"}</div>
                      <div className="text-slate-400">{u.email || "Không có email"}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{u.department}</div>
                      <div className="text-xs text-slate-500">
                        {u.position || u.role}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div>{u.defaultBranch?.name}</div>
                      <div className="text-xs text-slate-400">{u.defaultShift?.name}</div>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleCanUseApp(u)}
                        className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                          u.canUseApp
                            ? "bg-brand-100 text-brand-800 hover:bg-brand-200"
                            : "bg-slate-200 text-slate-600 hover:bg-slate-300"
                        }`}
                      >
                        {u.canUseApp ? "Có dùng App" : "Admin chấm hộ"}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      {u.boundDeviceId ? (
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1 text-xs font-medium text-slate-700">
                            <Smartphone className="h-3.5 w-3.5 text-brand-700" />
                            {u.boundDeviceName || "Đã gắn máy"}
                          </div>
                          <div>
                            <button
                              type="button"
                              onClick={() => handleUnbindDevice(u)}
                              className="inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <Unlock className="h-3 w-3" />
                              Gỡ khóa
                            </button>
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Chưa gắn</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-800">
                      <div>{formatVnd(u.dailyWage)}</div>
                      {(u.insuranceSalary ?? 0) > 0 && (
                        <div className="text-[11px] font-normal text-slate-400">
                          BHXH: {formatVnd(u.insuranceSalary ?? 0)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {u.approvalStatus === "PENDING" && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleApproveDecision(u, "APPROVE")}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Duyệt
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApproveDecision(u, "REJECT")}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Từ chối
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setUserModal({ ...u, password: "" })}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-brand-700 hover:text-brand-800"
                        >
                          Sửa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* USER MODAL */}
      {userModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveUser}
            className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">
                {userModal.id ? "Cập nhật nhân sự" : "Thêm nhân sự mới"}
              </h3>
              <button type="button" onClick={() => setUserModal(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Mã NV</label>
                <input
                  required
                  value={userModal.empCode ?? ""}
                  onChange={(e) => setUserModal({ ...userModal, empCode: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Họ tên</label>
                <input
                  required
                  value={userModal.fullName ?? ""}
                  onChange={(e) => setUserModal({ ...userModal, fullName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Số điện thoại</label>
                <input
                  type="tel"
                  value={userModal.phone ?? ""}
                  onChange={(e) => setUserModal({ ...userModal, phone: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Chức vụ</label>
                <input
                  value={userModal.position ?? ""}
                  onChange={(e) => setUserModal({ ...userModal, position: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">
                  Email (để trống nếu CN xưởng)
                </label>
                <input
                  type="email"
                  value={userModal.email ?? ""}
                  onChange={(e) => setUserModal({ ...userModal, email: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">
                  Mật khẩu {userModal.id ? "(để trống nếu giữ cũ)" : ""}
                </label>
                <input
                  type="password"
                  value={userModal.password ?? ""}
                  onChange={(e) => setUserModal({ ...userModal, password: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Bộ phận</label>
                <input
                  required
                  value={userModal.department ?? ""}
                  onChange={(e) => setUserModal({ ...userModal, department: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Đơn giá ngày (VNĐ)</label>
                <input
                  type="number"
                  required
                  value={userModal.dailyWage ?? 380000}
                  onChange={(e) =>
                    setUserModal({ ...userModal, dailyWage: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600">
                Mức lương đóng BHXH (VNĐ — khấu trừ 10.5%, để 0 nếu chưa đóng)
              </label>
              <input
                type="number"
                min={0}
                step={100000}
                value={userModal.insuranceSalary ?? 0}
                onChange={(e) =>
                  setUserModal({ ...userModal, insuranceSalary: Number(e.target.value) })
                }
                placeholder="VD: 5500000"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-600">Chi nhánh mặc định</label>
                <select
                  value={userModal.defaultBranchId ?? branches[0]?.id}
                  onChange={(e) =>
                    setUserModal({ ...userModal, defaultBranchId: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600">Ca mặc định</label>
                <select
                  value={userModal.defaultShiftId ?? shifts[0]?.id}
                  onChange={(e) =>
                    setUserModal({ ...userModal, defaultShiftId: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 pt-1 text-sm font-medium text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(userModal.canUseApp)}
                onChange={(e) => setUserModal({ ...userModal, canUseApp: e.target.checked })}
                className="h-4 w-4 rounded"
              />
              Cho phép tự đăng nhập chấm công trên App (canUseApp)
            </label>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setUserModal(null)}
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
