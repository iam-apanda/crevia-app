/* =========================================================
   NHÓM KHO: Nguyên liệu chính · Phụ liệu · Thiết bị
   - Phụ liệu chia nhóm con (Phụ liệu may…), mỗi nhóm có % tính trên tiền nguyên liệu chính của món.
   - Thiết bị chia nhóm con (Máy may, Khuôn…), mỗi nhóm có tiền khấu hao cố định mỗi sản phẩm.
   - Thành phẩm tick nhóm phụ liệu / thiết bị nó dùng; máy chủ cộng vào giá vốn.
   ========================================================= */
const KIND_L = {main:'Nguyên liệu chính', acc:'Phụ liệu', equip:'Thiết bị'};
const KIND_HINT = {
  main:'Nhập số chính xác trong công thức thành phẩm, làm xong tự trừ kho.',
  acc:'Không ghi trong công thức. Mỗi nhóm có % tính trên tiền nguyên liệu chính của món. Không tự trừ kho: dùng hết thì bấm − ở nguyên liệu.',
  equip:'Không trừ kho. Mỗi nhóm có tiền khấu hao cố định mỗi sản phẩm, cộng vào giá vốn của món có tick nhóm đó.',
};
const grp = id => (S.matGroups||[]).find(g=>g.id===id);
const groupsOf = k => (S.matGroups||[]).filter(g=>g.kind===k);
const kindOf = m => m.kind||'main';
const rateTxt = g => g.rate==null ? '' : g.kind==='acc' ? `${num(g.rate)}%` : `${money(g.rate)}/sp`;

// Tab loại trong kho nguyên liệu
function mkSeg(){
  const k=U.mk||'main', n=x=>S.materials.filter(m=>kindOf(m)===x).length;
  return `<div class="mk-seg" role="tablist">${Object.entries(KIND_L).map(([x,l])=>`<button role="tab" aria-selected="${k===x}" class="${k===x?'on':''}" onclick="U.mk='${x}';render()">${l}<small>${n(x)}</small></button>`).join('')}</div>
  <div class="mk-bar"><span>${KIND_HINT[k]}</span>
    <span class="mk-act">${k!=='main'?`<a class="link-btn" onclick="openGroups('${k}')">Nhóm & ${k==='acc'?'%':'khấu hao'}</a>`:''}${S.materials.length&&!U.sel?`<a class="link-btn" onclick="selStart()">Chọn nhiều</a><a class="link-btn" onclick="openMove()">Chuyển nhóm</a>`:''}</span></div>
  ${U.sel?`<div class="sel-top"><a class="link-btn" onclick="selAll()">Chọn tất cả đang hiện</a><a class="link-btn" onclick="selNone()">Bỏ chọn</a><a class="link-btn sel-done" onclick="selEnd()">Xong</a></div>`:''}`;
}
// Danh sách phụ liệu / thiết bị chia theo nhóm con
function groupedRows(list, row){
  const k=U.mk, gs=groupsOf(k), out=[];
  for(const g of gs){ const ms=list.filter(m=>m.group===g.id); if(!ms.length) continue;
    out.push(`<div class="grp mk-grp"><span>${esc(g.name)}</span>${U.sel?selGroupLink(ms):rateTxt(g)?`<b>${rateTxt(g)}</b>`:''}</div><div class="dlist">${ms.map(row).join('')}</div>`); }
  const none=list.filter(m=>!grp(m.group));
  if(none.length) out.push(`<div class="grp mk-grp"><span>Chưa có nhóm</span>${U.sel?selGroupLink(none):`<a class="link-btn" onclick="selStart()">Xếp nhóm</a>`}</div><div class="dlist">${none.map(row).join('')}</div>`);
  return out.join('');
}

