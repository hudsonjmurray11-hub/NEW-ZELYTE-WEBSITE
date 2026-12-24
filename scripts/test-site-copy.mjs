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
  assert.equal(CFG.SHIPPING_LINE, "5-packs ship free. On a single tin or a 3-pack, the carrier's rate for your address is shown at checkout, before you pay.");
  // The site names no shipping amount at all: only Shopify checkout knows the carrier's rate.
  assert.ok(!/\$\d/.test(CFG.SHIPPING_LINE));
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
  assert.match(home, /<p class="lede" data-sales="open">It's a limited run\. Pre-orders are open now\.<\/p>/);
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

test('THE WAITLIST FORMS carry no promise and no small print: the field and its button', () => {
  // Removed by the owner on December 23, 2026, everywhere it showed.
  assert.ok(!('WAITLIST_LINE' in CFG) && !('WAITLIST_MICRO' in CFG));
  assert.equal(CFG.UPDATES_MICRO, 'One email when it ships. No spam.');
  const gone = /order first|hear first|orders before anyone|we will tell you when they are|One email when pre-orders open\. No spam|WAITLIST_(LINE|MICRO)/i;
  for (const f of shipped) assert.ok(!gone.test(visible(f)), f + ': ' + (visible(f).match(gone) || [])[0]);
  // The status line stays under every form, empty, for an error or the thank-you.
  assert.equal(read('index.html').match(/data-micro/g).length, 2);
  assert.equal(read('shop.html').match(/data-micro/g).length, 1);
  const js = read('main.js');
  assert.match(js, /function formMicro\(\) \{ return CFG\.SALES_OPEN === true \? String\(CFG\.UPDATES_MICRO \|\| ''\) : ''; \}/);
  assert.match(js, /"You're on the list\. We'll email you when " \+ \(CFG\.SALES_OPEN === true \? 'the first batch ships\.' : 'pre-orders open\.'\)/);
});

test('NO NICOTINE is on the first screen: in the hero, and first in the buy box, ahead of the flavor', () => {
  const home = read('index.html');
  const hero = home.slice(home.indexOf('id="hero"'), home.indexOf('id="packs"'));
  assert.match(hero, /<ul class="hero__facts"[^>]*>\s*<li><b>0<\/b> nicotine<\/li>\s*<li><b data-formula="electrolytes\.mg" data-fmt="compact">(\d+)mg<\/b> electrolytes<\/li>/);
  // The electrolytes figure is the four of them in formula.js, added up.
  const sum = F.order.filter(k => k !== 'caffeine').reduce((n, k) => n + F.perPouch[k].mg, 0);
  assert.equal(Number(hero.match(/data-formula="electrolytes\.mg"[^>]*>(\d+)mg/)[1]), sum);
  const shop = read('shop.html');
  const facts = shop.indexOf('<ul class="buy__facts">');
  assert.ok(facts > 0 && facts < shop.indexOf('buy__step--flavor'));
  assert.match(shop.slice(facts, facts + 120), /<ul class="buy__facts">\s*<li><b>0<\/b> nicotine<\/li>/);
  // On a phone the facts are not pushed below the fold again.
  const css = read('styles.css');
  assert.ok(!/\.buy__facts\{[^}]*order:5/.test(css), 'the buy box facts are ordered last on a phone');
});

test('WAITLIST: the email box is where the button is', () => {
  const home = read('index.html');
  const hero = home.slice(home.indexOf('id="hero"'), home.indexOf('id="packs"'));
  // The hero carries the form itself while closed, the button while open.
  assert.match(hero, /<a class="btn hero__btn" data-cta data-sales="open"><\/a>/);
  assert.match(hero, /<div class="hero__join" data-sales="closed" hidden>\s*<form class="capture__form hero__form" data-signup="hero-status" data-source="hero"/);
  assert.match(hero, /<input class="capture__input" id="hero-email" name="email" type="email"/);
  // Every other primary button opens the dialog with the field focused.
  const js = read('main.js');
  assert.match(js, /if \(CFG\.SALES_OPEN !== true\) \{\s*document\.addEventListener\('click', function \(e\) \{[\s\S]{0,260}closest\('a\[data-cta\]'\);\s*if \(!a \|\| !openWaitlist\) return;\s*e\.preventDefault\(\);\s*openWaitlist\(a\);/);
  assert.match(js, /if \(byHand && field && !form\.hidden\) field\.focus\(\); else panel\.focus\(\);/);
  assert.match(js, /if \(openWaitlist\) \{ openWaitlist\(barBtn\); return; \}/);
  // On the product page the form moves up to stand right after the facts.
  assert.match(js, /if \(!salesOpen\) \{\s*var updEl = \$\('\.upd', order\), factsEl = \$\('\.buy__facts', order\);\s*if \(updEl && factsEl\) factsEl\.parentNode\.insertBefore\(updEl, factsEl\.nextSibling\);/);
  // No ask on top of an ask: an uninvited popup stays shut while a form is on screen.
  assert.match(js, /if \(formShowing\(\)\) return;/);
  // A field is 16px, or an iPhone zooms the page when it is tapped.
  const css = read('styles.css');
  assert.match(css, /\.hero__form \.capture__input\{[^}]*font-size:16px/);
  assert.match(css, /\.wlp \.capture__input,\.signup \.capture__input\{font-size:16px/);
});

test('THE CHECKOUT SHEET asks nothing, keeps its button on screen, and says nothing about launch codes', () => {
  const js = read('main.js');
  const sheet = js.slice(js.indexOf('/* 13c.'), js.indexOf('/* 13d.'));
  assert.ok(!/launch code/i.test(visible('main.js')), 'the launch-code line is back');
  assert.ok(!/function stepper|step__btn|modeBtns|mode__btn/.test(sheet), 'the sheet asks for the mix or the plan again');
  assert.match(sheet, /ui\.status = el\('p', 'capture__micro', 'Secure checkout by Shopify\.'\);/);
  assert.match(sheet, /var foot = el\('div', 'sheet__foot'\);/);
  const css = read('styles.css');
  assert.match(css, /\.wlp__panel\.sheet\{display:flex;flex-direction:column;padding:0;overflow:hidden\}/);
  assert.match(css, /\.sheet__body\{flex:1 1 auto;min-height:0;overflow-y:auto/);
  assert.match(css, /\.sheet__foot\{\s*flex:none;/);
  assert.match(css, /max-height:calc\(100dvh - 16px\)/);
  assert.match(css, /max-height:calc\(100dvh - \(var\(--gutter\) \* 2\)\)/);
});

test('ONE TIME is what the product page opens on, and the first plan offered', () => {
  const shop = read('shop.html');
  assert.match(shop, /<section class="stack__card prod is-mode-one"/);
  const seg = shop.slice(shop.indexOf('data-plan hidden'), shop.indexOf('data-plan-body'));
  assert.ok(seg.indexOf('id="o-plan-one"') > 0 && seg.indexOf('id="o-plan-one"') < seg.indexOf('id="o-plan-sub"'), 'One time comes first');
  assert.ok(!/id="o-plan-sub"[^>]*checked/.test(shop));
  assert.match(read('main.js'), /function planFor\(pack, want\) \{ return want === 'sub' && canSubscribe\(pack\) \? 'sub' : 'one'; \}/);
});

test('TESTED ATHLETES: one page with the drug-test answer and the label\'s full ingredient list', () => {
  const sci = read('science.html');
  // The ingredient list is the printed label's, from formula.js, names only.
  assert.deepEqual([...F.otherIngredients], ['Microcrystalline Cellulose', 'Water', 'Vegetable Glycerin', 'Salt', 'Potassium Citrate',
    'Magnesium Oxide', 'Sodium Carbonate', 'Xylitol', 'Natural and Artificial Flavors', 'Sucralose']);
  assert.ok(F.otherIngredients.every(n => !/\d/.test(n)), 'no weight in the ingredient list');
  assert.equal(F.madeIn, 'Sweden');
  const authored = sci.match(/<p class="ingr__list" data-formula="otherIngredients">([^<]*)<\/p>/);
  assert.ok(authored, 'science.html lists the other ingredients');
  assert.equal(authored[1], F.otherIngredients.join(', ') + '.');
  assert.match(sci, /<div class="ingr" id="ingredients">/);
  // The answer is the FAQ's, word for word, and claims no certification.
  const answer = /The NCAA only restricts caffeine above a urine level of 15 micrograms per milliliter\. Zelyte is not third-party certified for sport yet, so check with your athletic trainer before using any supplement\./;
  assert.match(sci, /<section class="stack__card is-dark" id="tested"/);
  for (const f of ['science.html', 'index.html', 'shop.html']) assert.match(read(f), answer, f);
  assert.ok(!/NSF|Informed.Sport|WADA|banned.substance.tested|third-party tested/i.test(visible('science.html').replace(/not third-party certified for sport yet/gi, '')), 'science.html claims a certification');
  // Both selling pages link to it and to the ingredients.
  for (const f of ['index.html', 'shop.html']) {
    assert.match(read(f), /href="science\.html#tested"/, f);
    assert.match(read(f), /href="science\.html#ingredients"/, f);
  }
});
