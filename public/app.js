/* Crevia — giao diện (vanilla JS, không build). Dữ liệu lấy từ API của server.js. */

/* =========================================================
   1. BẢNG MÀU
   Mỗi theme CHỈ dùng đúng các mã trong `colors` (mã gốc của bảng màu).
   Ngoài ra chỉ có màu trung tính: chữ đen TEXT, nền trắng WHITE và các tông xám cho đường kẻ / chữ phụ.
   Vai trò: ink = chữ nhấn · p1 = nút / thanh tồn kho · on1 = chữ trên nút · p2..p4 = pattern, thẻ, nền nhạt.
   Bảng màu toàn tông nhạt (không có màu đủ đậm để đọc được) thì chữ nhấn dùng TEXT.
   ========================================================= */
const TEXT='#1C1C1E', WHITE='#FFFFFF';
const PALETTES = [
  // Lấy mẫu từ ảnh kem hồng (ảnh không ghi mã màu)
  {name:'Dâu Kem',    mood:'Ngọt ngào · nữ tính',  emoji:'🍓', colors:['#A85B67','#E29AA5','#F4C6CD','#FBE3E6','#FFF6F7'],
   ink:'#A85B67', p1:'#E29AA5', on1:WHITE, p2:'#F4C6CD', p3:'#FBE3E6', p4:'#FFF6F7'},
  // 香芋甜筒
  {name:'Khoai Môn',  mood:'Mơ mộng · lãng mạn',  emoji:'🍠', colors:['#FEF3FF','#EDE1F8','#D6C2EB','#F3CDE2'],
   ink:TEXT, p1:'#D6C2EB', on1:TEXT, p2:'#F3CDE2', p3:'#EDE1F8', p4:'#FEF3FF'},
  // 云裳残阳
  {name:'Mây Chiều',  mood:'Ấm áp · hoài niệm',   emoji:'🌅', colors:['#F2F0DC','#F0E0B8','#FAE8D9','#F2C4B4'],
   ink:TEXT, p1:'#F2C4B4', on1:TEXT, p2:'#F0E0B8', p3:'#FAE8D9', p4:'#F2F0DC'},
  // Mint chocolate
  {name:'Mint Socola',mood:'Điềm tĩnh · tinh tế', emoji:'🍫', colors:['#684F48','#D6E9ED','#CCD6D6','#F9E7C7'],
   ink:'#684F48', p1:'#684F48', on1:WHITE, p2:'#CCD6D6', p3:'#D6E9ED', p4:'#F9E7C7'},
  // 泰兰德夏
  {name:'Hạ Thủy Thủ', mood:'Cổ điển · mạnh mẽ',  emoji:'⚓', colors:['#02314B','#679CBE','#FFF1D6','#C21121'],
   ink:'#02314B', p1:'#C21121', on1:'#FFF1D6', p2:'#679CBE', p3:'#FFF1D6', p4:'#FFF1D6'},
  // 杏心露茶 — mã hex in trong ảnh không khớp màu hình tròn; đây là màu của hình tròn
  {name:'Trà Mơ',      mood:'Ấm cúng · mộc mạc',  emoji:'🍑', colors:['#A34848','#F2D48F','#FDF5DA','#8A9D72'],
   ink:'#A34848', p1:'#8A9D72', on1:TEXT, p2:'#F2D48F', p3:'#FDF5DA', p4:'#FDF5DA'},
];
/* Theme lễ hội: tự bật trong khoảng ngày cố định (tháng, ngày — tính theo giờ máy),
   hết dịp thì tự quay về bảng màu người dùng đã chọn. Thêm dịp mới chỉ cần thêm 1 dòng. */
/* Theme lễ hội là một bộ giao diện riêng: ghi đè cả nền, chữ, đường kẻ (không dùng xám/trắng trung tính),
   có cover vẽ riêng (cover) và class trang trí riêng trên <html> (cls). */
const XMAS = {marshmallow:'#FFFBE9', ribbon:'#8F0500', garland:'#044529', cookie:'#FFECC5', cacao:'#562400'};
const FESTIVALS = [
  {id:'xmas', name:'Giáng sinh', greet:'Giáng sinh an lành', emoji:'🎄', from:[12,1], to:[12,31], mood:'Ấm áp · lấp lánh',
   colors:Object.values(XMAS), cls:'fest-xmas', cover:()=>xmasCover(),
   ink:XMAS.ribbon, p1:XMAS.garland, on1:XMAS.marshmallow, p2:XMAS.cookie, p3:XMAS.cookie, p4:XMAS.marshmallow,
   base:{bg:XMAS.marshmallow, text:XMAS.cacao, sub:XMAS.cacao, muted:XMAS.cacao, line:XMAS.cookie, field:XMAS.cookie}},
  TET_FEST, // Tết: ngày, màu và 4 hình nền nằm trong tet.js, nạp trước app.js
];
// muted #6B6B70: chữ phụ trên nền trắng đạt 5,3:1 (#8E8E93 cũ chỉ 3,3:1)
const BASE = {bg:WHITE, text:TEXT, sub:'#555555', muted:'#6B6B70', line:'#ECECEF', field:'#F4F4F6'};
// Chốt chặn: vai trò nào dùng mã ngoài bảng màu gốc thì báo ngay trong console
[...PALETTES,...FESTIVALS].forEach(P=>{const ok=[...(P.base?[]:[TEXT,WHITE]),...P.colors].map(c=>c.toUpperCase());
  Object.entries({ink:P.ink,p1:P.p1,on1:P.on1,p2:P.p2,p3:P.p3,p4:P.p4,...(P.base||{})}).forEach(([k,v])=>{
    if(!ok.includes(v.toUpperCase())) console.warn(`Theme ${P.name}: ${k}=${v} không có trong bảng màu`);});
});
function activeFestival(d=new Date()){
  if(S?.profile?.festival===false || AUTH?.brand?.festival===false) return null;
  const md=(d.getMonth()+1)*100+d.getDate();
  return FESTIVALS.find(f=>{if(f.when) return f.when(d); const a=f.from[0]*100+f.from[1], b=f.to[0]*100+f.to[1]; return a<=b ? md>=a&&md<=b : md>=a||md<=b;}) || null;
}
const fmtMD = ([m,d]) => `${d}/${m}`;
const DAY = 864e5;

/* =========================================================
   2. TRẠNG THÁI + API
   ========================================================= */
let S = null; // dữ liệu từ server
const U = {view:'home', homeTab:'feed', kho:'mat', filter:'all', store:null, q:'', page:null, sheet:null, back:null, anim:false, pl:{days:1, hours:4, goal:'balance'}};

async function api(method, url, body){
  let r;
  // Lỗi mạng (mất Wi-Fi/4G, server tắt) → trình duyệt chỉ báo "Failed to fetch" bằng tiếng Anh: đổi sang lời dễ hiểu
  try{ r = await fetch(url, method==='GET' ? {} : {method, headers:{'Content-Type':'application/json'}, body: JSON.stringify(body||{})}); }
  catch{ throw new Error(navigator.onLine===false?'Điện thoại đang mất mạng. Kiểm tra Wi-Fi hoặc 4G rồi thử lại.':'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại sau ít phút.'); }
  const d = await r.json().catch(()=>({}));
  if(!d.error) d.error = r.status===413?'Ảnh hoặc dữ liệu gửi lên quá lớn. Thử chọn ảnh nhỏ hơn.':r.status>=500?'Máy chủ đang bận, thử lại sau ít phút.':r.status===404?'Không tìm thấy dữ liệu này, có thể đã bị xóa.':undefined;
  // hết phiên giữa chừng → quay về màn đăng nhập
  if(r.status===401 && !url.startsWith('/api/auth/')){ S=null; U.sheet=null; U.page=null; boot(); }
  if(!r.ok) throw new Error(d.error || 'Có lỗi xảy ra, thử lại nhé');
  return d;
}
async function refresh(){ S = await api('GET','/api/state'); }
// Gọi API → tải lại dữ liệu → vẽ lại. Trả về true nếu thành công.
async function act(fn, okMsg){
  try{ await fn(); await refresh(); render(); if(okMsg) toast(okMsg); return true; }
  catch(e){ toast(e.message); return false; }
}
// Khóa nút gửi trong lúc chờ để tránh bấm 2 lần
async function submitting(form, fn){
  const btns = form.querySelectorAll('button'); btns.forEach(b=>b.disabled=true);
  try{ return await fn(); } finally { btns.forEach(b=>b.disabled=false); }
}

/* =========================================================
   3. TIỆN ÍCH
   ========================================================= */
const $ = s => document.querySelector(s);
const money = n => Math.round(n).toLocaleString('vi-VN') + 'đ';
// Số tiền gọn cho thẻ nhỏ: 1,24 tr · 350k
const moneyShort = n => n>=1e6 ? (n/1e6).toLocaleString('vi-VN',{maximumFractionDigits:2})+' tr' : n>=1e3 ? Math.round(n/1e3)+'k' : money(n);
const num = n => (Math.round(n*100)/100).toLocaleString('vi-VN');
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mat = id => S.materials.find(x=>x.id===id);
const prod = id => S.products.find(x=>x.id===id);
const making = p => !p.stopped; // còn sản xuất (món đã dừng không vào kế hoạch, không làm lô mới)
const store = id => S.stores.find(x=>x.id===id);
function ago(ts){const d=(Date.now()-ts)/1000; if(d<60)return'vừa xong'; if(d<3600)return Math.floor(d/60)+' phút'; if(d<86400)return Math.floor(d/3600)+' giờ'; if(d<86400*7)return Math.floor(d/86400)+' ngày'; return new Date(ts).toLocaleDateString('vi-VN');}
function dur(m){m=Math.round(m);const h=Math.floor(m/60),mm=m%60; return [h?h+' giờ':'',mm?mm+' phút':''].filter(Boolean).join(' ') || '0 phút';}
/* Công thức thật của một màu/size: công thức chung, thay nguyên liệu nào màu đó chọn riêng (v.swap). Hai dòng cùng về một nguyên liệu thì cộng lại. */
function recipeOf(p,v){const o=new Map(); p.recipe.forEach(r=>{const m=v?.swap?.[r.m]||r.m;o.set(m,(o.get(m)||0)+r.q)}); return [...o].map(([m,q])=>({m,q}))}
const recipesOf = p => {const vs=variantsOf(p.id); return vs.length?vs.map(v=>recipeOf(p,v)):[p.recipe]};
const hasSwap = v => Object.keys(v?.swap||{}).length>0;
// Số món làm được từ kho: lần lượt từng màu, màu sau chỉ dùng phần nguyên liệu còn lại
function canMake(p){ if(!p.recipe.length) return 0; const left={}; S.materials.forEach(m=>left[m.id]=m.stock);
  return recipesOf(p).reduce((t,rec)=>{const n=Math.max(0,Math.min(...rec.map(r=>r.q>0?Math.floor((left[r.m]||0)/r.q+1e-9):0))); rec.forEach(r=>left[r.m]-=r.q*n); return t+n},0);}
function cost(p){return p.cost!=null?p.cost:p.recipe.reduce((s,r)=>{const m=mat(r.m);return s+(m?m.price*r.q:0)},0)} // máy chủ tính sẵn
/* Tìm kiếm: không phân biệt hoa thường, gõ không dấu vẫn ra ("vai lua" → "Vải lụa"); nhiều từ thì phải khớp đủ các từ */
const fold = s => String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').toLowerCase();
function hit(q,...fields){ const ws=fold(q).trim().split(/\s+/).filter(Boolean); if(!ws.length) return true; const t=fold(fields.flat(9).join(' ')); return ws.every(w=>t.includes(w)) }
const qOf = k => (U.qs||{})[k]||'';
// Ô tìm kiếm: gõ đến đâu lọc đến đó, chỉ vẽ lại khung danh sách (id box) để bàn phím không bị đóng
function searchBar(k,ph,box,rows){
  return `<div class="search">${ic.search(18)}<input type="search" enterkeyhint="search" placeholder="${ph}" aria-label="${ph}" value="${esc(qOf(k))}" oninput="(U.qs=U.qs||{})['${k}']=this.value;$('#${box}').innerHTML=${rows}()"></div>`;
}
const noHit = q => `<div class="empty">Không tìm thấy "${esc(q)}".</div>`;
function low(m){return m.kind!=='equip' && m.min>0 && m.stock<=m.min} // thiết bị không báo sắp hết
function img(src, emoji, cls=''){return src?`<img src="${esc(src)}" alt="" loading="lazy">`:`<div class="ph ${cls}"><span>${emoji||'✿'}</span></div>`}
// Ảnh đại diện shop ở màn đăng nhập: giống hệt trang chủ (ảnh đã tải lên, hoặc chữ cái đầu của tên shop)
function brandAvatar(b){return `<div class="avatar av-big auth-av">${b.avatar?`<img src="${esc(b.avatar)}" alt="Ảnh đại diện ${esc(b.name)}">`:esc((b.name||'?').trim()[0]||'?')}</div>`}
function avatarHTML(cls){const p=S.profile;return `<div class="avatar ${cls}">${p.avatar?`<img src="${esc(p.avatar)}" alt="">`:esc((p.name||'?').trim()[0]||'?')}</div>`}
/* Thành viên nhóm: avatar tròn chữ cái đầu, màu pastel cố định theo thứ tự tham gia */
// avatar thành viên xoay vòng theo màu của theme đang dùng
const MEMBER_COLORS=[['var(--p2)','var(--ink)'],['var(--p1)','var(--on1)'],['var(--p3)','var(--ink)']];
const member = id => S?.members?.find(u=>u.id===id);
const ROLE = r => r==='owner'?'Chủ xưởng':'Thành viên';
function memberAv(u,cls='',style=''){return `<div class="avatar ${cls}" style="background:${MEMBER_COLORS[(u?.color||0)%3][0]};color:${MEMBER_COLORS[(u?.color||0)%3][1]};${style}">${esc((u?.name||'?').trim()[0]||'?').toUpperCase()}</div>`}
function toast(t){const el=document.createElement('div');el.className='toast';el.textContent=t;$('#app').appendChild(el);el.onclick=()=>el.remove();setTimeout(()=>el.remove(),Math.max(2600,t.length*70))}
// Nén ảnh ở trình duyệt trước khi gửi (giữ app nhẹ)
/* Đọc ảnh người dùng chọn (kho ảnh hoặc camera), thu nhỏ rồi trả về JPEG. Lỗi thì báo rõ lý do + cách khắc phục. */
const HEIC_HELP='Ảnh dạng HEIC/HEIF chưa mở được trên trình duyệt này. Cách khắc phục: chọn ảnh JPG/PNG khác, chụp màn hình ảnh đó rồi chọn ảnh chụp màn hình, hoặc đổi định dạng ảnh của camera sang JPG (iPhone: Cài đặt › Camera › Định dạng › Tương thích nhất).';
function readImg(file,max=1200){return new Promise((res,rej)=>{
  const heic=/hei[cf]/i.test(file.type)||/.hei[cf]$/i.test(file.name||'');
  if(file.type && !file.type.startsWith('image/')) return rej(new Error(`"${file.name}" không phải là ảnh. Hãy chọn file ảnh JPG hoặc PNG.`));
  if(file.size>40*1024*1024) return rej(new Error('Ảnh quá lớn (trên 40 MB). Hãy chọn ảnh nhỏ hơn hoặc chụp lại với độ phân giải thấp hơn.'));
  const r=new FileReader();r.onerror=()=>rej(new Error('Không đọc được file ảnh. Có thể ảnh chưa tải xong từ iCloud/Google Photos: mở ảnh trong thư viện cho tải xong rồi chọn lại.'));
  r.onload=()=>{const im=new Image();
    im.onerror=()=>rej(new Error(heic?HEIC_HELP:'Ảnh này không mở được (file hỏng hoặc định dạng lạ). Hãy chọn ảnh JPG hoặc PNG khác.'));
    im.onload=()=>{try{const s=Math.min(1,max/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.82))}
      catch(e){rej(new Error('Ảnh quá nặng để xử lý trên máy này. Hãy chọn ảnh nhỏ hơn.'))}};
    im.src=r.result};
  r.readAsDataURL(file)})}
const mapUrl=s=>/^https?:/.test(s.address)?s.address:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(s.name+' '+s.address);

