// Lối vào trên Vercel: mọi đường dẫn /api/* được chuyển về hàm này (xem vercel.json).
// Giao diện (thư mục public/) do Vercel phục vụ trực tiếp như file tĩnh.
const { createApp } = require('../handler');

let ready = null; // giữ kết nối database giữa các lượt gọi trên cùng một máy chủ
const app = () => ready ||= createApp().catch(e => { ready = null; throw e; });

module.exports = async (req, res) => {
  try {
    if (!(await (await app()).handle(req, res))) { res.statusCode = 404; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify({ error: 'API không tồn tại' })); }
  } catch (e) {
    console.error(e);
    const missing = !(process.env.DATABASE_URL || process.env.POSTGRES_URL);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: missing ? 'Chưa cấu hình database (thiếu DATABASE_URL / POSTGRES_URL)' : 'Không kết nối được database, thử lại sau' }));
  }
};
