/* ==========================================================================
   ZELYTE — config.js

   The only file in the repo that carries credentials, so it is the only file
   to touch when the project moves. There is no build step and therefore no
   environment variables: these two values are committed, and that is correct.

   The ANON key is SAFE to commit. It is a signed JWT that asserts nothing but
   "role: anon" — it grants exactly the privileges the database grants that
   role, and sql/launch_signups.sql and sql/profiles.sql are what actually
   decide those. RLS is the boundary; the key is not a secret.

   The SERVICE_ROLE key (Settings > API, labelled "secret") bypasses RLS
   entirely. It must NEVER appear in this file, in any .html, in main.js, in
   auth.js, or anywhere else this repository can reach. Read the signup list
   with it from a terminal, never from a browser.

   Until both values are filled in, the launch-list form validates, shows its
   success state and logs to the console, and the account pages say so.

   Where to find them: Supabase dashboard > Settings > API.

   SALES_OPEN is the ONE switch for purchasing, on every host including
   localhost. While it is false nothing can create a Shopify cart or reach
   checkout, and the buy box (shop.html) offers only the email-updates form.
   While it is true the buy box's PRE-ORDER button opens the order sheet
   (the cart: the mix, the price, shipping and the ship date) and its button
   creates a Shopify cart and opens Shopify checkout.

   SUBSCRIPTIONS is the switch for Subscribe. While it is true a 3-pack or
   a 5-pack can be bought once or on subscription (the buy box's Plan step
   and the homepage's Subscribe / Buy once toggle), and a subscription sends
   its pack's selling plan to Shopify. A single tin is always one time.
   While it is false the site sells one time only: the Plan step, the
   toggle and every subscription price are hidden and no plan is sent.

   PREORDER says the first batch has not shipped yet. While it is true a
   subscription's first box is a pre-order, and the site promises that its
   first renewal is charged one interval (1, 2 or 3 months) AFTER that box
   ships, never before. THE SITE CANNOT SET A BILLING DATE: Shopify renews
   one interval after checkout unless each contract is rescheduled in the
   Shopify Subscriptions app (README "Pre-orders" has the routine). Set it
   to false once the first batch has shipped; the renewal wording then goes
   back to "renews every N months" from the day of the order.

   SHOP configures the custom Storefront Cart API checkout, without a Buy
   Button embed. DOMAIN is the Shopify host; VARIANTS maps each pack's
   mint-cherry tin counts to public variant IDs (single: the one tin, in
   each flavor). An empty slot cannot check out: the sheet says so and no
   request is sent. SELLING_PLAN holds one plan per pack per delivery
   frequency.
   STOREFRONT_TOKEN is optional and may contain only a PUBLIC Storefront token.
   Never put Admin tokens, private Storefront tokens, or app secrets here.
   Shopify prices and validates the actual cart. No payment data touches this
   site, and the pack builder does not forward any personal data.

   THE FIRST BLOCK IS THE SITE'S COPY. main.js section 1c reads it: CTA_LABEL
   and CTA_HREF drive every primary button, and every [data-cfg] element shows
   the value it names. No page or script holds its own copy of any of these.
   A CTA_HREF that is an #anchor points at the homepage from every other page.
   On a page with the order builder every CTA goes to the builder instead.
   ========================================================================== */
window.ZELYTE_CONFIG = {
  CTA_LABEL: 'Pre-order',              // every primary button (styled in capitals)
  CTA_HREF: '/shop.html',              // the order page: flavor, pack and checkout
  UPDATES_LABEL: 'Email me updates',   // the secondary email form's button
  /* PRICES AND THE OFFER. The site only displays these; Shopify charges
     them, so its variant prices, shipping rates and fulfilment must match.
     PRICE_1 is a single tin, PRICE_3 the 3-pack, PRICE_5 the 5-pack.
     THE PRICE OF A POUCH is never written down: it is a pack's price over
       its tins times formula.js perTin ($11 / 18 for a single tin). main.js
       13c perPouch works it out wherever it shows.
     SAVINGS are measured against the single tin (PRICE_1, $11 a tin).
     SHIPPING: there is no flat fee anywhere. Single tins and 3-packs pay
       the carrier-calculated rate for the address, shown at Shopify
       checkout. 5-packs ship free. SHIPPING_LINE says exactly this and is
       the FAQ's answer.
     SHIP_DATE is the estimated ship date. This is the ONLY place it is
       written: every page, the buy box, the order sheet, the popup and the
       Shopify cart line read it from here.
     SUBSCRIPTIONS (3 and 5 tins only): the _SUB prices at every frequency
       in FREQUENCIES_MONTHS. A 5-tin subscription gets FREE_TINS extra tins
       in box FREE_TIN_BOX (box 2: the first renewal, not the first box);
       3-tin subscriptions and one-time orders get none.
       FOUNDING_PRICE_LOCK adds the locked-price line. */
  PRICE_1: '$11',
  PRICE_3: '$33', PRICE_3_SUB: '$29',
  PRICE_5: '$50', PRICE_5_SUB: '$42',
  SUBSCRIPTIONS: true,
  PREORDER: true,
  FREE_TINS: 1,
  FREE_TIN_BOX: 2,
  FOUNDING_PRICE_LOCK: true,
  FREQUENCIES_MONTHS: [1, 2, 3],
  SHIPPING_LINE: 'Single tins and 3-packs: you pay the full carrier-calculated rate for your address, shown at checkout. 5-packs: free shipping, we cover the full cost.',
  SHIP_DATE: 'February 2027',

  SUPABASE_URL: 'https://yyutliqftvhmkvxgwpxz.supabase.co',
  SALES_OPEN: true,
  SHOP: {
    DOMAIN: 'zrzdws-4z.myshopify.com',
    STOREFRONT_TOKEN: '216ba8007f5bd7a51d6d70e29a604938', // Public client-side token, limited Storefront scopes
    VARIANTS: {
      /* The single tin, $11. In Shopify each flavor is its own product with
         one variant: '1-0' is CRISPY MINT, '0-1' is BLACK CHERRY. Neither
         has a selling plan. scripts/test-site-copy.mjs fails while
         SALES_OPEN is true and any slot is empty or repeats another. */
      single: { '1-0': '67680930038127', '0-1': '67682899165551' },
      pro:   { '3-0': '67686179602799', '2-1': '67686179635567', '1-2': '67686179668335', '0-3': '67686179701103' },
      elite: { '5-0': '67686181732719', '4-1': '67686181765487', '3-2': '67686181798255', '2-3': '67686181831023', '1-4': '67686182486383', '0-5': '67686182519151' }
    },
    /* One Shopify selling plan per pack per frequency (months), all in the
       Shopify Subscriptions app: Pro $4 off ($29), Elite $8 off ($42), the
       same price every 1, 2 or 3 months. The single tin has no plan.
       A plan cannot delay its first renewal: see PREORDER above. */
    SELLING_PLAN: {
      pro:   { 1: '708485579119', 2: '708773544303', 3: '708773577071' },
      elite: { 1: '708485611887', 2: '708773478767', 3: '708773511535' }
    }
  },
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inl5dXRsaXFmdHZobWt2eGd3cHh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU4NjgzNDgsImV4cCI6MjEwMTQ0NDM0OH0.9ZAxg-CEoR1h9SKeHbyPJY6F9CNil4rdhK3BeHmGETw'
};