/* Icons nét mảnh kiểu Threads */
const I = (d,s=22,w=1.8)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ic = {
  home:s=>I('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',s),
  box:s=>I('<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',s),
  plus:s=>I('<path d="M12 5v14M5 12h14"/>',s,2.2),
  gift:s=>I('<path d="M12 3c2 3 6 4 6 9a6 6 0 0 1-12 0c0-5 4-6 6-9z"/><path d="M12 21v-6"/>',s),
  brush:s=>I('<circle cx="13.5" cy="6.5" r="1.3"/><circle cx="17.5" cy="10.5" r="1.3"/><circle cx="8.5" cy="7.5" r="1.3"/><circle cx="6.5" cy="12.5" r="1.3"/><path d="M12 2a10 10 0 0 0 0 20c1.4 0 2-1 2-2 0-.6-.3-1-.6-1.4-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a5 5 0 0 0 5-5C22 6 17.5 2 12 2z"/>',s),
  search:s=>I('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',s),
  heart:s=>I('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',s),
  heartF:s=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="currentColor"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>`,
  clock:s=>I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',s),
  pin:s=>I('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',s),
  receipt:s=>I('<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>',s),
  camera:s=>I('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',s),
  file:s=>I('<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>',s),
  back:s=>I('<path d="m15 18-6-6 6-6"/>',s,2.2),
  x:s=>I('<path d="M18 6 6 18M6 6l12 12"/>',s,2),
  phone:s=>I('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',s),
  arrow:s=>I('<path d="M5 12h14M13 6l6 6-6 6"/>',s,2),
  minus:s=>I('<path d="M5 12h14"/>',s,2.4),
  check:s=>I('<path d="m5 12 5 5 9-10"/>',s,2.4),
  store:s=>I('<path d="M4 9 5 4h14l1 5M4 9v11h16V9M4 9c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3s3-1.3 3-3c0 1.7 1.3 3 3 3"/><path d="M10 20v-5h4v5"/>',s),
  edit:s=>I('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',s),
  image:s=>I('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',s),
  alert:s=>I('<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>',s),
  download:s=>I('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',s),
  list:s=>I('<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',s,2),
  grid:s=>I('<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>',s),
};
// Logo CREVIA (crevMark, crevWord, crevSign) nằm trong brand.js, nạp trước app.js

/* =========================================================
   4. THEME
   ========================================================= */
function applyTheme(t=S.profile.theme){
  const F=activeFestival(); // dịp lễ đang diễn ra thì dùng theme lễ hội, không đụng vào lựa chọn đã lưu
  const P=F||PALETTES[t.pattern]||PALETTES[0], T=F||PALETTES[t.text]||PALETTES[0], r=document.documentElement.style;
  r.setProperty('--ink',T.ink);
  ['p1','p2','p3','p4','on1'].forEach(k=>r.setProperty('--'+k,P[k]));
  Object.entries(F?.base||BASE).forEach(([k,v])=>r.setProperty('--'+k,v));
  const html=document.documentElement; FESTIVALS.forEach(f=>html.classList.toggle(f.cls,f===F));
  document.querySelector('meta[name=theme-color]')?.setAttribute('content',F?F.bar||F.p1:P.p4);
}
/* Cover Giáng sinh — chỉ 5 màu: trời Garland, tuyết Marshmallow rơi, dây cờ Ribbon, đồi tuyết, thông, trăng Sugar Cookie */
function xmasCover(){
  const C=XMAS, tree=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-3" y="30" width="6" height="9" fill="${C.cacao}"/>
    <path d="M0 -22 L18 8 H8 L22 32 H-22 L-8 8 H-18Z" fill="${C.garland}"/>
    <path d="M0 -31 l3 7 7 0 -6 4 2 7 -6 -4 -6 4 2 -7 -6 -4 7 0z" fill="${C.cookie}"/>
    <circle cx="-7" cy="14" r="2.6" fill="${C.ribbon}"/><circle cx="8" cy="22" r="2.6" fill="${C.ribbon}"/><circle cx="3" cy="2" r="2.2" fill="${C.cookie}"/></g>`;
  const flags=Array.from({length:14},(_,i)=>{const x=i*30+6, y=10+Math.sin(i/13*Math.PI)*12;
    return `<path d="M${x} ${y} h16 l-8 13z" fill="${i%2?C.marshmallow:C.ribbon}"/>`}).join('');
  return `<svg class="pat" viewBox="0 0 400 150" preserveAspectRatio="xMidYMid slice">
    <defs><pattern id="snow" width="40" height="40" patternUnits="userSpaceOnUse">
      <circle cx="6" cy="8" r="1.8" fill="${C.marshmallow}"/><circle cx="26" cy="20" r="1.2" fill="${C.marshmallow}"/><circle cx="16" cy="34" r="1.5" fill="${C.marshmallow}"/>
      <animateTransform attributeName="patternTransform" type="translate" from="0 0" to="8 40" dur="7s" repeatCount="indefinite"/></pattern></defs>
    <rect width="400" height="150" fill="${C.garland}"/>
    <circle cx="335" cy="52" r="20" fill="${C.cookie}"/>
    <rect width="400" height="150" fill="url(#snow)"/>
    <path d="M0 10 Q200 34 400 10" stroke="${C.cookie}" stroke-width="1.5" fill="none"/>${flags}
    <path d="M0 122 C 70 96, 140 126, 210 108 S 340 92, 400 110 V150 H0z" fill="${C.cookie}"/>
    ${tree(60,88,.9)}${tree(110,100,.7)}${tree(285,86,.95)}${tree(240,104,.6)}
    <path d="M0 134 C 90 116, 170 146, 260 128 S 370 120, 400 128 V150 H0z" fill="${C.marshmallow}"/>
  </svg>`;
}
function coverPattern(){
  const F=activeFestival(); if(F?.cover) return F.cover();
  return `<svg class="pat" viewBox="0 0 400 150" preserveAspectRatio="xMidYMid slice">
    <defs><pattern id="dp" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.6" fill="var(--p2)"/></pattern></defs>
    <rect width="400" height="150" fill="var(--p3)"/><rect width="400" height="150" fill="url(#dp)"/>
    <path d="M0 110 C 80 70, 150 150, 240 105 S 360 70, 400 95 V150 H0z" fill="var(--p2)"/>
    <path d="M0 130 C 90 105, 170 160, 260 128 S 370 110, 400 122 V150 H0z" fill="var(--p1)"/>
    <circle cx="330" cy="40" r="26" fill="var(--p4)"/><circle cx="60" cy="38" r="12" fill="var(--p4)"/>
  </svg>`;
}

/* =========================================================
   5. KHUNG + ĐIỀU HƯỚNG
   ========================================================= */
function render(){
  applyTheme();
  const sc = $('#sc'), y = sc ? sc.scrollTop : 0, pg = $('.page'), py = pg ? pg.scrollTop : 0, hadPage = !!pg;
  if(U.view==='products'){U.view='stock';U.kho='goods';} // trang Thành phẩm cũ nay nằm trong Kho
  const v = {home:vHome, stock:vStock, sales:vSales, trend:vTrend, theme:vTheme}[U.view]();
  const l2 = $('#layer2');
  const wide = U.view==='trend' || (U.view==='sales' && SL.tab==='pl'); // màn hình rộng: hai báo cáo này dùng nhiều cột
  $('#app').innerHTML = `<div class="scroll${wide?' wide':''}" id="sc">${v}</div>${nav()}${U.page?U.page():''}${U.sheet?`<div class="scrim" onclick="closeSheet()"></div><div class="sheet"><div class="grab"></div>${U.sheet()}</div>`:''}`;
  if(l2 && U.sheet) $('#app').appendChild(l2); // bảng thứ hai (nếu đang mở) vẫn nằm trên cùng
  $('#sc').scrollTop = y;
  const p2=$('.page'); if(p2){ if(U.anim) p2.classList.add('anim'); else if(hadPage) p2.scrollTop=py; }
  U.anim=false;
}
function go(v){U.view=v;U.page=null;U.sheet=null;U.back=null;render();$('#sc').scrollTop=0}
function nav(){
  const b=(v,icon,lb)=>`<button class="${U.view===v?'on':''}" onclick="go('${v}')" aria-label="${lb}">${icon(25)}<span class="nl">${lb}</span></button>`;
  // Giao diện & nhóm: bấm ảnh đại diện ở góc trên hoặc nút ✎ ở Trang chủ
  // Trên máy tính (từ 1024px) thanh này thành menu dọc bên trái, có chữ, nút ＋ lên đầu (xem styles.css)
  return `<nav class="nav"><div class="nav-brand">CREVIA</div>${b('home',ic.home,'Trang chủ')}${b('stock',ic.box,'Kho')}<button class="plus" onclick="openAdd()" aria-label="Thêm">${ic.plus(24)}<span class="nl">Thêm mới</span></button>${b('sales',icCart,'Bán hàng')}${b('trend',trIc,'Xu hướng')}</nav>`;
}
function topbar(title,right=''){return `<div class="topbar"><button class="av-btn" onclick="go('theme')" aria-label="Giao diện & nhóm">${avatarHTML('mini-av')}</button><h1>${title}</h1>${right}</div>`}
function closeSheet(){L2_UNDER=null;closeSheet2();U.sheet=null;render()}
function sheet(fn){L2_UNDER=null;closeSheet2();U.sheet=fn;render(); const s=$('.sheet'); if(s) s.scrollTop=0}
/* Bảng thứ hai chồng lên bảng đang mở. Không vẽ lại màn hình, nên form bên dưới giữ nguyên mọi thứ đã nhập. */
let L2_UNDER=null; // bảng chồng đang tạm cất khi mở thêm một bảng nữa (tạo nguyên liệu từ form màu/size); đóng bảng trên thì hiện lại
function sheet2(html){const under=L2_UNDER;L2_UNDER=null;closeSheet2();L2_UNDER=under;$('#app').insertAdjacentHTML('beforeend',`<div id="layer2"><div class="scrim s2" onclick="closeSheet2()"></div><div class="sheet s2"><div class="grab"></div>${html}</div></div>`)}
function closeSheet2(){$('#layer2')?.remove(); if(L2_UNDER){$('#app').appendChild(L2_UNDER);L2_UNDER=null}}

/* =========================================================
   6. TRANG CHỦ
   ========================================================= */
function onboarding(){
  return `<div class="box" style="background:var(--p3);border-color:var(--p3)">
    <h4 style="color:var(--ink)">${activeFestival()?"✦":"🌷"} Bắt đầu nào!</h4>
    <div style="font-size:13.5px;color:var(--sub);margin-bottom:10px">Kho đang trống. Thêm nguyên liệu đầu tiên, nhập từ file, hoặc dùng dữ liệu mẫu để xem thử.</div>
    <button class="primary" onclick="openMaterialForm()">${ic.plus(18)} Thêm nguyên liệu</button>
    <div class="f2" style="margin-top:0"><button class="ghost" onclick="openImport()">Nhập từ file CSV</button><button class="ghost" onclick="loadSample()">Dữ liệu mẫu</button></div>
  </div>`;
}
function loadSample(){act(()=>api('POST','/api/seed'),'Đã nạp dữ liệu mẫu')}

function vHome(){
  const p=S.profile, lowN=S.materials.filter(low).length;
  const recent=S.receipts.filter(r=>Date.now()-r.date<30*DAY);
  const month=recent.reduce((s,r)=>s+r.total,0);
  const totalCan=S.products.filter(making).reduce((s,x)=>s+canMake(x),0);
  const empty=!S.materials.length&&!S.products.length&&can('mat'), F=activeFestival();
  const openN=(S.orders||[]).filter(o=>['cho','lam','da'].includes(o.status)).length, shipN=(S.orders||[]).filter(o=>o.status==='da').length;
  // Phần đầu gọn (~120 px): vẫn có ảnh bìa + avatar của người dùng, chỉ 1 nút Tùy chỉnh. Việc cần làm hôm nay nằm ngay màn hình đầu.
  return `
  <div class="cover cover-s">${p.cover?`<img src="${esc(p.cover)}" alt="">`:coverPattern()}
    ${F?`<span class="fest-badge">✦ ${F.greet||F.name}</span>`:''}</div>
  <div class="head">
    ${avatarHTML('av-mid')}
    <div class="hd-txt"><div class="brand-name">${esc(p.name)}</div>
      <div class="hd-sub">${esc(p.handle)}${can('mat')?` · ${S.materials.length} nguyên liệu`:''} · ${S.products.length} thành phẩm</div></div>
    <button class="round-btn" onclick="go('theme')" aria-label="Tùy chỉnh trang">${ic.edit(20)}</button>
  </div>
  ${empty?onboarding():`<div class="sec-t">Hôm nay</div>${dueCard()}
  <div class="today">
    ${can('mat')?`<button class="tcard t-low" onclick="U.filter='low';U.store=null;U.kho='mat';go('stock')">${ic.alert(20)}<b>${lowN} loại</b><span>${lowN?'sắp hết, cần mua':'không món nào sắp hết'}</span></button>`:''}
    <button class="tcard t-can" onclick="SL.filter='all';go('sales')">${icCart(20)}<b>${openN} đơn</b><span>${shipN?`${shipN} đơn cần gửi`:'đang xử lý'}</span></button>
    ${can('mat')&&can('revenue')?`<button class="tcard t-spend" onclick="U.homeTab='receipts';render()">${ic.receipt(20)}<b>${moneyShort(month)}</b><span>chi 30 ngày · ${recent.length} hóa đơn</span></button>`
      :can('mat')?`<button class="tcard t-spend" onclick="openPlanner()">${ic.gift(20)}<b>${totalCan} sp</b><span>làm được từ kho</span></button>`:''}
  </div>
  <div class="quick">
    <button class="q-main" onclick="openOrderForm()">+ Đơn hàng</button>
    ${can('mat')?`<button onclick="openReceiptForm()">+ Hóa đơn</button>
    <button onclick="openMaterialForm()">+ Nguyên liệu</button>`:`<button onclick="openProductForm()">+ Thành phẩm</button>`}
  </div>`}
  ${planCard()}
  <div class="tabs">
    ${[['feed','Hoạt động'],...(can('mat')?[['receipts','Hóa đơn'],['stores','Nơi mua']]:[])].map(([k,l])=>`<button class="tab ${U.homeTab===k?'on':''}" onclick="U.homeTab='${k}';render()">${l}</button>`).join('')}
  </div>
  ${U.homeTab==='receipts'&&S.receipts.length?searchBar('rc','Tìm nơi mua, nguyên liệu, ghi chú, ngày…','homeList','receiptList')
    :U.homeTab==='stores'&&S.stores.length?searchBar('st','Tìm tên, địa chỉ, nguyên liệu…','homeList','storeList'):''}
  <div class="dlist" id="homeList">${U.homeTab==='feed'?feed():U.homeTab==='receipts'?receiptList():storeList()}</div>`; // dlist: 2 cột trên màn rộng
}

