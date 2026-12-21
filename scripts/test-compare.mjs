// The homepage comparison (main.js 13e) on the real data files: config.js,
// formula.js and competitors.js. Pins the per-pouch numbers so a data change
// that moves them shows up here, and keeps every brand priced on its own.
// ZELYTE's packs are the single tin, 3 tins and 5 tins; 3 and 5 tins also
// have a subscription price. The Subscribe / Buy once toggle picks the basis.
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
// SHOP_PRICES exactly as main.js 13c builds it.
const pricesSrc = main.slice(main.indexOf('  var SUBS = CFG.SUBSCRIPTIONS === true;'), main.indexOf('  var POUCHES ='));

function run(overrides = {}) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  for (const f of ['config.js', 'formula.js', 'competitors.js']) vm.runInContext(read(f), ctx);
  Object.assign(ctx.window.ZELYTE_CONFIG, overrides);
  vm.runInContext(moneySrc + main.slice(start, end) + `
    var CFG = window.ZELYTE_CONFIG;
    function dollars(v) { var n = parseFloat(String(v || '').replace(/[^0-9.]/g, '')); return isNaN(n) ? null : n; }
  ` + pricesSrc + `
    globalThis.R = compareRows(window.ZELYTE_COMPETITORS, SHOP_PRICES, window.ZELYTE_FORMULA.perTin, money);
    globalThis.money = money;`, ctx);
  return ctx;
}
const ctx = run();
const { R, money } = ctx;
const m = x => (x ? money(x.v) : null);

test('ZELYTE: every pack from its own price; the single tin is $11 / 18', () => {
  assert.deepEqual(Array.from(R.usPacks.one, x => [m(x), x.how]), [
    ['$0.61', '1 tin, $11 / 18 pouches'],
    ['$0.61', '3 tins, $33 / 54 pouches'],
    ['$0.56', '5 tins, $50 / 90 pouches']
  ]);
  assert.equal(R.usPacks.one[0].v, 11 / 18);
  // The table shows the lowest, like every other brand's best pack.
  assert.equal(m(R.us.one), '$0.56');
  assert.equal(R.us.one.how, '5 tins, $50 / 90 pouches');
});

test('ZELYTE on subscription: 3 and 5 tins only, the lowest is $42 / 90; none while SUBSCRIPTIONS is off', () => {
  assert.deepEqual(Array.from(R.usPacks.sub, x => [m(x), x.how]), [
    ['$0.54', '3 tins, $29 / 54 pouches'],
    ['$0.47', '5 tins, $42 / 90 pouches']
  ]);
  assert.equal(m(R.us.sub), '$0.47');
  assert.equal(R.us.sub.v, 42 / 90);
  const off = run({ SUBSCRIPTIONS: false }).R;
  assert.equal(off.us.sub, null);
  assert.deepEqual([...off.usPacks.sub], []);
  assert.equal(m(off.us.one), '$0.56');
});

test('price per pouch, same basis for every brand', () => {
  assert.deepEqual([m(R.each.zalt.sub), m(R.each.zalt.one)], ['$0.51', '$0.60']);
  assert.deepEqual([m(R.each.wip.sub), m(R.each.wip.one)], ['$0.38', '$0.44']);
  assert.deepEqual([m(R.each.ultra.sub), m(R.each.ultra.one)], ['$0.53', null]);
});

test('each brand on its own: no pairs, no sums', () => {
  const C = ctx.window.ZELYTE_COMPETITORS;
  for (const id of C.order) assert.ok(!('pair' in C.brands[id]), id + ' has no pair');
  assert.deepEqual(Object.keys(R).sort(), ['each', 'us', 'usPacks']);
  assert.ok(!/R\.both|\.pair\b|Price for both/.test(main.slice(main.indexOf('/* 13e.'), main.indexOf('/* 13f.'))));
});

test('the notes say what was left out: shipping and first-order promos', () => {
  const notes = main.slice(main.indexOf('/* 13e.'), main.indexOf('/* 13f.'));
  assert.ok(notes.includes(`'We left out shipping for every brand'`));
  assert.ok(notes.includes(`', our free tin (box ' + FREE_BOX + ' of a 5-tin subscription)'`));
  assert.ok(notes.includes(`" every brand's first-order promos"`));
  assert.ok(!/first.box/i.test(notes));
  assert.ok(!/\$36|first 5-tin box/.test(notes));
});

test('the homepage comparison has the Subscribe / Buy once toggle, Subscribe first', () => {
  const page = read('index.html');
  assert.match(page, /<section class="stack__card is-mode-sub" id="compare"/);
  assert.match(page, /<button class="mode__btn is-on" type="button" data-mode="sub" aria-pressed="true">Subscribe<\/button>\s*<button class="mode__btn" type="button" data-mode="one" aria-pressed="false">Buy once<\/button>/);
  // Both prices sit in every price cell, so the toggle only shows one.
  for (const id of ['us', 'zalt', 'wip', 'ultra']) {
    assert.ok(page.includes('data-cmp="' + id + ':sub"') && page.includes('data-cmp="' + id + ':one"'), id);
  }
  // With SUBSCRIPTIONS off the script hides the toggle and shows one-time prices.
  const render = main.slice(main.indexOf('/* compareRows:end */'), main.indexOf('/* 13f.'));
  assert.match(render, /if \(!SUBS\) \{\s*card\.classList\.remove\('is-mode-sub'\);\s*card\.classList\.add\('is-mode-one'\);/);
});
