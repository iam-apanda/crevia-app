/* =========================================================
   BÁN HÀNG + KHO THÀNH PHẨM
   • Bán hàng: danh sách đơn, tạo đơn (có sẵn / đặt làm), chi tiết đơn với QR nhận tiền, thu cọc / tiền mặt / COD.
   • Kho › Thành phẩm: tồn theo màu/size, gợi ý làm thêm, làm xong 1 lô, kiểm kho / hàng lỗi, đăng bán nhanh.
   Dùng chung tiện ích của app.js (api, act, esc, money, sheet, ic…). File này chỉ khai báo hàm.
   ========================================================= */
const SL = {filter:'all', f:null, batch:{}, check:null, reason:'Hỏng khi làm'};
const can = k => !!S?.me?.perms?.[k];
const O_ST = {cho:['Chờ tiền','st-cho'], lam:['Đang làm','st-lam'], da:['Cần gửi','st-da'], gui:['Đã gửi','st-gui'], huy:['Đã hủy','st-huy']};
const CHANNELS = ['TikTok','Instagram','Facebook','Threads','Shopee','Gặp trực tiếp','Khác'];
const CH_CODE = {TikTok:'TT', Instagram:'IG', Facebook:'FB', Threads:'TH', Shopee:'SP', 'Gặp trực tiếp':'GT', 'Khác':'—'};
const CARRIERS = ['GHTK','GHN','Viettel Post','SPX Express (Shopee)','Grab / Ahamove','Khách tự lấy','Khác'];
const SLOTS = {sang:'Sáng (8–12h)', chieu:'Chiều (13–17h)', toi:'Tối (18–21h)'};
/* ---- hẹn giao theo ngày ---- */
const isoDay = (add=0) => { const d=new Date(); d.setDate(d.getDate()+add); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
function dueLabel(o, short, abs){ // "Hôm nay · Chiều (13–17h)", "T6, 03/01 · Sáng (8–12h)"; abs = luôn ghi thứ, ngày (để lưu)
  if(!o.deliver_date) return o.deliver_by||'';
  const [y,m,d]=o.deliver_date.split('-').map(Number), dt=new Date(y,m-1,d), diff=abs?99:Math.round((dt-new Date(new Date().toDateString()))/864e5);
  const day=diff===0?'Hôm nay':diff===1?'Ngày mai':diff===-1?'Hôm qua':`${['CN','T2','T3','T4','T5','T6','T7'][dt.getDay()]}, ${String(d).padStart(2,'0')}/${String(m).padStart(2,'0')}`;
  const sl=o.deliver_slot?SLOTS[o.deliver_slot]:''; return short&&sl?`${day} · ${sl.split(' ')[0]}`:sl?`${day} · ${sl}`:day;
}
// Đơn chưa gửi có hẹn giao: quá hẹn / hôm nay / ngày mai / 7 ngày tới
function dueGroups(){
  const t=isoDay(0), t1=isoDay(1), t7=isoDay(7), open=(S.orders||[]).filter(o=>['cho','lam','da'].includes(o.status)&&o.deliver_date);
  const by=f=>open.filter(f).sort((a,b)=>(a.deliver_date+a.deliver_slot).localeCompare(b.deliver_date+b.deliver_slot));
  return {late:by(o=>o.deliver_date<t), today:by(o=>o.deliver_date===t), tomorrow:by(o=>o.deliver_date===t1), week:by(o=>o.deliver_date>t1&&o.deliver_date<=t7)};
}
const dueCount = () => { const g=dueGroups(); return g.late.length+g.today.length+g.tomorrow.length; };
const READY_BY = ['3 ngày','1 tuần','2 tuần'];
const PAYN = {ck:'Chuyển khoản', cash:'Tiền mặt', cod:'COD (thu khi giao)'};
const LOSS = ['Hỏng khi làm','Tặng khách','Làm mẫu chụp ảnh','Thất lạc'];
const icCart = s => I('<path d="M3 4h2l2.4 11h11L21 7H6.2"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>', s);
const icQr = s => I('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>', s);
const icShare = s => I('<path d="M12 3v13M7 8l5-5 5 5"/><path d="M5 13v7h14v-7"/>', s);
const icCopy = s => I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>', s);

const variantsOf = pid => (S.variants||[]).filter(v=>v.p===pid);
const vName = v => v?.name || 'Chung';
const sameUnit = (a,b) => !!a&&!!b&&a.unit.trim().toLowerCase()===b.unit.trim().toLowerCase();
const matNames = (p,v) => recipeOf(p,v).map(r=>mat(r.m)).filter(Boolean).map(m=>esc(m.name)).join(' · ');
const vCost = (p,v) => v.cost??cost(p); // giá vốn nguyên liệu theo màu/size
const goods = pid => variantsOf(pid).reduce((t,v)=>t+(v.stock||0),0);
const freeOf = v => Math.max(0,(v.stock||0)-(v.held||0));
const owedOf = o => Math.max(0,o.total-o.paid);
// Khớp với lib/sales.js: số tiền khách cần trả trước
const upfront = o => o.deposit ? Math.round(o.total*o.deposit/100/1000)*1000 : o.pay==='cod' ? 0 : o.total;
const telHref = p => 'tel:'+String(p||'').replace(/[^\d+]/g,'');
const webUrl = u => /^https?:\/\/[^\s"'<>]+$/i.test(u||'') ? u : '';
const shortAgo = ts => { const d=new Date(ts), t=new Date(); return d.toDateString()===t.toDateString() ? d.toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}) : ago(ts); };
const transferNote = o => `${S.payment?.prefix||'DH'} ${o.num}`;
async function copyText(t, msg){ try{ await navigator.clipboard.writeText(t); toast(msg||'Đã sao chép'); }catch{ prompt('Sao chép nội dung này:', t); } }

/* ---------------- tốc độ bán & gợi ý làm thêm ---------------- */
function pace(p){
  const s=S.sold?.[p.id]||{d14:0,d30:0}, stock=goods(p.id);
  const perDay=Math.max(s.d30/30, s.d14/14); // lấy nhịp nhanh hơn: bắt được lúc vào mùa
  const days=perDay>0?Math.floor(stock/perDay):Infinity;
  return {stock, perDay, days, make:perDay>0?Math.max(0,Math.ceil(perDay*21)-stock):0};
}
function restockCard(){
  if(!can('goods')) return '';
  const list=S.products.filter(making).map(p=>({p,f:pace(p)})).filter(x=>x.f.days<14&&x.f.make>0);
  if(!list.length) return '';
  return `<div class="box sl-sug"><h4>Nên làm thêm</h4>
    ${list.map(({p,f})=>{const vs=variantsOf(p.id).filter(v=>v.name).sort((a,b)=>freeOf(a)-freeOf(b)), m=can('mat')?canMake(p):null;
      return `<div class="sl-sug-row" onclick="openProduct('${p.id}')"><b>${esc(p.name)} <span>+${f.make}</span></b>
        <small>Còn ${f.stock}, bán ~${num(f.perDay)}/ngày → đủ ${f.days} ngày.${vs.length?` Ưu tiên ${esc(vs[0].name.toLowerCase())}.`:''}</small>
        ${m!==null?`<small class="${m<f.make?'warn':''}">${m>=f.make?'Nguyên liệu đủ.':`Nguyên liệu đủ làm ${m}, cần mua thêm cho ${f.make-m}.`}</small>`:''}</div>`}).join('')}
    <button class="link-btn" onclick="openPlanner()">Đưa vào Kế hoạch làm →</button>
    <div class="sl-hint">Tính từ số đã bán 14 và 30 ngày qua, đủ hàng cho 3 tuần tới.</div></div>`;
}

