// The offer helpers in main.js (section 13c) on the real config.js and
// formula.js: the three packs, the price of a pouch worked out from each
// pack's price, savings against the single tin, the shipping rule (no flat
// fee; free on 5 tins only), the subscription rules (3 and 5 tins only, a
// free tin on 5-tin subscriptions), and the pre-order rule: a subscription's
// first renewal comes one interval after its first box ships.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const main = read('main.js');
const a = main.indexOf('  var SUBS = CFG.SUBSCRIPTIONS === true;');
const b = main.indexOf('  /* PACK CARDS');
assert.ok(a > 0 && b > a, 'offer helpers in main.js');

function load(overrides = {}, formula = {}) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(read('config.js') + read('formula.js'), ctx);
  Object.assign(ctx.window.ZELYTE_CONFIG, overrides);
  Object.assign(ctx.window.ZELYTE_FORMULA, formula);
  vm.runInContext(`
    var CFG = window.ZELYTE_CONFIG, F = window.ZELYTE_FORMULA;
    function dollars(v) { var n = parseFloat(String(v || '').replace(/[^0-9.]/g, '')); return isNaN(n) ? null : n; }
  ` + main.slice(a, b) + `
    globalThis.api = { usageHint, bestFit, saveVsTin, perTin, perPouch, tinBase, orderTotal, packPrice, freeTins, money,
      renewText, renewShort, firstRenewal, planFor, PREORDER, shipText, shipHint, shipsText, tinsLabel, canSubscribe, freqLabel, freqShort, shipsFree, FREQS, SHOP_PRICES, SUBS, SHIP_DATE };`, ctx);
  return ctx.api;
}
const PACKS = ['single', 'pro', 'elite'];

test('three packs from config.js: a single tin at $11, 3 tins, 5 tins', () => {
  const o = load();
  assert.deepEqual(PACKS.map(p => [o.SHOP_PRICES[p].tins, o.SHOP_PRICES[p].one]), [[1, 11], [3, 33], [5, 50]]);
  assert.deepEqual(PACKS.map(p => o.money(o.orderTotal(p, 'one'))), ['$11', '$33', '$50']);
  assert.deepEqual([o.tinsLabel(1), o.tinsLabel(3)], ['1 tin', '3 tins']);
});

test('the price of a pouch is the pack price over its pouches: $11 / 18 for a single tin', () => {
  const o = load();
  assert.equal(o.perPouch('single', 'one'), Math.round(11 / 18 * 100) / 100);
  assert.deepEqual(PACKS.map(p => o.money(o.perPouch(p, 'one'))), ['$0.61', '$0.61', '$0.56']);
  // Nothing is stored: change the price or the pouches in a tin and it follows.
  assert.equal(load({ PRICE_1: '$12' }).money(load({ PRICE_1: '$12' }).perPouch('single', 'one')), '$0.67');
  assert.equal(load({}, { perTin: 20 }).money(load({}, { perTin: 20 }).perPouch('single', 'one')), '$0.55');
  // No per-pouch price is written down in main.js, config.js or the pages.
  for (const f of ['main.js', 'config.js', 'index.html', 'shop.html']) {
    assert.ok(!/\$0\.\d\d/.test(read(f).replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '')), f + ' holds a hardcoded per-pouch price');
  }
});

test('savings are measured against the single tin', () => {
  const o = load();
  assert.equal(o.tinBase(), 11);
  assert.deepEqual(PACKS.map(p => o.saveVsTin(p, 'one')), [0, 0, 5]);
  assert.deepEqual(PACKS.map(p => o.money(o.perTin(p, 'one'))), ['$11', '$11', '$10']);
});

