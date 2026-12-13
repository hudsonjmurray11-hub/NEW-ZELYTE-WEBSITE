// Packs the 3D kit's two GLBs (kit/zelyte-{mint,cherry}.glb) for the web.
//
// The two kit files hold identical geometry, clips and shared maps and
// differ only in three printed textures. So the site gets:
//
//   assets/3d/tin.glb                  the shared tin: geometry quantized
//                                      (KHR_mesh_quantization) and meshopt-
//                                      compressed (EXT_meshopt_compression),
//                                      both clips, and the shared fabric and
//                                      varnish maps as WebP (EXT_texture_webp).
//   assets/3d/{flavor}-lid.webp        the face label   (Lid_spot_UV)
//   assets/3d/{flavor}-wrap.webp       the side band    (Printed_band)
//   assets/3d/{flavor}-bottom.webp     the back label   (Base_print)
//
// The stage (src/rig.js) puts the printed maps back on per flavor, so a
// flavor change or a mixed stack is a material swap, not a second model.
//
//   node pack.mjs        then   node check.mjs
// Uses the npm packages in tools/3d/node_modules (see README: 3D stage).
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS, EXTMeshoptCompression} from '@gltf-transform/extensions';
import {dedup, prune, quantize, reorder, textureCompress} from '@gltf-transform/functions';
import {MeshoptEncoder} from 'meshoptimizer';
import sharp from 'sharp';
import {writeFileSync, mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const OUT = here('../../assets/3d/');
mkdirSync(OUT, {recursive: true});
await MeshoptEncoder.ready;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder': MeshoptEncoder});

// The printed maps: which material slot, and how to encode. The back label
// is only seen when the tin is turned over, at well under 1024px on screen.
const PRINT = {
  lid:    {material: 'Lid_spot_UV',  quality: 88},
  wrap:   {material: 'Printed_band', quality: 88},
  bottom: {material: 'Base_print',   quality: 84, size: 1024}
};

const report = [];
for (const flavor of ['mint', 'cherry']) {
  const doc = await io.read(here('kit/zelyte-' + flavor + '.glb'));
  for (const [part, spec] of Object.entries(PRINT)) {
    const mat = doc.getRoot().listMaterials().find(m => m.getName() === spec.material);
    const tex = mat && mat.getBaseColorTexture();
    if (!tex || !/-(lid|wrap|bottom)$/.test(tex.getName())) throw Error(flavor + ': no printed map on ' + spec.material);
    let img = sharp(Buffer.from(tex.getImage()));
    if (spec.size) img = img.resize(spec.size, spec.size, {kernel: 'lanczos3'});
    const webp = await img.webp({quality: spec.quality, effort: 6, smartSubsample: true}).toBuffer();
    writeFileSync(OUT + flavor + '-' + part + '.webp', webp);
    report.push([flavor + '-' + part + '.webp', webp.length]);
  }
}

// The shared tin, from the mint file. Its printed maps give way to one 1x1
// white placeholder: the materials keep a map (so the meshes keep their
// UVs through prune and quantize, and the shader is built with a map from
// the start), and the stage swaps in the flavor's real map.
const doc = await io.read(here('kit/zelyte-mint.glb'));
const white = await sharp({create: {width: 1, height: 1, channels: 3, background: '#ffffff'}}).png().toBuffer();
const print = doc.createTexture('print').setImage(white).setMimeType('image/png');
for (const spec of Object.values(PRINT)) {
  doc.getRoot().listMaterials().find(m => m.getName() === spec.material).setBaseColorTexture(print);
}
doc.getRoot().listScenes()[0].setName('ZELYTE');
await doc.transform(
  prune({keepSolidTextures: true}),
  dedup(),
  // Normal maps keep more quality than color. The varnish mask stays a
  // PNG: 6.7 KB, where lossless WebP is 40 KB.
  textureCompress({encoder: sharp, targetFormat: 'webp', slots: /^normalTexture$/, quality: 90, effort: 6}),
  textureCompress({encoder: sharp, targetFormat: 'webp', slots: /^baseColorTexture$/, quality: 86, effort: 6}),
  // 14-bit positions on a 70 mm tin: under 0.005 mm a step.
  quantize({quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 8, cleanup: false}),
  reorder({encoder: MeshoptEncoder, target: 'size'})
);
doc.createExtension(EXTMeshoptCompression).setRequired(true)
  .setEncoderOptions({method: EXTMeshoptCompression.EncoderMethod.FILTER});
const glb = await io.writeBinary(doc);
writeFileSync(OUT + 'tin.glb', glb);
report.unshift(['tin.glb', glb.length]);

for (const [name, bytes] of report) console.log(name.padEnd(20), (bytes / 1024).toFixed(1).padStart(7), 'KB');
