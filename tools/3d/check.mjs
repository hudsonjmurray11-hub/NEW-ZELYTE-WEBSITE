// Checks the packed tin (assets/3d/tin.glb) the way the kit's check.mjs
// checks its originals: size, parts, clips, the authored lid pose, and that
// the timeline gives the same pose forward and backward (scrubbing back
// must never drift). Runs in Node 22+; image decoding is stubbed, so it
// checks geometry and motion, not pixels.
//
//   node check.mjs
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {readFileSync as read, statSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {fileURLToPath} from 'node:url';
import {bindTin, poseTin, closedCopy} from './src/rig.js';

const here = p => fileURLToPath(new URL(p, import.meta.url));
globalThis.self = globalThis;
globalThis.createImageBitmap = async blob => {
  const b = Buffer.from(await blob.arrayBuffer());
  // PNG, JPEG or WebP (RIFF)
  assert(b[0] === 137 || b[0] === 255 || b.subarray(0, 4).toString() === 'RIFF');
  return {width: 1, height: 1, close() {}};
};

await MeshoptDecoder.ready;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const bytes = read(here('../../assets/3d/tin.glb'));
const gltf = await loader.parseAsync(new Uint8Array(bytes).buffer, '');
const tin = bindTin(gltf, 'tin');
const pose = new T.Group(), assembly = new T.Group();
pose.add(assembly); assembly.add(tin.group);

assert.deepEqual(gltf.animations.map(a => a.name).sort(), ['Lift_Pouch', 'Open_Lid']);
assert.equal(tin.fill.children.length, 18, '18 pouches');
for (const name of ['Lid', 'Base', 'Pouches', 'Hero_Pouch', 'Cup', 'Cap', 'Band', 'Face_label', 'Bottom_label', 'Band_tear_strip'])
  assert(tin.group.getObjectByName(name), name);
const mats = new Set();
tin.group.traverse(o => { if (o.isMesh) mats.add(o.material.name); });
for (const name of ['Satin_PP', 'Printed_band', 'Lid_spot_UV', 'Base_print', 'Nonwoven_fabric']) assert(mats.has(name), name);

// Closed: 70 mm across (plus the 0.1 mm film), 25 mm tall.
tin.setParts(0, 0);
const v = new T.Box3().setFromObject(tin.group, true).getSize(new T.Vector3());
console.log('closed mm', v.toArray().map(n => n.toFixed(3)).join(' x '));
assert(v.x > 69.98 && v.x < 70.2 && Math.abs(v.y - 25) < .02, 'size');

let tri = 0;
tin.group.traverse(o => { if (o.isMesh) tri += o.geometry.index.count / 3; });

// The timeline, 201 steps forward, then back.
const path = [];
let max = 0;
for (let f = 0; f <= 200; f++) {
  const fit = poseTin(tin, pose, assembly, f / 200);
  pose.updateMatrixWorld();
  const b = new T.Box3();
  pose.traverseVisible(o => { if (o.isMesh) b.expandByObject(o, true); });
  if (f <= 135 || f >= 186) max = Math.max(max, Math.max(...[b.min.x, b.min.y, b.max.x, b.max.y].map(Math.abs)) * 2 / fit);
  assert(Number.isFinite(b.min.x));
  path.push([tin.lid.position.y, tin.hero.position.y, fit]);
  // The kit authors the lid at 72 mm here. meshopt's FILTER mode stores the
  // keys lossily (0.02 mm off): invisible, and 91 KB smaller than exact.
  if (f === 108) assert(Math.abs(tin.lid.position.y - .072) < .00005, 'lid at frame 108');
  if (f === 200) assert(!tin.base.visible && tin.hero.visible, 'pouch alone at the end');
}
for (let i = 200; i >= 0; i--) {
  const fit = poseTin(tin, pose, assembly, i / 200);
  assert.deepEqual([tin.lid.position.y, tin.hero.position.y, fit], path[i], 'reverse at ' + i);
}
assert(max <= .96, 'frame occupancy ' + max);

// The stack's closed copies: no pouches, same size.
const copy = closedCopy(tin);
assert(!copy.getObjectByName('Pouches'), 'copy has no pouches');
const c = new T.Box3().setFromObject(copy, true).getSize(new T.Vector3());
assert(Math.abs(c.y - 25) < .02 && c.x > 69.98, 'copy size');

console.log(tri, 'triangles; max frame occupancy', max.toFixed(3));
console.log('tin.glb', (statSync(here('../../assets/3d/tin.glb')).size / 1024).toFixed(1), 'KB: ok');
