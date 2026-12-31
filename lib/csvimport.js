'use strict';
/* Nhập CSV cho các danh sách: nơi mua, thành phẩm (+ công thức), hàng có sẵn, hóa đơn mua, đơn hàng cũ.
   - Dòng đầu là tên cột; nhận cả tên có dấu/không dấu, hoa/thường, thứ tự cột tùy ý.
   - Trùng tên → cập nhật (thành phẩm, nơi mua), cộng thêm (hàng có sẵn), bỏ qua và báo lại (hóa đơn, đơn hàng trùng hệt).
   - Mỗi nhóm dòng (1 thành phẩm, 1 hóa đơn, 1 đơn) lưu riêng: nhóm lỗi bị bỏ qua, các nhóm khác vẫn lưu. */

const CHANNELS = ['TikTok', 'Instagram', 'Facebook', 'Threads', 'Shopee', 'Gặp trực tiếp', 'Khác'];
const CARRIERS = ['GHTK', 'GHN', 'Viettel Post', 'SPX Express (Shopee)', 'Grab / Ahamove', 'Khách tự lấy', 'Khác'];
const STORE_TYPES = ['Cửa hàng', 'Online', 'Chợ'];
const MAX_TEXT = 500000;

// "Tên món (*)" → "ten_mon"
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd')
  .toLowerCase().replace(/\(.*?\)|\*/g, '').trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

function parseCsv(text, bad) {
  const t = String(text || '').replace(/^\uFEFF/, ''); if (t.length > MAX_TEXT) throw bad('File quá lớn (tối đa 500KB)');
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
// "1.050.000đ" → 1050000; "0,5" / "0.5" → 0.5 (số lẻ dùng cho số lượng)
const moneyOf = v => { const s = String(v ?? '').replace(/[^\d]/g, ''); return s ? Number(s) : NaN; };
const qtyOf = v => { const s = String(v ?? '').trim().replace(/\s/g, ''); if (!s) return NaN;
  const x = /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s.replace(',', '.'); return /^\d*\.?\d+$/.test(x) ? Number(x) : NaN; };
function dateOf(v, tz = 420) {
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v), y, mo, d;
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]]; else if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(v))) [d, mo, y] = [+m[1], +m[2], +m[3]]; else return NaN;
  const t = Date.UTC(y, mo - 1, d, 12) - tz * 60000; // giữa trưa giờ địa phương
  return new Date(t + tz * 60000).getUTCDate() === d ? t : NaN;
}
const listPick = (v, list) => { const k = norm(v); return k ? list.find(x => norm(x) === k) || list.find(x => norm(x).startsWith(k)) : ''; };

