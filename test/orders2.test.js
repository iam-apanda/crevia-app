// Test: món riêng trong đơn đặt làm, hẹn giao theo ngày + khung giờ, Shopee, nhắc hẹn giao (thông báo đẩy),
// lãi lỗ cả năm và nhập CSV chi phí cố định / khoản chi.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../server');
const { dayStr } = require('../lib/remind');

let server, base, dataDir; const pushed = [];
test.before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'crevia-orders2-'));
  // giả lập dịch vụ thông báo đẩy: endpoint chứa "gone" trả 410 (thiết bị đã hủy)
  const pushSend = async (sub, payload) => { if (sub.endpoint.includes('gone')) throw Object.assign(new Error('gone'), { statusCode: 410 }); pushed.push({ sub, payload: JSON.parse(payload) }); };
  server = await createServer({ dataDir, pgPath: 'memory://', pushSend });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = '';
  return async (method, url, body, raw) => {
    const headers = { cookie, ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}) };
    const r = await fetch(base + url, { method, headers, body: method !== 'GET' ? JSON.stringify(body || {}) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return raw ? { status: r.status, bytes: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') } : { status: r.status, body: await r.json().catch(() => null) };
  };
}
const owner = client();
const ok = async (c, ...a) => { const r = await c(...a); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const st = () => ok(owner, 'GET', '/api/state');
const base0 = { customer: 'Lan', phone: '0900000111', channel: 'Shopee', carrier: 'SPX Express (Shopee)' };

let silk, bead;
test('chuẩn bị', async () => {
  await ok(owner, 'POST', '/api/auth/setup', { name: 'Mai', pin: '123456' });
  silk = (await ok(owner, 'POST', '/api/materials', { name: 'Vải lụa', unit: 'm', stock: 10, price: 20000 })).id;
  bead = (await ok(owner, 'POST', '/api/materials', { name: 'Hạt ngọc', unit: 'hạt', stock: 100, price: 500 })).id;
});

test('món riêng trong đơn đặt làm: giá vốn theo nguyên liệu, làm xong thì trừ kho', async () => {
  const r = await ok(owner, 'POST', '/api/orders', { ...base0, kind: 'custom', pay: 'cash',
    items: [{ name: 'Túi lụa thêu tên', price: 250000, qty: 2, recipe: [{ m: silk, q: 0.5 }, { m: bead, q: 10 }] }] });
  let o = (await st()).orders.find(x => x.id === r.id);
  assert.equal(o.channel, 'Shopee'); assert.equal(o.carrier, 'SPX Express (Shopee)');
  assert.deepEqual(o.items.map(i => [i.name, i.qty, i.price, i.cost, i.own]), [['Túi lụa thêu tên', 2, 250000, 15000, true]]);
  assert.equal((await st()).products.length, 0); // không lưu thành thành phẩm
  // cash không cọc → thu trước: chờ tiền → đang làm → làm xong
  await ok(owner, 'POST', `/api/orders/${r.id}/advance`, {});
  await ok(owner, 'POST', `/api/orders/${r.id}/advance`, {});
  const s = await st();
  assert.equal(s.materials.find(m => m.id === silk).stock, 9);
  assert.equal(s.materials.find(m => m.id === bead).stock, 80);
  // đơn có sẵn không nhận món riêng; món riêng phải có tên
  assert.equal((await owner('POST', '/api/orders', { ...base0, kind: 'ready', items: [{ name: 'X', price: 1, qty: 1 }] })).status, 400);
  assert.equal((await owner('POST', '/api/orders', { ...base0, kind: 'custom', items: [{ name: '', price: 1, qty: 1 }] })).status, 400);
});

test('món riêng có tick "lưu thành thành phẩm": tạo thành phẩm kèm công thức', async () => {
  const r = await ok(owner, 'POST', '/api/orders', { ...base0, kind: 'custom', pay: 'cod',
    items: [{ name: 'Vòng hạt khắc chữ', price: 90000, qty: 1, save: true, minutes: 30, recipe: [{ m: bead, q: 20 }] }] });
  const s = await st(), p = s.products.find(x => x.name === 'Vòng hạt khắc chữ');
  assert.ok(p); assert.equal(p.price, 90000); assert.equal(p.minutes, 30);
  assert.deepEqual(p.recipe, [{ m: bead, q: 20 }]);
  const o = s.orders.find(x => x.id === r.id);
  assert.equal(o.items[0].p, p.id); assert.equal(o.items[0].own, false);
});

test('hẹn giao theo ngày + khung giờ; nhắc hôm nay và ngày mai qua thông báo đẩy', async () => {
  const today = dayStr(Date.now()), tomorrow = dayStr(Date.now(), 1);
  assert.equal((await owner('POST', '/api/orders', { ...base0, kind: 'custom', items: [{ name: 'A', price: 1000, qty: 1 }], deliver_date: '2026-02-30' })).status, 400);
  assert.equal((await owner('POST', '/api/orders', { ...base0, kind: 'custom', items: [{ name: 'A', price: 1000, qty: 1 }], deliver_date: today, deliver_slot: 'dem' })).status, 400);
  const a = await ok(owner, 'POST', '/api/orders', { ...base0, customer: 'Hà', kind: 'custom', items: [{ name: 'A', price: 1000, qty: 1 }], deliver_date: today, deliver_slot: 'chieu' });
  await ok(owner, 'POST', '/api/orders', { ...base0, customer: 'Vy', kind: 'custom', items: [{ name: 'B', price: 1000, qty: 1 }], deliver_date: tomorrow, deliver_slot: 'sang' });
  const o = (await st()).orders.find(x => x.id === a.id);
  assert.equal(o.deliver_date, today); assert.equal(o.deliver_slot, 'chieu');
  // sửa đơn: đổi khung giờ
  await ok(owner, 'PUT', `/api/orders/${a.id}`, { deliver_date: today, deliver_slot: 'toi' });
  assert.equal((await st()).orders.find(x => x.id === a.id).deliver_slot, 'toi');

  const key = await ok(owner, 'GET', '/api/push/key');
  assert.ok(key.key.length > 40);
  await ok(owner, 'POST', '/api/push/subscribe', { endpoint: 'https://push.example/dev1', keys: { p256dh: 'p', auth: 'a' } });
  await ok(owner, 'POST', '/api/push/subscribe', { endpoint: 'https://push.example/gone', keys: { p256dh: 'p', auth: 'a' } });
  assert.equal((await owner('POST', '/api/push/subscribe', { endpoint: 'http://x', keys: {} })).status, 400);

  const r = await ok(owner, 'GET', '/api/cron/remind');
  assert.equal(r.today, 1); assert.equal(r.tomorrow, 1); assert.equal(r.sent, 2); assert.equal(r.removed, 1);
  const titles = pushed.map(x => x.payload.title);
  assert.deepEqual(titles, ['Hôm nay giao 1 đơn', 'Ngày mai giao 1 đơn']);
  assert.match(pushed[0].payload.body, /Hà · Tối \(18–21h\)/);
  // gọi lại trong ngày: không gửi lần 2
  assert.equal((await ok(owner, 'GET', '/api/cron/remind')).skipped, true);
  assert.equal(pushed.length, 2);
  // bản giao diện cũ không gửi ngày: vẫn tạo đơn được
  await ok(owner, 'POST', '/api/orders', { ...base0, kind: 'custom', items: [{ name: 'C', price: 1000, qty: 1 }], deliver_by: 'Sớm nhất' });
});

test('lãi lỗ cả năm: 12 tháng, so với năm trước', async () => {
  const r = await ok(owner, 'GET', '/api/finance?period=y');
  assert.equal(r.period, 'y'); assert.match(r.label, /^Năm \d{4}$/); assert.equal(r.prevLabel, 'năm trước');
  assert.equal(r.trend.length, 12); assert.equal(r.trend.filter(t => t.cur).length, 1);
  assert.ok(r.summary.rev > 0);
});

test('nhập CSV chi phí cố định và khoản chi, có file mẫu', async () => {
  const t = await owner('GET', '/api/finance/template?type=expenses', null, true);
  assert.equal(t.status, 200); assert.match(t.type, /text\/csv/);
  assert.equal(t.bytes.subarray(0, 3).toString('hex'), 'efbbbf');
  assert.match(t.bytes.toString('utf8'), /ngay,loai,so_tien,ghi_chu/);

  const fx = await ok(owner, 'POST', '/api/fixed-costs/import', { csv: '\uFEFFten_khoan;so_tien_thang;ngay_tra\nThuê xưởng;1.200.000;5\n"Điện, nước";300000đ;10\nLỗi;abc;1\n' });
  assert.equal(fx.added, 2); assert.deepEqual(fx.skipped.map(s => s.line), [4]);
  const again = await ok(owner, 'POST', '/api/fixed-costs/import', { csv: 'Thuê xưởng,1500000,5\n' });
  assert.equal(again.updated, 1); assert.equal(again.added, 0);
  const f = await ok(owner, 'GET', '/api/finance');
  assert.equal(f.fixedMonthly, 1800000);

  const ex = await ok(owner, 'POST', '/api/expenses/import', { csv: 'ngay,loai,so_tien,ghi_chu\n2026-12-20,Quảng cáo,200000,Đẩy video\n21/12/2026,bao bì,180000,Hộp\n31/02/2026,Ship,1000,\n2026-12-22,Ăn trưa,50000,\n' });
  assert.equal(ex.added, 2);
  assert.deepEqual(ex.skipped.map(s => [s.line, s.reason.split(' ')[0]]), [[4, 'ngày'], [5, 'loại']]);
  const dup = await ok(owner, 'POST', '/api/expenses/import', { csv: '2026-12-20,Quảng cáo,200000,Đẩy video\n' });
  assert.equal(dup.added, 0); assert.equal(dup.skipped[0].reason, 'trùng khoản đã có');
});
