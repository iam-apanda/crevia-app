// Xử lý mọi request /api/* (và ảnh). Dùng chung cho server chạy trên máy (server.js) và Vercel (api/index.js).
const os = require('os');
const QRCode = require('qrcode');
const { openSql } = require('./lib/sql');
const { openImages } = require('./lib/images');
const { openStore, migrate, HttpError } = require('./db');
const { createAuth } = require('./auth');

const MAX_BODY = 4 * 1024 * 1024; // Vercel giới hạn 4.5MB mỗi request; ảnh đã được thu nhỏ ở điện thoại
const COOKIE = 'knl_sid';

// opts: { pgPath, uploadsDir } để chạy trên máy/test; bỏ trống trên Vercel (đọc biến môi trường)
async function createApp(opts = {}) {
  const t0 = Date.now(), step = m => process.env.VERCEL && console.log(`[khởi động +${Date.now() - t0}ms] ${m}`);
  const sql = await openSql({ pgPath: opts.pgPath });
  step(`mở kết nối ${sql.where || sql.kind}`);
  try { await sql.query('select 1'); step('kết nối được'); await migrate(sql); step('tạo bảng xong'); }
  catch (e) { console.error(`Không kết nối/tạo bảng được (${sql.where || sql.kind}):`, e.code || '', e.message); await sql.close().catch(() => {}); throw e; }
  const images = openImages({ dir: opts.uploadsDir });
  const store = openStore(sql, images);
  const auth = createAuth(sql);

  const cookie = (ctx, value, maxAge) => ctx.headers['Set-Cookie'] =
    `${COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${ctx.https ? '; Secure' : ''}`;
  const setSession = (ctx, token) => cookie(ctx, token, auth.SESSION_DAYS * 86400);
  const clearSession = ctx => cookie(ctx, '', 0);

  // [method, pattern, handler(params, body, ctx, st), public?]  — route không public thì cần đăng nhập
  const PUBLIC_ROUTE = true;
  const routes = [
    /* ---- đăng nhập ---- */
    ['GET', '/api/auth/status', async (p, b, ctx) => {
      const [prof, setup, members] = await Promise.all([store.profile(), auth.needsSetup(), auth.members()]);
      return { setup, user: ctx.user, members, brand: { name: prof.name, theme: prof.theme, festival: prof.festival, avatar: prof.avatar || null } };
    }, PUBLIC_ROUTE],
    ['POST', '/api/auth/setup', async (p, b, ctx) => { const r = await auth.setup(b); setSession(ctx, r.token); return { user: r.user }; }, PUBLIC_ROUTE],
    ['POST', '/api/auth/login', async (p, b, ctx) => { const r = await auth.login(b, ctx.ip); setSession(ctx, r.token); return { user: r.user }; }, PUBLIC_ROUTE],
    // Mã QR đăng nhập trên điện thoại (giống app du lịch): mã nằm sau dấu # nên không bị ghi vào log máy chủ
    ['POST', '/api/auth/qr', async (p, b, ctx) => {
      const { token, expiresIn } = await auth.createQr(ctx.user);
      const url = `${phoneOrigin(ctx)}/#qr=${token}`;
      const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1C1C1E', light: '#FFFFFF' } });
      return { url, svg, expiresIn, host: new URL(url).host };
    }],
    ['POST', '/api/auth/qr/redeem', async (p, b, ctx) => { const r = await auth.redeemQr(b); setSession(ctx, r.token); return { user: r.user }; }, PUBLIC_ROUTE],
    ['POST', '/api/auth/logout', async (p, b, ctx) => { await auth.logout(ctx.token); clearSession(ctx); }, PUBLIC_ROUTE],
    ['PUT', '/api/auth/pin', (p, b, ctx) => auth.changeOwnPin(ctx.user, b, ctx.token)],

    /* ---- thành viên (thêm/sửa/xóa: chỉ chủ xưởng) ---- */
    ['POST', '/api/members', (p, b, ctx) => auth.addMember(ctx.user, b)],
    ['PUT', '/api/members/:id', (p, b, ctx) => auth.updateMember(ctx.user, p.id, b)],
    ['DELETE', '/api/members/:id', (p, b, ctx) => auth.removeMember(ctx.user, p.id)],

    /* ---- dữ liệu ---- */
    ['GET', '/api/state', async (p, b, ctx, st) => {
      const [s, members] = await Promise.all([st.state(), auth.members()]);
      return { ...s, me: ctx.user, members };
    }],
    ['GET', '/api/export', (p, b, ctx, st) => {
      ctx.headers['Content-Disposition'] = `attachment; filename="crevia-${new Date().toISOString().slice(0, 10)}.json"`;
      return st.exportAll();
    }],
    ['POST', '/api/seed', (p, b, ctx, st) => st.seed()],
    ['PUT', '/api/profile', (p, b, ctx, st) => st.updateProfile(b)],

    ['POST', '/api/stores', async (p, b, ctx, st) => ({ id: await st.createStore(b) })],
    ['PUT', '/api/stores/:id', (p, b, ctx, st) => st.updateStore(p.id, b)],
    ['DELETE', '/api/stores/:id', (p, b, ctx, st) => st.deleteStore(p.id)],

    ['POST', '/api/materials', (p, b, ctx, st) => st.createMaterial(b)],
    ['POST', '/api/materials/import', (p, b, ctx, st) => st.importMaterials(b.rows)],
    ['PUT', '/api/materials/:id', (p, b, ctx, st) => st.updateMaterial(p.id, b)],
    ['DELETE', '/api/materials/:id', (p, b, ctx, st) => st.deleteMaterial(p.id)],
    ['POST', '/api/materials/:id/adjust', (p, b, ctx, st) => st.adjustMaterial(p.id, b.delta)],

    ['POST', '/api/products', (p, b, ctx, st) => st.createProduct(b)],
    ['PUT', '/api/products/:id', (p, b, ctx, st) => st.updateProduct(p.id, b)],
    ['DELETE', '/api/products/:id', (p, b, ctx, st) => st.deleteProduct(p.id)],
    ['POST', '/api/products/:id/make', (p, b, ctx, st) => st.makeProduct(p.id, b.n)],

    ['POST', '/api/receipts', (p, b, ctx, st) => st.createReceipt(b)],
    ['DELETE', '/api/receipts/:id', (p, b, ctx, st) => st.deleteReceipt(p.id)],

    ['POST', '/api/logs/:id/like', (p, b, ctx, st) => st.toggleLike(p.id)],

    ['PUT', '/api/plan', (p, b, ctx, st) => st.setPlan(b.plan ?? null)],
    ['POST', '/api/plan/done', (p, b, ctx, st) => st.planDone(Number(b.day), Number(b.idx))],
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
      // Vercel có thể đã đọc sẵn body vào req.body
      if (!chunks.length) return resolve(req.body && typeof req.body === 'object' ? req.body : {});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'JSON không hợp lệ')); }
    });
    req.on('error', reject);
  });

  // Địa chỉ điện thoại mở được: dùng đúng địa chỉ máy tính đang mở (VD crevia-app.vercel.app).
  // Không dùng VERCEL_PROJECT_PRODUCTION_URL: sau khi đổi tên project, biến này trỏ tới crevia-iam-apanda.vercel.app,
  // địa chỉ bị Vercel khóa bằng màn đăng nhập Vercel nên điện thoại quét xong không vào được app.
  // Chỉ khi máy tính đang mở link riêng của một bản triển khai (cũng bị khóa) mới đổi sang tên miền chính.
  // Chạy trên máy mà đang mở bằng localhost thì đổi sang IP trong mạng Wi-Fi để điện thoại vào được.
  const lanIp = () => Object.values(os.networkInterfaces()).flat().find(n => n && n.family === 'IPv4' && !n.internal)?.address;
  const phoneOrigin = ctx => {
    const { VERCEL_URL, VERCEL_BRANCH_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
    if (process.env.VERCEL && (!ctx.host || ctx.host === VERCEL_URL || ctx.host === VERCEL_BRANCH_URL) && VERCEL_PROJECT_PRODUCTION_URL)
      return 'https://' + VERCEL_PROJECT_PRODUCTION_URL;
    const u = new URL((ctx.https ? 'https://' : 'http://') + (ctx.host || 'localhost'));
    if (!process.env.VERCEL && /^(localhost|127.0.0.1|[::1])$/.test(u.hostname) && lanIp()) u.hostname = lanIp();
    return u.origin;
  };

  const cookieToken = req => /(?:^|;\s*)knl_sid=([^;]+)/.exec(req.headers.cookie || '')?.[1] || null;
  // Trên Vercel IP thật nằm ở x-forwarded-for (Vercel tự ghi đè, không giả mạo được); chạy trên máy thì lấy từ socket
  const clientIp = req => (process.env.VERCEL && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket?.remoteAddress || '';

  // Trả về true nếu đã xử lý request (đường dẫn /api/* hoặc /uploads/*), false để nơi gọi phục vụ file tĩnh
  async function handle(req, res) {
    const url = new URL(req.url, 'http://x');
    let p; try { p = decodeURIComponent(url.pathname); } catch { send(res, 400, 'Đường dẫn không hợp lệ', 'text/plain; charset=utf-8'); return true; }
    const isUpload = /^\/(api\/)?uploads\//.test(p);
    if (!p.startsWith('/api/') && !isUpload) return false;
    const token = cookieToken(req);
    const ctx = { token, user: null, ip: clientIp(req), headers: {},
      https: req.headers['x-forwarded-proto'] === 'https' || !!req.socket?.encrypted,
      host: (process.env.VERCEL && req.headers['x-forwarded-host']) || req.headers.host };
    try {
      ctx.user = await auth.session(token);
      // Ảnh đã tải lên (hóa đơn, nguyên liệu…): chỉ thành viên đã đăng nhập mới xem được
      if (isUpload) {
        if (req.method !== 'GET') throw new HttpError(405, 'Thao tác không được hỗ trợ');
        const name = p.split('/').pop();
        // Riêng ảnh đại diện hiện tại của shop được xem khi chưa đăng nhập (hiện ở màn đăng nhập); ảnh khác vẫn cần đăng nhập
        if (!ctx.user && images.nameOf((await store.profile()).avatar || '') !== name) throw new HttpError(401, 'Cần đăng nhập');
        const file = images.SAFE_NAME.test(name) ? await images.get(name) : null;
        if (!file) return send(res, 404, 'Không tìm thấy ảnh', 'text/plain; charset=utf-8'), true;
        return send(res, 200, file.body, file.type, { 'Cache-Control': 'private, max-age=31536000, immutable' }), true;
      }
      for (const r of routes) {
        const m = r.m === req.method && r.re.exec(p);
        if (!m) continue;
        if (!r.isPublic && !ctx.user) throw new HttpError(401, 'Phiên đăng nhập đã hết, hãy đăng nhập lại');
        // Chống gửi form giả từ trang web khác: mọi thao tác ghi phải là JSON
        if (req.method !== 'GET' && !/^application\/json\b/.test(req.headers['content-type'] || '')) throw new HttpError(415, 'Yêu cầu phải gửi dạng JSON');
        const params = Object.fromEntries(r.keys.map((k, i) => [k, m[i + 1]]));
        const body = req.method === 'GET' ? {} : await readBody(req);
        const out = (await r.fn(params, body, ctx, store.forActor(ctx.user?.id ?? null))) ?? { ok: true };
        return send(res, 200, out, undefined, ctx.headers), true;
      }
      return send(res, 404, { error: 'API không tồn tại' }), true;
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) console.error(e);
      if (status === 401 && ctx.token && !ctx.user) clearSession(ctx);
      const msg = status === 500 ? 'Lỗi máy chủ, thử lại sau' : e.message;
      return send(res, status, isUpload ? msg : { error: msg }, isUpload ? 'text/plain; charset=utf-8' : undefined, ctx.headers), true;
    }
  }

  return { handle, sql, images, close: () => sql.close() };
}

module.exports = { createApp };
