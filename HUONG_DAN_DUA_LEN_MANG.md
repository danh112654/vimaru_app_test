# Hướng dẫn đưa trang lên mạng (miễn phí, khoảng 30 phút)

Kết quả: một link dạng https://ten-cua-ban.onrender.com, ai có link cũng mở và đăng nhập được.
Cần 3 tài khoản miễn phí: GitHub (giữ mã), Neon (giữ CSDL), Render (chạy trang web).
Gói này dùng CSDL PostgreSQL nên dữ liệu không mất khi trang khởi động lại.

## Bước 1. Đưa mã lên GitHub
1. Vào github.com, đăng ký tài khoản (nếu chưa có).
2. Bấm dấu + góc trên phải → New repository. Đặt tên `vimaru-app`, chọn Private, bấm Create repository.
3. Trong trang kho vừa tạo, bấm "uploading an existing file".
4. Giải nén `vimaru-app.zip`. Mở thư mục `vimaru-app`, chọn TẤT CẢ file và thư mục bên trong
   (server.js, package.json, schema.sql, schema.pg.sql, seed.json, public...) rồi kéo thả vào trang GitHub.
   Không kéo thư mục `node_modules` nếu có.
5. Bấm Commit changes.

## Bước 2. Tạo CSDL ở Neon
1. Vào neon.tech, đăng ký (có thể dùng tài khoản Google/GitHub).
2. Tạo Project mới, đặt tên `vimaru`, chọn vùng gần nhất (Singapore).
3. Ở trang Dashboard, tìm ô "Connection string" và bấm Copy.
   Chuỗi có dạng `postgresql://tên:mậtkhẩu@ep-xxxx.neon.tech/neondb?sslmode=require`.
4. Giữ chuỗi này bí mật, chỉ dán vào Render ở bước sau.

## Bước 3. Chạy trang web ở Render
1. Vào render.com, đăng ký bằng GitHub.
2. Bấm New + → Web Service → chọn kho `vimaru-app` (cho Render quyền đọc kho nếu được hỏi).
3. Điền:
   - Language: Node
   - Build Command: `npm install`
   - Start Command: `node server.js`
   - Instance Type: Free
4. Kéo xuống Environment Variables, bấm Add Environment Variable:
   - Key: `DATABASE_URL`   Value: dán chuỗi kết nối Neon ở bước 2
   - Key: `NODE_VERSION`   Value: `22`
5. Bấm Create Web Service. Đợi 3–5 phút đến khi báo "Live".
6. Link của bạn nằm ở đầu trang (https://....onrender.com). Gửi link này cho mọi người.

Lần đầu truy cập, máy chủ tự tạo bảng và nạp dữ liệu mẫu. Đăng nhập: SV001 / CB01 / QT01, mật khẩu 123456.

## Lưu ý quan trọng
- Gói Render miễn phí tự "ngủ" sau 15 phút không ai dùng. Người đầu tiên mở lại phải đợi khoảng 1 phút.
- ĐỔI MẬT KHẨU MẪU trước khi đưa người thật vào: đăng nhập QT01, vào tab Hệ thống, thêm người dùng mới với mật khẩu riêng
  (dùng lại cùng mã để ghi đè mật khẩu của tài khoản mẫu).
- Không đưa dữ liệu thật của sinh viên lên khi chưa có mật khẩu mạnh, đăng nhập một lần (SSO) của Trường và sự đồng ý của nhà trường.
- Muốn xem hoặc sửa dữ liệu trực tiếp: Neon có trang SQL Editor, gõ ví dụ `select * from nguoi_dung;`.

## Gặp lỗi
- Render báo "Build failed": kiểm tra file `package.json` có nằm ở ngoài cùng của kho, không nằm trong thư mục con.
- Trang báo "Không khởi động được": kiểm tra `DATABASE_URL` dán đủ, không thừa dấu cách.
- Mở trang rất lâu: đang "ngủ", đợi khoảng 1 phút rồi tải lại.