/* --- quản lý nhóm --- */
function openGroups(k){
  sheet(()=>{const gs=groupsOf(k);
  return `<h2>Nhóm ${KIND_L[k].toLowerCase()}</h2><div class="lead">${k==='acc'
    ?'Mỗi nhóm có <b>% phụ liệu</b>: món có tick nhóm này được cộng thêm % đó trên tiền nguyên liệu chính. VD nguyên liệu chính 80.000đ, Phụ liệu may 5% → cộng 4.000đ.'
    :'Mỗi nhóm có <b>khấu hao mỗi sản phẩm</b>: món có tick nhóm này được cộng số tiền đó vào giá vốn. VD Máy may 2.000đ/sp.<br><b>Lưu ý:</b> nếu tiền mua máy đã nhập ở Chi phí cố định hằng tháng thì để khấu hao 0đ, tránh tính 2 lần.'}</div>
  ${gs.length?gs.map(g=>{const n=S.materials.filter(m=>m.group===g.id).length, u=S.products.filter(p=>(p.groups||[]).includes(g.id)).length;
    return `<button class="opt" onclick="openGroupForm('${k}','${g.id}')"><span class="oi">${k==='acc'?ic.box(22):ic.clock(22)}</span><span style="flex:1;min-width:0"><b>${esc(g.name)}</b><small>${n} ${k==='acc'?'phụ liệu':'thiết bị'} · ${u} thành phẩm dùng</small></span><b class="mk-rate">${rateTxt(g)}</b></button>`}).join('')
    :`<div class="note">Chưa có nhóm nào. ${k==='acc'?'VD: Phụ liệu may, Phụ liệu trang sức.':'VD: Máy may, Dụng cụ trang sức, Dụng cụ cắt, Khuôn.'}</div>`}
  ${can('revenue')?`<button class="primary" onclick="openGroupForm('${k}')">${ic.plus(18)} Thêm nhóm</button>`:'<div class="sl-hint">Cần quyền xem giá vốn để thêm hoặc sửa nhóm.</div>'}`});
}
function openGroupForm(k,id){
  if(!can('revenue')) return toast('Cần quyền xem giá vốn để sửa nhóm');
  sheet(()=>{const g=id?grp(id):null;
  return `<h2>${g?'Sửa':'Thêm'} nhóm ${KIND_L[k].toLowerCase()}</h2><div class="lead">${KIND_HINT[k]}</div>
  <form onsubmit="saveGroup(event,'${k}','${id||''}')">
    <div class="f"><label>Tên nhóm</label><input class="in" name="name" required maxlength="60" value="${esc(g?.name||'')}" placeholder="${k==='acc'?'VD: Phụ liệu may':'VD: Máy may'}"></div>
    <div class="f"><label>${k==='acc'?'% phụ liệu (trên tiền nguyên liệu chính)':'Khấu hao mỗi sản phẩm (đ)'}</label><input class="in" name="rate" type="number" min="0" ${k==='acc'?'max="100"':''} step="any" required value="${g?.rate??''}" placeholder="${k==='acc'?'VD: 5':'VD: 2000'}"></div>
    <button class="primary">${ic.check(18)} Lưu nhóm</button>
    <button type="button" class="ghost" onclick="openGroups('${k}')">Quay lại</button>
    ${g?`<button type="button" class="del" onclick="delGroup('${k}','${g.id}')">Xóa nhóm</button>`:''}
  </form>`});
}
async function saveGroup(e,k,id){e.preventDefault();const form=e.target,b={...Object.fromEntries(new FormData(form)),kind:k};
  await submitting(form,async()=>{ if(await act(()=>id?api('PUT',`/api/mat-groups/${id}`,b):api('POST','/api/mat-groups',b),'Đã lưu nhóm · giá vốn đã tính lại')) openGroups(k); });
}
function delGroup(k,id){const g=grp(id);
  if(!confirm(`Xóa nhóm "${g.name}"? ${k==='acc'?'Phụ liệu':'Thiết bị'} trong nhóm vẫn giữ, chỉ chuyển sang "Chưa có nhóm". Thành phẩm có tick nhóm này sẽ không còn cộng ${k==='acc'?'% phụ liệu':'khấu hao'} của nhóm.`)) return;
  act(()=>api('DELETE',`/api/mat-groups/${id}`),'Đã xóa nhóm').then(ok=>ok&&openGroups(k));
}

