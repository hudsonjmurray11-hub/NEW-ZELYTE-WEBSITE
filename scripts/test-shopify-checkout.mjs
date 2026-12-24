import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const file = new URL('../main.js', import.meta.url);
const source = readFileSync(file, 'utf8');
const start = source.indexOf('    (function () {', source.indexOf('/* 13c.'));
const end = source.indexOf('\n    })();', start);
assert.ok(start > 0 && end > start);
const checkoutSource = source.slice(start, end) + `
  globalThis.fixture = { open, shut, checkout, shopDomain, shopId, ui,
    getState: function () { return state; }, busy: function () { return !!activeCheckout; } };
})();`;

function element() {
  return {
    children: [], dataset: {}, hidden: false, disabled: false, textContent: '',
    classList: { toggle() {}, add() {}, remove() {} },
    appendChild(child) { this.children.push(child); },
    setAttribute(key, value) { this[key] = value; },
    addEventListener() {}, focus() {}
  };
}
const prices = {
  single: { tins: 1, one: 11, sub: null },
  pro: { tins: 3, one: 33, sub: 30 },
  elite: { tins: 5, one: 50, sub: 45 }
};
const SHIP_DATE = 'February 2027';
const SHIP_ATTR = { key: 'Estimated ship date', value: SHIP_DATE };
function shop() {
  const variants = {};
  let next = 101;
  for (const [pack, { tins }] of Object.entries(prices)) {
    variants[pack] = {};
    for (let mint = tins; mint >= 0; mint--) variants[pack][`${mint}-${tins - mint}`] = String(next++);
  }
  return { DOMAIN: 'zelyte-test.myshopify.com', VARIANTS: variants, SELLING_PLAN: { pro: { 1: '901', 2: '903', 3: '' }, elite: { 1: '902', 2: '904', 3: '' } } };
}
function success(body) {
  const line = body.variables.input.lines[0];
  return { data: { cartCreate: {
    cart: { checkoutUrl: 'https://shop.example.com/checkouts/abc?key=secret', totalQuantity: 1,
      lines: { nodes: [{ quantity: 1, merchandise: { id: line.merchandiseId },
        sellingPlanAllocation: line.sellingPlanId ? { sellingPlan: { id: line.sellingPlanId } } : null }] } },
    userErrors: [], warnings: []
  } } };
}
function response(body) { return { ok: true, status: 200, json: async () => body }; }
const firstRenewal = every => (every === 1 ? '1 month' : every + ' months') + ' after your first box ships';
const RENEW_ATTR = every => ({ key: 'First renewal', value: firstRenewal(every) });
// `subs` is config.js SUBSCRIPTIONS and `preorder` is PREORDER. The site ships
// with both on; some tests turn one off to cover that state.
function setup({ config = shop(), fetchImpl, salesOpen = true, subs = true, preorder = true } = {}) {
  const calls = [], redirects = [], timers = new Map(), listeners = {}, events = [];
  let timerId = 0;
  const context = {
    CFG: { SALES_OPEN: salesOpen, SHOP: config, CTA_LABEL: 'Pre-order' }, SHOP_PRICES: prices, SHIP_DATE,
    PREORDER: preorder, firstRenewal,
    canSubscribe: pack => subs && prices[pack].sub > 0,
    packPrice: (pack, mode) => prices[pack][mode === 'sub' && subs && prices[pack].sub > 0 ? 'sub' : 'one'],
    tinsLabel: n => n + (n === 1 ? ' tin' : ' tins'),
    shipText: pack => pack === 'elite' ? 'Free shipping: we cover the full cost.' : 'You pay the full carrier-calculated shipping rate.',
    shipsText: () => 'Estimated ship date: ' + SHIP_DATE + '. Your card is charged today.',
    freeTins: (pack, mode) => subs && pack === 'elite' && mode === 'sub' ? 1 : 0,
    shipsFree: pack => pack === 'elite', renewText: (pack, every) => 'Renews: ' + pack + ' ' + every,
    FREQS: [1, 2, 3], money: n => '$' + n, freqShort: m => m === 1 ? 'month' : m + ' months',
    freqLabel: m => m === 1 ? 'every month' : 'every ' + m + ' months',
    bundles: element(), location: { pathname: '/index.html' }, URL, AbortController, Event,
    document: { createElement: element, body: element(), activeElement: element(), addEventListener() {},
      dispatchEvent(event) { events.push(event.type); } },
    window: { addEventListener(name, cb) { listeners[name] = cb; },
      location: { assign(url) { redirects.push(url); } } },
    localStorage: { getItem() { throw new Error('Checkout must not read member data'); } },
    $: () => null, $$: () => [], requestAnimationFrame: cb => cb(),
    setTimeout: cb => { const id = ++timerId; timers.set(id, cb); return id; },
    clearTimeout: id => timers.delete(id),
    fetch: async (url, options) => {
      const body = JSON.parse(options.body);
      calls.push({ url, options, body });
      return fetchImpl ? fetchImpl(url, options, body) : response(success(body));
    }
  };
  vm.runInNewContext(checkoutSource, context);
  return { api: context.fixture, calls, redirects, timers, listeners, events };
}