test('shipping: no flat fee; carrier rate at checkout on 1 and 3 tins, free on 5 only', () => {
  const o = load();
  assert.deepEqual(PACKS.map(o.shipsFree), [false, false, true]);
  assert.equal(o.shipText('single'), "Shipping is the carrier's rate for your address, shown at checkout before you pay.");
  assert.equal(o.shipText('single'), o.shipText('pro'));
  assert.equal(o.shipText('elite'), 'Free shipping: we cover the full cost.');
  // Under the pack cards: what "+ shipping" means, and the pack that has none.
  assert.equal(o.shipHint('single'), o.shipText('single') + ' 5 tins ship free.');
  assert.equal(o.shipHint('single'), o.shipHint('pro'));
  assert.equal(o.shipHint('elite'), 'Free shipping on 5 tins: we cover the full cost.');
  // No amount, anywhere: only Shopify checkout knows the carrier's rate.
  for (const p of PACKS) assert.ok(!/\$\d/.test(o.shipText(p) + o.shipHint(p)), p);
  // The total the site shows never includes a shipping amount.
  assert.deepEqual(PACKS.map(p => o.orderTotal(p, 'one')), [11, 33, 50]);
  const offer = main.slice(a, b);
  assert.ok(!/shipCost|SHIP_3|4\.99/.test(offer + read('config.js')), 'no flat shipping fee anywhere');
});

test('the ship date comes from config.js SHIP_DATE and nowhere else', () => {
  const o = load();
  assert.equal(o.SHIP_DATE, 'February 2027');
  assert.equal(o.shipsText(), 'Estimated ship date: February 2027. Your card is charged today.');
  assert.equal(load({ SHIP_DATE: 'March 2027' }).shipsText(), 'Estimated ship date: March 2027. Your card is charged today.');
});

test('the shipped state: subscriptions on, pre-order on', () => {
  const o = load();
  assert.equal(o.SUBS, true);
  assert.equal(o.PREORDER, true);
  assert.deepEqual(PACKS.map(o.canSubscribe), [false, true, true]);
  assert.deepEqual(PACKS.map(p => [o.SHOP_PRICES[p].one, o.SHOP_PRICES[p].sub]), [[11, null], [33, 29], [50, 42]]);
});

test('the plan a pack opens on: ONE TIME, always; Subscribe only when it is picked, and never on a single tin', () => {
  const o = load();
  assert.deepEqual(PACKS.map(p => o.planFor(p, null)), ['one', 'one', 'one']);
  assert.deepEqual(PACKS.map(p => o.planFor(p, undefined)), ['one', 'one', 'one']);
  assert.deepEqual(PACKS.map(p => o.planFor(p, 'one')), ['one', 'one', 'one']);
  assert.deepEqual(PACKS.map(p => o.planFor(p, 'sub')), ['one', 'sub', 'sub']);
  assert.deepEqual(PACKS.map(p => load({ SUBSCRIPTIONS: false }).planFor(p, 'sub')), ['one', 'one', 'one']);
});

test('SUBSCRIPTIONS off: one time only, no free tin', () => {
  const o = load({ SUBSCRIPTIONS: false });
  assert.equal(o.SUBS, false);
  assert.deepEqual(PACKS.map(o.canSubscribe), [false, false, false]);
  assert.deepEqual(PACKS.map(p => o.SHOP_PRICES[p].sub), [null, null, null]);
  // Asking for the subscription price still gives the one-time price.
  assert.deepEqual(PACKS.map(p => o.packPrice(p, 'sub')), [11, 33, 50]);
  assert.deepEqual(PACKS.map(p => o.freeTins(p, 'sub')), [0, 0, 0]);
});

