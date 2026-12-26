// Máy chủ "Trợ lý sinh viên VIMARU": Node 22+, không cần cài thư viện nào.
// Chạy: node server.js   (lần đầu tự nạp dữ liệu mẫu từ seed.json)
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const PORT = process.env.PORT || 3000;
const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'vimaru.db');
const COLS = ['nguoi_dung','don_vi','thong_bao','da_doc','su_kien','tai_lieu','doan_van','hoi_dap','gop_y','nhat_ky'];

// ---- Lớp truy cập CSDL: PostgreSQL nếu có DATABASE_URL, nếu không dùng SQLite (file vimaru.db) ----
const DATABASE_URL = process.env.DATABASE_URL;
let store;
async function initStore() {
  if (DATABASE_URL) {
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: DATABASE_URL, ssl: /localhost|127\.0\.0\.1/.test(DATABASE_URL) ? false : { rejectUnauthorized: false } });
    await pool.query(fs.readFileSync(path.join(__dirname, 'schema.pg.sql'), 'utf8'));
    store = {
      kind: 'PostgreSQL',
      list: async c => (await pool.query(`SELECT id, data FROM ${c}`)).rows,
      get: async (c, id) => (await pool.query(`SELECT data FROM ${c} WHERE id=$1`, [id])).rows[0]?.data,
      put: (c, id, d, now) => pool.query(`INSERT INTO ${c} (id,data,updated_at) VALUES ($1,$2,$3) ON CONFLICT (id) DO UPDATE SET data=EXCLUDED.data, updated_at=EXCLUDED.updated_at`, [id, JSON.stringify(d), now]),
      del: (c, id) => pool.query(`DELETE FROM ${c} WHERE id=$1`, [id]),
      count: async c => Number((await pool.query(`SELECT COUNT(*) n FROM ${c}`)).rows[0].n),
      sessGet: async t => (await pool.query('SELECT ma,het_han FROM phien WHERE token=$1', [t])).rows[0],
      sessPut: (t, ma, h) => pool.query('INSERT INTO phien (token,ma,het_han) VALUES ($1,$2,$3)', [t, ma, h]),
      sessDel: t => pool.query('DELETE FROM phien WHERE token=$1', [t]),
      begin: () => pool.query('BEGIN'), commit: () => pool.query('COMMIT'),
    };
    // PostgreSQL trả JSONB đã là đối tượng; chuẩn hóa về chuỗi như SQLite cho phần còn lại
    const rawList = store.list, rawGet = store.get;
    store.list = async c => (await rawList(c)).map(r => ({ id: r.id, data: JSON.stringify(r.data) }));
    store.get = async (c, id) => { const d = await rawGet(c, id); return d === undefined ? undefined : JSON.stringify(d); };
  } else {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(DB_FILE);
    db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
    store = {
      kind: 'SQLite',
      list: async c => db.prepare(`SELECT id,data FROM ${c}`).all(),
      get: async (c, id) => db.prepare(`SELECT data FROM ${c} WHERE id=?`).get(id)?.data,
      put: async (c, id, d, now) => db.prepare(`INSERT INTO ${c} (id,data,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data, updated_at=excluded.updated_at`).run(id, JSON.stringify(d), now),
      del: async (c, id) => db.prepare(`DELETE FROM ${c} WHERE id=?`).run(id),
      count: async c => db.prepare(`SELECT COUNT(*) n FROM ${c}`).get().n,
      sessGet: async t => db.prepare('SELECT ma,het_han FROM phien WHERE token=?').get(t),
      sessPut: async (t, ma, h) => db.prepare('INSERT INTO phien (token,ma,het_han) VALUES (?,?,?)').run(t, ma, h),
      sessDel: async t => db.prepare('DELETE FROM phien WHERE token=?').run(t),
      begin: async () => db.exec('BEGIN'), commit: async () => db.exec('COMMIT'),
    };
  }
  if ((await store.count('nguoi_dung')) === 0) {
    const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
    const now = new Date().toISOString();
    await store.begin();
    for (const c of COLS) for (const [id, d] of Object.entries(seed[c] || {})) await store.put(c, id, d, now);
    await store.commit();
    console.log('Đã nạp dữ liệu mẫu.');
  }
}

