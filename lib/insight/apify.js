// Gọi Apify qua REST. Không chờ lượt chạy xong (hàm trên Vercel bị giới hạn thời gian):
// start() gửi lệnh rồi trả mã lượt chạy; status() và items() được gọi ở các bước sau.
const BASE = 'https://api.apify.com/v2';
const DONE = new Set(['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT']);

function createApify({ token = process.env.APIFY_TOKEN, fetchImpl = globalThis.fetch } = {}) {
  async function call(path, { method = 'GET', body } = {}) {
    if (!token) throw Object.assign(new Error('Chưa cấu hình APIFY_TOKEN'), { status: 503 });
    const r = await fetchImpl(BASE + path, {
      method, headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(`Apify ${r.status}: ${d?.error?.message || 'lỗi không rõ'}`), { status: 502 });
    return d;
  }
  return {
    configured: !!token,
    // maxUsd: Apify tự dừng lượt chạy khi chạm mức này, nên chi phí không vượt quá dự tính
    // hookUrl: Apify gọi lại địa chỉ này khi lượt chạy kết thúc (để không phải chờ người dùng mở trang)
    async start(actor, input, maxUsd, hookUrl) {
      const q = new URLSearchParams();
      // Apify không nhận mức trần dưới $0.50. Chi phí thật vẫn theo số bài đã giới hạn trong input, nên thường thấp hơn nhiều.
      if (maxUsd) q.set('maxTotalChargeUsd', String(Math.max(0.5, Math.round(maxUsd * 100) / 100)));
      if (hookUrl) q.set('webhooks', Buffer.from(JSON.stringify([{ eventTypes: ['ACTOR.RUN.SUCCEEDED', 'ACTOR.RUN.FAILED', 'ACTOR.RUN.ABORTED', 'ACTOR.RUN.TIMED_OUT'], requestUrl: hookUrl }])).toString('base64'));
      const { data } = await call(`/acts/${actor}/runs${q.size ? '?' + q : ''}`, { method: 'POST', body: input });
      return { id: data.id, dataset: data.defaultDatasetId, status: data.status };
    },
    async status(runId) {
      const { data } = await call(`/actor-runs/${runId}`);
      return { status: data.status, done: DONE.has(data.status), ok: data.status === 'SUCCEEDED', usd: Number(data.usageTotalUsd) || 0, dataset: data.defaultDatasetId };
    },
    async items(datasetId, max = 2000) {
      const out = [];
      for (let off = 0; out.length < max; off += 500) {
        const page = await call(`/datasets/${datasetId}/items?clean=true&format=json&offset=${off}&limit=500`);
        out.push(...page); if (page.length < 500) break;
      }
      return out.slice(0, max);
    },
  };
}

module.exports = { createApify };