test('subscriptions: 3 and 5 tins renew at their _SUB price; the single tin never does; a free tin on 5 tins only', () => {
  const o = load();
  assert.deepEqual(PACKS.map(o.canSubscribe), [false, true, true]);
  assert.deepEqual(PACKS.map(p => o.packPrice(p, 'sub')), [11, 29, 42]);
  assert.deepEqual([o.saveVsTin('pro', 'sub'), o.saveVsTin('elite', 'sub')], [4, 13]);
  assert.deepEqual(['pro', 'elite'].map(p => o.money(o.perPouch(p, 'sub'))), ['$0.54', '$0.47']);
  assert.deepEqual([o.freeTins('pro', 'sub'), o.freeTins('elite', 'one'), o.freeTins('elite', 'sub')], [0, 0, 1]);
  assert.equal(load({ SUBSCRIPTIONS: true, FREE_TINS: 0 }).freeTins('elite', 'sub'), 0);
  assert.deepEqual([...o.FREQS], [1, 2, 3]);
  assert.deepEqual([o.freqLabel(1), o.freqLabel(2), o.freqShort(1), o.freqShort(3)], ['every month', 'every 2 months', 'month', '3 months']);
});

test('usage hints and best fit follow pouches / (30 x months)', () => {
  const o = load({ SUBSCRIPTIONS: true });
  // 5 tins = 90 pouches: 3.0, 1.5, 1.0 a day. 3 tins = 54: 1.8, 0.9, 0.6.
  assert.deepEqual([1, 2, 3].map(m => o.usageHint(5, m)), ['~3 a day', '~1–2 a day', '~1 a day']);
  assert.deepEqual([1, 2, 3].map(m => o.usageHint(3, m)), ['~2 a day', '~1 a day', '~4 a week']);
  assert.equal(o.bestFit(5), 2);
  assert.equal(o.bestFit(3), 1);
});

test('PRE-ORDER renewal text: paid today, first renewal one interval after the first box ships, never before', () => {
  const o = load();
  assert.deepEqual([1, 2, 3].map(o.firstRenewal), ['1 month after your first box ships', '2 months after your first box ships', '3 months after your first box ships']);
  const t = o.renewText('elite', 2);
  assert.match(t, /^You pay for your first box today\. Your first renewal is charged 2 months after your first box ships, never before, then every 2 months at \$42 for 5 tins, shipped free, plus any tax, until you cancel\. Box 2 includes 1 free tin in the flavor you picked\./);
  assert.match(t, /Skip, swap or cancel any time from your account, before your next renewal date\.$/);
  const three = o.renewText('pro', 1);
  assert.match(three, /^You pay for your first box today\. Your first renewal is charged 1 month after your first box ships, never before, then every month at \$29 for 3 tins, plus the carrier-calculated shipping shown at checkout and any tax, until you cancel\./);
  assert.ok(!/free tin|Box 2|4\.99/.test(three));
  // The ship date is on the line beside it (shipsText), from config.js.
  assert.match(o.shipsText(), /^Estimated ship date: February 2027\./);
  // The one-line version, next to the button.
  assert.equal(o.renewShort('elite', 2), 'First renewal 2 months after your first box ships, then $42 every 2 months until you cancel.');
  assert.equal(o.renewShort('pro', 1), 'First renewal 1 month after your first box ships, then $29 + shipping every month until you cancel.');
});

test('renewal text once the first batch has shipped (PREORDER off): frequency, shipping with no flat fee, box-2 free tin, founding lock', () => {
  const o = load({ PREORDER: false });
  assert.equal(o.renewShort('elite', 2), 'Renews at $42 every 2 months until you cancel.');
  assert.equal(o.renewShort('pro', 3), 'Renews at $29 + shipping every 3 months until you cancel.');
  const t = o.renewText('elite', 2);
  assert.match(t, /^Renews every 2 months at \$42 for 5 tins, shipped free, plus any tax, until you cancel\. Box 2 includes 1 free tin in the flavor you picked\./);
  assert.match(t, /Founding price: \$42, locked while you stay subscribed\./);
  const three = o.renewText('pro', 1);
  assert.match(three, /^Renews every month at \$29 for 3 tins, plus the carrier-calculated shipping shown at checkout and any tax, until you cancel\. Founding price: \$29/);
  assert.ok(!/free tin|Box 2|4\.99/.test(three));
});
