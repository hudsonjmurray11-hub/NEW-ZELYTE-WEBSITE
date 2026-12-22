// THE TIN: the model file taken apart into three moving bodies (lid, base
// with its pouches, the one pouch that gets lifted out), and the take that
// moves them. Everything in millimetres; the closed tin stands on y = 0.
import * as T from 'three';
import {finish, surround} from './studio.js';

export const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };
export const ease = (a, b, p) => smooth((p - a) / (b - a));
export const mix = T.MathUtils.lerp, rad = T.MathUtils.degToRad;
export const TIN = {r: 35, h: 25, mid: 12.5};                    // the can: 70 mm across, 25 mm tall

// Which finish each part of the file wears, and the body it moves with.
// The _in parts are what a shut tin hides; they are drawn once the lid is off.
const PARTS = {
  Lid: ['plastic', 'lid'], Lid_in: ['plastic', 'lid'], Front: ['front', 'lid'], Band_top: ['side', 'lid'],
  Base: ['plastic', 'base'], Base_in: ['plastic', 'base'], Band_low: ['side', 'base'], Back: ['back', 'base'], Pouches: ['cloth', 'base'],
  Pouch: ['cloth', 'pouch']
};
const INNER = /_in$|Pouch/;
const PRINT = {front: 'lid', side: 'wrap', back: 'bottom'};     // assets/3d/{flavor}-{this}.webp

export function readModel(gltf) {
  const geo = {}, root = gltf.scene.getObjectByName('Tin'), info = root.userData;
  let dq = null;
  gltf.scene.updateMatrixWorld(true);
  const inv = new T.Matrix4().copy(root.matrixWorld).invert();
  for (const name of Object.keys(PARTS)) {
    const o = gltf.scene.getObjectByName(name);
    if (!o) continue;                                       // tin-shut.glb has no insides
    const e = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld).elements;
    geo[name] = o.geometry;
    if (o.material) o.material.dispose();
    dq = new T.Vector4(e[12], e[13], e[14], e[0]);           // how the file packs positions
  }
  const R = info.pouch.R, t = info.pouch.t, m = new T.Matrix4().set(R[0][0], R[0][1], R[0][2], 0, R[1][0], R[1][1], R[1][2], 0, R[2][0], R[2][1], R[2][2], 0, 0, 0, 0, 1);
  return {geo, dq, rest: {q: new T.Quaternion().setFromRotationMatrix(m), p: new T.Vector3(...t)}};
}

const C = new T.Vector3(), N = new T.Vector3();

// One tin on set. full: it opens; otherwise it stays shut and carries no
// pouches. share is the studio; art(flavor, part) gives a print's texture,
// so a flavor change is a change of maps.
export function makeTin(model, share, art, full) {
  const group = new T.Group(), v = x => ({value: x});
  const spot = {uRig: v(new T.Vector3()), uRigS: v(1), uEye: v(new T.Vector3()), uDq: v(model.dq), uCap: v(new T.Vector4(0, 1e4, 0, TIN.r)), uCapN: v(new T.Vector3(0, 1, 0)), uNear: v(new T.Vector2(1e3, 1e3))};
  const body = {}, prints = [], inner = [];
  for (const name of full ? ['lid', 'base', 'pouch'] : ['lid']) {
    const g = new T.Group(); group.add(g);
    body[name] = {g, u: {uSh: v(Array.from({length: 9}, () => new T.Vector3())), uShut: v(1), uIn: v(1), uCapOn: v(0)}};
  }
  for (const [name, [kind, on]] of Object.entries(PARTS)) {
    if (!full && INNER.test(name)) continue;
    const b = body[full ? on : 'lid'], maps = {};
    if (PRINT[kind]) { maps.uMap = v(null); prints.push([maps.uMap, PRINT[kind]]); }
    const m = new T.Mesh(model.geo[name], finish(kind, share, spot, b.u, maps));
    m.name = name; m.frustumCulled = false; b.g.add(m);
    if (INNER.test(name)) inner.push(m);
  }
  const tin = {
    group, spot, body, flavor: null, up: 0,
    wear(f) { tin.flavor = f; for (const [u, part] of prints) u.value = art(f, part); },
    // Where this tin stands in the studio (its middle), how much larger the
    // studio is for it, and the lens. Call once its matrices are up to date.
    light(at, scale, eye, paper, room) {
      spot.uRig.value.copy(at); spot.uRigS.value = 1 / scale;
      spot.uEye.value.copy(eye).sub(at).divideScalar(scale);
      for (const b of Object.values(body)) if (b.g.visible) surround(b.u.uSh.value, b.g.matrixWorld, paper, room);
      if (!full) return;
      // The lifted lid stands between the lights and what is under it.
      const on = body.lid.g.visible ? smooth(tin.up / 4) : 0;
      body.base.u.uCapOn.value = body.pouch.u.uCapOn.value = on;
      if (on) {
        const e = body.lid.g.matrixWorld.elements;
        C.set(0, 15, 0).applyMatrix4(body.lid.g.matrixWorld); N.set(e[4], e[5], e[6]).normalize();
        spot.uCap.value.set(C.x, C.y, C.z, TIN.r); spot.uCapN.value.copy(N);
      }
      for (const m of inner) m.visible = tin.up > 0;
    }
  };
  if (full) tin.rest = model.rest;
  return tin;
}

