// Crevia Insight: Apify và Claude được thay bằng bản giả → không tốn tiền, không cần mạng.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createServer } = require('../server');
const { PLATFORMS, estimate, tagOf } = require('../lib/insight/platforms');
const { shopMetrics, scoreShop, buildPayload } = require('../lib/insight/metrics');
const { parseHandle } = require('../lib/insight');
const { upcoming } = require('../lib/insight/seasons');

/* ---------- bản giả ---------- */
const DAY = 864e5, NOW = Date.now();
const ttItem = (i, author, views, extra = {}) => ({ id: String(7000 + i), webVideoUrl: `https://www.tiktok.com/@${author}/video/${7000 + i}`,
  text: `Scrunchie ren #scrunchies ${i}`, createTimeISO: new Date(NOW - i * DAY).toISOString(), playCount: views, diggCount: views / 20,
  commentCount: 12, shareCount: views / 200, collectCount: views / 100, videoMeta: { duration: 21 }, hashtags: [{ name: 'scrunchies' }],
  authorMeta: { name: author, nickName: author.toUpperCase(), fans: 25000, signature: 'tiệm buộc tóc' }, searchHashtag: { name: 'scrunchies' }, ...extra });
const igItem = (i, views) => ({ id: String(9000 + i), shortCode: `IG${i}`, url: `https://www.instagram.com/p/IG${i}/`, type: 'Video', caption: 'lace scrunchie',
  hashtags: ['scrunchies'], commentsCount: 4, likesCount: 300, videoPlayCount: views, sharesCount: 30, timestamp: new Date(NOW - DAY).toISOString(),
  ownerUsername: 'ig_shop', ownerFullName: 'IG Shop', inputUrl: 'https://www.instagram.com/explore/tags/scrunchies' });

function fakeApify() {
  const runs = {}; let n = 0;
  const api = {
    configured: true, started: [], finishAll() { for (const r of Object.values(runs)) r.status = 'SUCCEEDED'; },
    async start(actor, input, maxUsd, hookUrl) {
      const id = 'run' + (++n); runs[id] = { actor, input, status: 'RUNNING' }; api.started.push({ actor, input, maxUsd, hookUrl, id });
      return { id, dataset: 'ds_' + id, status: 'READY' };
    },
    async status(id) { const r = runs[id]; return { status: r.status, done: r.status !== 'RUNNING', ok: r.status === 'SUCCEEDED', usd: 0.1, dataset: 'ds_' + id }; },
    async items(ds) {
      const r = runs[ds.slice(3)];
      if (r.actor === 'clockworks~tiktok-scraper') return [ttItem(1, 'tolaneko', 90000), ttItem(2, 'tolaneko', 3000), ttItem(3, 'rosymirror', 5000), { bad: true }];
      if (r.actor === 'apify~instagram-hashtag-scraper') return [igItem(1, 8000), igItem(2, 2000)];
      if (r.actor === 'clockworks~tiktok-comments-scraper')
        return r.input.postURLs.flatMap(u => [{ text: 'mua ở đâu vậy shop', diggCount: 9, videoWebUrl: u, uniqueId: 'nguoi_la' }, { text: 'xinh quá', diggCount: 2, videoWebUrl: u }]);
      if (r.actor === 'apify~instagram-comment-scraper') return r.input.directUrls.map(u => ({ text: 'perfect gift', likesCount: 3, postUrl: u, ownerUsername: 'nguoi_la' }));
      return [];
    },
  };
  return api;
}
function fakeAi() {
  const ai = { configured: true, calls: [], payloads: [],
    async keywords(brief) { ai.calls.push(brief); return { hashtags: ['#lacescrunchie', 'Scrunchies'], queries: ['scrunchie ren'], note: 'Từ khóa người mua hay dùng' }; },
    async analyze(payload) {
      ai.payloads.push(payload);
      const url = payload.bai_dang[0].url;
      return { data: { summary: 'Scrunchie ren đang được lưu nhiều.',
        findings: [{ kind: 'style', title: 'Ren được lưu nhiều', detail: 'Tỷ lệ lưu+chia sẻ 1,5%', strength: 'manh', evidence: [url, 'https://bịa.example/x'] }],
        ideas: [{ title: 'Quay cận cảnh ren', product_id: payload.san_pham[0]?.id || '', platform: 'tiktok', format: 'video 20s', why: 'Ren được lưu nhiều',
          hook: 'Mở bằng cảnh kéo giãn ren', beats: ['Cận ren', 'Đeo thử', 'Gói quà'], caption: 'Nói về chất liệu', hashtags: ['#scrunchies'], evidence: [url] },
          { title: 'Hỏi đáp mua ở đâu', product_id: 'khong_ton_tai', platform: 'instagram', format: 'carousel', why: 'Nhiều người hỏi mua', hook: 'Trả lời bình luận', beats: ['A'], caption: 'Ghi rõ cách đặt', hashtags: [], evidence: [] }],
        shops: [{ platform: 'tiktok', handle: '@tolaneko', relevance: 9, note: 'Cùng phong cách' }] }, usage: {} };
    } };
  return ai;
}

