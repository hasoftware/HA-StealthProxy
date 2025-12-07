# HA-StealthProxy

Extension Chrome hỗ trợ kết nối Proxy và giả lập vị trí GPS để bảo vệ quyền riêng tư và tránh phát hiện khi truy cập các trang web.

## Tổng quan

HA-StealthProxy là một Chrome Extension được phát triển để cung cấp khả năng kết nối proxy an toàn và giả lập vị trí GPS. Extension hỗ trợ nhiều loại proxy (HTTP, HTTPS, SOCKS5) và cho phép người dùng quản lý nhiều cấu hình proxy khác nhau. Extension cũng hỗ trợ PAC (Proxy Auto-Configuration) scripts để điều khiển lưu lượng mạng một cách linh hoạt.

## Tính năng chính

### Quản lý Proxy

- Hỗ trợ nhiều loại proxy: HTTP, HTTPS, SOCKS5
- Lưu trữ và quản lý nhiều cấu hình proxy
- Chọn proxy từ danh sách đã lưu để sử dụng nhanh chóng
- Kiểm tra kết nối proxy tự động
- Chặn internet khi proxy không hoạt động để tránh Chrome fallback về kết nối trực tiếp

### Giả lập vị trí GPS

- Tự động xác định vị trí địa lý dựa trên IP của proxy server
- Override geolocation API trên các trang web Facebook, Instagram, Google Maps
- Hiển thị thông tin vị trí giả lập với mã quốc gia và flag emoji
- Áp dụng geolocation override cho tất cả các tab đã mở

### PAC Rules Configuration

- Import cấu hình từ ShadowRocket config files
- Quản lý nhiều Rule Config với PAC scripts
- Áp dụng rules để điều khiển lưu lượng mạng qua proxy hoặc kết nối trực tiếp
- Hỗ trợ DOMAIN-SUFFIX, DOMAIN-KEYWORD, và DOMAIN rules

### Giao diện người dùng

- Giao diện hiện đại với chế độ sáng/tối
- Tab Kết Nối để quản lý và kích hoạt proxy
- Tab Cấu hình để quản lý proxy và rule configs
- Hiển thị trạng thái kết nối chi tiết với thông tin IP, Port, Country
- Hiển thị ping và thời gian kết nối

### Bảo mật và chống phát hiện

- Override WebRTC leaks
- Override Battery API
- Override Timezone và Language dựa trên vị trí proxy
- Chặn các request không cần thiết khi proxy không hoạt động

## Cài đặt

### Yêu cầu

- Google Chrome hoặc trình duyệt dựa trên Chromium (phiên bản hỗ trợ Manifest V3)
- Quyền quản trị để cài đặt extension từ nguồn không được xác minh

### Hướng dẫn cài đặt

1. Mở Google Chrome và truy cập `chrome://extensions`
2. Bật chế độ Developer mode ở góc trên bên phải
3. Nhấn nút "Load unpacked" hoặc "Tải tiện ích đã giải nén"
4. Chọn thư mục chứa mã nguồn của extension
5. Extension sẽ được cài đặt và hiển thị trong danh sách extensions

### Cài đặt từ file ZIP

1. Tải mã nguồn về máy và giải nén
2. Làm theo các bước từ 1-4 trong phần "Hướng dẫn cài đặt"

## Hướng dẫn sử dụng

### Kết nối Proxy

1. Mở extension bằng cách nhấn vào icon HA-StealthProxy trên thanh công cụ Chrome
2. Chuyển sang tab "Kết Nối"
3. Chọn proxy từ dropdown "Proxy đã lưu" hoặc điền thông tin proxy mới
4. Nếu muốn sử dụng Rule Config, chọn từ dropdown "Rule Config đã lưu"
5. Extension sẽ tự động kết nối và hiển thị trạng thái kết nối

### Thêm Proxy mới