/* --- chọn loại + nhóm (form nguyên liệu và form chuyển nhóm) --- */
function groupOpts(k,sel){return `<option value="">Chưa có nhóm</option>${groupsOf(k).map(g=>`<option value="${g.id}" ${g.id===sel?'selected':''}>${esc(g.name)}${rateTxt(g)?` · ${rateTxt(g)}`:''}</option>`).join('')}${can('revenue')?'<option value="__new">＋ Nhóm mới…</option>':''}`}
function kindFields(m){const k=m?kindOf(m):(U.view==='stock'&&U.mk)||'main';
  return `<div class="f kind-f"><label>Loại</label><select class="in" name="kind" onchange="kindChange(this)">${Object.entries(KIND_L).map(([x,l])=>`<option value="${x}" ${x===k?'selected':''}>${l}</option>`).join('')}</select>
    <div class="sl-hint kind-hint">${KIND_HINT[k]}</div></div>
  <div class="f grp-f" ${k==='main'?'style="display:none"':''}><label>Nhóm</label><select class="in" name="group" onchange="this.closest('form').querySelector('.newgrp').style.display=this.value==='__new'?'grid':'none'">${k==='main'?'':groupOpts(k,m?.group)}</select>
    <div class="f2 newgrp" style="display:none;margin:8px 0 0"><input class="in" name="gname" maxlength="60" placeholder="Tên nhóm mới"><input class="in" name="grate" type="number" min="0" step="any" placeholder="${k==='acc'?'% phụ liệu':'đ khấu hao/sp'}"></div></div>`}
function kindChange(sel){const f=sel.closest('form'), k=sel.value;
  f.querySelector('.kind-hint').textContent=KIND_HINT[k];
  f.querySelector('.grp-f').style.display=k==='main'?'none':'';
  const cf=f.querySelector('.cat-f'); if(cf) cf.style.display=k==='main'?'':'none';
  f.querySelector('[name=group]').innerHTML=k==='main'?'':groupOpts(k);
  f.querySelector('.newgrp').style.display='none';
  const r=f.querySelector('[name=grate]'); if(r) r.placeholder=k==='acc'?'% phụ liệu':'đ khấu hao/sp';
}
const kindBody = fd => ({kind:fd.get('kind')||'main', group:fd.get('group')||'', newGroup:{name:fd.get('gname')||'', rate:fd.get('grate')||0}});