test('all twelve flavor variants work for one-time and monthly carts without transferring member data', async () => {
  const env = setup();
  for (const [pack, { tins }] of Object.entries(prices)) {
    for (let mint = tins; mint >= 0; mint--) {
      for (const mode of ['one', 'sub']) {
        env.api.open(pack, mode);
        Object.assign(env.api.getState(), { mint, cherry: tins - mint });
        await env.api.checkout();
        const call = env.calls.at(-1), line = call.body.variables.input.lines[0];
        assert.equal(call.url, 'https://zelyte-test.myshopify.com/api/2026-07/graphql.json');
        assert.equal(call.options.credentials, 'omit');
        assert.equal(call.options.headers['X-Shopify-Storefront-Access-Token'], undefined);
        assert.deepEqual(Object.keys(call.body.variables.input), ['lines']);
        assert.equal(line.quantity, 1);
        assert.match(line.merchandiseId, /^gid:\/\/shopify\/ProductVariant\/\d+$/);
        assert.equal(!!line.sellingPlanId, mode === 'sub' && pack !== 'single');   // a single tin is never a subscription
        assert.equal(env.api.busy(), false);
        assert.equal(env.api.ui.go.disabled, false);
      }
    }
  }
  assert.equal(env.calls.length, 24);
  assert.equal(env.redirects.length, 24);
  assert.equal(env.timers.size, 0);
});

test('a fresh cart is created each click and optional public token uses only the public header', async () => {
  const config = shop(); config.STOREFRONT_TOKEN = '0123456789abcdef0123456789abcdef';
  const env = setup({ config }); env.api.open('pro', 'one');
  await env.api.checkout(); await env.api.checkout();
  assert.equal(env.calls.length, 2);
  for (const call of env.calls) {
    assert.match(call.body.query, /cartCreate/);
    assert.equal(call.body.variables.input.cartId, undefined);
    assert.equal(call.options.headers['X-Shopify-Storefront-Access-Token'], config.STOREFRONT_TOKEN);
    assert.equal(call.options.headers['X-Shopify-Access-Token'], undefined);
  }
});

test('missing subscription defaults to one-time with clear UI and blocks forced subscription', async () => {
  const config = shop(); config.SELLING_PLAN.pro = 0;
  const env = setup({ config }); env.api.open('pro', 'sub');
  assert.equal(env.api.getState().mode, 'one');
  assert.match(env.api.ui.status.textContent, /is not available yet/);
  assert.equal(env.api.ui.plan.textContent, 'One time');
  assert.equal(env.api.ui.go.textContent, 'Pre-order \u00b7 $33');
  env.api.getState().mode = 'sub';
  await env.api.checkout();
  assert.equal(env.calls.length, 0);
  assert.match(env.api.ui.status.textContent, /Choose One time/);
});

