// Test bán hàng, kho thành phẩm theo màu/size, kiểm kho và quyền xem của thành viên.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../server');

let server, base, dataDir;
test.before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'crevia-sales-'));
  server = await createServer({ dataDir, pgPath: 'memory://' });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = '';
  return async (method, url, body) => {
    const headers = { cookie, ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}) };
    const r = await fetch(base + url, { method, headers, body: method !== 'GET' ? JSON.stringify(body || {}) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { status: r.status, body: await r.json().catch(() => null) };
  };
}
const owner = client(), linh = client();
const ok = async (c, ...a) => { const r = await c(...a); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const st = (c = owner) => ok(c, 'GET', '/api/state');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

let mat, scr, pink, red, linhId;
test('chuẩn bị: chủ xưởng, nguyên liệu, thành phẩm có 2 màu', async () => {
  await ok(owner, 'POST', '/api/auth/setup', { name: 'Mai', pin: '123456' });
  mat = (await ok(owner, 'POST', '/api/materials', { name: 'Vải lụa', unit: 'm', stock: 10, price: 20000 })).id;
  scr = (await ok(owner, 'POST', '/api/products', { name: 'Scrunchie lụa', price: 65000, minutes: 20, descr: 'Scrunchie lụa may tay.', recipe: [{ m: mat, q: 0.5 }] })).id;
  pink = (await ok(owner, 'POST', `/api/products/${scr}/variants`, { name: 'Hồng phấn' })).id;
  red = (await ok(owner, 'POST', `/api/products/${scr}/variants`, { name: 'Đỏ đô' })).id;
  assert.equal((await owner('POST', `/api/products/${scr}/variants`, { name: 'hồng phấn' })).status, 400); // trùng tên
  const s = await st();
  assert.deepEqual(s.variants.filter(v => v.p === scr).map(v => [v.name, v.stock]), [['Hồng phấn', 0], ['Đỏ đô', 0]]);
});

test('làm xong 1 lô theo màu: cộng kho thành phẩm, trừ nguyên liệu', async () => {
  await ok(owner, 'POST', `/api/products/${scr}/make`, { items: [{ v: pink, n: 4 }, { v: red, n: 2 }] });
  const s = await st();
  assert.equal(s.materials.find(m => m.id === mat).stock, 7);
  assert.deepEqual(s.variants.filter(v => v.p === scr).map(v => v.stock), [4, 2]);
  assert.equal(s.moves.filter(m => m.kind === 'made').reduce((t, m) => t + m.n, 0), 6);
  // cách cũ {n}: cộng vào màu đầu tiên
  await ok(owner, 'POST', `/api/products/${scr}/make`, { n: 1 });
  assert.equal((await st()).variants.find(v => v.id === pink).stock, 5);
  assert.equal((await owner('POST', `/api/products/${scr}/make`, { items: [{ v: pink, n: 0 }] })).status, 400);
});

let o1, o2, o3;
test('đơn có sẵn: giữ hàng, không bán quá số còn, cọc rồi thu phần còn lại', async () => {
  const bad = await owner('POST', '/api/orders', { kind: 'ready', items: [{ p: scr, v: red, qty: 3 }] });
  assert.equal(bad.status, 400); assert.match(bad.body.error, /Không đủ hàng.*còn 2/);
  const r = await ok(owner, 'POST', '/api/orders', { kind: 'ready', customer: 'Minh Anh', phone: '0900000431', channel: 'TikTok', carrier: 'GHTK',
    items: [{ p: scr, v: pink, qty: 2 }], discount: 10000, deposit: 50, pay: 'ck' });
  o1 = r.id; assert.equal(r.num, 1001); assert.equal(r.status, 'cho');
  let s = await st(), o = s.orders.find(x => x.id === o1);
  assert.equal(o.total, 120000); assert.equal(s.variants.find(v => v.id === pink).held, 2);
  // giữ 2 → chỉ còn 3 để bán
  assert.equal((await owner('POST', '/api/orders', { kind: 'ready', items: [{ p: scr, v: pink, qty: 4 }] })).status, 400);
  // bấm "Đã nhận cọc": 50% làm tròn nghìn, chuyển khoản
  await ok(owner, 'POST', `/api/orders/${o1}/advance`, { from: 'cho' });
  assert.equal((await owner('POST', `/api/orders/${o1}/advance`, { from: 'cho' })).status, 409); // bấm 2 lần
  s = await st(); o = s.orders.find(x => x.id === o1);
  assert.equal(o.status, 'da'); assert.equal(o.paid, 60000); assert.equal(o.payments[0].method, 'ck');
  // nhận phần còn lại & gửi: trừ kho, hết giữ hàng
  await ok(owner, 'POST', `/api/orders/${o1}/advance`, { from: 'da', track: 'GHTK123' });
  s = await st(); o = s.orders.find(x => x.id === o1);
  assert.equal(o.status, 'gui'); assert.equal(o.paid, 120000); assert.equal(o.track, 'GHTK123');
  const v = s.variants.find(x => x.id === pink); assert.equal(v.stock, 3); assert.equal(v.held, 0);
  assert.equal(s.sold[scr].d30, 2);
  assert.equal((await owner('POST', `/api/orders/${o1}/advance`, {})).status, 400); // đã xong
});

test('COD: gửi trước, thu hộ sau; ship shop chịu ghi vào khoản chi', async () => {
  o2 = (await ok(owner, 'POST', '/api/orders', { kind: 'ready', items: [{ p: scr, v: red, qty: 1 }], pay: 'cod', ship_payer: 'shop', ship_fee: 30000 })).id;
  let o = (await st()).orders.find(x => x.id === o2); assert.equal(o.status, 'da');
  await ok(owner, 'POST', `/api/orders/${o2}/advance`, { from: 'da' });
  o = (await st()).orders.find(x => x.id === o2); assert.equal(o.status, 'gui'); assert.equal(o.paid, 0);
  await ok(owner, 'POST', `/api/orders/${o2}/advance`, { from: 'gui' });
  o = (await st()).orders.find(x => x.id === o2); assert.equal(o.paid, 65000); assert.equal(o.payments[0].method, 'cod');
});

test('đặt làm: không giữ kho thành phẩm, làm xong trừ nguyên liệu; hủy đơn trả lại hàng giữ', async () => {
  const before = (await st()).materials.find(m => m.id === mat).stock;
  o3 = (await ok(owner, 'POST', '/api/orders', { kind: 'custom', items: [{ p: scr, qty: 4 }], note: 'Màu kem', ready_by: '1 tuần', deposit: 30, pay: 'cash' })).id;
  await ok(owner, 'POST', `/api/orders/${o3}/advance`, { from: 'cho' });
  let o = (await st()).orders.find(x => x.id === o3);
  assert.equal(o.status, 'lam'); assert.equal(o.paid, 78000); assert.equal(o.payments[0].method, 'ck'); // cọc luôn chuyển khoản
  await ok(owner, 'POST', `/api/orders/${o3}/advance`, { from: 'lam' });
  const s = await st(); o = s.orders.find(x => x.id === o3);
  assert.equal(o.status, 'da'); assert.equal(s.materials.find(m => m.id === mat).stock, before - 2);
  // hủy đơn có sẵn đang giữ hàng
  const o4 = (await ok(owner, 'POST', '/api/orders', { kind: 'ready', items: [{ p: scr, v: red, qty: 1 }] })).id;
  assert.equal((await st()).variants.find(v => v.id === red).held, 1);
  await ok(owner, 'POST', `/api/orders/${o4}/cancel`);
  assert.equal((await st()).variants.find(v => v.id === red).held, 0);
  assert.equal((await owner('POST', `/api/orders/${o1}/cancel`)).status, 400); // đã gửi thì không hủy
});

test('kiểm kho: hàng thiếu × giá vốn thành khoản chi', async () => {
  const r = await ok(owner, 'POST', `/api/products/${scr}/check`, { counts: { [pink]: 1, [red]: 1 }, reason: 'Tặng khách' });
  assert.equal(r.missing, 2); assert.equal(r.loss, 20000); // giá vốn 0,5 m × 20.000đ
  const s = await st();
  assert.equal(s.variants.find(v => v.id === pink).stock, 1);
  assert.equal(s.moves.find(m => m.kind === 'check' && m.v === pink).reason, 'Tặng khách');
  assert.equal((await owner('DELETE', `/api/variants/${pink}`)).status, 400); // còn hàng
});

test('mô tả đăng bán và mã QR nhận tiền', async () => {
  await ok(owner, 'PUT', `/api/products/${scr}/sell-text`, { text: 'Scrunchie xinh, nhắn shop nhé!' });
  assert.equal((await st()).products.find(p => p.id === scr).sellText, 'Scrunchie xinh, nhắn shop nhé!');
  await ok(owner, 'PUT', `/api/products/${scr}/sell-text`, { text: null });
  assert.equal((await st()).products.find(p => p.id === scr).sellText, null);
  await ok(owner, 'PUT', '/api/payment', { bank: 'Ngân hàng A', account: '0123456789', holder: 'NGUYEN THI MAI', prefix: 'all', qr: PNG });
  const pay = (await st()).payment;
  assert.equal(pay.prefix, 'ALL'); assert.match(pay.qr, /^\/api\/uploads\/img_/);
});

test('quyền xem: thành viên mặc định không thấy giá vốn, doanh thu; chủ xưởng bật/tắt được', async () => {
  linhId = (await ok(owner, 'POST', '/api/members', { name: 'Linh', pin: '111111' })).id;
  await ok(linh, 'POST', '/api/auth/login', { userId: linhId, pin: '111111' });
  let s = await st(linh);
  assert.deepEqual(s.me.perms, { mat: true, goods: true, revenue: false, reports: false });
  assert.equal(s.materials[0].price, null);
  assert.equal(s.orders[0].items[0].cost, null);
  assert.equal(s.members[0].perms, undefined); // thành viên không thấy quyền của người khác
  assert.equal((await linh('GET', '/api/export')).status, 403);
  assert.equal((await linh('PUT', '/api/payment', { bank: 'x' })).status, 403);
  assert.equal((await linh('PUT', `/api/members/${linhId}`, { perms: { revenue: true } })).status, 403);
  // vẫn tạo đơn và thu tiền được
  const o = (await ok(linh, 'POST', '/api/orders', { kind: 'custom', items: [{ p: scr, qty: 1 }] })).id;
  await ok(linh, 'POST', `/api/orders/${o}/advance`, { from: 'cho' });

  await ok(owner, 'PUT', `/api/members/${linhId}`, { perms: { mat: false, goods: false } });
  s = await st(linh);
  assert.deepEqual(s.me.perms, { mat: false, goods: false, revenue: false, reports: false });
  assert.equal(s.materials.length, 0); assert.equal(s.receipts.length, 0);
  assert.equal(s.variants[0].stock, null); assert.equal(s.moves.length, 0);
  assert.equal((await linh('POST', '/api/materials', { name: 'x', unit: 'cái' })).status, 403);
  assert.equal((await linh('POST', `/api/products/${scr}/check`, { counts: {} })).status, 403);

  await ok(owner, 'PUT', `/api/members/${linhId}`, { perms: { mat: true, revenue: true } });
  s = await st(linh);
  assert.deepEqual(s.me.perms, { mat: true, goods: false, revenue: true, reports: false });
  assert.equal(s.materials[0].price, 20000);
  // màn đăng nhập (chưa đăng nhập) không lộ quyền
  const pub = await (await fetch(base + '/api/auth/status')).json();
  assert.equal(pub.members[0].perms, undefined);
});

test('dừng sản xuất: không làm lô mới, không nhận đơn đặt làm, vẫn bán hàng còn sẵn; làm lại được', async () => {
  const p = (await ok(owner, 'POST', '/api/products', { name: 'Kẹp tóc cũ', price: 30000, minutes: 10, recipe: [{ m: mat, q: 0.1 }] })).id;
  await ok(owner, 'POST', `/api/products/${p}/make`, { n: 2 });
  const r = await ok(owner, 'POST', `/api/products/${p}/stop`, { stopped: true });
  assert.ok(r.stopped > 0);
  assert.ok((await st()).products.find(x => x.id === p).stopped > 0);
  assert.equal((await owner('POST', `/api/products/${p}/make`, { n: 1 })).status, 400);
  const base = { customer: 'Lan', phone: '0900000999', channel: 'Facebook' };
  const no = await owner('POST', '/api/orders', { ...base, kind: 'custom', items: [{ p, qty: 1 }] });
  assert.equal(no.status, 400); assert.match(no.body.error, /dừng sản xuất/);
  await ok(owner, 'POST', '/api/orders', { ...base, kind: 'ready', items: [{ p, qty: 1 }] }); // hàng còn sẵn vẫn bán được
  await ok(owner, 'POST', `/api/products/${p}/stop`, { stopped: false });
  assert.equal((await st()).products.find(x => x.id === p).stopped, 0);
  await ok(owner, 'POST', `/api/products/${p}/make`, { n: 1 });
});
