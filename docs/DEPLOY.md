# Hướng Dẫn Đóng Gói & Deploy HTTPS (Vercel + Supabase PostgreSQL)

Ứng dụng **Nông Thịnh Attendance** cần chạy trên **HTTPS** để điện thoại (iOS Safari / Android Chrome) cho phép truy cập **GPS (`navigator.geolocation`)** và **Camera** khi nhân viên / tài xế chấm công.

---

## Bước 1: Tạo Cơ sở dữ liệu PostgreSQL trên Supabase

1. Đăng nhập [Supabase](https://supabase.com/) và tạo project mới (chọn Region `Southeast Asia (Singapore)` để tốc độ tốt nhất tại Việt Nam).
2. Vào **Project Settings → Database → Connection string → URI**:
   - Copy **Transaction pooler URL** (cổng `6543`, có `?pgbouncer=true`) dùng cho `DATABASE_URL`.
   - Copy **Direct connection URL** (cổng `5432`) dùng cho `DIRECT_URL` (chạy migration/push schema).

---

## Bước 2: Chuyển Prisma Schema từ SQLite sang PostgreSQL

Mở file `prisma/schema.prisma` và đổi khối `datasource db` thành:

```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}
```

Sau đó đẩy bảng lên Supabase và nạp dữ liệu mẫu ban đầu từ máy local:

```bash
# Đặt biến môi trường tạm trong terminal (PowerShell)
$env:DATABASE_URL="postgresql://postgres.<ref>:<PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?pgbouncer=true"
$env:DIRECT_URL="postgresql://postgres.<ref>:<PASSWORD>@db.<ref>.supabase.co:5432/postgres"

npx prisma generate
npx prisma db push
npm run db:seed
```

---

## Bước 3: Deploy lên Vercel (HTTPS Tự Động)

1. Đẩy mã nguồn lên GitHub (nhớ không commit `.env` và `prisma/*.db` — đã được loại trừ sẵn trong `.gitignore`).
2. Đăng nhập [Vercel](https://vercel.com/) → **Add New Project** → chọn repository `App-Cham-Cong`.
3. Cấu hình **Environment Variables** trên Vercel:

| Biến môi trường | Giá trị gợi ý |
| --- | --- |
| `DATABASE_URL` | URI Transaction Pooler của Supabase (`...?pgbouncer=true`) |
| `DIRECT_URL` | URI Direct Connection của Supabase (`:5432/postgres`) |
| `JWT_SECRET` | Chuỗi ngẫu nhiên tối thiểu 32 ký tự (VD sinh bằng `openssl rand -base64 32`) |
| `NODE_ENV` | `production` (Vercel tự thiết lập) |

4. Bấm **Deploy**. Vercel tự chạy `prisma generate && next build` (theo `vercel.json`) và cấp tên miền HTTPS `https://<project>.vercel.app`.

---

## Bước 4: Lưu ý khi chạy Production trên Điện thoại

1. **Đổi mật khẩu Admin ngay sau lần đăng nhập đầu tiên:**
   - Vào `/admin/settings` → tab **Nhân sự** → sửa tài khoản `admin@nongthinh.vn` và đặt mật khẩu mạnh.
2. **Cập nhật tọa độ GPS thật của Chi nhánh & Xưởng:**
   - Mở Google Maps → bấm chuột phải vào vị trí VP Thủ Đức / Xưởng 1 Củ Chi / Xưởng 2 Bình Chánh để lấy kinh độ/vĩ độ chính xác → cập nhật trong `/admin/settings` → tab **Chi nhánh**.
3. **Lưu trữ ảnh chấm công Tài xế trên Vercel Serverless:**
   - Ở môi trường local dev, ảnh được lưu vào `./public/uploads/`.
   - Trên Vercel Serverless (filesystem tạm thời chỉ ghi được trong `/tmp`), khi triển khai thực tế lâu dài cho Tài xế, nên nối `saveUploadedPhoto()` trong `src/app/api/attendance/check-in/route.ts` sang **Supabase Storage** (bucket public `attendance-photos`) hoặc **Vercel Blob** để ảnh được lưu vĩnh viễn.
4. **Cài thành App trên màn hình chính điện thoại (PWA):**
   - Mở link HTTPS trên Chrome (Android) hoặc Safari (iOS) → chọn **Thêm vào màn hình chính (Add to Home Screen)** để nhân viên mở 1 chạm như app native.
