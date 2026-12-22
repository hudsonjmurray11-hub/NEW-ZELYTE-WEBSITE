// THE 3D STAGE. One WebGL scene in the product page's gallery stage
// (shop.html .gal__stage; main.js 13f drives it). The canvas is transparent:
// the page paints the stage color, the scene only adds the product and its
// shadow.
//
// The gallery's ruler runs 00:00 to 25:00 and every five minutes is a
// chapter; p (0 to 1) is where the playhead is, chapter i at p = i / 5.
//
//   c 0..2  the tin (tin.js act): closed, the lid lifted over 18 pouches
//           (05:00), one pouch close up (10:00)
//   c 2..3  the pouch moves top right and small: Under your lip (15:00)
//   c 3..4  the pouch leaves; the visitor's box drops in tin by tin (20:00)
//   c 4..5  the stack lifts away; one tin of each flavor slides in (25:00)
//
// Everything that follows p is a pure function of it, so scrubbing back
// and forth always lands on the same frame. On top of that, time-based
// moves: the turn by hand (with inertia and a slow return), the idle sway,
// the flavor spin, the stack's own changes when the order changes, a hop.
//
// TURNING. A tin on its own, or a pouch, turns every way, like one in the
// hand. The stack and the two flavors stand on turntables: they go round
// their own upright axis, sideways only, and never tip.
//
// THE FRAME. The canvas is the whole stage; the page says which part of it
// is free of the nav and the ruler (opts.frameEl) and every picture is
// composed in that. The stack fills it top to bottom, in the middle.
//
// How it is lit: studio.js. How a frame is exposed: film.js. While
// something moves a frame is a few exposures; once it holds still it is
// finished to the quality of a photograph over the next few frames, and
// then nothing is drawn. The idle sway is the only standing motion, and it
// stops off screen, in a hidden tab, with reduced motion and on a touch
// screen (where nothing redraws while the page scrolls).
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {makeStudio, place, lamp, LAMP} from './studio.js';
import {readModel, makeTin, act, HERO, TIN, clamp, smooth, mix, rad} from './tin.js';
import {Film, spot} from './film.js';