// ---- Liên kết giữa các bảng (khóa ngoại): [trường, bảng đích] ----
const FK = {
  nguoi_dung: [['don_vi_id', 'don_vi']],
  thong_bao: [['nguoi_tao', 'nguoi_dung'], ['don_vi_id', 'don_vi']],
  su_kien: [['nguon_tb', 'thong_bao'], ['ma_nd', 'nguoi_dung']],
  da_doc: [['tb', 'thong_bao'], ['ma', 'nguoi_dung']],
  doan_van: [['tai_lieu_id', 'tai_lieu']],
  hoi_dap: [['ma_nd', 'nguoi_dung']],
  gop_y: [['ma_nd', 'nguoi_dung'], ['don_vi_xu_ly', 'don_vi'], ['nguoi_xu_ly', 'nguoi_dung'], ['lien_quan_id', null]],
  nhat_ky: [['doi_tuong_id', null]],
};
// Xóa một bản ghi: bảng con bị xóa theo (cascade) hoặc chặn nếu còn được tham chiếu
const CASCADE = { thong_bao: ['su_kien', 'da_doc'], tai_lieu: ['doan_van'] };
const LOAI_BANG = { tai_lieu: 'tai_lieu', thong_bao: 'thong_bao', doan_van: 'doan_van', hoi_dap: 'hoi_dap', nguoi_dung: 'nguoi_dung', don_vi: 'don_vi', gop_y: 'gop_y', su_kien: 'su_kien' };
async function fkError(col, doc) {
  for (const [f, target] of FK[col] || []) {
    const v = doc[f]; if (v === undefined || v === null || v === '') continue;
    const t = target || LOAI_BANG[doc[f === 'lien_quan_id' ? 'lien_quan_loai' : 'doi_tuong_loai']];
    if (!t) continue;
    if (!(await store.get(t, String(v)))) return `Liên kết không hợp lệ: "${f}" = ${v} không tồn tại trong bảng ${t}.`;
  }
  return null;
}
async function refsTo(col, id) { // các bản ghi đang trỏ tới (col,id)
  const out = [];
  for (const [c, fks] of Object.entries(FK)) for (const [f, target] of fks) {
    if (target !== col) continue;
    for (const r of await store.list(c)) { const d = JSON.parse(r.data); if (String(d[f]) === String(id)) out.push({ c, id: r.id }); }
  }
  return out;
}
async function migrate() { // bổ sung liên kết cho dữ liệu cũ; chạy lại nhiều lần vẫn an toàn
  const now = new Date().toISOString();
  const DV = { dv_dt: 'Phòng Đào tạo', dv_ctsv: 'Phòng Công tác sinh viên', dv_kh: 'Phòng Kế hoạch – Tài chính', dv_hc: 'Phòng Hành chính – Quản trị', dv_vien: 'Viện ĐTCLC' };
  for (const [id, ten] of Object.entries(DV)) if (!(await store.get('don_vi', id))) await store.put('don_vi', id, { ten, loai: id === 'dv_vien' ? 'vien' : 'phong' }, now);
  const byName = {}; for (const r of await store.list('don_vi')) byName[JSON.parse(r.data).ten] = r.id;
  const slug = t => 'dv_' + t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const unit = async ten => { if (!ten) return null; if (!byName[ten]) { byName[ten] = slug(ten); await store.put('don_vi', byName[ten], { ten, loai: 'phong' }, now); } return byName[ten]; };
  for (const col of ['nguoi_dung', 'thong_bao']) for (const r of await store.list(col)) {
    const d = JSON.parse(r.data); if (d.don_vi_id !== undefined) continue;
    d.don_vi_id = await unit(d.don_vi); await store.put(col, r.id, d, now);
  }
  const TOPIC = { 'Cơ sở vật chất': 'dv_hc', 'Đào tạo': 'dv_dt', 'Giảng dạy': 'dv_dt', 'Học phí': 'dv_kh', 'Hỗ trợ sinh viên': 'dv_ctsv', 'Khác': 'dv_vien' };
  for (const r of await store.list('gop_y')) {
    const d = JSON.parse(r.data); if (d.don_vi_xu_ly !== undefined) continue;
    d.don_vi_xu_ly = TOPIC[d.chu_de] || 'dv_vien'; d.nguoi_xu_ly = d.nguoi_xu_ly || null; d.lien_quan_loai = null; d.lien_quan_id = null;
    await store.put('gop_y', r.id, d, now);
  }
  const tb = {}, tl = {};
  for (const r of await store.list('thong_bao')) tb[JSON.parse(r.data).tieu_de] = r.id;
  for (const r of await store.list('tai_lieu')) tl[JSON.parse(r.data).ten] = r.id;
  for (const r of await store.list('nhat_ky')) {
    const d = JSON.parse(r.data); if (d.doi_tuong_id !== undefined) continue;
    if (tb[d.doi_tuong]) { d.doi_tuong_loai = 'thong_bao'; d.doi_tuong_id = tb[d.doi_tuong]; }
    else if (tl[d.doi_tuong]) { d.doi_tuong_loai = 'tai_lieu'; d.doi_tuong_id = tl[d.doi_tuong]; }
    else if (/^(SV|CB|QT)/.test(d.doi_tuong || '') && await store.get('nguoi_dung', d.doi_tuong)) { d.doi_tuong_loai = 'nguoi_dung'; d.doi_tuong_id = d.doi_tuong; }
    else { d.doi_tuong_loai = null; d.doi_tuong_id = null; }
    await store.put('nhat_ky', r.id, d, now);
  }
}

