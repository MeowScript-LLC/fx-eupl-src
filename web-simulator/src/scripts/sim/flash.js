/*! Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2. Source: https://github.com/MeowScript-LLC/fx-eupl-src/tree/web-simulator-1.0.4 */
// Flash meter for what the light shows (after brightness and segments). Not a medical test.
// Thresholds of WCAG 2.3.1: a transition is a change of 10% or more in relative luminance with the
// darker side below 0.8 (general flash), or a change of 20% or more in saturated red (red flash).
// Two opposing transitions are one flash; more than three flashes in any one second is over the limit.
//
// Two checks:
//  1. the mean luminance and red of each quarter of the light, the quarters overlapping by half (a whole
//     area that flashes), and
//  2. each LED on its own (pattern flicker and reversals, where every LED swaps between light and dark
//     while the mean stays the same, and small blocks anywhere). The LEDs that flash more than three
//     times a second are over the limit when, inside any window of the 10 degree field of WCAG
//     (341 x 256 CSS pixels at 1024 x 768) on the light as it is drawn, they cover 21824 square pixels
//     (a quarter of that field) or a quarter of the LEDs in that window, whichever is less.
export const LIMIT = 6; // transitions per second
export const FRAME = 23; // ms, one frame of the light
const WIN = Math.round(1000 / FRAME); // frames in one second
export const FIELD = { w: 341, h: 256 };
const lin = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const K = LIMIT + 1; // hits kept per tracker: the seventh hit inside one second is over the limit

/** How the light is drawn: `cols` x `rows` LEDs, `px`/`py` CSS pixels from one LED to the next, `cell`
 *  square pixels that one LED stands for. Without a drawing (the test run before playing) a bigger light
 *  than the page ever draws is assumed: a strip wrapped into rows of LEDs up to 60 px apart, stricter than
 *  the one row of at most 12 px (before zoom) the page draws. */
export function view(W, H, drawn = null) {
  if (drawn) return drawn;
  if (H > 1) { const p = 600 / Math.max(W, H); return { cols: W, rows: H, px: p, py: p, cell: p * p }; }
  const rows = Math.max(1, Math.ceil((W * 5) / 1100)), cols = Math.ceil(W / rows), p = Math.min(60, 1100 / cols);
  return { cols, rows, px: p, py: Math.min(p * 5, 284 / rows), cell: p * p };
}

class Trackers {
  constructor(n) { this.ext = new Float32Array(n).fill(NaN); this.dir = new Int8Array(n); this.hits = new Float64Array(n * K).fill(-1e9); this.at = new Uint8Array(n); }
  /** One value per tracker. Returns true when the tracker made a transition. */
  step(i, v, d, dark, f) {
    const e = this.ext[i];
    if (Number.isNaN(e)) { this.ext[i] = v; return false; } // no value yet
    const moved = Math.abs(v - e) >= d && (!dark || Math.min(v, e) < 0.8);
    const dir = this.dir[i];
    if (dir === 0) { if (!moved) return false; this.dir[i] = v > e ? 1 : -1; }
    else if ((dir > 0 && v > e) || (dir < 0 && v < e)) { this.ext[i] = v; return false; }
    else if (moved) this.dir[i] = -dir;
    else return false;
    this.ext[i] = v;
    const a = this.at[i]; this.hits[i * K + a] = f; this.at[i] = (a + 1) % K;
    return true;
  }
  /** Forgets the transitions but keeps the last value, so the next change still counts. */
  forget() { this.dir.fill(0); this.hits.fill(-1e9); this.at.fill(0); }
  /** Transitions of tracker i inside the last second (at most K). */
  count(i, f) { let c = 0; for (let k = 0; k < K; k++) if (f - this.hits[i * K + k] < WIN) c++; return c; }
}

// What is measured for each LED and each area: luminance (general flash) and saturated red (red flash).
const CHANNELS = [
  { key: 'L', d: 0.1, dark: true },
  { key: 'R', d: 0.2, dark: false },
];
const red = (lr, lg, lb) => { const s = lr + lg + lb; return s && lr / s >= 0.8 ? Math.max(0, lr - lg - lb) * 3.2 : 0; };

export class FlashMeter {
  /** w x h LEDs as the engine gives them (index = y * w + x); `drawn`: see view(). */
  constructor(w, h, drawn = null) {
    this.w = w; this.h = h; this.n = w * h;
    this.ch = CHANNELS;
    this.val = this.ch.map(() => new Float32Array(this.n));
    this.flag = new Uint8Array(this.n);
    this.v = view(w, h, drawn);
    this.reset();
  }

  /** Forget what was measured (used when a look the visitor said yes to has ended). `keepLast`: keep each
   *  LED's and area's last value, so the change from that look to the next one counts too. */
  reset(keepLast = false) {
    if (keepLast && this.led) { this.worst = 0; for (const t of [...this.led, ...(this.area ?? [])]) t.forget(); return; }
    this.f = -1; this.worst = 0; this.now = 0;
    this.led = this.ch.map(() => new Trackers(this.n));
    this.viewKey = ''; this.areas = null; this.setView(this.v);
  }

