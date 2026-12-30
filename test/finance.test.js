// Test Lãi lỗ (khoản chi, chi phí cố định, báo cáo theo kỳ, CSV) và Định giá (cài đặt, đổi giá, set quà).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../server');
const { periodOf } = require('../lib/finance');

let server, base, dataDir;
test.before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'crevia-fin-'));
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
    const buf = Buffer.from(await r.arrayBuffer()), text = buf.toString('utf8');
    let body2 = null; try { body2 = JSON.parse(text); } catch { body2 = text; }
    return { status: r.status, body: body2, bom: buf.subarray(0, 3).toString('hex') === 'efbbbf', type: r.headers.get('content-type'), disp: r.headers.get('content-disposition') };
  };
}
const owner = client(), linh = client();
const ok = async (c, ...a) => { const r = await c(...a); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

test('mốc kỳ theo giờ Việt Nam', () => {
  const now = Date.UTC(2026, 11, 30, 20, 0); // 31/12/2026 03:00 giờ VN (thứ Năm)
  const w = periodOf('w', 420, now), m = periodOf('m', 420, now), q = periodOf('q', 420, now);
  assert.equal(new Date(w.start + 420 * 60000).toISOString().slice(0, 10), '2026-12-28'); // thứ Hai
  assert.equal(m.label, 'Tháng 12'); assert.equal(q.label, 'Quý 4');
  assert.equal(m.buckets.map(b => b[0]).join(','), 'T7,T8,T9,T10,T11,T12');
  assert.equal(new Date(m.end + 420 * 60000).toISOString().slice(0, 10), '2027-01-01');
});

let scr;
test('chuẩn bị: thành phẩm, đơn hàng, khoản chi', async () => {
  await ok(owner, 'POST', '/api/auth/setup', { name: 'Mai', pin: '123456' });
  const mat = (await ok(owner, 'POST', '/api/materials', { name: 'Vải lụa', unit: 'm', stock: 20, price: 20000 })).id;
  scr = (await ok(owner, 'POST', '/api/products', { name: 'Scrunchie lụa', price: 65000, minutes: 20, pack: 6000, recipe: [{ m: mat, q: 0.5 }] })).id;
  await ok(owner, 'POST', `/api/products/${scr}/make`, { n: 5 });
  await ok(owner, 'POST', '/api/orders', { kind: 'ready', items: [{ p: scr, qty: 2 }], discount: 10000, channel: 'TikTok' });
  await ok(owner, 'POST', '/api/orders', { kind: 'custom', items: [{ p: scr, qty: 1 }], channel: 'Instagram' });
  const x = (await ok(owner, 'POST', '/api/orders', { kind: 'ready', items: [{ p: scr, qty: 1 }] })).id;
  await ok(owner, 'POST', `/api/orders/${x}/cancel`); // đơn hủy không tính
  await ok(owner, 'POST', '/api/expenses', { category: 'Quảng cáo', amount: 50000, note: 'Đẩy video TikTok' });
  await ok(owner, 'POST', '/api/expenses', { category: 'Bao bì', amount: 6000 });
  const fx = await ok(owner, 'POST', '/api/expenses', { category: 'Phí sàn / khác', amount: 300000, note: 'Chia chỗ xưởng', recurring: true, day: 5 });
  assert.equal(fx.fixed, true);
  assert.equal((await owner('POST', '/api/expenses', { category: 'Linh tinh', amount: 1 })).status, 400);
});

test('báo cáo tháng: doanh thu, tiền đi đâu, lãi theo món, theo kênh', async () => {
  const r = await ok(owner, 'GET', '/api/finance?period=m&tz=420');
  const s = r.summary;
  assert.equal(s.rev, 185000); assert.equal(s.orders, 2);
  assert.equal(s.cogs, 30000); assert.equal(s.ads, 50000); assert.equal(s.pack, 6000); assert.equal(s.fixed, 300000);
  assert.equal(s.profit, 185000 - 30000 - 50000 - 6000 - 300000);
  assert.equal(r.fixed[0].name, 'Chia chỗ xưởng'); assert.equal(r.fixed[0].day, 5);
  assert.equal(r.expenses.length, 2); // khoản lặp lại hằng tháng không thành khoản chi lẻ
  // lãi theo món: 185.000 − 30.000 − (bao bì + quảng cáo 56.000 chia theo doanh thu)
  assert.deepEqual(r.products.map(p => [p.name, p.qty, p.rev, p.profit]), [['Scrunchie lụa', 3, 185000, 99000]]);
  assert.deepEqual(r.channels.map(c => [c.name, c.orders, c.rev]), [['TikTok', 1, 120000], ['Instagram', 1, 65000]]);
  assert.equal(r.trend.length, 6); assert.equal(r.trend[5].rev, 185000);
  const w = await ok(owner, 'GET', '/api/finance?period=w');
  assert.equal(w.summary.fixed, 70000); // 300.000 × 7/30, làm tròn nghìn
  assert.equal(w.trend.length, 7);
});

test('chi phí cố định sửa / xóa, xóa khoản chi', async () => {
  const id = (await ok(owner, 'POST', '/api/fixed-costs', { name: 'Điện nước', amount: 250000, day: 10 })).id;
  await ok(owner, 'PUT', `/api/fixed-costs/${id}`, { name: 'Điện, nước, mạng', amount: 260000, day: 10 });
  let r = await ok(owner, 'GET', '/api/finance?period=m');
  assert.equal(r.fixedMonthly, 560000);
  await ok(owner, 'DELETE', `/api/fixed-costs/${id}`);
  await ok(owner, 'DELETE', `/api/expenses/${r.expenses[0].id}`);
  r = await ok(owner, 'GET', '/api/finance?period=m');
  assert.equal(r.fixedMonthly, 300000); assert.equal(r.expenses.length, 1);
});

test('tải CSV', async () => {
  const r = await owner('GET', '/api/finance/csv?period=m');
  assert.equal(r.status, 200);
  assert.match(r.type, /text\/csv/); assert.match(r.disp, /attachment; filename="lai-lo-\d{4}-\d{2}\.csv"/);
  assert.ok(r.bom); // để Excel hiện đúng tiếng Việt
  assert.match(r.body, /Giá vốn nguyên liệu,-30000/);
  assert.match(r.body, /Scrunchie lụa,3,185000/);
});

test('định giá: cài đặt, dùng giá, tạo set quà', async () => {
  let s = await ok(owner, 'GET', '/api/state');
  assert.deepEqual(s.pricing.fees, { direct: 0, social: 0, tts: 8, shopee: 10 });
  await ok(owner, 'PUT', '/api/pricing', { rate: 50000, margin: 35, fees: { tts: 12 } });
  s = await ok(owner, 'GET', '/api/state');
  assert.equal(s.pricing.rate, 50000); assert.equal(s.pricing.fees.tts, 12); assert.equal(s.pricing.fees.shopee, 10);
  assert.equal((await owner('PUT', '/api/pricing', { margin: 95 })).status, 400);
  await ok(owner, 'POST', `/api/products/${scr}/price`, { price: 70000 });
  const set = (await ok(owner, 'POST', '/api/product-sets', { name: 'Set quà Tết', price: 199000, items: [{ p: scr, qty: 2 }] })).id;
  s = await ok(owner, 'GET', '/api/state');
  assert.equal(s.products.find(p => p.id === scr).price, 70000);
  const p = s.products.find(x => x.id === set);
  assert.equal(p.minutes, 50); assert.equal(p.pack, 37000); assert.equal(p.recipe[0].q, 1);
  assert.match(p.descr, /2 × Scrunchie lụa/);
});

test('quyền: thành viên mặc định không xem lãi lỗ, giá vốn, định giá', async () => {
  const id = (await ok(owner, 'POST', '/api/members', { name: 'Linh', pin: '111111' })).id;
  await ok(linh, 'POST', '/api/auth/login', { userId: id, pin: '111111' });
  assert.equal((await linh('GET', '/api/finance?period=m')).status, 403);
  assert.equal((await linh('GET', '/api/finance/csv')).status, 403);
  assert.equal((await linh('POST', '/api/expenses', { category: 'Bao bì', amount: 1 })).status, 403);
  assert.equal((await linh('POST', `/api/products/${scr}/price`, { price: 1 })).status, 403);
  const s = await ok(linh, 'GET', '/api/state');
  assert.equal(s.pricing, null); assert.equal(s.products[0].pack, null);
  await ok(owner, 'PUT', `/api/members/${id}`, { perms: { reports: true } });
  assert.equal((await linh('GET', '/api/finance?period=m')).status, 200);
});
