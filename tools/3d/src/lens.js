// THE LENS. A long lens straight on. The picture is framed by shifting the
// film behind it, not by moving it, so the tin looks the same wherever it
// sits on the canvas.
import * as T from 'three';
import {spot} from './film.js';

const STILL = [0, 0, 0, 0];

export class Lens {
  constructor() { Object.assign(this, {d: 470, l: -1, r: 1, b: -1, t: 1, focus: 0, glass: 0}); this.eye = new T.Vector3(); this.camera = new T.Camera(); }
  // w x h: the canvas in pixels, k: the mm one of them stands for, X and Y:
  // the subject, mm from the canvas's top left. f: how far the lens is (d),
  // where it is focused (mm in front of the subject) and its radius (glass).
  frame(w, h, k, X, Y, f) {
    Object.assign(this, {d: f.d, l: -X, r: w * k - X, b: Y - h * k, t: Y, focus: f.focus, glass: f.glass}); this.eye.set(0, 0, f.d);
  }
  // Point it for one exposure: [x, y in the pixel; x, y on the glass].
  aim(film, s = STILL) {
    const {d, l, r, b, t, focus: z, glass: A, camera} = this, ax = s[2] * A, ay = s[3] * A;
    const k = (d - z) / d, near = Math.max(20, d - 260), n = near / (d - z), [pw, ph] = film.px, jx = s[0] * (r - l) / pw, jy = s[1] * (t - b) / ph;
    camera.position.set(ax, ay, d); camera.updateMatrixWorld();
    camera.projectionMatrix.makePerspective(((l + jx) * k - ax) * n, ((r + jx) * k - ax) * n, ((t + jy) * k - ay) * n, ((b + jy) * k - ay) * n, near, d + 500);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  // n more exposures. The first ones of a still wait until there are enough
  // of them to stand next to the moving picture they take over from.
  expose(film, scene, n, first = 1) {
    for (let i = 0; i < n; i++) { this.aim(film, spot(film.n)); film.add(scene, this.camera); }
    if (film.quick || film.n >= first) film.show();
    this.aim(film);
  }
}
