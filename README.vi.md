<div align="center">

<img src="public/skins/claude.png" width="120" alt="Nhân vật chibi Claude">
<img src="public/skins/codex.png" width="120" alt="Nhân vật chibi Codex">

# 🏢 Waifu Agent Office

**Nhìn một cái là biết agent nào đang làm việc.**

Mỗi agent đang chạy là một nhân vật chibi trong văn phòng nhỏ. Làm xong việc, nhân vật rời phòng.

[![Giấy phép: MIT](https://img.shields.io/badge/License-MIT-22c55e?style=for-the-badge)](LICENSE)
[![Chào đón PR](https://img.shields.io/badge/PRs-welcome-ff69b4?style=for-the-badge)](#-đóng-góp)
[![Nền tảng: Windows](https://img.shields.io/badge/Windows-desktop-0078D4?style=for-the-badge)](#-bắt-đầu-nhanh)
[![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Tauri 2](https://img.shields.io/badge/Tauri-2-FFC131?style=for-the-badge&logo=tauri&logoColor=black)](https://v2.tauri.app/)

[🇬🇧 English](README.md) · **🇻🇳 Tiếng Việt**

[Bắt đầu nhanh](#-bắt-đầu-nhanh) · [Cách hoạt động](#-cách-hoạt-động) · [Kết nối agent](#-kết-nối-agent) · [Xử lý sự cố](#-xử-lý-sự-cố) · [Đóng góp](#-đóng-góp)

<img src="docs/assets/office-live-demo.gif" width="860" alt="Agent xuất hiện trong văn phòng khi bắt đầu làm việc, và rời đi khi xong việc">

<sub>Giao diện thật của văn phòng, với ba phiên mô phỏng.</sub>

</div>

---

## 💡 Dự án này là gì?

Bạn mở nhiều agent viết code ở nhiều terminal rồi không nhớ agent nào còn đang chạy. Waifu Agent Office gom tất cả vào một cửa sổ.

| | |
|---|---|
| 👀 **Mỗi phiên một nhân vật** | Mỗi phiên đang làm việc có nhân vật, tên và chỗ đứng riêng trong phòng. |
| 🟢 **Chỉ hiện việc có thật** | Nhân vật lấy từ trạng thái thật của agent. Phiên đang chờ, nghỉ hoặc đã xong sẽ rời phòng. |
| 🔍 **Nhấp để xem** | Chọn một nhân vật để xem thông tin. |
| 🏷️ **Tự đặt tên** | Thay Alex, Blair, Casey và Drew bằng tên bạn thích. |
| 🔒 **Chỉ chạy trên máy bạn** | Bản desktop không mở máy chủ HTTP và chỉ hiển thị tin nhắn của agent khi bạn chat với agent đó. |

## 🚀 Bắt đầu nhanh

### Bước 1. Cài những thứ cần có

| Công cụ | Để làm gì |
|---|---|
| [Node.js từ bản 22](https://nodejs.org/) (đã kèm npm) | Đóng gói và chạy văn phòng |
| Microsoft Edge | Hiển thị cửa sổ văn phòng |
| Orca *(nên có)* | Báo mọi agent mà nó đang chạy, không cần cấu hình thêm |

### Bước 2. Tải mã nguồn

```powershell
git clone https://github.com/VN-Vtuber-Phrolova/waifu-agent-office.git
cd waifu-agent-office
```

### Bước 3. Cài đặt và đóng gói

```powershell
npm.cmd ci
npm.cmd run build:desktop
```

### Bước 4. Mở văn phòng

```powershell
.\Office-Live.cmd
```

Những lần sau chỉ cần nhấp đúp **Office-Live.cmd**. Đóng cửa sổ để dừng.

### Bước 5. Thử ngay

1. Giao một việc cho agent trong Orca.
2. Chờ vài giây. Một nhân vật bước vào và số đếm phía trên tăng lên.
3. Nhấp vào nhân vật để xem thông tin.
4. Nhấn <kbd>Space</kbd> để tạm dừng hoạt ảnh. Agent của bạn vẫn làm việc.

> [!TIP]
> Không dùng Orca? Xem phần [Kết nối agent](#-kết-nối-agent).

## 🧭 Cách hoạt động

<p align="center">
  <a href="docs/architecture/overview.md">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/architecture/diagrams/office-architecture-dark.png">
      <img src="docs/architecture/diagrams/office-architecture-light.png" alt="Kiến trúc: agent vào văn phòng qua danh sách của Orca hoặc file trạng thái, theo đường desktop và đường web, cùng dùng một store" width="820">
    </picture>
  </a>
</p>

1. **Agent báo trạng thái**, qua Orca hoặc bằng cách ghi một tệp JSON nhỏ.
2. **Bộ đọc** ([`scripts/live-office.mjs`](scripts/live-office.mjs)) gộp hai nguồn và bỏ phần trùng.
3. **Văn phòng** hỏi lại bộ đọc ba giây sau mỗi lần cập nhật, rồi thêm hoặc bớt nhân vật.

Bốn trạng thái được tính là đang làm việc: `working`, `planning`, `running` và `testing`.

📐 Chi tiết hơn: [tổng quan kiến trúc](docs/architecture/overview.md) (tiếng Anh)

## 🔌 Kết nối agent

| Agent của bạn | Cần làm gì |
|---|---|
| **Chạy trong Orca** | Không cần làm gì. Office Live hiện mọi agent mà `orca agent list --json` báo đang làm việc. |
| **Chạy ở nơi khác** (Muse, DeepSeek, Cline, script của bạn...) | Cho agent ghi một tệp trạng thái theo mẫu bên dưới. |

> [!NOTE]
> Codex có nhân vật riêng. Các agent khác hiện dùng chung nhân vật Claude, nhưng nhãn vẫn ghi đúng tên. Việc hỗ trợ đầy đủ nhiều harness hơn đã có [bản đặc tả](docs/specs/any-harness-support.md) nhưng chưa được làm.

<details>
<summary><b>📄 Mẫu tệp trạng thái</b></summary>

<br>

Ghi một tệp JSON cho mỗi phiên tại `%USERPROFILE%\.claude\office-status-<id>.json`:

```js
const status = {
  source: "my-harness",             // tên hiện trên nhãn
  sessionId: "worker-01",           // giữ nguyên trong suốt phiên
  _seq: Date.now(),                 // thời gian hiện tại (ms), cập nhật mỗi lần ghi
  agents: [{ status: "working" }]
}
```

- Khi đang làm việc, ghi lại tệp ít nhất mỗi phút một lần. Office bỏ qua tệp cũ hơn năm phút.
- Khi xong việc, ghi `idle` kèm `_seq` mới.
- Mỗi tệp là một phiên chính. Cách khai báo agent phụ nằm trong [bộ đọc](scripts/live-office.mjs).

</details>

## 🎨 Tuỳ chỉnh

<details>
<summary><b>🌐 Chọn ngôn ngữ</b></summary>

<br>

Mở nút cài đặt, rồi chọn **Tự động**, **Tiếng Việt** hoặc **English** ở mục **Ngôn ngữ**. Chế độ tự động theo ngôn ngữ của trình duyệt hoặc hệ thống. Phím `L` chuyển sang ngôn ngữ kế tiếp.

</details>

<details>
<summary><b>🏷️ Đặt tên nhân vật</b></summary>

<br>

```powershell
if (!(Test-Path src/config/agentNames.local.json)) {
  Copy-Item src/config/agentNames.example.json src/config/agentNames.local.json
}
notepad src/config/agentNames.local.json
npm.cmd run build:desktop
.\Office-Live.cmd
```

Sửa danh sách rồi lưu lại, sau đó hai lệnh cuối sẽ đóng gói và mở văn phòng. Nếu số agent nhiều hơn số tên, Office thêm số thứ tự, chẳng hạn **Alex 2**.

</details>

<details>
<summary><b>🕴️ Vào vai Sếp</b></summary>

<br>

Mở nút cài đặt, bật **Boss mode**, rồi chọn tên và ngoại hình. Đi lại bằng phím mũi tên hoặc WASD, hoặc bấm vào sàn. Khi đứng cạnh một agent, nhấn **E** để nói chuyện với agent đó. Việc đi lại không ảnh hưởng đến các agent.

</details>

<details>
<summary><b>💬 Chat với agent</b></summary>

<br>

Bấm vào một agent rồi chọn **Chat**, hoặc vào vai Sếp, đi đến cạnh agent và nhấn **E**. Chọn **Talk**, viết yêu cầu rồi nhấn Enter. Tin nhắn được gửi đến agent thật, agent này có thể sửa file, và câu trả lời thật của nó hiện trong khung thoại.

- Chỉ dùng được ở bản desktop, với agent chạy trong Orca. Phiên chỉ có hook không nhận được tin nhắn.
- Phần chữ bạn đang gõ dở trong terminal của agent sẽ được gửi kèm.
- Câu hỏi xin quyền vẫn phải trả lời trong terminal.
- Nội dung chat không được lưu lại.

</details>

> [!WARNING]
> Git bỏ qua danh sách tên của bạn, nhưng **bản build có chứa nó**. Hãy đóng gói từ một bản mã nguồn sạch trước khi chia sẻ.

## 🩺 Xử lý sự cố

Tiêu đề cửa sổ cho biết dữ liệu đến từ đâu:

| Tiêu đề | Ý nghĩa | Cần làm gì |
|---|---|---|
| 🟢 `Orca + hooks` | Mọi thứ đã kết nối. | Đối chiếu với `orca agent list --json`. |
| 🟡 `Hooks only` | Orca không trả lời trong năm giây, hoặc danh sách bị thiếu. | Kiểm tra Orca đang chạy và tệp `%LOCALAPPDATA%\Programs\orca\resources\bin\orca.exe` có tồn tại. |
| 🔴 `Unavailable` | Office không đọc được trạng thái nào. | Chạy `node scripts/office-window.mjs` và đọc lỗi. |

<details>
<summary><b>Thiếu một agent</b></summary>

<br>

Khi Orca đã liệt kê một nhà cung cấp, Office bỏ qua tệp trạng thái của cùng nhà cung cấp để không đếm trùng. Nếu Orca có một phiên Codex, phiên Codex khác chạy ngoài Orca có thể không hiện.

</details>

<details>
<summary><b>Mọi nhân vật biến mất trong chốc lát</b></summary>

<br>

Điều này có thể xảy ra khi Orca trả lời chậm hơn năm giây, ví dụ lúc máy đang tải nặng. Nhân vật quay lại ở lần đọc thành công tiếp theo.

</details>

## 🛠️ Phát triển

| Tôi muốn... | Lệnh |
|---|---|
| Sửa giao diện web | `npm.cmd run dev`, rồi mở địa chỉ được in ra |
| Đóng gói bản desktop | `npm.cmd run build:desktop` |
| Tạo ứng dụng Windows (cần Rust và [các công cụ của Tauri](https://v2.tauri.app/start/prerequisites/)) | `cargo build --locked --manifest-path src-tauri/Cargo.toml` |

Trước khi mở pull request, đóng gói bản desktop rồi chạy:

```powershell
node scripts/live-office.test.mjs
node scripts/desktop-smoke.mjs
node scripts/office-window.mjs --test
```

<details>
<summary><b>📁 Cấu trúc dự án</b></summary>

<br>

```text
Office-Live.cmd      Mở văn phòng trên desktop
scripts/             Bộ đọc trạng thái, trình mở cửa sổ, đóng gói và kiểm thử
src/                 Giao diện văn phòng (React + SVG)
src-tauri/           Ứng dụng Windows (Tauri)
public/              Nhân vật, hình ảnh và hook cho agent
server.mjs           Bản web, kế thừa từ dự án gốc
docs/                Đặc tả, kế hoạch, quyết định và kiến trúc
```

</details>

## 🤝 Đóng góp

Bạn có thể báo lỗi, góp ý, dịch, sửa tài liệu hoặc viết code. Không cần là thành viên của tổ chức.

1. Đọc [CONTRIBUTING.md](CONTRIBUTING.md) (tiếng Anh) để biết cách cài đặt, chạy test và gửi pull request đầu tiên.
2. Mở pull request vào nhánh `dev`.
3. Báo lỗi bảo mật theo cách riêng tư, như hướng dẫn trong [SECURITY.md](SECURITY.md) (tiếng Anh).

Người bảo trì và AI agent làm theo thêm [AGENTS.md](AGENTS.md#documentation-rule-every-code-change), nơi ghi rõ thay đổi nào cần spec, plan hoặc ADR. Các tài liệu đó nằm trong [mục lục](docs/README.md).

Các thay đổi qua từng phiên bản: [CHANGELOG.md](CHANGELOG.md)

## 💖 Ghi công

Dự án phát triển từ [KbWen/agent-virtual-office](https://github.com/KbWen/agent-virtual-office/tree/e6b05b82), bổ sung giao diện nền trời, nhân vật chibi, bản dịch tiếng Việt và danh sách agent theo thời gian thực trên desktop.

**Hình nhân vật:** cảm ơn cộng đồng mạng Trung Quốc đã chia sẻ những hình anime dễ thương về AI agent, là nguồn gốc của các nhân vật này. Codex đã giúp tinh chỉnh hình cho văn phòng. Bạn là tác giả của hình gốc? Hãy [mở một issue](https://github.com/VN-Vtuber-Phrolova/waifu-agent-office/issues/new/choose), chúng tôi sẽ ghi tên bạn hoặc gỡ hình, tuỳ bạn chọn.

Phát hành theo [giấy phép MIT](LICENSE), trừ các hình nhân vật trong `public/skins/`. Quyền đối với hình gốc thuộc về tác giả của chúng.
