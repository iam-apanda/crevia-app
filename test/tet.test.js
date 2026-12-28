// Test ngày bật giao diện Tết và hình nền theo ngày
const test = require('node:test');
const assert = require('node:assert/strict');
const { TET_DAYS, TET_SCENES, isTet, tetRange, tetScene } = require('../public/tet.js');
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h);

test('Tết 2027: bật từ 16/1 đến hết 20/2, kể cả đầu ngày và cuối ngày', () => {
  assert.equal(isTet(at(2027, 1, 15, 23)), false); assert.equal(isTet(at(2027, 1, 16, 0)), true);
  assert.equal(isTet(at(2027, 2, 20, 23)), true); assert.equal(isTet(at(2027, 2, 21, 0)), false);
  assert.equal(isTet(at(2026, 12, 28)), false);
});
test('hết Tết năm nay thì hiện ngày của năm sau, và không bật nhầm', () => {
  assert.deepEqual(tetRange(at(2026, 12, 28)), { from: [1, 16], to: [2, 20] });
  assert.deepEqual(tetRange(at(2028, 2, 12)), { from: [1, 23], to: [2, 27] });
  assert.equal(isTet(at(2028, 2, 12)), false);
});
test('hình nền đổi theo ngày', () => {
  const S = TET_SCENES;
  for (const [m, d, s] of [[1, 16, 'vuon'], [2, 4, 'vuon'], [2, 5, 'giaothua'], [2, 6, 'mungmot'], [2, 8, 'mungmot'], [2, 9, 'kheotay'], [2, 20, 'kheotay']])
    assert.equal(tetScene(at(2027, m, d)), S[s], `${d}/${m}`);
});
test('không trùng Giáng sinh; năm ngoài bảng không lỗi', () => {
  for (const y of Object.keys(TET_DAYS)) assert.equal(isTet(at(+y, 12, 31)), false);
  assert.equal(isTet(at(2050, 2, 1)), false); assert.ok(tetRange(at(2050, 2, 1)).from);
});
