// Bán hàng + kho thành phẩm: đơn hàng (có sẵn / đặt làm), thu tiền (cọc, chuyển khoản, tiền mặt, COD),
// tồn kho theo màu/size, lô sản xuất, kiểm kho (hàng thiếu ghi vào khoản chi) và mã QR nhận tiền của shop.
// Dữ liệu khách (tên, số điện thoại, địa chỉ) chỉ dùng để giao đơn của chính shop.

const SALES_TABLES = ['variants', 'variant_swaps', 'stock_moves', 'orders', 'order_items', 'payments', 'expenses', 'push_subs'];
const SALES_SCHEMA = `
ALTER TABLE users ADD COLUMN IF NOT EXISTS perms text NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS descr text NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS sell_text text;
-- stopped: thời điểm dừng sản xuất (0 = vẫn làm). Món đã dừng không còn trong kế hoạch làm đồ, không làm lô mới, không nhận đơn đặt làm.
ALTER TABLE products ADD COLUMN IF NOT EXISTS stopped double precision NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS variants (
  id text PRIMARY KEY, product_id text NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT '', stock integer NOT NULL DEFAULT 0, created double precision NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS variants_name ON variants (product_id, lower(name));
-- Nguyên liệu riêng của từng màu/size: thay material_id trong công thức chung bằng use_id, định mức giữ nguyên.
-- Không có dòng nào = màu đó dùng đúng công thức chung.
CREATE TABLE IF NOT EXISTS variant_swaps (
  variant_id text NOT NULL REFERENCES variants(id) ON DELETE CASCADE,
  material_id text NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  use_id text NOT NULL REFERENCES materials(id) ON DELETE CASCADE, PRIMARY KEY (variant_id, material_id));
-- Mỗi lần kho thành phẩm thay đổi: made (làm xong lô), sold (gửi đơn), check (kiểm kho), edit
CREATE TABLE IF NOT EXISTS stock_moves (
  id text PRIMARY KEY, product_id text REFERENCES products(id) ON DELETE CASCADE, variant_id text REFERENCES variants(id) ON DELETE SET NULL,
  kind text NOT NULL, n integer NOT NULL, reason text NOT NULL DEFAULT '', ref text, ts double precision NOT NULL,
  user_id text REFERENCES users(id) ON DELETE SET NULL);
CREATE INDEX IF NOT EXISTS stock_moves_ts ON stock_moves(ts);
CREATE TABLE IF NOT EXISTS orders (
  id text PRIMARY KEY, num integer NOT NULL UNIQUE, kind text NOT NULL, status text NOT NULL,
  customer text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '', address text NOT NULL DEFAULT '', profile_url text NOT NULL DEFAULT '',
  channel text NOT NULL DEFAULT '', idea_id text, note text NOT NULL DEFAULT '', ready_by text NOT NULL DEFAULT '',
  carrier text NOT NULL DEFAULT '', deliver_by text NOT NULL DEFAULT '', ship_payer text NOT NULL DEFAULT 'customer',
  ship_fee double precision NOT NULL DEFAULT 0, subtotal double precision NOT NULL DEFAULT 0, discount double precision NOT NULL DEFAULT 0,
  total double precision NOT NULL DEFAULT 0, deposit integer NOT NULL DEFAULT 0, pay text NOT NULL DEFAULT 'ck',
  paid double precision NOT NULL DEFAULT 0, track text NOT NULL DEFAULT '', created double precision NOT NULL,
  updated double precision NOT NULL, sent_at double precision, user_id text REFERENCES users(id) ON DELETE SET NULL);
CREATE INDEX IF NOT EXISTS orders_created ON orders(created);
CREATE TABLE IF NOT EXISTS order_items (
  id serial PRIMARY KEY, order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id text REFERENCES products(id) ON DELETE SET NULL, variant_id text REFERENCES variants(id) ON DELETE SET NULL,
  name text NOT NULL, qty integer NOT NULL, price double precision NOT NULL, cost double precision NOT NULL DEFAULT 0);
-- Hẹn giao: ngày cụ thể (YYYY-MM-DD) + khung giờ (sang/chieu/toi). deliver_by giữ chữ hiển thị (VD "Sớm nhất").
ALTER TABLE orders ADD COLUMN IF NOT EXISTS deliver_date text NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS deliver_slot text NOT NULL DEFAULT '';
-- Món riêng trong đơn đặt làm (không lưu thành thành phẩm): định mức nguyên liệu cho 1 món, JSON [{m, q}]
ALTER TABLE order_items ADD COLUMN IF NOT EXISTS recipe text NOT NULL DEFAULT '';
-- Mã đơn ở hệ thống cũ (nhập từ CSV), để nhập lại file không bị trùng
ALTER TABLE orders ADD COLUMN IF NOT EXISTS ext_ref text NOT NULL DEFAULT '';
-- Thiết bị nhận thông báo đẩy (nhắc hẹn giao)
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint text PRIMARY KEY, p256dh text NOT NULL, auth text NOT NULL,
  user_id text REFERENCES users(id) ON DELETE CASCADE, created double precision NOT NULL);
CREATE TABLE IF NOT EXISTS payments (
  id text PRIMARY KEY, order_id text NOT NULL REFERENCES orders(id) ON DELETE CASCADE, amount double precision NOT NULL,
  method text NOT NULL, ts double precision NOT NULL, user_id text REFERENCES users(id) ON DELETE SET NULL);
CREATE INDEX IF NOT EXISTS payments_ts ON payments(ts);
-- Khoản chi (Lãi lỗ dùng ở bản sau). Bây giờ: hàng thiếu khi kiểm kho, ship shop chịu.
CREATE TABLE IF NOT EXISTS expenses (
  id text PRIMARY KEY, ts double precision NOT NULL, category text NOT NULL, amount double precision NOT NULL,
  note text NOT NULL DEFAULT '', ref text, recurring integer NOT NULL DEFAULT 0, user_id text REFERENCES users(id) ON DELETE SET NULL);
`;

