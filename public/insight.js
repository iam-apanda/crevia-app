/* =========================================================
   CREVIA INSIGHT — tab "Xu hướng"
   Quét bài đăng công khai (TikTok, Instagram) → phát hiện → ý tưởng nội dung → lịch đăng.
   Tách riêng khỏi app.js để sau này dùng được độc lập. Dùng chung các tiện ích của app.js (api, esc, sheet, ic…),
   nên file này chỉ khai báo hàm, không chạy gì lúc nạp.
   ========================================================= */
const TR = {tab:'scan', data:null, ideas:null, shops:null, wk:0, open:null, cur:null, loading:false, form:null, plan:null, kw:null, rtab:'find', sort:'saves'};

const TR_STATUS = {suggested:'Gợi ý', idea:'Đã chọn', filmed:'Đã quay', posted:'Đã đăng', dropped:'Bỏ'};
const TR_STEP = {posts:'Đang lấy bài đăng', comments:'Đang đọc bình luận', analyzing:'Đang phân tích', done:'Xong', failed:'Không thành công'};
const TR_KIND = {trend:'Xu hướng', style:'Mẫu mã', hook:'Cách mở đầu', format:'Định dạng', need:'Nhu cầu', gift:'Quà tặng', gap:'Khoảng trống'};
const TR_STRENGTH = {manh:'Tín hiệu mạnh', vua:'Tín hiệu vừa', yeu:'Tín hiệu yếu'};
const TR_PF = {tiktok:'TikTok', instagram:'Instagram', threads:'Threads', facebook:'Facebook', pinterest:'Pinterest', xiaohongshu:'Xiaohongshu'};
const TR_MODES = [['product','Theo sản phẩm','món trong Crevia'],['text','Mô tả tự do','gõ điều muốn tìm'],['shop','Theo shop','tài khoản cụ thể'],['season','Dịp lễ','Tết, 8/3, 20/10…']];

const trIc = s => I('<path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/>', s);
const isOwner = () => S?.me?.role === 'owner';
const usd = n => '$' + (Math.round((n||0)*100)/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const kfmt = n => n==null ? '–' : n>=1e6 ? (n/1e6).toLocaleString('vi-VN',{maximumFractionDigits:1})+'M' : n>=1e3 ? (n/1e3).toLocaleString('vi-VN',{maximumFractionDigits:1})+'k' : String(Math.round(n));
// Chỉ mở link http(s) lấy từ dữ liệu quét
const safeUrl = u => /^https:\/\/[^\s"'<>]+$/.test(u||'') ? u : '';
const extLink = (u, label) => safeUrl(u) ? `<a class="tr-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${label||'Mở bài'} ↗</a>` : '';
const dayKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const dayVi = k => { const d = new Date(k+'T00:00:00'); return d.toLocaleDateString('vi-VN',{weekday:'short', day:'numeric', month:'numeric'}); };

async function trLoad(force){
  if(TR.loading) return; if(TR.data && !force) return;
  TR.loading = true;
  try{
    const [d, ideas, shops] = await Promise.all([api('GET','/api/insight'), api('GET','/api/insight/ideas'), api('GET','/api/insight/shops')]);
    TR.data = d; TR.ideas = ideas; TR.shops = shops;
  }catch(e){ toast(e.message); }
  finally{ TR.loading = false; if(U.view==='trend') render(); }
}
async function trReloadIdeas(){ TR.ideas = await api('GET','/api/insight/ideas'); }

function vTrend(){
  if(!TR.data){ trLoad(); return `${topbar('Xu hướng')}<div class="empty">Đang tải…</div>`; }
  const d = TR.data;
  const tabs = [['scan','Tổng quan'],['ideas','Ý tưởng'],['cal','Lịch đăng'],['shops','Shop']];
  return `${topbar('Xu hướng', `<span class="tr-budget" title="Chi phí quét tháng này">${usd(d.budget.used)} / ${usd(d.budget.limit)}</span>`)}
  <div class="tabs">${tabs.map(([k,l])=>`<button class="tab ${TR.tab===k?'on':''}" onclick="TR.tab='${k}';render()">${l}</button>`).join('')}</div>
  ${TR.tab==='scan'?trScanTab():TR.tab==='ideas'?trIdeasTab():TR.tab==='cal'?trCalTab():trShopsTab()}`;
}

/* ---------- tab Tổng quan: dịp sắp tới → tuần này đăng gì → lượt quét ---------- */
function trScanTab(){
  const d = TR.data, cfg = d.configured;
  const warn = !cfg.apify || !cfg.ai ? `<div class="note" style="margin:12px 16px">Chưa cấu hình ${[!cfg.apify&&'<code>APIFY_TOKEN</code>', !cfg.ai&&'<code>ANTHROPIC_API_KEY</code>'].filter(Boolean).join(' và ')} trong biến môi trường của Vercel, nên chưa quét được. Xem hướng dẫn trong README.</div>` : '';
  const s1 = d.seasons[0], soon = s1 && s1.days<=45;
  const ideas = TR.ideas||[], cnt = k => ideas.filter(x=>x.status===k).length;
  const now = new Date(), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay()+6)%7));
  const days = [...Array(7)].map((_,i)=>{ const x = new Date(mon); x.setDate(mon.getDate()+i); return x; });
  const used = new Set(ideas.filter(x=>x.day && x.status!=='dropped').map(x=>x.day)), today = dayKey(now);
  return `<div class="tr-ov"><div>${s1?`<div class="box tr-season ${soon?'soon':''}"><small>DỊP SẮP TỚI</small><h4>${s1.emoji} ${esc(s1.name)} còn ${s1.days} ngày</h4>
    <div>${soon?'Khách mua quà thường xem nội dung từ 3–4 tuần trước. Nên quét ngay để kịp quay.':'Nên bắt đầu đăng khoảng 3–4 tuần trước ngày chính.'}</div>
    ${isOwner()?`<button class="${soon?'primary':'ghost'}" onclick="trOpenScan({mode:'season',season:'${s1.id}'})">${ic.search(18)} Quét cho dịp ${esc(s1.name)}</button>`:''}</div>`:''}
  <div class="section-h"><h3>Tuần này đăng gì</h3><small style="color:var(--muted)">${days[0].toLocaleDateString('vi-VN',{day:'numeric',month:'numeric'})} – ${days[6].toLocaleDateString('vi-VN',{day:'numeric',month:'numeric'})}</small></div>
  <button class="tr-week" onclick="TR.tab='cal';TR.wk=0;render()" aria-label="Mở lịch đăng">${days.map(x=>{ const k=dayKey(x);
    return `<span class="${k===today?'today':''}"><small>${['CN','T2','T3','T4','T5','T6','T7'][x.getDay()]}</small><b>${x.getDate()}</b><i class="${used.has(k)?'on':''}"></i></span>`; }).join('')}</button>
  <div class="tr-counts">${[['idea','Đã chọn'],['filmed','Đã quay'],['posted','Đã đăng']].map(([k,l])=>`<button onclick="TR.tab='ideas';render()"><b>${cnt(k)}</b><small>${l}</small></button>`).join('')}</div>
  </div><div>${warn}
  <div class="section-h"><h3>Lượt quét</h3>${isOwner()?`<a class="sl-edit" onclick="trOpenScan()">+ Quét mới</a>`:''}</div>
  ${isOwner()?'':'<div class="note" style="margin:0 16px 8px">Chỉ chủ xưởng chạy được lượt quét (vì tốn phí). Bạn vẫn xem được kết quả và ý tưởng.</div>'}
  ${d.searches.length?d.searches.map(x=>{ const run=!['done','failed'].includes(x.status);
    return `<button class="tr-row" onclick="trOpen('${x.id}')">
    <div style="flex:1;min-width:0"><b>${esc(x.title)}</b><small>${x.platforms.map(p=>TR_PF[p]).join(' + ')} · ${ago(x.created)} · ${usd(x.usd||x.est_usd)}${run?' · có thể đóng app, lúc mở lại sẽ chạy tiếp':''}</small></div>
    <span class="tr-st st-${x.status}">${TR_STEP[x.status]}</span></button>`; }).join('')
  :`<div class="empty">Chưa có lượt quét nào.<br>${isOwner()?`<button class="primary" style="margin-top:12px" onclick="trOpenScan()">${ic.search(18)} Quét xu hướng đầu tiên</button>`:'Chủ xưởng sẽ chạy lượt quét đầu tiên.'}</div>`}</div></div>`;
}

