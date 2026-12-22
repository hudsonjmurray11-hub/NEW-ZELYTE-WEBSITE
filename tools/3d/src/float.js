// TINS THAT FLOAT. The homepage's shut tins (index.html; main.js 6e drives
// them): the hero's and the one on each flavor's tile. Each stands exactly
// where its picture stands, at the picture's size, and takes over from it on
// the same pixels; then it starts to move.
//
// One WebGL canvas, which is never in the page, draws all of them, one after
// the other, and each is copied to a plain canvas over its picture. So the
// model, its maps and its shaders are on the graphics card once, however
// many tins there are.
//
// WHAT IT COSTS. A tin is drawn only while it can be seen: on screen, not
// covered (the page says so: rest), and in the tab that is in front. When
// none can be seen the loop ends; there is no timer and no frame until one
// comes back. Its clock stops with it, so it goes on from where it was. And
// a frame that would move it by less than the eye can tell is not drawn: a
// slow drift needs about thirty a second on a phone, a turn takes them all.
import * as T from 'three';
import {makeStudio} from './studio.js';
import {makeTin, HERO, TIN, clamp, rad} from './tin.js';
import {Film} from './film.js';
import {Lens} from './lens.js';
import {Pace, onDensity} from './pace.js';
import {fetchProps} from './props.js';

// The picture is 74.7 mm wide with the tin in its middle, and so is this.
// ROOM is what the canvas has more than the picture, each side, for the turn.
const FIT = 74.66, ROOM = .09, OFF = [.11, .44];
const SHOT = {d: 470, focus: 9, glass: 2.8};
// The drift: three slow swings (degrees) and a rise and fall (mm) that never
// fall in step, so it never looks like a loop. [how far, once in this many ms]
const YAW = [13, 9400], PITCH = [4.5, 7300], ROLL = [2.2, 12700], RISE = [1.5, 6100];
const SCROLL = [-34, 9], NEAR = [13, 7];            // degrees round and over: scrolled one screen; the pointer on the tile
const HOME = 5000;                                  // ms after the hand lets go before a tin turns back to its front
const STEP = .15;                                   // px on the page: a move smaller than this waits for the next frame

const wave = ([a, ms], t, at) => a * Math.sin((t / ms + at) * Math.PI * 2);
const inOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