/* ---------------- Kho: thanh chọn Nguyên liệu | Thành phẩm ---------------- */
function khoSeg(){
  if(!can('mat')) return '';
  const k=U.kho||'mat';
  return `<div class="seg" role="tablist">${[['mat','Nguyên liệu'],['goods','Thành phẩm']].map(([v,l])=>`<button role="tab" aria-selected="${k===v}" class="${k===v?'on':''}" onclick="U.kho='${v}';render();$('#sc').scrollTop=0">${l}</button>`).join('')}</div>`;
}
function vGoods(){
  const ps=S.products, total=ps.reduce((t,p)=>t+goods(p.id),0);
  const val=can('revenue')?ps.reduce((t,p)=>t+variantsOf(p.id).reduce((s,v)=>s+(v.stock||0)*vCost(p,v),0),0):0;
  return `<div class="topbar kho-top"><div class="kt"><h1>Kho thành phẩm</h1>
      <div class="kt-sub">${can('goods')?`${total} món sẵn bán`:'Tồn kho đang ẩn'}${val?` · vốn ≈ ${moneyShort(val)}`:''}</div></div>
    <button class="add-btn" onclick="openProductForm()" aria-label="Tạo thành phẩm">${ic.plus(22)}</button></div>
  ${khoSeg()}
  ${!can('goods')?`<div class="note" style="margin:12px 16px">Chủ xưởng chưa bật quyền xem tồn kho thành phẩm cho bạn. Bạn vẫn xem công thức và ghi nhận làm xong được.</div>`:''}
  ${restockCard()}
  ${S.plan?planCard():ps.length&&can('mat')?`<button class="plan-cta" onclick="openPlanner()"><div><b>Lên kế hoạch làm đồ</b><small>Gợi ý món theo kho còn lại, thời gian rảnh<br>và những món bạn hay làm</small></div><span class="go">${ic.arrow(20)}</span></button>`:''}
  ${ps.length?`${searchBar('goods','Tìm tên món, màu/size, dòng hàng…','goodsList','goodsRows')}<div id="goodsList">${goodsRows()}</div>`
  +`<div class="imp-row">${impLink('products','Nhập thành phẩm từ file CSV')}${impLink('goods','Nhập hàng có sẵn từ file CSV')}</div>`
  :`<div class="imp-row">${impLink('products','Nhập thành phẩm từ file CSV')}</div><div class="empty">Chưa có thành phẩm nào.<br>Tạo công thức: nguyên liệu cần cho 1 sản phẩm + thời gian làm.<br><br><button class="ghost" style="width:auto;padding:10px 18px" onclick="openProductForm()">+ Tạo thành phẩm</button></div>`}`;
}

function goodsRows(){
  const q=qOf('goods'), ps=S.products.filter(p=>hit(q,p.name,p.category,p.style,p.keywords,variantsOf(p.id).map(v=>v.name)));
  if(q&&!ps.length) return noHit(q);
  return `<div class="sl-list">${[...ps.filter(making),...ps.filter(p=>p.stopped)].map((p,i,arr)=>{const f=pace(p), vs=variantsOf(p.id), c=can('mat')&&making(p)?canMake(p):null;
    return `${p.stopped&&!arr[i-1]?.stopped?'<div class="grp sl-stopgrp">Đã dừng sản xuất</div>':''}<button class="sl-prow ${p.stopped?'stopped':''}" onclick="openProduct('${p.id}')"><div class="sl-pimg">${img(p.photo,p.emoji)}</div>
      <div class="sl-pmain"><b>${esc(p.name)}</b><small>${money(p.price)}${vs.filter(v=>v.name).length?` · ${vs.filter(v=>v.name).length} màu/size`:''}${c!==null?` · làm được ${c}`:''}</small>
        ${can('goods')&&vs.some(v=>v.name)?`<div class="sl-vdots">${vs.filter(v=>v.name).map(v=>`<span class="${freeOf(v)<=1?'lo':''}">${esc(v.name)} ${freeOf(v)}</span>`).join('')}</div>`:''}</div>
      ${can('goods')?`<div class="sl-pstock"><b class="${f.days<14?'warn':''}">${f.stock}</b><small>${f.days===Infinity?'chưa bán':f.days<30?`đủ ~${f.days} ngày`:'đủ > 1 tháng'}</small></div>`:''}</button>`}).join('')}</div>`;
}

/* ---------------- trang thành phẩm: tồn theo màu, lô, kiểm kho, đăng bán ---------------- */
function goodsSection(p){
  if(!can('goods')) return '';
  const vs=variantsOf(p.id);
  return `<div class="section-h" style="padding:20px 0 4px"><h3>Tồn kho</h3><a onclick="openVariantForm('${p.id}')">+ Thêm màu / size</a></div>
    <div class="sl-vlist">${vs.length?vs.map(v=>`<button class="sl-vrow" onclick="openVariantForm('${p.id}','${v.id}')"><span class="nm">${esc(vName(v))}${can('mat')&&hasSwap(v)?`<small>${matNames(p,v)}${can('revenue')&&vCost(p,v)!==cost(p)?` · vốn ${money(vCost(p,v)+(p.pack||0))}`:''}</small>`:''}</span>
      ${v.held?`<span class="sl-tag">giữ ${v.held} cho đơn</span>`:''}<b class="${freeOf(v)<=1?'warn':''}">${v.stock}</b></button>`).join('')
      :`<div class="sl-hint" style="padding:8px 0">Chưa có hàng. Bấm "Làm xong 1 lô" khi làm xong để cộng vào kho.</div>`}</div>
    <div class="f2" style="margin-top:4px">${p.stopped?'':`<button class="primary" style="margin-top:8px" onclick="openBatch('${p.id}')">${ic.plus(18)} Làm xong 1 lô</button>`}
      <button class="ghost" onclick="openCheck('${p.id}')" ${vs.length?'':'disabled'}>Kiểm kho / hàng lỗi</button></div>`;
}
function sellSection(p){
  const auto=autoSellText(p), txt=p.sellText??auto;
  return `<div class="section-h" style="padding:20px 0 4px"><h3>Đăng bán nhanh</h3>${p.sellText!=null?`<a onclick="saveSellText('${p.id}',null)">Viết lại tự động</a>`:''}</div>
    <textarea class="in sl-sell" id="sellTxt" rows="4" maxlength="2000" onchange="saveSellText('${p.id}',this.value)">${esc(txt)}</textarea>
    <div class="sl-hint">${p.sellText!=null?'Đã lưu bản bạn sửa.':'Tự viết từ mô tả, màu còn hàng và giá. Sửa xong app sẽ nhớ.'}</div>
    <div class="f2"><button class="ghost" onclick="copyText($('#sellTxt').value,'Đã sao chép mô tả. Dán vào bài đăng hoặc tin nhắn trả lời khách.')">${icCopy(16)} Sao chép</button>
      <button class="ghost" onclick="shareProduct('${p.id}')">${icShare(16)} Chia sẻ</button></div>`;
}
function autoSellText(p){
  const names=can('goods')?variantsOf(p.id).filter(v=>v.name&&freeOf(v)>0).map(v=>v.name.toLowerCase()):[];
  return `${p.descr||p.name}${names.length?`\nCòn màu: ${names.join(', ')}.`:''}\nGiá ${money(p.price)}. Nhắn shop để đặt nhé!`;
}
function saveSellText(id,text){act(()=>api('PUT',`/api/products/${id}/sell-text`,{text}), text===null?'Đã dùng lại mô tả tự động':'Đã lưu mô tả đăng bán')}
async function shareProduct(id){
  const p=prod(id), text=$('#sellTxt').value;
  try{
    let files;
    if(p.photo&&navigator.canShare){ const b=await (await fetch(p.photo)).blob(); const f=new File([b],'mon.'+(b.type.split('/')[1]||'jpg'),{type:b.type}); if(navigator.canShare({files:[f]})) files=[f]; }
    if(navigator.share){ await navigator.share(files?{text,files}:{text}); return; }
  }catch(e){ if(e.name==='AbortError') return; }
  copyText(text,'Máy này chưa chia sẻ trực tiếp được. Đã sao chép mô tả để bạn dán.');
}
function movesSection(p){
  if(!can('goods')) return '';
  const ms=(S.moves||[]).filter(m=>m.p===p.id).slice(0,12); if(!ms.length) return '';
  const vn=id=>{const v=S.variants.find(x=>x.id===id);return v&&v.name?` · ${esc(v.name)}`:''};
  const what=m=>m.kind==='made'?'Lô sản xuất':m.kind==='sold'?(()=>{const o=S.orders.find(x=>x.id===m.ref);return o?`Đơn #${o.num}${o.channel?` · ${esc(o.channel)}`:''}`:'Gửi đơn'})():m.kind==='check'?`Kiểm kho · ${esc(m.reason.toLowerCase())}`:'Điều chỉnh';
  return `<div class="section-h" style="padding:20px 0 4px"><h3>Ra vào kho</h3></div>
    <div class="sl-moves">${ms.map(m=>`<div><span>${what(m)}${vn(m.v)}</span><small>${shortAgo(m.ts)}</small><b class="${m.n<0?'out':'in'}">${m.n>0?'+':'−'}${Math.abs(m.n)}</b></div>`).join('')}</div>`;
}

