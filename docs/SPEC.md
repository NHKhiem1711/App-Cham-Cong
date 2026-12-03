# SPEC.md — Hệ Thống Chấm Công Nông Thịnh Attendance (Next.js Full-stack • 2 Phân Hệ)

## 1. Tổng quan dự án

* **Doanh nghiệp:** Đất Lành Nông Thịnh (`https://nongthinh.vn/`) — Buôn bán, phối trộn và xuất nhập khẩu đất trồng cây.
* **Mục tiêu:** Xây dựng ứng dụng chấm công đa chi nhánh gồm **2 phân hệ cốt lõi** trong **1 dự án Next.js duy nhất**:
  1. **App Nhân viên (Mobile-first Web/PWA — `/employee`):** Dành cho khối Văn phòng/XNK và Tài xế giao nhận tự đăng nhập chấm công Vào/Ra (xác thực Wi-Fi/GPS hoặc GPS + Ảnh thực tế).
  2. **Trang Quản trị Admin (Desktop Web — `/admin`):** Dành cho HR/Kế toán đăng nhập để **chấm công thủ công** (hàng loạt & chấm lẻ) cho công nhân xưởng hoặc nhân sự không dùng điện thoại, quản lý chi nhánh/ca làm việc, xem nhật ký đối chiếu (Audit Log) và **xuất file Excel `.xlsx` 2 sheet có nhúng công thức tính toán sẵn**.
* **Giao diện tham chiếu:** `docs/reference_ui.html` (giữ đúng bảng màu thương hiệu xanh lá Nông Thịnh `#166534` / `#14532D`, bố cục 4 tab Admin và luồng 1 chạm của App Nhân viên).

## 2. Nguyên tắc kiến trúc & Quy tắc bắt buộc cho Agent

1. **Tách biệt Dữ liệu thô và Tầng tính công:**
   * Mọi thao tác chấm công chỉ ghi nhận sự kiện gốc vào bảng `AttendanceRecord`.
   * Toàn bộ quy tắc tính công, đi trễ, làm tròn giờ OT, tạm tính lương **BẮT BUỘC** đặt tập trung trong `src/lib/payroll-engine.ts` để dễ dàng cập nhật theo nghiệp vụ thực tế của doanh nghiệp sau này mà không sửa Route Handler hay Database.
2. **Không hard-code cấu hình:** Danh sách chi nhánh, tọa độ GPS, bán kính cho phép, giờ vào/ra ca và phút ân hạn đi trễ phải đọc từ Database (`Branch`, `WorkShift`).
3. **Kỷ luật TDD (`obra/superpowers`):**
   * Thực hiện tuần tự từng Phase. Không code sang Phase kế tiếp khi Phase hiện tại chưa xanh 100% test.
   * Luôn viết test **Vitest** trước (RED) → viết code tối thiểu để pass (GREEN) → refactor → chạy lại toàn bộ `npm test` và `npx tsc --noEmit` (`verification-before-completion`) trước khi báo hoàn thành.

## 3. Công nghệ & Cấu trúc thư mục

### 3.1. Tech Stack

* **Framework:** Next.js (App Router), TypeScript, Tailwind CSS, Lucide React.
* **Database & ORM:** Prisma ORM. Dùng **SQLite** cho môi trường dev (`file:./dev.db`), cấu hình qua biến môi trường `DATABASE_URL` để chuyển 1 bước sang **PostgreSQL (Supabase)** khi deploy lên Vercel (HTTPS).
* **Authentication & Security:** `bcryptjs` (hash mật khẩu) + `jose` (tạo/xác thực JWT lưu trong `HttpOnly Cookie`) + `src/middleware.ts` bảo vệ route `/admin` và `/employee`.
* **Validation:** `zod` (validate dữ liệu đầu vào cho mọi API Route Handler).
* **Xuất Excel:** `exceljs` (xuất `.xlsx` 2 sheet nhúng công thức Excel thật `=COUNTIF`, `=SUM`, có tô màu ô).
* **Testing:** `vitest` (unit test cho `payroll-engine.ts`, `geo-service.ts`, `excel-exporter.ts` và integration test cho API Route Handlers).