function feed(){
  const p=S.profile, logs=S.logs;
  if(!logs.length) return `<div class="empty">Chưa có hoạt động nào.<br>Nhập hóa đơn hoặc ghi nhận thành phẩm để bắt đầu.</div>`;
  return logs.map(l=>{
    let txt='', media='', chips='', reply='';
    if(l.type==='receipt'){const r=S.receipts.find(x=>x.id===l.ref); if(!r) return ''; const st=store(r.store);
      txt=`Nhập hàng${st?` từ <span class="hl">${esc(st.name)}</span>`:''} — ${r.items.length} loại nguyên liệu, tổng <span class="hl">${money(r.total)}</span>`;
      chips=r.items.map(i=>{const m=mat(i.m);return m?`<span class="pill">${m.emoji} +${num(i.q)} ${esc(m.unit)} ${esc(m.name)}</span>`:''}).join('');
      media=`<div class="m" onclick="openReceipt('${r.id}')">${r.photo?`<img src="${esc(r.photo)}" loading="lazy">`:`<div class="ph"><span>🧾</span></div>`}</div>`+r.items.slice(0,2).map(i=>{const m=mat(i.m);return m?`<div class="m" onclick="openMaterial('${m.id}')">${img(m.photo,m.emoji)}</div>`:''}).join('');
      reply=st&&st.address?`${ic.pin(13)} ${esc(st.address)}`:'';
    } else if(l.type==='made'){const x=prod(l.ref); if(!x) return '';
      txt=`Hoàn thành <span class="hl">${num(l.n)} × ${esc(x.name)}</span> ✨ mất khoảng ${dur(x.minutes*l.n)}.`;
      media=`<div class="m" onclick="openProduct('${x.id}')">${img(x.photo,x.emoji)}</div>`;
      const own=new Set(variantsOf(x.id).flatMap(v=>Object.keys(v.swap||{}))); // nguyên liệu khác nhau theo màu: bài đăng không ghi màu nên không nêu
      chips=x.recipe.filter(r=>!own.has(r.m)).map(r=>{const m=mat(r.m);return m?`<span class="pill">−${num(r.q*l.n)} ${esc(m.unit)} ${esc(m.name)}</span>`:''}).join('');
    } else if(l.type==='product'){const x=prod(l.ref); if(!x) return '';
      txt=`Thêm công thức mới: <span class="hl">${esc(x.name)}</span> · ${x.recipe.length} nguyên liệu · ${dur(x.minutes)}/sp`;
      media=`<div class="m" onclick="openProduct('${x.id}')">${img(x.photo,x.emoji)}</div>`;
    } else if(l.type==='material'){const m=mat(l.ref); if(!m) return '';
      txt=`Thêm nguyên liệu <span class="hl">${esc(m.name)}</span> — ${num(l.n)} ${esc(m.unit)}`;
      media=`<div class="m" onclick="openMaterial('${m.id}')">${img(m.photo,m.emoji)}</div>`;
    } else return '';
    const who = member(l.user); // ai trong nhóm đã làm việc này
    return `<div class="post">
      <div class="post-l">${who?memberAv(who):avatarHTML('')}${reply?'<div class="tline"></div><div class="mini">📍</div>':''}</div>
      <div class="post-b">
        <div class="post-h"><b>${esc(who?who.name:p.handle)}</b><span class="t">${ago(l.ts)}</span></div>
        <div class="post-txt">${txt}</div>
        ${chips?`<div class="chip-line">${chips}</div>`:''}
        ${media?`<div class="media">${media}</div>`:''}
        <div class="acts"><button class="${l.liked?'liked':''}" onclick="like('${l.id}')">${l.liked?ic.heartF(19):ic.heart(19)} ${l.likes+(l.liked?1:0)||''}</button></div>
        ${reply?`<div class="reply-hint" style="display:flex;gap:4px;align-items:center">${reply}</div>`:''}
      </div></div>`;
  }).join('');
}
// Thẻ nhắc giao ở Trang chủ: đơn quá hẹn, giao hôm nay, ngày mai
function dueCard(){
  const g=dueGroups(), n=g.late.length+g.today.length+g.tomorrow.length; if(!n) return '';
  const parts=[g.late.length&&`<b class="warn">${g.late.length} quá hẹn</b>`, g.today.length&&`<b>${g.today.length} hôm nay</b>`, g.tomorrow.length&&`${g.tomorrow.length} ngày mai`].filter(Boolean);
  const first=[...g.late,...g.today,...g.tomorrow][0];
  return `<button class="due-card" onclick="openDue()">${icBell(20)}<div><span>Giao hàng: ${parts.join(' · ')}</span><small>#${first.num} ${esc(first.customer||'Khách lẻ')} · ${esc(dueLabel(first))}${n>1?` · và ${n-1} đơn khác`:''}</small></div><span class="due-go">›</span></button>`;
}
function like(id){const l=S.logs.find(x=>x.id===id);l.liked=!l.liked;render();api('POST',`/api/logs/${id}/like`).catch(e=>toast(e.message))}

function receiptList(){
  const q=qOf('rc'), rs=S.receipts.filter(r=>hit(q,store(r.store)?.name,r.note,new Date(r.date).toLocaleDateString('vi-VN'),r.total,r.items.map(i=>mat(i.m)?.name)));
  if(q&&!rs.length) return noHit(q);
  return (q?'':`<button class="item" onclick="openReceiptForm()"><div class="store-ic" style="border-radius:14px">${ic.camera(22)}</div><div class="mid"><div class="nm" style="color:var(--ink)">Chụp / tải hóa đơn mới</div><div class="sub">Lưu ảnh, nơi mua và tự cộng vào kho</div></div></button>`)+
  rs.map(r=>{const st=store(r.store);return `<button class="item" onclick="openReceipt('${r.id}')">
    <div class="thumb">${r.photo?`<img src="${esc(r.photo)}" loading="lazy">`:`<div class="ph sm"><span>🧾</span></div>`}</div>
    <div class="mid"><div class="nm">${esc(st?.name||'Không rõ nơi mua')}</div><div class="sub">${new Date(r.date).toLocaleDateString('vi-VN')} · ${r.items.length} mặt hàng</div></div>
    <div class="qty"><b>${money(r.total)}</b></div></button>`}).join('')+`<div class="imp-row">${impLink('receipts','Nhập nhiều hóa đơn từ file CSV')}</div>`;
}
function storeList(){
  const q=qOf('st'), ss=S.stores.filter(s=>hit(q,s.name,s.address,s.type,S.materials.filter(m=>m.store===s.id).map(m=>m.name)));
  if(q&&!ss.length) return noHit(q);
  return ss.map(s=>{const n=S.materials.filter(m=>m.store===s.id).length, spent=S.receipts.filter(r=>r.store===s.id).reduce((a,r)=>a+r.total,0);
    return `<button class="item" onclick="openStore('${s.id}')"><div class="store-ic">${ic.store(22)}</div>
    <div class="mid"><div class="nm">${esc(s.name)} <span class="pill" style="font-size:10.5px;padding:1px 7px">${esc(s.type)}</span></div><div class="sub">${ic.pin(13)} ${esc(s.address||'Chưa có địa chỉ')}</div></div>
    <div class="qty"><b style="font-size:14px">${money(spent)}</b><div>${n} nguyên liệu</div></div></button>`}).join('')+
  `<div style="padding:12px 16px"><button class="ghost" onclick="openStoreForm()">+ Thêm nơi mua</button>${impLink('stores')}</div>`;
}

/* =========================================================
   7. KHO NGUYÊN LIỆU
   ========================================================= */
/* Bộ lọc: U.filter = 'all' | 'low', U.store = id nơi mua hoặc null (gộp vào 1 chip "Nơi mua ▾").
   Kiểu xem (danh sách / lưới ảnh) nhớ trên máy. */
const stockView = () => { try{ return localStorage.getItem('stockView')==='grid'?'grid':'list' }catch(e){ return 'list' } };
function setStockView(v){ try{ localStorage.setItem('stockView',v) }catch(e){} render() }
function stockFiltered(){
  let list=S.materials.filter(m=>kindOf(m)===(U.mk||'main')&&hit(U.q,m.name,m.unit,store(m.store)?.name,grp(m.group)?.name));
  if(U.filter==='low') list=list.filter(low);
  if(U.store) list=list.filter(m=>m.store===U.store);
  return list;
}
function vStock(){
  if(!can('mat')) U.kho='goods';
  if(U.kho==='goods') return vGoods();
  if(U.store&&!store(U.store)) U.store=null;
  const lowN=S.materials.filter(low).length, val=S.materials.reduce((s,m)=>s+m.stock*m.price,0), st=U.store&&store(U.store), grid=stockView()==='grid';
  return `<div class="topbar kho-top"><div class="kt"><h1>Kho nguyên liệu</h1>
      <div class="kt-sub">${S.materials.length} loại${lowN?` · <b>${lowN} sắp hết</b>`:''}${val?` · tồn ≈ ${moneyShort(val)}`:''}</div></div>
    <div class="vtog" role="group" aria-label="Kiểu hiển thị">
      <button class="${grid?'':'on'}" onclick="setStockView('list')" aria-label="Danh sách" aria-pressed="${!grid}">${ic.list(18)}</button>
      <button class="${grid?'on':''}" onclick="setStockView('grid')" aria-label="Lưới ảnh" aria-pressed="${grid}">${ic.grid(18)}</button></div>
    <button class="add-btn" onclick="openMaterialForm()" aria-label="Thêm nguyên liệu">${ic.plus(22)}</button></div>
  ${khoSeg()}
  ${mkSeg()}
  <div class="search">${ic.search(18)}<input id="q" placeholder="Tìm nguyên liệu…" aria-label="Tìm nguyên liệu" value="${esc(U.q)}" oninput="U.q=this.value;$('#stockList').innerHTML=stockRows()"></div>
  <div class="chips">
    <button class="chip ${U.filter==='all'&&!U.store?'on':''}" onclick="U.filter='all';U.store=null;render()">Tất cả</button>
    ${lowN||U.filter==='low'?`<button class="chip warn-chip ${U.filter==='low'?'on':''}" onclick="U.filter=U.filter==='low'?'all':'low';render()" aria-pressed="${U.filter==='low'}">Sắp hết · ${lowN}</button>`:''}
    ${S.stores.length?`<button class="chip ${st?'on':''}" onclick="openStoreFilter()">${st?esc(st.name):'Nơi mua'} ▾</button>`:''}
  </div>
  <div id="stockList">${stockRows()}</div>
  ${U.sel?selBar():''}
  <div class="imp-row">${impLink('materials')}</div>`;
}
function stockRows(){
  if(!S.materials.length) return `<div class="empty">Kho đang trống.<br><br><button class="ghost" style="width:auto;padding:10px 18px" onclick="openMaterialForm()">+ Thêm nguyên liệu</button></div>`;
  const list=stockFiltered();
  if(!list.length) return `<div class="empty">${U.q||U.filter==='low'||U.store?'Không có nguyên liệu phù hợp.':`Chưa có ${KIND_L[U.mk||'main'].toLowerCase()} nào.<br><span class="sl-hint">Thêm mới, hoặc bấm <b>Chuyển nhóm</b> để đưa nguyên liệu có sẵn vào đây.</span>`}</div>`;
  if(stockView()==='grid'&&!U.sel) return `<div class="mgrid">${list.map(matCard).join('')}</div>`;
  if((U.mk||'main')!=='main') return groupedRows(list, matRow);
  // Món sắp hết được ghim lên đầu, kèm nút "+ Mua" mở thẳng form hóa đơn
  const lo=list.filter(low), ok=list.filter(m=>!low(m));
  return (lo.length?`<div class="grp low">Cần mua thêm</div><div class="dlist">${lo.map(matRow).join('')}</div>`:'')+
    (ok.length?`${lo.length?'<div class="grp">Còn đủ</div>':''}<div class="dlist">${ok.map(matRow).join('')}</div>`:'');
}
const stockPct = m => Math.max(6,Math.min(100,m.stock/Math.max(m.min*3,1)*100));
// Sắp hết báo bằng 3 tín hiệu (icon, chữ "Còn x / mức y", thanh có sọc) nên đúng với mọi bảng màu
function matRow(m){
  if(U.sel) return selRow(m);
  const st=store(m.store), lo=low(m);
  return `<div class="item mat"><button class="mat-main" onclick="openMaterial('${m.id}')"><div class="thumb">${img(m.photo,m.emoji,'sm')}</div>
    <div class="mid"><div class="nm">${esc(m.name)}</div>
      ${lo?`<div class="low-badge">${ic.alert(12)} Còn ${num(m.stock)} / mức ${num(m.min)} ${esc(m.unit)}</div>`
          :`<div class="sub">${ic.store(13)} ${esc(st?.name||'—')} · ${money(m.price)}/${esc(m.unit)}${m.specQty?` · ${esc(specTxt(m))}`:''}</div>`}
      <div class="bar ${lo?'low':''}"><i style="width:${stockPct(m)}%"></i></div></div>
    ${lo?'':`<div class="qty"><b>${num(m.stock)}</b><div>${esc(m.unit)}</div></div>`}</button>
    ${lo?`<button class="buy-btn" onclick="openReceiptForm('${m.id}')" aria-label="Mua thêm ${esc(m.name)}">+ Mua</button>`:''}</div>`;
}
function matCard(m){
  return `<button class="mcard" onclick="openMaterial('${m.id}')"><div class="mimg">${img(m.photo,m.emoji)}${low(m)?'<span class="low-tag">Sắp hết</span>':''}</div>
    <div class="nm">${esc(m.name)}</div><div class="st"><b>${num(m.stock)}</b> ${esc(m.unit)}</div></button>`;
}
function openStoreFilter(){sheet(()=>`<h2>Lọc theo nơi mua</h2><div class="lead">Chỉ hiện nguyên liệu mua ở một nơi.</div>
  ${[[null,'Tất cả nơi mua',S.materials.length],...S.stores.map(s=>[s.id,s.name,S.materials.filter(m=>m.store===s.id).length])]
    .map(([id,n,c])=>`<button class="opt" onclick="U.store=${id?`'${id}'`:'null'};closeSheet()" aria-pressed="${(U.store||null)===id}"><span class="oi">${ic.store(22)}</span>
      <span style="flex:1;min-width:0"><b>${esc(n)}</b><small>${c} nguyên liệu</small></span>${(U.store||null)===id?`<span style="color:var(--ink)">${ic.check(20)}</span>`:''}</button>`).join('')}`)}

/* =========================================================
   8. THÀNH PHẨM
   ========================================================= */
function openProduct(id){U.anim=true;U.page=()=>productPage(id);render()}
function productPage(id){
  const p=prod(id); if(!p){U.page=null;return ''} const c=canMake(p), cst=cost(p)+(p.pack||0); // giá vốn = nguyên liệu + bao bì
  return `<div class="page">
  <div class="d-hero">${img(p.photo,p.emoji)}<div class="d-top"><button onclick="U.page=U.back;U.back=null;render()" aria-label="Quay lại">${ic.back(20)}</button><button onclick="openProductForm('${p.id}')" aria-label="Sửa">${ic.edit(18)}</button></div></div>
  <div class="d-body">
    <div class="d-title">${esc(p.name)}</div>
    ${p.stopped?`<div class="stop-note">${ic.alert(16)}<div><b>Đã dừng sản xuất từ ${new Date(p.stopped).toLocaleDateString('vi-VN')}</b>Không còn trong kế hoạch làm đồ, không làm lô mới, không nhận đơn đặt làm. Hàng còn trong kho vẫn bán được.</div></div>`:''}
    <div class="d-meta"><span class="meta">${ic.clock(15)} ${dur(p.minutes)} / sp</span><span class="meta">${ic.box(15)} ${p.recipe.length} nguyên liệu</span></div>
    ${can('revenue')?`<div class="kv"><div><small>Giá vốn</small><b>${money(cst)}</b></div><div><small>Giá bán</small><b>${money(p.price)}</b></div><div><small>Lãi / sp</small><b style="color:var(--ink)">${money(p.price-cst)}</b></div></div>${costBreakdown(p)}`
      :`<div class="kv"><div><small>Giá bán</small><b>${money(p.price)}</b></div>${can('mat')?`<div><small>Làm được</small><b>${c} sp</b></div>`:''}</div>`}
    ${goodsSection(p)}
    ${can('mat')?`<div class="section-h" style="padding:20px 0 4px"><h3>Định mức cho 1 thành phẩm</h3></div>
    ${can('goods')&&variantsOf(p.id).some(v=>v.name)?`<div class="sl-hint" style="margin:0 0 4px">Công thức chung. Màu/size nào dùng nguyên liệu khác thì bấm vào màu đó ở Tồn kho để chọn.</div>`:''}
    <div class="recipe">${p.recipe.length?p.recipe.map(r=>{const m=mat(r.m); if(!m) return ''; const ok=m.stock>=r.q-1e-9;
      return `<div class="rrow" onclick="openMaterial('${m.id}')"><span class="dot ${ok?'':'no'}"></span><span class="nm">${m.emoji} ${esc(m.name)}</span><span class="need">${num(r.q)} ${esc(m.unit)}</span><span class="have">kho: ${num(m.stock)}</span></div>`}).join(''):'<div style="color:var(--muted)">Chưa có nguyên liệu — bấm ✎ để thêm.</div>'}</div>
    <div style="font-size:12.5px;color:var(--muted);margin-top:6px">Kho nguyên liệu đủ làm thêm ${c} sp.</div>`:''}
    ${can('revenue')?`<button class="ghost" style="margin-top:14px" onclick="openPricing('${p.id}')">${icTag(18)} Định giá món này</button>`:''}
    ${sellSection(p)}
    ${movesSection(p)}
    <button class="ghost" style="margin-top:14px" onclick="toggleStop('${p.id}',${!p.stopped})">${p.stopped?`${ic.plus(18)} Làm lại món này`:`${ic.x(18)} Dừng sản xuất món này`}</button>
    ${S.me?.role==='owner'?`<button class="ghost" style="margin-top:14px" onclick="U.page=null;U.view='trend';TR.tab='scan';trLoad().then(()=>trOpenScan({mode:'product',productIds:['${p.id}']}))">${trIc(18)} Tìm xu hướng cho món này</button>`:''}
  </div></div>`;
}
function toggleStop(id,stop){
  if(stop&&!confirm('Dừng sản xuất món này? Món sẽ không còn trong kế hoạch làm đồ và không nhận đơn đặt làm. Hàng còn trong kho vẫn bán được. Bạn có thể làm lại bất cứ lúc nào.')) return;
  act(()=>api('POST',`/api/products/${id}/stop`,{stopped:stop}),stop?'Đã dừng sản xuất món này':'Món này đã được làm lại');
}
/* =========================================================
   9. GIAO DIỆN & THƯƠNG HIỆU
   ========================================================= */
