// The subscription offer helpers in main.js (section 13c) on the real
// config.js and formula.js: usage hints, best-fit frequency, savings, the
// first box and the renewal text.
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
    globalThis.api = { usageHint, bestFit, subSave, firstBoxTins, renewText, freqLabel, freqShort, shipsFree, FREQS };`, ctx);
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

test('savings, first box and shipping come from config.js', () => {
  const o = load();
  assert.equal(o.subSave('elite'), 8);
  assert.equal(o.subSave('pro'), 4);
  assert.equal(o.firstBoxTins('elite'), 6);
  assert.equal(o.firstBoxTins('pro'), 4);
  assert.equal(load({ FIRST_BOX_BONUS_TINS: 0 }).firstBoxTins('elite'), 5);
  assert.deepEqual([o.shipsFree('pro', 'one'), o.shipsFree('pro', 'sub'), o.shipsFree('elite', 'one')], [false, true, true]);
  assert.deepEqual([...o.FREQS], [1, 2, 3]);
  assert.deepEqual([o.freqLabel(1), o.freqLabel(2), o.freqShort(1), o.freqShort(3)], ['every month', 'every 2 months', 'month', '3 months']);
});

test('renewal text: bonus tin, frequency, founding lock; no first-box price or free-tin delivery', () => {
  const o = load();
  const t = o.renewText('elite', 2);
  assert.match(t, /^Your first box is 6 tins \(5 \+ 1 free\) for \$42\. Then it renews every 2 months at \$42 for 5 tins, shipped free/);
  assert.match(t, /Founding price: \$42, locked while you stay subscribed\./);
  assert.match(t, /Skip, swap or cancel any time from your account/);
  assert.ok(!/\$36|3rd/.test(t));
  const plain = load({ FIRST_BOX_BONUS_TINS: 0, FOUNDING_PRICE_LOCK: false }).renewText('pro', 1);
  assert.match(plain, /^Renews every month at \$29 for 3 tins/);
  assert.ok(!/Founding/.test(plain));
});