### 3.2. Cấu trúc thư mục chuẩn

```text
nongthinh-attendance/
├── docs/
│   ├── SPEC.md
│   └── reference_ui.html
├── prisma/
│   ├── schema.prisma              # Định nghĩa 5 bảng DB
│   └── seed.ts                    # Dữ liệu mẫu khởi tạo
├── public/
│   └── uploads/                   # Lưu ảnh chụp chấm công của Tài xế (dev local)
├── src/
│   ├── middleware.ts              # Chặn quyền truy cập /admin và /employee theo JWT cookie
│   ├── lib/
│   │   ├── prisma.ts              # Singleton PrismaClient
│   │   ├── auth.ts                # Hash mật khẩu, ký/xác thực JWT (jose), getCurrentUser, requireAdmin
│   │   ├── geo-service.ts         # Công thức Haversine kiểm tra bán kính GPS
│   │   ├── payroll-engine.ts      # Tầng tính công & tổng hợp tháng độc lập
│   │   └── excel-exporter.ts      # Xuất file .xlsx 2 sheet bằng ExcelJS nhúng công thức thật
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── login/page.tsx         # Màn hình đăng nhập chung (tự điều hướng theo role)
│   │   ├── admin/
│   │   │   ├── layout.tsx         # Sidebar 4 mục chính + nút Đăng xuất
│   │   │   ├── page.tsx           # Tab 1: Chấm công thủ công (Hàng loạt & Chấm lẻ)
│   │   │   ├── monthly/page.tsx   # Tab 2: Bảng công tháng 01–31 & Xuất Excel
│   │   │   ├── audit/page.tsx     # Tab 3: Nhật ký chi tiết (Audit Log)
│   │   │   └── settings/page.tsx  # Tab 4: Quản lý Chi nhánh, Ca làm việc & Nhân sự
│   │   ├── employee/
│   │   │   ├── page.tsx           # Màn hình Chấm công 1 chạm (Mobile-first)
│   │   │   └── history/page.tsx   # Lịch sử chấm công cá nhân
│   │   └── api/
│   │       ├── auth/              # login/route.ts, logout/route.ts, me/route.ts
│   │       ├── branches/          # route.ts, [id]/route.ts
│   │       ├── shifts/            # route.ts, [id]/route.ts
│   │       ├── users/             # route.ts, [id]/route.ts
│   │       ├── attendance/
│   │       │   ├── check-in/route.ts
│   │       │   ├── check-out/route.ts
│   │       │   ├── me/route.ts
│   │       │   ├── daily/route.ts
│   │       │   ├── audit-logs/route.ts
│   │       │   └── admin/
│   │       │       ├── bulk/route.ts
│   │       │       └── single/route.ts
│   │       └── reports/
│   │           ├── monthly/route.ts
│   │           └── export-excel/route.ts
│   └── components/                # UI tái sử dụng (EditAttendanceModal, BranchSelect, StatusBadge...)
├── tests/                         # Bộ test Vitest theo từng Phase
├── vitest.config.ts
└── package.json
```

## 4. Thiết kế Cơ sở dữ liệu (5 bảng cốt lõi — Prisma Schema)

### 4.1. `Branch` (Chi nhánh / Xưởng sản xuất)
* `id` (Int, PK, autoincrement)
* `code` (String, Unique) — VD: `BR-VP`, `BR-X1`, `BR-X2`
* `name` (String) — VD: `VP Thủ Đức`, `Xưởng 1 – Củ Chi`
* `address` (String?)
* `latitude` (Float)
* `longitude` (Float)
* `radiusMeters` (Int, Default `100`)
* `wifiSsid` (String?)
* `isActive` (Boolean, Default `true`)

### 4.2. `WorkShift` (Ca làm việc chuẩn)
* `id` (Int, PK, autoincrement)
* `name` (String) — VD: `Ca Văn phòng`, `Ca Xưởng ngày`
* `startTime` (String `HH:MM`) — VD: `08:00`, `07:00`
* `endTime` (String `HH:MM`) — VD: `17:00`, `16:00`
* `breakMinutes` (Int, Default `60`)
* `graceLateMinutes` (Int, Default `10`) — Thời gian ân hạn không tính đi trễ
* `standardHours` (Float, Default `8.0`)

