# Lumo Hub — Đặc Tả Cơ Khí & In 3D (`lumohub-flagship-r6`)

**Trạm trợ lý tiếng Việt không màn hình cho người cao tuổi.** Cấu hình duy nhất: vỏ bọc vải Warm Chalk liền khối, hai cell `18650`, loa `4 Ω 3 W`, `ESP32-S3-WROOM-1-N16R8`, hai micro `INMP441`, nút điểm danh `Ø32 mm`, viền Halo `1.9 mm`, và dải LED gầm khuếch tán kín. Bản **`lumohub-flagship-r6`** hoàn tất đổi tên thống nhất (`lumohub.blend`, `build_hub.py`, `assets/products/hub/renders/`), xử lý toàn bộ `5` lỗi `P0` lắp ráp/động học (`r5 -> r6`), gia cố khung vách chữ Vương (`王`) + `4×` ngàm kẹp pin đàn hồi, và khóa chặt **11 cổng kiểm định tự động (`Gate 1..11`)** trong [model-audit.json](data/model-audit.json).

Tài liệu này là nguồn thông số chính. Bộ lắp hiện hành: [lumohub.blend](lumohub.blend). **Đây là nguyên mẫu cơ khí để in thử và đo lắp; chưa có kết quả in, đo lực hoặc test âm học/RF vật lý.** PCB chính và PCB Halo mới là bố trí cơ khí dự kiến, chưa có schematic/Gerber hoàn chỉnh.

## 1. Cấu trúc file & lệnh kiểm tra

```text
assets/models/
├── lumospec.md          Đặc tả cơ khí duy nhất của Lumo Hub
├── lumohub.blend        Bộ lắp Blender hoàn chỉnh (đóng gói ảnh vải + 8 script)
├── stl/                 12 file binary STL (P09 in ×2, gồm P12 Diffuser)
├── src/                 8 script dựng, kiểm định 11 cổng, va chạm & render
└── data/                Kết quả verification.json, model-audit.json, centered-audit.json, centered-render.json, intersections.json
```

Bộ ảnh render hiện hành nằm tại `assets/products/hub/renders/` ([README.md](../products/hub/README.md)): [01-exterior](../products/hub/renders/01-exterior.png), [02-rear-ports](../products/hub/renders/02-rear-ports.png), [03-internal](../products/hub/renders/03-internal.png), [04-exploded](../products/hub/renders/04-exploded.png), [05-rear-detail](../products/hub/renders/05-rear-detail.png), [06-top-button](../products/hub/renders/06-top-button.png), [07-led-yellow](../products/hub/renders/07-led-yellow.png), [08-led-red](../products/hub/renders/08-led-red.png), [09-led-colors](../products/hub/renders/09-led-colors.png). Để in thử, ưu tiên theo thứ tự **`P11 → P10 → P06 → P03 → P04/P05/P12 → P07/P08/P09 → P01`**.

Chỉ các file trong `stl/` là chi tiết in 3D. Vải, pin, loa, PCB, đèn LED, vít/trụ đồng và chân cao su trong mô hình là linh kiện/vật tư riêng. `P11` là mẫu thử dung sai ngoài, không thuộc bộ lắp hoàn chỉnh.

## 2. Đơn vị, tọa độ và mức xác nhận

Tất cả kích thước dùng **mm**. Gốc `(0,0,0)` tại tâm mặt chân cao su tiếp xúc bàn. `X` trái/phải, **−Y hướng người dùng**, **+Y là mặt cổng sau**, `+Z` lên trên.

| Nhãn dữ liệu | Cách hiểu |
|---|---|
| NSX / nhà bán | Thông số công bố cho đúng mã linh kiện; cần kiểm mẫu thật trước khi chốt hàng loạt |
| CAD | Kích thước bố trí, khe hở hoặc giả định cơ khí của LUMO |
| MESH | Bao hình học đo từ `.blend` và binary STL; không phải sai số máy in |
| ĐO MẪU | Bắt buộc đo linh kiện và coupon `P11` thực tế trước khi in hàng loạt |

