// The subscription offer helpers in main.js (section 13c) on the real
// config.js and formula.js: usage hints, best-fit frequency, savings against
// $11 a tin, shipping, the box-2 free tin and the renewal text.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const main = read('main.js');
const a = main.indexOf('  var POUCHES =');
const b = main.indexOf('  /* PACK CARDS');
assert.ok(a > 0 && b > a, 'offer helpers in main.js');

function load(overrides = {}) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(read('config.js') + read('formula.js'), ctx);
  Object.assign(ctx.window.ZELYTE_CONFIG, overrides);
  vm.runInContext(`
    var CFG = window.ZELYTE_CONFIG, F = window.ZELYTE_FORMULA;
    function dollars(v) { var n = parseFloat(String(v || '').replace(/[^0-9.]/g, '')); return isNaN(n) ? null : n; }
    var SHOP_PRICES = {
      pro:   { tins: 3, one: dollars(CFG.PRICE_3), sub: dollars(CFG.PRICE_3_SUB) },
      elite: { tins: 5, one: dollars(CFG.PRICE_5), sub: dollars(CFG.PRICE_5_SUB) }
    };
  ` + main.slice(a, b) + `
    globalThis.api = { usageHint, bestFit, saveVsTin, perTin, perPouch, tinBase, orderTotal, shipCost, freeTins, money,
      renewText, freqLabel, freqShort, shipsFree, FREQS };`, ctx);
  return ctx.api;
}

test('usage hints follow pouches / (30 x months)', () => {
  const o = load();
  // 5 tins = 90 pouches: 3.0, 1.5, 1.0 a day. 3 tins = 54: 1.8, 0.9, 0.6.
  assert.deepEqual([1, 2, 3].map(m => o.usageHint(5, m)), ['~3 a day', '~1–2 a day', '~1 a day']);
  assert.deepEqual([1, 2, 3].map(m => o.usageHint(3, m)), ['~2 a day', '~1 a day', '~4 a week']);
});

test('best fit is the frequency closest to 1.5 a day', () => {
  const o = load();
  assert.equal(o.bestFit(5), 2);
  assert.equal(o.bestFit(3), 1);
  assert.equal(load({ FREQUENCIES_MONTHS: [2, 3] }).bestFit(3), 2);
});

test('savings against $11 a tin, from config.js', () => {
  const o = load();
  assert.equal(o.tinBase(), 11);
  assert.deepEqual([o.saveVsTin('pro', 'one'), o.saveVsTin('pro', 'sub'), o.saveVsTin('elite', 'one'), o.saveVsTin('elite', 'sub')], [0, 4, 5, 13]);
  assert.deepEqual(['pro', 'elite'].flatMap(p => ['one', 'sub'].map(m => o.money(o.perTin(p, m)))), ['$11', '$9.67', '$10', '$8.40']);
});

test('price per pouch: pack price / (tins x 18), shipping aside', () => {
  const o = load();
  // The product page authors these four; main.js 13d rewrites them from here.
  assert.deepEqual(['pro', 'elite'].flatMap(p => ['one', 'sub'].map(m => o.money(o.perPouch(p, m)))), ['$0.61', '$0.54', '$0.56', '$0.47']);
  assert.equal(o.money(load({ PRICE_5_SUB: '$45' }).perPouch('elite', 'sub')), '$0.50');
});

test('shipping: free on 5 tins, $4.99 on every 3-tin order, subscriptions included', () => {
  const o = load();
  assert.deepEqual([o.shipsFree('pro'), o.shipsFree('elite')], [false, true]);
  assert.deepEqual([o.shipCost('pro'), o.shipCost('elite')], [4.99, 0]);
  assert.deepEqual(['pro', 'elite'].flatMap(p => ['one', 'sub'].map(m => o.money(o.orderTotal(p, m)))), ['$37.99', '$33.99', '$50', '$42']);
  assert.equal(load({ SHIP_3: '$5.50' }).shipCost('pro'), 5.5);
});

test('free tin: 5-tin subscriptions only', () => {
  const o = load();
  assert.deepEqual([o.freeTins('pro', 'sub'), o.freeTins('pro', 'one'), o.freeTins('elite', 'one'), o.freeTins('elite', 'sub')], [0, 0, 0, 1]);
  assert.equal(load({ FREE_TINS: 0 }).freeTins('elite', 'sub'), 0);
  assert.deepEqual([...o.FREQS], [1, 2, 3]);
  assert.deepEqual([o.freqLabel(1), o.freqLabel(2), o.freqShort(1), o.freqShort(3)], ['every month', 'every 2 months', 'month', '3 months']);
});

test('renewal text: frequency, shipping, box-2 free tin, founding lock', () => {
  const o = load();
  const t = o.renewText('elite', 2);
  assert.match(t, /^Renews every 2 months at \$42 for 5 tins, shipped free, plus any tax, until you cancel\. Box 2 includes 1 free tin in the flavor you picked\./);
  assert.match(t, /Founding price: \$42, locked while you stay subscribed\./);
  assert.match(t, /Skip, swap or cancel any time from your account/);
  const three = o.renewText('pro', 1);
  assert.match(three, /^Renews every month at \$29 for 3 tins, plus \$4\.99 shipping and any tax, until you cancel\. Founding price: \$29/);
  assert.ok(!/free tin|Box 2/.test(three));
  for (const x of [t, three]) assert.ok(!/first.box/i.test(x));
  const plain = load({ FREE_TINS: 0, FOUNDING_PRICE_LOCK: false }).renewText('elite', 3);
  assert.match(plain, /^Renews every 3 months at \$42 for 5 tins, shipped free/);
  assert.ok(!/Founding|free tin/.test(plain));
});
