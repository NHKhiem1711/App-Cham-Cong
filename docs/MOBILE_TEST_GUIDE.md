# Hướng Dẫn Test Đồng Thời Trên Android Studio Emulator & iPhone Safari

Hệ thống **Nông Thịnh Attendance** chạy chung **1 Backend Next.js + 1 Database** cho cả:
- **Web Admin** (`http://localhost:3000/admin`)
- **App Flutter** trên **Android Studio Emulator** (xác thực `Authorization: Bearer`)
- **Web/PWA** trên **Safari iPhone** (xác thực `HttpOnly Cookie`)

---

## Phần 0: Khởi động Backend Next.js trên máy Windows

Mở PowerShell tại thư mục gốc `d:\App-Cham-Cong-main`:

```powershell
npm run dev
```

Mở trình duyệt máy tính vào `http://localhost:3000/login` → đăng nhập **Admin HR** (`admin@nongthinh.vn` / `123456`) và để sẵn tab `/admin` để xem dữ liệu chấm công từ điện thoại đổ về realtime.

---

## Phần 1: Test App Flutter trên Android Studio Emulator

### Bước 1: Tạo khung Gradle Android (chỉ cần chạy 1 lần đầu)
Mở PowerShell tại `d:\App-Cham-Cong-main\mobile_flutter` và chạy:

```powershell
cd d:\App-Cham-Cong-main\mobile_flutter
flutter create --org vn.nongthinh --platforms android .
flutter pub get
```

> Lưu ý: `flutter create .` tự giữ nguyên toàn bộ mã nguồn trong `lib/`, `pubspec.yaml`, `test/` và `android/app/src/main/AndroidManifest.xml` (đã bật sẵn quyền GPS, Camera và `usesCleartextTraffic="true"` cho `http://10.0.2.2:3000`).

### Bước 2: Mở trong Android Studio & chạy máy ảo
1. Mở **Android Studio** → **Open** → chọn thư mục `d:\App-Cham-Cong-main\mobile_flutter`.
2. Bật 1 máy ảo Android (AVD) trong **Device Manager** → bấm nút **Run (▶)**.
3. Mặc định App đã trỏ sẵn về `http://10.0.2.2:3000` (trỏ thẳng vào `localhost:3000` trên Windows). Nếu sau này bạn deploy lên Vercel, chỉ cần bấm biểu tượng **bánh răng (⚙)** góc trên bên phải màn hình Đăng nhập để đổi sang `https://<ten-du-an>.vercel.app`.

### Bước 3: Giả lập GPS & Camera trên Android Emulator
1. Trên thanh công cụ bên cạnh máy ảo Android, bấm **`...` (Extended Controls) → Location**.
2. Thử các kịch bản chấm công thật:
   - **Test 1 — NV Văn phòng trong bán kính (Hợp lệ):**
     - Nhập tọa độ VP Thủ Đức: Latitude `10.8505`, Longitude `106.7719` → bấm **Set Location**.
     - Đăng nhập `vp1@nongthinh.vn` / `123456` → bấm **Định vị lại** → bấm **CHẤM CÔNG VÀO (1 CHẠM)** → thành công!
     - Qua tab Web Admin `/admin` bấm Làm mới → thấy ngay bản ghi `APP` của `NV-001`.
   - **Test 2 — Tài xế ngoài bán kính + Chụp ảnh thực tế:**
     - Đổi tọa độ Emulator sang vị trí xa (VD: `10.7500`, `106.7000`) → bấm **Set Location**.
     - Đăng nhập `tx1@nongthinh.vn` / `123456` → bấm **Chụp ảnh (Tài xế)** (Virtual Camera của Emulator sẽ mở) → chụp 1 tấm → bấm **CHẤM CÔNG VÀO** → thành công kèm ảnh upload!

---

## Phần 2: Test trên iPhone (iOS) thông qua Safari (PWA)

Safari trên iPhone yêu cầu **HTTPS** để bật GPS và Camera thật. Có 2 cách:

### Cách A: Test trực tiếp từ máy Windows (nhanh trong 30 giây, không cần deploy)
1. Giữ `npm run dev` đang chạy ở cổng `3000`.
2. Mở 1 cửa sổ PowerShell mới và tạo link HTTPS bằng **Cloudflare Tunnel** (miễn phí, không cần tài khoản):
   ```powershell
   winget install Cloudflare.cloudflared
   cloudflared tunnel --url http://localhost:3000
   ```
   *(Hoặc dùng `npx ngrok http 3000` nếu bạn có sẵn ngrok).*
3. Copy đường link `https://xxxx.trycloudflare.com` hiện ra trên màn hình.
4. Mở **Safari trên iPhone**, truy cập `https://xxxx.trycloudflare.com/login`:
   - Bấm nút **Chia sẻ (Share ⬆) → Thêm vào Màn hình chính (Add to Home Screen)** để cài thành icon App **Nông Thịnh** toàn màn hình trên iPhone.
   - Mở icon App trên màn hình chính → đăng nhập `vp2@nongthinh.vn` hoặc `tx2@nongthinh.vn` (MK `123456`) → cho phép quyền **Vị trí (GPS)** & **Camera** khi Safari hỏi → bấm **CHẤM CÔNG VÀO**.
   - Xem dữ liệu iPhone đổ về ngay lập tức trên Web Admin `/admin` ở máy tính!

### Cách B: Deploy cố định lên Vercel + Supabase (HTTPS 24/7)
Làm theo hướng dẫn trong [DEPLOY.md](./DEPLOY.md) để có tên miền HTTPS cố định `https://<du-an>.vercel.app` dùng chung cho cả **Web Admin**, **Safari iPhone (PWA)** và **App Flutter Android**.