  /** Window size and positions for a way of drawing the light. Keeps what each LED measured so far. */
  setView(v) {
    const cols = Math.max(1, Math.min(v.cols, this.n)), rows = Math.max(1, Math.ceil(this.n / cols));
    const key = `${cols}x${rows}:${Math.round(v.px * 4)}:${Math.round(v.py * 4)}:${Math.round(v.cell ?? 0)}`;
    if (key === this.viewKey) return;
    const sameGrid = cols === this.cols && rows === this.rows && this.areas;
    this.v = v; this.viewKey = key; this.cols = cols; this.rows = rows;
    const capX = rows === 1 ? Math.ceil(cols / 4) : Math.ceil(cols / 2), capY = rows === 1 ? 1 : Math.ceil(rows / 2);
    this.wx = Math.max(1, Math.min(cols, Math.round(FIELD.w / Math.max(0.1, v.px))));
    this.wy = Math.max(1, Math.min(rows, Math.round(FIELD.h / Math.max(0.1, v.py))));
    this.need = Math.max(1, Math.min((FIELD.w * FIELD.h) / 4 / Math.max(0.01, v.cell ?? v.px * v.py), (this.wx * this.wy) / 4));
    // A new drawn size on the same grid keeps everything measured so far (areas and their history).
    if (sameGrid) return;
    // The mean of an area is taken over quarters of the light that overlap by half (a small area over a
    // moving pattern would count the pattern passing its edge as flashes).
    this.ax = capX; this.ay = capY;
    const pos = (len, win) => { const st = Math.max(1, Math.floor(win / 2)), out = []; for (let p = 0; p + win < len; p += st) out.push(p); out.push(Math.max(0, len - win)); return [...new Set(out)]; };
    this.areas = [];
    for (const y of pos(rows, capY)) for (const x of pos(cols, capX)) this.areas.push([x, y]);
    this.area = this.ch.map(() => new Trackers(this.areas.length));
    const m = (cols + 1) * (rows + 1);
    this.sum = this.ch.map(() => new Float64Array(m)); this.sF = new Float64Array(m); this.sC = new Float64Array(m);
  }

  /** One picture of the light. px: RGBA bytes, or a Uint32Array of 0xWWRRGGBB. t: time in ms (the live
   *  player), else one frame after the last. Returns the transitions in the last second right now. */
  push(px, t) {
    const f = t === undefined ? this.f + 1 : Math.max(this.f, Math.round(t / FRAME));
    this.f = f;
    const rgba = px.BYTES_PER_ELEMENT === 1, n = this.n, flag = this.flag, ch = this.ch, nc = ch.length, val = this.val, led = this.led;
    let now = 0, flashing = 0;
    for (let i = 0; i < n; i++) {
      let r, g, b;
      if (rgba) { r = px[i * 4]; g = px[i * 4 + 1]; b = px[i * 4 + 2]; } else { const c = px[i], w = c >>> 24; r = Math.min(255, ((c >> 16) & 255) + w); g = Math.min(255, ((c >> 8) & 255) + w); b = Math.min(255, (c & 255) + w); }
      const lr = lin[r], lg = lin[g], lb = lin[b];
      const L = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb, R = red(lr, lg, lb); // WCAG red flash on linear values
      val[0][i] = L; val[1][i] = R;
      let hit = 0;
      for (let c = 0; c < nc; c++) {
        const k = ch[c];
        led[c].step(i, val[c][i], k.d, k.dark, f);
        if (led[c].count(i, f) >= K) hit = 1;
      }
      flag[i] = hit; flashing += hit;
    }
    // Running totals over the drawn rows and columns: each value, flashing LEDs, LEDs that exist.
    const C = this.cols, W1 = C + 1, { sum, sF, sC } = this, acc = new Float64Array(nc);
    for (let y = 0; y < this.rows; y++) {
      acc.fill(0); let fl = 0, cn = 0;
      for (let x = 0; x < C; x++) {
        const i = y * C + x;
        if (i < n) { for (let c = 0; c < nc; c++) acc[c] += val[c][i]; fl += flag[i]; cn++; }
        const o = (y + 1) * W1 + x + 1, u = y * W1 + x + 1;
        for (let c = 0; c < nc; c++) sum[c][o] = sum[c][u] + acc[c];
        sF[o] = sF[u] + fl; sC[o] = sC[u] + cn;
      }
    }
    const box = (s, x, y, w, h) => s[(y + h) * W1 + x + w] - s[y * W1 + x + w] - s[(y + h) * W1 + x] + s[y * W1 + x];
    const { wx, wy, ax, ay } = this;
    for (let k = 0; k < this.areas.length; k++) {
      const [x, y] = this.areas[k], cnt = box(sC, x, y, ax, ay);
      if (!cnt) continue;
      for (let c = 0; c < nc; c++) {
        const m = box(sum[c], x, y, ax, ay) / cnt;
        this.area[c].step(k, m, ch[c].d, ch[c].dark, f);
        now = Math.max(now, this.area[c].count(k, f));
      }
    }
    // Flashing LEDs that cover enough of the light at any window position.
    if (flashing >= this.need) {
      search: for (let y = 0; y + wy <= this.rows; y++) for (let x = 0; x + wx <= C; x++) {
        if (box(sF, x, y, wx, wy) >= this.need) { now = Math.max(now, K); break search; }
      }
    }
    this.now = now;
    if (now > this.worst) this.worst = now;
    return now;
  }

  /** R7: the fade in is one slow rise, not a flash. After it, a place that changed only once since `fromMs`
   *  (that rise) forgets it; a place that changed more often (something flashing during the fade) keeps
   *  every transition, so a strobe is not stopped any later. */
  dropFadeRise(fromMs) {
    const from = Math.round(fromMs / FRAME);
    for (const t of [...this.led, ...(this.area ?? [])]) {
      for (let i = 0; i < t.at.length; i++) {
        let only = -1, count = 0;
        for (let k = 0; k < K; k++) if (t.hits[i * K + k] >= from) { only = k; count++; }
        if (count === 1) t.hits[i * K + only] = -1e9;
      }
    }
  }

  get over() { return this.worst > LIMIT; }
}
