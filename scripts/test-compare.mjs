// The homepage comparison (main.js 13e) on the real data files: config.js,
// formula.js and competitors.js. Pins the per-pouch and "price for both"
// numbers so a data change that moves them shows up here.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const main = read('main.js');
const start = main.indexOf('/* compareRows:start */');
const end = main.indexOf('/* compareRows:end */');
assert.ok(start > 0 && end > start, 'compareRows markers in main.js');
const moneySrc = main.slice(main.indexOf('function money(n) {'), main.indexOf('\n  }', main.indexOf('function money(n) {')) + 4);

const ctx = { window: {} };
vm.createContext(ctx);
for (const f of ['config.js', 'formula.js', 'competitors.js']) vm.runInContext(read(f), ctx);
vm.runInContext(moneySrc + main.slice(start, end) + `
  var CFG = window.ZELYTE_CONFIG;
  function dollars(v) { return parseFloat(String(v).replace(/[^0-9.]/g, '')); }
  var prices = {
    pro:   { tins: 3, one: dollars(CFG.PRICE_3), sub: dollars(CFG.PRICE_3_SUB) },
    elite: { tins: 5, one: dollars(CFG.PRICE_5), sub: dollars(CFG.PRICE_5_SUB) }
  };
  globalThis.R = compareRows(window.ZELYTE_COMPETITORS, prices, window.ZELYTE_FORMULA.perTin, money);
  globalThis.money = money;`, ctx);
const { R, money } = ctx;
const m = x => (x ? money(x.v) : null);

test('price per pouch, same basis for every brand', () => {
  assert.deepEqual([m(R.us.sub), m(R.us.one)], ['$0.47', '$0.56']);
  assert.deepEqual([m(R.each.zalt.sub), m(R.each.zalt.one)], ['$0.51', '$0.60']);
  assert.deepEqual([m(R.each.wip.sub), m(R.each.wip.one)], ['$0.38', '$0.44']);
  assert.deepEqual([m(R.each.ultra.sub), m(R.each.ultra.one)], ['$0.53', null]);
});

test('price for both, Subscribe and Buy once', () => {
  const row = mode => ['us', 'zalt', 'wip', 'ultra'].map(k => m(R.both[k][mode]));
  assert.deepEqual(row('sub'), ['$0.47', '$0.89', '$0.89', '$1.04']);
  assert.deepEqual(row('one'), ['$0.56', '$1.04', '$1.04', null]);   // Ultra: subscription only
});

test('ZELYTE uses the ongoing subscription price; the box-2 free tin is left out', () => {
  assert.equal(R.us.sub.how, '5 tins, $42 / 90 pouches');
  const notes = main.slice(main.indexOf('/* 13e.'));
  assert.ok(notes.includes(`'We left out our free tin (box ' + FREE_BOX + " of a 5-tin subscription) and every brand's first-order promos"`));
  assert.ok(!/first.box/i.test(notes));
  assert.ok(!/\$36|first 5-tin box/.test(notes));
});