/* ---------- bảng tạo lượt quét: chọn → xem từ khóa + chi phí → chạy ---------- */
function trOpenScan(pre={}){
  if(!TR.data) return;
  TR.form = {mode:'product', productIds:[], text:'', handles:'', season:TR.data.seasons[0]?.id, platforms:['tiktok','instagram'], size:'quick', ...pre};
  TR.plan = null; U.view='trend'; sheet(trScanSheet);
}
function trScanSheet(){
  const f = TR.form, d = TR.data, p = TR.plan;
  if(p) return trPlanView(p);
  const prodPick = (label) => S.products.length ? `<div class="f"><label>${label}</label><div class="tr-pick">${S.products.filter(making).map(x=>`<button type="button" class="${f.productIds.includes(x.id)?'on':''}" onclick="trToggle('productIds','${x.id}')">${x.emoji} ${esc(x.name)}</button>`).join('')}</div>
      ${f.mode==='product'&&f.productIds.some(id=>{const x=prod(id);return x&&!x.keywords&&!x.category})?'<div class="note">Sản phẩm này chưa có hồ sơ (dòng hàng, phong cách, từ khóa). Thêm trong mục sửa thành phẩm để kết quả sát hơn.</div>':''}</div>`
    : `<div class="note">Chưa có thành phẩm nào. Tạo thành phẩm trước, hoặc chọn "Mô tả".</div>`;
  return `<h2>Quét xu hướng</h2><div class="lead">Bước 1: chọn điều muốn tìm hiểu. Bước 2 sẽ cho xem từ khóa và chi phí trước khi chạy.</div>
  <div class="f"><label>Tìm theo</label><div class="tr-modes">${TR_MODES.map(([k,l,h])=>`<button type="button" class="${f.mode===k?'on':''}" onclick="TR.form.mode='${k}';sheet(trScanSheet)"><b>${l}</b><small>${h}</small></button>`).join('')}</div></div>
  ${f.mode==='product'?prodPick('Sản phẩm muốn đẩy'):''}
  ${f.mode==='text'?`<div class="f"><label>Bạn muốn tìm hiểu gì?</label><textarea class="in" rows="3" maxlength="500" oninput="TR.form.text=this.value" placeholder="VD: khuyên tai đất sét hoa nhí cho học sinh, quà tặng bạn thân dưới 100k">${esc(f.text)}</textarea></div>`:''}
  ${f.mode==='shop'?`<div class="f"><label>Tài khoản (mỗi dòng một tài khoản)</label><textarea class="in" rows="4" maxlength="1000" oninput="TR.form.handles=this.value" placeholder="@tenshop&#10;https://www.tiktok.com/@tenshop&#10;ig: tenshop">${esc(f.handles)}</textarea>
    <div style="font-size:12px;color:var(--muted);margin-top:4px">Ghi "@tên" thì tìm trên mọi nền tảng đã chọn. Dán link để chỉ tìm trên nền tảng đó.</div></div>`:''}
  ${f.mode==='season'?`<div class="f"><label>Dịp</label><div class="tr-pick">${d.seasons.map(s=>`<button type="button" class="${f.season===s.id?'on':''}" onclick="TR.form.season='${s.id}';sheet(trScanSheet)">${s.emoji} ${esc(s.name)} · ${s.days} ngày</button>`).join('')}</div></div>${prodPick('Sản phẩm muốn đưa vào (không bắt buộc)')}`:''}
  <div class="f"><label>Nền tảng</label><div class="tr-pick">${d.platforms.filter(x=>x.ready).map(x=>`<button type="button" class="${f.platforms.includes(x.id)?'on':''}" onclick="trToggle('platforms','${x.id}')">${esc(x.name)}</button>`).join('')}</div>
    <div class="sl-hint">${d.platforms.filter(x=>!x.ready).map(x=>x.name).join(', ')}: sắp có.</div></div>
  <div class="f"><label>Độ sâu</label><div class="tr-pick">${d.sizes.map(x=>`<button type="button" class="${f.size===x.id?'on':''}" onclick="TR.form.size='${x.id}';sheet(trScanSheet)">${x.label} · ${x.per} bài/từ</button>`).join('')}</div></div>
  <button class="primary" onclick="trPlan(this)">${ic.search(18)} Xem từ khóa & chi phí</button>`;
}
function trToggle(k,v){ const a=TR.form[k]; const i=a.indexOf(v); i<0?a.push(v):a.splice(i,1); sheet(trScanSheet); }
async function trPlan(btn){
  btn.disabled = true; btn.textContent = 'Đang gợi ý từ khóa…';
  try{ TR.plan = await api('POST','/api/insight/plan', TR.form); TR.kw = TR.plan.mode==='shop'?null:{hashtags:[...TR.plan.terms.hashtags], queries:[...TR.plan.terms.queries]}; sheet(trScanSheet); }
  catch(e){ toast(e.message); btn.disabled=false; btn.textContent='Xem từ khóa & chi phí'; }
}
function trPlanView(p){
  const shop = p.mode==='shop', over = p.budget.used + p.estimate.usd > p.budget.limit + 1e-9;
  return `<h2>Kiểm tra trước khi quét</h2><div class="lead">${esc(p.title)}</div>
  ${shop?`<div class="f"><label>Tài khoản sẽ quét</label><div class="chip-line">${p.terms.handles.map(h=>`<span class="pill">${TR_PF[h.platform]} · @${esc(h.handle)}</span>`).join('')}</div></div>`
  :`<div class="sl-hint" style="margin-top:0">Claude gợi ý từ khóa dựa trên ${trBasis()}. Bỏ bớt từ không hợp, thêm từ bạn biết khách hay dùng.</div>
  ${p.note?`<div class="note">${esc(p.note)}</div>`:''}
  <div class="f"><label>Từ khóa & hashtag (${TR.kw.hashtags.length+TR.kw.queries.length})</label>
    <div class="tr-kws">${TR.kw.hashtags.map((h,i)=>`<button type="button" onclick="trKwDel('hashtags',${i})" aria-label="Bỏ #${esc(h)}">#${esc(h)} ×</button>`).join('')}${TR.kw.queries.map((q,i)=>`<button type="button" class="q" onclick="trKwDel('queries',${i})" aria-label="Bỏ ${esc(q)}">${esc(q)} ×</button>`).join('')}</div>
    <div class="tr-kwadd"><input class="in" id="trKwNew" maxlength="80" placeholder="#hashtag hoặc cụm từ" onkeydown="if(event.key==='Enter'){event.preventDefault();trKwAdd()}"><button type="button" class="ghost" onclick="trKwAdd()">Thêm</button></div>
    <div class="sl-hint">Có dấu # là hashtag (TikTok và Instagram). Không có # là cụm từ tìm kiếm (chỉ TikTok). Sửa từ khóa thì chi phí thực tế có thể khác ước tính một chút.</div></div>`}
  <table class="pv"><tr><th style="text-align:left">Nền tảng</th><th>Bài</th><th>Bình luận</th><th>Ước tính</th></tr>
  ${p.estimate.rows.map(r=>`<tr><td>${TR_PF[r.platform]}</td><td style="text-align:center">${r.posts}</td><td style="text-align:center">${r.comments}</td><td style="text-align:right">${usd(r.usd)}</td></tr>`).join('')}
  <tr><td colspan="3"><b>Tổng</b></td><td style="text-align:right"><b>${usd(p.estimate.usd)}</b></td></tr></table>
  <div class="note">Còn ${usd(Math.max(0,p.budget.limit-p.budget.used))} trong ngân sách tháng (đã dùng ${usd(p.budget.used)} / ${usd(p.budget.limit)}). Apify tự dừng nếu chạm mức trần của từng lượt, nên không tốn hơn dự tính nhiều. Phần phân tích bằng Claude tính phí riêng.</div>
  ${over?'<div class="note"><b>Vượt ngân sách tháng.</b> Chọn quy mô nhỏ hơn, bớt nền tảng hoặc bớt từ khóa.</div>':''}
  <button class="primary" onclick="trStart(this)" ${over?'disabled':''}>${ic.arrow(18)} Bắt đầu quét (~${usd(p.estimate.usd)})</button>
  <button class="ghost" onclick="TR.plan=null;sheet(trScanSheet)">Quay lại</button>`;
}
function trBasis(){ const f=TR.form, names=f.productIds.map(id=>prod(id)?.name).filter(Boolean).join(', '), se=TR.data.seasons.find(x=>x.id===f.season);
  return f.mode==='product'?`hồ sơ món ${esc(names||'đã chọn')}`:f.mode==='season'?`dịp ${esc(se?.name||'')}${names?` và món ${esc(names)}`:''}`:'mô tả của bạn'; }
function trKwDel(k,i){ TR.kw[k].splice(i,1); sheet(trScanSheet); }
function trKwAdd(){ const el=$('#trKwNew'), v=(el?.value||'').trim(); if(!v) return;
  if(v.startsWith('#')){ const h=v.replace(/^#+/,'').replace(/\s+/g,''); if(h&&!TR.kw.hashtags.includes(h)) TR.kw.hashtags.push(h); }
  else if(!TR.kw.queries.includes(v)) TR.kw.queries.push(v);
  sheet(trScanSheet); setTimeout(()=>$('#trKwNew')?.focus(),0); }
async function trStart(btn){
  btn.disabled = true;
  const p = TR.plan, body = {...TR.form};
  if(p.mode!=='shop'){ if(!TR.kw.hashtags.length&&!TR.kw.queries.length){ toast('Cần ít nhất một từ khóa'); btn.disabled=false; return; } body.terms = {hashtags:TR.kw.hashtags, queries:TR.kw.queries}; }
  try{
    const {id} = await api('POST','/api/insight/searches', body);
    TR.plan = null; TR.kw = null; U.sheet = null; await trLoad(true); trOpen(id);
  }catch(e){ toast(e.message); btn.disabled=false; }
}

/* ---------- trang kết quả một lượt quét ---------- */
async function trOpen(id){
  TR.open = id; TR.cur = null; TR.rtab = 'find'; U.anim = true; U.page = trPage; render();
  try{ TR.cur = await api('GET',`/api/insight/searches/${id}`); }catch(e){ toast(e.message); }
  if(TR.open===id){ render(); trPoll(id); }
}
// Trong lúc trang đang mở: cứ ~8 giây nhắc máy chủ làm bước tiếp theo (nếu chưa có webhook)
function trPoll(id){
  if(TR.open!==id || !TR.cur || ['done','failed'].includes(TR.cur.status)) return;
  setTimeout(async()=>{
    if(TR.open!==id) return;
    try{ TR.cur = await api('POST',`/api/insight/searches/${id}/advance`); if(TR.open===id && U.page===trPage) render();
      if(['done','failed'].includes(TR.cur.status)) trLoad(true); }
    catch(e){ /* mạng chập chờn: thử lại lần sau */ }
    trPoll(id);
  }, 8000);
}
function trClose(){ TR.open=null; TR.cur=null; U.page=null; render(); }
function trPage(){
  const s = TR.cur;
  const top = `<div class="tr-top"><button class="round-btn" onclick="trClose()" aria-label="Quay lại">${ic.back(20)}</button><div style="flex:1;min-width:0"><b>${esc(s?.title||'Đang tải…')}</b>${s?`<small>${s.platforms.map(p=>TR_PF[p]).join(' · ')} · ${new Date(s.created).toLocaleDateString('vi-VN')}</small>`:''}</div>
    ${s&&isOwner()?`<button class="round-btn" onclick="trDelete('${s.id}')" aria-label="Xóa lượt quét">${ic.x(18)}</button>`:''}</div>`;
  if(!s) return `<div class="page">${top}<div class="empty">Đang tải…</div></div>`;
  if(s.status!=='done'){
    const steps = ['posts','comments','analyzing'], at = steps.indexOf(s.status);
    return `<div class="page">${top}<div class="box">
      ${s.status==='failed'?`<h4>${ic.alert(18)} Không thành công</h4><div style="font-size:13.5px;color:var(--sub)">${esc(s.error||'Có lỗi xảy ra.')}</div>`
      :`<h4>Đang quét… <small>${s.posts||0} bài</small></h4>
      ${steps.map((k,i)=>`<div class="tr-step ${i<at?'ok':i===at?'now':''}"><span></span>${TR_STEP[k]}</div>`).join('')}
      <div style="font-size:12.5px;color:var(--muted);margin-top:8px">Thường mất 2–6 phút. Có thể đóng trang này, lúc mở lại sẽ chạy tiếp.</div>
      ${s.error?`<div class="note">Đang thử lại: ${esc(s.error)}</div>`:''}`}
      <div style="font-size:12.5px;color:var(--muted);margin-top:8px">Từ khóa: ${esc((s.terms.hashtags||[]).map(h=>'#'+h).concat(s.terms.queries||[], (s.terms.handles||[]).map(h=>'@'+h.handle)).join(', '))}</div>
    </div></div>`;
  }
  const tabs=[['find','Phát hiện'],['ideas',`Ý tưởng · ${s.ideas.length}`],['posts','Bài mẫu'],['shops','Shop']];
  return `<div class="page wide">${top}
  <div class="box"><h4>Tóm tắt <small>${s.posts} bài · view trung vị ${kfmt(s.median_views)} · ${usd(s.usd)}</small></h4><div style="font-size:14px">${esc(s.summary)}</div></div>
  <div class="tabs">${tabs.map(([k,l])=>`<button class="tab ${TR.rtab===k?'on':''}" onclick="TR.rtab='${k}';render()">${l}</button>`).join('')}</div>
  ${TR.rtab==='find'?(`<div class="tr-cards">${s.findings.map(f=>`<div class="box tr-find"><h4><span class="pill">${TR_KIND[f.kind]||f.kind}</span> ${esc(f.title)}</h4>
    <div style="font-size:13.5px;color:var(--sub)">${esc(f.detail)}</div>
    <div class="tr-meta"><span class="tr-str s-${f.strength}">${TR_STRENGTH[f.strength]||''}</span>${f.evidence.map((u,i)=>extLink(u,'Ví dụ '+(i+1))).join('')}</div></div>`).join('')}</div>`||'<div class="empty">Không có phát hiện nào.</div>')
  :TR.rtab==='ideas'?`<div class="sl-hint" style="padding:8px 16px 0">Gợi ý hướng làm. Bạn chọn ý tưởng hợp với shop rồi tự viết kịch bản chi tiết.</div><div class="tr-cards">${s.ideas.map(trIdeaCard).join('')}</div>`
  :TR.rtab==='posts'?trPostsTab(s)
  :(s.shops.length?`<div class="sl-hint" style="padding:8px 16px">Chấm theo độ liên quan, bài nổi bật so với chính shop, lượt lưu và chia sẻ.</div>${s.shops.slice(0,10).map(trShopRow).join('')}`:'<div class="empty">Không có shop nào đủ dữ liệu.</div>')}
  <div style="height:110px"></div></div>`;
}
// Bài mẫu: xếp theo lượt lưu, chia sẻ, hoặc mức nổi bật so với chính shop đăng bài
function trPostsTab(s){
  const key={saves:p=>p.saves??-1, shares:p=>p.shares??-1, x:p=>p.x??-1}[TR.sort];
  const list=[...s.top].sort((a,b)=>key(b)-key(a));
  const stat=(v,l)=>`<span><b>${kfmt(v)}</b>${l}</span>`;
  return `<div class="chips">${[['saves','Nhiều lưu'],['shares','Nhiều chia sẻ'],['x','Nổi bật so với shop']].map(([k,l])=>`<button class="chip ${TR.sort===k?'on':''}" onclick="TR.sort='${k}';render()">${l}</button>`).join('')}</div>
  <div class="tr-posts">${list.map(p=>`<div class="tr-post"><div class="tr-ph"><span class="pill">${TR_PF[p.platform]||''}</span><b>@${esc(p.author)}</b>${p.posted?`<small>${ago(p.posted)}</small>`:''}</div>
    <div class="tr-cap">${esc(p.text)||'<i>Không có chú thích</i>'}</div>
    <div class="tr-stats">${stat(p.views,'xem')}${stat(p.likes,'thích')}${stat(p.saves,'lưu')}${stat(p.shares,'chia sẻ')}</div>
    <div class="tr-meta">${p.x!=null&&p.x>=1.5?`<span class="tr-x">Gấp ${String(p.x).replace('.',',')} lần mức xem thường của shop</span>`:''}${extLink(p.url,'Mở bài gốc')}</div></div>`).join('')}</div>${list.length?'':'<div class="empty">Không có bài nào.</div>'}
  <div class="sl-hint" style="padding:8px 16px">Chỉ lưu nội dung công khai và số liệu của bài. Không lưu tên người bình luận.</div>`;
}
function trIdeaCard(d){
  const x = d.product && prod(d.product);
  return `<div class="box tr-idea"><h4>${esc(d.title)} <small>${TR_PF[d.platform]||''}</small></h4>
    <div class="tr-meta"><span class="pill">${esc(d.format)}</span>${x?`<span class="pill">${x.emoji} ${esc(x.name)}</span>`:''}${d.day?`<span class="pill">📅 ${dayVi(d.day)}</span>`:''}</div>
    <div style="font-size:13.5px;margin-top:8px"><b>Vì sao:</b> ${esc(d.why)}</div>
    <div style="font-size:13.5px;margin-top:4px"><b>Hướng mở đầu:</b> ${esc(d.hook)}</div>
    <div style="display:flex;gap:8px;margin-top:10px">
      ${d.status==='suggested'?`<button class="ghost" style="margin:0" onclick="trSetIdea('${d.id}',{status:'idea'},'Đã thêm vào ý tưởng')">${ic.plus(16)} Chọn ý tưởng</button>`:`<span class="tr-st st-${d.status}" style="align-self:center">${TR_STATUS[d.status]}</span>`}
      <button class="ghost" style="margin:0" onclick="trOpenIdea('${d.id}')">Chi tiết</button></div></div>`;
}
function trShopRow(x){
  if(!/^[\w.]+$/.test(x.handle||'')) return ''; // tên tài khoản TikTok/Instagram chỉ gồm chữ, số, "_" và "."
  const m = x.metrics||{}, url = x.platform==='tiktok'?`https://www.tiktok.com/@${x.handle}`:`https://www.instagram.com/${x.handle}/`;
  return `<div class="tr-row"><span class="tr-tier t-${x.tier}">${x.tier}</span><div style="flex:1;min-width:0"><b>@${esc(x.handle)} · ${TR_PF[x.platform]}</b>
    <small>${x.followers!=null?kfmt(x.followers)+' follower · ':''}${m.posts?m.posts+' bài · ':''}điểm ${x.score}${x.relevance!=null?` · liên quan ${x.relevance}/10`:''}</small>${x.note?`<small>${esc(x.note)}</small>`:''}</div>
    <div style="display:flex;flex-direction:column;gap:4px;align-items:flex-end">${extLink(url,'Trang')}<button class="tr-follow ${x.followed?'on':''}" onclick="trFollow('${x.platform}','${x.handle}',${!x.followed})">${x.followed?'Đang theo dõi':'Theo dõi'}</button></div></div>`;
}
async function trDelete(id){
  if(!confirm('Xóa lượt quét này? Ý tưởng bạn đã chọn vẫn được giữ.')) return;
  try{ await api('DELETE',`/api/insight/searches/${id}`); trClose(); await trLoad(true); toast('Đã xóa lượt quét'); }catch(e){ toast(e.message); }
}
async function trFollow(platform, handle, followed){
  try{ await api('PUT',`/api/insight/shops/${platform}/${encodeURIComponent(handle)}`, {followed});
    TR.shops = await api('GET','/api/insight/shops');
    if(TR.cur?.shops) TR.cur.shops.forEach(x=>{ if(x.platform===platform && x.handle===handle) x.followed=followed; });
    render(); toast(followed?'Đã theo dõi shop':'Đã bỏ theo dõi'); }catch(e){ toast(e.message); }
}