const CHANNELS = ['TikTok', 'Instagram', 'Facebook', 'Threads', 'Shopee', 'Gặp trực tiếp', 'Khác'];
const CARRIERS = ['GHTK', 'GHN', 'Viettel Post', 'SPX Express (Shopee)', 'Grab / Ahamove', 'Khách tự lấy', 'Khác'];
const SLOTS = { sang: 'Sáng (8–12h)', chieu: 'Chiều (13–17h)', toi: 'Tối (18–21h)' };
const PAYS = ['ck', 'cash', 'cod'];
const DEPOSITS = [0, 30, 50];
const KINDS = ['ready', 'custom'];
const LOSS_REASONS = ['Hỏng khi làm', 'Tặng khách', 'Làm mẫu chụp ảnh', 'Thất lạc'];
const LOSS_CATEGORY = 'Hàng hỏng / thất lạc';
const SHIP_CATEGORY = 'Ship shop chịu';
const OPEN = ['cho', 'lam', 'da']; // đơn chưa gửi
const DAY = 864e5;

// Số tiền khách cần trả trước khi shop làm / gửi hàng
const upfront = (total, deposit, pay) => deposit ? Math.round(total * deposit / 100 / 1000) * 1000 : pay === 'cod' ? 0 : total;

function salesFor({ sql, actor, write, one, str, numv, storeImage, uid, bad, notFound, HttpError, getSetting, setSetting, addLog }) {
  const move = (db, pid, vid, kind, n, reason = '', ref = null) =>
    db.query('INSERT INTO stock_moves(id,product_id,variant_id,kind,n,reason,ref,ts,user_id) VALUES(?,?,?,?,?,?,?,?,?)', [uid('k'), pid, vid, kind, n, reason, ref, Date.now(), actor]);

  // Công thức thật của một màu/size: công thức chung, thay nguyên liệu nào màu đó chọn riêng (vid rỗng = công thức chung)
  const recipeOf = (db, pid, vid) => db.query(`SELECT m.id, m.price, m.kind, r.qty FROM recipe_items r
    LEFT JOIN variant_swaps s ON s.material_id=r.material_id AND s.variant_id=?
    JOIN materials m ON m.id=COALESCE(s.use_id, r.material_id) WHERE r.product_id=?`, [vid || '', pid]);
  /* Giá vốn 1 sản phẩm = nguyên liệu trong công thức (giá mua gần nhất)
       + phụ liệu: tổng % các nhóm phụ liệu đã tick × tiền nguyên liệu chính
       + khấu hao: tổng đ/sản phẩm các nhóm thiết bị đã tick */
  async function overheadMap(db, pid = null) {
    const rows = await db.query(`SELECT pg.product_id AS p, g.kind, SUM(g.rate)::float8 AS r FROM product_groups pg JOIN mat_groups g ON g.id=pg.group_id
      ${pid ? 'WHERE pg.product_id=?' : ''} GROUP BY pg.product_id, g.kind`, pid ? [pid] : []);
    const m = {};
    for (const x of rows) { const o = m[x.p] || (m[x.p] = { pct: 0, equip: 0 }); if (x.kind === 'acc') o.pct = x.r; else if (x.kind === 'equip') o.equip = x.r; }
    return m;
  }
  // parts: {main, other} = tiền nguyên liệu chính / nguyên liệu khác trong công thức; ov = {pct, equip}
  const costParts = (main, other, ov = {}) => {
    const acc = main * (ov.pct || 0) / 100, equip = ov.equip || 0;
    return { main, other, acc, equip, total: main + other + acc + equip };
  };
  const partsOf = rows => rows.reduce((t, r) => { t[r.kind === 'main' || !r.kind ? 'main' : 'other'] += r.qty * r.price; return t; }, { main: 0, other: 0 });
  const productCost = async (db, pid, vid) => {
    const p = partsOf(await recipeOf(db, pid, vid)), ov = (await overheadMap(db, pid))[pid];
    return costParts(p.main, p.other, ov).total;
  };

  /* Trừ nguyên liệu. need = Map(id nguyên liệu → số cần). strict: thiếu thì báo lỗi, không trừ gì.
     Khóa theo thứ tự id để hai người bấm cùng lúc không chờ nhau mãi. */
  const r3 = n => Math.round(n * 1000) / 1000;
  async function takeMaterials(db, need, strict) {
    const rows = [];
    for (const id of [...need.keys()].sort()) {
      const m = await one(db, 'SELECT id, name, unit, stock FROM materials WHERE id=? FOR UPDATE', [id]);
      if (m) rows.push({ ...m, q: need.get(id) });
    }
    const short = strict ? rows.filter(m => m.stock + 1e-9 < m.q) : [];
    if (short.length) throw bad('Không đủ: ' + short.map(m => `${m.name} (cần ${r3(m.q)} ${m.unit}, còn ${m.stock})`).join(', '));
    for (const m of rows) await db.query('UPDATE materials SET stock=? WHERE id=?', [Math.max(0, r3(m.stock - m.q)), m.id]);
  }
  const addNeed = (need, rec, n) => { for (const r of rec) need.set(r.id, (need.get(r.id) || 0) + r.qty * n); };
  // Trừ nguyên liệu cho một lô: mỗi màu/size theo công thức của màu đó
  async function takeForBatch(db, pid, alloc) {
    const need = new Map();
    for (const a of alloc) addNeed(need, await recipeOf(db, pid, a.v || await defaultVariant(db, pid)), a.n);
    if (!need.size) throw bad('Thành phẩm chưa có công thức nguyên liệu');
    await takeMaterials(db, need, true);
  }

  // Số đang giữ cho đơn hàng có sẵn chưa gửi, theo từng màu/size
  async function heldMap(db, pid) {
    const rows = await db.query(`SELECT i.variant_id AS v, SUM(i.qty)::int AS n FROM order_items i JOIN orders o ON o.id=i.order_id
      WHERE o.kind='ready' AND o.status IN ('cho','da') AND i.variant_id IS NOT NULL ${pid ? 'AND i.product_id=?' : ''} GROUP BY i.variant_id`, pid ? [pid] : []);
    return Object.fromEntries(rows.map(r => [r.v, r.n]));
  }

  // Sản phẩm chưa có màu/size nào: tạo một dòng "chung" (tên rỗng) để chứa tồn kho
  async function defaultVariant(db, pid) {
    const v = await one(db, 'SELECT id FROM variants WHERE product_id=? ORDER BY created LIMIT 1', [pid]);
    if (v) return v.id;
    const id = uid('v');
    await db.query('INSERT INTO variants(id,product_id,name,stock,created) VALUES(?,?,?,?,?)', [id, pid, '', 0, Date.now()]);
    return id;
  }

  /* Cộng thành phẩm vừa làm xong vào kho. alloc = [{v: id màu/size, n}] (v rỗng = dòng đầu tiên). Gọi trong transaction của lô sản xuất. */
  async function addGoods(db, pid, alloc) {
    for (const a of alloc) {
      const vid = a.v ? String(a.v) : await defaultVariant(db, pid);
      const rows = await db.query('UPDATE variants SET stock=stock+? WHERE id=? AND product_id=? RETURNING id', [a.n, vid, pid]);
      if (!rows.length) throw bad('Màu/size không thuộc thành phẩm này');
      await move(db, pid, vid, 'made', a.n);
    }
  }
  // Dùng cho POST /api/products/:id/make: {n} hoặc {items:[{v, n}]}
  function parseAlloc(b) {
    if (Array.isArray(b.items)) {
      const items = b.items.map(i => ({ v: i.v ? String(i.v) : null, n: Number(i.n) }))
        .filter(i => { if (!Number.isInteger(i.n) || i.n < 0) throw bad('Số lượng làm không hợp lệ'); return i.n > 0; });
      if (!items.length) throw bad('Chọn số đã làm xong cho ít nhất 1 màu/size');
      return { n: items.reduce((t, i) => t + i.n, 0), alloc: items };
    }
    return { n: b.n, alloc: [{ v: null, n: Number(b.n) }] };
  }

  /* ---------- màu / size ---------- */
  const vname = v => str(v, 'tên màu/size', { max: 40 });
  // swaps = {id nguyên liệu trong công thức chung: id nguyên liệu dùng thay}. undefined = giữ nguyên.
  async function writeSwaps(db, pid, vid, swaps) {
    if (swaps === undefined) return;
    if (!swaps || typeof swaps !== 'object') throw bad('Nguyên liệu của màu/size không hợp lệ');
    const unit = u => u.trim().toLowerCase();
    const base = await db.query('SELECT m.id, m.name, m.unit FROM recipe_items r JOIN materials m ON m.id=r.material_id WHERE r.product_id=?', [pid]);
    await db.query('DELETE FROM variant_swaps WHERE variant_id=?', [vid]);
    for (const [from, to] of Object.entries(swaps)) {
      if (!to || to === from) continue;
      const b = base.find(x => x.id === from); if (!b) throw bad('Công thức chung vừa thay đổi, mở lại màu/size này rồi chọn lại');
      const m = await one(db, 'SELECT id, name, unit FROM materials WHERE id=?', [String(to)]); if (!m) throw bad('Nguyên liệu không tồn tại');
      if (unit(m.unit) !== unit(b.unit)) throw bad(`${m.name} tính theo ${m.unit}, còn ${b.name} tính theo ${b.unit}. Chọn nguyên liệu cùng đơn vị.`);
      await db.query('INSERT INTO variant_swaps(variant_id,material_id,use_id) VALUES(?,?,?)', [vid, from, m.id]);
    }
  }
  /* Công thức chung bỏ một nguyên liệu: lựa chọn riêng gắn với nó không còn nghĩa. Trả về tên các màu bị ảnh hưởng để nhắc chọn lại. */
  async function pruneSwaps(db, pid) {
    const gone = await db.query(`DELETE FROM variant_swaps s USING variants v WHERE v.id=s.variant_id AND v.product_id=?
      AND s.material_id NOT IN (SELECT material_id FROM recipe_items WHERE product_id=?) RETURNING v.name`, [pid, pid]);
    return [...new Set(gone.map(g => g.name || 'Chung'))];
  }
  const addVariant = (pid, b) => write(async db => {
    if (!await one(db, 'SELECT 1 FROM products WHERE id=?', [pid])) throw notFound('thành phẩm');
    const name = vname(b.name); if (!name) throw bad('Thiếu tên màu/size');
    if (await one(db, 'SELECT 1 FROM variants WHERE product_id=? AND lower(name)=lower(?)', [pid, name])) throw bad('Màu/size này đã có');
    // Dòng "chung" chưa có hàng thì đổi tên luôn thay vì để lại một dòng trống
    const blank = await one(db, "SELECT id, stock FROM variants WHERE product_id=? AND name=''", [pid]);
    const id = blank && blank.stock === 0 ? blank.id : uid('v');
    if (id === blank?.id) await db.query('UPDATE variants SET name=? WHERE id=?', [name, id]);
    else await db.query('INSERT INTO variants(id,product_id,name,stock,created) VALUES(?,?,?,?,?)', [id, pid, name, 0, Date.now()]);
    await writeSwaps(db, pid, id, b.swaps);
    return { id };
  });
  const renameVariant = (id, b) => write(async db => {
    const v = await one(db, 'SELECT * FROM variants WHERE id=?', [id]); if (!v) throw notFound('màu/size');
    const name = vname(b.name);
    if (await one(db, 'SELECT 1 FROM variants WHERE product_id=? AND lower(name)=lower(?) AND id<>?', [v.product_id, name, id])) throw bad('Màu/size này đã có');
    await db.query('UPDATE variants SET name=? WHERE id=?', [name, id]);
    await writeSwaps(db, v.product_id, id, b.swaps);
  });
  const deleteVariant = id => write(async db => {
    const v = await one(db, 'SELECT * FROM variants WHERE id=? FOR UPDATE', [id]); if (!v) throw notFound('màu/size');
    if (v.stock > 0) throw bad('Còn hàng trong kho, kiểm kho về 0 trước khi xóa');
    if ((await heldMap(db, v.product_id))[id]) throw bad('Đang có đơn giữ màu/size này');
    await db.query('DELETE FROM variants WHERE id=?', [id]);
  });

  /* ---------- kiểm kho / hàng lỗi ---------- */
  // counts = {variantId: số đếm thực tế}. Hàng thiếu × giá vốn → khoản chi.
  const checkStock = (pid, b) => write(async db => {
    const p = await one(db, 'SELECT name FROM products WHERE id=?', [pid]); if (!p) throw notFound('thành phẩm');
    const counts = b.counts && typeof b.counts === 'object' ? b.counts : {};
    const reason = LOSS_REASONS.includes(b.reason) ? b.reason : LOSS_REASONS[0];
    const vs = await db.query('SELECT * FROM variants WHERE product_id=? FOR UPDATE', [pid]);
    let missing = 0, extra = 0, loss = 0;
    for (const [vid, raw] of Object.entries(counts)) {
      const v = vs.find(x => x.id === vid); if (!v) throw bad('Màu/size không thuộc thành phẩm này');
      const n = Number(raw); if (!Number.isInteger(n) || n < 0 || n > 100000) throw bad('Số đếm không hợp lệ');
      const d = n - v.stock; if (!d) continue;
      await db.query('UPDATE variants SET stock=? WHERE id=?', [n, vid]);
      await move(db, pid, vid, 'check', d, d < 0 ? reason : 'Đếm dư');
      if (d < 0) { missing -= d; loss -= d * await productCost(db, pid, vid); } else extra += d;
    }
    loss = Math.round(loss);
    if (missing) {
      if (loss > 0) await db.query('INSERT INTO expenses(id,ts,category,amount,note,ref,user_id) VALUES(?,?,?,?,?,?,?)',
        [uid('e'), Date.now(), LOSS_CATEGORY, loss, `${missing} × ${p.name} · ${reason.toLowerCase()}`, pid, actor]);
    }
    return { missing, extra, loss };
  });

  // Mô tả đăng bán: null = để app tự viết từ mô tả + màu còn hàng + giá
  // Dừng / làm lại một thành phẩm. Hàng còn trong kho vẫn bán được.
  const setStopped = (pid, b) => write(async db => {
    const p = await one(db, 'SELECT id, stopped FROM products WHERE id=?', [String(pid)]); if (!p) throw notFound('thành phẩm');
    const stopped = b.stopped ? (p.stopped || Date.now()) : 0;
    await db.query('UPDATE products SET stopped=? WHERE id=?', [stopped, p.id]);
    return { stopped };
  });
  const setSellText = (pid, b) => write(async db => {
    const text = b.text === null ? null : str(b.text, 'mô tả đăng bán', { max: 2000 });
    if (!(await db.query('UPDATE products SET sell_text=? WHERE id=? RETURNING id', [text || null, pid])).length) throw notFound('thành phẩm');
  });

  /* ---------- đơn hàng ---------- */
  const pick = (v, list, field) => { if (v === undefined || v === null || v === '') return list[0]; if (!list.includes(v)) throw bad(`${field} không hợp lệ`); return v; };
  const contact = b => ({
    customer: str(b.customer, 'tên khách', { max: 80 }), phone: str(b.phone, 'số điện thoại', { max: 20 }),
    address: str(b.address, 'địa chỉ', { max: 300 }), profile_url: str(b.profile_url, 'link trang khách', { max: 300 }),
    note: str(b.note, 'yêu cầu riêng', { max: 500 }), ready_by: str(b.ready_by, 'hẹn xong', { max: 40 }),
    deliver_by: str(b.deliver_by, 'hẹn giao', { max: 40 }), track: str(b.track, 'mã vận đơn', { max: 60 }),
    ...deliverAt(b),
  });
  // Ngày giao cụ thể + khung giờ. Bỏ trống ngày = không hẹn ngày (khung giờ cũng bỏ).
  function deliverAt(b) {
    const date = String(b.deliver_date ?? '').trim();
    if (!date) return { deliver_date: '', deliver_slot: '' };
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date), t = d && Date.UTC(+d[1], +d[2] - 1, +d[3]);
    if (!d || new Date(t).getUTCDate() !== +d[3]) throw bad('Ngày giao không hợp lệ');
    const slot = String(b.deliver_slot ?? '');
    if (slot && !SLOTS[slot]) throw bad('Khung giờ giao không hợp lệ');
    return { deliver_date: date, deliver_slot: slot };
  }
  const checkUrl = u => { if (u && !/^https?:\/\//i.test(u)) throw bad('Link trang khách phải bắt đầu bằng http(s)://'); return u; };

  const createOrder = b => write(async db => {
    const kind = pick(b.kind, KINDS, 'Loại đơn');
    const c = contact(b); checkUrl(c.profile_url);
    const channel = pick(b.channel, CHANNELS, 'Kênh bán'), carrier = pick(b.carrier, CARRIERS, 'Đơn vị giao');
    const pay = pick(b.pay, PAYS, 'Cách thu tiền'), deposit = Number(b.deposit || 0);
    if (!DEPOSITS.includes(deposit)) throw bad('Mức cọc không hợp lệ');
    const shipPayer = b.ship_payer === 'shop' ? 'shop' : 'customer';
    const shipFee = shipPayer === 'shop' ? numv(b.ship_fee, 'phí ship') : 0;
    let ideaId = b.idea_id ? String(b.idea_id) : null;
    if (ideaId && !await one(db, 'SELECT 1 FROM content_ideas WHERE id=?', [ideaId])) ideaId = null; // bài đăng ở tab Xu hướng

    const raw = Array.isArray(b.items) ? b.items : [];
    if (!raw.length) throw bad('Đơn cần ít nhất 1 món');
    if (raw.length > 50) throw bad('Tối đa 50 dòng mỗi đơn');
    const held = kind === 'ready' ? await heldMap(db) : {};
    const items = [];
    for (const i of raw) {
      const qty = Number(i.qty);
      if (!Number.isInteger(qty) || qty < 1 || qty > 999) throw bad('Số lượng món không hợp lệ');
      if (!i.p) { // món riêng (chỉ đơn đặt làm)
        if (kind !== 'custom') throw bad('Món riêng chỉ dùng cho đơn đặt làm');
        items.push({ ...await oneOff(db, i), qty });
        continue;
      }
      const p = await one(db, 'SELECT id,name,price,stopped FROM products WHERE id=?', [String(i.p)]); if (!p) throw bad('Thành phẩm trong đơn không tồn tại');
      if (p.stopped && kind === 'custom') throw bad(`${p.name} đã dừng sản xuất, không nhận đơn đặt làm`);
      let v = null;
      if (i.v) { v = await one(db, 'SELECT * FROM variants WHERE id=? AND product_id=? FOR UPDATE', [String(i.v), p.id]); if (!v) throw bad('Màu/size trong đơn không tồn tại'); }
      else if (kind === 'ready') { v = await one(db, 'SELECT * FROM variants WHERE product_id=? ORDER BY created LIMIT 1 FOR UPDATE', [p.id]); }
      const label = p.name + (v?.name ? ` · ${v.name}` : '');
      if (kind === 'ready') {
        const free = v ? v.stock - (held[v.id] || 0) : 0;
        if (qty > free) throw bad(`Không đủ hàng: ${label} còn ${Math.max(0, free)}`);
        held[v.id] = (held[v.id] || 0) + qty;
      }
      items.push({ p: p.id, v: v?.id || null, name: label, qty, price: p.price, cost: await productCost(db, p.id, v?.id), recipe: '' });
    }
    const subtotal = items.reduce((t, i) => t + i.qty * i.price, 0);
    const discount = Math.min(subtotal, numv(b.discount, 'giảm giá'));
    const total = subtotal - discount;
    const status = upfront(total, deposit, pay) > 0 ? 'cho' : kind === 'custom' ? 'lam' : 'da';

    await db.query('SELECT pg_advisory_xact_lock(7232)'); // số đơn tăng dần, không trùng
    const num = (await one(db, 'SELECT COALESCE(MAX(num),1000)::int + 1 AS n FROM orders')).n;
    const id = uid('o'), now = Date.now();
    await db.query(`INSERT INTO orders(id,num,kind,status,customer,phone,address,profile_url,channel,idea_id,note,ready_by,carrier,deliver_by,
      ship_payer,ship_fee,subtotal,discount,total,deposit,pay,paid,track,created,updated,user_id,deliver_date,deliver_slot) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [id, num, kind, status, c.customer, c.phone, c.address, c.profile_url, channel, ideaId, kind === 'custom' ? c.note : '', kind === 'custom' ? c.ready_by : '',
      carrier, c.deliver_by, shipPayer, shipFee, subtotal, discount, total, deposit, pay, 0, '', now, now, actor, c.deliver_date, c.deliver_slot]);
    for (const i of items) await db.query('INSERT INTO order_items(order_id,product_id,variant_id,name,qty,price,cost,recipe) VALUES(?,?,?,?,?,?,?,?)', [id, i.p, i.v, i.name, i.qty, i.price, i.cost, i.recipe]);
    return { id, num, status };
  });

  /* Món riêng của đơn đặt làm: tên, giá, nguyên liệu cho 1 món (để trừ kho khi làm xong).
     save = true → lưu luôn thành thành phẩm mới (dùng lại cho đơn sau), công thức lưu vào thành phẩm. */
  async function oneOff(db, i) {
    const name = str(i.name, 'tên món riêng', { required: true, max: 120 });
    const price = numv(i.price, 'giá món riêng');
    const raw = Array.isArray(i.recipe) ? i.recipe : [];
    if (raw.length > 30) throw bad('Tối đa 30 nguyên liệu cho một món');
    const rec = {};
    for (const r of raw) {
      const q = Number(r.q); if (!(q > 0) || q > 1e6) throw bad(`Định mức nguyên liệu của "${name}" không hợp lệ`);
      if (!await one(db, 'SELECT 1 FROM materials WHERE id=?', [String(r.m)])) throw bad('Nguyên liệu không tồn tại');
      rec[String(r.m)] = Math.round(((rec[String(r.m)] || 0) + q) * 1000) / 1000;
    }
    const list = Object.entries(rec).map(([m, q]) => ({ m, q }));
    let cost = 0;
    for (const r of list) cost += r.q * Number((await one(db, 'SELECT price FROM materials WHERE id=?', [r.m])).price || 0);
    if (!i.save) return { p: null, v: null, name, price, cost, recipe: JSON.stringify(list) };
    const id = uid('p'), minutes = Math.round(numv(i.minutes, 'thời gian làm', { def: 0 }));
    await db.query('INSERT INTO products(id,name,emoji,minutes,price,created,category,descr) VALUES(?,?,?,?,?,?,?,?)',
      [id, name, '✨', minutes, price, Date.now(), 'Đặt làm', str(i.descr, 'mô tả', { max: 300 })]);
    for (const r of list) await db.query('INSERT INTO recipe_items(product_id,material_id,qty) VALUES(?,?,?)', [id, r.m, r.q]);
    return { p: id, v: null, name, price, cost, recipe: '' };
  }

  // Sửa thông tin khách / giao hàng (không sửa món và tiền sau khi đã tạo đơn)
  const updateOrder = (id, b) => write(async db => {
    const o = await one(db, 'SELECT * FROM orders WHERE id=? FOR UPDATE', [id]); if (!o) throw notFound('đơn hàng');
    const c = contact({ ...o, ...b }); checkUrl(c.profile_url);
    const carrier = b.carrier !== undefined ? pick(b.carrier, CARRIERS, 'Đơn vị giao') : o.carrier;
    const channel = b.channel !== undefined ? pick(b.channel, CHANNELS, 'Kênh bán') : o.channel;
    await db.query('UPDATE orders SET customer=?,phone=?,address=?,profile_url=?,note=?,ready_by=?,deliver_by=?,track=?,carrier=?,channel=?,deliver_date=?,deliver_slot=?,updated=? WHERE id=?',
      [c.customer, c.phone, c.address, c.profile_url, c.note, c.ready_by, c.deliver_by, c.track, carrier, channel, c.deliver_date, c.deliver_slot, Date.now(), id]);
  });

  const receive = (db, o, amount, method) => db.query('INSERT INTO payments(id,order_id,amount,method,ts,user_id) VALUES(?,?,?,?,?,?)', [uid('pay'), o.id, amount, method, Date.now(), actor]);

  // Đặt làm xong: trừ nguyên liệu theo định mức (không chặn khi kho thiếu, vì món đã làm xong thật)
  async function useMaterials(db, o) {
    const need = new Map();
    for (const i of await db.query('SELECT product_id, variant_id, qty, recipe FROM order_items WHERE order_id=?', [o.id])) {
      // thành phẩm: định mức đang lưu (theo màu/size nếu đơn có chọn); món riêng: định mức ghi trong dòng đơn
      addNeed(need, i.product_id ? await recipeOf(db, i.product_id, i.variant_id)
        : (i.recipe ? JSON.parse(i.recipe) : []).map(x => ({ id: x.m, qty: x.q })), i.qty);
      if (i.product_id) await addLog(db, 'made', i.product_id, i.qty);
    }
    await takeMaterials(db, need, false);
  }
  async function ship(db, o, track) {
    if (o.kind === 'ready') for (const i of await db.query('SELECT * FROM order_items WHERE order_id=?', [o.id])) {
      if (!i.variant_id) continue;
      await db.query('UPDATE variants SET stock=GREATEST(0, stock-?) WHERE id=?', [i.qty, i.variant_id]);
      await move(db, i.product_id, i.variant_id, 'sold', -i.qty, '', o.id);
    }
    if (o.ship_payer === 'shop' && o.ship_fee > 0)
      await db.query('INSERT INTO expenses(id,ts,category,amount,note,ref,user_id) VALUES(?,?,?,?,?,?,?)', [uid('e'), Date.now(), SHIP_CATEGORY, o.ship_fee, `Đơn #${o.num}`, o.id, actor]);
    return { status: 'gui', sent_at: Date.now(), track: track || o.track };
  }

  /* Bước tiếp theo của đơn (một nút bấm). b.from = trạng thái giao diện đang thấy, để bấm 2 lần không chạy 2 bước. */
  const advanceOrder = (id, b) => write(async db => {
    const o = await one(db, 'SELECT * FROM orders WHERE id=? FOR UPDATE', [id]); if (!o) throw notFound('đơn hàng');
    if (b.from && b.from !== o.status) throw new HttpError(409, 'Đơn vừa được người khác cập nhật, xem lại nhé');
    const owed = o.total - o.paid, track = str(b.track, 'mã vận đơn', { max: 60 });
    let next = {};
    if (o.status === 'cho') {
      const amt = Math.min(owed, upfront(o.total, o.deposit, o.pay));
      await receive(db, o, amt, o.deposit ? 'ck' : o.pay); // tiền cọc luôn chuyển khoản
      next = { status: o.kind === 'custom' ? 'lam' : 'da', paid: o.paid + amt };
    } else if (o.status === 'lam') {
      await useMaterials(db, o); next = { status: 'da' };
    } else if (o.status === 'da') {
      if (owed > 0 && o.pay !== 'cod') { await receive(db, o, owed, o.pay); next.paid = o.total; }
      next = { ...next, ...await ship(db, o, track) };
    } else if (o.status === 'gui' && owed > 0) {
      await receive(db, o, owed, o.pay); next = { paid: o.total };
    } else throw bad('Đơn này đã xong');
    const cols = Object.keys(next);
    await db.query(`UPDATE orders SET ${cols.map(k => k + '=?').join(',')}, updated=? WHERE id=?`, [...cols.map(k => next[k]), Date.now(), id]);
    return { status: next.status || o.status };
  });

  const cancelOrder = id => write(async db => {
    const o = await one(db, 'SELECT status FROM orders WHERE id=? FOR UPDATE', [id]); if (!o) throw notFound('đơn hàng');
    if (!OPEN.includes(o.status)) throw bad(o.status === 'huy' ? 'Đơn đã hủy' : 'Đơn đã gửi, không hủy được');
    await db.query("UPDATE orders SET status='huy', updated=? WHERE id=?", [Date.now(), id]); // hàng đang giữ tự trả lại kho
  });

  /* ---------- mã QR nhận tiền (ảnh QR tĩnh của ngân hàng) ---------- */
  const setPayment = b => write(async (db, junk) => {
    const cur = await getSetting(db, 'payment', {});
    const next = { bank: str(b.bank ?? cur.bank, 'ngân hàng', { max: 60 }), account: str(b.account ?? cur.account, 'số tài khoản', { max: 30 }),
      holder: str(b.holder ?? cur.holder, 'chủ tài khoản', { max: 80 }),
      prefix: str(b.prefix ?? cur.prefix, 'mã nội dung chuyển khoản', { max: 8 }).toUpperCase().replace(/[^A-Z0-9]/g, '') };
    next.qr = await storeImage(b.qr, cur.qr, junk);
    await setSetting(db, 'payment', next);
  });

  /* ---------- dữ liệu cho giao diện ---------- */
  async function salesState() {
    const since = Date.now() - 90 * DAY;
    const [variants, held, moves, orders, items, pays, payment, sold, swaps, costs] = await Promise.all([
      sql.query('SELECT * FROM variants ORDER BY created'), heldMap(sql),
      sql.query('SELECT * FROM stock_moves WHERE ts>? ORDER BY ts DESC LIMIT 400', [Date.now() - 60 * DAY]),
      sql.query(`SELECT * FROM orders WHERE status IN ('cho','lam','da') OR (status='gui' AND paid<total) OR created>? ORDER BY created DESC LIMIT 400`, [since]),
      sql.query(`SELECT i.* FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.status IN ('cho','lam','da') OR (o.status='gui' AND o.paid<o.total) OR o.created>? ORDER BY i.id`, [since]),
      sql.query('SELECT * FROM payments WHERE ts>? ORDER BY ts', [since]),
      getSetting(sql, 'payment', {}),
      // bán được bao nhiêu (đơn có sẵn đã gửi) trong 14 và 30 ngày: để gợi ý làm thêm
      sql.query(`SELECT product_id AS p, SUM(CASE WHEN ts>? THEN -n ELSE 0 END)::int AS d14, SUM(-n)::int AS d30
        FROM stock_moves WHERE kind='sold' AND ts>? GROUP BY product_id`, [Date.now() - 14 * DAY, Date.now() - 30 * DAY]),
      sql.query('SELECT * FROM variant_swaps'),
      sql.query(`SELECT v.id, SUM(CASE WHEN m.kind='main' THEN r.qty*m.price ELSE 0 END)::float8 AS main,
        SUM(CASE WHEN m.kind='main' THEN 0 ELSE r.qty*m.price END)::float8 AS other FROM variants v JOIN recipe_items r ON r.product_id=v.product_id
        LEFT JOIN variant_swaps s ON s.variant_id=v.id AND s.material_id=r.material_id
        JOIN materials m ON m.id=COALESCE(s.use_id, r.material_id) GROUP BY v.id`),
    ]);
    const ovs = await overheadMap(sql), byV = Object.fromEntries(costs.map(c => [c.id, c]));
    const costOf = Object.fromEntries(variants.map(v => [v.id, Math.round(costParts(byV[v.id]?.main || 0, byV[v.id]?.other || 0, ovs[v.product_id]).total)]));
    return {
      variants: variants.map(v => ({ id: v.id, p: v.product_id, name: v.name, stock: v.stock, held: held[v.id] || 0, cost: costOf[v.id] || 0,
        swap: Object.fromEntries(swaps.filter(s => s.variant_id === v.id).map(s => [s.material_id, s.use_id])) })),
      moves: moves.map(m => ({ id: m.id, p: m.product_id, v: m.variant_id, kind: m.kind, n: m.n, reason: m.reason, ref: m.ref, ts: m.ts, user: m.user_id })),
      orders: orders.map(o => ({ id: o.id, num: o.num, kind: o.kind, status: o.status, customer: o.customer, phone: o.phone, address: o.address,
        profile_url: o.profile_url, channel: o.channel, idea: o.idea_id, note: o.note, ready_by: o.ready_by, carrier: o.carrier, deliver_by: o.deliver_by, deliver_date: o.deliver_date, deliver_slot: o.deliver_slot,
        ship_payer: o.ship_payer, ship_fee: o.ship_fee, subtotal: o.subtotal, discount: o.discount, total: o.total, deposit: o.deposit, pay: o.pay,
        paid: o.paid, track: o.track, created: o.created, sent_at: o.sent_at, user: o.user_id,
        items: items.filter(i => i.order_id === o.id).map(i => ({ p: i.product_id, v: i.variant_id, name: i.name, qty: i.qty, price: i.price, cost: i.cost, own: !i.product_id })),
        payments: pays.filter(p => p.order_id === o.id).map(p => ({ amount: p.amount, method: p.method, ts: p.ts })) })),
      payment: { bank: '', account: '', holder: '', prefix: '', qr: null, ...payment },
      sold: Object.fromEntries(sold.map(r => [r.p, { d14: r.d14, d30: r.d30 }])),
    };
  }

  return { overheadMap, costParts, productCost, addGoods, takeForBatch, pruneSwaps, parseAlloc, addVariant, renameVariant, deleteVariant, checkStock, setSellText, setStopped,
    createOrder, updateOrder, advanceOrder, cancelOrder, setPayment, salesState };
}

module.exports = { salesFor, SALES_SCHEMA, SALES_TABLES, CHANNELS, CARRIERS, SLOTS, LOSS_REASONS, upfront };