let server, base, dataDir, apify, ai, cookie = '';
test.before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'crevia-insight-'));
  apify = fakeApify(); ai = fakeAi();
  server = await createServer({ dataDir, pgPath: 'memory://', apify, ai });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  await call('POST', '/api/auth/setup', { name: 'Mai', pin: '123456' });
});
test.after(async () => { await new Promise(r => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
async function call(method, url, body, h = {}) {
  const headers = { cookie, ...h };
  if (method !== 'GET') headers['Content-Type'] = 'application/json';
  const r = await fetch(base + url, { method, headers, body: method !== 'GET' ? JSON.stringify(body || {}) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  return { status: r.status, body: await r.json().catch(() => null) };
}
const ok = async (...a) => { const r = await call(...a); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };

/* ---------- hàm thuần ---------- */
test('đọc dữ liệu TikTok/Instagram về một dạng chung', () => {
  const t = PLATFORMS.tiktok.normalizePost(ttItem(1, 'a', 1000));
  assert.equal(t.post_id, '7001'); assert.equal(t.saves, 10); assert.equal(t.followers, 25000); assert.equal(t.term, 'scrunchies');
  const g = PLATFORMS.instagram.normalizePost(igItem(1, 500));
  assert.equal(g.post_id, 'IG1'); assert.equal(g.saves, null); assert.equal(g.kind, 'video'); assert.equal(g.term, 'scrunchies');
  assert.equal(PLATFORMS.tiktok.normalizePost({}), null);
  // bình luận: không giữ tên người bình luận
  const c = PLATFORMS.tiktok.normalizeComment({ text: 'hi', diggCount: 2, videoWebUrl: 'https://www.tiktok.com/@a/video/123', uniqueId: 'x' });
  assert.deepEqual(Object.keys(c).sort(), ['likes', 'post_id', 'posted', 'replies', 'text']);
  assert.equal(PLATFORMS.instagram.normalizeComment({ text: 'a', postUrl: 'https://www.instagram.com/reel/ABC/' }).post_id, 'ABC');
});

test('ước tính chi phí theo số từ khóa và quy mô', () => {
  const e = estimate(['tiktok', 'instagram'], { hashtags: ['a', 'b'], queries: ['c d'] }, 'normal');
  const tt = e.rows.find(r => r.platform === 'tiktok');
  assert.equal(tt.posts, 60); assert.equal(tt.comments, 15 * 30);
  assert.equal(tt.usd, Math.round((60 * 0.0037 + 450 * 0.00125) * 100) / 100);
  assert.equal(e.rows.find(r => r.platform === 'instagram').posts, 60); // "c d" thành hashtag "cd"
  assert.equal(tagOf('#Quà Tết'), 'quatet');
});

test('chấm điểm shop và nhận diện tài khoản', () => {
  const posts = [{ views: 30000, saves: 300, shares: 60, followers: 20000, posted: NOW - 2 * DAY }, { views: 2000, saves: 10, shares: 2, posted: NOW - 9 * DAY }];
  const m = shopMetrics(posts, 5000);
  assert.equal(m.outlier_share, 0.5); assert.equal(m.followers, 20000);
  const s = scoreShop(m, 9, NOW);
  assert.ok(s.score >= 0.7 && s.tier === 'A', JSON.stringify(s));
  assert.equal(scoreShop({ ...m, outlier_share: 0, save_share: 0, followers: null, last_post: null }, 2, NOW).tier, 'C');
  assert.deepEqual(parseHandle('https://www.tiktok.com/@tolaneko?lang=vi', []), [{ platform: 'tiktok', handle: 'tolaneko' }]);
  assert.deepEqual(parseHandle('ig: rosy.mirror', []), [{ platform: 'instagram', handle: 'rosy.mirror' }]);
  assert.equal(parseHandle('@abc', ['tiktok', 'instagram']).length, 2);
  assert.deepEqual(parseHandle('xin chào!', ['tiktok']), []);
});

test('gói dữ liệu gửi Claude có số liệu tính sẵn, không có tên người bình luận', () => {
  const posts = [PLATFORMS.tiktok.normalizePost(ttItem(1, 'a', 9000)), PLATFORMS.tiktok.normalizePost(ttItem(2, 'b', 1000))];
  posts[0].top_comments = [{ text: 'mua ở đâu', likes: 3 }];
  const p = buildPayload({ goal: 'x', products: [{ id: 'p1', name: 'Scrunchie' }], posts });
  assert.equal(p.tong_quan.so_bai, 2); assert.equal(p.bai_dang[0].bl[0], 'mua ở đâu');
  assert.equal(p.tai_khoan.length, 2);
  assert.ok(!JSON.stringify(p).includes('nguoi_la'));
});

test('lịch các dịp sắp tới', () => {
  const u = upcoming(new Date(2026, 11, 29));
  assert.equal(u[0].id, 'tet'); assert.equal(u[0].date, '2027-02-06'); assert.equal(u[0].days, 39);
});

/* ---------- qua API ---------- */
let prodId, searchId;
test('hồ sơ sản phẩm lưu được dòng hàng, phong cách, từ khóa (form cũ không làm mất)', async () => {
  prodId = (await ok('POST', '/api/products', { name: 'Scrunchie ren', price: 45000, category: 'Phụ kiện tóc', style: 'coquette, ren trắng', keywords: 'scrunchies, lace scrunchie' })).id;
  await ok('PUT', `/api/products/${prodId}`, { name: 'Scrunchie ren kem', price: 50000 });
  const p = (await ok('GET', '/api/state')).products.find(x => x.id === prodId);
  assert.equal(p.category, 'Phụ kiện tóc'); assert.equal(p.style, 'coquette, ren trắng'); assert.equal(p.keywords, 'scrunchies, lace scrunchie');
});

test('lập kế hoạch: từ khóa từ sản phẩm + Claude, kèm chi phí ước tính; nền tảng chưa làm thì bỏ qua', async () => {
  const r = await ok('POST', '/api/insight/plan', { mode: 'product', productIds: [prodId], platforms: ['tiktok', 'instagram', 'threads'], size: 'quick' });
  assert.deepEqual(r.platforms, ['tiktok', 'instagram']);
  assert.deepEqual(r.terms.hashtags, ['scrunchies', 'lacescrunchie']);
  assert.deepEqual(r.terms.queries, ['scrunchie ren']);
  assert.ok(r.estimate.usd > 0 && r.budget.limit === 5);
  assert.match(ai.calls[0], /coquette/);
  assert.equal((await call('POST', '/api/insight/plan', { mode: 'product', productIds: [], platforms: ['tiktok'] })).status, 400);
  assert.equal((await call('POST', '/api/insight/plan', { mode: 'text', text: 'x', platforms: ['pinterest'] })).status, 400);
});

test('quét → bình luận → phân tích: chạy qua từng bước, lưu ý tưởng và điểm shop', async () => {
  const calls = ai.calls.length;
  searchId = (await ok('POST', '/api/insight/searches', { mode: 'product', productIds: [prodId], platforms: ['tiktok', 'instagram'], size: 'quick',
    terms: { hashtags: ['scrunchies', 'lace scrunchie'], queries: ['scrunchie ren'] } })).id;
  assert.equal(ai.calls.length, calls, 'bắt đầu quét không gọi lại Claude để lấy từ khóa');
  assert.equal(apify.started.length, 2);
  const tt = apify.started.find(s => s.actor === 'clockworks~tiktok-scraper');
  assert.deepEqual(tt.input.hashtags, ['scrunchies', 'lacescrunchie']); assert.equal(tt.input.resultsPerPage, 10);
  assert.ok(tt.maxUsd > 0 && tt.maxUsd < 1); assert.equal(tt.hookUrl, null);

  let s = await ok('POST', `/api/insight/searches/${searchId}/advance`);
  assert.equal(s.status, 'posts');                      // Apify chưa xong
  apify.finishAll();
  s = await ok('POST', `/api/insight/searches/${searchId}/advance`);
  assert.equal(s.status, 'comments'); assert.equal(s.posts, 5);
  const ttc = apify.started.find(x => x.actor === 'clockworks~tiktok-comments-scraper');
  assert.equal(ttc.input.postURLs.length, 3); assert.equal(ttc.input.commentsPerPost, 20);
  apify.finishAll();
  s = await ok('POST', `/api/insight/searches/${searchId}/advance`);
  assert.equal(s.status, 'done', JSON.stringify(s));
  assert.equal(s.summary, 'Scrunchie ren đang được lưu nhiều.');
  assert.equal(s.findings[0].evidence.length, 1, 'bỏ link Claude bịa ra');
  assert.equal(s.ideas.length, 2); assert.equal(s.ideas[0].product, prodId); assert.equal(s.ideas[1].product, null);
  assert.deepEqual(s.ideas[0].hashtags, ['scrunchies']); assert.equal(s.ideas[0].status, 'suggested');
  const top = s.shops.find(x => x.handle === 'tolaneko');
  assert.equal(top.relevance, 9); assert.equal(top.note, 'Cùng phong cách');
  assert.ok(s.usd > 0);
  const payload = ai.payloads.at(-1);
  assert.equal(payload.san_pham[0].id, prodId);
  assert.ok(payload.bai_dang.some(p => p.bl.includes('mua ở đâu vậy shop')));
  assert.ok(!JSON.stringify(payload).includes('nguoi_la'), 'không gửi tên người bình luận');
  // gọi thêm không chạy lại phân tích
  await ok('POST', `/api/insight/searches/${searchId}/advance`);
  assert.equal(ai.payloads.length, 1);
  const list = await ok('GET', '/api/insight');
  assert.equal(list.searches[0].id, searchId); assert.ok(list.budget.used > 0); assert.equal(list.seasons.length, 6);
});

test('ý tưởng: chọn, xếp lịch tự động, đổi trạng thái đến khi đăng', async () => {
  const s = await ok('GET', `/api/insight/searches/${searchId}`);
  const [a, b] = s.ideas;
  await ok('PUT', `/api/insight/ideas/${a.id}`, { status: 'idea' });
  await ok('PUT', `/api/insight/ideas/${b.id}`, { status: 'idea', day: '2027-01-04' });
  const own = await ok('POST', '/api/insight/ideas', { title: 'Đập hộp đơn quà Tết', platform: 'tiktok', hook: 'Mở hộp' });
  assert.equal(own.status, 'idea');
  assert.equal((await ok('POST', '/api/insight/schedule', { from: '2027-01-04', perWeek: 3 })).scheduled, 2);
  const list = await ok('GET', '/api/insight/ideas');
  assert.equal(list.length, 3);
  assert.deepEqual(list.map(x => x.day), ['2027-01-04', '2027-01-06', '2027-01-08']); // T2 đã có → T4, T6
  await ok('PUT', `/api/insight/ideas/${a.id}`, { status: 'filmed' });
  const done = await ok('PUT', `/api/insight/ideas/${a.id}`, { status: 'posted', posted_url: 'https://www.tiktok.com/@shop/video/1' });
  assert.equal(done.status, 'posted');
  assert.equal((await call('PUT', `/api/insight/ideas/${a.id}`, { status: 'xong' })).status, 400);
  assert.equal((await call('PUT', `/api/insight/ideas/${a.id}`, { posted_url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await call('PUT', `/api/insight/ideas/${a.id}`, { day: '4/1/2027' })).status, 400);
  await ok('DELETE', `/api/insight/ideas/${own.id}`);
});

test('bài mẫu có mức nổi bật so với shop; ý tưởng lưu cảnh đã quay, số liệu bài đăng và đơn gắn với bài', async () => {
  const s = await ok('GET', `/api/insight/searches/${searchId}`);
  assert.equal(s.top.length, 5);
  assert.ok(s.top.every(p => 'x' in p && p.posted > 0));
  assert.ok(s.top.every(p => p.x === null), 'shop dưới 3 bài thì chưa so được');
  const a = s.ideas[0];
  let d = await ok('PUT', `/api/insight/ideas/${a.id}`, { shots: [2, 0, 0, 99, 'x'] });
  assert.deepEqual(d.shots, [0, 2]);
  d = await ok('PUT', `/api/insight/ideas/${a.id}`, { beats: [...d.beats, 'Cảnh kết: giá và cách đặt'] });
  assert.equal(d.beats.length, 4); assert.deepEqual(d.shots, [0, 2]);
  d = await ok('PUT', `/api/insight/ideas/${a.id}`, { stats: { views: '4200', likes: 310, saves: '', comments: 12 } });
  assert.deepEqual({ ...d.stats, at: undefined }, { views: 4200, likes: 310, comments: 12, at: undefined });
  assert.ok(d.stats.at > 0);
  assert.equal((await call('PUT', `/api/insight/ideas/${a.id}`, { stats: { views: -1 } })).status, 400);
  assert.equal((await call('PUT', `/api/insight/ideas/${a.id}`, { shots: 'abc' })).status, 400);
  // bài đã đăng hiện trong Bán hàng để gắn đơn
  const st = await ok('GET', '/api/state');
  assert.ok(st.posts.some(p => p.id === a.id));
  const m = (await ok('POST', '/api/materials', { name: 'Ren đỏ', unit: 'm', stock: 5, price: 10000 })).id;
  const p = (await ok('POST', '/api/products', { name: 'Scrunchie ren đỏ', price: 65000, minutes: 10, recipe: [{ m, q: 0.5 }] })).id;
  await ok('POST', `/api/products/${p}/make`, { n: 2 });
  await ok('POST', '/api/orders', { kind: 'ready', items: [{ p, qty: 1 }], idea_id: a.id, customer: 'Minh Anh' });
  const o = (await ok('GET', '/api/state')).orders.find(x => x.customer === 'Minh Anh');
  assert.equal(o.idea, a.id);
});

test('theo dõi shop và quét theo shop', async () => {
  await ok('PUT', '/api/insight/shops/tiktok/rosymirror', { followed: true });
  const shops = await ok('GET', '/api/insight/shops');
  assert.equal(shops[0].handle, 'rosymirror'); assert.equal(shops[0].followed, true);
  const n = apify.started.length;
  await ok('POST', '/api/insight/searches', { mode: 'shop', handles: '@rosymirror\nhttps://www.instagram.com/lana_artesana_/', platforms: ['tiktok', 'instagram'], size: 'quick' });
  const [t, i] = apify.started.slice(n);
  assert.deepEqual(t.input.profiles, ['rosymirror']);
  // "@rosymirror" không ghi nền tảng → tìm trên cả hai; link Instagram chỉ tìm trên Instagram
  assert.equal(i.actor, 'apify~instagram-scraper'); assert.deepEqual(i.input.directUrls, ['https://www.instagram.com/rosymirror/', 'https://www.instagram.com/lana_artesana_/']);
});

test('chặn vượt ngân sách tháng và chỉ chủ xưởng được chạy quét', async () => {
  const r = await call('POST', '/api/insight/searches', { mode: 'text', text: 'quà tặng handmade', platforms: ['tiktok', 'instagram'], size: 'deep',
    terms: { hashtags: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'], queries: ['k', 'l', 'm', 'n', 'o', 'p'] } });
  assert.equal(r.status, 400); assert.match(r.body.error, /ngân sách/);
  await ok('POST', '/api/members', { name: 'Lan', pin: '654321' });
  const owner = cookie; cookie = '';
  const members = (await (await fetch(base + '/api/auth/status')).json()).members;
  await ok('POST', '/api/auth/login', { userId: members.find(m => m.name === 'Lan').id, pin: '654321' });
  assert.equal((await call('POST', '/api/insight/plan', { mode: 'text', text: 'x', platforms: ['tiktok'] })).status, 403);
  assert.equal((await ok('GET', '/api/insight')).searches.length, 2);   // thành viên vẫn xem được
  cookie = owner;
});

test('webhook của Apify: cần đúng mã bí mật', async () => {
  assert.equal((await call('POST', `/api/insight/hook?s=${searchId}&k=sai`, {}, { cookie: '' })).status, 403);
});
