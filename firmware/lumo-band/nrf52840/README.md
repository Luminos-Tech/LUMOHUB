# LUMO Band v2 (nRF52840 target)

Cùng hợp đồng BLE với bản ESP32-C3: Service `12345678-1234-5678-1234-56789abcdef0`, Characteristic `...def1` (READ | NOTIFY), gói `0x02` (12 B) và `0x03` (20 B) dùng chung `../src/lumo_band_proto.c`, nên Hub (`g_ai_slots[2]`) nhận diện thống nhất. Tên quảng bá `LUMO Band v2`, Just-Works SC bonding, không nút bấm.

Đã biên dịch bằng Zephyr 3.7.0 với cấu hình `xiao_ble`. Kiểm thử trên bo thật và xác nhận chân I2C/SAADC của PCB sản xuất vẫn cần thực hiện. Pin CR2450 1–3 năm, IP67, dưới 20 g và độ chính xác phát hiện té ngã là mục tiêu thiết kế.

Lệnh kiểm tra bản tham chiếu `west build -b xiao_ble firmware/lumo-band/nrf52840`.
