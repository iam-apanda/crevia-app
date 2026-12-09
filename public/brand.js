/* Logo CREVIA "Tầng lớp" (theo bản design "CREVIA — Logo & UI direction", trang ✅ Logo chính thức).
   Vòng tròn khuyết thành chữ C, bên trong 4 lớp gợn sóng. Trong app mỗi lớp lấy biến màu của theme đang bật:
   lớp đáy --ink, rồi --p1, --p2, lớp trên cùng --p3; nền --p4. Không dùng màu nào ngoài theme. */
let MARK_N = 0;
const WAVES = ['M0 44C30 24 62 66 120 34V120H0Z', 'M0 66C32 46 70 90 120 56V120H0Z', 'M0 86C34 68 74 104 120 76V120H0Z'];
// kind: 'strata' (đủ 4 lớp, từ 32 px) | 'small' (2 lớp, 16–31 px). anim: các lớp hiện dần từ trên xuống (màn chờ tải)
function crevMark(size, kind = 'strata', anim = false) {
  const id = 'cm' + (++MARK_N), small = kind === 'small';
  const cut = small ? '<circle cx="101" cy="50" r="23" fill="#000"/>' : '<circle cx="101" cy="52" r="20" fill="#000"/>';
  const layers = small
    ? `<rect width="120" height="120" style="fill:var(--p1)"/><path d="M0 64C34 46 74 84 120 54V120H0Z" style="fill:var(--ink)"/>`
    : [`<rect width="120" height="120" style="fill:var(--p3)"/>`, `<path d="${WAVES[0]}" style="fill:var(--p1)"/>`,
       `<path d="${WAVES[1]}" style="fill:var(--p2)"/>`, `<path d="${WAVES[2]}" style="fill:var(--ink)"/>`]
        .map((l, i) => anim ? l.replace('/>', ` class="mk-l" style="animation-delay:${i * 120}ms;${l.match(/style="([^"]*)"/)[1]}"/>`).replace(/ style="fill:[^"]*"(?= class)/, '') : l).join('');
  return `<svg class="crev-mark" viewBox="9 12 96 96" width="${size}" height="${size}" role="img" aria-label="Crevia">
    <defs><clipPath id="${id}c"><circle cx="57" cy="60" r="46"/></clipPath>
    <mask id="${id}m" maskUnits="userSpaceOnUse" x="0" y="0" width="120" height="120"><rect width="120" height="120" fill="#fff"/>${cut}</mask></defs>
    <g mask="url(#${id}m)"><g clip-path="url(#${id}c)">${layers}</g></g></svg>`;
}
// Wordmark "crevia": nét chữ Be Vietnam Pro Bold đã chuyển thành đường vẽ, màu theo chữ bao quanh (currentColor)
const WORDMARK_PATH = 'M327 10Q257 10 205.0 -13.5Q153 -37 119.0 -76.0Q85 -115 68.0 -164.5Q51 -214 51 -265Q51 -316 68.0 -365.0Q85 -414 119.0 -453.5Q153 -493 205.0 -516.5Q257 -540 327 -540Q398 -540 444.0 -519.5Q490 -499 517.5 -468.5Q545 -438 558.0 -407.5Q571 -377 574.5 -356.5Q578 -336 578 -336H436Q436 -336 432.5 -348.5Q429 -361 418.5 -377.5Q408 -394 387.0 -406.5Q366 -419 331 -419Q288 -419 259.5 -397.5Q231 -376 217.0 -341.0Q203 -306 203 -265Q203 -224 217.0 -189.0Q231 -154 259.5 -132.5Q288 -111 331 -111Q366 -111 387.0 -123.5Q408 -136 418.5 -152.5Q429 -169 432.5 -181.5Q436 -194 436 -194H578Q578 -194 574.5 -173.5Q571 -153 558.0 -122.5Q545 -92 517.5 -61.5Q490 -31 444.0 -10.5Q398 10 327 10Z M652.0 0V-530H803.0V-453H808.0Q817.0 -474 833.0 -494.0Q849.0 -514 877.0 -527.0Q905.0 -540 949.0 -540Q971.0 -540 984.0 -537.5Q997.0 -535 997.0 -535V-385Q997.0 -385 982.5 -388.0Q968.0 -391 945.0 -391Q874.0 -391 839.0 -352.5Q804.0 -314 804.0 -227V0Z M1310.0 10Q1240.0 10 1189.0 -13.5Q1138.0 -37 1105.0 -76.5Q1072.0 -116 1055.5 -165.0Q1039.0 -214 1039.0 -266Q1039.0 -316 1054.5 -364.5Q1070.0 -413 1102.5 -453.0Q1135.0 -493 1185.5 -516.5Q1236.0 -540 1305.0 -540Q1378.0 -540 1434.5 -508.0Q1491.0 -476 1523.0 -413.5Q1555.0 -351 1555.0 -262V-225H1192.0Q1195.0 -177 1225.5 -142.0Q1256.0 -107 1310.0 -107Q1341.0 -107 1360.5 -116.5Q1380.0 -126 1391.0 -138.5Q1402.0 -151 1406.0 -161.0Q1410.0 -171 1410.0 -171H1550.0Q1550.0 -171 1545.5 -152.5Q1541.0 -134 1527.0 -107.0Q1513.0 -80 1486.5 -53.0Q1460.0 -26 1417.0 -8.0Q1374.0 10 1310.0 10ZM1192.0 -317H1409.0Q1406.0 -372 1376.0 -399.0Q1346.0 -426 1302.0 -426Q1258.0 -426 1227.0 -397.5Q1196.0 -369 1192.0 -317Z M1788.0 0 1594.0 -530H1746.0L1870.0 -171L1989.0 -530H2142.0L1947.0 0Z M2278.0 -602Q2238.0 -602 2213.0 -627.5Q2188.0 -653 2188.0 -688Q2188.0 -725 2213.0 -750.5Q2238.0 -776 2278.0 -776Q2316.0 -776 2342.0 -750.5Q2368.0 -725 2368.0 -688Q2368.0 -653 2342.0 -627.5Q2316.0 -602 2278.0 -602ZM2202.0 0V-530H2354.0V0Z M2675.0 -540Q2726.0 -540 2759.0 -523.5Q2792.0 -507 2809.5 -488.0Q2827.0 -469 2831.0 -462H2839.0V-530H2991.0V0H2839.0V-68H2831.0Q2827.0 -61 2809.5 -42.0Q2792.0 -23 2759.0 -6.5Q2726.0 10 2675.0 10Q2616.0 10 2572.5 -13.5Q2529.0 -37 2500.0 -76.5Q2471.0 -116 2456.5 -165.0Q2442.0 -214 2442.0 -265Q2442.0 -316 2456.5 -365.0Q2471.0 -414 2500.0 -453.5Q2529.0 -493 2572.5 -516.5Q2616.0 -540 2675.0 -540ZM2719.0 -417Q2678.0 -417 2650.5 -394.5Q2623.0 -372 2609.5 -337.0Q2596.0 -302 2596.0 -265Q2596.0 -228 2609.5 -193.0Q2623.0 -158 2650.5 -135.5Q2678.0 -113 2719.0 -113Q2760.0 -113 2787.5 -135.5Q2815.0 -158 2828.5 -193.0Q2842.0 -228 2842.0 -265Q2842.0 -302 2828.5 -337.0Q2815.0 -372 2787.5 -394.5Q2760.0 -417 2719.0 -417Z';
function crevWord(height) {
  return `<svg class="crev-word" viewBox="40 -786 2962 806" height="${height}" width="${Math.round(height * 2962 / 806)}" role="img" aria-label="crevia"><path d="${WORDMARK_PATH}" fill="currentColor"/></svg>`;
}
// Dòng ký tên nhỏ: mark rút gọn + chữ crevia, màu chữ phụ (chân màn đăng nhập)
const crevSign = () => `<div class="crev-sign">${crevMark(18, 'small')}${crevWord(14)}</div>`;
// Màn chờ tải: mark 48 px, bốn lớp hiện dần (tắt hiệu ứng khi máy bật giảm chuyển động, xem styles.css)
document.querySelector('#app .boot')?.insertAdjacentHTML('afterbegin', crevMark(48, 'strata', true));
