# PCSTORE: kiểm tra trước khi mở cho khách thật

Bản sửa nằm trong checkout cục bộ trên nhánh `render-deploy`; chưa push hay triển khai lên Render. Kết quả kiểm tra với dữ liệu mẫu không xác nhận bản đang chạy đã nhận các thay đổi.

- `PCStore.Web`: giao diện React, giỏ hàng, ráp PC và khu vực vận hành.
- `PCStore.API`: API .NET 10, SignalR, xác thực và xử lý đơn.
- `PCStore.Core` và `PCStore.Infrastructure`: nghiệp vụ, dữ liệu và migration PostgreSQL.
- `tests` và `PCStore.Web/scripts`: hồi quy cục bộ. Xem [thiết lập triển khai](../DEPLOY-RENDER.md).

## Chưa mở cho khách thật nếu chưa xử lý

1. **Hạ tầng và phục hồi dữ liệu.** `render.yaml` chọn gói Free cho cả web lẫn database. Đây chỉ là bản demo, không dùng PostgreSQL Free để giữ đơn thật. Chọn hạ tầng có sao lưu đáng tin cậy; diễn tập phục hồi bản sao trong database riêng và ghi thời gian phục hồi, mức mất dữ liệu chấp nhận được và người phụ trách. Không lấy thư mục sao lưu trên ổ tạm của web làm bản sao duy nhất. [Giới hạn gói Free](https://render.com/docs/free) · [Khôi phục PostgreSQL](https://render.com/docs/postgresql-backups).
2. **Phiên và khôi phục tài khoản.** Kiểm tra đăng nhập lại sau khi đổi phiên bản, thử thu hồi phiên sau khi khởi động lại máy chủ và kiểm tra quyền trên staging. Trình duyệt vẫn lưu token trong localStorage. Cần rà soát nguy cơ XSS, chính sách tải script và cách lưu phiên trước khi mở rộng truy cập.
3. **Giới hạn lưu lượng và quyền riêng tư.** Kiểm tra địa chỉ IP thực tế mà API nhìn thấy sau proxy. Cấu hình giới hạn chung tại cổng vào để tránh chia sẻ một hạn mức cho mọi khách hoặc nhân hạn mức theo số máy chủ. Không lấy IP từ tiêu đề chuyển tiếp chưa xác minh. Web dùng POST để tra đơn. GET vẫn phục vụ khách cũ nên cần loại chuỗi truy vấn khỏi log và analytics. Hub SignalR vẫn công khai, chỉ nên phát tín hiệu làm mới chung.
4. **Thông báo và vận hành.** Xác minh gửi email, nhận lỗi và thử lại với tài khoản thử của nhóm, không giả định cấu hình SMTP chạy sau khi lên Render. Kiểm tra cảnh báo lỗi API, bùng lượng 429/5xx, quota AI và lỗi gửi email. Chuẩn bị phương án rollback khi bản mới có migration; tránh rollback DB bằng cách ghi đè dữ liệu khách.

## Thay đổi khi phát hành

- API tự thêm cột `Users.SessionVersion` và bảng `RevokedSessions` khi khởi động. Thử trên bản sao dữ liệu có sẵn, đo thời gian khóa và xem xét quyền DDL. Triển khai đồng bộ API và web, tránh chạy lẫn hai phiên bản xác thực. Token v1 hết hiệu lực, người dùng cần đăng nhập lại. Đăng xuất thu hồi một phiên. Đổi mật khẩu cấp phiên mới, đặt lại mật khẩu và đổi vai trò hoặc trạng thái làm mất hiệu lực các phiên trước đó. Không quay về mã v1 khi token cũ còn khả năng được chấp nhận.
- Mật khẩu mới cần ít nhất 8 ký tự và tối đa 72 byte UTF-8. Không áp đặt độ dài tối thiểu mới lên đăng nhập của tài khoản cũ.
- Thư đặt lại cần SMTP hỗ trợ STARTTLS. Đặt `Email__SmtpHost`, `Email__SmtpPort`, `Email__FromAddress`, nếu cần thì thêm cả `Email__SmtpUsername` và `Email__SmtpPassword`. Giữ `Email__SmtpEnableSsl=true`. Khi thiếu cấu hình, API trả 503. Phản hồi 200 chỉ xác nhận tiếp nhận yêu cầu. Mã có hạn 15 phút, mỗi tài khoản được cấp lại sau một phút. Hàng đợi trong bộ nhớ có thể mất khi khởi động lại và chưa tự thử lại khi SMTP lỗi. Theo dõi log `Password reset delivery failed` và xác nhận nhận thư trên staging.
- Mặc định web và API dùng cùng origin. Nếu tách máy chủ, đặt `Cors__AllowedOrigins__0` bằng origin HTTPS chính xác của web, không có dấu gạch chéo cuối. Development cho phép localhost và 127.0.0.1 cổng 3000.
- `RequestLimits.cs` giới hạn mỗi IP, mỗi tiến trình, mỗi đường dẫn trong một phút. Đăng nhập 15 lần, đăng ký 30, yêu cầu và xác nhận mã 10 mỗi loại, tư vấn và ráp PC bằng AI 10 mỗi loại, tra cứu và tạo đơn 30 mỗi loại. Khi quá hạn mức, API trả 429 và Retry-After. Đo lại khi kiểm thử tải.
- Khu vực hỗ trợ chỉ có dữ liệu mẫu trong Development. Production trả danh sách trống cho tới khi có nguồn yêu cầu hỗ trợ thật.

## Kiểm tra cục bộ

Build Release .NET 10 và lint web đạt. Hai tiến trình API trên PostgreSQL tạm vượt qua 88 kiểm tra, gồm cạnh tranh tồn kho, voucher, thu hồi phiên, đặt lại mật khẩu, giới hạn tần suất và mất kết nối. SMTP giả lập từ chối trước khi nhận nội dung, bài kiểm tra dùng mã riêng trong cơ sở dữ liệu tạm để kiểm tra dùng một lần. Có thêm 62 kiểm tra quy trình đơn hàng, 3 kiểm tra quyền riêng tư dựa trên mã nguồn, 30 kiểm tra web và hai kịch bản giao diện nhân viên và quản trị với dịch vụ giả lập.

Chạy từ thư mục dự án với PowerShell 7 sau khi cài các phụ thuộc.

```powershell
dotnet build PCSTORE.slnx -c Release
dotnet run --project tests/OrderWorkflowTests.csproj
node --test tests/public-order-privacy.test.mjs
pwsh -File tests/Invoke-IsolatedApiTests.ps1
dotnet list PCSTORE.slnx package --vulnerable --include-transitive
Set-Location PCStore.Web
npm ci
npm run lint
npm test
npm run build
npm audit
```

Mã JavaScript tải ban đầu giảm từ 739 KB xuống 485 KB sau khi tách trang quản trị và nhân viên. Thư viện xuất PDF khoảng 934 KB vẫn gây cảnh báo khi build và chỉ tải khi xuất tài liệu.

## Kiểm tra giao diện và phục hồi

- Đã xem trang chủ ở độ rộng 1440 px và các bố cục hẹp từ 320 đến 390 px bằng trình duyệt tích hợp. Đã thử tìm kiếm, lọc GPU, so sánh CPU, chọn linh kiện, hủy xóa cấu hình, chỉnh số lượng, xác thực số điện thoại, tạo đơn COD trên PostgreSQL tạm và tra cứu đơn vừa đặt. Cần thử thêm trên thiết bị thật với bàn phím ảo, Safari và trình đọc màn hình.
- Danh sách hiển thị 20 sản phẩm mỗi lượt. API vẫn trả toàn bộ kết quả khớp để tính bộ lọc. Theo dõi kích thước phản hồi khi danh mục tăng lên. Dùng phím / để tìm kiếm và Escape để đóng hộp thoại.
- Kiểm thử cục bộ với 8 máy khách đồng thời đọc danh mục CPU 40 lần cho kết quả p95 khoảng 168 ms trong một lần chạy. Cần đo lại trên hạ tầng đích trước khi xác định công suất phục vụ.
- Bộ thử tạo và khôi phục bản sao bằng pg_dump và pg_restore trong cụm tạm. Đã xác minh tồn kho, bản sao an toàn, dữ liệu tạo sau thời điểm sao lưu và việc yêu cầu đăng nhập lại. Sau phục hồi, API tạo phiên bản xác thực mới cho mỗi tài khoản và xóa mã đặt lại cũ.
- Chỉ dùng chức năng phục hồi trong cơ sở dữ liệu riêng của PCSTORE. Thao tác thay thế toàn bộ schema ngoài hệ thống. Trước khi phục hồi trên môi trường triển khai, dừng ghi ở mọi tiến trình khác và kiểm tra bản sao độc lập. Khóa phục hồi của ứng dụng chỉ có hiệu lực trong một tiến trình.

## Cấu trúc đề xuất

Giữ bốn dự án hiện tại. Tách dần từng nhóm endpoint từ `PCStore.API/Program.cs` vào `Endpoints/Auth`, `Endpoints/Orders` và `Endpoints/Inventory`. Đặt quy tắc nghiệp vụ độc lập trong Core, truy vấn và migration trong Infrastructure. Chuyển từng phần của `App.jsx` sang `src/features/auth`, `src/features/cart` và `src/features/catalog`, giữ HTTP và SignalR dùng chung trong `src/services`. Chạy lại kiểm tra hợp đồng API và giao diện sau mỗi lần tách.

## Cổng kiểm tra phát hành

- [ ] Khóa bản build/commit dự kiến. Chạy lint/build frontend, build backend và các bài hồi quy; không bỏ qua cảnh báo mới.
- [ ] Với PowerShell 7, Node, .NET 10 và bộ PostgreSQL đã cài: chạy `pwsh -File tests/Invoke-IsolatedApiTests.ps1` (dùng `-PgBin` hoặc `-NuGetCache` nếu cần); chỉ dùng cụm PostgreSQL tạm. Có thể chạy riêng `node --test PCStore.Web/scripts/catalogFilters.test.mjs tests/public-order-privacy.test.mjs`, `node --experimental-vm-modules --test PCStore.Web/scripts/guestCart.test.mjs`, `node --experimental-vm-modules PCStore.Web/scripts/test-staff-queues.mjs` và `dotnet run --project tests/OrderWorkflowTests.csproj`.
- [ ] Trên staging với tài khoản/dữ liệu giả: kiểm tra điều hướng, tìm kiếm, lọc và ráp PC; Chrome desktop và một kích thước di động; giỏ khách hai tab và chuyển vai trò; COD, voucher, giá/tồn kho, hủy/hoàn, bàn giao/đối soát và chức năng bị giới hạn theo vai trò. Kiểm tra cả các phản hồi thất bại và khả năng tiếp tục thao tác. Không tạo đơn thật để thử.
- [ ] Kiểm tra tải phù hợp quy mô: danh mục, đăng nhập, đặt đơn đồng thời và kết nối realtime. Đo độ trễ, tỷ lệ lỗi, hàng đợi thông báo và giới hạn tốc độ. Dùng môi trường cô lập, không gọi AI hoặc gửi email bên ngoài trong thử tải tổng hợp.
- [ ] Xác minh `/healthz`, tài nguyên tĩnh, timeout DB, migration trên bản sao, email được phép và diễn tập phục hồi. Khoá khởi tạo chỉ phối hợp các bản mới cùng tuân thủ, không thay cho kiểm tra tương thích schema khi rollback. Sau phê duyệt triển khai, đối chiếu phiên bản đã chạy với commit dự kiến và kiểm tra đọc dữ liệu không làm thay đổi đơn thật.

Đặt `ASPNETCORE_ENVIRONMENT=Production`. Giữ thông tin kết nối, tài khoản bootstrap, SMTP và Gemini trong cấu hình bí mật của môi trường, không commit log, file dump, mật khẩu hay khoá truy cập. Dùng bí mật khác nhau giữa staging và production; gỡ mật khẩu bootstrap sau khi tạo tài khoản theo hướng dẫn Render của dự án. Rà soát phạm vi CORS và cấu hình HTTPS ở cổng vào trước khi mở thêm origin.
