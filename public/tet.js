/* Giao diện Tết: ngày Tết, bảng màu và 4 hình nền. Nạp trước app.js (app.js đưa TET_FEST vào FESTIVALS).
   Hình nền nối với logo Crevia: vầng trăng / mặt trời khuyết hình chữ C và các lớp gợn sóng ở chân hình. */

/* Mùng 1 Tết theo giờ Việt Nam (đã đối chiếu thời điểm trăng non). Hết bảng thì thêm năm mới vào đây. */
const TET_DAYS = {2027:[2,6], 2028:[1,26], 2029:[2,13], 2030:[2,2], 2031:[1,23], 2032:[2,11], 2033:[1,31], 2034:[2,19], 2035:[2,8], 2036:[1,28]};
const TET_BEFORE = 21, TET_AFTER = 14; // bật trước mùng 1 ba tuần, tắt sau rằm tháng Giêng

// Số ngày tính từ mùng 1: 0 = mùng 1, -1 = giao thừa. Năm không có trong bảng thì trả về null.
function tetOffset(d = new Date()) {
  const t = TET_DAYS[d.getFullYear()];
  return t ? Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), t[0] - 1, t[1])) / 864e5) : null;
}
const isTet = (d = new Date()) => { const n = tetOffset(d); return n !== null && n >= -TET_BEFORE && n <= TET_AFTER; };
// [tháng, ngày] bắt đầu và kết thúc của dịp Tết đang diễn ra hoặc sắp tới (để hiện trong màn Giao diện)
function tetRange(d = new Date()) {
  const y0 = d.getFullYear(), n = tetOffset(d), years = Object.keys(TET_DAYS).map(Number);
  const y = years.find(v => v > y0 || (v === y0 && n <= TET_AFTER)) || years[years.length - 1];
  const day = k => { const x = new Date(Date.UTC(y, TET_DAYS[y][0] - 1, TET_DAYS[y][1] + k)); return [x.getUTCMonth() + 1, x.getUTCDate()]; };
  return { from: day(-TET_BEFORE), to: day(TET_AFTER) };
}

const TET = {nep:'#FFFAF5', phan:'#FDE6E0', dao:'#F7BFC0', mai:'#F5B52E', lixi:'#B3182B', la:'#6F9150', que:'#5A2A20'};

