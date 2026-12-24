/* ==========================================================================
   ZELYTE — competitors.js

   The only place competitor facts live. The homepage comparison
   (index.html #compare) is filled from this file by main.js section 13e;
   ZELYTE's own side comes from formula.js (18 a tin, caffeine, dose,
   electrolytes). Nothing in the markup repeats these facts.

   Loaded only on index.html, before main.js.

   WHAT IS COMPARED: what is in one pouch, and how many come in a can.
   Whether a pouch has caffeine and electrolytes together (`both`), how much
   caffeine (`caffeine`, in the brand's own words), how many kinds of
   electrolyte (`electrolyteTypes`, a count, never milligrams) and pouches
   per can (`perCan`).

   NO PRICES (removed December 23, 2026). The comparison used to end on
   price per pouch. These are different products, so a pouch of one is not a
   pouch of another, and the row is gone for every brand, ours included. Do
   not add a price here for one brand without adding it for all of them.

   Recheck every entry on the brand's own page before changing a fact, and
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
      both: false
    },

    wip: {
      name: 'Wip',
      url: 'https://wip.com/products/assorted-pack',
      perCan: 15,
      caffeine: '100 or 200 mg',
      electrolyteTypes: 0,
      both: false
    },

    ultra: {
      name: 'Ultra',
      url: 'https://takeultra.com/products/energy-pouches',
      perCan: 15,
      caffeine: '180 mg',
      electrolyteTypes: 0,
      both: false
    }
  }
};