test('each delivery frequency uses its own selling plan; an empty slot cannot check out', async () => {
  const env = setup();
  env.api.open('elite', 'sub', null, null, 2);
  assert.equal(env.api.getState().every, 2);
  assert.match(env.api.ui.price.textContent, /\/ 2 mo/);
  assert.equal(env.api.ui.terms.textContent, 'Renews: elite 2');
  await env.api.checkout();
  assert.equal(env.calls.at(-1).body.variables.input.lines[0].sellingPlanId, 'gid://shopify/SellingPlan/904');
  env.api.open('pro', 'sub', null, null, 2);
  await env.api.checkout();
  assert.equal(env.calls.at(-1).body.variables.input.lines[0].sellingPlanId, 'gid://shopify/SellingPlan/903');
  // Every 3 months has no plan yet: the sheet falls back to one time and refuses a forced subscription.
  env.api.open('elite', 'sub', null, null, 3);
  assert.equal(env.api.getState().mode, 'one');
  assert.match(env.api.ui.status.textContent, /^Every 3 months is not available yet/);
  env.api.getState().mode = 'sub';
  const before = env.calls.length;
  await env.api.checkout();
  assert.equal(env.calls.length, before);
  // A frequency that is not offered falls back to the first one.
  env.api.open('elite', 'sub', null, null, 9);
  assert.equal(env.api.getState().every, 1);
});

test('a legacy single plan id per pack still works, as the monthly plan only', async () => {
  const config = shop(); config.SELLING_PLAN = { pro: '901', elite: '902' };
  const env = setup({ config });
  env.api.open('elite', 'sub', null, null, 1);
  await env.api.checkout();
  assert.equal(env.calls.at(-1).body.variables.input.lines[0].sellingPlanId, 'gid://shopify/SellingPlan/902');
  env.api.open('elite', 'sub', null, null, 2);
  assert.equal(env.api.getState().mode, 'one');
});

test('the order builder hands over its mix; a mix that does not add up falls back to the even split', async () => {
  const env = setup();
  env.api.open('elite', 'one', null, { mint: 1, cherry: 4 });
  assert.deepEqual([env.api.getState().mint, env.api.getState().cherry], [1, 4]);
  await env.api.checkout();
  assert.equal(env.calls[0].body.variables.input.lines[0].merchandiseId, 'gid://shopify/ProductVariant/' + shop().VARIANTS.elite['1-4']);
  env.api.open('pro', 'one', null, { mint: 4, cherry: 4 });
  assert.deepEqual([env.api.getState().mint, env.api.getState().cherry], [2, 1]);
});

test('invalid configuration cannot send a request, including known private token prefixes', async () => {
  for (const edit of [
    c => { c.DOMAIN = ''; }, c => { c.DOMAIN = 'shop.example.com/path'; },
    c => { c.DOMAIN = 'http://shop.example.com'; }, c => { c.DOMAIN = 'user:pass@shop.example.com'; },
    c => { c.VARIANTS.pro['2-1'] = 0; }, c => { c.VARIANTS.pro['2-1'] = Number.MAX_SAFE_INTEGER + 1; },
    c => { c.STOREFRONT_TOKEN = 'shpat_do_not_send'; }
  ]) {
    const config = shop(); edit(config);
    const env = setup({ config }); env.api.open('pro', 'one'); await env.api.checkout();
    assert.equal(env.calls.length, 0);
    assert.equal(env.api.busy(), false);
    assert.equal(env.api.ui.go.disabled, false);
    assert.equal(env.timers.size, 0);
  }
});

test('double submits are ignored; closing prevents a late response from redirecting', async () => {
  let resolveFetch;
  const env = setup({ fetchImpl: (_url, _options, body) => new Promise(resolve => { resolveFetch = () => resolve(response(success(body))); }) });
  env.api.open('pro', 'one');
  const first = env.api.checkout(); await env.api.checkout();
  assert.equal(env.calls.length, 1); assert.equal(env.api.ui.go.disabled, true);
  assert.equal(env.api.ui.back.disabled, true);
  env.api.shut(); resolveFetch(); await first;
  assert.equal(env.calls[0].options.signal.aborted, true);
  assert.equal(env.redirects.length, 0); assert.equal(env.api.busy(), false);
});

