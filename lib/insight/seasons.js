// Các dịp mua quà/mùa bán hàng chính ở Việt Nam, kèm từ khóa gợi ý. Ngày âm lịch ghi sẵn theo năm.
const { TET_DAYS } = require('../../public/tet.js');
const MID_AUTUMN = { 2027: [9, 15], 2028: [10, 3], 2029: [9, 22], 2030: [9, 12] };
const nthWeekday = (y, m, wd, n) => { const d = new Date(y, m - 1, 1); d.setDate(1 + ((wd - d.getDay() + 7) % 7) + (n - 1) * 7); return d; };
const at = (y, md) => md ? new Date(y, md[0] - 1, md[1]) : null;

const SEASONS = [
  { id: 'tet', name: 'Tết Nguyên đán', emoji: '🧧', date: y => at(y, TET_DAYS[y]), hashtags: ['quatet', 'tethandmade', 'lixi', 'chinesenewyeargift'], queries: ['quà tết handmade'] },
  { id: 'valentine', name: 'Valentine 14/2', emoji: '💌', date: y => new Date(y, 1, 14), hashtags: ['valentinegift', 'quavalentine', 'handmadevalentine'], queries: ['quà valentine handmade'] },
  { id: 'women', name: 'Quốc tế Phụ nữ 8/3', emoji: '🌷', date: y => new Date(y, 2, 8), hashtags: ['quatang83', 'womensdaygift'], queries: ['quà 8/3'] },
  { id: 'mother', name: 'Ngày của Mẹ', emoji: '💐', date: y => nthWeekday(y, 5, 0, 2), hashtags: ['mothersdaygift', 'quatangme'], queries: ['quà tặng mẹ handmade'] },
  { id: 'midautumn', name: 'Trung thu', emoji: '🏮', date: y => at(y, MID_AUTUMN[y]), hashtags: ['trungthu', 'quatrungthu', 'midautumngift'], queries: ['quà trung thu handmade'] },
  { id: 'vnwomen', name: 'Phụ nữ Việt Nam 20/10', emoji: '🌸', date: y => new Date(y, 9, 20), hashtags: ['quatang2010', 'qua2010'], queries: ['quà 20/10'] },
  { id: 'teacher', name: 'Nhà giáo 20/11', emoji: '📚', date: y => new Date(y, 10, 20), hashtags: ['quatang2011', 'teachergift'], queries: ['quà tặng thầy cô'] },
  { id: 'blackfriday', name: 'Black Friday', emoji: '🛍️', date: y => nthWeekday(y, 11, 5, 4), hashtags: ['blackfriday', 'smallbusinessblackfriday'], queries: ['black friday handmade'] },
  { id: 'christmas', name: 'Giáng sinh', emoji: '🎄', date: y => new Date(y, 11, 25), hashtags: ['christmasgift', 'quagiangsinh', 'handmadechristmas'], queries: ['quà giáng sinh handmade'] },
];

// Các dịp sắp tới, gần nhất trước. Shop nên đăng sớm khoảng 3–4 tuần trước ngày chính.
function upcoming(now = new Date(), limit = 6) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return SEASONS.map(s => {
    const d = [now.getFullYear(), now.getFullYear() + 1].map(s.date).find(x => x && x >= today);
    return d && { id: s.id, name: s.name, emoji: s.emoji, date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
      days: Math.round((d - today) / 864e5), hashtags: s.hashtags, queries: s.queries };
  }).filter(Boolean).sort((a, b) => a.days - b.days).slice(0, limit);
}

const seasonById = id => SEASONS.find(s => s.id === id);
module.exports = { SEASONS, upcoming, seasonById };
