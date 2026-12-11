# Kho Tài Sản 3D & Render Sản Phẩm — LUMO Hub

Toàn bộ bộ ảnh legacy `v1/` (`legacy-dark-cylinder`), ảnh cũ `renders/web/`, và các script lưu trữ `models/src/archive/` đã được dọn bỏ để chỉ giữ lại phiên bản **LUMO Hub** duy nhất hiện hành.

| Sản phẩm | Thư mục / Model chính | Nội dung hiện có | Ảnh render |
| :--- | :--- | :--- | ---: |
| **LUMO Hub** | [hub/README.md](hub/README.md) · [lumohub.blend](../models/lumohub.blend) · [lumospec.md](../models/lumospec.md) | Mô hình CAD hoàn chỉnh (`r6`), `12` STL in 3D (`P01..P12`), kết quả kiểm định 11 cổng DFM & động học | `9` PNG |
| **LUMO Band (nguyên mẫu tham khảo)** | [v2/band/README.md](v2/band/README.md) · [lumoband-v2.blend](v2/band/models/lumoband-v2.blend) · [bandspec.md](v2/band/bandspec.md) | Bộ nghiên cứu nguyên mẫu đeo tay/đeo cổ Band v2 (`studies/`, chờ đánh giá thiết kế) | `6` + `21` study PNG |

```text
assets/
├── models/
│   ├── lumohub.blend       Bộ lắp 3D LUMO Hub duy nhất (không còn hậu tố v2)
│   ├── lumospec.md         Đặc tả cơ khí & thứ tự lắp ráp r6
│   ├── stl/                12 file binary STL (P01..P12, P09 in ×2)
│   ├── src/                8 script dựng, kiểm định & render sạch
│   └── data/               Báo cáo verification.json, model-audit.json, centered-audit.json
└── products/
    ├── README.md           Tài liệu tổng hợp này
    ├── catalog.json        Bảng kê SHA-256 & kích thước tài sản
    ├── hub/renders/        9 ảnh render hiện hành của LUMO Hub (01..09*.png)
    └── v2/band/            Tài sản nghiên cứu LUMO Band (tách riêng)
```

*Lưu ý:* Thư mục ảnh sản phẩm đang phục vụ trên web (`apps/family-web/public/images/products/`) và mobile (`apps/family-mobile/assets/images/`) được quản lý độc lập cùng mã nguồn ứng dụng, không tự đồng bộ từ `assets/products/`.
