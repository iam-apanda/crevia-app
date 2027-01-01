// Test nhóm kho: nguyên liệu chính / phụ liệu (% trên tiền nguyên liệu chính) / thiết bị (khấu hao đ/sp)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../server');

let server, base, dataDir, cookie = '';
test.before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'crevia-groups-'));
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

let fabric, bead, sewing, accG, machG, cutG, tote;
test('nhóm con, nguyên liệu theo loại, giá vốn = chính + % phụ liệu + khấu hao', async () => {
  await ok('POST', '/api/auth/setup', { name: 'Mai', pin: '123456' });
  fabric = (await ok('POST', '/api/materials', { name: 'Vải canvas', unit: 'mét', stock: 10, price: 100000 })).id;
  accG = (await ok('POST', '/api/mat-groups', { kind: 'acc', name: 'Phụ liệu may', rate: 5 })).id;
  bead = (await ok('POST', '/api/materials', { name: 'Hạt gỗ', unit: 'hạt', stock: 100, price: 500, kind: 'acc', group: accG })).id;
  sewing = (await ok('POST', '/api/materials', { name: 'Máy may Juki', unit: 'cái', stock: 1, price: 6000000, kind: 'equip', group: '__new', newGroup: { name: 'Máy may', rate: 2000 } })).id;
  let s = await st();
  machG = s.materials.find(m => m.id === sewing).group;
  assert.equal(s.matGroups.find(g => g.id === machG).rate, 2000);
  cutG = (await ok('POST', '/api/mat-groups', { kind: 'equip', name: 'Dụng cụ cắt', rate: 500 })).id;
  assert.equal((await call('POST', '/api/materials', { name: 'X', unit: 'cái', kind: 'main', group: accG })).status, 200, 'nguyên liệu chính bỏ qua nhóm');
  assert.equal((await call('POST', '/api/materials', { name: 'Y', unit: 'cái', kind: 'equip', group: accG })).status, 400, 'nhóm khác loại');
  assert.equal((await call('POST', '/api/mat-groups', { kind: 'acc', name: 'Quá', rate: 150 })).status, 400);
  // túi tote: 0,8 m vải (80.000đ) + 5% phụ liệu (4.000đ) + máy may 2.000đ + cắt 500đ = 86.500đ
  tote = (await ok('POST', '/api/products', { name: 'Túi tote', price: 250000, recipe: [{ m: fabric, q: 0.8 }], groups: [accG, machG, cutG] })).id;
  s = await st();
  const p = s.products.find(x => x.id === tote);
  assert.equal(p.cost, 86500); assert.deepEqual(p.costParts, { main: 80000, other: 0, acc: 4000, equip: 2500 });
  assert.equal(s.variants.find(v => v.p === tote)?.cost ?? 86500, 86500);
  // sửa thành phẩm không gửi groups → giữ nguyên
  await ok('PUT', `/api/products/${tote}`, { name: 'Túi tote', price: 260000, minutes: 60 });
  assert.equal((await st()).products.find(x => x.id === tote).cost, 86500);
});

test('đổi % / khấu hao nhóm thì giá vốn đổi theo; phụ liệu trong công thức cũ vẫn tính, không nhân %; đơn hàng lưu giá vốn mới', async () => {
  await ok('PUT', `/api/mat-groups/${accG}`, { name: 'Phụ liệu may', rate: 10 });
  await ok('PUT', `/api/products/${tote}`, { name: 'Túi tote', price: 260000, recipe: [{ m: fabric, q: 0.8 }, { m: bead, q: 4 }] });
  let s = await st(); let p = s.products.find(x => x.id === tote);
  assert.deepEqual(p.costParts, { main: 80000, other: 2000, acc: 8000, equip: 2500 }); assert.equal(p.cost, 92500);
  await ok('POST', `/api/products/${tote}/make`, { n: 1 });
  const o = await ok('POST', '/api/orders', { kind: 'ready', customer: 'An', items: [{ p: tote, qty: 1 }] });
  s = await st();
  assert.equal(s.orders.find(x => x.id === o.id).items[0].cost, 92500);
  // làm 1 món: chỉ trừ vải và hạt trong công thức, không trừ máy may
  assert.equal(s.materials.find(m => m.id === sewing).stock, 1);
  // xóa nhóm thiết bị → bỏ khỏi giá vốn, máy may vẫn ở loại thiết bị nhưng không còn nhóm
  await ok('DELETE', `/api/mat-groups/${machG}`);
  s = await st(); p = s.products.find(x => x.id === tote);
  assert.equal(p.costParts.equip, 500);
  assert.deepEqual([s.materials.find(m => m.id === sewing).kind, s.materials.find(m => m.id === sewing).group], ['equip', null]);
});