/* --- chuyển nhiều nguyên liệu sang loại / nhóm khác --- */
function openMove(){
  const k=U.mk||'main';
  sheet(()=>`<h2>Chuyển nhóm</h2><div class="lead">Chọn các nguyên liệu, rồi chọn loại và nhóm muốn chuyển tới.</div>
  <form onsubmit="saveMove(event)">
    <div class="f"><label>Chuyển tới</label></div>${kindFields({kind:k==='main'?'acc':k})}
    <label style="font-size:12.5px;font-weight:600;color:var(--muted)">Nguyên liệu</label>
    <div class="search mv-search">${ic.search(18)}<input type="search" id="mvQ" enterkeyhint="search" placeholder="Tìm nguyên liệu, nhóm, nơi mua…" aria-label="Tìm nguyên liệu" oninput="mvFilter()"></div>
    <div class="mv-tools"><span id="mvShown"></span><a class="link-btn" onclick="mvPick(true)">Chọn hết các dòng đang hiện</a><a class="link-btn" onclick="mvPick(false)">Bỏ chọn</a></div>
    <div id="mvList">${Object.entries(KIND_L).map(([x,l])=>{const ms=S.materials.filter(m=>kindOf(m)===x); return ms.length?`<div class="mv-sec"><div class="mv-h">${l}</div>${ms.map(m=>`<label class="chk mv-r" data-q="${esc(fold([m.name,m.unit,grp(m.group)?.name,store(m.store)?.name,l].join(' ')))}"><input type="checkbox" name="ids" value="${m.id}" onchange="mvCount()"><span>${m.emoji} ${esc(m.name)}${grp(m.group)?` <small>${esc(grp(m.group).name)}</small>`:''}</span></label>`).join('')}</div>`:''}).join('')}</div>
    <div class="mv-empty empty" style="display:none">Không tìm thấy nguyên liệu nào.</div>
    <div class="mv-foot"><button class="primary" id="mvGo">${ic.check(18)} Chuyển</button></div>
  </form>`);
}
// Lọc bằng cách ẩn dòng (không vẽ lại) nên các ô đã tick vẫn giữ nguyên khi đổi từ khóa
function mvFilter(){
  const ws=fold($('#mvQ').value).trim().split(/\s+/).filter(Boolean); let n=0;
  document.querySelectorAll('#mvList .mv-r').forEach(r=>{const ok=ws.every(w=>r.dataset.q.includes(w)); r.style.display=ok?'':'none'; n+=ok});
  document.querySelectorAll('#mvList .mv-sec').forEach(s=>s.style.display=[...s.querySelectorAll('.mv-r')].some(r=>r.style.display!=='none')?'':'none');
  document.querySelector('.mv-empty').style.display=n?'none':'';
  $('#mvShown').textContent=ws.length?`${n} kết quả`:'';
}
function mvPick(on){document.querySelectorAll('#mvList .mv-r').forEach(r=>{if(r.style.display!=='none') r.querySelector('input').checked=on}); mvCount()}
function mvCount(){const n=document.querySelectorAll('#mvList input:checked').length; $('#mvGo').innerHTML=`${ic.check(18)} ${n?`Chuyển ${n} nguyên liệu`:'Chuyển'}`}
async function saveMove(e){e.preventDefault();const form=e.target,fd=new FormData(form),ids=fd.getAll('ids');
  if(!ids.length) return toast('Chọn ít nhất 1 nguyên liệu');
  const b={ids,...kindBody(fd)};
  await submitting(form,async()=>{ if(await act(()=>api('POST','/api/materials/move',b),`Đã chuyển ${ids.length} nguyên liệu`)){ U.mk=b.kind; closeSheet(); } });
}

/* --- thành phẩm: tick nhóm phụ liệu / thiết bị --- */
function productGroupFields(p){
  const sel=new Set(p?.groups||[]), box=k=>{const gs=groupsOf(k);
    return `<div class="f"><label>Nhóm ${KIND_L[k].toLowerCase()} món này dùng</label>${gs.length?`<div class="pg-list">${gs.map(g=>`<label class="chk"><input type="checkbox" name="pg" value="${g.id}" ${sel.has(g.id)?'checked':''}><span>${esc(g.name)}${rateTxt(g)?` <small>${rateTxt(g)}</small>`:''}</span></label>`).join('')}</div>`
      :`<div class="sl-hint" style="margin:0">Chưa có nhóm ${KIND_L[k].toLowerCase()}. Tạo ở Kho → ${KIND_L[k]} → Nhóm.</div>`}</div>`};
  return box('acc')+box('equip');
}
// Nguyên liệu không phải "chính" đang nằm trong công thức (phụ liệu đã tính theo %, thiết bị tính khấu hao)
function recipeExtraNote(p){
  const xs=(p?.recipe||[]).map(r=>mat(r.m)).filter(m=>m&&kindOf(m)!=='main'); if(!xs.length) return '';
  return `<div class="note" id="rxNote">${xs.map(m=>`<b>${esc(m.name)}</b>`).join(', ')} là ${xs.every(m=>kindOf(m)==='acc')?'phụ liệu':'phụ liệu / thiết bị'}, đã được tính theo nhóm. Nên bỏ khỏi công thức để không tính 2 lần.
    <a class="link-btn" style="display:inline" onclick="dropExtras()">Bỏ khỏi công thức</a></div>`;
}
function dropExtras(){document.querySelectorAll('#rows select[name=rm]').forEach(s=>{const m=mat(s.value); if(m&&kindOf(m)!=='main') s.closest('.rr').remove()}); $('#rxNote')?.remove(); toast('Đã bỏ. Bấm Lưu thành phẩm để lưu lại.')}

