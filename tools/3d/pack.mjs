// Packs the modelled tin into the files the page loads.
//
//   node pack.mjs [out.glb]      default ../../assets/3d/tin.glb
//
// tin.glb is the whole tin, for the product page. tin-shut.glb, next to it,
// is what can be seen of one that never opens, for the homepage: no pouches
// and no insides, so less than half to fetch.
//
// model/tin.json + tin.raw.br are the tin as Blender leaves it (model/):
// every part at full detail, in millimetres, and at every point nine
// numbers that say how it answers light (studio.js), plus how bright it is
// with the lid on and with the lifted pouch still in the pile. Here the
// parts are joined by finish, thinned to what the lens can see, split into
// what a shut tin shows and hides, and packed (quantized, meshopt).
import {Document, NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS, EXTMeshoptCompression} from '@gltf-transform/extensions';
import {quantize, reorder} from '@gltf-transform/functions';
import {MeshoptEncoder, MeshoptSimplifier} from 'meshoptimizer';
import {readFileSync, writeFileSync} from 'node:fs';
import {brotliCompressSync, brotliDecompressSync, constants} from 'node:zlib';
import {fileURLToPath} from 'node:url';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const OUT = process.argv[2] || here('../../assets/3d/tin.glb');
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const js = JSON.parse(readFileSync(here('model/tin.json'))), raw = brotliDecompressSync(readFileSync(here('model/tin.raw.br'))), ab = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
const KEYS = [['v', 3], ['n', 3], ['uv', 2], ['T', 9], ['k', 2]];     // place, normal, map, light, closed and pouch-in brightness
function get(name) {
  const e = js[name], g = {V: e.verts, f: new Uint32Array(ab, e.f, e.tris * 3), src: Array(e.verts).fill(name)};
  for (const [k, c] of KEYS) g[k] = new Float32Array(ab, e[k], e.verts * c);
  return g;
}
// Join parts that share a finish and move together.
function join(parts) {
  const g = {V: 0, f: [], src: []}; for (const [k] of KEYS) g[k] = [];
  for (const p of parts) { for (const i of p.f) g.f.push(i + g.V); for (const [k] of KEYS) for (const x of p[k]) g[k].push(x); g.src.push(...p.src); g.V += p.V; }
  for (const [k] of KEYS) g[k] = new Float32Array(g[k]);
  g.f = new Uint32Array(g.f); return g;
}
const each = (g, fn) => { for (let i = 0; i < g.f.length; i += 3) fn([g.f[i], g.f[i + 1], g.f[i + 2]]); };
// Drop the triangles nobody can see.
function cut(g, hidden) { const f = []; each(g, t => { if (!t.every(i => hidden(g, i))) f.push(...t); }); return Object.assign(g, {f: new Uint32Array(f)}); }
// Fewer triangles, same shape and same light: the error (mm) counts place,
// normal and light together. flags: LockBorder keeps an edge that meets
// another part.
function thin(g, err, wn, wt, flags = []) {
  const A = 14, a = new Float32Array(g.V * A);
  for (let i = 0; i < g.V; i++) { for (let k = 0; k < 3; k++) a[i * A + k] = g.n[i * 3 + k]; for (let k = 0; k < 9; k++) a[i * A + 3 + k] = g.T[i * 9 + k] * 3.5; a[i * A + 12] = g.k[i * 2]; a[i * A + 13] = g.k[i * 2 + 1]; }
  const before = g.before || g.f.length / 3;
  const [f] = MeshoptSimplifier.simplifyWithAttributes(g.f, g.v, 3, a, A, [wn, wn, wn, ...Array(9).fill(wt), wt * .6, wt * .6], null, 0, err, ['ErrorAbsolute', ...flags]);
  return Object.assign(g, {f, before});
}
// Leave out the points no triangle uses.
function compact(g) {
  const m = new Int32Array(g.V).fill(-1), src = []; let n = 0;
  for (const i of g.f) if (m[i] < 0) { m[i] = n++; src.push(g.src[i]); }
  const r = {before: g.before, V: n, src, f: g.f.map(i => m[i])};
  for (const [k, c] of KEYS) { r[k] = new Float32Array(n * c); for (let i = 0; i < g.V; i++) if (m[i] >= 0) for (let j = 0; j < c; j++) r[k][m[i] * c + j] = g[k][i * c + j]; }
  return r;
}

