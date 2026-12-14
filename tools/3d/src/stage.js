// THE 3D STAGE. One WebGL scene in the product page's gallery stage
// (shop.html .gal__stage; main.js 13f drives it). The canvas is transparent:
// the page paints the stage color, the scene only adds the product, its
// light and its shadow.
//
// The gallery's ruler runs 00:00 to 25:00 and every five minutes is a
// chapter; p (0 to 1) is where the playhead is, chapter i at p = i / 5.
//
//   c 0..2  the tin, the kit's own take (rig.js poseTin): closed, the lid
//           lifted over 18 pouches (05:00), one pouch close up (10:00)
//   c 2..3  the pouch moves top right and small: Under your lip (15:00)
//   c 3..4  the pouch leaves; the visitor's box drops in tin by tin (20:00)
//   c 4..5  the stack lifts away; one tin of each flavor slides in (25:00)
//
// Everything that follows p is a pure function of it, so scrubbing back
// and forth always lands on the same frame. On top of that, time-based
// moves: the drag (with inertia and a slow return), the idle sway, the
// flavor spin, the stack's own changes when the order changes, and a hop.
//
// Frames are drawn only when something moves. The idle sway is the only
// standing motion, and it stops off screen, in a hidden tab, with reduced
// motion and on a touch screen (where nothing redraws while the page
// scrolls). The light is a studio's: an environment of softboxes (studio
// below), physical materials with the tin's own finishes (rig.js FINISH),
// a key that casts a soft shadow, and the stage color bouncing back.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {bindTin, poseTin, closedCopy, dress, makePhysical, PRINTED, clamp, ease, mix, rad} from './rig.js';