/* --- trang thành phẩm: chi tiết giá vốn --- */
function costBreakdown(p){
  const c=p.costParts; if(!c) return '';
  const gs=(p.groups||[]).map(grp).filter(Boolean), acc=gs.filter(g=>g.kind==='acc'), eq=gs.filter(g=>g.kind==='equip');
  const rows=[['Nguyên liệu chính',c.main], ...(c.other?[['Phụ liệu / thiết bị ghi trong công thức',c.other]]:[]),
    ...(acc.length?[[`Phụ liệu (${acc.map(g=>`${esc(g.name)} ${rateTxt(g)}`).join(', ')})`,c.acc]]:[]),
    ...(eq.length?[[`Khấu hao (${eq.map(g=>esc(g.name)).join(', ')})`,c.equip]]:[]), ...(p.pack?[['Bao bì',p.pack]]:[])];
  return `<div class="cost-bd">${rows.map(([l,v])=>`<div><span>${l}</span><b>${money(v)}</b></div>`).join('')}</div>`;
}

/* --- chọn nhiều nguyên liệu ngay trong danh sách kho, rồi sửa hàng loạt ---
   U.sel = Set id đang chọn (null = không ở chế độ chọn). Giữ nguyên khi đổi tab / tìm kiếm / lọc. */
function selStart(){ U.sel=new Set(); render() }
function selEnd(){ U.sel=null; render() }
function selNone(){ U.sel.clear(); render() }
function selAll(){ stockFiltered().forEach(m=>U.sel.add(m.id)); render() }
function selGroupLink(ms){ const all=ms.every(m=>U.sel.has(m.id)); return `<a class="link-btn" onclick='selSet(${JSON.stringify(ms.map(m=>m.id))},${!all})'>${all?'Bỏ chọn nhóm':'Chọn cả nhóm'}</a>` }
function selSet(ids,on){ ids.forEach(id=>on?U.sel.add(id):U.sel.delete(id)); render() }
// Bấm 1 dòng: chỉ cập nhật ô và thanh dưới, không vẽ lại cả trang (giữ vị trí cuộn)
function selToggle(id,on){ on?U.sel.add(id):U.sel.delete(id); const b=$('#selBar'); if(b) b.outerHTML=selBar() }
function selRow(m){
  const st=store(m.store);
  return `<label class="item mat sel-row"><input type="checkbox" ${U.sel.has(m.id)?'checked':''} onchange="selToggle('${m.id}',this.checked)" aria-label="Chọn ${esc(m.name)}">
    <div class="thumb">${img(m.photo,m.emoji,'sm')}</div>
    <div class="mid"><div class="nm">${esc(m.name)}</div><div class="sub">${esc(st?.name||'—')} · còn ${num(m.stock)} ${esc(m.unit)}${m.min?` · báo khi ≤ ${num(m.min)}`:''}</div></div></label>`;
}
function selBar(){
  const n=U.sel?.size||0;
  return `<div class="sel-bar" id="selBar"><b>Đã chọn ${n}</b>
    <div class="sel-acts">${[['Chuyển nhóm','selMove'],...((U.mk||'main')==='main'?[['Dòng hàng','selCats']]:[]),['Nơi mua','selStore'],['Mức báo','selMin'],['Xóa','selDel']].map(([l,f])=>`<button class="${f==='selDel'?'del-t':''}" ${n?'':'disabled'} onclick="${f}()">${l}</button>`).join('')}</div></div>`;
}
const selIds = () => [...U.sel].filter(id=>mat(id));
async function selRun(form,body,msg){
  await submitting(form,async()=>{ let r; if(await act(async()=>{ r=await api('POST','/api/materials/bulk',body) },msg)){ U.sel=null; closeSheet(); } return r; });
}
function selMove(){ const ids=selIds();
  sheet(()=>`<h2>Chuyển ${ids.length} nguyên liệu</h2><div class="lead">Chọn loại và nhóm muốn chuyển tới.</div>
  <form onsubmit="selMoveSave(event)">${kindFields({kind:U.mk==='main'?'acc':(U.mk||'acc')})}<button class="primary">${ic.check(18)} Chuyển ${ids.length} nguyên liệu</button></form>`)}
