// What the pages say, checked against config.js: the ship date is written in
// one place, the shipping rule has no flat fee and no free shipping outside
// the 5-pack, the pre-order button replaced the waitlist button, and the
// prices in the markup are config.js's. The last test is the launch gate:
// every pack and mix has its own Shopify variant ID while sales are open.
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const root = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const pages = readdirSync(root).filter(f => f.endsWith('.html'));
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(read('config.js') + read('formula.js'), ctx);
const CFG = ctx.window.ZELYTE_CONFIG, F = ctx.window.ZELYTE_FORMULA;
// Comments explain history; only what a visitor or a crawler can read counts.
const visible = f => read(f).replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
const shipped = [...pages, 'main.js', 'config.js', 'competitors.js'];

test('the ship date is February 2027, written only in config.js', () => {
  assert.equal(CFG.SHIP_DATE, 'February 2027');
  const month = /\b(January|February|March|April|May|June|July|August|September|October|November|December) 20(27|28)\b/;
  for (const f of [...pages, 'main.js', 'competitors.js']) {
    assert.ok(!month.test(visible(f)), f + ' writes a ship date itself; use data-cfg="SHIP_DATE" or CFG.SHIP_DATE');
  }
  assert.equal(visible('config.js').match(new RegExp(month.source, 'g')).length, 1);
  // Every page that shows it has an element config.js fills.
  for (const f of ['index.html', 'shop.html', 'shipping.html', 'terms.html', 'waitlist-confirmed.html', 'success.html']) {
    assert.match(read(f), /data-cfg="SHIP_DATE"/, f);
  }
  // An element that shows the date holds no authored copy of it.
  for (const f of pages) {
    for (const el of read(f).matchAll(/data-cfg="SHIP_DATE"[^>]*>([^<]*)</g)) assert.equal(el[1], '', f);
  }
});

test('shipping: no flat fee anywhere, and free shipping only on 5-packs', () => {
  assert.equal(CFG.SHIPPING_LINE, 'Single tins and 3-packs: you pay the full carrier-calculated rate for your address, shown at checkout. 5-packs: free shipping, we cover the full cost.');
  assert.ok(!('SHIP_3' in CFG));
  const flat = /\$\s?(4\.99|5(\.00)?)\s+(flat\s+)?shipping|shipping (is|costs?|for) \$|ship for \$|flat[- ]rate/i;
  for (const f of shipped) {
    const text = visible(f);
    assert.ok(!flat.test(text), f + ' names a flat shipping fee');
    assert.ok(!/SHIP_3|shipCost/.test(text), f + ' still uses the flat 3-tin shipping fee');
    assert.ok(!/free (US )?shipping on every/i.test(text), f + ' claims free shipping beyond the 5-pack');
  }
  // On the product page the only free-shipping words in the markup sit on the 5-tin card.
  const shop = visible('shop.html');
  assert.equal(shop.match(/free shipping/gi).length, 1);
  assert.match(shop, /<span class="pack__k">5 tins<\/span>\s*<span class="pack__ship">Free shipping<\/span>/);
  assert.match(shop, /<span class="pack__k">1 tin<\/span>\s*<span class="pack__ship">\+ shipping<\/span>/);
  assert.match(shop, /<span class="pack__k">3 tins<\/span>\s*<span class="pack__ship">\+ shipping<\/span>/);
  // The shipping FAQ on both pages, and the policy, are config.js's line.
  for (const f of ['index.html', 'shop.html', 'shipping.html']) assert.match(read(f), /data-cfg="SHIPPING_LINE"/, f);
});

test('the primary button is PRE-ORDER; the waitlist button is gone', () => {
  assert.equal(CFG.CTA_LABEL, 'Pre-order');
  assert.equal(CFG.SALES_OPEN, true);
  for (const f of shipped) assert.ok(!/get early access|reserve my box|Reserve ·/i.test(visible(f)), f);
  // The email list stays as the secondary option, on the two pages that had a form.
  assert.equal(CFG.UPDATES_LABEL, 'Email me updates');
  for (const f of ['index.html', 'shop.html']) {
    assert.match(read(f), /<form[^>]*data-signup=/, f);
    assert.match(read(f), /data-cfg="UPDATES_LABEL"/, f);
  }
  assert.match(read('shop.html'), /data-source="updates"/);
});