function vTheme(){
  const p=S.profile,t=p.theme, empty=!S.materials.length&&!S.products.length;
  const owner=S.me.role==='owner', F=activeFestival();
  return topbar('Giao diện & nhóm')+`
  <div class="lbl">Nhóm của bạn<small>Mỗi người đăng nhập bằng tên + mã PIN riêng. Bảng tin ghi rõ ai đã làm gì.</small></div>
  <div style="padding:4px 16px 0">${S.members.map(u=>`<div class="mrow">${memberAv(u)}<div style="flex:1;min-width:0"><b>${esc(u.name)}</b>${u.id===S.me.id?' <span style="color:var(--muted);font-size:12.5px">(bạn)</span>':''}<div style="font-size:12.5px;color:var(--muted)">${ROLE(u.role)}${owner&&u.role!=='owner'&&u.perms?' · xem: '+(PERM_LABELS.filter(([k])=>u.perms[k]).map(([,l])=>l.replace('Xem ','')).join(', ')||'chỉ bán hàng'):''}</div></div>
      ${owner?`<button class="icon-btn" onclick="openMemberForm('${u.id}')" aria-label="Sửa ${esc(u.name)}">${ic.edit(18)}</button>`:''}</div>`).join('')}
    ${owner?`<button class="ghost" onclick="openMemberForm()">+ Thêm thành viên</button>`:''}
    <button class="ghost qr-open" onclick="openQr()">${ic.phone(18)} Đăng nhập trên điện thoại</button>
    <div class="f2" style="margin-top:0"><button class="ghost" onclick="openPinForm()">Đổi mã PIN</button><button class="ghost" onclick="logout()">Đăng xuất</button></div>
  </div>`+`
  <div class="prev"><div class="pc">${p.cover?`<img src="${esc(p.cover)}" style="width:100%;height:100%;object-fit:cover">`:coverPattern()}</div>
    <div class="pb">${avatarHTML('')}<div><div class="pt">${esc(p.name)}</div><div class="ps">${esc(p.handle)}</div></div>
    <span class="go" style="width:42px;height:42px;margin-left:auto">${ic.arrow(18)}</span></div></div>

  <div class="lbl">Thanh thương hiệu<small>Ảnh bìa, ảnh đại diện tròn và tên hiển thị trên trang chủ.</small></div>
  <div class="ed">
    <div class="f2" style="margin:8px 0 12px">
      <label class="upl" style="flex-direction:column;text-align:center;gap:6px"><div class="pv" style="width:100%;height:56px">${p.cover?`<img src="${esc(p.cover)}">`:ic.image(22)}</div>Ảnh bìa<input type="file" accept="image/*" hidden onchange="setProfileImg(this,'cover',1600)"></label>
      <label class="upl" style="flex-direction:column;text-align:center;gap:6px"><div class="pv" style="border-radius:50%;width:56px;height:56px">${p.avatar?`<img src="${esc(p.avatar)}">`:ic.camera(22)}</div>Ảnh đại diện<input type="file" accept="image/*" hidden onchange="setProfileImg(this,'avatar',480)"></label>
    </div>
    <div class="f"><label>Tên thương hiệu / tên bạn</label><input class="in" maxlength="80" value="${esc(p.name)}" onchange="saveProfile({name:this.value})"></div>
    <div class="f2"><div class="f"><label>Tên người dùng</label><input class="in" maxlength="60" value="${esc(p.handle)}" onchange="saveProfile({handle:this.value})"></div>
    <div class="f"><label>Giới thiệu ngắn</label><input class="in" maxlength="300" value="${esc(p.bio)}" onchange="saveProfile({bio:this.value})"></div></div>
    ${p.cover||p.avatar?`<button class="link-btn" onclick="saveProfile({cover:null,avatar:null},'Đã dùng lại ảnh mặc định')">↺ Dùng lại ảnh bìa và ảnh đại diện mặc định</button>`:''}
  </div>

  <div class="lbl">Giao diện lễ hội<small>Tự đổi màu trong dịp lễ, hết dịp tự quay về bảng màu bạn chọn bên dưới.</small></div>
  <div style="margin-top:8px">${FESTIVALS.map(f=>{const on=F?.id===f.id;return `<div class="pal ${on?'on':''}" style="cursor:default">
    <div class="sw">${['p1','p2','p3','p4'].map(k=>`<i style="background:${f[k]}"></i>`).join('')}<i style="background:${f.ink}"></i></div>
    <div><div class="pn" style="color:${f.ink}">${f.emoji} ${f.name}</div><div class="pm">${fmtMD(f.from)} → ${fmtMD(f.to)} · ${on?'<b style="color:var(--ink)">đang bật</b>':'tự bật khi đến dịp'}</div></div></div>`}).join('')}</div>
  <label class="toggle"><input type="checkbox" ${S.profile.festival!==false?'checked':''} onchange="saveFestival(this.checked)"><span></span>Tự đổi giao diện vào dịp lễ</label>

  <div class="lbl">Bảng màu có sẵn<small>Đổi cả màu chữ nhấn và màu pattern cùng lúc.</small></div>
  ${F?`<div class="note" style="margin:8px 16px">${F.emoji} Đang dùng giao diện ${F.name} đến ${fmtMD(F.to)}. Bảng màu bạn chọn ở đây sẽ được lưu và tự dùng lại sau dịp lễ.</div>`:''}
  <div style="margin-top:8px">${PALETTES.map((P,i)=>`<button class="pal ${t.text===i&&t.pattern===i?'on':''}" onclick="setTheme(${i},${i})">
    <div class="sw">${['p1','p2','p3','p4'].map(k=>`<i style="background:${P[k]}"></i>`).join('')}</div>
    <div><div class="pn" style="color:${P.ink}">${P.emoji} ${P.name}</div><div class="pm">${P.mood}</div></div>
    <span class="chk">${t.text===i&&t.pattern===i?ic.check(14):''}</span></button>`).join('')}</div>

  <div class="lbl">Tự phối màu<small>Chọn riêng màu chữ và màu pattern.</small></div>
  <div style="padding:8px 16px 0;font-size:13px;color:var(--muted);font-weight:600">Màu chữ</div>
  <div class="dots">${PALETTES.map((P,i)=>`<button class="dotc ${t.text===i?'on':''}" style="background:${P.ink}" title="${P.name}" aria-label="Màu chữ ${P.name}" onclick="setTheme(${i},null)"></button>`).join('')}</div>
  <div style="padding:12px 16px 0;font-size:13px;color:var(--muted);font-weight:600">Màu pattern</div>
  <div class="dots">${PALETTES.map((P,i)=>`<button class="pat-dot ${t.pattern===i?'on':''}" title="${P.name}" aria-label="Pattern ${P.name}" onclick="setTheme(null,${i})">${['p1','p2','p3'].map(k=>`<i style="background:${P[k]}"></i>`).join('')}</button>`).join('')}</div>

  <div class="lbl">Dữ liệu<small>Dữ liệu lưu trên máy chủ và dùng chung cho cả nhóm.</small></div>
  <div style="padding:8px 16px 30px">
    ${owner?`<a class="ghost" style="display:flex;justify-content:center;gap:8px;text-decoration:none" href="/api/export" download>${ic.download(18)} Xuất bản sao lưu (JSON)</a>
    <button class="ghost" onclick="openPaymentForm()">${icQr(18)} Mã QR nhận tiền</button>`:''}
    ${empty?`<button class="ghost" onclick="loadSample()">Nạp dữ liệu mẫu để xem thử</button>`:''}
  </div>
  <div class="crev-foot">${crevMark(18,'small')}${crevWord(13)}<span>· Create your own way</span></div>`;
}
function setTheme(text,pattern){
  const t={...S.profile.theme}; if(text!==null)t.text=text; if(pattern!==null)t.pattern=pattern;
  S.profile.theme=t; render(); // đổi ngay, lưu nền
  api('PUT','/api/profile',{theme:t}).catch(e=>toast(e.message));
}
function saveProfile(b,msg){act(()=>api('PUT','/api/profile',b),msg)}
async function setProfileImg(input,key,max){const f=input.files[0];input.value='';if(!f)return;
  try{const d=await readImg(f,max);await act(()=>api('PUT','/api/profile',{[key]:d}),'Đã cập nhật '+(key==='cover'?'ảnh bìa':'ảnh đại diện'))}catch(e){toast(e.message)}}

/* =========================================================
   10. SHEETS — thêm / sửa / chi tiết
   ========================================================= */
function openAdd(){sheet(()=>`<h2>Thêm mới</h2><div class="lead">Bạn muốn ghi lại điều gì?</div>
  ${[['openOrderForm()',icCart,'Tạo đơn hàng','Khách chốt mua: có sẵn hoặc đặt làm, thu cọc / COD'],
     ...(can('mat')?[['openMaterialForm()',ic.box,'Nhập nguyên liệu','Tên, đơn vị, số lượng, giá, nơi mua, ảnh']]:[]),
     ['openProductForm()',ic.gift,'Tạo thành phẩm','Định mức nguyên liệu + thời gian làm'],
     ...(can('mat')?[['openReceiptForm()',ic.receipt,'Thêm hóa đơn mua','Chụp hóa đơn, lưu địa chỉ, tự cộng kho']]:[]),
     ['openPlanner()',ic.clock,'Lên kế hoạch làm đồ','Gợi ý món theo kho và thời gian rảnh'],
     ...(can('reports')?[['openExpenseForm()',ic.receipt,'Thêm khoản chi','Quảng cáo, bao bì, ship… hoặc chi phí cố định hằng tháng']]:[]),
     ['openImportHub()',ic.file,'Nhập dữ liệu từ file','Nguyên liệu, thành phẩm, hóa đơn, đơn hàng… từ file CSV / Excel']]
   .map(([f,i,t,s])=>`<button class="opt" onclick="${f}"><span class="oi">${i(22)}</span><span><b>${t}</b><small>${s}</small></span></button>`).join('')}`)}

const needMaterials = `<div class="note">Bạn cần thêm ít nhất 1 nguyên liệu trước. <a class="link-btn" style="display:inline" onclick="openMaterialForm()">Thêm nguyên liệu →</a></div>`;
function storeSelect(id){return `<select class="in" name="store" onchange="this.nextElementSibling.style.display=this.value==='__new'?'block':'none'">
  <option value="">— Chưa rõ —</option>${S.stores.map(s=>`<option value="${s.id}" ${s.id===id?'selected':''}>${esc(s.name)}</option>`).join('')}<option value="__new">+ Nơi mua mới…</option></select>
  <div style="display:none;margin-top:10px" class="note"><div class="f"><label>Tên nơi mua</label><input class="in" name="sname" placeholder="VD: Tiệm Len Nhà Mây"></div>
  <div class="f" style="margin:0"><label>Địa chỉ / link shop</label><input class="in" name="saddr" placeholder="Số nhà, đường… hoặc link Shopee"></div></div>`}
const storeBody = fd => ({store:fd.get('store'), newStore:{name:fd.get('sname'), address:fd.get('saddr')}});
/* Ô tải ảnh. Mặc định: điện thoại tự hỏi "Thư viện ảnh / Chụp ảnh". two=true: hiện 2 nút riêng Chụp ảnh / Thư viện. */
const icCam=I('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',16);
const icLib=I('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',16);
function uploader(label,hint,cur,emoji,two=false){
  const pv=`<div class="pv">${cur?`<img src="${esc(cur)}">`:`<span style="font-size:26px">${emoji}</span>`}</div>`;
  const hidden=`<input type="hidden" name="photo" value="${esc(cur||'')}">`;
  if(!two) return `<label class="upl">${pv}<span>${label}<small>${hint}</small></span>
  <input type="file" accept="image/*" hidden onchange="pickImg(this)"></label>${hidden}`;
  return `<div class="upl">${pv}<div style="flex:1;min-width:0"><span>${label}<small>${hint}</small></span>
    <div class="upl-btns">
      <label class="upl-b">${icCam} Chụp ảnh<input type="file" accept="image/*" capture="environment" hidden onchange="pickImg(this)"></label>
      <label class="upl-b">${icLib} Thư viện<input type="file" accept="image/*" hidden onchange="pickImg(this)"></label>
    </div></div></div>${hidden}`}

// Ảnh chọn xong gắn vào đúng form chứa nút (có thể đang mở 2 form chồng nhau)
async function pickImg(input){const f=input.files[0];input.value='';if(!f)return;const box=input.closest('form')||document;
  try{const d=await readImg(f);box.querySelector('[name=photo]').value=d;box.querySelector('.pv').innerHTML=`<img src="${d}">`}catch(e){toast(e.message)}}

/* --- nguyên liệu --- */
function openMaterialForm(id){
  sheet(()=>{const m=id?mat(id):null; return `<h2>${m?'Sửa':'Nhập'} nguyên liệu</h2><div class="lead">Thông tin để tính tồn kho và giá vốn.</div>
  ${materialFields(m,`saveMaterial(event,'${id||''}')`,m?`<button type="button" class="del" onclick="delMaterial('${m.id}')">Xóa nguyên liệu</button>`:'')}`})}
function materialFields(m,submit,extra=''){return `<form onsubmit="${submit}">
    <div class="f">${uploader('Ảnh nguyên liệu','Chụp hoặc chọn từ thư viện',m?.photo,m?.emoji||'📷')}</div>
    <div class="f"><label>Tên nguyên liệu</label><input class="in" name="name" required maxlength="200" value="${esc(m?.name||'')}" placeholder="VD: Hạt ngọc trai 8mm"></div>
    ${kindFields(m)}
    <div class="f2"><div class="f"><label>Số lượng tồn</label><input class="in" name="stock" type="number" min="0" step="any" required value="${m?.stock??''}"></div>
    <div class="f"><label>Đơn vị</label><input class="in" name="unit" required maxlength="20" value="${esc(m?.unit||'')}" placeholder="hạt, m, g, cuộn…"></div></div>
    <div class="f"><label>Định lượng mỗi đơn vị (nếu có)</label><div class="f2" style="margin:0"><input class="in" name="specQty" type="number" min="0" step="any" value="${m?.specQty||''}" placeholder="VD: 1,5 hoặc 200">
      <input class="in" name="specUnit" maxlength="20" value="${esc(m?.specUnit||'')}" placeholder="m khổ, gr, ml…"></div><div class="sl-hint">1 đơn vị mua có bao nhiêu: 1 mét vải khổ 1,5 m khổ; 1 hộp đất sét 200 gr.</div></div>
    <div class="f2"><div class="f"><label>Giá / đơn vị (đ)</label><input class="in" name="price" type="number" min="0" step="any" value="${m?.price??''}"></div>
    <div class="f"><label>Báo khi còn dưới</label><input class="in" name="min" type="number" min="0" step="any" value="${m?.min??''}"></div></div>
    <div class="f"><label>Nơi mua</label>${storeSelect(m?.store)}</div>
    <button class="primary">${ic.check(18)} Lưu nguyên liệu</button>
    ${extra}
  </form>`}
const materialBody = fd => ({name:fd.get('name'),stock:fd.get('stock'),unit:fd.get('unit'),price:fd.get('price'),min:fd.get('min'),photo:fd.get('photo')||null,
  specQty:fd.get('specQty')||0,specUnit:fd.get('specUnit')||'',...storeBody(fd),...kindBody(fd)});
// "1,5 m khổ/mét", "200 gr/hộp"
const specTxt = m => m.specQty ? `${num(m.specQty)} ${m.specUnit}/${m.unit}` : '';
async function saveMaterial(e,id){e.preventDefault();const form=e.target,body=materialBody(new FormData(form));
  await submitting(form,async()=>{ if(await act(()=>id?api('PUT',`/api/materials/${id}`,body):api('POST','/api/materials',body),'Đã lưu nguyên liệu')) closeSheet(); });
}

/* Tạo nguyên liệu mới ngay trong form thành phẩm: mở bảng chồng lên, lưu xong chọn sẵn vào hàng đang thêm.
   MAT_FOR = ô chọn nguyên liệu của hàng đó (null: thêm hàng mới ở cuối). */