// ---- Phân quyền theo vai trò ----
const SV = 'sinh_vien', CB = 'can_bo', QT = 'quan_tri', STAFF = [CB, QT];
const CAN_WRITE = { // bảng -> vai trò được ghi
  nguoi_dung: [QT], don_vi: [QT], thong_bao: STAFF, su_kien: STAFF, tai_lieu: STAFF, doan_van: STAFF,
  da_doc: [SV, CB, QT], hoi_dap: [SV, CB, QT], gop_y: [SV, CB, QT], nhat_ky: [SV, CB, QT],
};
function readFilter(col, user, codes, doc) {
  if (STAFF.includes(user.vai_tro)) return true;
  if (col === 'nguoi_dung') return true; // mk_hash luôn bị lọc khi trả về
  if (col === 'nhat_ky') return false;
  if (col === 'gop_y') return doc.ma_nd === user.ma || codes.includes(doc.ma_theo_doi);
  if (col === 'hoi_dap' || col === 'da_doc') return (doc.ma_nd || doc.ma) === user.ma;
  if (col === 'su_kien') return !doc.ma_nd || doc.ma_nd === user.ma;
  return true;
}
const clean = (col, d) => { if (col === 'nguoi_dung') { const { mk_hash, ...r } = d; return r; } return d; };

