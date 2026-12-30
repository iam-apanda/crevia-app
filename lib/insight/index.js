// Crevia Insight: quét bài đăng công khai → phân tích → ý tưởng nội dung → lịch đăng.
// Độc lập với phần kho của Crevia: chỉ nhận danh sách sản phẩm qua `products()` (adapter), nên sau này tách ra
// thành sản phẩm riêng được. Mọi bảng có cột workspace_id để sẵn sàng cho nhiều shop dùng chung một máy chủ.
const crypto = require('crypto');
const { PLATFORMS, SIZES, estimate, tagOf } = require('./platforms');
const { shopMetrics, scoreShop, pickForComments, buildPayload, median } = require('./metrics');
const { upcoming, seasonById } = require('./seasons');

const TABLES = ['insight_searches', 'insight_posts', 'insight_findings', 'insight_shops', 'content_ideas'];
const SCHEMA = `
CREATE TABLE IF NOT EXISTS insight_searches (
  id text PRIMARY KEY, workspace_id text NOT NULL DEFAULT 'main', mode text NOT NULL, title text NOT NULL,
  input text NOT NULL, terms text NOT NULL, platforms text NOT NULL, size text NOT NULL,
  status text NOT NULL, runs text NOT NULL DEFAULT '{}', est_usd double precision NOT NULL DEFAULT 0, usd double precision NOT NULL DEFAULT 0,
  summary text NOT NULL DEFAULT '', error text NOT NULL DEFAULT '', lease double precision NOT NULL DEFAULT 0,
  created_by text, created double precision NOT NULL, updated double precision NOT NULL);
CREATE INDEX IF NOT EXISTS insight_searches_ws ON insight_searches(workspace_id, created);
-- Bài đăng công khai. Bình luận chỉ giữ nội dung + lượt thích, không lưu tên người bình luận.
CREATE TABLE IF NOT EXISTS insight_posts (
  search_id text NOT NULL REFERENCES insight_searches(id) ON DELETE CASCADE, workspace_id text NOT NULL DEFAULT 'main',
  platform text NOT NULL, post_id text NOT NULL, url text NOT NULL, author text NOT NULL DEFAULT '', data text NOT NULL,
  views double precision NOT NULL DEFAULT 0, PRIMARY KEY (search_id, platform, post_id));
CREATE TABLE IF NOT EXISTS insight_findings (
  id text PRIMARY KEY, search_id text NOT NULL REFERENCES insight_searches(id) ON DELETE CASCADE, workspace_id text NOT NULL DEFAULT 'main',
  kind text NOT NULL, title text NOT NULL, detail text NOT NULL, strength text NOT NULL, evidence text NOT NULL, pos integer NOT NULL);
CREATE TABLE IF NOT EXISTS insight_shops (
  workspace_id text NOT NULL DEFAULT 'main', platform text NOT NULL, handle text NOT NULL, name text NOT NULL DEFAULT '',
  bio text NOT NULL DEFAULT '', followers double precision, score double precision NOT NULL DEFAULT 0, tier text NOT NULL DEFAULT 'C',
  relevance double precision, note text NOT NULL DEFAULT '', metrics text NOT NULL DEFAULT '{}', followed boolean NOT NULL DEFAULT false,
  last_search text, updated double precision NOT NULL, PRIMARY KEY (workspace_id, platform, handle));
-- Ý tưởng nội dung: suggested (Claude đề xuất) → idea (đã chọn) → filmed (đã quay) → posted (đã đăng) | dropped
CREATE TABLE IF NOT EXISTS content_ideas (
  id text PRIMARY KEY, workspace_id text NOT NULL DEFAULT 'main', search_id text REFERENCES insight_searches(id) ON DELETE SET NULL,
  product_id text, platform text NOT NULL, title text NOT NULL, format text NOT NULL DEFAULT '', why text NOT NULL DEFAULT '',
  hook text NOT NULL DEFAULT '', beats text NOT NULL DEFAULT '[]', caption text NOT NULL DEFAULT '', hashtags text NOT NULL DEFAULT '[]',
  evidence text NOT NULL DEFAULT '[]', note text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'suggested', day text,
  posted_url text NOT NULL DEFAULT '', created double precision NOT NULL, updated double precision NOT NULL);
CREATE INDEX IF NOT EXISTS content_ideas_ws ON content_ideas(workspace_id, status);
-- shots: số thứ tự các cảnh đã quay; stats: số liệu bài đã đăng do chủ shop tự nhập (lượt xem, thích, lưu, bình luận)
ALTER TABLE content_ideas ADD COLUMN IF NOT EXISTS shots text NOT NULL DEFAULT '[]';
ALTER TABLE content_ideas ADD COLUMN IF NOT EXISTS stats text NOT NULL DEFAULT '{}';
` + TABLES.map(t => `ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY;`).join('\n');

