/* ==========================================================================
   ZELYTE — main.js (v2)
   Shared by every page. No libraries. Every page-specific block is gated on
   its elements existing. The homepage's only scroll-linked work runs through
   one passive listener and one rAF per frame (section 7): clipping covered
   cards, drifting the hero pouches and turning the 3D tins (6e). The tins
   also drift on their own, and only while they can be seen.

   Settings and copy come from config.js; formula numbers from formula.js.

     1. Helpers + reduced motion      7. Card stack + the scroll hub
     1b. Formula: hydrate + drift     6b. The 25-minute timer
     1c. Site config                  6c. The pouches
     1d. The 3D files                 6e. The tins that float
     2. Nav height                    12b. One time / Subscribe
     2b. Sticky mobile CTA            12c. Pick a pack
     3. Loader                        13. Email capture
     4. Reveals                       13b. Waitlist popup
     5. Mobile menu + accordion       13c. Pack sheet + checkout
                                      13d. The buy box
                                      13e. How ZELYTE compares
                                      13f. The gallery
   ========================================================================== */
(function () {
  'use strict';

  /* 1. HELPERS ------------------------------------------------------------ */
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var root = document.documentElement;

  /* track(event, data): one place for analytics. No third-party script is
     loaded for it. It uses whatever tool the site already has (gtag,
     Plausible or Vercel's va, in that order) and otherwise pushes
     { event, ...data } to window.dataLayer, where a tag manager can pick it
     up later. On localhost it also logs to the console. Never pass an email
     address or anything else personal in `data`. */
  function track(event, data) {
    var d = data || {};
    try {
      if (typeof window.gtag === 'function') window.gtag('event', event, d);
      else if (typeof window.plausible === 'function') window.plausible(event, { props: d });
      else if (typeof window.va === 'function') window.va('event', { name: event, data: d });
      else {
        var o = { event: event };
        for (var k in d) if (Object.prototype.hasOwnProperty.call(d, k)) o[k] = d[k];
        (window.dataLayer = window.dataLayer || []).push(o);
      }
    } catch (e) { /* analytics must never break the page */ }
    if (DEV && window.console) console.info('[ZELYTE track]', event, d);
  }

  /* The Strike, traced from the mark (552x754). The loader (section 3)
     stacks it into a 3D extrusion. */
  var STRIKE = 'M207.5,754.0 L35.0,753.5 L139.0,632.5 L248.0,508.5 L263.0,489.5 L0.5,489.0 L0.0,487.5 L214.0,267.5 L323.0,152.5 L342.0,130.5 L129.5,130.0 L1.0,0.5 L495.5,0.0 L509.5,3.0 L519.5,8.0 L530.5,16.0 L542.0,29.5 L548.0,40.5 L550.0,51.5 L552.0,54.5 L552.0,75.5 L550.0,79.5 L548.0,90.5 L543.0,100.5 L527.0,122.5 L484.0,171.5 L371.0,292.5 L308.0,357.5 L320.5,359.0 L546.5,358.0 L550.0,359.5 Z';

  function strikeSvg(cls, z) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 552 754');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    s.setAttribute('class', cls);
    if (z !== undefined) s.style.transform = 'translateZ(' + z.toFixed(2) + 'px)';
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', STRIKE);
    s.appendChild(p);
    return s;
  }


  /* 1b. FORMULA — HYDRATE + DRIFT CHECK ------------------------------------
     formula.js is the single source of truth. Every formula number in the
     markup is authored as the correct value AND carries a data-formula token;
     this block overwrites the authored text from formula.js on load.

     Why author it twice. The same reason both price sets are in the markup at
     section 12b: with JavaScript off the page still has to be right. Empty
     spans would leave the spec tables blank. So the markup carries the value
     as a fallback and this block makes formula.js authoritative whenever JS
     runs — and, on localhost, warns about any fallback that has drifted out of
     agreement with it. That warning is the thing that keeps "authored twice"
     from decaying into "wrong in one of several files".

     Compound weights are unreachable from here on purpose. The token grammar
     resolves against `mg` and computed `dv` only; there is no path to
     `.compound`. checkDrift additionally scans the rendered page for a
     compound weight and complains if one has leaked in by hand.
     ---------------------------------------------------------------------- */
  var F = window.ZELYTE_FORMULA || null;

  /* Elemental milligrams for `key` at `n` pouches. Always an integer: every
     per-pouch value is an integer and n is 1..6. */
  function mgOf(key, n) {
    var item = F.perPouch[key];
    return item ? item.mg * (n || 1) : null;
  }

  /* %DV computed from the Daily Value basis, never stored. Caffeine has no
     established DV, so it gets the dagger and the standard footnote. */
  function dvPct(key, n) {
    var item = F.perPouch[key];
    if (!item || item.dv == null) return '†';
    return Math.round(mgOf(key, n) / item.dv * 100) + '%';
  }

  /* "70 mg" everywhere prose and tables read; "70mg" where the site's own
     typographic habit is tight, as in the marquee and the pan panels. */
  function mgText(key, n, compact) {
    return mgOf(key, n) + (compact ? 'mg' : ' mg');
  }

  /* data-formula token grammar. Nothing here reaches .compound. */
  function resolveToken(token, compact) {
    var bits = token.split('.');
    var key = bits[0], field = bits[1];
    if (key === 'dose') {
      if (field === 'range') return F.dose.min + '–' + F.dose.max;
      if (field === 'daily') return String(F.dose.dailyMax);
      /* DERIVED, never stored — the same bargain %DV makes. The Facts panel
         has to state the caffeine a reader hits at the daily ceiling, and
         storing that number would let it drift from the two it comes from.
         Computed, it cannot: change dailyMax or caffeine.mg and this follows. */
      if (field === 'dailyCaffeine') return String(F.perPouch.caffeine.mg * F.dose.dailyMax);
      return null;
    }
    /* perTin, or perTin.xN for an N-tin pack's pouch total. */
    if (key === 'perTin') {
      if (!field) return String(F.perTin);
      var mult = /^x([1-9]\d*)$/.exec(field);
      return mult ? String(F.perTin * Number(mult[1])) : null;
    }
    /* electrolytes.types: how many electrolytes are in a pouch (every
       ingredient but caffeine). A count only, never their milligrams. */
    if (key === 'electrolytes') {
      if (field === 'types') return String(F.order.filter(function (k) { return k !== 'caffeine'; }).length);
      return null;
    }
    if (!F.perPouch[key]) return null;
    if (field === 'mg') return mgText(key, 1, compact);
    if (field === 'dv') return dvPct(key, 1);
    if (field === 'label') return F.perPouch[key].label;
    if (field === 'role') return F.perPouch[key].role;
    return null;
  }

  var DEV = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ||
            location.protocol === 'file:';

  function warn(msg) { if (DEV && window.console) console.warn('[ZELYTE formula] ' + msg); }

  /* The three ways this can go wrong, all dev-only, all noisy on purpose. */
  function checkDrift(drifted) {
    var i;

    /* 1. An authored fallback disagrees with formula.js. */
    for (i = 0; i < drifted.length; i++) {
      warn('markup says "' + drifted[i].was + '" but formula.js says "' +
           drifted[i].now + '" for ' + drifted[i].token + '. Fix the markup.');
    }

    var text = document.body ? (document.body.innerText || document.body.textContent || '') : '';

    /* 2. A compound weight has been hand-typed into the page. Elemental only,
          everywhere — the compound spec is internal. */
    F.order.forEach(function (key) {
      var c = F.perPouch[key].compound;
      if (!c) return;
      var n = c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var near = '[^.]{0,24}';
      if (new RegExp(c.mg + '\\s*mg' + near + n, 'i').test(text) ||
          new RegExp(n + near + c.mg + '\\s*mg', 'i').test(text)) {
        warn('a compound weight is rendering: "' + c.mg + ' mg ' + c.name +
             '". The site declares elemental values only.');
      }
    });

    /* 3. A retired compound is still named somewhere. Caffeine anhydrous used
          to be on this list; it is a current ingredient again, and check 2
          above now guards it automatically because caffeine has a compound
          entry. These two are the ones the formula genuinely left behind. */
    ['potassium chloride', 'magnesium malate'].forEach(function (old) {
      if (text.toLowerCase().indexOf(old) > -1) {
        warn('"' + old + '" is still on this page. It is not in build ' + F.build + '.');
      }
    });

    /* 4. The JSON-LD disagrees with formula.js. It is authored statically —
          crawlers should not have to run JS to see it — which means it can
          drift exactly like the markup can, so it gets checked the same way. */
    $$('script[type="application/ld+json"]').forEach(function (node) {
      var doc;
      try { doc = JSON.parse(node.textContent); }
      catch (e) { warn('JSON-LD does not parse: ' + e.message); return; }
      var props = doc.additionalProperty;
      if (!props || !props.length) return;
      props.forEach(function (p) {
        if (p.name === 'Pouches per tin' && p.value !== F.perTin) {
          warn('JSON-LD says ' + p.value + ' pouches per tin but formula.js says ' + F.perTin + '.');
        }
        var key = null;
        F.order.forEach(function (k) { if (F.perPouch[k].label === p.name) key = k; });
        if (!key) return;
        if (p.value !== mgOf(key, 1)) {
          warn('JSON-LD says ' + p.name + ' is ' + p.value + ' mg but formula.js says ' +
               mgOf(key, 1) + ' mg.');
        }
        var pct = p.valueReference && p.valueReference.value;
        if (pct != null && pct + '%' !== dvPct(key, 1)) {
          warn('JSON-LD says ' + p.name + ' is ' + pct + '% DV but formula.js computes ' +
               dvPct(key, 1) + '.');
        }
      });
    });
  }

  if (F) {
    var drift = [];

    $$('[data-formula]').forEach(function (el) {
      var token = el.dataset.formula;
      var value = resolveToken(token, el.dataset.fmt === 'compact');
      if (value === null) { warn('unknown data-formula token "' + token + '"'); return; }
      var authored = el.textContent.trim();
      if (authored && authored !== value) drift.push({ token: token, was: authored, now: value });
      el.textContent = value;
    });

    if (DEV) {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { checkDrift(drift); });
      } else {
        checkDrift(drift);
      }
    }
  }


  /* 1c. SITE CONFIG --------------------------------------------------------
     config.js holds the button label, the button target, the prices, the
     shipping line and the ship date. Nothing else does. [data-cta] is a button
     that gets both label and target; [data-cta-label] gets the label only (the
     submit buttons); [data-cfg="KEY"] shows that value.

     An #anchor target that is not on this page is on the homepage. On the
     page that has the buy box (shop.html), every CTA goes to it instead.

     A [data-cfg] element may carry its value as authored text, so the page
     reads right without JS (shop.html authors every price and the ship
     date). Like 1b, on localhost an authored value that disagrees with
     config.js is reported, then replaced.

     [data-sales="closed"|"open"] shows only while SALES_OPEN says so: the
     product page's notes under the button, both "When am I charged?"
     answers, the homepage's closing block and the confirmation page's
     second step. The open one is authored visible, the closed one hidden.

     [data-form-btn] is an email form's button. While sales are closed the
     form is the page's main action: the button reads CTA_LABEL and is
     solid. While they are open it is the quiet second option: it reads
     UPDATES_LABEL and is a ghost button.
     ---------------------------------------------------------------------- */
  var CFG = window.ZELYTE_CONFIG || {};

  function ctaHref() {
    if (document.querySelector('[data-order]') && document.getElementById('order')) return '#order';
    var h = String(CFG.CTA_HREF || '');
    return h.charAt(0) === '#' && !document.getElementById(h.slice(1)) ? '/' + h : h;
  }
  $$('[data-cfg]').forEach(function (n) {
    var key = n.dataset.cfg, value = CFG[key] == null ? '' : String(CFG[key]);
    var authored = n.textContent.trim();
    if (DEV && authored && value && authored !== value && window.console) {
      console.warn('[ZELYTE config] markup says "' + authored + '" but config.js says "' + value + '" for ' + key + '. Fix the markup.');
    }
    n.textContent = value;
  });
  $$('[data-sales]').forEach(function (n) {
    n.hidden = (n.dataset.sales === 'open') !== (CFG.SALES_OPEN === true);
  });
  $$('[data-cta],[data-cta-label]').forEach(function (n) { n.textContent = CFG.CTA_LABEL || ''; });
  function formLabel() {
    return CFG.SALES_OPEN === true ? (CFG.UPDATES_LABEL || CFG.CTA_LABEL || '') : (CFG.CTA_LABEL || CFG.UPDATES_LABEL || '');
  }
  $$('[data-form-btn]').forEach(function (n) {
    n.textContent = formLabel();
    n.classList.toggle('btn--ghost', CFG.SALES_OPEN === true);
  });
  $$('[data-cta]').forEach(function (n) { n.setAttribute('href', ctaHref()); });


  /* 1d. THE 3D FILES -------------------------------------------------------
     assets/3d/zelyte-3d.js (tools/3d) draws the real tin: on the product
     page's stage (13f) and in place of the homepage's three pictures (6e).
     It is fetched once the page has loaded and has a moment to spare, as a
     <script type="module">, so this file stays ES5 and an old browser never
     parses it. Ask can3d() first: Save-Data, 2g, an old browser and ?no3d
     keep the pictures. Then load3d(yes, no) calls yes() when
     window.ZELYTE_3D is there, or no(why): 'off' (no WebGL2, or only a
     software one) or 'fallback' (the file did not come). */
  function can3d() {
    if (/[?&]no3d(&|=|$)/.test(location.search)) return false;
    if (!window.WebGL2RenderingContext || !window.Promise || !('noModule' in document.createElement('script'))) return false;
    var c = navigator.connection;
    return !(c && (c.saveData || /2g$/.test(c.effectiveType || '')));
  }
  function gpu() {
    try {
      var gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
      if (!gl) return false;
      var x = gl.getExtension('WEBGL_lose_context');
      if (x) x.loseContext();
      return true;
    } catch (err) { return false; }
  }
  function load3d(yes, no) {
    var go = function () {
      if (!gpu()) { no('off'); return; }
      if (window.ZELYTE_3D) { yes(); return; }
      document.addEventListener('zelyte:3d', yes);
      var s = document.createElement('script');
      s.type = 'module';
      s.src = 'assets/3d/zelyte-3d.js';
      s.onerror = function () { no('fallback'); };
      document.head.appendChild(s);
    };
    var idle = function () {
      if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 2000 }); else setTimeout(go, 200);
    };
    if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle);
  }


  /* 2. NAV HEIGHT --------------------------------------------------------- */
  var nav = $('#nav');
  function measureNav() {
    if (nav) root.style.setProperty('--nav-h', nav.offsetHeight + 'px');
  }
  measureNav();
  if (window.ResizeObserver && nav) new ResizeObserver(measureNav).observe(nav);


  /* CTA links (nav, sticky bar and the rest). The order builder's own
     buttons and its sticky bar report with the full selection from section
     13d instead. */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-cta],.cta-bar .btn');
    if (!a || a.closest('.cta-bar--buy')) return;
    var where = a.closest('.cta-bar') ? 'bar' : a.closest('#nav') ? 'nav'
      : (a.closest('section[id]') || { id: 'page' }).id;
    var d = { where: where, href: a.getAttribute('href') || '', page: location.pathname };
    if (a.dataset.pack) d.pack = a.dataset.pack;
    track('cta_clicked', d);
  });

  /* 2b. STICKY MOBILE CTA -------------------------------------------------
     Below 820 the stylesheet hides .nav__cta and shows #cta-bar instead. The
     bar is on screen only while no other CTA is: an IntersectionObserver
     tracks every [data-cta] and [data-cta-label] outside the bar, plus the
     footer, and the bar shows when none of them is in view.

     On the product page ([data-buybox], shop.html) the bar stands in for
     the buy box itself, so it watches only the buy box and the footer: it
     shows once the whole buy box has left the screen and hides over the
     footer. Nothing is pinned there, so no hit-test and no scroll listener.

     Nothing here reads window.innerWidth. Above 820 the bar is display:none
     and toggling a class on it costs nothing.
     ---------------------------------------------------------------------- */
  var ctaBar = $('#cta-bar');
  var buyBox = $('[data-buybox]');
  if (ctaBar && 'IntersectionObserver' in window) {
    var inView = new Set();
    var watched = (buyBox ? [buyBox, $('.footer')] : $$('[data-cta],[data-cta-label],.footer')).filter(function (n) {
      return n && !ctaBar.contains(n);
    });
    var barBtn = $('a.btn,button.btn', ctaBar) || $('a,button', ctaBar);
    var setBar = function (on) {
      ctaBar.classList.toggle('is-on', on);
      /* Out of the tab order and the accessibility tree while it is off. */
      ctaBar.setAttribute('aria-hidden', on ? 'false' : 'true');
      if (barBtn) barBtn.tabIndex = on ? 0 : -1;
    };
    setBar(false);
  }
  if (ctaBar && buyBox && 'IntersectionObserver' in window) {
    var buyIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) inView.add(e.target); else inView.delete(e.target);
      });
      setBar(inView.size === 0);
    });
    watched.forEach(function (n) { buyIO.observe(n); });
  } else if (ctaBar && 'IntersectionObserver' in window) {
    /* On the homepage a card can stick while the next one slides over it,
       and an IntersectionObserver does not know a covered element from a
       visible one. So each element the observer reports as in view is also
       hit-tested at its centre: it counts only if it is the thing on top
       there. That test runs on scroll, rAF-throttled, and only at widths
       where the bar exists. While the loader is up it is on top of
       everything, so the first look is when it has gone (section 3). */
    var barWidth = window.matchMedia('(max-width: 820px)');
    var barRaf = 0;
    var onTop = function (n) {
      if (n.classList.contains('footer')) return true;
      var r = n.getBoundingClientRect();
      var x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (y < 0 || y > window.innerHeight || x < 0 || x > window.innerWidth) return false;
      var hit = document.elementFromPoint(x, y);
      return !!hit && (hit === n || n.contains(hit));
    };
    var checkBar = function () {
      barRaf = 0;
      if (!root.classList.contains('is-ready')) return;
      var shown = false;
      inView.forEach(function (n) { if (!shown && onTop(n)) shown = true; });
      setBar(!shown);
    };
    var queueBar = function () {
      if (!barWidth.matches || barRaf) return;
      barRaf = requestAnimationFrame(checkBar);
    };
    var barIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) inView.add(e.target); else inView.delete(e.target);
      });
      if (barWidth.matches) checkBar(); else setBar(inView.size === 0);
    });
    watched.forEach(function (n) { barIO.observe(n); });
    window.addEventListener('scroll', queueBar, { passive: true });
  }


  /* 3. LOADER -------------------------------------------------------------
     Blank asphalt, the Strike turns exactly one revolution and lands where
     it started, then the page fades up. Plays on every page load and reload.

     Then it is GONE, not hidden: the spin is one Web Animation that ends at
     360deg, and once the overlay has faded the whole #loader node is
     removed, so nothing keeps animating or compositing behind the page. Reduced motion skips it. Without JS the CSS never shows it, and
     if this script fails to run, a one-shot CSS failsafe clears it at 3s.
     ---------------------------------------------------------------------- */
  var loader = $('#loader');
  var loaderMark = $('#loader-mark');

  /* Callbacks that must not start counting until the page is actually visible.
     Section 13b's five-second timer is the reason this exists: started at parse
     it would spend part of its wait behind the overlay. */
  var onPageReady = [];
  if (queueBar) onPageReady.push(queueBar);      // 2b

  function revealPage() {
    root.classList.add('is-ready');
    if (loader) loader.classList.add('is-done');
    onPageReady.forEach(function (fn) { fn(); });
    onPageReady.length = 0;
  }

  function removeLoader() {
    if (loader && loader.parentNode) loader.parentNode.removeChild(loader);
    loader = loaderMark = null;
  }

  /* The extrusion is a stack of flat slices. Seen near edge-on (75 to 105
     degrees, and again past 270) the gaps between slices show, so slices more
     than ~0.75px apart read as a striped, shimmering side wall instead of a
     solid one. That was the loader's "glitch": 12 slices over an 18-28px
     depth is 1.6-2.6px apart. The count now follows the depth. */
  function buildExtrusion(host, minLayers, depthRatio) {
    var h = host.clientHeight || host.parentNode.clientHeight;
    if (!h) return;
    var depth = h * depthRatio;
    var layers = Math.max(minLayers, Math.ceil(depth / 0.75) + 1);
    host.textContent = '';
    for (var i = 0; i < layers; i++) {
      var z = -depth / 2 + depth * (i / (layers - 1));
      host.appendChild(strikeSvg(
        'mark3d__l' + (i === 0 || i === layers - 1 ? ' mark3d__l--face' : ''), z));
    }
  }

  if (!loader || !loaderMark || reduced) {
    removeLoader();
    revealPage();
  } else {
    buildExtrusion(loaderMark, 12, 0.18);
    var LOAD_MS = 1100;
    var spun = false;
    var finish = function () {
      if (spun) return;
      spun = true;
      // Land exactly where it began, release the layer, then fade and go.
      loaderMark.style.willChange = 'auto';
      var gone = setTimeout(removeLoader, 400);
      loader.addEventListener('transitionend', function (e) {
        if (e.target === loader && e.propertyName === 'opacity') { clearTimeout(gone); removeLoader(); }
      });
      revealPage();
    };
    /* The spin is a Web Animation on `transform`, which the browser runs on
       the compositor. It used to be a requestAnimationFrame loop writing a
       custom property every frame, on the main thread, while the rest of this
       file was still starting up in the same task: any busy frame there was
       a dropped frame here. Two frames' wait first, so the slices are painted
       before the turn starts and the first frame is not the expensive one.
       easeInOutCubic, as before. */
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (!loaderMark) return;
        loaderMark.style.willChange = 'transform';
        if (!loaderMark.animate) { finish(); return; }
        var turn = loaderMark.animate(
          [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(360deg)' }],
          { duration: LOAD_MS, easing: 'cubic-bezier(.65,0,.35,1)' });
        turn.onfinish = finish;
        turn.oncancel = finish;
      });
    });
  }


  /* 4. REVEALS --------------------------------------------------------------
     One fade-in per element, once, as it enters the viewport: opacity and a
     12px rise over 280ms (styles.css section 20). Anything already on screen
     when the page loads is shown at once, without the fade, so the first
     screen never waits. Under reduced motion nothing fades. */
  var reveals = $$('.reveal');
  var revealIO = null;     // section 7 takes the homepage cards off it
  if (reduced || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    reveals.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < window.innerHeight && r.bottom > 0) el.classList.add('is-in', 'is-now');
    });
    revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        revealIO.unobserve(e.target);
      });
    }, { rootMargin: '0px', threshold: 0.01 });
    reveals.forEach(function (el) { if (!el.classList.contains('is-in')) revealIO.observe(el); });
  }


  /* 5. MOBILE MENU -------------------------------------------------------- */
  var toggle = $('#menu-toggle');
  var menu = $('#menu');
  var lastFocus = null;
  function focusables() {
    return $$('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])', menu);
  }
  function openMenu() {
    lastFocus = document.activeElement;
    menu.hidden = false;
    document.body.classList.add('menu-open');
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Close menu');
    var f = focusables(); if (f.length) f[0].focus();
  }
  function closeMenu() {
    menu.hidden = true;
    document.body.classList.remove('menu-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open menu');
    if (lastFocus) lastFocus.focus();
  }
  if (toggle && menu) {
    toggle.addEventListener('click', function () { menu.hidden ? openMenu() : closeMenu(); });
    menu.addEventListener('click', function (e) { if (e.target.tagName === 'A') closeMenu(); });
    document.addEventListener('keydown', function (e) {
      if (menu.hidden) return;
      if (e.key === 'Escape') { closeMenu(); return; }
      if (e.key !== 'Tab') return;
      var f = focusables(); if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }


  /* 5a. QUESTIONS ACCORDION ---------------------------------------------- */
  $$('.qa__btn[aria-controls]').forEach(function (btn) {
    var panel = document.getElementById(btn.getAttribute('aria-controls'));
    if (!panel) return;
    btn.addEventListener('click', function () {
      var open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      panel.hidden = !open;
    });
  });


  /* 7. CARD STACK ----------------------------------------------------------
     Reveal underneath. The homepage cards are siblings in .stack and earlier
     cards paint above later ones (z-index set here). From 768px up, a card
     that fits the viewport gets .is-pin (position:sticky; bottom:0 in
     styles.css 08b): it waits underneath, filling the screen, while the card
     before it scrolls up and away, uncovering it from the bottom of the
     screen up, and nothing ever covers the card being read. A card taller than the viewport is not
     pinned and simply scrolls. Below 768 nothing is pinned: phone cards are
     sized to their content and the page scrolls plainly. Measured on load, on
     resize and whenever a card changes size, never on scroll.

     A waiting card would show through the frame gaps and rounded corners of
     cards that are not its neighbour, so until the card before it has begun
     to leave (its bottom above the viewport's bottom) it carries .is-waiting,
     which clips it away. That is decided on scroll from cached numbers (each
     card's natural top and the viewport height), with no layout reads. It
     stays in the tab order: focusing into it scrolls it into view, and a link
     to it, or a page load with its #hash, scrolls to where it really starts.
     A pinned card's reveal fade runs when it stops waiting.

     onFrame() is the page's one scroll hub: a passive listener, at most one
     requestAnimationFrame per frame. Sections 6b, 6c and 6e (below)
     register the timer, the pouches and the 3D tins on it.
     ---------------------------------------------------------------------- */
  var frameFns = [];
  var frameQueued = false;
  function runFrame() {
    frameQueued = false;
    var y = window.pageYOffset;
    for (var f = 0; f < frameFns.length; f++) frameFns[f](y);
  }
  function queueFrame() {
    if (frameQueued) return;
    frameQueued = true;
    requestAnimationFrame(runFrame);
  }
  window.addEventListener('scroll', queueFrame, { passive: true });
  function onFrame(fn) { frameFns.push(fn); queueFrame(); }

  var stack = $('.stack');
  var cards = $$('.stack > .stack__card');
  var stackWide = window.matchMedia('(min-width: 768px)');
  var cardTops = [], cardGap = 0, viewH = window.innerHeight;
  var fitFns = [];
  function onFit(fn) { fitFns.push(fn); }      // fn() whenever the cards have been measured
  function fitCards() {
    viewH = window.innerHeight;
    var y = stack.getBoundingClientRect().top + window.pageYOffset;
    cards.forEach(function (c, k) {
      c.style.zIndex = String(cards.length - k);
      c.classList.toggle('is-pin', k > 0 && stackWide.matches && c.offsetHeight <= viewH + 1);
      cardGap = parseFloat(getComputedStyle(c).marginBottom) || 0;
      cardTops[k] = y;
      y += c.offsetHeight + cardGap;
    });
    waitCards(window.pageYOffset);
    fitFns.forEach(function (fn) { fn(); });
  }
  function waitCards(y) {
    for (var k = 1; k < cards.length; k++) {
      var c = cards[k];
      var waiting = c.classList.contains('is-pin') && y + viewH <= cardTops[k] - cardGap + 1;
      if (waiting === c.classList.contains('is-waiting')) continue;
      c.classList.toggle('is-waiting', waiting);
      if (!waiting) $$('.reveal', c).forEach(function (r) { r.classList.add('is-in'); });
    }
  }
  function cardOf(n) {
    var c = n && n.closest ? n.closest('.stack > .stack__card') : null;
    return c ? cards.indexOf(c) : -1;
  }

  /* CAN IT BE SEEN? A card waiting underneath is on the screen as far as the
     browser knows, and nobody sees it, so an observer is not enough here.
     place() measures where an element stands in its card; showing() then
     says from the cached numbers, with no layout reads, how much of it is on
     screen and uncovered, 0 to 1. onSeen(n, fn) calls fn(share) when that
     changes; on a page without the stack an observer does say it. Whatever
     runs on its own (6b, 6e) asks here first and stops at 0. */
  function place(n) {
    var k = cardOf(n), r = n.getBoundingClientRect(), c = cards[k].getBoundingClientRect();
    return { k: k, pin: cards[k].classList.contains('is-pin'), card: c.height, top: r.top - c.top, h: r.height };
  }
  function showing(p, y) {
    var home = cardTops[p.k] - y;                                 // its card's top, were it not pinned
    var top = (p.pin ? Math.min(home, viewH - p.card) : home) + p.top;
    var from = Math.max(top, 0, p.pin ? home - cardGap : 0);      // the card before it ends there
    return Math.max(0, Math.min(top + p.h, viewH) - from) / (p.h || 1);
  }
  function onSeen(n, fn) {
    if (cardOf(n) < 0) {
      new IntersectionObserver(function (entries) {
        var e = entries[entries.length - 1];
        fn(e.isIntersecting ? e.intersectionRatio : 0);
      }, { threshold: [0, 0.5] }).observe(n);
      return;
    }
    var at = place(n), was = -1;
    var look = function (y) {
      var share = showing(at, y);
      if (share !== was) fn(was = share);
    };
    onFit(function () { at = place(n); look(window.pageYOffset); });
    onFrame(look);
  }
  function jumpTo(hash) {
    var k = cardOf(hash && hash.length > 1 ? document.getElementById(hash.slice(1)) : null);
    if (k < 0 || !cards[k].classList.contains('is-pin')) return false;
    window.scrollTo(0, cardTops[k]);
    return true;
  }
  if (cards.length) {
    /* Pinned cards are on screen from the start (waiting underneath), so the
       section 4 observer would fade them in unseen. Their fade is run by
       waitCards() instead. */
    if (revealIO) cards.forEach(function (c) { $$('.reveal', c).forEach(function (r) { revealIO.unobserve(r); }); });
    fitCards();
    cards.forEach(function (c) {
      if (!c.classList.contains('is-pin') && !c.classList.contains('is-waiting') && revealIO) {
        $$('.reveal', c).forEach(function (r) { if (!r.classList.contains('is-in')) revealIO.observe(r); });
      }
    });
    jumpTo(location.hash);
    onFrame(waitCards);
    window.addEventListener('resize', fitCards, { passive: true });
    window.addEventListener('load', function () { fitCards(); jumpTo(location.hash); });
    if (stackWide.addEventListener) stackWide.addEventListener('change', fitCards);
    if (window.ResizeObserver) {
      var cardRO = new ResizeObserver(function () { fitCards(); });
      cards.forEach(function (c) { cardRO.observe(c); });
    }
    document.addEventListener('focusin', function (e) {
      var k = cardOf(e.target);
      if (k >= 0 && cards[k].classList.contains('is-waiting')) window.scrollTo(0, cardTops[k]);
    });
    /* A waiting card reports the position it is waiting in, so the browser's
       own jump to #id would not move at all. */
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href*="#"]');
      if (!a || e.defaultPrevented || a.pathname !== location.pathname || !a.hash) return;
      if (!jumpTo(a.hash)) return;
      e.preventDefault();
      if (history.pushState) history.pushState(null, '', a.hash);
    });
  }


  /* 6b. THE 25-MINUTE TIMER -------------------------------------------------
     When half of the timer can be seen it counts 00:00 to 25:00 in six
     seconds, once, and stays at 25:00. Time-based, not tied to the scroll
     position; if it is scrolled out of sight before that, it is done there
     and then. The markup is authored at 25:00 with a full bar, so with JS
     off or reduced motion that is what shows and nothing moves. On the
     product page the ruler stands on end and the clock rides down it. */
  var timer = $('#timer');
  var timerClock = $('#timer-clock');
  var timerFill = $('#timer-fill');
  if (timer && timerClock && timerFill && !reduced && 'IntersectionObserver' in window) {
    var mmss = function (sec) {
      var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
      return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    };
    var setTimer = function (p) {
      timerClock.textContent = mmss(p * 1500);
      timer.style.setProperty('--p', p.toFixed(4));   // the fill and, on the product page, the clock both read it
    };
    var timerIs = 'waiting';                           // then 'counting', then 'done'
    var countUp = function () {
      var t0 = null, DUR = 6000;
      timerIs = 'counting';
      (function step(now) {
        if (timerIs !== 'counting') return;
        if (t0 === null) t0 = now;
        var t = Math.min((now - t0) / DUR, 1);
        setTimer(1 - Math.pow(1 - t, 3));              // ease-out: lands softly on 25:00
        if (t < 1) requestAnimationFrame(step); else timerIs = 'done';
      })(performance.now());
    };
    setTimer(0);
    onSeen(timer, function (share) {
      if (timerIs === 'waiting' && share >= 0.5) countUp();
      else if (timerIs === 'counting' && !share) { timerIs = 'done'; setTimer(1); }
    });
  }


  /* 6c. THE POUCHES -----------------------------------------------------------
     The old hero's orbit, ported: the same pouch image, the same five rings
     (radius, count, size and fade as fractions of the box), each pouch laid
     tangent to its ring. The box is centred on the tin and sized from it.

     It no longer spins. Nothing moves on its own: the pouches move only
     while the page scrolls, each along its own direction, distance and turn,
     scaled by how far the hero has scrolled away (0 at the top, 1 once it is
     gone). The inner, larger rings travel furthest, so they read as nearer.

     Cost: transform only (translate3d + a rotate), written from the scroll
     hub in section 7 (a passive listener, one rAF per frame), only while the
     hero is on screen per an IntersectionObserver, and only when the
     progress has changed. The scroll path reads one cached number, the
     hero's height. Pouches that would land outside the card are not built.

     Below 768 nothing is built, so phones never request the image. With
     reduced motion the pouches are built and left still. */
  var RINGS = [
    { r: 0.200, n: 6,  w: 0.040, o: 1    },
    { r: 0.275, n: 9,  w: 0.033, o: 0.62 },
    { r: 0.350, n: 12, w: 0.028, o: 0.40 },
    { r: 0.425, n: 15, w: 0.024, o: 0.26 },
    { r: 0.495, n: 18, w: 0.020, o: 0.16 }
  ];
  var orbit = $('#orbit');
  var heroCard = $('#hero');
  var orbitWide = window.matchMedia('(min-width: 768px)');
  var pouches = [];
  var heroH = 0, heroOn = true, lastP = -1;

  /* Repeatable "random": the same layout on every load. */
  function noise(k) { var x = Math.sin(k * 12.9898) * 43758.5453; return x - Math.floor(x); }

  function placePouches(p) {
    if (p === lastP) return;
    lastP = p;
    for (var i = 0; i < pouches.length; i++) {
      var q = pouches[i];
      q.el.style.transform = 'translate3d(' + (q.x + q.dx * p).toFixed(1) + 'px,' +
        (q.y + q.dy * p).toFixed(1) + 'px,0) rotate(' + (q.a + q.dr * p).toFixed(1) + 'deg)';
    }
  }

  function buildPouches() {
    if (!orbit || !heroCard) return;
    orbit.textContent = '';
    pouches = [];
    lastP = -1;
    if (!orbitWide.matches) return;
    var W = orbit.clientWidth;
    if (!W) return;
    var ob = orbit.getBoundingClientRect(), cb = heroCard.getBoundingClientRect();
    var frag = document.createDocumentFragment(), k = 0;
    RINGS.forEach(function (ring, ri) {
      var r = W * ring.r, w = W * ring.w, h = w * 100 / 260;
      for (var i = 0; i < ring.n; i++) {
        k++;
        var a = ri * 17 + (360 / ring.n) * i, rad = a * Math.PI / 180;
        var cx = W / 2 + r * Math.sin(rad), cy = W / 2 - r * Math.cos(rad);
        var px = ob.left - cb.left + cx, py = ob.top - cb.top + cy;
        if (px < -w || py < -w || px > cb.width + w || py > cb.height + w) continue;
        var dir = rad + (noise(k) - 0.5) * 1.2;                       // outward, give or take ~35deg
        var dist = (0.9 - ri * 0.15 + noise(k + 99) * 0.3) * W * 0.2;  // inner rings travel furthest
        var img = document.createElement('img');
        img.src = 'assets/img/pouch.webp';
        img.alt = '';
        img.width = 260; img.height = 100;
        img.decoding = 'async';
        img.style.width = w.toFixed(1) + 'px';
        img.style.opacity = ring.o;
        frag.appendChild(img);
        pouches.push({
          el: img, x: cx - w / 2, y: cy - h / 2, a: a,
          dx: Math.sin(dir) * dist, dy: -Math.cos(dir) * dist,
          dr: (noise(k + 7) - 0.5) * 50
        });
      }
    });
    orbit.appendChild(frag);
    orbit.dataset.count = pouches.length;
    heroH = heroCard.offsetHeight;
    placePouches(reduced ? 0 : progress(window.pageYOffset));
  }

  function progress(y) {
    var p = heroH ? y / heroH : 0;
    return Math.round((p < 0 ? 0 : p > 1 ? 1 : p) * 1000) / 1000;
  }

  if (orbit && heroCard) {
    buildPouches();
    var reOrbit;
    var rebuild = function () { clearTimeout(reOrbit); reOrbit = setTimeout(buildPouches, 200); };
    window.addEventListener('resize', rebuild, { passive: true });
    window.addEventListener('load', buildPouches);
    if (orbitWide.addEventListener) orbitWide.addEventListener('change', buildPouches);
    if (!reduced) {
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (entries) {
          heroOn = entries[entries.length - 1].isIntersecting;
        }).observe(heroCard);
      }
      onFrame(function (y) {
        if (!heroOn || !pouches.length) return;
        placePouches(progress(y));
      });
    }
  }


  /* 6d. THE TAGLINE SCRAMBLE -------------------------------------------------
     The live site's mono scramble, once, on load: the hero's tagline settles
     letter by letter, left to right, over 420ms. The real text is in the HTML
     (shown as is with JS off or reduced motion) and screen readers get a
     hidden copy; the scrambling span is aria-hidden.
     ---------------------------------------------------------------------- */
  var kicker = $('#hero-kicker');
  if (kicker && !reduced && window.requestAnimationFrame) {
    (function () {
      var CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/·';
      var final = kicker.textContent;
      var dur = 420, t0 = null;
      (function step(now) {
        if (t0 === null) t0 = now;
        var t = Math.min(1, Math.max(0, (now - t0) / dur));
        var keep = Math.floor(final.length * t);
        var out = final.slice(0, keep);
        for (var i = keep; i < final.length; i++) {
          out += final[i] === ' ' ? ' ' : CHARS[(Math.random() * CHARS.length) | 0];
        }
        kicker.textContent = out;
        if (t < 1) requestAnimationFrame(step); else kicker.textContent = final;
      })(performance.now());
    })();
  }


  /* 6e. THE TINS THAT FLOAT -------------------------------------------------
     The homepage's three tins ([data-tin]: the hero's and one on each flavor
     tile) are pictures in the HTML. Once the page has loaded, each becomes
     the real 3D tin (tools/3d/src/float.js) on the very same pixels, and
     begins to drift: a slow turn, a rise and a fall. Scrolling turns it on,
     the pointer on a tile turns its tin to you, and the hero's can be taken
     hold of. Without 3D (1d), or with reduced motion, the pictures stay and
     nothing is fetched.

     NOTHING MOVES THAT CANNOT BE SEEN. float.js draws a tin only while its
     picture is on screen and the tab is in front. What it cannot know, this
     says (rest): that its card still lies under the one before it (section
     7, showing), or that the loader, the menu or the popup is over the page.
     A tin rests until a fifth of it is out. When every tin rests, no frame
     runs at all. */
  var tins = $$('[data-tin]');
  if (tins.length && cards.length && !reduced && can3d()) {
    load3d(function () {
      var view = null, at = [];
      function measure() { at = tins.map(place); look(window.pageYOffset); }
      function look(y) {
        var on = document.body.classList;
        var over = on.contains('menu-open') || on.contains('popup-open') || !root.classList.contains('is-ready');
        at.forEach(function (t, i) {
          view.rest(i, over || showing(t, y) < 0.2);
          /* How many screens past its place it is: the hero's place is the
             top of the page, a tile's the middle of the screen. */
          view.scroll(i, clamp(t.k ? 0.5 - (cardTops[t.k] - y + t.top + t.h / 2) / viewH : y / viewH, -1, 1));
        });
      }
      window.ZELYTE_3D.float(tins.map(function (img) {
        var tile = img.closest('.sku');
        return { img: img, flavor: img.dataset.tin, hand: !tile, paper: tile ? getComputedStyle(tile).backgroundColor : img.dataset.paper };
      }), {
        base: 'assets/3d/',
        onTurn: function () { track('tin_turn', { page: 'home' }); }
      }).then(function (v) {
        if (!v) return;
        view = v;
        onFit(measure);
        measure();
        onFrame(look);
        var again = function () { look(window.pageYOffset); };
        onPageReady.push(again);
        if (window.MutationObserver) new MutationObserver(again).observe(document.body, { attributes: true, attributeFilter: ['class'] });
        tins.forEach(function (img, i) {
          var tile = img.closest('.sku');
          if (!tile) return;
          tile.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') v.near(i, true); });
          tile.addEventListener('pointerleave', function () { v.near(i, false); });
        });
      }, function () {});
    }, function () {});
  }


  /* 8b. THE REEL: the tin opens as you scroll -------------------------------
     UNUSED since the flavor pages became the one product page: no page has
     #reel now, so this never runs. Kept until it is brought back or
     deleted.
     It was: both product pages, under the order builder. #reel says where
     its frames live and which frame is the last clean one (data-frames,
     data-last).

     Frames, not <video>: setting currentTime on scroll is choppy on desktop
     and close to broken on iOS. The clip ships as square AVIF stills in
     three sizes (720, 1080, 1440) and is drawn to a canvas. The size is
     picked from the frame's on-screen width x min(DPR, 1.5), which keeps a
     phone on the 720 set (memory) and a desktop on 1440.

     Smooth, not steppy. Scroll only sets a target; a rAF loop eases the
     drawn position toward it (exponential follow, ~90ms) and blends the two
     nearest frames by the fractional part, so a slow scroll glides and a
     fast flick settles instead of jumping.

     Loading starts once the page has loaded (the hero comes first) and the
     reel is within 1.5 screens, coarse to fine
     (every 8th frame, then 4th, 2nd, the rest); drawing falls back to the
     nearest loaded frame. Until the first frame is drawn the <img> shows
     first.jpg. If AVIF will not decode, the reel drops to the static card
     (last frame, callouts drawn), the same as JS off or reduced motion.

     The clip plays over the first END of the travel and holds on the
     pouch; the rest draws the four callouts in through --k1..4. The card
     background is the footage's own corner color, sampled once per frame on
     load, so the frame edge never shows as a seam.
     ---------------------------------------------------------------------- */
  var reelItem = $('#reel-item');
  var reel = $('#reel');
  var reelCanvas = $('#reel-canvas');
  if (reelItem && reel && reelCanvas && !reduced && reel.dataset.frames &&
      window.IntersectionObserver && window.requestAnimationFrame) {
    (function () {
      var LAST = parseInt(reel.dataset.last, 10) || 0;
      var PATH = reel.dataset.frames;
      var END = 0.8;
      var SIZES = [720, 1080, 1440];
      if (!LAST) return;
      var still = $('.reel__still', reel);
      var fill = $('#reel-fill');
      var stepEl = $('#reel-step');
      var beats = $$('.reel__beat', reel);
      var ats = beats.map(function (b) { return parseFloat(b.dataset.at) || 0; });
      var imgs = [], bgs = [], ctx = null, size = 0, loaded = 0, dead = false;
      var itemTop = 0, span = 1, target = 0, pos = 0, raf = 0, lastT = 0;
      var drawn = '', lastBg = '', lastBeat = -1, lastK = '', lastP = '';
      var frameEl = $('#reel-frame');

      function setK(cp) {
        var out = [];
        for (var c = 0; c < 4; c++) out.push(clamp(cp * 2.2 - c * 0.4, 0, 1).toFixed(3));
        var key = out.join();
        if (key === lastK) return;
        lastK = key;
        for (c = 0; c < 4; c++) reel.style.setProperty('--k' + (c + 1), out[c]);
      }
      function setBeat(n) {
        if (n === lastBeat) return;
        lastBeat = n;
        beats.forEach(function (b, i) { b.classList.toggle('is-on', i === n); });
        if (stepEl) stepEl.textContent = '0' + (n + 1);
      }

      function nearest(i) {
        var j = i;
        while (j >= 0 && !imgs[j]) j--;
        if (j >= 0) return j;
        j = i;
        while (j <= LAST && !imgs[j]) j++;
        return j <= LAST ? j : -1;
      }
      function draw(f) {
        if (!ctx) return;
        var i = Math.floor(f), t = f - i;
        var a = nearest(i);
        if (a < 0) return;
        var blend = a === i && t > 0.02 && imgs[i + 1] ? t : 0;
        var key = a + ':' + blend.toFixed(2);
        if (key === drawn) return;
        drawn = key;
        ctx.globalAlpha = 1;
        ctx.drawImage(imgs[a], 0, 0, size, size);
        if (blend) {
          ctx.globalAlpha = blend;
          ctx.drawImage(imgs[i + 1], 0, 0, size, size);
          ctx.globalAlpha = 1;
        }
        var bg = bgs[blend > 0.5 ? i + 1 : a];
        if (bg && bg.join() !== lastBg) {
          lastBg = bg.join();
          reel.style.setProperty('--reel-bg', bg[0]);
          reel.style.setProperty('--reel-bg2', bg[1]);
        }
      }
      function render(p) {
        draw(clamp(p / END, 0, 1) * LAST);
        setK(clamp((p - END) / (1 - END - 0.04), 0, 1));
        var ps = p.toFixed(4);
        if (fill && ps !== lastP) { lastP = ps; fill.style.setProperty('--p', ps); }
        var n = 0;
        for (var b = 0; b < ats.length; b++) if (p >= ats[b]) n = b;
        setBeat(n);
      }

      function tick(now) {
        raf = 0;
        var dt = lastT ? Math.min(64, now - lastT) : 16;
        lastT = now;
        pos += (target - pos) * (1 - Math.exp(-dt / 90));
        if (Math.abs(target - pos) < 0.0004) pos = target;
        render(pos);
        if (pos !== target) raf = requestAnimationFrame(tick);
        else lastT = 0;
      }
      function kick() { if (!raf && !dead) raf = requestAnimationFrame(tick); }

      function measure() {
        itemTop = reelItem.getBoundingClientRect().top + window.pageYOffset;
        // The card's bottom margin (the black frame) also has to fit in the item.
        span = Math.max(1, reelItem.offsetHeight - reel.offsetHeight -
                           (parseFloat(getComputedStyle(reel).marginBottom) || 0));
        // Where the footage sits in the card, for the background's fade.
        var cr = reel.getBoundingClientRect(), fr = frameEl ? frameEl.getBoundingClientRect() : cr;
        if (cr.height) {
          reel.style.setProperty('--ft', ((fr.top - cr.top) / cr.height * 100).toFixed(2) + '%');
          reel.style.setProperty('--fb', ((fr.bottom - cr.top) / cr.height * 100).toFixed(2) + '%');
        }
        follow(window.pageYOffset);
      }
      function follow(y) {
        if (dead) return;
        target = clamp((y - itemTop) / span, 0, 1);
        kick();
      }

      /* Static card: what JS off and reduced motion show. */
      function giveUp() {
        if (dead) return;
        dead = true;
        reelItem.classList.remove('is-live');
        reel.classList.remove('is-live', 'is-drawn');
        if (still) still.src = still.getAttribute('src').replace(/first\.jpg$/, 'last.jpg');
        ['--reel-bg', '--reel-bg2', '--ft', '--fb'].forEach(function (v) { reel.style.removeProperty(v); });
        for (var c = 1; c <= 4; c++) reel.style.removeProperty('--k' + c);
        beats.forEach(function (b, i) { b.classList.toggle('is-on', i === beats.length - 1); });
        if (stepEl) stepEl.textContent = '0' + beats.length;
        if (fill) fill.style.removeProperty('--p');
      }

      var probe = document.createElement('canvas');
      probe.width = probe.height = 1;
      var pctx = probe.getContext('2d', { willReadFrequently: true });
      // The footage's studio color at its top and at its bottom (it gets
      // lighter toward the floor): two corners, 5% x 5% each, averaged.
      function sample(img) {
        var w = img.naturalWidth, h = img.naturalHeight;
        return [0, h * 0.95].map(function (y) {
          var c = [0, 0, 0];
          [0, w * 0.95].forEach(function (x) {
            pctx.clearRect(0, 0, 1, 1);
            pctx.drawImage(img, x, y, w * 0.05, h * 0.05, 0, 0, 1, 1);
            var d = pctx.getImageData(0, 0, 1, 1).data;
            c[0] += d[0]; c[1] += d[1]; c[2] += d[2];
          });
          return 'rgb(' + (c[0] >> 1) + ',' + (c[1] >> 1) + ',' + (c[2] >> 1) + ')';
        });
      }

      function start() {
        if (ctx || dead) return;
        var frame = $('#reel-frame');
        var px = (frame ? frame.getBoundingClientRect().width : window.innerWidth) *
                 Math.min(window.devicePixelRatio || 1, 1.5);
        size = SIZES[SIZES.length - 1];
        for (var s = 0; s < SIZES.length; s++) if (SIZES[s] >= px) { size = SIZES[s]; break; }
        reelCanvas.width = reelCanvas.height = size;
        ctx = reelCanvas.getContext('2d', { alpha: false });

        var order = [], seen = {};
        [8, 4, 2, 1].forEach(function (st) {
          for (var n = 0; n <= LAST; n += st) if (!seen[n]) { seen[n] = 1; order.push(n); }
        });
        if (!seen[LAST]) order.push(LAST);
        order.forEach(function (n) {
          var img = new Image();
          img.decoding = 'async';
          var ok = function () {
            if (dead) return;
            try { bgs[n] = sample(img); } catch (e) { /* keep the CSS color */ }
            imgs[n] = img;
            loaded++;
            drawn = '';                       // a closer frame may now exist
            render(pos);
            if (loaded === 1) reel.classList.add('is-drawn');
          };
          var bad = function () { if (!loaded) giveUp(); };
          img.onload = function () {
            if (img.decode) img.decode().then(ok, function () { ok(); });
            else ok();
          };
          img.onerror = bad;
          img.src = PATH + '/' + size + '/f' + ('00' + n).slice(-3) + '.avif';
        });
      }

      reelItem.classList.add('is-live');
      reel.classList.add('is-live');
      if (still && still.dataset.first) still.src = still.dataset.first;
      setBeat(0);
      setK(0);
      measure();
      pos = target;
      render(pos);
      onFrame(follow);
      window.addEventListener('resize', measure, { passive: true });
      window.addEventListener('load', measure);
      // The order builder sits above the reel and changes height as people
      // pick, so watch the whole stack, not only the reel's own item.
      if (window.ResizeObserver) {
        var ro = new ResizeObserver(measure);
        ro.observe(reelItem);
        if (reelItem.parentNode) ro.observe(reelItem.parentNode);
      }
      var near = new IntersectionObserver(function (es) {
        if (!es.some(function (e) { return e.isIntersecting; })) return;
        near.disconnect();
        // Never ahead of the page's own load: the hero comes first.
        if (document.readyState === 'complete') start();
        else window.addEventListener('load', start);
      }, { rootMargin: '150% 0px 150% 0px' });
      near.observe(reelItem);
    })();
  }


  /* 12b. ONE TIME / SUBSCRIBE & SAVE --------------------------------------
     Both price sets are in the markup; a class on the owning card decides
     which one CSS shows. With JS off the authored .is-mode-one stands and the
     one-time prices render.
     ---------------------------------------------------------------------- */
  $$('.mode').forEach(function (group) {
    var card = group.closest('.stack__card');
    if (!card) return;
    var btns = $$('.mode__btn', group);
    group.addEventListener('click', function (e) {
      var hit = e.target.closest('.mode__btn');
      if (!hit) return;
      var sub = hit.dataset.mode === 'sub';
      card.classList.toggle('is-mode-sub', sub);
      card.classList.toggle('is-mode-one', !sub);
      btns.forEach(function (b) {
        var on = b === hit;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
  });


  /* 12c. PICK A PACK ----------------------------------------------------------
     The packs are radio cards (shop.html's buy box). This mirrors the checked
     radio in .is-picked, which styles.css uses alongside :has() so older
     browsers still highlight the choice, and selects a pack when its CTA is
     used. */
  var packIns = $$('.pack__in');
  function syncPacks() {
    packIns.forEach(function (r) { r.closest('.pack').classList.toggle('is-picked', r.checked); });
  }
  packIns.forEach(function (r) {
    r.addEventListener('change', syncPacks);
    var btn = $('.pack__btn', r.closest('.pack'));
    if (btn) btn.addEventListener('click', function () { r.checked = true; syncPacks(); });
  });
  syncPacks();


  /* 13. EMAIL CAPTURE =====================================================
     Anonymous launch-list capture. A duplicate submit (409, or Postgres
     23505) is a success, because being on the list twice is the same as
     being on it once.

     Credentials come from config.js, the one file that carries them, shared
     with auth.js so they are never written down twice. Until it is filled in
     this still validates, shows its success state and logs to the console.

     This stays here rather than moving into auth.js: the anonymous form has
     to keep working if auth.js fails to load, it needs no session, and it is
     wired to markup on six pages that auth.js never visits.
     ---------------------------------------------------------------------- */
  var SUPABASE_URL = String(CFG.SUPABASE_URL || '').replace(/\/+$/, '');
  var SUPABASE_ANON_KEY = String(CFG.SUPABASE_ANON_KEY || '');

  /* `flavor` is null whenever the form has no picker or nobody picked, and the
     column is nullable for exactly that reason — see sql/launch_signups_flavor.sql.
     `source` separates popup signups from the inline sections so the popup's
     value is measurable rather than assumed. */
  /* `extra` is the order form's choice (pack, plan, frequency, flavor
     counts, page, the link that rebuilds it, when): the columns that
     sql/launch_signups_order.sql adds. If that migration has not run yet,
     PostgREST rejects the unknown columns (PGRST204 / 42703) and this
     retries once with the three base fields, so a signup is never lost; the
     order is still in `source`. Insert only: nothing here reads the table. */
  function saveEmail(email, flavor, source, extra) {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      console.warn('[ZELYTE] Email capture is stubbed — no Supabase credentials set. Captured:', email, flavor || '(no flavor)', extra || '');
      return Promise.resolve({ stubbed: true });
    }
    var base = { email: email, flavor: flavor || null, source: source || 'marketing-site' };
    function post(body) {
      return fetch(SUPABASE_URL + '/rest/v1/launch_signups', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': 'Bearer ' + SUPABASE_ANON_KEY,
          'Prefer': 'return=minimal'
        },
        body: JSON.stringify(body)
      });
    }
    function settle(res, retry) {
      if (res.ok || res.status === 409) return { ok: true };
      return res.json().catch(function () { return {}; }).then(function (b) {
        if (b && b.code === '23505') return { ok: true };   // already on the list
        if (retry && b && (b.code === 'PGRST204' || b.code === '42703')) {
          return post(base).then(function (r) { return settle(r, false); });
        }
        throw new Error(b && b.message ? b.message : 'Request failed');
      });
    }
    var body = base;
    if (extra) {
      body = {};
      Object.keys(base).forEach(function (k) { body[k] = base[k]; });
      Object.keys(extra).forEach(function (k) { body[k] = extra[k]; });
    }
    return post(body).then(function (res) { return settle(res, !!extra); });
  }

  /* The selected flavor card is a class, toggled the same way auth.js does it
     at its own paintPicks, rather than :has() — which this stylesheet uses
     nowhere. DUPLICATED from auth.js on purpose: auth.js loads only on the six
     account pages and never visits the eight marketing pages this runs on, so
     sharing it would mean loading an account bundle everywhere to paint a
     border. `.pick:focus-within` already covers the keyboard; this is what
     covers the pointer. */
  function paintPicks(form) {
    $$('input[name="flavor"]', form).forEach(function (radio) {
      var card = radio.closest('.pick');
      if (card) card.classList.toggle('is-on', radio.checked);
    });
  }

  /* Wiring lives in a named function rather than inside the forEach because
     the popup (13b) builds its form after this sweep has already run and needs
     the identical path — validation, duplicate handling, the stubbed branch and
     the redirect. Calling it explicitly there removes the ordering question
     instead of depending on when the DOM node happens to appear. */
  function wireSignup(form) {
    var input = $('input[type="email"]', form);
    var btn = $('button[type="submit"]', form);
    var status = document.getElementById(form.dataset.signup);
    var micro = status ? status.textContent : '';

    if (!input || !btn) return;

    function say(msg, kind) {
      if (!status) return;
      status.textContent = msg;
      status.classList.toggle('is-error', kind === 'error');
      status.classList.toggle('is-ok', kind === 'ok');
    }

    /* Product pages ship a `checked` radio, so the border has to be painted
       once up front — not only on the first change. */
    paintPicks(form);
    form.addEventListener('change', function (e) {
      if (e.target.name === 'flavor') paintPicks(form);
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = input.value.trim().toLowerCase();
      if (!email || !input.checkValidity()) {
        input.setAttribute('aria-invalid', 'true');
        say('Enter a valid email address.', 'error');
        input.focus();
        return;
      }
      /* Absent picker or nothing picked both give null. Flavor is never
         required: an email with no preference is still a signup, and blocking
         on it would trade real addresses for a field nobody asked for. */
      var picked = $('input[name="flavor"]:checked', form);
      var flavor = picked ? picked.value : null;
      var source = form.dataset.source;
      /* The buy box's "email me updates" form stays on the page and saves
         the flavor the box is mostly in (section 13d's orderChoice) with
         the address. It saves NO order: pre-orders are real Shopify orders
         now, and the reserved-order columns (sql/launch_signups_order.sql)
         only allow the old 3- and 5-tin packs, so sending a single tin
         there would be rejected and lose the signup. */
      var isOrder = form.classList.contains('order__form') && typeof orderChoice === 'function';
      var extra = null;
      if (isOrder) flavor = orderChoice().flavor;
      input.removeAttribute('aria-invalid');
      btn.disabled = true;
      say('Submitting…');
      saveEmail(email, flavor, source, extra).then(function (res) {
        /* The selection, never the address. */
        track('email_submitted', isOrder && orderSnap ? orderSnap('order')
          : { source: source || '', flavor: flavor, page: location.pathname });
        if (isOrder) {
          rememberPopup('signed');
          form.hidden = true;
          say("You're on the list. We'll email you when the first batch ships.", 'ok');
          return;
        }
        /* A real save earns the confirmation page. The STUBBED path — no
           Supabase credentials in config.js — deliberately does not navigate:
           nothing was stored, and sending a developer to a page that says
           "you're on the list" would be a lie that looks like a working
           feature. It shows the inline success state instead, which is what
           the console warning above is already telling you about.

           A duplicate (409 / 23505) resolves as ok and lands here too. Being
           on the list twice is the same as being on it once, so it gets the
           same page — bouncing a returning visitor to an error would be
           telling them something false about their own signup. */
        if (res && res.stubbed) {
          form.hidden = true;
          say('You are on the list. We will email you once when the first batch ships.', 'ok');
          return;
        }
        /* Recorded BEFORE navigating: this is what stops the popup asking a
           second time on the next visit. Written on every successful signup,
           inline or popup, because someone who joined from #capture should not
           then be popped at either. */
        rememberPopup('signed');
        window.location.assign('waitlist-confirmed.html');
      }).catch(function (err) {
        console.error('[ZELYTE] signup failed:', err);
        btn.disabled = false;
        say('Something went wrong. Please try again.', 'error');
      });
    });

    input.addEventListener('input', function () {
      if (input.getAttribute('aria-invalid') === 'true') {
        input.removeAttribute('aria-invalid');
        say(micro);
      }
    });
  }

  $$('form[data-signup]').forEach(wireSignup);


  /* 13b. PRE-ORDER POPUP ==================================================
     For the visitor who leaves before ever reaching the product page: the
     pre-order button first, and under it the same small "email me updates"
     form as #signup. One ask, dismissible, remembered — it does not come
     back once it has been answered either way (the button counts).

     GATED ON `data-waitlist-popup` on <body>, which the eight marketing pages
     carry and nothing else does. An attribute rather than a list of filenames
     in here: adding or removing a page is then a one-attribute edit in that
     page, visible to whoever is editing it, instead of a hidden array in a
     shared file that nobody thinks to look at. It is the same "gated on its
     elements existing" rule every other block here follows.

     BUILT IN JS, like the reviews in section 15, rather than authored into
     eight files. One place to change the copy, and no eighth copy that drifts.
     With JS off nothing appears, which is correct — the form could not submit
     either, so a popup there would be a dead box over the page.
     ---------------------------------------------------------------------- */

  var POPUP_KEY = 'zelyte.waitlist.popup';

  /* Every touch wrapped: Safari in private mode throws on setItem, and a
     storage failure must not take the form down with it. Same bargain auth.js
     makes around its session. */
  function rememberPopup(v) {
    try { localStorage.setItem(POPUP_KEY, v); } catch (e) {}
  }
  function popupAnswered() {
    try {
      var v = localStorage.getItem(POPUP_KEY);
      return v === 'dismissed' || v === 'signed';
    } catch (e) { return false; }
  }

  if (document.body.hasAttribute('data-waitlist-popup') && !popupAnswered()) {
    (function () {
      var wlp = null, panel = null, lastPopupFocus = null, fired = false;
      var captureSection = $('#signup');

      function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text) n.textContent = text;
        return n;
      }

      function build() {
        wlp = el('div', 'wlp');
        wlp.id = 'waitlist-popup';
        wlp.hidden = true;

        panel = el('div', 'wlp__panel is-dark');
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
        panel.setAttribute('aria-labelledby', 'wlp-h');
        /* Focus lands here, not on the first control. A screen reader then
           hears the dialog and its heading rather than the word "Close", and a
           phone does not throw up a keyboard for a box nobody asked for. */
        panel.setAttribute('tabindex', '-1');

        var close = el('button', 'wlp__x', '×');
        close.type = 'button';
        close.setAttribute('aria-label', 'Close');
        panel.appendChild(close);

        /* The final sign-up's copy, word for word. While sales are closed
           it is the email ask alone. */
        var open = CFG.SALES_OPEN === true;
        var h = el('h2', 'display wlp__h', open ? 'Pre-orders are open.' : 'First batch ships ' + (CFG.SHIP_DATE || '') + '.');
        h.id = 'wlp-h';
        panel.appendChild(h);
        panel.appendChild(el('p', 'lede', open
          ? 'First batch ships ' + (CFG.SHIP_DATE || '') + ". It's a limited run."
          : "It's a limited run. People on the list hear first."));
        if (open) {
          var buy = el('a', 'btn wlp__buy', CFG.CTA_LABEL);
          buy.href = ctaHref();
          buy.addEventListener('click', function () {
            rememberPopup('dismissed');
            track('cta_clicked', { where: 'popup', href: buy.getAttribute('href') || '', page: location.pathname });
          });
          panel.appendChild(buy);
          panel.appendChild(el('p', 'wlp__or', 'Not ready? Get an email when it ships.'));
        }

        var form = el('form', 'capture__form');
        form.setAttribute('data-signup', 'popup-status');
        form.setAttribute('data-source', 'popup');
        form.setAttribute('novalidate', '');

        var lab = el('label', 'visually-hidden', 'Email address');
        lab.setAttribute('for', 'popup-email');
        form.appendChild(lab);

        var input = el('input', 'capture__input');
        input.id = 'popup-email';
        input.name = 'email';
        input.type = 'email';
        input.setAttribute('inputmode', 'email');
        input.setAttribute('autocomplete', 'email');
        input.placeholder = 'Email address';
        input.required = true;
        form.appendChild(input);

        var submit = el('button', open ? 'btn btn--ghost' : 'btn', formLabel());
        submit.type = 'submit';
        form.appendChild(submit);
        panel.appendChild(form);

        var status = el('p', 'capture__micro', 'One email when it ships. No spam.');
        status.id = 'popup-status';
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        panel.appendChild(status);

        wlp.appendChild(panel);
        document.body.appendChild(wlp);

        /* The form is younger than the sweep above, so it is wired by hand. */
        wireSignup(form);

        close.addEventListener('click', function () { closePopup(true); });
        wlp.addEventListener('mousedown', function (e) {
          if (e.target === wlp) closePopup(true);   // backdrop only, never the panel
        });
      }

      /* Same selector as the mobile menu's. The flavor radios are
         .visually-hidden, which is the clip pattern, not display:none — they
         are still focusable and still in the tab order, so leaving them out
         would compute the wrong last element and let Tab walk out of the
         dialog onto the page behind it. */
      function popupFocusables() {
        return $$('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])', panel);
      }

      function openPopup() {
        if (fired) return;
        /* Re-checked at fire time, not only at setup: the menu can open and
           #capture can scroll into view during the five seconds we waited. */
        if (menu && !menu.hidden) return;
        if (captureSection && inView(captureSection)) return;
        if (document.body.classList.contains('popup-open')) return;   // a pack sheet is up
        fired = true;
        detach();

        build();
        wlp.hidden = false;
        lastPopupFocus = document.activeElement;
        wlp.classList.add('is-on');
        document.body.classList.add('popup-open');
        panel.focus();
      }

      function closePopup(answered) {
        if (!wlp || wlp.hidden) return;
        if (answered) rememberPopup('dismissed');
        wlp.classList.remove('is-on');
        wlp.hidden = true;
        document.body.classList.remove('popup-open');
        if (lastPopupFocus && lastPopupFocus.focus) lastPopupFocus.focus();
      }

      // Give the pack builder sole focus if it opens while this ask is visible.
      document.addEventListener('zelyte:open-pack', function () { closePopup(false); });

      function inView(node) {
        var r = node.getBoundingClientRect();
        return r.top < (window.innerHeight || 0) && r.bottom > 0;
      }

      /* Escape and the tab trap, mirroring the mobile menu in section 5. */
      document.addEventListener('keydown', function (e) {
        if (!wlp || wlp.hidden) return;
        if (e.key === 'Escape') { closePopup(true); return; }
        if (e.key !== 'Tab') return;
        var f = popupFocusables();
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      });

      /* --- Triggers. First to fire wins; the rest detach. --------------- */
      var timer = null;

      function onExitIntent(e) {
        if (e.clientY <= 0 && !e.relatedTarget) openPopup();
      }

      /* The coarse-pointer stand-in for exit intent: a hard flick upward is
         the thumb reaching for the back gesture. Sampled on scroll rather than
         added to the rAF loop — it unbinds after one fire, and a permanent
         frame cost for a one-shot check is the wrong trade. */
      var lastY = window.pageYOffset, lastT = 0;
      function onFlick() {
        var y = window.pageYOffset, t = Date.now(), dt = t - lastT;
        if (dt > 0 && y < lastY && (lastY - y) / dt > 1.6 && y > 200) openPopup();
        lastY = y; lastT = t;
      }

      function detach() {
        if (timer) clearTimeout(timer);
        document.removeEventListener('mouseout', onExitIntent);
        window.removeEventListener('scroll', onFlick);
      }

      /* Five seconds after the page is ready. */
      function startTimer() {
        timer = setTimeout(openPopup, 5000);
      }

      if (root.classList.contains('is-ready')) startTimer();
      else onPageReady.push(startTimer);

      if (window.matchMedia('(pointer: fine)').matches) {
        document.addEventListener('mouseout', onExitIntent);
      } else {
        window.addEventListener('scroll', onFlick, { passive: true });
      }
    })();
  }


  /* 13c. PACK BUILDER + CHECKOUT ===========================================
     A pack is 1, 3 or 5 tins in any split of the two flavors, so the split
     has to be settled before paying. The PRE-ORDER button opens a small
     sheet instead of going straight to Shopify. The sheet is the cart: two
     steppers that always add up to the pack, the price, what shipping costs,
     the estimated ship date and when the card is charged, and a button that
     creates a Shopify cart from CFG.SHOP and opens its secure checkout. Each
     flavor mix is its own variant, so the split arrives on the order as the
     line item itself. The ship date rides on the cart line as a visible
     attribute, so Shopify's checkout and the order show it too.

     GATED TWICE. On the buy box existing, like every other block here, and
     on SALES_OPEN in config.js. checkout() re-checks the flag itself, so
     nothing can create a cart while sales are closed.

     SUBSCRIPTIONS (config.js) is on: 3 and 5 tins can be bought once or on
     subscription, and a subscription sends that pack's selling plan. The
     single tin is one time only. With the flag off every order is one
     time, the sheet shows no purchase option and no plan is ever sent.

     PREORDER (config.js) is on: a subscription's first box is a pre-order,
     and its first renewal is promised one interval AFTER that box ships,
     never before. The site cannot set a billing date (the Storefront cart
     has no field for one); Shopify would renew one interval after
     checkout. The owner reschedules each contract in the Shopify
     Subscriptions app (README "Pre-orders"). The promise rides on the cart
     line as the visible property "First renewal", so the order shows which
     contracts to move.

     PRICES ARE DISPLAY ONLY. Shopify prices every order from the variant
     (and the selling plan). The cart request carries neither a price nor a
     discount. The sheet's price line reads config.js, which has to agree
     with Shopify.

     Built with the popup's .wlp shell (section 13b) and the same focus trap,
     so it reads as the same object. The popup will not open over a sheet:
     13b refuses whenever <body> already carries `popup-open`.
     ---------------------------------------------------------------------- */
  function dollars(v) {
    var n = parseFloat(String(v || '').replace(/[^0-9.]/g, ''));
    return isNaN(n) ? null : n;
  }
  /* THE OFFER, from config.js. Three packs: a single tin, 3 tins, 5 tins.
     The price of a pouch is never stored: it is the pack price over its
     tins times the pouches in a tin (formula.js perTin): $11 / 18 for a
     single tin. Savings are measured against the single tin's price.
     SHIPPING: no flat fee anywhere. Single tins and 3-packs pay the
     carrier-calculated rate at Shopify checkout; 5-packs ship free.
     With SUBSCRIPTIONS on, a 3- or 5-pack can also renew at its _SUB price
     at every frequency, a 5-tin subscription gets FREE_TINS extra tins in
     box FREE_TIN_BOX, and FOUNDING_PRICE_LOCK adds the locked-price line;
     the single tin is never a subscription. With PREORDER on, a
     subscription's first renewal is one interval after its first box
     ships. The 13c sheet, the 13d buy box and the homepage comparison all
     read these. */
  var SUBS = CFG.SUBSCRIPTIONS === true;
  var PREORDER = CFG.PREORDER === true;
  var SHOP_PRICES = {
    single: { tins: 1, one: dollars(CFG.PRICE_1), sub: null },
    pro:    { tins: 3, one: dollars(CFG.PRICE_3), sub: SUBS ? dollars(CFG.PRICE_3_SUB) : null },
    elite:  { tins: 5, one: dollars(CFG.PRICE_5), sub: SUBS ? dollars(CFG.PRICE_5_SUB) : null }
  };
  var POUCHES = (F && F.perTin) || 0;
  var FREE_TINS = Math.max(0, parseInt(CFG.FREE_TINS, 10) || 0);
  var FREE_BOX = Math.max(1, parseInt(CFG.FREE_TIN_BOX, 10) || 2);
  var priceLock = CFG.FOUNDING_PRICE_LOCK === true;
  var FREQS = (Array.isArray(CFG.FREQUENCIES_MONTHS) ? CFG.FREQUENCIES_MONTHS : [])
    .map(function (n) { return parseInt(n, 10); })
    .filter(function (n, i, all) { return n > 0 && n <= 12 && all.indexOf(n) === i; })
    .slice(0, 3);
  if (!FREQS.length) FREQS = [1];

  function money(n) {
    n = Math.round(n * 100) / 100;
    return '$' + (n % 1 ? n.toFixed(2) : String(n));
  }
  function cents(n) { return Math.round(n * 100) / 100; }
  function tinsLabel(n) { return n + (n === 1 ? ' tin' : ' tins'); }
  /* Only 5-packs ship free. Everything else pays the carrier's rate for
     the address, which only Shopify checkout knows: the site never shows a
     shipping amount. */
  function shipsFree(pack) { return pack === 'elite'; }
  function shipWords(pack) { return shipsFree(pack) ? 'Free shipping' : 'Shipping calculated at checkout'; }
  function canSubscribe(pack) { return SUBS && SHOP_PRICES[pack].sub > 0; }
  /* The plan a pack opens on: what the visitor picked, else Subscribe; a
     pack that cannot be a subscription (the single tin) is one time. */
  function planFor(pack, want) { return canSubscribe(pack) ? (want === 'one' ? 'one' : 'sub') : 'one'; }
  function freeTins(pack, mode) { return pack === 'elite' && mode === 'sub' && canSubscribe(pack) ? FREE_TINS : 0; }
  function freeTinLabel(n) { return n + ' free tin' + (n > 1 ? 's' : ''); }
  function freqLabel(m) { return m === 1 ? 'every month' : 'every ' + m + ' months'; }
  function freqShort(m) { return m === 1 ? 'month' : m + ' months'; }   // "$42 / 2 months"
  function packPrice(pack, mode) { return SHOP_PRICES[pack][mode === 'sub' && canSubscribe(pack) ? 'sub' : 'one']; }
  /* What the site can total: the pack. Shipping (where it is not free) and
     tax are added by Shopify at checkout. */
  function orderTotal(pack, mode) { return cents(packPrice(pack, mode)); }
  /* The savings basis: the single tin ($11). */
  function tinBase() { var b = SHOP_PRICES.single; return b.one > 0 ? b.one / b.tins : 0; }
  function perTin(pack, mode) { return cents(packPrice(pack, mode) / SHOP_PRICES[pack].tins); }
  /* The price of one pouch, shipping aside: the pack price over its
     pouches. A single tin is $11 / 18. */
  function perPouch(pack, mode) { return POUCHES > 0 ? cents(packPrice(pack, mode) / (SHOP_PRICES[pack].tins * POUCHES)) : null; }
  function saveVsTin(pack, mode) {
    var s = cents(SHOP_PRICES[pack].tins * tinBase() - packPrice(pack, mode));
    return s > 0 ? s : 0;
  }

  /* How long a box lasts, as a usage hint: pouches per day at a frequency,
     with a 30-day month. The tile closest to 1.5 a day is the best fit for
     someone who takes one or two. */
  function pouchRate(tins, m) { return tins * POUCHES / (30 * m); }
  function usageHint(tins, m) {
    var r = pouchRate(tins, m);
    if (r >= 2.5) return '~3 a day';
    if (r >= 1.7) return '~2 a day';
    if (r >= 1.25) return '~1–2 a day';
    if (r >= 0.85) return '~1 a day';
    return '~' + Math.max(1, Math.round(r * 7)) + ' a week';
  }
  function bestFit(tins) {
    var best = FREQS[0];
    FREQS.forEach(function (m) {
      if (Math.abs(pouchRate(tins, m) - 1.5) < Math.abs(pouchRate(tins, best) - 1.5)) best = m;
    });
    return best;
  }

  /* WHEN A PRE-ORDER SUBSCRIPTION FIRST RENEWS: one interval after its
     first box ships, never before ("2 months after your first box ships").
     The renewal text, the line by the button and the Shopify cart line all
     say it with these words. */
  function firstRenewal(every) {
    every = every || FREQS[0];
    return (every === 1 ? '1 month' : every + ' months') + ' after your first box ships';
  }
  /* The full auto-renewal disclosure (the order builder's "Terms" and the
     checkout sheet), only while SUBSCRIPTIONS is on. renewShort() says the
     same in one sentence, next to the button. While PREORDER is on both
     lead with the first-renewal rule. */
  function renewText(pack, every) {
    var p = SHOP_PRICES[pack], free = freeTins(pack, 'sub');
    every = every || FREQS[0];
    /* The ship date itself is on the line beside this text, in the buy box
       and in the sheet (shipsText), so it is not said twice. */
    return (PREORDER
      ? 'You pay for your first box today. Your first renewal is charged ' + firstRenewal(every) + ', never before, then '
      : 'Renews ') + freqLabel(every) + ' at ' + money(p.sub) + ' for ' + tinsLabel(p.tins) + ', ' +
      (shipsFree(pack) ? 'shipped free, plus any tax,' : 'plus the carrier-calculated shipping shown at checkout and any tax,') + ' until you cancel.' +
      (free ? ' Box ' + FREE_BOX + ' includes ' + freeTinLabel(free) + ' in the flavor you picked.' : '') +
      (priceLock ? ' Founding price: ' + money(p.sub) + ', locked while you stay subscribed.' : '') +
      ' Skip, swap or cancel any time from your account, before your next renewal date.';
  }
  function renewShort(pack, every) {
    var p = SHOP_PRICES[pack], rate = money(p.sub) + (shipsFree(pack) ? '' : ' + shipping') + ' ' + freqLabel(every || FREQS[0]);
    return PREORDER
      ? 'First renewal ' + firstRenewal(every) + ', then ' + rate + ' until you cancel.'
      : 'Renews at ' + rate + ' until you cancel.';
  }
  /* What a one-time pre-order costs to ship, in full: the sheet's terms and
     the buy box's note. This is the FAQ's rule (config.js SHIPPING_LINE),
     said for one pack. */
  function shipText(pack) {
    return shipsFree(pack)
      ? 'Free shipping: we cover the full cost.'
      : 'You pay the full carrier-calculated shipping rate for your address, shown at checkout before you pay.';
  }
  /* The estimated ship date and when the card is charged: next to the
     button, in the sheet, and on the Shopify cart line. */
  var SHIP_DATE = String(CFG.SHIP_DATE || '');
  function shipsText() { return 'Estimated ship date: ' + SHIP_DATE + '. Your card is charged today.'; }

  /* PACK CARDS (the buy box's), all from config.js prices.
     Subscribe strikes through the same pack's one-time price ([data-was]),
     the only price struck anywhere: one someone can actually pay for the
     same tins. A card may also carry a SAVE $X chip ([data-save], the
     saving against $11 a tin), a per-tin line ([data-vs]: "$10 a tin vs
     $11 for a single tin") and a FREE SHIPPING chip ([data-freeship], 5
     tins only); each is painted only where it exists. With SUBSCRIPTIONS
     off nothing is ever struck. */
  function paintPack(packEl, pack, mode) {
    var p = SHOP_PRICES[pack], sub = mode === 'sub';
    var was = $('[data-was]', packEl), vs = $('[data-vs]', packEl), chip = $('[data-save]', packEl), ship = $('[data-freeship]', packEl);
    var struck = sub && p.one > p.sub, save = saveVsTin(pack, mode);
    if (was) {
      was.hidden = !struck;
      was.textContent = '';
      if (struck) {
        var sr = document.createElement('span');
        sr.className = 'visually-hidden';
        sr.textContent = 'One-time price ';
        was.appendChild(sr);
        was.appendChild(document.createTextNode(money(p.one)));
      }
    }
    if (chip) { chip.hidden = !save; chip.textContent = save ? 'Save ' + money(save) : ''; }
    if (vs) {
      vs.hidden = false;
      vs.textContent = money(perTin(pack, mode)) + ' a tin' +
        (pack !== 'single' && tinBase() ? ' vs ' + money(tinBase()) + ' for a single tin' : '');
    }
    if (ship) ship.hidden = !shipsFree(pack);
  }

  var salesOpen = CFG.SALES_OPEN === true;
  /* The sheet exists only where the order builder is (section 13d), and only
     with SALES_OPEN. The builder's Checkout button dispatches
     `zelyte:checkout` with the pack, purchase option and mix. */
  var bundles = $('[data-order]');

  if (bundles && salesOpen) {
    (function () {
      var sheet = null, panel = null, lastFocus = null;
      var state = { pack: 'single', mode: 'one', every: FREQS[0], mint: 0, cherry: 0, bonus: null };
      var ui = {};
      var activeCheckout = null;

      function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = text;
        return n;
      }

      document.addEventListener('zelyte:checkout', function (e) {
        var d = e.detail || {};
        open(d.pack, d.mode, e.target && e.target.focus ? e.target : null, { mint: d.mint, cherry: d.cherry }, d.every, d.bonus);
      });

      function split(tins) {
        return { mint: Math.ceil(tins / 2), cherry: Math.floor(tins / 2) };
      }

      function stepper(key, label) {
        var row = el('div', 'step');
        var name = el('span', 'step__k', label);
        name.id = 'step-' + key;
        var minus = el('button', 'step__btn', '−');
        minus.type = 'button';
        minus.setAttribute('aria-label', 'One less ' + label);
        var n = el('output', 'step__n', '0');
        n.setAttribute('aria-labelledby', 'step-' + key);
        n.setAttribute('aria-live', 'polite');
        var plus = el('button', 'step__btn', '+');
        plus.type = 'button';
        plus.setAttribute('aria-label', 'One more ' + label);
        row.appendChild(name);
        var ctl = el('div', 'step__ctl');
        ctl.appendChild(minus); ctl.appendChild(n); ctl.appendChild(plus);
        row.appendChild(ctl);
        /* The two always add up to the pack: one more of this flavor is one
           fewer of the other. There is no invalid state to explain. */
        var other = key === 'mint' ? 'cherry' : 'mint';
        minus.addEventListener('click', function () {
          if (!activeCheckout && state[key] > 0) { state[key]--; state[other]++; paint(); }
        });
        plus.addEventListener('click', function () {
          if (!activeCheckout && state[other] > 0) { state[key]++; state[other]--; paint(); }
        });
        ui[key] = { n: n, minus: minus, plus: plus };
        return row;
      }

      function build() {
        sheet = el('div', 'wlp');
        sheet.id = 'pack-sheet';
        sheet.hidden = true;

        panel = el('div', 'wlp__panel is-dark');
        panel.setAttribute('role', 'dialog');
        panel.setAttribute('aria-modal', 'true');
        panel.setAttribute('aria-labelledby', 'pack-h');
        panel.setAttribute('tabindex', '-1');

        var close = el('button', 'wlp__x', '×');
        close.type = 'button';
        close.setAttribute('aria-label', 'Close');
        panel.appendChild(close);

        panel.appendChild(el('p', 'eyebrow', 'Your pre-order'));
        ui.h = el('h2', 'display wlp__h');
        ui.h.id = 'pack-h';
        panel.appendChild(ui.h);
        ui.lede = el('p', 'lede');
        panel.appendChild(ui.lede);

        var steps = el('div', 'steps');
        steps.appendChild(stepper('mint', 'Crispy Mint'));
        steps.appendChild(stepper('cherry', 'Black Cherry'));
        panel.appendChild(steps);

        var mode = el('div', 'mode');
        mode.setAttribute('role', 'group');
        mode.setAttribute('aria-label', 'Purchase option');
        ui.mode = mode;
        ui.modeBtns = [['one', 'One time'], ['sub', 'Subscribe']].map(function (m) {
          var b = el('button', 'mode__btn', m[1]);
          b.type = 'button';
          b.dataset.mode = m[0];
          b.addEventListener('click', function () {
            if (activeCheckout || b.disabled) return;
            state.mode = m[0]; paint(); say(ui.micro);
          });
          mode.appendChild(b);
          return b;
        });
        panel.appendChild(mode);

        ui.price = el('p', 'pack__price');
        panel.appendChild(ui.price);
        ui.terms = el('p', 'pack__terms');
        panel.appendChild(ui.terms);
        /* The estimated ship date and the charge, right above the button. */
        ui.ships = el('p', 'pack__ships');
        panel.appendChild(ui.ships);

        ui.go = el('button', 'btn pack__go', CFG.CTA_LABEL || 'Checkout');
        ui.go.type = 'button';
        ui.go.addEventListener('click', checkout);
        panel.appendChild(ui.go);

        ui.status = el('p', 'capture__micro', 'Secure checkout by Shopify. Launch codes go in on the next page.');
        ui.status.setAttribute('role', 'status');
        ui.status.setAttribute('aria-live', 'polite');
        ui.micro = ui.status.textContent;
        panel.appendChild(ui.status);

        sheet.appendChild(panel);
        document.body.appendChild(sheet);

        close.addEventListener('click', shut);
        sheet.addEventListener('mousedown', function (e) { if (e.target === sheet) shut(); });
        document.addEventListener('keydown', function (e) {
          if (!sheet || sheet.hidden) return;
          if (e.key === 'Escape') { shut(); return; }
          if (e.key !== 'Tab') return;
          var f = $$('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])', panel);
          if (!f.length) return;
          var first = f[0], last = f[f.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        });
      }

      function paint() {
        var p = SHOP_PRICES[state.pack];
        var sub = state.mode === 'sub';
        ui.h.textContent = tinsLabel(p.tins) + '.';
        ui.lede.textContent = p.tins === 1 ? 'Pick your flavor. Same formula in both.' : 'Split it however you like. Same formula in both.';
        ui.mode.hidden = !canSubscribe(state.pack);
        ['mint', 'cherry'].forEach(function (k) {
          var other = k === 'mint' ? 'cherry' : 'mint';
          ui[k].n.textContent = String(state[k]);
          ui[k].minus.disabled = !!activeCheckout || state[k] === 0;
          ui[k].plus.disabled = !!activeCheckout || state[other] === 0;
        });
        ui.modeBtns.forEach(function (b) {
          var on = b.dataset.mode === state.mode;
          b.classList.toggle('is-on', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
          b.disabled = !!activeCheckout || (b.dataset.mode === 'sub' && !sellingPlan(state.pack, state.every));
          if (b.dataset.mode === 'sub') b.title = sellingPlan(state.pack, state.every) ? '' : 'Subscriptions are not available yet.';
        });
        ui.go.disabled = !!activeCheckout;
        ui.go.setAttribute('aria-busy', activeCheckout ? 'true' : 'false');
        ui.price.textContent = money(packPrice(state.pack, state.mode)) + (sub ? ' / ' + freqShort(state.every) : '') +
          (shipsFree(state.pack) ? ' \u00b7 free shipping' : ' + shipping');
        /* The auto-renewal disclosure sits next to the button that agrees to
           it, in plain words, before any payment — which is what the FTC's
           negative-option rule and the state auto-renewal laws ask for. */
        ui.terms.textContent = sub
          ? renewText(state.pack, state.every)
          : 'One delivery. ' + shipText(state.pack);
        ui.ships.textContent = shipsText();
        ui.go.textContent = sub ? 'Subscribe' : (CFG.CTA_LABEL || 'Checkout');
      }

      function open(pack, mode, from, mix, every, bonus) {
        if (!SHOP_PRICES[pack]) return;
        document.dispatchEvent(new Event('zelyte:open-pack'));
        if (!sheet) build();
        cancelCheckout();
        every = FREQS.indexOf(Number(every)) > -1 ? Number(every) : FREQS[0];
        var requestedSubscription = mode === 'sub' && canSubscribe(pack);
        if (mode === 'sub' && !requestedSubscription) mode = 'one';
        if (requestedSubscription && !sellingPlan(pack, every)) mode = 'one';
        /* A mix from the order builder is used as is, if it adds up. */
        var tins = SHOP_PRICES[pack].tins;
        var s = mix && mix.mint >= 0 && mix.cherry >= 0 && mix.mint + mix.cherry === tins ? mix : split(tins);
        state = { pack: pack, mode: mode, every: every, mint: s.mint, cherry: s.cherry,
          bonus: bonus === 'mint' || bonus === 'cherry' ? bonus : null };
        paint();
        say(requestedSubscription && mode === 'one'
          ? (function (f) { return f.charAt(0).toUpperCase() + f.slice(1); })(freqLabel(every)) + ' is not available yet. You can order this pack once.'
          : ui.micro);
        lastFocus = from || document.activeElement;
        sheet.hidden = false;
        sheet.classList.add('is-on');
        document.body.classList.add('popup-open');
        panel.focus();
      }

      function shut() {
        if (!sheet || sheet.hidden) return;
        cancelCheckout();
        sheet.classList.remove('is-on');
        sheet.hidden = true;
        document.body.classList.remove('popup-open');
        if (lastFocus && lastFocus.focus) lastFocus.focus();
      }

      function say(msg, kind) {
        ui.status.textContent = msg;
        ui.status.classList.toggle('is-error', kind === 'error');
      }

      /* The public Storefront Cart API supports one-time and subscription
         purchases without a Buy Button or any Admin/private token. A fresh
         cart prevents earlier visits from adding unintended items. */
      function shopId(value, type) {
        if (typeof value === 'number' && (!Number.isSafeInteger(value) || value <= 0)) return null;
        var id = String(value || '').trim();
        if (/^[1-9]\d*$/.test(id)) return 'gid://shopify/' + type + '/' + id;
        return new RegExp('^gid://shopify/' + type + '/[1-9]\\d*$').test(id) ? id : null;
      }

      /* SELLING_PLAN is one plan per pack per frequency:
         { pro: { 1: id, 2: id, 3: id }, ... }. An empty slot is a frequency
         Shopify does not sell yet. A plain id per pack (the old shape) is a
         monthly plan. */
      function sellingPlan(pack, every) {
        if (!canSubscribe(pack)) return null;
        var shop = CFG.SHOP || {};
        var plans = shop.SELLING_PLAN && shop.SELLING_PLAN[pack];
        every = Number(every) || 1;
        var id = plans && typeof plans === 'object' ? plans[every] : (every === 1 ? plans : null);
        return shopId(id, 'SellingPlan');
      }

      function shopDomain(value) {
        var raw = String(value || '').trim();
        if (!raw) return null;
        if (!/^https:\/\//i.test(raw)) raw = 'https://' + raw;
        try {
          var url = new URL(raw);
          if (url.protocol !== 'https:' || url.username || url.password || url.port ||
              url.pathname !== '/' || url.search || url.hash) return null;
          var domain = url.hostname.toLowerCase();
          if (domain.length > 253 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(domain) ||
              !/\.[a-z]{2,}$/.test(domain) || domain.split('.').some(function (label) { return label.length > 63; })) return null;
          return domain;
        } catch (e) { return null; }
      }

      function checkoutError(message) {
        var error = new Error(message);
        error.checkoutMessage = message;
        return error;
      }

      function cancelCheckout() {
        var pending = activeCheckout;
        activeCheckout = null;
        if (pending) {
          clearTimeout(pending.timer);
          pending.controller.abort();
        }
        if (sheet) paint();
      }

      window.addEventListener('pageshow', function () {
        cancelCheckout();
        if (sheet) say(ui.micro);
      });

      async function checkout() {
        if (CFG.SALES_OPEN !== true) return;   // sales closed: never create a cart
        if (activeCheckout) return;
        var shop = CFG.SHOP || {};
        var domain = shopDomain(shop.DOMAIN);
        var variant = shopId(shop.VARIANTS && shop.VARIANTS[state.pack] &&
          shop.VARIANTS[state.pack][state.mint + '-' + state.cherry], 'ProductVariant');
        var plan = state.mode === 'sub' ? sellingPlan(state.pack, state.every) : null;
        if (state.mode === 'sub' && !plan) {
          say('Subscriptions are not available yet. Choose One time to order this pack.', 'error');
          return;
        }
        if (!domain || !variant) {
          say('This pack is not available for checkout yet. Please try again later.', 'error');
          return;
        }

        var pending = { controller: new AbortController(), timedOut: false, timer: null };
        activeCheckout = pending;
        paint();
        say('Opening secure checkout…');
        pending.timer = setTimeout(function () {
          pending.timedOut = true;
          pending.controller.abort();
        }, 15000);

        // Optional PUBLIC Storefront token only. Never put an Admin access
        // token, private Storefront token, or app client secret in config.js.
        var publicToken = String(shop.STOREFRONT_TOKEN || '').trim();
        var headers = { 'Content-Type': 'application/json' };
        if (publicToken) {
          if (/^shp[a-z]*_/i.test(publicToken) || /\s/.test(publicToken)) {
            clearTimeout(pending.timer);
            activeCheckout = null;
            paint();
            say('Storefront access is not configured correctly. Please try again later.', 'error');
            return;
          }
          headers['X-Shopify-Storefront-Access-Token'] = publicToken;
        }
        var line = { merchandiseId: variant, quantity: 1 };
        /* The estimated ship date rides on the line as a visible property:
           Shopify shows it under the item in checkout, on the order and in
           the confirmation email. From config.js SHIP_DATE, like every
           other place the date appears. */
        if (SHIP_DATE) line.attributes = [{ key: 'Estimated ship date', value: SHIP_DATE }];
        if (plan) line.sellingPlanId = plan;
        /* A pre-order subscription: when it first renews, in the customer's
           sight at checkout and on the order. Shopify itself would renew one
           interval after checkout; this is the date the owner moves each
           contract to (README "Pre-orders"). */
        if (plan && PREORDER) {
          line.attributes = (line.attributes || []).concat([{ key: 'First renewal', value: firstRenewal(state.every) }]);
        }
        /* The free tin in box FREE_BOX (5-tin subscriptions only) rides on
           the line as a hidden property (the leading underscore hides it
           from the customer). A Shopify Flow reads it and tags box 2 for the
           packer. No pick in the builder: the flavor they have fewer of. */
        if (plan && freeTins(state.pack, state.mode)) {
          var bonus = state.bonus || (state.mint < state.cherry ? 'mint' : 'cherry');
          line.attributes = (line.attributes || []).concat([{ key: '_free_tin_flavor', value: bonus === 'mint' ? 'Crispy Mint' : 'Black Cherry' }]);
        }
        try {
          var response = await fetch('https://' + domain + '/api/2026-07/graphql.json', {
            method: 'POST',
            headers: headers,
            credentials: 'omit',
            signal: pending.controller.signal,
            body: JSON.stringify({
              query: 'mutation ZelyteCheckout($input: CartInput!) {' +
                ' cartCreate(input: $input) {' +
                ' cart { checkoutUrl totalQuantity lines(first: 2) { nodes {' +
                ' quantity merchandise { ... on ProductVariant { id } }' +
                ' sellingPlanAllocation { sellingPlan { id } }' +
                ' } } } userErrors { field message code } warnings { code message } } }',
              variables: { input: { lines: [line] } }
            })
          });
          if (response.status === 429 || response.status === 430) {
            throw checkoutError('Shopify is busy right now. Please wait a moment and try again.');
          }
          // Shopify can return useful GraphQL errors with HTTP 400, including
          // a password-locked store. Read them before falling back to status.
          var result = await response.json().catch(function () { return {}; });
          if (!result || typeof result !== 'object') result = {};
          if (Array.isArray(result.errors) && result.errors.length) {
            var lockedStore = result.errors.some(function (error) {
              return /online store channel is locked|store.*password|access denied|unauthorized/i.test(error.message || '');
            });
            throw checkoutError(lockedStore
              ? 'Checkout is not open yet. Please come back when the store launches.'
              : 'Secure checkout is temporarily unavailable. Please try again.');
          }
          if (!response.ok) {
            throw checkoutError('Secure checkout is temporarily unavailable. Please try again.');
          }
          var created = result.data && result.data.cartCreate;
          if (!created) throw checkoutError('Shopify could not prepare your checkout. Please try again.');
          if (created.userErrors && created.userErrors.length) {
            var planError = created.userErrors.some(function (error) {
              return /selling.?plan/i.test((error.field || []).join('.') + ' ' + error.code);
            });
            throw checkoutError(planError
              ? 'This subscription is not available right now. Choose One time or try again later.'
              : 'This pack is not available right now. Please choose another mix or try again later.');
          }
          var cart = created.cart;
          var lines = cart && cart.lines && cart.lines.nodes;
          var added = lines && lines[0];
          var actualPlan = added && added.sellingPlanAllocation && added.sellingPlanAllocation.sellingPlan.id;
          if (!cart || cart.totalQuantity !== 1 || !lines || lines.length !== 1 ||
              !added || added.quantity !== 1 || !added.merchandise || added.merchandise.id !== variant ||
              (actualPlan || null) !== plan || (created.warnings && created.warnings.length)) {
            throw checkoutError('Shopify could not confirm the pack you selected. Please try again.');
          }
          var checkoutUrl;
          try { checkoutUrl = new URL(cart.checkoutUrl); } catch (e) {
            throw checkoutError('Shopify did not return a valid checkout. Please try again.');
          }
          if (checkoutUrl.protocol !== 'https:' || checkoutUrl.username || checkoutUrl.password) {
            throw checkoutError('Shopify did not return a valid checkout. Please try again.');
          }
          /* The store's primary checkout domain may differ from its API domain.
             Use Shopify's returned URL without constructing or rewriting it. */
          if (activeCheckout === pending && !pending.controller.signal.aborted) {
            window.location.assign(checkoutUrl.href);
          }
        } catch (error) {
          if (activeCheckout !== pending) return;
          say(pending.timedOut
            ? 'Checkout took too long to respond. Check your connection and try again.'
            : error.checkoutMessage || 'Could not connect to Shopify. Check your connection and try again.', 'error');
        } finally {
          clearTimeout(pending.timer);
          if (activeCheckout === pending) {
            activeCheckout = null;
            paint();
          }
        }
      }
    })();
  }

  /* 13d. THE BUY BOX =======================================================
     shop.html, the one product page (markup: .buy.order[data-order]). Two
     steps, then the button:

       1. Flavor: Crispy Mint | Black Cherry | Mix both. A flavor puts every
          tin in it; Mix both (3 and 5 tins only) opens the mixer, a [− n +]
          stepper a flavor. The steppers are linked: one more of one is one
          fewer of the other (the 13c sheet's rule), so the counts always add
          up to the pack and there is nothing to get wrong.
       2. Pack: a single tin, 3 tins or 5 tins, each with what it costs to
          ship (free on 5 tins, the carrier's rate at checkout otherwise).
       3. Plan (3 and 5 tins only): Subscribe or One time. A single tin is
          one time only, so the step is hidden on it. 3 and 5 tins open on
          Subscribe until the visitor picks One time; the pick is kept as
          they move between packs. Hidden altogether while SUBSCRIPTIONS is
          off in config.js.

     Under the steps, the order line (pouches and the price of a pouch,
     worked out from the pack price) and the PRE-ORDER button with the
     estimated ship date beside it. The button hands the order to the 13c
     sheet. Under that, the small "email me updates" form (section 13).
     With SALES_OPEN false the button is hidden and the form is all there
     is.

     The flavor the box is mostly in leads: it sets <body data-sku>, which
     paints the gallery stage, the buttons and every selected edge (CSS
     17f). Packs are 1, 3 or 5 tins, so there is never a tie.

     Starting state, from the URL (the homepage flavor cards, the old flavor
     pages' redirects and links saved by the old reserve form all land
     here): ?pack=1|3|5&mint=N&cherry=N, and for 3 or 5 tins
     &plan=sub|once&every=1|2|3&bonus=mint|cherry. ?flavor=crispy-mint|
     black-cherry (also mint|cherry) puts every tin in that flavor when no
     counts are given. Anything missing or invalid falls back to the
     default: one tin of Crispy Mint. Every change after that is written
     back with history.replaceState, so the address always rebuilds this
     order.

     Each paint also dispatches `zelyte:order` on document with the order
     (orderNow() returns the same), which the gallery (13f) draws its
     "Your box" frame from.
     ====================================================================== */
  var order = $('[data-order]');
  var orderChoice = null;   // section 13 reads it when the order form submits
  var orderSnap = null;     // the same choice for analytics (section 1 track)
  var orderNow = null;      // the gallery (13f) reads the current order
  if (order) {
    (function () {
      var card = order.closest('.stack__card') || order;
      document.body.classList.add('has-order');
      var q = {};
      location.search.replace(/^\?/, '').split('&').forEach(function (kv) {
        var p = kv.split('=');
        try { if (p[0]) q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); } catch (e) {}
      });
      var NAMES = { mint: 'Crispy Mint', cherry: 'Black Cherry' };
      var SLUG = { mint: 'crispy-mint', cherry: 'black-cherry' };
      var hadParams = ['pack', 'plan', 'every', 'mint', 'cherry', 'flavor', 'bonus'].some(function (k) { return k in q; });
      function count(v) { return /^\d{1,2}$/.test(String(v)) ? parseInt(v, 10) : null; }
      function flavorOf(v) {
        v = String(v || '').toLowerCase();
        return v === 'crispy-mint' || v === 'mint' ? 'mint' : v === 'black-cherry' || v === 'cherry' ? 'cherry' : null;
      }
      function otherOf(k) { return k === 'mint' ? 'cherry' : 'mint'; }

      var st = {
        pack: q.pack === '5' ? 'elite' : q.pack === '3' ? 'pro' : 'single',
        mode: 'one', want: null,
        every: 0, mint: 0, cherry: 0, everyChosen: false, bonus: 'cherry', bonusChosen: false
      };
      /* The plan: what the visitor picked (st.want, from the Plan step or a
         link to a 3- or 5-tin order), else Subscribe. A pack that cannot be
         a subscription is one time and leaves the pick alone. */
      if (canSubscribe(st.pack) && 'plan' in q) st.want = q.plan === 'once' || q.plan === 'one' ? 'one' : 'sub';
      function fitMode() { st.mode = planFor(st.pack, st.want); }
      fitMode();
      if (q.bonus === 'mint' || q.bonus === 'cherry') { st.bonus = q.bonus; st.bonusChosen = true; }
      /* The free tin, until they pick: the flavor with fewer tins, so they
         try both; Black Cherry on a tie. */
      function fitBonus() { if (!st.bonusChosen) st.bonus = st.mint < st.cherry ? 'mint' : 'cherry'; }
      /* The flavor the page is drawn in: the one most of the box is in. */
      function lead() { return st.cherry > st.mint ? 'cherry' : 'mint'; }
      var linkEvery = parseInt(q.every, 10);
      if (FREQS.indexOf(linkEvery) > -1 && String(linkEvery) === q.every) { st.every = linkEvery; st.everyChosen = true; }
      else st.every = bestFit(SHOP_PRICES[st.pack].tins);

      (function () {
        var tins = SHOP_PRICES[st.pack].tins, m = count(q.mint), c = count(q.cherry);
        if (m !== null && c !== null && m + c === tins) { st.mint = m; st.cherry = c; }
        else if (m !== null && c === null && !('cherry' in q) && m <= tins) { st.mint = m; st.cherry = tins - m; }
        else if (c !== null && m === null && !('mint' in q) && c <= tins) { st.cherry = c; st.mint = tins - c; }
        else { var f = flavorOf(q.flavor) || 'mint'; st[f] = tins; st[otherOf(f)] = 0; }
      })();
      fitBonus();

      function one(sel) { return $(sel, order); }
      function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = text;
        return n;
      }
      var radios = $$('input[name="o-pack"]', order);
      var planEl = one('[data-plan]');
      var planIns = $$('input[name="o-plan"]', order);
      var planBody = one('[data-plan-body]');
      var every = one('[data-every]');
      var ui = {
        mixToggle: one('[data-mix-toggle]'), mixBodies: $$('[data-mix-body]', order), hint: one('[data-every-hint]'),
        bonusLine: one('[data-bonus-line]'), bonusPre: one('[data-bonus-pre]'),
        btn: one('[data-order-btn]'),
        termsLine: one('[data-order-terms-line]'), termsShort: one('[data-order-terms-short]'), terms: one('[data-order-terms]'),
        tlink: one('.sum__tlink'),
        line: one('[data-order-line]'), ship: one('[data-order-ship]')
      };
      var pps = $$('[data-pp]', order);
      var picks = $$('[data-pick]');   // the tiles, and the gallery's last frame
      var bonusIns = $$('input[name="o-bonus"]', order);
      var form = $('.order__form', order);
      var go = one('[data-order-go]');
      /* The sticky mobile bar (2b) stands in for this box once it has left
         the screen: the same choice, price and button. */
      var bar = $('#cta-bar');
      var barK = bar && $('[data-bar-k]', bar), barV = bar && $('[data-bar-v]', bar);
      var barBtn = bar && $('[data-bar-btn]', bar);

      /* 1. Flavor: the three tiles, and the mixer's steppers. */
      var rows = {};
      $$('[data-mix]', order).forEach(function (row) {
        var k = row.dataset.mix;
        rows[k] = { row: row, n: $('.fl__n', row), minus: $('[data-step="-1"]', row), plus: $('[data-step="1"]', row) };
        row.addEventListener('click', function (e) {
          var b = e.target.closest('[data-step]');
          if (!b || b.disabled) return;
          var other = otherOf(k);
          var d = parseInt(b.dataset.step, 10);
          if (d < 0 && st[k] > 0) { st[k]--; st[other]++; }
          else if (d > 0 && st[other] > 0) { st[k]++; st[other]--; }
          else return;
          changed();
          track('flavor_changed', snap('stepper'));
        });
      });
      document.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-pick]');
        if (!b) return;
        var k = flavorOf(b.dataset.pick), tins = SHOP_PRICES[st.pack].tins;
        if (!k) return;
        var wasMix = mixOpen;
        mixOpen = false;   // a flavor for every tin: the steppers fold away
        if (st[k] === tins) { if (wasMix) paint(); return; }
        st[k] = tins; st[otherOf(k)] = 0;
        changed();
        track('flavor_changed', snap(order.contains(b) ? 'tile' : 'gallery'));
      });
      /* Mix both: the mixer opens under the tiles, the pack split toward
         the lead flavor (5 is 3 + 2, 3 is 2 + 1). A flavor tile closes it
         again. Open on arrival when the link is mixed. */
      var mixOpen = st.mint > 0 && st.cherry > 0 && SHOP_PRICES[st.pack].tins > 1;
      if (ui.mixToggle) {
        ui.mixToggle.addEventListener('click', function () {
          var tins = SHOP_PRICES[st.pack].tins, k = lead();
          if (mixOpen || tins < 2) return;
          mixOpen = true;
          if (!(st.mint && st.cherry) && tins > 1) { st[k] = Math.ceil(tins / 2); st[otherOf(k)] = tins - st[k]; }
          changed();
          track('flavor_changed', snap('mix'));
        });
      }

      /* 2. Pack. A change keeps the split's shape. */
      radios.forEach(function (r) {
        r.addEventListener('change', function () {
          if (!r.checked || r.value === st.pack) return;
          var was = st.mint + st.cherry;
          st.pack = r.value;
          var tins = SHOP_PRICES[st.pack].tins;
          st.mint = Math.round(st.mint / was * tins);
          st.cherry = tins - st.mint;
          if (tins < 2 || !(st.mint && st.cherry)) mixOpen = false;
          fitMode();
          if (!st.everyChosen) st.every = bestFit(tins);
          changed();
          track('pack_selected', snap());
        });
      });

      /* 3. Plan: Subscribe or One time; how often; the free tin's flavor. */
      planIns.forEach(function (r) {
        r.addEventListener('change', function () {
          if (!r.checked) return;
          if (!canSubscribe(st.pack)) return;
          st.want = r.value === 'sub' ? 'sub' : 'one';
          fitMode();
          changed();
          track('plan_selected', snap());
        });
      });
      /* How often: one segment per FREQUENCIES_MONTHS entry ("2 months"),
         and under them one line with the usage hint for the pack ("about
         1–2 pouches a day"); paint() rewrites it per pack. */
      var opts = [];
      if (every) {
        var seg0 = $('.seg__opt', every);
        every.textContent = '';
        every.style.setProperty('--n', FREQS.length);
        FREQS.forEach(function (m) {
          var o = seg0 ? seg0.cloneNode(true) : el('label', 'seg__opt');
          var r = $('input', o) || o.appendChild(el('input', 'seg__in'));
          var t = $('span', o) || o.appendChild(el('span'));
          r.type = 'radio'; r.name = 'o-every'; r.value = String(m); r.checked = false;
          r.removeAttribute('checked');
          t.textContent = freqShort(m).replace(/^month$/, '1 month');
          every.appendChild(o);
          opts.push({ m: m, r: r });
        });
        every.addEventListener('change', function (e) {
          var m = parseInt(e.target.value, 10);
          if (FREQS.indexOf(m) < 0 || m === st.every) return;
          st.every = m; st.everyChosen = true;
          changed();
          track('frequency_selected', snap());
        });
      }
      /* The free tin's flavor: two segments. */
      bonusIns.forEach(function (r) {
        r.addEventListener('change', function () {
          if (!r.checked || !flavorOf(r.value) || r.value === st.bonus) return;
          st.bonus = r.value; st.bonusChosen = true;
          changed();
          track('bonus_flavor_selected', snap());
        });
      });
      if (ui.tlink && ui.terms) {
        ui.tlink.addEventListener('click', function () {
          var open = ui.terms.hidden;
          ui.terms.hidden = !open;
          ui.tlink.setAttribute('aria-expanded', open ? 'true' : 'false');
        });
      }

      function query() {
        var tins = SHOP_PRICES[st.pack].tins, sub = st.mode === 'sub';
        return 'pack=' + tins + (canSubscribe(st.pack) ? '&plan=' + (sub ? 'sub' : 'once') : '') + (sub ? '&every=' + st.every : '') +
          '&mint=' + st.mint + '&cherry=' + st.cherry + (freeTins(st.pack, st.mode) ? '&bonus=' + st.bonus : '');
      }
      function syncUrl() {
        if (!window.history || !history.replaceState) return;
        try { history.replaceState(history.state, '', location.pathname + '?' + query() + location.hash); } catch (e) {}
      }
      /* The buttons carry the pack's price. Shipping is never in it: it is
         free on 5 tins and worked out by the carrier at checkout otherwise. */
      function label() {
        var sub = st.mode === 'sub', t = money(orderTotal(st.pack, st.mode));
        return (sub ? 'Subscribe' : (CFG.CTA_LABEL || 'Pre-order')) + ' · ' + t;
      }
      function setInert(node, on) {
        if (!node) return;
        node.inert = on;
        if (on) node.setAttribute('inert', ''); else node.removeAttribute('inert');
        node.setAttribute('aria-hidden', on ? 'true' : 'false');
      }
      /* A fold (CSS 17f) closes to nothing and takes its controls out of
         the tab order. Once open it stops clipping (.is-open, after its
         240ms), so a ring or an edge at its border shows whole. */
      function shut(node, on) {
        if (!node) return;
        var wasOpen = !node.classList.contains('is-shut');
        node.classList.toggle('is-shut', on);
        setInert(node, on);
        clearTimeout(node.zOpenT);
        if (on) { node.classList.toggle('is-open', false); return; }
        if (wasOpen && node.classList.contains('is-open')) return;
        if (reduced || !order.classList.contains('is-live')) node.classList.add('is-open');
        else node.zOpenT = setTimeout(function () { node.classList.add('is-open'); }, 260);
      }
      /* A segmented control's thumb (CSS 17f .seg) slides to segment i. */
      function seg(node, i) {
        var s = node && (node.classList.contains('seg') ? node : $('.seg', node));
        if (s) s.style.setProperty('--i', i);
      }
      /* "~1–2 a day" as a sentence's end: "1–2 pouches a day". */
      function hintLong(tins, m) {
        return usageHint(tins, m).replace(/^~/, '').replace(/^(\S+) a /, function (_, n) {
          return n + (n === '1' ? ' pouch a ' : ' pouches a ');
        });
      }

      /* Feedback after the first paint: a number that changes bumps (CSS
         17f; off under reduced motion). */
      var live = false;
      function put(node, text) {
        if (!node || node.textContent === text) return;
        node.textContent = text;
        if (!live) return;
        node.classList.remove('is-bump');
        void node.offsetWidth;
        node.classList.add('is-bump');
      }

      function detail() {
        var p = SHOP_PRICES[st.pack], free = freeTins(st.pack, st.mode);
        return {
          pack: st.pack, tins: p.tins, mode: st.mode, every: st.mode === 'sub' ? st.every : null,
          mint: st.mint, cherry: st.cherry, lead: lead(), bonus: free ? st.bonus : null, free: free,
          pouches: p.tins * POUCHES, perPouch: perPouch(st.pack, st.mode) === null ? '' : money(perPouch(st.pack, st.mode)),
          ship: shipsFree(st.pack) ? 'Free' : 'At checkout', total: money(orderTotal(st.pack, st.mode)),
          names: NAMES
        };
      }
      orderNow = detail;

      function paint() {
        var p = SHOP_PRICES[st.pack];
        var sub = st.mode === 'sub';
        var tins = p.tins;
        var k0 = lead();

        /* The page's flavor. */
        document.body.dataset.sku = k0;

        /* Pack cards: prices, strike, SAVE pill, per pouch. */
        radios.forEach(function (r) {
          r.checked = r.value === st.pack;
          paintPack(r.closest('.pack'), r.value, st.mode);
        });
        syncPacks();
        card.classList.toggle('is-mode-sub', sub);
        card.classList.toggle('is-mode-one', !sub);
        pps.forEach(function (n) {
          var b = n.dataset.pp.split(':');
          if (SHOP_PRICES[b[0]]) n.textContent = money(perPouch(b[0], b[1] === 'sub' ? 'sub' : 'one'));
        });

        /* Plan: only where the pack can be a subscription at all. */
        if (planEl) planEl.hidden = !canSubscribe(st.pack);
        planIns.forEach(function (r) { r.checked = (r.value === 'sub') === sub; });
        if (planEl) planEl.classList.toggle('is-once', !sub);
        shut(planBody, !sub);
        seg(planEl, sub ? 0 : 1);
        opts.forEach(function (x, i) { x.r.checked = x.m === st.every; if (x.r.checked) seg(every, i); });
        if (ui.hint) ui.hint.textContent = 'About ' + hintLong(tins, st.every) + '.';
        /* The free tin: 5-tin subscriptions only, in box FREE_TIN_BOX. */
        var freeN = freeTins(st.pack, 'sub');
        if (ui.bonusLine) ui.bonusLine.hidden = !freeN;
        if (ui.bonusPre) ui.bonusPre.textContent = (freeN > 1 ? freeN + ' free tins' : 'Free tin') + ' in box ' + FREE_BOX;
        bonusIns.forEach(function (r, i) { r.checked = r.value === st.bonus; if (r.checked) seg(r.closest('.seg'), i); });

        /* The mixer: counts, stepper limits, which flavor leads. */
        ['mint', 'cherry'].forEach(function (k) {
          var other = otherOf(k);
          if (!rows[k]) return;
          put(rows[k].n, String(st[k]));
          rows[k].minus.disabled = st[k] === 0;
          rows[k].plus.disabled = st[other] === 0;
          rows[k].row.classList.toggle('is-lead', k === k0);
          rows[k].row.classList.toggle('is-in', st[k] > 0);
        });
        /* The tiles: a flavor is pressed when every tin is in it (and, in
           the buy box, the mixer is shut); Mix both while the mixer is open.
           The gallery's Pick buttons follow the box alone. */
        picks.forEach(function (b) {
          var all = st[flavorOf(b.dataset.pick)] === tins;
          b.setAttribute('aria-pressed', all && !(mixOpen && order.contains(b)) ? 'true' : 'false');
        });
        order.classList.toggle('is-mix', mixOpen);
        order.classList.toggle('is-single', tins < 2);
        if (ui.mixToggle) ui.mixToggle.hidden = tins < 2;
        ui.mixBodies.forEach(function (n) { shut(n, !mixOpen); });
        if (ui.mixToggle) {
          ui.mixToggle.setAttribute('aria-pressed', mixOpen ? 'true' : 'false');
          ui.mixToggle.setAttribute('aria-expanded', mixOpen ? 'true' : 'false');
        }

        var shipFree = shipsFree(st.pack);
        var text = label();
        put(ui.btn, text);
        if (go) go.textContent = text;
        /* The order line: pouches and what one costs, from the pack price. */
        var pp = perPouch(st.pack, st.mode);
        if (ui.line) put(ui.line, tinsLabel(tins) + ' · ' + (tins * POUCHES) + ' pouches' + (pp === null ? '' : ' · ' + money(pp) + ' a pouch'));
        if (ui.ship) ui.ship.textContent = shipText(st.pack);
        if (ui.termsLine) ui.termsLine.hidden = !sub;
        if (ui.termsShort) {
          ui.termsShort.textContent = sub ? renewShort(st.pack, st.every) : '';
        }
        if (ui.terms) {
          ui.terms.textContent = sub ? renewText(st.pack, st.every) : '';
          if (!sub) { ui.terms.hidden = true; if (ui.tlink) ui.tlink.setAttribute('aria-expanded', 'false'); }
        }

        /* The bar */
        if (barK) {
          barK.textContent = tinsLabel(tins);
          var which = document.createElement('i');   // drops out where it does not fit (17f)
          which.textContent = ' · ' + (st.mint && st.cherry ? 'Mint + Cherry' : NAMES[k0]);
          barK.appendChild(which);
        }
        if (barV) barV.textContent = money(orderTotal(st.pack, st.mode)) + (sub ? ' / ' + freqShort(st.every) : shipFree ? ' · free shipping' : ' + shipping');
        if (barBtn) barBtn.textContent = salesOpen ? (sub ? 'Subscribe' : (CFG.CTA_LABEL || 'Pre-order')) : formLabel();

        var d = detail(), ev;
        try { ev = new CustomEvent('zelyte:order', { detail: d }); }
        catch (err) { ev = document.createEvent('CustomEvent'); ev.initCustomEvent('zelyte:order', false, false, d); }
        document.dispatchEvent(ev);
      }

      function changed() { fitBonus(); paint(); syncUrl(); }

      /* The launch email links to the live site, so the saved link uses the
         page's canonical https origin, not a preview or local host. */
      function siteOrigin() {
        var c = $('link[rel="canonical"]');
        try { if (c) { var u = new URL(c.href); if (u.protocol === 'https:') return u.origin; } } catch (e) {}
        return location.origin;
      }
      orderChoice = function () {
        return {
          pack: st.pack, plan: st.mode === 'sub' ? 'sub' : 'once', every: st.mode === 'sub' ? st.every : null,
          mint: st.mint, cherry: st.cherry, flavor: SLUG[lead()],
          bonus: freeTins(st.pack, st.mode) ? st.bonus : null,
          url: siteOrigin() + '/shop.html?' + query()
        };
      };
      /* The selection as analytics sees it (section 1 track): no email. */
      function snap(where) {
        var c = orderChoice(), d = {
          pack: c.pack, tins: SHOP_PRICES[c.pack].tins, plan: c.plan, every: c.every,
          mint: c.mint, cherry: c.cherry, bonus: c.bonus,
          shipping: shipsFree(c.pack) ? 'free' : 'carrier', total: orderTotal(c.pack, st.mode), page: location.pathname
        };
        if (where) d.where = where;
        return d;
      }
      orderSnap = snap;
      var mainBtn = form && $('[data-order-btn]', form);
      if (mainBtn) mainBtn.addEventListener('click', function () { track('cta_clicked', snap('order')); });
      var fromBar = false;   // the bar clicks `go` when sales are open: one event, from the bar
      if (go) go.addEventListener('click', function () { track('cta_clicked', snap(fromBar ? 'bar' : 'order')); });

      if (salesOpen && go) {
        go.hidden = false;
        go.addEventListener('click', function () {
          var detail = { pack: st.pack, mode: st.mode, every: st.every, mint: st.mint, cherry: st.cherry,
            bonus: freeTins(st.pack, st.mode) ? st.bonus : null };
          var ev;
          try { ev = new CustomEvent('zelyte:checkout', { bubbles: true, detail: detail }); }
          catch (err) { ev = document.createEvent('CustomEvent'); ev.initCustomEvent('zelyte:checkout', true, false, detail); }
          go.dispatchEvent(ev);
        });
      }
      /* The bar's button is the buy box's own: it opens the order sheet.
         While sales are closed it goes to the email field instead. */
      if (barBtn) {
        barBtn.addEventListener('click', function (e) {
          if (!(salesOpen && go)) track('cta_clicked', snap('bar'));
          var target = salesOpen && go ? go : form && $('input[type="email"]', form);
          if (!target) return;
          e.preventDefault();
          if (salesOpen && go) { fromBar = true; go.click(); fromBar = false; return; }
          target.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
          target.focus({ preventScroll: true });
        });
      }

      paint();
      /* The first paint lands without motion: styles settle (folds shut
         instantly) before .is-live turns transitions and feedback on. */
      void order.offsetWidth;
      live = true;
      order.classList.add('is-live');
      document.body.classList.add('is-live');
      if (hadParams) syncUrl();
    })();
  }


  /* 13e. HOW ZELYTE COMPARES ==============================================
     index.html #compare. Every number comes from data: the competitors from
     competitors.js (window.ZELYTE_COMPETITORS), ZELYTE's prices from
     config.js (SHOP_PRICES, section 13c) and its formula from formula.js.

     Same basis for every brand. Price per pouch is the best pack price
     divided by the pouches in it: "one" on the one-time price, "sub" on the
     ongoing subscription price. No first-order promo and no shipping on
     either side. Each brand is priced on its own, one pouch each: no brand
     is added to another. Rounded once, by money(). Ultra sells by
     subscription only, so its "one" is null and reads "Subscription only".

     ZELYTE's packs are the single tin, 3 tins and 5 tins; the table shows
     the lowest and the notes list all three, each worked out from its
     price ($11 / 18 for the single tin). The card carries the Subscribe /
     Buy once toggle (section 12b). Were SUBSCRIPTIONS turned off, ZELYTE
     would have no "sub" price: the toggle is then hidden and the card
     shows one-time prices only.

     compareRows() is pure, between the markers, so scripts/test-compare.mjs
     can run it on the real data files. This only fills the cells and the
     "How we priced this" notes. No animation.
     ====================================================================== */
  /* compareRows:start */
  function compareRows(C, prices, perTin, money) {
    function best(list) {
      var m = null;
      list.forEach(function (x) { if (x && x.v != null && (m === null || x.v < m.v)) m = x; });
      return m;
    }
    var us = { sub: null, one: null }, usPacks = { sub: [], one: [] };
    ['sub', 'one'].forEach(function (mode) {
      Object.keys(prices).forEach(function (k) {
        var p = prices[k], n = p.tins * perTin;
        if (p[mode] > 0 && n > 0) {
          usPacks[mode].push({ v: p[mode] / n, how: p.tins + (p.tins === 1 ? ' tin' : ' tins') + ', $' + p[mode] + ' / ' + n + ' pouches' });
        }
      });
      us[mode] = best(usPacks[mode]);
    });
    var each = {};
    C.order.forEach(function (id) {
      var b = C.brands[id], s = b.subscribe || {};
      var one = b.oneTime ? best(b.packs.map(function (pk) {
        var n = pk.cans * b.perCan;
        return { v: pk.price / n, how: pk.note + ', $' + pk.price + ' / ' + n + ' pouches' };
      })) : null;
      var sub = null;
      if (s.listPerCan) {
        var can = s.listPerCan * (1 - (s.promoPct || 0) / 100);
        sub = { v: can / b.perCan, how: '$' + s.listPerCan + ' a can, ' + s.promoPct + '% off at ' + s.promoMinCans + '+ cans (' + s.promo + ') = ' + money(can) + ' / ' + b.perCan + ' pouches' };
      } else if (s.pct != null) {
        sub = best(b.packs.map(function (pk) {
          var n = pk.cans * b.perCan, net = pk.price * (1 - s.pct / 100);
          return { v: net / n, how: pk.note + ', $' + pk.price + ' less ' + s.pct + '% = ' + money(net) + ' / ' + n + ' pouches' };
        }));
      }
      each[id] = { sub: sub, one: one };
    });
    return { us: us, usPacks: usPacks, each: each };
  }
  /* compareRows:end */

  (function () {
    var card = $('#compare');
    var C = window.ZELYTE_COMPETITORS;
    if (!card || !C || !F) return;
    var R = compareRows(C, SHOP_PRICES, F.perTin, money);
    /* No subscription to compare: one-time prices, and no toggle. */
    if (!SUBS) {
      card.classList.remove('is-mode-sub');
      card.classList.add('is-mode-one');
      var modes = $('.cmp__modes', card);
      if (modes) modes.hidden = true;
    }
    var ICON = {
      yes: '<svg class="cmp__ic" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M4 10.5l4 4 8-9"/></svg><span class="visually-hidden">Yes</span>',
      no: '<svg class="cmp__ic cmp__ic--no" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="6.5"/></svg><span class="visually-hidden">No</span>'
    };
    var usBoth = !!(F.perPouch.caffeine && F.order.length > 1);
    function price(x, brand) {
      if (x) return money(x.v);
      return brand && !brand.oneTime ? 'Subscription only' : '';
    }
    $$('[data-cmp]', card).forEach(function (el) {
      var bits = el.dataset.cmp.split(':'), id = bits[0], f = bits[1];
      if (id === 'checked') { el.textContent = C.checkedLabel; return; }
      var b = id === 'us' ? null : C.brands[id];
      if (id !== 'us' && !b) return;
      if (f === 'both') { el.innerHTML = (id === 'us' ? usBoth : b.both) ? ICON.yes : ICON.no; return; }
      if (id === 'us') { el.textContent = price(R.us[f]); return; }
      if (f === 'sub' || f === 'one') {
        el.textContent = price(R.each[id][f], b);
        if (!R.each[id][f]) el.classList.add('is-na');
        return;
      }
      if (f === 'caffeine') el.textContent = b.caffeine;
      else if (f === 'electrolytes') el.textContent = b.electrolyteTypes ? b.electrolyteTypes + (b.electrolyteTypes === 1 ? ' type' : ' types') : 'None';
      else if (f === 'perCan') el.textContent = String(b.perCan);
    });

    /* How we priced this: per pouch on both bases, the promos left out,
       Ultra's offer, the shared facts and the sources. */
    var how = $('[data-cmp-how]', card);
    if (!how) return;
    function node(tag, text, cls) {
      var n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text) n.textContent = text;
      return n;
    }
    function line(name, sub, one) {
      var li = node('li');
      li.appendChild(node('b', name + ' '));
      /* One-time prices only while we sell no subscription. A brand that
         sells by subscription only has no price in the table; its ongoing
         subscription price is given here so nothing is hidden. */
      li.appendChild(document.createTextNode(SUBS
        ? 'Subscribe ' + (sub ? money(sub.v) + ' a pouch (' + sub.how + ')' : 'not offered') + '. ' +
          'Buy once ' + (one ? money(one.v) + ' a pouch (' + one.how + ')' : 'not offered: subscription only') + '.'
        : (one ? money(one.v) + ' a pouch (' + one.how + ').'
          : 'Subscription only, so no one-time price' + (sub ? '. On subscription: ' + money(sub.v) + ' a pouch (' + sub.how + ').' : '.'))));
      return li;
    }
    var list = node('ul', '', 'cmp__how-list');
    /* Every ZELYTE pack, each from its own price, on each basis it is sold
       on; the table shows the lowest of each. */
    function packs(all) {
      return all.map(function (x) { return money(x.v) + ' a pouch (' + x.how + ')'; }).join('; ');
    }
    var ours = node('li');
    ours.appendChild(node('b', 'ZELYTE '));
    ours.appendChild(document.createTextNode(
      (SUBS && R.usPacks.sub.length ? 'Subscribe ' + packs(R.usPacks.sub) + '. Buy once ' : '') +
      packs(R.usPacks.one) + '. The table shows the lowest' + (SUBS ? ' of each.' : '.')));
    list.appendChild(ours);
    C.order.forEach(function (id) { list.appendChild(line(C.brands[id].name, R.each[id].sub, R.each[id].one)); });
    how.appendChild(list);

    var notes = node('ul', '', 'cmp__how-list');
    var left = [];
    C.order.forEach(function (id) { if (C.brands[id].leftOut) left.push(C.brands[id].name + "'s " + C.brands[id].leftOut); });
    notes.appendChild(node('li', 'We left out shipping for every brand' + (SUBS && FREE_TINS ? ', our free tin (box ' + FREE_BOX + ' of a 5-tin subscription)' : '') + ' and' +
      " every brand's first-order promos" + (left.length ? ' (' + left.join('; ') + ')' : '') + '.'));
    if (!SUBS) notes.appendChild(node('li', "Every price is the brand's regular one-time price for its best-priced pack."));
    C.order.forEach(function (id) {
      var s = C.brands[id].subscribe || {};
      if (s.promo) notes.appendChild(node('li', C.brands[id].name + "'s price is a " + s.promo + ' (' + s.promoPct + '% off at ' + s.promoMinCans + '+ cans; $' + s.listPerCan + ' a can before it). ' + (C.brands[id].oneTime ? '' : 'It sells by subscription only.')));
    });
    notes.appendChild(node('li', 'All four are sugar-free and nicotine-free.'));
    notes.appendChild(node('li', C.order.map(function (id) { return C.brands[id].name; }).join(', ').replace(/, ([^,]*)$/, ' and $1') +
      ' are trademarks of their owners, who are not affiliated with ZELYTE.'));
    how.appendChild(notes);

    var src = node('p', 'Sources, checked ' + C.checkedLabel + ':', 'cmp__how-k');
    how.appendChild(src);
    var links = node('ul', '', 'cmp__how-src');
    C.order.forEach(function (id) {
      var li = node('li'), a = node('a', C.brands[id].url.replace(/^https?:\/\//, ''));
      a.href = C.brands[id].url; a.rel = 'nofollow noopener'; a.target = '_blank';
      li.appendChild(a); links.appendChild(li);
    });
    how.appendChild(links);
  })();

  /* 13f. THE GALLERY ======================================================
     shop.html (markup: .gal[data-gal], styles.css 17f to 17h). Six frames
     on the brand's 25-minute window: the ruler along the foot of the set
     runs 00:00 to 25:00 and each frame sits on a five-minute mark. One
     playhead, two ways to show it.

     THE STRIP (no JS, no WebGL2, Save-Data, a 2g connection, ?no3d, or
     until the 3D stage is ready). A native scroll-snap scroller, so it
     swipes with momentum on a phone and works with no JS at all (the marks
     are plain #links). The ruler is a scrubber: the playhead, its fill and
     the time follow the strip's scroll position, so a swipe runs the clock
     (12:30 halfway between frames 3 and 4). On the ruler: click a mark to
     jump, press and drag to scrub (snap off while held, then it settles on
     the nearest frame). A mouse can also drag the strip. Keys: left, right,
     Home, End on the strip and on the marks. Frame 5 is the visitor's own box, redrawn from the buy
     box's `zelyte:order` (13d).

     THE 3D STAGE (.is-3d). After `load` and an idle moment, the module
     assets/3d/zelyte-3d.js (tools/3d) is added as a <script type="module">,
     so this file stays ES5 and an old browser never parses it. It mounts
     the real tin under the frames, and the frames become the words over
     it, stacked and faded by the playhead. P, the playhead, is the truth:
     the ruler, the marks, the keys, a click on the stage and the buy box
     move it. The stage shows V, which is P except during a cut.
       - Neighbours, and anything from 00:00 to 10:00, play through: the lid
         really lifts as the knob passes 02:30. Longer jumps cut: the stage
         dips for 160ms, lands 1:30 short and eases in, while the ruler
         travels the whole way and the colors cross-fade.
       - THE RULER IS TIME, THE STAGE IS SPACE, with a mouse and a finger
         alike: a sideways drag turns what is on show (a single tin every
         way, the stack and the two flavors round on the spot); one that
         starts up or down scrolls the page. A click with a mouse moves on a
         frame; a tap does nothing.
       - The buy box: a flavor pick spins the tin round to the new flavor; a
         change of mix, pack, plan or free tin glides to Your box, where the
         stack shows the change, while there is enough of the stage to see
         it in. Frequency changes only the words.
       - Once a session: a peek (the knob runs to 02:00 and back, so the lid
         cracks open; on a touch screen a small turn of the tin instead) and
         a "Drag to turn" pill.
     The poster on frame 1 is the 3D scene's own first frame, so the
     hand-over happens on the same pixels. A failed load or a lost WebGL
     context puts the strip back, on the same frame.

     THE SHEET. Under 900px the buy box slides up over the set, which stays
     where it is. As it does, the stage shrinks to what is left between the
     nav and the sheet, so the product is in full view while you choose.
     The nav turns into its chalk bar once chalk is about to pass under it.

     Reduced motion: no peek, no sway; every jump is instant.
     Analytics: `gallery_slide` { slide, name, via } for each frame settled
     on (via: scroll, mark, key, scrub, drag, tap, order); `gallery_3d`
     { status: ready | fallback | lost | off, ms since navigation } (off: no
     WebGL2 or only a software one, Save-Data, 2g or ?no3d);
     `gallery_turn` { slide } the first time the tin is turned.
     ====================================================================== */
  var gal = $('[data-gal]');
  if (gal) {
    (function () {
      var stage = $('.gal__stage', gal), strip = $('[data-gal-track]', gal);
      var slides = strip ? $$('.gal__slide', strip) : [];
      var N = slides.length;
      var tl = $('[data-gal-ruler]', gal), rule = $('[data-tl-bar]', gal);
      if (N < 2 || !tl || !rule || !stage) return;
      var set = gal.closest('.prod') || gal, buy = $('[data-buybox]');
      var marks = $$('.tl__mark', gal);
      var clock = $('[data-gal-clock]', gal);
      var SPAN = 25 * 60;   // the window, in seconds
      var BOX = Math.max(0, slides.indexOf(document.getElementById('g-box')));
      var cur = -1, settled = 0, via = null, raf = 0, timer = 0, held = false;
      var mode = 'strip', view = null;
      var coarse = window.matchMedia('(pointer: coarse)').matches;
      var P = 0, V = 0, aim = 0;   // 3D: the playhead, what the stage shows, the frame it is going to

      function mmss(sec) {
        sec = Math.round(sec);
        var m = Math.floor(sec / 60), s = sec % 60;
        return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
      }
      function smooth(t) { return t * t * (3 - 2 * t); }
      function room() { return Math.max(1, strip.scrollWidth - strip.clientWidth); }
      function at() { return mode === 'strip' ? clamp(strip.scrollLeft / room(), 0, 1) : P; }
      function show(i) {
        if (i === cur) return;
        cur = i;
        marks.forEach(function (m) {
          var on = m.dataset.i === String(i);
          m.classList.toggle('is-on', on);
          if (on) m.setAttribute('aria-current', 'true'); else m.removeAttribute('aria-current');
        });
        slides.forEach(function (s, j) { s.classList.toggle('is-on', j === i); });
      }
      /* The set at v: asphalt round 15:00, then mint | cherry opening from
         the middle into 25:00. */
      function bgAt(v) {
        var c = v * (N - 1);
        return { dk: clamp(1.25 - Math.abs(c - 3) * 1.8, 0, 1), sp: clamp((c - 4.3) / .7, 0, 1) };
      }
      /* Each frame's words are full within 0:36 of their mark and gone by
         2:24, and hidden (out of the tab order) once gone. The flavor's
         name behind the tin goes with the first. */
      function stageAt(v, bg) {
        var c = v * (N - 1);
        slides.forEach(function (s, i) {
          var o = 1 - smooth(clamp((Math.abs(c - i) - .12) / .36, 0, 1));
          s.style.setProperty('--o', o.toFixed(3));
          s.classList.toggle('is-near', o > 0);
        });
        bg = bg || bgAt(v);
        set.style.setProperty('--dk', bg.dk.toFixed(3));
        set.style.setProperty('--sp', bg.sp.toFixed(3));
        stage.style.setProperty('--w', (1 - smooth(clamp((c - .1) / .6, 0, 1))).toFixed(3));
        if (view) view.setP(v);
      }
      function draw(bg) {
        var p = at();
        tl.style.setProperty('--p', p.toFixed(4));
        if (clock) clock.textContent = mmss(p * SPAN);
        show(Math.round(p * (N - 1)));
        stageAt(mode === '3d' ? V : p, bg);
      }
      function paint() { raf = 0; draw(null); }
      function later() { if (!raf) raf = requestAnimationFrame(paint); }

      /* A frame counts once the gallery comes to rest on it. */
      function arrive() {
        if (cur !== settled) {
          settled = cur;
          track('gallery_slide', { slide: cur + 1, name: slides[cur].dataset.name || '', via: via || 'scroll' });
          if (slides[cur].id === 'g-use') countUp();
        }
        via = null;
      }
      function settle() {
        clearTimeout(timer); timer = 0;
        if (held || mode !== 'strip') return;
        gal.classList.remove('is-scrub');
        paint();
        arrive();
      }
      strip.addEventListener('scroll', function () {
        if (mode !== 'strip') return;
        stills();
        later();
        clearTimeout(timer);
        timer = setTimeout(settle, 160);
      }, { passive: true });
      if ('onscrollend' in window) strip.addEventListener('scrollend', settle);
      if (window.ResizeObserver) new ResizeObserver(later).observe(strip);
      /* The strip's own pictures: shown, and so fetched, once it is what
         the visitor is really using. */
      function stills() { gal.classList.add('is-strip'); }

      function go(i, how) {
        i = clamp(i, 0, N - 1);
        if (mode !== 'strip') { glide(i / (N - 1), how); return; }
        via = how;
        var left = i / (N - 1) * room();
        if (Math.abs(strip.scrollLeft - left) < 1) { settle(); return; }
        strip.scrollTo({ left: left, behavior: reduced ? 'auto' : 'smooth' });
      }
      function here() { return mode === 'strip' ? cur : aim; }

      /* The marks: plain links to each frame, taken over to move the
         gallery rather than scroll the page. */
      marks.forEach(function (m) {
        var j = slides.indexOf(document.getElementById((m.hash || '').slice(1)));
        if (j < 0) return;
        m.dataset.i = String(j);
        m.addEventListener('click', function (e) { e.preventDefault(); go(j, 'mark'); });
        m.addEventListener('keydown', function (e) {
          var i = { ArrowRight: j + 1, ArrowLeft: j - 1, Home: 0, End: N - 1 }[e.key];
          if (i === undefined) return;
          e.preventDefault();
          i = clamp(i, 0, N - 1);
          var next = marks.filter(function (x) { return x.dataset.i === String(i); })[0];
          if (next) next.focus({ preventScroll: true });
          go(i, 'key');
        });
      });
      strip.addEventListener('keydown', function (e) {
        if (e.target !== strip) return;
        var i = { ArrowRight: here() + 1, ArrowLeft: here() - 1, Home: 0, End: N - 1 }[e.key];
        if (i === undefined) return;
        e.preventDefault();
        go(i, 'key');
      });

      /* Scrub: press anywhere on the ruler and drag. A finger that turns
         out to be scrolling the page (pointercancel) leaves the playhead
         where it was. */
      var from0 = 0;
      function fromX(x) {
        var r = rule.getBoundingClientRect();
        return clamp((x - r.left) / r.width, 0, 1);
      }
      function scrubTo(g) {
        if (mode === 'strip') { strip.scrollLeft = g * room(); return; }
        P = V = g;
        later();
      }
      rule.addEventListener('pointerdown', function (e) {
        if (e.button) return;
        e.preventDefault();
        held = true;
        stop();
        hint(false);
        from0 = at();
        gal.classList.add('is-scrub');
        try { rule.setPointerCapture(e.pointerId); } catch (err) {}
        scrubTo(fromX(e.clientX));
      });
      rule.addEventListener('pointermove', function (e) {
        if (held) scrubTo(fromX(e.clientX));
      });
      function release(e) {
        if (!held) return;
        held = false;
        if (mode !== 'strip') gal.classList.remove('is-scrub');
        go(Math.round((e.type === 'pointercancel' ? from0 : at()) * (N - 1)), 'scrub');
      }
      rule.addEventListener('pointerup', release);
      rule.addEventListener('pointercancel', release);

      /* In the strip, a mouse can drag it like a finger. A drag past 12% of
         a frame moves one frame that way; a click that ends a drag is
         eaten, so the last frame's buttons only fire on a real click. (On
         the 3D stage a drag turns the tin instead: tools/3d stage.js.) */
      var drag = null, eat = false;
      strip.addEventListener('pointerdown', function (e) {
        if (mode !== 'strip' || e.pointerType !== 'mouse' || e.button) return;
        drag = { x: e.clientX, left: strip.scrollLeft, i: cur, id: e.pointerId, on: false };
      });
      strip.addEventListener('pointermove', function (e) {
        if (!drag) return;
        var dx = e.clientX - drag.x;
        if (!drag.on) {
          if (Math.abs(dx) < 6) return;
          drag.on = true; held = true;
          gal.classList.add('is-scrub', 'is-drag');
          try { strip.setPointerCapture(drag.id); } catch (err) {}
        }
        strip.scrollLeft = drag.left - dx;
      });
      function drop(e) {
        if (!drag) return;
        var d = drag;
        drag = null;
        if (!d.on) return;
        held = false;
        gal.classList.remove('is-drag');
        eat = true;
        setTimeout(function () { eat = false; }, 0);
        var dx = e.clientX - d.x, i = Math.round(at() * (N - 1));
        if (i === d.i && Math.abs(dx) > strip.clientWidth * 0.12) i = d.i + (dx < 0 ? 1 : -1);
        go(i, 'drag');
      }
      strip.addEventListener('pointerup', drop);
      strip.addEventListener('pointercancel', drop);
      strip.addEventListener('click', function (e) {
        if (eat) { e.preventDefault(); e.stopPropagation(); eat = false; }
      }, true);
      strip.addEventListener('dragstart', function (e) { e.preventDefault(); });

      /* The 3D playhead: a tween of P (and V) to a frame. A play-through
         moves both together; a cut holds V while the stage dips, lands it
         just short of the frame on the side it came from, and eases it in.
         `quiet` moves (the peek) neither count a frame nor change `aim`. */
      var tw = null, tick = 0, peekT = 0, DIP = 160, LAND = 640;
      function inOut(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
      function outCubic(t) { return 1 - Math.pow(1 - t, 3); }
      function stop() {
        clearTimeout(peekT);
        if (tick) cancelAnimationFrame(tick);
        tick = 0;
        if (tw) { tw = null; V = P; gal.classList.remove('is-dip'); }
      }
      function glide(to, how, quiet, then) {
        to = clamp(to, 0, 1);
        if (!quiet) {
          if (tw && !tw.quiet && Math.abs(tw.to - to) < 1e-4) { via = how; return; }
          via = how; aim = Math.round(to * (N - 1));
          hint(false);
        }
        stop();
        var from = P, d = Math.abs(to - from) * (N - 1);
        if (reduced || d < 1e-3) {
          P = V = to;
          draw(null);
          if (then) then();
          if (!quiet) arrive();
          return;
        }
        var cut = d > 1.001 && Math.max(from, to) > 2 / (N - 1) + 1e-4;
        tw = {
          from: from, to: to, vFrom: V, t0: 0, cut: cut, quiet: !!quiet, then: then, landed: false,
          dur: cut ? DIP + LAND : 520 + 380 * Math.min(d, 2),
          land: to - (to > from ? 1 : -1) * .06, bg0: bgAt(V)
        };
        if (cut) gal.classList.add('is-dip');
        tick = requestAnimationFrame(step);
      }
      function step(now) {
        tick = 0;
        var t = tw;
        if (!t) return;
        if (!t.t0) t.t0 = now;
        var el = now - t.t0, u = clamp(el / t.dur, 0, 1), e = inOut(u), bg = null;
        P = t.from + (t.to - t.from) * e;
        if (!t.cut) V = t.vFrom + (t.to - t.vFrom) * e;
        else {
          if (el < DIP) V = t.vFrom;
          else {
            if (!t.landed) { t.landed = true; gal.classList.remove('is-dip'); }
            V = t.land + (t.to - t.land) * outCubic(clamp((el - DIP) / LAND, 0, 1));
          }
          var k = smooth(clamp(el / (DIP + 220), 0, 1)), b = bgAt(V);
          bg = { dk: t.bg0.dk + (b.dk - t.bg0.dk) * k, sp: t.bg0.sp + (b.sp - t.bg0.sp) * k };
        }
        if (u < 1) { draw(bg); tick = requestAnimationFrame(step); return; }
        tw = null;
        P = V = t.to;
        draw(null);
        if (t.then) t.then();
        if (!t.quiet) arrive();
      }

      /* Frame 4: on each arrival its clock runs 00:00 to 25:00 in a second
         and a half, the homepage timer (6b) in small. Authored at 25:00,
         which is what reduced motion keeps. */
      var useClock = $('[data-gal-count]', gal), useTok = 0;
      function countUp() {
        if (reduced || !useClock) return;
        var mine = ++useTok, t0 = 0;
        requestAnimationFrame(function step(t) {
          if (mine !== useTok) return;
          if (!t0) t0 = t;
          var k = clamp((t - t0) / 1500, 0, 1);
          useClock.textContent = mmss((1 - Math.pow(1 - k, 3)) * SPAN);
          if (k < 1) requestAnimationFrame(step);
        });
      }

      /* Frame 5: your box. In the strip, the tins are drawn here (the
         posters, one per tin); on the 3D stage they are the real stack.
         And the little piles on the pack cards (17f): the picked pack's
         bars in its own mix, the others in the leading flavor. */
      var IMG = { mint: 'assets/3d/poster-mint.webp', cherry: 'assets/3d/poster-cherry.webp' };
      var box = {
        tins: $('[data-gal-tins]', gal), n: $('[data-gal-n]', gal), k: $('[data-gal-k]', gal), line: $('[data-gal-line]', gal),
        when: $('[data-gal-when]', gal), boxn: $('[data-gal-boxn]', gal), free: $('[data-gal-free]', gal)
      };
      var piles = $$('[data-pile]');
      function tinImg(k) {
        var img = document.createElement('img');
        img.loading = 'lazy'; img.decoding = 'async';
        img.width = 1200; img.height = 1200; img.alt = '';
        img.src = IMG[k];
        return img;
      }
      function drawBox(d) {
        if (!d) return;
        if (box.tins) {
          var key = d.mint + ':' + d.cherry + ':' + (d.bonus || '');
          if (box.tins.dataset.key !== key) {
            box.tins.dataset.key = key;
            box.tins.textContent = '';
            box.tins.dataset.n = d.tins + (d.bonus ? '+' : '');
            ['mint', 'cherry'].forEach(function (k) { for (var i = 0; i < d[k]; i++) box.tins.appendChild(tinImg(k)); });
            if (d.bonus) {
              var plus = document.createElement('span');
              plus.className = 'gal__plus';
              plus.textContent = '+';
              box.tins.appendChild(plus);
              var wrap = document.createElement('span');
              wrap.className = 'gal__bonus';
              wrap.appendChild(tinImg(d.bonus));
              var chip = document.createElement('span');
              chip.className = 'gal__chip';
              chip.textContent = 'Box ' + FREE_BOX;
              wrap.appendChild(chip);
              box.tins.appendChild(wrap);
            }
          }
        }
        /* "5" / "tins, 90 pouches" / "3 Crispy Mint + 2 Black Cherry" /
           "Every 2 months. Ships ...". The chip over the free tin says
           which box that one comes in. */
        var parts = [];
        ['mint', 'cherry'].forEach(function (k) { if (d[k]) parts.push(d[k] + ' ' + d.names[k]); });
        if (box.n) box.n.textContent = String(d.tins);
        if (box.k) box.k.textContent = (d.tins === 1 ? 'tin, ' : 'tins, ') + d.pouches + '\u00a0pouches';
        if (box.line) box.line.textContent = parts.join(' + ');
        if (box.boxn) box.boxn.textContent = 'Box ' + FREE_BOX + ' · ';
        if (box.free) box.free.textContent = d.free > 1 ? d.free + ' free' : 'free';
        if (box.when) {
          box.when.textContent = (d.every ? (d.every === 1 ? 'Every month. ' : 'Every ' + d.every + ' months. ') : '') +
            'Ships ' + SHIP_DATE + '.';
        }
        piles.forEach(function (p) {
          var bars = $$('i', p), own = bars.length === d.tins;
          /* Drawn top down; the stack puts Crispy Mint at the bottom. */
          bars.forEach(function (b, i) { b.dataset.f = own ? (i < d.cherry ? 'cherry' : 'mint') : d.lead; });
        });
      }

      /* The buy box on the 3D stage. A pick of one flavor (the tiles, or
         Pick on frame 6) spins the tin; any other change to what is in the
         box glides to Your box, unless the visitor is holding the ruler. */
      var was = null;
      function order(d) {
        if (!d) return;
        drawBox(d);
        var p0 = was;
        was = { tins: d.tins, mint: d.mint, cherry: d.cherry, bonus: d.bonus, mode: d.mode, lead: d.lead };
        if (!view) return;
        view.setFlavor(d.lead);
        view.setOrder(d);
        if (!p0 || mode !== '3d' || held) return;
        var pick = d.lead !== p0.lead && (!d.mint || !d.cherry) && d.tins === p0.tins;
        var moved = d.tins !== p0.tins || d.mint !== p0.mint || d.cherry !== p0.cherry || d.bonus !== p0.bonus || d.mode !== p0.mode;
        if (moved && !pick && left >= .46) go(BOX, 'order');
      }
      document.addEventListener('zelyte:order', function (e) { order(e.detail); });
      if (typeof orderNow === 'function') order(orderNow());
      gal.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('.gal__pick');
        if (b && view) view.hop(b.dataset.pick === 'cherry' ? 'cherry' : 'mint');
      });

      /* THE SHEET AND THE NAV, on scroll. `left` is how much of the
         product's own room (between --t and --b, 17f) is still in view: 1
         when nothing covers it. Under 900px the stage is scaled to it, from
         its top, down to half. */
      var left = 1, beside = window.matchMedia('(min-width:900px)'), layT = 0, room0 = null;
      function lay() {
        layT = 0;
        var g = gal.getBoundingClientRect(), b = buy ? buy.getBoundingClientRect() : g;
        if (!room0) {
          var cs = getComputedStyle(set);
          room0 = { t: parseFloat(cs.getPropertyValue('--t')) || 0, b: parseFloat(cs.getPropertyValue('--b')) || 0 };
        }
        var wide = beside.matches, T = room0.t, B = room0.b;
        var y = wide ? Math.min(g.bottom, window.innerHeight) - Math.max(g.top, 0) : b.top - g.top;
        left = clamp((Math.min(y, g.height - B) - T) / Math.max(1, g.height - T - B), 0, 1);
        var k = wide ? 1 : Math.max(.5, left);
        stage.style.transform = k > .999 ? '' : 'scale(' + k.toFixed(4) + ')';
        if (nav) nav.classList.toggle('is-solid', wide ? window.pageYOffset > 6 : b.top < nav.getBoundingClientRect().bottom + 8);
        if (view) view.rest(left < .04);
      }
      function layLater() { if (!layT) layT = requestAnimationFrame(lay); }
      window.addEventListener('scroll', layLater, { passive: true });
      window.addEventListener('resize', function () { room0 = null; layLater(); }, { passive: true });
      if (window.ResizeObserver && buy) new ResizeObserver(layLater).observe(buy);

      /* Once a session. */
      function once(k) {
        try {
          if (sessionStorage.getItem('zelyte:gal:' + k)) return false;
          sessionStorage.setItem('zelyte:gal:' + k, '1');
        } catch (err) {}
        return true;
      }
      var hintT = 0;
      function hint(on) {
        clearTimeout(hintT);
        if (!on) { gal.classList.remove('is-hint'); return; }
        if (mode !== '3d' || aim > 2 || !once('hint')) return;
        gal.classList.add('is-hint');
        if (coarse && view) view.wave();
        hintT = setTimeout(function () { hint(false); }, 4200);
      }

      /* The 3D stage (its files: 1d). Without it the strip stays. */
      function ms() { return Math.round(window.performance && performance.now ? performance.now() : 0); }
      var started = false, failed = false;
      function start() {
        if (started || failed || !window.ZELYTE_3D) return;
        started = true;
        var mount;
        try {
          mount = window.ZELYTE_3D.mount(stage, {
            base: 'assets/3d/',
            flavor: document.body.dataset.sku === 'cherry' ? 'cherry' : 'mint',
            p: Math.round(at() * (N - 1)) / (N - 1),
            order: typeof orderNow === 'function' ? orderNow() : null,
            reduced: reduced,
            slot: $('[data-gl]', gal),
            frameEl: $('[data-gl-frame]', gal),
            posterEl: $('.gal__tins', gal),
            leads: $('[data-gl-leads]', gal),
            labels: $$('#g-pouch .gal__call'),
            chip: $('[data-gl-chip]', gal),
            onTap: function () { go(here() >= N - 1 ? 0 : here() + 1, 'tap'); },
            onTurn: function () { hint(false); track('gallery_turn', { slide: cur + 1 }); },
            onLost: function () { fallback('lost'); }
          });
        } catch (err) { fallback('fallback'); return; }
        mount.then(function (v) {
          if (!v) return;
          if (failed) { v.destroy(); return; }
          view = v;
          calm(enter);
        }, function () { fallback('fallback'); });
      }
      /* Hand over between gestures, never in the middle of a swipe. */
      function calm(fn) {
        if (held || drag || timer) { setTimeout(function () { calm(fn); }, 150); return; }
        fn();
      }
      function enter() {
        if (failed || !view) return;
        var i = Math.round(at() * (N - 1));
        mode = '3d';
        P = V = i / (N - 1); aim = i;
        gal.classList.remove('is-scrub', 'is-drag', 'is-strip');
        gal.classList.add('is-3d');
        strip.scrollLeft = 0;
        if (typeof orderNow === 'function') { var d = orderNow(); view.setFlavor(d.lead); view.setOrder(d); }
        view.resize();   // the callouts moved: measure them where they are now
        draw(null);
        lay();
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (view) view.resize(); });
        track('gallery_3d', { status: 'ready', ms: ms() });
        if (!reduced && !coarse && i === 0 && once('peek')) {
          peekT = setTimeout(function () {
            glide(.08, null, true, function () {
              peekT = setTimeout(function () { glide(0, null, true, function () { hint(true); }); }, 240);
            });
          }, 700);
        } else hintT = setTimeout(function () { hint(true); }, 900);
      }
      function fallback(status) {
        if (failed) return;
        failed = true;
        track('gallery_3d', { status: status, ms: ms() });
        var i = mode === '3d' ? aim : cur;
        stop(); hint(false);
        if (view) { try { view.destroy(); } catch (err) {} view = null; }
        var leads = $('[data-gl-leads]', gal), chip = $('[data-gl-chip]', gal);
        if (leads) leads.textContent = '';
        if (chip) chip.classList.remove('is-on');
        stills();
        if (mode === '3d') {
          mode = 'strip';
          gal.classList.add('is-scrub');
          gal.classList.remove('is-3d', 'is-dip');
          slides.forEach(function (s) { s.classList.remove('is-near'); });
          strip.scrollLeft = i / (N - 1) * room();
          requestAnimationFrame(function () { gal.classList.remove('is-scrub'); paint(); settled = cur; });
        }
      }

      paint();
      settled = cur;
      lay();
      gal.classList.add('is-live');
      if (N === 6 && can3d()) load3d(start, fallback);
      else {
        stills();
        if (N === 6) track('gallery_3d', { status: 'off', ms: 0 });
      }
    })();
  }

})();