1. Chuyển sang tab "Cấu hình"
2. Nhấn nút "Thêm Proxy"
3. Điền thông tin proxy:
   - Loại proxy (HTTP, HTTPS, SOCKS5)
   - Host/IP của proxy server
   - Port của proxy server
   - Username và Password (nếu có)
4. Nhấn "Lưu Proxy" để lưu cấu hình

### Quản lý Proxy đã lưu

- Xem danh sách proxy đã lưu trong tab "Cấu hình"
- Nhấn "Sửa" để chỉnh sửa thông tin proxy
- Nhấn "Xóa" để xóa proxy khỏi danh sách

### Import ShadowRocket Config

1. Trong tab "Cấu hình", phần "Thêm Proxy" hoặc "Thêm Rule Config"
2. Nhấn nút "Import ShadowRocket Config"
3. Chọn file .conf từ ShadowRocket
4. Extension sẽ tự động parse và điền thông tin vào form

### Thêm Rule Config

1. Trong tab "Cấu hình", cuộn xuống phần "Rule Config"
2. Nhấn "Thêm Rule Config"
3. Điền tên và PAC rules (hoặc import từ ShadowRocket)
4. Nhấn "Lưu Rule Config"

### Ngắt kết nối

- Nhấn nút "Ngắt kết nối" trong phần hiển thị trạng thái kết nối
- Hoặc tắt extension từ chrome://extensions

## Cấu trúc dự án

- `manifest.json`: File cấu hình extension, định nghĩa permissions và metadata
- `popup.html`: Giao diện người dùng chính của extension
- `popup.js`: Logic xử lý giao diện và tương tác người dùng
- `background.js`: Service worker xử lý proxy settings, geolocation override, và network blocking
- `content.js`: Content script được inject vào các trang web để override APIs và chống phát hiện
- `styles.css`: File CSS định nghĩa giao diện và theme
- `shadowrocket-parser.js`: Utility để parse ShadowRocket config files thành PAC scripts
- `icons/`: Thư mục chứa các icon và logo của extension

## Permissions

Extension yêu cầu các permissions sau:

- `proxy`: Để cấu hình proxy settings
- `webRequest` và `webRequestBlocking`: Để chặn requests khi proxy không hoạt động
- `webRequestAuthProvider`: Để xử lý authentication cho proxy
- `storage`: Để lưu trữ cấu hình proxy và rule configs
- `tabs`: Để quản lý và áp dụng geolocation override cho các tab
- `debugger`: Để override geolocation API thông qua Chrome DevTools Protocol
- `webNavigation`: Để theo dõi navigation events
- `scripting`: Để inject content scripts vào các trang web

## Bảo mật và quyền riêng tư

- Thông tin đăng nhập proxy được lưu trữ cục bộ trong `chrome.storage.local`
- Extension không gửi dữ liệu đến server bên thứ ba ngoại trừ các API công khai để xác định vị trí địa lý (ipwho.is)
- Extension sử dụng HTTPS để truyền dữ liệu khi xác định vị trí địa lý
- Khi proxy không hoạt động, extension sẽ chặn tất cả lưu lượng mạng để tránh Chrome fallback về kết nối trực tiếp

## Hạn chế và lưu ý

- Extension chỉ hoạt động trên các trình duyệt dựa trên Chromium
- Service worker trong Manifest V3 không giữ phiên chạy liên tục, extension đã xử lý khôi phục trạng thái khi khởi động lại
- API ipwho.is là miễn phí nhưng có thể có giới hạn về tốc độ và số lượng request
- Extension chỉ override geolocation trên các trang web Facebook, Instagram, và Google Maps

## Phiên bản

Phiên bản hiện tại: 1.0.3

## Tác giả

HASOFTWARE

## Liên hệ

Telegram: [@hoanganhdev](https://t.me/hoanganhdev)

## License

Xem file LICENSE để biết thêm chi tiết về điều khoản sử dụng.
