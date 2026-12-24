// THE FILM. A photograph is not one instant at one point: the shutter is
// open a while and the lens is a few millimetres wide. So a frame here is
// several exposures added up, each from a slightly different spot on the
// lens and a slightly different place in the pixel. Edges come out clean
// and whatever is off the focus falls gently soft.
//
// While something moves, a frame gets a few exposures on the quick film:
// four samples a pixel, and on a phone fewer pixels than the screen has
// (stage.js pace picks how many). Once it holds still the fine film takes
// over: every pixel the screen has, one more exposure a frame until the
// picture is done, and then nothing is drawn at all. A device that cannot
// add up half-float pixels stays on the quick film, at full size.
import * as T from 'three';

const TRI = new T.BufferGeometry();
TRI.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const VS = 'in vec3 position; out vec2 q; void main() { q = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const FS = 'precision highp float; uniform sampler2D t; uniform vec4 k; in vec2 q; out vec4 c; void main() { c = texture(t, min(q * k.xy, k.zw)); }';

// Where exposure i sits: in the pixel (-.5 .. .5) and on the lens (unit disc).
export function spot(i) {
  const f = x => x - Math.floor(x);
  const px = f(.5 + i * .7548776662) - .5, py = f(.5 + i * .5698402910) - .5;
  const r = Math.sqrt(f(.37 + i * .6180339887)), a = i * 2.3999632297 + .6;
  return [px, py, r * Math.cos(a), r * Math.sin(a)];
}

export class Film {
  constructor(renderer, msaa = 4) {
    this.r = renderer; this.n = 0; this.msaa = msaa; this.k = 1; this.quick = true;
    const gl = renderer.getContext();
    this.deep = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')) && !Film.plain;
    const mat = (blend) => new T.RawShaderMaterial({glslVersion: T.GLSL3, vertexShader: VS, fragmentShader: FS, uniforms: {t: {value: null}, k: {value: new T.Vector4(1, 1, 1, 1)}}, depthTest: false, depthWrite: false, transparent: blend, blending: blend ? T.CustomBlending : T.NoBlending, blendSrc: T.ConstantAlphaFactor, blendDst: T.OneMinusConstantAlphaFactor, blendSrcAlpha: T.ConstantAlphaFactor, blendDstAlpha: T.OneMinusConstantAlphaFactor});
    this.mix = mat(true); this.out = mat(false);
    this.quad = new T.Mesh(TRI, this.mix); this.quad.frustumCulled = false;
    this.scene = new T.Scene(); this.scene.add(this.quad); this.cam = new T.Camera();
  }
  static plain = false;                // the bench can ask for the plain way
  // w x h: the canvas. most: the quick film's size at its largest, as a share of that.
  size(w, h, most = 1) {
    if (this.w === w && this.h === h && this.most === most) return;
    this.free();
    if (!this.deep) most = 1;
    this.w = w; this.h = h; this.most = most; this.k = Math.min(this.k, most); this.n = 0;
    const o = {depthBuffer: true, stencilBuffer: false, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter};
    this.fast = new T.WebGLRenderTarget(Math.ceil(w * most), Math.ceil(h * most), Object.assign({}, o, {samples: this.msaa}));
    if (!this.deep) return;
    this.fine = new T.WebGLRenderTarget(w, h, o);
    this.sum = new T.WebGLRenderTarget(w, h, Object.assign({}, o, {type: T.HalfFloatType, depthBuffer: false}));
  }
  // The size of what is being exposed, in pixels.
  get px() { const q = this.quick && this.deep; return q ? [Math.round(this.w * this.k), Math.round(this.h * this.k)] : [this.w, this.h]; }
  start(quick) { this.n = 0; this.quick = quick || !this.deep; }
  // One more exposure of the scene.
  add(scene, camera) {
    const r = this.r, to = this.quick ? this.fast : this.fine, [w, h] = this.px;
    to.viewport.set(0, 0, w, h); r.setRenderTarget(to); r.clear(); r.render(scene, camera);
    if (!this.deep) { this.n = 1e3; return; }
    this.n++;
    this.part(this.mix, to, w, h); this.mix.blendAlpha = 1 / this.n;
    this.sum.viewport.set(0, 0, w, h); r.setRenderTarget(this.sum); r.render(this.scene, this.cam);
  }
  // Draw the scene in a corner of the quick film that is never shown: its
  // shapes, maps and shaders are then on the graphics card before they are
  // needed, and the move that first shows them does not stumble.
  warm(scene, camera) {
    this.fast.viewport.set(0, 0, 8, 8); this.r.setRenderTarget(this.fast); this.r.clear(); this.r.render(scene, camera);
  }
  // Take the first w x h pixels of a target.
  part(m, t, w, h) {
    m.uniforms.t.value = t.texture; m.uniforms.k.value.set(w / t.width, h / t.height, (w - .5) / t.width, (h - .5) / t.height); this.quad.material = m;
  }
  show() {
    const [w, h] = this.px; this.part(this.out, this.deep ? this.sum : this.fast, w, h);
    this.r.setRenderTarget(null); this.r.render(this.scene, this.cam);
  }
  free() { for (const k of ['fast', 'fine', 'sum']) if (this[k]) { this[k].dispose(); this[k] = null; } }
  dispose() { this.free(); this.mix.dispose(); this.out.dispose(); }
}
