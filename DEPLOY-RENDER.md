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

## Trước khi triển khai

1. Build và lint frontend trong `PCStore.Web`: `npm ci`, `npm run lint`, `npm run build`. Dùng Node 22 theo Dockerfile. Chạy `dotnet build PCSTORE.slnx` với .NET 10.
2. Chạy `pwsh -File .\tests\Invoke-IsolatedApiTests.ps1` trên Windows có PowerShell 7, Node, .NET 10 và công cụ PostgreSQL. Bộ test khởi tạo PostgreSQL và hai API trên localhost, dùng tài khoản và đơn mẫu, không gửi mail hoặc gọi Render; cache NuGet phải sẵn có. Nếu khác thư mục cài mặc định, truyền `-PgBin` và `-NuGetCache`.
3. Chạy thử trên dịch vụ staging với cơ sở dữ liệu, biến bí mật và email thử riêng. Kiểm tra luồng đăng ký, giỏ hàng, đơn COD, xác nhận và hủy, quản lý kho, đối soát, báo cáo và Gemini. Không dùng tài khoản khách thật hay tạo đơn thử trên production.
4. Sao lưu cơ sở dữ liệu bằng phương án phù hợp, giữ bản sao ngoài Web Service và xác minh có thể phục hồi sang một cơ sở dữ liệu thử riêng. Kiểm tra phiên bản `pg_dump` tương thích với PostgreSQL nếu nâng phiên bản dữ liệu. Chỉ sau đó mới triển khai.

## Kiểm tra sau khi triển khai

- Xác nhận đúng bản triển khai trong Render Dashboard. `/healthz` trả `200` khi mở được kết nối cơ sở dữ liệu; nếu không, trả `503`. Kiểm tra thêm danh mục, thông tin sản phẩm và ảnh bằng thao tác đọc. Probe không đánh giá dịch vụ email hoặc Gemini.
- Nếu bản mới không sẵn sàng, kiểm tra log khởi động và cấu hình `DATABASE_URL`. Các bản ứng dụng có khóa khởi động này sẽ lần lượt cập nhật schema và dữ liệu mẫu. Khóa không thay thế thử nghiệm với dữ liệu cũ, không bảo đảm schema tương thích khi quay lại phiên bản trước và không điều phối bản cũ chưa có khóa.
- Nếu cần quay lại phiên bản trước, kiểm tra tương thích database trước khi rollback mã. Không dùng chức năng phục hồi bản sao trên production như một bước kiểm tra thường lệ.

## Gói Free chỉ dùng để chạy thử

Không dùng Blueprint Free mặc định cho dữ liệu hoặc đơn hàng thật. Render PostgreSQL Free hết hạn sau 30 ngày; lưu trữ của Web Service có thể mất khi dịch vụ khởi động lại, gồm cả file sao lưu lưu trong máy chủ. Các khóa bảo vệ phiên đăng nhập lưu trong PostgreSQL, không phụ thuộc vào file tạm của Web Service.

Trước khi đón người dùng thật, chọn gói cơ sở dữ liệu và dịch vụ phù hợp, chuẩn bị phục hồi ngoài Web Service, kiểm tra kênh gửi email thực tế và thiết lập cảnh báo theo dõi lỗi. Web Service Free chặn SMTP qua cổng 25, 465 và 587. Chỉ dùng máy chủ và cổng được hỗ trợ, cấu hình bí mật bằng `Email__SmtpHost`, `Email__SmtpPort`, `Email__SmtpUsername`, `Email__SmtpPassword` và `Email__FromAddress` trong Render Dashboard. Đơn COD có thể được ghi nhận khi chưa gửi được email; xác minh riêng việc gửi mail và luồng đặt lại mật khẩu trong staging.
[Blueprint YAML](https://render.com/docs/blueprint-spec) · [Render PostgreSQL](https://render.com/docs/postgresql-creating-connecting) · [Giới hạn gói Free](https://render.com/docs/free)