test('timeout releases UI, explains retry, and clears its timer', async () => {
  const env = setup({ fetchImpl: (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new Error('aborted')));
  }) });
  env.api.open('pro', 'one'); const pending = env.api.checkout();
  assert.equal(env.timers.size, 1);
  [...env.timers.values()][0](); await pending;
  assert.match(env.api.ui.status.textContent, /took too long/);
  assert.equal(env.api.busy(), false); assert.equal(env.api.ui.go.disabled, false);
  assert.equal(env.timers.size, 0); assert.equal(env.redirects.length, 0);
});

test('pageshow resets busy state and prevents stale navigation after browser back', async () => {
  let resolveFetch;
  const env = setup({ fetchImpl: (_url, _options, body) => new Promise(resolve => { resolveFetch = () => resolve(response(success(body))); }) });
  env.api.open('pro', 'sub'); const pending = env.api.checkout();
  env.listeners.pageshow(); resolveFetch(); await pending;
  assert.equal(env.api.busy(), false); assert.equal(env.api.ui.go.disabled, false);
  assert.equal(env.redirects.length, 0); assert.equal(env.api.ui.status.textContent, env.api.ui.micro);
});

test('network, Shopify API, sold-out, and locked store failures leave a usable retry UI', async () => {
  const scenarios = [
    { impl: () => { throw new Error('offline'); }, message: /connect to Shopify/ },
    { impl: () => ({ ok: false, status: 429 }), message: /Shopify is busy/ },
    { impl: () => ({ ok: false, status: 503, json: async () => { throw new Error('HTML response'); } }), message: /temporarily unavailable/ },
    { impl: () => ({ ...response({ errors: [{ message: 'Online Store channel is locked.' }] }), ok: false, status: 400 }), message: /Checkout is not open yet/ },
    { impl: () => ({ ...response({ errors: [{ message: 'Online Store channel is locked.' }] }), ok: false, status: 430 }), message: /Shopify is busy/ },
    { impl: () => response({ errors: [{ message: 'Online Store channel is locked.' }] }), message: /Checkout is not open yet/ },
    { impl: () => response({ errors: [{ message: 'unknown' }] }), message: /temporarily unavailable/ },
    { impl: () => response({ data: { cartCreate: { userErrors: [{ code: 'INVALID_MERCHANDISE_LINE', field: ['input','lines'] }] } } }), message: /choose another mix/ },
    { impl: () => response({ data: { cartCreate: { userErrors: [{ code: 'INVALID', field: ['input','lines','0','sellingPlanId'] }] } } }), message: /subscription is not available/ },
    { impl: () => ({ ok: true, json: async () => { throw new Error('bad JSON'); } }), message: /could not prepare your checkout/ }
  ];
  for (const scenario of scenarios) {
    const env = setup({ fetchImpl: scenario.impl }); env.api.open('pro', 'sub'); await env.api.checkout();
    assert.match(env.api.ui.status.textContent, scenario.message);
    assert.equal(env.api.busy(), false); assert.equal(env.api.ui.go.disabled, false);
    assert.equal(env.redirects.length, 0); assert.equal(env.timers.size, 0);
  }
});