### 4.3. `User` (Nhân sự & Phân quyền)
* `id` (Int, PK, autoincrement)
* `empCode` (String, Unique) — VD: `NV-001`, `TX-001`, `CN-001`
* `fullName` (String)
* `email` (String?, Unique) — Công nhân không dùng App có thể để trống
* `passwordHash` (String?)
* `role` (String: `"ADMIN"` | `"EMPLOYEE"`, Default `"EMPLOYEE"`)
* `department` (String) — VD: `Văn phòng & XNK`, `Tài xế`, `Xưởng sản xuất`
* `defaultBranchId` (Int, FK -> `Branch.id`)
* `defaultShiftId` (Int, FK -> `WorkShift.id`)
* `canUseApp` (Boolean, Default `true`) — `false` cho công nhân xưởng cần Admin chấm hộ
* `dailyWage` (Int, Default `380000`) — Đơn giá ngày công (VNĐ)
* `isActive` (Boolean, Default `true`)

### 4.4. `AttendanceRecord` (Bản ghi chấm công theo ngày)
* `id` (Int, PK, autoincrement)
* `userId` (Int, FK -> `User.id`)
* `workDate` (String `YYYY-MM-DD`) — Lưu dạng chuỗi ISO ngày để tránh lệch múi giờ UTC/VN
* `actualBranchId` (Int, FK -> `Branch.id`) — Cho phép khác `defaultBranchId` khi tăng cường xưởng khác
* `checkInTime` (String? `HH:MM`)
* `checkOutTime` (String? `HH:MM`)
* `statusCode` (String: `"X"` | `"X/2"` | `"P"` | `"KL"` | `"T"`)
* `otHours` (Float, Default `0`)
* `lateMinutes` (Int, Default `0`)
* `source` (String: `"APP"` | `"ADMIN_MANUAL"`)
* `recordedById` (Int, FK -> `User.id`) — ID nhân viên tự chấm hoặc ID Admin chấm hộ
* `gpsLat` (Float?)
* `gpsLng` (Float?)
* `photoUrl` (String?)
* `note` (String?)
* `createdAt` / `updatedAt` (DateTime)
* **Ràng buộc:** `@@unique([userId, workDate])`

### 4.5. `AttendanceAuditLog` (Nhật ký đối chiếu minh bạch)
* `id` (Int, PK, autoincrement)
* `recordId` (Int?, FK -> `AttendanceRecord.id`, onDelete: SetNull)
* `action` (String: `"CREATE"` | `"UPDATE"` | `"BULK_CREATE"` | `"DELETE"`)
* `oldData` (String?) — JSON stringified
* `newData` (String?) — JSON stringified
* `actorId` (Int, FK -> `User.id`)
* `createdAt` (DateTime, Default `now()`)

## 5. Đặc tả API (Next.js Route Handlers)

### 5.1. Auth
* `POST /api/auth/login`: Nhận `email`, `password` → xác thực bcrypt → set JWT `HttpOnly Cookie` + trả thông tin user (`role`, `fullName`, `canUseApp`).
* `POST /api/auth/logout`: Xóa JWT cookie.
* `GET /api/auth/me`: Lấy thông tin user từ JWT cookie.

### 5.2. Danh mục (Yêu cầu `role === "ADMIN"` cho tạo/sửa/xóa)
* `GET / POST /api/branches` & `PUT /api/branches/[id]`
* `GET / POST /api/shifts` & `PUT /api/shifts/[id]`
* `GET / POST /api/users` & `PUT /api/users/[id]` (hỗ trợ bật/tắt `canUseApp`, đổi `defaultBranchId`, `dailyWage`).

