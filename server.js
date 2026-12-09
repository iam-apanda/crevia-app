// Kho Nhà Làm — server localhost. Chạy: node server.js
// Không phụ thuộc thư viện ngoài: chỉ dùng http + node:sqlite có sẵn trong Node 22.13+.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { openDb, HttpError } = require('./db');
const { createAuth } = require('./auth');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
const MAX_BODY = 12 * 1024 * 1024; // đủ cho 1 ảnh đã nén + dữ liệu
const COOKIE = 'knl_sid';

function createServer({ dataDir = path.join(__dirname, 'data') } = {}) {
  const store = openDb(dataDir);
  const auth = createAuth(store.db);
  const PUBLIC = path.join(__dirname, 'public');

  const setSession = (ctx, token) => ctx.headers['Set-Cookie'] =
    `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${auth.SESSION_DAYS * 86400}`;
  const clearSession = ctx => ctx.headers['Set-Cookie'] = `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;

  // [method, pattern, handler(params, body, ctx), public?]  — route không public thì cần đăng nhập
  const PUBLIC_ROUTE = true;
  const routes = [
    /* ---- đăng nhập ---- */
    ['GET', '/api/auth/status', (p, b, ctx) => {
      const prof = store.state().profile;
      return { setup: auth.needsSetup(), user: ctx.user, members: auth.members(), brand: { name: prof.name, theme: prof.theme, festival: prof.festival } };
    }, PUBLIC_ROUTE],
    ['POST', '/api/auth/setup', (p, b, ctx) => { const r = auth.setup(b); setSession(ctx, r.token); return { user: r.user }; }, PUBLIC_ROUTE],
    ['POST', '/api/auth/login', (p, b, ctx) => { const r = auth.login(b, ctx.ip); setSession(ctx, r.token); return { user: r.user }; }, PUBLIC_ROUTE],
    ['POST', '/api/auth/logout', (p, b, ctx) => { auth.logout(ctx.token); clearSession(ctx); }, PUBLIC_ROUTE],
    ['PUT', '/api/auth/pin', (p, b, ctx) => auth.changeOwnPin(ctx.user, b, ctx.token)],

    /* ---- thành viên (thêm/sửa/xóa: chỉ chủ xưởng) ---- */
    ['POST', '/api/members', (p, b, ctx) => auth.addMember(ctx.user, b)],
    ['PUT', '/api/members/:id', (p, b, ctx) => auth.updateMember(ctx.user, p.id, b)],
    ['DELETE', '/api/members/:id', (p, b, ctx) => auth.removeMember(ctx.user, p.id)],

    /* ---- dữ liệu ---- */
    ['GET', '/api/state', (p, b, ctx) => ({ ...store.state(), me: ctx.user, members: auth.members() })],
    ['GET', '/api/export', () => store.exportAll()],
    ['POST', '/api/seed', () => store.seed()],
    ['PUT', '/api/profile', (p, b) => store.updateProfile(b)],

    ['POST', '/api/stores', (p, b) => ({ id: store.createStore(b) })],
    ['PUT', '/api/stores/:id', (p, b) => store.updateStore(p.id, b)],
    ['DELETE', '/api/stores/:id', p => store.deleteStore(p.id)],

    ['POST', '/api/materials', (p, b) => store.createMaterial(b)],
    ['POST', '/api/materials/import', (p, b) => store.importMaterials(b.rows)],
    ['PUT', '/api/materials/:id', (p, b) => store.updateMaterial(p.id, b)],
    ['DELETE', '/api/materials/:id', p => store.deleteMaterial(p.id)],
    ['POST', '/api/materials/:id/adjust', (p, b) => store.adjustMaterial(p.id, b.delta)],

    ['POST', '/api/products', (p, b) => store.createProduct(b)],
    ['PUT', '/api/products/:id', (p, b) => store.updateProduct(p.id, b)],
    ['DELETE', '/api/products/:id', p => store.deleteProduct(p.id)],
    ['POST', '/api/products/:id/make', (p, b) => store.makeProduct(p.id, b.n)],

    ['POST', '/api/receipts', (p, b) => store.createReceipt(b)],
    ['DELETE', '/api/receipts/:id', p => store.deleteReceipt(p.id)],

    ['POST', '/api/logs/:id/like', p => store.toggleLike(p.id)],

    ['PUT', '/api/plan', (p, b) => store.setPlan(b.plan ?? null)],
    ['POST', '/api/plan/done', (p, b) => store.planDone(Number(b.day), Number(b.idx))],
  ].map(([m, pat, fn, isPublic = false]) => {
    const keys = [];
    const re = new RegExp('^' + pat.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '$');
    return { m, re, keys, fn, isPublic };
  });

  const send = (res, status, body, type = 'application/json; charset=utf-8', extra = {}) => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra });
    res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };

  const readBody = req => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { reject(new HttpError(413, 'Dữ liệu gửi lên quá lớn')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'JSON không hợp lệ')); }
    });
    req.on('error', reject);
  });

  const cookieToken = req => {
    const m = /(?:^|;\s*)knl_sid=([^;]+)/.exec(req.headers.cookie || '');
    return m ? m[1] : null;
  };

  function serveFile(res, file, extra = {}) {
    fs.readFile(file, (err, data) => {
      if (err) return send(res, 404, 'Not found', 'text/plain');
      send(res, 200, data, TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', extra);
    });
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const p = decodeURIComponent(url.pathname);
    const token = cookieToken(req);
    const ctx = { token, user: auth.session(token), ip: req.socket.remoteAddress || '', headers: {} };
    try {
      if (p.startsWith('/api/')) {
        for (const r of routes) {
          const m = r.m === req.method && r.re.exec(p);
          if (!m) continue;
          if (!r.isPublic && !ctx.user) throw new HttpError(401, 'Phiên đăng nhập đã hết, hãy đăng nhập lại');
          // Chống gửi form giả từ trang web khác: mọi thao tác ghi phải là JSON
          if (req.method !== 'GET' && !/^application\/json\b/.test(req.headers['content-type'] || '')) throw new HttpError(415, 'Yêu cầu phải gửi dạng JSON');
          const params = Object.fromEntries(r.keys.map((k, i) => [k, m[i + 1]]));
          const body = req.method === 'GET' ? {} : await readBody(req);
          const out = store.as(ctx.user?.id ?? null, () => r.fn(params, body, ctx)) ?? { ok: true };
          if (p === '/api/export') ctx.headers['Content-Disposition'] = `attachment; filename="kho-nha-lam-${new Date().toISOString().slice(0, 10)}.json"`;
          return send(res, 200, out, undefined, ctx.headers);
        }
        return send(res, 404, { error: 'API không tồn tại' });
      }
      if (req.method !== 'GET') return send(res, 405, 'Method not allowed', 'text/plain');
      // Ảnh đã tải lên (hóa đơn, nguyên liệu…): chỉ thành viên đã đăng nhập mới xem được
      if (p.startsWith('/uploads/')) {
        if (!ctx.user) return send(res, 401, 'Cần đăng nhập', 'text/plain');
        return serveFile(res, path.join(store.uploads, path.basename(p)), { 'Cache-Control': 'private, max-age=31536000, immutable' });
      }
      const file = path.normalize(path.join(PUBLIC, p === '/' ? 'index.html' : p));
      if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'Forbidden', 'text/plain');
      return serveFile(res, file);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      if (status === 401 && ctx.token && !ctx.user) clearSession(ctx);
      return send(res, status, { error: status === 500 ? 'Lỗi máy chủ, thử lại sau' : e.message }, undefined, ctx.headers);
    }
  });
  server.on('close', () => store.db.close()); // đóng database khi tắt server
  return server;
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 5173;
  const HOST = process.env.HOST || '0.0.0.0'; // 0.0.0.0 = điện thoại cùng Wi-Fi mở được; đặt HOST=127.0.0.1 để chỉ dùng trên máy này
  createServer({ dataDir: process.env.DATA_DIR || path.join(__dirname, 'data') }).listen(PORT, HOST, () => {
    console.log(`\n  Kho Nhà Làm đang chạy`);
    console.log(`  • Trên máy này:   http://localhost:${PORT}`);
    if (HOST === '0.0.0.0') for (const nets of Object.values(os.networkInterfaces()))
      for (const n of nets || []) if (n.family === 'IPv4' && !n.internal) console.log(`  • Trên điện thoại: http://${n.address}:${PORT}`);
    console.log('');
  });
}

module.exports = { createServer };
