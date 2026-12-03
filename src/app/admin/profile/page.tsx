import React from "react";
import { ProfileView } from "@/components/ProfileView";

export default function AdminProfilePage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Hồ sơ cá nhân</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Xem thông tin công tác, cập nhật thông tin liên hệ, ảnh đại diện và đổi mật khẩu.
        </p>
      </div>
      <ProfileView />
    </div>
  );
}
