# Chụp Seri

Ứng dụng Android chụp tem số seri máy tính, đọc số từ mã vạch hoặc chữ in, ghi theo 103 đơn vị có sẵn và xuất Excel. Chạy không cần mạng. Android 7 trở lên.

**Tải về:** mục [Releases](../../releases/latest), tệp `ChupSeri.apk`.

## Ra phiên bản mới

1. Đặt `khoa-ky.p12` và `khoa-ky.txt` (khóa ký, giữ riêng) vào thư mục gốc. Thiếu hai tệp này, `build.sh` sẽ tạo khóa mới và bản mới không cài đè lên bản cũ được.
2. Tăng `versionCode` và `versionName` trong `app/AndroidManifest.xml`.
3. Chạy `bash build.sh`, rồi tạo Release mới kèm `ChupSeri.apk`.

Xem thêm `DOC-TRUOC.txt` và `CHANGELOG.md`.
