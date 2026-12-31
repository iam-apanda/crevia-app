// Test nguyên liệu riêng theo màu/size: trừ kho, giá vốn, đơn đặt làm, kế hoạch, kiểm kho, quyền xem.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../server');

let server, base, dataDir;
test.before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'crevia-vr-'));
  server = await createServer({ dataDir, pgPath: 'memory://' });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = '';
  return async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: { cookie, ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}) }, body: method !== 'GET' ? JSON.stringify(body || {}) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { status: r.status, body: await r.json().catch(() => null) };
  };
}
const owner = client(), linh = client();
const ok = async (c, ...a) => { const r = await c(...a); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const st = (c = owner) => ok(c, 'GET', '/api/state');
const stock = (s, id) => s.materials.find(m => m.id === id).stock;
const variant = (s, id) => s.variants.find(v => v.id === id);

let kem, hong, chun, nut, day, vKem, vHong;
const recipe = () => [{ m: kem, q: 0.2 }, { m: chun, q: 0.15 }];
test('mỗi màu chọn nguyên liệu riêng, giá vốn theo màu', async () => {
  await ok(owner, 'POST', '/api/auth/setup', { name: 'Mai', pin: '123456' });
  const mk = async (name, unit, qty, price) => (await ok(owner, 'POST', '/api/materials', { name, unit, stock: qty, price })).id;
  kem = await mk('Vải lụa kem', 'm', 10, 50000); hong = await mk('Vải lụa hồng', 'M', 1, 60000);
  chun = await mk('Chun hồng', 'm', 10, 2000); nut = await mk('Nút gỗ', 'cái', 5, 1000);
  day = (await ok(owner, 'POST', '/api/products', { name: 'Dây buộc tóc', price: 30000, minutes: 20, recipe: recipe() })).id;
  vKem = (await ok(owner, 'POST', `/api/products/${day}/variants`, { name: 'Kem' })).id;
  vHong = (await ok(owner, 'POST', `/api/products/${day}/variants`, { name: 'Hồng phấn', swaps: { [kem]: hong, [chun]: chun } })).id;
  const s = await st();
  assert.deepEqual(variant(s, vHong).swap, { [kem]: hong });
  assert.deepEqual(variant(s, vKem).swap, {});
  assert.equal(variant(s, vKem).cost, 10300); assert.equal(variant(s, vHong).cost, 12300);
});

test('chặn nguyên liệu khác đơn vị hoặc không có trong công thức', async () => {
  const put = swaps => owner('PUT', `/api/variants/${vHong}`, { name: 'Hồng phấn', swaps });
  let r = await put({ [kem]: nut }); assert.equal(r.status, 400); assert.match(r.body.error, /cùng đơn vị/);
  assert.equal((await put({ [nut]: kem })).status, 400);
  assert.equal((await put({ [kem]: 'khong-co' })).status, 400);
  assert.deepEqual(variant(await st(), vHong).swap, { [kem]: hong }); // lỗi thì giữ lựa chọn cũ
  await ok(owner, 'PUT', `/api/variants/${vHong}`, { name: 'Hồng' });  // chỉ đổi tên: không mất nguyên liệu riêng
  assert.deepEqual(variant(await st(), vHong).swap, { [kem]: hong });
});

test('làm 1 lô nhiều màu: trừ đúng nguyên liệu từng màu, thiếu thì không trừ gì', async () => {
  await ok(owner, 'POST', `/api/products/${day}/make`, { items: [{ v: vKem, n: 2 }, { v: vHong, n: 3 }] });
  let s = await st();
  assert.equal(stock(s, kem), 9.6); assert.equal(stock(s, hong), 0.4); assert.equal(stock(s, chun), 9.25);
  const r = await owner('POST', `/api/products/${day}/make`, { items: [{ v: vKem, n: 1 }, { v: vHong, n: 3 }] });
  assert.equal(r.status, 400); assert.match(r.body.error, /Vải lụa hồng/); assert.doesNotMatch(r.body.error, /kem/);
  s = await st();
  assert.equal(stock(s, kem), 9.6); assert.equal(variant(s, vKem).stock, 2); assert.equal(variant(s, vHong).stock, 3);
});

test('đơn và kiểm kho dùng giá vốn của màu; đặt làm trừ nguyên liệu của màu', async () => {
  await ok(owner, 'POST', '/api/orders', { kind: 'ready', items: [{ p: day, v: vHong, qty: 1 }], pay: 'cod' });
  const o = await ok(owner, 'POST', '/api/orders', { kind: 'custom', items: [{ p: day, v: vHong, qty: 1 }, { p: day, qty: 1 }], pay: 'cod' });
  let s = await st();
  assert.equal(s.orders.find(x => x.kind === 'ready').items[0].cost, 12300);
  await ok(owner, 'POST', `/api/orders/${o.id}/advance`, { from: 'lam' });
  s = await st();
  assert.equal(stock(s, hong), 0.2); assert.equal(stock(s, kem), 9.4); assert.equal(stock(s, chun), 8.95);
  assert.equal((await ok(owner, 'POST', `/api/products/${day}/check`, { counts: { [vHong]: 2, [vKem]: 1 } })).loss, 22600);
});

test('kế hoạch: ghi xong theo màu đã chọn', async () => {
  await ok(owner, 'PUT', '/api/plan', { plan: { goal: 'balance', hours: 1, days: [[{ p: day, n: 2 }]] } });
  await ok(owner, 'POST', '/api/plan/done', { day: 0, idx: 0, v: vHong });
  const s = await st();
  assert.equal(stock(s, hong), 0); assert.equal(stock(s, kem), 9.4); assert.equal(variant(s, vHong).stock, 3);
});

test('hai dòng cùng về một nguyên liệu thì cộng lại; đổi công thức chung báo màu cần chọn lại', async () => {
  await ok(owner, 'PUT', `/api/variants/${vHong}`, { name: 'Hồng', swaps: { [kem]: chun } });
  await ok(owner, 'POST', `/api/products/${day}/make`, { items: [{ v: vHong, n: 1 }] });
  const s = await st(); assert.equal(stock(s, chun), 8.45); // 8,95 − 0,15 (lần kế hoạch) − 0,35
  const same = await ok(owner, 'PUT', `/api/products/${day}`, { name: 'Dây buộc tóc', price: 30000, minutes: 20, recipe: recipe() });
  assert.deepEqual(same.recheck, []);
  const r = await ok(owner, 'PUT', `/api/products/${day}`, { name: 'Dây buộc tóc', price: 30000, minutes: 20, recipe: [{ m: chun, q: 0.15 }] });
  assert.deepEqual(r.recheck, ['Hồng']); assert.deepEqual(variant(await st(), vHong).swap, {});
  await ok(owner, 'PUT', `/api/products/${day}`, { name: 'Dây buộc tóc', price: 30000, minutes: 20, recipe: recipe() });
});

test('thành viên không xem kho nguyên liệu: không thấy và không đổi được nguyên liệu của màu', async () => {
  await ok(owner, 'PUT', `/api/variants/${vHong}`, { name: 'Hồng', swaps: { [kem]: hong } });
  const { id: linhId } = await ok(owner, 'POST', '/api/members', { name: 'Linh', pin: '222222', perms: { mat: false, goods: true } });
  await ok(linh, 'POST', '/api/auth/login', { userId: linhId, pin: '222222' });
  const v = variant(await st(linh), vHong); assert.deepEqual(v.swap, {}); assert.equal(v.cost, null);
  await ok(linh, 'PUT', `/api/variants/${vHong}`, { name: 'Hồng đào', swaps: {} });
  const o = variant(await st(), vHong); assert.equal(o.name, 'Hồng đào'); assert.deepEqual(o.swap, { [kem]: hong });
  // xóa nguyên liệu riêng: màu quay về công thức chung
  await ok(owner, 'DELETE', `/api/materials/${hong}`); assert.deepEqual(variant(await st(), vHong).swap, {});
});