function openVariantForm(pid,vid){
  const v=vid?S.variants.find(x=>x.id===vid):null, p=prod(pid), rec=can('mat')?p.recipe.filter(r=>mat(r.m)):[];
  sheet2(`<h2>${v?'Sửa màu / size':'Thêm màu / size'}</h2><div class="lead">${rec.length?'Chọn đúng nguyên liệu của màu/size này để app trừ kho và tính giá vốn cho đúng.':v?'Đổi tên hoặc xóa khi đã hết hàng.':'VD: Hồng phấn, Đỏ đô, size M. Tồn kho bắt đầu từ 0.'}</div>
    <form onsubmit="saveVariant(event,'${pid}','${vid||''}')"><div class="f"><label>Tên</label><input class="in" name="name" required maxlength="40" value="${esc(v?.name||'')}" placeholder="VD: Hồng phấn"></div>
    ${rec.map(r=>{const b=mat(r.m),cur=v?.swap?.[r.m]||r.m;return `<div class="f"><label>${esc(b.name)} · ${num(r.q)} ${esc(b.unit)} / sp</label>
      <select class="in" name="sw" data-base="${r.m}" data-prev="${cur}" onchange="if(this.value===NEW_MAT)newMaterialFor(this);else this.dataset.prev=this.value">${swapOptions(r.m,cur)}</select></div>`}).join('')}
    ${rec.length?'<div class="sl-hint" style="margin:0 0 12px">Chỉ hiện nguyên liệu cùng đơn vị. Định mức lấy theo công thức chung.</div>':''}
    <button class="primary">${ic.check(18)} Lưu</button>${v?`<button type="button" class="del" onclick="delVariant('${vid}')">Xóa màu / size này</button>`:''}</form>`);
  if(!v) setTimeout(()=>$('#layer2 input')?.focus(),50);
}
// Nguyên liệu dùng thay được: cùng đơn vị, loại có tên giống nhau (VD cùng "Vải lụa…") xếp trước
function swapOptions(baseId,cur){
  const b=mat(baseId), words=s=>s.toLowerCase().split(/\s+/), bw=words(b.name);
  const like=m=>{const w=words(m.name);let n=0;while(n<bw.length&&w[n]===bw[n])n++;return n*10+w.filter(x=>bw.includes(x)).length};
  const list=S.materials.filter(m=>m.id!==baseId&&(sameUnit(m,b)||m.id===cur)).sort((x,y)=>like(y)-like(x));
  const opt=(m,t='')=>`<option value="${m.id}" ${m.id===cur?'selected':''}>${m.emoji} ${esc(m.name)}${t} · còn ${num(m.stock)} ${esc(m.unit)}</option>`;
  return opt(b,' (chung)')+list.map(m=>opt(m)).join('')+`<option value="${NEW_MAT}">＋ Nguyên liệu mới…</option>`;
}
async function saveVariant(e,pid,vid){e.preventDefault();const form=e.target,name=new FormData(form).get('name');
  const sel=[...form.querySelectorAll('select[name=sw]')], swaps=sel.length?Object.fromEntries(sel.map(s=>[s.dataset.base,s.value])):undefined;
  await submitting(form,async()=>{ if(await act(()=>vid?api('PUT',`/api/variants/${vid}`,{name,swaps}):api('POST',`/api/products/${pid}/variants`,{name,swaps}),'Đã lưu màu / size')) closeSheet2(); });}
function delVariant(id){if(!confirm('Xóa màu / size này?'))return; act(()=>api('DELETE',`/api/variants/${id}`),'Đã xóa').then(ok=>ok&&closeSheet2())}

function openBatch(pid){
  const vs=variantsOf(pid); SL.batch={}; (vs.length?vs:[{id:''}]).forEach(v=>SL.batch[v.id]=0);
  if(vs.length===1||!vs.length) SL.batch[vs[0]?.id||'']=1;
  sheet(()=>batchSheet(pid));
}
function batchSheet(pid){
  const p=prod(pid), vs=variantsOf(pid), rows=vs.length?vs:[{id:'',name:''}];
  if(vs.length&&''in SL.batch){ SL.batch[vs[0].id]=SL.batch['']; delete SL.batch['']; } // vừa thêm màu đầu tiên ngay trong bảng này
  const need=new Map(); rows.forEach(v=>{const k=SL.batch[v.id]||0; if(k) recipeOf(p,v).forEach(r=>need.set(r.m,(need.get(r.m)||0)+r.q*k))});
  const n=Object.values(SL.batch).reduce((t,x)=>t+x,0);
  return `<h2>Làm xong 1 lô</h2><div class="lead">${esc(p.name)} · chọn số đã làm xong cho từng màu/size. App cộng vào kho và trừ đúng nguyên liệu của màu đó.</div>
  ${rows.map(v=>`<div class="sl-step"><span>${esc(vName(v))}${v.name&&can('mat')&&p.recipe.length?`<small>${matNames(p,v)}</small><button type="button" class="link-btn sl-swap" onclick="openVariantForm('${pid}','${v.id}')">Đổi nguyên liệu</button>`:''}</span>${stepper(`SL.batch['${v.id}']`,SL.batch[v.id]||0,0)}</div>`).join('')}
  <button type="button" class="link-btn" onclick="openVariantForm('${pid}')">${ic.plus(16)} Thêm màu / size</button>
  ${n&&can('mat')?`<div class="lines">${[...need].map(([id,q])=>{const m=mat(id);if(!m)return'';const ok=m.stock>=q-1e-9;return `<div class="${ok?'':'warn'}">${num(q)} ${esc(m.unit)} × ${esc(m.name)}${ok?'':` (kho còn ${num(m.stock)})`}</div>`}).join('')}</div>`:''}
  ${n?`<div class="total"><b>Thời gian</b> | ${dur(p.minutes*n)}</div>`:''}
  <button class="primary" ${n?'':'disabled'} onclick="saveBatch(this,'${pid}')">${ic.check(18)} ${n?`Thêm ${n} món vào kho`:'Chọn số lượng'}</button>`;
}
function stepper(ref,val,min,max=9999){
  return `<div class="stepper"><button type="button" onclick="${ref}=Math.max(${min},${val}-1);render()" aria-label="Bớt">${ic.minus(16)}</button><span>${val}</span><button type="button" onclick="${ref}=Math.min(${max},${val}+1);render()" aria-label="Thêm" ${val>=max?'disabled':''}>${ic.plus(16)}</button></div>`;
}
async function saveBatch(btn,pid){btn.disabled=true;
  const items=Object.entries(SL.batch).filter(([,n])=>n>0).map(([v,n])=>({v:v||null,n})), n=items.reduce((t,i)=>t+i.n,0);
  if(await act(()=>api('POST',`/api/products/${pid}/make`,{items}),`Đã thêm ${n} × ${prod(pid).name} vào kho`)) closeSheet(); else btn.disabled=false;
}

function openCheck(pid){SL.check={}; variantsOf(pid).forEach(v=>SL.check[v.id]=v.stock); SL.reason=LOSS[0]; sheet(()=>checkSheet(pid))}
function checkSheet(pid){
  const p=prod(pid), vs=variantsOf(pid);
  const loss=vs.reduce((t,v)=>t+Math.max(0,v.stock-SL.check[v.id])*vCost(p,v),0), missing=vs.reduce((t,v)=>t+Math.max(0,v.stock-SL.check[v.id]),0), extra=vs.reduce((t,v)=>t+Math.max(0,SL.check[v.id]-v.stock),0);
  return `<h2>Kiểm kho / hàng lỗi</h2><div class="lead">Đếm thực tế từng màu/size. Hàng thiếu được ghi vào khoản chi (số món × giá vốn) ở Lãi lỗ.</div>
  ${vs.map(v=>{const d=SL.check[v.id]-v.stock;return `<div class="sl-step"><span>${esc(vName(v))}<small class="${d<0?'warn':d>0?'blue':''}">${d===0?'khớp':d<0?`thiếu ${-d}`:`dư ${d}`}</small></span>${stepper(`SL.check['${v.id}']`,SL.check[v.id],0)}</div>`}).join('')}
  ${missing?`<div class="f" style="margin-top:12px"><label>Lý do thiếu</label><div class="chips" style="padding:0;flex-wrap:wrap">${LOSS.map(r=>`<button type="button" class="chip ${SL.reason===r?'on':''}" onclick="SL.reason='${r}';render()">${r}</button>`).join('')}</div></div>
    <div class="note">${missing} món thiếu${can('revenue')?`, giá vốn <b>${money(loss)}</b>`:''} sẽ ghi vào khoản chi.</div>`:''}
  <button class="primary" onclick="saveCheck(this,'${pid}')">${ic.check(18)} ${missing||extra?'Lưu số đếm':'Số khớp, lưu kiểm kho'}</button>`;
}
async function saveCheck(btn,pid){btn.disabled=true;let r;
  const ok=await act(async()=>{r=await api('POST',`/api/products/${pid}/check`,{counts:SL.check,reason:SL.reason})});
  if(ok){closeSheet();toast(r.missing?`Đã ghi ${r.missing} món "${SL.reason.toLowerCase()}" vào khoản chi.`:'Đã lưu kiểm kho, số khớp.')} else btn.disabled=false;
}

