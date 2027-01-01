// Xử lý mọi request /api/* (và ảnh). Dùng chung cho server chạy trên máy (server.js) và Vercel (api/index.js).
const os = require('os');
const QRCode = require('qrcode');
const { openSql } = require('./lib/sql');
const { openImages } = require('./lib/images');
const { openStore, migrate, HttpError } = require('./db');
const { createAuth } = require('./auth');
const crypto = require('crypto');
const { createInsight } = require('./lib/insight');
const { createApify } = require('./lib/insight/apify');
const { createAi } = require('./lib/insight/claude');
const { createReminder } = require('./lib/remind');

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

  // Crevia Insight: nhận danh sách sản phẩm của Crevia qua adapter, không đọc thẳng các bảng khác
  const HOOK_SECRET = process.env.INSIGHT_HOOK_SECRET || '';
  const PUBLIC_URL = (process.env.INSIGHT_PUBLIC_URL || '').replace(/\/$/, '');
  const insight = createInsight({ sql, apify: opts.apify || createApify(), ai: opts.ai || createAi(),
    products: () => sql.query('SELECT id, name, category, style, keywords, price FROM products WHERE stopped = 0 ORDER BY created'), // món đã dừng sản xuất không đưa vào phân tích
    monthlyUsd: Number(process.env.INSIGHT_MONTHLY_USD) || 5,
    hookUrl: HOOK_SECRET && PUBLIC_URL ? id => `${PUBLIC_URL}/api/insight/hook?s=${encodeURIComponent(id)}&k=${encodeURIComponent(HOOK_SECRET)}` : null });
  await insight.migrate(); step('bảng Insight xong');
  const reminder = createReminder({ sql, ...(opts.pushSend ? { send: opts.pushSend } : {}) });
  // Vercel Cron gửi kèm "Authorization: Bearer <CRON_SECRET>" nếu project có biến CRON_SECRET. Không có biến này thì vẫn chạy được,
  // vì mỗi ngày chỉ gửi một lần (gọi thêm cũng không gửi lại).
  const cronOk = h => { const s = process.env.CRON_SECRET; if (!s) return true; const a = Buffer.from(String(h || '')), b = Buffer.from('Bearer ' + s);
    return a.length === b.length && crypto.timingSafeEqual(a, b); };
  const sameSecret = k => HOOK_SECRET && typeof k === 'string' && k.length === HOOK_SECRET.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(HOOK_SECRET));
  // Quyền xem do chủ xưởng bật cho từng thành viên (xem auth.js). Chặn ở máy chủ, không chỉ ẩn trên giao diện.
  const need = (ctx, perm, what) => { if (!ctx.user?.perms?.[perm]) throw new HttpError(403, `Chủ xưởng chưa cho bạn ${what}`); };
  const needMat = ctx => need(ctx, 'mat', 'xem kho nguyên liệu');
  const needGoods = ctx => need(ctx, 'goods', 'xem kho thành phẩm');
  const needReports = ctx => need(ctx, 'reports', 'xem báo cáo lãi lỗ');
  const needRevenue = ctx => need(ctx, 'revenue', 'xem giá vốn và định giá');
  const ownerAny = ctx => { if (ctx.user?.role !== 'owner') throw new HttpError(403, 'Chỉ chủ xưởng mới làm được việc này'); };
  // Bỏ khỏi dữ liệu những phần thành viên không được xem
  function redact(s, perms) {
    if (!perms.revenue) {
      s.materials = s.materials.map(m => ({ ...m, price: null }));
      s.receipts = s.receipts.map(r => ({ ...r, total: null, discount: null, items: r.items.map(i => ({ ...i, p: null, net: null })) }));
      s.orders = s.orders.map(o => ({ ...o, ship_fee: null, items: o.items.map(i => ({ ...i, cost: null })) }));
    }
    if (!perms.mat) { s.materials = []; s.receipts = []; s.stores = []; s.variants = s.variants.map(v => ({ ...v, swap: {} })); }
    if (!perms.revenue) { s.pricing = null; s.fixedMonthly = null; s.matGroups = s.matGroups.map(g => ({ ...g, rate: null })); s.products = s.products.map(p => ({ ...p, pack: null, cost: null, costParts: null })); s.variants = s.variants.map(v => ({ ...v, cost: null })); }
    if (!perms.goods) { s.variants = s.variants.map(v => ({ ...v, stock: null })); s.moves = []; s.sold = {}; }
    return s;
  }
  const ownerOnly = ctx => { if (ctx.user?.role !== 'owner') throw new HttpError(403, 'Chỉ chủ xưởng mới chạy lượt quét (tốn phí)'); };
  const timeLeft = t0 => () => 55_000 - (Date.now() - t0); // Vercel cho tối đa 60 giây mỗi request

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
      return { setup, user: ctx.user, members: members.map(({ perms, ...u }) => u), brand: { name: prof.name, theme: prof.theme, festival: prof.festival, avatar: prof.avatar || null } };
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
      const posts = await insight.ideas({ status: 'posted' }).catch(() => []);
      const owner = ctx.user.role === 'owner';
      return { ...redact(s, ctx.user.perms), me: ctx.user, members: owner ? members : members.map(({ perms, ...u }) => u),
        posts: posts.map(i => ({ id: i.id, title: i.title, platform: i.platform })) };
    }],
    ['GET', '/api/export', (p, b, ctx, st) => {
      ownerAny(ctx); // bản sao lưu chứa giá vốn, doanh thu và thông tin khách
      ctx.headers['Content-Disposition'] = `attachment; filename="crevia-${new Date().toISOString().slice(0, 10)}.json"`;
      return st.exportAll();
    }],
    ['POST', '/api/seed', (p, b, ctx, st) => st.seed()],
    ['PUT', '/api/profile', (p, b, ctx, st) => st.updateProfile(b)],

    ['POST', '/api/stores', async (p, b, ctx, st) => { needMat(ctx); return { id: await st.createStore(b) }; }],
    ['PUT', '/api/stores/:id', (p, b, ctx, st) => { needMat(ctx); return st.updateStore(p.id, b); }],
    ['DELETE', '/api/stores/:id', (p, b, ctx, st) => { needMat(ctx); return st.deleteStore(p.id); }],

    ['POST', '/api/materials', (p, b, ctx, st) => { needMat(ctx); return st.createMaterial(b); }],
    ['POST', '/api/mat-groups', (p, b, ctx, st) => { needMat(ctx); needRevenue(ctx); return st.createGroup(b); }],
    ['PUT', '/api/mat-groups/:id', (p, b, ctx, st) => { needMat(ctx); needRevenue(ctx); return st.updateGroup(p.id, b); }],
    ['DELETE', '/api/mat-groups/:id', (p, b, ctx, st) => { needMat(ctx); return st.deleteGroup(p.id); }],
    ['POST', '/api/materials/move', (p, b, ctx, st) => { needMat(ctx); return st.moveMaterials(b); }],
    ['POST', '/api/materials/bulk', (p, b, ctx, st) => { needMat(ctx); return st.bulkMaterials(b); }],
    ['POST', '/api/materials/import', (p, b, ctx, st) => { needMat(ctx); return st.importMaterials(b.rows); }],
    ['PUT', '/api/materials/:id', (p, b, ctx, st) => { needMat(ctx); return st.updateMaterial(p.id, b); }],
    ['DELETE', '/api/materials/:id', (p, b, ctx, st) => { needMat(ctx); return st.deleteMaterial(p.id); }],
    ['POST', '/api/materials/:id/adjust', (p, b, ctx, st) => { needMat(ctx); return st.adjustMaterial(p.id, b.delta); }],

    ['POST', '/api/products', (p, b, ctx, st) => { if (!ctx.user.perms.mat) delete b.recipe; return st.createProduct(b); }],
    // Không được xem kho nguyên liệu thì không sửa công thức (giao diện không có danh sách nguyên liệu để chọn)
    ['PUT', '/api/products/:id', (p, b, ctx, st) => { if (!ctx.user.perms.mat) delete b.recipe; return st.updateProduct(p.id, b); }],
    ['DELETE', '/api/products/:id', (p, b, ctx, st) => st.deleteProduct(p.id)],
    ['POST', '/api/products/:id/make', (p, b, ctx, st) => st.makeProduct(p.id, b)],
    /* ---- kho thành phẩm: màu/size, kiểm kho, mô tả đăng bán ---- */
    ['POST', '/api/products/:id/variants', (p, b, ctx, st) => { needGoods(ctx); if (!ctx.user.perms.mat) delete b.swaps; return st.addVariant(p.id, b); }],
    ['PUT', '/api/variants/:id', (p, b, ctx, st) => { needGoods(ctx); if (!ctx.user.perms.mat) delete b.swaps; return st.renameVariant(p.id, b); }],
    ['DELETE', '/api/variants/:id', (p, b, ctx, st) => { needGoods(ctx); return st.deleteVariant(p.id); }],
    ['POST', '/api/products/:id/check', (p, b, ctx, st) => { needGoods(ctx); return st.checkStock(p.id, b); }],
    ['POST', '/api/products/:id/stop', (p, b, ctx, st) => st.setStopped(p.id, b)],
    ['PUT', '/api/products/:id/sell-text', (p, b, ctx, st) => st.setSellText(p.id, b)],

    ['POST', '/api/receipts', (p, b, ctx, st) => { needMat(ctx); return st.createReceipt(b); }],
    ['PUT', '/api/receipts/:id', (p, b, ctx, st) => { needMat(ctx); needRevenue(ctx); return st.updateReceipt(p.id, b); }],
    ['DELETE', '/api/receipts/:id', (p, b, ctx, st) => { needMat(ctx); return st.deleteReceipt(p.id); }],

    /* ---- bán hàng: ai trong nhóm cũng tạo đơn và thu tiền được ---- */
    ['POST', '/api/orders', (p, b, ctx, st) => st.createOrder(b)],
    ['PUT', '/api/orders/:id', (p, b, ctx, st) => st.updateOrder(p.id, b)],
    ['POST', '/api/orders/:id/advance', (p, b, ctx, st) => st.advanceOrder(p.id, b)],
    ['POST', '/api/orders/:id/cancel', (p, b, ctx, st) => st.cancelOrder(p.id)],
    ['PUT', '/api/payment', (p, b, ctx, st) => { ownerAny(ctx); return st.setPayment(b); }],

    /* ---- Lãi lỗ (quyền "Xem báo cáo theo kỳ") + Định giá (quyền "Xem doanh thu") ---- */
    ['GET', '/api/finance', (p, b, ctx, st) => { needReports(ctx); return st.finance.report({ period: ctx.query.get('period'), tz: ctx.query.get('tz') }); }],
    // Nhập CSV cho các danh sách (xem lib/csvimport.js)
    ['GET', '/api/import/template', (p, b, ctx, st) => {
      const f = st.imports.template(ctx.query.get('type'));
      ctx.headers['Content-Type'] = 'text/csv; charset=utf-8';
      ctx.headers['Content-Disposition'] = `attachment; filename="${f.name}"`;
      return f.body;
    }],
    ['POST', '/api/import/:type', (p, b, ctx, st) => {
      const tz = Number.isFinite(Number(b.tz)) && Math.abs(b.tz) <= 840 ? Number(b.tz) : 420;
      switch (p.type) {
        case 'stores': needMat(ctx); return st.imports.stores(b.csv);
        case 'receipts': needMat(ctx); return st.imports.receipts(b.csv, { tz });
        case 'products': return st.imports.products(b.csv, { recipe: !!ctx.user.perms.mat });
        case 'goods': needGoods(ctx); return st.imports.goods(b.csv);
        case 'orders': needReports(ctx); return st.imports.orders(b.csv, { tz });
        default: throw new HttpError(404, 'Loại dữ liệu không hợp lệ');
      }
    }],
    ['GET', '/api/finance/template', (p, b, ctx, st) => {
      const f = st.finance.template(ctx.query.get('type'));
      ctx.headers['Content-Type'] = 'text/csv; charset=utf-8';
      ctx.headers['Content-Disposition'] = `attachment; filename="${f.name}"`;
      return f.body;
    }],
    ['GET', '/api/finance/csv', async (p, b, ctx, st) => {
      needReports(ctx);
      const f = await st.finance.csv({ period: ctx.query.get('period'), tz: ctx.query.get('tz') });
      ctx.headers['Content-Type'] = 'text/csv; charset=utf-8';
      ctx.headers['Content-Disposition'] = `attachment; filename="${f.name}"`;
      return f.body;
    }],
    ['POST', '/api/expenses', (p, b, ctx, st) => { needReports(ctx); return st.finance.addExpense(b); }],
    ['POST', '/api/expenses/import', (p, b, ctx, st) => { needReports(ctx); return st.finance.importExpenses(b); }],
    ['POST', '/api/fixed-costs/import', (p, b, ctx, st) => { needReports(ctx); return st.finance.importFixed(b); }],
    ['DELETE', '/api/expenses/:id', (p, b, ctx, st) => { needReports(ctx); return st.finance.deleteExpense(p.id); }],
    ['POST', '/api/fixed-costs', (p, b, ctx, st) => { needReports(ctx); return st.finance.addFixed(b); }],
    ['PUT', '/api/fixed-costs/:id', (p, b, ctx, st) => { needReports(ctx); return st.finance.updateFixed(p.id, b); }],
    ['DELETE', '/api/fixed-costs/:id', (p, b, ctx, st) => { needReports(ctx); return st.finance.deleteFixed(p.id); }],
    ['PUT', '/api/pricing', (p, b, ctx, st) => { ownerAny(ctx); return st.finance.setPricing(b); }],
    ['POST', '/api/products/:id/price', (p, b, ctx, st) => { needRevenue(ctx); return st.finance.setPrice(p.id, b); }],
    ['POST', '/api/product-sets', (p, b, ctx, st) => { needRevenue(ctx); return st.finance.createSet(b); }],

    ['POST', '/api/logs/:id/like', (p, b, ctx, st) => st.toggleLike(p.id)],

    ['PUT', '/api/plan', (p, b, ctx, st) => st.setPlan(b.plan ?? null)],
    ['POST', '/api/plan/done', (p, b, ctx, st) => st.planDone(Number(b.day), Number(b.idx), b.v)],

    /* ---- Nhắc hẹn giao: thông báo đẩy ---- */
    ['GET', '/api/push/key', async () => ({ key: await reminder.publicKey() })],
    ['POST', '/api/push/subscribe', (p, b, ctx) => reminder.subscribe(ctx.user.id, b)],
    ['POST', '/api/push/unsubscribe', (p, b, ctx) => reminder.unsubscribe(ctx.user.id, b)],
    ['POST', '/api/push/test', (p, b, ctx) => reminder.test(ctx.user.id)],
    ['GET', '/api/cron/remind', (p, b, ctx) => { if (!cronOk(ctx.auth)) throw new HttpError(401, 'Sai mã'); return reminder.run(); }, PUBLIC_ROUTE],

    /* ---- Crevia Insight: quét social → phân tích → ý tưởng → lịch đăng ---- */
    ['GET', '/api/insight', () => insight.list()],
    ['POST', '/api/insight/plan', (p, b, ctx) => { ownerOnly(ctx); return insight.plan(b); }],
    ['POST', '/api/insight/searches', (p, b, ctx) => { ownerOnly(ctx); return insight.start(b, ctx.user.id); }],
    ['GET', '/api/insight/searches/:id', p => insight.get(p.id)],
    ['POST', '/api/insight/searches/:id/advance', (p, b, ctx) => insight.advance(p.id, { timeLeft: timeLeft(ctx.t0) })],
    ['DELETE', '/api/insight/searches/:id', (p, b, ctx) => { ownerOnly(ctx); return insight.remove(p.id); }],
    // Apify gọi vào đây khi một lượt chạy xong. Không cần đăng nhập nhưng phải đúng mã bí mật.
    ['POST', '/api/insight/hook', async (p, b, ctx) => {
      if (!sameSecret(ctx.query.get('k'))) throw new HttpError(403, 'Sai mã');
      await insight.advance(String(ctx.query.get('s') || ''), { timeLeft: timeLeft(ctx.t0) }).catch(() => {});
    }, PUBLIC_ROUTE],
    ['GET', '/api/insight/ideas', (p, b, ctx) => insight.ideas({ status: ctx.query.get('status') || undefined })],
    ['POST', '/api/insight/ideas', (p, b) => insight.createIdea(b)],
    ['PUT', '/api/insight/ideas/:id', (p, b) => insight.updateIdea(p.id, b)],
    ['DELETE', '/api/insight/ideas/:id', p => insight.deleteIdea(p.id)],
    ['POST', '/api/insight/schedule', (p, b) => insight.autoSchedule(b)],
    ['GET', '/api/insight/shops', () => insight.shops()],
    ['PUT', '/api/insight/shops/:platform/:handle', (p, b) => insight.followShop(p.platform, p.handle, b.followed)],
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
    const ctx = { token, user: null, ip: clientIp(req), headers: {}, query: url.searchParams, t0: Date.now(), auth: req.headers.authorization,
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
      // Lỗi từ Crevia Insight mang sẵn mã (400/404/502/503…); lỗi khác là lỗi máy chủ
      const status = e instanceof HttpError ? e.status : Number.isInteger(e.status) && e.status >= 400 && e.status < 600 ? e.status : 500;
      if (status === 500) console.error(e);
      if (status === 401 && ctx.token && !ctx.user) clearSession(ctx);
      const msg = status === 500 ? 'Lỗi máy chủ, thử lại sau' : e.message;
      return send(res, status, isUpload ? msg : { error: msg }, isUpload ? 'text/plain; charset=utf-8' : undefined, ctx.headers), true;
    }
  }

  return { handle, sql, images, insight, reminder, close: () => sql.close() };
}

module.exports = { createApp };