test('cart line validation prevents redirects after silently changed quantity, variant, plan or warning', async () => {
  for (const mutate of [
    c => { c.cart.totalQuantity = 2; }, c => { c.cart.lines.nodes[0].quantity = 0; },
    c => { c.cart.lines.nodes[0].merchandise.id = 'gid://shopify/ProductVariant/999'; },
    c => { c.cart.lines.nodes[0].sellingPlanAllocation = null; },
    c => { c.warnings.push({ code: 'MERCHANDISE_NOT_ENOUGH_STOCK' }); },
    c => { c.cart.checkoutUrl = 'javascript:alert(1)'; },
    c => { c.cart.checkoutUrl = 'https://user:secret@shop.example.com/checkout'; }
  ]) {
    const env = setup({ fetchImpl: (_url, _options, body) => { const data = success(body); mutate(data.data.cartCreate); return response(data); } });
    env.api.open('pro', 'sub'); await env.api.checkout();
    assert.equal(env.redirects.length, 0); assert.equal(env.api.ui.go.disabled, false);
    assert.match(env.api.ui.status.textContent, /Please try again/);
  }
});

test('domain parser accepts HTTPS shops and custom hosts; IDs preserve precision', () => {
  const { api } = setup();
  assert.equal(api.shopDomain('https://Zelyte.myshopify.com/'), 'zelyte.myshopify.com');
  assert.equal(api.shopDomain('shop.takezelyte.com'), 'shop.takezelyte.com');
  for (const domain of ['localhost', '127.0.0.1', 'shop.example.com?key=x', 'shop.example.com#x', 'shop.example.com:8443', 'shop..com', '-shop.example.com']) assert.equal(api.shopDomain(domain), null);
  assert.equal(api.shopId('gid://shopify/ProductVariant/67686179602799', 'ProductVariant'), 'gid://shopify/ProductVariant/67686179602799');
  assert.equal(api.shopId('99999999999999999999999', 'ProductVariant'), 'gid://shopify/ProductVariant/99999999999999999999999');
  assert.equal(api.shopId('gid://shopify/SellingPlan/1', 'ProductVariant'), null);
});


test('opening a pack closes the waitlist through its event before claiming focus', () => {
  const env = setup();
  env.api.open('pro', 'one');
  assert.deepEqual(env.events, ['zelyte:open-pack']);
  const listener = source.match(/document\.addEventListener\('zelyte:open-pack', function \(\) \{ closePopup\(false\); \}\);/);
  assert.ok(listener, 'waitlist must close without marking the ask answered');
  let answered;
  const handlers = {};
  vm.runInNewContext(listener[0], {
    document: { addEventListener(name, cb) { handlers[name] = cb; } },
    closePopup(value) { answered = value; }
  });
  handlers['zelyte:open-pack']();
  assert.equal(answered, false);
});

test('SALES_OPEN false: checkout never creates a cart or redirects', async () => {
  const env = setup({ salesOpen: false });
  env.api.open('pro', 'one');
  await env.api.checkout();
  assert.equal(env.calls.length, 0);
  assert.equal(env.redirects.length, 0);
});

test('every line carries the ship date; a subscription its first renewal; a 5-tin subscription the free-tin flavor, hidden', async () => {
  const env = setup();
  const lineFor = async (pack, mode, mix, bonus) => {
    env.api.open(pack, mode, null, mix, 2, bonus);
    await env.api.checkout();
    return env.calls.at(-1).body.variables.input.lines[0];
  };
  assert.deepEqual((await lineFor('elite', 'sub', { mint: 3, cherry: 2 }, 'mint')).attributes,
    [SHIP_ATTR, RENEW_ATTR(2), { key: '_free_tin_flavor', value: 'Crispy Mint' }]);
  assert.deepEqual((await lineFor('elite', 'sub', { mint: 3, cherry: 2 }, 'cherry')).attributes,
    [SHIP_ATTR, RENEW_ATTR(2), { key: '_free_tin_flavor', value: 'Black Cherry' }]);
  // no pick (e.g. the sheet switched to Subscribe): the flavor they have fewer of
  assert.deepEqual((await lineFor('elite', 'sub', { mint: 1, cherry: 4 })).attributes,
    [SHIP_ATTR, RENEW_ATTR(2), { key: '_free_tin_flavor', value: 'Crispy Mint' }]);
  assert.deepEqual((await lineFor('elite', 'sub', { mint: 4, cherry: 1 }, 'bogus')).attributes,
    [SHIP_ATTR, RENEW_ATTR(2), { key: '_free_tin_flavor', value: 'Black Cherry' }]);
  // One time: no renewal, no free tin. A 3-tin subscription: a renewal, no free tin.
  assert.deepEqual((await lineFor('elite', 'one', { mint: 3, cherry: 2 }, 'mint')).attributes, [SHIP_ATTR]);
  assert.deepEqual((await lineFor('pro', 'sub', { mint: 2, cherry: 1 }, 'mint')).attributes, [SHIP_ATTR, RENEW_ATTR(2)]);
  assert.deepEqual((await lineFor('single', 'one', { mint: 0, cherry: 1 })).attributes, [SHIP_ATTR]);
  // A single tin asked for as a subscription is still one time: no plan, no renewal.
  const single = await lineFor('single', 'sub', { mint: 1, cherry: 0 });
  assert.equal(single.sellingPlanId, undefined);
  assert.deepEqual(single.attributes, [SHIP_ATTR]);
});