/* =========================================================
   BÁN HÀNG
   ========================================================= */
function vSales(){
  const os=S.orders||[], today=new Date().toDateString();
  const gotToday=os.flatMap(o=>o.payments).filter(p=>new Date(p.ts).toDateString()===today).reduce((t,p)=>t+p.amount,0);
  const owed=os.filter(o=>o.status!=='huy').reduce((t,o)=>t+owedOf(o),0), ship=os.filter(o=>o.status==='da').length;
  const F=[['all','Tất cả'],['cho','Chờ tiền'],['lam','Đang làm'],['da','Cần gửi'],['gui','Đã gửi']].concat(os.some(o=>o.status==='huy')?[['huy','Đã hủy']]:[]);
  const dn=dueCount();
  const bar=topbar('Bán hàng', `<button class="icon-btn bell" onclick="openDue()" aria-label="Nhắc giao hàng">${icBell(20)}${dn?`<i>${dn}</i>`:''}</button>${isOwner()?`<button class="icon-btn" onclick="openPaymentForm()" aria-label="Mã QR nhận tiền">${icQr(20)}</button>`:''}`)+salesTabs();
  if(SL.tab==='pl'&&can('reports')) return bar+vPL();
  return `${bar}
  <div class="sl-sum">
    ${can('revenue')?`<div><small>Đã thu hôm nay</small><b>${money(gotToday)}</b></div><div><small>Còn phải thu</small><b class="${owed?'warn':''}">${money(owed)}</b></div>`:''}
    <button onclick="SL.filter='da';render()"><small>Cần gửi đi</small><b class="${ship?'blue':''}">${ship} đơn</b></button></div>
  <div style="padding:0 16px"><button class="primary" onclick="openOrderForm()">${ic.plus(18)} Tạo đơn</button></div>
  <div class="chips">${F.map(([k,l])=>`<button class="chip ${SL.filter===k?'on':''}" onclick="SL.filter='${k}';render()">${l}${k!=='all'&&k!=='gui'&&k!=='huy'?` · ${os.filter(o=>o.status===k).length}`:''}</button>`).join('')}</div>
  ${os.length?searchBar('ord','Tìm tên khách, SĐT, mã đơn, tên món…','ordList','orderRows'):''}
  <div id="ordList">${orderRows()}</div>
  <div class="imp-row">${impLink('orders','Nhập đơn hàng cũ từ file CSV')}</div>
  ${!S.payment?.qr&&isOwner()?`<div class="note" style="margin:12px 16px">Chưa có mã QR nhận tiền. <a class="link-btn" style="display:inline" onclick="openPaymentForm()">Thêm ảnh QR ngân hàng →</a></div>`:''}`;
}
// Đang tìm và ở mục "Tất cả" thì tìm cả đơn đã hủy. Chỉ tìm trong đơn đang tải: đơn chưa xong và đơn 90 ngày gần đây.
function orderRows(){
  const os=S.orders||[], q=qOf('ord');
  const shown=os.filter(o=>(SL.filter==='all'?(q||o.status!=='huy'):o.status===SL.filter)
    && hit(q,'#'+o.num,o.num,o.customer,o.phone,o.address,o.note,o.track,o.channel,(o.items||[]).map(i=>i.name)));
  if(shown.length) return `<div class="sl-orders">${shown.map(orderRow).join('')}</div>`;
  if(q) return `<div class="empty">Không tìm thấy "${esc(q)}".<br><span class="sl-hint">Chỉ tìm trong đơn chưa xong và đơn 90 ngày gần đây.</span></div>`;
  return `<div class="empty">${os.length?'Không có đơn nào ở mục này.':'Chưa có đơn nào.<br>Bấm "Tạo đơn" khi khách chốt mua.'}</div>`;
}
function orderRow(o){
  const [lb,cls]=O_ST[o.status], w=owedOf(o);
  return `<button class="sl-orow" onclick="openOrder('${o.id}')">
    <div class="sl-oh"><b>#${o.num} · ${esc(o.customer||'Khách lẻ')}</b><span class="sl-ch">${esc(CH_CODE[o.channel]||'')}</span><small>${shortAgo(o.created)}</small></div>
    <div class="sl-oi">${o.kind==='custom'?'<span class="sl-tag">Đặt làm</span> ':''}${o.deliver_date&&['cho','lam','da'].includes(o.status)?`<span class="sl-due ${o.deliver_date<=isoDay(0)?'now':o.deliver_date===isoDay(1)?'soon':''}">${ic.clock(12)} ${esc(dueLabel(o,true))}</span> `:''}${esc(o.items.map(i=>`${i.qty} × ${i.name}`).join(', '))}</div>
    <div class="sl-of"><b>${money(o.total)}</b><span class="warn">${w&&o.status!=='huy'?(o.status==='gui'?`thu hộ ${moneyShort(w)}`:`còn ${moneyShort(w)}`):''}</span><span class="sl-st ${cls}">${lb}</span></div></button>`;
}

