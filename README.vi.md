# Waifu Agent Office

[English](README.md) · **Tiếng Việt**

Bạn có thể xem agent nào đang làm việc mà không cần chuyển qua lại giữa các terminal. Trong Office Live, mỗi phiên đang hoạt động có một nhân vật và tên riêng. Nhấp vào nhân vật để xem thông tin. Khi phiên cuối cùng hoàn tất, căn phòng sẽ trống.

![Office Live hiển thị Casey dùng Claude, Blair và Drew dùng Codex](docs/design/office-live.png)

*Ảnh chụp trên Windows với ba phiên mô phỏng. Hai phiên Codex có tên khác nhau để bạn dễ nhận ra từng nhân vật khi họ di chuyển.*

## Mở Office Live trên Windows

Cài [Node.js](https://nodejs.org/) từ phiên bản 22 trở lên, npm và Microsoft Edge. Mở PowerShell tại thư mục gốc của dự án rồi chạy các lệnh sau.

```powershell
npm.cmd ci
npm.cmd run build:desktop
.\Office-Live.cmd
```

Office mở trong cửa sổ Edge riêng và dùng giao diện đã đóng gói sẵn. Bạn không cần khởi động máy chủ HTTP. Những lần sau, chỉ cần nhấp đúp **Office-Live.cmd**. Đóng cửa sổ để dừng theo dõi.

**Thử ngay.** Giao một việc cho agent trong Orca rồi nhìn số lượng agent phía trên căn phòng. Nếu thấy bảng hướng dẫn, chọn **Got it!**. Nhấp vào nhân vật vừa xuất hiện để xem thông tin. Nhấn **Space** để tạm dừng hoặc tiếp tục hoạt ảnh. Agent vẫn làm việc khi bạn tạm dừng hoạt ảnh.

## Office đếm agent như thế nào?

Sau mỗi lần cập nhật, Office chờ ba giây rồi kiểm tra lại. Office tính các phiên có trạng thái `working`, `planning`, `running` hoặc `testing`. Nhân vật rời phòng khi phiên chuyển sang chờ, nghỉ hoặc hoàn tất, kể cả khi terminal vẫn mở.

| Tiêu đề cửa sổ | Ý nghĩa và cách kiểm tra |
| --- | --- |
| `Orca + hooks` | Orca trả về danh sách đầy đủ. Chạy `orca agent list --json` để đối chiếu các phiên đang hoạt động. |
| `Hooks only` | Office chỉ đọc được dữ liệu từ hook vì không kết nối được với Orca hoặc danh sách bị thiếu. Kiểm tra Orca đang chạy và tệp `%LOCALAPPDATA%\Programs\orca\resources\bin\orca.exe` có tồn tại. |
| `Unavailable` | Office không đọc được trạng thái. Chạy `node scripts/office-window.mjs` trong PowerShell để kiểm tra lỗi khởi động. |

**Thấy thiếu agent?** Để tránh đếm trùng, khi Orca đã liệt kê một loại agent, Office bỏ qua các phiên chính cùng loại do hook báo về. Ví dụ, nếu Orca liệt kê một phiên Codex, bạn có thể không thấy phiên Codex khác chạy độc lập. Các agent phụ có ID riêng vẫn được tính riêng.

## Kết nối công cụ điều phối khác

Cấu hình công cụ ghi một tệp JSON cho mỗi phiên tại `%USERPROFILE%\.claude\office-status-<id>.json`. Giữ nguyên ID trong suốt phiên và cập nhật `_seq` bằng thời gian Unix hiện tại tính theo mili giây mỗi lần ghi. Đoạn JavaScript sau tạo dữ liệu mẫu.

```js
const status = {
  source: "my-harness",
  sessionId: "worker-01",
  _seq: Date.now(),
  agents: [{ status: "working" }]
}
```

Trong lúc agent làm việc, nên ghi lại tệp ít nhất mỗi phút một lần. Khi xong, đổi trạng thái thành `idle` và cập nhật thời gian. Office bỏ qua tệp sau năm phút không có cập nhật. Mỗi tệp đại diện cho một phiên chính. Xem [mã đọc trạng thái](scripts/live-office.mjs) để biết cách khai báo agent phụ.

## Đặt tên nhân vật

Office chọn tên ngẫu nhiên và giữ tên qua các lần cập nhật trong cùng cửa sổ. Khi hết tên, Office thêm số thứ tự, chẳng hạn **Alex 2**. Tên này chỉ dùng trong Office.

Tạo danh sách riêng từ [tệp mẫu](src/config/agentNames.example.json), sửa các tên trong mảng JSON rồi lưu lại và đóng gói lại giao diện.

```powershell
if (!(Test-Path src/config/agentNames.local.json)) {
  Copy-Item src/config/agentNames.example.json src/config/agentNames.local.json
}
notepad src/config/agentNames.local.json
npm.cmd run build:desktop
.\Office-Live.cmd
```

**Trước khi chia sẻ bản build**, hãy dùng bản mã nguồn sạch. Git bỏ qua danh sách cá nhân nhưng quá trình đóng gói sẽ đưa các tên đó vào ứng dụng.

## Phát triển

- **Giao diện web** — Chạy `npm.cmd run dev` rồi mở địa chỉ Vite hiển thị. Để theo dõi Orca, dùng trình khởi chạy Windows ở trên.
- **Ứng dụng Windows dùng Tauri** — Sau khi cài Rust và các công cụ Tauri yêu cầu trên Windows, chạy `npm.cmd run build:desktop` rồi `cargo build --locked --manifest-path src-tauri/Cargo.toml`. Ứng dụng tìm Node tại `%ProgramFiles%\nodejs\node.exe`.
- **Trước khi mở pull request** — Đóng gói giao diện desktop rồi chạy các lệnh bên dưới. Bài kiểm thử Edge đối chiếu các nhân vật với danh sách phiên và kiểm tra căn phòng có trống khi danh sách về 0 hay không.

```powershell
node scripts/live-office.test.mjs
node scripts/desktop-smoke.mjs
node scripts/office-window.mjs --test
```

[Thiết kế và giới hạn](docs/specs/live-office.md) · [Hướng dẫn đóng góp](AGENTS.md) · [Lịch sử thay đổi](CHANGELOG.md)

Dự án phát triển từ [KbWen/agent-virtual-office](https://github.com/KbWen/agent-virtual-office/tree/e6b05b82), bổ sung giao diện nền trời, nhân vật chibi, tên vai trò bằng tiếng Việt và danh sách agent theo thời gian thực trên desktop. [Giấy phép MIT](LICENSE).
