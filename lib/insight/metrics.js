// Hàm thuần: chỉ số bài đăng, chấm điểm shop, chọn bài để đọc bình luận, gói dữ liệu gửi Claude.
const median = xs => { const a = xs.filter(Number.isFinite).sort((x, y) => x - y); if (!a.length) return 0;
  const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const r4 = n => Math.round(n * 10000) / 10000;
// Tỷ lệ lưu + chia sẻ trên lượt xem: tín hiệu "muốn giữ lại / gửi cho người khác" (Instagram không công khai lượt lưu)
const saveShare = p => p.views > 0 ? ((p.saves || 0) + (p.shares || 0)) / p.views : null;
const engagement = p => p.views > 0 ? (p.likes + p.comments + (p.saves || 0) + (p.shares || 0)) / p.views : null;

// Trọng số giống công cụ Google Sheets trước đó
const W = { relevance: 0.30, outlier: 0.25, saveShare: 0.20, size: 0.15, activity: 0.10 };
const CAP_OUTLIER = 0.25, CAP_SAVE_SHARE = 0.03, OUTLIER_X = 3, FOLLOWERS = [1000, 200000];

function shopMetrics(posts, baseMedian) {
  const views = posts.map(p => p.views);
  const outliers = baseMedian > 0 ? views.filter(v => v >= OUTLIER_X * baseMedian).length : 0;
  const followers = posts.map(p => p.followers).find(f => f != null) ?? null;
  return { posts: posts.length, followers, median_views: median(views), outlier_share: posts.length ? r4(outliers / posts.length) : 0,
    save_share: r4(median(posts.map(saveShare).filter(x => x != null))), last_post: Math.max(0, ...posts.map(p => p.posted || 0)) || null };
}

function scoreShop(m, relevance, now = Date.now()) {
  const rel = Math.max(0, Math.min((relevance ?? 5) / 10, 1));
  const out = Math.min(m.outlier_share / CAP_OUTLIER, 1), ss = Math.min(m.save_share / CAP_SAVE_SHARE, 1);
  const f = m.followers; const size = !f ? 0 : f < FOLLOWERS[0] ? f / FOLLOWERS[0] : f > FOLLOWERS[1] ? FOLLOWERS[1] / f : 1;
  const days = m.last_post ? (now - m.last_post) / 864e5 : Infinity, act = days <= 30 ? 1 : days <= 60 ? 0.5 : 0;
  const score = Math.round((W.relevance * rel + W.outlier * out + W.saveShare * ss + W.size * size + W.activity * act) * 100) / 100;
  return { score, tier: score >= 0.7 ? 'A' : score >= 0.5 ? 'B' : 'C' };
}

// Bài nhiều bình luận + lượt xem cao nhất của mỗi nền tảng: đáng đọc bình luận nhất
function pickForComments(posts, n) {
  return posts.filter(p => p.comments > 0).sort((a, b) => (b.comments * 50 + b.views) - (a.comments * 50 + a.views)).slice(0, n);
}

const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

// Gói dữ liệu cho Claude: chỉ số tổng, bài tiêu biểu (theo lượt xem và theo tỷ lệ lưu/chia sẻ), bình luận, danh sách tài khoản
function buildPayload({ goal, products, posts, maxPosts = 60 }) {
  const byTerm = {};
  for (const p of posts) (byTerm[`${p.platform}:${p.term || '?'}`] ||= []).push(p);
  const terms = Object.entries(byTerm).map(([k, ps]) => ({ tu_khoa: k, so_bai: ps.length, view_trung_vi: median(ps.map(p => p.views)),
    luu_chia_se_trung_vi: r4(median(ps.map(saveShare).filter(x => x != null))) }));
  const byViews = [...posts].sort((a, b) => b.views - a.views);
  const bySave = posts.filter(p => p.views >= 500 && saveShare(p) != null).sort((a, b) => saveShare(b) - saveShare(a));
  const picked = [...new Map([...byViews.slice(0, maxPosts / 2), ...bySave.slice(0, maxPosts / 2), ...posts.filter(p => p.top_comments?.length)]
    .map(p => [p.url, p])).values()].slice(0, maxPosts + 20);
  const baseMedian = median(posts.map(p => p.views));
  const authors = {};
  for (const p of posts) if (p.author) (authors[`${p.platform}:${p.author}`] ||= []).push(p);
  const accounts = Object.entries(authors).map(([k, ps]) => ({ k, ps, views: ps.reduce((s, p) => s + p.views, 0) }))
    .sort((a, b) => b.views - a.views).slice(0, 25)
    .map(({ ps }) => ({ platform: ps[0].platform, handle: ps[0].author, ten: cut(ps[0].author_name, 60), bio: cut(ps[0].bio, 140),
      follower: ps[0].followers, so_bai: ps.length, mau: cut(ps[0].text, 100) }));
  return {
    muc_tieu: goal,
    san_pham: products.map(p => ({ id: p.id, ten: p.name, dong_hang: p.category, phong_cach: p.style, tu_khoa: p.keywords, gia: p.price })),
    tong_quan: { so_bai: posts.length, view_trung_vi: baseMedian, theo_tu_khoa: terms },
    bai_dang: picked.map(p => ({ url: p.url, nen_tang: p.platform, loai: p.kind, tai_khoan: p.author, follower: p.followers,
      ngay: p.posted ? new Date(p.posted).toISOString().slice(0, 10) : null, giay: p.duration, xem: p.views, thich: p.likes,
      binh_luan: p.comments, chia_se: p.shares, luu: p.saves, luu_chia_se: saveShare(p) != null ? r4(saveShare(p)) : null,
      gap_trung_vi: baseMedian > 0 ? Math.round(p.views / baseMedian * 10) / 10 : null,
      noi_dung: cut(p.text, 220), hashtag: (p.hashtags || []).slice(0, 10),
      bl: (p.top_comments || []).slice(0, 8).map(c => cut(c.text, 160)) })),
    tai_khoan: accounts,
  };
}

module.exports = { median, saveShare, engagement, shopMetrics, scoreShop, pickForComments, buildPayload, W };