/* ---------- ý tưởng ---------- */
const trFindIdea = id => TR.ideas?.find(x=>x.id===id) || TR.cur?.ideas?.find(x=>x.id===id);
async function trSetIdea(id, b, msg){
  try{ const d = await api('PUT',`/api/insight/ideas/${id}`, b); if(b.status) await refresh().catch(()=>{});
    if(TR.cur?.ideas) TR.cur.ideas = TR.cur.ideas.map(x=>x.id===id?d:x);
    await trReloadIdeas(); if(U.sheet) sheet(()=>trIdeaSheet(id)); else render(); if(msg) toast(msg); }catch(e){ toast(e.message); }
}
function trOpenIdea(id){ sheet(()=>trIdeaSheet(id)); }
function trIdeaSheet(id){
  const d = trFindIdea(id); if(!d) return '<div class="empty">Không tìm thấy ý tưởng.</div>';
  const flow = ['idea','filmed','posted'], done = new Set(d.shots||[]), nDone = d.beats.filter((_,i)=>done.has(i)).length;
  return `<h2>${esc(d.title)}</h2><div class="lead">${TR_PF[d.platform]||''}${d.format?' · '+esc(d.format):''}</div>
  <div class="f"><label>Trạng thái</label><div class="seg">${(d.status==='suggested'?['suggested',...flow]:flow).map(k=>`<button type="button" class="${d.status===k?'on':''}" onclick="trSetIdea('${d.id}',{status:'${k}'})">${TR_STATUS[k]}</button>`).join('')}</div></div>
  ${d.why?`<div class="f"><label>Vì sao nên làm</label><div style="font-size:14px">${esc(d.why)}</div></div>`:''}
  <div class="f"><label>Mở đầu 3 giây (hook)</label><textarea class="in" rows="2" maxlength="500" onchange="trSetIdea('${d.id}',{hook:this.value})">${esc(d.hook)}</textarea></div>
  <div class="f"><label style="display:flex;justify-content:space-between">Cảnh cần quay <span style="font-weight:500;color:var(--muted)">${d.beats.length?`${nDone}/${d.beats.length} đã quay`:''}</span></label>
    <div class="tr-shots">${d.beats.map((b,i)=>`<button type="button" class="${done.has(i)?'on':''}" onclick="trShot('${d.id}',${i})"><span>${done.has(i)?'✓':i+1}</span>${esc(b)}</button>`).join('')}</div>
    <div class="tr-kwadd"><input class="in" id="trBeatNew" maxlength="300" placeholder="Thêm cảnh, VD: cận tay thắt nơ" onkeydown="if(event.key==='Enter'){event.preventDefault();trAddBeat('${d.id}')}"><button type="button" class="ghost" onclick="trAddBeat('${d.id}')">Thêm</button></div></div>
  <div class="f"><label style="display:flex;justify-content:space-between">Kịch bản của bạn <span id="trWc" style="font-weight:500;color:var(--muted)">${trWords(d.note)}</span></label>
    <textarea class="in" rows="6" maxlength="2000" placeholder="Viết lời thoại, chữ trên màn hình, nhạc… Tự lưu khi bạn bấm ra ngoài." oninput="$('#trWc').textContent=trWords(this.value)" onchange="trSetIdea('${d.id}',{note:this.value},'Đã lưu kịch bản')">${esc(d.note)}</textarea></div>
  <div class="f"><label>Hướng caption</label><textarea class="in" rows="2" maxlength="2000" onchange="trSetIdea('${d.id}',{caption:this.value})">${esc(d.caption)}</textarea></div>
  ${d.hashtags.length?`<div class="chip-line">${d.hashtags.map(h=>`<span class="pill">#${esc(h)}</span>`).join('')}</div>`:''}
  ${d.evidence.length?`<div class="f" style="margin-top:12px"><label>Bài tham khảo</label><div class="tr-meta">${d.evidence.map((u,i)=>extLink(u,'Ví dụ '+(i+1))).join('')}</div></div>`:''}
  <div class="f2" style="margin-top:12px"><div class="f"><label>Ngày đăng</label><input class="in" type="date" value="${d.day||''}" onchange="trSetIdea('${d.id}',{day:this.value||null},'Đã lưu ngày đăng')"></div>
    <div class="f"><label>Sản phẩm</label><select class="in" onchange="trSetIdea('${d.id}',{product:this.value||null})"><option value="">—</option>${S.products.map(p=>`<option value="${p.id}" ${p.id===d.product?'selected':''}>${p.emoji} ${esc(p.name)}</option>`).join('')}</select></div></div>
  ${d.status==='posted'?trPostedBlock(d):''}
  <button type="button" class="del" onclick="trDropIdea('${d.id}')">${d.status==='suggested'?'Bỏ qua ý tưởng này':'Xóa ý tưởng'}</button>`;
}
const trWords = t => { const n=(t||'').trim()?(t.trim().split(/\s+/).length):0; return n?`${n} chữ · tự lưu`:'Chưa viết'; };
function trShot(id,i){ const d=trFindIdea(id), s=new Set(d.shots||[]); s.has(i)?s.delete(i):s.add(i); trSetIdea(id,{shots:[...s]}); }
function trAddBeat(id){ const v=($('#trBeatNew')?.value||'').trim(); if(!v) return; const d=trFindIdea(id);
  if(d.beats.length>=12) return toast('Tối đa 12 cảnh'); trSetIdea(id,{beats:[...d.beats,v]}); }
