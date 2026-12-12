/* ==========================================================================
   ZELYTE — main.js (v2)
   Shared by every page. No libraries. Every page-specific block is gated on
   its elements existing. The homepage's only scroll-linked work runs through
   one passive listener and one rAF per frame (section 7): clipping covered
   cards and drifting the hero pouches.

   Settings and copy come from config.js; formula numbers from formula.js.

     1. Helpers + reduced motion      6b. The 25-minute timer
     1b. Formula: hydrate + drift     7. Card stack + the scroll hub
     1c. Site config                  6c. The pouches
     2. Nav height                    12b. One time / Subscribe
     2b. Sticky mobile CTA            12c. Pick a pack
     3. Loader                        13. Email capture
     4. Reveals                       13b. Waitlist popup
     5. Mobile menu + accordion       13c. Pack sheet + checkout
                                      13d. The order builder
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

     An #anchor target that is not on this page is on the homepage. On a page
     that has the order builder (shop.html and the flavor pages), every CTA
     goes to the builder on that page instead.
     ---------------------------------------------------------------------- */
  var CFG = window.ZELYTE_CONFIG || {};

  function ctaHref() {
    if (document.querySelector('[data-order]') && document.getElementById('order')) return '#order';
    var h = String(CFG.CTA_HREF || '');
    return h.charAt(0) === '#' && !document.getElementById(h.slice(1)) ? '/' + h : h;
  }
  $$('[data-cfg]').forEach(function (n) { n.textContent = CFG[n.dataset.cfg] || ''; });
  $$('[data-cta],[data-cta-label]').forEach(function (n) { n.textContent = CFG.CTA_LABEL || ''; });
  $$('[data-cta]').forEach(function (n) { n.setAttribute('href', ctaHref()); });


  /* 2. NAV HEIGHT --------------------------------------------------------- */
  var nav = $('#nav');
  function measureNav() {
    if (nav) root.style.setProperty('--nav-h', nav.offsetHeight + 'px');
  }
  measureNav();
  if (window.ResizeObserver && nav) new ResizeObserver(measureNav).observe(nav);


  /* CTA links (nav, sticky bar, homepage packs and the rest). The order
     builder's own buttons and its sticky bar report with the full selection
     from section 13d instead. */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-cta],#packs a[data-pack],.cta-bar .btn');
    if (!a || a.closest('.cta-bar--order')) return;
    var where = a.closest('.cta-bar') ? 'bar' : a.closest('#nav') ? 'nav' : a.closest('#packs') ? 'packs'
      : (a.closest('section[id]') || { id: 'page' }).id;
    var d = { where: where, href: a.getAttribute('href') || '', page: location.pathname };
    if (a.dataset.pack) d.pack = a.dataset.pack;
    track('cta_clicked', d);
  });

  /* 2b. STICKY MOBILE CTA -------------------------------------------------
     Below 820 the stylesheet hides .nav__cta and shows #cta-bar instead. The
     bar is on screen only while no other CTA is: an IntersectionObserver
     tracks every [data-cta] and [data-cta-label] outside the bar, plus the
     footer, and the bar shows when none of them is in view. No scroll
     listener.

     Nothing here reads window.innerWidth. Above 820 the bar is display:none
     and toggling a class on it costs nothing.
     ---------------------------------------------------------------------- */
  var ctaBar = $('#cta-bar');
  if (ctaBar && 'IntersectionObserver' in window) {
    var inView = new Set();
    var watched = $$('[data-cta],[data-cta-label],.footer').filter(function (n) {
      return !ctaBar.contains(n);
    });
    var barBtn = $('a,button', ctaBar);
    var setBar = function (on) {
      ctaBar.classList.toggle('is-on', on);
      /* Out of the tab order and the accessibility tree while it is off. */
      ctaBar.setAttribute('aria-hidden', on ? 'false' : 'true');
      if (barBtn) barBtn.tabIndex = on ? 0 : -1;
    };
    setBar(false);
    /* On the homepage a card can stick while the next one slides over it,
       and an IntersectionObserver does not know a covered element from a
       visible one. So each element the observer reports as in view is also
       hit-tested at its centre: it counts only if it is the thing on top
       there. That test runs on scroll, rAF-throttled, and only at widths
       where the bar exists. */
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


  /* 6b. THE 25-MINUTE TIMER -------------------------------------------------
     When the timer is first half on screen it counts 00:00 to 25:00 in six
     seconds, once, and stays at 25:00. Time-based, not tied to the scroll
     position. The markup is authored at 25:00 with a full bar, so with JS
     off or reduced motion that is what shows and nothing moves. */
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
      timerFill.style.setProperty('--p', p.toFixed(4));
    };
    setTimer(0);
    var timerIO = new IntersectionObserver(function (entries) {
      if (!entries.some(function (e) { return e.isIntersecting; })) return;
      timerIO.disconnect();
      var t0 = null, DUR = 6000;
      (function step(now) {
        if (t0 === null) t0 = now;
        var t = Math.min((now - t0) / DUR, 1);
        setTimer(1 - Math.pow(1 - t, 3));          // ease-out: lands softly on 25:00
        if (t < 1) requestAnimationFrame(step);
      })(performance.now());
    }, { threshold: 0.5 });
    timerIO.observe(timer);
  }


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
     requestAnimationFrame per frame. Section 6c (below) registers the
     pouches on it.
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


  /* 8b. THE REEL: the tin opens as you scroll -------------------------------
     Both product pages, under the order builder. #reel says where its frames
     live and which frame is the last clean one (data-frames, data-last).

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
     The packs are radio cards (index.html). This mirrors the checked radio in
     .is-picked, which styles.css uses alongside :has() so older browsers
     still highlight the choice, and selects a pack when its CTA is used. */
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

  var packCard = $('#packs');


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
      /* The order builder's form saves the exact order with the address
         (section 13d's orderChoice) and stays on the page. */
      var isOrder = form.classList.contains('order__form') && typeof orderChoice === 'function';
      var extra = null;
      if (isOrder) {
        var c = orderChoice();
        flavor = c.flavor;
        source = 'order:' + SHOP_PRICES[c.pack].tins + ':mint' + c.mint + '-cherry' + c.cherry + ':' + c.plan + (c.every ? ':' + c.every : '') +
          (c.bonus ? ':bonus-' + c.bonus : '');
        extra = {
          pack: c.pack, plan: c.plan, every_months: c.every, mint_qty: c.mint, cherry_qty: c.cherry, bonus_flavor: c.bonus,
          page: location.pathname, cart_url: c.url, selected_at: new Date().toISOString()
        };
      }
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
          say("You're on the list. We'll email you when your box is ready.", 'ok');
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


  /* 13b. WAITLIST POPUP ===================================================
     The same launch-list ask as #capture, for the visitor who leaves before
     ever scrolling that far. One ask, dismissible, remembered — it does not
     come back once it has been answered either way.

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

        /* The final sign-up's copy, word for word. */
        var h = el('h2', 'display wlp__h', 'First batch ships ' + (CFG.SHIP_DATE || '') + '.');
        h.id = 'wlp-h';
        panel.appendChild(h);
        panel.appendChild(el('p', 'lede', "It's a limited run. People on the list order first."));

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

        var submit = el('button', 'btn', CFG.CTA_LABEL);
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
     "3 tins of your choice" means the flavor split has to be chosen before
     paying, so a Buy button opens a small sheet instead of going straight to
     Shopify: two steppers that always add up to the pack, the purchase option,
     the price, and a Checkout button that creates a Shopify cart from
     CFG.SHOP and opens its secure checkout. Each flavor mix is its own variant,
     so the split arrives on the order as the line item itself.

     GATED TWICE. On the packs section existing, like every other block here, and on
     SALES_OPEN in config.js — until launch the authored "Notify me" and its
     href="#capture" stand untouched on every host, localhost included.
     checkout() re-checks the flag itself, so nothing can create a cart
     while sales are closed.

     With JS off nothing here runs and the authored href is the fallback,
     which is why the anchors keep it.

     PRICES ARE DISPLAY ONLY. Shopify prices every order from the variant and
     the selling plan. The cart request carries neither a price nor a discount.
     The sheet's price line reads config.js, which has to agree with Shopify.

     Built with the popup's .wlp shell (section 13b) and the same focus trap,
     so it reads as the same object. The popup will not open over a sheet:
     13b refuses whenever <body> already carries `popup-open`.
     ---------------------------------------------------------------------- */
  function dollars(v) {
    var n = parseFloat(String(v || '').replace(/[^0-9.]/g, ''));
    return isNaN(n) ? null : n;
  }
  var SHOP_PRICES = {
    pro:   { tins: 3, one: dollars(CFG.PRICE_3), sub: dollars(CFG.PRICE_3_SUB) },
    elite: { tins: 5, one: dollars(CFG.PRICE_5), sub: dollars(CFG.PRICE_5_SUB) }
  };

  /* THE OFFER, from config.js. Every subscription delivery costs the pack's
     _SUB price at every frequency. 5 tins ship free; every 3-tin order,
     subscriptions included, pays SHIP_3. A 5-tin subscription gets
     FREE_TINS extra tins in box FREE_TIN_BOX (the second delivery), in a
     flavor the customer picks; nothing else gets a free tin.
     FOUNDING_PRICE_LOCK adds the locked-price line. Savings are measured
     against the 3-tin one-time price per tin ($33 / 3 = $11). The 13c
     sheet, the 13d builder and the homepage packs all read these. */
  var POUCHES = (F && F.perTin) || 18;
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
  function shipsFree(pack) { return pack === 'elite'; }
  function shipCost(pack) {
    if (shipsFree(pack)) return 0;
    var n = parseFloat(String(CFG.SHIP_3 || '').replace(/[^0-9.]/g, ''));
    return isNaN(n) ? 0 : n;
  }
  function freeTins(pack, mode) { return pack === 'elite' && mode === 'sub' ? FREE_TINS : 0; }
  function freeTinLabel(n) { return n + ' free tin' + (n > 1 ? 's' : ''); }
  function freqLabel(m) { return m === 1 ? 'every month' : 'every ' + m + ' months'; }
  function freqShort(m) { return m === 1 ? 'month' : m + ' months'; }   // "$42 / 2 months"
  function packPrice(pack, mode) { return SHOP_PRICES[pack][mode === 'sub' ? 'sub' : 'one']; }
  /* What the customer pays for one delivery: the pack plus its shipping. */
  function orderTotal(pack, mode) { return cents(packPrice(pack, mode) + shipCost(pack)); }
  /* The savings basis: one tin at the 3-tin one-time price ($11). */
  function tinBase() { var b = SHOP_PRICES.pro; return b.one > 0 ? b.one / b.tins : 0; }
  function perTin(pack, mode) { return cents(packPrice(pack, mode) / SHOP_PRICES[pack].tins); }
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

  /* The full auto-renewal disclosure (the order builder's "Terms" and the
     checkout sheet). The short line next to the button says the same in
     one sentence. */
  function renewText(pack, every) {
    var p = SHOP_PRICES[pack], free = freeTins(pack, 'sub');
    every = every || FREQS[0];
    return 'Renews ' + freqLabel(every) + ' at ' + money(p.sub) + ' for ' + p.tins + ' tins, ' +
      (shipsFree(pack) ? 'shipped free, plus any tax,' : 'plus ' + money(shipCost(pack)) + ' shipping and any tax,') + ' until you cancel.' +
      (free ? ' Box ' + FREE_BOX + ' includes ' + freeTinLabel(free) + ' in the flavor you picked.' : '') +
      (priceLock ? ' Founding price: ' + money(p.sub) + ', locked while you stay subscribed.' : '') +
      ' Skip, swap or cancel any time from your account, before your next renewal date.';
  }

  /* PACK CARDS (homepage and order builder), all from config.js prices.
     Subscribe strikes through the same pack's one-time price ([data-was]),
     the only price struck anywhere: one someone can actually pay for the
     same tins. A SAVE $X chip ([data-save]) shows the saving against $11 a
     tin, and the per-tin line ([data-vs]) says so: "$8.40 a tin vs $11 in
     the 3-pack". The FREE SHIPPING chip ([data-freeship]) is 5 tins only. */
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
        (pack !== 'pro' && tinBase() ? ' vs ' + money(tinBase()) + ' in the ' + SHOP_PRICES.pro.tins + '-pack' : '');
    }
    if (ship) ship.hidden = !shipsFree(pack);
  }

  /* The homepage pack cards (#packs) always show the Subscribe price, and
     each button opens the order page with that pack, Subscribe and its
     best-fit frequency already chosen: /shop.html?pack=5&plan=sub&every=2. */
  if (packCard) {
    packIns.forEach(function (r) {
      if (packCard.contains(r)) paintPack(r.closest('.pack'), r.value, 'sub');
    });
    var packBase = ctaHref();
    if (packBase && packBase.charAt(0) !== '#') {
      $$('[data-pack]', packCard).forEach(function (a) {
        var tins = SHOP_PRICES[a.dataset.pack === 'pro' ? 'pro' : 'elite'].tins;
        a.setAttribute('href', packBase + (packBase.indexOf('?') < 0 ? '?' : '&') +
          'pack=' + tins + '&plan=sub&every=' + bestFit(tins));
      });
    }
  }

  var salesOpen = CFG.SALES_OPEN === true;
  /* The sheet exists only where the order builder is (section 13d), and only
     with SALES_OPEN. The builder's Checkout button dispatches
     `zelyte:checkout` with the pack, purchase option and mix. */
  var bundles = $('[data-order]');

  if (bundles && salesOpen) {
    (function () {
      var sheet = null, panel = null, lastFocus = null;
      var state = { pack: 'pro', mode: 'one', every: FREQS[0], mint: 0, cherry: 0, bonus: null };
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

        panel.appendChild(el('p', 'eyebrow', 'Build your pack'));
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

        ui.go = el('button', 'btn pack__go', 'Checkout');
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
        ui.h.textContent = p.tins + ' tins.';
        ui.lede.textContent = 'Split it however you like. Same formula in both.';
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
        ui.price.textContent = money(p[state.mode]) + (sub ? ' / ' + freqShort(state.every) : '') +
          (shipsFree(state.pack) ? ' \u00b7 free shipping' : ' + ' + money(shipCost(state.pack)) + ' shipping');
        /* The auto-renewal disclosure sits next to the button that agrees to
           it, in plain words, before any payment — which is what the FTC's
           negative-option rule and the state auto-renewal laws ask for. */
        ui.terms.textContent = sub
          ? renewText(state.pack, state.every)
          : 'One delivery. Shipping options and charges are shown at checkout before you pay.';
        ui.go.textContent = sub ? 'Subscribe' : 'Checkout';
      }

      function open(pack, mode, from, mix, every, bonus) {
        if (!SHOP_PRICES[pack]) return;
        document.dispatchEvent(new Event('zelyte:open-pack'));
        if (!sheet) build();
        cancelCheckout();
        every = FREQS.indexOf(Number(every)) > -1 ? Number(every) : FREQS[0];
        var requestedSubscription = mode === 'sub';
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
        if (plan) line.sellingPlanId = plan;
        /* The free tin in box FREE_BOX (5-tin subscriptions only) rides on
           the line as a hidden property (the leading underscore hides it
           from the customer). A Shopify Flow reads it and tags box 2 for the
           packer. No pick in the builder: the flavor they have fewer of. */
        if (plan && freeTins(state.pack, state.mode)) {
          var bonus = state.bonus || (state.mint < state.cherry ? 'mint' : 'cherry');
          line.attributes = [{ key: '_free_tin_flavor', value: bonus === 'mint' ? 'Crispy Mint' : 'Black Cherry' }];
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

  /* 13d. THE ORDER BUILDER =================================================
     shop.html and both flavor pages (markup: .order[data-order]). One
     decision per step: pack (3 or 5 tins), plan (Subscribe with a delivery
     frequency, or One time), then flavors. The two flavor counts always add
     up to the pack: one more of one is one fewer of the other, the same rule
     as the 13c sheet. Every price, tag and line comes from config.js through
     the offer helpers in 13c.

     Starting state, from the URL (the homepage pack buttons and the launch
     email link here):
     ?pack=3|5&plan=sub|once&every=1|2|3&mint=N&cherry=N&bonus=mint|cherry.
     plan=one (older links) means once, and ?flavor=crispy-mint|black-cherry
     still works. Anything missing or invalid falls back to the default:
     Subscribe, 5 tins, the best-fit frequency (every 2 months for 5 tins),
     the page's flavor (data-flavor) or a 3/2 split, and the free tin in
     the flavor with fewer tins (Black Cherry on a tie), so they try both.
     Every change after that is written back with history.replaceState, so
     the address always rebuilds this exact order.

     The best-fit frequency follows the pack, and the free tin follows the
     mix, until the visitor picks one themselves (or the link named one).

     Checkout is closed (SALES_OPEN false), so the summary ends in the email
     form and section 13 saves the choice with the address (orderChoice).
     With SALES_OPEN true the form gives way to a Subscribe / Buy button
     that hands the order to the 13c sheet.
     ====================================================================== */
  var order = $('[data-order]');
  var orderChoice = null;   // section 13 reads it when the order form submits
  var orderSnap = null;     // the same choice for analytics (section 1 track)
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
      var IMG = { mint: 'assets/img/tin-crispy-mint.webp', cherry: 'assets/img/tin-black-cherry.webp' };
      var hadParams = ['pack', 'plan', 'every', 'mint', 'cherry', 'flavor', 'bonus'].some(function (k) { return k in q; });
      function count(v) { return /^\d{1,2}$/.test(String(v)) ? parseInt(v, 10) : null; }

      var st = {
        pack: q.pack === '3' ? 'pro' : 'elite',
        mode: q.plan === 'once' || q.plan === 'one' ? 'one' : 'sub',
        every: 0, mint: 0, cherry: 0, everyChosen: false, bonus: 'cherry', bonusChosen: false
      };
      if (q.bonus === 'mint' || q.bonus === 'cherry') { st.bonus = q.bonus; st.bonusChosen = true; }
      /* The free tin, until they pick: the flavor with fewer tins, so they
         try both; Black Cherry on a tie. */
      function fitBonus() { if (!st.bonusChosen) st.bonus = st.mint < st.cherry ? 'mint' : 'cherry'; }
      var linkEvery = parseInt(q.every, 10);
      if (FREQS.indexOf(linkEvery) > -1 && String(linkEvery) === q.every) { st.every = linkEvery; st.everyChosen = true; }
      else st.every = bestFit(SHOP_PRICES[st.pack].tins);

      var prefer = q.flavor || order.dataset.flavor || '';
      function fill(tins) {
        if (prefer === 'crispy-mint') { st.mint = tins; st.cherry = 0; }
        else if (prefer === 'black-cherry') { st.mint = 0; st.cherry = tins; }
        else { st.mint = Math.ceil(tins / 2); st.cherry = tins - st.mint; }
      }
      (function () {
        var tins = SHOP_PRICES[st.pack].tins, m = count(q.mint), c = count(q.cherry);
        if (m !== null && c !== null && m + c === tins) { st.mint = m; st.cherry = c; }
        else if (m !== null && c === null && !('cherry' in q) && m <= tins) { st.mint = m; st.cherry = tins - m; }
        else if (c !== null && m === null && !('mint' in q) && c <= tins) { st.cherry = c; st.mint = tins - c; }
        else fill(tins);
      })();
      fitBonus();

      var radios = $$('input[name="o-pack"]', order);
      var planEl = $('[data-plan]', order);
      var planIns = $$('input[name="o-plan"]', order);
      var planBody = $('[data-plan-body]', order);
      function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text !== undefined) n.textContent = text;
        return n;
      }
      function one(sel) { return $(sel, order); }
      var bonusBody = $('[data-bonus-body]', order);
      var nudgeBody = $('[data-nudge-body]', order);
      var bonusIns = $$('input[name="o-bonus"]', order);
      var ui = {
        subPrice: one('[data-plan-price="sub"]'), oncePrice: one('[data-plan-price="once"]'),
        bonusTag: one('[data-bonus-tag]'), note: one('[data-mix-note]'),
        tins: one('[data-order-tins]'), rows: one('[data-order-rows]'), totalK: one('[data-order-total-k]'),
        price: one('[data-order-price]'), how: one('[data-order-how]'),
        bonusT: one('[data-bonus-t]'), nudge: one('[data-nudge]'), nudgeText: one('[data-nudge-text]'),
        btn: one('[data-order-btn]'),
        termsLine: one('[data-order-terms-line]'), termsShort: one('[data-order-terms-short]'), terms: one('[data-order-terms]'),
        tlink: one('.sum__tlink')
      };
      var form = $('.order__form', order);
      var go = $('[data-order-go]', order);
      /* The sticky mobile bar (2b) is shared page chrome. On a page with the
         builder it shows the same choice, price and button text. */
      var bar = $('#cta-bar');
      var barText = bar && $('.cta-bar__text', bar);
      var barBtn = bar && $('.btn', bar);

      /* Flavor steppers. */
      var rows = {};
      $$('[data-mix]', order).forEach(function (row) {
        var k = row.dataset.mix;
        rows[k] = { n: $('.mix__n', row), minus: $('[data-step="-1"]', row), plus: $('[data-step="1"]', row) };
        row.addEventListener('click', function (e) {
          var b = e.target.closest('[data-step]');
          if (!b || b.disabled) return;
          var other = k === 'mint' ? 'cherry' : 'mint';
          var d = parseInt(b.dataset.step, 10);
          if (d < 0 && st[k] > 0) { st[k]--; st[other]++; }
          else if (d > 0 && st[other] > 0) { st[k]++; st[other]--; }
          else return;
          changed();
          track('flavor_changed', snap());
        });
      });

      /* How often: one segment per FREQUENCIES_MONTHS entry. "Every 2 months"
         over that frequency's usage hint, with a BEST FIT pill beside the
         hint on the best one (paint). Side by side on a laptop, stacked rows
         on a phone (CSS 17e). */
      var segs = [];
      var freqBox = $('[data-freq]', order);
      if (freqBox) {
        FREQS.forEach(function (m) {
          var lab = el('label', 'seg__opt');
          var input = el('input', 'seg__in');
          input.type = 'radio'; input.name = 'o-every'; input.value = String(m); input.id = 'o-every-' + m;
          lab.htmlFor = input.id;
          lab.appendChild(input);
          var t = el('span', 'seg__t', m === 1 ? 'Every month' : 'Every ' + m + ' months');
          var sub = el('span', 'seg__sub');
          var h = el('span', 'seg__h');
          var best = el('span', 'seg__best', 'Best fit');
          best.hidden = true;
          sub.appendChild(h); sub.appendChild(best);
          lab.appendChild(t); lab.appendChild(sub);
          freqBox.appendChild(lab);
          input.addEventListener('change', function () {
            if (!input.checked) return;
            st.every = m; st.everyChosen = true;
            changed();
            track('frequency_selected', snap());
          });
          segs.push({ m: m, input: input, hint: h, best: best });
        });
      }

      /* The free tin's flavor. */
      bonusIns.forEach(function (r) {
        r.addEventListener('change', function () {
          if (!r.checked) return;
          st.bonus = r.value === 'mint' ? 'mint' : 'cherry'; st.bonusChosen = true;
          changed();
          track('bonus_flavor_selected', snap());
        });
      });

      var via = null;   // 'nudge' while the nudge is switching the pack
      radios.forEach(function (r) {
        r.addEventListener('change', function () {
          if (!r.checked || r.value === st.pack) return;
          var was = st.mint + st.cherry;
          st.pack = r.value;
          var tins = SHOP_PRICES[st.pack].tins;
          st.mint = Math.round(st.mint / was * tins);   // keep the split's shape
          st.cherry = tins - st.mint;
          if (!st.everyChosen) st.every = bestFit(tins);
          changed();
          track('pack_selected', snap(via));
        });
      });
      /* The nudge picks 5 tins, then hands focus to what it opened (the
         free-tin flavor on Subscribe) or to the 5-tin card. */
      if (ui.nudge) {
        ui.nudge.addEventListener('click', function () {
          var five = radios.filter(function (r) { return r.value === 'elite'; })[0];
          if (!five) return;
          via = 'nudge';
          five.checked = true;
          five.dispatchEvent(new Event('change', { bubbles: true }));
          via = null;
          var next = freeTins(st.pack, st.mode) && $('input[name="o-bonus"]:checked', order);
          (next || five).focus({ preventScroll: true });
        });
      }
      planIns.forEach(function (r) {
        r.addEventListener('change', function () {
          if (!r.checked) return;
          st.mode = r.value === 'sub' ? 'sub' : 'one';
          changed();
          track('plan_selected', snap());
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
        return 'pack=' + tins + '&plan=' + (sub ? 'sub' : 'once') + (sub ? '&every=' + st.every : '') +
          '&mint=' + st.mint + '&cherry=' + st.cherry + (freeTins(st.pack, st.mode) ? '&bonus=' + st.bonus : '');
      }
      function syncUrl() {
        if (!window.history || !history.replaceState) return;
        try { history.replaceState(history.state, '', location.pathname + '?' + query() + location.hash); } catch (e) {}
      }
      /* The button and the bar carry what one delivery costs: the pack plus
         its shipping ($4.99 on 3 tins). */
      function label() {
        var sub = st.mode === 'sub', t = money(orderTotal(st.pack, st.mode));
        if (salesOpen) return sub ? 'Subscribe · ' + t : 'Buy · ' + t;
        return sub ? 'Reserve my box · ' + t : 'Reserve · ' + t;
      }
      function setInert(node, on) {
        if (!node) return;
        node.inert = on;
        if (on) node.setAttribute('inert', ''); else node.removeAttribute('inert');
        node.setAttribute('aria-hidden', on ? 'true' : 'false');
      }
      /* A fold (CSS 17e) closes to nothing and takes its controls out of
         the tab order. */
      function shut(node, on) {
        if (!node) return;
        node.classList.toggle('is-shut', on);
        setInert(node, on);
      }

      /* Feedback after the first paint: a number that changes bumps, a tin
         just added drops into the panel (CSS 17e; off under reduced motion). */
      var live = false, lastTins = null;
      function put(node, text) {
        if (!node || node.textContent === text) return;
        node.textContent = text;
        if (!live) return;
        node.classList.remove('is-bump');
        void node.offsetWidth;
        node.classList.add('is-bump');
      }

      function paint() {
        var p = SHOP_PRICES[st.pack];
        var sub = st.mode === 'sub';
        var tins = p.tins;

        radios.forEach(function (r) {
          r.checked = r.value === st.pack;
          paintPack(r.closest('.pack'), r.value, st.mode);
        });
        syncPacks();
        card.classList.toggle('is-mode-sub', sub);
        card.classList.toggle('is-mode-one', !sub);

        /* Plan */
        planIns.forEach(function (r) { r.checked = (r.value === 'sub') === sub; });
        if (planEl) planEl.classList.toggle('is-once', !sub);
        shut(planBody, !sub);
        if (ui.subPrice) ui.subPrice.textContent = money(p.sub);
        if (ui.oncePrice) ui.oncePrice.textContent = money(p.one);
        /* The free tin: 5-tin subscriptions only, in box FREE_TIN_BOX. */
        var freeN = freeTins(st.pack, 'sub'), free = freeTins(st.pack, st.mode) > 0;
        if (ui.bonusTag) {
          ui.bonusTag.hidden = !freeN;
          ui.bonusTag.textContent = freeN ? '+' + freeTinLabel(freeN) : '';
        }
        var fit = bestFit(tins);
        segs.forEach(function (s) {
          s.input.checked = s.m === st.every;
          s.hint.textContent = usageHint(tins, s.m);
          s.best.hidden = s.m !== fit;
        });

        /* Flavors */
        ['mint', 'cherry'].forEach(function (k) {
          var other = k === 'mint' ? 'cherry' : 'mint';
          if (!rows[k]) return;
          put(rows[k].n, String(st[k]));
          rows[k].minus.disabled = st[k] === 0;
          rows[k].plus.disabled = st[other] === 0;
        });
        /* The steppers keep the flavors adding up to the pack, so the note
           only ever speaks up if that breaks. */
        if (ui.note) {
          var off = st.mint + st.cherry !== tins;
          ui.note.textContent = off ? 'Pick ' + tins + ' tins in all' : 'Same formula in both';
          ui.note.classList.toggle('is-warn', off);
        }
        shut(bonusBody, !free);
        if (ui.bonusT) ui.bonusT.textContent = 'Free tin in box ' + FREE_BOX;
        /* 3 tins: a nudge to 5 (free shipping, and on Subscribe the free
           tin). One time gets no free tin, so it does not promise one. */
        shut(nudgeBody, st.pack !== 'pro');
        if (ui.nudgeText) {
          ui.nudgeText.textContent = 'Pick ' + SHOP_PRICES.elite.tins + ' tins for free shipping' +
            (freeTins('elite', st.mode) ? ' + a free tin' : '') + '.';
        }
        bonusIns.forEach(function (r) { r.checked = r.value === st.bonus; });

        /* Your order. The free tin is pictured in the flavor they chose; a
           tin just added drops in. */
        var was = live ? lastTins : null;
        lastTins = { mint: st.mint, cherry: st.cherry, bonus: free ? st.bonus : '' };
        if (ui.tins) {
          ui.tins.textContent = '';
          var tin = function (k, fresh) {
            var img = el('img', fresh ? 'is-new' : '');
            img.src = IMG[k]; img.alt = ''; img.width = 900; img.height = 920; img.decoding = 'async';
            return img;
          };
          ['mint', 'cherry'].forEach(function (k) {
            for (var i = 0; i < st[k]; i++) ui.tins.appendChild(tin(k, was && i >= was[k]));
          });
          if (free) {
            ui.tins.appendChild(el('span', 'sum__plus', '+'));
            for (var b = 0; b < FREE_TINS; b++) {
              var wrap = el('span', 'sum__bonus' + (was && was.bonus !== st.bonus ? ' is-new' : ''));
              wrap.dataset.bonus = st.bonus;
              wrap.appendChild(tin(st.bonus));
              wrap.appendChild(el('span', 'sum__free', 'Box ' + FREE_BOX));
              ui.tins.appendChild(wrap);
            }
          }
        }
        /* The receipt: the tins (one-time price struck when subscribing),
           the free tin, shipping; then the total and what happens next. */
        var parts = [];
        ['mint', 'cherry'].forEach(function (k) { if (st[k]) parts.push(st[k] + ' ' + NAMES[k]); });
        var shipFree = shipsFree(st.pack), ship = shipCost(st.pack), total = orderTotal(st.pack, st.mode);
        if (ui.rows) {
          ui.rows.textContent = '';
          var row = function (cls, key, val, valCls) {
            var r = el('div', 'sum__row' + (cls ? ' ' + cls : ''));
            r.appendChild(key);
            var v = el('span', 'sum__v' + (valCls ? ' ' + valCls : ''));
            if (typeof val === 'string') v.textContent = val; else val.forEach(function (n) { v.appendChild(n); });
            r.appendChild(v);
            ui.rows.appendChild(r);
          };
          var k1 = el('span', 'sum__k');
          k1.appendChild(el('b', '', tins + ' tins'));
          k1.appendChild(el('span', 'sum__sub', parts.join(' · ')));
          row('', k1, sub && p.one > p.sub
            ? [el('s', '', money(p.one)), document.createTextNode(money(p.sub))]
            : money(sub ? p.sub : p.one));
          row('', el('span', 'sum__k', 'Shipping'), shipFree ? 'Free' : money(ship));
        }
        if (ui.totalK) ui.totalK.textContent = sub ? 'Today' : 'Total';
        put(ui.price, money(total));
        /* How it works (Subscribe): box 2's free tin, what each delivery
           costs after today, the founding price. One time needs none: the
           receipt is the whole story. */
        if (ui.how) {
          var how = [];
          if (sub) {
            if (free) how.push('Box ' + FREE_BOX + ' adds ' + (FREE_TINS > 1 ? FREE_TINS + ' free ' + NAMES[st.bonus] + ' tins' : 'a free ' + NAMES[st.bonus] + ' tin') + '.');
            how.push('Then ' + money(p.sub) + (shipFree ? ' ' + freqLabel(st.every) + ', shipping free.' : ' + ' + money(ship) + ' shipping ' + freqLabel(st.every) + '.'));
            if (priceLock) how.push('Founding price, locked while you’re subscribed.');
          }
          ui.how.hidden = !how.length;
          var key = how.join('|');
          if (ui.how.dataset.key !== key) {
            ui.how.dataset.key = key;
            ui.how.textContent = '';
            how.forEach(function (t) { ui.how.appendChild(el('li', '', t)); });
          }
        }
        var text = label();
        if (ui.btn) ui.btn.textContent = text;
        if (go) go.textContent = text;
        if (ui.termsLine) ui.termsLine.hidden = !sub;
        if (ui.termsShort) {
          ui.termsShort.textContent = 'Renews at ' + money(p.sub) + (shipFree ? '' : ' + ' + money(ship) + ' shipping') + ' ' +
            freqLabel(st.every) + ' until you cancel. Cancel anytime from your account.';
        }
        if (ui.terms) {
          ui.terms.textContent = renewText(st.pack, st.every);
          if (!sub) { ui.terms.hidden = true; if (ui.tlink) ui.tlink.setAttribute('aria-expanded', 'false'); }
        }
        if (barText) barText.textContent = tins + ' tins · ' + money(total) + (sub ? ' / ' + freqShort(st.every) : '');
        if (barBtn) barBtn.textContent = text;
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
          mint: st.mint, cherry: st.cherry, flavor: st.mint >= st.cherry ? 'crispy-mint' : 'black-cherry',
          bonus: freeTins(st.pack, st.mode) ? st.bonus : null,
          url: siteOrigin() + '/shop.html?' + query()
        };
      };
      /* The selection as analytics sees it (section 1 track): no email. */
      function snap(where) {
        var c = orderChoice(), d = {
          pack: c.pack, tins: SHOP_PRICES[c.pack].tins, plan: c.plan, every: c.every,
          mint: c.mint, cherry: c.cherry, bonus: c.bonus,
          shipping: shipCost(c.pack), total: orderTotal(c.pack, st.mode), page: location.pathname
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
        if (form) form.hidden = true;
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
      /* The bar's button takes the visitor to the same button in the
         summary: the email field while sales are closed, checkout after. */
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
      if (hadParams) syncUrl();
    })();
  }


  /* 13e. HOW ZELYTE COMPARES ==============================================
     index.html #compare. Every number comes from data: the competitors from
     competitors.js (window.ZELYTE_COMPETITORS), ZELYTE's prices from
     config.js (SHOP_PRICES, section 13c) and its formula from formula.js.

     Same basis for every brand. Price per pouch is the best pack price
     divided by the pouches in it: "sub" on the ongoing subscription price,
     "one" on the one-time price. No first-order promo on either side. "Price
     for both" adds the pouch a brand is missing (its `pair`), so ZALT + Wip,
     Wip + ZALT, Ultra + ZALT; ZELYTE is one pouch. Sums are rounded once,
     by money(). Ultra sells by subscription only, so its "one" is null and
     reads "Subscription only".

     compareRows() is pure, between the markers, so scripts/test-compare.mjs
     can run it on the real data files. The toggle is section 12b's; this
     only fills the cells and the "How we priced this" notes. No animation.
     ====================================================================== */
  /* compareRows:start */
  function compareRows(C, prices, perTin, money) {
    function best(list) {
      var m = null;
      list.forEach(function (x) { if (x && x.v != null && (m === null || x.v < m.v)) m = x; });
      return m;
    }
    function plus(a, b) { return a && b ? { v: a.v + b.v } : null; }
    var us = { sub: null, one: null };
    ['sub', 'one'].forEach(function (mode) {
      us[mode] = best(['pro', 'elite'].map(function (k) {
        var p = prices[k], n = p.tins * perTin;
        return p[mode] > 0 ? { v: p[mode] / n, how: p.tins + ' tins, $' + p[mode] + ' / ' + n + ' pouches' } : null;
      }));
    });
    var each = {}, both = { us: { sub: us.sub, one: us.one } };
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
    C.order.forEach(function (id) {
      var mate = each[C.brands[id].pair] || {};
      both[id] = { sub: plus(each[id].sub, mate.sub), one: plus(each[id].one, mate.one) };
    });
    return { us: us, each: each, both: both };
  }
  /* compareRows:end */

  (function () {
    var card = $('#compare');
    var C = window.ZELYTE_COMPETITORS;
    if (!card || !C || !F) return;
    var R = compareRows(C, SHOP_PRICES, F.perTin, money);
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
      if (f === 'both' && bits[2]) {
        el.textContent = price(R.both[id][bits[2]], b);
        if (!R.both[id][bits[2]]) el.classList.add('is-na');
        return;
      }
      if (f === 'both') { el.innerHTML = (id === 'us' ? usBoth : b.both) ? ICON.yes : ICON.no; return; }
      if (id === 'us') { el.textContent = price(R.us[f]); return; }
      if (f === 'caffeine') el.textContent = b.caffeine;
      else if (f === 'electrolytes') el.textContent = b.electrolyteTypes ? b.electrolyteTypes + (b.electrolyteTypes === 1 ? ' type' : ' types') : 'None';
      else if (f === 'perCan') el.textContent = String(b.perCan);
      else if (f === 'pair') el.textContent = b.name + ' + ' + C.brands[b.pair].name;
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
      li.appendChild(document.createTextNode(
        'Subscribe ' + (sub ? money(sub.v) + ' a pouch (' + sub.how + ')' : 'not offered') + '. ' +
        'Buy once ' + (one ? money(one.v) + ' a pouch (' + one.how + ')' : 'not offered: subscription only') + '.'));
      return li;
    }
    var list = node('ul', '', 'cmp__how-list');
    list.appendChild(line('ZELYTE', R.us.sub, R.us.one));
    C.order.forEach(function (id) { list.appendChild(line(C.brands[id].name, R.each[id].sub, R.each[id].one)); });
    how.appendChild(list);

    var notes = node('ul', '', 'cmp__how-list');
    notes.appendChild(node('li', 'Price for both adds the pouch each brand is missing: ' +
      C.order.map(function (id) { return C.brands[id].name + ' + ' + C.brands[C.brands[id].pair].name; }).join(', ') +
      '. ZELYTE is one pouch.'));
    var left = [];
    C.order.forEach(function (id) { if (C.brands[id].leftOut) left.push(C.brands[id].name + "'s " + C.brands[id].leftOut); });
    notes.appendChild(node('li', 'We left out our free tin (box ' + FREE_BOX + " of a 5-tin subscription) and every brand's first-order promos" +
      (left.length ? ' (' + left.join('; ') + ')' : '') + '.'));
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

})();
