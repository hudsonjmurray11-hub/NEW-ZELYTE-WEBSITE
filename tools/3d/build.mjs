// Bundles src/ (and the parts of three.js it uses) into
// assets/3d/zelyte-3d.js: one minified ES module, three.js's MIT notice
// kept in it. The site has no build step, so the bundle is committed:
// run this after editing anything in src/.
//
//   node build.mjs          writes assets/3d/zelyte-3d.js
//   node build.mjs out      writes out/zelyte-3d.js, for the bench (dev.html?out)
import {build} from 'esbuild';
import {statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const out = here(process.argv[2] === 'out' ? 'out/zelyte-3d.js' : '../../assets/3d/zelyte-3d.js');
await build({
  entryPoints: [here('src/index.js')],
  outfile: out,
  bundle: true, minify: true, format: 'esm', target: 'es2020',
  legalComments: 'inline',
  banner: {js: '/* ZELYTE 3D stage. Built from tools/3d/src by tools/3d/build.mjs; do not edit by hand. */'}
});
console.log('zelyte-3d.js', (statSync(out).size / 1024).toFixed(1), 'KB');