### 5.3. Chấm công — App Nhân viên (`role === "EMPLOYEE"` và `canUseApp === true`)
* `POST /api/attendance/check-in`:
  * Input: `actualBranchId`, `gpsLat`, `gpsLng`, `wifiSsid?`, `photo?` (FormData), `note?`.
  * Logic: Kiểm tra chưa check-in ngày hôm nay; kiểm tra bán kính GPS (`geo-service.ts`) với chi nhánh (nếu thuộc bộ phận `Tài xế` và có đính kèm ảnh thì cho phép check-in ngoài bán kính); so sánh giờ hiện tại (GMT+7) với `startTime + graceLateMinutes` để gán `statusCode = "T"` nếu trễ, ngược lại `"X"`; lưu `source = "APP"`.
* `POST /api/attendance/check-out`:
  * Logic: Yêu cầu đã có bản ghi check-in hôm nay và chưa check-out; cập nhật `checkOutTime`.
* `GET /api/attendance/me?month=YYYY-MM`: Trả lịch sử chấm công tháng của nhân viên đang đăng nhập.

### 5.4. Chấm công thủ công — Admin (`role === "ADMIN"`)
* `GET /api/attendance/daily?date=YYYY-MM-DD&branchId=&department=&onlyUnmarked=&onlyNoApp=`:
  * Trả về danh sách toàn bộ nhân sự active kèm bản ghi công ngày đó (hoặc `null` nếu chưa chấm) + thống kê KPI (`total`, `appCount`, `adminCount`, `unmarkedCount`).
* `POST /api/attendance/admin/bulk`:
  * Input: `userIds[]`, `workDate`, `actualBranchId?` (nếu null giữ `defaultBranchId` từng người), `statusCode` (`X`/`X/2`/`P`), `note`, `overwrite` (mặc định `false`).
  * Logic: Chạy trong `prisma.$transaction`; tự điền `checkInTime`/`checkOutTime` theo `WorkShift` của từng người (nếu `P` để trống giờ); không ghi đè người đã chấm App nếu `overwrite === false`; ghi `source = "ADMIN_MANUAL"`, `recordedById = admin.id`; sinh log `BULK_CREATE` trong `AttendanceAuditLog`.
* `PUT /api/attendance/admin/single`:
  * Input: `userId`, `workDate`, `statusCode`, `checkInTime?`, `checkOutTime?`, `otHours`, `actualBranchId`, `note`.
  * Logic: Upsert bản ghi công, ghi `source = "ADMIN_MANUAL"`, lưu `oldData` và `newData` vào `AttendanceAuditLog`.
* `DELETE /api/attendance/admin/single?userId=&workDate=`: Xóa bản ghi công ngày đó và ghi Audit Log `DELETE`.
* `GET /api/attendance/audit-logs?month=YYYY-MM&source=&branchId=`: Trả danh sách nhật ký thao tác mới nhất trước.

### 5.5. Báo cáo tháng & Xuất Excel (`role === "ADMIN"`)
* `GET /api/reports/monthly?month=YYYY-MM&branchId=&department=`:
  * Gọi `payroll-engine.ts` tính toán và trả về ma trận ngày `01..31` kèm các cột tổng hợp: `workDays`, `paidLeaveDays`, `unpaidLeaveDays`, `lateDays`, `totalOtHours`, `payableDays`, `estimatedSalary`.
* `GET /api/reports/export-excel?month=YYYY-MM&branchId=`:
  * Gọi `excel-exporter.ts` trả về binary buffer `.xlsx` (`Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`).

## 6. Quy tắc `payroll-engine.ts` & Định dạng Excel `.xlsx`

### 6.1. Ký hiệu công chuẩn
* `X`: Đủ công (`1.0` ngày công đi làm)
* `T`: Đi trễ (mặc định tính `1.0` ngày công đi làm, đếm riêng vào cột số lần đi trễ)
* `X/2`: Nửa công (`0.5` ngày công đi làm)
* `P`: Nghỉ phép có lương (`1.0` ngày phép, được cộng vào Tổng công tính lương)
* `KL`: Nghỉ không lương (`0` công)
* Công thức tạm tính lương: `Math.round(payableDays * dailyWage + totalOtHours * (dailyWage / 8) * 1.5)`