/* Cột của từng loại: [khóa, tên cột trong file mẫu, bắt buộc?, tên khác chấp nhận] */
const TYPES = {
  stores: {
    name: 'noi-mua', title: 'Nơi mua',
    cols: [['name', 'ten', 1, ['ten_noi_mua', 'noi_mua']], ['address', 'dia_chi', 0, ['link', 'link_shop']], ['type', 'loai', 0]],
    sample: [['Tiệm vải Naki', '12 Hàng Bông, Hà Nội', 'Cửa hàng'], ['Shop phụ kiện Mây', 'https://shopee.vn/maystore', 'Online'], ['Chợ Đồng Xuân', 'Đồng Xuân, Hoàn Kiếm', 'Chợ']],
  },
  products: {
    name: 'thanh-pham', title: 'Thành phẩm',
    cols: [['name', 'ten_mon', 1, ['ten', 'ten_thanh_pham', 'thanh_pham']], ['price', 'gia_ban', 0, ['gia']], ['minutes', 'phut_lam', 0, ['thoi_gian', 'phut']],
      ['category', 'dong_hang', 0], ['style', 'phong_cach', 0], ['keywords', 'tu_khoa', 0], ['descr', 'mo_ta', 0], ['pack', 'bao_bi', 0, ['chi_phi_bao_bi']],
      ['mat', 'nguyen_lieu', 0], ['q', 'so_luong', 0, ['dinh_muc', 'sl']], ['acc', 'nhom_phu_lieu', 0], ['equip', 'nhom_thiet_bi', 0]],
    sample: [['Túi tote thêu tên', '250000', '90', 'Túi vải', 'Vintage, pastel', 'túi tote thêu tên; quà tặng bạn gái', 'Túi vải canvas thêu tay', '8000', 'Vải canvas', '0.5', 'Phụ liệu may', 'Máy may; Dụng cụ cắt'],
      ['Túi tote thêu tên', '', '', '', '', '', '', '', 'Chỉ thêu', '2', '', ''],
      ['Kẹp tóc nơ lụa', '45000', '20', 'Phụ kiện tóc', 'Tối giản', 'kẹp tóc nơ', '', '3000', 'Vải lụa', '0.2', '', 'Dụng cụ cắt'],
      ['Kẹp tóc nơ lụa', '', '', '', '', '', '', '', 'Kẹp tóc trơn', '1', '', '']],
  },
  goods: {
    name: 'hang-co-san', title: 'Hàng có sẵn trong kho',
    cols: [['name', 'ten_mon', 1, ['ten', 'thanh_pham']], ['variant', 'mau_size', 0, ['mau', 'size', 'phan_loai']], ['n', 'so_luong', 1, ['sl']]],
    sample: [['Túi tote thêu tên', 'Kem', '5'], ['Túi tote thêu tên', 'Đen', '3'], ['Kẹp tóc nơ lụa', '', '12']],
  },
  receipts: {
    name: 'hoa-don-mua', title: 'Hóa đơn mua',
    cols: [['code', 'ma_hoa_don', 0, ['ma', 'so_hoa_don']], ['date', 'ngay', 1, ['ngay_mua']], ['store', 'noi_mua', 0], ['mat', 'nguyen_lieu', 1, ['mat_hang', 'ten']],
      ['unit', 'don_vi', 0], ['q', 'so_luong', 1, ['sl']], ['p', 'don_gia', 1, ['gia']], ['discount', 'giam_gia', 0], ['note', 'ghi_chu', 0]],
    sample: [['HD01', '2026-12-20', 'Tiệm vải Naki', 'Vải canvas', 'mét', '3', '60000', '10000', 'Sale cuối năm'],
      ['HD01', '2026-12-20', 'Tiệm vải Naki', 'Chỉ thêu', 'cuộn', '10', '8000', '', ''],
      ['HD02', '21/12/2026', 'Shop phụ kiện Mây', 'Kẹp tóc trơn', 'cái', '50', '1500', '5%', ''],
      ['HD02', '21/12/2026', 'Shop phụ kiện Mây', 'Vải lụa', 'mét', '2', '45000', '', '']],
  },
  orders: {
    name: 'don-hang', title: 'Đơn hàng cũ',
    cols: [['code', 'ma_don', 0, ['ma']], ['date', 'ngay', 1, ['ngay_dat']], ['customer', 'khach', 0, ['ten_khach', 'khach_hang']], ['phone', 'sdt', 0, ['so_dien_thoai', 'dien_thoai']],
      ['address', 'dia_chi', 0], ['channel', 'kenh', 0, ['kenh_ban']], ['carrier', 'van_chuyen', 0, ['don_vi_giao', 'don_vi_van_chuyen']],
      ['item', 'ten_mon', 1, ['mon', 'san_pham']], ['variant', 'mau_size', 0, ['mau', 'size']], ['qty', 'so_luong', 1, ['sl']], ['price', 'don_gia', 0, ['gia']],
      ['discount', 'giam_gia', 0], ['ship', 'ship_shop_chiu', 0, ['phi_ship_shop_chiu', 'phi_ship']], ['status', 'trang_thai', 0], ['note', 'ghi_chu', 0]],
    sample: [['D001', '2026-11-02', 'Minh Anh', '0901234567', '', 'Instagram', 'GHTK', 'Túi tote thêu tên', 'Kem', '1', '250000', '20000', '', 'Đã xong', ''],
      ['D001', '2026-11-02', 'Minh Anh', '0901234567', '', 'Instagram', 'GHTK', 'Kẹp tóc nơ lụa', '', '2', '45000', '', '', 'Đã xong', ''],
      ['D002', '05/11/2026', 'Lan', '', '', 'Shopee', 'SPX Express (Shopee)', 'Thiệp viết tay', '', '3', '15000', '', '15000', 'Đã xong', 'Món không có trong app vẫn nhập được'],
      ['D003', '2026-11-10', 'Hà', '', '', 'TikTok', 'GHN', 'Kẹp tóc nơ lụa', '', '1', '', '', '', 'Hủy', '']],
  },
};