/* ---------------- tạo đơn ---------------- */
function openOrderForm(pre={}){
  SL.f={kind:'ready', qty:{}, own:[], channel:'TikTok', idea:'', customer:'', phone:'', profile_url:'', address:'', carrier:'GHTK', deliver_by:'Sớm nhất', deliver_date:'', deliver_slot:'',
    ship_payer:'customer', ship_fee:30000, discount:'', deposit:0, pay:'ck', note:'', ready_by:'1 tuần', ...pre};
  U.anim=true; U.sheet=null; U.page=orderFormPage; render();
}
const fset = (k,v) => { SL.f[k]=v; render(); };
const fin = (k,ph,type='text',max=200) => `<input class="in" type="${type}" maxlength="${max}" value="${esc(SL.f[k])}" placeholder="${ph}" oninput="SL.f.${k}=this.value${k==='discount'||k==='ship_fee'?';sumRefresh()':''}">`;
const chipRow = (k,list,labels) => `<div class="chips sl-chips">${list.map((v,i)=>`<button type="button" class="chip ${SL.f[k]===v?'on':''}" onclick='fset("${k}",${JSON.stringify(v)})'>${esc(labels?labels[i]:v)}</button>`).join('')}</div>`;
function orderLines(){
  const f=SL.f, out=[];
  for(const p of S.products){
    const vs=variantsOf(p.id);
    if(p.stopped&&(f.kind==='custom'||!vs.some(v=>freeOf(v)>0))) continue; // đã dừng: chỉ bán hàng còn sẵn
    // đặt làm: món có màu dùng nguyên liệu riêng thì chọn được từng màu, để lúc làm xong trừ đúng nguyên liệu
    if(f.kind==='custom'&&vs.some(hasSwap)) for(const v of vs) out.push({key:p.id+':'+v.id, p, v, max:99});
    if(f.kind==='custom'||!vs.length) out.push({key:p.id+':', p, v:null, max:f.kind==='custom'?99:0});
    else for(const v of vs) out.push({key:p.id+':'+v.id, p, v, max:v.stock==null?99:freeOf(v)});
  }
  return out;
}
function orderMoney(){
  const f=SL.f, lines=orderLines(), own=f.kind==='custom'?f.own:[], sub=lines.reduce((t,l)=>t+(f.qty[l.key]||0)*l.p.price,0)+own.reduce((t,x)=>t+x.qty*x.price,0);
  const disc=Math.min(sub,Math.max(0,parseInt(f.discount,10)||0)), total=sub-disc, up=upfront({total,deposit:f.deposit,pay:f.pay});
  return {lines, sub, disc, total, up};
}
function sumBlock(){
  const m=orderMoney(), f=SL.f;
  return `<div class="sl-money" id="sumBlock"><div><span>Tiền hàng</span><b>${money(m.sub)}</b></div>${m.disc?`<div><span>Giảm</span><b>−${money(m.disc)}</b></div>`:''}
    <div class="big"><span>Khách trả</span><b>${money(m.total)}</b></div>
    <div><span>${f.deposit?`Thu trước (cọc ${f.deposit}%)`:f.pay==='cod'?'Thu khi giao (COD)':'Thu trước'}</span><b>${money(f.pay==='cod'&&!f.deposit?m.total:m.up)}</b></div>
    ${f.deposit?`<div><span>Còn lại · ${PAYN[f.pay].toLowerCase()}</span><b>${money(m.total-m.up)}</b></div>`:''}
    ${f.ship_payer==='shop'?`<div class="sl-hint">Shop chịu ship ${money(parseInt(f.ship_fee,10)||0)}: ghi vào khoản chi khi gửi hàng.</div>`:''}</div>`;
}
function sumRefresh(){ const b=$('#sumBlock'); if(b) b.outerHTML=sumBlock(); }
function orderFormPage(){
  const f=SL.f, custom=f.kind==='custom', m=orderMoney(), n=Object.values(f.qty).reduce((t,x)=>t+x,0)+(custom?f.own.reduce((t,x)=>t+x.qty,0):0);
  const posts=S.posts||[];
  return `<div class="page"><div class="topbar"><button class="icon-btn" onclick="U.page=null;render()" aria-label="Quay lại">${ic.back(20)}</button><h1>Đơn mới</h1></div>
  <div class="sl-form">
    <div class="seg" style="margin:0 0 6px">${[['ready','Hàng có sẵn'],['custom','Đặt làm']].map(([k,l])=>`<button type="button" class="${f.kind===k?'on':''}" onclick="SL.f.kind='${k}';SL.f.qty={};render()">${l}</button>`).join('')}</div>
    <div class="sl-hint">${custom?'Làm theo yêu cầu: không trừ kho thành phẩm. Khi bấm "Làm xong", app trừ nguyên liệu.':'Bán từ kho thành phẩm: app giữ hàng cho đơn, trừ kho khi gửi.'}</div>

    <div class="sl-h">Món</div>
    ${m.lines.length?m.lines.map(l=>{const q=f.qty[l.key]||0;return `<div class="sl-step"><span>${esc(l.p.name)}${l.v?.name?` · ${esc(l.v.name)}`:''}<small>${money(l.p.price)}${!custom&&l.v&&l.v.stock!=null?` · còn ${l.max}`:''}${!custom&&!l.v?' · chưa có hàng':''}${custom&&!l.v&&variantsOf(l.p.id).some(hasSwap)?' · màu khác, theo công thức chung':''}</small></span>
      ${l.max>0||q?stepper(`SL.f.qty['${l.key}']`,q,0,l.max):'<small class="muted">hết</small>'}</div>`}).join(''):`<div class="note">Chưa có thành phẩm. Tạo thành phẩm trước ở Kho.</div>`}
    ${custom?`<div class="sl-h" style="margin-top:14px">Món riêng <small class="muted" style="font-weight:500">không có sẵn trong danh sách</small></div>
      ${f.own.map((x,i)=>`<div class="sl-step"><span>${esc(x.name)}<small>${money(x.price)}${x.recipe.length?` · ${x.recipe.length} nguyên liệu`:' · chưa chọn nguyên liệu'}${x.save?' · lưu thành thành phẩm':''}</small></span>
        <div style="display:flex;gap:6px;align-items:center">${stepper(`SL.f.own[${i}].qty`,x.qty,1,999)}<button type="button" class="mini-btn" onclick="openOwnItem(${i})">Sửa</button></div></div>`).join('')}
      <button type="button" class="ghost" style="margin-top:8px" onclick="openOwnItem()">${ic.plus(16)} Thêm món riêng</button>
      <div class="f" style="margin-top:12px"><label>Yêu cầu riêng</label><textarea class="in" rows="2" maxlength="500" placeholder="VD: màu đỏ đô, hộp ghi 'Tặng mẹ'" oninput="SL.f.note=this.value">${esc(f.note)}</textarea></div>
      <div class="f"><label>Hẹn xong</label>${chipRow('ready_by',READY_BY)}</div>`:''}

    <div class="sl-h">Khách</div>
    <div class="f"><label>Khách đến từ</label>${chipRow('channel',CHANNELS)}</div>
    ${posts.length?`<div class="f"><label>Khách xem bài đăng nào?</label><div class="chips sl-chips">${[{id:'',title:'Không rõ'},...posts.slice(0,12)].map(p=>`<button type="button" class="chip ${f.idea===p.id?'on':''}" onclick="fset('idea','${p.id}')">${esc(p.title.length>34?p.title.slice(0,32)+'…':p.title)}</button>`).join('')}</div></div>`:''}
    <div class="f2"><div class="f"><label>Tên khách</label>${fin('customer','VD: Minh Anh','text',80)}</div><div class="f"><label>Số điện thoại</label>${fin('phone','09…','tel',20)}</div></div>
    <div class="f"><label>Link trang khách (nếu có)</label>${fin('profile_url','https://…','url',300)}</div>
    ${f.carrier!=='Khách tự lấy'?`<div class="f"><label>Địa chỉ giao</label>${fin('address','Số nhà, đường, quận, tỉnh','text',300)}</div>`:''}

    <div class="sl-h">Giao hàng</div>
    <div class="f"><label>Đơn vị giao</label>${chipRow('carrier',CARRIERS)}</div>
    <div class="f"><label>Hẹn giao</label><div class="chips sl-chips"><button type="button" class="chip ${!f.deliver_date?'on':''}" onclick="SL.f.deliver_date='';SL.f.deliver_slot='';render()">Sớm nhất</button>
      ${[[0,'Hôm nay'],[1,'Ngày mai']].map(([d,l])=>`<button type="button" class="chip ${f.deliver_date===isoDay(d)?'on':''}" onclick="SL.f.deliver_date='${isoDay(d)}';render()">${l}</button>`).join('')}
      <label class="chip sl-datechip ${f.deliver_date&&f.deliver_date>isoDay(1)?'on':''}">${f.deliver_date&&f.deliver_date>isoDay(1)?esc(dueLabel({deliver_date:f.deliver_date})):'Chọn ngày…'}<input type="date" min="${isoDay(0)}" value="${esc(f.deliver_date)}" onchange="SL.f.deliver_date=this.value;render()"></label></div>
      ${f.deliver_date?`<div class="chips sl-chips" style="margin-top:6px">${[['','Giờ nào cũng được'],...Object.entries(SLOTS)].map(([k,l])=>`<button type="button" class="chip ${f.deliver_slot===k?'on':''}" onclick="fset('deliver_slot','${k}')">${l}</button>`).join('')}</div>
        <div class="sl-hint">App nhắc trước 1 ngày và sáng ngày giao (trong app và thông báo trên điện thoại nếu đã bật).</div>`:''}</div>
    ${f.carrier!=='Khách tự lấy'?`<div class="f"><label>Phí ship</label>${chipRow('ship_payer',['customer','shop'],['Khách trả','Shop chịu'])}${f.ship_payer==='shop'?`<div style="margin-top:6px">${fin('ship_fee','30000','number',9)}</div>`:''}</div>`:''}

    <div class="sl-h">Thanh toán</div>
    <div class="f"><label>Giảm giá (đ)</label>${fin('discount','0','number',9)}</div>
    <div class="f"><label>Đặt cọc</label>${chipRow('deposit',[0,30,50],['Không cọc','Cọc 30%','Cọc 50%'])}</div>
    <div class="f"><label>${f.deposit?'Phần còn lại thu bằng':'Cách thu tiền'}</label>${chipRow('pay',['ck','cash','cod'],['Chuyển khoản','Tiền mặt','COD'])}
      ${f.deposit?'<div class="sl-hint">Tiền cọc luôn chuyển khoản.</div>':''}</div>
    ${sumBlock()}
    <button class="primary" ${n?'':'disabled'} onclick="saveOrder(this)">${ic.check(18)} ${n?`Tạo đơn · ${money(m.total)}`:'Chọn ít nhất 1 món'}</button>
  </div></div>`;
}
async function saveOrder(btn){btn.disabled=true;
  const f=SL.f, items=Object.entries(f.qty).filter(([,q])=>q>0).map(([k,qty])=>{const [p,v]=k.split(':');return {p,v:v||null,qty}})
    .concat(f.kind==='custom'?f.own.map(x=>({name:x.name, price:x.price, qty:x.qty, recipe:x.recipe, save:x.save, minutes:x.minutes})):[]);
  const body={kind:f.kind, items, channel:f.channel, idea_id:f.idea||null, customer:f.customer, phone:f.phone, profile_url:f.profile_url.trim(),
    address:f.carrier==='Khách tự lấy'?'':f.address, carrier:f.carrier, deliver_by:f.deliver_date?dueLabel(f,false,true):'Sớm nhất', deliver_date:f.deliver_date, deliver_slot:f.deliver_date?f.deliver_slot:'', ship_payer:f.carrier==='Khách tự lấy'?'customer':f.ship_payer,
    ship_fee:parseInt(f.ship_fee,10)||0, discount:parseInt(f.discount,10)||0, deposit:f.deposit, pay:f.pay, note:f.note, ready_by:f.kind==='custom'?f.ready_by:''};
  let r; const ok=await act(async()=>{r=await api('POST','/api/orders',body)},'Đã tạo đơn');
  if(ok){ U.view='sales'; SL.filter='all'; U.anim=true; U.page=()=>orderPage(r.id); render(); } else btn.disabled=false;
}

