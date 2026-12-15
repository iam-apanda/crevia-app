// Test đăng nhập nhóm. Mỗi "thiết bị" là một client có cookie riêng.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../server');
const { hashPin } = require('../auth');

let server, base, dataDir;
test.before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'khonhalam-auth-'));
  server = await createServer({ dataDir, pgPath: 'memory://' });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });

function client() {
  let cookie = '';
  return async (method, url, body, extraHeaders = {}) => {
    const headers = { cookie, ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}), ...extraHeaders };
    const r = await fetch(base + url, { method, headers, body: method !== 'GET' ? JSON.stringify(body || {}) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    return { status: r.status, body: await r.json().catch(() => null), setCookie: sc };
  };
}
const owner = client(), linh = client(), guest = client();
let linhId;

test('chưa có ai: cần tạo nhóm, mọi API dữ liệu bị chặn', async () => {
  const st = await guest('GET', '/api/auth/status');
  assert.equal(st.body.setup, true);
  assert.equal(st.body.user, null);
  assert.equal((await guest('GET', '/api/state')).status, 401);
  assert.equal((await guest('POST', '/api/materials', { name: 'x', unit: 'x' })).status, 401);
});

test('tạo chủ xưởng: cookie HttpOnly, chỉ tạo được 1 lần', async () => {
  assert.equal((await owner('POST', '/api/auth/setup', { name: 'Mai', pin: '12' })).status, 400); // PIN quá ngắn
  assert.equal((await owner('POST', '/api/auth/setup', { name: 'Mai', pin: '1234' })).status, 400); // PIN mới cần ít nhất 6 ký tự
  const r = await owner('POST', '/api/auth/setup', { name: 'Mai', pin: '246810' });
  assert.equal(r.status, 200);
  assert.match(r.setCookie, /HttpOnly/); assert.match(r.setCookie, /SameSite=Lax/);
  assert.equal(r.body.user.role, 'owner');
  assert.equal((await guest('POST', '/api/auth/setup', { name: 'Kẻ lạ', pin: '999999' })).status, 409);
  assert.equal((await owner('GET', '/api/state')).body.me.name, 'Mai');
});

test('thao tác ghi phải gửi JSON (chặn form giả từ trang khác)', async () => {
  const r = await owner('POST', '/api/materials', undefined, { 'Content-Type': 'text/plain' });
  assert.equal(r.status, 415);
});

test('chủ xưởng thêm thành viên; thành viên đăng nhập bằng PIN', async () => {
  linhId = (await owner('POST', '/api/members', { name: 'Linh', pin: '111111' })).body.id;
  assert.equal((await owner('POST', '/api/members', { name: 'linh', pin: '222222' })).status, 400); // trùng tên
  const st = await guest('GET', '/api/auth/status');
  assert.deepEqual(st.body.members.map(m => m.name), ['Mai', 'Linh']);
  assert.ok(!('pin_hash' in st.body.members[0]));
  assert.equal((await linh('POST', '/api/auth/login', { userId: linhId, pin: '000000' })).status, 401);
  const ok = await linh('POST', '/api/auth/login', { userId: linhId, pin: '111111' });
  assert.equal(ok.status, 200); assert.equal(ok.body.user.role, 'member');
});

test('thành viên không quản lý được nhóm', async () => {
  assert.equal((await linh('POST', '/api/members', { name: 'Hoa', pin: '123456' })).status, 403);
  assert.equal((await linh('DELETE', `/api/members/${linhId}`)).status, 403);
});

test('hoạt động ghi đúng người; lượt thích tính riêng từng người', async () => {
  const mid = (await linh('POST', '/api/materials', { name: 'Len', unit: 'cuộn', stock: 3 })).body.id;
  let s = (await owner('GET', '/api/state')).body;
  const log = s.logs.find(l => l.ref === mid);
  assert.equal(log.user, linhId);
  await owner('POST', `/api/logs/${log.id}/like`);
  await linh('POST', `/api/logs/${log.id}/like`);
  s = (await owner('GET', '/api/state')).body;
  const lo = s.logs.find(l => l.id === log.id);
  assert.equal(lo.liked, true); assert.equal(lo.likes, 1); // mình đã thích + 1 người khác
  await owner('POST', `/api/logs/${log.id}/like`); // bỏ thích
  s = (await owner('GET', '/api/state')).body;
  assert.equal(s.logs.find(l => l.id === log.id).liked, false);
});

