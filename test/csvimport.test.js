// Test nhập CSV: nơi mua, thành phẩm (+ công thức nhiều dòng), hàng có sẵn, hóa đơn, đơn hàng cũ.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../server');

let server, base, dataDir, cookie = '';
test.before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'crevia-csv-'));
  server = await createServer({ dataDir, pgPath: 'memory://' });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
const call = async (method, url, body) => {
  const r = await fetch(base + url, { method, headers: { cookie, ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}) }, body: method !== 'GET' ? JSON.stringify(body || {}) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, body: json, text };
};
const ok = async (...a) => { const r = await call(...a); assert.equal(r.status, 200, r.text); return r.body; };
const st = () => ok('GET', '/api/state');
const imp = (type, csv) => ok('POST', `/api/import/${type}`, { csv, tz: 420 });

test('file mẫu tải được cho mọi loại, và nhập lại chính file mẫu không lỗi', async () => {
  await ok('POST', '/api/auth/setup', { name: 'Mai', pin: '123456' });
  for (const t of ['stores', 'products', 'goods', 'receipts', 'orders']) {
    const r = await call('GET', `/api/import/template?type=${t}`);
    assert.equal(r.status, 200); assert.match(r.text, /^\uFEFF?[a-z_]+,/);
  }
  assert.equal((await call('GET', '/api/import/template?type=xyz')).status, 400);
  // nhập file mẫu theo thứ tự hợp lý: nơi mua → hóa đơn (tạo nguyên liệu) → thành phẩm → hàng có sẵn → đơn
  for (const t of ['stores', 'receipts', 'products', 'goods', 'orders']) {
    const csv = (await call('GET', `/api/import/template?type=${t}`)).text;
    const r = await imp(t, csv);
    assert.deepEqual(r.skipped, [], `${t}: ${JSON.stringify(r.skipped)}`);
  }
  const s = await st();
  assert.equal(s.stores.length, 3);
  const tote = s.products.find(p => p.name === 'Túi tote thêu tên');
  assert.equal(tote.recipe.length, 2); assert.equal(tote.price, 250000); assert.equal(tote.pack, 8000);
});

test('trùng tên: thành phẩm và nơi mua được cập nhật, hàng có sẵn cộng thêm, hóa đơn và đơn trùng bị bỏ qua', async () => {
  let r = await imp('stores', 'ten,dia_chi,loai\nTiệm vải Naki,99 Hàng Gai,\n');
  assert.deepEqual([r.added, r.updated], [0, 1]);
  r = await imp('products', 'Tên món,Giá bán\nTúi tote thêu tên,"270.000đ"\n');
  assert.deepEqual([r.added, r.updated], [0, 1]);
  let s = await st();
  const tote = s.products.find(p => p.name === 'Túi tote thêu tên');
  assert.equal(tote.price, 270000); assert.equal(tote.recipe.length, 2, 'không có dòng nguyên liệu → giữ công thức');
  assert.equal(s.stores.find(x => x.name === 'Tiệm vải Naki').address, '99 Hàng Gai');
  const stock = () => s.variants.filter(v => v.product_id === tote.id || v.p === tote.id).reduce((t, v) => t + v.stock, 0);
  const before = stock();
  await imp('goods', 'ten_mon;mau_size;so_luong\nTúi tote thêu tên;Kem;2\n');
  s = await st(); assert.equal(stock(), before + 2);
  const csvR = (await call('GET', '/api/import/template?type=receipts')).text;
  r = await imp('receipts', csvR); assert.equal(r.added, 0); assert.deepEqual([r.skipped.length, r.dup, r.dupLines.length], [0, 2, 4]);
  const csvO = (await call('GET', '/api/import/template?type=orders')).text;
  r = await imp('orders', csvO); assert.deepEqual([r.added, r.skipped.length, r.dup], [0, 0, 3]);
});

test('đơn hàng cũ vào lãi lỗ đúng ngày, không trừ kho; dòng lỗi báo lại, nhóm khác vẫn lưu', async () => {
  const s = await st();
  const o = s.orders.find(x => x.customer === 'Minh Anh');
  assert.equal(o.total, 250000 + 90000 - 20000); assert.equal(o.status, 'gui');
  assert.equal(new Date(o.created).toISOString().slice(0, 10), '2026-11-02');
  assert.equal(s.orders.find(x => x.customer === 'Hà').status, 'huy');
  const r = await imp('products', 'ten_mon,gia_ban,nguyen_lieu,so_luong\nVòng tay,50000,Hạt không có,3\nMóc khóa,30000,,\n');
  assert.equal(r.added, 1); assert.equal(r.skipped.length, 1); assert.match(r.skipped[0].reason, /chưa có trong kho/);
  assert.ok(!(await st()).products.find(p => p.name === 'Vòng tay'));
  assert.equal((await call('POST', '/api/import/products', { csv: 'gia_ban\n1000\n' })).status, 400); // thiếu cột tên món
});