/* ---- What goes and what stays ------------------------------------------ */
const E = .020, N = .35, L = .2;                    // the error allowed, and how much normals and light weigh in it
const R = (g, i) => Math.hypot(g.v[i * 3], g.v[i * 3 + 2]), Y = (g, i) => g.v[i * 3 + 1];
const wall = (g, i) => R(g, i) > 34.4 && (g.n[i * 3] * g.v[i * 3] + g.n[i * 3 + 2] * g.v[i * 3 + 2]) / R(g, i) > .5;      // the tin's outside
const notch = (g, i) => Math.abs(((Math.atan2(-g.v[i * 3 + 2], g.v[i * 3]) * 180 / Math.PI - 250) % 360 + 540) % 360 - 180) < 26;   // round the thumb notch, which is open to view
const parts = {
  // Plastic under a label is hidden by it.
  Lid: thin(cut(join(['lid', 'disc', 'under'].map(get)), (g, i) => (R(g, i) < 29.3 && Y(g, i) > 24) || (wall(g, i) && Y(g, i) > 14.2 && Y(g, i) < 21 && !notch(g, i))), E, N, L),
  Base: thin(cut(get('base'), (g, i) => (R(g, i) < 29.3 && Y(g, i) < .6) || (wall(g, i) && Y(g, i) > 4 && Y(g, i) < 10.4)), E, N, L),
  Front: thin(get('front'), E / 2, 1, L, ['LockBorder']), Back: thin(get('back'), E / 2, 1, L, ['LockBorder']),
  // The side label dips a few hundredths of a millimetre over the seam: keep that.
  Band_top: thin(get('bandT'), E * .3, 1, L, ['LockBorder']), Band_low: thin(get('bandL'), E * .3, 1, L, ['LockBorder']),
  // Pouches deep in the pile, where no light gets, go.
  Pouches: thin(cut(get('pile'), (g, i) => g.T[i * 9] * 3.5449 < .075), E * 5, .3, L * .7),
  Pouch: thin(get('pouch'), E * 1.6, .3, L * .7)
};
// What a shut tin hides (the inside of the cup, the underside of the lid)
// goes in a piece of its own, drawn only once the lid is off. It is only
// seen from further off, so it can be coarser; its edge stays, to meet the
// rest.
const INSIDE = {
  Lid: (g, i) => g.src[i] === 'under' || Y(g, i) < 14.3 || (Y(g, i) < 20.5 && R(g, i) < 34.2 && !notch(g, i)),
  Base: (g, i) => Y(g, i) > 10.3 || (Y(g, i) > 1 && R(g, i) < 32.7)
};
for (const n of ['Lid', 'Base']) {
  const g = parts[n], shut = [], inside = [];
  each(g, t => (t.every(i => INSIDE[n](g, i)) ? inside : shut).push(...t));
  parts[n + '_in'] = thin(Object.assign({}, g, {f: new Uint32Array(inside), before: 0}), E * 2, .3, L * .7, ['LockBorder']);
  g.f = new Uint32Array(shut);
}
// Under the lift-off disc is a hairline gap into a dark space, open to
// view at the thumb notch. A wall just inside it, in shadow, stands for
// that space.
{
  const n = 25, g = {V: n * 2, v: [], n: [], uv: [], T: [], k: [], f: [], src: Array(n * 2).fill('gap')};
  for (let i = 0; i < n; i++) for (const [r, y, lit] of [[30.62, 22.03, .46], [30.38, 22.32, .30]]) {
    const a = (226 + 48 * i / (n - 1)) * Math.PI / 180, c = Math.cos(a), s = -Math.sin(a);
    g.v.push(r * c, y, r * s); g.n.push(c, 0, s); g.uv.push(0, 0); g.k.push(1, 1);
    g.T.push(...[.282, 0, .326, 0, -.079, 0, 0, .137, 0].map(x => x * lit));
  }
  for (let i = 0; i < n - 1; i++) { const b = i * 2; g.f.push(b, b + 2, b + 3, b, b + 3, b + 1); }
  const lid = compact(parts.Lid); parts.Lid = Object.assign(join([lid, g]), {before: lid.before});
}

