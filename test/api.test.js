// Chạy: npm test  (dùng node:test có sẵn, mỗi lần chạy một database tạm riêng)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../server');

let server, base, dataDir;
test.before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'khonhalam-test-'));
  server = await createServer({ dataDir, pgPath: 'memory://' });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  // tạo chủ xưởng → các test bên dưới chạy với phiên đăng nhập này
  await call('POST', '/api/auth/setup', { name: 'Mai', pin: '123456' });
});
test.after(async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });

let cookie = '';
async function call(method, url, body) {
  const headers = { cookie };
  if (method !== 'GET') headers['Content-Type'] = 'application/json';
  const r = await fetch(base + url, { method, headers, body: method !== 'GET' ? JSON.stringify(body || {}) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  return { status: r.status, body: await r.json().catch(() => null) };
}
const ok = async (...a) => { const r = await call(...a); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const state = () => ok('GET', '/api/state');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('kho trống lúc đầu, có hồ sơ mặc định', async () => {
  const s = await state();
  assert.equal(s.materials.length, 0);
  assert.equal(s.profile.theme.text, 0);
  assert.equal(s.plan, null);
});

let mA, mB, prodId;
test('màn đăng nhập thấy ảnh đại diện shop (chỉ ảnh này, không thấy ảnh khác)', async () => {
  const pub = async () => (await (await fetch(base + '/api/auth/status')).json()).brand;
  assert.equal((await pub()).avatar, null);                 // chưa có ảnh → giao diện hiện chữ cái đầu
  await ok('PUT', '/api/profile', { avatar: PNG });
  const av = (await pub()).avatar;
  assert.match(av, /^\/api\/uploads\/img_.+\.png$/);
  assert.equal((await fetch(base + av)).status, 200);       // không cần đăng nhập
  await ok('PUT', '/api/profile', { cover: PNG });
  const cover = (await state()).profile.cover;
  assert.equal((await fetch(base + cover)).status, 401);   // ảnh khác (ảnh bìa) vẫn khóa
  await ok('PUT', '/api/profile', { avatar: null, cover: null });
  assert.equal((await fetch(base + av)).status, 401);      // đổi/bỏ ảnh đại diện thì ảnh cũ không còn mở công khai
});

test('tạo nguyên liệu kèm nơi mua mới và ảnh', async () => {
  mA = (await ok('POST', '/api/materials', { name: 'Hạt gỗ', unit: 'hạt', stock: 100, min: 20, price: 500, store: '__new', newStore: { name: 'Tiệm A', address: '1 Phố B' }, photo: PNG })).id;
  mB = (await ok('POST', '/api/materials', { name: 'Dây dù', unit: 'm', stock: 3, price: 2000 })).id;
  const s = await state();
  const a = s.materials.find(m => m.id === mA);
  assert.equal(s.stores[0].name, 'Tiệm A');
  assert.equal(a.store, s.stores[0].id);
  assert.match(a.photo, /^\/api\/uploads\/img_.+\.png$/);
  assert.equal((await fetch(base + a.photo)).status, 401); // ảnh cần đăng nhập
  const img = await fetch(base + a.photo, { headers: { cookie } }); assert.equal(img.status, 200); assert.equal(img.headers.get('content-type'), 'image/png');
  assert.equal(s.logs.filter(l => l.type === 'material').length, 2);
  assert.equal(s.logs[0].user, s.me.id); // hoạt động ghi đúng người thực hiện
});

test('từ chối dữ liệu sai', async () => {
  assert.equal((await call('POST', '/api/materials', { name: '', unit: 'x' })).status, 400);
  assert.equal((await call('POST', '/api/materials', { name: 'X', unit: 'x', stock: -1 })).status, 400);
  assert.equal((await call('POST', '/api/materials', { name: 'X', unit: 'x', photo: 'data:text/html;base64,PGI+' })).status, 400);
  assert.equal((await call('PUT', '/api/materials/khong-co', { name: 'X', unit: 'x' })).status, 404);
  assert.equal((await call('GET', '/api/khong-co')).status, 404);
});

test('tạo thành phẩm với công thức, làm hàng trừ kho đúng', async () => {
  prodId = (await ok('POST', '/api/products', { name: 'Vòng gỗ', minutes: 30, price: 50000, recipe: [{ m: mA, q: 20 }, { m: mB, q: 0.5 }] })).id;
  await ok('POST', `/api/products/${prodId}/make`, { n: 2 });
  let s = await state();
  assert.equal(s.materials.find(m => m.id === mA).stock, 60);
  assert.equal(s.materials.find(m => m.id === mB).stock, 2);
  assert.equal(s.logs.find(l => l.type === 'made').n, 2);
  // làm thêm ngay sau đó → gộp vào cùng bài đăng
  await ok('POST', `/api/products/${prodId}/make`, { n: 1 });
  s = await state();
  assert.equal(s.logs.filter(l => l.type === 'made').length, 1);
  assert.equal(s.logs.find(l => l.type === 'made').n, 3);
});

test('không đủ kho thì không trừ gì cả', async () => {
  const r = await call('POST', `/api/products/${prodId}/make`, { n: 10 });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /Không đủ/);
  const s = await state();
  assert.equal(s.materials.find(m => m.id === mA).stock, 40);
});

test('hóa đơn cộng kho, cập nhật giá; xóa hóa đơn thì trừ lại', async () => {
  const s0 = await state();
  const rid = (await ok('POST', '/api/receipts', { store: s0.stores[0].id, date: '2026-12-01', photo: PNG, items: [{ m: mA, q: 200, p: 450 }, { m: mB, q: 10, p: 2000 }] })).id;
  let s = await state();
  const r = s.receipts.find(x => x.id === rid);
  assert.equal(r.total, 200 * 450 + 10 * 2000);
  assert.equal(s.materials.find(m => m.id === mA).stock, 240);
  assert.equal(s.materials.find(m => m.id === mA).price, 450);
  await ok('DELETE', `/api/receipts/${rid}`);
  s = await state();
  assert.equal(s.materials.find(m => m.id === mA).stock, 40);
  assert.equal(s.receipts.length, 0);
  assert.equal(s.logs.filter(l => l.type === 'receipt').length, 0);
});

test('kế hoạch: lưu, đánh dấu xong trừ kho, không làm quá số lượng', async () => {
  await ok('PUT', '/api/plan', { plan: { goal: 'balance', hours: 2, days: [[{ p: prodId, n: 1 }]] } });
  await ok('POST', '/api/plan/done', { day: 0, idx: 0 });
  const s = await state();
  assert.equal(s.plan.days[0][0].done, 1);
  assert.equal(s.materials.find(m => m.id === mA).stock, 20);
  assert.equal((await call('POST', '/api/plan/done', { day: 0, idx: 0 })).status, 400);
  assert.equal((await call('PUT', '/api/plan', { plan: { days: [[{ p: 'khong-co', n: 1 }]] } })).status, 400);
  await ok('PUT', '/api/plan', { plan: null });
  assert.equal((await state()).plan, null);
});

test('import CSV: thêm mới và cộng dồn theo tên', async () => {
  const r = await ok('POST', '/api/materials/import', { rows: [
    { name: 'hạt gỗ', stock: 5, price: 0 },
    { name: 'Len mới', unit: 'cuộn', stock: 4, price: 20000, store: 'Tiệm Len', addr: 'shopee.vn/tiemlen' },
  ] });
  assert.deepEqual(r, { added: 1, merged: 1 });
  const s = await state();
  assert.equal(s.materials.find(m => m.id === mA).stock, 25);
  assert.equal(s.stores.find(x => x.name === 'Tiệm Len').type, 'Online');
});

test('hồ sơ: đổi tên, bảng màu, ảnh; chặn bảng màu sai', async () => {
  await ok('PUT', '/api/profile', { name: 'Nhà Len', theme: { text: 2, pattern: 4 }, avatar: PNG });
  const p = (await state()).profile;
  assert.equal(p.name, 'Nhà Len'); assert.deepEqual(p.theme, { text: 2, pattern: 4 }); assert.match(p.avatar, /^\/api\/uploads\//);
  assert.equal((await call('PUT', '/api/profile', { theme: { text: 9, pattern: 0 } })).status, 400);
  await ok('PUT', '/api/profile', { avatar: null });
  assert.equal((await state()).profile.avatar, null);
  // 6 bảng màu (0–5); tắt/bật theme lễ hội
  await ok('PUT', '/api/profile', { theme: { text: 5, pattern: 5 }, festival: false });
  assert.equal((await state()).profile.festival, false);
  assert.equal((await call('PUT', '/api/profile', { theme: { text: 6, pattern: 0 } })).status, 400);
});

test('xóa nguyên liệu gỡ khỏi công thức; dữ liệu mẫu chỉ nạp khi kho trống', async () => {
  await ok('DELETE', `/api/materials/${mB}`);
  const s = await state();
  assert.equal(s.products.find(p => p.id === prodId).recipe.length, 1);
  assert.equal((await call('POST', '/api/seed')).status, 400);
});

test('dữ liệu mẫu trên database mới + chặn đọc file ngoài thư mục', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khonhalam-seed-'));
  const srv = await createServer({ dataDir: dir, pgPath: 'memory://' }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = `http://127.0.0.1:${srv.address().port}`;
  try {
    const J = { 'Content-Type': 'application/json' };
    const su = await fetch(b + '/api/auth/setup', { method: 'POST', headers: J, body: JSON.stringify({ name: 'An', pin: '000000' }) });
    const ck = su.headers.get('set-cookie').split(';')[0];
    assert.equal((await fetch(b + '/api/seed', { method: 'POST', headers: { ...J, cookie: ck }, body: '{}' })).status, 200);
    const s = await (await fetch(b + '/api/state', { headers: { cookie: ck } })).json();
    assert.equal(s.materials.length, 10); assert.equal(s.products.length, 4); assert.equal(s.receipts.length, 3);
    assert.ok(s.logs.some(l => l.type === 'made'));
    assert.equal((await fetch(b + '/uploads/..%2F..%2Fserver.js', { headers: { cookie: ck } })).status, 404);
    assert.notEqual((await fetch(b + '/..%2Fdb.js')).status, 200);
    assert.equal((await fetch(b + '/')).status, 200);
  } finally { await new Promise(r => srv.close(r)); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('thay ảnh mới thì xóa file ảnh cũ; xóa nguyên liệu thì xóa ảnh', async () => {
  const id = (await ok('POST', '/api/materials', { name: 'Ruy băng', unit: 'm', photo: PNG })).id;
  const first = (await state()).materials.find(m => m.id === id).photo;
  const file = n => path.join(dataDir, 'uploads', n.split('/').pop());
  assert.ok(fs.existsSync(file(first)));
  await ok('PUT', `/api/materials/${id}`, { name: 'Ruy băng', unit: 'm', photo: PNG });
  const second = (await state()).materials.find(m => m.id === id).photo;
  assert.notEqual(second, first);
  assert.ok(!fs.existsSync(file(first)) && fs.existsSync(file(second)));
  await ok('DELETE', `/api/materials/${id}`);
  assert.ok(!fs.existsSync(file(second)));
});