function template(type, bad) {
  const t = TYPES[type]; if (!t) throw bad('Loại file mẫu không hợp lệ');
  const cell = v => /[",;\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v;
  const lines = [t.cols.map(c => c[1]), ...t.sample].map(r => r.map(cell).join(','));
  return { name: `mau-${t.name}.csv`, body: '\uFEFF' + lines.join('\r\n') + '\r\n' };
}

function importerFor({ write, one, str, numv, uid, bad, actor, addLog, createStore, receiptInTx, writeRecipe, writeGroups, createGroup, productCost }) {
  // Đọc file → [{line, v:{khóa: giá trị}}], báo lỗi nếu thiếu cột bắt buộc
  function rowsOf(type, csv) {
    const spec = TYPES[type], all = parseCsv(csv, bad);
    if (!all.length) throw bad('File trống');
    const head = all[0].r.map(norm), idx = {};
    for (const [k, name, , alias = []] of spec.cols) { const i = head.findIndex(h => h === name || alias.includes(h)); if (i >= 0) idx[k] = i; }
    const miss = spec.cols.filter(c => c[2] && idx[c[0]] === undefined).map(c => c[1]);
    if (miss.length) throw bad(`Thiếu cột: ${miss.join(', ')}. Tải file mẫu để xem đúng tên cột.`);
    const rows = all.slice(1).map(({ line, r }) => ({ line, v: Object.fromEntries(Object.entries(idx).map(([k, i]) => [k, (r[i] ?? '').trim()])) }));
    if (!rows.length) throw bad('File chỉ có dòng tiêu đề, chưa có dữ liệu');
    if (rows.length > 3000) throw bad('Tối đa 3000 dòng mỗi lần');
    return rows;
  }
  // Gom các dòng cùng khóa (giữ thứ tự xuất hiện)
  const groupBy = (rows, key) => { const m = new Map(); for (const r of rows) { const k = key(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return [...m.values()]; };
  const firstOf = (g, k) => (g.find(r => r.v[k]) || g[0]).v[k] || '';
  // Lưu 1 nhóm trong savepoint: lỗi thì hoàn lại riêng nhóm đó
  async function saveGroup(db, g, res, fn) {
    await db.query('SAVEPOINT imp');
    try { const r = await fn(); await db.query('RELEASE SAVEPOINT imp'); return r; }
    catch (e) {
      await db.query('ROLLBACK TO SAVEPOINT imp');
      if (!e.status || e.status >= 500) throw e;
      if (e.dup) { res.dup++; res.dupLines.push(...g.map(r => r.line)); return; } // trùng dữ liệu đã có: bỏ qua, không phải lỗi
      for (const r of g) res.skipped.push({ line: r.line, reason: e.message });
    }
  }
  const out = () => ({ added: 0, updated: 0, dup: 0, dupLines: [], skipped: [] });
  const dupErr = msg => Object.assign(bad(msg), { dup: true });
  const numOr0 = (v, what) => { if (!v) return 0; const n = moneyOf(v); if (!Number.isFinite(n)) throw bad(`${what} không hợp lệ: "${v}"`); return n; };

  /* ---------- nơi mua ---------- */
  const stores = csv => write(async db => {
    const res = out();
    for (const g of groupBy(rowsOf('stores', csv), r => norm(r.v.name))) {
      const r = g[g.length - 1];
      await saveGroup(db, g, res, async () => {
        const name = str(r.v.name, 'tên nơi mua', { required: true, max: 200 });
        const type = listPick(r.v.type, STORE_TYPES), address = str(r.v.address, 'địa chỉ', { max: 500 });
        const ex = await one(db, 'SELECT * FROM stores WHERE lower(name)=lower(?)', [name]);
        if (ex) { await db.query('UPDATE stores SET address=?, type=? WHERE id=?', [address || ex.address, type || ex.type, ex.id]); res.updated++; }
        else { await createStore(db, { name, address, type }); res.added++; }
      });
    }
    return res;
  });

  /* ---------- thành phẩm: mỗi nguyên liệu 1 dòng, các dòng cùng tên món gộp lại ---------- */
  const products = (csv, { recipe: canRecipe = true } = {}) => write(async db => {
    const res = out();
    for (const g of groupBy(rowsOf('products', csv), r => norm(r.v.name))) {
      await saveGroup(db, g, res, async () => {
        const name = str(firstOf(g, 'name'), 'tên món', { required: true, max: 200 });
        const f = { price: firstOf(g, 'price'), minutes: firstOf(g, 'minutes'), category: firstOf(g, 'category'), style: firstOf(g, 'style'),
          keywords: firstOf(g, 'keywords'), descr: firstOf(g, 'descr'), pack: firstOf(g, 'pack') };
        const price = numOr0(f.price, 'giá bán'), pack = numOr0(f.pack, 'bao bì');
        const minutes = f.minutes ? Math.round(qtyOf(f.minutes)) : 0; if (!Number.isFinite(minutes)) throw bad(`Phút làm không hợp lệ: "${f.minutes}"`);
        const recipe = new Map();
        for (const r of g.filter(r => r.v.mat || r.v.q)) {
          if (!r.v.mat) throw bad(`Dòng ${r.line}: có số lượng nhưng thiếu tên nguyên liệu`);
          const q = qtyOf(r.v.q); if (!(q > 0)) throw bad(`Dòng ${r.line}: số lượng nguyên liệu không hợp lệ`);
          const m = await one(db, 'SELECT id FROM materials WHERE lower(name)=lower(?)', [r.v.mat.trim()]);
          if (!m) throw bad(`Nguyên liệu "${r.v.mat}" chưa có trong kho. Nhập nguyên liệu trước rồi nhập lại món này.`);
          recipe.set(m.id, (recipe.get(m.id) || 0) + q);
        }
        const ex = await one(db, 'SELECT * FROM products WHERE lower(name)=lower(?)', [name]);
        const val = (v, cur) => v === '' ? cur : v;
        let id = ex?.id;
        if (ex) {
          await db.query('UPDATE products SET price=?,minutes=?,category=?,style=?,keywords=?,descr=?,pack=? WHERE id=?',
            [f.price ? price : ex.price, f.minutes ? minutes : ex.minutes, val(str(f.category, 'dòng hàng', { max: 80 }), ex.category),
              val(str(f.style, 'phong cách', { max: 200 }), ex.style), val(str(f.keywords, 'từ khóa', { max: 500 }), ex.keywords),
              val(str(f.descr, 'mô tả', { max: 500 }), ex.descr), f.pack ? pack : ex.pack, id]);
          res.updated++;
        } else {
          id = uid('p');
          await db.query('INSERT INTO products(id,name,emoji,minutes,price,created,category,style,keywords,descr,pack) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
            [id, name, '🎁', minutes, price, Date.now(), str(f.category, 'dòng hàng', { max: 80 }), str(f.style, 'phong cách', { max: 200 }),
              str(f.keywords, 'từ khóa', { max: 500 }), str(f.descr, 'mô tả', { max: 500 }), pack]);
          await addLog(db, 'product', id);
          res.added++;
        }
        if (canRecipe && recipe.size) await writeRecipe(db, id, [...recipe].map(([m, q]) => ({ m, q })));
        // nhóm phụ liệu / thiết bị: tên cách nhau bằng dấu ;  (chưa có thì tạo nhóm mới, % / khấu hao = 0 để bạn đặt sau)
        const names = k => firstOf(g, k).split(/[;|]/).map(s => s.trim()).filter(Boolean);
        if (names('acc').length || names('equip').length) {
          const ids = [];
          for (const [k, kind] of [['acc', 'acc'], ['equip', 'equip']]) for (const n of names(k)) ids.push(await createGroup(db, { kind, name: n.slice(0, 60), rate: 0 }));
          await writeGroups(db, id, [...new Set(ids)]);
        }
      });
    }
    return res;
  });

  /* ---------- hàng có sẵn: cộng vào kho thành phẩm, không trừ nguyên liệu ---------- */
  const goods = csv => write(async db => {
    const res = out();
    for (const r of rowsOf('goods', csv)) {
      await saveGroup(db, [r], res, async () => {
        const p = await one(db, 'SELECT id FROM products WHERE lower(name)=lower(?)', [r.v.name]);
        if (!p) throw bad(`Chưa có thành phẩm "${r.v.name}". Nhập thành phẩm trước.`);
        const n = qtyOf(r.v.n); if (!Number.isInteger(n) || n < 1 || n > 100000) throw bad(`Số lượng không hợp lệ: "${r.v.n}"`);
        const vn = str(r.v.variant, 'màu/size', { max: 40 });
        let v = vn ? await one(db, 'SELECT id FROM variants WHERE product_id=? AND lower(name)=lower(?)', [p.id, vn])
          : await one(db, 'SELECT id FROM variants WHERE product_id=? ORDER BY created LIMIT 1', [p.id]);
        if (!v) {
          const blank = vn && await one(db, "SELECT id, stock FROM variants WHERE product_id=? AND name=''", [p.id]);
          if (blank && blank.stock === 0) { await db.query('UPDATE variants SET name=? WHERE id=?', [vn, blank.id]); v = blank; }
          else { v = { id: uid('v') }; await db.query('INSERT INTO variants(id,product_id,name,stock,created) VALUES(?,?,?,?,?)', [v.id, p.id, vn, 0, Date.now()]); }
        }
        await db.query('UPDATE variants SET stock=stock+? WHERE id=?', [n, v.id]);
        await db.query('INSERT INTO stock_moves(id,product_id,variant_id,kind,n,reason,ref,ts,user_id) VALUES(?,?,?,?,?,?,?,?,?)',
          [uid('k'), p.id, v.id, 'edit', n, 'Nhập từ file CSV', null, Date.now(), actor]);
        res.added++;
      });
    }
    return res;
  });

  /* ---------- hóa đơn mua: các dòng cùng mã (hoặc cùng ngày + nơi mua) là 1 hóa đơn ---------- */
  const receipts = (csv, { tz = 420 } = {}) => write(async (db, junk) => {
    const res = out();
    for (const g of groupBy(rowsOf('receipts', csv), r => r.v.code ? 'c:' + norm(r.v.code) : `d:${r.v.date}|${norm(r.v.store)}`)) {
      await saveGroup(db, g, res, async () => {
        const date = dateOf(firstOf(g, 'date'), tz); if (!Number.isFinite(date)) throw bad(`Ngày không hợp lệ: "${firstOf(g, 'date')}" (dùng 2026-12-31 hoặc 31/12/2026)`);
        const sname = firstOf(g, 'store'); let store = '';
        if (sname) { const s = await one(db, 'SELECT id FROM stores WHERE lower(name)=lower(?)', [sname]); store = s ? s.id : await createStore(db, { name: sname }); }
        const items = g.map(r => {
          const q = qtyOf(r.v.q), p = moneyOf(r.v.p);
          if (!(q > 0)) throw bad(`Dòng ${r.line}: số lượng không hợp lệ`);
          if (!Number.isFinite(p)) throw bad(`Dòng ${r.line}: đơn giá không hợp lệ`);
          return { new: { name: r.v.mat, unit: r.v.unit }, q, p };
        });
        const dRaw = firstOf(g, 'discount'), discount = dRaw.trim().endsWith('%') ? dRaw.trim() : dRaw ? numOr0(dRaw, 'giảm giá') : 0;
        const sub = items.reduce((s, i) => s + i.q * i.p, 0);
        const total = sub - (String(discount).endsWith('%') ? Math.round(sub * parseFloat(discount) / 100) : discount);
        const day = 864e5, same = await one(db, 'SELECT 1 FROM receipts WHERE date>=? AND date<? AND COALESCE(store_id,\'\')=? AND abs(total-?)<1',
          [date - day / 2, date + day / 2, store, total]);
        if (same) throw dupErr('Trùng hóa đơn đã có');
        await receiptInTx(db, junk, { date, store: store || '', discount, note: firstOf(g, 'note'), items, photos: [] });
        res.added++;
      });
    }
    return res;
  });

  /* ---------- đơn hàng cũ: để có số liệu lãi lỗ từ trước. Không trừ kho, không trừ nguyên liệu. ---------- */
  const orders = (csv, { tz = 420 } = {}) => write(async db => {
    const res = out();
    await db.query('SELECT pg_advisory_xact_lock(7232)'); // số đơn tăng dần, không trùng
    for (const g of groupBy(rowsOf('orders', csv), r => r.v.code ? 'c:' + norm(r.v.code) : `d:${r.v.date}|${norm(r.v.customer)}|${r.line}`)) {
      await saveGroup(db, g, res, async () => {
        const code = str(firstOf(g, 'code'), 'mã đơn', { max: 40 });
        if (code && await one(db, 'SELECT 1 FROM orders WHERE ext_ref=?', [code])) throw dupErr(`Đơn ${code} đã nhập trước đó`);
        const created = dateOf(firstOf(g, 'date'), tz); if (!Number.isFinite(created)) throw bad(`Ngày không hợp lệ: "${firstOf(g, 'date')}"`);
        const items = [];
        for (const r of g) {
          const qty = qtyOf(r.v.qty); if (!Number.isInteger(qty) || qty < 1 || qty > 999) throw bad(`Dòng ${r.line}: số lượng không hợp lệ`);
          const p = await one(db, 'SELECT id,name,price FROM products WHERE lower(name)=lower(?)', [r.v.item]);
          const price = r.v.price ? moneyOf(r.v.price) : p ? p.price : NaN;
          if (!Number.isFinite(price)) throw bad(`Dòng ${r.line}: thiếu đơn giá ("${r.v.item}" chưa có trong app)`);
          let v = null;
          if (p && r.v.variant) v = await one(db, 'SELECT id,name FROM variants WHERE product_id=? AND lower(name)=lower(?)', [p.id, r.v.variant]);
          const cost = p ? await productCost(db, p.id, v?.id) : 0;
          const label = str((p ? p.name : r.v.item) + (r.v.variant ? ` · ${v?.name || r.v.variant}` : ''), 'tên món', { required: true, max: 200 });
          items.push({ p: p?.id || null, v: v?.id || null, name: label, qty, price, cost });
        }
        const subtotal = items.reduce((t, i) => t + i.qty * i.price, 0);
        const discount = Math.min(subtotal, numOr0(firstOf(g, 'discount'), 'giảm giá')), total = subtotal - discount;
        const ship = numOr0(firstOf(g, 'ship'), 'phí ship');
        const cancel = /huy|hoan|tra/.test(norm(firstOf(g, 'status')));
        const num = (await one(db, 'SELECT COALESCE(MAX(num),1000)::int + 1 AS n FROM orders')).n, id = uid('o');
        await db.query(`INSERT INTO orders(id,num,kind,status,customer,phone,address,channel,note,carrier,ship_payer,ship_fee,subtotal,discount,total,
          pay,paid,created,updated,sent_at,user_id,ext_ref) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [id, num, 'ready', cancel ? 'huy' : 'gui', str(firstOf(g, 'customer'), 'tên khách', { max: 80 }), str(firstOf(g, 'phone'), 'số điện thoại', { max: 20 }),
          str(firstOf(g, 'address'), 'địa chỉ', { max: 300 }), listPick(firstOf(g, 'channel'), CHANNELS) || 'Khác', str(firstOf(g, 'note'), 'ghi chú', { max: 500 }),
          listPick(firstOf(g, 'carrier'), CARRIERS) || 'Khác', ship ? 'shop' : 'customer', ship, subtotal, discount, total,
          'ck', cancel ? 0 : total, created, created, cancel ? null : created, actor, code]);
        for (const i of items) await db.query('INSERT INTO order_items(order_id,product_id,variant_id,name,qty,price,cost) VALUES(?,?,?,?,?,?,?)', [id, i.p, i.v, i.name, i.qty, i.price, i.cost]);
        if (!cancel && total > 0) await db.query('INSERT INTO payments(id,order_id,amount,method,ts,user_id) VALUES(?,?,?,?,?,?)', [uid('pay'), id, total, 'ck', created, actor]);
        if (!cancel && ship > 0) await db.query('INSERT INTO expenses(id,ts,category,amount,note,ref,user_id) VALUES(?,?,?,?,?,?,?)', [uid('e'), created, 'Ship shop chịu', ship, `Đơn #${num}`, id, actor]);
        res.added++;
      });
    }
    return res;
  });

  return { stores, products, goods, receipts, orders, template: type => template(type, bad) };
}

module.exports = { importerFor, TYPES, parseCsv, norm, qtyOf, moneyOf };
