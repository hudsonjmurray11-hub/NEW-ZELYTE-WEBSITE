// The printed labels and the surface maps, from the masters in art/ to the
// WebP files the stage loads.
//
//   node maps.mjs [folder]      default ../../assets/3d/
//
// art/{mint,cherry}-{front,side,back}.webp are lossless pictures of the
// label file (ZELYTE_LABELS_v16.pdf): the two 60 mm round labels at 4096 px
// and the 230 x 18 mm side label at 8192 px. bolt.png is the distance to
// the bolt's outline, for its varnish; cloth.webp and peel.webp are the
// pouch cloth and the faint ripple of film and moulded plastic
// (model/surfaces.py).
//
// The sizes follow the closest the lens ever gets: a round label is never
// wider than about 1050 px on screen, except its small print underneath.
import sharp from 'sharp';
import {writeFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const OUT = process.argv[2] ? process.argv[2].replace(/\/?$/, '/') : here('../../assets/3d/');
mkdirSync(OUT, {recursive: true});
const jobs = [
  ['peel', 'peel.webp', [256, 256], {quality: 74}],
  ['cloth', 'cloth.webp', [512, 512], {quality: 72}],
  ['bolt', 'bolt.png', null, {lossless: true}]
];
for (const f of ['mint', 'cherry']) jobs.push(
  [f + '-lid', f + '-front.webp', [1536, 1536], {quality: 88}],
  [f + '-wrap', f + '-side.webp', [4096, 320], {quality: 88}],
  [f + '-bottom', f + '-back.webp', [1280, 1280], {quality: 82}]
);
await Promise.all(jobs.map(async ([name, src, size, o]) => {
  let i = sharp(here('art/' + src)); if (name !== 'bolt') i = i.removeAlpha();
  if (size) i = i.resize(...size, {kernel: 'lanczos3', fit: 'fill'});
  const b = await i.webp(Object.assign({effort: 6, smartSubsample: true}, o)).toBuffer();
  writeFileSync(OUT + name + '.webp', b); console.log(name.padEnd(14), (b.length / 1024).toFixed(0).padStart(4), 'KB');
}));
