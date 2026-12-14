# TFLOW — Study App (Local Desktop Workspace)

**TFLOW** là ứng dụng quản lý thời gian học tập cá nhân chạy hoàn toàn cục bộ (local-only, single-user), xây dựng bằng **Next.js**, **Dexie (IndexedDB)** và đóng gói thành ứng dụng Windows desktop bằng **Tauri 2**.

## Chạy ngay trên Windows (không cần cài đặt)

1. Tải repository về (**Code → Download ZIP** rồi giải nén, hoặc `git clone`).
2. Bấm đúp trực tiếp vào file **`TFLOW.exe`** trong thư mục vừa tải để mở và sử dụng ứng dụng ngay.

> **Lưu ý:**
> - Nếu Windows Defender SmartScreen hiện cảnh báo lần đầu mở file chưa ký số, chọn **More info → Run anyway**.
> - Yêu cầu Windows 10/11 đã có sẵn **Microsoft Edge WebView2 Runtime** (mặc định có sẵn trên Windows 11 và hầu hết Windows 10).

## Tính năng chính

- **Dashboard (`/dashboard`):** Tổng quan thời gian Focus hôm nay, tiến độ mục tiêu ngày, phiên Pomodoro đang chạy, công việc sắp tới, cấp bậc (Level/Rank) và chuỗi ngày học (Streak).
- **Weekly Schedule (`/schedule`):** Lịch tuần 7 ngày (Thứ 2 → Chủ nhật) để tạo, sửa, xóa và theo dõi công việc học tập theo ngày và khung giờ.
- **Focus (`/focus`):** Đồng hồ Pomodoro (Focus / Nghỉ ngắn / Nghỉ dài) tính thời gian theo timestamp trong IndexedDB, tự khôi phục sau khi tải lại trang hoặc mở lại ứng dụng.
- **Statistics (`/statistics`):** Thống kê giờ học Focus thực tế theo ngày/tuần/tháng, phân bổ theo môn học, hệ thống 9 cấp độ (`Beginner` → `Grandmaster`) và Streak.
- **Settings (`/settings`):** Quản lý môn học, cấu hình Pomodoro, mục tiêu ngày, múi giờ IANA, giao diện Sáng/Tối, sao lưu & khôi phục dữ liệu bằng JSON và Reset an toàn.

## Yêu cầu môi trường

### Chạy web local (Development)
- **Node.js** `20.9+` và **npm**
- Trình duyệt desktop (Microsoft Edge, Chrome, ...)

### Đóng gói Windows Desktop (Tauri 2 — tùy chọn)
- **Rust** (`rustup`, toolchain `stable-x86_64-pc-windows-msvc`)
- **Visual Studio Build Tools** với workload *Desktop development with C++* (MSVC + Windows 10/11 SDK)
- **Microsoft Edge WebView2 Runtime** (có sẵn trên Windows 11 và hầu hết Windows 10)

> **Lưu ý trên Windows PowerShell:** Nếu Execution Policy chặn `npm`, hãy dùng `npm.cmd`.

## Bắt đầu nhanh

```bash
npm install
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

Trên Windows, bạn cũng có thể chạy script tiện ích:

```powershell
.\scripts\start-tflow.cmd
```

## Đóng gói ứng dụng Windows (Tauri 2)

Chạy chế độ Tauri development:

```bash
npm run tauri:dev
```

Build bộ cài đặt Windows (NSIS `.exe`):

```bash
npm run tauri:build
```

Hoặc dùng script trên Windows:

```powershell
.\scripts\build-tflow-installer.cmd
```

File cài đặt sẽ được xuất tại `src-tauri/target/release/bundle/nsis/`.

## Sao lưu & khôi phục dữ liệu

Toàn bộ dữ liệu (`subjects`, `tasks`, `pomodoro_sessions`, `settings`) được lưu cục bộ trong **IndexedDB** (không gửi ra mạng ngoài). Bản web (`localhost`) và bản desktop Tauri (`http://tauri.localhost`) dùng bộ nhớ riêng biệt.

- **Xuất dữ liệu:** Vào `/settings` → nhấn **Xuất dữ liệu** để tải về `tflow-backup-YYYY-MM-DD.json`.
- **Nhập dữ liệu:** Vào `/settings` → chọn tệp `.json` đã sao lưu, xem trước và chọn chế độ gộp/thay thế → nhấn **Xác nhận nhập dữ liệu**.
- **Reset dữ liệu:** Vào `/settings` → **Vùng nguy hiểm** → xác nhận với mã `CONFIRM_RESET_ALL_LOCAL_DATA`.

## Các lệnh hữu ích

```bash
npm run dev           # Chạy Next.js dev server
npm run build         # Build static export (out/)
npm run lint          # Kiểm tra ESLint
npm run format:check  # Kiểm tra định dạng Prettier
npm run tauri:dev     # Chạy cửa sổ desktop Tauri ở chế độ dev
npm run tauri:build   # Build ứng dụng Windows desktop (NSIS)
```
