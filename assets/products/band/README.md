# Lumo Band v2 — một nguyên mẫu, hai cách đeo

**Nguyên mẫu CAD/render cập nhật 19/11/2026, đang chờ nhận xét thiết kế.** Thân và dây trắng ngà, mặt in nét lily không phát sáng. Một lõi thuôn dài đổi giữa hai bộ dây có ốp trong suốt ôm quanh thiết bị. Bộ ảnh oval/vòng LED và 12 mẫu dây trước đây thuộc `Band v1` (đã lưu trữ/dọn khỏi nhánh làm việc).

- [Mở file Blender](models/lumoband-v2.blend).
- [Thông số, cấu tạo, nguồn linh kiện và giới hạn kiểm chứng](bandspec.md).
- [Ảnh hai cách đeo](renders/01-dual-wear.png).
- [Ba cụm và cách đổi ốp](renders/02-carrier-change.png).
- [Cấu tạo sáu tầng có nhãn](renders/03-core-exploded.png).
- [Toàn bộ dây cổ](renders/04-necklace-full.png).
- [Khóa chốt và vòng giữ dây tay](renders/05-wrist-closure.png).
- [Mở cửa pin riêng ở mặt lưng](renders/06-battery-service.png).
- [Bộ nghiên cứu riêng: 8 mặt hoa, 6 dây tay và 4 dây cổ](studies/README.md), gồm ảnh từng phần và Blender riêng; đang so sánh thẩm mỹ, chưa thay lựa chọn lily hiện hành.

## Ba phần trong Blender

| Collection | Chi tiết |
|---|---|
| `01_Mat_Band` | Lõi 52×28.6×13.45 mm đo CAD: vỏ, mặt in lily, điểm báo nhỏ riêng, nắp pin xoay, gioăng, vít, CR2450, PCB và bao linh kiện; không có nút nhấn |
| `02_Day_Deo_Tay` | Bản sao liên kết cùng lõi; ốp trong suốt, dây silicone mờ đã gài, chốt nấm PA, khe giấu đuôi và 13 lỗ chỉnh |
| `03_Day_Deo_Co` | Bản sao liên kết cùng lõi; ốp trong suốt có tai khoen, hạt–mắt xích, khóa càng cua, xích tăng chiều dài, đuôi giọt |

Cụm 01 là thư viện lõi gốc và được ẩn mặc định để không lẫn với hai cách đeo. Các bản sao trong cụm 02/03 dùng chung mesh/vật liệu. Bật biểu tượng màn hình của collection 01 khi muốn xem riêng lõi; ẩn 02/03 nếu cần. Collection 90/91/92/93/94/99 lần lượt là thư viện ốp, cảnh đổi ốp, cảnh tách lớp, cận khóa tay, thay pin và studio. Camera có tên `Cam_Wrist_Close`, `Cam_Neck_Close`, `Cam_Necklace_Full`, `Cam_Carrier_Change`, `Cam_Core_Exploded`, `Cam_Wrist_Closure`, `Cam_Battery_Service`.

`src/` chứa script dựng, render, ghép chú thích và kiểm model; chúng cũng được nhúng trong Blender Text Editor. `data/geometry.json` lưu số đo mười hai mesh chính; `data/audit.json` lưu kết quả mở lại model, kiểm hai đoạn dây không xuyên nhau và sáu tầng không chồng trong camera. `data/exploded-labels.json` chứa vị trí nhãn. Sáu ảnh trong `renders/` là sáu góc trình bày **cùng một phương án**.

Chưa in/lắp vật lý, chốt BOM/chiều dài dây, đo lực giữ lõi hoặc kiểm định IP67, pin và khối lượng. Chưa xuất bộ STL in lắp cuối. Model và ảnh nhị phân lưu cục bộ; chưa dùng thay ảnh quảng bá website.
