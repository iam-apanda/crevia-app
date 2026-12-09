// Chuyển dữ liệu từ bản cũ (SQLite: data/app.db + data/uploads) sang database mới.
//   Sang database trên máy (data/pg):      npm run import:sqlite
//   Sang Supabase (bản chạy trên Vercel):  node --env-file=.env.local scripts/import-sqlite.js
// Chỉ chạy khi database đích còn trống (chưa có thành viên nào), để không ghi đè dữ liệu đang dùng.
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const { openSql } = require('../lib/sql');
const { openImages } = require('../lib/images');
const { migrate } = require('../db');

const DATA = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const OLD_DB = path.join(DATA, 'app.db'), OLD_UPLOADS = path.join(DATA, 'uploads');

(async () => {
  if (!fs.existsSync(OLD_DB)) { console.log(`Không thấy ${OLD_DB}: không có dữ liệu cũ để chuyển.`); return; }
  const cloud = !!(process.env.DATABASE_URL || process.env.POSTGRES_URL);
  const sql = await openSql({ pgPath: cloud ? undefined : path.join(DATA, 'pg') });
  const images = openImages({ dir: process.env.SUPABASE_URL && cloud ? undefined : OLD_UPLOADS });
  await migrate(sql);
  try {
    const [{ c }] = await sql.query('SELECT COUNT(*)::int AS c FROM users');
    if (c) { console.log('Database đích đã có dữ liệu: dừng lại, không ghi đè.'); return; }
    const old = new DatabaseSync(OLD_DB, { readOnly: true });
    const has = t => !!old.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t);
    const rows = t => has(t) ? old.prepare(`SELECT * FROM ${t}`).all() : [];

    // Ảnh: tải lên nơi lưu mới, đổi đường dẫn /uploads/x → /api/uploads/x
    const moved = new Map();
    const photo = async p => {
      const name = images.nameOf(p); if (!name) return null;
      if (!moved.has(name)) {
        const f = path.join(OLD_UPLOADS, name);
        if (!fs.existsSync(f)) { moved.set(name, null); console.warn('  thiếu ảnh', name); }
        else {
          const type = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' }[name.split('.').pop()];
          if (images.kind === 'supabase') await images.put(name, fs.readFileSync(f), type);
          moved.set(name, images.urlOf(name));
        }
      }
      return moved.get(name);
    };

    // Chép đúng các cột mà cả bảng cũ lẫn bảng mới đều có
    const copy = async (t, rowsIn, fix = r => r) => {
      const cols = (await sql.query('SELECT column_name FROM information_schema.columns WHERE table_name=?', [t])).map(r => r.column_name);
      let n = 0;
      for (const raw of rowsIn) {
        const r = await fix({ ...raw }); const keys = Object.keys(r).filter(k => cols.includes(k) && !(t === 'receipt_items' && k === 'id'));
        await sql.query(`INSERT INTO ${t}(${keys.join(',')}) VALUES(${keys.map(() => '?').join(',')})`, keys.map(k => r[k]));
        n++;
      }
      console.log(`  ${t}: ${n}`);
    };

    await sql.tx(async () => {}); // kiểm tra kết nối
    await copy('users', rows('users'));
    await copy('stores', rows('stores'));
    await copy('materials', rows('materials'), async r => ({ ...r, photo: await photo(r.photo) }));
    await copy('products', rows('products'), async r => ({ ...r, photo: await photo(r.photo) }));
    await copy('recipe_items', rows('recipe_items'));
    await copy('receipts', rows('receipts'), async r => ({ ...r, photo: await photo(r.photo) }));
    await copy('receipt_items', rows('receipt_items'));
    await copy('logs', rows('logs'));
    await copy('log_likes', rows('log_likes'));
    await copy('settings', rows('settings'), async r => {
      if (r.key !== 'profile') return r;
      const p = JSON.parse(r.value); p.cover = await photo(p.cover); p.avatar = await photo(p.avatar);
      return { ...r, value: JSON.stringify(p) };
    });
    console.log(`Xong. Đã chuyển sang ${sql.kind === 'supabase' ? 'Supabase' : 'database trên máy (data/pg)'}. Phiên đăng nhập cũ không chuyển: mọi người đăng nhập lại bằng PIN cũ.`);
    console.log(`File cũ (data/app.db) vẫn giữ nguyên; xóa khi đã kiểm tra xong.`);
  } finally { await sql.close(); }
})().catch(e => { console.error('Lỗi:', e.message); process.exit(1); });
