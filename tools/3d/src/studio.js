// THE STUDIO: six softboxes, a paper backdrop and a real room, and the
// four finishes that stand in their light (moulded plastic, printed film,
// the bolt's spot varnish, pouch cloth).
//
// Soft light. Every point of the model carries nine numbers, worked out
// once in Blender's path tracer: how it answers light from each direction,
// with its own shadows, the light bouncing round inside the tin and the
// light soaking through the plastic already in them. Here each softbox is
// a cone of light turned into the point's own frame, so the shading stays
// right while the tin turns, falls off across the label the way a box
// close by does, and costs nothing per pixel.
//
// Shine. The same softboxes are reflected as the rectangles they are
// (linearly transformed cosines, the table three.js ships), blurred by
// each finish's own roughness. That is what makes the sheen slide across
// the bolt when the tin turns.
//
// Everything is in millimetres; the page's axes: x right, y up, z to the lens.
import * as T from 'three';
import {LIGHTS, ENV, LTC} from './data.js';

export const NL = LIGHTS.length;

function half(b64, w, h) {
  const s = atob(b64), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  const t = new T.DataTexture(new Uint16Array(u.buffer), w, h, T.RGBAFormat, T.HalfFloatType);
  t.minFilter = t.magFilter = T.LinearFilter;
  t.wrapS = T.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/* ---- Light from all round, as nine numbers. --------------------------- */
// c + v.d + d'Md for each colour, from the room and from white paper.
function poly(sh) {
  return {
    c: sh[0], v: [.488603 * sh[3], .488603 * sh[1], .488603 * sh[2]],
    xx: -.315392 * sh[6] + .546274 * sh[8], yy: -.315392 * sh[6] - .546274 * sh[8], zz: .630784 * sh[6],
    xy: .546274 * sh[4], yz: .546274 * sh[5], xz: .546274 * sh[7]
  };
}
const ROOM = [0, 1, 2].map(k => poly(ENV.room.map(r => r[k]))), PAPER = poly(ENV.paper);

// The surroundings as a body sees them: turned into its own frame by m
// (its world matrix), in the basis the model's numbers are kept in (pole
// along the tin's axis). paper is the stage colour.
export function surround(out, m, paper, room) {
  const e = m.elements, s = 1 / Math.hypot(e[0], e[1], e[2]);
  const X = [e[0] * s, e[1] * s, e[2] * s], Y = [e[4] * s, e[5] * s, e[6] * s], Z = [e[8] * s, e[9] * s, e[10] * s];
  const pc = [paper.r, paper.g, paper.b];
  for (let k = 0; k < 3; k++) {
    const a = ROOM[k], f = f => f(a) * room + f(PAPER) * pc[k];
    const v = [f(p => p.v[0]), f(p => p.v[1]), f(p => p.v[2])];
    const xx = f(p => p.xx), yy = f(p => p.yy), zz = f(p => p.zz), xy = f(p => p.xy), yz = f(p => p.yz), xz = f(p => p.xz);
    const dot = q => v[0] * q[0] + v[1] * q[1] + v[2] * q[2];
    const quad = (p, q) => p[0] * (xx * q[0] + xy * q[1] + xz * q[2]) + p[1] * (xy * q[0] + yy * q[1] + yz * q[2]) + p[2] * (xz * q[0] + yz * q[1] + zz * q[2]);
    const n = [f(p => p.c), dot(Y) / .488603, dot(X) / .488603, dot(Z) / .488603, quad(Y, Y) / .630784, quad(X, Y) / .546274, quad(Y, Z) / .546274, (quad(X, X) - quad(Z, Z)) / 1.092548, quad(X, Z) / .546274];
    for (let i = 0; i < 9; i++) out[i].setComponent(k, n[i]);
  }
}

/* ---- What every finish shares. ---------------------------------------- */
export function makeStudio() {
  const v3 = a => new T.Vector3(...a);
  const share = {
    uLp: {value: LIGHTS.map(l => v3(l.c))},
    uLu: {value: LIGHTS.map(l => v3(l.u))},
    uLv: {value: LIGHTS.map(l => v3(l.v))},
    uLn: {value: LIGHTS.map(l => v3(l.n))},
    uLc: {value: LIGHTS.map(l => v3(l.rgb))},
    uLa: {value: LIGHTS.map(l => 4 * v3(l.u).length() * v3(l.v).length() / Math.PI)},   // the radius squared of the disc as big as the box
    uLtc: {value: half(LTC.data, LTC.n, LTC.rows)},
    uEnv: {value: half(ENV.data, ENV.w, ENV.h * ENV.rows)},
    uPeel: {value: null}, uCloth: {value: null}, uBolt: {value: null},
    uPaper: {value: new T.Color(0, 0, 0)},
    uRoom: {value: .06},
    uEv: {value: 1}
  };
  share.uLtc.value.wrapS = T.ClampToEdgeWrapping;
  return share;
}

// Stand a softbox somewhere else, turned to face the tin as they all do.
const Z = new T.Vector3(0, 0, 1);
export const LAMP = name => LIGHTS.findIndex(l => l.name === name);
export const lamp = name => new T.Vector3(...LIGHTS[LAMP(name)].c);
export function place(share, name, c) {
  const i = LAMP(name), {u, v} = LIGHTS[i], n = share.uLn.value[i].copy(c).negate().normalize();
  share.uLp.value[i].copy(c);
  share.uLu.value[i].crossVectors(Z, n).normalize();
  share.uLv.value[i].crossVectors(n, share.uLu.value[i]).multiplyScalar(Math.hypot(...v));
  share.uLu.value[i].multiplyScalar(Math.hypot(...u));
}

/* ---- Shaders ---------------------------------------------------------- */
const HEAD = /* glsl */`
precision highp float;
precision highp int;
#define NL ${NL}
uniform vec3 uLp[NL], uLu[NL], uLv[NL], uLn[NL], uLc[NL];
`;

const VERT = HEAD + /* glsl */`
uniform mat4 modelMatrix, viewMatrix, projectionMatrix;
uniform vec4 uDq;                       // how the file packs positions: offset, step
uniform float uLa[NL];
uniform vec3 uRig; uniform float uRigS; // this subject's spot in the studio
uniform vec3 uSh[9];
uniform float uShut, uIn;
uniform vec4 uCap; uniform vec3 uCapN; uniform float uCapOn;   // the lifted lid: centre and radius, axis
uniform vec2 uNear;                     // mm to the tin stacked on this one, and to the one (or the floor) under it
in vec3 position, normal;
in vec2 uv;
in vec4 _t0, _t1, _t2;
out vec3 vP, vM;
out vec2 vUv;
// Which way it faces and how it is lit are read on the surface itself
// (centroid). Along an outline the middle of a pixel can lie just past the
// last triangle; read there, a moving tin's rims broke into beads.
centroid out vec3 vN, vE, vD;
centroid out float vA, vS;
// How much of a round light (seen from P, centre L, radius r) the lid leaves open.
float cap(vec3 P, vec3 L, float r) {
  vec3 d = L - P; float dn = dot(d, uCapN), t = dot(uCap.xyz - P, uCapN) / (abs(dn) < 1e-4 ? 1e-4 : dn);
  if (t <= 0. || t >= 1.) return 1.;
  float q = length(P + d * t - uCap.xyz), p = max(r * t, .05), R = uCap.w;
  return 1. - min(1., R * R / (p * p)) * (1. - smoothstep(abs(R - p), R + p, q));
}
void main() {
  vec3 p = position * uDq.w + uDq.xyz;
  vec4 w = modelMatrix * vec4(p, 1.);
  mat3 B = mat3(modelMatrix); B /= length(B[0]);
  vN = B * normal; vM = p; vUv = uv;
  // The nine numbers, turned from the point's own direction to the tin's.
#ifdef ROUND
  float r = length(p.xz); vec2 a = r > .05 ? p.xz / r : vec2(1., 0.);
#else
  vec2 a = vec2(1., 0.);
#endif
  vec2 b = vec2(a.x * a.x - a.y * a.y, 2. * a.x * a.y);
  vec4 t0 = _t0 * vec4(.16, .34, .34, .34) + vec4(.16, 0., 0., 0.), t1 = _t1 * vec4(.19, .17, .17, .17); float t8 = _t2.x * .10;
  float A1 = t0.y, A2 = t1.x;
  vec2 L1 = vec2(t0.z * a.x - t0.w * a.y, t0.z * a.y + t0.w * a.x), L2 = vec2(t1.y * a.x - t1.z * a.y, t1.y * a.y + t1.z * a.x), L3 = vec2(t1.w * b.x - t8 * b.y, t1.w * b.y + t8 * b.x);
  float shut = mix(1., _t2.y * .63 + .63, uShut) * mix(1., _t2.z * .63 + .63, uIn);
#ifdef ROUND
  // Another tin close by shuts out the light along the crease.
  vec2 gap = vec2(25. - p.y, p.y) + uNear + 1.6 * max(r - 33., 0.);
  shut *= (1. - .5 * (1. + normal.y) * exp(-gap.x * .42)) * (1. - .5 * (1. - normal.y) * exp(-gap.y * .42));
#endif
  // The room and the paper.
  vec3 E = uSh[0] * t0.x + uSh[1] * A1 + uSh[2] * L1.x + uSh[3] * L1.y + uSh[4] * A2 + uSh[5] * L2.x + uSh[6] * L2.y + uSh[7] * L3.x + uSh[8] * L3.y;
  float up = 1.;
  if (uCapOn > 0.) { up = mix(1., cap(w.xyz, w.xyz + uCapN * 400., 330.), uCapOn); E *= up; }
  // The softboxes.
  vec3 P = (w.xyz - uRig) * uRigS, D = vec3(0.); float open = 0., all = 0.;
  for (int i = 0; i < NL; i++) {
    vec3 L = uLp[i] - P; float d2 = dot(L, L); vec3 l = L * inversesqrt(d2);
    float r2 = uLa[i] * max(-dot(l, uLn[i]), 0.), c2 = d2 / (d2 + r2), c = sqrt(c2), s2 = 1. - c2;
    vec3 o = l * B;
    float e = 1.772454 * (1. - c) * t0.x + 1.534990 * s2 * (A1 * o.y + L1.x * o.x + L1.y * o.z)
      + 3.141593 * c * s2 * (A2 * .315392 * (3. * o.y * o.y - 1.) + 1.092548 * (L2.x * o.x * o.y + L2.y * o.y * o.z + L3.y * o.x * o.z) + .546274 * L3.x * (o.x * o.x - o.z * o.z));
    e = max(e, 0.) * .9666;
    float g = e * uLc[i].g, k = 1.;
    if (uCapOn > 0.) k = mix(1., cap(w.xyz, uLp[i] / uRigS + uRig, sqrt(uLa[i]) / uRigS), uCapOn);
    E += uLc[i] * e * k; D += l * g * k; open += g * k; all += g;
  }
  vE = max(E, 0.) * shut; vP = P; vD = D / max(all, 1e-4);
  vA = min(t0.x * 3.5449 * shut, 1.) * up; vS = open / max(all, 1e-4);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = HEAD + /* glsl */`
uniform vec3 uEye;                      // the lens, from this subject's spot
uniform sampler2D uLtc, uEnv, uPeel, uCloth, uMap, uBolt;
uniform vec3 uPaper; uniform float uRoom, uEv;
in vec3 vP, vM;
in vec2 vUv;
centroid in vec3 vN, vE, vD;
centroid in float vA, vS;
out vec4 frag;

vec3 edge(vec3 a, vec3 b) {
  float x = dot(a, b), y = abs(x), p = .8543985 + (.4965155 + .0145206 * y) * y, q = 3.4175940 + (4.1616724 + y) * y, v = p / q;
  return cross(a, b) * (x > 0. ? v : .5 * inversesqrt(max(1. - x * x, 1e-7)) - v);
}
vec4 ltc(float row, float y) { return texture(uLtc, vec2((y * 31. + .5) / 32., (row + .5) / 6.)); }
// The studio in a surface: N its normal, V to the lens, rough 0 varnish, 1
// plastic, 2 film, f0 its reflectance head on. Returns shine; k is what is
// left for the colour under it.
vec3 shine(vec3 N, vec3 V, float rough, float f0, float open, out float k) {
  float nv = clamp(dot(N, V), .02, 1.), y = sqrt(1. - nv), r0 = floor(rough), f = rough - r0;
  vec4 m = ltc(r0 * 2., y), t = ltc(r0 * 2. + 1., y);
  if (f > .001) { m = mix(m, ltc(r0 * 2. + 2., y), f); t = mix(t, ltc(r0 * 2. + 3., y), f); }
  vec3 X = normalize(V - N * dot(V, N)), Y = -cross(N, X);
  mat3 M = mat3(vec3(m.x, 0., m.y), vec3(0., 1., 0.), vec3(m.z, 0., m.w)) * transpose(mat3(X, Y, N));
  vec3 R = reflect(-V, N), S = vec3(0.);
  for (int i = 0; i < NL; i++) {
    vec3 L = uLp[i] - vP; float h = dot(L, uLn[i]);
    if (h >= 0.) continue;
    vec3 C = M * L, U = M * uLu[i], W = M * uLv[i];
    vec3 a = normalize(C - U - W), b = normalize(C + U - W), c = normalize(C + U + W), d = normalize(C - U + W);
    vec3 F = edge(a, b) + edge(b, c) + edge(c, d) + edge(d, a);
    float l = length(F), e = max((l * l + F.z) / (l + 1.), 0.);
    // A softbox is brighter in the middle.
    float rn = dot(R, uLn[i]);
    if (rn < -.02) { vec3 Q = R * (h / rn) - L; vec2 q = vec2(dot(Q, uLu[i]) / dot(uLu[i], uLu[i]), dot(Q, uLv[i]) / dot(uLv[i], uLv[i])) * .5; e *= mix(1.35, .65, smoothstep(0., .72, length(q)) * (1. - rough * .18)); } else e *= .8;
    S += uLc[i] * e;
  }
  S *= vS;
  vec2 g = vec2(atan(R.x, -R.z) * .1591549 + .5, clamp(acos(clamp(R.y, -1., 1.)) * .3183099, .021, .979));
  vec4 n = texture(uEnv, vec2(g.x, (r0 + g.y) / 3.));
  if (f > .001) n = mix(n, texture(uEnv, vec2(g.x, (r0 + 1. + g.y) / 3.)), f);
  S += n.rgb * uRoom + n.a * uPaper;
  float s = f0 * t.x + (1. - f0) * t.y, w = clamp(pow(nv + open, exp2(-16. * (.12 + rough * .12) - 1.)) - 1. + open, 0., 1.);
  k = 1. - s;
  return S * s * w;
}
// Khronos PBR Neutral: colours stay true, highlights roll off.
vec3 tone(vec3 c) {
  float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o;
  float p = max(c.r, max(c.g, c.b)); if (p < .76) return c;
  float d = .24, n = 1. - d * d / (p + d - .76); c *= n / p;
  return mix(vec3(n), c, 1. / (.15 * (p - n) + 1.));
}
vec3 srgb(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
void show(vec3 c) { frag = vec4(srgb(tone(c * uEv)) + (grain(gl_FragCoord.xy) - .5) / 255., 1.); }
// Where the surface curves away inside one pixel (a rim's tight edge), its
// highlight is thinner than the pixel and would break into dashes as the
// tin moves. There the finish is taken as rougher: the same light, spread.
float soften(vec3 N, float rough) { vec3 a = dFdx(N), b = dFdy(N); return min(rough + 3. * min(dot(a, a) + dot(b, b), 1.), 2.); }
// Ink stays ink. A softbox caught head on by a smooth print is many times
// brighter than white, and would wipe the print out; a camera's film rolls
// such light off. top is the most a glare may add.
vec3 roll(vec3 s, float top) { return s / (1. + max(s.r, max(s.g, s.b)) / top); }
vec2 peel(vec2 p) { return (texture(uPeel, p).rg - .5) * vec2(.24, -.24); }
// The surface's own two directions along a map, from how it runs across the screen.
void along(vec2 q, vec3 N, out vec3 X, out vec3 Y) {
  vec3 a = dFdx(vP), b = dFdy(vP); vec2 u = dFdx(q), v = dFdy(q);
  vec3 r = cross(b, N), s = cross(N, a); X = r * u.x + s * v.x; Y = r * u.y + s * v.y;
  float m = inversesqrt(max(max(dot(X, X), dot(Y, Y)), 1e-12)); X *= m; Y *= m;
}
`;

// Moulded polypropylene.
const PLASTIC = FRAG + /* glsl */`
void main() {
  vec3 N = normalize(vN), V = normalize(uEye - vP), w = abs(N); w *= w; w /= w.x + w.y + w.z;
  vec2 g = peel(vM.zy / 7.) * w.x + peel(vM.xz / 7.) * w.y + peel(vM.xy / 7.) * w.z;
  N = normalize(N + (abs(N.y) < .9 ? normalize(cross(N, vec3(0., 1., 0.))) : vec3(1., 0., 0.)) * g.x * .10 + vec3(0., g.y * .10, 0.));
  float k; vec3 s = shine(N, V, soften(normalize(vN), 1.), .0387, vA, k);
  show(vec3(.884, .884, .876) * vE * k + s);
}`;

// Printed film: the round labels and the side label.
const FILM = FRAG + /* glsl */`
void main() {
  vec3 N = normalize(vN), V = normalize(uEye - vP), c = texture(uMap, vec2(vUv.x, 1. - vUv.y)).rgb, X, Y;
  float rough = 2., f0 = .035, satin = 0.;
#ifdef SIDE
  if (!gl_FrontFacing) { N = -N; c = vec3(.86); }
  vec2 q = vec2(vUv.x * 230., vUv.y * 18.);
#else
  vec2 q = (vUv - .5) * 60.;
#endif
  along(q, N, X, Y);
  vec2 g = peel(q / 30.) * .10 + peel(q / 12.) * .05;       // film never lies dead flat
#ifdef BOLT
  // Spot varnish: matte with a sheen, smoother than the film round it, and a soft raised edge.
  vec2 b = vec2((q.x + 12.) / 24., (22.7 - q.y) / 30.5);
  if (b.x > 0. && b.x < 1. && b.y > 0. && b.y < 1.) {
    float d = (texture(uBolt, b).r - .5) * 1.6, w = max(fwidth(d), .015), in_ = smoothstep(-w, w, d);
    if (in_ > 0.) {
      vec2 e = vec2(1.6 / 384., 1.6 / 488.);
      vec2 slope = vec2(texture(uBolt, b + vec2(e.x, 0.)).r - texture(uBolt, b - vec2(e.x, 0.)).r, texture(uBolt, b - vec2(0., e.y)).r - texture(uBolt, b + vec2(0., e.y)).r) / .125;
      g = g * mix(1., .19, in_) + (peel(q.yx / 3.1) * .02 - slope * .05 * smoothstep(.24, .0, d)) * in_;
      rough = mix(2., 0., in_); f0 = mix(.035, .074, in_); satin = in_;
    }
  }
#endif
  N = normalize(N + X * g.x + Y * g.y);
  float k; vec3 s = shine(N, V, rough, f0, vA, k);
  // The darker the ink, the less glare it can carry and still be read. The
  // bolt carries more, and its sheen keeps some of the ink's own colour.
  float ink = dot(c, vec3(.2126, .7152, .0722));
  s = roll(s, mix(mix(.10, .20, satin), .62, smoothstep(0., .8, ink))) * mix(vec3(1.), c / max(max(c.r, max(c.g, c.b)), .04), .34 * satin);
  show(c * vE * k + s);
}`;

// The pouch: nonwoven cloth, with the pressed seam down one face and the
// two flat, smoother seals.
const CLOTH = FRAG + /* glsl */`
void main() {
  vec3 N = normalize(vN), V = normalize(uEye - vP), X, Y;
  vec2 q = (vUv - .5) * 64.; float face = sign(q.y); q.y = abs(q.y) - 20.;
  along(q * vec2(1., face), N, X, Y);
  vec3 t = texture(uCloth, q / 12. + face * .37).rgb, u = texture(uCloth, q.yx / 5.3 + .21).rgb;
  float seal = smoothstep(14.55, 14.85, abs(q.x)), px = fwidth(q.x);
  vec2 g = (vec2(t.r - .5, .5 - t.g) * 1.8 + vec2(.5 - u.g, u.r - .5) * .9 * smoothstep(.25, .06, px)) * mix(1.25, .55, seal);
  float shade = mix(1., mix(t.b / .82, 1., seal * .5), .85);
  // The seals are pressed between ribbed jaws.
  float rib = sin(q.y * 6.2832 / .95); g.y += rib * .10 * seal * smoothstep(.5, .15, px); shade *= 1. + rib * .02 * seal;
  // The lengthwise seam: a 5 mm strip pressed with small diamonds.
  if (face < 0.) {
    float in_ = smoothstep(2.65, 2.45, abs(q.y)) * (1. - seal);
    vec2 d = vec2(q.x + q.y, q.x - q.y) / .92, f = abs(fract(d) - .5), r = sign(fract(d) - .5) * smoothstep(.5, .32, f) * smoothstep(.12, .30, f);
    float lod = smoothstep(.42, .16, px);
    g += vec2(r.x + r.y, r.x - r.y) * .16 * in_ * lod; shade *= 1. - in_ * .05 * smoothstep(.30, .5, max(f.x, f.y)) * lod;
    g.y -= sign(q.y) * .22 * smoothstep(.22, .0, abs(abs(q.y) - 2.55)) * (1. - seal);
  }
  vec3 M = normalize(N + X * g.x + Y * g.y * face);
  float nv = clamp(dot(N, V), 0., 1.);
  vec3 E = vE * max(1. + 1.15 * (dot(M, vD) - dot(N, vD)), .15);
  vec3 c = vec3(.872, .868, .855) * shade;
  float k; vec3 s = shine(M, V, 2., mix(.018, .035, seal), vA, k);
  // Loose fibres catch the light along the outline.
  show(c * E * (1. + .22 * pow(1. - nv, 3.)) + s * mix(.5, 1., seal));
}`;

// kind: plastic | front | side | back | cloth. body holds what a moving part
// shares (its surroundings, whether the lid is on), spot what a subject shares.
export function finish(kind, share, spot, body, maps) {
  const print = kind === 'front' || kind === 'side' || kind === 'back';
  const defines = {};
  if (kind !== 'cloth') defines.ROUND = 1;
  if (kind === 'side') defines.SIDE = 1;
  if (kind === 'front') defines.BOLT = 1;
  const m = new T.RawShaderMaterial({
    glslVersion: T.GLSL3, defines, vertexShader: VERT, fragmentShader: print ? FILM : kind === 'cloth' ? CLOTH : PLASTIC,
    uniforms: Object.assign({}, share, spot, body, maps),
    side: kind === 'side' ? T.DoubleSide : T.FrontSide
  });
  m.name = kind;
  return m;
}