// Số liệu bài đã đăng: nhập tay, so với trung bình 5 bài đã đăng gần nhất có số liệu
function trAvg5(id){
  const xs=(TR.ideas||[]).filter(x=>x.id!==id&&x.status==='posted'&&x.stats?.views!=null).sort((a,b)=>(b.day||'').localeCompare(a.day||'')||b.created-a.created).slice(0,5);
  return xs.length?{n:xs.length, avg:Math.round(xs.reduce((t,x)=>t+x.stats.views,0)/xs.length)}:null;
}
function trPostedBlock(d){
  const st=d.stats||{}, a=trAvg5(d.id), v=st.views;
  const cmp = v==null ? (a?`Nhập lượt xem để so với ${a.n} bài gần nhất của shop.`:'Nhập số liệu để các bài sau có mốc so sánh.')
    : !a ? 'Đây là bài đầu tiên có số liệu. Các bài sau sẽ được so với bài này.'
    : !a.avg ? `${a.n} bài trước chưa có lượt xem để so.`
    : `${v>=a.avg?'Cao':'Thấp'} hơn ${Math.abs(Math.round((v/a.avg-1)*100))}% so với trung bình ${a.n} bài gần nhất (${num(a.avg)} lượt xem).`;
  const orders=(S.orders||[]).filter(o=>o.idea===d.id&&o.status!=='huy'), total=orders.reduce((t,o)=>t+o.total,0);
  const ch={tiktok:'TikTok',instagram:'Instagram',facebook:'Facebook',threads:'Threads'}[d.platform];
  return `<div class="sl-h">Số liệu bài đã đăng</div>
  <div class="f"><label>Link bài</label><input class="in" type="url" maxlength="500" value="${esc(d.posted_url)}" placeholder="https://…" onchange="trSetIdea('${d.id}',{posted_url:this.value},'Đã lưu link')"></div>
  <form class="tr-metrics" onchange="trSaveStats('${d.id}',this)" onsubmit="event.preventDefault()">${[['views','Lượt xem'],['likes','Thích'],['saves','Lưu'],['comments','Bình luận']].map(([k,l])=>`<label>${l}<input class="in" name="${k}" type="number" min="0" inputmode="numeric" value="${st[k]??''}"></label>`).join('')}</form>
  <div class="tr-cmp ${v!=null&&a?.avg?(v>=a.avg?'up':'down'):''}">${cmp}</div>
  <div class="sl-hint">Nhập tay sau 1–3 ngày đăng.</div>
  <div class="tr-orders"><small>ĐƠN GẮN VỚI BÀI NÀY</small>
    <b>${orders.length} đơn${orders.length?` · ${money(total)}`:''}</b>
    ${orders.length?`<div>${orders.slice(0,6).map(o=>`<a onclick="U.sheet=null;openOrder('${o.id}')">#${o.num} ${esc(o.customer||'Khách')}</a>`).join(' · ')}</div>`:''}
    <div class="sl-hint">Đơn được gắn khi bạn chọn bài này ở mục "Khách xem bài đăng nào?" lúc tạo đơn.</div>
    <button type="button" class="ghost" onclick="trOrderFromPost('${d.id}','${ch||''}')">Tạo đơn từ bài này →</button></div>`;
}
async function trSaveStats(id,form){ const b=Object.fromEntries(new FormData(form)); await trSetIdea(id,{stats:b},'Đã lưu số liệu'); }
// Đơn hàng cần danh sách bài đã đăng mới nhất (S.posts) để hiện đúng bài được chọn
async function trOrderFromPost(id,ch){ try{ await refresh(); }catch(e){} U.sheet=null; openOrderForm({idea:id, ...(ch?{channel:ch}:{})}); }
async function trDropIdea(id){
  const d = trFindIdea(id);
  if(d?.status==='suggested'){ await trSetIdea(id,{status:'dropped'}); U.sheet=null; render(); return; }
  if(!confirm('Xóa ý tưởng này?')) return;
  try{ await api('DELETE',`/api/insight/ideas/${id}`); if(TR.cur?.ideas) TR.cur.ideas=TR.cur.ideas.filter(x=>x.id!==id); await trReloadIdeas(); U.sheet=null; render(); toast('Đã xóa'); }catch(e){ toast(e.message); }
}
function trNewIdea(){
  sheet(()=>`<h2>Ý tưởng của bạn</h2><div class="lead">Ghi nhanh một ý tưởng để đưa vào lịch đăng.</div>
  <form onsubmit="trSaveNewIdea(event)">
    <div class="f"><label>Tiêu đề</label><input class="in" name="title" required maxlength="200" placeholder="VD: Quay gói đơn quà Tết"></div>
    <div class="f2"><div class="f"><label>Nền tảng</label><select class="in" name="platform">${['tiktok','instagram','threads','facebook'].map(k=>`<option value="${k}">${TR_PF[k]}</option>`).join('')}</select></div>
    <div class="f"><label>Ngày đăng</label><input class="in" type="date" name="day"></div></div>
    <div class="f"><label>Sản phẩm</label><select class="in" name="product"><option value="">—</option>${S.products.map(p=>`<option value="${p.id}">${p.emoji} ${esc(p.name)}</option>`).join('')}</select></div>
    <div class="f"><label>Ghi chú</label><textarea class="in" name="note" rows="3" maxlength="2000"></textarea></div>
    <button class="primary">${ic.check(18)} Lưu ý tưởng</button></form>`);
}
async function trSaveNewIdea(e){
  e.preventDefault(); const form = e.target, b = Object.fromEntries(new FormData(form));
  if(!b.day) b.day = null; if(!b.product) b.product = null;
  await submitting(form, async()=>{ try{ await api('POST','/api/insight/ideas', b); await trReloadIdeas(); U.sheet=null; render(); toast('Đã lưu ý tưởng'); }catch(err){ toast(err.message); } });
}
function trIdeasTab(){
  const list = TR.ideas||[], groups = ['idea','filmed','posted'];
  const row = d => { const x = d.product && prod(d.product);
    return `<button class="tr-row" onclick="trOpenIdea('${d.id}')"><div style="flex:1;min-width:0"><b>${esc(d.title)}</b><small>${TR_PF[d.platform]||''}${x?` · ${x.emoji} ${esc(x.name)}`:''}${d.day?` · 📅 ${dayVi(d.day)}`:' · chưa có ngày'}${d.beats.length&&d.status!=='posted'?` · quay ${d.beats.filter((_,i)=>(d.shots||[]).includes(i)).length}/${d.beats.length}`:''}${d.stats?.views!=null?` · ${kfmt(d.stats.views)} xem`:''}</small></div>${ic.arrow(16)}</button>`; };
  return `<div class="quick" style="grid-template-columns:1fr 1fr"><button class="q-main" onclick="trNewIdea()">+ Ý tưởng riêng</button><button onclick="TR.tab='cal';render()">Xem lịch đăng</button></div>
  ${list.length?groups.map(g=>{ const xs = list.filter(d=>d.status===g); return `<div class="section-h"><h3>${TR_STATUS[g]} · ${xs.length}</h3></div>${xs.map(row).join('')||'<div style="padding:0 16px;color:var(--muted);font-size:13px">Chưa có.</div>'}`; }).join('')
  :`<div class="empty">Chưa có ý tưởng nào.<br>Chạy một lượt quét rồi chọn ý tưởng phù hợp, hoặc tự thêm ý tưởng.</div>`}`;
}