let MAT_FOR=null;
function newMaterialFor(sel){
  if(sel){ sel.value=sel.dataset.prev||''; } // giữ lựa chọn cũ cho tới khi lưu xong
  MAT_FOR=sel;
  const base=sel?.dataset.base?mat(sel.dataset.base):null, back=base?'màu / size':'thành phẩm'; // base: đang chọn nguyên liệu riêng cho một màu/size
  if(base){ L2_UNDER=$('#layer2'); L2_UNDER.remove(); }
  sheet2(`<h2>Nguyên liệu mới</h2><div class="lead">Lưu xong bạn quay lại ${back}, nguyên liệu này được chọn sẵn. Thông tin ${back} đã nhập vẫn giữ nguyên.${base?` Giữ đơn vị <b>${esc(base.unit)}</b> để dùng thay ${esc(base.name)}.`:''}</div>
  ${materialFields(base?{unit:base.unit,store:base.store,emoji:base.emoji}:null,'saveMaterialInline(event)',`<button type="button" class="ghost" onclick="closeSheet2()">Quay lại ${back}</button>`)}`);
  $('#layer2 [name=name]')?.focus();
}
async function saveMaterialInline(e){e.preventDefault();const form=e.target,body=materialBody(new FormData(form));
  const key=s=>String(s||'').trim().toLowerCase(), same=S.materials.find(m=>key(m.name)===key(body.name));
  if(same){ useMaterial(same.id); toast(`Kho đã có "${same.name}", mình chọn luôn nguyên liệu này`); return; }
  await submitting(form,async()=>{
    try{ const r=await api('POST','/api/materials',body); await refresh(); useMaterial(r.id); toast('Đã thêm nguyên liệu vào kho'); }
    catch(err){ toast(err.message); }
  });
}
function useMaterial(id){
  const sel=MAT_FOR; MAT_FOR=null; closeSheet2();
  if(sel?.dataset.base){ // ô chọn trong form màu/size
    const b=mat(sel.dataset.base), m=mat(id);
    document.querySelectorAll('#layer2 select[name=sw]').forEach(s=>{const v=s.value;s.innerHTML=swapOptions(s.dataset.base,v);s.value=v});
    if(!sameUnit(b,m)) return toast(`${m.name} tính theo ${m.unit}, không thay được ${b.name} (${b.unit}).`);
    sel.value=id; sel.dataset.prev=id; return;
  }
  const rows=$('#rows'); if(!rows) return;
  rows.querySelectorAll('select[name=rm]').forEach(s=>{const v=s.value;s.innerHTML=matOptions(v);s.value=v;s.dataset.prev=v}); // thêm lựa chọn mới vào mọi hàng
  let row;
  if(sel && sel.isConnected){ sel.value=id; sel.dataset.prev=id; row=sel.closest('.rr'); }
  else { rows.insertAdjacentHTML('beforeend',recipeRow({m:id})); row=rows.lastElementChild; }
  $('#noMat')?.remove(); $('#addRow')?.style.removeProperty('display');
  row?.querySelector('[name=rq]')?.focus();
}
// Nơi đang dùng một nguyên liệu: công thức chung và các màu/size chọn riêng nguyên liệu này
function usesOf(id){return S.products.flatMap(p=>{const r=p.recipe.find(r=>r.m===id);
  return [...(r?[{p,q:r.q}]:[]), ...variantsOf(p.id).flatMap(v=>p.recipe.filter(r=>v.swap?.[r.m]===id).map(r=>({p,v,q:r.q})))]})}
function delMaterial(id){const m=mat(id),all=usesOf(id),used=all.filter(u=>!u.v).map(u=>u.p),own=all.filter(u=>u.v);
  if(!confirm(`Xóa "${m.name}"?`+(used.length?`\nNguyên liệu này sẽ bị gỡ khỏi công thức: ${used.map(p=>p.name).join(', ')}.`:'')
    +(own.length?`\nCác màu/size này sẽ quay về công thức chung: ${own.map(u=>`${u.p.name} · ${vName(u.v)}`).join(', ')}.`:''))) return;
  act(()=>api('DELETE',`/api/materials/${id}`),'Đã xóa nguyên liệu').then(ok=>ok&&closeSheet());
}
function openMaterial(id){
  sheet(()=>{const m=mat(id); if(!m) return '<div class="empty">Nguyên liệu đã bị xóa.</div>'; const st=store(m.store);
  const used=usesOf(id);
  const hist=S.receipts.filter(r=>r.items.some(i=>i.m===id));
  return `<div style="display:flex;gap:14px;align-items:center"><div class="thumb" style="width:72px;height:72px;border-radius:18px">${img(m.photo,m.emoji,'sm')}</div>
    <div style="flex:1;min-width:0"><h2>${esc(m.name)}</h2><div class="lead" style="margin:0"><span class="pill" style="font-size:11px;padding:1px 8px">${KIND_L[kindOf(m)]}${grp(m.group)?' · '+esc(grp(m.group).name):''}</span><br>${money(m.price)} / ${esc(m.unit)}${m.specQty?`<br>${esc(specTxt(m))}${m.price&&!/khổ/i.test(m.specUnit)?` · ≈ ${money(Math.round(m.price/m.specQty*100)/100)}/${esc(m.specUnit)}`:''}`:''}</div></div>
    <button class="icon-btn" onclick="openMaterialForm('${id}')" aria-label="Sửa">${ic.edit(20)}</button></div>
  <div class="big-stock"><div><div style="font-size:12.5px;color:var(--muted)">Tồn kho</div><b>${num(m.stock)}</b> <span style="color:var(--muted)">${esc(m.unit)}</span>${low(m)?'<div class="warn">Dưới mức tối thiểu ('+num(m.min)+')</div>':''}</div>
    <div class="stepper"><button onclick="adj('${id}',-1)" aria-label="Bớt 1">${ic.minus(16)}</button><span style="font-size:12px;color:var(--muted)">±1</span><button onclick="adj('${id}',1)" aria-label="Thêm 1">${ic.plus(16)}</button></div></div>
  ${st?`<div class="note" style="display:flex;gap:10px;align-items:center">${ic.store(20)}<div style="flex:1"><b>${esc(st.name)}</b><div style="color:var(--muted)">${esc(st.address)}</div></div><a class="link-btn" target="_blank" rel="noopener" href="${esc(mapUrl(st))}">${ic.pin(15)}Bản đồ</a></div>`:''}
  <div class="section-h" style="padding:12px 0 4px"><h3>Dùng trong</h3></div>
  ${used.length?used.map(({p,v,q})=>`<div class="rrow" onclick="U.sheet=null;openProduct('${p.id}')"><span>${p.emoji}</span><span class="nm">${esc(p.name)}${v?` · ${esc(vName(v))}`:''}</span><span class="need">${num(q)} ${esc(m.unit)}/sp</span></div>`).join(''):'<div style="color:var(--muted);font-size:13.5px">Chưa dùng trong thành phẩm nào.</div>'}
  <div class="section-h" style="padding:16px 0 4px"><h3>Lịch sử mua</h3></div>
  ${hist.length?hist.map(r=>{const i=r.items.find(i=>i.m===id);return `<div class="rrow" onclick="openReceipt('${r.id}')"><span>🧾</span><span class="nm">${new Date(r.date).toLocaleDateString('vi-VN')} · ${esc(store(r.store)?.name||'')}</span><span class="need">+${num(i.q)}</span></div>`}).join(''):'<div style="color:var(--muted);font-size:13.5px">Chưa có hóa đơn.</div>'}`})}
function adj(id,d){const m=mat(id);m.stock=Math.max(0,m.stock+d);render();api('POST',`/api/materials/${id}/adjust`,{delta:d}).catch(async e=>{toast(e.message);await refresh();render()})}

/* --- thành phẩm --- */
const NEW_MAT='__newmat';
function matOptions(sel){return S.materials.map(m=>`<option value="${m.id}" ${m.id===sel?'selected':''}>${m.emoji} ${esc(m.name)} (${esc(m.unit)})</option>`).join('')+`<option value="${NEW_MAT}">＋ Nguyên liệu mới…</option>`}
function recipeRow(r={}){const v=r.m||S.materials[0]?.id||'';
  return `<div class="f3 f3r rr"><div><select class="in" name="rm" data-prev="${v}" onchange="if(this.value===NEW_MAT)newMaterialFor(this);else this.dataset.prev=this.value">${matOptions(v)}</select></div>
  <div><input class="in" name="rq" type="number" min="0" step="any" placeholder="SL" value="${r.q??''}" required></div><button type="button" class="x" onclick="this.parentElement.remove()" aria-label="Bỏ">${ic.x(14)}</button></div>`}
function openProductForm(id){
  sheet(()=>{const p=id?prod(id):null; return `<h2>${p?'Sửa':'Tạo'} thành phẩm</h2><div class="lead">Định mức nguyên liệu cho <b>1</b> thành phẩm và thời gian làm.</div>
  <form onsubmit="saveProduct(event,'${id||''}')">
    <div class="f">${uploader('Ảnh thành phẩm','Ảnh đẹp để nhận diện nhanh',p?.photo,p?.emoji||'📷')}</div>
    <div class="f"><label>Tên thành phẩm</label><input class="in" name="name" required maxlength="200" value="${esc(p?.name||'')}" placeholder="VD: Kẹp tóc nơ lụa"></div>
    <div class="f2"><div class="f"><label>Thời gian làm (phút / sp)</label><input class="in" name="minutes" type="number" min="1" required value="${p?.minutes??''}" placeholder="45"></div>
    <div class="f"><label>Giá bán (đ)</label><input class="in" name="price" type="number" min="0" value="${p?.price??''}"></div></div>
    ${can('revenue')?`<div class="f"><label>Bao bì cho 1 sp (đ) · dùng khi định giá</label><input class="in" name="pack" type="number" min="0" value="${p?.pack??''}" placeholder="VD: 6000"></div>`:''}
    <div class="f"><label>Mô tả ngắn (dùng khi đăng bán)</label><textarea class="in" name="descr" rows="2" maxlength="500" placeholder="VD: Scrunchie lụa may tay, mềm, không làm gãy tóc.">${esc(p?.descr||'')}</textarea></div>
    ${trProductFields(p)}
    ${can('mat')?`
    <label style="font-size:12.5px;font-weight:600;color:var(--muted)">Nguyên liệu cần cho 1 sản phẩm</label>
    <div id="rows">${S.materials.length?(p?.recipe?.length?p.recipe:[{}]).map(recipeRow).join(''):''}</div>
    ${S.materials.length?'':`<div class="note" id="noMat">Kho chưa có nguyên liệu nào. Bấm <b>Tạo nguyên liệu mới</b> để thêm ngay tại đây, thông tin thành phẩm bạn đã nhập vẫn được giữ.</div>`}
    <div class="rr-act"><button type="button" class="link-btn" id="addRow" ${S.materials.length?'':'style="display:none"'} onclick="document.getElementById('rows').insertAdjacentHTML('beforeend',recipeRow())">${ic.plus(16)} Thêm nguyên liệu</button>
    <button type="button" class="link-btn" onclick="newMaterialFor(null)">${ic.plus(16)} Tạo nguyên liệu mới</button></div>
    ${recipeExtraNote(p)}`:''}
    ${productGroupFields(p)}
    <button class="primary">${ic.check(18)} Lưu thành phẩm</button>
    ${p?`<button type="button" class="del" onclick="delProduct('${p.id}')">Xóa thành phẩm</button>`:''}
  </form>`})}
async function saveProduct(e,id){e.preventDefault();const form=e.target,fd=new FormData(form),ms=fd.getAll('rm'),qs=fd.getAll('rq');
  const body={name:fd.get('name'),minutes:fd.get('minutes'),price:fd.get('price'),photo:fd.get('photo')||null,
    category:fd.get('category')||'',style:fd.get('style')||'',keywords:fd.get('keywords')||'',descr:fd.get('descr')||'',...(can('revenue')?{pack:fd.get('pack')||0}:{}),
    ...(can('mat')?{recipe:ms.map((m,i)=>({m,q:+qs[i]})).filter(r=>r.m&&r.m!==NEW_MAT)}:{}), groups:fd.getAll('pg')};
  await submitting(form,async()=>{
    let newId=id, recheck=[];
    const ok=await act(async()=>{const r=id?await api('PUT',`/api/products/${id}`,body):await api('POST','/api/products',body);newId=r.id;recheck=r.recheck||[]},'Đã lưu thành phẩm');
    if(ok){U.sheet=null;openProduct(newId); if(recheck.length) toast(`Công thức chung đã đổi. Chọn lại nguyên liệu riêng cho: ${recheck.join(', ')}.`)}
  });
}
function delProduct(id){if(!confirm('Xóa thành phẩm này? Lịch sử làm món này sẽ không còn hiện trên bảng tin.'))return;
  act(()=>api('DELETE',`/api/products/${id}`),'Đã xóa thành phẩm').then(ok=>{if(ok){U.sheet=null;U.page=null;render()}})}

/* --- hóa đơn --- */
/* Hóa đơn: mỗi hàng chọn nguyên liệu có sẵn hoặc "＋ Nguyên liệu mới…" (chỉ tạo trong kho khi lưu hóa đơn).
   RC = trạng thái form: ảnh (tối đa 3), nguyên liệu mới đang chờ, giảm giá theo đ hoặc %. */
let RC={photos:[], news:[], pct:false, row:null};
function rcOptions(sel){
  return (sel?'':`<option value="" selected disabled>Chọn nguyên liệu…</option>`)
    +S.materials.map(m=>`<option value="${m.id}" ${m.id===sel?'selected':''}>${m.emoji} ${esc(m.name)} (${esc(m.unit)})</option>`).join('')
    +RC.news.map((n,k)=>`<option value="new:${k}" ${sel==='new:'+k?'selected':''}>✨ ${esc(n.name)} (${esc(n.unit)}) · mới</option>`).join('')
    +`<option value="${NEW_MAT}">＋ Nguyên liệu mới…</option>`;
}
function itemRow(mid,q='',p){const m0=mid&&mat(mid)?mid:(S.materials[0]?.id||'');return `<div class="f3 rr"><div><select class="in" name="im" data-prev="${m0}" onchange="rcPick(this)">${rcOptions(m0)}</select></div>
  <div><input class="in" name="iq" type="number" min="0" step="any" placeholder="SL" value="${q}" oninput="calcTotal()" required></div><div><input class="in" name="ip" type="number" min="0" step="any" placeholder="Đơn giá" value="${p??(m0?mat(m0)?.price??'':'')}" oninput="calcTotal()"></div>
  <button type="button" class="x" onclick="this.parentElement.remove();calcTotal()" aria-label="Bỏ">${ic.x(14)}</button></div>`}
function rcPick(sel){
  if(sel.value===NEW_MAT){ sel.value=sel.dataset.prev||''; return rcNewMaterial(sel); }
  sel.dataset.prev=sel.value; const m=mat(sel.value); if(m) sel.closest('.rr').querySelector('[name=ip]').value=m.price??''; calcTotal();
}
function rcAddRow(){ const rows=$('#rows'); rows.insertAdjacentHTML('beforeend',itemRow()); if(!S.materials.length) rcNewMaterial(rows.lastElementChild.querySelector('select')); }
function rcNewMaterial(sel){
  RC.row=sel;
  sheet2(`<h2>Nguyên liệu mới</h2><div class="lead">Nguyên liệu được thêm vào kho khi bạn lưu hóa đơn, nơi mua là nơi mua của hóa đơn. Số lượng và đơn giá nhập ở dòng hóa đơn.</div>
  <form onsubmit="rcSaveNew(event)">
    <div class="f"><label>Tên nguyên liệu</label><input class="in" name="name" required maxlength="200" placeholder="VD: Vải kate caro"></div>
    <div class="f"><label>Đơn vị mua</label><input class="in" name="unit" required maxlength="20" placeholder="mét, hộp, cuộn, hạt…"></div>
    <div class="f"><label>Định lượng mỗi đơn vị (nếu có)</label><div class="f2" style="margin:0"><input class="in" name="specQty" type="number" min="0" step="any" placeholder="VD: 1,5 hoặc 200">
      <input class="in" name="specUnit" maxlength="20" placeholder="m khổ, gr, ml…"></div><div class="sl-hint">VD: 1 mét vải khổ 1,5 m khổ; 1 hộp đất sét 200 gr.</div></div>
    <button class="primary">${ic.check(18)} Thêm vào hóa đơn</button><button type="button" class="ghost" onclick="closeSheet2()">Quay lại hóa đơn</button></form>`);
  $('#layer2 [name=name]')?.focus();
}
function rcSaveNew(e){e.preventDefault();const fd=new FormData(e.target), key=s=>String(s||'').trim().toLowerCase();
  const n={name:fd.get('name').trim(), unit:fd.get('unit').trim(), specQty:+fd.get('specQty')||0, specUnit:fd.get('specUnit').trim()};
  if(n.specQty&&!n.specUnit) return toast('Nhập đơn vị của định lượng (VD gr, m khổ)');
  const same=S.materials.find(m=>key(m.name)===key(n.name)); let val;
  if(same){ val=same.id; toast(`Kho đã có "${same.name}", mình chọn luôn nguyên liệu này`); }
  else { const k=RC.news.findIndex(x=>key(x.name)===key(n.name)); val='new:'+(k>=0?k:RC.news.push(n)-1); }
  closeSheet2();
  document.querySelectorAll('#rows select[name=im]').forEach(s=>{const v=s.value;s.innerHTML=rcOptions(v);s.value=v});
  const sel=RC.row&&RC.row.isConnected?RC.row:null; if(!sel) return;
  sel.innerHTML=rcOptions(val); sel.value=val; sel.dataset.prev=val;
  const ip=sel.closest('.rr').querySelector('[name=ip]'); ip.value=same?same.price??'':''; sel.closest('.rr').querySelector('[name=iq]').focus(); calcTotal();
}
// Ảnh hóa đơn: tối đa 3
function rcPhotos(){return `<div class="rc-ph">${RC.photos.map((p,k)=>`<div class="rc-th"><img src="${esc(p)}" alt=""><button type="button" onclick="RC.photos.splice(${k},1);rcPhRefresh()" aria-label="Bỏ ảnh">${ic.x(12)}</button></div>`).join('')}
  ${RC.photos.length<3?`<div class="rc-add"><label class="upl-b">${icCam} Chụp ảnh<input type="file" accept="image/*" capture="environment" hidden onchange="rcAddPhotos(this)"></label>
    <label class="upl-b">${icLib} Thư viện<input type="file" accept="image/*" multiple hidden onchange="rcAddPhotos(this)"></label></div>`:''}</div>
  <div class="sl-hint">${RC.photos.length}/3 ảnh. Hóa đơn dài thì chụp thành 2–3 ảnh.</div>`}
