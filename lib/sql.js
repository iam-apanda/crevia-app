// Kết nối Postgres dùng chung cho cả app.
//  • Có DATABASE_URL (hoặc POSTGRES_URL do tích hợp Supabase trên Vercel tạo) → Supabase.
//  • Không có → PGlite: Postgres nhúng chạy ngay trong Node, lưu ở data/pg (hoặc 'memory://' khi test).
// Cả hai đều trả về cùng một giao diện:
//   query(sql, params) → mảng dòng       exec(sql) → chạy nhiều câu lệnh không tham số
//   tx(async t => …)   → transaction, t có query/exec như trên        close()
// Câu SQL viết với dấu ? cho tham số; adapter tự đổi thành $1, $2…

const toPg = s => { let i = 0; return s.replace(/\?/g, () => '$' + (++i)); };

async function openSql({ url = process.env.DATABASE_URL || process.env.POSTGRES_URL, pgPath } = {}) {
  if (url && !pgPath) {
    const mod = require('postgres'); const postgres = mod.default || mod; // bản 4 là ES module
    // Bỏ các tham số lạ trên URL (vd ?supa=base-pooler.x của Supabase); SSL bật riêng bên dưới
    const u = new URL(url); const local = /^(localhost|127\.0\.0\.1)$/.test(u.hostname); u.search = '';
    const sql = postgres(u.toString(), {
      prepare: false,          // bắt buộc với pooler chế độ transaction của Supabase (cổng 6543)
      max: 1, idle_timeout: 20, connect_timeout: 15,
      ssl: local ? false : 'require',
      onnotice: () => {},
    });
    const wrap = s => ({ query: (q, p = []) => s.unsafe(toPg(q), p), exec: q => s.unsafe(q) });
    return { kind: 'supabase', ...wrap(sql), tx: fn => sql.begin(s => fn(wrap(s))), close: () => sql.end({ timeout: 5 }) };
  }
  const { PGlite } = require('@electric-sql/pglite');
  const db = new PGlite(pgPath || 'memory://');
  await db.waitReady;
  const wrap = d => ({ query: async (q, p = []) => (await d.query(toPg(q), p)).rows, exec: q => d.exec(q) });
  return { kind: 'pglite', ...wrap(db), tx: fn => db.transaction(t => fn(wrap(t))), close: () => db.close() };
}

module.exports = { openSql };
