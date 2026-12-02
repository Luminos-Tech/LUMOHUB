# Legacy v1 & Firmware v0.5 Archive

Thư mục này lưu các ghi chú kỹ thuật lịch sử từ giai đoạn **v1 / firmware v0.5** (sử dụng `/api/v1/*`, `/spiffs`, hoặc quy trình debug cũ), đã được thay thế bởi kiến trúc **LUMO Family Spec v2.1** (`/api/v2/*`, `/ws/{family,lumo}`, LittleFS, BFF `apps/family-web`, Expo `apps/family-mobile`).

## Danh mục lưu trữ tại đây
- `audio-fix-notes.md`, `audio-player-spiffs-v05.md`, `record-diag.md`, `record-fix-notes-v05.md`: ghi chú sửa lỗi phát/thu âm thanh thời kỳ SPIFFS v0.5.
- `device-control-v1.md`: mô tả luồng điều khiển thiết bị qua `/api/v1/devices/*` và `?device_id=` cũ.
- `timezone-v1.md`: ghi chú múi giờ `Asia/Ho_Chi_Minh` giai đoạn v1.

## Khôi phục tài liệu lớn đã gỡ khỏi nhánh chính
- Sơ đồ & PDF `docs/hardware-flow/` (đối chiếu ở `v0.5.10`): lấy lại từ commit `189fe3c` bằng lệnh `git checkout 189fe3c -- docs/hardware-flow`.
- Giao diện Web v1 `frontend-web/`: được lưu trữ trọn vẹn trên nhánh `archive/legacy-frontend-web`.
