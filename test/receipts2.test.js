// Test hóa đơn: giảm giá chia theo tiền, nguyên liệu mới tạo trong hóa đơn, tối đa 3 ảnh, định lượng nguyên liệu.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../server');

let server, base, dataDir;
test.before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'crevia-receipts2-'));
  server = await createServer({ dataDir, pgPath: 'memory://' });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
let cookie = '';
const call = async (method, url, body) => {
  const r = await fetch(base + url, { method, headers: { cookie, ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}) }, body: method !== 'GET' ? JSON.stringify(body || {}) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  return { status: r.status, body: await r.json().catch(() => null) };
};
const ok = async (...a) => { const r = await call(...a); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const st = () => ok('GET', '/api/state');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

let fabric, clay;
test('định lượng nguyên liệu: lưu, sửa, bắt buộc có đơn vị', async () => {
  await ok('POST', '/api/auth/setup', { name: 'Mai', pin: '123456' });
  fabric = (await ok('POST', '/api/materials', { name: 'Vải kate caro', unit: 'mét', stock: 0, price: 0, specQty: 1.5, specUnit: 'm khổ' })).id;
  let m = (await st()).materials.find(x => x.id === fabric);
  assert.deepEqual([m.specQty, m.specUnit], [1.5, 'm khổ']);
  assert.equal((await call('POST', '/api/materials', { name: 'X', unit: 'hộp', specQty: 200 })).status, 400);
  await ok('PUT', `/api/materials/${fabric}`, { name: 'Vải kate caro', unit: 'mét', stock: 0, price: 0 }); // form không gửi định lượng → giữ nguyên
  m = (await st()).materials.find(x => x.id === fabric);
  assert.equal(m.specQty, 1.5);
});

test('hóa đơn: giảm giá chia theo tiền từng dòng, giá vốn = giá sau giảm; tạo nguyên liệu mới; 3 ảnh', async () => {
  // tiền hàng 2×60.000 + 1×80.000 = 200.000, giảm 20.000 → vải gánh 12.000 (6.000/mét), đất sét gánh 8.000
  const r = await ok('POST', '/api/receipts', { store: '__new', newStore: { name: 'Vải Naki' }, date: '2026-12-28', discount: '20000', photos: [PNG, PNG, PNG],
    items: [{ m: fabric, q: 2, p: 60000 }, { new: { name: 'Đất sét Nhật', unit: 'hộp', specQty: 200, specUnit: 'gr' }, q: 1, p: 80000 }] });
  const s = await st(), rc = s.receipts.find(x => x.id === r.id);
  clay = s.materials.find(m => m.name === 'Đất sét Nhật');
  assert.ok(clay); assert.deepEqual([clay.unit, clay.stock, clay.price, clay.specQty, clay.specUnit], ['hộp', 1, 72000, 200, 'gr']);
  assert.equal(clay.store, rc.store);
  const f = s.materials.find(m => m.id === fabric);
  assert.deepEqual([f.stock, f.price], [2, 54000]);
  assert.deepEqual([rc.total, rc.discount, rc.photos.length], [180000, 20000, 3]);
  assert.deepEqual(rc.items.map(i => [i.p, i.net]), [[60000, 54000], [80000, 72000]]);
  // giảm theo %; trùng tên nguyên liệu mới → dùng nguyên liệu đã có
  const r2 = await ok('POST', '/api/receipts', { discount: '10%', items: [{ new: { name: 'đất sét nhật', unit: 'hộp' }, q: 2, p: 50000 }] });
  const s2 = await st();
  assert.equal(s2.materials.filter(m => m.name.toLowerCase() === 'đất sét nhật').length, 1);
  assert.deepEqual([s2.materials.find(m => m.id === clay.id).stock, s2.receipts.find(x => x.id === r2.id).total], [3, 90000]);
  // lỗi: hơn 3 ảnh, giảm quá tiền hàng, nguyên liệu mới thiếu đơn vị
  assert.equal((await call('POST', '/api/receipts', { photos: [PNG, PNG, PNG, PNG], items: [{ m: fabric, q: 1, p: 1000 }] })).status, 400);
  assert.equal((await call('POST', '/api/receipts', { discount: 5000, items: [{ m: fabric, q: 1, p: 1000 }] })).status, 400);
  assert.equal((await call('POST', '/api/receipts', { items: [{ new: { name: 'Len' }, q: 1, p: 1000 }] })).status, 400);
  // xóa hóa đơn: trừ lại kho, xóa ảnh
  await ok('DELETE', `/api/receipts/${r.id}`);
  assert.equal((await st()).materials.find(m => m.id === fabric).stock, 0);
});

test('sửa hóa đơn: kho cộng/trừ chênh lệch, giá chỉ cập nhật nếu là lần mua mới nhất, ghi người sửa', async () => {
  const s0 = await st(), me = s0.me.id;
  const yarn = (await ok('POST', '/api/materials', { name: 'Len cotton', unit: 'cuộn', stock: 0, price: 0 })).id;
  const bead = (await ok('POST', '/api/materials', { name: 'Hạt gỗ', unit: 'gói', stock: 0, price: 0 })).id;
  const r1 = (await ok('POST', '/api/receipts', { date: '2026-12-01', photos: [PNG], items: [{ m: yarn, q: 4, p: 30000 }, { m: bead, q: 2, p: 10000 }] })).id;
  const r2 = (await ok('POST', '/api/receipts', { date: '2026-12-10', items: [{ m: yarn, q: 1, p: 35000 }] })).id;
  let s = await st(); const m = id => s.materials.find(x => x.id === id);
  assert.deepEqual([m(yarn).stock, m(yarn).price, m(bead).stock], [5, 35000, 2]);
  // sửa hóa đơn cũ: len 4 → 6 cuộn giá 28.000, bỏ hạt gỗ, thêm nguyên liệu mới, giảm giá, đổi ghi chú, thêm ảnh
  await ok('PUT', `/api/receipts/${r1}`, { note: 'đã sửa', discount: 8000, photos: [s.receipts.find(r => r.id === r1).photos[0], PNG],
    items: [{ m: yarn, q: 6, p: 28000 }, { new: { name: 'Kim móc', unit: 'cây' }, q: 2, p: 20000 }] });
  s = await st();
  const r = s.receipts.find(x => x.id === r1);
  assert.equal(m(yarn).stock, 7); assert.equal(m(yarn).price, 35000, 'đã có lần mua mới hơn → giữ giá');
  assert.equal(m(bead).stock, 0);
  const hook = s.materials.find(x => x.name === 'Kim móc'); assert.equal(hook.stock, 2); assert.ok(hook.price > 0);
  assert.deepEqual([r.total, r.discount, r.note, r.photos.length, r.items.length, r.editedBy], [6 * 28000 + 40000 - 8000, 8000, 'đã sửa', 2, 2, me]);
  assert.ok(r.editedAt);
  // sửa hóa đơn mới nhất → cập nhật giá; không gửi ngày/ảnh/ghi chú → giữ nguyên
  await ok('PUT', `/api/receipts/${r2}`, { items: [{ m: yarn, q: 1, p: 32000 }] });
  s = await st();
  assert.equal(m(yarn).price, 32000);
  assert.equal(new Date(s.receipts.find(x => x.id === r2).date).toISOString().slice(0, 10), '2026-12-10');
  assert.equal((await call('PUT', '/api/receipts/khong-co', { items: [{ m: yarn, q: 1, p: 1 }] })).status, 404);
});