/* ---------- nét vẽ dùng chung ---------- */
let TET_N = 0;
const tetPetals = d => [0, 72, 144, 216, 288].map(a => `<path d="${d}" transform="rotate(${a})"/>`).join('');
// Hoa đào: cánh khía ở đầu. Hoa mai: cánh tròn. Nhị là 5 nét ngắn.
const tetFlower = (x, y, s, kind = 'dao', rot = 0, fill) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
  <g fill="${fill || (kind === 'mai' ? TET.mai : TET.dao)}">${tetPetals(kind === 'mai' ? 'M0 0C-7 -3 -7 -13 0 -13S7 -3 0 0Z' : 'M0 0C-8 -4 -7 -13 -2 -13.5L0 -11.5L2 -13.5C7 -13 8 -4 0 0Z')}</g>
  <g stroke="${TET.lixi}" stroke-width="1.1" stroke-linecap="round">${tetPetals('M0 0V-5.4').replace(/<path/g, '<path fill="none"')}</g><circle r="1.9" fill="${kind === 'mai' ? TET.lixi : TET.mai}"/></g>`;
const tetBud = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const tetLeaf = (x, y, rot, s = 1) => `<path transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" d="M0 0C4 -6 12 -7 18 -3C12 3 5 4 0 0Z" fill="${TET.la}"/>`;
const tetTwig = (d, w) => `<path d="${d}" fill="none" stroke="${TET.que}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
// Vòng khuyết hình chữ C như logo
const tetC = (x, y, r, fill) => { const id = 'tc' + (++TET_N);
  return `<mask id="${id}" maskUnits="userSpaceOnUse" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}"><rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" fill="#fff"/><circle cx="${x + r * .96}" cy="${y - r * .17}" r="${r * .44}" fill="#000"/></mask><circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" mask="url(#${id})"/>`; };
// Ba lớp gợn sóng ở chân hình, cùng nhịp với sóng trong logo
const tetWaves = (a, b, c) => `<path d="M0 104C70 82 140 122 220 104S350 86 400 100V150H0Z" fill="${a}"/>
  <path d="M0 117C80 98 160 134 240 116S360 104 400 113V150H0Z" fill="${b}"/><path d="M0 135C90 119 170 149 260 134S370 125 400 132V150H0Z" fill="${c}"/>`;
const tetLixi = (x, y, rot, s = 1) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"><rect x="-9" y="0" width="18" height="27" rx="2.5" fill="${TET.lixi}"/>
  <path d="M-9 2.5L0 10L9 2.5" fill="none" stroke="${TET.mai}" stroke-width="1.4"/><g transform="translate(0 17.5) scale(.42)" fill="${TET.mai}">${tetPetals('M0 0C-7 -3 -7 -13 0 -13S7 -3 0 0Z')}</g></g>`;
const tetFall = (pts, fill) => `<g fill="${fill}">${pts.map(([x, y, r], i) => `<g transform="translate(${x} ${y}) rotate(${r})"><path class="tet-fall" style="animation-delay:-${i * 1.3}s" d="M0 0C-4 -2 -4 -7 0 -8S4 -2 0 0Z"/></g>`).join('')}</g>`;
const tetSvg = (bg, body) => `<svg class="pat" viewBox="0 0 400 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="400" height="150" fill="${bg}"/>${body}</svg>`;

/* ---------- 4 hình nền ----------
   Trang chủ chỉ hiện dải giữa (y từ 28 đến 122), màn đăng nhập cắt bớt hai bên, nên họa tiết chính nằm trong vùng đó.
   Góc dưới phải (x > 215, y > 80) để trống cho nhãn lời chúc. */
const TET_SCENES = {
  // Vườn mai ngày cuối năm: cành mai treo phong bao
  vuon: {name:'Vườn mai cuối năm', greet:'Xuân đang về', bar:TET.dao, draw:() => { const C = TET;
    return tetSvg(C.dao, tetC(92, 62, 25, C.nep) + tetWaves(C.phan, C.nep, C.mai)
      + tetTwig('M404 30C360 34 330 54 290 50S226 40 190 56', 4) + tetTwig('M334 48C322 62 318 70 304 78M272 50C262 40 254 36 240 32M232 45C222 56 214 62 204 72', 2.4)
      + `<path d="M255 45V54M352 36V48" stroke="${C.lixi}" stroke-width="1"/>` + tetLixi(255, 53, 5, .92) + tetLixi(352, 47, -5, 1)
      + tetLeaf(368, 32, -24) + tetLeaf(300, 80, 140, .8) + tetLeaf(238, 31, 200, .8) + tetLeaf(190, 57, 160, .8)
      + tetFlower(322, 56, 1.05, 'mai', 10) + tetFlower(290, 48, 1.2, 'mai', 40) + tetFlower(303, 82, .8, 'mai', 0) + tetFlower(234, 34, .85, 'mai', 24) + tetFlower(222, 52, 1, 'mai', 8) + tetFlower(382, 38, .9, 'mai', 30)
      + tetBud(200, 74, 3.6, C.mai) + tetBud(186, 60, 3, C.mai) + tetBud(270, 40, 3, C.mai) + tetFall([[150, 52, 30], [170, 88, 80], [128, 98, -20], [276, 100, 50]], C.mai)); }},
  // Đêm giao thừa: trăng khuyết, pháo hoa, đèn lồng
  giaothua: {name:'Đêm giao thừa', greet:'Giao thừa ấm áp', bar:TET.lixi, draw:() => { const C = TET;
    const fire = (x, y, r, c1, c2) => `<g transform="translate(${x} ${y})" stroke-linecap="round">${Array.from({length:12}, (_, i) => `<g transform="rotate(${i * 30})"><path d="M0 ${-r * .34}V${-r * (i % 2 ? .72 : .86)}" stroke="${i % 2 ? c2 : c1}" stroke-width="2"/><circle cy="${-r * (i % 2 ? .9 : 1.06)}" r="1.7" fill="${i % 2 ? c1 : c2}"/></g>`).join('')}<circle r="2.4" fill="${c1}"/></g>`;
    const lamp = (x, y, s, f) => `<path d="M${x} 0V${y}" stroke="${C.mai}" stroke-width="1.2"/><g transform="translate(${x} ${y}) scale(${s})"><rect x="-6" y="-2" width="12" height="4" rx="1.5" fill="${C.que}"/><ellipse cy="13" rx="15" ry="12" fill="${f}"/><path d="M0 1C-7 6 -7 20 0 25M0 1C7 6 7 20 0 25" fill="none" stroke="${C.lixi}" stroke-width="1.1"/><rect x="-6" y="24" width="12" height="4" rx="1.5" fill="${C.que}"/><path d="M-3 28V37M0 28V40M3 28V37" stroke="${f}" stroke-width="1.3"/></g>`;
    return tetSvg(C.lixi, tetC(206, 58, 21, C.nep) + fire(104, 62, 28, C.mai, C.dao) + fire(276, 52, 21, C.dao, C.nep) + fire(158, 88, 13, C.nep, C.mai)
      + lamp(330, 42, 1.05, C.mai) + lamp(366, 28, .8, C.dao) + lamp(52, 34, .85, C.mai) + tetWaves(C.que, C.dao, C.nep)); }},
  // Sớm mùng Một: mặt trời, cành đào, đôi én
  mungmot: {name:'Sớm mùng Một', greet:'Chúc mừng năm mới', bar:TET.phan, draw:() => { const C = TET;
    const en = (x, y, s, r) => `<path transform="translate(${x} ${y}) rotate(${r}) scale(${s})" d="M0 0C-7 -9 -16 -11 -25 -9C-17 -5 -11 0 -7 5L-17 14L-4 9L1 17L2 6C9 5 18 7 25 12C20 3 11 -2 4 -2C4 -5 2 -6 0 -5Z" fill="${C.que}"/>`;
    return tetSvg(C.phan, tetC(228, 58, 22, C.mai) + tetWaves(C.dao, C.mai, C.lixi)
      + tetTwig('M-4 26C40 30 66 48 104 46S160 42 190 60', 4.2) + tetTwig('M58 41C70 54 76 62 92 72M112 46C124 36 134 32 150 30M150 48C160 58 164 66 176 76', 2.4)
      + tetLeaf(148, 30, -20, .8) + tetLeaf(190, 60, 20, .8) + tetLeaf(36, 32, 60, .8)
      + tetFlower(60, 42, 1.1, 'dao', 12) + tetFlower(94, 74, .85, 'dao', 40) + tetFlower(104, 45, 1.2, 'dao', 30) + tetFlower(134, 34, .85, 'dao', 0) + tetFlower(158, 51, 1.05, 'dao', 20) + tetFlower(30, 32, .85, 'dao', 50)
      + tetBud(152, 29, 3.4, C.lixi) + tetBud(178, 78, 3.4, C.lixi) + tetBud(192, 62, 3, C.lixi) + tetBud(78, 60, 2.8, C.lixi)
      + en(306, 48, .62, -8) + en(352, 60, .48, 6) + tetFall([[128, 84, 20], [214, 78, 70], [150, 100, -30], [268, 88, 40]], C.dao)); }},
  // Khéo tay đầu xuân: bánh chưng, phong bao, ống chỉ, hoa — cho những ngày mở xưởng lại
  kheotay: {name:'Khéo tay đầu xuân', greet:'Khai xuân như ý', bar:TET.mai, draw:() => { const C = TET;
    const banh = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-14" y="-14" width="28" height="28" rx="4" fill="${C.la}"/><path d="M-14 -5H14M-14 5H14M-5 -14V14M5 -14V14" stroke="${C.nep}" stroke-width="1.6"/></g>`;
    const chi = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M9 -5C20 -10 22 4 30 -4" fill="none" stroke="${C.lixi}" stroke-width="1.4" stroke-linecap="round"/><rect x="-9" y="-9" width="18" height="18" fill="${C.lixi}"/><path d="M-9 -4.5H9M-9 0H9M-9 4.5H9" stroke="${C.dao}" stroke-width="1"/><rect x="-12" y="-14" width="24" height="5.5" rx="2" fill="${C.que}"/><rect x="-12" y="8.500" width="24" height="5.5" rx="2" fill="${C.que}"/></g>`;
    const dua = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-18 -6H18A18 18 0 0 1 -18 -6Z" fill="${C.la}"/><path d="M-14.500 -6H14.500A14.500 14.500 0 0 1 -14.500 -6Z" fill="${C.lixi}"/><circle cx="-6" cy="-1" r="1.3" fill="${C.que}"/><circle cx="0" cy="3" r="1.3" fill="${C.que}"/><circle cx="6" cy="-1" r="1.3" fill="${C.que}"/></g>`;
    const dot = (x, y) => `<circle cx="${x}" cy="${y}" r="2.200" fill="${C.nep}"/>`;
    return tetSvg(C.mai, banh(64, 52, -10) + tetFlower(114, 50, 1.25, 'dao', 10) + chi(164, 52, 8) + tetLixi(222, 36, 9, 1.15) + tetFlower(272, 52, 1.25, 'dao', 30, C.nep) + dua(322, 52, -10) + tetFlower(374, 50, 1.2, 'dao', 0) + tetLixi(16, 40, -8, 1.1)
      + tetFlower(40, 98, 1.1, 'dao', 20, C.nep) + tetLixi(90, 82, -10, 1.1) + dua(140, 98, 8) + tetFlower(192, 96, 1.2, 'dao', 44) + banh(244, 98, 12) + tetLixi(296, 82, -7, 1.1) + chi(344, 98, -8)
      + [[90, 34], [140, 72], [194, 68], [246, 70], [298, 30], [348, 74], [40, 74], [64, 110], [116, 78], [168, 112], [218, 112], [270, 112], [318, 112], [392, 86]].map(p => dot(...p)).join('')
      + `<path d="M0 135C90 119 170 149 260 134S370 125 400 132V150H0Z" fill="${C.nep}"/>`); }},
};
// Hình nền đổi theo ngày: trước Tết → giao thừa → mùng 1 đến mùng 3 → khai xuân
function tetScene(d = new Date()) {
  const n = tetOffset(d);
  return TET_SCENES[n === null || n < -1 ? 'vuon' : n === -1 ? 'giaothua' : n <= 2 ? 'mungmot' : 'kheotay'];
}

const TET_FEST = {id:'tet', name:'Tết', emoji:'🧧', mood:'Tươi sáng · sum vầy', colors:Object.values(TET), cls:'fest-tet',
  when:isTet, get from() { return tetRange().from; }, get to() { return tetRange().to; },
  get greet() { return tetScene().greet; }, get bar() { return tetScene().bar; }, cover:() => tetScene().draw(),
  ink:TET.lixi, p1:TET.mai, on1:TET.que, p2:TET.dao, p3:TET.phan, p4:TET.nep,
  base:{bg:TET.nep, text:TET.que, sub:TET.que, muted:TET.que, line:TET.phan, field:TET.phan}};

if (typeof module !== 'undefined') module.exports = { TET_DAYS, TET_SCENES, TET_FEST, tetOffset, isTet, tetRange, tetScene }; // cho test
