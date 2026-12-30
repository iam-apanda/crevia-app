// Crevia Insight: cấu hình từng nền tảng — công cụ quét trên Apify, dữ liệu gửi đi, cách đọc kết quả, đơn giá.
// Module này không phụ thuộc gì vào phần kho/thành phẩm của Crevia, để sau này tách ra dùng riêng.
//
// Đơn giá lấy từ bảng giá gói miễn phí (FREE) của Apify, kiểm tra ngày 29/12/2026. Giá có thể đổi:
// app chỉ dùng để ước tính trước khi quét, còn chi phí thật đọc từ lượt chạy (usageTotalUsd).

const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const ms = v => { const t = v ? new Date(v).getTime() : NaN; return Number.isFinite(t) ? t : null; };
const clean = s => String(s ?? '').replace(/^[#@]/, '').trim();
const tagOf = s => clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\p{L}\p{N}_]/gu, '').toLowerCase();

const PLATFORMS = {
  tiktok: {
    name: 'TikTok', ready: true,
    price: { post: 0.0037, comment: 0.00125, start: 0 },
    posts: {
      actor: 'clockworks~tiktok-scraper',
      // Tìm theo hashtag + cụm từ khóa (mỗi từ khóa lấy `per` video)
      search: ({ hashtags, queries }, per) => ({
        hashtags: hashtags.map(tagOf).filter(Boolean), searchQueries: queries, searchSection: '/video',
        resultsPerPage: per, excludePinnedPosts: true, downloadSubtitlesOptions: 'NEVER_DOWNLOAD_SUBTITLES' }),
      // Theo dõi shop: video mới nhất của từng tài khoản
      shops: (handles, per) => ({
        profiles: handles.map(clean), profileScrapeSections: ['videos'], profileSorting: 'latest',
        resultsPerPage: per, excludePinnedPosts: true, hashtags: [], searchQueries: [], downloadSubtitlesOptions: 'NEVER_DOWNLOAD_SUBTITLES' }),
      count: ({ hashtags, queries, handles }, per) => (handles ? handles.length : hashtags.length + queries.length) * per,
    },
    comments: {
      actor: 'clockworks~tiktok-comments-scraper',
      input: (urls, per) => ({ postURLs: urls, commentsPerPost: per, maxRepliesPerComment: 0 }),
    },
    normalizePost(it) {
      if (!it || !it.id || !it.webVideoUrl) return null;
      const a = it.authorMeta || {};
      return { platform: 'tiktok', post_id: String(it.id), url: it.webVideoUrl, author: a.name || '', author_name: a.nickName || '',
        followers: a.fans != null ? num(a.fans) : null, bio: a.signature || '', text: it.text || '',
        hashtags: (it.hashtags || []).map(h => h && h.name).filter(Boolean),
        views: num(it.playCount), likes: num(it.diggCount), comments: num(it.commentCount), shares: num(it.shareCount),
        saves: it.collectCount != null ? num(it.collectCount) : null, duration: num(it.videoMeta?.duration) || null,
        posted: ms(it.createTimeISO), kind: 'video', term: it.searchHashtag?.name || it.searchHashtag || it.searchQuery || it.input || '' };
    },
    // Không lưu tên người bình luận: chỉ giữ nội dung và số lượt thích
    normalizeComment(c) {
      if (!c || !c.text) return null;
      const id = /video\/(\d+)/.exec(c.videoWebUrl || c.submittedVideoUrl || '')?.[1];
      return id ? { post_id: id, text: c.text, likes: num(c.diggCount), replies: num(c.replyCommentTotal), posted: ms(c.createTimeISO) } : null;
    },
  },

  instagram: {
    name: 'Instagram', ready: true,
    price: { post: 0.0027, comment: 0.0026, start: 0 },
    posts: {
      actor: 'apify~instagram-hashtag-scraper',
      // Instagram chỉ tìm theo hashtag (cụm từ có dấu cách được ghép lại thành hashtag)
      search: ({ hashtags, queries }, per) => ({
        hashtags: [...new Set([...hashtags, ...queries].map(tagOf).filter(Boolean))], resultsType: 'posts', resultsLimit: per }),
      shopsActor: 'apify~instagram-scraper',
      shops: (handles, per) => ({
        directUrls: handles.map(h => `https://www.instagram.com/${clean(h)}/`), resultsType: 'posts', resultsLimit: per, addParentData: true }),
      count: ({ hashtags, queries, handles }, per) => (handles ? handles.length : new Set([...hashtags, ...queries].map(tagOf).filter(Boolean)).size) * per,
    },
    comments: {
      actor: 'apify~instagram-comment-scraper',
      input: (urls, per) => ({ directUrls: urls, resultsLimit: per, includeNestedComments: false }),
    },
    normalizePost(it) {
      if (!it || !it.url || !(it.shortCode || it.id)) return null;
      const meta = it.metaData || {};
      return { platform: 'instagram', post_id: String(it.shortCode || it.id), url: it.url, author: it.ownerUsername || '', author_name: it.ownerFullName || '',
        followers: meta.followersCount != null ? num(meta.followersCount) : null, bio: meta.biography || '', text: it.caption || '',
        hashtags: it.hashtags || [],
        // Ảnh không có lượt xem; Instagram không công khai lượt lưu
        views: num(it.videoPlayCount || it.videoViewCount), likes: Math.max(0, num(it.likesCount)), comments: num(it.commentsCount),
        shares: it.sharesCount != null ? num(it.sharesCount) : 0, saves: null, duration: num(it.videoDuration) || null,
        posted: ms(it.timestamp), kind: it.type === 'Video' ? 'video' : it.type === 'Sidecar' ? 'carousel' : 'image',
        term: /tags\/([^/?]+)/.exec(it.inputUrl || '')?.[1] || '' };
    },
    normalizeComment(c) {
      if (!c || !c.text) return null;
      const id = /\/(?:p|reel)\/([^/?]+)/.exec(c.postUrl || '')?.[1];
      return id ? { post_id: id, text: c.text, likes: num(c.likesCount), replies: num(c.repliesCount), posted: ms(c.timestamp) } : null;
    },
  },

  // Các nền tảng làm ở giai đoạn sau: hiện trong giao diện nhưng chưa chọn được
  threads: { name: 'Threads', ready: false },
  facebook: { name: 'Facebook', ready: false },
  pinterest: { name: 'Pinterest', ready: false },
  xiaohongshu: { name: 'Xiaohongshu', ready: false },
};

// Quy mô một lượt quét: số bài mỗi từ khóa, số bài được đọc bình luận, số bình luận mỗi bài
const SIZES = {
  quick: { label: 'Nhanh', per: 10, topPosts: 8, perPost: 20 },
  normal: { label: 'Vừa', per: 20, topPosts: 15, perPost: 30 },
  deep: { label: 'Kỹ', per: 30, topPosts: 25, perPost: 40 },
};

// Ước tính chi phí (USD) cho từng nền tảng: bài đăng + bình luận
function estimate(platforms, terms, sizeKey) {
  const size = SIZES[sizeKey] || SIZES.normal;
  const rows = platforms.map(k => {
    const p = PLATFORMS[k];
    const posts = p.posts.count(terms, size.per);
    const comments = Math.min(size.topPosts, posts) * size.perPost;
    const usd = posts * p.price.post + comments * p.price.comment + p.price.start * 2;
    return { platform: k, posts, comments, usd: Math.round(usd * 100) / 100 };
  });
  return { rows, usd: Math.round(rows.reduce((s, r) => s + r.usd, 0) * 100) / 100 };
}

module.exports = { PLATFORMS, SIZES, estimate, tagOf };
