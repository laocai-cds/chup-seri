# Chụp Seri

Ứng dụng Android chụp tem số seri máy tính, đọc số từ mã vạch hoặc chữ in, ghi theo 103 đơn vị có sẵn và xuất Excel. Chạy không cần mạng. Android 7 trở lên.

Tác giả: Mr Dũng - Phòng CĐS-CY VPTU Lào Cai

## Tải về

| Phiên bản | Ngày | Tệp |
|---|---|---|
| 1.1.0 | 30/12/2026 | [ChupSeri.apk](phien-ban/1.1.0/ChupSeri.apk) |
| 1.0.1 | 30/12/2026 | [ChupSeri.apk](phien-ban/1.0.1/ChupSeri.apk) |
| 1.0.0 | 30/12/2026 | [ChupSeri.apk](phien-ban/1.0.0/ChupSeri.apk) |

Nội dung từng bản ghi trong [CHANGELOG.md](CHANGELOG.md).

## Ra phiên bản mới

1. Đặt `khoa-ky.p12` và `khoa-ky.txt` (khóa ký, giữ riêng) vào thư mục gốc. Thiếu hai tệp này, `build.sh` sẽ tạo khóa mới và bản mới không cài đè lên bản cũ được.
2. Tăng `versionCode` và `versionName` trong `app/AndroidManifest.xml`.
3. Chạy `bash build.sh`, chép `ChupSeri.apk` vào `phien-ban/<số phiên bản>/`, rồi thêm một dòng vào bảng Tải về và `CHANGELOG.md`.

Xem thêm `DOC-TRUOC.txt` và `CHANGELOG.md`.