test('PRE-ORDER subscriptions say when they first renew, at each frequency; not once the batch has shipped', async () => {
  const env = setup();
  env.api.open('pro', 'sub', null, null, 1);
  await env.api.checkout();
  const monthly = env.calls.at(-1).body.variables.input.lines[0];
  assert.equal(monthly.sellingPlanId, 'gid://shopify/SellingPlan/901');
  assert.deepEqual(monthly.attributes, [SHIP_ATTR, { key: 'First renewal', value: '1 month after your first box ships' }]);
  env.api.open('pro', 'sub', null, null, 2);
  await env.api.checkout();
  assert.deepEqual(env.calls.at(-1).body.variables.input.lines[0].attributes,
    [SHIP_ATTR, { key: 'First renewal', value: '2 months after your first box ships' }]);
  // The cart never carries a date or a price of its own: Shopify owns both.
  for (const call of env.calls) assert.deepEqual(Object.keys(call.body.variables.input.lines[0]).sort(), ['attributes', 'merchandiseId', 'quantity', 'sellingPlanId']);
  // PREORDER off (the first batch has shipped): a plain subscription line.
  const later = setup({ preorder: false });
  later.api.open('pro', 'sub', null, null, 2);
  await later.api.checkout();
  assert.deepEqual(later.calls[0].body.variables.input.lines[0].attributes, [SHIP_ATTR]);
});

test('the single tin: one variant a flavor, quantity one, never a selling plan', async () => {
  const env = setup({ subs: false });
  env.api.open('single', 'one', null, { mint: 1, cherry: 0 });
  assert.equal(env.api.ui.h.textContent, '1 tin.');
  await env.api.checkout();
  env.api.open('single', 'one', null, { mint: 0, cherry: 1 });
  await env.api.checkout();
  const [mint, cherry] = env.calls.map(c => c.body.variables.input.lines);
  assert.deepEqual(mint, [{ merchandiseId: 'gid://shopify/ProductVariant/' + shop().VARIANTS.single['1-0'], quantity: 1, attributes: [SHIP_ATTR] }]);
  assert.deepEqual(cherry, [{ merchandiseId: 'gid://shopify/ProductVariant/' + shop().VARIANTS.single['0-1'], quantity: 1, attributes: [SHIP_ATTR] }]);
  assert.equal(env.redirects.length, 2);
  // The request carries no price, discount, buyer identity or note.
  for (const call of env.calls) assert.deepEqual(Object.keys(call.body.variables.input), ['lines']);
});

test('an empty single-tin variant ID cannot check out: no request, a clear message', async () => {
  const config = shop(); config.VARIANTS.single = { '1-0': '', '0-1': '' };
  const env = setup({ config, subs: false });
  env.api.open('single', 'one', null, { mint: 1, cherry: 0 });
  await env.api.checkout();
  assert.equal(env.calls.length, 0);
  assert.equal(env.redirects.length, 0);
  assert.match(env.api.ui.status.textContent, /not available for checkout yet/);
  assert.equal(env.api.ui.go.disabled, false);
  // The packs are unaffected.
  env.api.open('pro', 'one'); await env.api.checkout();
  assert.equal(env.calls.length, 1);
});

