<div align="center">

# 🖥️ PCSTORE — AI-POWERED PC BUILDER & HARDWARE E-COMMERCE

<p align="center">
  <strong>Nền tảng thương mại điện tử linh kiện máy tính & công cụ xây dựng cấu hình PC thông minh tích hợp Trợ lý Trí tuệ Nhân tạo</strong>
</p>

[![.NET 10](https://img.shields.io/badge/.NET-10.0-512BD4?logo=dotnet&logoColor=white)](https://dotnet.microsoft.com/)
[![React 19](https://img.shields.io/badge/React-19.2-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8.2-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15+-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Google Gemini](https://img.shields.io/badge/Google_Gemini-2.5_Flash-4285F4?logo=google&logoColor=white)](https://ai.google.dev/)
[![Ollama](https://img.shields.io/badge/Ollama-Qwen_2.5-black?logo=ollama&logoColor=white)](https://ollama.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

<br />

[📖 Giới thiệu](#-giới-thiệu) •
[✨ Tính năng chính](#-tính-năng-chính) •
[🧩 Kiểm tra tương thích](#-quy-tắc-kiểm-tra-tương-thích-phần-cứng) •
[🛠️ Công nghệ](#-công-nghệ-sử-dụng) •
[🚀 Cài đặt & Khởi chạy](#-hướng-dẫn-cài-đặt--khởi-chạy) •
[👤 Tài khoản mặc định](#-tài-khoản-mặc-định) •
[🧪 Testing](#-kiểm-thử-testing)

</div>

---

## 📖 Giới thiệu

**PCSTORE** là hệ thống thương mại điện tử chuyên sâu cho ngành phần cứng và linh kiện PC. Điểm khác biệt lớn nhất của PCSTORE so với các website bán lẻ thông thường là:

1. **Smart PC Builder**: Tự động kiểm tra tính tương thích giữa các linh kiện theo thời gian thực (Socket, Chuẩn RAM, Kích thước case, Công suất nguồn PSU,...), loại bỏ hoàn toàn rủi ro mua sai linh kiện không thể lắp ráp.
2. **Hybrid AI Consultant**: Tích hợp trợ lý ảo thông minh chạy trên nền tảng **Google Gemini** (Cloud) hoặc **Ollama** (Local LLM), có khả năng phân tích nhu cầu sử dụng (Gaming, Đồ họa, Văn phòng, AI/Data, Livestream) và tự động phân bổ ngân sách tối ưu.
3. **Admin & Staff Workspace hoàn chỉnh**: Quản lý kho, xử lý đơn hàng theo quy trình chuẩn, xuất hóa đơn/phiếu in PDF kèm mã QR tra cứu, phân quyền theo vai trò (RBAC) và sao lưu/phục hồi CSDL an toàn.

---

## ✨ Tính năng chính

### 1. Dành cho Khách hàng (Storefront)
* 🛒 **Danh mục & Tìm kiếm chuyên sâu**: Lọc linh kiện theo Socket, Form factor, dung lượng, thương hiệu, phân khúc giá.
* 🛠️ **Bộ công cụ Xây dựng Cấu hình PC (Smart PC Builder)**:
  * Lựa chọn linh kiện từng bước (CPU, Mainboard, RAM, GPU, Ổ cứng, Nguồn, Vỏ case, Tản nhiệt).
  * Bộ lọc tương thích tự động: Khi đã chọn CPU, hệ thống chỉ hiển thị các Mainboard và Tản nhiệt tương thích với Socket đó.
  * Cảnh báo xung đột linh kiện trực tiếp trên giao diện nếu phát hiện sai lệch.
  * Tự động ước tính công suất tiêu thụ toàn hệ thống (W) và đề xuất chuẩn nguồn PSU tối ưu.
  * Lưu trữ cấu hình cá nhân hoặc thêm toàn bộ vào giỏ hàng với 1 click.
* 🤖 **AI Chatbox tư vấn**:
  * Trò chuyện tự nhiên bằng tiếng Việt để được tư vấn cấu hình theo ngân sách.
  * FAQ Semantic Matching: Tự động trả lời nhanh các câu hỏi thường gặp về chính sách bảo hành, đổi trả mà không tốn chi phí gọi AI.
* 🔍 **Tra cứu đơn hàng không cần đăng nhập**: Nhập SĐT hoặc Mã đơn hàng để theo dõi tiến độ giao hàng tức thì.
* 🎫 **Mã giảm giá (Vouchers)**: Áp dụng mã ưu đãi theo % hoặc số tiền tối đa, xác thực điều kiện giá trị đơn hàng tối thiểu.
* ⚡ **Cập nhật thời gian thực (SignalR)**: Nhận thông báo tức thì khi trạng thái đơn hàng thay đổi.

---

### 2. Dành cho Quản trị viên & Nhân viên (Admin & Staff Panel)
* 📊 **Báo cáo & Thống kê trực quan**:
  * Biểu đồ doanh thu, số lượng đơn theo từng trạng thái.
  * Báo cáo phân tích hành vi khách hàng theo mục đích sử dụng (Gaming, Design, Office,...).
  * Cảnh báo sản phẩm sắp hết hàng trong kho.
* 📦 **Quản lý đơn hàng & Vận chuyển**:
  * Quy trình chuẩn hóa: `Chờ xử lý` ➔ `Đã xác nhận` ➔ `Đang giao hàng` ➔ `Đã giao thành công` / `Đã hủy` / `Giao thất bại`.
  * Hỗ trợ liên kết nhà vận chuyển: GHN, GHTK, Viettel Post, J&T Express, VNPost.
* 🖨️ **Phiếu in hóa đơn chuyên nghiệp**:
  * Xem trước phiếu xuất kho tích hợp **QR Code** tra cứu.
  * Xuất trực tiếp file PDF chất lượng cao thông qua `html2pdf.js`.
* 🔄 **Xử lý yêu cầu Hủy / Hoàn hàng**: Phê duyệt hoặc từ chối yêu cầu đổi trả/hủy đơn từ khách hàng với lý do minh bạch.
* 🏬 **Quản lý kho & Thông số sản phẩm**: Quản lý chi tiết từng thông số kỹ thuật phần cứng (Socket, TDP, Chiều dài card, Bus RAM,...).
* 👥 **Phân quyền RBAC (Role-Based Access Control)**:
  * Phân chia vai trò: `Admin`, `Staff`, `Customer`.
  * Quản lý phân quyền chi tiết cho từng nghiệp vụ.
* 📝 **Audit Logs (Nhật ký kiểm toán)**: Truy vết toàn bộ hoạt động nhạy cảm trên hệ thống.
* ⚙️ **Quản trị AI động**: Thay đổi API Key, chuyển đổi Model (Gemini / Ollama), tinh chỉnh Temperature, Max Output Tokens ngay trên web.
* 💾 **Sao lưu & Phục hồi CSDL**: Tạo bản backup PostgreSQL định kỳ và khôi phục trực tiếp từ giao diện Admin.

---

## 🧩 Quy tắc kiểm tra tương thích phần cứng

Hệ thống triển khai thuật toán kiểm tra tương thích nghiêm ngặt tại `PcCompatibilityChecker`:

```mermaid
flowchart TD
    A[Bắt đầu chọn linh kiện] --> B[Chọn CPU]
    B --> C[Lọc Mainboard cùng Socket]
    C --> D[Lọc RAM theo chuẩn DDR4 / DDR5 hỗ trợ]
    D --> E[Lọc Case theo Form Factor: ATX / M-ATX / ITX]
    E --> F[Kiểm tra Chiều dài GPU <= Chiều dài tối đa của Case]
    F --> G[Kiểm tra Socket Tản nhiệt tương thích Socket CPU]
    G --> H[Tính Tổng Công Suất TDP]
    H --> I[Kiểm tra Công suất Nguồn PSU >= Khuyến nghị]
    I --> J{Tương thích hoàn toàn?}
    J -- Có --> K[Cấu hình Hợp Lệ & Sẵn sàng Mua]
    J -- Không --> L[Cảnh báo Xung Đột & Hướng dẫn sửa]
```

| Cặp linh kiện | Tiêu chí kiểm tra | Hậu quả nếu không tương thích |
| :--- | :--- | :--- |
| **CPU ↔ Mainboard** | Khớp thông số `Socket` (VD: LGA1700, AM5) | Không lắp vừa socket vật lý |
| **Mainboard ↔ RAM** | Khớp chuẩn `ramType` (`DDR4` hoặc `DDR5`) | Sai chân cắm, không gắn được RAM |
| **Mainboard ↔ Case** | Chuẩn `formFactor` (ATX, M-ATX, Mini-ITX) | Bo mạch quá lớn so với vỏ case |
| **GPU ↔ Case** | `Length mm` của GPU $\le$ Chiều dài tối đa của Case | Cấn card màn hình, không đóng được nắp case |
| **CPU ↔ Cooler** | Bộ tản nhiệt hỗ trợ đúng chuẩn `Socket` của CPU | Không bắt được ngàm/bracket tản nhiệt |
| **Hệ thống ↔ PSU** | `TDP Wattage` của PSU $\ge$ Tổng công suất khuyến nghị | Sập nguồn khi tải nặng, nguy cơ hỏng linh kiện |

---

## 🛠️ Công nghệ sử dụng

| Tầng | Công nghệ / Thư viện | Mục đích sử dụng |
| :--- | :--- | :--- |
| **Backend** | **C# 13 / .NET 10** | RESTful Web API tốc độ cao, Minimal Endpoints theo module |
| **ORM & DB** | **Entity Framework Core 10 + PostgreSQL** | Quản lý dữ liệu, Code-First Migrations, Npgsql driver |
| **Bảo mật** | **JWT + BCrypt.Net** | Xác thực phân quyền người dùng, mã hóa mật khẩu an toàn |
| **Realtime** | **ASP.NET Core SignalR** | Đồng bộ trạng thái đơn hàng thời gian thực đến client |
| **AI Cloud** | **Google Gemini 2.5 Flash API** | Trả lời tự nhiên, trích xuất nhu cầu, đề xuất cấu hình |
| **AI Local** | **Ollama (Qwen 2.5:7b)** | Tùy chọn chạy AI độc lập tại local máy chủ |
| **Frontend** | **React 19 + Vite 8** | Giao diện Single Page Application (SPA) mượt mà |
| **Styling** | **Tailwind CSS v4** | Giao diện Responsive hiện đại, tối ưu hiệu năng CSS |
| **Icons & UI** | **Lucide React** | Bộ icon hiện đại, tối giản |
| **Xuất file** | **html2pdf.js + qrcode** | Render hóa đơn và tạo mã QR động |
| **Testing** | **xUnit + FluentAssertions** | Kiểm thử tự động thuật toán tương thích và xử lý AI |

---

## 🏗️ Cấu trúc thư mục

```text
PCSTORE/
├── PCStore.Core/                     # Domain Layer: Entities, Enums, AI Contracts
├── PCStore.Infrastructure/           # Data Layer: AppDbContext, Seeders, Migrations
├── PCStore.API/                      # Presentation Layer: Endpoints, Hubs, AI Services
│   ├── Endpoints/                    # Feature-based Minimal APIs
│   │   ├── Admin/                    # Admin Endpoints (Orders, Catalog, Settings,...)
│   │   ├── AuthEndpoints.cs          # Đăng ký, Đăng nhập, Token
│   │   ├── PcBuildEndpoints.cs       # Lưu cấu hình PC, kiểm tra tương thích
│   │   └── ...
│   ├── Services/Ai/                  # GeminiProvider, OllamaProvider, CircuitBreaker
│   └── appsettings.Development.json  # Cấu hình chuỗi kết nối Database
├── PCStore.Web/                      # Frontend Application (React 19 + Tailwind v4)
│   ├── src/features/app/             # Storefront: Mua hàng, Giỏ hàng, Build PC, AI Chat
│   ├── src/features/admin/           # Admin Panel: Quản lý đơn, sản phẩm, kho, phân quyền
│   ├── src/services/api/             # Các module gọi API qua Axios
│   └── vite.config.js                # Chạy port 3000
├── PCStore.Tests/                    # Unit Tests xUnit cho AI & Compatibility
├── ARCHITECTURE.md                   # Kiến trúc chi tiết của hệ thống
└── README.md                         # Tài liệu giới thiệu dự án
```

---

## 👤 Tài khoản mặc định

Sau khi khởi chạy cơ sở dữ liệu lần đầu, hệ thống tự động khởi tạo các tài khoản mẫu:

| Vai trò | Email đăng nhập | Mật khẩu | Quyền hạn |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@pcstore.vn` | `Admin123!` | Toàn quyền quản trị hệ thống, cấu hình AI, nhân viên, sao lưu dữ liệu |
| **Staff** | `staff@pcstore.vn` | `Staff123!` | Xử lý đơn hàng, kho vận, kiểm tra tương thích kỹ thuật, in phiếu |
| **Customer** | `khachhang@gmail.com` | `Customer123!` | Mua hàng, lưu cấu hình PC, gửi yêu cầu bảo hành/đổi trả |

---

## 🚀 Hướng dẫn cài đặt & Khởi chạy

### Yêu cầu tiên quyết
- **[.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0)**
- **[Node.js](https://nodejs.org/) (v18+)**
- **[PostgreSQL](https://www.postgresql.org/) (v14+)**

### 1. Clone repository
```bash
git clone https://github.com/phudiennnn/PCSTORE.git
cd PCSTORE
```

### 2. Cấu hình cơ sở dữ liệu
Chỉnh sửa chuỗi kết nối trong `PCStore.API/appsettings.Development.json`:
```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Host=localhost;Port=5432;Database=PCStoreDb;Username=postgres;Password=YOUR_POSTGRES_PASSWORD"
  }
}
```

### 3. Cập nhật Database & Seed Data
```bash
dotnet ef database update --project PCStore.Infrastructure --startup-project PCStore.API
```

### 4. Chạy Backend API
```bash
cd PCStore.API
dotnet run
```
* API hoạt động tại: **`http://localhost:5170`**
* OpenAPI document: `http://localhost:5170/openapi/v1.json`

### 5. Chạy Frontend Web
Mở một terminal mới:
```bash
cd PCStore.Web
npm install
npm run dev
```
* Giao diện hoạt động tại: **`http://localhost:3000`**

---

## ⚙️ Cấu hình AI Engine

Bạn có thể chỉnh sửa tại `PCStore.API/appsettings.json` hoặc cấu hình trực tiếp trên giao diện **Admin > Cấu hình**:

<details>
<summary><b>Xem mẫu cấu hình AI (Click để mở)</b></summary>

```json
"Ai": {
  "Gemini": {
    "ApiKey": "YOUR_GEMINI_API_KEY",
    "ModelName": "gemini-2.5-flash",
    "Temperature": 0.4,
    "MaxOutputTokens": 512,
    "IsEnabled": true
  },
  "Ollama": {
    "BaseUrl": "http://127.0.0.1:11434",
    "ModelName": "qwen2.5:7b",
    "KeepAlive": "30m",
    "TimeoutSeconds": 120,
    "IsMaintenanceMode": false
  }
}
```
</details>

---

## 🧪 Kiểm thử (Testing)

Dự án bao gồm đầy đủ bài kiểm thử cho logic phân tích AI và công cụ kiểm tra tương thích:

```bash
dotnet test PCStore.Tests/PCStore.Tests.csproj
```

* `PcCompatibilityCheckerTests`: Kiểm tra các kịch bản xung đột Socket, tràn công suất PSU, sai chuẩn RAM.
* `AiJsonParserTests` & `AiJsonValidatorTests`: Kiểm tra tính hợp lệ của JSON từ LLM và cơ chế sửa lỗi phản hồi.
* `FaqMatcherTests`: Đánh giá thuật toán Semantic Keyword matching cho bộ câu hỏi FAQ.

---

## 📄 License & Tác giả

Dự án được phát triển bởi **[phudiennnn](https://github.com/phudiennnn)**.
Phát hành theo giấy phép **MIT License**. Mọi đóng góp (Pull Request, Issue) đều được hoan nghênh!
