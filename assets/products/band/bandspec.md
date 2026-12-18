# Lumo Band v2 — lily trắng ngà

Một thiết kế nội bộ, đổi giữa đeo tay và đeo cổ bằng **ốp trong suốt ôm quanh cùng lõi**. Mặt trước in nét hoa lily, không có nút nhấn hoặc cơ cấu phát sáng bông hoa. Dây tay silicone màu be trắng ngà, khóa chốt và đuôi giấu phía trong. Đây là CAD/nguyên mẫu hình dáng; chưa phải hồ sơ sản xuất hoặc bộ STL in lắp cuối.

## 1. Hình dáng, màu và bề mặt

| Hạng mục | Đề xuất CAD hiện tại |
|---|---|
| Lõi | 52×28.6×13.45 mm đo CAD, gồm phần nắp pin nhô lưng; bao mục tiêu dày 13.5 |
| Mặt trước | Nắp liền, in cành lily nét mảnh phủ dọc mặt; chừa mép cong để nét không bị cắt hoặc méo |
| Họa tiết | Nét màu taupe, khoảng 0.065–0.155 mm; mô phỏng lớp in/decal sát bề mặt, không khắc rãnh sâu, không phát sáng |
| Đèn trạng thái | Một điểm nhỏ cố định ở đầu thân, tách khỏi hoa; cửa Ø1.3, không có hành trình nhấn |
| Thân/nắp | Trắng ngà `#F2EADF`, hoàn thiện mờ |
| Dây tay | Be trắng ngà `#E7DCCB`, mặt trong `#D8C9B5`; silicone đúc là hướng chọn vật liệu, chưa chọn cấp/độ cứng |
| Nét hoa / viền | Nét `#594F43`, viền champagne dịu `#B8A78F` |
| Ốp tay / ốp cổ | Khoảng 66×32.66×10.7 / 71×32.66×10.7, gồm đoạn nối/tai khoen; trong suốt hơi ấm |

Họa tiết được dựng bằng mesh nét trong Blender, bám mặt cong và dùng vật liệu không có emission. Đây là minh họa lớp in, không phải một chi tiết cơ khí rời. Cần chọn mực, quy trình in, bám dính và độ bền mài mòn khi làm mẫu thật. Ảnh chủ dự án gửi là tham chiếu hướng hoa lily, màu và bố cục.

## 2. Ba cụm sản phẩm trong Blender

| Collection | Nội dung |
|---|---|
| `01_Mat_Band` | Lõi điện tử gốc: khung, nắp in hoa, điểm báo nhỏ, khung lưng, cửa pin xoay/gioăng, vít, CR2450, PCB và bao linh kiện |
| `02_Day_Deo_Tay` | Cùng lõi qua bản sao liên kết, ốp trong suốt, hai đoạn dây silicone, chốt nấm PA, 13 lỗ và khe luồn đuôi |
| `03_Day_Deo_Co` | Cùng lõi qua bản sao liên kết, ốp tai khoen, nhánh hạt/nhánh mắt xích, khoen nối, khóa càng cua, xích tăng chiều dài và giọt trang trí |

Cụm 01 được ẩn mặc định; bật để xem riêng lõi và ẩn 02/03 nếu cần. Hai hình thức đeo là một thiết kế dùng cùng mesh/vật liệu lõi. Các collection 90/91/92/93/94/99 lần lượt phục vụ thư viện ốp, đổi ốp, tách lớp, cận khóa, thay pin và studio.

## 3. Đổi ốp và dây silicone

Ốp ở lại cùng dây. Đưa một đầu lõi vào trước rồi miết đầu còn lại để môi ốp ôm quanh gờ giữ. Tháo khi đã rời khỏi người: kéo mép ốp và đẩy một đầu lõi qua cửa sau, sau đó chuyển sang ốp còn lại. Không mở khoang điện tử để đổi kiểu đeo; không dùng ngàm nhả nhanh tại hai đầu lõi.

