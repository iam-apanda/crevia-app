// Lớp dữ liệu: Postgres (Supabase khi chạy trên Vercel, PGlite khi chạy trên máy / khi test).
const crypto = require('crypto');
const { importerFor } = require('./lib/csvimport');
const { salesFor, SALES_SCHEMA, SALES_TABLES } = require('./lib/sales');
const { financeFor, FINANCE_SCHEMA, FINANCE_TABLES } = require('./lib/finance');

const uid = p => p + crypto.randomBytes(5).toString('hex');
const round = n => Math.round(n * 1000) / 1000;

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = msg => new HttpError(400, msg);
const notFound = what => new HttpError(404, `Không tìm thấy ${what}`);

// Thời gian lưu dạng mili-giây trong cột double precision (vừa khít, không bị đổi thành chuỗi như bigint).
const TABLES = ['settings', 'stores', 'mat_groups', 'materials', 'product_groups', 'products', 'recipe_items', 'receipts', 'receipt_items', 'users', 'sessions', 'logs', 'log_likes', 'login_fails', ...SALES_TABLES, ...FINANCE_TABLES];
const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, value text NOT NULL);
CREATE TABLE IF NOT EXISTS stores (
  id text PRIMARY KEY, name text NOT NULL, address text NOT NULL DEFAULT '', type text NOT NULL DEFAULT 'Cửa hàng', created double precision NOT NULL);
CREATE TABLE IF NOT EXISTS materials (
  id text PRIMARY KEY, name text NOT NULL, emoji text NOT NULL DEFAULT '✿', unit text NOT NULL DEFAULT 'cái',
  stock double precision NOT NULL DEFAULT 0, min double precision NOT NULL DEFAULT 0, price double precision NOT NULL DEFAULT 0,
  store_id text REFERENCES stores(id) ON DELETE SET NULL, photo text, created double precision NOT NULL);
CREATE TABLE IF NOT EXISTS products (
  id text PRIMARY KEY, name text NOT NULL, emoji text NOT NULL DEFAULT '🎁', minutes integer NOT NULL DEFAULT 0,
  price double precision NOT NULL DEFAULT 0, photo text, created double precision NOT NULL);
-- Hồ sơ sản phẩm cho Crevia Insight: dòng hàng, phong cách, từ khóa (cột thêm sau, nên dùng ADD COLUMN IF NOT EXISTS)
ALTER TABLE products ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS style text NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS keywords text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS recipe_items (
  product_id text NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  material_id text NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  qty double precision NOT NULL, PRIMARY KEY (product_id, material_id));
CREATE TABLE IF NOT EXISTS receipts (
  id text PRIMARY KEY, store_id text REFERENCES stores(id) ON DELETE SET NULL, date double precision NOT NULL,
  photo text, total double precision NOT NULL DEFAULT 0, note text NOT NULL DEFAULT '', created double precision NOT NULL);
CREATE TABLE IF NOT EXISTS receipt_items (
  id serial PRIMARY KEY, receipt_id text NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  material_id text REFERENCES materials(id) ON DELETE SET NULL, qty double precision NOT NULL, price double precision NOT NULL);
-- Nhóm kho: main = nguyên liệu chính (số chính xác trong công thức), acc = phụ liệu, equip = thiết bị.
-- mat_groups: nhóm con của phụ liệu (rate = % trên tiền nguyên liệu chính) và thiết bị (rate = đ khấu hao mỗi sản phẩm)
CREATE TABLE IF NOT EXISTS mat_groups (
  id text PRIMARY KEY, kind text NOT NULL, name text NOT NULL, rate double precision NOT NULL DEFAULT 0, created double precision NOT NULL);
ALTER TABLE materials ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'main';
ALTER TABLE materials ADD COLUMN IF NOT EXISTS group_id text REFERENCES mat_groups(id) ON DELETE SET NULL;
-- Dòng hàng của nguyên liệu chính, chọn tay (JSON mảng tên dòng hàng). NULL = tự động theo công thức các món dùng nó
ALTER TABLE materials ADD COLUMN IF NOT EXISTS cats text;
-- Thành phẩm dùng nhóm phụ liệu / thiết bị nào (tick trong form thành phẩm)
CREATE TABLE IF NOT EXISTS product_groups (
  product_id text NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  group_id text NOT NULL REFERENCES mat_groups(id) ON DELETE CASCADE, PRIMARY KEY (product_id, group_id));
-- Định lượng của 1 đơn vị mua (để theo dõi): VD 1 mét vải khổ 1,5 m; 1 hộp đất sét 200 gr
ALTER TABLE materials ADD COLUMN IF NOT EXISTS spec_qty double precision NOT NULL DEFAULT 0;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS spec_unit text NOT NULL DEFAULT '';
-- Hóa đơn: tối đa 3 ảnh (photo = ảnh đầu, photos = JSON tất cả), giảm giá cả hóa đơn.
-- receipt_items.price = đơn giá ghi trên hóa đơn; net = đơn giá sau khi chia giảm giá theo tiền (dùng làm giá vốn)
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS photos text NOT NULL DEFAULT '[]';
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS discount double precision NOT NULL DEFAULT 0;
ALTER TABLE receipt_items ADD COLUMN IF NOT EXISTS net double precision;
-- Sửa hóa đơn: ai sửa lần cuối, lúc nào
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS edited_by text;
ALTER TABLE receipts ADD COLUMN IF NOT EXISTS edited_at double precision;
CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY, name text NOT NULL, role text NOT NULL DEFAULT 'member',
  pin_hash text NOT NULL, color integer NOT NULL DEFAULT 0, created double precision NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS users_name_ci ON users (lower(name));
CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires double precision NOT NULL);
CREATE TABLE IF NOT EXISTS logs (
  id text PRIMARY KEY, type text NOT NULL, ts double precision NOT NULL, ref text, n double precision NOT NULL DEFAULT 0,
  likes integer NOT NULL DEFAULT 0, user_id text REFERENCES users(id) ON DELETE SET NULL);
