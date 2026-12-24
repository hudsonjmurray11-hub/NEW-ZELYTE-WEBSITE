// The homepage comparison (index.html #compare, main.js 13e) on the real
// data files: formula.js and competitors.js. It compares what is in one
// pouch of each brand. It compares NO PRICE, for any brand (December 23,
// 2026): the per-pouch price row, its Subscribe / Buy once toggle and the
// pricing notes are gone, and these tests keep them gone.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const visible = f => read(f).replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
const main = read('main.js');
const section = main.slice(main.indexOf('/* 13e.'), main.indexOf('/* 13f.'));
assert.ok(section.length > 200, 'section 13e in main.js');
const ctx = { window: {} };
vm.createContext(ctx);
for (const f of ['formula.js', 'competitors.js']) vm.runInContext(read(f), ctx);
const C = ctx.window.ZELYTE_COMPETITORS, F = ctx.window.ZELYTE_FORMULA;
const page = read('index.html');
const card = page.slice(page.indexOf('<section class="stack__card" id="compare"'), page.indexOf('</section>', page.indexOf('id="compare"')));

test('the card is on the homepage with four rows: both, electrolytes, caffeine, pouches per tin', () => {
  assert.ok(card.length > 500, '#compare is on index.html');
  assert.deepEqual([...card.matchAll(/<span class="cmp__k">([^<]+)<\/span>/g)].map(m => m[1]),
    ['Both in one pouch', 'Electrolytes', 'Dosed to stack', 'Pouches per tin']);
  // Every competitor cell is filled from competitors.js, never typed in.
  for (const id of C.order) {
    for (const f of ['both', 'electrolytes', 'caffeine', 'perCan']) assert.ok(card.includes('data-cmp="' + id + ':' + f + '"'), id + ':' + f);
  }
  assert.ok(card.includes('data-cmp="us:both"'));
});

test('no price is compared, for any brand, ours included', () => {
  assert.ok(!/\$\s?\d/.test(visible('index.html').slice(visible('index.html').indexOf('id="compare"'), visible('index.html').indexOf('id="why"'))), 'a price in #compare');
  assert.ok(!/Price per pouch|a pouch\./i.test(card));
  assert.ok(!/:sub"|:one"|mode__btn|is-mode-|cmp__main|cmp__p\b/.test(card), 'price cells or the toggle are back');
  assert.ok(!/compareRows|SHOP_PRICES|money\(|perPouch\(|PRICE_/.test(section), 'main.js 13e works a price out');
  // competitors.js holds facts about the pouch, not what it costs.
  for (const id of C.order) {
    assert.deepEqual(Object.keys(C.brands[id]).sort(), ['both', 'caffeine', 'electrolyteTypes', 'name', 'perCan', 'url'], id);
  }
  assert.ok(!/\$\d|price:|subscribe:|packs:/.test(visible('competitors.js')));
  // The Subscribe / Buy once pill went with the prices.
  assert.ok(!/mode__btn|class="mode"|^\.mode\{/m.test(main + read('styles.css') + page));
});

test('the facts shown: ZELYTE is the only one with both, at 18 a tin', () => {
  assert.deepEqual([...C.order], ['zalt', 'wip', 'ultra']);
  assert.deepEqual([...C.order].map(id => C.brands[id].both), [false, false, false]);
  assert.deepEqual([...C.order].map(id => C.brands[id].perCan), [15, 15, 15]);
  assert.deepEqual([...C.order].map(id => C.brands[id].electrolyteTypes), [2, 0, 0]);
  assert.deepEqual([...C.order].map(id => C.brands[id].caffeine), ['None', '100 or 200 mg', '180 mg']);
  assert.equal(F.perTin, 18);
  assert.equal(F.perPouch.caffeine.mg, 40);
  // ZELYTE's own cells are formula.js tokens.
  for (const t of ['electrolytes.types', 'caffeine.mg', 'dose.range', 'perTin']) assert.ok(card.includes('data-formula="' + t + '"'), t);
});

test('each brand on its own: no pairs, no sums', () => {
  for (const id of C.order) assert.ok(!('pair' in C.brands[id]), id + ' has no pair');
  assert.ok(!/R\.both|\.pair\b|Price for both/.test(section));
});

test('sources: the date checked, a link a brand, and whose names these are', () => {
  assert.match(C.checked, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(card.includes('data-cmp="checked"'));
  assert.match(card, /<summary>Sources<\/summary>/);
  for (const id of C.order) assert.match(C.brands[id].url, /^https:\/\//, id);
  assert.ok(section.includes("' are trademarks of their owners, who are not affiliated with ZELYTE.'"));
});
