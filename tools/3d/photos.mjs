// The product page's photographs: turns the renders of model/photos.py into
// the WebP files in assets/img/.
//
//   node photos.mjs [folder with pouch.png, use-mint.png, use-cherry.png]
//
// Each comes in two widths, 1800 for large and sharp screens and 1000 for
// phones. The pouch has a clear background; its soft shadow is drawn into
// the picture here, so the page has no filter to run. A picture that has not
// been rendered keeps the file it has.
//
// The open tin is saved finer than the rest: at quality 80 the long soft
// shadow on the dark table broke up into squares.
import sharp from 'sharp';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const IN = (process.argv[2] || here('model/work')).replace(/\/?$/, '/'), OUT = here('../../assets/img/');
const save = async (img, name, w, o) => {
  const i = await sharp(await img.toBuffer()).resize({width: w, kernel: 'lanczos3'}).webp(Object.assign({effort: 6, smartSubsample: true}, o)).toFile(OUT + name);
  console.log(name.padEnd(24), i.width + 'x' + i.height, (i.size / 1024).toFixed(0).padStart(4), 'KB');
};

const have = f => existsSync(IN + f) || void console.log(f.padEnd(24), 'not rendered, left alone');

for (const f of ['mint', 'cherry']) if (have('use-' + f + '.png')) for (const [s, w] of [['', 1800], ['-s', 1000]])
  await save(sharp(IN + 'use-' + f + '.png').removeAlpha().png(), 'shop-use-' + f + s + '.webp', w, {quality: 93});

if (!have('pouch.png')) process.exit();

// Room below and to the right, so the shadow ends inside the picture.
const MORE = {r: 60, b: 130};
const {width: W, height: H} = await sharp(IN + 'pouch.png').metadata();
// The shadow is the pouch's own outline, moved away from the key light and blurred: near and dark, far and faint.
const shade = async (dx, dy, blur, a) => {
  const m = await sharp(IN + 'pouch.png').extractChannel(3).blur(blur).linear(a, 0).raw().toBuffer();
  const w = W + MORE.r, h = H + MORE.b, rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = x - dx, v = y - dy; if (u >= 0 && v >= 0 && u < W && v < H) rgba[(y * w + x) * 4 + 3] = m[v * W + u]; }
  return {input: rgba, left: 0, top: 0, raw: {width: w, height: h, channels: 4}};
};
const pouch = sharp({create: {width: W + MORE.r, height: H + MORE.b, channels: 4, background: {r: 0, g: 0, b: 0, alpha: 0}}})
  .composite([await shade(44, 96, 46, .40), await shade(16, 34, 16, .22), {input: IN + 'pouch.png', left: 0, top: 0}]).png();
for (const [s, w] of [['', 1800], ['-s', 1000]]) await save(pouch, 'shop-pouch' + s + '.webp', w, {quality: 80, alphaQuality: 90});
