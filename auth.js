// Đăng nhập nhóm: mỗi thành viên có tên + mã PIN. Phiên đăng nhập lưu bằng cookie HttpOnly.
const crypto = require('crypto');
const { HttpError } = require('./db');

const SESSION_DAYS = 30;
const MAX_FAILS = 5;              // sai PIN 5 lần liên tiếp…
const LOCK_MS = 5 * 60 * 1000;    // …thì khóa 5 phút
const ROLES = ['owner', 'member'];

const bad = m => new HttpError(400, m);
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

function hashPin(pin) {
  const salt = crypto.randomBytes(16);
  return `s1$${salt.toString('hex')}$${crypto.scryptSync(pin, salt, 32).toString('hex')}`;
}
function verifyPin(pin, stored) {
  const [v, salt, key] = String(stored).split('$');
  if (v !== 's1') return false;
  const got = crypto.scryptSync(pin, Buffer.from(salt, 'hex'), 32);
  return crypto.timingSafeEqual(got, Buffer.from(key, 'hex'));
}
function checkPin(pin) {
  const s = (pin ?? '').toString();
  if (s.length < 4) throw bad('Mã PIN cần ít nhất 4 ký tự');
  if (s.length > 32) throw bad('Mã PIN tối đa 32 ký tự');
  return s;
}
function checkName(name) {
  const s = (name ?? '').toString().trim();
  if (!s) throw bad('Thiếu tên thành viên');
  if (s.length > 40) throw bad('Tên tối đa 40 ký tự');
  return s;
}

function createAuth(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, role TEXT NOT NULL DEFAULT 'member',
      pin_hash TEXT NOT NULL, color INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
  `);
  const q = s => db.prepare(s);
  const fails = new Map(); // khóa tạm theo IP + thành viên (trong bộ nhớ)

  const pub = u => u && { id: u.id, name: u.name, role: u.role, color: u.color };
  const count = () => q('SELECT COUNT(*) c FROM users').get().c;
  const getUser = id => q('SELECT * FROM users WHERE id=?').get(id);
  const owners = () => q("SELECT COUNT(*) c FROM users WHERE role='owner'").get().c;
  const requireOwner = actor => { if (actor?.role !== 'owner') throw new HttpError(403, 'Chỉ chủ xưởng mới làm được việc này'); };

  function newSession(userId) {
    const token = crypto.randomBytes(32).toString('base64url');
    q('DELETE FROM sessions WHERE expires < ?').run(Date.now());
    q('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)').run(sha(token), userId, Date.now() + SESSION_DAYS * 864e5);
    return token;
  }
  function insertUser(name, pin, role) {
    if (!ROLES.includes(role)) throw bad('Quyền không hợp lệ');
    if (q('SELECT 1 FROM users WHERE name=?').get(name)) throw bad('Tên này đã có trong nhóm');
    const id = 'u' + crypto.randomBytes(5).toString('hex');
    q('INSERT INTO users(id,name,role,pin_hash,color,created) VALUES(?,?,?,?,?,?)').run(id, name, role, hashPin(pin), count() % 6, Date.now());
    return id;
  }

  return {
    SESSION_DAYS,
    needsSetup: () => count() === 0,
    members: () => q('SELECT * FROM users ORDER BY created').all().map(pub),

    // Lần đầu chạy: tạo tài khoản chủ xưởng
    setup({ name, pin }) {
      if (count() > 0) throw new HttpError(409, 'Nhóm đã được tạo, hãy đăng nhập');
      const id = insertUser(checkName(name), checkPin(pin), 'owner');
      return { token: newSession(id), user: pub(getUser(id)) };
    },

    login({ userId, pin }, ip) {
      const key = `${ip}|${userId}`, f = fails.get(key);
      if (f && f.until > Date.now()) throw new HttpError(429, `Sai PIN quá nhiều lần. Thử lại sau ${Math.ceil((f.until - Date.now()) / 60000)} phút`);
      const u = getUser(String(userId || ''));
      if (!u || !verifyPin((pin ?? '').toString(), u.pin_hash)) {
        const n = (f && f.until <= Date.now() && f.until ? 0 : f?.n || 0) + 1;
        fails.set(key, { n, until: n >= MAX_FAILS ? Date.now() + LOCK_MS : 0 });
        throw new HttpError(401, n >= MAX_FAILS ? 'Sai PIN quá nhiều lần. Thử lại sau 5 phút' : `Mã PIN không đúng (còn ${MAX_FAILS - n} lần thử)`);
      }
      fails.delete(key);
      return { token: newSession(u.id), user: pub(u) };
    },

    // Trả về thành viên của phiên, hoặc null nếu chưa đăng nhập / hết hạn
    session(token) {
      if (!token) return null;
      const s = q('SELECT * FROM sessions WHERE token_hash=?').get(sha(token));
      if (!s || s.expires < Date.now()) return null;
      return pub(getUser(s.user_id));
    },
    logout(token) { if (token) q('DELETE FROM sessions WHERE token_hash=?').run(sha(token)); },

    changeOwnPin(actor, { current, pin }, token) {
      const u = getUser(actor.id);
      if (!verifyPin((current ?? '').toString(), u.pin_hash)) throw bad('Mã PIN hiện tại không đúng');
      q('UPDATE users SET pin_hash=? WHERE id=?').run(hashPin(checkPin(pin)), u.id);
      // đăng xuất các thiết bị khác của người này
      q('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').run(u.id, sha(token || ''));
    },

    /* ---- quản lý thành viên: chỉ chủ xưởng ---- */
    addMember(actor, { name, pin, role = 'member' }) {
      requireOwner(actor);
      return { id: insertUser(checkName(name), checkPin(pin), role) };
    },
    updateMember(actor, id, { name, pin, role }) {
      requireOwner(actor);
      const u = getUser(id); if (!u) throw new HttpError(404, 'Không tìm thấy thành viên');
      if (name !== undefined) {
        const n = checkName(name);
        if (q('SELECT 1 FROM users WHERE name=? AND id<>?').get(n, id)) throw bad('Tên này đã có trong nhóm');
        q('UPDATE users SET name=? WHERE id=?').run(n, id);
      }
      if (role !== undefined && role !== u.role) {
        if (!ROLES.includes(role)) throw bad('Quyền không hợp lệ');
        if (u.role === 'owner' && owners() <= 1) throw bad('Nhóm cần ít nhất 1 chủ xưởng');
        q('UPDATE users SET role=? WHERE id=?').run(role, id);
      }
      if (pin) { // đặt lại PIN → đăng xuất người đó khỏi mọi thiết bị
        q('UPDATE users SET pin_hash=? WHERE id=?').run(hashPin(checkPin(pin)), id);
        if (id !== actor.id) q('DELETE FROM sessions WHERE user_id=?').run(id);
      }
    },
    removeMember(actor, id) {
      requireOwner(actor);
      if (id === actor.id) throw bad('Không thể tự xóa chính mình');
      const u = getUser(id); if (!u) throw new HttpError(404, 'Không tìm thấy thành viên');
      if (u.role === 'owner' && owners() <= 1) throw bad('Nhóm cần ít nhất 1 chủ xưởng');
      q('DELETE FROM users WHERE id=?').run(id);
    },
  };
}

module.exports = { createAuth };
