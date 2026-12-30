// Lãi lỗ + Định giá: khoản chi, chi phí cố định hằng tháng, báo cáo theo tuần / tháng / quý (so với kỳ trước,
// lãi theo từng món, theo kênh), tải CSV, cài đặt định giá (giá công, lãi mong muốn, phí từng kênh) và tạo set quà.
// Doanh thu tính theo đơn tạo trong kỳ (trừ đơn hủy), giá vốn là giá nguyên liệu lúc tạo đơn.

const FINANCE_TABLES = ['fixed_costs'];
const FINANCE_SCHEMA = `
ALTER TABLE products ADD COLUMN IF NOT EXISTS pack double precision NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS fixed_costs (
  id text PRIMARY KEY, name text NOT NULL, amount double precision NOT NULL, day integer NOT NULL DEFAULT 1,
  created double precision NOT NULL, user_id text REFERENCES users(id) ON DELETE SET NULL);
CREATE INDEX IF NOT EXISTS expenses_ts ON expenses(ts);
`;

const DAY = 864e5;
const EXPENSE_CATS = ['Quảng cáo', 'Bao bì', 'Ship', 'Dụng cụ', 'Phí sàn / khác'];
// Dòng trong "Tiền đi đâu". Khoản chi app tự ghi: Ship shop chịu (khi gửi đơn), Hàng hỏng / thất lạc (khi kiểm kho)
const ROW_OF = { 'Bao bì': 'pack', 'Ship': 'ship', 'Ship shop chịu': 'ship', 'Quảng cáo': 'ads', 'Hàng hỏng / thất lạc': 'loss' };
const ROWS = [['cogs', 'Giá vốn nguyên liệu'], ['pack', 'Bao bì'], ['ship', 'Ship shop chịu'], ['ads', 'Quảng cáo'], ['loss', 'Hàng hỏng / thất lạc'], ['other', 'Phí sàn & khác'], ['fixed', 'Chi phí cố định']];
const PRICING_DEFAULT = { rate: 40000, margin: 30, fees: { direct: 0, social: 0, tts: 8, shopee: 10 }, setBox: 25000, setMins: 10 };
const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

// Mốc thời gian theo giờ địa phương (tz = số phút lệch so với UTC, Việt Nam = 420)
function periodOf(period, tz = 420, now = Date.now()) {
  const off = tz * 60000, L = new Date(now + off), y = L.getUTCFullYear(), m = L.getUTCMonth(), d = L.getUTCDate();
  const at = (Y, M, D) => Date.UTC(Y, M, D) - off;
  const mName = (Y, M) => { const x = new Date(Date.UTC(Y, M, 1)); return `T${x.getUTCMonth() + 1}`; };
  if (period === 'w') {
    const s = at(y, m, d - (L.getUTCDay() + 6) % 7);
    return { key: 'w', start: s, end: s + 7 * DAY, prevStart: s - 7 * DAY, label: 'Tuần này', prevLabel: 'tuần trước', factor: 7 / 30, file: new Date(s + off).toISOString().slice(0, 10),
      buckets: WEEKDAYS.map((w, i) => [w, s + i * DAY, s + (i + 1) * DAY]) };
  }
  if (period === 'q') {
    const q = Math.floor(m / 3) * 3, s = at(y, q, 1);
    return { key: 'q', start: s, end: at(y, q + 3, 1), prevStart: at(y, q - 3, 1), label: `Quý ${q / 3 + 1}`, prevLabel: 'quý trước', factor: 3, file: `${y}-Q${q / 3 + 1}`,
      buckets: [3, 2, 1, 0].map(k => { const Q = q - 3 * k, x = new Date(Date.UTC(y, Q, 1)); return [`Q${x.getUTCMonth() / 3 + 1}`, at(y, Q, 1), at(y, Q + 3, 1)]; }) };
  }
  if (period === 'y') {
    const s = at(y, 0, 1);
    // chi phí cố định năm nay: chỉ tính các tháng đã qua (gồm tháng này), năm trước tính đủ 12 tháng
    return { key: 'y', start: s, end: at(y + 1, 0, 1), prevStart: at(y - 1, 0, 1), label: `Năm ${y}`, prevLabel: 'năm trước', factor: m + 1, prevFactor: 12, file: `${y}`,
      buckets: Array.from({ length: 12 }, (_, i) => [`T${i + 1}`, at(y, i, 1), at(y, i + 1, 1)]) };
  }
  const s = at(y, m, 1);
  return { key: 'm', start: s, end: at(y, m + 1, 1), prevStart: at(y, m - 1, 1), label: `Tháng ${m + 1}`, prevLabel: 'tháng trước', factor: 1, file: `${y}-${String(m + 1).padStart(2, '0')}`,
    buckets: [5, 4, 3, 2, 1, 0].map(k => [mName(y, m - k), at(y, m - k, 1), at(y, m - k + 1, 1)]) };
}

