# Nông Thịnh Attendance — Hệ Thống Chấm Công Đa Chi Nhánh (Next.js Full-stack)

Ứng dụng chấm công 2 phân hệ cho **Đất Lành Nông Thịnh** (`nongthinh.vn`) xây dựng trên 1 dự án **Next.js (App Router) + TypeScript + Tailwind CSS + Prisma ORM + ExcelJS + Vitest**.

## 2 Phân Hệ Chính

1. **App Nhân viên (`/employee` — Mobile-first Web/PWA):**
   - Đăng nhập bằng JWT `HttpOnly Cookie`.
   - Chấm công 1 chạm Vào / Ra, xác thực GPS (công thức Haversine theo bán kính chi nhánh đọc từ DB), Wi-Fi SSID hoặc **Ảnh chụp thực tế** (cho phép Tài xế chấm ngoài phạm vi chi nhánh khi có ảnh).
   - Xem lịch sử chấm công cá nhân theo tháng (`/employee/history`).
2. **Trang Quản trị Admin (`/admin` — Desktop Web 4 Tab):**
   - **Tab 1 (`/admin`):** Chấm công thủ công theo ngày — KPI nhanh, lọc nhân sự không dùng App / chưa chấm, **chấm hàng loạt** trong 1 transaction (không ghi đè bản ghi App khi `overwrite = false`), chấm lẻ / chỉnh sửa / xóa công.
   - **Tab 2 (`/admin/monthly`):** Ma trận bảng công tháng `01–31`, bấm trực tiếp từng ô ngày để sửa, tính công tập trung tại `src/lib/payroll-engine.ts` và **Xuất Excel `.xlsx` 2 sheet** (`Bang_Cham_Cong_Tong_Hop` nhúng công thức thật `=COUNTIF` / `=SUM` và `Nhat_Ky_Chi_Tiet`).
   - **Tab 3 (`/admin/audit`):** Nhật ký đối chiếu minh bạch (`CREATE`, `BULK_CREATE`, `UPDATE`, `DELETE`) lưu vết `oldData → newData`.
   - **Tab 4 (`/admin/settings`):** Quản lý động Chi nhánh (GPS/Wi-Fi), Ca làm việc (giờ vào/ra, phút ân hạn) và Nhân sự (bật/tắt `canUseApp`, đổi chi nhánh mặc định, đơn giá ngày công).

## Chạy nhanh trên máy local

```bash
# 1. Cài dependencies
npm install

# 2. Tạo file .env từ mẫu (mặc định dùng SQLite file:./dev.db)
cp .env.example .env

# 3. Sinh Prisma Client, đồng bộ DB và nạp dữ liệu mẫu
npx prisma generate
npm run db:push
npm run db:seed

# 4. Chạy dev server
npm run dev
```

Mở trình duyệt tại `http://localhost:3000/login`.

## Tài khoản mẫu sau khi `npm run db:seed` (Mật khẩu chung: `123456`)

| Vai trò | Email | Mô tả |
| --- | --- | --- |
| **Admin HR** | `admin@nongthinh.vn` | Quản trị toàn hệ thống (`/admin`) |
| **NV Văn phòng** | `vp1@nongthinh.vn` (và `vp2`, `vp3`) | Tự chấm công App theo GPS/Wi-Fi (`/employee`) |
| **Tài xế** | `tx1@nongthinh.vn` (và `tx2`) | Chấm công ngoài chi nhánh kèm ảnh (`/employee`) |
| **5 Công nhân xưởng** | *(không cần email, `canUseApp: false`)* | Admin chấm hộ hàng loạt/lẻ tại `/admin` |

## Kiểm thử & Build

```bash
npm test              # Chạy toàn bộ bộ test Vitest (Phase 1 -> 4 E2E)
npx tsc --noEmit      # Kiểm tra kiểu TypeScript
npm run build         # Build production Next.js
```

## Tài liệu chi tiết

- Đặc tả hệ thống: [docs/SPEC.md](./docs/SPEC.md)
- Hướng dẫn test trên Android Studio Emulator (Flutter) & iPhone Safari (PWA): [docs/MOBILE_TEST_GUIDE.md](./docs/MOBILE_TEST_GUIDE.md)
- Hướng dẫn deploy HTTPS (Vercel + Supabase PostgreSQL): [docs/DEPLOY.md](./docs/DEPLOY.md)
