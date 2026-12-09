# Hướng dẫn Deploy nhanh nhánh `dev-tri` lên Vercel + PostgreSQL (Free 24/7)

Tài liệu này giúp bạn đưa bản test trên nhánh **`dev-tri`** lên chạy online 24/7 miễn phí (không cần mở laptop, không đụng vào nhánh `main`).

---

## Bước 1 — Tạo Database PostgreSQL miễn phí (Neon hoặc Supabase)

### Cách nhanh nhất: **Neon.tech (Free 0.5GB, không cần thẻ Visa)**
1. Vào https://neon.tech → Đăng nhập bằng **GitHub**.
2. Bấm **Create Project** → đặt tên ví dụ `chamcong-test` → Region chọn **Singapore (`ap-southeast-1`)**.
3. Copy chuỗi kết nối **Connection string** (dạng `postgresql://neondb_owner:...@ep-...-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`).

*(Hoặc dùng **Supabase.com Free**: tạo project chọn Singapore → vào **Connect → Transaction pooler** lấy `DATABASE_URL` và **Session/Direct** lấy `DIRECT_URL`. Nếu muốn lưu ảnh tài xế vĩnh viễn trên Supabase Storage, tạo thêm bucket public tên `attendance-photos` và lấy `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`.)*

---

## Bước 2 — Deploy nhánh `dev-tri` lên Vercel (Free 24/7)

1. Vào https://vercel.com → Đăng nhập bằng **GitHub**.
2. Bấm **Add New… → Project** → chọn repo `App-Cham-Cong`.
3. Ở phần **Project Name**, gõ tên bạn muốn dùng cho link HTTPS (không có chữ `nongthinh`), ví dụ:
   - `chamcong` *(nếu `chamcong.vercel.app` đã có người khác đăng ký trước trên toàn cầu, đặt `chamcong-test` hoặc `chamcong-app` → link sẽ là `https://chamcong-test.vercel.app`)*.
4. Mở mục **Environment Variables**, thêm 3 biến:
   - `DATABASE_URL` = *(dán chuỗi PostgreSQL từ Bước 1)*
   - `JWT_SECRET` = *(chuỗi bí mật ngẫu nhiên ≥ 32 ký tự, ví dụ `chamcong-secret-2026-x9k2p8m4q7w1z5r3`)*
   - `AUTO_SEED_ON_BUILD` = `true` *(tự tạo sẵn 3 chi nhánh & tài khoản test ở lần deploy đầu)*
   *(Nếu dùng Supabase Pooler, thêm `DIRECT_URL` = chuỗi direct connection port `5432`.)*
5. Bấm **Deploy** để tạo project.
6. Vào **Settings → Git → Production Branch**, đổi từ `main` sang **`dev-tri`** rồi bấm **Save**, sau đó vào tab **Deployments → Redeploy** (chọn commit mới nhất của `dev-tri`).
   - Từ giờ, mỗi lần push lên nhánh **`dev-tri`**, Vercel sẽ tự động cập nhật web online mà **không ảnh hưởng nhánh `main`**.

---

## Bước 3 — Trỏ App Android trên điện thoại vào link HTTPS mới

Bạn không cần build lại APK ngay để test — mở App trên điện thoại:
1. Ở màn hình **Đăng nhập**, bấm biểu tượng **⚙️ Cấu hình Server URL** ở góc trên bên phải.
2. Nhập link HTTPS Vercel của bạn (ví dụ `https://chamcong-test.vercel.app`) → **Lưu**.
3. Đăng nhập (`vp1@nongthinh.vn` / `123456`) và chấm công bằng 4G/Wi-Fi bình thường!

Khi đã chốt link cố định, chạy lệnh sau để xuất APK gắn cứng link online:
```powershell
D:\flutter\bin\flutter.bat build apk --debug --dart-define=API_BASE_URL=https://chamcong-test.vercel.app
```
