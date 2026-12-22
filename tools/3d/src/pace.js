// THE PACE. What a moving frame can afford: more exposures while the screen
// keeps its pace; when it slips, fewer, and then fewer pixels (k, a share of
// the most). The screen's own pace is its best run of eight frames, never
// one frame: after a late one the next come early, and a single short gap
// taken for the pace makes every ordinary frame look late (Safari does this;
// the tin was then drawn at a third of the screen's pixels whenever it
// moved). Forty-five frames a second are always enough, twenty-four never are.
export class Pace {
  constructor(n, max) { Object.assign(this, {n, max, k: 1, last: 0, run: [], best: 34, slow: 0, fast: 0}); }
  keep(now) {
    const dt = now - this.last, run = this.run; this.last = now;
    if (dt > 120 || dt <= 0) { run.length = 0; return; }
    if (run.push(dt) > 8) run.shift();
    if (run.length === 8) this.best = Math.max(6, Math.min(this.best, run.reduce((a, b) => a + b) / 8));
    if (dt > Math.min(42, Math.max(22, this.best * 1.55))) {
      this.fast = 0; if (++this.slow <= 2) return;
      if (this.n > 1) this.n--; else if (this.k > .6) this.k *= .84;
      this.slow = 0;
    } else {
      this.slow = Math.max(0, this.slow - .25); if (++this.fast <= 40) return;
      if (this.k < 1) this.k = Math.min(1, this.k / .84); else if (this.n < this.max) this.n++;
      this.fast = 0;
    }
  }
}

// THE SCREEN. Calls fn when the page comes to a screen of another sharpness:
// a window dragged from a monitor to a laptop, or a change of zoom. The page
// keeps its size through that, so nothing else says so.
export function onDensity(fn, signal) {
  const d = window.devicePixelRatio || 1, same = matchMedia(`(min-resolution: ${d - .01}dppx) and (max-resolution: ${d + .01}dppx)`);
  same.addEventListener('change', () => { onDensity(fn, signal); fn(); }, {once: true, signal});
}
