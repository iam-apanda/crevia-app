/* =========================================================
   LÃI LỖ + ĐỊNH GIÁ
   • Bán hàng › Lãi lỗ: lãi theo tuần / tháng / quý, so với kỳ trước, tiền đi đâu, lãi theo món, chi phí cố định,
     theo kênh, khoản chi, tải CSV. Cần quyền "Xem báo cáo theo kỳ".
   • Định giá & dự báo lãi (trang riêng): một món hoặc set quà, giá theo từng kênh, điểm hòa vốn. Cần quyền "Xem doanh thu".
   Báo cáo chỉ tải CSV về máy, app không tự gửi đi đâu.
   ========================================================= */
const FN = {period:'m', data:null, loading:false, err:null};
const EXP_CATS = ['Quảng cáo','Bao bì','Ship','Dụng cụ','Phí sàn / khác'];
const tzNow = () => -new Date().getTimezoneOffset();
const pctTxt = (a,b) => b ? `${a>=b?'+':'−'}${Math.abs(Math.round((a-b)/Math.abs(b)*100))}%` : '';
// Lãi có thể âm nên so lãi bằng số tiền; doanh thu so bằng % khi kỳ trước có doanh thu
const cmpLine = (s,p) => { const d=s.profit-p.profit; return `Lãi ${d>=0?'tăng':'giảm'} ${money(Math.abs(d))}${p.rev?`, doanh thu ${pctTxt(s.rev,p.rev)}`:''}`; };
const dateVi = ts => new Date(ts).toLocaleDateString('vi-VN',{day:'numeric',month:'numeric'});

async function fnLoad(){
  if(FN.loading) return; FN.loading=true;
  try{ FN.data = await api('GET',`/api/finance?period=${FN.period}&tz=${tzNow()}`); FN.err=null; }
  catch(e){ FN.err=e.message; }
  finally{ FN.loading=false; if(U.view==='sales'&&SL.tab==='pl') render(); }
}
// Ghi xong thì tải lại cả dữ liệu chung lẫn báo cáo
async function fnAct(fn,msg){ const ok=await act(fn,msg); if(ok) await fnLoad(); return ok; }
function fnPeriod(p){ FN.period=p; FN.data=null; render(); }

function salesTabs(){
  if(!can('reports')) return '';
  const t=SL.tab||'orders';
  return `<div class="seg" role="tablist">${[['orders','Đơn hàng'],['pl','Lãi lỗ']].map(([k,l])=>`<button role="tab" aria-selected="${t===k}" class="${t===k?'on':''}" onclick="SL.tab='${k}';${k==='pl'?'FN.data=null;':''}render();$('#sc').scrollTop=0">${l}</button>`).join('')}</div>`;
}