const STATUSES = ['suggested', 'idea', 'filmed', 'posted', 'dropped'];
const MODES = ['product', 'text', 'shop', 'season'];
const LEASE_MS = 75_000;
const uid = p => p + crypto.randomBytes(5).toString('hex');
const J = s => { try { return JSON.parse(s); } catch { return null; } };
const err = (status, msg) => Object.assign(new Error(msg), { status });
const bad = msg => err(400, msg);
const fail = msg => { throw bad(msg); };

// Tách "tiktok.com/@abc", "instagram.com/abc", "@abc" thành { platform, handle }
function parseHandle(s, platforms) {
  s = String(s || '').trim(); if (!s) return [];
  const tt = /tiktok\.com\/@([\w.]+)/i.exec(s), ig = /instagram\.com\/([\w.]+)/i.exec(s);
  if (tt) return [{ platform: 'tiktok', handle: tt[1] }];
  if (ig) return [{ platform: 'instagram', handle: ig[1] }];
  const m = /^(tiktok|instagram|tt|ig)\s*:\s*@?([\w.]+)$/i.exec(s);
  if (m) return [{ platform: /^t/i.test(m[1]) ? 'tiktok' : 'instagram', handle: m[2] }];
  const h = s.replace(/^@/, ''); return /^[\w.]+$/.test(h) ? platforms.map(platform => ({ platform, handle: h })) : [];
}
const splitList = s => [...new Set(String(s || '').split(/[,\n;]+/).map(x => x.trim()).filter(Boolean))];

