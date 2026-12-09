// Lớp dữ liệu: SQLite có sẵn trong Node (node:sqlite) — không cần cài thêm gì.
const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const uid = p => p + crypto.randomBytes(5).toString('hex');
const round = n => Math.round(n * 1000) / 1000;

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = msg => new HttpError(400, msg);
const notFound = what => new HttpError(404, `Không tìm thấy ${what}`);

const SCHEMA = `
PRAGMA foreign_keys = ON;
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, address TEXT NOT NULL DEFAULT '', type TEXT NOT NULL DEFAULT 'Cửa hàng', created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS materials (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, emoji TEXT NOT NULL DEFAULT '✿', unit TEXT NOT NULL DEFAULT 'cái',
  stock REAL NOT NULL DEFAULT 0, min REAL NOT NULL DEFAULT 0, price REAL NOT NULL DEFAULT 0,
  store_id TEXT REFERENCES stores(id) ON DELETE SET NULL, photo TEXT, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, emoji TEXT NOT NULL DEFAULT '🎁', minutes INTEGER NOT NULL DEFAULT 0,
  price REAL NOT NULL DEFAULT 0, photo TEXT, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS recipe_items (
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  material_id TEXT NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  qty REAL NOT NULL, PRIMARY KEY (product_id, material_id));
CREATE TABLE IF NOT EXISTS receipts (
  id TEXT PRIMARY KEY, store_id TEXT REFERENCES stores(id) ON DELETE SET NULL, date INTEGER NOT NULL,
  photo TEXT, total REAL NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS receipt_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, receipt_id TEXT NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  material_id TEXT REFERENCES materials(id) ON DELETE SET NULL, qty REAL NOT NULL, price REAL NOT NULL);
CREATE TABLE IF NOT EXISTS logs (
  id TEXT PRIMARY KEY, type TEXT NOT NULL, ts INTEGER NOT NULL, ref TEXT, n REAL NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0, liked INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS logs_ts ON logs(ts);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, role TEXT NOT NULL DEFAULT 'member',
  pin_hash TEXT NOT NULL, color INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS log_likes (
  log_id TEXT NOT NULL REFERENCES logs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY (log_id, user_id));
`;

const PALETTE_COUNT = 6; // khớp với PALETTES trong public/app.js
const DEFAULT_PROFILE = { name: 'Xưởng nhỏ của tôi', handle: 'xuong.handmade', bio: 'Đồ handmade làm bằng cả trái tim 🌷', cover: null, avatar: null, theme: { text: 0, pattern: 0 }, festival: true };