async function selMoveSave(e){e.preventDefault();const form=e.target,b={ids:selIds(),...kindBody(new FormData(form))};
  await submitting(form,async()=>{ if(await act(()=>api('POST','/api/materials/move',b),`Đã chuyển ${b.ids.length} nguyên liệu`)){ U.sel=null; U.mk=b.kind; closeSheet(); } });
}
function selStore(){ const ids=selIds();
  sheet(()=>`<h2>Đổi nơi mua</h2><div class="lead">Đặt cùng một nơi mua cho ${ids.length} nguyên liệu đã chọn.</div>
  <form onsubmit="selStoreSave(event)"><div class="f"><label>Nơi mua</label>${storeSelect(null)}</div><button class="primary">${ic.check(18)} Lưu cho ${ids.length} nguyên liệu</button></form>`)}
async function selStoreSave(e){e.preventDefault();const form=e.target,ids=selIds();
  await selRun(form,{ids,action:'store',...storeBody(new FormData(form))},`Đã đổi nơi mua cho ${ids.length} nguyên liệu`)}
function selMin(){ const ids=selIds();
  sheet(()=>`<h2>Mức báo sắp hết</h2><div class="lead">Còn bằng hoặc ít hơn mức này thì app báo cần mua thêm. Đặt 0 để không báo. Thiết bị không báo sắp hết.</div>
  <form onsubmit="selMinSave(event)"><div class="f"><label>Báo khi còn dưới (theo đơn vị của từng nguyên liệu)</label><input class="in" name="min" type="number" min="0" step="any" required placeholder="VD: 5"></div>
  <button class="primary">${ic.check(18)} Lưu cho ${ids.length} nguyên liệu</button></form>`)}
async function selMinSave(e){e.preventDefault();const form=e.target,ids=selIds();
  await selRun(form,{ids,action:'min',min:new FormData(form).get('min')},`Đã đặt mức báo cho ${ids.length} nguyên liệu`)}
async function selDel(){ const ids=selIds();
  if(!confirm(`Xóa ${ids.length} nguyên liệu đã chọn? Không hoàn tác được. Món đang nằm trong công thức thành phẩm sẽ được giữ lại.`)) return;
  let r; const ok=await act(async()=>{ r=await api('POST','/api/materials/bulk',{ids,action:'delete'}) },`Đã xóa ${ids.length} nguyên liệu`);
  if(!ok) return;
  U.sel=null; render();
  if(r?.skipped?.length) toast(`Đã xóa ${r.n}. Giữ lại ${r.skipped.length} món đang dùng trong công thức: ${r.skipped.slice(0,5).join(', ')}${r.skipped.length>5?'…':''}`);
  else toast(`Đã xóa ${r.n} nguyên liệu`);
}

/* --- dòng hàng của nguyên liệu chính ---
   Mặc định tự động: lấy dòng hàng (category) của các thành phẩm có nguyên liệu này trong công thức.
   m.cats = mảng → chọn tay; null → tự động. Một nguyên liệu dùng cho nhiều dòng hàng thì hiện ở mọi dòng đó. */