const outCubic = t => 1 - Math.pow(1 - clamp(t), 3);
const inCubic = t => Math.pow(clamp(t), 3);
const inOutCubic = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const outBack = t => { t = clamp(t); const c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

// The stage colors (styles.css tokens), for the light the tin picks up.
const INK = {mint: '#173A66', cherry: '#6E1B2E', asphalt: '#0C0E10'};
const JITTER = [[0, 0, 0], [.5, 9, -.4], [-.6, -8, .5], [.4, 13, .3], [-.3, -5, -.5]];   // x mm, yaw deg, z mm: a hand-made stack
const DONE = 40, FIRST = 8;                       // exposures in a finished frame, and in the first one shown of it
const LENS = [470, 560, 330, 330, 640, 700];      // mm from the lens to the subject, by chapter
const GLASS = [2.8, 3, 1.5, 1.5, 4, 3];           // its radius, mm: only what is well off the focus goes soft
const FOCUS = [9, 16, 1, 1, 24, 9];               // where it is focused, mm in front of the subject's middle
const TILT = [38, 34, 29, 26, 23.5, 22];          // how far the stack's floor tips to the lens, degrees, by how many tins stand on it
const FACE = -33;                                 // where the stack comes to rest: its front, this far round
const FREE = {x: 53, z: 48, yaw: -37};            // the free tin: on the floor in front of the stack, to its right
const RETURN = 6500;                              // ms after the hand lets go before a tin turns back to its front

export async function mount(stage, opts = {}) {
  const base = opts.base || 'assets/3d/';
  const reduced = !!opts.reduced, poster = !!opts.poster;
  const vw = {w: 1, h: 1};
  let destroyed = false;

  /* ---- Renderer --------------------------------------------------------- */
  const slot = opts.slot || stage;
  // Where an element stands on the canvas, in its pixels. The page may have
  // the whole stage scaled down at the time (main.js 13f): undone here.
  const rel = el => {
    const o = slot.getBoundingClientRect(), r = el.getBoundingClientRect(), q = o.width ? slot.offsetWidth / o.width : 1, k = Math.abs(q - 1) < .01 ? 1 : q;
    return {x: (r.left - o.left) * k, y: (r.top - o.top) * k, w: r.width * k, h: r.height * k};
  };
  const canvas = document.createElement('canvas');
  canvas.className = 'gal__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  slot.appendChild(canvas);
  const renderer = new T.WebGLRenderer({canvas, antialias: false, alpha: true, depth: false, powerPreference: 'low-power', preserveDrawingBuffer: poster});
  // Stills are as sharp as the screen, three pixels a point on a phone.
  // What moves is drawn at two at most (film.js, pace), and a phone never
  // sways on its own: nothing redraws while the page scrolls.
  const coarse = matchMedia('(pointer: coarse)').matches;
  // A slow phone is one with few cores and little memory. Cores alone say
  // nothing: Safari claims four on every iPhone, and does not tell the
  // memory. Any other phone that cannot keep up is caught by the pace, below.
  const lowEnd = coarse && (navigator.hardwareConcurrency || 8) <= 4 && (navigator.deviceMemory || 8) <= 4;
  const dpr = Math.min(window.devicePixelRatio || 1, opts.dpr || (lowEnd ? 2 : coarse ? 3 : 2)), quick = Math.min(1, (lowEnd ? 1.5 : 2) / dpr);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  if (opts.plain) Film.plain = true;
  const film = new Film(renderer, 4);
  const scene = new T.Scene(), camera = new T.Camera();
  scene.matrixWorldAutoUpdate = false;

  /* ---- The model and its maps ------------------------------------------- */
  const studio = makeStudio();
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  await MeshoptDecoder.ready;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltfLoad = loader.loadAsync(base + 'tin.glb');
  const textures = [];
  function texture(url, set) {
    return gltfLoad.then(g => g.parser.textureLoader.loadAsync(url)).then(img => {
      const t = img.isTexture ? img : new T.Texture(img);
      t.flipY = false; t.anisotropy = maxAniso; Object.assign(t, set); t.needsUpdate = true;
      textures.push(t); return t;
    });
  }
  const tile = {wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping};
  const grounds = Promise.all([
    texture(base + 'peel.webp', tile).then(t => { studio.uPeel.value = t; }),
    texture(base + 'cloth.webp', tile).then(t => { studio.uCloth.value = t; }),
    texture(base + 'bolt.webp', {generateMipmaps: false, minFilter: T.LinearFilter}).then(t => { studio.uBolt.value = t; })
  ]);
  grounds.catch(() => {});      // if the model itself fails, that error is the one to report
  const model = readModel(await gltfLoad);
  if (destroyed) return null;

  // One printed set per flavor, from assets/3d/{flavor}-{part}.webp: the
  // round label and the side label first; the back label follows after the
  // first frame (it is under the tin). White film until a map is in.
  const blank = new T.DataTexture(new Uint8Array([242, 243, 243, 255]), 1, 1);
  blank.colorSpace = T.SRGBColorSpace; blank.needsUpdate = true;
  const prints = {mint: {}, cherry: {}}, loads = {mint: {}, cherry: {}}, tins = [];
  const art = (f, part) => prints[f][part] || blank;
  function load(f, part) {
    return loads[f][part] || (loads[f][part] = texture(base + f + '-' + part + '.webp', {colorSpace: T.SRGBColorSpace}).then(t => {
      prints[f][part] = t;
      for (const x of tins) if (x.flavor === f) x.wear(f);
      dirty = true; kick();
    }));
  }
  const front = f => Promise.all([load(f, 'lid'), load(f, 'wrap')]), back = f => load(f, 'bottom');
  const tinOf = full => { const t = makeTin(model, studio, art, full); tins.push(t); return t; };

  /* ---- Subjects --------------------------------------------------------- */
  // The hero: orbit (drag, sway, spin) > pose (lean) > set (centring) > tin.
  const nest = tin => { const orbit = new T.Group(), pose = new T.Group(), set = new T.Group(); orbit.add(pose); pose.add(set); set.add(tin.group); scene.add(orbit); return {orbit, pose, set, tin}; };
  const hero = nest(tinOf(true));

  // The box: closed tins on a floor tipped to the lens. Slot i stacks i tins
  // up; the sixth is the free tin for box 2, in front of the stack.
  const boxOrbit = new T.Group(), boxTilt = new T.Group();
  boxOrbit.add(boxTilt); scene.add(boxOrbit);
  const pool = [];
  for (let i = 0; i < 6; i++) {
    const tin = tinOf(false), holder = new T.Group();
    holder.add(tin.group); boxTilt.add(holder);
    pool.push({holder, tin});
  }

  // The two flavors, side by side, each in the hero's closed pose.
  const pair = ['mint', 'cherry'].map(f => {
    const P = Object.assign(nest(tinOf(false)), {flavor: f, hop: null});
    P.pose.rotation.set(rad(HERO.pitch), rad(HERO.yaw), rad(HERO.roll), 'ZXY');
    P.set.position.set(0, -TIN.mid, 0);
    return P;
  });

  // Soft shadows behind each subject, under its lowest point on screen.
  // What floats throws a wide, faint one on the floor far below it; what
  // stands has a tight dark core where it meets the floor as well.
  // styles.css 17g draws the same shape for the poster.
  const blobs = [];
  function blob() {
    const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.RawShaderMaterial({
      glslVersion: T.GLSL3, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      uniforms: {at: {value: new T.Vector4()}, a: {value: new T.Vector2()}},
      vertexShader: 'uniform mat4 projectionMatrix, viewMatrix; uniform vec4 at; in vec3 position; out vec2 q; void main() { q = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(at.xy + q * at.zw, 0., 1.); }',
      fragmentShader: 'precision highp float; uniform vec2 a; in vec2 q; out vec4 c; float f(vec2 p) { float s = max(1. - dot(p, p), 0.); return s * s * s; } void main() { float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5; c = vec4(0., 0., 0., 1. - (1. - a.x * f(q)) * (1. - a.y * f(q / vec2(.72, .55))) + n / 255.); }'
    }));
    m.frustumCulled = false; m.renderOrder = -1; m.visible = false; scene.add(m); blobs.push(m);
    return m;
  }
  function shadow(b, x, y, w, ratio, soft, core = 0) {
    // The poster is the tin alone: the page draws its floor shadow (17g).
    b.visible = soft > .004 && !poster;
    if (b.visible) { b.material.uniforms.at.value.set(x, y, w / 2, w / 2 * ratio); b.material.uniforms.a.value.set(soft, core); }
  }
  const shade = {hero: blob(), box: blob(), bonus: blob(), a: blob(), b: blob()};

  /* ---- State ------------------------------------------------------------ */
  let p = clamp(opts.p || 0), dirty = true, raf = 0, visible = true, ready = false;   // ready: the first frame is drawn
  let heroFlavor = opts.flavor === 'cherry' ? 'cherry' : 'mint';
  const order = {slots: [], bonus: null};
  // The hand: q is the free turn, yaw the turntables' (radians).
  const drag = {q: new T.Quaternion(), yaw: 0, vx: 0, vy: 0, held: false, last: 0, returnAt: 0, wake: 0, from: null, yaw0: 0, t0: 0};
  const hello = {t0: 0};              // the small turn that shows the tin is live
  const table = () => p * 5 > 3.2;    // is what is on show on a turntable?
  const spin = {t0: 0, on: false, to: null, swapped: false};
  let swayT0 = performance.now(), swayAmp = 0;
  const anims = [];   // stack: {slot, kind: in|out|flip, t0, dur, to}

  // The frame: the part of the canvas the page keeps free, in its pixels.
  const fr = {x: 0, y: 0, w: 1, h: 1};
  const side = () => Math.min(fr.w, fr.h);
  // Hero framing at 00:00, from the poster's own CSS (styles.css 17g), so
  // the first 3D frame lands exactly on the poster: --g3-fit scales the
  // hero's 88 mm, --g3-x / --g3-y move the tin from the frame's center in
  // units of its shorter side.
  let hero0 = {s: 1, x: 0, y: 0};
  function readFrame() {
    const r = opts.frameEl ? rel(opts.frameEl) : {w: 0};
    Object.assign(fr, r.w > 1 ? r : {x: 0, y: 0, w: vw.w, h: vw.h});
    if (!opts.posterEl) return;
    const cs = getComputedStyle(opts.posterEl), n = k => parseFloat(cs.getPropertyValue(k)), s = n('--g3-fit');
    if (s > 0) hero0 = {s, x: n('--g3-x') || 0, y: n('--g3-y') || 0};
  }

  // Chapter framings: the mm that fit the frame's shorter side, and where
  // the subject sits, in units of that side from the frame's center (+x
  // right, +y down), so the words keep their room.
  function chapters() {
    const S = side(), wide = fr.w / S, narrow = fr.w < 520;
    const pair = Math.min(fr.w / 2 * (narrow ? .86 : .82) / 76, fr.h * .56 / 74);      // px a mm, for a tin in each half
    return [
      {fit: 88 * hero0.s, x: hero0.x, y: hero0.y},
      {fit: narrow ? 128 : 126, x: narrow ? .11 : 0, y: .005},
      {fit: narrow ? 47 : 50, x: 0, y: narrow ? .02 : 0},
      {fit: narrow ? 150 : 128, x: wide / 2 - (narrow ? .20 : .26), y: narrow ? -.28 : -.24},
      boxAt,
      {fit: S / pair, x: 0, y: narrow ? -.13 : -.10}
    ];
  }

  // Your box. The camera comes as close as the frame allows to whatever
  // stands there, one tin or five and the free one, and keeps the stack in
  // the middle; the floor tips less the taller it gets. A change of order
  // eases it from one view to the next.
  const boxAt = {fit: 200, x: 0, y: 0, tilt: 22, mid: 62};
  let boxFrom = null, boxTo = null, boxT0 = 0;
  function boxView(n, free) {
    const tilt = TILT[Math.min(n, 5)], c = Math.cos(rad(tilt)), s = Math.sin(rad(tilt)), D = LENS[4], mid = n * TIN.h / 2 + (free ? -4 : 0);
    const b = {l: 1e3, r: -1e3, t: -1e3, b: 1e3};
    const rim = (x, y, z) => { for (let i = 0; i < 24; i++) { const a = i / 12 * Math.PI, X = x + (TIN.r + .6) * Math.cos(a), Z = z + (TIN.r + .6) * Math.sin(a), Y = y - mid, w = D / (D - (Y * s + Z * c)), h = (Y * c - Z * s) * w; b.l = Math.min(b.l, X * w); b.r = Math.max(b.r, X * w); b.b = Math.min(b.b, h); b.t = Math.max(b.t, h); } };
    rim(0, 0, 0); rim(0, n * TIN.h, 0);
    if (free) { rim(FREE.x, 0, FREE.z); rim(FREE.x, TIN.h, FREE.z); }
    // Px a mm: fill the height, or the width, and never let one tin be a wall of white.
    const W = fr.w * .94, H = fr.h * .965, near = fr.w * (fr.w < 520 ? .72 : .60) / 70;
    const k = Math.min(W / (b.r - b.l), H / (b.t - b.b), near), S = side();
    // The stack in the middle, moved left only as far as the free tin needs.
    const over = free ? (b.l + b.r) * k * .3 : 0;
    return {fit: S / k, x: -over / S, y: (b.t + b.b) / 2 * k / S, tilt, mid};
  }
  function boxMove(now) {
    if (!boxTo) return false;
    const u = clamp((now - boxT0) / 900), e = inOutCubic(u);
    for (const k in boxAt) boxAt[k] = k === 'fit' ? boxFrom.fit * Math.pow(boxTo.fit / boxFrom.fit, e) : mix(boxFrom[k], boxTo[k], e);
    if (u >= 1) boxTo = null;
    return u < 1;
  }
  function boxSet(ease) {
    const n = order.slots.filter(s => !s.gone).length, v = boxView(Math.max(1, n), !!order.bonus && !order.bonusGone);
    if (ease) { boxFrom = Object.assign({}, boxAt); boxTo = v; boxT0 = performance.now(); } else { Object.assign(boxAt, v); boxTo = null; }
  }
  function framing(c) {
    const F = chapters(), i = Math.min(4, Math.floor(c)), a = F[i], b = F[i + 1];
    // The lid needs its room before the lens gets there; the way in to one
    // pouch waits until the lid is off.
    const u = c - i, t = i === 0 ? smooth(u / .9) : i === 1 ? smooth((u - .12) / .88) : smooth(u);
    return {fit: a.fit * Math.pow(b.fit / a.fit, t), x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), d: LENS[i] * Math.pow(LENS[i + 1] / LENS[i], t), glass: mix(GLASS[i], GLASS[i + 1], t), focus: mix(FOCUS[i], FOCUS[i + 1], t)};
  }

  /* ---- The lens --------------------------------------------------------- */
  // A long lens straight on. The picture is framed by shifting the film
  // behind it, not by moving it, so the tin looks the same wherever it sits.
  const lens = {d: 470, l: -1, r: 1, b: -1, t: 1, focus: 0, glass: 0, eye: new T.Vector3()};
  function frameCam(f) {
    const S = side(), k = f.fit / S, X = (fr.x + fr.w / 2 + f.x * S) * k, Y = (fr.y + fr.h / 2 + f.y * S) * k;      // the subject, mm from the canvas's top left
    Object.assign(lens, {d: f.d, l: -X, r: vw.w * k - X, b: Y - vw.h * k, t: Y, focus: f.focus, glass: f.glass}); lens.eye.set(0, 0, f.d);
  }
  // Point the lens for one exposure: [x, y in the pixel; x, y on the glass].
  function aim(s) {
    const {d, l, r, b, t, focus: z, glass: A} = lens, ax = s[2] * A, ay = s[3] * A;
    const k = (d - z) / d, near = Math.max(20, d - 260), n = near / (d - z), [pw, ph] = film.px, jx = s[0] * (r - l) / pw, jy = s[1] * (t - b) / ph;
    camera.position.set(ax, ay, d); camera.updateMatrixWorld();
    camera.projectionMatrix.makePerspective(((l + jx) * k - ax) * n, ((r + jx) * k - ax) * n, ((t + jy) * k - ay) * n, ((b + jy) * k - ay) * n, near, d + 500);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  const STILL = [0, 0, 0, 0];
  // The first exposures of a still wait until there are enough of them to
  // stand next to the moving picture they take over from.
  function expose(n) { for (let i = 0; i < n; i++) { aim(spot(film.n)); film.add(scene, camera); } if (film.quick || film.n >= FIRST) film.show(); aim(STILL); }

  /* ---- Compose: p -> scene ---------------------------------------------- */
  const Q = new T.Quaternion(), Qy = new T.Quaternion(), Qs = new T.Quaternion(), E = new T.Euler(), AX_Y = new T.Vector3(0, 1, 0);
  const V = new T.Vector3(), W = new T.Vector3();
  const paper = new T.Color(), mintInk = new T.Color(INK.mint), cherryInk = new T.Color(INK.cherry), dark = new T.Color(INK.asphalt), ink = {mint: mintInk, cherry: cherryInk};
  function swayQ(out, t, amp, phase = 0) {
    E.set(rad(1.6 * amp * Math.sin((t / 6500 + phase) * Math.PI * 2)), rad(5 * amp * Math.sin((t / 9000 + phase) * Math.PI * 2)), 0, 'YXZ');
    return out.setFromEuler(E);
  }

  function compose(now) {
    const c = p * 5;
    const st = (now - swayT0);
    const bob = .7 * swayAmp * Math.sin(st / 5200 * Math.PI * 2);

    // The hero (c < 3.6).
    const pose = act(hero.tin, hero.pose, hero.set, Math.min(2, c));
    const exit = clamp((c - 3) / .55), heroOn = exit < 1;
    hero.orbit.visible = heroOn;
    swayQ(Qs, st, swayAmp * (c < 2.5 ? 1 : .6));
    const hi = hello.t0 ? clamp((now - hello.t0) / 1900) : 1, nod = hi < 1 ? rad(20) * Math.sin(hi * Math.PI * 2) * Math.pow(1 - hi, .7) : 0;
    Q.copy(drag.q).premultiply(Qs);
    if (nod) Q.premultiply(Qy.setFromAxisAngle(AX_Y, nod));
    if (spin.on) Q.premultiply(Qy.setFromAxisAngle(AX_Y, inOutCubic((now - spin.t0) / 900) * Math.PI * 2));
    hero.orbit.quaternion.copy(Q);
    hero.orbit.position.set(18 * inCubic(exit), bob + 150 * inCubic(exit), 0);

    // The box (c 3..5).
    const t4 = c - 3, t5 = c - 4;
    const n = order.slots.length;
    boxOrbit.visible = c > 3.05 && c < 4.97;
    if (boxOrbit.visible) {
      // The turntable: tipped to the lens and never further, going round its
      // own axis. It lands with the last of a turn.
      boxMove(now);
      const round = drag.yaw + nod + rad(4.5 * swayAmp * Math.sin((st / 9000 + .3) * Math.PI * 2)) - rad(80) * (1 - outCubic((t4 - .25) / .75));
      boxTilt.rotation.set(rad(boxAt.tilt), 0, 0);
      boxTilt.position.set(0, -boxAt.mid * Math.cos(rad(boxAt.tilt)), -boxAt.mid * Math.sin(rad(boxAt.tilt)));
      const face = rad(FACE) + round, cf = Math.cos(face), sf = Math.sin(face);
      for (let i = 0; i < pool.length; i++) {
        const P = pool[i], isBonus = i === 5;
        const s = isBonus ? order.bonus && {flavor: order.bonus} : order.slots[i];
        if (!s) { P.holder.visible = false; continue; }
        const jx = JITTER[i % 5][0], jz = JITTER[i % 5][2];
        let y = isBonus ? 0 : i * (TIN.h + .12), x = isBonus ? FREE.x : jx * cf + jz * sf, z = isBonus ? FREE.z : jz * cf - jx * sf;
        let yaw = isBonus ? rad(FREE.yaw) + round : face + rad(JITTER[i % 5][1]), show = true;
        // Arrive (3 -> 4): drop in one by one from above, bottom first; the
        // free tin slides in from the right after.
        if (t4 < 1) {
          const d = isBonus ? clamp((t4 - .62) / .36) : clamp((t4 - .3 - i * .07) / .42);
          if (d <= 0) show = false;
          if (isBonus) x += (1 - outCubic(d)) * 140; else y += (1 - outBack(d)) * 170;
        }
        // Leave (4 -> 5): lift off, top first; the free tin slides out.
        if (t5 > 0) {
          const l = isBonus ? clamp(t5 / .4) : clamp((t5 - (n - 1 - i) * .05) / .45);
          if (l >= 1) show = false;
          if (isBonus) x += inCubic(l) * 160; else y += inCubic(l) * 230;
        }
        // The order's own changes, in time.
        let spinY = 0;
        for (const a of anims) {
          if (a.slot !== i) continue;
          const u = clamp((now - a.t0) / a.dur);
          if (now < a.t0 && a.kind === 'in') show = false;
          if (a.kind === 'in') { if (isBonus) x += (1 - outCubic(u)) * 140; else y += (1 - outBack(u)) * 150; }
          if (a.kind === 'out') { if (isBonus) x += inCubic(u) * 140; else y += inCubic(u) * 170; if (u >= 1) show = false; }
          if (a.kind === 'flip') spinY = inOutCubic(u) * Math.PI * 2;
        }
        P.holder.visible = show;
        P.holder.position.set(x, y, z);
        P.holder.rotation.set(0, yaw + spinY, 0);
      }
      // How close each tin is to its neighbours, for the crease between them.
      for (let i = 0; i < 6; i++) {
        const P = pool[i], up = i < 4 ? pool[i + 1] : null, dn = i && i < 5 ? pool[i - 1] : null, y = P.holder.position.y;
        P.tin.spot.uNear.value.set(up && up.holder.visible ? Math.max(0, up.holder.position.y - y - TIN.h) : 1e3, dn && dn.holder.visible ? Math.max(0, y - dn.holder.position.y - TIN.h) : Math.max(0, y));
      }
    } else for (const P of pool) P.holder.visible = false;

    // The pair (c 4..5).
    const enter = outCubic(clamp((t5 - .3) / .7));
    const pairOn = t5 > .3;
    const half = chapters()[5].fit / side() * fr.w / 4;
    pair.forEach((P, j) => {
      P.orbit.visible = pairOn;
      if (!pairOn) return;
      const side = j ? 1 : -1;
      let hy = 0;
      if (P.hop) {
        const u = clamp((now - P.hop) / 620);
        hy = Math.sin(u * Math.PI) * 9;
        if (u >= 1) P.hop = null;
      }
      P.orbit.quaternion.setFromAxisAngle(AX_Y, drag.yaw + nod + rad(5 * swayAmp * Math.sin((st / 9000 + j * .37) * Math.PI * 2)));
      P.orbit.position.set(mix(side * (half * 2 + 60), side * half, enter), hy + bob * (j ? -1 : 1), 0);
    });

    frameCam(framing(c));
    scene.updateMatrixWorld(true);

    // The light: each subject stands in the studio the same way, so every
    // tin has the hero's light on it; the stage color comes back off the
    // paper behind and under it.
    relight(c, pose);
    const night = clamp(1 - Math.abs(c - 3) * 1.6), room = studio.uRoom.value;
    const lead = order.slots.length ? leadOf() : heroFlavor;
    if (heroOn) {
      paper.copy(ink[heroFlavor]).lerp(dark, night); studio.uPaper.value.copy(paper);
      hero.tin.light(hero.orbit.position, mix(mix(1, 1.22, pose.open), .72, pose.k), lens.eye, paper, room);
    }
    if (boxOrbit.visible) {
      paper.copy(ink[lead]).lerp(dark, night); studio.uPaper.value.copy(paper);
      V.set(0, boxAt.mid, 0).applyMatrix4(boxTilt.matrixWorld);
      for (let i = 0; i < 6; i++) {
        if (!pool[i].holder.visible) continue;
        if (i === 5) W.set(FREE.x, 12, FREE.z).applyMatrix4(boxTilt.matrixWorld);
        pool[i].tin.light(i === 5 ? W : V, i === 5 ? 1.1 : 1.7, lens.eye, paper, room);
      }
    }
    if (pairOn) for (const P of pair) {
      if (!heroOn && !boxOrbit.visible) studio.uPaper.value.copy(ink.mint).lerp(ink.cherry, .5);
      V.copy(P.orbit.position); W.set(V.x, V.y, 470);     // each as if the lens were straight in front of it
      P.tin.light(V, 1, W, ink[P.flavor], room);
    }

    // Shadows. What floats (the tin, the two flavors) throws one on a floor
    // well under it (the bob lifts the tin, not the floor); the stack and
    // the free tin stand on their own.
    if (heroOn) {
      reach(hero.tin.body.base.g, box1); if (hero.tin.body.lid.g.visible) { reach(hero.tin.body.lid.g, box2); box1.x0 = Math.min(box1.x0, box2.x0); box1.x1 = Math.max(box1.x1, box2.x1); }
      shadow(shade.hero, (box1.x0 + box1.x1) / 2, box1.y0 - hero.orbit.position.y - FLOAT, (box1.x1 - box1.x0) * 1.25, .17, FLOOR * (1 - night) * (1 - clamp((c - 1.1) / .5)));
    } else shadow(shade.hero, 0, 0, 1, 1, 0);
    const P0 = pool[0], PB = pool[5];
    if (boxOrbit.visible && P0.holder.visible) {
      V.set(P0.holder.position.x, -.4, P0.holder.position.z).applyMatrix4(boxTilt.matrixWorld);
      const k = 1 - clamp(P0.holder.position.y / 70), flat = Math.sin(rad(boxAt.tilt)) * 1.12; shadow(shade.box, V.x, V.y, 116, flat, .34 * k, .5 * k);
    } else shadow(shade.box, 0, 0, 1, 1, 0);
    if (boxOrbit.visible && PB.holder.visible) {
      V.copy(PB.holder.position).setY(-.4).applyMatrix4(boxTilt.matrixWorld);
      shadow(shade.bonus, V.x, V.y, 110, Math.sin(rad(boxAt.tilt)) * 1.12, .3, .46);
    } else shadow(shade.bonus, 0, 0, 1, 1, 0);
    pair.forEach((P, j) => {
      const sh = j ? shade.b : shade.a;
      if (!pairOn) { shadow(sh, 0, 0, 1, 1, 0); return; }
      reach(P.tin.group, box1);
      shadow(sh, (box1.x0 + box1.x1) / 2, box1.y0 - P.orbit.position.y - FLOAT, (box1.x1 - box1.x0) * 1.25, .17, FLOOR * enter);
    });
  }
  // A photographer moves the lamps from shot to shot, and so does this.
  // For the open tin the key comes round to the front a little, and the
  // small lamp that puts the sheen on the bolt follows the lid, so the
  // print shines there as it does on the closed tin. The box shows its sides
  // more than its top: the key comes well round to the front and the fill
  // goes up, so white tins look white. Its top labels lie like a mirror
  // under the big lamp over the set, so that one is turned down and hangs LEAN degrees past
  // the spot they would show to the lens: near enough for a sheen on the
  // bolt, too far to wash it out, however much the floor is tipped.
  // All of it goes by the playhead alone: turn a tin and the light stays.
  const KEY = lamp('key'), KEY_OPEN = new T.Vector3(-.74, .42, .53).setLength(KEY.length());
  const SHEEN = lamp('sheen'), TOP = lamp('top'), TOP_BOX = new T.Vector3(), LEAN = 18;
  const KEY_BOX = new T.Vector3(-.60, .34, .72).setLength(KEY.length()), dim = name => { const c = studio.uLc.value[LAMP(name)], c0 = c.clone(); return k => c.copy(c0).multiplyScalar(k); }, fill = dim('front'), over = dim('top');
  const M = new T.Matrix4(), M2 = new T.Matrix4(), glint = new T.Vector3(), nrm = new T.Vector3();
  let glintAt = null, lit = '';
  function relight(c, pose) {
    const key = c + ':' + boxAt.tilt; if (key === lit) return; lit = key;
    const w = pose.open * (1 - pose.k), box = smooth((c - 3) / .4) * (1 - smooth((c - 4.25) / .6));
    const up = rad(2 * boxAt.tilt + LEAN); TOP_BOX.set(.10, Math.sin(up), -Math.cos(up)).setLength(TOP.length());
    place(studio, 'key', V.copy(KEY).lerp(KEY_OPEN, w).lerp(KEY_BOX, box).setLength(KEY.length()));
    place(studio, 'top', V.copy(TOP).lerp(TOP_BOX, box).setLength(TOP.length()));
    fill(1 + 1.1 * box); over(1 - .5 * box);
    if (pose.k >= 1) { place(studio, 'sheen', SHEEN); return; }
    const lid = hero.tin.body.lid.g, size = mix(mix(1, 1.22, pose.open), .72, pose.k);
    hero.pose.updateMatrix(); hero.set.updateMatrix(); lid.updateMatrix();
    M.multiplyMatrices(hero.pose.matrix, hero.set.matrix).multiply(lid.matrix);
    if (!glintAt) {
      // Where on the closed tin's label the lamp shows itself to the lens.
      M2.makeRotationFromEuler(new T.Euler(rad(HERO.pitch), rad(HERO.yaw), rad(HERO.roll), 'ZXY')).multiply(new T.Matrix4().makeTranslation(0, -TIN.mid, 0));
      nrm.set(0, 1, 0).transformDirection(M2); V.set(0, 24.5, 0).applyMatrix4(M2); W.set(0, 0, LENS[0]);
      const m = SHEEN.clone().addScaledVector(nrm, -2 * (SHEEN.dot(nrm) - V.dot(nrm))).sub(W), t = (V.dot(nrm) - W.dot(nrm)) / m.dot(nrm);
      glintAt = {at: W.clone().addScaledVector(m, t).applyMatrix4(M2.clone().invert()), far: SHEEN.distanceTo(W.addScaledVector(m, t))};
    }
    glint.copy(glintAt.at).applyMatrix4(M); nrm.set(0, 1, 0).transformDirection(M);
    V.copy(lens.eye).sub(glint).normalize(); W.copy(nrm).multiplyScalar(2 * nrm.dot(V)).sub(V);      // the lens, mirrored in the label
    V.copy(glint).addScaledVector(W, glintAt.far * size).divideScalar(size);
    place(studio, 'sheen', V.lerp(SHEEN, pose.k));
  }

  const FLOAT = 8, FLOOR = .30;       // the floating tin's shadow: mm under it, and how dark

  // How far a tin (its cylinder) reaches on screen, in world mm.
  const box1 = {}, box2 = {};
  function reach(g, out) {
    const e = g.matrixWorld.elements, h = TIN.h / 2, sx = Math.sqrt(Math.max(0, 1 - e[4] * e[4])) * TIN.r + Math.abs(e[4]) * h, sy = Math.sqrt(Math.max(0, 1 - e[5] * e[5])) * TIN.r + Math.abs(e[5]) * h;
    const x = e[4] * h + e[12], y = e[5] * h + e[13];
    out.x0 = x - sx; out.x1 = x + sx; out.y0 = y - sy; return out;
  }
  function leadOf() {
    let m = 0, ch = 0;
    for (const s of order.slots) s.flavor === 'cherry' ? ch++ : m++;
    return ch > m ? 'cherry' : 'mint';
  }

  /* ---- Overlays that follow the product --------------------------------- */
  // Slide 3's leaders end on four points of the lifted pouch (its own
  // space): they move with it when it turns. The free tin's chip sits over
  // its lid.
  const ANCHORS = [[-9.5, 2.0, -2.6], [9.5, 2.0, -2.6], [-9.5, 2.0, 2.6], [9.5, 2.0, 2.6]];
  const proj = new T.Vector3();
  function toScreen(v) {
    proj.copy(v).project(camera);
    return [(proj.x + 1) / 2 * vw.w, (1 - proj.y) / 2 * vw.h];
  }
  let labelBoxes = null;
  function measureLabels() {
    if (!opts.labels) return;
    labelBoxes = opts.labels.map(el => { const r = rel(el); return {l: r.x, r: r.x + r.w, t: r.y, b: r.y + r.h}; });
  }
  function overlays() {
    const c = p * 5;
    if (opts.leads && labelBoxes) {
      const g = hero.tin.body.pouch.g;
      if (Math.abs(c - 2) < .7 && g.visible) {
        let d = '', dots = '';
        ANCHORS.forEach((a, i) => {
          const [x, y] = toScreen(proj.set(a[0], a[1], a[2]).applyMatrix4(g.matrixWorld));
          const L = labelBoxes[i], left = i % 2 === 0, top = i < 2;
          const yy = top ? L.b + 6 : L.t - 6;
          const x0 = left ? L.l : L.r, x1 = left ? Math.max(L.r, L.l + 40) + 10 : Math.min(L.l, L.r - 40) - 10;
          d += 'M' + x0.toFixed(1) + ' ' + yy.toFixed(1) + 'H' + x1.toFixed(1) + 'L' + x.toFixed(1) + ' ' + y.toFixed(1);
          dots += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3"/>';
        });
        opts.leads.setAttribute('viewBox', '0 0 ' + vw.w + ' ' + vw.h);
        opts.leads.innerHTML = '<path d="' + d + '"/>' + dots;
      } else if (opts.leads.firstChild) opts.leads.innerHTML = '';
    }
    if (opts.chip) {
      const P = pool[5];
      if (P.holder.visible && boxOrbit.visible) {
        V.copy(P.holder.position); const [x, y] = toScreen(proj.set(V.x + 5, V.y + TIN.h + 1, V.z - TIN.r).applyMatrix4(boxTilt.matrixWorld));
        opts.chip.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
        opts.chip.classList.add('is-on');
      } else opts.chip.classList.remove('is-on');
    }
  }

  /* ---- Loop ------------------------------------------------------------- */
  // What a moving frame can afford: more exposures while the screen keeps
  // its pace; when it slips, fewer, and then fewer pixels. The screen's own
  // pace is its best run of eight frames, never one frame: after a late one
  // the next come early, and a single short gap taken for the pace makes
  // every ordinary frame look late (Safari does this; the tin was then drawn
  // at a third of the screen's pixels whenever it moved). Forty-five frames
  // a second are always enough, twenty-four never are.
  const pace = {n: coarse ? 1 : 3, max: coarse ? 3 : 8, last: 0, run: [], best: 34, slow: 0, fast: 0};
  film.k = quick;
  function keepPace(now) {
    const dt = now - pace.last, run = pace.run; pace.last = now;
    if (dt > 120 || dt <= 0) { run.length = 0; return; }
    if (run.push(dt) > 8) run.shift();
    if (run.length === 8) pace.best = Math.max(6, Math.min(pace.best, run.reduce((a, b) => a + b) / 8));
    if (dt > clamp(pace.best * 1.55, 22, 42)) {
      pace.fast = 0; if (++pace.slow <= 2) return;
      if (pace.n > 1) pace.n--; else if (film.k > quick * .6) film.k *= .84;
      pace.slow = 0;
    } else {
      pace.slow = Math.max(0, pace.slow - .25); if (++pace.fast <= 40) return;
      if (film.k < quick) film.k = Math.min(quick, film.k / .84); else if (pace.n < pace.max) pace.n++;
      pace.fast = 0;
    }
  }
  function kick() { if (ready && !raf && !destroyed) raf = requestAnimationFrame(loop); }
  function swaying() { return !reduced && !poster && !coarse && visible && !resting && !document.hidden; }
  // The page has covered the stage (or uncovered it): no sway meanwhile.
  let resting = false;
  function rest(on) { if (resting === !!on) return; resting = !!on; if (!resting) kick(); }
  let drawn = 0;
  function loop(now) {
    raf = 0;
    const active = step(now), sway = swaying();
    keepPace(now);
    // The sway alone is slow enough for half the screen's frames.
    if (dirty || active || (sway && now - drawn > 24)) {
      drawn = now; dirty = false;
      compose(now); film.start(true); expose(active ? pace.n : Math.min(pace.max, pace.n * 2)); overlays();
    } else if (!sway) {
      if (film.quick && film.deep) film.start(false);
      if (film.n < DONE) expose(Math.max(1, pace.n));
    }
    if (active || sway || dirty || film.quick && film.deep || film.n < DONE) kick();
  }
  // Time-based moves. Returns whether any is still running.
  function step(now) {
    let busy = false;
    // Sway eases in after a drag or a spin, and out while one runs.
    const want = drag.held || spin.on || !swaying() ? 0 : 1;
    swayAmp += (want - swayAmp) * .04;
    if (Math.abs(want - swayAmp) < .002) swayAmp = want;
    // Inertia, then a slow return to the chapter's angle.
    if (!drag.held && (drag.vx || drag.vy)) {
      const dt = Math.min(48, now - (drag.last || now)); drag.last = now;
      turn(drag.vx * dt, drag.vy * dt);
      const f = Math.exp(-dt / (table() ? 380 : 300)); drag.vx *= f; drag.vy *= f;      // a turntable runs on longer than a hand
      if (Math.abs(drag.vx) < .002 && Math.abs(drag.vy) < .002) { drag.vx = drag.vy = 0; drag.returnAt = now + RETURN; }
      busy = true;
    }
    if (!drag.held && !drag.vx && !drag.vy && drag.returnAt && !drag.from) {
      if (now >= drag.returnAt) goHome(now);
      else if (!drag.wake) drag.wake = setTimeout(() => { drag.wake = 0; kick(); }, drag.returnAt - now + 4);
    }
    if (drag.from) {
      const u = clamp((now - drag.t0) / (drag.fast ? 600 : 1300)), e = inOutCubic(u);
      drag.q.slerpQuaternions(drag.from, Qid, e); drag.yaw = drag.yaw0 * (1 - e);
      if (u >= 1) { drag.from = null; drag.returnAt = 0; drag.fast = false; drag.q.identity(); drag.yaw = 0; }
      busy = true;
    }
    if (spin.on) {
      const s = (now - spin.t0) / 900;
      if (s >= .5 && !spin.swapped) { spin.swapped = true; dressHero(spin.to); }
      if (s >= 1) { spin.on = false; dirty = true; } else busy = true;
    }
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i], u = (now - a.t0) / a.dur;
      if (a.kind === 'flip' && u >= .5 && !a.swapped) { a.swapped = true; dressSlot(a.slot, a.to); }
      if (u >= 1) {
        if (a.kind === 'flip' && !a.swapped) dressSlot(a.slot, a.to);
        anims.splice(i, 1); dirty = true;
        if (a.kind === 'out') trimSlots();
      } else busy = true;
    }
    for (const P of pair) if (P.hop) busy = true;
    if (hello.t0) { if (now - hello.t0 < 1900) busy = true; else { hello.t0 = 0; dirty = true; } }
    if (boxTo && !boxOrbit.visible) boxMove(now);
    if (boxTo) busy = true;
    return busy;
  }
  const Qid = new T.Quaternion();
  const turnedAway = () => !drag.q.equals(Qid) || drag.yaw !== 0;
  // Back to the front, the short way round.
  function goHome(now, fast) {
    drag.vx = drag.vy = 0; drag.fast = !!fast; drag.from = drag.q.clone(); drag.t0 = now;
    drag.yaw = drag.yaw0 = Math.atan2(Math.sin(drag.yaw), Math.cos(drag.yaw));
  }

  /* ---- Input --------------------------------------------------------------
     A mouse or a finger turns what is on show, and it follows the hand: the
     side under the finger moves about half as fast again as the finger
     does. On a touch screen a drag that starts sideways is a turn and one
     that starts up or down is the page scrolling (touch-action: pan-y). A
     click with the mouse goes on a frame (onTap); a tap does nothing, so a
     touch meant for the page never moves it. */
  const qd = new T.Quaternion(), ed = new T.Euler();
  function turn(dx, dy) {
    if (table()) drag.yaw += rad(dx);
    else { ed.set(rad(dy), rad(dx), 0, 'YXZ'); qd.setFromEuler(ed); drag.q.premultiply(qd).normalize(); }
    dirty = true;
  }
  // Degrees a pixel, from how large the tin stands on the screen.
  function gain() {
    const r = (p * 5 > 1.5 && p * 5 < 3.2 ? 18 : TIN.r) * vw.w / (lens.r - lens.l);
    return clamp(1.5 * 57.3 / r, .26, .9);
  }
  const ptrs = new Map();
  let down = null, turned = false;
  const ac = new AbortController(), on = (el, t, f, o) => el.addEventListener(t, f, Object.assign({signal: ac.signal}, o));
  if (!poster) {
    on(canvas, 'pointerdown', e => {
      if (e.button) return;
      ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
      if (ptrs.size > 1) { down = null; return; }
      down = {x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, moved: false, touch: e.pointerType !== 'mouse', samples: []};
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      drag.vx = drag.vy = 0; drag.from = null; drag.returnAt = 0; hello.t0 = 0; down.gain = gain();
      if (turnedAway()) drag.returnAt = performance.now() + RETURN;      // held and let go without a turn: still goes home
    });
    on(canvas, 'pointermove', e => {
      const prev = ptrs.get(e.pointerId);
      if (!prev || !down || e.pointerId !== down.id) return;
      ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
      const dx = (e.clientX - prev.x) * down.gain, dy = (e.clientY - prev.y) * down.gain;
      if (!down.moved) {
        const tx = e.clientX - down.x, ty = e.clientY - down.y;
        if (Math.hypot(tx, ty) < 6) return;
        // On a touch screen a mostly vertical start is the page scrolling
        // (touch-action: pan-y): let it go, it is neither a turn nor a tap.
        if (down.touch && Math.abs(ty) > Math.abs(tx)) {
          try { canvas.releasePointerCapture(down.id); } catch (err) {}
          down = null; return;
        }
      }
      if (!down.moved) { down.moved = true; drag.held = true; stage.classList.add('is-turning'); if (!turned) { turned = true; opts.onTurn && opts.onTurn(); } }
      turn(dx, dy);
      const now = performance.now();
      down.samples.push({t: now, dx, dy});
      while (down.samples.length && now - down.samples[0].t > 90) down.samples.shift();
      kick();
    });
    const up = e => {
      ptrs.delete(e.pointerId);
      if (!down || e.pointerId !== down.id) return;
      const d = down; down = null;
      stage.classList.remove('is-turning');
      if (d.moved) {
        drag.held = false;
        if (!reduced && e.type === 'pointerup' && d.samples.length > 1) {
          const span = Math.max(16, d.samples[d.samples.length - 1].t - d.samples[0].t);
          drag.vx = d.samples.reduce((s, x) => s + x.dx, 0) / span;
          drag.vy = d.samples.reduce((s, x) => s + x.dy, 0) / span;
          // The hardest flick is about half a turn more.
          const v = Math.hypot(drag.vx, drag.vy), most = table() ? .5 : .7; if (v > most) { drag.vx *= most / v; drag.vy *= most / v; }
          drag.last = performance.now();
        } else drag.returnAt = performance.now() + RETURN;
        kick();
      } else if (!d.touch && e.type === 'pointerup' && performance.now() - d.t < 400) {
        opts.onTap && opts.onTap();
      } else if (turnedAway()) { drag.returnAt = performance.now() + RETURN; kick(); }
    };
    on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
    on(canvas, 'lostpointercapture', e => { if (down && e.pointerId === down.id) up(e); });
    on(canvas, 'webglcontextlost', e => { e.preventDefault(); if (opts.onLost) opts.onLost(); });
  }

  /* ---- Size and visibility ---------------------------------------------- */
  function resize() {
    // Whole CSS pixels, set on the canvas too: one of its pixels is one of
    // the screen's, and nothing is resampled.
    vw.w = Math.max(1, slot.clientWidth); vw.h = Math.max(1, slot.clientHeight);
    renderer.setSize(vw.w, vw.h, true); film.size(canvas.width, canvas.height, quick);
    readFrame(); measureLabels(); boxSet(false);
    dirty = true; kick();
  }
  const ro = new ResizeObserver(resize); ro.observe(slot);
  const io = new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; if (visible) kick(); });
  io.observe(stage);
  on(document, 'visibilitychange', () => { if (!document.hidden) { swayT0 = performance.now(); swayAmp = 0; dirty = true; kick(); } });

  /* ---- The order and the flavor ----------------------------------------- */
  function dressHero(f) { heroFlavor = f; hero.tin.wear(f); dirty = true; }
  function dressSlot(i, f) { pool[i].tin.wear(f); front(f); back(f); dirty = true; }
  function trimSlots() {
    while (order.slots.length && order.slots[order.slots.length - 1].gone) order.slots.pop();
    if (order.bonusGone) { order.bonus = null; order.bonusGone = false; }
  }
  function atBox() { return Math.abs(p * 5 - 4) < .08; }

  function setOrder(d) {
    if (!d) return;
    const want = [];
    for (let i = 0; i < (d.mint || 0); i++) want.push('mint');
    for (let i = 0; i < (d.cherry || 0); i++) want.push('cherry');
    const bonus = d.bonus === 'mint' || d.bonus === 'cherry' ? d.bonus : null;
    const live = atBox() && !reduced && !poster && order.slots.length;
    const now = performance.now();
    anims.length = 0;
    const old = order.slots.filter(s => !s.gone).map(s => s.flavor);
    let k = 0;
    const next = [];
    for (let i = 0; i < Math.max(old.length, want.length); i++) {
      if (i < want.length) {
        next.push({flavor: want[i]});
        if (!live) { dressSlot(i, want[i]); continue; }
        if (i >= old.length) { dressSlot(i, want[i]); anims.push({slot: i, kind: 'in', t0: now + 90 * k++, dur: 520}); }
        else if (old[i] !== want[i]) anims.push({slot: i, kind: 'flip', t0: now, dur: 760, to: want[i]});
        else dressSlot(i, want[i]);
      } else if (live) {
        next.push({flavor: old[i], gone: true});
        anims.push({slot: i, kind: 'out', t0: now + 60 * (old.length - 1 - i), dur: 380});
      }
    }
    order.slots = next;
    // The free tin for box 2.
    const had = order.bonus;
    if (bonus) {
      if (!live || !had) dressSlot(5, bonus);
      if (live && !had) anims.push({slot: 5, kind: 'in', t0: now + 90 * k, dur: 520});
      else if (live && had !== bonus) anims.push({slot: 5, kind: 'flip', t0: now, dur: 760, to: bonus});
      order.bonus = bonus; order.bonusGone = false;
    } else if (had) {
      if (live) { anims.push({slot: 5, kind: 'out', t0: now, dur: 380}); order.bonusGone = true; }
      else order.bonus = null;
    }
    boxSet(live);
    dirty = true; kick();
  }

  function setFlavor(f) {
    f = f === 'cherry' ? 'cherry' : 'mint';
    if (f === (spin.on ? spin.to : heroFlavor)) return;
    front(f).then(() => {
      if (destroyed) return;
      back(f);
      // A turn of the tin hides the swap: halfway round, at full speed.
      if (reduced || p * 5 > 3.4 || !visible) { spin.on = false; dressHero(f); kick(); return; }
      spin.on = true; spin.t0 = performance.now(); spin.to = f; spin.swapped = false;
      hello.t0 = 0; if (turnedAway()) goHome(performance.now(), true);
      kick();
    });
  }

  function setP(v) {
    v = clamp(v);
    if (v === p) return;
    const ch = Math.round(v * 5);
    // A new chapter starts at its own angle.
    if (ch !== Math.round(p * 5) && !drag.held && turnedAway() && !drag.from) goHome(performance.now(), true);
    p = v; dirty = true; kick();
  }

  function hop(f) {
    const P = pair.find(x => x.flavor === f);
    if (P && !reduced) { P.hop = performance.now(); kick(); }
  }

  // A small turn to and fro: it is live, take hold of it.
  function wave() { if (!reduced && !drag.held && !turnedAway()) { hello.t0 = performance.now(); kick(); } }

  /* ---- First frame ------------------------------------------------------ */
  // The hero waits for its flavor's two front maps and the surface maps
  // before the first frame.
  await Promise.all([front(heroFlavor), grounds]);
  if (destroyed) return null;
  dressHero(heroFlavor);
  for (const P of pair) P.tin.wear(P.flavor);
  if (opts.order) setOrder(opts.order);
  resize();
  compose(performance.now()); aim(STILL);
  try { await renderer.compileAsync(scene, camera); } catch (err) {}
  if (destroyed) return null;
  compose(performance.now()); film.start(true); expose(poster ? 1 : 4); overlays();
  dirty = false; ready = true; swayT0 = performance.now();
  // Then, without hurry: the open tin and its pouches made ready, this
  // flavor's back label, the other flavor, and the frames that show both.
  const idle = window.requestIdleCallback || (f => setTimeout(f, 200));
  function warm(list) {
    if (list.length && !poster) idle(() => {
      if (destroyed) return;
      const at = p; p = list.shift() / 5; compose(performance.now()); aim(STILL); film.warm(scene, camera);
      p = at; compose(performance.now()); aim(STILL); kick(); warm(list);      // and back, before anything is shown
    });
  }
  warm([1, 2]);
  idle(() => {
    if (destroyed) return;
    back(heroFlavor);
    const other = heroFlavor === 'mint' ? 'cherry' : 'mint';
    front(other).then(() => { back(other); warm([4, 5]); }, () => {});
  });
  kick();

  function destroy() {
    destroyed = true;
    cancelAnimationFrame(raf); clearTimeout(drag.wake);
    ac.abort(); ro.disconnect(); io.disconnect();
    scene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    for (const t of textures.concat(blank, studio.uLtc.value, studio.uEnv.value)) { if (t.image && t.image.close) t.image.close(); t.dispose(); }
    film.dispose(); renderer.dispose();
    canvas.remove();
  }

  return {
    setP, setOrder, setFlavor, hop, wave, rest, destroy, resize,
    canvas, renderer,
    get p() { return p; },
    // For the poster script: a finished frame, now.
    snapshot() { compose(performance.now()); film.start(false); expose(96); return canvas; },
    // For the bench: the light, the lens and the pace.
    bench: {studio, lens, pace, film, drag, boxAt, frame: fr, redraw() { dirty = true; kick(); }}
  };
}