test('chuyển nhiều nguyên liệu; nhập CSV có cột nhóm', async () => {
  const r = await ok('POST', '/api/materials/move', { ids: [fabric, bead], kind: 'acc', group: accG });
  assert.equal(r.moved, 2);
  let s = await st();
  assert.ok([fabric, bead].every(id => s.materials.find(m => m.id === id).kind === 'acc'));
  await ok('POST', '/api/materials/move', { ids: [fabric], kind: 'main' });
  await ok('POST', '/api/materials/import', { rows: [{ name: 'Khuôn tim', unit: 'cái', stock: 2, price: 50000, kind: 'Thiết bị', group: 'Khuôn' }, { name: 'Chỉ thêu', unit: 'cuộn', stock: 5, price: 8000, kind: 'Phụ liệu', group: 'Phụ liệu may' }] });
  s = await st();
  const mold = s.materials.find(m => m.name === 'Khuôn tim'), thread = s.materials.find(m => m.name === 'Chỉ thêu');
  assert.equal(mold.kind, 'equip'); assert.equal(s.matGroups.find(g => g.id === mold.group).name, 'Khuôn');
  assert.deepEqual([thread.kind, thread.group], ['acc', accG]);
  const csv = 'ten_mon,gia_ban,nguyen_lieu,so_luong,nhom_phu_lieu,nhom_thiet_bi\nVí vải,120000,Vải canvas,0.3,Phụ liệu may,Khuôn; Dụng cụ cắt\n';
  await ok('POST', '/api/import/products', { csv });
  s = await st();
  const wallet = s.products.find(p => p.name === 'Ví vải');
  assert.equal(wallet.groups.length, 3); assert.equal(wallet.cost, 30000 + 3000 + 500);
});

test('sửa hàng loạt: nơi mua, mức báo, xóa bỏ qua món đang trong công thức', async () => {
  const a = (await ok('POST', '/api/materials', { name: 'Ruy băng đỏ', unit: 'cuộn', stock: 3, price: 10000 })).id;
  const c = (await ok('POST', '/api/materials', { name: 'Ruy băng xanh', unit: 'cuộn', stock: 3, price: 10000 })).id;
  let r = await ok('POST', '/api/materials/bulk', { ids: [a, c], action: 'store', store: '__new', newStore: { name: 'Tiệm Ruy Băng' } });
  assert.equal(r.n, 2);
  let s = await st();
  const sid = s.materials.find(m => m.id === a).store;
  assert.ok(sid); assert.equal(s.materials.find(m => m.id === c).store, sid);
  r = await ok('POST', '/api/materials/bulk', { ids: [a, c], action: 'min', min: 5 });
  s = await st(); assert.ok([a, c].every(id => s.materials.find(m => m.id === id).min === 5));
  r = await ok('POST', '/api/materials/bulk', { ids: [a, c, fabric], action: 'delete' });
  assert.equal(r.n, 2); assert.deepEqual(r.skipped, ['Vải canvas']);
  s = await st(); assert.ok(!s.materials.some(m => m.id === a || m.id === c)); assert.ok(s.materials.some(m => m.id === fabric));
  assert.equal((await call('POST', '/api/materials/bulk', { ids: [fabric], action: 'nope' })).status, 400);
});

test('dòng hàng của nguyên liệu: mặc định tự động (null), chọn tay, trả về tự động', async () => {
  let s = await st();
  assert.equal(s.materials.find(m => m.id === fabric).cats, null);
  await ok('PUT', `/api/materials/${fabric}`, { name: 'Vải canvas', unit: 'mét', stock: 10, price: 100000, cats: ['Túi vải', ' Túi vải ', 'Ví'] });
  s = await st(); assert.deepEqual(s.materials.find(m => m.id === fabric).cats, ['Túi vải', 'Ví']);
  await ok('POST', '/api/materials/bulk', { ids: [fabric, bead], action: 'cats', cats: ['Phụ kiện tóc'] });
  s = await st(); assert.deepEqual(s.materials.find(m => m.id === bead).cats, ['Phụ kiện tóc']);
  await ok('POST', '/api/materials/bulk', { ids: [fabric], action: 'cats', cats: null });
  s = await st(); assert.equal(s.materials.find(m => m.id === fabric).cats, null);
  // sửa nguyên liệu không gửi cats thì giữ nguyên
  await ok('PUT', `/api/materials/${bead}`, { name: 'Hạt gỗ', unit: 'hạt', stock: 100, price: 500 });
  assert.deepEqual((await st()).materials.find(m => m.id === bead).cats, ['Phụ kiện tóc']);
  assert.equal((await call('POST', '/api/materials/bulk', { ids: [bead], action: 'cats', cats: 'x' })).status, 400);
});
