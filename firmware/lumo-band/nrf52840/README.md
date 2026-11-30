# LUMO Band v2 (nRF52840 target)

Cùng hợp đồng BLE với bản ESP32-C3: Service `12345678-1234-5678-1234-56789abcdef0`, Characteristic `...def1` (READ | NOTIFY), gói `0x02` (12 B) và `0x03` (20 B) dùng chung `../src/lumo_band_proto.c`, nên Hub (`g_ai_slots[2]`) nhận diện thống nhất. Tên quảng bá `LUMO Band v2`, Just-Works SC bonding, không nút bấm.

Trạng thái: **chưa biên dịch, chưa chạy trên board**. Cần NCS/Zephyr toolchain, xác nhận chân I2C/SAADC thực tế (xem `app.overlay`, đang là giá trị tạm), rồi đo thực tế. Pin CR2450 1-3 năm, IP67, < 20 g, độ chính xác té ngã > 90% đều là **mục tiêu thiết kế**, chưa được kiểm chứng.

Build (khi có NCS): `west build -b <board> firmware/lumo-band/nrf52840`.