test('the updates form saves an email, a flavor and a source, and no order', () => {
  const main = read('main.js');
  const wire = main.slice(main.indexOf('  function wireSignup(form) {'), main.indexOf("  $$('form[data-signup]').forEach(wireSignup);"));
  assert.match(wire, /var extra = null;/);
  assert.ok(!/extra\s*=\s*\{/.test(wire), 'no reserved-order columns are sent');
  assert.match(wire, /saveEmail\(email, flavor, source, extra\)/);
  // Still the same table, insert only, with the public anon key.
  assert.match(main, /SUPABASE_URL \+ '\/rest\/v1\/launch_signups'/);
  const code = read('main.js') + read('config.js');
  assert.ok(!/SERVICE_ROLE_KEY\s*[:=]/.test(code), 'no service-role key in browser code');
  assert.ok(!/shp(at|ss|ca|pa)_[A-Za-z0-9]{8,}/.test(code), 'no Shopify admin or private token in browser code');
});

test('prices in the markup are config.js prices; a pouch is never priced by hand', () => {
  assert.deepEqual([CFG.PRICE_1, CFG.PRICE_3, CFG.PRICE_5], ['$11', '$33', '$50']);
  assert.equal(F.perTin, 18);
  for (const f of pages) {
    for (const el of read(f).matchAll(/data-cfg="(PRICE_[A-Z0-9_]+)"[^>]*>([^<]*)</g)) {
      if (el[2]) assert.equal(el[2], CFG[el[1]], f + ' ' + el[1]);
    }
    assert.ok(!/\$0\.\d\d/.test(visible(f)), f + ' holds a hardcoded per-pouch price');
  }
  // The product page's structured data: a single tin to the 5-pack, pre-order.
  const ld = JSON.parse(read('shop.html').match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const usd = v => Number(String(v).replace(/[^0-9.]/g, '')).toFixed(2);
  assert.equal(ld.offers.lowPrice, usd(CFG.PRICE_1));
  assert.equal(ld.offers.highPrice, usd(CFG.PRICE_5));
  assert.equal(ld.offers.offerCount, 3);
  assert.equal(ld.offers.availability, 'https://schema.org/PreOrder');
});

test('the three packs are all on sale on the product page', () => {
  const shop = read('shop.html');
  for (const v of ['single', 'pro', 'elite']) assert.match(shop, new RegExp('name="o-pack"[^>]*value="' + v + '"'));
  assert.match(shop, /name="o-pack" id="o-pack-1" value="single" checked/);
});

test('subscriptions are on sale: 3 and 5 tins, $29 and $42, with the Plan step and the free tin on 5 tins only', () => {
  assert.equal(CFG.SUBSCRIPTIONS, true);
  assert.deepEqual([CFG.PRICE_3, CFG.PRICE_3_SUB, CFG.PRICE_5, CFG.PRICE_5_SUB], ['$33', '$29', '$50', '$42']);
  assert.ok(!('PRICE_1_SUB' in CFG), 'the single tin has no subscription price');
  assert.deepEqual(Object.keys(CFG.SHOP.SELLING_PLAN).sort(), ['elite', 'pro']);
  for (const pack of ['pro', 'elite']) {
    for (const every of CFG.FREQUENCIES_MONTHS) assert.match(String(CFG.SHOP.SELLING_PLAN[pack][every]), /^[1-9]\d*$/, pack + ' every ' + every);
  }
  // The free tin: one, in box 2, never the first box.
  assert.deepEqual([CFG.FREE_TINS, CFG.FREE_TIN_BOX], [1, 2]);
  const shop = read('shop.html');
  // The Plan step is authored hidden (the page opens on a single tin) and the script shows it for 3 and 5 tins.
  assert.match(shop, /<fieldset class="buy__step plan is-once" data-plan hidden>/);
  assert.match(shop, /name="o-plan" id="o-plan-sub" value="sub"/);
  assert.match(shop, /name="o-plan" id="o-plan-one" value="once" checked/);
  assert.match(read('main.js'), /if \(planEl\) planEl\.hidden = !canSubscribe\(st\.pack\);/);
  // No page says subscriptions are unavailable.
  for (const f of pages) assert.ok(!/subscriptions are not (offered|available)|every order is a one-time purchase/i.test(visible(f)), f);
});

test('PRE-ORDER subscriptions: every place that explains renewals says not before the first box ships', () => {
  assert.equal(CFG.PREORDER, true);
  const rule = /first renewal is (not )?charged[^.]*(after (that|your first) box ships|before your first box ships)/i;
  for (const f of ['index.html', 'shop.html', 'terms.html', 'shipping.html']) assert.match(visible(f), rule, f);
  for (const f of ['shop.html', 'terms.html', 'shipping.html', 'index.html']) assert.match(visible(f), /never before it ships|not charged before your first box ships/i, f);
  // The old rule (renewals counted from the day you subscribe) is only stated for after pre-orders close.
  const terms = visible('terms.html');
  assert.ok(!/each renewal falls on the same date/i.test(terms));
  assert.match(terms, /For a subscription started after pre-orders close, the first charge is on the day you subscribe/);
  // The free tin is in the second delivery, on 5-packs only.
  assert.match(terms, /A 5-pack subscription includes <strong>one free tin<\/strong>[^<]*in your second delivery \(the first renewal\), not your first/);
  assert.match(visible('shop.html'), /A 5-pack subscription includes one free tin, in the flavor you pick, in your second box \(your first renewal\), not your first/);
});

test('LAUNCH GATE: every pack has its Shopify variant IDs while sales are open', () => {
  const need = { single: ['1-0', '0-1'], pro: ['3-0', '2-1', '1-2', '0-3'], elite: ['5-0', '4-1', '3-2', '2-3', '1-4', '0-5'] };
  const missing = [], seen = new Map(), repeated = [];
  for (const [pack, mixes] of Object.entries(need)) {
    for (const mix of mixes) {
      const id = String(((CFG.SHOP.VARIANTS || {})[pack] || {})[mix] || '');
      if (!/^[1-9]\d*$/.test(id)) { missing.push(pack + ' ' + mix); continue; }
      // One Shopify variant per slot: the same ID in two slots sells the wrong mix.
      if (seen.has(id)) repeated.push(pack + ' ' + mix + ' = ' + seen.get(id));
      else seen.set(id, pack + ' ' + mix);
    }
  }
  if (CFG.SALES_OPEN === true) {
    assert.deepEqual(missing, [], 'config.js SHOP.VARIANTS is missing: ' + missing.join(', ') +
      '. Paste the variant IDs before this goes live.');
    assert.deepEqual(repeated, [], 'config.js SHOP.VARIANTS repeats a variant ID: ' + repeated.join(', '));
  }
});