### 6.2. Cấu trúc File Excel `.xlsx` (2 Sheet dùng `exceljs`)
1. **Sheet 1: `Bang_Cham_Cong_Tong_Hop`**
   * Dòng 1–3: Tiêu đề doanh nghiệp, kỳ công, chú thích ký hiệu.
   * Dòng 4: Header gồm `Mã NV`, `Họ tên`, `Bộ phận`, `Chi nhánh`, các cột ngày `01` → `31` (tùy số ngày thực tế của tháng), và nhóm cột tổng hợp cuối dòng.
   * Dòng dữ liệu (từ dòng 5): Các cột tổng hợp **BẮT BUỘC ghi công thức Excel thật** bằng `{ formula: '...' }` của `exceljs` (không ghi số tĩnh):
     * Công đi làm: `COUNTIF(E5:AI5,"X")+COUNTIF(E5:AI5,"T")+COUNTIF(E5:AI5,"X/2")*0.5`
     * Nghỉ phép (P): `COUNTIF(E5:AI5,"P")`
     * Không lương (KL): `COUNTIF(E5:AI5,"KL")`
     * Tổng công tính lương: `AJ5+AK5` (tương ứng cột Công đi làm + Nghỉ phép)
     * Dòng cuối cùng: Dòng `TỔNG CỘNG` dùng công thức `SUM(...)`.
2. **Sheet 2: `Nhat_Ky_Chi_Tiet`**
   * Liệt kê từng bản ghi công trong tháng: `STT`, `Ngày`, `Mã NV`, `Họ tên`, `Bộ phận`, `Chi nhánh thực tế`, `Giờ vào`, `Giờ ra`, `Ký hiệu`, `Giờ OT`, `Nguồn chấm (APP / ADMIN_MANUAL)`, `Người thao tác`, `Ghi chú`.

## 7. Lộ trình thực thi từng Phase & Tiêu chí nghiệm thu

* **Phase 1 — Khởi tạo Next.js, Prisma DB & CRUD Danh mục:**
  * Khởi tạo Next.js (App Router, TypeScript, Tailwind), cấu hình Prisma 5 bảng, `prisma/seed.ts` (3 chi nhánh, 2 ca, 1 Admin `admin@nongthinh.vn`/`123456`, 3 VP, 2 Tài xế, 5 Công nhân xưởng `canUseApp: false`), Auth JWT cookie + `middleware.ts`, CRUD Branches/Shifts/Users.
  * *Pass:* `npm test` (Vitest) xanh cho Auth (401/403/200) và CRUD; `npx tsc --noEmit` không lỗi.
* **Phase 2 — API Chấm công (App Nhân viên & Admin Thủ công):**
  * Hoàn thiện `geo-service.ts`, Check-in/Check-out App, Daily list, Bulk Check-in, Single Upsert/Delete và Audit Logs.
  * *Pass:* Vitest xanh cho chặn check-in trùng, kiểm tra GPS Haversine, bulk check-in không ghi đè App khi `overwrite: false`, và sinh đủ Audit Log.
* **Phase 3 — Tầng Tính công & Xuất Excel `.xlsx`:**
  * Hoàn thiện `payroll-engine.ts`, API báo cáo tháng và `excel-exporter.ts` dùng `exceljs`.
  * *Pass:* Vitest dùng `exceljs` đọc lại buffer file `.xlsx` xuất ra, xác nhận đủ 2 sheet và các ô tổng hợp chứa `formula` bắt đầu bằng `COUNTIF` / `SUM`.
* **Phase 4 — Giao diện Web Admin & App Nhân viên:**
  * Dựng `/login`, 4 trang trong `/admin` và 2 trang trong `/employee` bám sát `docs/reference_ui.html`, nối API thật.
  * *Pass:* `npm run build` thành công không lỗi; kiểm thử E2E luồng Nhân viên chấm App → Admin thấy ngay → Admin chấm hàng loạt 5 công nhân xưởng → Tải file `.xlsx` mở trên Excel kiểm tra công thức tự nhảy số khi sửa 1 ô ngày.
* **Phase 5 — Đóng gói & Deploy HTTPS (Vercel + Supabase):**
  * Hướng dẫn chuyển `DATABASE_URL` sang PostgreSQL (Supabase) và deploy lên Vercel để có HTTPS test GPS/Camera trực tiếp trên điện thoại thật.
