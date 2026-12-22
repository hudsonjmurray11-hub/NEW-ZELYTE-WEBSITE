// THE PROPS: what a scene is dressed with. The model file, the maps every
// surface shares, and one printed set per flavor, all from assets/3d/.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {readModel} from './tin.js';

// shut: no tin in the scene ever opens, so it does without the insides, the
// pouches and their cloth. onPrint(flavor): one of its maps is in.
export async function fetchProps(renderer, studio, base, {shut = false, onPrint} = {}) {
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8), textures = [];
  await MeshoptDecoder.ready;
  const file = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(base + (shut ? 'tin-shut.glb' : 'tin.glb'));
  function texture(url, set) {
    return file.then(g => g.parser.textureLoader.loadAsync(url)).then(img => {
      const t = img.isTexture ? img : new T.Texture(img);
      t.flipY = false; t.anisotropy = maxAniso; Object.assign(t, set); t.needsUpdate = true;
      textures.push(t); return t;
    });
  }
  const tile = {wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping};
  const grounds = Promise.all([
    texture(base + 'peel.webp', tile).then(t => { studio.uPeel.value = t; }),
    shut || texture(base + 'cloth.webp', tile).then(t => { studio.uCloth.value = t; }),
    texture(base + 'bolt.webp', {generateMipmaps: false, minFilter: T.LinearFilter}).then(t => { studio.uBolt.value = t; })
  ]);
  grounds.catch(() => {});      // if the model itself fails, that error is the one to report
  const model = readModel(await file);

  // A flavor's prints, {flavor}-{part}.webp: the round label and the side
  // label together, the back label (under the tin) on its own. White film
  // until a map is in.
  const blank = new T.DataTexture(new Uint8Array([242, 243, 243, 255]), 1, 1);
  blank.colorSpace = T.SRGBColorSpace; blank.needsUpdate = true;
  const prints = {mint: {}, cherry: {}}, loads = {mint: {}, cherry: {}};
  const load = (f, part) => loads[f][part] || (loads[f][part] = texture(base + f + '-' + part + '.webp', {colorSpace: T.SRGBColorSpace}).then(t => { prints[f][part] = t; onPrint && onPrint(f); }));
  return {
    model, grounds,
    art: (f, part) => prints[f][part] || blank,
    front: f => Promise.all([load(f, 'lid'), load(f, 'wrap')]), back: f => load(f, 'bottom'),
    dispose() { for (const t of textures.concat(blank, studio.uLtc.value, studio.uEnv.value)) { if (t.image && t.image.close) t.image.close(); t.dispose(); } }
  };
}