Blender dùng mét nội bộ, xuất binary STL theo **mm**, tự đưa tâm XY về giữa và đáy thấp nhất về `Z0`.

## 3. Ngoại hình & Kích thước tổng thể

| Thành phần | Kích thước / vị trí (`mm`) | Ghi chú |
|---|---|---|
| Bao ngoại hình | **Ø102 × cao 85.28** đo mesh | Bao danh định Ø102×86; nút lõm giữa cắt phần cao nhất của vòm |
| Chân cao su | `Ø63.0 × dày 1.8` (`Z0 → 1.8`) | Vật tư riêng gắn dưới đáy đĩa `P04` (`R31.50`), hở `1.35 mm` trong `P12` nên tháo đèn gầm không cần bóc chân cao su |
| Đế & vòng khóa | Vỏ `P01` đặt bàn phẳng `Z4.00` (`671.56 mm²`, thành đáy `≥ 2.405 mm`); vòng `P05` xoay `18°` tại `R40.8..42.25` | Bỏ cusp đáy; `P05` trượt từ dưới lên trước `P12` rồi xoay `18°` khóa không xoắn dây |
| Vải | Bao `102 × 102 × 0.55`; phủ từ `Z2.8` → cổ đỉnh `Ø38.10` (`49.0×14.2 R4.0` sau lưng) | Khe gập cổ đỉnh `0.75 mm/bên` quanh `P07`; `0` giao cắt với phần cứng |
| Thân thẳng & vai vòm | Thân `R51` (`Z21..63`); vòm `Z(r)=86−2.5(r/31)²` | Đường sinh C1 liên tục `outer_r(z)` dùng chung cho Vải, `P01`, `P10` |
| Vòng tán sáng gầm `P12` | Máng chữ L/U ngược (`ID 65.7 / OD 81.0`, đáy `Z3.20..4.30` dày `1.10 mm`) + `4` vấu gài `45°` | Che kín **100%** dưới cả `16× LED_5050` (`0` tia lọt thẳng), lùi mép **`3.20 mm`**, gài thẳng `-Z` vào `P04` (`1.30%`) |

Màu vải và vỏ `#DFDCD5`, nút `#E4DFD3`; Halo và LED đáy đồng màu **xanh `#287AD2`** (mặc định), **vàng `#E7A32D`**, **đỏ `#DB5147`**.

![Ngoại thất](../products/hub/renders/01-exterior.png)

## 4. Kiến trúc lắp ráp tuần tự & Sửa triệt để các lỗi cơ khí (`r6`)