test('SUBSCRIPTIONS off: every order is one time, with no purchase option and no selling plan', async () => {
  const env = setup({ subs: false });
  for (const pack of ['single', 'pro', 'elite']) {
    env.api.open(pack, 'sub', null, null, 2, 'mint');
    assert.equal(env.api.getState().mode, 'one');
    assert.equal(env.api.ui.plan.textContent, 'One time');
    assert.match(env.api.ui.go.textContent, /^Pre-order \u00b7 \$(11|33|50)$/);
    assert.equal(env.api.ui.status.textContent, env.api.ui.micro);
    env.api.getState().mode = 'sub';   // forced: still no plan to send
    await env.api.checkout();
  }
  assert.equal(env.calls.length, 0);   // a forced subscription is refused, never sent as one
  for (const pack of ['single', 'pro', 'elite']) { env.api.open(pack, 'one'); await env.api.checkout(); }
  assert.equal(env.calls.length, 3);
  for (const call of env.calls) {
    assert.equal(call.body.variables.input.lines[0].sellingPlanId, undefined);
    assert.deepEqual(call.body.variables.input.lines[0].attributes, [SHIP_ATTR]);
  }
});

test('the sheet is the cart: price, shipping, the ship date and the charge, before the button', () => {
  const env = setup({ subs: false });
  env.api.open('single', 'one');
  assert.equal(env.api.ui.price.textContent, '$11 + shipping');
  assert.equal(env.api.ui.terms.textContent, 'One delivery. You pay the full carrier-calculated shipping rate.');
  assert.equal(env.api.ui.ships.textContent, 'Estimated ship date: February 2027. Your card is charged today.');
  env.api.open('pro', 'one');
  assert.equal(env.api.ui.price.textContent, '$33 + shipping');
  env.api.open('elite', 'one');
  assert.match(env.api.ui.price.textContent, /^\$50 . free shipping$/);
  assert.equal(env.api.ui.terms.textContent, 'One delivery. Free shipping: we cover the full cost.');
  assert.equal(env.api.ui.ships.textContent, 'Estimated ship date: February 2027. Your card is charged today.');
});

test('the sheet reads the order back and asks nothing: the mix, the plan, and a button that says what it charges', () => {
  const env = setup();
  env.api.open('elite', 'one', null, { mint: 3, cherry: 2 });
  assert.equal(env.api.ui.h.textContent, '5 tins.');
  assert.equal(env.api.ui.mix.textContent, '3 Crispy Mint + 2 Black Cherry');
  assert.equal(env.api.ui.plan.textContent, 'One time');
  assert.equal(env.api.ui.go.textContent, 'Pre-order \u00b7 $50');
  env.api.open('pro', 'sub', null, { mint: 0, cherry: 3 }, 2);
  assert.equal(env.api.ui.mix.textContent, '3 Black Cherry');
  assert.equal(env.api.ui.plan.textContent, 'Subscribe, every 2 months');
  assert.equal(env.api.ui.go.textContent, 'Subscribe \u00b7 $30');
  assert.equal(env.api.ui.terms.textContent, 'Renews: pro 2');
  // A single tin is just its flavor.
  env.api.open('single', 'one', null, { mint: 0, cherry: 1 });
  assert.equal(env.api.ui.mix.textContent, 'Black Cherry');
  // Nothing in the sheet changes the order: no steppers, no plan buttons.
  assert.deepEqual(Object.keys(env.api.ui).sort(), ['back', 'go', 'h', 'micro', 'mix', 'plan', 'price', 'ships', 'status', 'terms']);
  assert.equal(env.api.ui.micro, 'Secure checkout by Shopify.');
  assert.equal(env.api.ui.back.textContent, 'Change order');
});
