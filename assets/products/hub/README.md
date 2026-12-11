# Lumo Hub — Bộ Ảnh & Tài Sản 3D Chính Thức (`lumohub-flagship-r6`)

Cấu hình thống nhất cho **Lumo Hub**: trụ bọc vải Warm Chalk không màn hình, nút điểm danh `Ø32 mm` ở chính giữa, viền Halo rộng `1.9 mm` với `14×` LED `2020`, và cụm `16×` LED gầm đồng màu (`P12` khuếch tán toàn phần từ dưới, không hở chip LED); cổng sau `USB-C` + công tắc gạt `Mute` bắt bằng ngàm không lộ vít; khóa đáy Bayonet xoay `18°` bằng vòng `P05` giữ nguyên dây nguồn/loa không xoắn.

Ba màu đèn minh họa đồng bộ trên nút và gầm: **xanh lam `#287AD2`** mặc định (frame `1`), **vàng `#E7A32D`** (frame `41`), **đỏ `#DB5147`** (frame `81`) — chỉ phục vụ kiểm chứng thị giác CAD/render, chưa gán ý nghĩa trạng thái firmware.

## Danh sách 9 ảnh render hiện hành (`renders/`)
- [01-exterior.png](renders/01-exterior.png) — Ngoại thất tổng thể
- [02-rear-ports.png](renders/02-rear-ports.png) — Cận mặt sau với panel cổng `P10`
- [03-internal.png](renders/03-internal.png) — Kết cấu lõi bên trong (`M3×8+6` trụ đồng, `Main PCB`, `P02`, `P03`, `P04`)
- [04-exploded.png](renders/04-exploded.png) — Sơ đồ tách lớp toàn bộ cụm lắp ráp
- [05-rear-detail.png](renders/05-rear-detail.png) — Cận cảnh cổng `USB-C` & công tắc `Mute` trên `P10`
- [06-top-button.png](renders/06-top-button.png) — Cụm nút nhấn giữa `Ø32`, vòng Halo & `2` lỗ micro đỉnh
- [07-led-yellow.png](renders/07-led-yellow.png) — Nghiên cứu màu đèn vàng (`#E7A32D`)
- [08-led-red.png](renders/08-led-red.png) — Nghiên cứu màu đèn đỏ (`#DB5147`)
- [09-led-colors.png](renders/09-led-colors.png) — Bảng so sánh 3 màu đèn đồng bộ

## Tài sản CAD & quy trình tái tạo
- Bộ lắp Blender duy nhất: [lumohub.blend](../../models/lumohub.blend)
- Đặc tả kỹ thuật chi tiết: [lumospec.md](../../models/lumospec.md)
- Script dựng & kiểm định: `assets/models/src/build_hub.py`, `render_centered_hub.py`, `compose_led_colors.py`, chạy qua `python assets/models/src/pipeline.py {check|render|rebuild}` (chỉ xuất cục bộ vào `renders/`, không tự ghi đè ảnh trên website).

*Lưu ý:* Đây là nguyên mẫu CAD và ảnh Cycles render, chưa kiểm chứng trên mẫu in 3D vật lý hay đo âm học/RF thực tế.
