// Đăng nhập nhóm: mỗi thành viên có tên + mã PIN. Phiên đăng nhập lưu bằng cookie HttpOnly.
// Mọi trạng thái (phiên, số lần sai PIN) nằm trong database để chạy được trên nhiều máy chủ (Vercel).
const crypto = require('crypto');
const { promisify } = require('util');
const { HttpError } = require('./db');

const scrypt = promisify(crypto.scrypt);
const SESSION_DAYS = 30;
const QR_MS = 5 * 60e3; // mã QR đăng nhập trên điện thoại hết hạn sau 5 phút
const MAX_FAILS = 5;              // sai PIN 5 lần liên tiếp…
const LOCK_MS = 5 * 60 * 1000;    // …thì khóa 5 phút
const ROLES = ['owner', 'member'];

const bad = m => new HttpError(400, m);
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

async function hashPin(pin) {
  const salt = crypto.randomBytes(16);
  return `s1$${salt.toString('hex')}$${(await scrypt(pin, salt, 32)).toString('hex')}`;
}
async function verifyPin(pin, stored) {
  const [v, salt, key] = String(stored).split('$');
  if (v !== 's1') return false;
  const got = await scrypt(pin, Buffer.from(salt, 'hex'), 32);
  return crypto.timingSafeEqual(got, Buffer.from(key, 'hex'));
}
// PIN mới (tạo nhóm, thêm thành viên, đặt lại, tự đổi) phải đúng 6 chữ số.
// Đăng nhập không dùng hàm này, nên PIN cũ 4–32 ký tự đặt trước đây vẫn đăng nhập được.
const PIN_LEN = 6;
function checkPin(pin) {
  const s = (pin ?? '').toString();
  if (!new RegExp(`^\\d{${PIN_LEN}}$`).test(s)) throw bad(`Mã PIN phải gồm đúng ${PIN_LEN} chữ số`);
  return s;
}
function checkName(name) {
  const s = (name ?? '').toString().trim();
  if (!s) throw bad('Thiếu tên thành viên');
  if (s.length > 40) throw bad('Tên tối đa 40 ký tự');
  return s;
}