// ---- Phiên đăng nhập, giới hạn thử mật khẩu ----
const fails = new Map(), regs = new Map();
const sessionOf = async req => {
  const m = /(?:^|;\s*)vm_sid=([a-f0-9]+)/.exec(req.headers.cookie || ''); if (!m) return null;
  const r = await store.sessGet(m[1]);
  if (!r || Number(r.het_han) < Date.now()) return null;
  const u = await store.get('nguoi_dung', r.ma); if (!u) return null;
  return { token: m[1], user: JSON.parse(u) };
};
const clients = new Set();
const broadcast = col => clients.forEach(res => res.write(`data: ${col}\n\n`));
const json = (res, code, obj, h = {}) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...h }); res.end(JSON.stringify(obj)); };
const body = req => new Promise((ok, no) => { let b = ''; req.on('data', c => { b += c; if (b.length > 1e6) { req.destroy(); no(new Error('quá lớn')); } }); req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { no(e); } }); });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'); const p = url.pathname;
    if (!p.startsWith('/api/')) { // tệp tĩnh
      const f = path.join(__dirname, 'public', p === '/' ? 'index.html' : path.normalize(p).replace(/^(\.\.[\/\\])+/, ''));
      if (!f.startsWith(path.join(__dirname, 'public')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); return fs.createReadStream(f).pipe(res);
    }
    if (p === '/api/login' && req.method === 'POST') {
      const { ma = '', mk = '' } = await body(req); const id = String(ma).trim().toUpperCase();
      const f = fails.get(id) || { n: 0, t: 0 };
      if (f.n >= 5 && Date.now() - f.t < 60000) return json(res, 429, { error: 'Thử sai quá nhiều lần, hãy đợi 1 phút.' });
      const row = await store.get('nguoi_dung', id); const u = row && JSON.parse(row);
      const h = crypto.createHash('sha256').update(id + ':' + mk).digest('hex');
      if (!u || u.mk_hash !== h) { fails.set(id, { n: f.n + 1, t: Date.now() }); return json(res, 401, { error: 'Mã hoặc mật khẩu chưa đúng.' }); }
      fails.delete(id);
      const token = crypto.randomBytes(24).toString('hex');
      await store.sessPut(token, id, Date.now() + 7 * 864e5);
      return json(res, 200, { id }, { 'Set-Cookie': `vm_sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 86400}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` });
    }
    if (p === '/api/config') return json(res, 200, { needCode: !!process.env.REGISTER_CODE });
    if (p === '/api/register' && req.method === 'POST') {
      const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;
      const r = regs.get(ip) || { n: 0, t: Date.now() };
      if (Date.now() - r.t > 36e5) { r.n = 0; r.t = Date.now(); }
      if (r.n >= 10) return json(res, 429, { error: 'Đăng ký quá nhiều lần, hãy thử lại sau.' });
      const b = await body(req);
      const ma = String(b.ma || '').trim().toUpperCase(), ten = String(b.ho_ten || '').trim().replace(/\s+/g, ' '), mk = String(b.mk || '');
      if (process.env.REGISTER_CODE && String(b.ma_moi || '').trim() !== process.env.REGISTER_CODE) return json(res, 403, { error: 'Mã mời chưa đúng.' });
      if (!/^[A-Z0-9]{3,20}$/.test(ma)) return json(res, 400, { error: 'Mã chỉ gồm chữ và số, từ 3 đến 20 ký tự.' });
      if (ten.length < 2 || ten.length > 80) return json(res, 400, { error: 'Họ tên từ 2 đến 80 ký tự.' });
      if (mk.length < 6 || mk.length > 100) return json(res, 400, { error: 'Mật khẩu cần ít nhất 6 ký tự.' });
      if (await store.get('nguoi_dung', ma)) { regs.set(ip, { n: r.n + 1, t: r.t }); return json(res, 409, { error: 'Mã này đã có tài khoản. Hãy đăng nhập hoặc nhờ quản trị đặt lại mật khẩu.' }); }
      const lim = (v, n) => (v ? String(v).trim().slice(0, n) : null) || null;
      const email = lim(b.email, 80);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(res, 400, { error: 'Email chưa đúng định dạng.' });
      const doc = { ma, ho_ten: ten, vai_tro: 'sinh_vien', lop: lim(b.lop, 30)?.toUpperCase() || null, khoa: lim(b.khoa, 30)?.toUpperCase() || null, email, don_vi: 'Viện ĐTCLC', don_vi_id: 'dv_vien',
        mk_hash: crypto.createHash('sha256').update(ma + ':' + mk).digest('hex'), gio_yen_lang: { bat: false, tu: '22:00', den: '06:00' } };
      const now = new Date().toISOString();
      await store.put('nguoi_dung', ma, doc, now);
      await store.put('nhat_ky', 'nk_' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex'), { ma, ho_ten: ten, hanh_dong: 'Tự đăng ký tài khoản', doi_tuong: ma, luc: now }, now);
      regs.set(ip, { n: r.n + 1, t: r.t });
      const token = crypto.randomBytes(24).toString('hex');
      await store.sessPut(token, ma, Date.now() + 7 * 864e5);
      broadcast('nguoi_dung'); broadcast('nhat_ky');
      return json(res, 200, { id: ma }, { 'Set-Cookie': `vm_sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 86400}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` });
    }
    if (p === '/api/logout' && req.method === 'POST') {
      const s = await sessionOf(req); if (s) await store.sessDel(s.token);
      return json(res, 200, { ok: true }, { 'Set-Cookie': 'vm_sid=; HttpOnly; Path=/; Max-Age=0' });
    }
    const s = await sessionOf(req); if (!s) return json(res, 401, { error: 'Chưa đăng nhập.' });
    if (p === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(': ok\n\n'); clients.add(res); req.on('close', () => clients.delete(res)); return;
    }
    const m = /^\/api\/c\/([a-z_]+)(?:\/([^\/]+))?$/.exec(p);
    if (!m || !COLS.includes(m[1])) return json(res, 404, { error: 'Không tìm thấy.' });
    const col = m[1], id = m[2] && decodeURIComponent(m[2]), user = s.user;
    if (req.method === 'GET' && !id) {
      let codes = []; try { codes = JSON.parse(req.headers['x-codes'] || '[]'); } catch (e) {}
      const docs = (await store.list(col)).map(r => ({ id: r.id, data: JSON.parse(r.data) })).filter(r => readFilter(col, user, codes, r.data)).map(r => ({ id: r.id, data: clean(col, r.data) }));
      return json(res, 200, { docs });
    }
    if (!id) return json(res, 405, { error: 'Sai phương thức.' });
    if (!['PUT', 'PATCH', 'DELETE'].includes(req.method)) return json(res, 405, { error: 'Sai phương thức.' });
    if (!CAN_WRITE[col].includes(user.vai_tro)) return json(res, 403, { error: 'Vai trò của bạn không được ghi bảng này.' });
    if (req.method === 'DELETE') {
      const casc = CASCADE[col] || [];
      const refs = (await refsTo(col, id)).filter(x => !casc.includes(x.c));
      if (refs.length) return json(res, 409, { error: `Không xóa được: còn ${refs.length} bản ghi liên kết (${[...new Set(refs.map(x => x.c))].join(', ')}).` });
      for (const [c, fks] of Object.entries(FK)) if (casc.includes(c)) for (const [f, t] of fks) if (t === col) for (const r of await store.list(c)) if (String(JSON.parse(r.data)[f]) === String(id)) { await store.del(c, r.id); broadcast(c); }
      await store.del(col, id); broadcast(col); return json(res, 200, { ok: true });
    }
    const data = await body(req); const now = new Date().toISOString();
    if (req.method === 'PUT') {
      const old = await store.get(col, id); if (col === 'nguoi_dung' && old && !data.mk_hash) data.mk_hash = JSON.parse(old).mk_hash;
      const fe = await fkError(col, data); if (fe) return json(res, 400, { error: fe });
      await store.put(col, id, data, now);
    } else {
      const old = await store.get(col, id); if (!old) return json(res, 404, { error: 'Không có bản ghi để cập nhật.' });
      const merged = { ...JSON.parse(old), ...data }; const fe = await fkError(col, merged); if (fe) return json(res, 400, { error: fe });
      await store.put(col, id, merged, now);
    }
    broadcast(col); return json(res, 200, { ok: true });
  } catch (e) { console.error(e); json(res, 500, { error: 'Lỗi máy chủ.' }); }
});
initStore().then(migrate).then(() => server.listen(PORT, () => console.log(`Chạy tại http://localhost:${PORT} (CSDL: ${store.kind})`))).catch(e => { console.error('Không khởi động được:', e); process.exit(1); });
