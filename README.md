# ZELYTE — marketing site

One long homepage, one product page, a Science page, three policy pages and
three utility pages, plus one serverless endpoint. No framework, no build step, no
dependencies. The goal is a short, plain, mobile-first page that gets a
visitor to one button.

```bash
python3 -m http.server 8080
```

`file://` will not do: Supabase rejects an `Origin: null`. The Python server
does not apply `vercel.json`, so the retired URLs 404 locally instead of
redirecting (the two old flavor pages are stubs that redirect themselves, so
they work locally too).

## The first-time visitor (December 23, 2026)

**This section and "Pre-orders" under it are the current state. Where an
older passage below disagrees with them, they are right.**

The page is written for someone on a phone who has never heard of ZELYTE.
What changed, and the rule behind each change:

- **No nicotine, on the first screen.** The homepage hero has a fact row
  under the tagline (`.hero__facts`: 0 nicotine, 165mg electrolytes, 40mg caffeine,
  0 sugar; the electrolytes are the `electrolytes.mg` token, the four in
  `formula.js` added up). The buy box's facts lead with nicotine, and below 900px they
  are one tight line right under the heading instead of last in the box.
- **"Get early access" is an email box.** While `SALES_OPEN` is `false`:
  the hero carries the form itself (`.hero__join`, `data-source="hero"`);
  every other primary button (`a[data-cta]`: nav, phone bar, menu, 404)
  opens the dialog with the email field focused (main.js 13b
  `openWaitlist()`; without JS the link still goes to `CTA_HREF`); and on
  `shop.html` main.js 13d moves the email block (`.upd`) up to stand right
  after the facts. The uninvited popup (timer, exit) never opens while any
  sign-up form is on screen. A field is 16px, so an iPhone does not zoom.
- **No line around the waitlist forms** (the owner's call, December 23,
  2026). While sales are closed a form is the field and its button: no
  promise beside it, no small print under it. The status line under it
  (`[data-micro]`) is empty until there is an error or a thank-you
  (`formThanks()`). `UPDATES_MICRO` still shows while sales are open.
- **One time is the default.** `planFor()` returns Subscribe only when the
  visitor picked it or the link says `plan=sub`. The Plan step lists One
  time first, and Subscribe says what it saves (`[data-plan-save]`, from
  the two prices).
- **The checkout sheet asks nothing** (main.js 13c, styles.css 17d). It
  reads the order back (flavor, plan, price, shipping, ship date, the
  charge, the renewal terms on a subscription). The button says what it
  charges ("Pre-order · $33") and sits in a footer that never leaves the
  screen; on a phone the sheet stands at the foot of the screen, sized in
  `dvh`. "Change order" goes back to the buy box. The launch-code line is
  gone: launch codes still work in Shopify's own discount field.
- **Shipping, in plain words.** `SHIPPING_LINE` and `shipText()` /
  `shipHint()` say the carrier's rate is shown at checkout before you pay,
  and 5 tins ship free. The site shows no amount: none exists until a
  measured weight and a carrier rate are in Shopify.
