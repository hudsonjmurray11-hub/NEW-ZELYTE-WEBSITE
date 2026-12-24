// Checks what the page ships for its tin, without a browser: the model's
// parts, size and pouches, that the take runs the same forwards and
// backwards, that every picture is there at its size, that the committed
// bundle is what src/ builds to, and that nothing has grown too heavy.
//
//   node check.mjs
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {build} from 'esbuild';
import sharp from 'sharp';
import {readFileSync as read, statSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {fileURLToPath} from 'node:url';
import {readModel, makeTin, act, TIN} from './src/tin.js';
import {makeStudio} from './src/studio.js';

const here = p => fileURLToPath(new URL(p, import.meta.url)), SITE = '../../assets/', KB = f => statSync(here(SITE + f)).size / 1024;
globalThis.self = globalThis;
await MeshoptDecoder.ready;
const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(new Uint8Array(read(here(SITE + '3d/tin.glb'))).buffer, '');

/* The parts, and how large the shut tin is. */
const model = readModel(gltf), {geo, dq} = model, tris = n => geo[n].index.count / 3;
const names = ['Lid', 'Lid_in', 'Front', 'Band_top', 'Base', 'Base_in', 'Band_low', 'Back', 'Pouches', 'Pouch'];
for (const n of names) assert(geo[n] && tris(n) > 100, n + ' is missing');
const at = (g, i, v) => v.fromBufferAttribute(g.attributes.position, i).multiplyScalar(dq.w).add(new T.Vector3(dq.x, dq.y, dq.z));
const box = new T.Box3(), v = new T.Vector3();
for (const n of ['Lid', 'Front', 'Band_top', 'Base', 'Band_low', 'Back']) for (let i = 0; i < geo[n].attributes.position.count; i++) box.expandByPoint(at(geo[n], i, v));
const s = box.getSize(new T.Vector3());
assert(Math.abs(s.x - 2 * TIN.r) < .6 && Math.abs(s.z - 2 * TIN.r) < .6 && Math.abs(s.y - TIN.h) < .4, 'the tin is ' + s.toArray().map(x => x.toFixed(2)));

/* The homepage's model is the same tin, less its insides. */
const shut = readModel(await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(new Uint8Array(read(here(SITE + '3d/tin-shut.glb'))).buffer, ''));
for (const n of names) if (/_in$|Pouch/.test(n)) assert(!shut.geo[n], 'tin-shut.glb has ' + n); else assert.equal(shut.geo[n].index.count / 3, tris(n), 'tin-shut.glb is not the same tin: ' + n);

/* 18 pouches: 17 in the pile, one that comes out. Pieces that share no corner. */
const g = geo.Pouches, up = Array.from({length: g.attributes.position.count}, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, same = new Map();
for (let i = 0; i < up.length; i++) { const k = at(g, i, v).toArray().map(x => x.toFixed(3)).join(); if (same.has(k)) up[root(i)] = root(same.get(k)); else same.set(k, i); }
for (let i = 0, a = g.index.array; i < a.length; i += 3) { up[root(a[i])] = root(a[i + 1]); up[root(a[i + 1])] = root(a[i + 2]); }
const pieces = new Set(up.map((_, i) => root(i))).size;
assert.equal(pieces + 1, 18, 'pouches: ' + pieces + ' in the pile and one lifted');

/* The take: 201 steps on, then back, landing on the same frames. */
const tin = makeTin(model, makeStudio(), () => null, true), pose = new T.Group(), set = new T.Group(), path = [];
const frame = i => { act(tin, pose, set, i / 100); const b = tin.body; return [b.lid.g, b.base.g, b.pouch.g].flatMap(o => [...o.position.toArray(), ...o.quaternion.toArray(), +o.visible]).concat(pose.rotation.toArray().slice(0, 3), set.position.toArray()); };
for (let i = 0; i <= 200; i++) { path.push(frame(i)); assert(path[i].every(Number.isFinite), 'frame ' + i); }
for (let i = 200; i >= 0; i--) assert.deepEqual(frame(i), path[i], 'backwards at ' + i);
frame(0); assert(tin.up === 0 && !tin.body.pouch.g.visible, 'shut at 00:00');
frame(200); assert(!tin.body.lid.g.visible && !tin.body.base.g.visible && tin.body.pouch.g.visible, 'one pouch at 10:00');

/* Every picture, at its size. */
const both = f => ['mint', 'cherry'].map(x => f.replace('*', x));
const pictures = [[1200, 1200, ['poster-*', 'open-*', 'pouch-*'].flatMap(both).map(f => '3d/' + f)], [1800, 1350, both('img/shop-use-*')], [1000, 750, both('img/shop-use-*-s')], [1800, 1101, ['img/shop-pouch']], [1000, 612, ['img/shop-pouch-s']],
  ...[...read(here('../../index.html'), 'utf8').matchAll(/<img[^>]*data-tin=[^>]*src="assets\/(img\/[\w-]+)\.webp"/g)].flatMap(m => [[990, 1012, [m[1]]], [405, 414, [m[1] + '-s']]])];
assert.equal(pictures.length, 5 + 6, 'the homepage has three tins');
for (const [w, h, files] of pictures) for (const f of files) { const m = await sharp(here(SITE + f + '.webp')).metadata(); assert(m.width === w && m.height === h, f + ' is ' + m.width + 'x' + m.height); }
const maps = ['mint', 'cherry'].flatMap(f => ['lid', 'wrap', 'bottom'].map(p => '3d/' + f + '-' + p + '.webp')).concat(['bolt', 'cloth', 'peel'].map(f => '3d/' + f + '.webp'));
for (const f of maps) assert((await sharp(here(SITE + f)).metadata()).width >= 256, f);

/* The bundle is what src/ builds to. */
const fresh = await build({entryPoints: [here('src/index.js')], bundle: true, minify: true, format: 'esm', target: 'es2020', legalComments: 'inline', write: false, banner: {js: '/* ZELYTE 3D stage. Built from tools/3d/src by tools/3d/build.mjs; do not edit by hand. */'}});
assert(fresh.outputFiles[0].text === read(here(SITE + '3d/zelyte-3d.js'), 'utf8'), 'assets/3d/zelyte-3d.js is out of date: node build.mjs');

/* Weight. */
const most = {'3d/tin.glb': 640, '3d/tin-shut.glb': 240, '3d/zelyte-3d.js': 760, '3d/poster-mint.webp': 80, '3d/poster-cherry.webp': 80};
for (const f in most) assert(KB(f) <= most[f], f + ' is ' + KB(f).toFixed(0) + ' KB');
console.log('tin', s.toArray().map(x => x.toFixed(1)).join(' x '), 'mm;', pieces + 1, 'pouches;', names.filter(n => !/_in$|Pouch/.test(n)).reduce((a, n) => a + tris(n), 0), 'triangles shut,', names.reduce((a, n) => a + tris(n), 0), 'open');
console.log('tin.glb', KB('3d/tin.glb').toFixed(0), 'KB; tin-shut.glb', KB('3d/tin-shut.glb').toFixed(0), 'KB; maps', maps.reduce((a, f) => a + KB(f), 0).toFixed(0), 'KB; the take, the pictures and the bundle: ok');