const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const outCubic = t => 1 - Math.pow(1 - clamp(t), 3);
const inCubic = t => Math.pow(clamp(t), 3);
const inOutCubic = t => { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const outBack = t => { t = clamp(t); const c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

// The stage colors (styles.css tokens), for the light the tin picks up.
const INK = {mint: '#173A66', cherry: '#6E1B2E', asphalt: '#0C0E10', both: '#9AA3B5'};
const TIN_H = 25.15;                              // a closed tin, with a hair of air
const JITTER = [[0, 0, 0], [.5, 17, -.4], [-.6, -11, .5], [.4, 26, .3], [-.3, -7, -.5]];   // x mm, yaw deg, z mm: a hand-made stack

// The studio the tin is shot in, as its environment map: a dark room with
// softboxes in it. These are reflections, not lights: the curved band
// draws each one as a long graded highlight and the lid's edge as a thin
// bright line, which is most of what makes the tin read as a real object
// rather than a flat-lit one. The camera looks down -Z, so +Z is in front.
function studio() {
  const s = new T.Scene(), plane = new T.PlaneGeometry(1, 1);
  const glow = v => new T.MeshBasicMaterial({color: new T.Color(1, 1, 1).multiplyScalar(v), side: T.DoubleSide});
  const room = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({color: new T.Color(.11, .113, .118), side: T.BackSide}));
  room.scale.set(26, 18, 26); room.position.y = 4; s.add(room);
  const box = (w, h, v, x, y, z) => { const m = new T.Mesh(plane, glow(v)); m.scale.set(w, h, 1); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  box(14, 9, 3, -2, 8, 5.5);   // the key: a big softbox overhead, front left
  box(1.8, 10, 2.6, -9, 2.5, -4);    // a strip, behind on the left
  box(1.8, 10, 2.1, 9, 2.5, -3);     // a strip, behind on the right
  box(9, 3.2, .75, 2.5, -.5, 9);     // a low card in front: the fill
  const floor = new T.Mesh(plane, glow(.34)); floor.scale.set(26, 26, 1); floor.rotation.x = -Math.PI / 2; floor.position.y = -5; s.add(floor);
  return s;
}

export async function mount(stage, opts = {}) {
  const base = opts.base || 'assets/3d/';
  const reduced = !!opts.reduced, poster = !!opts.poster;
  const vw = {w: 1, h: 1};
  let destroyed = false;

  /* ---- Renderer, camera, light ------------------------------------------ */
  const canvas = document.createElement('canvas');
  canvas.className = 'gal__canvas';
  canvas.setAttribute('aria-hidden', 'true');
  (opts.slot || stage).appendChild(canvas);
  const renderer = new T.WebGLRenderer({canvas, antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: poster});
  // A phone (a coarse pointer) draws at 1.5x at most, 1.25x on a low-end
  // one, and never sways on its own: nothing redraws while the page scrolls.
  const coarse = matchMedia('(pointer: coarse)').matches;
  const lowEnd = (navigator.hardwareConcurrency || 8) <= 4 && coarse;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.dpr || (lowEnd ? 1.25 : coarse ? 1.5 : 2)));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-50, 50, 50, -50, 1, 900);
  camera.position.set(0, 0, 400);
  const pm = new T.PMREMGenerator(renderer), room = studio();
  const env = pm.fromScene(room, .035);
  scene.environment = env.texture; scene.environmentIntensity = .74;
  room.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  pm.dispose();

  // The key casts the shadow; a soft one, as from a big softbox.
  const KEY = new T.Vector3(-76, 132, 90).normalize();
  const key = new T.DirectionalLight(0xfffaf6, 1.6);
  key.castShadow = true;
  const sm = coarse ? 1024 : 2048;
  key.shadow.mapSize.set(sm, sm);
  key.shadow.bias = -.00018; key.shadow.normalBias = .09; key.shadow.radius = sm / 1024 * 4.5;
  scene.add(key, key.target);
  const fillL = new T.DirectionalLight(0xf1f6ff, .55); fillL.position.set(95, 10, 65);
  // Two from behind: the back light over the top, and a white kicker low on
  // the right that draws the lid's far edge against the background.
  const back = new T.DirectionalLight(0xffffff, 1.6); back.position.set(-15, 60, -90);
  const kicker = new T.DirectionalLight(0xffffff, .9); kicker.position.set(110, 25, -70);
  // The color the tin sits in: a bounce from below and a faint rim behind,
  // both in the stage color, so the white tin belongs to its background.
  const hemi = new T.HemisphereLight(0xfdfeff, 0xf7f6fa, .46);
  const rim = new T.DirectionalLight(0xffffff, 0); rim.position.set(40, -30, -120);
  scene.add(fillL, back, kicker, hemi, rim);
  const HEMI_GROUND = new T.Color(0xf7f6fa), tint = new T.Color(), tintTo = new T.Color();

  /* ---- The model ------------------------------------------------------ */
  await MeshoptDecoder.ready;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(base + 'tin.glb');
  if (destroyed) return null;
  const tin = bindTin(gltf, 'tin');
  makePhysical(tin.group);
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  tin.group.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    for (const k of ['map', 'normalMap', 'metalnessMap']) if (o.material[k]) o.material[k].anisotropy = maxAniso;
  });

  // One printed set per flavor: the GLB's three printed materials, cloned,
  // each given its map from assets/3d/{flavor}-{part}.webp. The back label
  // follows after the first frame (it is under the tin).
  const blank = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  blank.colorSpace = T.SRGBColorSpace; blank.needsUpdate = true;
  const baseMats = {};
  tin.group.traverse(o => { if (o.isMesh && PRINTED[o.material.name]) baseMats[o.material.name] = o.material; });
  const sets = {};
  function loadMap(url) {
    return gltf.parser.textureLoader.loadAsync(url).then(img => {
      const tex = img.isTexture ? img : new T.Texture(img);
      tex.flipY = false; tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = maxAniso;
      tex.needsUpdate = true;
      return tex;
    });
  }
  function flavorSet(f) {
    if (sets[f]) return sets[f];
    const mats = {};
    for (const [name, m] of Object.entries(baseMats)) { mats[name] = m.clone(); mats[name].map = blank; }
    const part = name => loadMap(base + f + '-' + PRINTED[name] + '.webp').then(tex => { mats[name].map = tex; dirty = true; kick(); });
    const front = Promise.all([part('Lid_spot_UV'), part('Printed_band')]);
    let backLoad = null;
    sets[f] = {mats, front, back: () => backLoad || (backLoad = part('Base_print'))};
    return sets[f];
  }

  /* ---- Subjects -------------------------------------------------------- */
  // The hero: the kit's structure, orbit > pose > assembly > tin.
  const heroOrbit = new T.Group(), heroPose = new T.Group(), heroAsm = new T.Group();
  heroOrbit.add(heroPose); heroPose.add(heroAsm); heroAsm.add(tin.group);
  scene.add(heroOrbit);

  // The box: closed copies on a tilted floor. Slot i stacks i tins up; the
  // sixth copy is the free tin for box 2, beside the stack.
  const boxOrbit = new T.Group(), boxTilt = new T.Group();
  boxOrbit.add(boxTilt); scene.add(boxOrbit);
  boxTilt.rotation.set(rad(22), rad(-24), 0, 'XYZ');   // turn the stack, then tip it to the camera
  const pool = [];
  for (let i = 0; i < 6; i++) {
    const g = closedCopy(tin), holder = new T.Group();
    holder.add(g); boxTilt.add(holder);
    pool.push({holder, g, flavor: null});
  }
  tin.setParts(0, 0);

  // The two flavors, side by side, each in the hero's closed pose.
  const pair = ['mint', 'cherry'].map(f => {
    const orbit = new T.Group(), pose = new T.Group(), asm = new T.Group(), g = closedCopy(tin);
    orbit.add(pose); pose.add(asm); asm.add(g); scene.add(orbit);
    pose.rotation.set(rad(55), rad(-41), rad(37), 'ZXY');
    asm.position.set(0, -12.5, 0);
    return {flavor: f, orbit, pose, asm, g, hop: null};
  });

  // Soft contact shadows behind each subject, under its lowest point on
  // screen (the camera looks straight down -Z, so screen-down is world -Y).
  // Two layers, as a real one has: a wide soft penumbra, and a tight dark
  // core where the tin is closest to the floor. styles.css 17g draws the
  // same two for the poster.
  function falloff(stops) {
    const c = document.createElement('canvas'); c.width = 128; c.height = 64;
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 32, 0, 64, 32, 64);
    for (const [at, a] of stops) g.addColorStop(at, 'rgba(0,0,0,' + a + ')');
    x.setTransform(1, 0, 0, .5, 0, 16); x.fillStyle = g; x.fillRect(0, -32, 128, 128);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  const SOFT = [[0, .5], [.45, .2], [1, 0]], CORE = [[0, .62], [.5, .26], [1, 0]];
  const blobTex = falloff(SOFT), coreTex = falloff(CORE);
  const CORE_W = .6, CORE_H = .5, CORE_A = .7;   // the core's size and strength, of the penumbra's
  const blobGeo = new T.PlaneGeometry(1, 1);
  function layer(map, order) {
    const m = new T.Mesh(blobGeo, new T.MeshBasicMaterial({map, transparent: true, depthWrite: false, toneMapped: false, opacity: 0}));
    m.renderOrder = order; m.visible = false; scene.add(m); return m;
  }
  function blob() { const b = layer(blobTex, -2); b.core = layer(coreTex, -1); return b; }
  const shade = {hero: blob(), box: blob(), bonus: blob(), a: blob(), b: blob()};
  const tmpV = new T.Vector3();

  /* ---- State ---------------------------------------------------------- */
  let p = clamp(opts.p || 0), dirty = true, raf = 0, visible = true;
  let heroFlavor = opts.flavor === 'cherry' ? 'cherry' : 'mint';
  const order = {slots: [], bonus: null};
  const drag = {q: new T.Quaternion(), vx: 0, vy: 0, held: false, last: 0, returnAt: 0, from: null, t0: 0};
  const spin = {t0: 0, on: false, to: null, swapped: false};
  let swayT0 = performance.now(), swayAmp = 0;
  const anims = [];   // stack: {slot, kind: in|out|flip, t0, dur, to}

  // Hero framing at 00:00, from the poster box's CSS (styles.css 17h), so
  // the first 3D frame lands exactly on the poster: --g3-fit scales the
  // kit's 88 mm, --g3-x / --g3-y move the tin from the center in units of
  // the stage's shorter side.
  let hero0 = {s: 1.22, x: .04, y: -.05};
  function readFrame() {
    const el = opts.frameEl; if (!el) return;
    const cs = getComputedStyle(el), n = k => parseFloat(cs.getPropertyValue(k));
    const s = n('--g3-fit'), x = n('--g3-x'), y = n('--g3-y');
    if (s > 0) hero0 = {s, x: x || 0, y: y || 0};
  }

  // Chapter framings. Chapters 0-2 scale the kit's own fit (its take
  // already frames the tin, the open tin and the pouch); 3-5 give mm. Each
  // says where the subject sits, in units of the shorter side from the
  // center (+x right, +y down), so the overlays keep their room.
  function chapters(aspect) {
    const compact = Math.min(vw.w, vw.h) < 340;
    return [
      {s: hero0.s, x: hero0.x, y: hero0.y},
      {s: compact ? 1.36 : 1.1, x: 0, y: compact ? -.08 : -.04},
      {s: compact ? 1.62 : 1.42, x: 0, y: .01},
      {fit: 39 * (compact ? 4.2 : 3.4), x: Math.max(.18, aspect / 2 - (compact ? .23 : .27)), y: compact ? -.29 : -.26},
      box(aspect),
      {fit: compact ? 225 : 205, x: 0, y: compact ? -.15 : 0}
    ];
  }
  // Your box: the stack and the free tin to its right, centred and about
  // three quarters of the stage's shorter side, raised so the caption
  // (styles.css 17h) has the foot. The five-tin stack with its free tin is
  // about 150 x 145 mm on screen, centred 35 mm right of and 58 mm above
  // the stack's foot; the foot stays put, so a three-tin stack stands lower
  // in the same frame. A stage as wide as it is tall or wider has less
  // room under it: the stack sits higher and a little right of the words.
  function box(aspect) {
    const tall = aspect < .95;
    const fit = tall ? 198 : vw.w < 520 ? 226 : 222;
    return {fit, x: -35 / fit + (tall ? 0 : .05), y: 58 / fit - (tall ? .05 : .075)};
  }
  // The camera at c: {fit, x, y}. kitFit is the kit's fit at the hero's k.
  function framing(c, aspect, kitFit) {
    const F = chapters(aspect);
    const i = Math.min(4, Math.floor(c)), t = smooth(c - i), a = F[i], b = F[i + 1];
    let fit;
    if (i < 2) fit = kitFit * mix(a.s, b.s, t);
    else fit = mix(i === 2 ? 39 * a.s : a.fit, b.fit, t);
    return {fit, x: mix(a.x, b.x, t), y: mix(a.y, b.y, t)};
  }

  /* ---- Compose: p -> scene --------------------------------------------- */
  const Q = new T.Quaternion(), Qy = new T.Quaternion(), Qs = new T.Quaternion(), E = new T.Euler(), AX_Y = new T.Vector3(0, 1, 0);
  function swayQ(out, t, amp, phase = 0) {
    E.set(rad(1.6 * amp * Math.sin((t / 6500 + phase) * Math.PI * 2)), rad(5 * amp * Math.sin((t / 9000 + phase) * Math.PI * 2)), 0, 'YXZ');
    return out.setFromEuler(E);
  }

  function compose(now) {
    const c = p * 5, aspect = vw.w / vw.h;
    const st = (now - swayT0);
    const bob = .7 * swayAmp * Math.sin(st / 5200 * Math.PI * 2);

    // The hero (c < 3.6).
    const k = c <= 1 ? .54 * c : c <= 2 ? .54 + .46 * (c - 1) : 1;
    const kitFit = poseTin(tin, heroPose, heroAsm, k);
    const exit = clamp((c - 3) / .55);
    heroOrbit.visible = exit < 1;
    swayQ(Qs, st, swayAmp * (c < 2.5 ? 1 : .6));
    Q.copy(drag.q).premultiply(Qs);
    if (spin.on) {
      const s = clamp((now - spin.t0) / 900);
      Qy.setFromAxisAngle(AX_Y, inOutCubic(s) * Math.PI * 2);
      Q.premultiply(Qy);
    }
    heroOrbit.quaternion.copy(Q);
    heroOrbit.position.set(18 * inCubic(exit), bob + 150 * inCubic(exit), 0);

    // The box (c 3..5).
    const t4 = c - 3, t5 = c - 4;
    const n = order.slots.length;
    boxOrbit.visible = c > 3.05 && c < 4.97;
    if (boxOrbit.visible) {
      swayQ(Qs, st, swayAmp * .55, .3);
      boxOrbit.quaternion.copy(drag.q).premultiply(Qs);
      boxOrbit.position.set(0, 0, 0);
      for (let i = 0; i < pool.length; i++) {
        const P = pool[i], isBonus = i === 5;
        const s = isBonus ? order.bonus && {flavor: order.bonus} : order.slots[i];
        if (!s) { P.holder.visible = false; continue; }
        let y = isBonus ? 0 : i * TIN_H, x = isBonus ? 80 : JITTER[i % 5][0], z = isBonus ? 8 : JITTER[i % 5][2];
        let yaw = isBonus ? -28 : JITTER[i % 5][1], show = true;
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
        P.holder.rotation.set(0, rad(yaw) + spinY, 0);
      }
    } else for (const P of pool) P.holder.visible = false;

    // The pair (c 4..5).
    const enter = outCubic(clamp((t5 - .3) / .7));
    const pairOn = t5 > .3;
    const half = halfWidthAt(5, aspect);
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
      swayQ(Qs, st, swayAmp * .8, j * .37);
      P.orbit.quaternion.copy(drag.q).premultiply(Qs);
      P.orbit.position.set(mix(side * (half * 2 + 60), side * half, enter), hy + bob * (j ? -1 : 1), 0);
    });

    // Camera.
    const fr = framing(c, aspect, kitFit), fit = fr.fit;
    frameCam(fit, fr.x, fr.y);
    scene.updateMatrixWorld();

    // Light: the shadow box follows the framing; the tint follows the stage.
    const box = Math.max(70, fit * .8);
    const sc = key.shadow.camera;
    if (sc.right !== box) { Object.assign(sc, {left: -box, right: box, top: box, bottom: -box, near: 20, far: 600}); sc.updateProjectionMatrix(); }
    key.target.position.set(camera.position.x, camera.position.y, 0);
    key.position.copy(KEY).multiplyScalar(260).add(key.target.position);
    const lead = order.slots.length ? leadOf() : heroFlavor;
    const dark = clamp(1 - Math.abs(c - 3) * 1.6);
    tintTo.set(c > 4.4 ? INK.both : c > 3.5 ? INK[lead] : INK[heroFlavor]);
    tintTo.lerp(new T.Color(INK.asphalt), dark);
    tint.lerp(tintTo, spin.on || drag.held ? .12 : 1);
    hemi.groundColor.copy(HEMI_GROUND).lerp(tint, .5);
    rim.color.copy(tint); rim.intensity = .55;

    // Shadows. What floats (the tin, the two flavors) casts a soft pool on
    // a floor 5 mm under its lowest point at rest (the bob lifts the tin,
    // not the floor); the stack and the free tin sit on their own floor, so
    // theirs is a contact shadow round the bottom rim. styles.css 17g draws
    // the hero's for the poster: 0.9 of its 84 mm width, 42.7 mm under its
    // centre.
    const heroStrength = heroOrbit.visible ? (1 - dark) * (.75 - .5 * clamp(c - 1.2)) * (1 - clamp(c - 1.9)) : 0;
    if (heroStrength > .01) {
      const b = visibleBox(heroOrbit);
      shadow(shade.hero, (b.min.x + b.max.x) / 2, b.min.y - heroOrbit.position.y - 5, (b.max.x - b.min.x) * .9, .2, heroStrength);
    } else hide(shade.hero);
    const P0 = pool[0], PB = pool[5];
    if (boxOrbit.visible && P0.holder.visible) {
      tmpV.set(0, -.4, 0).applyMatrix4(P0.holder.parent.matrixWorld);
      shadow(shade.box, tmpV.x + P0.holder.position.x, tmpV.y, 112, .42, .75 * (1 - clamp(P0.holder.position.y / 70)));
    } else hide(shade.box);
    if (boxOrbit.visible && PB.holder.visible) {
      tmpV.copy(PB.holder.position).setY(-.4).applyMatrix4(PB.holder.parent.matrixWorld);
      shadow(shade.bonus, tmpV.x, tmpV.y, 108, .42, .65);
    } else hide(shade.bonus);
    pair.forEach((P, j) => {
      const sh = j ? shade.b : shade.a;
      if (!pairOn) { hide(sh); return; }
      const b = visibleBox(P.orbit);
      shadow(sh, (b.min.x + b.max.x) / 2, b.min.y - P.orbit.position.y - 5, (b.max.x - b.min.x) * .9, .2, .6 * enter);
    });
  }

  // The world box of what is visible under root (geometry boxes, not
  // vertices: a few dozen corners a frame).
  const vb = new T.Box3(), gb = new T.Box3();
  function visibleBox(root) {
    vb.makeEmpty();
    root.traverseVisible(o => {
      if (!o.isMesh) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      vb.union(gb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld));
    });
    return vb;
  }
  function hide(b) { b.visible = b.core.visible = false; }
  function shadow(b, x, y, w, ratio, strength) {
    // The poster is the tin alone: the page draws its floor shadow (17g).
    if (strength <= .01 || poster) { hide(b); return; }
    b.position.set(x, y, -301);
    b.scale.set(w, w * ratio, 1);
    b.material.opacity = strength;
    b.core.position.set(x, y, -300);
    b.core.scale.set(w * CORE_W, w * ratio * CORE_H, 1);
    b.core.material.opacity = strength * CORE_A;
    b.visible = b.core.visible = true;
  }
  function halfWidthAt(ch, aspect) {
    return chapters(aspect)[ch].fit / 2 * Math.max(1, aspect) / 2;
  }
  function frameCam(fit, x, y) {
    const ratio = vw.w / vw.h, half = fit / 2;
    camera.right = half * Math.max(1, ratio); camera.top = half * Math.max(1, 1 / ratio);
    camera.left = -camera.right; camera.bottom = -camera.top;
    camera.position.x = -x * fit; camera.position.y = y * fit;
    camera.updateProjectionMatrix();
  }
  function leadOf() {
    let m = 0, ch = 0;
    for (const s of order.slots) s.flavor === 'cherry' ? ch++ : m++;
    return ch > m ? 'cherry' : 'mint';
  }

  /* ---- Overlays that follow the product ------------------------------ */
  // Slide 3's leaders end on four points of the lifted pouch (its own
  // space, metres): they move with it when it turns. The free tin's chip
  // sits over its lid.
  const ANCHORS = [[-.0072, .0026, -.0022], [.0072, .0026, -.0022], [-.0072, .0026, .0022], [.0072, .0026, .0022]];
  const proj = new T.Vector3();
  function toScreen(v) {
    proj.copy(v).project(camera);
    return [(proj.x + 1) / 2 * vw.w, (1 - proj.y) / 2 * vw.h];
  }
  let labelBoxes = null;
  function measureLabels() {
    if (!opts.labels) return;
    const sr = stage.getBoundingClientRect();
    labelBoxes = opts.labels.map(el => {
      const r = el.getBoundingClientRect();
      return {l: r.left - sr.left, r: r.right - sr.left, t: r.top - sr.top, b: r.bottom - sr.top};
    });
  }
  function overlays() {
    const c = p * 5;
    if (opts.leads && labelBoxes) {
      const show = Math.abs(c - 2) < .7 && tin.hero.visible;
      if (show) {
        tin.hero.updateWorldMatrix(true, false);
        let d = '', dots = '';
        ANCHORS.forEach((a, i) => {
          const [x, y] = toScreen(proj.set(a[0], a[1], a[2]).applyMatrix4(tin.hero.matrixWorld));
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
        P.holder.updateWorldMatrix(true, false);
        const [x, y] = toScreen(proj.set(0, 27, 0).applyMatrix4(P.holder.matrixWorld));
        opts.chip.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)';
        opts.chip.classList.add('is-on');
      } else opts.chip.classList.remove('is-on');
    }
  }

  /* ---- Loop ------------------------------------------------------------- */
  function kick() { if (!raf && !destroyed) raf = requestAnimationFrame(loop); }
  function swaying() { return !reduced && !poster && !coarse && visible && !document.hidden; }
  function loop(now) {
    raf = 0;
    const active = step(now);
    if (dirty || active || swaying()) {
      compose(now);
      renderer.render(scene, camera);
      overlays();
      dirty = false;
    }
    if (active || swaying()) kick();
  }
  // Time-based moves. Returns whether any is still running.
  function step(now) {
    let busy = false;
    // Sway eases in after a drag or a spin, and out while one runs.
    const want = drag.held || spin.on || coarse ? 0 : 1;
    swayAmp += (want - swayAmp) * .04;
    if (Math.abs(want - swayAmp) > .002 && swaying()) busy = true;
    // Inertia, then a slow return to the chapter's angle.
    if (!drag.held && (drag.vx || drag.vy)) {
      const dt = Math.min(48, now - (drag.last || now)); drag.last = now;
      turn(drag.vx * dt, drag.vy * dt);
      const f = Math.exp(-dt / 260); drag.vx *= f; drag.vy *= f;
      if (Math.abs(drag.vx) < .002 && Math.abs(drag.vy) < .002) { drag.vx = drag.vy = 0; drag.returnAt = now + 2400; }
      busy = true;
    }
    if (!drag.held && !drag.vx && !drag.vy && drag.returnAt && now >= drag.returnAt && !drag.from) {
      drag.from = drag.q.clone(); drag.t0 = now;
    }
    if (drag.from) {
      const u = clamp((now - drag.t0) / (drag.fast ? 600 : 1100));
      drag.q.slerpQuaternions(drag.from, Qid, inOutCubic(u));
      if (u >= 1) { drag.from = null; drag.returnAt = 0; drag.fast = false; drag.q.identity(); }
      busy = true;
    } else if (drag.returnAt) busy = true;
    if (spin.on) {
      const s = (now - spin.t0) / 900;
      if (s >= .5 && !spin.swapped) { spin.swapped = true; setHeroMats(spin.to); }
      if (s >= 1) spin.on = false; else busy = true;
    }
    for (let i = anims.length - 1; i >= 0; i--) {
      const a = anims[i], u = (now - a.t0) / a.dur;
      if (a.kind === 'flip' && u >= .5 && !a.swapped) { a.swapped = true; dressSlot(a.slot, a.to); }
      if (u >= 1) {
        if (a.kind === 'flip' && !a.swapped) dressSlot(a.slot, a.to);
        anims.splice(i, 1);
        if (a.kind === 'out') trimSlots();
      } else busy = true;
    }
    for (const P of pair) if (P.hop) busy = true;
    return busy;
  }
  const Qid = new T.Quaternion();

  /* ---- Input -------------------------------------------------------------
     A mouse turns the tin by dragging it, and a click goes on (onTap). On
     a touch screen, when the page passes opts.onSwipe, a sideways drag is
     the page's to use instead (13f scrubs the gallery with it: start, move
     with dx from the press, end with dx and the flick's speed in px/ms),
     and a tap does nothing, so a touch meant for the page never moves it. */
  const qd = new T.Quaternion(), ed = new T.Euler();
  function turn(dx, dy) {
    ed.set(rad(dy), rad(dx), 0, 'YXZ');
    qd.setFromEuler(ed);
    drag.q.premultiply(qd).normalize();
    dirty = true;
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
      drag.vx = drag.vy = 0; drag.from = null; drag.returnAt = 0;
    });
    on(canvas, 'pointermove', e => {
      const prev = ptrs.get(e.pointerId);
      if (!prev || !down || e.pointerId !== down.id) return;
      ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
      const dx = e.clientX - prev.x, dy = down.touch ? 0 : e.clientY - prev.y;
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
      down.lx = e.clientX;
      if (down.touch && opts.onSwipe) {
        if (!down.moved) { down.moved = true; opts.onSwipe('start', 0, 0); }
        const now = performance.now();
        down.samples.push({t: now, dx, dy: 0});
        while (down.samples.length && now - down.samples[0].t > 90) down.samples.shift();
        opts.onSwipe('move', e.clientX - down.x, 0);
        return;
      }
      if (!down.moved) { down.moved = true; drag.held = true; stage.classList.add('is-turning'); if (!turned) { turned = true; opts.onTurn && opts.onTurn(); } }
      turn(dx * .42, dy * .42);
      const now = performance.now();
      down.samples.push({t: now, dx: dx * .42, dy: dy * .42});
      while (down.samples.length && now - down.samples[0].t > 90) down.samples.shift();
      kick();
    });
    const up = e => {
      ptrs.delete(e.pointerId);
      if (!down || e.pointerId !== down.id) return;
      const d = down; down = null;
      stage.classList.remove('is-turning');
      if (d.touch && opts.onSwipe) {
        if (!d.moved) return;
        let v = 0;
        if (e.type === 'pointerup' && d.samples.length > 1) {
          const span = Math.max(16, d.samples[d.samples.length - 1].t - d.samples[0].t);
          v = d.samples.reduce((s, x) => s + x.dx, 0) / span;
        }
        opts.onSwipe('end', (d.lx === undefined ? d.x : d.lx) - d.x, v);
        return;
      }
      if (d.moved) {
        drag.held = false;
        if (!reduced && e.type === 'pointerup' && d.samples.length > 1) {
          const span = Math.max(16, d.samples[d.samples.length - 1].t - d.samples[0].t);
          drag.vx = d.samples.reduce((s, x) => s + x.dx, 0) / span;
          drag.vy = d.samples.reduce((s, x) => s + x.dy, 0) / span;
          drag.last = performance.now();
        } else drag.returnAt = performance.now() + 2400;
        kick();
      } else if (e.type === 'pointerup' && performance.now() - d.t < 400) {
        opts.onTap && opts.onTap();
      }
    };
    on(canvas, 'pointerup', up); on(canvas, 'pointercancel', up);
    on(canvas, 'lostpointercapture', e => { if (down && e.pointerId === down.id) up(e); });
    on(canvas, 'webglcontextlost', e => { e.preventDefault(); if (opts.onLost) opts.onLost(); });
  }

  /* ---- Size and visibility -------------------------------------------- */
  function resize() {
    const r = (opts.slot || stage).getBoundingClientRect();
    vw.w = Math.max(1, Math.round(r.width)); vw.h = Math.max(1, Math.round(r.height));
    renderer.setSize(vw.w, vw.h, false);
    readFrame(); measureLabels();
    dirty = true; kick();
  }
  const ro = new ResizeObserver(resize); ro.observe(opts.slot || stage);
  const io = new IntersectionObserver(es => { visible = es[es.length - 1].isIntersecting; if (visible) kick(); });
  io.observe(stage);
  on(document, 'visibilitychange', () => { if (!document.hidden) { swayT0 = performance.now() - 0; kick(); } });

  /* ---- The order and the flavor ---------------------------------------------- */
  function setHeroMats(f) {
    heroFlavor = f;
    dress(tin.group, sets[f].mats);
    dirty = true;
  }
  function dressSlot(i, f) {
    const P = pool[i]; P.flavor = f;
    dress(P.g, flavorSet(f).mats);
    flavorSet(f).back();
    dirty = true;
  }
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
    dirty = true; kick();
  }

  function setFlavor(f) {
    f = f === 'cherry' ? 'cherry' : 'mint';
    if (f === (spin.on ? spin.to : heroFlavor)) return;
    const set = flavorSet(f);
    set.front.then(() => {
      if (destroyed) return;
      set.back();
      // A turn of the tin hides the swap: halfway round, at full speed.
      if (reduced || p * 5 > 3.4 || !visible) { spin.on = false; setHeroMats(f); kick(); return; }
      spin.on = true; spin.t0 = performance.now(); spin.to = f; spin.swapped = false;
      drag.fast = true; if (!drag.q.equals(Qid)) { drag.from = drag.q.clone(); drag.t0 = performance.now(); }
      kick();
    });
  }

  function setP(v) {
    v = clamp(v);
    if (v === p) return;
    const ch = Math.round(v * 5);
    if (ch !== Math.round(p * 5) && !drag.held && !drag.q.equals(Qid)) {
      // A new chapter starts at its own angle.
      drag.vx = drag.vy = 0; drag.fast = true; drag.from = drag.q.clone(); drag.t0 = performance.now();
    }
    p = v; dirty = true; kick();
  }

  function hop(f) {
    const P = pair.find(x => x.flavor === f);
    if (P && !reduced) { P.hop = performance.now(); kick(); }
  }

  /* ---- First frame -------------------------------------------------------- */
  // Both flavors' pair tins are always dressed; the hero waits for its
  // flavor's front maps (lid and band) before the first frame.
  const first = flavorSet(heroFlavor);
  await first.front;
  if (destroyed) return null;
  setHeroMats(heroFlavor);
  if (opts.order) setOrder(opts.order);
  resize();
  compose(performance.now());
  tint.copy(tintTo);
  compose(performance.now());
  try { await renderer.compileAsync(scene, camera); } catch (err) {}
  if (destroyed) return null;
  renderer.render(scene, camera);
  overlays();
  swayT0 = performance.now();
  // Then, without hurry: this flavor's back label, the other flavor, and
  // the pair's maps.
  const idle = window.requestIdleCallback || (f => setTimeout(f, 200));
  idle(() => {
    first.back();
    const other = flavorSet(heroFlavor === 'mint' ? 'cherry' : 'mint');
    other.front.then(() => other.back());
    pair.forEach(P => { dress(P.g, flavorSet(P.flavor).mats); });
    dirty = true; kick();
  });
  pair.forEach(P => dress(P.g, flavorSet(P.flavor).mats));
  kick();

  function destroy() {
    destroyed = true;
    cancelAnimationFrame(raf);
    ac.abort(); ro.disconnect(); io.disconnect();
    scene.traverse(o => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      const m = o.material;
      for (const v of Object.values(m)) if (v && v.isTexture) { if (v.image && v.image.close) v.image.close(); v.dispose(); }
      m.dispose();
    });
    for (const s of Object.values(sets)) for (const m of Object.values(s.mats)) { if (m.map && m.map !== blank) m.map.dispose(); m.dispose(); }
    blank.dispose(); blobTex.dispose(); coreTex.dispose(); env.dispose(); key.shadow.dispose(); renderer.dispose();
    canvas.remove();
  }

  return {
    setP, setOrder, setFlavor, hop, destroy, resize,
    canvas, renderer,
    get p() { return p; },
    // For the poster script: draw now and hand back the pixels.
    snapshot() { compose(performance.now()); renderer.render(scene, camera); return canvas; }
  };
}