| Cụm lắp | Vùng Z chính | Thiết kế & cải tiến khóa chặt ở `r6` |
|---|---|---|
| Vỏ ngoài liền khối | `4.00 → 84.17` | `P01_Outer_Acoustic_Shell`: đáy `Z4.00` không cusp, vát cổ `Ø38.10`, 3 gân vát `45°`, vát miệng mic mở rộng né vai `P09` (`0` va chạm vòm), bayonet dốc + gờ `detent` |
| Cụm UI đỉnh & nút | `75.00 → 85.28` | `P06` hạ đỉnh ống về **`Z80.50`** (`>= 0.40 mm` hành trình bấm thật, cứng dừng `Z = -0.6..-1.0 mm`); hốc vuông `12.6×12.6` cắt thông hết đỉnh ống cho switch; `4` trụ đỡ `P07` dời ra **`R >= 19.05`** ngoài `Top_LED_PCB` (`OD 37.20`) nên Halo PCB thả thẳng `+Z` không vướng; nút `P08` (`vành Ø33.8`) giữ dưới `P07` (`ID 32.8 / vai Ø40.6`) |
| Cụm Micro TPU | `73.40 → 81.98` | `P06` thêm sàn đỡ **`Z75.00..76.00`** (`ID 17.90`) đỡ vai **`OD 19.30`** của `P09`; bên trong `P09` có vành giữ vát `45°` **`ID 12.60`** đỡ `INMP441` (`Ø14.0`) không rơi; cổ `Ø6.35` lồng phớt trong hốc `P01 Ø6.40` |
| Điều khiển & chịu lực | `57.50 → 75.00` | `Main PCB` bắt `4× M3×8` xuống `P02`; **`2× trụ đồng lục giác M3×8+6`** tại `(±20.5, −13.0)` (`tip_depth = 6.40 mm` nhận chân đực `6.0 mm`, `2× M3×6` phía trên ăn `4.0 mm` vào ren cái `4.5 mm`); tụ `470 µF` đặt tại `(16.8, −23.2)` cách thoáng `>= 2.49 mm`; lỗ dây loa `Ø7.0` tại `(18.5, 13.0)` + rãnh dây nguồn `(25.5, 26.5)` |
| Buồng âm & Phễu loa | `33.80 → 65.40` | Trần trong `P02` nâng lên `Z61.50` (`hở 0.80 mm` trên nam châm loa `LK9467`); `3× M3×8` xuống `P03` (`R36.90`, phễu `Ø64` phẳng `Z33.80`); lỗ grommet dây loa `Ø6.20` ở `(18.5, 13.0)` |
| Đế & kết cấu | Khoang pin `18650` | `P04` gia cố bằng **3 vách chữ Vương (`王`) liên tục**: `2×` vách ngoài `40 × 2.40 mm` (`\|Y\| = 19.75..22.15`) + `1×` sống giữa `44 × 2.10 mm` (`313.75 mm²` đo tại `Z30.0`, thay thế 4 chốt cũ `35.2 mm²`); **`2×` chốt định vị côn** `(±14.0, 0.0)` cắm vào ổ mù `P03` (nóc `P03 >= 2.13 mm`); **`4×` ngàm gài hở nóc** tại `X = ±25.5` (khe lọt `17.75 mm < Ø18.40`, biến dạng `1.55%`) giữ pin chắc mà vẫn thay pin `18650` bằng tay không cần tháo vách kín |
| Đế nguồn & LED gầm mở đáy | `1.80 → 35.50` | `P04` lõi trụ phẳng **`R31.65`** (`3046.5 mm²` trên bàn) có **`8` thanh ngàm tiếp tuyến nằm sát bàn in**: `4×` góc `45°` khóa `Bottom_LED_PCB` (`1.08%`) và `4×` góc `0/90/180/270°` khóa `P12` (`1.30%`); ống luồn dây `Ø4.4` tại `(-16.2, -30.5)` lên khay `MH-CD42`; khung chữ Vương đỡ mặt dưới `P03` tại `Z33.75` (`0.05 mm` rơ dọc, `0` rơ ngang nhờ 2 chốt côn); `P05` rãnh rộng xoay `18°` |
| Cassette cổng sau | `16.40 → 30.00` | `P10` bezel `48.6×13.6 R3.6`, `USB-C` lùi `0.41 mm` (lẫy `1.24%`), `Mute SS12D00G3` mở nóc `+Z` nhô `+0.59 mm` (lẫy `1.23%`) |

![Tách lớp](../products/hub/renders/04-exploded.png)

## 5. Danh mục 12 file STL in 3D (`lumohub-flagship-r6`)