/* ---- The take: c runs 0 (shut) to 1 (open) to 2 (one pouch, close). --- */
const Q = new T.Quaternion(), QA = new T.Quaternion(), QB = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), Y = new T.Vector3(0, 1, 0);
export const HERO = {pitch: 55, yaw: -41, roll: 37};

export function act(tin, pose, set, c) {
  const {lid, base, pouch} = tin.body;
  const tip = ease(0, .86, c), open = ease(.24, 1, c), lift = ease(1.0, 1.66, c), close = ease(1.32, 2, c), leave = ease(1.22, 1.86, c);
  // The whole tin: from the hero's lean to standing before you, seen a little from above.
  const pitch = mix(mix(HERO.pitch, 40, tip), 52, close), yaw = mix(mix(HERO.yaw, -35, tip), 0, close), roll = HERO.roll * (1 - tip);
  pose.rotation.set(rad(pitch), rad(yaw), rad(roll), 'ZXY');
  // The lid: up off the snap, then over and turned to face you, as a hand would.
  const up = 3 * ease(.24, .5, c) + 58 * ease(.34, 1, c), over = ease(.42, 1, c);
  // It tips about the axis across the lens, wherever the tin has turned to, and about its own middle.
  QA.setFromEuler(E.set(rad(13 * over), 0, rad(-5 * over), 'XYZ'));
  Q.setFromAxisAngle(Y, rad(yaw)); QB.copy(Q).invert();
  lid.g.quaternion.copy(QB).multiply(QA).multiply(Q).multiply(QB.setFromAxisAngle(Y, rad(31 * over)));
  V.set(0, 18, 0).applyQuaternion(lid.g.quaternion);
  lid.g.position.set(-V.x, up + 95 * leave + 18 - V.y, -V.z);
  base.g.position.set(0, -80 * leave, 0);
  lid.g.visible = base.g.visible = leave < 1;
  lid.u.uShut.value = base.u.uShut.value = 1 - smooth(up / 4);
  tin.up = up;
  // The pouch: out of the pile, up, and round to face the lens.
  const k = ease(1.0, 1.9, c);
  Q.setFromEuler(E.set(rad(3), rad(-4), 0, 'YXZ'));
  pouch.g.quaternion.slerpQuaternions(tin.rest.q, Q, k);
  V.copy(tin.rest.p); pouch.g.position.set(mix(V.x, 0, k), mix(V.y, 38, lift), mix(V.z, 0, k));
  pouch.g.visible = up > 0;
  pouch.u.uIn.value = base.u.uIn.value = 1 - smooth((pouch.g.position.y - V.y) / 9);
  // What is on show stays in the middle of the frame.
  set.position.set(0, -mix(mix(TIN.mid, 44, open), 38, k), 0);
  return {open, leave, close, k};
}
