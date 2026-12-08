/* ==========================================================================
   ZELYTE — competitors.js

   The only place competitor facts live. The homepage comparison
   (index.html #compare) is filled from this file by main.js section 13e;
   ZELYTE's own side comes from config.js (prices) and formula.js (18 a tin,
   caffeine, dose, electrolytes). Nothing in the markup repeats these numbers.

   Loaded only on index.html, before main.js.

   PRICING RULES, the same for every brand:
     - Price per pouch = best regular pack price / pouches in that pack.
     - "Subscribe" uses the ongoing subscription price; "Buy once" the
       one-time price. Never a first-order promo (ZALT's 30% off the first
       order, our own first-box bonus tin): those go in `leftOut`.
     - When unsure, use the competitor's LOWER price.
     - Money is rounded to 2 decimals once, at the end (main.js 13e).
   Ultra's subscribe price is its current holiday offer (50% off at 4+ cans),
   which is lower than its $16 list price, so by the rule above it is used and
   the comparison's notes call it a promo.

   Recheck every entry on the brand's own page before changing a number, and
   update `checked` when you do. README "Comparison" mirrors this file.
   ========================================================================== */
window.ZELYTE_COMPETITORS = {
  checked: '2026-12-08',
  checkedLabel: 'Dec 8, 2026',

  /* Column order after ZELYTE. */
  order: ['zalt', 'wip', 'ultra'],

  brands: {
    zalt: {
      name: 'ZALT',
      url: 'https://tryzalt.com/products/v2-zalt-5-pack',
      perCan: 15,
      caffeine: 'None',
      electrolyteTypes: 2,
      both: false,
      packs: [
        { cans: 3, price: 32.97, note: '3-pack' },
        { cans: 4, price: 39.96, note: '4-pack' },
        { cans: 5, price: 44.95, note: '5-pack' }
      ],
      oneTime: true,
      subscribe: { pct: 15 },
      leftOut: '30% off the first subscription order; we use the ongoing 15%',
      pair: 'wip'                       // gets caffeine from a Wip pouch
    },

    wip: {
      name: 'Wip',
      url: 'https://wip.com/products/assorted-pack',
      perCan: 15,
      caffeine: '100 or 200 mg',
      electrolyteTypes: 0,
      both: false,
      packs: [
        { cans: 6, price: 39.99, note: '6-pack, 100 mg' },
        { cans: 6, price: 44.99, note: '6-pack, 200 mg' }
      ],
      oneTime: true,
      subscribe: { pct: 15 },
      leftOut: null,
      pair: 'zalt'                      // gets electrolytes from a ZALT pouch
    },

    ultra: {
      name: 'Ultra',
      url: 'https://takeultra.com/products/energy-pouches',
      perCan: 15,
      caffeine: '180 mg',
      electrolyteTypes: 0,
      both: false,
      packs: [],                        // sold by subscription only
      oneTime: false,
      subscribe: { listPerCan: 16, promoPct: 50, promoMinCans: 4, promo: 'current holiday offer' },
      leftOut: null,
      pair: 'zalt'
    }
  }
};
