/* =========================================================
   NHẬP DỮ LIỆU TỪ FILE CSV
   Mỗi danh sách có nút "Nhập từ file CSV" riêng; trang "Nhập dữ liệu" gom tất cả theo thứ tự nên nhập.
   Nguyên liệu, chi phí cố định, khoản chi dùng màn nhập đã có (app.js, finance.js).
   ========================================================= */
const IMP_TYPES = {
  stores:   {t:'Nơi mua', s:'Tiệm, chợ, shop online bạn hay mua', perm:'mat',
    cols:'<code>ten</code> (bắt buộc), <code>dia_chi</code>, <code>loai</code> (Cửa hàng / Online / Chợ)',
    note:'Trùng tên với nơi mua đã có → cập nhật địa chỉ và loại.'},
  materials:{t:'Nguyên liệu', s:'Tên, đơn vị, số lượng tồn, giá', perm:'mat', open:()=>openImport()},
  receipts: {t:'Hóa đơn mua', s:'Nhiều hóa đơn trong 1 file, tự cộng kho', perm:'mat',
    cols:'<code>ma_hoa_don</code>, <code>ngay</code> (bắt buộc), <code>noi_mua</code>, <code>nguyen_lieu</code> (bắt buộc), <code>don_vi</code>, <code>so_luong</code> (bắt buộc), <code>don_gia</code> (bắt buộc), <code>giam_gia</code> (số tiền hoặc %), <code>ghi_chu</code>',
    note:'Mỗi dòng là 1 mặt hàng. Các dòng cùng mã hóa đơn (hoặc cùng ngày và nơi mua nếu bỏ trống mã) là 1 hóa đơn; giảm giá, ghi chú chỉ cần điền ở dòng đầu. Nguyên liệu chưa có trong kho thì app tạo mới (cần điền đơn vị). Lưu xong: cộng kho, cập nhật giá sau giảm. Hóa đơn trùng ngày, nơi mua và tổng tiền với hóa đơn đã có thì bỏ qua.'},
  products: {t:'Thành phẩm', s:'Thông tin món + công thức nguyên liệu', perm:null,
    cols:'<code>ten_mon</code> (bắt buộc), <code>gia_ban</code>, <code>phut_lam</code>, <code>dong_hang</code>, <code>phong_cach</code>, <code>tu_khoa</code>, <code>mo_ta</code>, <code>bao_bi</code>, <code>nguyen_lieu</code>, <code>so_luong</code>, <code>nhom_phu_lieu</code>, <code>nhom_thiet_bi</code> (nhiều nhóm cách nhau bằng dấu ;)',
    note:'Mỗi nguyên liệu 1 dòng; các dòng cùng tên món gộp thành 1 món, thông tin món chỉ cần điền ở dòng đầu. Nguyên liệu phải có sẵn trong kho (nhập nguyên liệu trước). Trùng tên món đã có → cập nhật các ô có điền; có dòng nguyên liệu thì thay công thức, không có thì giữ công thức cũ.'},
  goods:    {t:'Hàng có sẵn trong kho', s:'Thành phẩm đã làm sẵn, không trừ nguyên liệu', perm:'goods',
    cols:'<code>ten_mon</code> (bắt buộc), <code>mau_size</code>, <code>so_luong</code> (bắt buộc)',
    note:'Cộng thêm vào tồn kho thành phẩm (không trừ nguyên liệu), dùng khi mới chuyển sang app. Thành phẩm phải có sẵn. Màu/size chưa có thì app tạo mới.'},
  orders:   {t:'Đơn hàng cũ', s:'Để có số liệu lãi lỗ từ trước', perm:'reports',
    cols:'<code>ma_don</code>, <code>ngay</code> (bắt buộc), <code>khach</code>, <code>sdt</code>, <code>dia_chi</code>, <code>kenh</code>, <code>van_chuyen</code>, <code>ten_mon</code> (bắt buộc), <code>mau_size</code>, <code>so_luong</code> (bắt buộc), <code>don_gia</code>, <code>giam_gia</code>, <code>ship_shop_chiu</code>, <code>trang_thai</code> (Đã xong / Hủy), <code>ghi_chu</code>',
    note:'Mỗi món 1 dòng; các dòng cùng mã đơn là 1 đơn. Đơn nhập vào coi như đã gửi và đã thu đủ tiền vào đúng ngày trong file, nên hiện trong Lãi lỗ. Không trừ kho, không trừ nguyên liệu. Món chưa có trong app vẫn nhập được nếu có đơn giá. Mã đơn đã nhập rồi thì bỏ qua.'},
  fixed:    {t:'Chi phí cố định', s:'Tiền chỗ làm, điện nước… hằng tháng', perm:'reports', open:()=>openCsvImport('fixed')},
  expenses: {t:'Khoản chi', s:'Quảng cáo, bao bì, ship…', perm:'reports', open:()=>openCsvImport('expenses')},
};
const IMP={type:null, res:null, busy:false};
const impOk = k => { const p=IMP_TYPES[k].perm; return !p || can(p); };