// Danh sách trong Lãi lỗ, lọc theo ô tìm kiếm
function fixedRows(){
  const q=qOf('fix'), fs=FN.data.fixed.filter(f=>hit(q,f.name,f.amount,'ngày '+f.day));
  return fs.length?`<div class="fn-list">${fs.map(f=>`<button onclick="openFixedForm('${f.id}')"><span>${esc(f.name)}<small>ngày ${f.day} hằng tháng</small></span><b>${money(f.amount)}</b></button>`).join('')}</div>`:noHit(q);
}
function expenseRows(){
  const q=qOf('exp'), es=FN.data.expenses.filter(e=>hit(q,e.note,e.category,dateVi(e.ts),e.amount,e.auto?'app tự ghi':''));
  const sum=es.reduce((t,e)=>t+e.amount,0);
  return es.length?`${q?`<div class="sl-hint" style="padding:0 16px 4px">${es.length} khoản · ${money(sum)}</div>`:''}<div class="fn-list">${es.map(e=>`<button onclick="delExpense('${e.id}',${e.auto})"><span>${esc(e.note||e.category)}<small>${esc(e.category)} · ${dateVi(e.ts)}${e.auto?' · app tự ghi':''}</small></span><b>${money(e.amount)}</b></button>`).join('')}</div>`:noHit(q);
}
function vPL(){
  const d=FN.data;
  if(!d||d.period!==FN.period){ if(!FN.err) fnLoad(); return `<div class="empty">${FN.err?esc(FN.err):'Đang tính lãi lỗ…'}</div>`; }
  const s=d.summary, m=s.rev?Math.round(s.profit/s.rev*100):0, tMax=Math.max(1,...d.trend.map(t=>t.rev));
  const per=[['w','Tuần này'],['m',d.period==='m'?d.label:'Tháng này'],['q',d.period==='q'?d.label:'Quý này'],['y','Cả năm']];
  const worst=d.products.length>1?d.products[d.products.length-1]:null;
  const share=(v)=>s.rev?Math.max(2,Math.min(100,Math.round(Math.abs(v)/s.rev*100))):2;
  return `<div class="chips">${per.map(([k,l])=>`<button class="chip ${FN.period===k?'on':''}" onclick="fnPeriod('${k}')">${l}</button>`).join('')}</div>
  <div class="fn-grid"><div class="fn-col">
  <div class="box fn-hero"><small>Lãi ${esc(d.label.toLowerCase())}</small><b class="${s.profit<0?'warn':''}">${money(s.profit)}</b>
    <div>Doanh thu ${money(s.rev)} · ${s.orders} đơn${s.rev?` · biên lãi ${m}%`:''}</div>
    ${d.prev.rev||d.prev.profit?`<div class="fn-cmp">${cmpLine(s,d.prev)} so với ${esc(d.prevLabel)}</div>`:`<div class="fn-cmp">Chưa có số liệu ${esc(d.prevLabel)} để so sánh</div>`}
    <div class="fn-trend ${d.trend.length>7?'many':''}">${d.trend.map(t=>`<div><span>${t.rev?moneyShort(t.rev):''}</span><i class="${t.cur?'cur':''}" style="height:${Math.max(3,Math.round(t.rev/tMax*64))}px"></i><small>${t.label}</small></div>`).join('')}</div></div>

  <div class="sl-h" style="margin:18px 16px 6px">Tiền đi đâu</div>
  <div class="fn-rows">${d.rows.map(r=>`<div><span>${r.label}</span><b>${r.key==='rev'||!r.amount?'':'−'}${money(r.amount)}</b><i><u class="${r.key==='rev'?'rev':''}" style="width:${share(r.amount)}%"></u></i></div>`).join('')}
    <div class="tot"><span>Còn lại (lãi)</span><b class="${s.profit<0?'warn':'blue'}">${money(s.profit)}</b></div></div>
  <div class="sl-hint" style="padding:0 16px">Doanh thu tính theo đơn tạo trong kỳ, trừ đơn hủy. Giá vốn là giá nguyên liệu lúc tạo đơn.</div>

  <div class="sl-h" style="margin:22px 16px 6px">Lãi theo từng món</div>
  ${d.products.length?`<div class="fn-table"><div class="th"><span>Món</span><span>Bán</span><span>Doanh thu</span><span>Lãi</span></div>
    ${d.products.map(p=>`<div><span>${esc(p.name)}</span><span>${p.qty}</span><span>${moneyShort(p.rev)}</span><b class="${p.profit<0?'warn':'blue'}">${p.profit<0?'−':''}${moneyShort(Math.abs(p.profit))}</b></div>`).join('')}</div>
    <div class="sl-hint" style="padding:0 16px">Lãi = doanh thu − giá vốn − phần bao bì, ship, quảng cáo chia theo doanh thu từng món.${worst?` ${esc(worst.name)} ${worst.profit<0?'đang lỗ: thử tăng giá hoặc bán kèm trong set.':'lãi thấp nhất kỳ này.'}`:''}</div>`
    :`<div class="empty" style="padding:16px">Chưa có đơn nào trong kỳ.</div>`}
  ${can('revenue')?`<button class="fn-card" onclick="openPricing()"><span class="oi">${icTag(22)}</span><div><b>Định giá & dự báo lãi</b><small>Tính giá bán theo vốn, công, phí từng kênh. Xem bán bao nhiêu thì hòa vốn.</small></div>${ic.arrow(18)}</button>`:''}
  </div><div class="fn-col">

  <div class="fn-revtop"><div><small>Tổng doanh thu ${esc(d.label.toLowerCase())}</small><b>${money(s.rev)}</b></div>
    <span>${s.orders} đơn${s.orders?` · TB ${moneyShort(Math.round(s.rev/s.orders))}/đơn`:''}${d.prev.rev?`<br>${esc(d.prevLabel)} ${moneyShort(d.prev.rev)} (${pctTxt(s.rev,d.prev.rev)})`:''}</span></div>
  <div class="sl-h" style="margin:22px 16px 6px">Chi phí cố định <span class="muted" style="font-weight:500;font-size:13px">${money(d.fixedMonthly)}/tháng</span><a class="sl-edit" onclick="openCsvImport('fixed')">Nhập CSV</a><a class="sl-edit" style="margin-left:12px" onclick="openFixedForm()">+ Thêm</a></div>
  ${d.fixed.length?`${searchBar('fix','Tìm khoản chi phí cố định…','fixList','fixedRows')}<div id="fixList">${fixedRows()}</div>
    <div class="sl-hint" style="padding:0 16px">Kỳ này tính ${money(s.fixed)} (${d.period==='w'?'7/30 tháng':d.period==='q'?'3 tháng':d.period==='y'?`${d.months} tháng tính đến tháng này`:'1 tháng'}).</div>`
    :`<div class="sl-hint" style="padding:0 16px">Tiền chỗ làm, điện nước, phần mềm… trả hằng tháng. Thêm vào để lãi sát thực tế hơn.</div>`}

  ${d.channels.length?`<div class="sl-h" style="margin:22px 16px 6px">Theo kênh</div>
  <div class="fn-list">${d.channels.map(c=>`<div><span>${esc(c.name)}<small>${c.orders} đơn · ${s.rev?Math.round(c.rev/s.rev*100):0}%</small></span><b>${money(c.rev)}</b></div>`).join('')}</div>`:''}

  <div class="sl-h" style="margin:22px 16px 6px">Khoản chi ${esc(d.label.toLowerCase())}<a class="sl-edit" onclick="openCsvImport('expenses')">Nhập CSV</a><a class="sl-edit" style="margin-left:12px" onclick="openExpenseForm()">+ Thêm</a></div>
  ${d.expenses.length?`${searchBar('exp','Tìm ghi chú, loại, ngày, số tiền…','expList','expenseRows')}<div id="expList">${expenseRows()}</div>`
    :`<div class="sl-hint" style="padding:0 16px">Chưa có khoản chi nào trong kỳ.</div>`}

  <div style="padding:18px 16px 30px">
    <a class="ghost" style="display:flex;justify-content:center;gap:8px;text-decoration:none" href="/api/finance/csv?period=${FN.period}&tz=${tzNow()}" download>${ic.download(18)} Tải báo cáo (CSV)</a>
    <div class="sl-hint" style="text-align:center">Mở bằng Excel hoặc Google Sheets. App không tự gửi báo cáo đi đâu.</div></div>
  </div></div>`;
}
const icTag = s => I('<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.5"/>', s);

