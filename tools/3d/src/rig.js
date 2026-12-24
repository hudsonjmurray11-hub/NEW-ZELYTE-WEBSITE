// The tin: the kit's motion (kit/motion.js, kept as written) plus what the
// page needs on top: closed copies for the stack, and one set of printed
// materials per flavor, so a flavor change is a material swap.
import * as T from 'three';

export const clamp = n => Math.min(1, Math.max(0, n));
export const ease = (a, b, p) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = T.MathUtils.lerp, rad = T.MathUtils.degToRad;

/* ---- From the kit (src/motion.js), unchanged but for comments. -------- */

// Sample each clip at absolute time. This stays deterministic when the
// user scrubs backwards.
export function bindTin(result, id) {
  const group = result.scene;
  group.scale.setScalar(1000);           // metres in the GLB, mm on stage
  const by = name => group.getObjectByName(name);
  function make(name, target) {
    const clip = T.AnimationClip.findByName(result.animations, name);
    const channels = clip.tracks.map(t => [target[t.name.split('.').pop()], t.createInterpolant()]);
    return fraction => { for (const [dest, curve] of channels) dest.fromArray(curve.evaluate(clamp(fraction) * clip.duration)); };
  }
  const lid = by('Lid'), hero = by('Hero_Pouch'), base = by('Base'), fill = by('Pouches');
  const cap = make('Open_Lid', lid), lift = make('Lift_Pouch', hero);
  function setParts(lidFraction, pouchFraction) {
    cap(lidFraction); lift(pouchFraction);
    base.visible = lid.visible = true;
    fill.position.y = base.position.y = 0;
    for (const obj of fill.children) obj.visible = true;
  }
  return {id, group, lid, hero, base, fill, setParts};
}

// Framing in mm, rotations in degrees. One continuous shot from the front
// label to a single pouch. Returns the mm to fit in the canvas's shorter side.
export function poseTin(active, pose, assembly, p) {
  const tip = ease(0, .43, p), open = ease(.19, .54, p), lift = ease(.54, .84, p), closeup = ease(.71, 1, p);
  active.setParts(open, lift);
  const {lid, fill, hero, base} = active;
  const leave = ease(.68, .93, p);
  lid.position.y += .09 * leave;
  fill.position.y = base.position.y = -.085 * leave;
  hero.position.y += .085 * leave;
  base.visible = lid.visible = leave < 1;
  for (const obj of fill.children) obj.visible = obj === hero || leave < 1;
  const pitch = mix(mix(55, 31, tip), 58, closeup);
  pose.rotation.set(rad(pitch), rad(mix(-41, -10, tip) * (1 - closeup)), rad(37 * (1 - tip)), 'ZXY');
  assembly.position.set(4 * open * (1 - lift), -mix(12.5, 42.7, open) + .7 * lift, -4 * lift);
  return mix(88 + 43 * open, 39, closeup);
}

/* ---- For the page. ---------------------------------------------------- */

// The three printed materials, by the name the GLB gives them, and the map
// each takes from assets/3d/{flavor}-{part}.webp.
export const PRINTED = {Lid_spot_UV: 'lid', Printed_band: 'wrap', Base_print: 'bottom'};

// One closed tin for the stack: the full tin without its pouches (never seen
// with the lid on), lid shut. Shares geometry and materials with the hero.
export function closedCopy(tin) {
  tin.setParts(0, 0);
  const group = tin.group.clone();
  const fill = group.getObjectByName('Pouches');
  fill.parent.remove(fill);
  group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return group;
}

// The GLB's standard materials as physical ones, each with the finish the
// real tin has: a thin laminate coat on the printed film (the long, soft
// highlight down the band), a light varnish over the lid's spot UV (its
// own map keeps the bolt glossier than the field round it), satin
// polypropylene, and the soft sheen of the pouch fabric.
export const FINISH = {
  Printed_band: {clearcoat: .42, clearcoatRoughness: .16},
  Base_print: {clearcoat: .3, clearcoatRoughness: .2},
  Lid_spot_UV: {clearcoat: .16, clearcoatRoughness: .3},
  Satin_PP: {clearcoat: .12, clearcoatRoughness: .32},
  Nonwoven_fabric: {sheen: .6, sheenRoughness: .75, sheenColor: new T.Color(1, 1, 1)}
};
export function physical(m) {
  if (m.isMeshPhysicalMaterial || !m.isMeshStandardMaterial) return m;
  const p = new T.MeshPhysicalMaterial();
  T.MeshStandardMaterial.prototype.copy.call(p, m);   // copies everything standard ...
  p.defines = {STANDARD: '', PHYSICAL: ''};          // ... and resets the defines to standard's
  const f = FINISH[m.name];
  if (f) for (const [k, v] of Object.entries(f)) { if (p[k] && p[k].isColor) p[k].copy(v); else p[k] = v; }
  return p;
}
export function makePhysical(root) {
  const done = new Map();
  root.traverse(o => {
    if (!o.isMesh) return;
    if (!done.has(o.material)) done.set(o.material, physical(o.material));
    o.material = done.get(o.material);
  });
}

// Point every printed mesh under `root` at one flavor's materials.
export function dress(root, set) {
  root.traverse(o => {
    if (!o.isMesh) return;
    const key = o.userData.print || (o.userData.print = PRINTED[o.material.name] ? o.material.name : '-');
    if (key !== '-' && set[key]) o.material = set[key];
  });
}