function createInsight({ sql, apify, ai, products = async () => [], workspace = 'main', hookUrl = null, monthlyUsd = 5, now = () => Date.now() }) {
  const one = async (q, p) => (await sql.query(q, p))[0];
  const migrate = () => sql.tx(async t => { await t.query('SELECT pg_advisory_xact_lock(7232)'); await t.exec(SCHEMA); });

  /* ---------- 1. Lập kế hoạch: từ khóa + ước tính chi phí (chưa tốn tiền Apify) ---------- */
  async function plan(b, { useAi = true } = {}) {
    const mode = MODES.includes(b.mode) ? b.mode : fail('Chế độ tìm không hợp lệ');
    const platforms = [...new Set((b.platforms || []).filter(k => PLATFORMS[k]?.ready))];
    if (!platforms.length) throw bad('Chọn ít nhất một nền tảng');
    const size = SIZES[b.size] ? b.size : 'normal';
    let terms = { hashtags: [], queries: [] }, title = '', note = '', goal = '';
    const prods = await products();
    if (mode === 'shop') {
      const handles = splitList(b.handles).flatMap(h => parseHandle(h, platforms)).filter(h => platforms.includes(h.platform)).slice(0, 10);
      if (!handles.length) throw bad('Nhập ít nhất một tài khoản (VD @tenshop hoặc link trang cá nhân)');
      terms = { handles };
      title = 'Theo dõi ' + handles.map(h => '@' + h.handle).join(', ');
      goal = 'Xem các shop này đang đăng gì, nội dung nào hiệu quả, học được gì cho shop mình.';
    } else {
      let brief;
      if (mode === 'product') {
        const ids = new Set((b.productIds || []).map(String));
        const ps = prods.filter(p => ids.has(String(p.id)));
        if (!ps.length) throw bad('Chọn ít nhất một sản phẩm');
        title = ps.map(p => p.name).join(', ');
        brief = 'Sản phẩm của shop:\n' + ps.map(p => `- ${p.name}; dòng hàng: ${p.category || '?'}; phong cách: ${p.style || '?'}; từ khóa shop tự đặt: ${p.keywords || '?'}`).join('\n');
        terms = { hashtags: ps.flatMap(p => splitList(p.keywords)).map(tagOf), queries: [] };
        goal = `Tìm xu hướng mẫu mã, cách quay và nhu cầu người mua cho: ${title}.`;
      } else if (mode === 'season') {
        const s = seasonById(b.season); if (!s) throw bad('Chọn một dịp');
        const ps = prods.filter(p => (b.productIds || []).map(String).includes(String(p.id)));
        title = `${s.emoji} ${s.name}` + (ps.length ? ' · ' + ps.map(p => p.name).join(', ') : '');
        brief = `Dịp: ${s.name}. Từ khóa gợi ý của dịp: ${s.hashtags.join(', ')}.` + (ps.length ? '\nSản phẩm muốn đẩy:\n' + ps.map(p => `- ${p.name}; ${p.category || ''}; ${p.style || ''}`).join('\n') : '');
        terms = { hashtags: [...s.hashtags], queries: [...s.queries] };
        goal = `Chuẩn bị nội dung cho dịp ${s.name}: người mua tìm quà gì, kiểu nội dung nào hiệu quả` + (ps.length ? `, cách đưa ${ps.map(p => p.name).join(', ')} vào.` : '.');
      } else {
        const text = String(b.text || '').trim().slice(0, 500); if (!text) throw bad('Nhập điều muốn tìm hiểu');
        title = text.length > 60 ? text.slice(0, 59) + '…' : text;
        brief = `Chủ shop muốn tìm hiểu: ${text}`;
        terms = { hashtags: [], queries: [text.slice(0, 80)] };
        goal = text;
      }
      // Claude gợi ý thêm từ khóa; chưa cấu hình Claude thì dùng từ khóa có sẵn
      if (useAi && ai?.configured) {
        const k = await ai.keywords(brief);
        terms = { hashtags: [...terms.hashtags, ...k.hashtags.map(tagOf)], queries: [...terms.queries, ...k.queries] };
        note = k.note || '';
      }
    }
    if (terms.hashtags) terms = { hashtags: [...new Set(terms.hashtags.filter(Boolean))].slice(0, 8), queries: [...new Set(terms.queries.filter(Boolean))].slice(0, 5) };
    if (terms.hashtags && !terms.hashtags.length && !terms.queries.length) throw bad('Chưa có từ khóa nào: thêm từ khóa cho sản phẩm hoặc nhập mô tả');
    return { mode, title, goal, note, platforms, size, terms, estimate: costFor(platforms, terms, size), budget: await budget() };
  }

  const costFor = (platforms, terms, size) => estimate(platforms, {
    hashtags: terms.hashtags || [], queries: terms.queries || [], handles: terms.handles ? terms.handles : null }, size);
  async function budget() {
    const d = new Date(now()), start = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
    const r = await one("SELECT COALESCE(SUM(GREATEST(usd, CASE WHEN status IN ('done','failed') THEN 0 ELSE est_usd END)),0) AS s FROM insight_searches WHERE workspace_id=? AND created>=?", [workspace, start]);
    return { limit: monthlyUsd, used: Math.round(Number(r.s) * 100) / 100 };
  }

  /* ---------- 2. Bắt đầu quét: gửi lệnh cho Apify rồi trả về ngay ---------- */
  async function start(b, actor) {
    const p = await plan(b, { useAi: false });
    // Dùng đúng từ khóa người dùng đã xem/sửa ở bước lập kế hoạch
    let terms = p.terms;
    if (b.terms && p.mode !== 'shop') {
      terms = { hashtags: splitList((b.terms.hashtags || []).join(',')).map(tagOf).filter(Boolean).slice(0, 10),
        queries: splitList((b.terms.queries || []).join(',')).slice(0, 6) };
      if (!terms.hashtags.length && !terms.queries.length) throw bad('Cần ít nhất một từ khóa');
    }
    const est = costFor(p.platforms, terms, p.size), bud = await budget();
    if (bud.used + est.usd > bud.limit + 1e-9)
      throw bad(`Vượt ngân sách quét tháng này: đã dùng ~$${bud.used}, lượt này ~$${est.usd}, giới hạn $${bud.limit}. Chọn quy mô nhỏ hơn hoặc ít nền tảng hơn.`);
    const id = uid('is_'), t = now(), size = SIZES[p.size];
    await sql.query(`INSERT INTO insight_searches(id,workspace_id,mode,title,input,terms,platforms,size,status,est_usd,created_by,created,updated)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, [id, workspace, p.mode, p.title, JSON.stringify({ goal: p.goal, productIds: b.productIds || [], season: b.season || null }),
      JSON.stringify(terms), JSON.stringify(p.platforms), p.size, 'posts', est.usd, actor || null, t, t]);
    const runs = {};
    try {
      for (const k of p.platforms) {
        const P = PLATFORMS[k], row = est.rows.find(r => r.platform === k);
        const handles = terms.handles?.filter(h => h.platform === k).map(h => h.handle);
        if (terms.handles && !handles.length) continue;
        const input = handles ? P.posts.shops(handles, size.per) : P.posts.search(terms, size.per);
        const actorId = handles && P.posts.shopsActor ? P.posts.shopsActor : P.posts.actor;
        const postUsd = row.posts * P.price.post + P.price.start;
        runs[k] = { posts: await apify.start(actorId, input, postUsd * 1.3 + 0.02, hook(id)), comments: null };
      }
    } catch (e) {
      await save(id, { status: 'failed', runs, error: e.message }); throw e;
    }
    if (!Object.keys(runs).length) { await save(id, { status: 'failed', error: 'Không có tài khoản nào thuộc nền tảng đã chọn' }); throw bad('Không có tài khoản nào thuộc nền tảng đã chọn'); }
    await save(id, { runs });
    return { id };
  }
  const hook = id => hookUrl ? hookUrl(id) : null;
  const save = (id, f) => saveRaw(id, f);
  async function saveRaw(id, f) {
    const cols = Object.keys(f), vals = cols.map(c => typeof f[c] === 'object' && f[c] !== null ? JSON.stringify(f[c]) : f[c]);
    await sql.query(`UPDATE insight_searches SET ${cols.map(c => c + '=?').join(',')}, updated=? WHERE id=?`, [...vals, now(), id]);
  }

  /* ---------- 3. Tiến hành: gọi lại nhiều lần (webhook của Apify hoặc trang đang mở hỏi lại) ---------- */
  // Mỗi lần làm một bước rồi trả về. Có "lease" để 2 lần gọi cùng lúc không chạy trùng một bước.
  async function advance(id, { timeLeft = () => 60_000 } = {}) {
    const t = now();
    const got = await one(`UPDATE insight_searches SET lease=? WHERE id=? AND workspace_id=? AND lease<? AND status NOT IN ('done','failed') RETURNING *`, [t + LEASE_MS, id, workspace, t]);
    if (!got) return get(id);
    try {
      let s = got;
      for (let i = 0; i < 4; i++) {
        const before = s.status;
        await step(s, timeLeft);
        s = await one('SELECT * FROM insight_searches WHERE id=?', [id]);
        if (s.status === before || ['done', 'failed'].includes(s.status)) break;
        // Bước phân tích cần ~30–50 giây: chỉ làm tiếp trong lần gọi này nếu còn đủ thời gian
        if (s.status === 'analyzing' && timeLeft() < 50_000) break;
      }
    } catch (e) {
      // Lỗi mạng/Apify/Claude tạm thời: giữ nguyên bước để lần gọi sau thử lại; bước phân tích chỉ thử tối đa 3 lần (mỗi lần tốn phí)
      console.error('[insight]', id, e.message);
      const cur = await one('SELECT status, runs FROM insight_searches WHERE id=?', [id]);
      const runs = J(cur.runs) || {}, tries = (runs._tries || 0) + (cur.status === 'analyzing' ? 1 : 0);
      const final = e.status === 503 || !e.status || tries >= 3;
      await save(id, final ? { status: 'failed', error: e.message } : { runs: { ...runs, _tries: tries }, error: e.message });
    } finally {
      await sql.query('UPDATE insight_searches SET lease=0 WHERE id=?', [id]);
    }
    return get(id);
  }

  async function step(s) {
    const all = J(s.runs) || {}, { _tries, ...runs } = all, size = SIZES[s.size] || SIZES.normal;
    const save = (id, f) => saveRaw(id, f.runs ? { error: '', ...f, runs: { ...f.runs, ...(_tries ? { _tries } : {}) } } : f);
    const check = async run => { if (!run || run.done) return run; const st = await apify.status(run.id); return { ...run, ...st }; };
    if (s.status === 'posts') {
      for (const k in runs) runs[k].posts = await check(runs[k].posts);
      const usd = sumUsd(runs);
      if (!Object.values(runs).every(r => r.posts.done)) return save(s.id, { runs, usd });
      let n = 0;
      for (const k in runs) {
        if (!runs[k].posts.ok) continue;
        const items = (await apify.items(runs[k].posts.dataset, 1500)).map(PLATFORMS[k].normalizePost).filter(Boolean);
        for (const p of items) {
          await sql.query(`INSERT INTO insight_posts(search_id,workspace_id,platform,post_id,url,author,data,views) VALUES(?,?,?,?,?,?,?,?)
            ON CONFLICT DO NOTHING`, [s.id, workspace, k, p.post_id, p.url, p.author, JSON.stringify(p), p.views]);
          n++;
        }
        const top = pickForComments(items, size.topPosts);
        if (top.length && PLATFORMS[k].comments) {
          const P = PLATFORMS[k];
          runs[k].comments = await apify.start(P.comments.actor, P.comments.input(top.map(p => p.url), size.perPost),
            top.length * size.perPost * P.price.comment * 1.3 + P.price.start + 0.02, hook(s.id));
        }
      }
      if (!n) return save(s.id, { runs, usd, status: 'failed', error: 'Không lấy được bài đăng nào. Thử từ khóa khác hoặc kiểm tra tên tài khoản.' });
      return save(s.id, { runs, usd, status: Object.values(runs).some(r => r.comments) ? 'comments' : 'analyzing' });
    }
    if (s.status === 'comments') {
      for (const k in runs) if (runs[k].comments) runs[k].comments = await check(runs[k].comments);
      const usd = sumUsd(runs);
      if (!Object.values(runs).every(r => !r.comments || r.comments.done)) return save(s.id, { runs, usd });
      for (const k in runs) {
        if (!runs[k].comments?.ok) continue; // thiếu bình luận vẫn phân tích được
        const byPost = {};
        for (const c of (await apify.items(runs[k].comments.dataset, 3000)).map(PLATFORMS[k].normalizeComment).filter(Boolean))
          (byPost[c.post_id] ||= []).push({ text: c.text, likes: c.likes });
        for (const [pid, cs] of Object.entries(byPost)) {
          const row = await one('SELECT data FROM insight_posts WHERE search_id=? AND platform=? AND post_id=?', [s.id, k, pid]);
          if (!row) continue;
          const d = J(row.data); d.top_comments = cs.sort((a, b) => b.likes - a.likes).slice(0, 30);
          await sql.query('UPDATE insight_posts SET data=? WHERE search_id=? AND platform=? AND post_id=?', [JSON.stringify(d), s.id, k, pid]);
        }
      }
      return save(s.id, { runs, usd, status: 'analyzing' });
    }
    if (s.status === 'analyzing') return analyze(s);
  }
  const sumUsd = runs => Math.round(Object.entries(runs).filter(([k]) => PLATFORMS[k]).map(([, r]) => r).reduce((t, r) => t + (r.posts?.usd || 0) + (r.comments?.usd || 0), 0) * 1000) / 1000;

  async function analyze(s) {
    const posts = (await sql.query('SELECT data FROM insight_posts WHERE search_id=?', [s.id])).map(r => J(r.data));
    const input = J(s.input) || {}, prods = await products();
    const chosen = prods.filter(p => (input.productIds || []).map(String).includes(String(p.id)));
    const payload = buildPayload({ goal: input.goal, products: chosen.length ? chosen : prods.slice(0, 15), posts });
    const { data } = await ai.analyze(payload);
    const urls = new Set(posts.map(p => p.url)), prodIds = new Set(prods.map(p => String(p.id)));
    const ev = xs => (xs || []).filter(u => urls.has(u)).slice(0, 5); // chỉ giữ link có thật trong dữ liệu
    await sql.tx(async t => {
      await t.query('DELETE FROM insight_findings WHERE search_id=?', [s.id]);
      let i = 0;
      for (const f of data.findings || [])
        await t.query('INSERT INTO insight_findings(id,search_id,workspace_id,kind,title,detail,strength,evidence,pos) VALUES(?,?,?,?,?,?,?,?,?)',
          [uid('if_'), s.id, workspace, f.kind, f.title, f.detail, f.strength, JSON.stringify(ev(f.evidence)), i++]);
      const tm = now(); let j = 0;
      for (const d of data.ideas || [])
        await t.query(`INSERT INTO content_ideas(id,workspace_id,search_id,product_id,platform,title,format,why,hook,beats,caption,hashtags,evidence,status,created,updated)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, [uid('ci_'), workspace, s.id, prodIds.has(String(d.product_id)) ? String(d.product_id) : null,
          d.platform, d.title, d.format, d.why, d.hook, JSON.stringify(d.beats || []), d.caption, JSON.stringify((d.hashtags || []).map(tagOf).filter(Boolean)),
          JSON.stringify(ev(d.evidence)), 'suggested', tm + j, tm + j++]); // +j: giữ đúng thứ tự Claude đề xuất
      // Chấm điểm shop: chỉ số từ dữ liệu + độ liên quan Claude đánh giá
      const rel = new Map((data.shops || []).map(x => [`${x.platform}:${String(x.handle).replace(/^@/, '').toLowerCase()}`, x]));
      const base = median(posts.map(p => p.views)), groups = {};
      for (const p of posts) if (p.author) (groups[`${p.platform}:${p.author.toLowerCase()}`] ||= []).push(p);
      for (const [k, ps] of Object.entries(groups)) {
        const m = shopMetrics(ps, base), r = rel.get(k), sc = scoreShop(m, r?.relevance, now());
        await t.query(`INSERT INTO insight_shops(workspace_id,platform,handle,name,bio,followers,score,tier,relevance,note,metrics,last_search,updated)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT (workspace_id,platform,handle) DO UPDATE SET name=excluded.name, bio=excluded.bio,
          followers=COALESCE(excluded.followers, insight_shops.followers), score=excluded.score, tier=excluded.tier,
          relevance=COALESCE(excluded.relevance, insight_shops.relevance), note=CASE WHEN excluded.note<>'' THEN excluded.note ELSE insight_shops.note END,
          metrics=excluded.metrics, last_search=excluded.last_search, updated=excluded.updated`,
          [workspace, ps[0].platform, ps[0].author, ps[0].author_name || '', ps[0].bio || '', m.followers, sc.score, sc.tier, r?.relevance ?? null, r?.note || '', JSON.stringify(m), s.id, now()]);
      }
      await t.query("UPDATE insight_searches SET status=?, summary=?, error='', updated=? WHERE id=?", ['done', data.summary || '', now(), s.id]);
    });
  }

  /* ---------- đọc ---------- */
  const pubSearch = s => s && ({ id: s.id, mode: s.mode, title: s.title, status: s.status, platforms: J(s.platforms), size: s.size,
    terms: J(s.terms), est_usd: s.est_usd, usd: s.usd, summary: s.summary, error: s.error, created: s.created, updated: s.updated, goal: J(s.input)?.goal || '' });
  const pubIdea = d => ({ id: d.id, search: d.search_id, product: d.product_id, platform: d.platform, title: d.title, format: d.format, why: d.why,
    hook: d.hook, beats: J(d.beats) || [], caption: d.caption, hashtags: J(d.hashtags) || [], evidence: J(d.evidence) || [], note: d.note,
    status: d.status, day: d.day, posted_url: d.posted_url, created: d.created, shots: J(d.shots) || [], stats: J(d.stats) || {} });

  async function get(id) {
    const s = await one('SELECT * FROM insight_searches WHERE id=? AND workspace_id=?', [id, workspace]);
    if (!s) throw err(404, 'Không tìm thấy lượt quét');
    const out = pubSearch(s);
    if (s.status !== 'done') {
      const n = await one('SELECT COUNT(*)::int AS c FROM insight_posts WHERE search_id=?', [id]);
      return { ...out, posts: n.c };
    }
    const [findings, ideas, posts, shops] = await Promise.all([
      sql.query('SELECT * FROM insight_findings WHERE search_id=? ORDER BY pos', [id]),
      sql.query('SELECT * FROM content_ideas WHERE search_id=? ORDER BY created, id', [id]),
      sql.query('SELECT data FROM insight_posts WHERE search_id=? ORDER BY views DESC LIMIT 400', [id]),
      sql.query('SELECT * FROM insight_shops WHERE workspace_id=? AND last_search=? ORDER BY score DESC LIMIT 20', [workspace, id]),
    ]);
    const ps = posts.map(r => J(r.data));
    // "Nổi bật so với shop": lượt xem chia cho trung vị lượt xem của chính shop đó trong lượt quét (cần ít nhất 3 bài của shop)
    const byAuthor = {};
    for (const p of ps) (byAuthor[p.platform + ':' + p.author] ||= []).push(p.views);
    const xOf = p => { const v = byAuthor[p.platform + ':' + p.author], m = v.length >= 3 ? median(v) : 0;
      return m > 0 ? Math.round(p.views / m * 10) / 10 : null; };
    const top = ps.slice(0, 40).map(p => ({ url: p.url, platform: p.platform, author: p.author, text: (p.text || '').slice(0, 160),
      views: p.views, likes: p.likes, comments: p.comments, shares: p.shares, saves: p.saves, kind: p.kind, posted: p.posted || null, x: xOf(p) }));
    return { ...out, posts: ps.length, median_views: median(ps.map(p => p.views)),
      findings: findings.map(f => ({ id: f.id, kind: f.kind, title: f.title, detail: f.detail, strength: f.strength, evidence: J(f.evidence) || [] })),
      ideas: ideas.map(pubIdea), top, shops: shops.map(pubShop) };
  }
  const pubShop = x => ({ platform: x.platform, handle: x.handle, name: x.name, bio: x.bio, followers: x.followers, score: x.score, tier: x.tier,
    relevance: x.relevance, note: x.note, metrics: J(x.metrics) || {}, followed: !!x.followed });

  async function list() {
    const rows = await sql.query('SELECT * FROM insight_searches WHERE workspace_id=? ORDER BY created DESC LIMIT 50', [workspace]);
    return { searches: rows.map(pubSearch), budget: await budget(), seasons: upcoming(new Date(now())),
      platforms: Object.entries(PLATFORMS).map(([k, p]) => ({ id: k, name: p.name, ready: p.ready })),
      sizes: Object.entries(SIZES).map(([k, s]) => ({ id: k, label: s.label, per: s.per })),
      configured: { apify: !!apify?.configured, ai: !!ai?.configured } };
  }
  async function remove(id) {
    const r = await sql.query('DELETE FROM insight_searches WHERE id=? AND workspace_id=? RETURNING id', [id, workspace]);
    if (!r.length) throw err(404, 'Không tìm thấy lượt quét');
  }

  /* ---------- ý tưởng & lịch đăng ---------- */
  async function ideas({ status } = {}) {
    const rows = status ? await sql.query('SELECT * FROM content_ideas WHERE workspace_id=? AND status=? ORDER BY day NULLS LAST, created DESC', [workspace, status])
      : await sql.query("SELECT * FROM content_ideas WHERE workspace_id=? AND status<>'suggested' ORDER BY day NULLS LAST, created DESC LIMIT 300", [workspace]);
    return rows.map(pubIdea);
  }
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const text = (v, n, f) => { const s = String(v ?? '').trim(); if (s.length > n) throw bad(`${f} quá dài`); return s; };
  async function updateIdea(id, b) {
    const d = await one('SELECT * FROM content_ideas WHERE id=? AND workspace_id=?', [id, workspace]);
    if (!d) throw err(404, 'Không tìm thấy ý tưởng');
    const f = {};
    if (b.status !== undefined) { if (!STATUSES.includes(b.status)) throw bad('Trạng thái không hợp lệ'); f.status = b.status; }
    if (b.day !== undefined) { if (b.day !== null && !DAY.test(b.day)) throw bad('Ngày không hợp lệ'); f.day = b.day; }
    if (b.title !== undefined) { f.title = text(b.title, 200, 'Tiêu đề'); if (!f.title) throw bad('Thiếu tiêu đề'); }
    if (b.note !== undefined) f.note = text(b.note, 2000, 'Ghi chú');
    if (b.hook !== undefined) f.hook = text(b.hook, 500, 'Hook');
    if (b.caption !== undefined) f.caption = text(b.caption, 2000, 'Caption');
    if (b.posted_url !== undefined) { f.posted_url = text(b.posted_url, 500, 'Link'); if (f.posted_url && !/^https?:\/\//.test(f.posted_url)) throw bad('Link bài đăng không hợp lệ'); }
    if (b.beats !== undefined) { if (!Array.isArray(b.beats) || b.beats.length > 12) throw bad('Các cảnh không hợp lệ'); f.beats = JSON.stringify(b.beats.map(x => text(x, 300, 'Cảnh'))); }
    if (b.shots !== undefined) {
      if (!Array.isArray(b.shots) || b.shots.length > 12) throw bad('Danh sách cảnh đã quay không hợp lệ');
      f.shots = JSON.stringify([...new Set(b.shots.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < 12))].sort((x, y) => x - y));
    }
    if (b.stats !== undefined) {
      if (!b.stats || typeof b.stats !== 'object') throw bad('Số liệu bài đăng không hợp lệ');
      const st = {};
      for (const k of ['views', 'likes', 'saves', 'comments']) {
        const v = b.stats[k]; if (v === '' || v == null) continue;
        const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > 1e10) throw bad('Số liệu bài đăng không hợp lệ');
        st[k] = Math.round(n);
      }
      if (Object.keys(st).length) st.at = now();
      f.stats = JSON.stringify(st);
    }
    if (b.product !== undefined) f.product_id = b.product ? String(b.product) : null;
    if (b.platform !== undefined) { if (!PLATFORMS[b.platform]) throw bad('Nền tảng không hợp lệ'); f.platform = b.platform; }
    const cols = Object.keys(f); if (!cols.length) return pubIdea(d);
    await sql.query(`UPDATE content_ideas SET ${cols.map(c => c + '=?').join(',')}, updated=? WHERE id=?`, [...cols.map(c => f[c]), now(), id]);
    return pubIdea(await one('SELECT * FROM content_ideas WHERE id=?', [id]));
  }
  async function createIdea(b) {
    const title = text(b.title, 200, 'Tiêu đề'); if (!title) throw bad('Thiếu tiêu đề');
    const platform = PLATFORMS[b.platform] ? b.platform : 'tiktok', id = uid('ci_'), t = now();
    await sql.query('INSERT INTO content_ideas(id,workspace_id,platform,title,status,created,updated) VALUES(?,?,?,?,?,?,?)', [id, workspace, platform, title, 'idea', t, t]);
    return updateIdea(id, { ...b, title: undefined, platform: undefined, status: undefined });
  }
  async function deleteIdea(id) {
    const r = await sql.query('DELETE FROM content_ideas WHERE id=? AND workspace_id=? RETURNING id', [id, workspace]);
    if (!r.length) throw err(404, 'Không tìm thấy ý tưởng');
  }
  // Xếp lịch tự động: các ý tưởng đã chọn mà chưa có ngày → rải đều vào các ngày đăng trong tuần tới
  async function autoSchedule({ from, perWeek = 3 } = {}) {
    perWeek = Math.min(7, Math.max(1, Math.round(Number(perWeek) || 3)));
    const start = DAY.test(from || '') ? new Date(from + 'T00:00:00') : new Date(now() + 864e5);
    const pick = { 1: [3], 2: [2, 5], 3: [1, 3, 5], 4: [1, 3, 5, 6], 5: [0, 1, 3, 4, 6], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] }[perWeek];
    const todo = await sql.query("SELECT id FROM content_ideas WHERE workspace_id=? AND status IN ('idea','filmed') AND day IS NULL ORDER BY created", [workspace]);
    const taken = new Set((await sql.query("SELECT day FROM content_ideas WHERE workspace_id=? AND day IS NOT NULL AND status<>'dropped'", [workspace])).map(r => r.day));
    const out = []; const d = new Date(start);
    for (let guard = 0; out.length < todo.length && guard < 400; guard++, d.setDate(d.getDate() + 1)) {
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (pick.includes(d.getDay()) && !taken.has(key)) { out.push(key); taken.add(key); }
    }
    for (let i = 0; i < out.length; i++) await sql.query('UPDATE content_ideas SET day=?, updated=? WHERE id=?', [out[i], now(), todo[i].id]);
    return { scheduled: out.length };
  }

  /* ---------- shop ---------- */
  async function shops() {
    return (await sql.query('SELECT * FROM insight_shops WHERE workspace_id=? ORDER BY followed DESC, score DESC LIMIT 100', [workspace])).map(pubShop);
  }
  async function followShop(platform, handle, followed) {
    const t = now();
    await sql.query(`INSERT INTO insight_shops(workspace_id,platform,handle,followed,updated) VALUES(?,?,?,?,?)
      ON CONFLICT (workspace_id,platform,handle) DO UPDATE SET followed=excluded.followed, updated=excluded.updated`,
      [workspace, PLATFORMS[platform]?.ready ? platform : fail('Nền tảng không hợp lệ'), String(handle).replace(/^@/, '').slice(0, 60), !!followed, t]);
  }

  return { migrate, plan, start, advance, get, list, remove, ideas, updateIdea, createIdea, deleteIdea, autoSchedule, shops, followShop };
}

module.exports = { createInsight, parseHandle, SCHEMA, TABLES, STATUSES };