/* ---------------- món riêng của đơn đặt làm ---------------- */
function openOwnItem(i){
  const x=i!=null?SL.f.own[i]:null;
  SL.own={i, name:x?.name||'', price:x?.price||'', qty:x?.qty||1, recipe:(x?.recipe||[]).map(r=>({...r})), save:!!x?.save, minutes:x?.minutes||''};
  sheet(ownItemSheet);
}
function ownItemSheet(){
  const d=SL.own, cost=d.recipe.reduce((t,r)=>t+(mat(r.m)?.price||0)*(Number(r.q)||0),0);
  const opts=sel=>S.materials.map(m=>`<option value="${m.id}" ${m.id===sel?'selected':''}>${esc(m.emoji)} ${esc(m.name)} (${esc(m.unit)})</option>`).join('');
  return `<h2>${d.i!=null?'Sửa món riêng':'Thêm món riêng'}</h2><div class="lead">Món làm theo yêu cầu, chưa có trong danh sách thành phẩm. Chọn nguyên liệu cho <b>1 món</b> để app trừ kho khi bấm "Làm xong".</div>
  <div class="f"><label>Tên món</label><input class="in" maxlength="120" value="${esc(d.name)}" placeholder="VD: Túi lụa thêu tên" oninput="SL.own.name=this.value"></div>
  <div class="f2"><div class="f"><label>Giá bán 1 món (đ)</label><input class="in" type="number" min="0" value="${esc(d.price)}" oninput="SL.own.price=this.value;ownCost()"></div>
    <div class="f"><label>Số lượng</label><input class="in" type="number" min="1" max="999" value="${d.qty}" oninput="SL.own.qty=this.value"></div></div>
  <div class="sl-h">Nguyên liệu cho 1 món</div>
  ${S.materials.length?d.recipe.map((r,k)=>`<div class="f2 own-r"><select class="in" onchange="SL.own.recipe[${k}].m=this.value;ownCost()">${opts(r.m)}</select>
    <div style="display:flex;gap:6px"><input class="in" type="number" min="0" step="any" value="${esc(r.q)}" placeholder="SL" oninput="SL.own.recipe[${k}].q=this.value;ownCost()"><button type="button" class="mini-btn" onclick="SL.own.recipe.splice(${k},1);U.sheet=ownItemSheet;render()" aria-label="Bỏ">${ic.x(14)}</button></div></div>`).join('')
    +`<button type="button" class="ghost" onclick="SL.own.recipe.push({m:S.materials[0].id,q:''});render()">${ic.plus(16)} Thêm nguyên liệu</button>`
    :'<div class="note">Kho chưa có nguyên liệu. Món vẫn tạo được nhưng app sẽ không trừ kho.</div>'}
  <div class="sl-money" id="ownCost"><div><span>Giá vốn nguyên liệu / món</span><b>${money(cost)}</b></div>${Number(d.price)?`<div><span>Lãi / món (chưa tính công)</span><b>${money(Number(d.price)-cost)}</b></div>`:''}</div>
  <label class="chk"><input type="checkbox" ${d.save?'checked':''} onchange="SL.own.save=this.checked;render()"> Lưu thành thành phẩm để bán lại sau</label>
  ${d.save?`<div class="f"><label>Thời gian làm 1 món (phút)</label><input class="in" type="number" min="0" value="${esc(d.minutes)}" placeholder="VD: 45" oninput="SL.own.minutes=this.value"></div>`:''}
  <button class="primary" onclick="saveOwnItem()">${ic.check(18)} ${d.i!=null?'Lưu':'Thêm vào đơn'}</button>
  ${d.i!=null?`<button class="del" onclick="SL.f.own.splice(${d.i},1);closeSheet()">Bỏ món này</button>`:''}`;
}
function ownCost(){const el=$('#ownCost'); if(!el) return; const d=SL.own, c=d.recipe.reduce((t,r)=>t+(mat(r.m)?.price||0)*(Number(r.q)||0),0);
  el.innerHTML=`<div><span>Giá vốn nguyên liệu / món</span><b>${money(c)}</b></div>${Number(d.price)?`<div><span>Lãi / món (chưa tính công)</span><b>${money(Number(d.price)-c)}</b></div>`:''}`;}
function saveOwnItem(){
  const d=SL.own, name=d.name.trim(), price=Math.max(0,parseInt(d.price,10)||0), qty=Math.min(999,Math.max(1,parseInt(d.qty,10)||1));
  if(!name) return toast('Nhập tên món');
  const recipe=d.recipe.map(r=>({m:r.m,q:Number(r.q)})).filter(r=>r.m&&r.q>0);
  const item={name, price, qty, recipe, save:d.save, minutes:d.save?Math.max(0,parseInt(d.minutes,10)||0):0};
  if(d.i!=null) SL.f.own[d.i]=item; else SL.f.own.push(item);
  closeSheet();
}