function openExpenseForm(){
  const today=new Date(); const iso=`${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  sheet(()=>`<h2>Thêm khoản chi</h2><div class="lead">Ship shop chịu và hàng hỏng khi kiểm kho đã được app tự ghi, không cần nhập lại.</div>
  <form onsubmit="saveExpense(event)">
    <div class="f"><label>Loại</label><div class="chips sl-chips" id="expCats">${EXP_CATS.map((c,i)=>`<label class="chip ${i?'':'on'}"><input type="radio" name="category" value="${c}" ${i?'':'checked'} hidden onchange="document.querySelectorAll('#expCats .chip').forEach(x=>x.classList.toggle('on',x.contains(this)))">${c}</label>`).join('')}</div></div>
    <div class="f2"><div class="f"><label>Số tiền (đ)</label><input class="in" name="amount" type="number" min="1" required inputmode="numeric" placeholder="200000"></div>
      <div class="f"><label>Ngày</label><input class="in" name="date" type="date" value="${iso}"></div></div>
    <div class="f"><label>Ghi chú</label><input class="in" name="note" maxlength="200" placeholder="VD: Đẩy video scrunchie TikTok"></div>
    <label class="toggle" style="margin:4px 0 12px"><input type="checkbox" name="recurring" onchange="$('#recDay').style.display=this.checked?'':'none'"><span></span>Lặp lại hằng tháng (chi phí cố định)</label>
    <div class="f" id="recDay" style="display:none"><label>Trả vào ngày</label><input class="in" name="day" type="number" min="1" max="31" value="${today.getDate()}"></div>
    <button class="primary">${ic.check(18)} Lưu khoản chi</button></form>`)}
async function saveExpense(e){e.preventDefault();const form=e.target,fd=new FormData(form);
  const b={category:fd.get('category'),amount:fd.get('amount'),note:fd.get('note'),date:fd.get('date')||undefined,recurring:fd.get('recurring')==='on',day:fd.get('day')};
  await submitting(form,async()=>{ if(await fnAct(()=>api('POST','/api/expenses',b),b.recurring?'Đã thêm vào chi phí cố định':'Đã lưu khoản chi')) closeSheet(); });}
function delExpense(id,auto){
  if(!confirm(auto?'Khoản này app tự ghi (ship shop chịu hoặc hàng hỏng). Vẫn xóa?':'Xóa khoản chi này?')) return;
  fnAct(()=>api('DELETE',`/api/expenses/${id}`),'Đã xóa khoản chi');
}
function openFixedForm(id){
  const f=id?FN.data.fixed.find(x=>x.id===id):null;
  sheet(()=>`<h2>${f?'Sửa':'Thêm'} chi phí cố định</h2><div class="lead">Khoản trả đều mỗi tháng. Báo cáo tuần tính 7/30, báo cáo quý tính 3 tháng.</div>
  <form onsubmit="saveFixed(event,'${id||''}')">
    <div class="f"><label>Tên khoản</label><input class="in" name="name" required maxlength="120" value="${esc(f?.name||'')}" placeholder="VD: Điện, nước, mạng"></div>
    <div class="f2"><div class="f"><label>Số tiền / tháng (đ)</label><input class="in" name="amount" type="number" min="0" required value="${f?.amount??''}"></div>
      <div class="f"><label>Trả vào ngày</label><input class="in" name="day" type="number" min="1" max="31" required value="${f?.day??new Date().getDate()}"></div></div>
    <button class="primary">${ic.check(18)} Lưu</button>${f?`<button type="button" class="del" onclick="delFixed('${id}')">Xóa khoản này</button>`:''}</form>`)}
async function saveFixed(e,id){e.preventDefault();const form=e.target,b=Object.fromEntries(new FormData(form));
  await submitting(form,async()=>{ if(await fnAct(()=>id?api('PUT',`/api/fixed-costs/${id}`,b):api('POST','/api/fixed-costs',b),'Đã lưu chi phí cố định')) closeSheet(); });}
function delFixed(id){if(!confirm('Xóa chi phí cố định này?'))return; fnAct(()=>api('DELETE',`/api/fixed-costs/${id}`),'Đã xóa').then(ok=>ok&&closeSheet())}

/* ---- nhập CSV: chi phí cố định / khoản chi ---- */
const CSV_HELP = {
  fixed: {title:'Nhập chi phí cố định từ file', cols:'ten_khoan, so_tien_thang, ngay_tra', note:'Trùng tên với khoản đã có thì app cập nhật số tiền và ngày trả, không tạo thêm.'},
  expenses: {title:'Nhập khoản chi từ file', cols:'ngay, loai, so_tien, ghi_chu', note:`Loại là một trong: ${EXP_CATS.join(', ')}. Ngày ghi 2026-12-20 hoặc 20/12/2026. Dòng trùng hệt khoản đã có sẽ được bỏ qua.`},
};
function openCsvImport(type){ FN.imp={type, res:null}; sheet(csvSheet); }
function csvSheet(){
  const h=CSV_HELP[FN.imp.type], r=FN.imp.res;
  return `<h2>${h.title}</h2><div class="lead">Tải file mẫu, điền bằng Excel hoặc Google Sheets, lưu dạng <b>CSV (UTF-8)</b> rồi chọn file ở đây.</div>
  <div class="f"><label>Các cột</label><div class="sl-hint" style="margin:0">${h.cols}. ${h.note} Số tiền ghi 1200000, 1.200.000 hay 1.200.000đ đều được.</div></div>
  <a class="ghost" style="display:flex;justify-content:center;gap:8px;text-decoration:none" href="/api/finance/template?type=${FN.imp.type}" download>${ic.download(18)} Tải file mẫu</a>
  <label class="upl" style="margin-top:10px"><div class="pv">${ic.file(24)}</div><span>Chọn file .csv đã điền<small>App kiểm tra từng dòng trước khi lưu</small></span><input type="file" accept=".csv,text/csv" hidden onchange="csvUpload(this)"></label>
  ${r?`<div class="box" style="margin:12px 0 0"><b>${r.added?`Đã thêm ${r.added} dòng`:'Không thêm dòng nào'}${r.updated?`, cập nhật ${r.updated} khoản`:''}.</b>
    ${r.skipped.length?`<div class="sl-hint">Bỏ qua ${r.skipped.length} dòng:</div><ul class="csv-skip">${r.skipped.slice(0,20).map(x=>`<li>Dòng ${x.line}: ${esc(x.reason)}</li>`).join('')}${r.skipped.length>20?`<li>… và ${r.skipped.length-20} dòng nữa</li>`:''}</ul>`:''}</div>`:''}`;
}
function csvUpload(input){
  const f=input.files[0]; if(!f) return; if(f.size>500000) return toast('File quá lớn (tối đa 500KB)');
  const rd=new FileReader();
  rd.onload=async()=>{ const path=FN.imp.type==='fixed'?'/api/fixed-costs/import':'/api/expenses/import';
    await fnAct(async()=>{ FN.imp.res=await api('POST',path,{csv:String(rd.result), tz:tzNow()}); }, null);
    if(U.sheet===csvSheet) render(); };
  rd.readAsText(f,'utf-8');
}

/* =========================================================
   ĐỊNH GIÁ & DỰ BÁO LÃI
   ========================================================= */
const PR_CH = [['direct','Bán trực tiếp'],['social','Instagram / Facebook'],['tts','TikTok Shop'],['shopee','Shopee']];
let PR = null;
function openPricing(pid){
  const c=S.pricing||{rate:40000,margin:30,fees:{direct:0,social:0,tts:8,shopee:10},setBox:25000,setMins:10};
  const p=prod(pid)||S.products[0];
  PR={mode:'one', pid:p?.id, ch:'direct', mins:p?.minutes||0, qty:20, ads:0, setName:'Set quà', setQty:{}, rate:c.rate, margin:c.margin, fees:{...c.fees}, setBox:c.setBox, setMins:c.setMins};
  U.anim=true; U.sheet=null; U.page=pricingPage; render();
}
function prSet(k,v){ PR[k]=v; render(); }
// Phần chi phí cố định của món: theo tỷ lệ doanh thu 30 ngày qua (chưa bán gì thì chia đều)
function fixedShare(ids){
  const since=Date.now()-30*DAY, rev={}; let tot=0;
  for(const o of S.orders||[]) if(o.status!=='huy'&&o.created>=since) for(const i of o.items){ rev[i.p]=(rev[i.p]||0)+i.qty*i.price; tot+=i.qty*i.price; }
  if(!tot) return {share:ids.length/Math.max(1,S.products.length), basis:'chia đều cho các món (chưa có đơn 30 ngày qua)'};
  const r=ids.reduce((t,id)=>t+(rev[id]||0),0)/tot;
  return {share:r, basis:'theo doanh thu 30 ngày qua'};
}
function pricingCalc(){
  const set=PR.mode==='set'; let nl=0, bb=0, mins=0, retail=0, ids=[], name, cur;
  if(set){
    for(const [id,q] of Object.entries(PR.setQty)){ const p=prod(id); if(!p||!q) continue; nl+=cost(p)*q; bb+=(p.pack||0)*q; mins+=p.minutes*q; retail+=p.price*q; ids.push(id); }
    if(ids.length){ bb+=PR.setBox; mins+=PR.setMins; }
    name=PR.setName||'Set quà'; cur=retail;
  } else { const p=prod(PR.pid); if(!p) return null; nl=cost(p); bb=p.pack||0; mins=PR.mins; name=p.name; cur=p.price; ids=[p.id]; }
  const labor=mins/60*PR.rate, c=nl+bb+labor;
  const priceFor=fee=>Math.ceil(c/Math.max(.15,1-(fee+PR.margin)/100)/5000)*5000;
  const fee=PR.fees[PR.ch]||0, sug=priceFor(fee);
  const fs=fixedShare(ids), fixed=Math.round((S.fixedMonthly||0)*fs.share/1000)*1000;
  const contrib=pr=>pr*(1-fee/100)-c, month=pr=>Math.round(contrib(pr)*PR.qty-fixed-PR.ads);
  const be=contrib(sug)>0?Math.ceil((fixed+PR.ads)/contrib(sug)):null;
  return {set, nl, bb, mins, labor, c, priceFor, fee, sug, fixed, fs, contrib, month, be, retail, name, cur, ids};
}
const prRange = (k,label,min,max,step,fmt) => `<div class="f fn-range"><label>${label} <b id="pr_${k}">${fmt(PR[k])}</b></label>
  <input type="range" min="${min}" max="${max}" step="${step}" value="${PR[k]}" oninput="$('#pr_${k}').textContent=(${fmt.toString()})(+this.value)" onchange="prSet('${k}',+this.value)"></div>`;
function pricingPage(){
  const R=pricingCalc(), set=PR.mode==='set';
  const head=`<div class="topbar"><button class="icon-btn" onclick="U.page=null;render()" aria-label="Quay lại">${ic.back(20)}</button><h1>Định giá & dự báo lãi</h1></div>`;
  if(!S.products.length) return `<div class="page">${head}<div class="empty">Chưa có thành phẩm để định giá.</div></div>`;
  const unit=set?'set':'món';
  let hero;
  if(set) hero=R.retail?`Mua lẻ ${money(R.retail)}${R.retail>R.sug?` · khách tiết kiệm ${money(R.retail-R.sug)}`:R.retail===R.sug?' · bằng giá mua lẻ, khách chưa được lợi gì khi mua set':' · giá set cao hơn mua lẻ, nên bớt lãi hoặc đổi món'}`:'Chọn món cho set';
  else { const d=R.cur?Math.round((R.sug-R.cur)/R.cur*100):100; hero=R.cur?`Đang bán ${money(R.cur)} · ${Math.abs(d)<5?'giá hiện tại đã hợp lý':d>0?`thấp hơn gợi ý ${d}%`:`cao hơn gợi ý ${-d}%`}`:'Chưa đặt giá bán'; }
  const beMax=Math.max(10,(R.be||0)*1.25,PR.qty*1.25);
  return `<div class="page wide">${head}<div class="sl-form pr-grid"><div class="pr-a">
    <div class="seg" style="margin:0 0 12px">${[['one','Một món'],['set','Set quà / combo']].map(([k,l])=>`<button class="${PR.mode===k?'on':''}" onclick="prSet('mode','${k}')">${l}</button>`).join('')}</div>
    ${set?`<div class="f"><label>Tên set</label><input class="in" maxlength="200" value="${esc(PR.setName)}" oninput="PR.setName=this.value"></div>
      ${S.products.filter(making).map(p=>`<div class="sl-step"><span>${esc(p.name)}<small>vốn ${money(cost(p)+(p.pack||0))} · lẻ ${money(p.price)}</small></span>${stepper(`PR.setQty['${p.id}']`,PR.setQty[p.id]||0,0,20)}</div>`).join('')}
      <div class="sl-hint">Cộng thêm hộp quà ${money(PR.setBox)} và ${PR.setMins} phút gói mỗi set.</div>`
    :`<div class="chips sl-chips">${S.products.filter(p=>making(p)||p.id===PR.pid).map(p=>`<button class="chip ${PR.pid===p.id?'on':''}" onclick="PR.pid='${p.id}';PR.mins=${p.minutes};render()">${esc(p.name)}</button>`).join('')}</div>`}

    </div><div class="pr-h"><div class="box fn-hero" style="margin:14px 0 0"><small>Giá gợi ý · ${esc(PR_CH.find(c=>c[0]===PR.ch)[1])}</small><b>${money(R.sug)}</b><div>${hero}</div></div></div>

    <div class="pr-c"><div class="sl-h">Vốn cho 1 ${unit}</div>
    <div class="sl-money" style="margin-top:0"><div><span>Nguyên liệu</span><b>${money(R.nl)}</b></div><div><span>Bao bì</span><b>${money(R.bb)}</b></div>
      <div><span>Công (${R.mins} phút)</span><b>${money(R.labor)}</b></div><div class="big"><span>Tổng vốn</span><b>${money(R.c)}</b></div>
      ${!set&&!prod(PR.pid)?.pack?`<div class="sl-hint">Chưa nhập bao bì cho món này. Sửa thành phẩm để thêm.</div>`:''}</div>
    ${set?'':prRange('mins','Thời gian làm (phút)',5,300,5,v=>v+' phút')}
    ${prRange('rate','Giá công / giờ',10000,200000,5000,v=>Math.round(v).toLocaleString('vi-VN')+'đ')}
    ${prRange('margin','Lãi mong muốn',0,70,5,v=>v+'%')}

    <div class="sl-h">Giá theo kênh <span class="muted" style="font-weight:500;font-size:12.5px">phí % sửa được</span></div>
    <div class="fn-ch">${PR_CH.map(([k,l])=>{const pr=R.priceFor(PR.fees[k]||0);return `<div class="${PR.ch===k?'on':''}" onclick="if(event.target.tagName!=='INPUT')prSet('ch','${k}')">
      <span>${l}</span><label>phí <input type="number" min="0" max="90" value="${PR.fees[k]||0}" onchange="PR.fees['${k}']=Math.min(90,Math.max(0,+this.value||0));render()">%</label>
      <b>${money(pr)}<small>nhận ${money(pr*(1-(PR.fees[k]||0)/100))}</small></b></div>`}).join('')}</div>
    <div class="sl-hint">Phí mặc định chỉ là số mẫu, chưa phải phí thật của sàn. Kiểm tra phí sàn hiện tại rồi sửa lại.</div>

    </div><div class="pr-f"><div class="sl-h">Dự báo 1 tháng</div>
    ${prRange('qty',`Bán được (${unit}/tháng)`,0,300,1,v=>v)}
    ${prRange('ads','Quảng cáo / tháng',0,5000000,50000,v=>Math.round(v).toLocaleString('vi-VN')+'đ')}
    <div class="sl-money" style="margin-top:0"><div><span>Chi phí cố định phần ${unit} này</span><b>${money(R.fixed)}</b></div>
      <div class="sl-hint">${Math.round(R.fs.share*100)}% của ${money(S.fixedMonthly||0)}/tháng, ${R.fs.basis}.</div></div>
    <div class="sl-h">Lãi dự kiến mỗi tháng <small class="muted" style="font-weight:500">nếu bán ${PR.qty} ${unit}${PR.ads?`, quảng cáo ${moneyShort(PR.ads)}`:''}</small></div>
    <div class="sl-money" style="margin-top:0">
      ${R.cur!==R.sug?`<div><span>${set?`Bán theo giá mua lẻ ${money(R.cur)}`:`Giữ giá hiện tại ${money(R.cur)}`}</span><b class="${R.month(R.cur)<0?'warn':''}">${money(R.month(R.cur))}</b></div>`:''}
      <div class="big"><span>${R.cur!==R.sug?`Dùng giá gợi ý ${money(R.sug)}`:`Giá ${money(R.sug)} (đang dùng giá gợi ý)`}</span><b class="${R.month(R.sug)<0?'warn':'blue'}">${money(R.month(R.sug))}</b></div>
      <div class="sl-hint">Lãi = doanh thu − vốn − phí kênh − quảng cáo − chi phí cố định phần ${unit} này.</div></div>

    <div class="sl-h">Điểm hòa vốn <span style="margin-left:auto;font-size:14px">${R.be?`${R.be} ${unit}/tháng`:'không hòa vốn'}</span></div>
    <div class="fn-be"><u style="width:${Math.min(100,PR.qty/beMax*100)}%" class="${R.be&&PR.qty>=R.be?'ok':''}"></u>${R.be?`<i style="left:${Math.min(100,R.be/beMax*100)}%"></i>`:''}</div>
    <div class="sl-hint">${!R.be?'Giá này chưa đủ trả vốn và phí. Tăng lãi mong muốn hoặc giảm công.':PR.qty>=R.be?`Bán ${PR.qty} đã vượt điểm hòa vốn ${PR.qty-R.be}. Vạch đen là điểm hòa vốn.`:`Còn thiếu ${R.be-PR.qty} để trả đủ chi phí cố định và quảng cáo. Vạch đen là điểm hòa vốn.`}</div>

    <button class="primary" ${set&&!R.ids.length?'disabled':''} onclick="applyPrice(this)">${ic.check(18)} ${set?`Tạo set này · ${money(R.sug)}`:R.cur===R.sug?`Đang dùng giá ${money(R.sug)}`:`Dùng giá ${money(R.sug)} cho món này`}</button>
    ${isOwner()?`<button class="ghost" onclick="savePricing(this)">Lưu giá công, lãi và phí kênh làm mặc định</button>`:''}
  </div></div></div>`;
}
async function applyPrice(btn){btn.disabled=true;
  const R=pricingCalc();
  if(PR.mode==='set'){
    const items=Object.entries(PR.setQty).filter(([,q])=>q>0).map(([p,qty])=>({p,qty})); let r;
    const ok=await act(async()=>{r=await api('POST','/api/product-sets',{name:PR.setName||'Set quà',price:R.sug,items})},'Đã tạo set, xem trong Kho › Thành phẩm');
    if(ok){U.view='stock';U.kho='goods';openProduct(r.id)} else btn.disabled=false;
    return;
  }
  if(!await act(()=>api('POST',`/api/products/${PR.pid}/price`,{price:R.sug}),`Đã đổi giá thành ${money(R.sug)}`)) btn.disabled=false;
}
function savePricing(btn){btn.disabled=true; act(()=>api('PUT','/api/pricing',{rate:PR.rate,margin:PR.margin,fees:PR.fees}),'Đã lưu cài đặt định giá').finally(()=>btn.disabled=false)}
