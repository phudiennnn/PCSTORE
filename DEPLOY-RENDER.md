# Triển khai PCSTORE trên Render

Blueprint tạo một Docker Web Service phục vụ React, API ASP.NET Core và SignalR trên cùng URL. Dịch vụ kết nối với Render PostgreSQL ở Singapore. Render kiểm tra dịch vụ ở `/healthz`.

## Chuẩn bị

1. Đưa thư mục dự án lên một repository GitHub hoặc GitLab riêng tư. Đặt `render.yaml` và `Dockerfile` ở gốc repository. Cấu hình phát triển, dữ liệu PostgreSQL cục bộ, thư mục sao lưu và tệp mật khẩu không thuộc mã triển khai.
2. Trong Render Dashboard, chọn **New → Blueprint**, kết nối repository và chọn nhánh có `render.yaml`.
3. Điền các biến bí mật Render yêu cầu, rồi tạo Blueprint.

| Biến | Giá trị |
| --- | --- |
| `Bootstrap__AdminEmail` | Email do bạn quản lý để đăng nhập Admin lần đầu |
| `Bootstrap__AdminPassword` | Mật khẩu riêng, dài tối thiểu 14 ký tự và tối đa 72 byte |
| `Gemini__ApiKey` | Khóa Gemini của PCSTORE, nhập trong Render Dashboard |

`DATABASE_URL` lấy tự động từ Render PostgreSQL. Dữ liệu triển khai khởi tạo danh mục từ mã nguồn. Tài khoản, đơn hàng và giỏ hàng trong PostgreSQL cục bộ cần một đợt chuyển dữ liệu riêng nếu bạn muốn sử dụng chúng trên web.

### Tài khoản làm việc

Nếu cần tài khoản nội bộ ngay trên bản triển khai, thêm các cặp biến sau trong **Environment** của Web Service rồi triển khai lại.

- Quản lý và đối soát COD dùng `Bootstrap__ManagerEmail` và `Bootstrap__ManagerPassword`.
- Nhân viên vận hành dùng `Bootstrap__StaffEmail` và `Bootstrap__StaffPassword`.

Các tài khoản chỉ được khởi tạo khi email chưa tồn tại. Khi các tài khoản đã được tạo, quản lý mật khẩu trong ứng dụng và có thể gỡ các biến mật khẩu khởi tạo khỏi Render.

## Kiểm tra sau khi triển khai

1. Mở URL `onrender.com` của dịch vụ. `/healthz` trả `200` và danh mục hiển thị sản phẩm cùng hình ảnh.
2. Đăng nhập Admin bằng thông tin khởi tạo, kiểm tra khu vực **Làm việc**. Nếu đã tạo tài khoản Staff và Quản lý, kiểm tra thêm các quyền giao nhận và đối soát COD.
3. Kiểm tra giỏ hàng, đặt COD thử và chatbox Gemini trước khi mời người dùng.

## Giới hạn của cấu hình miễn phí

Blueprint mặc định dùng gói Free để chạy thử. PostgreSQL Free hết hạn sau 30 ngày. Hệ thống tệp của Web Service Free là tạm thời, gồm cả file sao lưu tạo trên máy chủ. Các khóa bảo vệ phiên đăng nhập được lưu trong PostgreSQL để dùng lại sau khi dịch vụ khởi động lại.

Web Service Free chặn SMTP qua cổng 25, 465 và 587. Nếu cần email đặt hàng, tạo tài khoản hoặc đặt lại mật khẩu, cấu hình nhà cung cấp SMTP và cổng được hỗ trợ bằng các biến `Email__SmtpHost`, `Email__SmtpPort`, `Email__SmtpUsername`, `Email__SmtpPassword` và `Email__FromAddress`.

[Blueprint YAML](https://render.com/docs/blueprint-spec) · [Render PostgreSQL](https://render.com/docs/postgresql-creating-connecting) · [Giới hạn gói Free](https://render.com/docs/free)