// Nút nhỏ đặt dưới các danh sách
const impLink = (k, label) => impOk(k) ? `<a class="link-btn imp-link" onclick="openImportType('${k}')">${ic.file(15)} ${label||'Nhập từ file CSV'}</a>` : '';

function openImportHub(){
  const steps=['stores','materials','receipts','products','goods','orders','fixed','expenses'].filter(impOk);
  sheet(()=>`<h2>Nhập dữ liệu từ file</h2><div class="lead">Mỗi loại có file mẫu riêng: tải về, điền bằng Excel hoặc Google Sheets, lưu dạng <b>CSV (UTF-8)</b> rồi chọn file. Nên nhập theo thứ tự dưới đây vì mục sau dùng tên ở mục trước (VD công thức thành phẩm dùng tên nguyên liệu).</div>
  ${steps.map((k,i)=>`<button class="opt" onclick="openImportType('${k}')"><span class="oi imp-n">${i+1}</span><span><b>${IMP_TYPES[k].t}</b><small>${IMP_TYPES[k].s}</small></span></button>`).join('')}`);
}
function openImportType(k){
  const d=IMP_TYPES[k]; if(!d) return;
  if(d.open) return d.open();
  IMP.type=k; IMP.res=null; sheet(impSheet);
}
function impSheet(){
  const d=IMP_TYPES[IMP.type], r=IMP.res;
  return `<h2>Nhập ${d.t.toLowerCase()} từ file</h2><div class="lead">Tải file mẫu, điền bằng Excel hoặc Google Sheets, lưu dạng <b>CSV (UTF-8)</b> rồi chọn file ở đây. Xóa các dòng ví dụ trong file mẫu trước khi điền.</div>
  <div class="f"><label>Các cột</label><div class="sl-hint" style="margin:0">${d.cols}. Thứ tự cột tùy ý, giữ đúng tên cột ở dòng đầu. Số tiền ghi 1200000, 1.200.000 hay 1.200.000đ đều được; ngày ghi 2026-12-31 hoặc 31/12/2026.</div></div>
  <div class="note" style="font-size:13px">${d.note}</div>
  <label class="upl" style="margin-top:10px"><div class="pv">${ic.file(24)}</div><span>${IMP.busy?'Đang nhập…':'Chọn file .csv đã điền'}<small>App kiểm tra từng dòng, dòng lỗi được bỏ qua và báo lại</small></span><input type="file" accept=".csv,text/csv" hidden onchange="impUpload(this)" ${IMP.busy?'disabled':''}></label>
  ${r?`<div class="box" style="margin:12px 0 0"><b>${r.added?`Đã thêm ${r.added}`:'Không thêm mới'}${r.updated?`, cập nhật ${r.updated}`:''}.</b>
    ${r.dup?`<div class="sl-hint">Đã tự bỏ qua ${r.dup} ${IMP.type==='orders'?'đơn':'hóa đơn'} trùng với dữ liệu đã có (${r.dupLines.length} dòng). Không cần làm gì thêm.</div>`:''}
    ${r.skipped.length?`<div class="sl-hint">${r.skipped.length} dòng bị lỗi, chưa nhập:</div><ul class="csv-skip">${r.skipped.slice(0,30).map(x=>`<li>Dòng ${x.line}: ${esc(x.reason)}</li>`).join('')}${r.skipped.length>30?`<li>… và ${r.skipped.length-30} dòng khác</li>`:''}</ul>
      <div class="sl-hint">Sửa các dòng lỗi trong file rồi chọn lại file. Những dòng đã nhập sẽ tự bỏ qua, không bị nhân đôi.</div>`:''}</div>`:''}
  <a class="ghost" style="display:flex;justify-content:center;gap:8px;text-decoration:none;margin-top:12px" href="/api/import/template?type=${IMP.type}" download>${ic.download(18)} Tải file mẫu</a>
  <button type="button" class="ghost" onclick="openImportHub()">Nhập loại dữ liệu khác</button>`;
}
function impUpload(input){
  const f=input.files[0]; input.value=''; if(!f) return;
  if(f.size>500000) return toast('File quá lớn (tối đa 500KB)');
  const rd=new FileReader();
  rd.onload=async()=>{
    IMP.busy=true; IMP.res=null; render();
    await act(async()=>{ IMP.res=await api('POST',`/api/import/${IMP.type}`,{csv:String(rd.result), tz:-new Date().getTimezoneOffset()}); }, null);
    IMP.busy=false; if(U.sheet===impSheet) render();
    if(IMP.res) toast(IMP.res.skipped.length?`Đã nhập, ${IMP.res.skipped.length} dòng lỗi cần sửa`:'Đã nhập xong');
  };
  rd.readAsText(f,'utf-8');
}