| Chi tiết dây tay | Bao CAD / cách hoạt động |
|---|---|
| Thân dây | Dày 1.8, rộng 18 tại gốc rồi thuôn tới khoảng 15.4 ở đoạn dài; mép và đầu bo mềm |
| Chỉnh độ dài | 13 lỗ Ø2.8; ảnh mô tả gài tại lỗ thứ 10, không phải xác nhận dải vừa cổ tay |
| Chốt | PA dự phòng, cổ Ø2.4, đầu nấm Ø3.5, bệ Ø4.7; kích thước Lumo đề xuất |
| Khe giấu đuôi | Cửa bo khoảng 6.5 dọc dây ×16.6 ngang dây, xuyên qua dây ngắn; vùng dây quanh cửa rộng hơn |
| Tư thế trong ảnh | Đầu dài chồng qua chốt, xuyên khe trên dây ngắn rồi nằm phía trong; hai đoạn dây không giao nhau trong phép Boolean CAD đã kiểm |

Cách gài học từ [hướng dẫn Xiaomi VN](https://www.mi.com/vn/support/faq/details/KA-593521/): luồn dây dài qua vị trí giữ, chọn lỗ và ấn chốt. Ảnh tham chiếu của chủ dự án quyết định hình dạng khe/đuôi giấu. **Silicone Lumo là lựa chọn mới của chủ dự án.** Xiaomi ghi TPU cho [Band 7](https://www.mi.com/vn/product/xiaomi-smart-band-7/specs/) và [Band 10 tiêu chuẩn](https://www.mi.com/vn/product/xiaomi-smart-band-10/specs/); không gọi các vật liệu đó là một loại. [FAQ Band 7 NFC](https://www.mi.com/vn/support/faq/details/KA-24172/) nêu khóa PA cho bản được mô tả, không suy ra mọi biến thể dùng cùng khóa.

Chưa chốt silicone/độ cứng Shore, mã chốt, giữ chốt, liên kết chân dây–ốp, độ bền xé lỗ hoặc chu vi cổ tay phù hợp. Có thể in TPU để thử hình dáng, nhưng mẫu đó không xác nhận cơ tính của silicone đúc. Cần coupon thử lực gài/rút, uốn đuôi và chu kỳ sử dụng; không suy ra độ thoải mái từ ảnh.

## 4. Bố trí linh kiện và hình tách lớp

Tọa độ cục bộ mm: X dọc thân, Y ngang, Z từ lưng lên mặt trước.

| Thành phần | Bao / vị trí | Mức xác nhận |
|---|---|---|
| Panasonic CR2450 | Ø24.5×5, tâm XY(−2.5,0), Z2→7 | [Datasheet hãng](https://energy.panasonic.com/dam/master/pdf/en/datasheet/lithium/CR2450_Datasheet_EN.pdf); 3 V, 620 mAh, khoảng 6.2 g |
| PCB riêng | 43×23.6×0.8, Z7.8→8.6 | Bao CAD; chưa có schematic/Gerber/layout RF |
| nRF52810-QCAA | Bao 5×5×0.85, XY(−13.5,0) | Mặt bằng theo Nordic; chiều cao/footprint cần chốt đúng mã |
| IMU | Bao 4×4×0.9, XY(−5,7) | Theo kiến trúc MPU6050 của đề án; chưa chọn IMU cuối/công suất thấp |
| Tụ đệm | Bao 5×2.8×1.6, XY(−7,−7.5) | Chưa chốt mã, dung lượng hoặc ESR |
| LED / dẫn sáng | Một LED bao 2×2×0.65 ở XY(−20,0), dẫn tới điểm nhỏ ở X−21.2 | Minh họa quang/cơ khí; không có bộ phát sáng hoa hoặc vòng sáng |
| Antenna | Đầu +X, nét minh họa X16.5→20 | Chưa route/đo RF với pin, ốp và dây kim loại |
| Vít sửa chữa sâu | Hai M1.6×4 dự phòng ở XY`(−22,−5.2)`, `(22,5.2)` | Lỗ qua Ø1.8, hốc Ø3.3 sâu `0.60 mm` trên đế tăng cứng dày **`1.75 mm`** (thịt chịu lực dưới mũ vít **`1.15 mm`**, boss trên khung `Z1.80 → 6.80`); chưa chốt SKU/ren/mômen |
| Mộng kín `B01 ↔ B03` | Rãnh âm dương chạy dọc mép trên `B01` | Lưỡi `B03` (`Z9.25 → 9.95`) ăn khớp rãnh `B01` (`Z9.20 → 9.80`, khe `0.05` mỗi phía); `B03` lùi trong viền `B20` `0` giao cắt |

Khe giữa đỉnh pin và mặt dưới PCB là 0.8 mm. Pin Ø24.5 không thể đặt phẳng trong thân chỉ rộng 22.54 mm như Xiaomi Band 10; kích thước Lumo là bố trí riêng. [Thông số Xiaomi](https://www.mi.com/vn/product/xiaomi-smart-band-10/specs/) chỉ làm tham chiếu tỷ lệ. Tiếp điểm, antenna và các bao linh kiện chưa phải bản điện đã nối/kiểm.

Ảnh tách lớp chỉ trình bày lõi theo **sáu tầng cùng trục**, từ lưng tới mặt trước, có nhãn 01–06: nắp pin/gioăng → khung lưng/gioăng → pin/tiếp điểm → khung thân → PCB/linh kiện → mặt in hoa/điểm báo. Ốp và dây xem ở ảnh 02. Khoảng cách tầng là khoảng bung để đọc cấu tạo, không phải kích thước lắp thật. Đã kiểm các hộp bao chiếu lên camera: nằm trọn khung và không chồng nhau theo chiều dọc.

## 5. Thay pin và mặt lưng

Nắp pin hai tai bayonet, góc mở đề xuất khoảng 30°. Tham khảo thao tác nắp đồng xu từ [hướng dẫn Garmin](https://www8.garmin.com/manuals/webhelp/edge20-25/EN-US/GUID-6BB72223-6218-42D3-8148-9F4C5649FA3F.html); các kích thước/góc dưới đây là Lumo đề xuất.

1. Lấy lõi khỏi ốp dây tay/cổ.
2. Dùng dụng cụ dẹt/đồng xu phù hợp xoay nắp tới OPEN rồi nhấc nắp; giữ nguyên hai vít lưng.
3. Lấy CR2450 qua cửa Ø25.2; dùng rãnh lấy pin với dụng cụ nhựa, tránh chọc vào PCB.
4. Lắp đúng CR2450, mặt + về nắp lưng theo dấu. Cực tính còn phải đối chiếu schematic/đấu nối trước cấp nguồn mẫu thật.
5. Kiểm gioăng sạch, đưa tai vào khe OPEN, xoay tới LOCK/điểm chặn rồi lắp lại lõi vào ốp.

| Chi tiết | Bao CAD |
|---|---|
| Cửa pin | Ø25.2 so pin Ø24.5: dư đường kính danh định 0.7 trước dung sai |
| Nắp/hốc | Mặt bích Ø26.7, hốc Ø26.9: khe hướng kính 0.1; nắp nhô lưng 0.8 |
| Rãnh đồng xu | Dài 10, rộng 2, sâu khoảng 0.5 từ mặt ngoài, miệng/đáy bo |
| Tai / O-ring | Hai tai dày **`1.05 mm`** (`Z1.40 → 2.45`), ray có vấu click nhẹ (`Z2.48 → 2.60`); rãnh nắp chứa **O-ring tiết diện tròn `Ø1.00 mm`** (`R_giữa 12.18, Z0.98`) ép hướng kính vào miệng lỗ `Ø25.2` (độ ép/mài mòn cần thử mẫu thật) |

Lưng hoàn thiện mờ, đầu vít lùi, mép nắp bo; các cửa tai khóa nằm dưới mặt bích khi đóng. Kiểm CAD khối quét pin thẳng ra lưng không giao khung thân/khung lưng. Chưa kiểm toàn bộ chuyển động khóa nắp, lực giữ/chống tự xoay, dung sai, gioăng hoặc độ êm khi đeo. Cần in và đo coupon trước chốt chế tạo.

## 6. Nguồn mẫu và giới hạn

Các trang online Việt Nam dưới đây đã báo còn hàng ở lần đọc 18/11/2026; chưa đặt/giữ kho. Đây là ghi nhận lần đọc, không phải cam kết tồn hàng lúc đặt.

| Nguồn | Vai trò |
|---|---|
| [CR2450 Panasonic — Thế Giới Văn Phòng Phẩm](https://thegioivanphongpham.com.vn/products/pin-cuc-cr2450-panasonic-3v-lithium) | Nguồn online Việt Nam ở Hà Nội; cần xác nhận giao tới TP.HCM |
| [nRF52810-QCAA-R — JLC VN](https://jlc.com.vn/linh-kien/rf-transceiver-ics/nrf52810-qcaa-r-nordic-semicon/) | Linh kiện BLE tham khảo; trang nêu giao 2–3 tuần |
| [MPU-6050 — JLC VN](https://jlc.com.vn/linh-kien/accelerometers/mpu-6050-tdk-invensense/) | Đối chiếu bao IC theo đề án, chưa phải IMU cuối |
| [Dây silicone khóa bấm — Thương Gia Đỗ](https://thuonggiado.vn/day-deo-thay-the-mi-band-9) | Mẫu bên thứ ba để đo/so cơ cấu; trang nêu giao online 1–3 ngày; không tuyên bố vừa Lumo |

Vỏ, ốp, dây, chốt, gioăng, trang sức và PCB còn chi tiết riêng/chưa chốt BOM toàn máy. IP67, pin 1–3 năm, dưới 20 g, BLE và hiệu năng nhận biết ngã vẫn là mục tiêu chưa kiểm định. Chưa có thử điện/RF, nguồn, tiếp xúc da, tải khóa hoặc in/lắp thật. Khối lượng/cơ chế ngắt dây cổ cần kiểm riêng.

## 7. File và dựng lại

- [Blender](models/lumoband-v2.blend).
- Ảnh: [hai cách đeo](renders/01-dual-wear.png), [đổi ốp](renders/02-carrier-change.png), [sáu tầng cấu tạo](renders/03-core-exploded.png), [dây cổ](renders/04-necklace-full.png), [khóa dây](renders/05-wrist-closure.png), [thay pin](renders/06-battery-service.png).
- [Số đo 12 mesh chính](data/geometry.json), [kiểm mở lại và bố trí](data/audit.json), [tọa độ nhãn tầng](data/exploded-labels.json).

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b -t 8 --python-exit-code 1 --python assets/products/band/src/build_band.py
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b -t 8 --python-exit-code 1 --python assets/products/band/src/audit_band.py
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' -b -t 8 --python-exit-code 1 --python assets/products/band/src/render_band.py
python assets/products/band/src/compose_views.py
```

Nguồn kiến trúc: phần phần cứng/nguồn của đề án DOCX do chủ dự án gửi; ảnh Band v1 và ảnh tham chiếu trong phiên. [Nordic nRF52810](https://www.nordicsemi.com/-/media/Software-and-other-downloads/Product-Briefs/nRF52810-product-brief.pdf?hash=DC8839C801D56DB2F81E447CED8C10805A34977C&la=en) và [hướng dẫn Band 7](https://www.panmi.com.au/wp-content/uploads/2022/06/Xiaomi_Smart_Band_7_User_Manual.pdf) hỗ trợ nghiên cứu. Yêu cầu hiện tại ưu tiên hơn các mô tả/vật liệu cũ trong đề án hoặc nhật ký.
