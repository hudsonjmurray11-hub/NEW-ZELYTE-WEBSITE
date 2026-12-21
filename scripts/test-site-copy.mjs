// What the pages say, checked against config.js: the ship date is written in
// one place, the shipping rule has no flat fee and no free shipping outside
// the 5-pack, SALES_OPEN alone picks the waitlist or pre-orders, and the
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

test('ONE SWITCH: SALES_OPEN picks the waitlist or pre-orders, the button label follows it', () => {
  assert.equal(CFG.CTA_LABEL_OPEN, 'Pre-order');
  assert.equal(CFG.CTA_LABEL_CLOSED, 'Get early access');
  assert.equal(typeof CFG.SALES_OPEN, 'boolean');
  assert.equal(CFG.CTA_LABEL, CFG.SALES_OPEN ? 'Pre-order' : 'Get early access');
  // The same file with the switch the other way gives the other label.
  const src = read('config.js'), now = 'SALES_OPEN: ' + CFG.SALES_OPEN + ',';
  assert.equal(src.split(now).length, 2, 'config.js sets SALES_OPEN once');
  const other = { window: {} };
  vm.createContext(other);
  vm.runInContext(src.replace(now, 'SALES_OPEN: ' + !CFG.SALES_OPEN + ','), other);
  assert.equal(other.window.ZELYTE_CONFIG.CTA_LABEL, CFG.SALES_OPEN ? 'Get early access' : 'Pre-order');
  // No page writes either label, or the old reserve button, by hand: main.js 1c fills [data-cta].
  for (const f of [...pages, 'main.js', 'competitors.js']) assert.ok(!/get early access|reserve my box|Reserve ·/i.test(visible(f)), f);
});

test('nothing says pre-orders are open unless SALES_OPEN shows it, and each such page has waitlist wording', () => {
  const claim = /pre-orders are open(?! yet)|place your pre-order|pre-order now/i;
  // "While pre-orders are open, ..." in the policies is a condition, not a claim.
  const conditional = /While pre-orders are open/g;
  const openOnly = /<(\w+)\b[^>]*\bdata-sales="open"[^>]*>[\s\S]*?<\/\1>/g;
  const withClaims = [];
  for (const f of pages) {
    const html = visible(f).replace(conditional, '');
    if (claim.test(html)) withClaims.push(f);
    const left = html.replace(openOnly, '');
    assert.ok(!claim.test(left), f + ' says pre-orders are open outside a data-sales="open" element: ' + (left.match(claim) || [])[0]);
    // An open-only element is authored visible, a closed-only one hidden (main.js 1c swaps them).
    for (const tag of html.match(/<\w+\b[^>]*\bdata-sales="(?:open|closed)"[^>]*>/g) || []) {
      assert.equal(/\shidden(?=[\s>])/.test(tag), /data-sales="closed"/.test(tag), f + ': ' + tag);
    }
  }
  assert.deepEqual(withClaims.sort(), ['index.html', 'shop.html', 'waitlist-confirmed.html']);
  for (const f of withClaims) assert.match(read(f), /data-sales="closed"/, f + ' has no waitlist wording');
  // The homepage's closing block: the lede and the button are open-only, with a waitlist lede beside them.
  const home = read('index.html');
  assert.match(home, /<p class="lede" data-sales="closed" hidden>It's a limited run\. People on the list order first\.<\/p>/);
  assert.match(home, /<a class="btn signup__buy" data-cta data-sales="open"><\/a>/);
  // Both "When am I charged?" answers have the same waitlist answer.
  for (const f of ['index.html', 'shop.html']) {
    assert.match(read(f), /<p data-sales="closed" hidden>Nothing yet: pre-orders are not open\. When they open, you are charged in full at checkout\.<\/p>/, f);
  }
  // main.js: the popup's "Pre-orders are open." is chosen by the switch, and checkout re-checks it.
  assert.match(read('main.js'), /open \? 'Pre-orders are open\.' : 'First batch ships '/);
  assert.match(read('main.js'), /if \(CFG\.SALES_OPEN !== true\) return;\s*\/\/ sales closed: never create a cart/);
});

test('the email form is on the homepage and the product page, and its button follows the switch', () => {
  assert.equal(CFG.UPDATES_LABEL, 'Email me updates');
  for (const f of ['index.html', 'shop.html']) {
    assert.match(read(f), /<form[^>]*data-signup=[^>]*>(?:(?!<\/form>)[\s\S])*<button[^>]*type="submit"[^>]*data-form-btn/, f);
    assert.ok(!/data-cfg="UPDATES_LABEL"/.test(read(f)), f);
  }
  assert.match(read('shop.html'), /data-source="updates"/);
  // main.js 1c: CTA_LABEL while closed (a solid button), UPDATES_LABEL while open (a ghost button).
  const js = read('main.js');
  assert.match(js, /CFG\.SALES_OPEN === true \? \(CFG\.UPDATES_LABEL \|\| CFG\.CTA_LABEL \|\| ''\) : \(CFG\.CTA_LABEL \|\| CFG\.UPDATES_LABEL \|\| ''\)/);
  assert.match(js, /n\.classList\.toggle\('btn--ghost', CFG\.SALES_OPEN === true\)/);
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