function openDb(dataDir) {
  const uploads = path.join(dataDir, 'uploads');
  fs.mkdirSync(uploads, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, 'app.db'));
  db.exec(SCHEMA);
  // nâng cấp database cũ: ghi lại ai thực hiện mỗi hoạt động
  if (!db.prepare('PRAGMA table_info(logs)').all().some(c => c.name === 'user_id'))
    db.exec('ALTER TABLE logs ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE SET NULL');

  const q = (sql) => db.prepare(sql);
  // Thành viên đang thực hiện thao tác. Mọi thao tác DB đều đồng bộ nên đặt/trả biến này quanh mỗi request là an toàn.
  let actor = null;
  const as = (userId, fn) => { actor = userId; try { return fn(); } finally { actor = null; } };
  const tx = (fn) => { db.exec('BEGIN'); try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };

  /* ---------- kiểm tra dữ liệu đầu vào ---------- */
  const str = (v, field, { required = false, max = 200 } = {}) => {
    const s = (v ?? '').toString().trim();
    if (required && !s) throw bad(`Thiếu ${field}`);
    if (s.length > max) throw bad(`${field} quá dài`);
    return s;
  };
  const numv = (v, field, { min = 0, def = 0 } = {}) => {
    if (v === undefined || v === null || v === '') return def;
    const n = Number(v);
    if (!Number.isFinite(n) || n < min) throw bad(`${field} không hợp lệ`);
    return n;
  };

  /* ---------- ảnh: nhận dataURL, lưu thành file ---------- */
  const MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
  function removeFile(url) {
    if (typeof url === 'string' && url.startsWith('/uploads/')) fs.rm(path.join(uploads, path.basename(url)), { force: true }, () => {});
  }
  // undefined = giữ nguyên; null/'' = xóa; '/uploads/..' = giữ; 'data:image/..' = lưu file mới
  function storeImage(value, old) {
    if (value === undefined) return old ?? null;
    if (value === null || value === '') { removeFile(old); return null; }
    if (typeof value === 'string' && value === old) return old;
    const m = /^data:(image\/[a-z+]+);base64,(.+)$/s.exec(value || '');
    if (!m || !MIME[m[1]]) throw bad('Ảnh không hợp lệ');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 6 * 1024 * 1024) throw bad('Ảnh quá lớn (tối đa 6MB)');
    const name = `${uid('img_')}.${MIME[m[1]]}`;
    fs.writeFileSync(path.join(uploads, name), buf);
    removeFile(old);
    return `/uploads/${name}`;
  }

  /* ---------- settings ---------- */
  const getSetting = (k, def) => { const r = q('SELECT value FROM settings WHERE key=?').get(k); return r ? JSON.parse(r.value) : def; };
  const setSetting = (k, v) => q('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, JSON.stringify(v));

  const addLog = (type, ref, n = 0, ts = Date.now()) => q('INSERT INTO logs(id,type,ts,ref,n,user_id) VALUES(?,?,?,?,?,?)').run(uid('l'), type, ts, ref, n, actor);

  /* ---------- nơi mua ---------- */
  const STORE_TYPES = ['Cửa hàng', 'Online', 'Chợ'];
  const guessType = addr => /https?:|shopee|lazada|tiktok|facebook/i.test(addr) ? 'Online' : 'Cửa hàng';
  function createStore(b) {
    const name = str(b.name, 'tên nơi mua', { required: true });
    const address = str(b.address, 'địa chỉ', { max: 500 });
    const type = STORE_TYPES.includes(b.type) ? b.type : guessType(address);
    const id = uid('s');
    q('INSERT INTO stores(id,name,address,type,created) VALUES(?,?,?,?,?)').run(id, name, address, type, Date.now());
    return id;
  }
  // body.store = id có sẵn | '__new' (kèm body.newStore) | rỗng
  function resolveStore(b) {
    if (b.store === '__new') return createStore(b.newStore || {});
    if (!b.store) return null;
    if (!q('SELECT 1 FROM stores WHERE id=?').get(b.store)) throw bad('Nơi mua không tồn tại');
    return b.store;
  }

  /* ---------- trạng thái đầy đủ cho giao diện ---------- */
  function state() {
    const recipes = q('SELECT * FROM recipe_items').all();
    const ritems = q('SELECT * FROM receipt_items ORDER BY id').all();
    return {
      profile: { ...DEFAULT_PROFILE, ...getSetting('profile', {}) },
      plan: getSetting('plan', null),
      stores: q('SELECT id,name,address,type FROM stores ORDER BY created').all().map(o => ({ ...o })),
      materials: q('SELECT * FROM materials ORDER BY created').all().map(m => ({ id: m.id, name: m.name, emoji: m.emoji, unit: m.unit, stock: m.stock, min: m.min, price: m.price, store: m.store_id, photo: m.photo })),
      products: q('SELECT * FROM products ORDER BY created').all().map(p => ({ id: p.id, name: p.name, emoji: p.emoji, minutes: p.minutes, price: p.price, photo: p.photo,
        recipe: recipes.filter(r => r.product_id === p.id).map(r => ({ m: r.material_id, q: r.qty })) })),
      receipts: q('SELECT * FROM receipts ORDER BY date DESC').all().map(r => ({ id: r.id, store: r.store_id, date: r.date, photo: r.photo, total: r.total, note: r.note,
        items: ritems.filter(i => i.receipt_id === r.id).map(i => ({ m: i.material_id, q: i.qty, p: i.price })) })),
      // likes = lượt thích của người khác; liked = mình đã thích chưa (giao diện hiển thị likes + liked)
      logs: q(`SELECT l.*, (SELECT COUNT(*) FROM log_likes k WHERE k.log_id=l.id) AS lk,
                 EXISTS(SELECT 1 FROM log_likes k WHERE k.log_id=l.id AND k.user_id=?) AS mine
               FROM logs l ORDER BY ts DESC LIMIT 300`).all(actor).map(l => ({ id: l.id, type: l.type, ts: l.ts, ref: l.ref, n: l.n, user: l.user_id,
        likes: l.likes + l.lk - l.mine, liked: !!l.mine })),
    };
  }

  /* ---------- hồ sơ / thanh thương hiệu ---------- */
  function updateProfile(b) {
    const cur = { ...DEFAULT_PROFILE, ...getSetting('profile', {}) };
    const next = { ...cur };
    if (b.name !== undefined) next.name = str(b.name, 'tên', { required: true, max: 80 });
    if (b.handle !== undefined) next.handle = str(b.handle, 'tên người dùng', { max: 60 });
    if (b.bio !== undefined) next.bio = str(b.bio, 'giới thiệu', { max: 300 });
    if (b.theme !== undefined) {
      const t = Number(b.theme.text), p = Number(b.theme.pattern);
      if (![t, p].every(x => Number.isInteger(x) && x >= 0 && x < PALETTE_COUNT)) throw bad('Bảng màu không hợp lệ');
      next.theme = { text: t, pattern: p };
    }
    if (b.festival !== undefined) next.festival = !!b.festival; // tự đổi theme vào dịp lễ
    next.cover = storeImage(b.cover, cur.cover);
    next.avatar = storeImage(b.avatar, cur.avatar);
    setSetting('profile', next);
  }

  /* ---------- nguyên liệu ---------- */
  function materialFields(b) {
    return {
      name: str(b.name, 'tên nguyên liệu', { required: true }),
      unit: str(b.unit, 'đơn vị', { required: true, max: 20 }),
      stock: numv(b.stock, 'số lượng'), min: numv(b.min, 'mức tối thiểu'), price: numv(b.price, 'giá'),
      emoji: str(b.emoji, 'biểu tượng', { max: 8 }) || '✿',
    };
  }
  const createMaterial = b => tx(() => {
    const f = materialFields(b), id = uid('m'), store = resolveStore(b);
    q('INSERT INTO materials(id,name,emoji,unit,stock,min,price,store_id,photo,created) VALUES(?,?,?,?,?,?,?,?,?,?)')
      .run(id, f.name, f.emoji, f.unit, f.stock, f.min, f.price, store, storeImage(b.photo, null), Date.now());
    addLog('material', id, f.stock);
    return { id };
  });
  const updateMaterial = (id, b) => tx(() => {
    const old = q('SELECT * FROM materials WHERE id=?').get(id); if (!old) throw notFound('nguyên liệu');
    const f = materialFields({ emoji: old.emoji, ...b }), store = resolveStore(b);
    q('UPDATE materials SET name=?,emoji=?,unit=?,stock=?,min=?,price=?,store_id=?,photo=? WHERE id=?')
      .run(f.name, f.emoji, f.unit, f.stock, f.min, f.price, store, storeImage(b.photo, old.photo), id);
    return { id };
  });
  function deleteMaterial(id) {
    const old = q('SELECT photo FROM materials WHERE id=?').get(id); if (!old) throw notFound('nguyên liệu');
    q('DELETE FROM materials WHERE id=?').run(id); removeFile(old.photo);
  }
  function adjustMaterial(id, delta) {
    const d = Number(delta); if (!Number.isFinite(d)) throw bad('Số lượng không hợp lệ');
    const m = q('SELECT stock FROM materials WHERE id=?').get(id); if (!m) throw notFound('nguyên liệu');
    q('UPDATE materials SET stock=? WHERE id=?').run(Math.max(0, round(m.stock + d)), id);
  }
  // Import CSV (đã parse ở trình duyệt): trùng tên → cộng thêm số lượng
  const importMaterials = rows => tx(() => {
    if (!Array.isArray(rows) || !rows.length) throw bad('Không có dòng nào để nhập');
    if (rows.length > 2000) throw bad('Tối đa 2000 dòng mỗi lần');
    let added = 0, merged = 0;
    for (const r of rows) {
      const name = str(r.name, 'tên', { required: true });
      const stock = numv(r.stock, `số lượng (${name})`), price = numv(r.price, `giá (${name})`), min = numv(r.min, `tối thiểu (${name})`);
      let storeId = null;
      const sname = str(r.store, 'nơi mua');
      if (sname) {
        const s = q('SELECT id FROM stores WHERE lower(name)=lower(?)').get(sname);
        storeId = s ? s.id : createStore({ name: sname, address: r.addr });
      }
      const ex = q('SELECT * FROM materials WHERE lower(name)=lower(?)').get(name);
      if (ex) {
        q('UPDATE materials SET stock=?, price=?, store_id=COALESCE(?,store_id) WHERE id=?').run(round(ex.stock + stock), price || ex.price, storeId, ex.id);
        merged++;
      } else {
        const id = uid('m');
        q('INSERT INTO materials(id,name,unit,stock,min,price,store_id,created) VALUES(?,?,?,?,?,?,?,?)')
          .run(id, name, str(r.unit, 'đơn vị', { max: 20 }) || 'cái', stock, min, price, storeId, Date.now());
        added++;
      }
    }
    return { added, merged };
  });

  /* ---------- thành phẩm ---------- */
  function productFields(b) {
    const recipe = (Array.isArray(b.recipe) ? b.recipe : []).map(r => ({ m: r.m, q: numv(r.q, 'định mức') })).filter(r => r.q > 0);
    const seen = new Set();
    for (const r of recipe) {
      if (!q('SELECT 1 FROM materials WHERE id=?').get(r.m)) throw bad('Nguyên liệu trong công thức không tồn tại');
      if (seen.has(r.m)) throw bad('Một nguyên liệu bị chọn 2 lần trong công thức'); seen.add(r.m);
    }
    return { name: str(b.name, 'tên thành phẩm', { required: true }), minutes: Math.round(numv(b.minutes, 'thời gian')),
      price: numv(b.price, 'giá bán'), emoji: str(b.emoji, 'biểu tượng', { max: 8 }) || '🎁', recipe };
  }
  const writeRecipe = (id, recipe) => {
    q('DELETE FROM recipe_items WHERE product_id=?').run(id);
    const ins = q('INSERT INTO recipe_items(product_id,material_id,qty) VALUES(?,?,?)');
    recipe.forEach(r => ins.run(id, r.m, r.q));
  };
  const createProduct = b => tx(() => {
    const f = productFields(b), id = uid('p');
    q('INSERT INTO products(id,name,emoji,minutes,price,photo,created) VALUES(?,?,?,?,?,?,?)').run(id, f.name, f.emoji, f.minutes, f.price, storeImage(b.photo, null), Date.now());
    writeRecipe(id, f.recipe); addLog('product', id);
    return { id };
  });
  const updateProduct = (id, b) => tx(() => {
    const old = q('SELECT * FROM products WHERE id=?').get(id); if (!old) throw notFound('thành phẩm');
    const f = productFields({ emoji: old.emoji, ...b });
    q('UPDATE products SET name=?,emoji=?,minutes=?,price=?,photo=? WHERE id=?').run(f.name, f.emoji, f.minutes, f.price, storeImage(b.photo, old.photo), id);
    writeRecipe(id, f.recipe);
    return { id };
  });
  function deleteProduct(id) {
    const old = q('SELECT photo FROM products WHERE id=?').get(id); if (!old) throw notFound('thành phẩm');
    q('DELETE FROM products WHERE id=?').run(id); removeFile(old.photo);
  }
  // Ghi nhận đã làm n sản phẩm: kiểm tra đủ kho rồi trừ (trong 1 transaction)
  function makeInTx(id, n) {
    n = Number(n);
    if (!Number.isInteger(n) || n < 1 || n > 10000) throw bad('Số lượng làm không hợp lệ');
    const p = q('SELECT name FROM products WHERE id=?').get(id); if (!p) throw notFound('thành phẩm');
    const rec = q('SELECT r.qty, m.id, m.name, m.unit, m.stock FROM recipe_items r JOIN materials m ON m.id=r.material_id WHERE r.product_id=?').all(id);
    if (!rec.length) throw bad('Thành phẩm chưa có công thức nguyên liệu');
    const short = rec.filter(r => r.stock + 1e-9 < r.qty * n);
    if (short.length) throw bad('Không đủ: ' + short.map(r => `${r.name} (cần ${round(r.qty * n)} ${r.unit}, còn ${r.stock})`).join(', '));
    const up = q('UPDATE materials SET stock=? WHERE id=?');
    rec.forEach(r => up.run(Math.max(0, round(r.stock - r.qty * n)), r.id));
    // gộp vào bài đăng gần nhất nếu cùng món trong 6 giờ
    const last = q('SELECT * FROM logs ORDER BY ts DESC LIMIT 1').get();
    if (last && last.type === 'made' && last.ref === id && last.user_id === actor && Date.now() - last.ts < 6 * 3600e3) q('UPDATE logs SET n=n+?, ts=? WHERE id=?').run(n, Date.now(), last.id);
    else addLog('made', id, n);
  }
  const makeProduct = (id, n) => tx(() => makeInTx(id, n));

  /* ---------- hóa đơn ---------- */
  const createReceipt = b => tx(() => {
    const items = (Array.isArray(b.items) ? b.items : []).map(i => ({ m: i.m, q: numv(i.q, 'số lượng'), p: numv(i.p, 'đơn giá') })).filter(i => i.q > 0);
    if (!items.length) throw bad('Hóa đơn cần ít nhất 1 mặt hàng');
    const date = b.date ? new Date(b.date).getTime() : Date.now();
    if (!Number.isFinite(date)) throw bad('Ngày mua không hợp lệ');
    const store = resolveStore(b), id = uid('r');
    const getM = q('SELECT stock FROM materials WHERE id=?'), up = q('UPDATE materials SET stock=?, price=? WHERE id=?');
    for (const i of items) {
      const m = getM.get(i.m); if (!m) throw bad('Nguyên liệu trong hóa đơn không tồn tại');
      up.run(round(m.stock + i.q), i.p, i.m);
    }
    const total = items.reduce((s, i) => s + i.q * i.p, 0);
    q('INSERT INTO receipts(id,store_id,date,photo,total,note,created) VALUES(?,?,?,?,?,?,?)').run(id, store, date, storeImage(b.photo, null), total, str(b.note, 'ghi chú', { max: 500 }), Date.now());
    const ins = q('INSERT INTO receipt_items(receipt_id,material_id,qty,price) VALUES(?,?,?,?)');
    items.forEach(i => ins.run(id, i.m, i.q, i.p));
    addLog('receipt', id);
    return { id };
  });
  // Xóa hóa đơn nhập nhầm: trừ lại số lượng đã cộng vào kho
  const deleteReceipt = id => tx(() => {
    const r = q('SELECT photo FROM receipts WHERE id=?').get(id); if (!r) throw notFound('hóa đơn');
    for (const i of q('SELECT material_id, qty FROM receipt_items WHERE receipt_id=?').all(id))
      if (i.material_id) q('UPDATE materials SET stock=MAX(0, ROUND(stock-?, 3)) WHERE id=?').run(i.qty, i.material_id);
    q('DELETE FROM receipts WHERE id=?').run(id);
    q("DELETE FROM logs WHERE type='receipt' AND ref=?").run(id);
    removeFile(r.photo);
  });

  /* ---------- nơi mua ---------- */
  function updateStore(id, b) {
    if (!q('SELECT 1 FROM stores WHERE id=?').get(id)) throw notFound('nơi mua');
    const address = str(b.address, 'địa chỉ', { max: 500 });
    q('UPDATE stores SET name=?, address=?, type=? WHERE id=?').run(str(b.name, 'tên nơi mua', { required: true }), address, STORE_TYPES.includes(b.type) ? b.type : guessType(address), id);
  }
  function deleteStore(id) { if (!q('DELETE FROM stores WHERE id=?').run(id).changes) throw notFound('nơi mua'); }

  /* ---------- bảng tin ---------- */
  function toggleLike(id) {
    if (!q('SELECT 1 FROM logs WHERE id=?').get(id)) throw notFound('hoạt động');
    if (!actor) throw new HttpError(401, 'Cần đăng nhập');
    if (!q('DELETE FROM log_likes WHERE log_id=? AND user_id=?').run(id, actor).changes)
      q('INSERT INTO log_likes(log_id,user_id) VALUES(?,?)').run(id, actor);
  }

  /* ---------- kế hoạch ---------- */
  function setPlan(plan) {
    if (plan === null) return setSetting('plan', null);
    if (!plan || !Array.isArray(plan.days) || plan.days.length > 31) throw bad('Kế hoạch không hợp lệ');
    const days = plan.days.map(d => (Array.isArray(d) ? d : []).map(x => {
      if (!q('SELECT 1 FROM products WHERE id=?').get(x.p)) throw bad('Thành phẩm trong kế hoạch không tồn tại');
      const n = Number(x.n); if (!Number.isInteger(n) || n < 1) throw bad('Số lượng trong kế hoạch không hợp lệ');
      return { p: x.p, n, done: 0 };
    }));
    setSetting('plan', { created: Date.now(), goal: str(plan.goal, 'mục tiêu', { max: 20 }), hours: numv(plan.hours, 'số giờ'), days });
  }
  const planDone = (day, idx) => tx(() => {
    const plan = getSetting('plan', null); const x = plan?.days?.[day]?.[idx];
    if (!x) throw notFound('mục trong kế hoạch');
    if (x.done >= x.n) throw bad('Mục này đã xong');
    makeInTx(x.p, 1); x.done++; setSetting('plan', plan);
  });

  /* ---------- dữ liệu mẫu (chỉ khi kho trống) ---------- */
  const seed = () => tx(() => {
    if (q('SELECT COUNT(*) c FROM materials').get().c || q('SELECT COUNT(*) c FROM products').get().c) throw bad('Chỉ nạp dữ liệu mẫu khi kho đang trống');
    const now = Date.now(), DAY = 864e5, t = now - 40 * DAY;
    const S = [['s1', 'Tiệm Hạt Xinh', '12 Hàng Bồ, Hoàn Kiếm, Hà Nội', 'Cửa hàng'], ['s2', 'Len Mộc Shop', 'Shopee · lenmoc.official', 'Online'], ['s3', 'Chợ Đồng Xuân', 'Đồng Xuân, Hoàn Kiếm, Hà Nội', 'Chợ'], ['s4', 'Sáp & Hương', '45 Lê Văn Sỹ, Q.3, TP.HCM', 'Cửa hàng']];
    const M = [['m1', 'Hạt pha lê 6mm', '💎', 'hạt', 320, 100, 800, 's1'], ['m2', 'Dây cước đàn hồi', '🧵', 'm', 18, 10, 3000, 's1'], ['m3', 'Charm bạc nơ', '🎀', 'cái', 6, 10, 12000, 's1'],
      ['m4', 'Len cotton milk', '🧶', 'cuộn', 14, 5, 22000, 's2'], ['m5', 'Bông gòn nhồi', '☁️', 'g', 450, 200, 150, 's2'], ['m6', 'Mắt thú an toàn', '👀', 'cặp', 8, 15, 2500, 's2'],
      ['m7', 'Móc khóa kim loại', '🔑', 'cái', 40, 20, 3500, 's3'], ['m8', 'Sáp đậu nành', '🕯️', 'g', 1800, 500, 180, 's4'], ['m9', 'Tinh dầu oải hương', '🪻', 'ml', 35, 30, 4000, 's4'], ['m10', 'Hũ thủy tinh 100ml', '🫙', 'hũ', 12, 10, 15000, 's4']];
    const P = [['p1', 'Vòng tay pha lê nơ', '📿', 40, 120000, [['m1', 24], ['m2', .3], ['m3', 1]]], ['p2', 'Thỏ len móc khóa', '🐰', 150, 95000, [['m4', .5], ['m5', 20], ['m6', 1], ['m7', 1]]],
      ['p3', 'Nến thơm oải hương', '🕯️', 60, 150000, [['m8', 90], ['m9', 6], ['m10', 1]]], ['p4', 'Gấu len mini', '🧸', 180, 110000, [['m4', .7], ['m5', 30], ['m6', 1]]]];
    const ids = {}; const id = k => ids[k] || (ids[k] = uid(k[0]));
    S.forEach(([k, n, a, ty], i) => q('INSERT INTO stores VALUES(?,?,?,?,?)').run(id(k), n, a, ty, t + i));
    M.forEach(([k, n, e, u, s, mn, pr, st], i) => q('INSERT INTO materials(id,name,emoji,unit,stock,min,price,store_id,created) VALUES(?,?,?,?,?,?,?,?,?)').run(id(k), n, e, u, s, mn, pr, id(st), t + i));
    P.forEach(([k, n, e, mi, pr, rec], i) => { q('INSERT INTO products(id,name,emoji,minutes,price,created) VALUES(?,?,?,?,?,?)').run(id(k), n, e, mi, pr, t + i); writeRecipe(id(k), rec.map(([m, qq]) => ({ m: id(m), q: qq }))); });
    const R = [['r1', 's1', 2, [['m1', 200, 800], ['m3', 10, 12000]]], ['r2', 's2', 6, [['m4', 10, 22000], ['m6', 20, 2500]]], ['r3', 's4', 11, [['m8', 2000, 180], ['m10', 12, 15000]]]];
    R.forEach(([k, s, d, its]) => {
      q('INSERT INTO receipts(id,store_id,date,total,created) VALUES(?,?,?,?,?)').run(id(k), id(s), now - d * DAY, its.reduce((a, [, qq, p]) => a + qq * p, 0), now - d * DAY);
      its.forEach(([m, qq, p]) => q('INSERT INTO receipt_items(receipt_id,material_id,qty,price) VALUES(?,?,?,?)').run(id(k), id(m), qq, p));
      addLog('receipt', id(k), 0, now - d * DAY);
    });
    [['p1', 3, .125], ['p4', 0, 4, 'product'], ['p3', 5, 8], ['p1', 4, 13], ['p3', 4, 16], ['p1', 5, 20], ['p2', 2, 24], ['p3', 6, 29]]
      .forEach(([p, n, d, type = 'made']) => addLog(type, id(p), n, now - d * DAY));
  });

  function exportAll() { const s = state(); return { exported: new Date().toISOString(), ...s, logs: q('SELECT * FROM logs ORDER BY ts').all().map(o => ({ ...o })) }; }

  return { db, uploads, as, state, updateProfile, createStore, updateStore, deleteStore, createMaterial, updateMaterial, deleteMaterial, adjustMaterial, importMaterials,
    createProduct, updateProduct, deleteProduct, makeProduct, createReceipt, deleteReceipt, toggleLike, setPlan, planDone, seed, exportAll };
}

module.exports = { openDb, HttpError };