| Mã | File STL | SL | Bao `X × Y × Z` (`mm`) | Thành min (`mm`) | Thể tích (`mm³`) | Vật liệu thử |
|---|---|---:|---|---:|---:|---|
| `P01` | [P01_Outer_Acoustic_Shell](stl/P01_Outer_Acoustic_Shell.stl) | 1 | `100.30 × 100.30 × 80.17` | `0.663` | `58,062.80` | PETG/ASA |
| `P02` | [P02_Acoustic_Chamber_Cup](stl/P02_Acoustic_Chamber_Cup.stl) | 1 | `71.51 × 74.70 × 21.90` | `0.800` | `14,644.38` | PETG/ASA |
| `P03` | [P03_Integrated_Baffle_Waveguide](stl/P03_Integrated_Baffle_Waveguide.stl) | 1 | `77.84 × 81.21 × 9.30` | `1.300` | `16,464.64` | PETG/ASA |
| `P04` | [P04_Slide_In_Power_Base](stl/P04_Slide_In_Power_Base.stl) | 1 | `83.60 × 78.90 × 33.70` | `0.604` | `57,591.21` | PETG/ASA |
| `P05` | [P05_Bayonet_Lock_Collar](stl/P05_Bayonet_Lock_Collar.stl) | 1 | `84.50 × 84.50 × 10.50` | `1.400` | `4,611.28` | PETG/ASA |
| `P06` | [P06_Upper_UI_Crown](stl/P06_Upper_UI_Crown.stl) | 1 | `68.20 × 42.64 × 6.25` | `0.750` | `3,323.32` | PETG/ASA |
| `P07` | [P07_Halo_Light_Guide](stl/P07_Halo_Light_Guide.stl) | 1 | `40.60 × 40.60 × 3.98` | `1.200` | `972.12` | PETG xuyên sáng |
| `P08` | [P08_CheckIn_Button](stl/P08_CheckIn_Button.stl) | 1 | `33.80 × 33.80 × 6.55` | `0.900` | `2,551.95` | PETG/ASA |
| `P09` | [P09_TPU_Mic_Boot](stl/P09_TPU_Mic_Boot.stl) | **2** | `19.30 × 19.30 × 8.58` | `0.570` | `684.68` | TPU 95A |
| `P10` | [P10_Rear_IO_Cassette](stl/P10_Rear_IO_Cassette.stl) | 1 | `48.60 × 26.05 × 13.60` | `0.745` | `4,717.62` | PETG/ASA |
| `P11` | [P11_Fit_And_Snap_Coupon](stl/P11_Fit_And_Snap_Coupon.stl) | 1 | `82.25 × 26.00 × 7.00` | `0.700` | `12,755.78` | PETG/ASA |
| `P12` | [P12_LED_Underglow_Diffuser](stl/P12_LED_Underglow_Diffuser.stl) | 1 | `81.00 × 81.00 × 3.70` | `0.987` | `2,708.59` | PETG xuyên sáng |

## 6. Bộ vít (`7× M3×8 + 2× M3×6`), `9× Insert M3×3 OD5` & `2× Trụ đồng M3×8+6`

| Mối ghép | Phần cứng | Tâm XY | Mặt tựa `Z` | Receiver |
|---|---|---|---:|---|
| `P02` → `P03` | `3× M3×8 DIN 912` | `(0, 36.90)`, `(±31.956, −18.450)` | `46.0` | `3× Insert M3×3 OD5` trên tai `P03` (`Z38.9..43.1`) |
| `Main PCB` → `P02` | `4× M3×8 DIN 912` | `(±30, ±17)` | `67.0` | `4× Insert M3×3 OD5` trên `P02` (`Z61.2..65.4`) |
| `P06` → `Standoff` → `Main PCB` → `P02` | `2× M3×6 DIN 912` + `2× Trụ M3×8+6` | `(±20.5, −13.0)` | `77.0` (hốc) | Chân đực `6.0 mm` xuyên `Ø3.40` PCB vào insert `P02` (`tip_depth 6.40 mm`); vít `M3×6` ăn `4.0 mm` vào ren cái `4.5 mm` |

*Lưu ý khoang pin `18650`:* Rộng `66.80 mm` (`68.20 mm` tính cả hốc tiếp điểm), phù hợp cell `18650` (`65 mm`); khuyến nghị dùng giắc `JST` nối nhanh để tháo rời hoàn toàn cụm `P04` khỏi dây nguồn khi cần bấm thay `2× 18650` qua `4` ngàm hở nóc `1.55%` (hoặc tháo lò xo/lá kẽm theo cấu hình cell). Cần kiểm mẫu thực tế nếu dùng khay lò xo rời.

