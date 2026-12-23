# NOPITA COFFEE – DANH SÁCH TÀI KHOẢN KHỞI TẠO (SEED ACCOUNTS)

> **LƯU Ý BẢO MẬT**: Tài liệu nội bộ dành cho kiểm thử và vận hành hệ thống. Thông tin tài khoản được lưu trữ an toàn trong CSDL dưới dạng mật khẩu băm (SHA-256 + Salt) qua Web Crypto API và **tuyệt đối không hiển thị trên giao diện đăng nhập**.

---

## 1. Danh sách tài khoản hệ thống

| Tên đăng nhập | Mật khẩu khởi tạo | Họ và tên | Vai trò | Chi nhánh | Quyền hạn & Chú thích |
|---|---|---|---|---|---|
| `quantri` | `Admin@123` | Nguyễn Hoàng Long | **Quản trị viên** | **Toàn chuỗi (Cầu Giấy & Hoàn Kiếm)** | Toàn quyền cấu hình hệ thống, quản lý chi nhánh, quản trị danh mục, nhân viên toàn chuỗi |
| `cuahangtruong` | `Cht@123` | Vũ Thùy Linh | **Cửa hàng trưởng** | **Chi nhánh Cầu Giấy (CN-CG)** | Quản lý chi nhánh Cầu Giấy, duyệt hủy đơn/hoàn tiền, duyệt nhập kho, phân quyền nhân viên chi nhánh, xem báo cáo doanh thu & lãi gộp |
| `thungan` | `Tn@12345` | Lê Thị Mai | **Thu ngân** | **Chi nhánh Cầu Giấy (CN-CG)** | Mở ca quầy thu ngân, tạo đơn POS, thanh toán tiền mặt/thẻ/QR, tích điểm hội viên, đóng ca Z-report |
| `phucvu` | `Pv@12345` | Phạm Quốc Dũng | **Phục vụ** | **Chi nhánh Cầu Giấy (CN-CG)** | Xem sơ đồ bàn thời gian thực (Trống/Có khách/Chờ TT), mở/chuyển/gộp bàn, gọi món tại bàn, nhận thông báo món sẵn sàng & trả món |
| `phache` | `Pc@12345` | Trần Văn Bình | **Pha chế** | **Chi nhánh Cầu Giấy (CN-CG)** | Màn hình KDS, bấm "Bắt đầu pha", bấm "Xong" để tự động trừ kho FEFO theo công thức, xem định lượng |
| `nhanvienkho` | `Kho@1234` | Nguyễn Thành Nam | **Nhân viên kho** | **Chi nhánh Cầu Giấy (CN-CG)** | Quản lý tồn kho thực tế & khả dụng, nhập kho theo lô HSD & nhà cung cấp, xuất hủy hao hụt, kiểm kê định kỳ |
| `nhanvienmoi` | `Tam@1234` | Đặng Thu Hà | **Nhân viên mới (Thu ngân)** | **Chi nhánh Cầu Giấy (CN-CG)** | **Bắt buộc đổi mật khẩu ở lần đăng nhập đầu tiên** trước khi truy cập hệ thống |

---

## 2. Danh sách Chi nhánh
1. **Chi nhánh Cầu Giấy (CN-CG)**: 36 Dịch Vọng Hậu, Cầu Giấy, Hà Nội – Hotline: 024.3755.8899
2. **Chi nhánh Hoàn Kiếm (CN-HK)**: 12 Hàng Buồm, Hoàn Kiếm, Hà Nội – Hotline: 024.3822.6688

---

## 3. Quy tắc Bảo mật & Xác thực
1. **Băm mật khẩu**: Toàn bộ mật khẩu được băm qua chuẩn `SHA-256(salt + password)` bằng Web Crypto API nguyên bản.
2. **Khóa tài khoản**: Nếu nhập sai mật khẩu quá 5 lần liên tiếp, tài khoản tự động bị khóa (`isLocked: true`). Cần liên hệ Cửa hàng trưởng hoặc Quản trị viên để mở khóa.
3. **Đổi mật khẩu lần đầu**: Tài khoản có cờ `mustChangePassword: true` (như `nhanvienmoi`) sẽ bị chuyển hướng đến màn hình đổi mật khẩu trước khi vào ca.
4. **Phân quyền chi nhánh**:
   - Cửa hàng trưởng chi nhánh Cầu Giấy chỉ truy cập dữ liệu của Cầu Giấy.
   - Quản trị viên có bộ lọc xem toàn chuỗi hoặc chọn từng chi nhánh.
5. **Gọi món khách QR**:
   - Khách hàng gọi món qua link QR thật được in từ mục **Quản lý Bàn & QR** (ví dụ: `/#/qr/CN-CG/BAN-05-8942`).
   - Mã bàn không hợp lệ sẽ bị từ chối truy cập.
   - Trang theo dõi đơn `/#/theo-doi/:orderId` cập nhật trạng thái đơn thời gian thực.