- **Tested athletes.** `science.html#tested` holds the drug-test answer
  (the FAQ's, word for word; it claims no certification) and
  `science.html#ingredients` the label's "Other ingredients", from
  `formula.js` `otherIngredients` (names only) with `madeIn`. Both selling
  pages link to them from the "in one pouch" card and the FAQ.
- **The comparison compares no price**, for any brand (see Comparison).
- **The founder card is fifth** on the homepage, ahead of the comparison:
  it is the page's one real proof that an athlete uses it. No quote, count
  or name on the site is invented; add athlete proof only from real,
  permitted material.
- **Dialogs rest the tins.** On `shop.html` the stage draws nothing under
  the menu, the email dialog or the checkout sheet (main.js 13f `lay()`),
  as the homepage's tins already did.

**Open questions for the owner** (left off the site): real athlete quotes
and photos; a real shipping rate or a flat fee; any third-party sport
certification; and potassium, which the site lists at 13 mg while the
printed Supplement Facts on both labels lists none.

Checking both modes without touching `config.js`: serve the folder twice,
once as is and once answering `/config.js` with `SALES_OPEN` flipped in the
response (any small local server can do it). The file on disk stays
`false`. Phone sizes were checked in headless Chrome with
`tools/3d`'s `playwright-core` at 390x844, 375x667 and 320x568.

## Pre-orders (December 20, 2026)

**Where an older passage below disagrees with this section ("$4.99
shipping", "Reserve", "January 2027", a 5-tin default, the renewal date
counted from checkout), this section is right.**

**The site is a waitlist again (December 21, 2026).** `SALES_OPEN` is
`false` in `config.js`. Everything below about pre-orders is built, tested
and switched off. Branch `preorders-single-tin`.

While `SALES_OPEN` is `false`:

- Every primary button reads `Get early access` (`CTA_LABEL_CLOSED`) and
  opens the email dialog (see "The first-time visitor" above).
- The email form is the only action: in the homepage's hero and closing
  block, in the buy box and in the dialog. Its button (`[data-form-btn]`)
  is solid and reads `Get early access`. It saves the email, the flavor
  and the source to `launch_signups`, as before. The old "Reserve my box"
  form that saved a pack is not back.
- The buy box still shows the flavors, the three packs and their prices,
  with the email form first, under "Pre-orders are not open yet.", and
  no order button.
- Every `[data-sales="closed"]` block shows and every `[data-sales="open"]`
  block is hidden (main.js 1c): the homepage's closing block, both "When am
  I charged?" answers, and step 02 on `waitlist-confirmed.html`.
- Nothing can create a Shopify cart: there is no order button or order
  sheet, and `checkout()` returns at once.

**To open pre-orders:** work through the Shopify checklist below first,
then change one line, `SALES_OPEN: true`. The button label, the open-only
blocks, the order button and the order sheet all follow it. Nothing else
needs editing. `scripts/test-site-copy.mjs` checks both directions.

**Going live is by hand.** Pushing a branch only builds a Vercel preview.
The live site changes when a build is promoted to production in Vercel.
The pre-order build was promoted on December 20, 2026 and replaced by the
waitlist build on December 21.

What the site does once the switch is on:

| Pack | One time | Subscribe | Shipping | A pouch (worked out, never stored) |
|---|---|---|---|---|
| Single tin | $11 (`PRICE_1`) | not offered | Carrier-calculated at checkout, paid by the customer | $11 / 18 = $0.61 |
| 3-pack | $33 (`PRICE_3`) | $29 (`PRICE_3_SUB`) | Carrier-calculated at checkout, paid by the customer | $0.61 one time, $0.54 subscribed |
| 5-pack | $50 (`PRICE_5`) | $42 (`PRICE_5_SUB`) | Free: we cover the full cost | $0.56 one time, $0.47 subscribed |

- **One button.** `CTA_LABEL` is `Pre-order` (`CTA_LABEL_OPEN`) on every
  primary button. On `shop.html` the button opens the order sheet
  (main.js 13c: the mix, the price, shipping, the ship date, the charge) and
  its button creates the Shopify cart and goes to checkout.
- **Three packs.** The buy box's Pack step is 1, 3 or 5 tins; the default is
  one tin of Crispy Mint. A single tin is one flavor (`SHOP.VARIANTS.single`
  `'1-0'` Crispy Mint, `'0-1'` Black Cherry); 3 and 5 tins mix as before.
  In Shopify each flavor's single tin is its own $11.00 product with one
  variant (CRISPY MINT `67680930038127`, BLACK CHERRY `67682899165551`),
  with no selling plan. An empty slot in `SHOP.VARIANTS` cannot check out:
  the sheet says the pack is not available and sends nothing, and the
  launch-gate test fails.
- **One time or Subscribe, on 3 and 5 tins.** `SUBSCRIPTIONS: true`. The
  buy box's Plan step shows for 3 and 5 tins and opens on One time; it is a
  subscription only when the visitor picks Subscribe (main.js `planFor`). A
  single tin is one time only and never carries a selling plan.
  Subscriptions renew every 1, 2 or 3 months at the same price. Turning the
  flag off hides all of it.
- **The free tin** is unchanged: 5-tin subscriptions only, one tin, in box 2
  (the first renewal), never the first box (`FREE_TINS`, `FREE_TIN_BOX`).
- **A pre-order subscription does not renew before its first box ships.**
  `PREORDER: true` makes the site promise that the first renewal is charged
  one interval (1, 2 or 3 months) after the first box ships: the line by the
  button, the full terms, the order sheet, the FAQs, `terms.html` §05 and
  `shipping.html` §08. A subscription's cart line carries the visible
  property `First renewal` ("2 months after your first box ships"), so
  checkout, the order and the confirmation email show it.
  **The site cannot enforce this.** The Storefront cart has no billing-date
  field, and a Shopify selling plan renews one interval after checkout: a
  monthly subscription ordered on December 20 would renew about January 20.
  Each contract has to be rescheduled by hand (step 7 below). Set
  `PREORDER: false` once the first batch has shipped.
- **Shipping has no flat fee.** `SHIPPING_LINE` is the whole rule and the
  FAQ's answer on both pages: "5-packs ship free. On a single tin or a
  3-pack, the carrier's rate for your address is shown at checkout, before
  you pay." The site never shows a shipping amount; totals and buttons
  carry the pack price only. `SHIP_3` is gone.
- **The ship date is `SHIP_DATE` in `config.js` and nowhere else**
  ("February 2027"). Every page shows it through an empty
  `data-cfg="SHIP_DATE"` element; main.js uses it for the buy box, the sheet,
  the popup, the gallery and the Shopify cart line (a visible line property,
  "Estimated ship date", so checkout, the order and the confirmation email
  show it). No meta description holds a date.
- **The charge.** In full at Shopify checkout. The FAQ ("When am I
  charged?"), the sheet, `terms.html` §04 and `shipping.html` §03 and §06 all
  say so, and that a pre-order can be cancelled for a full refund before it
  ships.
- **The email list is the secondary option.** The same Supabase table
  (`launch_signups`), the same insert-only anon policy, no schema change and
  no row touched. Three small "Email me updates" forms (`UPDATES_LABEL`):
  under the buy box (`source: 'updates'`, saves the lead flavor, stays on
  the page), in the homepage's closing block and in the popup. They send
  `email`, `flavor` and `source` only. The reserved-order columns
  (`pack`, `plan`, `cart_url`…) are no longer written: their check
  constraint only allows the old 3- and 5-tin packs.
- **The comparison** shows no price for any brand (December 23, 2026).

Tests (the glob matters: `scripts/` also holds two scripts that talk to
Supabase and Shopify):

```bash
node --test scripts/test-*.mjs
```

69 tests, all pass. Two of them hold the switch: the label follows
`SALES_OPEN` in both directions, and no page says pre-orders are open
outside a `data-sales="open"` element. The launch gate in
`test-site-copy.mjs` fails if any slot in `SHOP.VARIANTS` is empty, or
repeats another slot's ID, while `SALES_OPEN` is `true`.

**Shopify admin, by hand, before this goes live:**

1. The single tin. Done on 2026-12-20: CRISPY MINT and BLACK CHERRY are two
   products at $11.00, one variant each, sold while out of stock, and their
   variant IDs are in `SHOP.VARIANTS.single`. The checkout line shows the
   product title, so rename the products in Shopify if that line should
   say more than the flavor.
2. Shipping. Today Standard is $4.99 and free from $35 (see "Shopify
   settings that match the offer" below). That is wrong now: four single
   tins or two 3-packs would ship free and everything else pays a flat fee.
   Set carrier-calculated rates for the single tin and the 3-pack (this
   needs real weights and box sizes on the variants), and put the 5-pack in
   its own shipping profile with a free rate. Check a mixed cart at
   checkout.
3. Inventory: turn on "Continue selling when out of stock" on every
   variant, or leave inventory untracked, so pre-orders are not refused.
4. Payments: capture automatically at checkout (the site says the card is
   charged when the order is placed).
5. Remove the storefront password when checkout should be reachable.
6. Selling plans (Shopify Subscriptions app): the six plans in
   `SHOP.SELLING_PLAN` must charge $29 (3-pack) and $42 (5-pack) at 1, 2 and
   3 months. Do not set a "specific billing day": it does not delay a first
   renewal.
7. **Reschedule every subscription placed during pre-order.** Shopify has no
   setting that delays a first renewal and no bulk reschedule (bulk actions
   are Pause, Resume and Cancel only).
   - Within a few days of each subscription order (its line shows a `First
     renewal` property): Apps > Subscriptions > Contracts > the contract >
     Reschedule orders, all upcoming orders, to a holding date after the
     batch can have shipped plus the interval: March 31, 2027 for monthly,
     April 30 for every 2 months, May 31 for every 3 months. The earliest a
     renewal can fire is one month after the order, so a weekly sweep is
     enough.
   - When the batch ships: reschedule each contract to the real ship date
     plus its interval. Later orders follow the frequency from that date.
   - Before opening sales, run one test subscription in Shopify Payments
     test mode: confirm the contract's next order date, reschedule it, and
     check the customer's account shows the new date. No renewal has ever
     run on this store.
   - The free-tin Flow tags the customer's next 5-pack order, which is this
     rescheduled first renewal. Nothing to change in it.

## Files

```
index.html          Home, eight cards that lift away to reveal the next:
                    hero (the facts and, on the waitlist, the email form),
                    the two flavors (#packs, on black), how to use it (#how,
                    steps on a 00:00-25:00 timeline), what's in one pouch,
                    founder (#founder), the comparison (#compare), why a
                    pouch, questions (#faq) with the final sign-up (#signup)
shop.html           The product page, the one place to buy: the gallery
                    on a 00:00-25:00 ruler on the left, the buy box
                    (#order: flavor, pack, plan, button) on the right,
                    then how to use it (#know) and questions (#faq)
crispy-mint.html    Retired. noindex stubs that send their visitors to
black-cherry.html   shop.html?flavor=crispy-mint|black-cherry, keeping
                    any query and #hash (vercel.json does the same with
                    a 308 on Vercel)
science.html        Supplement Facts panel and the label's other
                    ingredients (#ingredients), Drug tested? (#tested), and
                    Use and safety
privacy.html        Privacy policy
terms.html          Terms of service (accessibility statement is section 13)
shipping.html       Shipping and returns
404.html            Not found — noindex, served by Vercel automatically
waitlist-confirmed.html  Landing after a launch-list signup — noindex
success.html        Landing after a paid Shopify checkout — noindex

vercel.json   redirects only: about and founder go to /#founder, faq to
              /#faq, the six retired account pages to /, and the two
              flavor pages to /shop.html?flavor=…
styles.css    shared, commented by section
main.js       shared; every page-specific block is gated on its elements
config.js     the site's copy switches (CTA_LABEL, CTA_HREF, prices,
              SHIPPING_LINE, SHIP_DATE), browser credentials, and SALES_OPEN
formula.js    the only file with formula numbers
assets/fonts/ 6 WOFF2 faces, subsetted locally (925KB TTF -> 58KB)
assets/img/   the homepage's three tins (tin-hero, tin-crispy-mint,
              tin-black-cherry; -s for phones), stills of the 3D tin, two
              open tins (open-mint/open-cherry.webp, frame 46 of each
              scroll clip), the product page's photographs (shop-use-*,
              shop-pouch*), the founder photo, three share images
assets/scroll/ frames cut from zelyte-scroll.mp4 and crispymint-scroll.mp4
              (kept in the repo); the product page no longer uses them
assets/3d/    the 3D tin, built by tools/3d: zelyte-3d.js (the module: the
              product page's stage and the homepage's floating tins),
              tin.glb (the tin), tin-shut.glb (the same tin without its
              insides, for the homepage), each flavor's printed labels
              ({mint,cherry}-{lid,wrap,bottom}.webp), the bolt's varnish,
              the pouch cloth and the film's ripple (bolt, cloth, peel), the
              stage's own stills (poster-, open- and pouch-{mint,cherry};
              the posters are also the tin everywhere else on shop.html)
              and THREE-LICENSE.txt
tools/3d/     build-time only (in .vercelignore): the tin's model (model/),
              its textures (art/; the labels at print size are not in git),
              the stage's source (src/),
              and the scripts that pack, check, bundle and photograph it —
              see The 3D stage
sql/          launch_signups.sql, profiles.sql, launch_signups_flavor.sql,
              launch_signups_order.sql
api/          the Klaviyo sync — see Commerce
scripts/      launch codes, launch-list export, tests (run locally)
```

## One button, set in config.js

`CTA_LABEL` and `CTA_HREF` drive every primary button on the site: the hero,
the nav, the menu, both pack buttons, the sticky bar, the sign-up and popup
submit buttons, and the 404. No page or script holds its own copy of the
label. The buttons are authored empty (`<a class="btn" data-cta>`) and
`main.js` section 1c fills them. A `CTA_HREF` that is an `#anchor` points at
the homepage from every other page.

`CTA_HREF` is `/shop.html`, the order page. It still reads a chosen pack,
plan and frequency from the URL (`/shop.html?pack=5&plan=sub&every=2`),
though the homepage no longer sends one: its packs were removed December 14,
2026, and the homepage shows only the two flavors.
On the product page (`shop.html`, it has the buy box) every CTA goes to
`#order` on that page instead. The homepage flavor cards link to
`shop.html?flavor=crispy-mint` and `?flavor=black-cherry`.

Each flavor is drawn in its own color: the homepage flavor cards, and on the
product page the gallery stage, the buttons and every selected edge (the
accent, below). Crispy Mint's deep blue (`--mint-panel`, #173A66) carries
white type (11.45:1), Black Cherry (`--cherry`) carries chalk (9.43:1); set
by `--sku-ink` on `.sku--mint` and its cherry pair. Mint buttons use
`--mint-deep`, the same #173A66.

Prices, `SHIPPING_LINE` and `SHIP_DATE` render wherever an element carries
`data-cfg="KEY"`. The element may carry the value as authored text, so the
page reads right without JS (shop.html authors every price and the ship
date); on localhost section 1c warns when that text disagrees with
config.js, then replaces it. `[data-sales="closed"|"open"]` shows only while
`SALES_OPEN` matches (the open one is authored visible, the closed one
`hidden`).

**Prices (config.js; Shopify must match these numbers):** a single tin
`PRICE_1` $11, 3 tins `PRICE_3` $33, 5 tins `PRICE_5` $50. With
`SUBSCRIPTIONS` on, 3 tins renew at `PRICE_3_SUB` $29 and 5 tins at
`PRICE_5_SUB` $42, the same price at every frequency.

| Key | Value | What it does |
|---|---|---|
| `CTA_LABEL_CLOSED` | `'Get early access'` | Every primary button, and the email forms' button, while `SALES_OPEN` is `false`. |
| `CTA_LABEL_OPEN` | `'Pre-order'` | Every primary button while `SALES_OPEN` is `true`. |
| `CTA_LABEL` | worked out | One of the two above, set at the bottom of `config.js`. Never written by hand. |
| `UPDATES_LABEL` | `'Email me updates'` | The email forms' button while `SALES_OPEN` is `true`. |
| `SHIP_DATE` | `'February 2027'` | The estimated ship date, everywhere. The only place it is written. |
| `SHIPPING_LINE` | see above | The shipping rule: the FAQ answer and `shipping.html` §01. |
| `SALES_OPEN` | `false` | The one switch: `false` is the waitlist, `true` opens pre-orders. |
| `SUBSCRIPTIONS` | `true` | The switch for Subscribe on 3 and 5 tins. Off: one-time orders only. |
| `PREORDER` | `true` | The first batch has not shipped: a subscription's first renewal is promised one interval after its first box ships. Set to `false` once it has. |
| `FREE_TINS` | `1` | (Subscriptions only.) Extra tins for a 5-tin subscription, in the flavor the customer picks. |
| `FREE_TIN_BOX` | `2` | (Subscriptions only.) The delivery that carries the free tin. |
| `FOUNDING_PRICE_LOCK` | `true` | (Subscriptions only.) Shows the locked-price line. |
| `FREQUENCIES_MONTHS` | `[1, 2, 3]` | (Subscriptions only.) The "Deliver every" options. |
| `SHOP.VARIANTS` | `{ single, pro, elite }` | Mint-cherry counts to variant IDs. `single` is one product per flavor; a pack is one product with a variant per mix. |
| `SHOP.SELLING_PLAN` | `{ pro: {1,2,3}, elite: {1,2,3} }` | (Subscriptions only.) One selling plan per pack per frequency. |

**The offer rules**, all worked out in main.js 13c (`shipsFree`,
`shipText`, `perPouch`, `saveVsTin`, `perTin`, `orderTotal`,
`canSubscribe`):

- Shipping is free on 5 tins only. A single tin and 3 tins pay the
  carrier's rate, which only Shopify checkout knows. No amount is shown.
- The price of a pouch is the pack price over its tins times `perTin`
  (formula.js): `perPouch(pack, mode)`. Nothing stores it.
- Savings are measured against the single tin (`PRICE_1`, $11 a tin).
- The button and the sticky bar carry the pack price ("PRE-ORDER · $11").

### The product page (shop.html)

The one place to buy. It replaced the three-step order builder and the two
flavor pages (December 12, 2026); `/crispy-mint.html` and
`/black-cherry.html` now land here with that flavor picked. Founder story
and competitor comparison stay on the homepage. There is no loader on this
page (it would cost 1.1s before anything shows) and no waitlist popup.

**Layout.** The first card is a photo set the size of the screen (a phone:
69.5% of it) with the product standing in it, live in 3D, and the brand's
25-minute ruler along its foot. From 900px the buy box is a panel on the
set, on the right; if the panel is longer than the screen the set stays put
while it scrolls. Under 900px the buy box is a sheet that slides up over
the set, and the stage shrinks to what is left above it, so the tin is in
view while someone chooses. Three cards follow: **How to use it** (`#know`:
a photograph and the ruler stood on end, which runs 00:00 to 25:00 once,
main.js 6b), **In one pouch** (`#inside`: a photograph and the numbers from
`formula.js`) and **Questions** (`#faq`: fifteen answers in three groups).
Every answer shows in full without JS.

**The set** (styles.css 17f). `--stage-h` is its height, `--t` and `--b`
what the nav and the ruler take of it; everything on it, the 3D camera
included, keeps to the frame between them. The nav is clear over the set
and turns into its chalk bar once chalk is about to pass under it.

**The accent** (styles.css 17f). `<body data-sku="mint|cherry">` is the
flavor most of the box is in (13d sets it; packs are 1, 3 or 5 tins, so
there is never a tie; mint without JS, and an inline script right after
`<body>` sets it from the URL before first paint). It sets the paper of the
set and `--sku-btn` / `--sku-btn-ink`, the solid color of every button and
selected edge:

| Flavor | Paper, lit to unlit | Buttons | White or chalk on it |
|---|---|---|---|
| Crispy Mint | `--mint-lit` over `--mint-panel` #173A66 | `--mint-deep` #173A66, white text | 7.2:1 where the light is brightest, 11.45:1 off it |
| Black Cherry | `--cherry-lit` over `--cherry` | `--cherry`, chalk text | 7.1:1 where the light is brightest, 9.43:1 off it |

This page is the one place with soft light and shadow (the papers, the lift
under the panel and its cards); the brand rules below hold everywhere else.
Colors change over 400ms once the page is live, so a flavor from the URL
lands without a fade. `[data-only="mint|cherry"]` shows only in that flavor,
and a lazy image hidden that way never loads.

**The buy box** (`.buy.order[data-order][data-buybox]`, main.js 13d,
styles.css 17f). The heading, four numbers (40mg caffeine, 55mg sodium, 0
nicotine, 0 sugar), then:

1. **Flavor.** Crispy Mint | Black Cherry, and from 3 tins **Mix both**. A
   flavor puts every tin in it, and its tin turns. Mix both opens the mixer
   under the row, a [− n +] stepper a flavor, and splits the pack toward the
   lead flavor (5 is 3 + 2, 3 is 2 + 1). One more of one is one fewer of the
   other, so the counts always add up to the pack. Tracked as
   `flavor_changed` with `where: tile | mix | stepper`.
2. **Pack.** 1, 3 or 5 tins: the count, the price (the one-time price struck
   beside it on Subscribe), and "+ shipping" or "Free shipping". A little
   pile of bars in the order's own colors stands in the corner. Changing the
   pack keeps the split's shape.
3. **Plan** (3 and 5 tins). One time | Subscribe (with what it saves);
   Subscribe opens how often (`FREQUENCIES_MONTHS`, the best fit picked,
   with what that comes to a day) and, on 5 tins, the free tin in box 2 and
   its flavor. That defaults
   to the flavor with fewer tins and follows the mix until picked.

Then what the order comes to, the button (`SALES_OPEN` true) or the email
form alone (false), the renewal line with **Terms** (`renewText()`), and the
trust row. On a phone the bar at the foot of the screen (`#cta-bar`) keeps
the order in reach once the buy box is off screen; the flavor's name drops
out of it where it does not fit, and the tin beside it shows it.

Defaults: one tin of Crispy Mint, one time. 3 and 5 tins open on One time too.
Every price is authored in the HTML in that state, and without JS `:has()`
still swaps them when One time is picked.

**The gallery** (`.gal[data-gal]`, main.js 13f, styles.css 17g and 17h). Six
frames on the ruler, a labelled mark every five minutes:

| Mark | Frame | The tin | The words |
|---|---|---|---|
| 00:00 | Tin | the lead flavor's, in the air, a slow sway | the flavor's name behind it, as wide as the set |
| 05:00 | Open | the lid lifts off 18 pouches and turns to face you | 18 pouches a tin |
| 10:00 | Pouch | one pouch comes out, close up | caffeine, sodium, chloride and magnesium, with leaders that follow it as it turns |
| 15:00 | Use | the pouch goes small, top right; the set goes dark | a clock that runs to 25:00, and the three steps |
| 20:00 | Box | the visitor's own order as a stack, and the free tin beside it | how many tins and pouches, the mix, when it ships |
| 25:00 | Flavors | one tin of each, the set in half | both names, a Pick button each |

- **The ruler is time.** Click a mark, press and drag, or use ←/→, Home and
  End. Between marks the scene is in between: at 02:30 the lid is half up.
  Neighbours and anything inside 00:00-10:00 play through; longer jumps cut
  (the stage dips for 160ms, lands 1:30 short and eases in).
- **The stage is space.** A sideways drag turns what is on show, with a
  mouse and a finger alike. **A tin on its own, or a pouch, turns every way.
  A stack and the two flavors stand on turntables: sideways only, and they
  never tip.** A flick runs on for about half a turn at most, and 6.5s after
  the last touch it turns back to its front. On a phone a drag that starts
  up or down scrolls the page, and a tap does nothing; with a mouse a click
  goes on a frame.
- **The stack fills the frame.** It stands in the middle and is as large as
  the frame's height, or width, lets it be, at any number of tins and with
  the free tin or without (stage.js `boxView()`).
- **The buy box moves it.** A flavor pick spins the tin and swaps the print
  half way round. A change of mix, pack, plan or free tin glides to Box,
  where the stack shows it: tins drop on or lift off, one turns to its new
  flavor. It glides only while about half the stage is on screen.
- **Once a session:** a peek (the lid cracks open; on a touch screen a small
  turn of the tin instead) and a "Drag to turn" pill.
- Each settled frame reports `gallery_slide` `{slide, name, via}`.

**Without 3D** (no JS, no WebGL2, Save-Data, a 2g connection, a software-only
GPU, `?no3d`, or if anything fails) the frames are a native scroll-snap
strip of stills from the same scene (`open-*`, `pouch-*`, `poster-*`), Box
is drawn from the posters, and the ruler follows the scroll. A lost WebGL
context puts the strip back on the same frame.

### The 3D stage

The tin is a model of the real can, measured from photographs of a blank one
and from the label file, and lit like a product shot. The label file
(`ZELYTE_LABELS_v16.pdf`) gives 70 x 25 mm for the can, 60 mm for the round
labels and 230 x 18 mm for the side one; the pouch (about 36 x 14 mm, 4 to
5 mm thick) is an estimate from the photographs.

- **The model** (`tools/3d/model/`, Blender). The can with its lid seam,
  finger notch, ribs and the dimple underneath; six pouches filled and sealed
  as cloth, then dropped into the can as solid bodies until they settle, 17
  in the pile and one that comes out.
- **The light** (`src/studio.js`). For every point of the model Blender works
  out how it answers light from all round, with the lid on and off: nine
  numbers a point (spherical harmonics), so the soft shading inside the can,
  under the lid and between the pouches is real bounced light and costs the
  phone almost nothing. The reflections are worked out live, from softboxes
  as area lights (LTC). They stand still while the tin turns, so they slide
  over it as they would in the hand. The paper's own color comes back off
  the shaded sides.
- **The finishes.** Moulded plastic; matte film with a faint ripple; and on
  the front label **the bolt, matte with a gloss varnish over it**, which
  flares as it turns through the light (`bolt.webp`: the distance to its
  outline, so its edge stays sharp at any size). The pouch cloth is thin and
  lets light through.
- **The film** (`src/film.js`). A finished frame is 40 exposures added up,
  each from a slightly different spot on the lens, so edges are clean and
  what is off the focus falls soft. While something moves a frame is a few
  exposures at the size the device can keep up with (`src/pace.js`);
  when it stops the picture sharpens over about half a second, at up to 3
  pixels a point on a phone, and then nothing is drawn at all. Testing on a
  Mac hides two things: Safari reports four cores on every iPhone (a Mac
  says eight), so cores alone never mark a phone as slow; and its frames
  come unevenly, so the pace is the best run of eight, not the shortest gap.
- **Loading.** Nothing 3D loads before the page's `load` event and an idle
  moment, and only on a real GPU. main.js adds `assets/3d/zelyte-3d.js` as a
  `<script type="module">` (main.js stays ES5). The first frame waits for the
  lead flavor's two front labels; the other frames are made ready in idle
  time, so the lid's first lift does not stumble.
- **The hand-over.** 00:00's poster is the stage's own first frame, placed by
  the camera's rule (`--g3-fit`, `--g3-x`, `--g3-y` on `.gal__tins`, which
  stage.js reads too), so 3D takes over on the same pixels: within one
  screen pixel at 1440x900 and 390x844, both flavors.
- **Out of sight.** Scrolled away, covered by the buy sheet or in a tab
  behind, the stage draws nothing and its clock stands still (stage.js
  `look()`, `time()`), so a throw or the turn home goes on when it is back in
  view. Whatever moves by itself must go by `time()`, never the wall clock.
- **Reduced motion:** no sway, peek or spin; jumps are instant.

Over the wire, measured from the files (brotli for code and model):

| File | Raw | Sent | When |
|---|---|---|---|
| poster-mint / poster-cherry | 69 / 68 KB | the same | with the page |
| zelyte-3d.js (three r187, GLTFLoader, meshopt decoder, the stage, the floating tins) | 722 KB | 198 KB | after load, on idle |
| tin.glb | 605 KB | 443 KB | then |
| lead flavor's lid and side labels, bolt, cloth, peel | 149 KB | the same | then, first frame |
| its bottom label, the other flavor | 340 KB | the same | on idle after the first frame |

**The photographs** (`assets/img/shop-use-*.webp`, `shop-pouch*.webp`) are
path traced in Blender from the same model and labels
(`model/photos.py`), so what is lower on the page is the same tin. The lid
leans on the base there; it is set by hand to clear the rim (by 0.09 mm), so
move it with care: a lid that dips into the rim looks cut off.

**The homepage's tins** (`src/float.js`, driven by main.js 6e). Every
`<img data-tin="mint|cherry">` on `index.html` is a still first and becomes
the real tin once the page has loaded, on the same pixels and at the same
size: the hero's, and the one on each flavor's tile. They drift slowly, turn
a little as the page scrolls, and a tile's tin turns to the pointer. The
hero's can be taken hold of and turned (a finger that starts up or down
scrolls the page) and goes home after five seconds. `data-paper` is the color
a tin is lit on where that is not the tile's own: the hero's is dark, like
the black cards a photographer puts beside a white tin on a white page.

- One WebGL canvas, which is never in the page, draws all three and each is
  copied to a plain canvas over its picture. The model is `tin-shut.glb`: 221
  KB, 139 KB sent. The back label is fetched when the hero's tin is first
  taken hold of.
- **Nothing runs that cannot be seen.** A tin is drawn only while at least a
  fifth of it is on screen, is not under another card (main.js 7
  `showing()`; an observer alone calls a covered card visible), the menu and
  the popup are shut and the tab is in front. When none is, there is no loop
  and no timer. A drift too small to see is not drawn either.
- The stills stay, and nothing 3D is fetched, with reduced motion, `?no3d`,
  Save-Data, 2g or no real GPU. If the graphics card is taken away they come
  back.

**Rebuilding.** Node 22+, from `tools/3d` (`npm install` there on a new
machine; every version is pinned). Blender 5 only for the first group.

```
model/run.sh           the tin from nothing, about ten minutes (run.sh light:
                       only its light; run.sh photos: only the photographs)
node photos.mjs        the photographs -> assets/img/ (run.sh photos ends with it)
node pack.mjs          model/tin.raw.br -> assets/3d/tin.glb and tin-shut.glb
node maps.mjs          art/ (the label file at full size) -> the label maps
node tables.mjs        studio/*.json -> src/data.js, the lights
node build.mjs         src/ -> assets/3d/zelyte-3d.js
node posters.mjs       the stills of both pages -> assets/3d/ and assets/img/
                       (needs Chrome; the same files every time)
node check.mjs         size, 18 pouches, the take forwards = backwards, every
                       picture's size, that the bundle is up to date, weight
```

After any change to the tin, the labels, the light or the poses: build, then
posters, or the hand-over shows a jump. `node serve.mjs` serves the site on
http://127.0.0.1:8090, and `tools/3d/dev.html` there is the bench. A new
label: replace the pictures in `art/`, then maps, posters and `run.sh photos`.

The six label pictures in `art/` (`{mint,cherry}-{front,side,back}.webp`) are
not in git, because this repository is public and they are print size. They
are the label file as pictures: each round label 60 mm across at 4096 px, the
side label 230 x 18 mm at 8192 px. The site only needs what `maps.mjs` makes
from them.

`model/studio_env.py` made `studio/env.json` from Poly Haven's
`studio_small_09` (CC0). The room file is not kept here; put it in
`model/work/dl/` to run that script again. `kit/` and `src/rig.js` belong to
the first tin; nothing uses them now.

**URL.** `?pack=3|5&plan=sub|once&every=1|2|3&mint=N&cherry=N&bonus=mint|cherry`.
`?flavor=crispy-mint|black-cherry` (also `mint|cherry`) puts every tin in
that flavor when no counts are given. Anything invalid falls back to the
defaults (`plan=one` from old links still works; mint/cherry must add up to
the pack, or one of them alone fills the other). The URL follows every
change with `history.replaceState` (it never writes `flavor`), so a copied
link reopens the same order; `bonus` is read on any order but written back
only on a 5-tin subscription.

Every price, saving and hint is worked out in `main.js` 13c from
`config.js`; change a price there and every number follows.
`scripts/test-offer.mjs` pins the hints, best fit, savings, per-tin and
per-pouch prices ($0.61 / $0.54 / $0.56 / $0.47), the free tin, the shipping
rule and the renewal text. The homepage pack cards use the same
`paintPack()`, so they show the same strikes, savings and per-tin lines (the
"Free shipping" chip on 5 tins only).

**Comparison** (homepage `#compare`, after the founder; main.js 13e,
styles.css 22e). "One pouch does both.": a line ("Caffeine and electrolytes
together, 18 pouches a tin."), the date checked, one table of ZELYTE against
ZALT, Wip and Ultra, and a closed "Sources". Four rows: both in one pouch,
electrolytes (a count of types, never milligrams), caffeine per pouch, and
pouches per tin. Below 768 each row is a tile.

**No price is compared, for any brand** (decided December 23, 2026). The
card used to end on price per pouch, with a Subscribe / Buy once pill and
"How we priced this"; on that row Wip was $0.38 against ZELYTE's $0.47.
These are different products (Wip has no electrolytes and 100 or 200 mg of
caffeine a pouch), so a pouch of one is not a pouch of another. The row is
gone for every brand rather than for the one it flattered least.
`compareRows()`, main.js 12b and the price fields in `competitors.js` went
with it. Do not put a price back for one brand without all of them.

No fact is typed into the markup. Competitors live in **`competitors.js`**
(loaded on index.html only): `both`, `caffeine`, `electrolyteTypes`,
`perCan`, `url`. ZELYTE comes from `formula.js` (`perTin`, `caffeine.mg`,
`dose.range`, and the `electrolytes.types` token).
`scripts/test-compare.mjs` pins the rows and that no price is shown.
Checked Dec 8, 2026; recheck on each brand's page and update `checked` in
`competitors.js` before changing a fact. Sources:
[tryzalt.com](https://tryzalt.com/products/v2-zalt-5-pack),
[wip.com](https://wip.com/products/assorted-pack),
[takeultra.com](https://takeultra.com/products/energy-pouches). All four
are sugar-free and nicotine-free.

**While `SALES_OPEN` is false** the buy box's email form used to reserve
the order (it now saves the email, the flavor and the source only; see
"Pre-orders" above). The columns it wrote, still in `launch_signups`:

| Column | Example |
|---|---|
| `source` | `order:5:mint3-cherry2:sub:2:bonus-cherry` |
| `flavor` | the majority flavor, `crispy-mint` or `black-cherry` (there is no tie with 3 or 5 tins) |
| `pack`, `plan`, `every_months` | `elite`, `sub`, `2` (null for once) |
| `mint_qty`, `cherry_qty` | `3`, `2` |
| `bonus_flavor` | `cherry` (the free tin; null unless 5 tins + Subscribe) |
| `page` | `/shop.html` |
| `cart_url` | `https://www.takezelyte.com/shop.html?pack=5&plan=sub&every=2&mint=3&cherry=2&bonus=cherry` (reopens this order in the buy box) |
| `selected_at` | ISO timestamp |

The columns come from `sql/launch_signups_order.sql`. Until it has run,
PostgREST rejects the unknown columns (PGRST204 / 42703) and the site retries
once with `email`, `flavor` and `source` only, so signups never break. A
repeat address (23505) counts as success and keeps its first row. The
confirmation is inline: "You're on the list. We'll email you when your box
is ready." The Klaviyo sync passes the order on as `order_tins`,
`order_plan`, `order_every_months`, `order_mint`, `order_cherry`, `order_bonus` and
`cart_url` (https only), so the launch email can link `{{ person.cart_url }}`.

**With `SALES_OPEN` true** the form gives way to the Subscribe / Buy button,
which dispatches `zelyte:checkout` with the pack, plan, frequency and mix;
section 13c opens its pack sheet and goes on to Shopify with the selling
plan for that pack and frequency.

**Tracking.** `track(event, data)` (main.js section 1) uses gtag, Plausible
or Vercel's `va` if the page has one, otherwise pushes to
`window.dataLayer`; on localhost it also logs to the console. No analytics
script is loaded today. Events: `pack_selected`, `plan_selected`,
`frequency_selected`, `flavor_changed`, `bonus_flavor_selected` (visitor actions only),
`gallery_slide` (`{slide, name, via}`; `via`: scroll, mark, key, scrub,
drag, tap or order), `gallery_3d` (`{status: ready|fallback|lost|off, ms}`,
once a page), `gallery_turn` (`{slide}`, the first turn of the tin),
`cta_clicked` (`where`: order, bar,
nav or the section id) and `email_submitted`. Buy box events carry
`{pack, tins, plan, every, mint, cherry, bonus, shipping, total, page}`;
`bonus` is null unless 5 tins + Subscribe, and `flavor_changed` says where
it came from (`where`: stepper, tile, mix or gallery).
No event ever carries the email address.

Nav and footer are duplicated into each page rather than injected by JS — no
build step, and LCP and SEO stay intact without JavaScript. The nav is
Science, Questions (`/#faq`) and the CTA; the footer adds the policy links.

### The nav

`.nav` is a fixed, transparent shell; `.nav__inner` is the chalk pill inside
it. `main.js` measures the shell's height into `--nav-h`, which sets the
first card's top padding and every `[id]`'s `scroll-margin-top`. The pill is
4px + a 44px row (the tap-target floor) + 4px + its 1px borders = 54px. It
does not change size on scroll.

## The email list

The launch list runs on Supabase. Until `config.js` is filled in, the launch
form validates, shows its success state and logs to the console.

**Site accounts were removed in December 2026.** The six account pages and
`auth.js` are gone and their URLs redirect to `/`. The database is untouched:
`profiles`, the `handle_new_user()` trigger and every launch code still exist.
Members can no longer look their code up on the site, so send codes with
`scripts/export-launch-list.mjs` before launch. Confirmation and reset links
already in inboxes no longer work.

### Keys

`config.js` is the only file with credentials, and they are **committed on
purpose** — there is no build step, so there are no environment variables.

The **anon** key is safe to commit. It is a signed JWT asserting nothing but
`role: anon`; the two SQL files decide what that role may actually do. RLS is
the boundary, not the key.

The **service_role** key bypasses RLS entirely and must never appear in this
repository. Read the signup list with it from a terminal, never a browser.

### Setup, in order

1. **Settings → API** — copy the Project URL and the anon key into `config.js`.
2. **SQL Editor** — run `sql/launch_signups.sql`, then `sql/profiles.sql`.
   On a project where `launch_signups` already exists, also run
   `sql/launch_signups_flavor.sql` — `create table if not exists` will not add
   a column to a table that is already there, so the `flavor` column arrives
   only via that migration. Run it **before** deploying a `main.js` that sends
   `flavor`: PostgREST rejects the whole insert when the body names a column
   the table does not have, which takes the launch list down rather than
   degrading it.
   Then run `sql/launch_signups_order.sql` (the reserved order's columns,
   idempotent). The site works before it runs: it falls back to saving
   `email`, `flavor` and `source` only.
3. **Auth → Providers → Email** — confirmations **on**, minimum password
   length **8** (every password input carries `minlength="8"` to match).
4. **Auth → URL Configuration** — Site URL is the production domain; add
   `http://localhost:8080/**` and the Vercel domains to Redirect URLs.
5. **Auth → Emails → Templates** — rewrite two templates to use
   `{{ .TokenHash }}`:

   ```html
   <a href="{{ .SiteURL }}/welcome.html?token_hash={{ .TokenHash }}&type=signup">Confirm your email</a>
   <a href="{{ .SiteURL }}/reset.html?token_hash={{ .TokenHash }}&type=recovery">Set a new password</a>
   ```

   Not cosmetic. The default `{{ .ConfirmationURL }}` is redeemed by a **GET**,
   so any corporate link scanner burns it before the human clicks — the usual
   cause of "my link says it expired". A `token_hash` is only redeemable by a
   POST. It also sidesteps PKCE entirely: a `?code=` link needs the
   `code_verifier` that `supabase-js` stores at sign-up, and we do not ship
   `supabase-js`.
6. **Custom SMTP.** The built-in sender is capped near two emails an hour.
   Without this, signups look like they worked and no mail ever arrives.

`{{ .SiteURL }}` always points at production, so test emails do too. Do not
flip Site URL back and forth — the token does not encode a host, so just edit
the emailed link's origin to `localhost:8080`.

### The waitlist popup

`main.js` section 13b. The same launch-list ask as `#capture`, for the visitor
who leaves before scrolling that far, and (while `SALES_OPEN` is `false`) the
dialog every "Get early access" button opens, on every page, with the email
field focused (`openWaitlist()`, `source: 'cta'`). It is built in JS rather than authored
into eight files, so the copy lives in one place — and with JS off nothing
appears, which is right, because the form could not submit either.

**Which pages pop is decided by one attribute**: `data-waitlist-popup` on
`<body>`. `index` and `science` carry it. Nothing else does: the legal pages
and `404` have no reason to sell, and `waitlist-confirmed` is for people
already on the list. Its copy is the final sign-up's, word for word. Adding or removing a page is a one-attribute edit **in that page**,
not a hidden array in `main.js`.

**Triggers, first to fire wins** — the rest then detach, so it opens at most
once per page load:

| Trigger | Where |
|---|---|
| 5s timer | everywhere, from page load |
| Cursor leaves through the top edge | `(pointer: fine)` only |
| Hard upward scroll flick | coarse pointers — the thumb going for "back" |

**It will not open by itself** if the visitor already answered (a `zelyte.waitlist.popup`
key of `dismissed` or `signed` in `localStorage`), if the mobile menu is open,
or if any sign-up form (the hero's, `#signup`'s, the buy box's) is already on
screen — no stacking an ask on an ask. A button always opens it. The
`signed` flag is written by **every** successful signup, inline or popup, so
someone who joined from `#signup` is never popped at afterwards. Every
`localStorage` touch is wrapped in `try/catch`: Safari in private mode throws,
and storage must not take the form down with it.

To see it again while working: `localStorage.removeItem('zelyte.waitlist.popup')`.

### Flavor preference

The sign-up and popup no longer ask for a flavor, so new rows in
`launch_signups` have `flavor` null. The column stays nullable, so this needs
no migration.

### What the schema guarantees

`sql/profiles.sql` gives every account a `signup_no` from a sequence and a
unique `ZLT15-XXXXXX` launch code, both created by a trigger on `auth.users`
that also mirrors the address into `launch_signups` — one marketing list.

RLS restricts a signed-in user to their own row. RLS is row-level and **cannot
protect columns**, so the fence on `signup_no` and `launch_code` is a column
`GRANT`: only `full_name`, `flavor` and `marketing_opt_in` are writable. Never
run `grant all on all tables in schema public to authenticated` on this
project — it is a common copy-paste and it would let anyone mint their own
launch code.

Read `sql/profiles.sql` before editing `handle_new_user()`. If that function
raises, GoTrue rolls the whole signup back and the user sees "Database error
saving new user" with no account created.

### Verifying RLS

```bash
curl -s "$URL/rest/v1/launch_signups?select=email" -H "apikey: $ANON" -H "Authorization: Bearer $ANON"
```

Passes on `[]` — and only proves anything once the table has rows, because an
empty table returns `[]` too. `anon` keeps the table-level SELECT grant, so
this is a 200 with zero rows surviving RLS, not a 403. `profiles` fails
differently: `42501 permission denied`, because the grant itself was revoked.

## Commerce

The custom pack builder sends the selected flavor mix to Shopify's Storefront
Cart API (`2026-07`), creates a new cart with `cartCreate`, and follows the
returned `checkoutUrl`. There is no Shopify Buy Button embed. Shopify owns
checkout, payment, order records, shipping charges and fulfillment. Monthly
renewals require a separately configured subscription app and selling plans.

```
Custom pack builder → cartCreate → Shopify checkout → Shopify order
                      variant + quantity
                      + sellingPlanId for a monthly subscription
Site account → separate Shopify customer account for order management
Launch list → Supabase → configured Klaviyo webhook/integration
```

### Current setup status

`SALES_OPEN` remains `false` and the Shopify storefront password remains on, so
public sales are closed (see **Deployment** for the two gates). Shopify
products and subscription settings are saved.

- Pro Pack (3 tins), product `15409372594543`, has four flavor-mix variants at
  $33. Elite Pack (5 tins), product `15409374134639`, has six variants at $50.
  All ten variants are published to Headless and available for sale.
  Inventory is untracked, following the existing plan; physical inventory
  and product weights still need operational verification before launch.
- The owner approved and installed Shopify Headless and Subscriptions.
  Headless storefront `394934` uses a public client-side token with product,
  selling-plan and cart access only. Customer, content and other optional
  permissions were disabled. No private token was added to browser code.
- Monthly Pro plan `708485579119` applies $3 off ($30) to all four variants.
  Monthly Elite plan `708485611887` applies $5 off ($45) to all six variants.
  **Out of date (December 8, 2026):** the site now sells Pro at $29 and Elite
  at $42 on Subscribe, at every frequency, with no first-cycle discount (see
  `config.js`). These two plans have to be changed in Shopify to match; the
  IDs stay the same and sit in the monthly slot of `SHOP.SELLING_PLAN`.
  Both recur every month with no fixed end. The 2- and 3-month plans do
  not exist yet (see **Remaining launch checks**).
- Customer subscription management is enabled. The account menu has a
  Subscriptions link, the thank-you page has a management link, and Orders
  and Order status have a management action. On October 7 a real subscribed
  test customer verified email-code login, the correct order/mix/price, and
  skip, pause, resume and cancel. Address and payment-method changes were not
  exercised.
- All 20 live anonymous API carts passed checks for exact variant, quantity one,
  selling plan, currency and subtotals ($33/$30 Pro; $50/$45 Elite). No buyer
  identity, address, order or payment was submitted. Shopify marks subtotals
  estimated; shipping and tax remain checkout-level checks.
- Browser test orders, October 7, in Shopify Payments test mode with
  Shopify's published test cards (no real card charged). The store password
  was entered in the test browser; storefront protection stays on.
  - Pro monthly, 2 Crispy Mint / 1 Black Cherry: order #1001, $30 + $8
    Standard = $38. A declined card showed the expected error and the retry
    completed the same checkout.
  - Elite one-time, 3 Crispy Mint / 2 Black Cherry: order #1002, $50 + $15
    Express = $65 (Standard was $58).
  - Admin timelines show both confirmation emails sent; inbox receipt and
    contents are not yet confirmed by the owner.
  - Both orders and the test subscription were canceled; simulated refunds
    last showed pending. Test mode was turned **off** again afterwards.
  - The other combinations were verified as API carts, not completed orders.
- Shopify Payments was verified on October 7, 2026 as **Accepting payments**
  and **Receiving payouts**. Real settlement, launch discounts and Klaviyo
  flows still need verification.
- Saved Shopify shipping remains $8 Standard, free at $70+, and $15 Express.
  No shipping rates were changed; the old unsaved flat-$5 draft was discarded.
  Website copy now says shipping is shown at checkout and identifies the
  recurring shipping charge for subscriptions without promising a fresh
  carrier quote at every renewal.
- The owner will fulfill orders and has no tin or packaging samples yet.
  The observed default Sample box is 8.6 × 5.4 × 1.6 inches with a 0 lb empty
  weight. The checked Pro 3-mint variant `67686179602799` has a 0.0 lb product
  weight, no packed size, and uses that default box when shipped alone.
  Those are placeholders, not measurements; other variant weights have not
  been established by this check. Accurate carrier rates remain pending.
- Validation: 23 project tests (11 checkout, 12 mocked email webhook), five
  independent verifier tests, the 20 real carts and the two test orders above.
  No real charge, scheduled renewal, fulfillment or live discount redemption
  has been tested.

### Shopify settings that match the offer (December 11, 2026)

- **Selling plans** (Shopify Subscriptions app): Pro Pack $4 off ($29) and
  Elite Pack $8 off ($42), each every 1, 2 or 3 months. All six IDs are in
  `config.js` `SHOP.SELLING_PLAN`.
- **Shipping** (Markets > United States > Standard): $4.99, free from $35.
  Every 3-tin order is at most $33 and every 5-tin order at least $37.80 (with
  a 10% launch code), so 3 tins pay $4.99 and 5 tins ship free. Two 3-tin packs
  in one order also ship free. Express stays $15.
- **Free tin in box 2.** On a 5-tin subscription the checkout line carries a
  hidden property `_free_tin_flavor` ("Crispy Mint" / "Black Cherry"). The
  Shopify Flow workflow "Tag ZELYTE Elite Pack orders and customers" (Order
  created) gives the customer the tag `free-tin-pending-mint|cherry` on the
  first order. On their next Elite Pack order (box 2) it tags the order
  `FREE TIN - Crispy Mint|Black Cherry`, swaps the customer tag for
  `free-tin-sent`, and the packer adds one tin of that flavor. One free tin per
  customer, ever.

### Configuration and ownership

`config.js` contains the Shopify API domain, ten mix-to-variant mappings, and
one selling-plan ID per pack per frequency (only the monthly ones are filled
in today). `SHOP.STOREFRONT_TOKEN`, when supplied,
must be a **public Storefront access token**. Never put an Admin access token,
private Storefront token, app client secret or Supabase service-role key in
browser files. Browser configuration is public.

`main.js` section 13c owns the custom sheet and `cartCreate` request. The client
sends only the selected product variant, quantity and optional selling plan;
it does not automatically transfer the site member's email or Supabase user
ID to Shopify. Shopify asks the buyer for the checkout information it needs.
The site account and Shopify customer account remain separate.

| Pack | One-time price | Configured monthly price | Monthly discount |
|---|---:|---:|---:|
| Pro — 3 tins | $33 | $30 (site: $29) | $3 (site: $4) from the one-time price |
| Elite — 5 tins | $50 | $45 (site: $42) | $5 (site: $8) |

Shopify is authoritative for charged prices. `SHOP_PRICES` and the four bundle
sections are display copy and must agree with Shopify. The site shows no
compare-at price: if Elite still has a $55 compare-at price in Shopify,
remove it so checkout does not show a crossed-out price either.

Shipping charges are owned by Shopify; the website displays no fixed rate.
The recommended final setup is Shopify's native USPS Ground Advantage and
Priority Mail rates, with no markup or free-shipping threshold, after actual
product weights and package dimensions/empty weights are measured. This is a
recommendation, not an active configuration. Until then, saved Shopify rates
remain unchanged. Verify checkout rates and subscription recurring shipping
charges separately; do not assume carrier prices are requoted at each renewal.
Confirm coverage, tax and dispatch timing before opening orders.

### Remaining launch checks

1. Re-run the buyer journey on www.takezelyte.com at launch (see
   **Deployment**). Pro monthly and Elite one-time completed as test orders
   locally; all 20 combinations passed API cart checks. Keep storefront
   protection and `SALES_OPEN: false` until launch is intended.
2. Obtain samples and measure actual product weights, package dimensions and
   empty package weights for the packs. Replace placeholder shipping data,
   configure and verify the recommended USPS rates, and confirm coverage
   and tax setup. The existing $8/free-at-$70 Standard and $15 Express rates
   remain saved until that setup is ready; no flat-$5 change is pending.
3. Test orders, shipping totals and portal skip/pause/resume/cancel passed on
   October 7. Still open: inbox receipt contents, a real fulfillment with
   label and tracking, a scheduled monthly renewal (and its payment-failure
   path), real refund settlement, and address/payment-method changes in the
   portal.
4. Privacy copy now describes Shopify checkout/customer accounts, the
   separate Supabase site account, storage and the conditional Klaviyo
   integration. Verify deployed provider settings and existing policy
   commitments before launch. Shopify order status is the source of truth
   for payment; simply loading `success.html` does not verify a paid order.
5. Configure and test advertised launch discounts. The intended
   `scripts/sync-launch-codes.mjs` behavior is 10% off, one use per code and
   subscription discount on the first payment only. Codes are not locked to
   a Shopify customer (`context: ALL`): whoever enters a code first uses it.
   On October 7 the owner chose to say so in `terms.html` §07 rather than
   build account-specific codes. The script sets no end date yet; add
   `endsAt` once the campaign end date is known, since §07 says codes expire
   with the campaign. The site displays the code; buyers must enter it at
   Shopify checkout. Keep Admin credentials in the local/server environment,
   never in browser files.
6. Verify any intended Shopify/Klaviyo integration, Supabase launch-list
   webhook and transactional account-email provider. Source files alone do
   not establish that order events or marketing messages are working.
7. **Subscription offer (Shopify + the subscriptions app).**
   - Create 2-month and 3-month selling plans for both packs and paste their
     IDs into `SHOP.SELLING_PLAN` (the `''` slots marked TODO). The default
     on the site is every 2 months, which cannot check out until then.
   - Every plan at $29 (3 tins) / $42 (5 tins), the same at every frequency,
     with no first-cycle discount. Remove any $36 first-order discount.
   - Free tin, 5-tin subscriptions only: one extra tin in **box 2** (the
     first renewal), not the first order, in the flavor the customer picked
     (`bonus_flavor` / `order_bonus`, `&bonus=` on the cart URL). Needs an app
     rule or a $0 tin variant added to the second delivery; 3-tin
     subscriptions get none.
   - Founding price lock: no automatic price increases for existing
     subscribers.
   - Turn on skip **and swap** (flavor change) in the customer portal; the
     site promises both.
   - Shipping: free on every 5-tin order (one time and every renewal);
     $4.99 on every 3-tin order, subscriptions and their renewals included.
   - Run `sql/launch_signups_order.sql`; use `{{ person.cart_url }}` in the
     launch email.
   - `terms.html` §05 still describes the old $30/$45 monthly plans. It is
     legal text and was left alone; update it (prices, frequencies, the
     box-2 free tin, free shipping on 5 tins) before launch.
8. Verify production launch gating. `SALES_OPEN: false` closes the pack
   builder and checkout on every host, localhost and previews included;
   there are no host overrides. After the remaining checks pass and the owner
   authorizes public launch, follow **Opening sales** below.

The server-side Klaviyo webhook uses `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY`, `KLAVIYO_PRIVATE_KEY`, `KLAVIYO_LIST_ID` and
`SYNC_WEBHOOK_SECRET`. The launch-code script separately uses Shopify Admin
credentials; none of those private values belong in `config.js`.

### Deployment

Vercel project `new-zelyte-website`. **Production deploys only from GitHub
pushes to `new-site`**; any other pushed branch gets an SSO-protected preview
at `new-zelyte-website-git-<branch>-hudsons-projects-3b80eb70.vercel.app`.
`www.takezelyte.com` is the production domain and the apex 308-redirects to
it, so a release never needs a DNS change. There is no build step;
`.vercelignore` keeps `scripts/`, `sql/` and `.env*` off the site.

Two independent gates keep sales closed:

| Gate | Where | Closed means |
|---|---|---|
| Site | `SALES_OPEN` in `config.js` | Pack buttons follow `CTA_HREF` instead of opening the pack builder |
| Shopify | Storefront password (Online Store → Preferences) | `cartCreate` works, but an anonymous buyer's checkout shows "Opening soon" |

`SALES_OPEN` is the only site switch. To test the pack builder before
launch, flip it to `true` in a local working copy only — never commit it.

Deploying the integration changes neither gate. To check a release with
sales closed: `/config.js` serves the `SHOP` block with `SALES_OPEN: false`,
the pack buttons still go to `CTA_HREF`, a `cartCreate` run from the
www console returns a `checkoutUrl` that shows "Opening soon" in a private
window, and an unauthenticated `POST /api/klaviyo-sync` returns 403.

**Opening sales**, only on the owner's go: remove the storefront password
first, then commit `SALES_OPEN: true` (the button label follows it) to
`new-site`. On www, in a private window, prove the journey: choose a mix,
reach checkout with the exact variant and plan, complete one monthly and one
one-time order, then manage both from the Shopify account link.

**Rollback.** Before launch: Vercel Instant Rollback to the previous
production deployment, then `git revert` on `new-site` and undo the rollback
so domains auto-assign again. After launch, fastest first: turn the storefront
password back on (closes checkout at once), then set `SALES_OPEN: false` or roll
back. Orders already placed stay in Shopify for manual cancellation or refund.

### Local journey QA — October 7, 2026

- `node --test scripts/test-shopify-checkout.mjs` passes all 15 checkout tests
  against mocked Shopify responses, including all 20 pack/mode combinations,
  duplicate clicks, timeouts, mismatched carts and back-navigation cleanup.
- Syntax checks passed for all 12 JavaScript/ES-module files, including
  the new webhook test file. Local references and cross-page fragments in 20
  HTML pages passed; eight JSON-LD blocks parsed, including 14 FAQ questions.
  These checks do not verify remote links, layout, payment or email delivery.
- Isolated tests reproduced two webhook defects: a missing/failed account
  profile lookup could subscribe without confirmed consent, and a Klaviyo
  rejection could still receive HTTP 200 from the webhook. The local fixes
  now require explicit account consent and return HTTP 503 on lookup,
  provider or required-configuration failure. Error logs omit recipient
  addresses, credentials and provider response bodies.
- `node --test scripts/test-klaviyo-sync.mjs` passes 13 tests with every fetch
  mocked and synthetic configuration. These cover consent, rejected/network
  requests, missing configuration, webhook authentication, log redaction and
  the reserved-order properties (`cart_url` passes only as https).
  No live profile, subscription or email was created by these tests.
- Account opt-out propagation remains unimplemented: the preference saves to
  `profiles`, while the current documented webhook listens only to
  `launch_signups` INSERT. Before enabling this marketing workflow, separately
  configure and test a `profiles` UPDATE handler that re-reads current consent
  and applies the intended unsubscribe action. Klaviyo's unsubscribe endpoint
  can affect global email consent for profiles outside a specified list; verify
  the desired scope/list membership instead of treating list removal as consent
  withdrawal. Reference: [Klaviyo unsubscribe API](https://developers.klaviyo.com/en/reference/bulk_unsubscribe_profiles).
- HTTP 503 makes failed deliveries visible; it does not itself establish a
  Supabase retry queue. Configure monitoring and retry/replay, and verify the
  deployed webhook, current Klaviyo API revision, actual opt-in/opt-out behavior,
  signup confirmation, password recovery and Shopify transactional messages.
  The source code and mocked tests do not prove those external systems work.

## Brand system

Seven colors in `:root` (chalk, asphalt, iron, frost, white, mint, cherry)
and two more blues, decided December 14, 2026:

| Token | Value | Where | Contrast |
|---|---|---|---|
| `--blue` (Zelyte blue) | #1A6FD6 | "Get early access" in the navbar, the hero, the phone sticky bar and the phone menu; the homepage's 40mg tile | white on it 4.90:1 (chalk only 4.09:1, so type on it is white) |
| `--navy` | #173A66 | the homepage's How to use it card; small links on light (underlined); as `--mint-panel` / `--mint-deep`, Crispy Mint's fills and buttons | white 11.45:1, chalk 9.56:1, on chalk 9.56:1 |
| `--mint` (tin blue) | #4E8FD6 | the tin's printed blue: the homepage timer clock and bar, and small links on black (the footer, the signup box) | 5.71:1 on asphalt, 3.39:1 on navy (large type only); never small type on light (2.82:1 on chalk) |

The blue CTAs hover to navy (white on it); on the black phone menu, to
white with blue type. The product page keeps its outline nav button and
its flavor-colored buy button. There is no electric blue (the old
`--voltage`, #2447F5): every other button, focus ring and highlight that
used it is asphalt, and on dark cards the button turns over to chalk with
asphalt type. Button hover is iron (chalk on iron 7.58:1). Two derived
hairline tokens carry `--iron` and `--frost` at alpha; same colors, not new
ones. No gradients, shadows, glows, or blur anywhere, with one exception:

**The product page has light** (`shop.html`; styles.css 17f-17h, decided
December 14, 2026). Its sets are lit like a studio (a soft spot high in
the middle, the floor falling away, a faint vignette and grain), and what
you can choose from sits on the sheet: cards rest on a soft shadow and lift
on hover, the chosen card glows in the flavor accent, and the segmented
track is recessed under a raised thumb. The buy button stays flat: the
accent, asphalt on hover. All of it is white or asphalt (or the accent) at
alpha, in three tokens (`--lift-1`, `--lift-2`, `--glow`); no new colors,
no blur. Every other page stays flat.

- **Display** — Archivo Black, headlines only, all caps, `-0.03em`, `0.95`
- **Body** — Barlow 400/500/600, sentence case, `1.5`, max `68ch`
- **Data** — JetBrains Mono, uppercase, `+0.05em`

### The Strike

Traced from `NEWZELYTEICON-1.png` to a 31-point path, verified at **IoU 0.992**
against the source. `viewBox="0 0 552 754"`, aspect `0.7321`.

`ZELYTE INC./Z LOGO/zelyte-3d-logo.html` describes the mark as four separate
pieces with gaps. That is an **older stylization** — the current PNG is one
solid connected shape. The traced path is the correct one.

### The lockup

One custom property, `--cap`, drives everything:

| | |
|---|---|
| icon height | `1.757 × cap` |
| icon below baseline | `0.571 × cap` |
| gap icon → text | `0.171 × cap` |
| wordmark size | `cap / 0.688` |

`0.688` is Archivo Black's real `sCapHeight/unitsPerEm`, read from the font.
The icon overshoots the caps by `0.186` above and `0.571` below. **That
overshoot is the brand — do not "fix" it.** Never letter-space the wordmark.

The **nav** uses `.lockup--word` (wordmark alone). The **footer** keeps the
full icon + wordmark, so the measured geometry still ships.

## Layout and motion

Every section is a rounded card on black. On the homepage the eight cards are
siblings inside `.stack` (chalk, asphalt and one navy), and each is at least one
screen tall from 768px up (below that, sized to its content).

**Reveal underneath.** Earlier cards paint above later ones (`main.js`
section 7 sets the z-index). From 768px up, a card that fits the viewport
gets `.is-pin` (`position: sticky; bottom: 0`): it waits underneath, filling
the screen, while the card before it scrolls up and away, so it is uncovered
from the bottom of the screen up. Nothing ever covers the card being read. A card taller than the viewport (questions) is
not pinned and scrolls normally; below 768 nothing is pinned and the page
scrolls plainly. Section 7 decides this on load, on resize and when a card
changes size, never on scroll. There is no spacer height and scrolling is
native (no snap, no wheel or touch handlers). A pinned card carries
`.is-waiting`, which clips it, until the card before it starts to leave, so it
never shows through unrelated gaps; that is decided on scroll from cached
tops. Its reveal fade runs when it stops waiting. It stays in the tab order:
focusing into it, a link to it, or a page load with its `#hash` scrolls to
where it really starts. Without JS nothing sticks.

**The scroll hub.** `main.js` section 7 owns the page's one scroll listener
(passive, at most one `requestAnimationFrame` per frame) and hands
`pageYOffset` to whatever registers with `onFrame()`: the waiting cards, the
timer, the pouches and the 3D tins.

**The pouches** (section 6c) are the old hero orbit, ported: the same image
and five rings, frozen around the tin. They move only while the page scrolls,
each along its own direction, distance and turn, scaled by how far the hero
has scrolled away; transform only, only while the hero is on screen. Pouches
that would land off the card are not built (23 at 1440, 28 at 1024, 43 at
768). Below 768 nothing is built, so phones never request the image.

**The two flavors** (#packs) is the second card, on black: the heading
"Two flavors." and two tiles, Crispy Mint in navy and Black Cherry in
cherry, each linking to the shop with its flavor chosen. From 768 up the
tiles take all the height left under the heading and each tin fills its
tile's spare height (`object-fit: contain`, up to 460px), so the card is
exactly one screen and always pins: the hero slides away to uncover it.
A phone on its side (768 up, at most 560 tall) has no spare height, so there
each tin stands beside its words. No prices or packs on the homepage; those
are on `shop.html`.

**How to use it** is a navy card (the one card that is not chalk or asphalt):
the three steps on one full-width 00:00-25:00 ruler, with a tin-blue mono
clock beside the heading and a tin-blue bar. Its type is large on purpose
(steps up to 30px, step numbers 34px, the note 24px, the ruler labels 17px,
the middle one chalk) and still fits one screen at 1280x720. The clock and the bar (section 6b) count
00:00 to 25:00 over six seconds the first time half of the ruler can be seen
(not while its card waits underneath), once; scrolled out of sight they are
done at once. They are authored at 25:00 with a full bar.

**The loader** (every page but the product page, every load and reload; main.js section 3,
styles.css section 07) is the one from the previous live site: blank asphalt,
the 3D Strike turns exactly once in 1.1s and lands where it started, the
overlay fades in 300ms and the page rises 14px. Then it is gone: the spin is
one Web Animation on `transform` (run by the compositor, so main-thread work
during page start-up cannot drop its frames) that ends at 360deg, and the
`#loader` node is removed after the fade, so nothing keeps animating
(`document.getAnimations()` is empty about half a second later). The waitlist
popup's 5-second timer starts after the reveal. Without JS the loader never
shows; if main.js fails to run, a one-shot CSS failsafe clears it at 3s.
The extrusion is a stack of flat slices, at most 0.75px apart (26 slices on
a phone, 39 at desktop size). At 12 slices the gaps showed as a striped,
flickering side wall whenever the mark turned edge-on (75-105 and
255-285 degrees): that was the "glitch".

**Reveals.** One fade per card as it arrives: opacity plus a 16px rise over
360ms, once (`.reveal`, styles.css section 20). Anything already on screen at
load appears at once.

**Reduced motion.** No animation and no transition anywhere; the pouches are
built and left still, and the timer shows 25:00. Cards still pin and wait,
which is native scrolling, not animation. There is no loader.

**The hero** follows the live site: the headline, then one mono line,
ELECTROLYTES AND CAFFEINE IN A POUCH., scrambled in once on load (section 6d;
the real text is in the HTML and in a hidden copy for screen readers), then
the one CTA. No sub line, price line or fact strip; the fact chips live in the
product page's buy box. Below 768 a small tin sits above the copy. 768-899: the
headline runs the full width and the tagline and CTA sit beside the tin. From
900 the copy column is 1.3fr to the tin's .7fr and the headline is
`5.16vw` / max `4.4rem`, one line each; the tin is `--tin-w`
(`clamp(220px, 33vw, 470px)`) and the pouches are sized from it.

**The reel** (unused since the flavor pages were retired, December 12, 2026; `main.js` 8b and
styles.css 18c are kept, gated on `#reel`, which no page has. Delete
them or bring it back.) A scroll-scrubbed clip: one tin, 18 pouches, take one, here's what's
in it. The card sticks for 280svh of travel on landscape screens and 240svh
in portrait; the clip plays over the first 80% and holds on the pouch while
the four callouts draw in.
- Frames, not `<video>` (scrubbing `currentTime` is choppy, and close to
  broken on iOS). They are cut from the 4K masters, cropped to a centred
  square (x 840-3000 of 3840, full height; the subject never leaves it),
  in three sizes (720, 1080, 1440), each a single-image AVIF. The size is
  picked from the frame's on-screen width x min(DPR, 1.5). Black Cherry
  stops at frame 96 and Crispy Mint at 93: after that the video has
  baked-in callouts with old numbers (80 mg chloride, 10 mg magnesium).
  The callouts are markup on `formula.js` tokens instead.
- Scroll only sets a target. A rAF loop eases toward it (about 90ms) and
  blends the two nearest frames, so it glides rather than steps.
- The card's color is the footage's own, sampled per frame at its top and
  bottom and faded across the frame, so no edge shows.
- Frames load after the page's load event, once the reel is within 1.5
  screens, coarse to fine; drawing uses the nearest loaded frame.
- To re-cut: crop and scale each frame from the mp4 with ffmpeg, then
  encode each PNG on its own with `-frames:v 1 -c:v libsvtav1 -crf 38`.
  Writing a whole sequence through the image2 muxer gives AVIFs that are
  video deltas, which browsers refuse.
- JS off, reduced motion, or a browser without AVIF: the card is one plain
  screen showing `last.jpg` with the callouts drawn.

**Pack selection.** In the product page's buy box the two packs are radio
cards (`.pack__in` covers the card); 5 tins is selected on load. `:has()` drives the highlight, with an
`.is-picked` class mirrored by section 12c for older browsers.

## The formula

`formula.js` is the single source of truth. It is loaded ahead of `main.js` on
the seven pages that show formula values, and `main.js` section 1b hydrates
every `[data-formula]` element from it.

**Elemental values only, everywhere.** The build declares what the pouch
delivers — 55 mg sodium — never the weight of the salt it comes from. The
compound spec lives in `formula.js` beside each value so the two can never
drift apart, but nothing renders it: the `data-formula` token grammar resolves
against `mg` and computed `dv` only, and there is no path to `.compound`.

Note that sodium and chloride share one compound entry. 140 mg of sodium
chloride is one input yielding two declared elementals, so summing a compound
column would double-count it. The two totals do not reconcile in any case — the
actives add to 235 mg as compounds and 205 mg as elementals — which is the other
reason no such column exists.

`%DV` is computed, never stored: `round(mg / dv * 100)` against the standard
FDA Daily Values in `formula.js`. Caffeine has no established DV, so it renders
a dagger and the standard footnote.

**Numbers are authored twice on purpose**, the same bargain the bundle prices
make below: the markup carries the correct value so the page is right with
JavaScript off, and `formula.js` overrides it whenever JS runs. On localhost,
section 1b warns in the console about four things — an authored fallback that
disagrees with `formula.js`, a compound weight that has leaked into the page, a
retired compound name still sitting in the copy, and JSON-LD that has drifted.
That warning is what keeps "authored twice" from decaying into "wrong in one of
seven files".

Potassium and magnesium are listed as present and never headlined. At 13 mg and
12 mg they will not support a "full electrolyte blend" claim, so the site does
not make one — `lead` and `quiet` in `formula.js` record which is which. That is
a copy strategy rather than a magnitude ranking: magnesium's 3% DV now runs ahead
of sodium's 2%, and sodium still leads because sweat loss is what the product is
for.

## The sticky mobile CTA

Below 820 the stylesheet hides `.nav__cta` and shows `.cta-bar`, which reads
"1 tin · PRICE_1" with the CTA. On the homepage `main.js` section 2b shows
it only while no
other CTA, no email form and no part of the footer is on screen. An IntersectionObserver
finds the candidates; because a stuck card can sit under the card after it,
each candidate is also hit-tested at its centre (rAF-throttled on scroll, and
only below 820px) and counts only if it is on top. It is hidden under the
open menu and under the popup or pack builder.

On the product page it is `.cta-bar--buy`, and it stands in for the buy box:
the flavor's tin, "5 tins · Crispy Mint" over "$42 / 2 months" (the flavor
drops out where it does not fit whole), and the page's button in the accent,
all kept in step by 13d. Section 2b watches only the buy box and the footer, so the bar
slides up once the whole buy box has left the screen and goes away over the
footer; no hit-test and no scroll listener. Its button opens the email
dialog (with `SALES_OPEN`, it opens the checkout sheet). `waitlist-confirmed` and
`success` do not have one.

## Supplement Facts

`.facts` is a regulated panel and deliberately not an editorial table. A Facts
panel is a different object, with tight
leading and a rule hierarchy that carries meaning — 7px heavy bar under the
heading, 3px under the column head, 1px between rows. It is sized in px rather
than `clamp()` because it is the one thing on the site that should look the same
everywhere: a reader may be holding it against another tin.

It lives on `science.html#facts` only; the homepage shows the five amounts
per pouch as a grid of big mono numbers (a `<dl>`). Every number carries a
`data-formula` token. `dose.dailyCaffeine` is **computed**
(`caffeine.mg × dose.dailyMax`), never stored — the same bargain `%DV` makes — so
the 6-pouch ceiling and the 240 mg total can never drift apart.

## The prose-link trap

`styles.css` line 140 styles links through a **whitelist of parents**, not a bare
`a{}`. A plain `<p>` inside a `.wrap` on a new page gets the browser default
blue — a ninth color, straight through the eight-color rule. Any new prose
container has to be added to that selector list *and* its `.is-dark` twin on the
line below. This is the easiest way to silently break the brand system.

## Content notes

Taste copy makes no sweetness claim either way. Black Cherry is "Dark and
tart." (it is sweet; the site used to say "not sweet"), and the product
page never says "nothing sweet" or "never candy". "Zero sugar" is an ingredient
fact and stays.

Shipping copy is `SHIPPING_LINE` in `config.js` (see **Pre-orders** at the
top). Shopify's saved rates ($4.99 Standard, free from $35, $15 Express)
must be changed to match before this goes live. The homepage FAQ's refund
answer ("refund your first order") is broader than `shipping.html`
(unopened tins, buyer pays return postage); reconcile the two before launch.

| Pack | One time | Subscribe (off) |
|---|---|---|
| 1 tin | $11 | not offered |
| 3 tins | $33 | $29 |
| 5 tins | $50 | $42 (box 2 adds 1 free tin) |

The single tin has no Shopify product yet. Shopify's product names for the
packs are still "Pro Pack" and "Elite Pack"; the site calls them 3 tins and
5 tins.

## Still to do

- Commerce launch gates. The Shopify store, products, plans and the checkout
  integration are done; launch codes, Resend SMTP, Klaviyo/consent, tax,
  fulfillment and renewal remain. See "Commerce → Remaining launch checks"
  and "Commerce → Deployment".
- Measure real products and packaging, then configure and test USPS checkout
  rates and subscription recurring shipping. See Commerce for the current
  saved rates and the recommended setup; no measured weights are available yet.
- `vercel.json` holds redirects only. `cleanUrls` stays off: internal links
  are written `science.html`, and turning it on is a site-wide link rewrite.
- Real **social** URLs (currently `#`). The legal URLs are now real.
- Confirm the business facts in the legal pages — state of incorporation,
  registered address, and governing law. They are plausible placeholders,
  marked in an HTML comment at the top of each page, and a lawyer should read
  the documents before launch. Contact address (December 20, 2026): every
  route on the site goes to hudson@takezelyte.com, including refunds,
  privacy requests, account security and accessibility. **Confirm that
  inbox exists and is read before launch: refunds depend on it.**