const NOCAT='Món chưa có dòng hàng', UNUSED='Chưa dùng ở món nào', UNSET='Chưa xếp dòng hàng';
const allCats = () => [...new Set(S.products.map(p=>(p.category||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi'));
function autoCats(m){ const ps=S.products.filter(p=>(p.recipe||[]).some(r=>r.m===m.id));
  return { cats:[...new Set(ps.map(p=>(p.category||'').trim()).filter(Boolean))], used:ps.length }; }
const catsOf = m => m.cats ?? autoCats(m).cats;
function catKeys(m){ if(m.cats) return m.cats.length?m.cats:[UNSET]; const a=autoCats(m); return a.cats.length?a.cats:[a.used?NOCAT:UNUSED]; }
function catRows(list,row){
  const by=new Map(); for(const m of list) for(const k of catKeys(m)){ if(!by.has(k)) by.set(k,[]); by.get(k).push(m); }
  const order=[...allCats(), ...[...by.keys()].filter(k=>![...allCats(),NOCAT,UNSET,UNUSED].includes(k)).sort((a,b)=>a.localeCompare(b,'vi')), NOCAT, UNSET, UNUSED];
  return order.filter(k=>by.has(k)).map(k=>{const ms=by.get(k), lo=ms.filter(low).length;
    return `<div class="grp mk-grp"><span>${esc(k)} <small class="cat-n">· ${ms.length} loại${lo?` · <b class="cat-lo">${lo} sắp hết</b>`:''}</small></span>${U.sel?selGroupLink(ms):''}</div>${k===NOCAT&&!U.sel?`<div class="sl-hint cat-hint">Các món dùng những nguyên liệu này chưa có <b>Dòng hàng</b>. Mở thành phẩm → Sửa → Hồ sơ cho Xu hướng → Dòng hàng để chia nhóm tự động.</div>`:''}<div class="dlist">${ms.map(row).join('')}</div>`}).join('');
}
function catPick(sel,auto){const cs=[...new Set([...allCats(),...(sel||[])])];
  return `<div class="cat-list" ${auto?'style="display:none"':''}>${cs.length?`<div class="pg-list">${cs.map(c=>`<label class="chk"><input type="checkbox" name="cat" value="${esc(c)}" ${(sel||[]).includes(c)?'checked':''}><span>${esc(c)}</span></label>`).join('')}</div>`:''}
    <input class="in" name="catNew" maxlength="200" placeholder="Dòng hàng khác (nhiều dòng cách nhau bằng dấu phẩy)" style="margin-top:6px"></div>`}
function catFields(m){
  const main=!m||kindOf(m)==='main', auto=!m?.cats, a=m?autoCats(m).cats:[];
  return `<div class="f cat-f" ${main?'':'style="display:none"'}><label>Dòng hàng</label>
    <label class="chk" style="margin:4px 0"><input type="checkbox" name="catAuto" ${auto?'checked':''} onchange="this.closest('.cat-f').querySelector('.cat-list').style.display=this.checked?'none':''"><span>Tự động theo công thức<small class="cat-now"> ${a.length?`· hiện: ${esc(a.join(', '))}`:m?'· chưa dùng ở món nào có dòng hàng':''}</small></span></label>
    ${catPick(m?.cats||a,auto)}</div>`;
}
const catVals = fd => [...fd.getAll('cat'), ...String(fd.get('catNew')||'').split(',')].map(s=>s.trim()).filter(Boolean);
const catBody = fd => fd.get('kind')&&fd.get('kind')!=='main' ? {} : {cats: fd.get('catAuto') ? null : catVals(fd)};
function selCats(){ const ids=selIds();
  sheet(()=>`<h2>Dòng hàng cho ${ids.length} nguyên liệu</h2><div class="lead">Nguyên liệu hiện ở mọi dòng hàng được chọn. Để tự động thì app lấy theo dòng hàng của các món có nguyên liệu đó trong công thức.</div>
  <form onsubmit="selCatsSave(event)" class="cat-f">
    <label class="chk"><input type="checkbox" name="catAuto" onchange="this.closest('form').querySelector('.cat-list').style.display=this.checked?'none':''"><span>Tự động theo công thức</span></label>
    ${catPick([],false)}
    <button class="primary" style="margin-top:12px">${ic.check(18)} Lưu cho ${ids.length} nguyên liệu</button></form>`)}
async function selCatsSave(e){e.preventDefault();const form=e.target,fd=new FormData(form),ids=selIds(),auto=!!fd.get('catAuto'),cats=catVals(fd);
  if(!auto&&!cats.length) return toast('Chọn ít nhất 1 dòng hàng, hoặc tick Tự động');
  await selRun(form,{ids,action:'cats',cats:auto?null:cats},`Đã xếp dòng hàng cho ${ids.length} nguyên liệu`)}