/* ---------- lịch đăng theo tuần ---------- */
function trCalTab(){
  const now = new Date(), mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay()+6)%7) + TR.wk*7);
  const days = [...Array(7)].map((_,i)=>{ const d = new Date(mon); d.setDate(mon.getDate()+i); return d; });
  const list = (TR.ideas||[]).filter(d=>d.day && d.status!=='dropped'), today = dayKey(now);
  const unplanned = (TR.ideas||[]).filter(d=>!d.day && ['idea','filmed'].includes(d.status)).length;
  const season = TR.data.seasons.filter(s=>s.days>=0 && s.days<=60);
  return `<div class="tr-wk"><button class="round-btn" onclick="TR.wk--;render()" aria-label="Tuần trước">${ic.back(18)}</button>
    <b>${days[0].toLocaleDateString('vi-VN',{day:'numeric',month:'numeric'})} – ${days[6].toLocaleDateString('vi-VN',{day:'numeric',month:'numeric'})}${TR.wk===0?' · tuần này':''}</b>
    <button class="round-btn" onclick="TR.wk++;render()" aria-label="Tuần sau" style="transform:scaleX(-1)">${ic.back(18)}</button></div>
  ${season.length?`<div style="padding:0 16px" class="chip-line">${season.map(s=>`<span class="pill">${s.emoji} ${esc(s.name)} · ${s.days} ngày nữa</span>`).join('')}</div>`:''}
  <div class="tr-days">${days.map(d=>{ const k = dayKey(d), xs = list.filter(x=>x.day===k);
    return `<div class="tr-day ${k===today?'today':''}"><div class="tr-dl">${d.toLocaleDateString('vi-VN',{weekday:'short'})}<b>${d.getDate()}</b></div>
      <div style="flex:1;min-width:0">${xs.map(x=>`<button class="tr-ev st-${x.status}" onclick="trOpenIdea('${x.id}')"><b>${esc(x.title)}</b><small>${TR_PF[x.platform]||''} · ${TR_STATUS[x.status]}</small></button>`).join('')||'<span class="tr-free">trống</span>'}</div></div>`; }).join('')}</div>
  <div class="box"><h4>Tự xếp lịch <small>${unplanned} ý tưởng chưa có ngày</small></h4>
    <div style="font-size:13px;color:var(--sub);margin-bottom:8px">Rải các ý tưởng đã chọn vào những ngày còn trống, bắt đầu từ ngày mai.</div>
    <div class="seg">${[2,3,4,5].map(n=>`<button type="button" ${unplanned?`onclick="trAuto(${n})"`:'disabled'}>${n} bài/tuần</button>`).join('')}</div></div>`;
}
async function trAuto(perWeek){
  try{ const r = await api('POST','/api/insight/schedule',{perWeek}); await trReloadIdeas(); render(); toast(`Đã xếp lịch ${r.scheduled} ý tưởng`); }catch(e){ toast(e.message); }
}