/* ---- The files --------------------------------------------------------- */
async function write(out, names) {
  const doc = new Document(), buffer = doc.createBuffer(), scene = doc.createScene('ZELYTE'), root = doc.createNode('Tin').setScale([.001, .001, .001]);
  scene.addChild(root); root.setExtras({pouch: js._pouch});
  let points = 0, tris = 0;
  console.log(out.split('/').pop());
  for (const name of names) {
    const part = parts[name];
    const g = compact(part), acc = (t, a, norm = false) => doc.createAccessor().setType(t).setArray(a).setBuffer(buffer).setNormalized(norm);
    // The light numbers, a byte each, every one over the range it really
    // uses (studio.js reads them back the same way).
    const T0 = new Int8Array(g.V * 4), T1 = new Int8Array(g.V * 4), T2 = new Int8Array(g.V * 4), b = x => Math.round(127 * Math.max(-1, Math.min(1, x)));
    for (let i = 0; i < g.V; i++) {
      const t = k => g.T[i * 9 + k];
      T0.set([b(t(0) / .16 - 1), b(t(1) / .34), b(t(2) / .34), b(t(3) / .34)], i * 4);
      T1.set([b(t(4) / .19), b(t(5) / .17), b(t(6) / .17), b(t(7) / .17)], i * 4);
      T2.set([b(t(8) / .10), b(g.k[i * 2] / .63 - 1), b(g.k[i * 2 + 1] / .63 - 1), 0], i * 4);
    }
    const prim = doc.createPrimitive().setIndices(acc('SCALAR', g.V < 65536 ? new Uint16Array(g.f) : g.f))
      .setAttribute('POSITION', acc('VEC3', g.v)).setAttribute('NORMAL', acc('VEC3', g.n))
      .setAttribute('_T0', acc('VEC4', T0, true)).setAttribute('_T1', acc('VEC4', T1, true)).setAttribute('_T2', acc('VEC4', T2, true));
    // Labels: 0..1 over the print. Cloth: millimetres, folded into 0..1.
    if (/Front|Back|Band/.test(name)) prim.setAttribute('TEXCOORD_0', acc('VEC2', g.uv.map(x => Math.min(1, Math.max(0, x)))));
    if (/Pouch/.test(name)) prim.setAttribute('TEXCOORD_0', acc('VEC2', g.uv.map(x => x / 64 + .5)));
    root.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
    console.log(' ', name.padEnd(9), String(g.before).padStart(6), '->', String(g.f.length / 3).padStart(6), 'triangles', String(g.V).padStart(6), 'points');
    points += g.V; tris += g.f.length / 3;
  }
  await doc.transform(
    quantize({pattern: /^(POSITION|NORMAL|TEXCOORD)/, quantizePosition: 14, quantizeNormal: 11, quantizeTexcoord: 12, quantizationVolume: 'scene', cleanup: false}),
    reorder({encoder: MeshoptEncoder, target: 'size'})
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method: EXTMeshoptCompression.EncoderMethod.FILTER});
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder': MeshoptEncoder}), glb = await io.writeBinary(doc);
  writeFileSync(out, glb);
  const kb = n => (n / 1024).toFixed(0) + ' KB';
  console.log('  together', points, 'points', tris, 'triangles;', kb(glb.length) + ',', kb(brotliCompressSync(glb, {params: {[constants.BROTLI_PARAM_QUALITY]: 5}}).length), 'over the wire');
}
await write(OUT, Object.keys(parts));
await write(OUT.replace(/\.glb$/, '-shut.glb'), Object.keys(parts).filter(n => !/_in$|Pouch/.test(n)));