test('mã QR đăng nhập trên điện thoại: phải đăng nhập mới tạo được, dùng 1 lần, mã mới thay mã cũ', async () => {
  assert.equal((await guest('POST', '/api/auth/qr')).status, 401);
  const tokenOf = r => new URL(r.body.url).hash.replace('#qr=', '');
  const first = await owner('POST', '/api/auth/qr');
  assert.equal(first.status, 200);
  assert.match(first.body.svg, /^<svg/);
  assert.equal(first.body.expiresIn, 300);
  assert.match(first.body.url, /\/#qr=[\w-]{20,}$/);
  const second = await owner('POST', '/api/auth/qr');               // tạo mã mới → mã cũ hết hiệu lực
  const phone = client();
  assert.equal((await phone('POST', '/api/auth/qr/redeem', { token: tokenOf(first) })).status, 410);
  const ok = await phone('POST', '/api/auth/qr/redeem', { token: tokenOf(second) });
  assert.equal(ok.status, 200);
  assert.match(ok.setCookie, /HttpOnly/);
  assert.equal((await phone('GET', '/api/state')).body.me.name, 'Mai');
  assert.equal((await client()('POST', '/api/auth/qr/redeem', { token: tokenOf(second) })).status, 410); // đã dùng
  assert.equal((await guest('POST', '/api/auth/qr/redeem', {})).status, 400);
});

test('mã QR trên Vercel trỏ đúng địa chỉ máy tính đang mở, không trỏ tới địa chỉ bị Vercel khóa', async () => {
  const keep = { ...process.env };
  Object.assign(process.env, { VERCEL: '1', VERCEL_ENV: 'production', VERCEL_URL: 'crevia-abc123-team.vercel.app',
    VERCEL_PROJECT_PRODUCTION_URL: 'crevia-team.vercel.app' });
  try {
    const qr = (host) => owner('POST', '/api/auth/qr', {}, { 'x-forwarded-host': host, 'x-forwarded-proto': 'https' });
    assert.equal((await qr('crevia-app.vercel.app')).body.host, 'crevia-app.vercel.app');       // tên miền chính đang mở
    assert.equal((await qr('crevia-abc123-team.vercel.app')).body.host, 'crevia-team.vercel.app'); // link riêng 1 bản triển khai
    assert.match((await qr('crevia-app.vercel.app')).body.url, /^https:\/\/crevia-app\.vercel\.app\/#qr=/);
  } finally { for (const k of ['VERCEL', 'VERCEL_ENV', 'VERCEL_URL', 'VERCEL_PROJECT_PRODUCTION_URL']) if (k in keep) process.env[k] = keep[k]; else delete process.env[k]; }
});

test('đổi PIN: phải đúng PIN cũ, thiết bị khác bị đăng xuất', async () => {
  const linh2 = client();
  await linh2('POST', '/api/auth/login', { userId: linhId, pin: '111111' });
  assert.equal((await linh('PUT', '/api/auth/pin', { current: 'sai', pin: '555555' })).status, 400);
  assert.equal((await linh('PUT', '/api/auth/pin', { current: '111111', pin: '555555' })).status, 200);
  assert.equal((await linh('GET', '/api/state')).status, 200);   // thiết bị đang dùng vẫn giữ
  assert.equal((await linh2('GET', '/api/state')).status, 401);  // thiết bị kia bị đăng xuất
});

test('sai PIN 5 lần thì khóa tạm', async () => {
  const bad = client();
  for (let i = 0; i < 4; i++) assert.equal((await bad('POST', '/api/auth/login', { userId: linhId, pin: 'x' + i })).status, 401);
  const fifth = await bad('POST', '/api/auth/login', { userId: linhId, pin: 'x5' });
  assert.equal(fifth.status, 401); assert.match(fifth.body.error, /5 phút/);
  assert.equal((await bad('POST', '/api/auth/login', { userId: linhId, pin: '555555' })).status, 429); // đúng PIN cũng phải chờ
});

test('không được hạ quyền / xóa chủ xưởng cuối cùng, không tự xóa mình', async () => {
  const s = (await owner('GET', '/api/state')).body;
  assert.equal((await owner('PUT', `/api/members/${s.me.id}`, { role: 'member' })).status, 400);
  assert.equal((await owner('DELETE', `/api/members/${s.me.id}`)).status, 400);
});

test('đăng xuất và xóa thành viên làm mất phiên; hoạt động cũ vẫn còn', async () => {
  await owner('DELETE', `/api/members/${linhId}`);
  assert.equal((await linh('GET', '/api/state')).status, 401);
  const s = (await owner('GET', '/api/state')).body;
  assert.equal(s.members.length, 1);
  assert.ok(s.logs.some(l => l.type === 'material' && l.user === null)); // giữ hoạt động, bỏ người
  await owner('POST', '/api/auth/logout');
  assert.equal((await owner('GET', '/api/state')).status, 401);
});

test('PIN cũ 4 số (đặt trước quy định 6 ký tự) vẫn đăng nhập được; PIN mới phải đủ 6 ký tự', async () => {
  await server.app.sql.query('INSERT INTO users(id,name,role,pin_hash,color,created) VALUES(?,?,?,?,?,?)',
    ['ucu', 'Cũ', 'member', await hashPin('1357'), 1, Date.now()]);
  const old = client();
  assert.equal((await old('POST', '/api/auth/login', { userId: 'ucu', pin: '1357' })).status, 200);
  assert.equal((await old('PUT', '/api/auth/pin', { current: '1357', pin: '2468' })).status, 400); // PIN mới cần ít nhất 6 ký tự
  assert.equal((await old('PUT', '/api/auth/pin', { current: '1357', pin: '135790' })).status, 200);
});