/* ---------- shop ---------- */
function trShopsTab(){
  const list = TR.shops||[], fol = list.filter(x=>x.followed);
  return `<div class="note" style="margin:12px 16px">Shop được chấm điểm sau mỗi lượt quét: độ liên quan (Claude đánh giá), số bài vượt trội, tỷ lệ lưu + chia sẻ, quy mô follower và mức độ hoạt động. A là đáng học nhất.</div>
  ${fol.length&&isOwner()?`<button class="plan-cta" onclick="trOpenScan({mode:'shop',handles:TR.shops.filter(x=>x.followed).map(x=>(x.platform==='tiktok'?'tiktok:':'ig:')+x.handle).join('\\n')})"><div><b>Xem các shop đang theo dõi đăng gì</b><small>${fol.length} shop · quét bài mới nhất</small></div><span class="go">${ic.search(20)}</span></button>`:''}
  ${list.length?list.map(trShopRow).join(''):'<div class="empty">Chưa có shop nào.<br>Chạy một lượt quét để tìm shop đáng tham khảo.</div>'}`;
}

/* ---------- hồ sơ sản phẩm (gắn vào form thành phẩm của Crevia) ---------- */
function trProductFields(p){
  return `<details class="tr-prof" ${p&&(p.category||p.style||p.keywords)?'':'open'}><summary>Hồ sơ cho Xu hướng <small>giúp quét đúng thị hiếu</small></summary>
    <div class="f2"><div class="f"><label>Dòng hàng</label><input class="in" name="category" maxlength="80" value="${esc(p?.category||'')}" placeholder="VD: Phụ kiện tóc"></div>
    <div class="f"><label>Phong cách</label><input class="in" name="style" maxlength="200" value="${esc(p?.style||'')}" placeholder="VD: coquette, ren trắng"></div></div>
    <div class="f"><label>Từ khóa khách hay tìm (cách nhau bằng dấu phẩy)</label><input class="in" name="keywords" maxlength="500" value="${esc(p?.keywords||'')}" placeholder="VD: scrunchies, lace scrunchie, cột tóc vải"></div>
  </details>`;
}
