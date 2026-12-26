# Trợ lý sinh viên VIMARU – bản chạy độc lập

## Đưa lên mạng cho mọi người dùng
Xem `HUONG_DAN_DUA_LEN_MANG.md` (GitHub + Neon + Render, miễn phí). Máy chủ dùng PostgreSQL khi có biến `DATABASE_URL`, nếu không có thì dùng SQLite.

## Chạy trên máy bạn
Chạy `npm install` một lần (để cài thư viện pg), rồi:
Cần Node.js 22.5 trở lên (https://nodejs.org).

    node server.js

Mở http://localhost:3000. Lần đầu chạy, máy chủ tạo file `vimaru.db` (SQLite) và nạp dữ liệu mẫu từ `seed.json`.
Muốn nạp lại từ đầu: tắt máy chủ, xóa `vimaru.db`, chạy lại.
Đổi cổng: `PORT=8080 node server.js` (Windows PowerShell: `$env:PORT=8080; node server.js`).

## Tài khoản thử (mật khẩu 123456)
SV001–SV004 sinh viên · CB01, CB02 cán bộ · QT01 quản trị (có tab "Hệ thống" xem CSDL).

## Cấu trúc
- `server.js`   máy chủ HTTP + API, đăng nhập bằng phiên (cookie), phân quyền theo vai trò, cập nhật thời gian thực (SSE)
- `schema.sql`  9 bảng CSDL + bảng phiên (chú thích trường ở đầu mỗi bảng)
- `seed.json`   dữ liệu mẫu (quy chế là dữ liệu giả)
- `public/`     giao diện (`index.html`) và cầu nối gọi API (`db-shim.js`)

Xem CSDL bằng công cụ ngoài: mở `vimaru.db` bằng DB Browser for SQLite.

## Đăng ký tài khoản
Trang đăng nhập có nút Đăng ký: người dùng tự tạo tài khoản **sinh viên** (không tạo được cán bộ hay quản trị; chỉ quản trị thêm cán bộ ở tab Hệ thống).
Muốn chỉ người có mã mời mới đăng ký được, đặt biến môi trường `REGISTER_CODE` (ví dụ `VIMARU26`) và gửi mã đó cho sinh viên.
Một địa chỉ mạng được đăng ký tối đa 10 lần mỗi giờ.

## Phân quyền (kiểm tra ở máy chủ)
- Sinh viên: chỉ đọc góp ý, hỏi đáp, đã đọc của chính mình; không ghi được thông báo, quy chế, người dùng.
- Cán bộ: đọc/ghi thông báo, sự kiện, quy chế, góp ý, nhật ký; không sửa người dùng.
- Quản trị: tất cả, gồm thêm người dùng.
- `mk_hash` không bao giờ gửi xuống trình duyệt. Đăng nhập sai 5 lần bị khóa 1 phút.

## Chưa có (cần làm tiếp khi triển khai thật)
- Mật khẩu băm SHA-256 đơn giản; thật nên dùng scrypt/bcrypt và đăng nhập một lần (SSO) của Trường.
- Dùng HTTPS khi đưa lên mạng (thêm cờ `Secure` cho cookie).
- Trợ lý chạy bằng luật + truy hồi từ khóa, chưa gọi mô hình AI; Email/Web Push chỉ mô phỏng.
- Dữ liệu lưu dạng JSON trong mỗi bảng; khi mở rộng nên tách cột có kiểu và khóa ngoại.