/* ---------------- nhắc giao hàng: danh sách + bật thông báo ---------------- */
const icBell = s => I('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/>', s);
function openDue(){ sheet(dueSheet); pushState().then(()=>{ if(U.sheet===dueSheet) render(); }); }
function dueSheet(){
  const g=dueGroups(), row=o=>`<button class="due-row" onclick="closeSheet();openOrder('${o.id}')"><b>#${o.num} · ${esc(o.customer||'Khách lẻ')}</b><span>${esc(dueLabel(o))}</span><small>${esc(o.items.map(i=>`${i.qty} × ${i.name}`).join(', '))}</small><em class="sl-st ${O_ST[o.status][1]}">${O_ST[o.status][0]}</em></button>`;
  const grp=(t,l,cls='')=>l.length?`<div class="sl-h ${cls}">${t} · ${l.length}</div>${l.map(row).join('')}`:'';
  const P=SL.push||{};
  return `<h2>Nhắc giao hàng</h2><div class="lead">Đơn chưa gửi có hẹn ngày giao. App nhắc trước 1 ngày và sáng ngày giao.</div>
  ${grp('Quá hẹn',g.late,'warn')}${grp('Hôm nay',g.today)}${grp('Ngày mai',g.tomorrow)}${grp('7 ngày tới',g.week)}
  ${!g.late.length&&!g.today.length&&!g.tomorrow.length&&!g.week.length?'<div class="empty" style="padding:18px 0">Chưa có đơn nào hẹn giao trong 7 ngày tới.</div>':''}
  <div class="sl-h">Thông báo trên máy này</div>
  <div class="push-box">${P.state==='on'?`<b>${ic.check(16)} Đang bật</b><span>Mỗi sáng 7:00 máy này nhận thông báo các đơn giao hôm nay và ngày mai.</span>
      <div class="f2"><button class="ghost" onclick="pushTest(this)">Gửi thử</button><button class="ghost" onclick="pushOff(this)">Tắt</button></div>`
    :P.state==='denied'?`<b>Máy này đang chặn thông báo</b><span>Mở cài đặt của trình duyệt (hoặc Cài đặt → Thông báo trên iPhone), cho phép thông báo cho Crevia rồi mở lại trang này.</span>`
    :P.state==='ios'?`<b>Cần thêm app vào màn hình chính</b><span>Trên iPhone, thông báo chỉ chạy khi mở Crevia từ màn hình chính: bấm nút Chia sẻ trong Safari → "Thêm vào MH chính", rồi mở app từ biểu tượng đó và bật ở đây.</span>`
    :P.state==='unsupported'?`<b>Trình duyệt này chưa hỗ trợ thông báo</b><span>Dùng Chrome (Android, máy tính) hoặc Safari trên iPhone đã thêm vào màn hình chính.</span>`
    :`<span>Nhận thông báo ngay cả khi không mở app.</span><button class="primary" onclick="pushOn(this)">${icBell(18)} Bật thông báo trên máy này</button>`}</div>`;
}
const b64u = s => { const p='='.repeat((4-s.length%4)%4), r=atob((s+p).replace(/-/g,'+').replace(/_/g,'/')); return Uint8Array.from(r,c=>c.charCodeAt(0)); };
async function pushState(){
  const ios=/iP(hone|ad|od)/.test(navigator.userAgent)&&!(matchMedia('(display-mode: standalone)').matches||navigator.standalone);
  if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)) SL.push={state:ios?'ios':'unsupported'};
  else if(Notification.permission==='denied') SL.push={state:'denied'};
  else { const reg=await navigator.serviceWorker.getRegistration(); const sub=reg&&await reg.pushManager.getSubscription(); SL.push={state:sub&&Notification.permission==='granted'?'on':'off'}; }
  return SL.push;
}
async function pushOn(btn){btn.disabled=true;
  try{
    if(await Notification.requestPermission()!=='granted'){ await pushState(); render(); return; }
    const reg=await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
    const {key}=await api('GET','/api/push/key');
    const sub=await reg.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:b64u(key)});
    await api('POST','/api/push/subscribe',sub.toJSON()); toast('Đã bật thông báo nhắc giao hàng');
  }catch(e){ toast('Chưa bật được thông báo: '+e.message); }
  await pushState(); render();
}
async function pushOff(btn){btn.disabled=true;
  const reg=await navigator.serviceWorker.getRegistration(), sub=reg&&await reg.pushManager.getSubscription();
  if(sub){ await api('POST','/api/push/unsubscribe',{endpoint:sub.endpoint}).catch(()=>{}); await sub.unsubscribe(); }
  toast('Đã tắt thông báo trên máy này'); await pushState(); render();
}
async function pushTest(btn){btn.disabled=true; await act(async()=>{const r=await api('POST','/api/push/test'); if(!r.sent) throw new Error('Không gửi được tới máy này, thử tắt rồi bật lại');},'Đã gửi thử, kiểm tra thông báo trên máy'); btn.disabled=false;}

