// Crevia — chạy trên máy: npm start
//  • Không có biến môi trường → dữ liệu lưu trong data/ (Postgres nhúng PGlite + thư mục ảnh), không cần mạng.
//  • Có DATABASE_URL / SUPABASE_URL… (vd: node --env-file=.env.local server.js) → dùng chung Supabase với bản trên Vercel.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { createApp } = require('./handler');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
const PUBLIC = path.join(__dirname, 'public');

// dataDir: nơi lưu dữ liệu khi không dùng Supabase. pgPath: 'memory://' để test.
// apify/ai: bản giả cho test Crevia Insight (bỏ trống = gọi Apify/Claude thật nếu có khóa)
async function createServer({ dataDir = process.env.DATA_DIR || path.join(__dirname, 'data'), pgPath, apify, ai, pushSend } = {}) {
  const cloudDb = !!(process.env.DATABASE_URL || process.env.POSTGRES_URL) && !pgPath;
  const cloudImages = !!process.env.SUPABASE_URL && cloudDb;
  fs.mkdirSync(dataDir, { recursive: true });
  const app = await createApp({
    pgPath: cloudDb ? undefined : pgPath || path.join(dataDir, 'pg'),
    uploadsDir: cloudImages ? undefined : path.join(dataDir, 'uploads'),
    apify, ai, pushSend,
  });

  const server = http.createServer(async (req, res) => {
    if (await app.handle(req, res)) return;
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
    const file = path.normalize(path.join(PUBLIC, p === '/' ? 'index.html' : p));
    if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Không được phép truy cập'); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Không tìm thấy trang'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(data);
    });
  });
  server.app = app;
  server.on('close', () => app.close()); // đóng database khi tắt server
  return server;
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 5173;
  const HOST = process.env.HOST || '0.0.0.0'; // 0.0.0.0 = điện thoại cùng Wi-Fi mở được; đặt HOST=127.0.0.1 để chỉ dùng trên máy này
  createServer().then(server => server.listen(PORT, HOST, () => {
    // Nhắc hẹn giao: từ 7:00 sáng (giờ Việt Nam) gửi một lần mỗi ngày; kiểm tra mỗi 30 phút
    const tick = () => { if (new Date(Date.now() + 7 * 3600e3).getUTCHours() >= 7) server.app.reminder.run().catch(e => console.error('Nhắc hẹn giao lỗi:', e.message)); };
    tick(); setInterval(tick, 30 * 60e3).unref();
    console.log(`\n  Crevia đang chạy (dữ liệu: ${server.app.sql.kind === 'supabase' ? 'Supabase' : 'trên máy, thư mục data/'})`);
    console.log(`  • Trên máy này:   http://localhost:${PORT}`);
    if (HOST === '0.0.0.0') for (const nets of Object.values(os.networkInterfaces()))
      for (const n of nets || []) if (n.family === 'IPv4' && !n.internal) console.log(`  • Trên điện thoại: http://${n.address}:${PORT}`);
    console.log('');
  })).catch(e => { console.error('Không khởi động được:', e.message); process.exit(1); });
}

module.exports = { createServer };
