// Nhắc hẹn giao hàng: mỗi sáng (7:00 giờ Việt Nam) gửi thông báo đẩy về các đơn chưa gửi có hẹn giao hôm nay và ngày mai.
// Trên Vercel: Cron gọi GET /api/cron/remind (xem vercel.json). Chạy trên máy: server.js tự gọi mỗi 30 phút, chỉ gửi 1 lần mỗi ngày.
// Khóa VAPID (để trình duyệt tin thông báo đến từ app): lấy từ biến môi trường nếu có, không thì app tự tạo một lần và lưu trong database.
const webpush = require('web-push');
const { SLOTS } = require('./sales');

const TZ = 420; // phút lệch so với UTC (Việt Nam)
const dayStr = (t, add = 0) => new Date(t + TZ * 60000 + add * 864e5).toISOString().slice(0, 10);

function createReminder({ sql, subject = process.env.VAPID_SUBJECT || process.env.INSIGHT_PUBLIC_URL || 'https://crevia-app.vercel.app', send = webpush.sendNotification }) {
  const get = async k => { const [r] = await sql.query('SELECT value FROM settings WHERE key=?', [k]); return r ? JSON.parse(r.value) : null; };
  const set = (k, v) => sql.query('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [k, JSON.stringify(v)]);

  let keys = null;
  async function vapid() {
    if (keys) return keys;
    if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) keys = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
    else {
      keys = await get('vapid');
      if (!keys) { // tạo một lần; nếu 2 máy chủ cùng tạo thì giữ bản đã lưu trước
        const k = webpush.generateVAPIDKeys();
        await sql.query('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO NOTHING', ['vapid', JSON.stringify(k)]);
        keys = await get('vapid');
      }
    }
    return keys;
  }
  const publicKey = async () => (await vapid()).publicKey;

  async function subscribe(userId, b) {
    const endpoint = String(b?.endpoint || ''), p256dh = String(b?.keys?.p256dh || ''), auth = String(b?.keys?.auth || '');
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || !auth || p256dh.length > 200 || auth.length > 100)
      throw Object.assign(new Error('Thông tin đăng ký thông báo không hợp lệ'), { status: 400 });
    await sql.query(`INSERT INTO push_subs(endpoint,p256dh,auth,user_id,created) VALUES(?,?,?,?,?)
      ON CONFLICT(endpoint) DO UPDATE SET p256dh=excluded.p256dh, auth=excluded.auth, user_id=excluded.user_id`, [endpoint, p256dh, auth, userId, Date.now()]);
  }
  const unsubscribe = (userId, b) => sql.query('DELETE FROM push_subs WHERE endpoint=? AND user_id=?', [String(b?.endpoint || ''), userId]);

  // Gửi một thông báo tới các thiết bị; thiết bị đã hủy đăng ký (404/410) thì xóa
  async function push(subs, payload) {
    const k = await vapid(); let sent = 0; const gone = [];
    for (const s of subs) {
      try {
        await send({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload),
          { vapidDetails: { subject, publicKey: k.publicKey, privateKey: k.privateKey }, TTL: 12 * 3600 });
        sent++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) { await sql.query('DELETE FROM push_subs WHERE endpoint=?', [s.endpoint]); gone.push(s.endpoint); }
        else console.error('Gửi thông báo lỗi:', e.statusCode || '', e.message);
      }
    }
    return { sent, removed: gone.length, gone };
  }
  const test = async userId => (({ gone, ...r }) => r)(await push(await sql.query('SELECT * FROM push_subs WHERE user_id=?', [userId]),
    { title: 'Crevia', body: 'Thông báo đã bật. Mỗi sáng 7:00 app nhắc các đơn hẹn giao hôm nay và ngày mai.', tag: 'test', url: '/' }));

  // Đơn chưa gửi có hẹn giao vào ngày d
  const due = d => sql.query(`SELECT id, num, customer, deliver_slot FROM orders WHERE status IN ('cho','lam','da') AND deliver_date=? ORDER BY deliver_slot, num`, [d]);
  const line = o => `#${o.num}${o.customer ? ' ' + o.customer : ''}${o.deliver_slot ? ' · ' + SLOTS[o.deliver_slot] : ''}`;

  // Chạy mỗi ngày một lần (force = chạy lại dù hôm nay đã chạy)
  async function run({ now = Date.now(), force = false } = {}) {
    const today = dayStr(now), tomorrow = dayStr(now, 1);
    if (!force && (await get('remind_last')) === today) return { skipped: true, day: today };
    await set('remind_last', today);
    const [a, b] = await Promise.all([due(today), due(tomorrow)]);
    let subs = await sql.query('SELECT * FROM push_subs'); const devices = subs.length;
    let sent = 0, removed = 0;
    for (const [list, when, tag] of [[a, 'Hôm nay', 'giao-hom-nay'], [b, 'Ngày mai', 'giao-ngay-mai']]) {
      if (!list.length || !subs.length) continue;
      const r = await push(subs, { title: `${when} giao ${list.length} đơn`, body: list.slice(0, 6).map(line).join('\n') + (list.length > 6 ? `\n… và ${list.length - 6} đơn nữa` : ''),
        tag, url: list.length === 1 ? `/?order=${list[0].id}` : '/?view=sales' });
      sent += r.sent; removed += r.removed; subs = subs.filter(s => !r.gone.includes(s.endpoint));
    }
    return { day: today, today: a.length, tomorrow: b.length, devices, sent, removed };
  }

  return { publicKey, subscribe, unsubscribe, test, run };
}

module.exports = { createReminder, dayStr };