CREATE INDEX IF NOT EXISTS logs_ts ON logs(ts);
CREATE TABLE IF NOT EXISTS log_likes (
  log_id text NOT NULL REFERENCES logs(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY (log_id, user_id));
CREATE TABLE IF NOT EXISTS login_fails (key text PRIMARY KEY, n integer NOT NULL, until double precision NOT NULL);
-- Mã QR đăng nhập trên điện thoại: chỉ lưu băm của mã, dùng 1 lần, hết hạn sau vài phút (không nằm trong TABLES: không sao lưu/chuyển)
CREATE TABLE IF NOT EXISTS qr_logins (
  token_hash text PRIMARY KEY, user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires double precision NOT NULL);
ALTER TABLE qr_logins ENABLE ROW LEVEL SECURITY;
` + SALES_SCHEMA + FINANCE_SCHEMA +
// Supabase tự mở API REST cho mọi bảng trong schema public. Bật RLS mà không tạo policy nào → API đó không đọc/ghi được;
// app vẫn dùng bình thường vì kết nối thẳng bằng tài khoản postgres (bỏ qua RLS).
TABLES.map(t => `ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY;`).join('\n');

// Tạo bảng (chạy mỗi lần khởi động; khóa lại để 2 máy chủ khởi động cùng lúc không đụng nhau)
const migrate = sql => sql.tx(async t => { await t.query('SELECT pg_advisory_xact_lock(7231)'); await t.exec(SCHEMA); });

const PALETTE_COUNT = 6; // khớp với PALETTES trong public/app.js
const DEFAULT_PROFILE = { name: 'Xưởng nhỏ của tôi', handle: 'xuong.handmade', bio: 'Đồ handmade làm bằng cả trái tim 🌷', cover: null, avatar: null, theme: { text: 0, pattern: 0 }, festival: true };

function openStore(sql, images) {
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

  /* ---------- ảnh: nhận dataURL, lưu file, trả đường dẫn ---------- */
  const MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
  // undefined = giữ nguyên; null/'' = xóa; đường dẫn cũ = giữ; 'data:image/..' = lưu file mới.
  // Ảnh cũ bị thay/xóa được gom vào `junk`, chỉ xóa thật sau khi lưu dữ liệu thành công.
  async function storeImage(value, old, junk) {
    if (value === undefined) return old ?? null;
    if (value === null || value === '') { junk.push(old); return null; }
    if (typeof value === 'string' && value === old) return old;
    const m = /^data:(image\/[a-z+]+);base64,(.+)$/s.exec(value || '');
    if (!m || !MIME[m[1]]) throw bad('Ảnh không hợp lệ');
    const buf = Buffer.from(m[2], 'base64');
    if (buf.length > 3 * 1024 * 1024) throw bad('Ảnh quá lớn (tối đa 3MB)');
    const name = `${uid('img_')}.${MIME[m[1]]}`;
    await images.put(name, buf, m[1]);
    junk.push(old);
    return images.urlOf(name);
  }
  const cleanup = junk => Promise.all(junk.map(images.nameOf).filter(Boolean).map(n => images.remove(n).catch(() => {})));

  const receiptPhotos = r => { let a = []; try { a = JSON.parse(r.photos || '[]'); } catch {} return a.length ? a : r.photo ? [r.photo] : []; };
  /* ---------- settings ---------- */
  const getSetting = async (db, k, def) => { const [r] = await db.query('SELECT value FROM settings WHERE key=?', [k]); return r ? JSON.parse(r.value) : def; };
  const setSetting = (db, k, v) => db.query('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [k, JSON.stringify(v)]);
  const one = async (db, q, p) => (await db.query(q, p))[0];

  const STORE_TYPES = ['Cửa hàng', 'Online', 'Chợ'];
  const guessType = addr => /https?:|shopee|lazada|tiktok|facebook/i.test(addr) ? 'Online' : 'Cửa hàng';

  /* Mọi thao tác chạy "thay mặt" một thành viên (actor) — để ghi ai đã làm gì và ai đã thích bài nào. */
  function forActor(actor) {
    const addLog = (db, type, ref, n = 0, ts = Date.now()) =>
      db.query('INSERT INTO logs(id,type,ts,ref,n,user_id) VALUES(?,?,?,?,?,?)', [uid('l'), type, ts, ref, n, actor]);
    // chạy fn trong transaction, xong mới dọn ảnh cũ
    const write = async fn => { const junk = []; const r = await sql.tx(t => fn(t, junk)); await cleanup(junk); return r; };
    const sales = salesFor({ sql, actor, write, one, str, numv, storeImage, uid, bad, notFound, HttpError, getSetting, setSetting, addLog });
    const finance = financeFor({ sql, actor, write, one, str, numv, uid, bad, notFound, getSetting, setSetting });

    /* ---------- nơi mua ---------- */
    async function createStore(db, b) {
      const name = str(b.name, 'tên nơi mua', { required: true });
      const address = str(b.address, 'địa chỉ', { max: 500 });
      const type = STORE_TYPES.includes(b.type) ? b.type : guessType(address);
      const id = uid('s');
      await db.query('INSERT INTO stores(id,name,address,type,created) VALUES(?,?,?,?,?)', [id, name, address, type, Date.now()]);
      return id;
    }
    // body.store = id có sẵn | '__new' (kèm body.newStore) | rỗng
    async function resolveStore(db, b) {
      if (b.store === '__new') return createStore(db, b.newStore || {});
      if (!b.store) return null;
      if (!await one(db, 'SELECT 1 FROM stores WHERE id=?', [b.store])) throw bad('Nơi mua không tồn tại');
      return b.store;
    }

    /* ---------- trạng thái đầy đủ cho giao diện ---------- */
    async function state() {
      const [profile, plan, stores, mats, prods, recipes, receipts, ritems, logs, sold, pricing, fixedMonthly, groups, pgroups, ovs] = await Promise.all([
        getSetting(sql, 'profile', {}), getSetting(sql, 'plan', null),
        sql.query('SELECT id,name,address,type FROM stores ORDER BY created'),
        sql.query('SELECT * FROM materials ORDER BY created'),
        sql.query('SELECT * FROM products ORDER BY created'),
        sql.query('SELECT * FROM recipe_items'),
        sql.query('SELECT * FROM receipts ORDER BY date DESC'),
        sql.query('SELECT * FROM receipt_items ORDER BY id'),
        // likes = lượt thích của người khác; liked = mình đã thích chưa (giao diện hiển thị likes + liked)
        sql.query(`SELECT l.*, (SELECT COUNT(*) FROM log_likes k WHERE k.log_id=l.id)::int AS lk,
                     EXISTS(SELECT 1 FROM log_likes k WHERE k.log_id=l.id AND k.user_id=?)::int AS mine
                   FROM logs l ORDER BY ts DESC LIMIT 300`, [actor]),
        sales.salesState(), finance.pricing(), finance.fixedMonthly(),
        sql.query('SELECT id,kind,name,rate FROM mat_groups ORDER BY created'), sql.query('SELECT * FROM product_groups'), sales.overheadMap(sql),
      ]);
      return {
        profile: { ...DEFAULT_PROFILE, ...profile }, plan,
        stores: stores.map(o => ({ ...o })),
        materials: mats.map(m => ({ id: m.id, name: m.name, emoji: m.emoji, unit: m.unit, stock: m.stock, min: m.min, price: m.price, store: m.store_id, photo: m.photo,
          specQty: m.spec_qty || 0, specUnit: m.spec_unit || '', kind: m.kind || 'main', group: m.group_id || null, cats: catsOut(m.cats) })),
        matGroups: groups.map(g => ({ ...g })),
        products: prods.map(p => ({ id: p.id, name: p.name, emoji: p.emoji, minutes: p.minutes, price: p.price, photo: p.photo,
          category: p.category, style: p.style, keywords: p.keywords, descr: p.descr, sellText: p.sell_text, pack: p.pack, stopped: p.stopped || 0,
          recipe: recipes.filter(r => r.product_id === p.id).map(r => ({ m: r.material_id, q: r.qty })),
          // giá vốn nguyên liệu tính sẵn: thành viên không xem kho nguyên liệu vẫn định giá được (nếu được xem doanh thu)
          groups: pgroups.filter(g => g.product_id === p.id).map(g => g.group_id),
          ...(() => { // giá vốn = nguyên liệu + phụ liệu (%) + khấu hao thiết bị; costParts để hiện chi tiết
            const pt = recipes.filter(r => r.product_id === p.id).reduce((t, r) => { const m = mats.find(x => x.id === r.material_id);
              t[!m || m.kind === 'main' ? 'main' : 'other'] += r.qty * (m?.price || 0); return t; }, { main: 0, other: 0 });
            const c = sales.costParts(pt.main, pt.other, ovs[p.id]);
            return { cost: Math.round(c.total), costParts: { main: Math.round(c.main), other: Math.round(c.other), acc: Math.round(c.acc), equip: Math.round(c.equip) } };
          })() })),
        receipts: receipts.map(r => ({ id: r.id, store: r.store_id, date: r.date, photo: r.photo, photos: receiptPhotos(r), total: r.total, discount: r.discount || 0, note: r.note, editedBy: r.edited_by || null, editedAt: r.edited_at || null,
          items: ritems.filter(i => i.receipt_id === r.id).map(i => ({ m: i.material_id, q: i.qty, p: i.price, net: i.net ?? i.price })) })),
        logs: logs.map(l => ({ id: l.id, type: l.type, ts: l.ts, ref: l.ref, n: l.n, user: l.user_id, likes: l.likes + l.lk - l.mine, liked: !!l.mine })),
        ...sold, pricing, fixedMonthly,
      };
    }

    /* ---------- hồ sơ / thanh thương hiệu ---------- */
    const updateProfile = b => write(async (db, junk) => {
      const cur = { ...DEFAULT_PROFILE, ...await getSetting(db, 'profile', {}) };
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
      next.cover = await storeImage(b.cover, cur.cover, junk);
      next.avatar = await storeImage(b.avatar, cur.avatar, junk);
      await setSetting(db, 'profile', next);
    });

    /* ---------- nguyên liệu ---------- */
    const materialFields = b => ({
      name: str(b.name, 'tên nguyên liệu', { required: true }),
      unit: str(b.unit, 'đơn vị', { required: true, max: 20 }),
      stock: numv(b.stock, 'số lượng'), min: numv(b.min, 'mức tối thiểu'), price: numv(b.price, 'giá'),
      emoji: str(b.emoji, 'biểu tượng', { max: 8 }) || '✿',
      ...specOf(b),
      kind: KINDS.includes(b.kind) ? b.kind : 'main',
    });
    const KINDS = ['main', 'acc', 'equip'];
    // Dòng hàng chọn tay: undefined = không đổi, null = tự động theo công thức, mảng = danh sách tên
    const catsIn = v => { if (v === undefined) return undefined; if (v === null) return null;
      if (!Array.isArray(v)) throw bad('Dòng hàng không hợp lệ');
      const out = [...new Set(v.map(x => String(x ?? '').trim().slice(0, 60)).filter(Boolean))].slice(0, 20);
      return JSON.stringify(out); };
    const catsOut = v => { if (v == null) return null; try { const a = JSON.parse(v); return Array.isArray(a) ? a : null; } catch { return null; } };
    const kindOf = v => { const k = String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
      return !k ? null : /phu/.test(k) ? 'acc' : /thiet|may moc|dung cu|khuon/.test(k) ? 'equip' : KINDS.includes(k) ? k : 'main'; };
    // Nhóm con của phụ liệu / thiết bị: id có sẵn | '__new' (kèm newGroup {name, rate}) | rỗng. Nguyên liệu chính không có nhóm.
    async function resolveGroup(db, kind, b) {
      if (kind === 'main' || !b.group) return null;
      if (b.group === '__new') return createGroup(db, { ...(b.newGroup || {}), kind });
      const g = await one(db, 'SELECT kind FROM mat_groups WHERE id=?', [String(b.group)]);
      if (!g) throw bad('Nhóm không tồn tại');
      if (g.kind !== kind) throw bad('Nhóm không thuộc loại đã chọn');
      return String(b.group);
    }
    const groupFields = (b, kind) => {
      const rate = numv(b.rate, kind === 'acc' ? '% phụ liệu' : 'khấu hao');
      if (kind === 'acc' && rate > 100) throw bad('% phụ liệu tối đa 100');
      return { name: str(b.name, 'tên nhóm', { required: true, max: 60 }), rate };
    };
    async function createGroup(db, b) {
      const kind = b.kind === 'equip' ? 'equip' : b.kind === 'acc' ? 'acc' : null; if (!kind) throw bad('Loại nhóm không hợp lệ');
      const f = groupFields(b, kind);
      const ex = await one(db, 'SELECT id FROM mat_groups WHERE kind=? AND lower(name)=lower(?)', [kind, f.name]);
      if (ex) return ex.id;
      const id = uid('g');
      await db.query('INSERT INTO mat_groups(id,kind,name,rate,created) VALUES(?,?,?,?,?)', [id, kind, f.name, f.rate, Date.now()]);
      return id;
    }
    const updateGroup = (id, b) => write(async db => {
      const g = await one(db, 'SELECT kind FROM mat_groups WHERE id=?', [id]); if (!g) throw notFound('nhóm');
      const f = groupFields(b, g.kind);
      if (await one(db, 'SELECT 1 FROM mat_groups WHERE kind=? AND lower(name)=lower(?) AND id<>?', [g.kind, f.name, id])) throw bad('Đã có nhóm tên này');
      await db.query('UPDATE mat_groups SET name=?, rate=? WHERE id=?', [f.name, f.rate, id]);
    });
    const deleteGroup = id => write(async db => {
      if (!(await db.query('DELETE FROM mat_groups WHERE id=? RETURNING id', [id])).length) throw notFound('nhóm');
    });
    // Chuyển nhiều nguyên liệu sang loại / nhóm khác
    const moveMaterials = b => write(async db => {
      const ids = (Array.isArray(b.ids) ? b.ids : []).map(String); if (!ids.length) throw bad('Chưa chọn nguyên liệu nào');
      if (ids.length > 1000) throw bad('Tối đa 1000 nguyên liệu mỗi lần');
      const kind = KINDS.includes(b.kind) ? b.kind : 'main', group = await resolveGroup(db, kind, b);
      let n = 0; for (const id of ids) n += (await db.query('UPDATE materials SET kind=?, group_id=? WHERE id=? RETURNING id', [kind, group, id])).length;
      return { moved: n, group };
    });
    // Định lượng: số + đơn vị, nhập cả hai hoặc bỏ trống cả hai
    function specOf(b) {
      const q = numv(b.specQty, 'định lượng'), u = str(b.specUnit, 'đơn vị định lượng', { max: 20 });
      if (q > 0 && !u) throw bad('Nhập đơn vị của định lượng (VD gr, ml, m khổ)');
      return q > 0 ? { specQty: q, specUnit: u } : { specQty: 0, specUnit: '' };
    }
    const createMaterial = b => write(async (db, junk) => {
      const f = materialFields(b), id = uid('m'), store = await resolveStore(db, b), group = await resolveGroup(db, f.kind, b);
      await db.query('INSERT INTO materials(id,name,emoji,unit,stock,min,price,store_id,photo,created,spec_qty,spec_unit,kind,group_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [id, f.name, f.emoji, f.unit, f.stock, f.min, f.price, store, await storeImage(b.photo, null, junk), Date.now(), f.specQty, f.specUnit, f.kind, group]);
      const cats = catsIn(b.cats); if (cats != null) await db.query('UPDATE materials SET cats=? WHERE id=?', [cats, id]);
      await addLog(db, 'material', id, f.stock);
      return { id };
    });
    const updateMaterial = (id, b) => write(async (db, junk) => {
      const old = await one(db, 'SELECT * FROM materials WHERE id=?', [id]); if (!old) throw notFound('nguyên liệu');
      const f = materialFields({ emoji: old.emoji, specQty: old.spec_qty, specUnit: old.spec_unit, kind: old.kind, ...b }), store = await resolveStore(db, b);
      const group = b.kind === undefined && b.group === undefined ? (f.kind === 'main' ? null : old.group_id) : await resolveGroup(db, f.kind, b);
      const cats = catsIn(b.cats); if (cats !== undefined) await db.query('UPDATE materials SET cats=? WHERE id=?', [cats, id]);
      await db.query('UPDATE materials SET name=?,emoji=?,unit=?,stock=?,min=?,price=?,store_id=?,photo=?,spec_qty=?,spec_unit=?,kind=?,group_id=? WHERE id=?',
        [f.name, f.emoji, f.unit, f.stock, f.min, f.price, store, await storeImage(b.photo, old.photo, junk), f.specQty, f.specUnit, f.kind, group, id]);
      return { id };
    });
    const deleteMaterial = id => write(async (db, junk) => {
      const [old] = await db.query('DELETE FROM materials WHERE id=? RETURNING photo', [id]); if (!old) throw notFound('nguyên liệu');
      junk.push(old.photo);
    });
    /* Sửa hàng loạt nhiều nguyên liệu: action store (đổi nơi mua) | min (mức báo sắp hết) | delete.
       Xóa: bỏ qua món đang nằm trong công thức hoặc được chọn riêng cho màu/size, để không làm hỏng công thức. */
    const bulkMaterials = b => write(async (db, junk) => {
      const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String))]; if (!ids.length) throw bad('Chưa chọn nguyên liệu nào');
      if (ids.length > 1000) throw bad('Tối đa 1000 nguyên liệu mỗi lần');
      let n = 0;
      if (b.action === 'store') {
        const store = await resolveStore(db, b);
        for (const id of ids) n += (await db.query('UPDATE materials SET store_id=? WHERE id=? RETURNING id', [store, id])).length;
        return { n };
      }
      if (b.action === 'min') {
        const min = numv(b.min, 'mức báo sắp hết');
        for (const id of ids) n += (await db.query('UPDATE materials SET min=? WHERE id=? RETURNING id', [min, id])).length;
        return { n };
      }
      if (b.action === 'cats') {
        const cats = catsIn(b.cats === undefined ? null : b.cats);
        for (const id of ids) n += (await db.query('UPDATE materials SET cats=? WHERE id=? RETURNING id', [cats, id])).length;
        return { n };
      }
      if (b.action === 'delete') {
        const skipped = [];
        for (const id of ids) {
          const m = await one(db, 'SELECT name FROM materials WHERE id=?', [id]); if (!m) continue;
          const used = await one(db, `SELECT 1 FROM recipe_items WHERE material_id=? UNION ALL SELECT 1 FROM variant_swaps WHERE material_id=? OR use_id=? LIMIT 1`, [id, id, id]);
          if (used) { skipped.push(m.name); continue; }
          const [old] = await db.query('DELETE FROM materials WHERE id=? RETURNING photo', [id]);
          if (old) { junk.push(old.photo); n++; }
        }
        return { n, skipped };
      }
      throw bad('Thao tác không hợp lệ');
    });
    const adjustMaterial = (id, delta) => write(async db => {
      const d = Number(delta); if (!Number.isFinite(d)) throw bad('Số lượng không hợp lệ');
      const m = await one(db, 'SELECT stock FROM materials WHERE id=? FOR UPDATE', [id]); if (!m) throw notFound('nguyên liệu');
      await db.query('UPDATE materials SET stock=? WHERE id=?', [Math.max(0, round(m.stock + d)), id]);
    });
    // Import CSV (đã parse ở trình duyệt): trùng tên → cộng thêm số lượng
    const importMaterials = rows => write(async db => {
      if (!Array.isArray(rows) || !rows.length) throw bad('Không có dòng nào để nhập');
      if (rows.length > 2000) throw bad('Tối đa 2000 dòng mỗi lần');
      let added = 0, merged = 0;
      for (const r of rows) {
        const name = str(r.name, 'tên', { required: true });
        const stock = numv(r.stock, `số lượng (${name})`), price = numv(r.price, `giá (${name})`), min = numv(r.min, `tối thiểu (${name})`);
        let storeId = null;
        const sname = str(r.store, 'nơi mua');
        if (sname) {
          const s = await one(db, 'SELECT id FROM stores WHERE lower(name)=lower(?)', [sname]);
          storeId = s ? s.id : await createStore(db, { name: sname, address: r.addr });
        }
        // nhóm: "Nguyên liệu chính" / "Phụ liệu" / "Thiết bị" (bỏ trống = giữ nguyên, mới thì là nguyên liệu chính); nhóm con tạo mới nếu chưa có
        const kind = kindOf(r.kind), gname = str(r.group, 'nhóm con', { max: 60 });
        const group = kind && kind !== 'main' && gname ? await createGroup(db, { kind, name: gname, rate: 0 }) : null;
        const ex = await one(db, 'SELECT * FROM materials WHERE lower(name)=lower(?)', [name]);
        if (ex) {
          await db.query('UPDATE materials SET stock=?, price=?, store_id=COALESCE(?,store_id), kind=?, group_id=? WHERE id=?',
            [round(ex.stock + stock), price || ex.price, storeId, kind || ex.kind, kind ? group : ex.group_id, ex.id]);
          merged++;
        } else {
          await db.query('INSERT INTO materials(id,name,unit,stock,min,price,store_id,created,kind,group_id) VALUES(?,?,?,?,?,?,?,?,?,?)',
            [uid('m'), name, str(r.unit, 'đơn vị', { max: 20 }) || 'cái', stock, min, price, storeId, Date.now(), kind || 'main', group]);
          added++;
        }
      }
      return { added, merged };
    });

    /* ---------- thành phẩm ---------- */
    async function productFields(db, b) {
      const recipe = (Array.isArray(b.recipe) ? b.recipe : []).map(r => ({ m: r.m, q: numv(r.q, 'định mức') })).filter(r => r.q > 0);
      const seen = new Set();
      for (const r of recipe) {
        if (!await one(db, 'SELECT 1 FROM materials WHERE id=?', [String(r.m)])) throw bad('Nguyên liệu trong công thức không tồn tại');
        if (seen.has(r.m)) throw bad('Một nguyên liệu bị chọn 2 lần trong công thức'); seen.add(r.m);
      }
      return { name: str(b.name, 'tên thành phẩm', { required: true }), minutes: Math.round(numv(b.minutes, 'thời gian')),
        price: numv(b.price, 'giá bán'), emoji: str(b.emoji, 'biểu tượng', { max: 8 }) || '🎁', recipe,
        category: str(b.category, 'dòng hàng', { max: 80 }), style: str(b.style, 'phong cách', { max: 200 }), keywords: str(b.keywords, 'từ khóa', { max: 500 }),
        descr: str(b.descr, 'mô tả', { max: 500 }), pack: numv(b.pack, 'bao bì'), groups: await groupsOf(db, b.groups) };
    }
    // Nhóm phụ liệu / thiết bị thành phẩm dùng. undefined = không gửi (giữ nguyên khi sửa)
    async function groupsOf(db, list) {
      if (list === undefined) return undefined;
      const ids = [...new Set((Array.isArray(list) ? list : []).map(String))];
      for (const g of ids) if (!await one(db, 'SELECT 1 FROM mat_groups WHERE id=?', [g])) throw bad('Nhóm phụ liệu / thiết bị không tồn tại');
      return ids;
    }
    const writeGroups = async (db, id, groups) => {
      if (groups === undefined) return;
      await db.query('DELETE FROM product_groups WHERE product_id=?', [id]);
      for (const g of groups) await db.query('INSERT INTO product_groups(product_id,group_id) VALUES(?,?)', [id, g]);
    };
    const writeRecipe = async (db, id, recipe) => {
      await db.query('DELETE FROM recipe_items WHERE product_id=?', [id]);
      for (const r of recipe) await db.query('INSERT INTO recipe_items(product_id,material_id,qty) VALUES(?,?,?)', [id, r.m, r.q]);
    };
    const createProduct = b => write(async (db, junk) => {
      const f = await productFields(db, b), id = uid('p');
      await db.query('INSERT INTO products(id,name,emoji,minutes,price,photo,created,category,style,keywords,descr,pack) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
        [id, f.name, f.emoji, f.minutes, f.price, await storeImage(b.photo, null, junk), Date.now(), f.category, f.style, f.keywords, f.descr, f.pack]);
      await writeRecipe(db, id, f.recipe); await writeGroups(db, id, f.groups); await addLog(db, 'product', id);
      return { id };
    });
    const updateProduct = (id, b) => write(async (db, junk) => {
      const old = await one(db, 'SELECT * FROM products WHERE id=?', [id]); if (!old) throw notFound('thành phẩm');
      // Form cũ không gửi hồ sơ Insight: giữ nguyên giá trị đang có
      const f = await productFields(db, { emoji: old.emoji, category: old.category, style: old.style, keywords: old.keywords, descr: old.descr, pack: old.pack, ...b });
      await db.query('UPDATE products SET name=?,emoji=?,minutes=?,price=?,photo=?,category=?,style=?,keywords=?,descr=?,pack=? WHERE id=?',
        [f.name, f.emoji, f.minutes, f.price, await storeImage(b.photo, old.photo, junk), f.category, f.style, f.keywords, f.descr, f.pack, id]);
      await writeGroups(db, id, f.groups);
      if (b.recipe === undefined) return { id }; // không gửi công thức = giữ nguyên
      await writeRecipe(db, id, f.recipe);
      return { id, recheck: await sales.pruneSwaps(db, id) };
    });
    const deleteProduct = id => write(async (db, junk) => {
      const [old] = await db.query('DELETE FROM products WHERE id=? RETURNING photo', [id]); if (!old) throw notFound('thành phẩm');
      junk.push(old.photo);
    });
    // Ghi nhận đã làm n sản phẩm: kiểm tra đủ kho rồi trừ (trong 1 transaction, khóa các dòng nguyên liệu)
    // alloc: thành phẩm làm xong cộng vào màu/size nào (mặc định: dòng đầu tiên)
    async function makeInTx(db, id, n, alloc = [{ v: null, n: Number(n) }]) {
      n = Number(n);
      if (!Number.isInteger(n) || n < 1 || n > 10000) throw bad('Số lượng làm không hợp lệ');
      const pr = await one(db, 'SELECT stopped FROM products WHERE id=?', [id]); if (!pr) throw notFound('thành phẩm');
      if (pr.stopped) throw bad('Món này đã dừng sản xuất. Bấm "Làm lại món này" nếu muốn làm tiếp.');
      await sales.takeForBatch(db, id, alloc); // mỗi màu/size trừ đúng nguyên liệu của màu đó
      await sales.addGoods(db, id, alloc);
      // gộp vào bài đăng gần nhất nếu cùng người, cùng món trong 6 giờ
      const last = await one(db, 'SELECT * FROM logs ORDER BY ts DESC LIMIT 1');
      if (last && last.type === 'made' && last.ref === id && last.user_id === actor && Date.now() - last.ts < 6 * 3600e3)
        await db.query('UPDATE logs SET n=n+?, ts=? WHERE id=?', [n, Date.now(), last.id]);
      else await addLog(db, 'made', id, n);
    }
    const makeProduct = (id, b) => write(db => { const { n, alloc } = sales.parseAlloc(b); return makeInTx(db, id, n, alloc); });

    /* ---------- hóa đơn ---------- */
    /* Hóa đơn: cộng kho, cập nhật giá nguyên liệu = đơn giá sau giảm giá.
       Giảm giá cả hóa đơn (số tiền, hoặc % của tiền hàng) chia cho các dòng theo tiền của từng dòng, rồi chia đều cho từng đơn vị.
       Mặt hàng có thể là nguyên liệu mới (i.new = {name, unit, specQty, specUnit}): tạo luôn trong kho, nơi mua = nơi mua của hóa đơn. */
    const createReceipt = b => write((db, junk) => receiptInTx(db, junk, b));
    /* Tạo hóa đơn, hoặc sửa hóa đơn editId: kho cộng/trừ phần chênh lệch số lượng.
       Giá nguyên liệu = giá sau giảm của hóa đơn này, nhưng khi sửa chỉ cập nhật nếu đây là lần mua mới nhất của nguyên liệu đó. */
    async function receiptInTx(db, junk, b, editId = null) {
      const old = editId ? await one(db, 'SELECT * FROM receipts WHERE id=? FOR UPDATE', [editId]) : null;
      if (editId && !old) throw notFound('hóa đơn');
      const raw = (Array.isArray(b.items) ? b.items : []).map(i => ({ ...i, q: numv(i.q, 'số lượng'), p: numv(i.p, 'đơn giá') })).filter(i => i.q > 0);
      if (!raw.length) throw bad('Hóa đơn cần ít nhất 1 mặt hàng');
      if (raw.length > 100) throw bad('Tối đa 100 mặt hàng mỗi hóa đơn');
      const date = old && !b.date ? old.date : b.date ? new Date(b.date).getTime() : Date.now();
      if (!Number.isFinite(date)) throw bad('Ngày mua không hợp lệ');
      const store = await resolveStore(db, b), id = editId || uid('r');
      const sub = raw.reduce((s, i) => s + i.q * i.p, 0);
      const pct = String(b.discount ?? '').trim().endsWith('%');
      let discount = numv(pct ? String(b.discount).trim().slice(0, -1) : b.discount, 'giảm giá');
      if (pct) { if (discount > 100) throw bad('Giảm giá tối đa 100%'); discount = Math.round(sub * discount / 100); }
      if (discount > sub) throw bad('Giảm giá lớn hơn tiền hàng');
      const items = [];
      for (const i of raw) {
        let mid = i.m ? String(i.m) : null;
        if (!mid) { // nguyên liệu mới
          const n = i.new || {}, name = str(n.name, 'tên nguyên liệu mới', { required: true });
          const ex = await one(db, 'SELECT id FROM materials WHERE lower(name)=lower(?)', [name]);
          if (ex) mid = ex.id;
          else {
            const sp = specOf(n); mid = uid('m');
            await db.query('INSERT INTO materials(id,name,emoji,unit,stock,min,price,store_id,created,spec_qty,spec_unit) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
              [mid, name, '✿', str(n.unit, 'đơn vị', { required: true, max: 20 }), 0, 0, 0, store, Date.now(), sp.specQty, sp.specUnit]);
            await addLog(db, 'material', mid, 0);
          }
        }
        const line = i.q * i.p, share = sub ? discount * line / sub : 0;
        items.push({ m: mid, q: i.q, p: i.p, net: Math.round((line - share) / i.q * 100) / 100 });
      }
      // chênh lệch kho theo từng nguyên liệu (sửa: trừ số cũ, cộng số mới)
      const delta = new Map(), price = new Map();
      if (old) for (const o of await db.query('SELECT material_id, qty FROM receipt_items WHERE receipt_id=?', [id]))
        if (o.material_id) delta.set(o.material_id, (delta.get(o.material_id) || 0) - o.qty);
      for (const i of items) { delta.set(i.m, (delta.get(i.m) || 0) + i.q); price.set(i.m, i.net); }
      for (const [mid, d] of delta) {
        const m = await one(db, 'SELECT stock, price FROM materials WHERE id=? FOR UPDATE', [mid]);
        if (!m) { if (price.has(mid)) throw bad('Nguyên liệu trong hóa đơn không tồn tại'); continue; }
        let p = m.price;
        if (price.has(mid)) {
          const newer = old && await one(db, `SELECT 1 FROM receipt_items ri JOIN receipts r ON r.id=ri.receipt_id
            WHERE ri.material_id=? AND r.id<>? AND (r.date>? OR (r.date=? AND r.created>?)) LIMIT 1`, [mid, id, date, date, old.created]);
          if (!newer) p = price.get(mid);
        }
        await db.query('UPDATE materials SET stock=?, price=? WHERE id=?', [Math.max(0, round(m.stock + d)), p, mid]);
      }
      // ảnh: sửa thì giữ ảnh cũ còn trong danh sách, ảnh bị bỏ thì xóa
      const before = old ? receiptPhotos(old) : [];
      const photos = old && b.photos === undefined ? before : (Array.isArray(b.photos) ? b.photos : [b.photo]).filter(Boolean);
      if (photos.length > 3) throw bad('Tối đa 3 ảnh mỗi hóa đơn');
      const saved = []; for (const p of photos) saved.push(before.includes(p) ? p : await storeImage(p, null, junk));
      junk.push(...before.filter(p => !saved.includes(p)));
      const note = old && b.note === undefined ? old.note : str(b.note, 'ghi chú', { max: 500 });
      if (old) {
        await db.query('UPDATE receipts SET store_id=?,date=?,photo=?,photos=?,total=?,discount=?,note=?,edited_by=?,edited_at=? WHERE id=?',
          [store, date, saved[0] || null, JSON.stringify(saved), sub - discount, discount, note, actor, Date.now(), id]);
        await db.query('DELETE FROM receipt_items WHERE receipt_id=?', [id]);
      } else {
        await db.query('INSERT INTO receipts(id,store_id,date,photo,photos,total,discount,note,created) VALUES(?,?,?,?,?,?,?,?,?)',
          [id, store, date, saved[0] || null, JSON.stringify(saved), sub - discount, discount, note, Date.now()]);
      }
      for (const i of items) await db.query('INSERT INTO receipt_items(receipt_id,material_id,qty,price,net) VALUES(?,?,?,?,?)', [id, i.m, i.q, i.p, i.net]);
      if (!old) await addLog(db, 'receipt', id);
      return { id };
    }
    const updateReceipt = (id, b) => write((db, junk) => receiptInTx(db, junk, b, id));
    // Xóa hóa đơn nhập nhầm: trừ lại số lượng đã cộng vào kho
    const deleteReceipt = id => write(async (db, junk) => {
      const r = await one(db, 'SELECT photo, photos FROM receipts WHERE id=?', [id]); if (!r) throw notFound('hóa đơn');
      for (const i of await db.query('SELECT material_id, qty FROM receipt_items WHERE receipt_id=?', [id]))
        if (i.material_id) await db.query('UPDATE materials SET stock=GREATEST(0, ROUND((stock - ?)::numeric, 3)) WHERE id=?', [i.qty, i.material_id]);
      await db.query('DELETE FROM receipts WHERE id=?', [id]);
      await db.query("DELETE FROM logs WHERE type='receipt' AND ref=?", [id]);
      junk.push(...receiptPhotos(r));
    });

    /* ---------- nơi mua ---------- */
    const updateStore = async (id, b) => {
      const address = str(b.address, 'địa chỉ', { max: 500 });
      const rows = await sql.query('UPDATE stores SET name=?, address=?, type=? WHERE id=? RETURNING id',
        [str(b.name, 'tên nơi mua', { required: true }), address, STORE_TYPES.includes(b.type) ? b.type : guessType(address), id]);
      if (!rows.length) throw notFound('nơi mua');
    };
    const deleteStore = async id => { if (!(await sql.query('DELETE FROM stores WHERE id=? RETURNING id', [id])).length) throw notFound('nơi mua'); };

    /* ---------- bảng tin ---------- */
    const toggleLike = id => write(async db => {
      if (!await one(db, 'SELECT 1 FROM logs WHERE id=?', [id])) throw notFound('hoạt động');
      if (!actor) throw new HttpError(401, 'Cần đăng nhập');
      if (!(await db.query('DELETE FROM log_likes WHERE log_id=? AND user_id=? RETURNING log_id', [id, actor])).length)
        await db.query('INSERT INTO log_likes(log_id,user_id) VALUES(?,?)', [id, actor]);
    });

    /* ---------- kế hoạch ---------- */
    const setPlan = plan => write(async db => {
      if (plan === null) return setSetting(db, 'plan', null);
      if (!plan || !Array.isArray(plan.days) || plan.days.length > 31) throw bad('Kế hoạch không hợp lệ');
      const days = [];
      for (const d of plan.days) {
        const out = [];
        for (const x of (Array.isArray(d) ? d : [])) {
          if (!await one(db, 'SELECT 1 FROM products WHERE id=?', [String(x.p)])) throw bad('Thành phẩm trong kế hoạch không tồn tại');
          const n = Number(x.n); if (!Number.isInteger(n) || n < 1) throw bad('Số lượng trong kế hoạch không hợp lệ');
          out.push({ p: x.p, n, done: 0 });
        }
        days.push(out);
      }
      await setSetting(db, 'plan', { created: Date.now(), goal: str(plan.goal, 'mục tiêu', { max: 20 }), hours: numv(plan.hours, 'số giờ'), days });
    });
    const planDone = (day, idx, v) => write(async db => {
      await db.query("SELECT 1 FROM settings WHERE key='plan' FOR UPDATE");
      const plan = await getSetting(db, 'plan', null); const x = plan?.days?.[day]?.[idx];
      if (!x) throw notFound('mục trong kế hoạch');
      if (x.done >= x.n) throw bad('Mục này đã xong');
      await makeInTx(db, x.p, 1, [{ v: v ? String(v) : null, n: 1 }]); x.done++; await setSetting(db, 'plan', plan);
    });

    /* ---------- dữ liệu mẫu (chỉ khi kho trống) ---------- */
    const seed = () => write(async db => {
      const c = await one(db, 'SELECT (SELECT COUNT(*) FROM materials)::int + (SELECT COUNT(*) FROM products)::int AS c');
      if (c.c) throw bad('Chỉ nạp dữ liệu mẫu khi kho đang trống');
      const now = Date.now(), DAY = 864e5, t = now - 40 * DAY;
      const S = [['s1', 'Tiệm Hạt Xinh', '12 Hàng Bồ, Hoàn Kiếm, Hà Nội', 'Cửa hàng'], ['s2', 'Len Mộc Shop', 'Shopee · lenmoc.official', 'Online'], ['s3', 'Chợ Đồng Xuân', 'Đồng Xuân, Hoàn Kiếm, Hà Nội', 'Chợ'], ['s4', 'Sáp & Hương', '45 Lê Văn Sỹ, Q.3, TP.HCM', 'Cửa hàng']];
      const M = [['m1', 'Hạt pha lê 6mm', '💎', 'hạt', 320, 100, 800, 's1'], ['m2', 'Dây cước đàn hồi', '🧵', 'm', 18, 10, 3000, 's1'], ['m3', 'Charm bạc nơ', '🎀', 'cái', 6, 10, 12000, 's1'],
        ['m4', 'Len cotton milk', '🧶', 'cuộn', 14, 5, 22000, 's2'], ['m5', 'Bông gòn nhồi', '☁️', 'g', 450, 200, 150, 's2'], ['m6', 'Mắt thú an toàn', '👀', 'cặp', 8, 15, 2500, 's2'],
        ['m7', 'Móc khóa kim loại', '🔑', 'cái', 40, 20, 3500, 's3'], ['m8', 'Sáp đậu nành', '🕯️', 'g', 1800, 500, 180, 's4'], ['m9', 'Tinh dầu oải hương', '🪻', 'ml', 35, 30, 4000, 's4'], ['m10', 'Hũ thủy tinh 100ml', '🫙', 'hũ', 12, 10, 15000, 's4']];
      const P = [['p1', 'Vòng tay pha lê nơ', '📿', 40, 120000, [['m1', 24], ['m2', .3], ['m3', 1]]], ['p2', 'Thỏ len móc khóa', '🐰', 150, 95000, [['m4', .5], ['m5', 20], ['m6', 1], ['m7', 1]]],
        ['p3', 'Nến thơm oải hương', '🕯️', 60, 150000, [['m8', 90], ['m9', 6], ['m10', 1]]], ['p4', 'Gấu len mini', '🧸', 180, 110000, [['m4', .7], ['m5', 30], ['m6', 1]]]];
      const ids = {}; const id = k => ids[k] || (ids[k] = uid(k[0]));
      for (const [i, [k, n, a, ty]] of S.entries()) await db.query('INSERT INTO stores(id,name,address,type,created) VALUES(?,?,?,?,?)', [id(k), n, a, ty, t + i]);
      for (const [i, [k, n, e, u, s, mn, pr, st]] of M.entries())
        await db.query('INSERT INTO materials(id,name,emoji,unit,stock,min,price,store_id,created) VALUES(?,?,?,?,?,?,?,?,?)', [id(k), n, e, u, s, mn, pr, id(st), t + i]);
      for (const [i, [k, n, e, mi, pr, rec]] of P.entries()) {
        await db.query('INSERT INTO products(id,name,emoji,minutes,price,created) VALUES(?,?,?,?,?,?)', [id(k), n, e, mi, pr, t + i]);
        await writeRecipe(db, id(k), rec.map(([m, qq]) => ({ m: id(m), q: qq })));
      }
      // kho thành phẩm theo màu + lịch sử bán, để màn Kho › Thành phẩm có gợi ý làm thêm
      const V = [['p1', 'Hồng', 3], ['p1', 'Trắng', 2], ['p2', '', 2], ['p3', '', 6], ['p4', '', 0]];
      for (const [i, [p, n, s]] of V.entries())
        await db.query('INSERT INTO variants(id,product_id,name,stock,created) VALUES(?,?,?,?,?)', [id('v' + i), id(p), n, s, t + i]);
      for (const [vi, p, n, d] of [[0, 'p1', 2, 3], [1, 'p1', 1, 6], [0, 'p1', 2, 10], [3, 'p3', 1, 5], [3, 'p3', 2, 18], [2, 'p2', 1, 9]])
        await db.query('INSERT INTO stock_moves(id,product_id,variant_id,kind,n,ts,user_id) VALUES(?,?,?,?,?,?,?)', [uid('k'), id(p), id('v' + vi), 'sold', -n, now - d * DAY, actor]);
      // vài đơn đã bán, khoản chi và chi phí cố định để màn Bán hàng và Lãi lỗ có số liệu xem thử
      const O = [[1001, 'p1', 'v0', 2, 120000, 'TikTok', 3], [1002, 'p3', 'v3', 1, 150000, 'Instagram', 5], [1003, 'p1', 'v1', 1, 120000, 'Facebook', 6],
        [1004, 'p2', 'v2', 1, 95000, 'Gặp trực tiếp', 9], [1005, 'p3', 'v3', 2, 150000, 'TikTok', 18], [1006, 'p1', 'v0', 2, 120000, 'TikTok', 35]];
      const COST = { p1: 24 * 800 + .3 * 3000 + 12000, p2: .5 * 22000 + 20 * 150 + 2500 + 3500, p3: 90 * 180 + 6 * 4000 + 15000 };
      for (const [num, p, v, q, price, ch, d] of O) {
        const oid = uid('o'), ts = now - d * DAY;
        await db.query(`INSERT INTO orders(id,num,kind,status,customer,channel,carrier,subtotal,total,pay,paid,created,updated,sent_at,user_id)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [oid, num, 'ready', 'gui', 'Khách mẫu', ch, 'GHTK', q * price, q * price, 'ck', q * price, ts, ts, ts, actor]);
        await db.query('INSERT INTO order_items(order_id,product_id,variant_id,name,qty,price,cost) VALUES(?,?,?,?,?,?,?)', [oid, id(p), id(v), P.find(x => x[0] === p)[1], q, price, COST[p]]);
        await db.query('INSERT INTO payments(id,order_id,amount,method,ts,user_id) VALUES(?,?,?,?,?,?)', [uid('pay'), oid, q * price, 'ck', ts, actor]);
      }
      for (const [n, a, d] of [['Chia chỗ ở xưởng chung', 800000, 5], ['Điện, nước, mạng', 250000, 10]])
        await db.query('INSERT INTO fixed_costs(id,name,amount,day,created,user_id) VALUES(?,?,?,?,?,?)', [uid('fx'), n, a, d, t, actor]);
      for (const [c, a, n, d] of [['Quảng cáo', 200000, 'Đẩy video vòng tay TikTok', 2], ['Bao bì', 180000, 'Hộp giấy kraft + ruy băng', 4]])
        await db.query('INSERT INTO expenses(id,ts,category,amount,note,user_id) VALUES(?,?,?,?,?,?)', [uid('e'), now - d * DAY, c, a, n, actor]);
      const R = [['r1', 's1', 2, [['m1', 200, 800], ['m3', 10, 12000]]], ['r2', 's2', 6, [['m4', 10, 22000], ['m6', 20, 2500]]], ['r3', 's4', 11, [['m8', 2000, 180], ['m10', 12, 15000]]]];
      for (const [k, s, d, its] of R) {
        await db.query('INSERT INTO receipts(id,store_id,date,total,created) VALUES(?,?,?,?,?)', [id(k), id(s), now - d * DAY, its.reduce((a, [, qq, p]) => a + qq * p, 0), now - d * DAY]);
        for (const [m, qq, p] of its) await db.query('INSERT INTO receipt_items(receipt_id,material_id,qty,price) VALUES(?,?,?,?)', [id(k), id(m), qq, p]);
        await addLog(db, 'receipt', id(k), 0, now - d * DAY);
      }
      for (const [p, n, d, type = 'made'] of [['p1', 3, .125], ['p4', 0, 4, 'product'], ['p3', 5, 8], ['p1', 4, 13], ['p3', 4, 16], ['p1', 5, 20], ['p2', 2, 24], ['p3', 6, 29]])
        await addLog(db, type, id(p), n, now - d * DAY);
    });

    async function exportAll() {
      return { exported: new Date().toISOString(), ...await state(), logs: (await sql.query('SELECT id,type,ts,ref,n,likes,user_id FROM logs ORDER BY ts')).map(o => ({ ...o })) };
    }

    return { state, updateProfile, updateStore, deleteStore, createMaterial, updateMaterial, deleteMaterial, adjustMaterial, importMaterials,
      createGroup: b => write(async db => ({ id: await createGroup(db, b) })), updateGroup, deleteGroup, moveMaterials, bulkMaterials,
      createProduct, updateProduct, deleteProduct, makeProduct, createReceipt, updateReceipt, deleteReceipt, toggleLike, setPlan, planDone, seed, exportAll,
      createStore: b => write(db => createStore(db, b)),
      imports: importerFor({ write, one, str, numv, uid, bad, actor, addLog, createStore, receiptInTx, writeRecipe, writeGroups, createGroup, productCost: sales.productCost }), ...sales, salesState: undefined, overheadMap: undefined, costParts: undefined, productCost: undefined, addGoods: undefined, takeForBatch: undefined, pruneSwaps: undefined, parseAlloc: undefined, finance };
  }

  const profile = async () => ({ ...DEFAULT_PROFILE, ...await getSetting(sql, 'profile', {}) });
  return { forActor, profile };
}

module.exports = { openStore, migrate, HttpError, TABLES };