function rcPhRefresh(){const b=$('#rcPh'); if(b) b.innerHTML=rcPhotos();}
async function rcAddPhotos(input){const fs=[...input.files]; input.value='';
  if(RC.photos.length+fs.length>3) toast('Tối đa 3 ảnh mỗi hóa đơn, mình lấy các ảnh đầu');
  for(const f of fs.slice(0,3-RC.photos.length)){ try{ RC.photos.push(await readImg(f)); }catch(e){ toast(e.message); } }
  rcPhRefresh();
}
function rcDiscount(sub){const v=Math.max(0,+($('#rcDisc')?.value)||0); return Math.min(sub, RC.pct?Math.round(sub*Math.min(v,100)/100):v);}
function calcTotal(){let t=0;document.querySelectorAll('.rr').forEach(r=>{t+=(+r.querySelector('[name=iq]').value||0)*(+r.querySelector('[name=ip]').value||0)});
  const d=rcDiscount(t); $('#tot').textContent=money(t-d); const s=$('#rcSub'); if(s) s.innerHTML=d?`Tiền hàng ${money(t)} · giảm ${money(d)}, chia vào giá từng món theo tiền`:'';}
function rcPct(p){RC.pct=p; document.querySelectorAll('.rc-unit button').forEach(b=>b.classList.toggle('on',(b.dataset.p==='1')===p)); calcTotal();}
// mid: mở từ nút "+ Mua" của một nguyên liệu → chọn sẵn nguyên liệu đó và nơi mua quen
// editId: sửa hóa đơn đã có (điền sẵn mọi thông tin; kho tự cộng/trừ phần chênh lệch)
function openReceiptForm(mid,editId){
  const pre=typeof mid==='string'?mat(mid):null, r=editId?S.receipts.find(x=>x.id===editId):null;
  const d0=r?new Date(r.date).toLocaleDateString('sv-SE'):new Date().toLocaleDateString('sv-SE');
  const lost=r?r.items.filter(i=>!mat(i.m)).length:0;
  RC={photos:r?[...(r.photos||[])]:[], news:[], pct:false, row:null, edit:r?{id:r.id, d0}:null};
  sheet(()=>`<h2>${r?'Sửa':'Thêm'} hóa đơn mua</h2><div class="lead">${r?'Sửa xong, kho tự cộng hoặc trừ phần chênh lệch. Giá nguyên liệu chỉ đổi nếu đây là lần mua mới nhất.':'Lưu ảnh hóa đơn + nơi mua. Số lượng sẽ tự cộng vào kho và cập nhật giá mới (đã trừ giảm giá).'}</div>
  ${lost?`<div class="note">${lost} mặt hàng trong hóa đơn này đã bị xóa khỏi kho nên không hiện ở đây. Lưu lại thì hóa đơn sẽ bỏ các mặt hàng đó.</div>`:''}
  <form onsubmit="saveReceipt(event)">
    <div class="f"><label>Ảnh hóa đơn (tối đa 3)</label><div id="rcPh">${rcPhotos()}</div></div>
    <div class="f"><label>Nơi mua</label>${storeSelect(r?r.store:pre?.store)}</div>
    <div class="f"><label>Ngày mua</label><input class="in" type="date" name="date" value="${d0}"></div>
    <label style="font-size:12.5px;font-weight:600;color:var(--muted)">Mặt hàng</label>
    <div id="rows">${r?r.items.filter(i=>mat(i.m)).map(i=>itemRow(i.m,i.q,i.p)).join(''):S.materials.length?itemRow(pre?.id):''}</div>
    <button type="button" class="link-btn" onclick="rcAddRow()">${ic.plus(16)} Thêm mặt hàng</button>
    <div class="sl-hint" style="margin-top:0">Chưa có trong kho? Chọn <b>＋ Nguyên liệu mới…</b> trong danh sách.</div>
    <div class="f" style="margin-top:10px"><label>Giảm giá cả hóa đơn (voucher, khuyến mãi)</label><div class="rc-disc"><input class="in" id="rcDisc" name="discount" type="number" min="0" step="any" placeholder="0" value="${r?.discount||''}" oninput="calcTotal()">
      <div class="seg rc-unit"><button type="button" data-p="0" class="on" onclick="rcPct(false)">đ</button><button type="button" data-p="1" onclick="rcPct(true)">%</button></div></div></div>
    <div class="f" style="margin-top:6px"><label>Ghi chú</label><input class="in" name="note" maxlength="500" placeholder="VD: mua đợt sale 12.12" value="${esc(r?.note||'')}"></div>
    <div style="display:flex;justify-content:space-between;font-size:17px;margin-top:10px"><b>Tổng</b><b id="tot" style="color:var(--ink)">0đ</b></div>
    <div class="sl-hint" id="rcSub" style="text-align:right;margin-top:0"></div>
    <button class="primary">${ic.check(18)} ${r?'Lưu thay đổi':'Lưu hóa đơn & cộng kho'}</button>
    ${r?`<button type="button" class="ghost" onclick="openReceipt('${r.id}')">Hủy, quay lại hóa đơn</button>`:''}
  </form>`);
  if(r) setTimeout(calcTotal);
}
async function saveReceipt(e){e.preventDefault();const form=e.target,fd=new FormData(form),ms=[...form.querySelectorAll('select[name=im]')].map(s=>s.value),qs=fd.getAll('iq'),ps=fd.getAll('ip');
  if(!ms.length) return toast('Thêm ít nhất 1 mặt hàng'); if(ms.some(m=>!m)) return toast('Chọn nguyên liệu cho từng dòng');
  const disc=fd.get('discount')||'';
  const ed=RC.edit, body={date:ed&&fd.get('date')===ed.d0?undefined:fd.get('date'),photos:RC.photos,note:fd.get('note'),discount:disc&&RC.pct?disc+'%':disc,
    items:ms.map((m,i)=>m.startsWith('new:')?{new:RC.news[+m.slice(4)],q:+qs[i]||0,p:+ps[i]||0}:{m,q:+qs[i]||0,p:ps[i]===''?mat(m).price:+ps[i]}),...storeBody(fd)};
  await submitting(form,async()=>{
    if(ed){ if(await act(()=>api('PUT',`/api/receipts/${ed.id}`,body),'Đã sửa hóa đơn · kho đã cập nhật')) openReceipt(ed.id); return; }
    if(await act(()=>api('POST','/api/receipts',body),'Đã lưu hóa đơn · kho đã cập nhật')){U.sheet=null;U.view='home';U.homeTab='feed';render();$('#sc').scrollTop=0}
  });
}
function openReceipt(id){
  sheet(()=>{const r=S.receipts.find(x=>x.id===id); if(!r) return '<div class="empty">Hóa đơn đã bị xóa.</div>'; const st=store(r.store);
  return `<h2>Hóa đơn${st?' · '+esc(st.name):''}</h2><div class="lead">${new Date(r.date).toLocaleDateString('vi-VN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div>
  <div class="receipt-img ${(r.photos||[]).length>1?'multi':''}">${(r.photos||[]).length?r.photos.map(p=>`<a href="${esc(p)}" target="_blank"><img src="${esc(p)}"></a>`).join(''):`<div class="ph" style="height:160px"><span>🧾</span></div>`}</div>
  ${st?`<div class="note" style="display:flex;gap:10px;align-items:center">${ic.pin(18)}<div style="flex:1">${esc(st.address||st.name)}</div><a class="link-btn" target="_blank" rel="noopener" href="${esc(mapUrl(st))}">Mở</a></div>`:''}
  ${r.note?`<div style="font-size:14px;margin-bottom:8px">📝 ${esc(r.note)}</div>`:''}
  ${r.items.map(i=>{const m=mat(i.m);return `<div class="rrow"><span>${m?.emoji||'•'}</span><span class="nm">${esc(m?.name||'(nguyên liệu đã xóa)')}<div style="font-size:12px;color:var(--muted)">${num(i.q)} ${esc(m?.unit||'')} × ${money(i.p)}${i.net!=null&&i.net!==i.p?` → ${money(i.net)} sau giảm`:''}</div></span><span class="need">${money(i.q*i.p)}</span></div>`}).join('')}
  ${r.discount?`<div style="display:flex;justify-content:space-between;font-size:14px;margin-top:12px;color:var(--sub)"><span>Giảm giá (đã chia vào giá từng món theo tiền)</span><span>−${money(r.discount)}</span></div>`:''}
  <div style="display:flex;justify-content:space-between;font-size:18px;margin-top:14px"><b>Tổng</b><b style="color:var(--ink)">${money(r.total)}</b></div>
  ${r.editedAt?`<div class="sl-hint" style="text-align:right">Sửa lần cuối: ${esc(S.members.find(u=>u.id===r.editedBy)?.name||'?')}, ${new Date(r.editedAt).toLocaleDateString('vi-VN')}</div>`:''}
  ${can('revenue')?`<button class="ghost" style="margin-top:14px;display:flex;justify-content:center;align-items:center;gap:8px" onclick="openReceiptForm(null,'${r.id}')">${ic.edit(18)} Sửa hóa đơn</button>`:''}
  <button class="del" onclick="delReceipt('${r.id}')">Xóa hóa đơn (trừ lại số lượng đã cộng vào kho)</button>`})}
function delReceipt(id){if(!confirm('Xóa hóa đơn này? Số lượng đã cộng vào kho sẽ được trừ lại.'))return;
  act(()=>api('DELETE',`/api/receipts/${id}`),'Đã xóa hóa đơn').then(ok=>ok&&closeSheet())}

/* --- nơi mua --- */
function openStore(id){
  sheet(()=>{const s=store(id); if(!s) return '<div class="empty">Nơi mua đã bị xóa.</div>'; const ms=S.materials.filter(m=>m.store===id);
  return `<div style="display:flex;gap:14px;align-items:center"><div class="store-ic" style="width:60px;height:60px">${ic.store(26)}</div><div style="flex:1"><h2>${esc(s.name)}</h2><div class="lead" style="margin:0">${esc(s.type)}</div></div>
    <button class="icon-btn" onclick="openStoreForm('${id}')" aria-label="Sửa">${ic.edit(20)}</button></div>
  <div class="note" style="display:flex;gap:10px;align-items:center;margin-top:14px">${ic.pin(18)}<div style="flex:1">${esc(s.address||'Chưa có địa chỉ')}</div><a class="link-btn" target="_blank" rel="noopener" href="${esc(mapUrl(s))}">Bản đồ</a></div>
  <div class="section-h" style="padding:10px 0 4px"><h3>Nguyên liệu mua ở đây</h3></div>
  ${ms.map(m=>`<div class="rrow" onclick="openMaterial('${m.id}')"><span>${m.emoji}</span><span class="nm">${esc(m.name)}</span><span class="need">${money(m.price)}/${esc(m.unit)}</span></div>`).join('')||'<div style="color:var(--muted)">Chưa có.</div>'}`})}
function openStoreForm(id){
  sheet(()=>{const s=id?store(id):null; return `<h2>${s?'Sửa':'Thêm'} nơi mua</h2><div class="lead">Cửa hàng, chợ hoặc shop online.</div>
  <form onsubmit="saveStore(event,'${id||''}')">
  <div class="f"><label>Tên</label><input class="in" name="name" required maxlength="200" value="${esc(s?.name||'')}"></div>
  <div class="f"><label>Địa chỉ hoặc link shop</label><input class="in" name="address" maxlength="500" value="${esc(s?.address||'')}"></div>
  <div class="f"><label>Loại</label><select class="in" name="type">${['Cửa hàng','Online','Chợ'].map(t=>`<option ${s?.type===t?'selected':''}>${t}</option>`).join('')}</select></div>
  <button class="primary">${ic.check(18)} Lưu</button>
  ${s?`<button type="button" class="del" onclick="delStore('${s.id}')">Xóa nơi mua</button>`:''}</form>`})}
async function saveStore(e,id){e.preventDefault();const form=e.target,b=Object.fromEntries(new FormData(form));
  await submitting(form,async()=>{ if(await act(()=>id?api('PUT',`/api/stores/${id}`,b):api('POST','/api/stores',b),'Đã lưu nơi mua')) id?openStore(id):closeSheet(); });
}
function delStore(id){if(!confirm('Xóa nơi mua này? Nguyên liệu và hóa đơn vẫn giữ, chỉ bỏ thông tin nơi mua.'))return;
  act(()=>api('DELETE',`/api/stores/${id}`),'Đã xóa nơi mua').then(ok=>ok&&closeSheet())}

/* --- import CSV --- */
let PENDING=[];
function openImport(){PENDING=[];sheet(()=>`<h2>Nhập nguyên liệu từ file</h2><div class="lead">Từ Excel/Google Sheets: <b>File → Lưu dạng CSV (UTF-8)</b>, rồi chọn file ở đây.</div>
  <div class="note">Các cột: <code>ten</code> <code>don_vi</code> <code>so_luong</code> <code>gia</code> <code>toi_thieu</code> <code>noi_mua</code> <code>dia_chi</code> <code>nhom</code> (Nguyên liệu chính / Phụ liệu / Thiết bị) <code>nhom_con</code> (VD Phụ liệu may, Máy may; chưa có thì tạo mới)<br>Trùng tên → cộng thêm số lượng.</div>
  <label class="upl"><div class="pv">${ic.file(24)}</div><span>Chọn file .csv<small>Xem trước trước khi nhập</small></span><input type="file" accept=".csv,text/csv" hidden onchange="readCSV(this)"></label>
  <div id="csvPrev"></div>
  <button class="link-btn" onclick="dlTemplate()">${ic.download(16)} Tải file mẫu</button>`)}
function parseCSV(t){const rows=[];let row=[],cur='',q=false;const delim=(t.split('\n')[0].split(';').length>t.split('\n')[0].split(',').length)?';':',';
  for(let i=0;i<t.length;i++){const c=t[i];
    if(q){if(c=='"'&&t[i+1]=='"'){cur+='"';i++}else if(c=='"')q=false;else cur+=c}
    else if(c=='"')q=true;else if(c==delim){row.push(cur);cur=''}else if(c=='\n'){row.push(cur);rows.push(row);row=[];cur=''}else if(c!='\r')cur+=c}
  if(cur||row.length){row.push(cur);rows.push(row)}return rows.filter(r=>r.some(x=>x.trim()))}
function readCSV(input){const f=input.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{
  const rows=parseCSV(String(r.result).replace(/^﻿/,''));if(!rows.length){$('#csvPrev').innerHTML='<div class="note">File trống.</div>';return}
  const h=rows.shift().map(x=>x.trim().toLowerCase());const g=(row,k)=>row[h.indexOf(k)]?.trim()||'';
  const n=v=>+String(v).replace(/[^\d.,-]/g,'').replace(/\.(?=\d{3}(\D|$))/g,'').replace(',','.')||0;
  PENDING=rows.map(row=>({name:g(row,'ten'),unit:g(row,'don_vi'),stock:n(g(row,'so_luong')),price:n(g(row,'gia')),min:n(g(row,'toi_thieu')),store:g(row,'noi_mua'),addr:g(row,'dia_chi'),kind:g(row,'nhom'),group:g(row,'nhom_con')})).filter(x=>x.name);
  $('#csvPrev').innerHTML=PENDING.length?`<table class="pv"><tr><th>Tên</th><th>SL</th><th>Giá</th><th>Nơi mua</th></tr>${PENDING.slice(0,50).map(x=>`<tr><td>${esc(x.name)}</td><td>${num(x.stock)} ${esc(x.unit)}</td><td>${money(x.price)}</td><td>${esc(x.store)}</td></tr>`).join('')}</table>
    ${PENDING.length>50?`<div style="font-size:12px;color:var(--muted)">…và ${PENDING.length-50} dòng nữa</div>`:''}
    <button class="primary" onclick="doImport(this)">${ic.check(18)} Nhập ${PENDING.length} nguyên liệu</button>`:'<div class="note">Không đọc được dòng nào — kiểm tra lại tên cột (dòng đầu tiên).</div>'};r.readAsText(f,'utf-8')}
