// Nơi lưu ảnh (hóa đơn, nguyên liệu, thành phẩm, cover, avatar).
//  • Có SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY → Supabase Storage, bucket riêng tư (chỉ server đọc/ghi).
//  • Không có → thư mục data/uploads trên máy.
// Ảnh luôn được phục vụ qua /api/uploads/<tên> sau khi kiểm tra đăng nhập.
const fs = require('fs');
const path = require('path');

// Tên bucket đặt từ khi app còn tên cũ; giữ nguyên để không phải chuyển lại ảnh
const BUCKET = process.env.SUPABASE_BUCKET || 'kho-nha-lam';
const SAFE_NAME = /^[a-z0-9_]+\.(jpg|png|webp|gif)$/;

function supabaseStorage(base, key) {
  base = base.replace(/\/+$/, '');
  // Khóa kiểu cũ (JWT, bắt đầu bằng eyJ) gửi cả Authorization; khóa mới (sb_secret_…) chỉ cần apikey
  const headers = (extra = {}) => ({ apikey: key, ...(key.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}), ...extra });
  let ready = null;
  const ensureBucket = () => ready ||= fetch(`${base}/storage/v1/bucket`, {
    method: 'POST', headers: headers({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }),
  }).then(async r => { // đã có bucket thì Supabase trả lỗi "already exists": bỏ qua
    if (!r.ok && !/exist/i.test(await r.text())) { ready = null; throw new Error('Không tạo được bucket lưu ảnh'); }
  });
  return {
    kind: 'supabase',
    async put(name, buf, type) {
      await ensureBucket();
      const r = await fetch(`${base}/storage/v1/object/${BUCKET}/${name}`, { method: 'POST', headers: headers({ 'Content-Type': type, 'x-upsert': 'true' }), body: buf });
      if (!r.ok) throw new Error('Lưu ảnh thất bại: ' + r.status);
    },
    async get(name) {
      const r = await fetch(`${base}/storage/v1/object/${BUCKET}/${name}`, { headers: headers() });
      if (!r.ok) return null;
      return { body: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') || 'application/octet-stream' };
    },
    async remove(name) {
      await fetch(`${base}/storage/v1/object/${BUCKET}`, { method: 'DELETE', headers: headers({ 'Content-Type': 'application/json' }), body: JSON.stringify({ prefixes: [name] }) }).catch(() => {});
    },
  };
}

function diskStorage(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
  return {
    kind: 'disk', dir,
    put: async (name, buf) => fs.promises.writeFile(path.join(dir, name), buf),
    get: async name => {
      try { return { body: await fs.promises.readFile(path.join(dir, name)), type: TYPES[name.split('.').pop()] }; }
      catch { return null; }
    },
    remove: async name => fs.promises.rm(path.join(dir, name), { force: true }),
  };
}

function openImages({ dir } = {}) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  const s = url && key && !dir ? supabaseStorage(url, key) : diskStorage(dir || path.join(__dirname, '..', 'data', 'uploads'));
  // Đường dẫn ảnh lưu trong DB: /api/uploads/<tên>. Ảnh cũ từ bản chạy trên máy có dạng /uploads/<tên>.
  const nameOf = u => { const n = typeof u === 'string' && /^\/(?:api\/)?uploads\/([^/]+)$/.exec(u)?.[1]; return n && SAFE_NAME.test(n) ? n : null; };
  return { ...s, SAFE_NAME, nameOf, urlOf: name => `/api/uploads/${name}` };
}

module.exports = { openImages };
