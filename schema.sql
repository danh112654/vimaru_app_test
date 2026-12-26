-- CSDL "Trợ lý sinh viên VIMARU" (SQLite). Mỗi bảng ứng với một bộ sưu tập dữ liệu của bản thử.
-- Cột data là JSON; các trường chính của từng bảng được ghi chú bên dưới.
PRAGMA journal_mode = WAL;

-- nguoi_dung: ma, ho_ten, vai_tro (sinh_vien|can_bo|quan_tri), lop, khoa, don_vi, mk_hash, gio_yen_lang{bat,tu,den}
CREATE TABLE IF NOT EXISTS nguoi_dung (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
-- thong_bao: tieu_de, noi_dung, loai, doi_tuong{kieu,gia_tri}, nguoi_gui, luc
CREATE TABLE IF NOT EXISTS thong_bao (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
-- da_doc: tb (-> thong_bao.id), ma (-> nguoi_dung.id), luc
CREATE TABLE IF NOT EXISTS da_doc (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
-- su_kien: tieu_de, han, loai, ma_nd, doi_tuong, nguon_tb (-> thong_bao.id), nhac[], tat_boi[]
CREATE TABLE IF NOT EXISTS su_kien (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
-- tai_lieu: ten, so_hieu, hieu_luc, phien_ban, han_ra_soat, trang_thai, tao_luc
CREATE TABLE IF NOT EXISTS tai_lieu (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
-- doan_van: tai_lieu_id (-> tai_lieu.id), dieu, tieu_de, noi_dung
CREATE TABLE IF NOT EXISTS doan_van (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
-- hoi_dap: ma_nd, cau_hoi, tra_loi, trich_dan[], do_tin_cay, trang_thai
CREATE TABLE IF NOT EXISTS hoi_dap (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
-- gop_y: ma_theo_doi, ma_nd (NULL nếu ẩn danh), an_danh, noi_dung, noi_dung_da_che, chu_de, uu_tien, cam_xuc, nhay_cam, trang_thai, phan_hoi
CREATE TABLE IF NOT EXISTS gop_y (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
-- nhat_ky: ma, ho_ten, hanh_dong, doi_tuong, luc
CREATE TABLE IF NOT EXISTS nhat_ky (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);

-- Phiên đăng nhập
CREATE TABLE IF NOT EXISTS phien (token TEXT PRIMARY KEY, ma TEXT NOT NULL, het_han INTEGER NOT NULL);

-- Ví dụ truy vấn trực tiếp bằng SQL:
--   SELECT id, json_extract(data,'$.ho_ten') AS ho_ten, json_extract(data,'$.vai_tro') AS vai_tro FROM nguoi_dung;
--   SELECT json_extract(data,'$.chu_de') AS chu_de, COUNT(*) FROM gop_y GROUP BY 1;

-- don_vi: ten, loai (phong|vien)
CREATE TABLE IF NOT EXISTS don_vi (id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK (json_valid(data)), updated_at TEXT NOT NULL);