function createAuth(sql) {
  const one = async (q, p) => (await sql.query(q, p))[0];
  const pub = u => u && { id: u.id, name: u.name, role: u.role, color: u.color };
  const count = async () => (await one('SELECT COUNT(*)::int AS c FROM users')).c;
  const getUser = id => one('SELECT * FROM users WHERE id=?', [id]);
  const owners = async () => (await one("SELECT COUNT(*)::int AS c FROM users WHERE role='owner'")).c;
  const requireOwner = actor => { if (actor?.role !== 'owner') throw new HttpError(403, 'Chỉ chủ xưởng mới làm được việc này'); };
  const nameTaken = async (name, exceptId = '') => !!await one('SELECT 1 FROM users WHERE lower(name)=lower(?) AND id<>?', [name, exceptId]);

  async function newSession(userId) {
    const token = crypto.randomBytes(32).toString('base64url');
    await sql.query('DELETE FROM sessions WHERE expires < ?', [Date.now()]);
    await sql.query('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)', [sha(token), userId, Date.now() + SESSION_DAYS * 864e5]);
    return token;
  }
  async function insertUser(name, pin, role) {
    if (!ROLES.includes(role)) throw bad('Quyền không hợp lệ');
    if (await nameTaken(name)) throw bad('Tên này đã có trong nhóm');
    const id = 'u' + crypto.randomBytes(5).toString('hex');
    await sql.query('INSERT INTO users(id,name,role,pin_hash,color,created) VALUES(?,?,?,?,?,?)', [id, name, role, await hashPin(pin), (await count()) % 6, Date.now()]);
    return id;
  }

  return {
    SESSION_DAYS,
    needsSetup: async () => (await count()) === 0,
    members: async () => (await sql.query('SELECT * FROM users ORDER BY created')).map(pub),

    // Lần đầu chạy: tạo tài khoản chủ xưởng (khóa bảng để 2 người bấm cùng lúc không tạo ra 2 chủ xưởng)
    async setup({ name, pin }) {
      const n = checkName(name), p = checkPin(pin), hash = await hashPin(p);
      const id = await sql.tx(async t => {
        await t.query('LOCK TABLE users IN EXCLUSIVE MODE');
        if ((await t.query('SELECT 1 FROM users LIMIT 1')).length) throw new HttpError(409, 'Nhóm đã được tạo, hãy đăng nhập');
        const id = 'u' + crypto.randomBytes(5).toString('hex');
        await t.query('INSERT INTO users(id,name,role,pin_hash,color,created) VALUES(?,?,?,?,?,?)', [id, n, 'owner', hash, 0, Date.now()]);
        return id;
      });
      return { token: await newSession(id), user: pub(await getUser(id)) };
    },

    async login({ userId, pin }, ip) {
      const key = sha(`${ip}|${userId}`), now = Date.now();
      const f = await one('SELECT n, until FROM login_fails WHERE key=?', [key]);
      if (f && f.until > now) throw new HttpError(429, `Sai PIN quá nhiều lần. Thử lại sau ${Math.ceil((f.until - now) / 60000)} phút`);
      const u = await getUser(String(userId || ''));
      if (!u || !await verifyPin((pin ?? '').toString(), u.pin_hash)) {
        const n = (f && f.until && f.until <= now ? 0 : f?.n || 0) + 1; // hết hạn khóa thì đếm lại từ đầu
        await sql.query('INSERT INTO login_fails(key,n,until) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET n=excluded.n, until=excluded.until',
          [key, n, n >= MAX_FAILS ? now + LOCK_MS : 0]);
        throw new HttpError(401, n >= MAX_FAILS ? 'Sai PIN quá nhiều lần. Thử lại sau 5 phút' : `Mã PIN không đúng (còn ${MAX_FAILS - n} lần thử)`);
      }
      await sql.query('DELETE FROM login_fails WHERE key=? OR (until>0 AND until<?)', [key, now - LOCK_MS]);
      return { token: await newSession(u.id), user: pub(u) };
    },

    // Trả về thành viên của phiên, hoặc null nếu chưa đăng nhập / hết hạn
    async session(token) {
      if (!token) return null;
      const u = await one('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?', [sha(token), Date.now()]);
      return pub(u) || null;
    },
    // Mã QR: thiết bị đã đăng nhập tạo mã, điện thoại quét rồi đổi mã lấy phiên đăng nhập. Mỗi mã dùng 1 lần.
    async createQr(actor) {
      const token = crypto.randomBytes(24).toString('base64url');
      await sql.query('DELETE FROM qr_logins WHERE expires < ? OR user_id = ?', [Date.now(), actor.id]); // mỗi người chỉ 1 mã còn hiệu lực
      await sql.query('INSERT INTO qr_logins(token_hash,user_id,expires) VALUES(?,?,?)', [sha(token), actor.id, Date.now() + QR_MS]);
      return { token, expiresIn: QR_MS / 1000 };
    },
    async redeemQr({ token } = {}) {
      if (typeof token !== 'string' || !token) throw bad('Mã QR không hợp lệ');
      const row = await one('DELETE FROM qr_logins WHERE token_hash=? RETURNING user_id, expires', [sha(token)]);
      if (!row || row.expires < Date.now()) throw new HttpError(410, 'Mã QR đã hết hạn hoặc đã được dùng. Trên máy tính, bấm "Tạo mã mới" rồi quét lại.');
      const u = await getUser(row.user_id);
      if (!u) throw new HttpError(410, 'Tài khoản này không còn trong nhóm');
      return { token: await newSession(u.id), user: pub(u) };
    },
    async logout(token) { if (token) await sql.query('DELETE FROM sessions WHERE token_hash=?', [sha(token)]); },

    async changeOwnPin(actor, { current, pin }, token) {
      const u = await getUser(actor.id);
      if (!await verifyPin((current ?? '').toString(), u.pin_hash)) throw bad('Mã PIN hiện tại không đúng');
      await sql.query('UPDATE users SET pin_hash=? WHERE id=?', [await hashPin(checkPin(pin)), u.id]);
      // đăng xuất các thiết bị khác của người này
      await sql.query('DELETE FROM sessions WHERE user_id=? AND token_hash<>?', [u.id, sha(token || '')]);
      await sql.query('DELETE FROM qr_logins WHERE user_id=?', [u.id]);
    },

    /* ---- quản lý thành viên: chỉ chủ xưởng ---- */
    async addMember(actor, { name, pin, role = 'member' }) {
      requireOwner(actor);
      return { id: await insertUser(checkName(name), checkPin(pin), role) };
    },
    async updateMember(actor, id, { name, pin, role }) {
      requireOwner(actor);
      const u = await getUser(id); if (!u) throw new HttpError(404, 'Không tìm thấy thành viên');
      if (name !== undefined) {
        const n = checkName(name);
        if (await nameTaken(n, id)) throw bad('Tên này đã có trong nhóm');
        await sql.query('UPDATE users SET name=? WHERE id=?', [n, id]);
      }
      if (role !== undefined && role !== u.role) {
        if (!ROLES.includes(role)) throw bad('Quyền không hợp lệ');
        if (u.role === 'owner' && await owners() <= 1) throw bad('Nhóm cần ít nhất 1 chủ xưởng');
        await sql.query('UPDATE users SET role=? WHERE id=?', [role, id]);
      }
      if (pin) { // đặt lại PIN → đăng xuất người đó khỏi mọi thiết bị
        await sql.query('UPDATE users SET pin_hash=? WHERE id=?', [await hashPin(checkPin(pin)), id]);
        if (id !== actor.id) await sql.query('DELETE FROM sessions WHERE user_id=?', [id]);
        await sql.query('DELETE FROM qr_logins WHERE user_id=?', [id]);
      }
    },
    async removeMember(actor, id) {
      requireOwner(actor);
      if (id === actor.id) throw bad('Không thể tự xóa chính mình');
      const u = await getUser(id); if (!u) throw new HttpError(404, 'Không tìm thấy thành viên');
      if (u.role === 'owner' && await owners() <= 1) throw bad('Nhóm cần ít nhất 1 chủ xưởng');
      await sql.query('DELETE FROM users WHERE id=?', [id]);
    },
  };
}

module.exports = { createAuth, hashPin }; // hashPin: để test tạo tài khoản có PIN kiểu cũ