/* ---------------- chi tiết đơn ---------------- */
function openOrder(id){U.anim=true;U.page=()=>orderPage(id);render()}
function nextStep(o){
  const w=owedOf(o);
  if(o.status==='cho'){const a=Math.min(w,upfront(o)); return {label:o.deposit?`Đã nhận cọc ${money(a)}`:o.pay==='cash'?`Đã nhận tiền mặt ${money(a)}`:`Đã nhận ${money(a)}`, qr:o.deposit||o.pay==='ck'?a:0, qrLabel:o.deposit?`Tiền cọc ${o.deposit}%`:'Khách cần chuyển'};}
  if(o.status==='lam') return {label:'Làm xong, chuyển sang chờ gửi'};
  if(o.status==='da'){
    if(w>0&&o.pay==='ck') return {label:`Đã nhận ${money(w)} & gửi hàng`, qr:w, qrLabel:'Phần còn lại khách cần chuyển', track:true};
    if(w>0&&o.pay==='cash') return {label:'Đã nhận tiền mặt & giao', track:true};
    return {label:o.pay==='cod'&&w>0?`Đã gửi, thu hộ ${money(w)}`:'Đã gửi hàng', track:true};
  }
  if(o.status==='gui'&&w>0) return {label:o.pay==='cod'?`Đã nhận tiền thu hộ ${money(w)}`:`Đã nhận ${money(w)}`};
  return null;
}
function orderPage(id){
  const o=(S.orders||[]).find(x=>x.id===id); if(!o){U.page=null;return ''}
  const [lb,cls]=O_ST[o.status], nx=o.status==='huy'?null:nextStep(o), w=owedOf(o), pay=S.payment||{};
  const lv={cho:0,lam:1,da:2,gui:3,huy:-1}[o.status];
  const steps=o.kind==='custom'?[['Nhận đơn, chờ cọc',0],['Đang làm',1],['Làm xong, chờ gửi',2],['Đã gửi',3]]:[['Tạo đơn, giữ hàng',0],['Nhận tiền / chọn COD',2],['Đã gửi',3]];
  const post=(S.posts||[]).find(p=>p.id===o.idea), url=webUrl(o.profile_url);
  return `<div class="page"><div class="topbar"><button class="icon-btn" onclick="U.page=null;render()" aria-label="Quay lại">${ic.back(20)}</button><h1>Đơn #${o.num}</h1><span class="sl-st ${cls}">${lb}</span></div>
  <div class="sl-form">
    ${nx?.qr?`<div class="sl-qr">${pay.qr?`<img src="${esc(pay.qr)}" alt="Mã QR chuyển khoản">`:`<div class="sl-qr-empty">${icQr(36)}<span>${isOwner()?'Chưa có ảnh QR':'Chủ xưởng chưa thêm QR'}</span>${isOwner()?`<button class="mini-btn" onclick="openPaymentForm()">Thêm ảnh QR</button>`:''}</div>`}
      <small>${nx.qrLabel}</small><b>${money(nx.qr)}</b><div class="sl-hint">Nội dung chuyển khoản: <b>${esc(transferNote(o))}</b>${pay.bank?` · ${esc(pay.bank)} ${esc(pay.account)}`:''}</div>
      <div class="f2"><button class="ghost" onclick="shareQr('${o.id}',${nx.qr})">${icShare(16)} Gửi QR cho khách</button><button class="ghost" onclick="copyBank('${o.id}',${nx.qr})">${icCopy(16)} Chép số tài khoản</button></div></div>`:''}
    <div class="sl-money"><div><span>Khách trả</span><b>${money(o.total)}</b></div>${o.discount?`<div><span>Đã giảm</span><b>${money(o.discount)}</b></div>`:''}
      <div><span>Đã nhận</span><b>${money(o.paid)}</b></div><div class="big"><span>Còn lại</span><b class="${w?'warn':''}">${money(w)}</b></div>
      <div class="sl-hint">${o.deposit?`Cọc ${o.deposit}% (chuyển khoản) · còn lại ${PAYN[o.pay].toLowerCase()}`:PAYN[o.pay]}${o.payments.length?' · '+o.payments.map(p=>`${moneyShort(p.amount)} ${shortAgo(p.ts)}`).join(', '):''}</div></div>

    <div class="sl-h">Món ${o.kind==='custom'?'<span class="sl-tag">Đặt làm</span>':''}</div>
    ${o.items.map(i=>`<div class="sl-line"><span>${i.qty} × ${esc(i.name)}${i.own?' <span class="sl-tag">món riêng</span>':''}</span><b>${money(i.qty*i.price)}</b></div>`).join('')}
    ${o.note?`<div class="note"><b>Yêu cầu riêng:</b> ${esc(o.note)}${o.ready_by?` · hẹn xong ${esc(o.ready_by)}`:''}</div>`:''}

    <div class="sl-h">Khách <a class="sl-edit" onclick="openOrderEdit('${o.id}')">Sửa</a></div>
    <div class="sl-cust"><b>${esc(o.customer||'Khách lẻ')}</b> · ${esc(o.channel)}
      ${o.phone?`<div><a href="${esc(telHref(o.phone))}">${ic.phone(14)} ${esc(o.phone)}</a></div>`:''}
      ${o.address?`<div>${ic.pin(14)} ${esc(o.address)}</div>`:''}
      ${url?`<div><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">Trang của khách ↗</a></div>`:''}
      ${post?`<div class="sl-hint">Xem bài: ${esc(post.title)}</div>`:''}
      <div class="sl-hint">${esc(o.carrier)} · ${o.deliver_date?`giao ${esc(dueLabel(o))}`:esc(o.deliver_by)}${o.ship_payer==='shop'?' · shop chịu ship':''}${o.track?` · mã ${esc(o.track)}`:''}</div></div>
    ${nx?.track?`<div class="f" style="margin-top:10px"><label>Mã vận đơn (nếu có)</label><input class="in" id="trackIn" maxlength="60" value="${esc(o.track)}" placeholder="VD: GHTK123456"></div>`:''}

    <div class="sl-h">Tiến độ</div>
    <div class="sl-steps">${steps.map(([l,i])=>`<div class="${i<=lv?'on':''}"><i></i>${l}</div>`).join('')}${o.status==='huy'?'<div><i></i>Đã hủy</div>':''}</div>
    ${nx?`<button class="primary" onclick="advanceOrder(this,'${o.id}','${o.status}')">${ic.check(18)} ${nx.label}</button>`:''}
    ${['cho','lam','da'].includes(o.status)?`<button class="del" onclick="cancelOrder('${o.id}')">Hủy đơn</button>`:''}
  </div></div>`;
}
async function advanceOrder(btn,id,from){btn.disabled=true;
  const track=$('#trackIn')?.value||undefined;
  if(!await act(()=>api('POST',`/api/orders/${id}/advance`,{from,track}),'Đã cập nhật đơn')) btn.disabled=false;
}
function cancelOrder(id){if(!confirm('Hủy đơn này? Hàng đang giữ sẽ trả lại kho. Tiền đã nhận (nếu có) bạn tự hoàn cho khách.'))return; act(()=>api('POST',`/api/orders/${id}/cancel`),'Đã hủy đơn')}
function qrText(o,amt){const p=S.payment||{};return `Đơn #${o.num}: ${money(amt)}\nNội dung chuyển khoản: ${transferNote(o)}${p.bank?`\n${p.bank} · ${p.account}${p.holder?` · ${p.holder}`:''}`:''}`}
async function shareQr(id,amt){
  const o=S.orders.find(x=>x.id===id), text=qrText(o,amt), q=S.payment?.qr;
  try{
    let files;
    if(q&&navigator.canShare){const b=await (await fetch(q)).blob();const f=new File([b],`qr-don-${o.num}.${b.type.split('/')[1]||'png'}`,{type:b.type});if(navigator.canShare({files:[f]}))files=[f];}
    if(navigator.share){await navigator.share(files?{text,files}:{text});return;}
  }catch(e){if(e.name==='AbortError')return;}
  copyText(text,'Máy này chưa chia sẻ ảnh trực tiếp được. Đã sao chép số tiền và nội dung, gửi kèm ảnh QR cho khách.');
}
function copyBank(id,amt){const p=S.payment||{}; if(!p.account) return toast(isOwner()?'Chưa có số tài khoản. Bấm biểu tượng QR ở trang Bán hàng để thêm.':'Chủ xưởng chưa thêm số tài khoản.');
  copyText(qrText(S.orders.find(x=>x.id===id),amt),'Đã chép số tài khoản, số tiền và nội dung chuyển khoản')}

function openOrderEdit(id){const o=S.orders.find(x=>x.id===id);
  sheet(()=>`<h2>Sửa thông tin đơn #${o.num}</h2><div class="lead">Món và số tiền không sửa được sau khi tạo đơn. Cần đổi món thì hủy đơn và tạo đơn mới.</div>
  <form onsubmit="saveOrderEdit(event,'${id}')">
    <div class="f2"><div class="f"><label>Tên khách</label><input class="in" name="customer" maxlength="80" value="${esc(o.customer)}"></div><div class="f"><label>Số điện thoại</label><input class="in" name="phone" type="tel" maxlength="20" value="${esc(o.phone)}"></div></div>
    <div class="f"><label>Địa chỉ giao</label><input class="in" name="address" maxlength="300" value="${esc(o.address)}"></div>
    <div class="f"><label>Link trang khách</label><input class="in" name="profile_url" type="url" maxlength="300" value="${esc(o.profile_url)}"></div>
    <div class="f2"><div class="f"><label>Đơn vị giao</label><select class="in" name="carrier">${CARRIERS.map(c=>`<option ${c===o.carrier?'selected':''}>${c}</option>`).join('')}</select></div>
      <div class="f"><label>Ngày giao</label><input class="in" name="deliver_date" type="date" value="${esc(o.deliver_date||'')}"></div></div>
    <div class="f"><label>Khung giờ giao</label><select class="in" name="deliver_slot"><option value="">Giờ nào cũng được</option>${Object.entries(SLOTS).map(([k,l])=>`<option value="${k}" ${o.deliver_slot===k?'selected':''}>${l}</option>`).join('')}</select></div>
    <div class="f"><label>Mã vận đơn</label><input class="in" name="track" maxlength="60" value="${esc(o.track)}"></div>
    ${o.kind==='custom'?`<div class="f"><label>Yêu cầu riêng</label><textarea class="in" name="note" rows="2" maxlength="500">${esc(o.note)}</textarea></div><div class="f"><label>Hẹn xong</label><input class="in" name="ready_by" maxlength="40" value="${esc(o.ready_by)}"></div>`:''}
    <button class="primary">${ic.check(18)} Lưu</button></form>`)}
async function saveOrderEdit(e,id){e.preventDefault();const form=e.target,b=Object.fromEntries(new FormData(form));
  if(!b.deliver_date) b.deliver_slot=''; b.deliver_by=b.deliver_date?dueLabel(b,false,true):(S.orders.find(x=>x.id===id).deliver_date?'Sớm nhất':S.orders.find(x=>x.id===id).deliver_by);
  await submitting(form,async()=>{ if(await act(()=>api('PUT',`/api/orders/${id}`,b),'Đã lưu')) closeSheet(); });}

/* ---------------- mã QR nhận tiền của shop (chủ xưởng) ---------------- */
function openPaymentForm(){const p=S.payment||{};
  sheet(()=>`<h2>Mã QR nhận tiền</h2><div class="lead">Tải ảnh QR tĩnh từ app ngân hàng của bạn. Khách quét rồi tự nhập số tiền; app hiện sẵn số tiền và nội dung chuyển khoản để bạn gửi kèm.</div>
  <form onsubmit="savePayment(event)">
    ${uploader('Ảnh mã QR','Chụp màn hình QR trong app ngân hàng',p.qr,'▦')}
    <div class="f2"><div class="f"><label>Ngân hàng</label><input class="in" name="bank" maxlength="60" value="${esc(p.bank)}" placeholder="VD: Vietcombank"></div>
      <div class="f"><label>Số tài khoản</label><input class="in" name="account" maxlength="30" inputmode="numeric" value="${esc(p.account)}"></div></div>
    <div class="f"><label>Chủ tài khoản</label><input class="in" name="holder" maxlength="80" value="${esc(p.holder)}" placeholder="VD: NGUYEN THI MAI"></div>
    <div class="f"><label>Mã đầu nội dung chuyển khoản</label><input class="in" name="prefix" maxlength="8" value="${esc(p.prefix)}" placeholder="VD: ALL → nội dung &quot;ALL 1027&quot;"></div>
    <button class="primary">${ic.check(18)} Lưu</button></form>`)}
async function savePayment(e){e.preventDefault();const form=e.target,fd=new FormData(form);
  const b={bank:fd.get('bank'),account:fd.get('account'),holder:fd.get('holder'),prefix:fd.get('prefix'),qr:fd.get('photo')||null};
  await submitting(form,async()=>{ if(await act(()=>api('PUT','/api/payment',b),'Đã lưu mã QR nhận tiền')) closeSheet(); });}

/* ---------------- quyền xem của thành viên (trong form thành viên) ---------------- */
const PERM_LABELS = [['mat','Xem kho nguyên liệu','Số lượng, nơi mua, hóa đơn'],['goods','Xem kho thành phẩm','Tồn theo màu/size, kiểm kho'],
  ['revenue','Xem doanh thu','Tổng tiền thu, giá vốn, lãi. Không bật: vẫn thấy giá từng đơn để thu tiền'],['reports','Xem báo cáo theo kỳ','Lãi lỗ tuần / tháng / quý, tải CSV']];
function permFields(u){
  const p=u?.perms||{mat:true,goods:true,revenue:false,reports:false};
  return `<div class="f" id="permBox"><label>Thành viên này được xem</label>${PERM_LABELS.map(([k,l,s])=>`<label class="toggle sl-perm"><input type="checkbox" name="perm_${k}" ${p[k]?'checked':''}><span></span><div><b>${l}</b><small>${s}</small></div></label>`).join('')}</div>`;
}