function financeFor({ sql, actor, write, one, str, numv, uid, bad, notFound, getSetting, setSetting }) {
  const ordersIn = (a, b) => sql.query("SELECT id, channel, total, subtotal, created FROM orders WHERE status<>'huy' AND created>=? AND created<?", [a, b]);
  const itemsIn = (a, b) => sql.query(`SELECT i.order_id, i.product_id, i.name, i.qty, i.price, i.cost FROM order_items i JOIN orders o ON o.id=i.order_id
    WHERE o.status<>'huy' AND o.created>=? AND o.created<?`, [a, b]);
  const expensesIn = (a, b) => sql.query('SELECT * FROM expenses WHERE ts>=? AND ts<? ORDER BY ts DESC', [a, b]);
  const fixedMonthly = async () => Number((await one(sql, 'SELECT COALESCE(SUM(amount),0)::float8 AS s FROM fixed_costs')).s);

  // Doanh thu, chi phí, lãi của một khoảng thời gian
  async function summary(a, b, factor, fixedM) {
    const [orders, items, exps] = await Promise.all([ordersIn(a, b), itemsIn(a, b), expensesIn(a, b)]);
    const s = { rev: 0, orders: orders.length, cogs: 0, pack: 0, ship: 0, ads: 0, loss: 0, other: 0, fixed: Math.round(fixedM * factor / 1000) * 1000 };
    for (const o of orders) s.rev += o.total;
    for (const i of items) s.cogs += i.qty * i.cost;
    for (const e of exps) s[ROW_OF[e.category] || 'other'] += e.amount;
    s.cogs = Math.round(s.cogs);
    s.costs = ROWS.reduce((t, [k]) => t + s[k], 0);
    s.profit = s.rev - s.costs;
    return { s, orders, items, exps };
  }

  async function report({ period = 'm', tz = 420 } = {}) {
    tz = Number.isFinite(Number(tz)) && Math.abs(tz) <= 840 ? Number(tz) : 420;
    const P = periodOf(['w', 'm', 'q', 'y'].includes(period) ? period : 'm', tz);
    const fixedM = await fixedMonthly();
    const [cur, prev, fixed, trendOrders] = await Promise.all([
      summary(P.start, P.end, P.factor, fixedM), summary(P.prevStart, P.start, P.prevFactor || P.factor, fixedM),
      sql.query('SELECT id, name, amount, day FROM fixed_costs ORDER BY day, created'),
      ordersIn(P.buckets[0][1], P.buckets[P.buckets.length - 1][2]),
    ]);
    const { s, orders, items, exps } = cur;

    // Lãi theo từng món: doanh thu sau giảm giá − giá vốn − phần bao bì, ship, quảng cáo chia theo doanh thu
    const ratio = Object.fromEntries(orders.map(o => [o.id, o.subtotal ? o.total / o.subtotal : 1]));
    const by = {};
    for (const i of items) {
      const k = i.product_id || i.name.split(' · ')[0];
      const x = by[k] || (by[k] = { id: i.product_id, name: i.name.split(' · ')[0], qty: 0, rev: 0, cost: 0 });
      x.qty += i.qty; x.rev += i.qty * i.price * (ratio[i.order_id] ?? 1); x.cost += i.qty * i.cost;
    }
    const shared = s.pack + s.ship + s.ads, revSum = Object.values(by).reduce((t, x) => t + x.rev, 0) || 1;
    const products = Object.values(by).map(x => ({ ...x, rev: Math.round(x.rev), cost: Math.round(x.cost),
      profit: Math.round((x.rev - x.cost - shared * x.rev / revSum) / 1000) * 1000 })).sort((a, b) => b.profit - a.profit);

    const ch = {};
    for (const o of orders) { const c = ch[o.channel || 'Khác'] || (ch[o.channel || 'Khác'] = { name: o.channel || 'Khác', rev: 0, orders: 0 }); c.rev += o.total; c.orders++; }
    const trend = P.buckets.map(([label, a, b]) => ({ label, rev: trendOrders.filter(o => o.created >= a && o.created < b).reduce((t, o) => t + o.total, 0), cur: P.key === 'w' || P.key === 'y' ? Date.now() >= a && Date.now() < b : a === P.start }));

    return {
      period: P.key, label: P.label, prevLabel: P.prevLabel, file: P.file, start: P.start, end: P.end,
      summary: s, prev: { rev: prev.s.rev, profit: prev.s.profit },
      rows: [['rev', 'Doanh thu'], ...ROWS].map(([k, label]) => ({ key: k, label, amount: s[k] })),
      products, channels: Object.values(ch).sort((a, b) => b.rev - a.rev), trend,
      expenses: exps.slice(0, 40).map(e => ({ id: e.id, ts: e.ts, category: e.category, amount: e.amount, note: e.note, auto: !!e.ref })),
      fixed: fixed.map(f => ({ ...f })), fixedMonthly: fixedM, months: P.factor,
    };
  }

  // CSV mở được bằng Excel / Google Sheets (UTF-8 có BOM để hiện đúng dấu tiếng Việt)
  async function csv(q) {
    const r = await report(q);
    const cell = v => typeof v === 'number' ? String(Math.round(v)) : /[",\n]/.test(String(v ?? '')) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? '');
    const lines = [], row = (...a) => lines.push(a.map(cell).join(','));
    row(`Lãi lỗ ${r.label.toLowerCase()} (${r.file})`); row('');
    row('Khoản', 'Số tiền (đ)');
    for (const x of r.rows) row(x.label, x.key === 'rev' ? x.amount : -x.amount);
    row('Còn lại (lãi)', r.summary.profit);
    row(`So với ${r.prevLabel}`, `doanh thu ${r.prev.rev}`, `lãi ${r.prev.profit}`);
    row(''); row('Lãi theo món', 'Đã bán', 'Doanh thu', 'Giá vốn', 'Lãi sau chi phí chia');
    for (const p of r.products) row(p.name, p.qty, p.rev, p.cost, p.profit);
    row(''); row('Kênh', 'Số đơn', 'Doanh thu');
    for (const c of r.channels) row(c.name, c.orders, c.rev);
    row(''); row('Khoản chi', 'Ngày', 'Loại', 'Số tiền');
    for (const e of r.expenses) row(e.note || e.category, new Date(e.ts + 420 * 60000).toISOString().slice(0, 10), e.category, e.amount);
    for (const f of r.fixed) row(f.name, `ngày ${f.day} hằng tháng`, 'Chi phí cố định', f.amount);
    return { name: `lai-lo-${r.file}.csv`, body: '\uFEFF' + lines.join('\r\n') + '\r\n' };
  }

  /* ---------- khoản chi ---------- */
  const addExpense = b => write(async db => {
    if (!EXPENSE_CATS.includes(b.category)) throw bad('Loại chi không hợp lệ');
    const category = b.category;
    const amount = numv(b.amount, 'số tiền'); if (!amount) throw bad('Nhập số tiền');
    const ts = b.date ? new Date(b.date).getTime() : Date.now(); if (!Number.isFinite(ts)) throw bad('Ngày chi không hợp lệ');
    const note = str(b.note, 'ghi chú', { max: 200 });
    if (b.recurring) { // lặp lại hằng tháng → thành chi phí cố định, không ghi thêm khoản chi lẻ (tránh tính 2 lần)
      const id = uid('fx'); await db.query('INSERT INTO fixed_costs(id,name,amount,day,created,user_id) VALUES(?,?,?,?,?,?)', [id, note || category, amount, dayOf(b.day), Date.now(), actor]);
      return { id, fixed: true };
    }
    const id = uid('e');
    await db.query('INSERT INTO expenses(id,ts,category,amount,note,user_id) VALUES(?,?,?,?,?,?)', [id, ts, category, amount, note, actor]);
    return { id };
  });
  const deleteExpense = async id => { if (!(await sql.query('DELETE FROM expenses WHERE id=? RETURNING id', [id])).length) throw notFound('khoản chi'); };
  const dayOf = v => { const d = v === undefined || v === '' ? new Date().getDate() : Number(v); if (!Number.isInteger(d) || d < 1 || d > 31) throw bad('Ngày trả không hợp lệ'); return d; };
  const fixedFields = b => ({ name: str(b.name, 'tên khoản', { required: true, max: 120 }), amount: numv(b.amount, 'số tiền'), day: dayOf(b.day) });
  const addFixed = async b => { const f = fixedFields(b), id = uid('fx');
    await sql.query('INSERT INTO fixed_costs(id,name,amount,day,created,user_id) VALUES(?,?,?,?,?,?)', [id, f.name, f.amount, f.day, Date.now(), actor]); return { id }; };
  const updateFixed = async (id, b) => { const f = fixedFields(b);
    if (!(await sql.query('UPDATE fixed_costs SET name=?,amount=?,day=? WHERE id=? RETURNING id', [f.name, f.amount, f.day, id])).length) throw notFound('chi phí cố định'); };
  const deleteFixed = async id => { if (!(await sql.query('DELETE FROM fixed_costs WHERE id=? RETURNING id', [id])).length) throw notFound('chi phí cố định'); };

  /* ---------- nhập CSV: chi phí cố định, khoản chi ---------- */
  // File mẫu (UTF-8 có BOM để Excel hiện đúng dấu)
  const TEMPLATES = {
    fixed: { name: 'mau-chi-phi-co-dinh.csv', rows: [['ten_khoan', 'so_tien_thang', 'ngay_tra'], ['Thuê chỗ ở xưởng chung', '800000', '5'], ['Điện, nước, mạng', '250000', '10']] },
    expenses: { name: 'mau-khoan-chi.csv', rows: [['ngay', 'loai', 'so_tien', 'ghi_chu'], ['2026-12-20', 'Quảng cáo', '200000', 'Đẩy video TikTok'], ['21/12/2026', 'Bao bì', '180000', 'Hộp giấy kraft'],
      ['', `Loại: ${EXPENSE_CATS.join(' / ')}`, '', 'Ngày: 2026-12-20 hoặc 20/12/2026. Xóa dòng này trước khi nhập']] },
  };
  const template = type => { const t = TEMPLATES[type]; if (!t) throw bad('Loại file mẫu không hợp lệ');
    return { name: t.name, body: '\uFEFF' + t.rows.map(r => r.map(c => /[",;\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join(',')).join('\r\n') + '\r\n' }; };

  // Đọc CSV (dấu phẩy hoặc chấm phẩy, có ngoặc kép)
  function parseCsv(text) {
    const t = String(text || '').replace(/^\uFEFF/, ''); if (t.length > 500000) throw bad('File quá lớn (tối đa 500KB)');
    const first = t.split(/\r?\n/)[0], delim = first.split(';').length > first.split(',').length ? ';' : ',';
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cur.trim()); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(cur.trim()); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur || row.length) { row.push(cur.trim()); rows.push(row); }
    return rows.map((r, i) => ({ line: i + 1, r })).filter(x => x.r.some(c => c !== ''));
  }
  const money = v => { const s = String(v || '').replace(/[^\d]/g, ''); return s ? Number(s) : NaN; }; // "1.050.000đ", "1,050,000" → 1050000
  const isHeader = r => r.some(c => /[a-zđ]/i.test(c)) && !r.some(c => /\d{3,}/.test(c.replace(/[.,\s]/g, '')));
  function dateOf(v, tz = 420) {
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v), y, mo, d;
    if (m) [y, mo, d] = [+m[1], +m[2], +m[3]]; else if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v))) [d, mo, y] = [+m[1], +m[2], +m[3]]; else return NaN;
    const t = Date.UTC(y, mo - 1, d, 12) - tz * 60000; // giữa trưa giờ địa phương
    return new Date(t + tz * 60000).getUTCDate() === d ? t : NaN;
  }
  const catOf = v => { const k = String(v || '').trim().toLowerCase(); return EXPENSE_CATS.find(c => c.toLowerCase() === k) || EXPENSE_CATS.find(c => k && c.toLowerCase().startsWith(k)); };

  // Chi phí cố định: trùng tên → cập nhật số tiền và ngày trả (nhập lại file đã sửa không bị nhân đôi)
  const importFixed = b => write(async db => {
    const rows = parseCsv(b.csv); let added = 0, updated = 0; const skipped = [];
    for (const { line, r } of rows) {
      if (line === 1 && isHeader(r)) continue;
      const name = (r[0] || '').slice(0, 120), amount = money(r[1]), day = r[2] ? Number(String(r[2]).replace(/[^\d]/g, '')) : 1;
      if (!name) { skipped.push({ line, reason: 'thiếu tên khoản' }); continue; }
      if (!(amount > 0)) { skipped.push({ line, reason: 'số tiền không hợp lệ' }); continue; }
      if (!Number.isInteger(day) || day < 1 || day > 31) { skipped.push({ line, reason: 'ngày trả phải từ 1 đến 31' }); continue; }
      const old = await one(db, 'SELECT id FROM fixed_costs WHERE lower(name)=lower(?)', [name]);
      if (old) { await db.query('UPDATE fixed_costs SET amount=?, day=? WHERE id=?', [amount, day, old.id]); updated++; }
      else { await db.query('INSERT INTO fixed_costs(id,name,amount,day,created,user_id) VALUES(?,?,?,?,?,?)', [uid('fx'), name, amount, day, Date.now(), actor]); added++; }
    }
    return { added, updated, skipped };
  });
  // Khoản chi: bỏ qua dòng trùng hệt (cùng ngày, loại, số tiền, ghi chú) để nhập lại không bị tính 2 lần
  const importExpenses = b => write(async db => {
    const rows = parseCsv(b.csv), tz = Number.isFinite(Number(b.tz)) && Math.abs(b.tz) <= 840 ? Number(b.tz) : 420; let added = 0; const skipped = [];
    for (const { line, r } of rows) {
      if (line === 1 && isHeader(r)) continue;
      const ts = dateOf(r[0] || '', tz), category = catOf(r[1]), amount = money(r[2]), note = (r[3] || '').slice(0, 200);
      if (!Number.isFinite(ts)) { skipped.push({ line, reason: 'ngày không hợp lệ' }); continue; }
      if (!category) { skipped.push({ line, reason: `loại phải là: ${EXPENSE_CATS.join(', ')}` }); continue; }
      if (!(amount > 0)) { skipped.push({ line, reason: 'số tiền không hợp lệ' }); continue; }
      const day0 = ts - ((ts + tz * 60000) % DAY + DAY) % DAY;
      if (await one(db, 'SELECT 1 FROM expenses WHERE ts>=? AND ts<? AND category=? AND amount=? AND note=?', [day0, day0 + DAY, category, amount, note])) { skipped.push({ line, reason: 'trùng khoản đã có' }); continue; }
      await db.query('INSERT INTO expenses(id,ts,category,amount,note,user_id) VALUES(?,?,?,?,?,?)', [uid('e'), ts, category, amount, note, actor]); added++;
    }
    return { added, skipped };
  });

  /* ---------- định giá ---------- */
  const pricing = async (db = sql) => { const p = await getSetting(db, 'pricing', {}); return { ...PRICING_DEFAULT, ...p, fees: { ...PRICING_DEFAULT.fees, ...(p.fees || {}) } }; };
  const setPricing = b => write(async db => {
    const cur = await pricing(db), pct = (v, f, def) => { const n = numv(v, f, { def }); if (n > 90) throw bad(`${f} tối đa 90%`); return n; };
    const fees = {}; for (const k of Object.keys(PRICING_DEFAULT.fees)) fees[k] = pct(b.fees?.[k], 'phí kênh', cur.fees[k]);
    await setSetting(db, 'pricing', { rate: numv(b.rate, 'giá công', { def: cur.rate }), margin: pct(b.margin, 'lãi mong muốn', cur.margin), fees,
      setBox: numv(b.setBox, 'hộp quà', { def: cur.setBox }), setMins: Math.round(numv(b.setMins, 'phút gói', { def: cur.setMins })) });
  });
  const setPrice = (pid, b) => write(async db => {
    const price = numv(b.price, 'giá bán'); if (!price) throw bad('Giá bán phải lớn hơn 0');
    if (!(await db.query('UPDATE products SET price=? WHERE id=? RETURNING id', [price, pid])).length) throw notFound('thành phẩm');
  });
  // Set quà / combo thành một thành phẩm mới: công thức gộp, thời gian cộng thêm phút gói, bao bì cộng hộp quà
  const createSet = b => write(async db => {
    const name = str(b.name, 'tên set', { required: true, max: 200 }), price = numv(b.price, 'giá set');
    const cfg = await pricing(db), items = Array.isArray(b.items) ? b.items : [];
    const rec = {}, parts = []; let minutes = cfg.setMins, pack = cfg.setBox;
    for (const it of items) {
      const qty = Number(it.qty); if (!Number.isInteger(qty) || qty < 1 || qty > 99) throw bad('Số lượng trong set không hợp lệ');
      const p = await one(db, 'SELECT id, name, minutes, pack FROM products WHERE id=?', [String(it.p)]); if (!p) throw bad('Món trong set không tồn tại');
      minutes += p.minutes * qty; pack += p.pack * qty; parts.push(`${qty} × ${p.name}`);
      for (const r of await db.query('SELECT material_id, qty FROM recipe_items WHERE product_id=?', [p.id])) rec[r.material_id] = (rec[r.material_id] || 0) + r.qty * qty;
    }
    if (!parts.length) throw bad('Chọn ít nhất 1 món cho set');
    const id = uid('p');
    await db.query('INSERT INTO products(id,name,emoji,minutes,price,created,category,descr,pack) VALUES(?,?,?,?,?,?,?,?,?)',
      [id, name, '🎁', minutes, price, Date.now(), 'Set quà', `Set gồm ${parts.join(', ')}.`, pack]);
    for (const [m, q] of Object.entries(rec)) await db.query('INSERT INTO recipe_items(product_id,material_id,qty) VALUES(?,?,?)', [id, m, Math.round(q * 1000) / 1000]);
    return { id };
  });

  return { report, csv, template, importFixed, importExpenses, addExpense, deleteExpense, addFixed, updateFixed, deleteFixed, pricing, setPricing, setPrice, createSet, fixedMonthly };
}

module.exports = { financeFor, periodOf, FINANCE_SCHEMA, FINANCE_TABLES, EXPENSE_CATS, PRICING_DEFAULT };