async function doImport(btn){btn.disabled=true;let res;
  const ok=await act(async()=>{res=await api('POST','/api/materials/import',{rows:PENDING})});
  btn.disabled=false; if(ok){toast(`Đã thêm ${res.added} · cộng dồn ${res.merged} nguyên liệu`);U.sheet=null;go('stock')}}
function dlTemplate(){const csv='﻿ten,don_vi,so_luong,gia,toi_thieu,noi_mua,dia_chi,nhom,nhom_con\nVải lụa satin,m,5,45000,2,Chợ Đồng Xuân,Đồng Xuân Hà Nội,Nguyên liệu chính,\nHạt ngọc trai 8mm,hạt,150,1200,50,Tiệm Hạt Xinh,12 Hàng Bồ Hà Nội,Phụ liệu,Phụ liệu trang sức\nMáy may Juki,cái,1,6000000,0,,,Thiết bị,Máy may\n';
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='mau-nguyen-lieu.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}

/* =========================================================
   11. KẾ HOẠCH — gợi ý món theo kho + thời gian rảnh + lịch sử
   ========================================================= */
const GOALS = {
  balance:{label:'Cân bằng',     hint:'Kết hợp lãi, món quen tay và dùng nguyên liệu dư.', w:[.4,.35,.25]},
  profit: {label:'Lãi cao',      hint:'Ưu tiên món cho lãi nhiều nhất trên mỗi giờ làm.',  w:[.75,.15,.1]},
  habit:  {label:'Món quen tay', hint:'Ưu tiên món bạn làm nhiều, làm nhanh và chắc tay.', w:[.2,.65,.15]},
  clear:  {label:'Dọn kho',      hint:'Ưu tiên món dùng nguyên liệu đang tồn nhiều.',      w:[.2,.2,.6]},
};
function madeHistory(){const h={};S.logs.filter(l=>l.type==='made').forEach(l=>{const x=h[l.ref]||(h[l.ref]={n:0,times:0,last:0});x.n+=l.n;x.times++;x.last=Math.max(x.last,l.ts)});return h}

function suggest(days, perDayMin, goal){
  const H=madeHistory(), stock={}; S.materials.forEach(m=>stock[m.id]=m.stock);
  const maxN=Math.max(1,...Object.values(H).map(x=>x.n));
  const info=S.products.filter(p=>making(p)&&p.recipe.length&&p.minutes>0).map(p=>{
    const c=cost(p), pph=(p.price-c)/p.minutes*60, h=H[p.id]||{n:0,times:0,last:0};
    const surplus=p.recipe.filter(r=>{const m=mat(r.m);return m&&m.stock>m.min*2}).length/p.recipe.length;
    return {p,c,pph,h,surplus};
  });
  const maxP=Math.max(1,...info.map(i=>i.pph)), w=GOALS[goal].w;
  info.forEach(i=>i.score=w[0]*Math.max(0,i.pph)/maxP + w[1]*i.h.n/maxN + w[2]*i.surplus + .02);
  // tham lam: mỗi vòng chọn món điểm cao nhất còn vừa thời gian (theo ngày) và vừa kho; giảm điểm món đã chọn để đa dạng
  const bins=Array(days).fill(perDayMin), sched=Array.from({length:days},()=>({})), count={};
  for(let guard=0;guard<2000;guard++){
    let best=null,bs=-1;
    for(const i of info){
      if(!bins.some(b=>b>=i.p.minutes)) continue;
      const rec=recipesOf(i.p).find(x=>x.every(r=>stock[r.m]>=r.q-1e-9)); if(!rec) continue; // màu/size đầu tiên còn đủ nguyên liệu
      const s=i.score*Math.pow(.78,count[i.p.id]||0); if(s>bs){bs=s;best=i;best.rec=rec}
    }
    if(!best) break;
    const d=bins.findIndex(b=>b>=best.p.minutes); bins[d]-=best.p.minutes;
    sched[d][best.p.id]=(sched[d][best.p.id]||0)+1; count[best.p.id]=(count[best.p.id]||0)+1;
    best.rec.forEach(r=>stock[r.m]-=r.q);
  }
  const items=info.filter(i=>count[i.p.id]).map(i=>({...i,n:count[i.p.id]})).sort((a,b)=>b.n*b.p.minutes-a.n*a.p.minutes);
  const used=S.materials.map(m=>({m,used:m.stock-stock[m.id],after:stock[m.id]})).filter(x=>x.used>1e-9);
  const blocked=info.filter(i=>!count[i.p.id]).map(i=>({...i,missing:recipesOf(i.p)[0].map(r=>({m:mat(r.m),need:r.q-(mat(r.m)?.stock||0)})).filter(x=>x.m&&x.need>1e-9)}));
  return {items,sched,bins,used,blocked,H,info,usedMin:days*perDayMin-bins.reduce((a,b)=>a+b,0)};
}
function dayLabel(i){const d=new Date();d.setDate(d.getDate()+i);return {n:d.getDate(),w:i===0?'Hôm nay':d.toLocaleDateString('vi-VN',{weekday:'short'})}}
function openPlanner(){U.anim=true;U.sheet=null;U.back=null;U.page=plannerPage;render()}
function setPl(k,v){U.pl[k]=v;render()}

function plannerPage(){
  const {days,hours,goal}=U.pl, R=suggest(days,hours*60,goal), H=R.H, total=days*hours*60;
  const units=R.items.reduce((s,i)=>s+i.n,0), rev=R.items.reduce((s,i)=>s+i.n*i.p.price,0), profit=R.items.reduce((s,i)=>s+i.n*(i.p.price-i.c),0);
  const madeUnits=Object.values(H).reduce((s,x)=>s+x.n,0), sessions=Object.values(H).reduce((s,x)=>s+x.times,0);
  const fav=R.info.slice().sort((a,b)=>b.h.n-a.h.n)[0], best=R.info.slice().sort((a,b)=>b.pph-a.pph)[0];
  const seg=(k,opts)=>`<div class="seg">${opts.map(([v,l])=>`<button class="${U.pl[k]===v?'on':''}" onclick="setPl('${k}',${typeof v==='string'?`'${v}'`:v})">${l}</button>`).join('')}</div>`;
  const tags=i=>{const t=[];
    if(i.h.n>0) t.push(`<span class="tag2">Quen tay · đã làm ${num(i.h.n)}</span>`); else t.push(`<span class="tag2">Thử món mới</span>`);
    if(i.pph>0) t.push(`<span class="tag2 g">Lãi ${money(i.pph)}/giờ</span>`);
    if(i.surplus>=.5) t.push(`<span class="tag2 o">Dùng nguyên liệu đang dư</span>`);
    if(i.h.last && Date.now()-i.h.last>14*DAY) t.push(`<span class="tag2">${Math.floor((Date.now()-i.h.last)/DAY)} ngày chưa làm</span>`);
    return t.join('')};
  return `<div class="page">
  <div class="topbar"><button class="icon-btn" onclick="U.page=null;render()" aria-label="Quay lại">${ic.back(22)}</button><h1>Kế hoạch làm đồ</h1></div>
  <div class="hero-title" style="font-size:26px">Bạn rảnh<br>bao lâu?</div>
  <div class="box"><h4>${ic.clock(17)} Thời gian rảnh <small>= ${dur(total)}</small></h4>
    ${seg('days',[[1,'Hôm nay'],[2,'2 ngày'],[3,'3 ngày'],[5,'5 ngày'],[7,'1 tuần']])}
    <div style="font-size:12.5px;color:var(--muted);margin:10px 0 6px;font-weight:600">Mỗi ngày làm được</div>
    ${seg('hours',[[1,'1 giờ'],[2,'2 giờ'],[3,'3 giờ'],[4,'4 giờ'],[6,'6 giờ'],[8,'8 giờ']])}
  </div>
  <div class="box"><h4>${ic.gift(17)} Ưu tiên</h4>
    ${seg('goal',Object.entries(GOALS).map(([k,g])=>[k,g.label]))}
    <div style="font-size:12.5px;color:var(--muted);margin-top:8px">${GOALS[goal].hint}</div>
  </div>
  ${madeUnits?`<div class="section-h" style="padding-top:8px"><h3>Từ lịch sử làm đồ</h3></div>
  <div class="insight">
    <div><b>${num(madeUnits)} sp · ${sessions} lần làm</b>tổng đã ghi nhận</div>
    ${fav&&fav.h.n?`<div><b>${fav.p.emoji} ${esc(fav.p.name)}</b>món bạn làm nhiều nhất (${num(fav.h.n)} sp)</div>`:''}
    ${best?`<div><b>${best.p.emoji} ${money(best.pph)}/giờ</b>lãi theo giờ tốt nhất: ${esc(best.p.name)}</div>`:''}
  </div>`:`<div class="note" style="margin:8px 16px">Chưa có lịch sử làm đồ — gợi ý tạm dựa trên lãi và tồn kho. Mỗi lần bấm “Xong” hoặc ghi nhận lô sản xuất, gợi ý sẽ hiểu bạn hơn.</div>`}
  <div class="box" style="margin-top:16px;background:var(--p3);border-color:var(--p3)">
    <h4 style="color:var(--ink)">✨ Gợi ý cho bạn</h4>
    ${units?`<div class="kv" style="margin-top:4px"><div style="background:var(--bg)"><small>Thành phẩm</small><b>${units} sp</b></div><div style="background:var(--bg)"><small>Doanh thu</small><b>${money(rev)}</b></div><div style="background:var(--bg)"><small>Lãi dự kiến</small><b style="color:var(--ink)">${money(profit)}</b></div></div>
    <div class="meter"><i style="width:${R.usedMin/total*100}%"></i></div>
    <div style="font-size:12px;color:var(--muted);margin-top:4px">Dùng ${dur(R.usedMin)} / ${dur(total)} rảnh</div>
    <div style="margin-top:6px">${R.items.map(i=>`<div class="sug" onclick="U.back=plannerPage;openProduct('${i.p.id}')"><div class="thumb">${img(i.p.photo,i.p.emoji,'sm')}</div>
      <div style="flex:1;min-width:0"><div class="nm">${esc(i.p.name)}</div><div style="font-size:12.5px;color:var(--muted)">${dur(i.p.minutes)}/sp · tổng ${dur(i.p.minutes*i.n)}</div><div class="tags">${tags(i)}</div></div>
      <span class="n">× ${i.n}</span></div>`).join('')}</div>`
    :`<div style="color:var(--muted);font-size:14px">${S.products.length?'Chưa có món nào vừa với thời gian / kho hiện tại. Thử tăng thời gian rảnh hoặc xem phần “Sắp làm được” bên dưới.':'Hãy tạo thành phẩm (công thức) trước để nhận gợi ý.'}</div>`}
  </div>
  ${units?`<div class="box"><h4>${ic.clock(17)} Lịch theo ngày</h4>
    ${R.sched.map((d,i)=>{const L=dayLabel(i),e=Object.entries(d);return `<div class="day"><div class="dl"><b>${L.n}</b><small>${L.w}</small></div><div class="dr">
      ${e.length?e.map(([pid,n])=>{const p=prod(pid);return `<div class="slot"><span>${p.emoji} ${n} × ${esc(p.name)}</span><span>${dur(p.minutes*n)}</span></div>`}).join(''):'<div class="slot"><span style="color:var(--muted)">Nghỉ ngơi ☕</span></div>'}
      <div class="free">${R.bins[i]>0?'còn trống '+dur(R.bins[i]):'kín lịch'}</div></div></div>`}).join('')}
  </div>
  <div class="box"><h4>${ic.box(17)} Nguyên liệu sẽ dùng</h4>
    ${R.used.map(x=>`<div class="rrow"><span>${x.m.emoji}</span><span class="nm">${esc(x.m.name)}${x.after<x.m.min?'<div class="warn">Sau kế hoạch dưới mức tối thiểu — nên mua thêm</div>':''}</span><span class="need">−${num(x.used)} ${esc(x.m.unit)}</span><span class="have">còn ${num(x.after)}</span></div>`).join('')}
  </div>`:''}
  ${R.blocked.some(b=>b.missing.length)?`<div class="box"><h4>${ic.alert(17)} Sắp làm được <small>mua thêm là làm ngay</small></h4>
    ${R.blocked.filter(b=>b.missing.length).map(b=>`<div class="sug"><div class="thumb">${img(b.p.photo,b.p.emoji,'sm')}</div><div style="flex:1">
      <div class="nm">${esc(b.p.name)}</div>${b.missing.map(x=>`<div style="font-size:12.5px;color:var(--muted)">Thiếu <b style="color:var(--ink)">${num(x.need)} ${esc(x.m.unit)}</b> ${esc(x.m.name)}${store(x.m.store)?' · mua ở '+esc(store(x.m.store).name):''}</div>`).join('')}</div></div>`).join('')}
  </div>`:''}
  <div style="padding:6px 16px 40px">
    ${S.plan&&units?`<div class="note">Bạn đang có một kế hoạch. Lưu kế hoạch mới sẽ thay thế kế hoạch cũ.</div>`:''}
    ${units?`<button class="primary" onclick="savePlan(this)">${ic.check(18)} Lưu kế hoạch ${units} sản phẩm</button>`:''}
  </div></div>`;
}
async function savePlan(btn){btn.disabled=true;const {days,hours,goal}=U.pl,R=suggest(days,hours*60,goal);
  const plan={goal,hours,days:R.sched.map(d=>Object.entries(d).map(([p,n])=>({p,n})))};
  if(await act(()=>api('PUT','/api/plan',{plan}),'Đã lưu kế hoạch')){U.page=null;U.view='home';render();$('#sc').scrollTop=0}else btn.disabled=false}
function planCard(){const P=S.plan; if(!P) return '';
  const all=P.days.flat().filter(x=>prod(x.p)), tot=all.reduce((s,x)=>s+x.n,0), done=all.reduce((s,x)=>s+x.done,0);
  const di=P.days.findIndex(d=>d.some(x=>x.done<x.n&&prod(x.p)));
  const lbl=i=>{const d=new Date(P.created);d.setDate(d.getDate()+i);return d.toLocaleDateString('vi-VN',{weekday:'long',day:'numeric',month:'numeric'})};
  return `<div class="plan-card"><div class="hd">${ic.clock(18)}<b>Kế hoạch · ${done}/${tot} sp</b>
    <button class="link-btn" style="padding:0" onclick="openPlanner()">Lập lại</button><button class="x" onclick="cancelPlan()" aria-label="Hủy kế hoạch">${ic.x(13)}</button></div>
    <div class="meter"><i style="width:${tot?done/tot*100:0}%"></i></div>
    ${di<0?`<div style="margin-top:10px;font-size:14px;color:var(--ink);font-weight:600">🎉 Đã hoàn thành kế hoạch!</div>`:
    `<div style="font-size:12.5px;color:var(--muted);margin:10px 0 2px">Ngày ${di+1}/${P.days.length} · ${lbl(di)}</div>
    ${P.days[di].map((x,ii)=>{const p=prod(x.p);if(!p)return '';const ok=x.done>=x.n;return `<div class="it ${ok?'done':''}"><span>${p.emoji}</span><span class="nm">${esc(p.name)} <span style="color:var(--muted)">${x.done}/${x.n}</span></span>
      ${ok?`<span style="color:var(--ink)">${ic.check(18)}</span>`:`<button class="mini-btn" onclick="doneOne(this,${di},${ii})">Xong 1</button>`}</div>`}).join('')}`}
  </div>`}
function cancelPlan(){if(confirm('Hủy kế hoạch hiện tại?'))act(()=>api('PUT','/api/plan',{plan:null}),'Đã hủy kế hoạch')}
async function doneOne(btn,di,ii,v){const p=prod(S.plan.days[di][ii].p), vs=variantsOf(p.id);
  if(!v&&vs.length>1) return sheet2(`<h2>Vừa làm màu / size nào?</h2><div class="lead">${esc(p.name)} · app cộng kho và trừ nguyên liệu theo đúng màu bạn chọn.</div>
    ${vs.map(x=>`<button class="opt" onclick="doneOne(this,${di},${ii},'${x.id}')"><span style="flex:1;min-width:0"><b>${esc(vName(x))}</b>${can('mat')?`<small>${matNames(p,x)}</small>`:''}</span></button>`).join('')}`);
  btn.disabled=true;
  if(await act(()=>api('POST','/api/plan/done',{day:di,idx:ii,v}),'Đã trừ kho · '+p.name)) closeSheet2(); else btn.disabled=false}

/* =========================================================
   12. NHÓM & ĐĂNG NHẬP
   ========================================================= */
function saveFestival(on){S.profile.festival=on;render();api('PUT','/api/profile',{festival:on}).catch(e=>toast(e.message))}

function openMemberForm(id){
  sheet(()=>{const u=id?member(id):null, self=u&&u.id===S.me.id; return `<h2>${u?'Sửa thành viên':'Thêm thành viên'}</h2>
  <div class="lead">${u?'Đặt lại PIN sẽ đăng xuất người này khỏi mọi thiết bị.':'Gửi tên và mã PIN cho người đó để họ đăng nhập trên điện thoại của mình.'}</div>
  <form onsubmit="saveMember(event,'${id||''}')">
    <div class="f"><label>Tên</label><input class="in" name="name" required maxlength="40" value="${esc(u?.name||'')}" placeholder="VD: Linh"></div>
    <div class="f"><label>${u?'Đặt lại mã PIN (để trống nếu giữ nguyên)':'Mã PIN (ít nhất 6 ký tự)'}</label><input class="in" name="pin" type="password" inputmode="numeric" autocomplete="new-password" minlength="6" maxlength="32" ${u?'':'required'}></div>
    <div class="f"><label>Quyền</label><select class="in" name="role" onchange="$('#permBox').style.display=this.value==='owner'?'none':''">${['member','owner'].map(r=>`<option value="${r}" ${(u?.role||'member')===r?'selected':''}>${ROLE(r)}${r==='owner'?' — quản lý thành viên, xem mọi thứ':''}</option>`).join('')}</select></div>
    ${permFields(u)}
    <button class="primary">${ic.check(18)} Lưu</button>
    ${u&&!self?`<button type="button" class="del" onclick="delMember('${u.id}')">Xóa khỏi nhóm</button>`:''}
  </form>`})}
async function saveMember(e,id){e.preventDefault();const form=e.target,fd=new FormData(form);
  const b={name:fd.get('name'),role:fd.get('role'),perms:Object.fromEntries(['mat','goods','revenue','reports'].map(k=>[k,fd.get('perm_'+k)==='on']))}; if(fd.get('pin')) b.pin=fd.get('pin');
  await submitting(form,async()=>{ if(await act(()=>id?api('PUT',`/api/members/${id}`,b):api('POST','/api/members',b),'Đã lưu thành viên')) closeSheet(); });
}
function delMember(id){const u=member(id);if(!confirm(`Xóa ${u.name} khỏi nhóm? Hoạt động cũ của họ vẫn giữ trên bảng tin.`))return;
  act(()=>api('DELETE',`/api/members/${id}`),'Đã xóa thành viên').then(ok=>ok&&closeSheet())}
function openPinForm(){sheet(()=>`<h2>Đổi mã PIN</h2><div class="lead">Các thiết bị khác đang đăng nhập tài khoản này sẽ bị đăng xuất.</div>
  <form onsubmit="savePin(event)">
    <div class="f"><label>Mã PIN hiện tại</label><input class="in" name="current" type="password" inputmode="numeric" autocomplete="current-password" required></div>
    <div class="f"><label>Mã PIN mới (ít nhất 6 ký tự)</label><input class="in" name="pin" type="password" inputmode="numeric" autocomplete="new-password" minlength="6" maxlength="32" required></div>
    <div class="f"><label>Nhập lại mã PIN mới</label><input class="in" name="pin2" type="password" inputmode="numeric" autocomplete="new-password" required></div>
    <button class="primary">${ic.check(18)} Đổi mã PIN</button></form>`)}
async function savePin(e){e.preventDefault();const form=e.target,fd=new FormData(form);
  if(fd.get('pin')!==fd.get('pin2')){toast('Hai lần nhập PIN mới không khớp');return}
  await submitting(form,async()=>{ if(await act(()=>api('PUT','/api/auth/pin',{current:fd.get('current'),pin:fd.get('pin')}),'Đã đổi mã PIN')) closeSheet(); });
}
/* ---- đăng nhập trên điện thoại bằng mã QR (giống app du lịch) ---- */
let QR=null, QR_TIMER=null;
async function openQr(){
  QR={loading:true}; sheet(qrSheet);
  try{ const d=await api('POST','/api/auth/qr'); QR={...d, until:Date.now()+d.expiresIn*1000}; }
  catch(e){ QR={error:e.message}; }
  if(U.sheet===qrSheet) render();
  clearInterval(QR_TIMER);
  QR_TIMER=setInterval(()=>{ const el=$('#qr-left'); if(!el||U.sheet!==qrSheet){ clearInterval(QR_TIMER); return; }
    const left=Math.max(0,Math.ceil((QR.until-Date.now())/1000)); if(!left){ clearInterval(QR_TIMER); render(); return; }
    el.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0'); },1000);
}
function qrSheet(){
  const left=QR?.until?Math.max(0,Math.ceil((QR.until-Date.now())/1000)):0, expired=QR?.until&&!left;
  const lan=QR?.url&&QR.url.startsWith('http://');
  return `<h2>Đăng nhập trên điện thoại</h2>
  <div class="lead">Mở camera điện thoại, quét mã rồi bấm <b>Đăng nhập</b>. Không cần chọn tên hay nhập PIN.</div>
  <div class="qr-box">${QR?.loading?'<span>Đang tạo mã…</span>':QR?.error?`<span class="qr-err">${esc(QR.error)}</span>`:expired?'<span>Mã đã hết hạn</span>':`<div class="qr-img" role="img" aria-label="Mã QR đăng nhập">${QR.svg}</div>`}</div>
  ${QR?.url&&!expired?`<div class="qr-meta">Mở ${esc(QR.host)} · dùng được 1 lần · hết hạn sau <b id="qr-left">${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}</b></div>`:''}
  ${lan&&!expired?'<div class="qr-note">Đây là bản chạy trên máy tính: điện thoại phải dùng cùng Wi-Fi với máy tính.</div>':''}
  <div class="qr-note">Đừng gửi mã này cho người khác: ai quét được sẽ vào app bằng tài khoản của bạn. Muốn mời người mới, hãy thêm họ vào nhóm.</div>
  ${QR?.error||expired?'<button class="primary" onclick="openQr()">Tạo mã mới</button>':''}
  <button class="ghost" onclick="closeSheet()">Đóng</button>`;
}
// Điện thoại mở link trong mã QR: mã nằm sau dấu # (không gửi lên máy chủ khi tải trang). Chỉ dùng mã khi người dùng bấm nút,
// để trình xem trước link của camera/Zalo không làm mất mã.
let QR_IN=(location.hash.match(/^#qr=([\w-]+)$/)||[])[1]||null;
if(QR_IN) history.replaceState(null,'',location.pathname+location.search);
function renderQrConfirm(err){
  authShell(`<div class="lead" style="margin:6px 0 18px">Đăng nhập bằng mã QR từ máy tính</div>
    ${err?`<div class="ferr" style="width:auto;margin-bottom:14px">${ic.alert(14)}<span>${esc(err)}</span></div>`:`<button class="primary" id="qr-go" onclick="redeemQr()">Đăng nhập trên thiết bị này</button>
    <div style="font-size:12.5px;color:var(--muted);margin-top:10px;text-align:center">Mã chỉ dùng được một lần.</div>`}
    <button type="button" class="ghost" onclick="QR_IN=null;renderLogin()">Đăng nhập bằng tên và PIN</button>`);
}
async function redeemQr(){
  const b=$('#qr-go'); if(b){ b.disabled=true; b.textContent='Đang đăng nhập…'; }
  try{ await api('POST','/api/auth/qr/redeem',{token:QR_IN}); QR_IN=null; await boot(); }
  catch(e){ renderQrConfirm(e.message); }
}
async function logout(){await api('POST','/api/auth/logout').catch(()=>{});S=null;U.view='home';U.sheet=null;U.page=null;boot()}

/* ---- màn đăng nhập / tạo nhóm lần đầu ---- */
let AUTH=null;
function authShell(inner, firstTime=false){
  applyTheme(AUTH.brand.theme);
  $('#app').innerHTML=`<div class="scroll" style="padding-bottom:30px"><div class="cover" style="height:170px">${coverPattern()}
    ${activeFestival()?`<span class="fest-badge">✦ ${activeFestival().greet||activeFestival().name}</span>`:''}</div>
    <div class="auth">${firstTime?`<div class="auth-logo">${crevMark(56)}</div>`:brandAvatar(AUTH.brand)}<div class="brand-name" style="margin-top:6px">${esc(AUTH.brand.name)}</div>${inner}${crevSign()}</div></div>`;
}
function renderSetup(){
  authShell(`<div class="lead" style="margin:6px 0 18px">Chào mừng! Tạo tài khoản <b>chủ xưởng</b> để bắt đầu. Sau đó bạn có thể thêm các thành viên khác.</div>
  <form onsubmit="doSetup(event)">
    <div class="f"><label>Tên của bạn</label><input class="in" name="name" required maxlength="40" placeholder="VD: Mai" autocomplete="username"></div>
    <div class="f"><label>Tên thương hiệu / xưởng</label><input class="in" name="brand" maxlength="80" placeholder="VD: Len & Hạt Studio"></div>
    <div class="f2"><div class="f"><label>Mã PIN (≥ 6 ký tự)</label><input class="in pin-in" name="pin" type="password" inputmode="numeric" autocomplete="new-password" minlength="6" maxlength="32" required></div>
    <div class="f"><label>Nhập lại PIN</label><input class="in pin-in" name="pin2" type="password" inputmode="numeric" autocomplete="new-password" required></div></div>
    <button class="primary">${ic.check(18)} Tạo nhóm</button>
  </form>`, true);
}
async function doSetup(e){e.preventDefault();const form=e.target,fd=new FormData(form);
  if(fd.get('pin')!==fd.get('pin2')){toast('Hai lần nhập PIN không khớp');return}
  await submitting(form,async()=>{try{
    await api('POST','/api/auth/setup',{name:fd.get('name'),pin:fd.get('pin')});
    if(fd.get('brand')) await api('PUT','/api/profile',{name:fd.get('brand')});
    await boot(); toast('Đã tạo nhóm 🎉');
  }catch(err){toast(err.message)}});
}
function renderLogin(){
  const pick=AUTH.pick && AUTH.members.find(u=>u.id===AUTH.pick);
  authShell(pick?`
    <div class="lead" style="margin:6px 0 18px">Nhập mã PIN của bạn</div>
    <div style="display:flex;flex-direction:column;align-items:center;gap:8px;margin-bottom:14px">${memberAv(pick,'','width:72px;height:72px;font-size:28px')}<b>${esc(pick.name)}</b></div>
    <form onsubmit="doLogin(event)">
      <input type="text" name="username" value="${esc(pick.name)}" autocomplete="username" hidden>
      <input class="in pin-in" style="text-align:center" name="pin" type="password" inputmode="numeric" autocomplete="current-password" placeholder="••••••" required autofocus>
      <button class="primary" style="margin-top:16px">Đăng nhập</button>
      <button type="button" class="ghost" onclick="AUTH.pick=null;renderLogin()">Không phải ${esc(pick.name)}?</button>
    </form>`
  :`<div class="lead" style="margin:6px 0 18px">Ai đang dùng app?</div>
    <div class="who">${AUTH.members.map(u=>`<button class="who-btn" onclick="AUTH.pick='${u.id}';renderLogin()">${memberAv(u,'','width:64px;height:64px;font-size:24px')}<span>${esc(u.name)}</span></button>`).join('')}</div>
    <div style="font-size:12.5px;color:var(--muted);margin-top:18px;text-align:center">Chưa có tài khoản? Nhờ chủ xưởng thêm bạn vào nhóm.</div>`);
  const pin=$('.pin-in'); if(pin) pin.focus();
}
async function doLogin(e){e.preventDefault();const form=e.target,fd=new FormData(form);
  await submitting(form,async()=>{try{
    await api('POST','/api/auth/login',{userId:AUTH.pick,pin:fd.get('pin')});
    AUTH.pick=null; await boot();
  }catch(err){toast(err.message);form.pin.value='';form.pin.focus()}});
}

/* =========================================================
   13. KHỞI ĐỘNG
   ========================================================= */
async function boot(){
  try{
    const st=await api('GET','/api/auth/status');
    AUTH={...st, pick: st.members.length===1 ? st.members[0].id : (AUTH?.pick||null)};
    // Mở từ mã QR: luôn hỏi lại trước khi đăng nhập (kể cả khi máy đang đăng nhập tài khoản khác)
    if(QR_IN && !st.setup) return renderQrConfirm();
    if(st.user){ AUTH=null; await refresh(); openFromUrl(); render(); return; }
    st.setup ? renderSetup() : renderLogin();
  }catch(e){ $('#app').innerHTML=`<div class="empty" style="margin:auto">Không kết nối được máy chủ.<br>Kiểm tra mạng (Wi-Fi hoặc 4G) rồi thử lại.<br><br><button class="ghost" style="width:auto;padding:10px 18px" onclick="boot()">Thử lại</button></div>`; }
}
// Báo lỗi ô nhập theo theme thay cho bong bóng mặc định của trình duyệt (tiếng Anh, màu hệ điều hành)
function fieldMsg(el){
  const v=el.validity, n=el.type==='number';
  if(v.valueMissing) return el.tagName==='SELECT'?'Hãy chọn một mục':/^(rq|iq|stock)$/.test(el.name)?'Hãy nhập số lượng':el.name==='minutes'?'Hãy nhập số phút':n?'Hãy nhập một con số':'Bạn chưa điền ô này';
  if(v.badInput) return 'Hãy nhập một con số';  if(v.rangeUnderflow) return 'Nhỏ nhất là '+el.min;
  if(v.rangeOverflow) return 'Lớn nhất là '+el.max;
  if(v.tooShort) return 'Cần ít nhất '+el.minLength+' ký tự (đang có '+el.value.length+')';
  if(v.tooLong) return 'Tối đa '+el.maxLength+' ký tự';
  if(v.stepMismatch) return 'Số này không hợp lệ';
  return el.validationMessage||'Giá trị chưa hợp lệ';
}
function clearFieldErr(el){ el.classList.remove('bad'); el.removeAttribute('aria-invalid'); el._err?.remove(); el._err=null; }
let firstBad=null;
document.addEventListener('invalid',e=>{
  const el=e.target; e.preventDefault(); clearFieldErr(el);
  el.classList.add('bad'); el.setAttribute('aria-invalid','true');
  const m=document.createElement('div'); m.className='ferr'; m.setAttribute('role','alert');
  m.innerHTML=ic.alert(14)+'<span></span>'; m.lastChild.textContent=fieldMsg(el);
  // ô nằm trong hàng nguyên liệu (select + SL + nút xóa) thì đặt lời nhắn dưới cả hàng
  const host=el.closest('.f')||el.parentElement; const row=el.closest('.f3');
  if(row) row.after(m); else if(host.classList.contains('f')) host.append(m); else host.after(m); el._err=m;
  if(!firstBad){ firstBad=el; requestAnimationFrame(()=>{ firstBad.focus({preventScroll:true}); firstBad.scrollIntoView({block:'center',behavior:'smooth'}); firstBad=null; }); }
},true);
// Bỏ hàng nguyên liệu thì bỏ luôn lời nhắn lỗi nằm dưới hàng đó
document.addEventListener('click',e=>{ const x=e.target.closest?.('.f3 > .x'); const nx=x?.parentElement.nextElementSibling; if(nx?.classList.contains('ferr')) nx.remove(); },true);
['input','change'].forEach(t=>document.addEventListener(t,e=>{ const el=e.target; if(el.classList?.contains('bad') && el.checkValidity()) clearFieldErr(el); },true));
// Nhóm nhỏ dùng chung: khi quay lại app thì tải dữ liệu mới nhất (nếu không đang nhập form)
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible' && S && !U.sheet) refresh().then(render).catch(()=>{}); });
// Bấm vào thông báo nhắc giao: /?order=<id> mở đơn, /?view=sales mở trang Bán hàng
function openFromUrl(){
  const q=new URLSearchParams(location.search), o=q.get('order'), v=q.get('view');
  if(!o&&!v) return; history.replaceState(null,'',location.pathname);
  U.view='sales'; SL.tab='orders'; if(o&&(S.orders||[]).some(x=>x.id===o)) U.page=()=>orderPage(o);
}
// Service worker chỉ để nhận thông báo đẩy (không lưu cache trang)
if('serviceWorker' in navigator){ navigator.serviceWorker.register('/sw.js').catch(()=>{});
  navigator.serviceWorker.addEventListener('message',e=>{ if(e.data?.open&&S){ history.replaceState(null,'',e.data.open); openFromUrl(); render(); } }); }
boot();