## 7. Trình tự lắp ráp tuần tự 4 bước (Zero Ship-in-a-Bottle Traps)

1. **Lắp Lõi trên bàn:** Bắt loa vào `P02 + P03` (`3× M3×8`), luồn dây loa qua grommet `Ø6.2` `(18.5, 13.0)` → bắt `Main PCB` (`4× M3×8` + vặn `2× trụ đồng M3×8+6`) → bắt `P06` (`2× M3×6`), gài `Top_LED_PCB` từ `+Z` (trụ `P07 R >= 19.05` không chắn mép), hàn `Tactile Switch` vào hốc vuông thông suốt, đặt `2× INMP441` vào vành giữ `P09` rồi thả `2× P09` vào sàn đỡ `P06` (`Z76.00`), đặt `P07` và `P08`.
2. **Đưa Lõi lên Vỏ `P01`:** Trượt thẳng `+Z` từ miệng đáy `Ø85.3` dọc `3` gân dẫn hướng `45°`; cổ `Ø6.35` của `P09` lồng khít trong hốc `P01`, vành giữ `P07` kẹt sau miệng `Ø38.1`.
3. **Cài Panel sau `P10`:** Thả `USB-C` + `Mute` từ `+Z` rồi bấm `P10` thẳng `-Y` vào cửa sau `47.0×13.1 R3.2`.
4. **Đóng Đế Nguồn `P04` theo thứ tự mở đáy:** Xỏ vòng `P05` lên `P04` → bấm **`Bottom_LED_Custom_PCB`** thẳng từ `-Z` vào `4` ngàm góc `45°` và luồn dây LED lên qua ống `(-16.2, -30.5)` → bấm **`P12_LED_Underglow_Diffuser`** từ `-Z` vào `4` ngàm `0/90/180/270°` che kín dưới `16` bóng LED → gắn `MH-CD42` & `2× 18650`, dán chân cao su `Ø63`, đẩy thẳng cụm lên `P01` (`0°`) rồi xoay `P05` `18°` qua nấc `detent`.

## 8. Kết quả kiểm định tự động (`Gate 1..11`)

Chạy xác thực bằng `python assets/models/src/pipeline.py rebuild` / `check` / `render`:
- **`12` STL (`13` thực thể):** `nonM = 0`, `islands = 1`, thành mỏng nhất mọi tam giác `0.570–1.400 mm >= 0.500 mm` (**`Gate 6`**).
- **`38` bề mặt lỗ `OPEN`:** gồm cả `Cup_anvil_tip` (`Z59.8`), `MainPCB_grommet_wire` `(18.5, 13.0)` và `2× Baffle_dowel_socket` `(±14.0, 0.0)` trên `P03`.
- **Exact Boolean (`inspect_assembly.py`):** `352` cặp bbox / `12` cặp `EXACT` → **`0` va chạm `> 0.05 mm³`**.
- **Động học & 11 cổng DFM (`Gate 1..11`):** hành trình nút `>= 0.40 mm` trước cữ chặn `P06` (**`Gate 7`**); `Tactile Switch` & `Top_LED_PCB` drop-in `0` vướng; `P09` tựa trên `P06` & `INMP441` tựa trong `P09` + `0` chạm vòm `P01` (**`Gate 8`**); lắp rời `-Z` cho `Bottom_LED_PCB` & `P12`, `0` tia sáng hở dưới `16× LED_5050`, **`0` va chạm trên cả `4` bó dây** (**`Gate 9`**); tụ `470 µF` cách `P06` `2.492 mm` / `P01` `1.56 mm` / trụ đồng `3.94 mm` (**`Gate 10`**); khung vách chữ Vương `313.75 mm²` tại `Z30.0`, nóc ổ chốt `P03` dày `>= 2.131 mm`, và `4×` ngàm giữ pin hở nóc biến dạng `1.55%` (**`Gate 11`**).