// list: {img, flavor, paper (the color behind it), hand (it can be turned)}
export async function float(list, opts = {}) {
  const base = opts.base || 'assets/3d/', coarse = matchMedia('(pointer: coarse)').matches;
  const board = document.createElement('canvas');
  const renderer = new T.WebGLRenderer({canvas: board, antialias: false, alpha: true, depth: false, powerPreference: 'low-power'});
  renderer.setClearColor(0x000000, 0); renderer.autoClear = false;
  let dpr = 1;
  const scene = new T.Scene(), lens = new Lens(), studio = makeStudio(), films = new Map();
  scene.matrixWorldAutoUpdate = false;
  const pace = new Pace(coarse ? 2 : 3, coarse ? 3 : 4);
  const ac = new AbortController(), on = (el, t, f, o) => el.addEventListener(t, f, Object.assign({signal: ac.signal}, o));
  let destroyed = false, raf = 0, last = 0, drawn = 0, frames = 0;

  const props = await fetchProps(renderer, studio, base, {shut: true, onPrint(f) { for (const s of spots) if (s.flavor === f) { s.tin.wear(f); s.fresh = true; } }});
  const spots = list.map((o, i) => {
    const orbit = new T.Group(), pose = new T.Group(), set = new T.Group(), tin = makeTin(props.model, studio, props.art, false);
    pose.rotation.set(rad(HERO.pitch), rad(HERO.yaw), rad(HERO.roll), 'ZXY'); set.position.y = -TIN.mid;
    orbit.add(pose); pose.add(set); set.add(tin.group); orbit.visible = false; scene.add(orbit);
    return Object.assign({}, o, {
      i, orbit, tin, paper: new T.Color(o.paper), canvas: null, ctx: null, w: 0, h: 0, k: 1, x: 0, y: 0,
      shown: false, resting: false, dressed: false, ready: false, live: false, fresh: true,
      at: new T.Quaternion(), rise: 0,                       // how it stood when it was last drawn
      t: 0, amp: 0, near: 0, nearTo: 0, scroll: 0, scrollTo: 0,
      q: new T.Quaternion(), vx: 0, vy: 0, held: false, home: 0, from: null, u: 0
    });
  });

  /* ---- Where they stand -------------------------------------------------- */
  // The picture keeps its place in the page and its words for a screen
  // reader; the canvas lies over it. A picture may be letterboxed in its box
  // (object-fit: contain), so the size is worked out, not read.
  function measure() {
    let W = 1, H = 1;
    const used = new Set(), real = window.devicePixelRatio || 1, snap = (v, to) => Math.round(v / to) * to;
    dpr = Math.min(real, coarse ? 3 : 2);
    // The smallest step that is whole pixels on the page and on the screen (4
    // of the page's are 5 of a screen at 125%). Browsers do not agree which of
    // the two a canvas is rounded to, so it is put where both hold.
    let step = 1; while (step < 10 && Math.abs(step * real - Math.round(step * real)) > .01) step++;
    if (step === 10) step = 1;
    for (const s of spots) {
      const {img} = s, cs = getComputedStyle(img), bw = parseFloat(cs.width) || 0, bh = parseFloat(cs.height) || 0, ratio = (+img.getAttribute('width') || 1) / (+img.getAttribute('height') || 1);
      const pw = Math.min(bw, bh * ratio), ph = pw / ratio;
      if (pw < 8) { s.w = s.h = 0; if (s.canvas) s.canvas.style.display = 'none'; continue; }      // no room for the picture: none for the tin
      const cw = snap(pw * (1 + 2 * ROOM), step), ch = snap(ph + 2 * ROOM * pw, step), w = Math.round(cw * dpr), h = Math.round(ch * dpr);
      if (!s.canvas) {
        s.canvas = document.createElement('canvas'); s.canvas.className = 'tin3d' + (s.hand ? ' tin3d--hand' : '');
        s.canvas.setAttribute('aria-hidden', 'true'); s.ctx = s.canvas.getContext('2d');
        img.after(s.canvas); if (s.hand) hand(s);
      }
      const css = s.canvas.style; let left = img.offsetLeft + (bw - cw) / 2, top = img.offsetTop + (bh - ch) / 2;
      Object.assign(css, {display: '', width: cw + 'px', height: ch + 'px', left: left + 'px', top: top + 'px'});
      s.k = FIT / pw / dpr;                                         // mm a pixel
      if (w !== s.w || h !== s.h) { s.w = s.canvas.width = w; s.h = s.canvas.height = h; }
      // Then the tin goes where the browser has drawn the picture's middle (a
      // picture is rounded to the screen's pixels): at the swap nothing moves.
      // Not while a hover has them scaled.
      const a = img.getBoundingClientRect(), c = s.canvas.getBoundingClientRect(), ox = window.pageXOffset, oy = window.pageYOffset;
      const seat = (at, lo, hi, size) => { const to = snap(at, step); return [to - at, ((snap((lo + hi - size) / 2, 1 / real) + snap((lo + hi + size) / 2, 1 / real)) / 2 - to) * dpr]; };
      s.x = w / 2; s.y = h / 2; s.fresh = true;
      if (Math.abs(c.width - cw) < .1) {
        let d; [d, s.x] = seat(c.left + ox, a.left + ox, a.right + ox, pw); css.left = left + d + 'px';
        [d, s.y] = seat(c.top + oy, a.top + oy, a.bottom + oy, ph); css.top = top + d + 'px';
      }
      used.add(w + 'x' + h); W = Math.max(W, w); H = Math.max(H, h);
    }
    for (const [key, f] of films) if (!used.has(key)) { f.dispose(); films.delete(key); }
    renderer.setPixelRatio(1); if (board.width !== W || board.height !== H) renderer.setSize(W, H, false);
  }
  function filmOf(s) {
    const key = s.w + 'x' + s.h; let f = films.get(key);
    if (!f) { films.set(key, f = new Film(renderer, 4)); f.size(s.w, s.h); }
    return f;
  }

  /* ---- One tin, now ------------------------------------------------------ */
  const E = new T.Euler(), Q = new T.Quaternion();
  function pose(s) {
    const at = s.i * .37, a = s.amp, near = s.near * s.near * (3 - 2 * s.near);
    // The pointer on a tile turns its tin to you; scrolling turns it away.
    E.set(rad(a * (wave(PITCH, s.t, at * 1.7) + s.scroll * SCROLL[1] + near * NEAR[1])),
      rad(a * (wave(YAW, s.t, at) + s.scroll * SCROLL[0] + near * NEAR[0])), rad(a * wave(ROLL, s.t, at * .6)), 'YXZ');
    s.orbit.quaternion.copy(s.q).premultiply(Q.setFromEuler(E));
    s.orbit.position.set(0, a * wave(RISE, s.t, at * 2.3), 0);
  }
  // How far its edge has moved since it was last drawn, in px on the page.
  function moved(s) {
    const a = 2 * Math.acos(Math.min(1, Math.abs(s.orbit.quaternion.dot(s.at))));
    return (a * TIN.r + Math.abs(s.orbit.position.y - s.rise)) / (s.k * dpr);
  }
  function light(s) {
    for (const o of spots) o.orbit.visible = o === s;
    lens.frame(s.w, s.h, s.k, s.x * s.k - OFF[0], s.y * s.k - OFF[1], SHOT);
    s.orbit.updateMatrixWorld(true);
    studio.uPaper.value.copy(s.paper);
    s.tin.light(s.orbit.position, 1, lens.eye, s.paper, studio.uRoom.value);
  }
  function draw(s, n, still) {
    const film = filmOf(s); film.k = still ? 1 : pace.k;
    pose(s); light(s); film.start(!still);
    renderer.setViewport(0, 0, s.w, s.h);
    lens.expose(film, scene, n);
    s.ctx.globalCompositeOperation = 'copy';
    s.ctx.drawImage(board, 0, board.height - s.h, s.w, s.h, 0, 0, s.w, s.h);
    s.at.copy(s.orbit.quaternion); s.rise = s.orbit.position.y; s.fresh = false; frames++;
    if (!s.ready) { s.ready = true; s.canvas.classList.add('is-on'); s.img.style.opacity = 0; if (opts.onReady) opts.onReady(s.i); }
  }

  /* ---- The loop ---------------------------------------------------------- */
  const seen = s => s.shown && !s.resting && s.w > 0 && s.dressed;
  const awake = () => !destroyed && !document.hidden && spots.some(seen);
  function kick() {
    // One that comes back into view is already where the scroll has it.
    for (const s of spots) { const on = seen(s); if (on && !s.live && s.ready) s.scroll = s.scrollTo; s.live = on; }
    if (!raf && awake()) { last = 0; raf = requestAnimationFrame(loop); }
  }
  function loop(now) {
    raf = 0;
    if (!awake()) return;
    raf = requestAnimationFrame(loop);
    if (now - drawn < 12) return;                    // sixty frames a second are plenty
    drawn = now;
    pace.keep(now);
    const dt = last ? Math.min(50, now - last) : 16; last = now;
    for (const s of spots) if (seen(s)) { move(s, dt); pose(s); if (s.fresh || moved(s) >= STEP) draw(s, pace.n); }
  }
  const ease = (v, to, dt, ms) => { v += (to - v) * (1 - Math.exp(-dt / ms)); return Math.abs(to - v) < 1e-4 ? to : v; };
  function move(s, dt) {
    if (!s.held) { s.t += dt; s.amp = ease(s.amp, 1, dt, 900); }      // it sets off gently, from the picture's own pose; in the hand it is still
    s.near = ease(s.near, s.nearTo, dt, 170);
    s.scroll = ease(s.scroll, s.scrollTo, dt, 110);
    if (!s.hand || s.held) return;
    if (s.vx || s.vy) {                                        // let go in a throw: it runs on, then settles
      turn(s, s.vx * dt, s.vy * dt);
      const f = Math.exp(-dt / 320); s.vx *= f; s.vy *= f;
      if (Math.hypot(s.vx, s.vy) < .003) { s.vx = s.vy = 0; s.home = HOME; }
    } else if (s.from) {
      s.u = Math.min(1, s.u + dt / 1500); s.q.slerpQuaternions(s.from, Qid, inOut(s.u));
      if (s.u >= 1) { s.from = null; s.q.identity(); }
    } else if (s.home && (s.home -= dt) <= 0) { s.home = 0; s.from = s.q.clone(); s.u = 0; }
  }

  /* ---- By hand ------------------------------------------------------------
     The hero's tin can be taken hold of and turned every way, like the one on
     the product page. A finger that starts up or down is the page scrolling
     (touch-action: pan-y). */
  const Qid = new T.Quaternion(), Qt = new T.Quaternion(), Et = new T.Euler();
  function turn(s, dx, dy) { Qt.setFromEuler(Et.set(rad(dy), rad(dx), 0, 'YXZ')); s.q.premultiply(Qt).normalize(); }
  function hand(s) {
    let down = null;
    const el = s.canvas, ptr = e => ({x: e.clientX, y: e.clientY, t: performance.now()});
    const over = e => { const r = el.getBoundingClientRect(); return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width * .45; };
    on(el, 'pointerdown', e => {
      if (e.button || down || !over(e)) return;
      props.back(s.flavor).catch(() => {});                    // its underside is about to be seen
      down = {id: e.pointerId, touch: e.pointerType !== 'mouse', x0: e.clientX, y0: e.clientY, was: ptr(e), run: [], on: false, gain: clamp(1.5 * 57.3 / (TIN.r / s.k / dpr), .26, .9)};
    });
    on(el, 'pointermove', e => {
      if (!down || e.pointerId !== down.id) return;
      const now = ptr(e), dx = (now.x - down.was.x) * down.gain, dy = (now.y - down.was.y) * down.gain; down.was = now;
      if (!down.on) {
        const tx = e.clientX - down.x0, ty = e.clientY - down.y0;
        if (Math.hypot(tx, ty) < 5) return;
        if (down.touch && Math.abs(ty) > Math.abs(tx)) { down = null; return; }
        down.on = s.held = true; s.vx = s.vy = s.home = 0; s.from = null; el.classList.add('is-held');
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
        if (opts.onTurn) opts.onTurn(s.i);
      }
      turn(s, dx, dy); down.run.push({t: now.t, dx, dy});
      while (down.run.length && now.t - down.run[0].t > 90) down.run.shift();
    });
    const up = e => {
      if (!down || e.pointerId !== down.id) return;
      const d = down; down = null; s.held = false; el.classList.remove('is-held');
      if (!d.on) return;
      const still = performance.now() - d.was.t > 60;          // held, then let go: it stays
      if (e.type === 'pointerup' && !still && d.run.length > 1) {
        const span = Math.max(16, d.was.t - d.run[0].t), v = d.run.reduce((a, r) => [a[0] + r.dx / span, a[1] + r.dy / span], [0, 0]), m = Math.max(1, Math.hypot(v[0], v[1]) / .7);
        s.vx = v[0] / m; s.vy = v[1] / m;
      }
      if (!s.vx && !s.vy) s.home = HOME;
    };
    on(el, 'pointerup', up); on(el, 'pointercancel', up); on(el, 'lostpointercapture', up);
  }

  /* ---- Set-up ------------------------------------------------------------ */
  // A flavor's maps are fetched for the first tin that wears it, in the
  // page's order; the others follow while nothing else is going on.
  const dress = s => props.front(s.flavor).then(() => { if (destroyed) return; s.tin.wear(s.flavor); s.dressed = true; kick(); });
  await Promise.all([props.front(spots[0].flavor), props.grounds]);
  if (destroyed) return null;
  measure();
  for (const s of spots) s.tin.wear(s.flavor);
  for (const s of spots) s.orbit.visible = true;
  try { await renderer.compileAsync(scene, lens.camera); } catch (err) {}
  if (destroyed) return null;
  await dress(spots[0]);
  for (const s of spots.slice(1)) dress(s).catch(() => {});

  const io = new IntersectionObserver(es => { for (const e of es) for (const s of spots) if (s.img === e.target) s.shown = e.isIntersecting; kick(); });
  // Drawn at once, not on the next frame: a canvas is empty from the moment
  // its size is set.
  const refit = () => { measure(); for (const s of spots) if (s.fresh && s.ready && s.w) draw(s, 4); kick(); };
  const ro = new ResizeObserver(refit); onDensity(refit, ac.signal);
  // What the picture stands in is watched too: when that grows, a picture of
  // the same size still moves.
  for (const s of spots) { io.observe(s.img); ro.observe(s.img); if (s.img.offsetParent) ro.observe(s.img.offsetParent); }
  on(document, 'visibilitychange', kick);
  // The graphics card can be taken away (a phone short of memory): the
  // pictures are still there, so they come back and that is that.
  on(board, 'webglcontextlost', e => { e.preventDefault(); destroy(); if (opts.onLost) opts.onLost(); });

  function destroy() {
    if (destroyed) return;
    destroyed = true; cancelAnimationFrame(raf); raf = 0;
    ac.abort(); io.disconnect(); ro.disconnect();
    for (const s of spots) { s.img.style.opacity = ''; if (s.canvas) s.canvas.remove(); s.orbit.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
    for (const f of films.values()) f.dispose();
    props.dispose(); renderer.dispose();
  }

  return {
    // The page: tin i is covered (or no longer); how far it is scrolled from
    // where it stands, in screens; the pointer is on its tile.
    rest(i, off) { const s = spots[i]; if (s.resting === !!off) return; s.resting = !!off; kick(); },
    scroll(i, to) { spots[i].scrollTo = to; },
    near(i, yes) { spots[i].nearTo = yes ? 1 : 0; },
    destroy,
    get frames() { return frames; },                 // how many have been drawn, for the tests
    get awake() { return !!raf; },
    // For the picture script: tin i as its picture has it, finished.
    still(i, n = 96) { const s = spots[i], a = s.amp; s.amp = 0; s.dressed = true; draw(s, n, true); s.amp = a; return s.canvas; },
    bench: {spots, pace, films, studio, lens, renderer, draw, pose, moved, measure}
  };
}
