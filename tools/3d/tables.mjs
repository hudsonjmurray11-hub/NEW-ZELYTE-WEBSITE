// Writes src/data.js: the numbers the shaders look things up in.
//   LIGHTS  the softboxes, exactly where they stand in the Blender studio (studio/lights.json)
//   ENV     what the tin sees round it, blurred for each finish (studio/env.json; the room is
//           Poly Haven's CC0 studio_small_09)
//   LTC     how each finish spreads the reflection of a softbox: three rows of the table three.js
//           ships (Heitz, Dupuy, Hill and Neubelt, "Real-Time Polygonal-Light Shading with
//           Linearly Transformed Cosines"), at the roughness of varnish, plastic and film
import {RectAreaLightTexturesLib as Lib} from 'three/addons/lights/RectAreaLightTexturesLib.js';
import {DataUtils} from 'three';
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const here = p => fileURLToPath(new URL(p, import.meta.url));
Lib.init();
const A = Lib.LTC_FLOAT_1.image.data, B = Lib.LTC_FLOAT_2.image.data;
const env = JSON.parse(readFileSync(here('studio/env.json'))), lights = JSON.parse(readFileSync(here('studio/lights.json')));
const N = 32, out = new Uint16Array(N * env.rough.length * 2 * 4);
const at = (T, r, y) => {
  const fx = r * 63, fy = y * 63, x0 = Math.min(62, fx | 0), y0 = Math.min(62, fy | 0), u = fx - x0, v = fy - y0;
  return [0, 1, 2, 3].map(k => { const t = (x, y) => T[(y * 64 + x) * 4 + k]; return (t(x0, y0) * (1 - u) + t(x0 + 1, y0) * u) * (1 - v) + (t(x0, y0 + 1) * (1 - u) + t(x0 + 1, y0 + 1) * u) * v; });
};
env.rough.forEach((r, i) => { for (let j = 0; j < N; j++) { const y = j / (N - 1); [at(A, r, y), at(B, r, y)].forEach((t, k) => t.forEach((x, c) => { out[((i * 2 + k) * N + j) * 4 + c] = DataUtils.toHalfFloat(x); })); } });
const b64 = u => Buffer.from(u.buffer).toString('base64');
writeFileSync(here('src/data.js'), `// Written by tables.mjs; do not edit by hand.
export const LIGHTS = ${JSON.stringify(lights)};
export const ENV = ${JSON.stringify({w: env.w, h: env.h, rows: env.rough.length, room: env.sh_room, paper: env.sh_paper, data: env.data})};
export const LTC = {n: ${N}, rows: ${env.rough.length * 2}, data: '${b64(out)}'};
`);
console.log('src/data.js', (readFileSync(here('src/data.js')).length / 1024).toFixed(1), 'KB; varnish table head', at(B, .24, 0).map(x => +x.toFixed(4)));
