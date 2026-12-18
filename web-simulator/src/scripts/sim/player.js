/*! Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2. Source: https://github.com/MeowScript-LLC/fx-eupl-src/tree/web-simulator-1.0.8 */
// Draws a look on a canvas. One engine instance per segment.
import { compile, Segment, FRAME_MS } from '../../sim/engine/engine.js';
import { FlashMeter, LIMIT, FIELD, view } from './flash.js';
import { encode, onFlashList, parsePresets, fitSegments } from './codec.js';

let modulePromise = null;
/** Downloads and prepares the effects once for the page. */
export const loadEffects = (url) => (modulePromise ??= compile(url).catch((e) => { modulePromise = null; throw e; }));

/** Where each pixel of a segment goes on the light (index list; -1 = not shown). */
export function layout(g, W, H, matrix) {
  if (!matrix) {
    const start = g.start, stop = g.stop || W, len = Math.max(0, stop - start);
    const group = g.grp + g.spc;
    let v = Math.ceil(len / group);
    if (g.mi) v = Math.ceil(v / 2);
    const map = [];
    for (let i = 0; i < v; i++) {
      const to = [];
      for (let j = 0; j < g.grp; j++) {
        let x = i * group + j;
        const half = g.mi ? Math.ceil(len / 2) : len;
        if (x >= half) continue;
        if (g.rev) x = half - 1 - x;
        for (const y of g.mi ? [x, len - 1 - x] : [x]) if (y >= 0 && y < len) to.push(start + ((y + g.of) % len));
      }
      map.push(to);
    }
    return { w: Math.max(1, v), h: 1, map };
  }
  const x0 = g.start, x1 = g.stop || W, y0 = g.startY, y1 = g.stopY || H;
  const sw = Math.max(1, x1 - x0), sh = Math.max(1, y1 - y0);
  let vw = g.tp ? sh : sw, vh = g.tp ? sw : sh;
  if (g.mi) vw = Math.ceil(vw / 2);
  if (g.mY) vh = Math.ceil(vh / 2);
  const map = [];
  for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) {
    const to = [];
    const fullW = g.tp ? sh : sw, fullH = g.tp ? sw : sh;
    const xs = [g.rev ? vw - 1 - x : x], ys = [g.rY ? vh - 1 - y : y];
    if (g.mi) xs.push(fullW - 1 - xs[0]);
    if (g.mY) ys.push(fullH - 1 - ys[0]);
    for (const yy of ys) for (const xx of xs) {
      const [px, py] = g.tp ? [yy, xx] : [xx, yy];
      if (px < sw && py < sh) to.push((y0 + py) * W + x0 + px);
    }
    map.push(to);
  }
  return { w: vw, h: vh, map };
}

/** Engine instances and layouts for a state. Reuses instances from `old` where the effect and size match. */
export function build(module, effects, st, old = [], onerror = () => {}, seed = 1) {
  const matrix = st.shape === 'matrix';
  const W = matrix ? st.w : st.n, H = matrix ? st.h : 1;
  const parts = st.segs.map((g, i) => {
    const lay = layout(g, W, H, matrix);
    const meta = effects.get(g.fx)?.meta ?? {};
    const p = old[i];
    let seg = null;
    try {
      if (p?.seg && p.seg.fx === g.fx && p.seg.w === lay.w && p.seg.h === lay.h && p.m12 === g.m12) { seg = p.seg; seg.apply(g, meta); }
      else if (g.on) seg = new Segment(module, lay.w, lay.h, g, meta, seed + i);
    } catch (e) { onerror(e); }
    return { g, lay, seg, meta, m12: g.m12 };
  });
  return { parts, W, H, matrix, bri: st.bri };
}

/** What the light shows, as RGBA bytes. `scale` dims the whole picture (fading in). `white`: the white LED
 *  (1: an RGBW strip shows the look's white, 0: an RGB strip drops it, 2 and 3: RGBW auto white makes its
 *  own white from max(R, G, B) or min(R, G, B) instead). */
export function compose(parts, b, bri, scale = 1, white = 1) {
  for (let i = 0; i < b.length; i += 4) { b[i] = b[i + 1] = b[i + 2] = 0; b[i + 3] = 255; }
  for (const { g, lay, seg } of parts) {
    if (!seg || !g.on) continue;
    const px = seg.pixels(), k = (g.bri / 255) * (0.35 + 0.65 * (bri / 255)) * scale;
    for (let i = 0; i < lay.map.length; i++) {
      const c = px[i], w = c >>> 24;
      for (const t of lay.map[i]) {
        const o = t * 4;
        if (o >= b.length) continue;
        const r = (c >> 16) & 255, gr = (c >> 8) & 255, bl = c & 255;
        const ww = white === 1 ? w : white === 2 ? Math.max(r, gr, bl) : white === 3 ? Math.min(r, gr, bl) : 0;
        b[o] = (r + ww) * k; b[o + 1] = (gr + ww) * k; b[o + 2] = (bl + ww) * k;
      }
    }
  }
}

/** Plays a state for `seconds` on fresh instances, off screen, and returns the worst flash count.
 *  `drawn`: how the light is drawn (flash.js view()), else the biggest drawing on a computer. */
export function probe(module, effects, st, seconds = 6, seed = 1, drawn = null, white = 1) {
  const r = build(module, effects, st, [], () => {}, seed);
  const buf = new Uint8ClampedArray(r.W * r.H * 4), m = new FlashMeter(r.W, r.H, drawn);
  // A strip is shown lifted (LIFT): measured both raw and as shown, the worse counts.
  const ml = r.H === 1 ? new FlashMeter(r.W, r.H, drawn) : null;
  const frames = Math.round((seconds * 1000) / FRAME_MS);
  try {
    for (let f = 0; f < frames; f++) {
      for (const p of r.parts) p.seg?.tick(FRAME_MS);
      compose(r.parts, buf, r.bri, 1, white);
      const a = m.push(buf), z = ml ? ml.push(liftColors(buf, r.W)) : 0;
      if (Math.max(a, z) > LIMIT) break;
    }
  } catch { return 99; }
  return Math.max(m.worst, ml?.worst ?? 0);
}

/** The test run before a look goes to a real light. A real light can be shorter or
 *  longer than the preview, a matrix of another size, a matrix showing a strip look in any of its 1D layouts
 *  (m12, which the light link cannot set), and it can show the white channel, drop it, or make its own white
 *  (RGBW auto white Max or Brighter). The look runs in every one of these, with LEDs the size the preview
 *  draws them, and the worst count is the result. */
export const SEND_LENGTHS = [...Array.from({ length: 32 }, (_, i) => i + 1), 48, 64, 96, 150, 300, 600, 1024];
export const SEND_MATRICES = [[4, 4], [6, 6], [8, 8], [16, 8], [8, 16], [32, 8], [16, 16], [32, 16], [32, 32]];
export const SEND_STRIP_ON_MATRIX = [[8, 8], [10, 10], [12, 12], [16, 16], [32, 8], [8, 32], [32, 32]];
export const WHITE_MODES = [1, 0, 2, 3]; // shown, dropped, max(R, G, B), min(R, G, B)
export function sendRuns(st) {
  const runs = [[st, null]];
  const copy = (over) => fitSegments({ ...structuredClone(st), ...over }, true);
  if (st.shape !== 'matrix') {
    const v = view(st.n, 1);
    for (const n of SEND_LENGTHS) runs.push([copy({ n }), { cols: n, rows: 1, px: v.px, py: v.py, cell: v.cell }]);
    for (const [w, h] of SEND_STRIP_ON_MATRIX) for (let m12 = 0; m12 <= 4; m12++) {
      const m = copy({ shape: 'matrix', w, h, segs: st.segs.map((g) => ({ ...g, startY: 0, stopY: 0, m12 })) });
      runs.push([m, null]);
    }
  } else {
    const p = 600 / Math.max(st.w, st.h);
    for (const [w, h] of SEND_MATRICES) runs.push([copy({ w, h }), { cols: w, rows: h, px: p, py: p, cell: p * p }]);
  }
  return runs;
}
export function probeSend(module, effects, st, seconds = 6, seed = 1) {
  let worst = 0;
  for (const [s, drawn] of sendRuns(st)) for (const white of WHITE_MODES) {
    worst = Math.max(worst, probe(module, effects, s, seconds, seed, drawn, white));
    if (worst > LIMIT) return worst;
  }
  return worst;
}

/** Runs probe() in a worker, so a long test run never holds up the page. Falls back to running it here
 *  when a worker cannot start. A test run that does not answer counts as flashing. */
export class Judge {
  constructor(module, effects, effectData) {
    this.module = module; this.effects = effects; this.effectData = effectData; this.n = 0; this.wait = new Map();
    this.#start();
  }
  #start() {
    try {
      this.w = new Worker(new URL('./probe-worker.js', import.meta.url), { type: 'module' });
      this.w.onmessage = ({ data }) => { this.wait.get(data.id)?.(data); this.wait.delete(data.id); };
      this.w.onerror = () => this.#fail();
      this.w.postMessage({ module: this.module, effects: this.effectData });
    } catch { this.w = null; }
  }
  #fail() { this.w = null; for (const done of this.wait.values()) done({ failed: true, worst: 99, result: { presets: [], error: 'shape' } }); this.wait.clear(); }
  /** Stops whatever the worker is running (a stale job) and starts a fresh one; waiting calls get no answer. */
  cancel() { if (!this.w || !this.wait.size) return; this.w.terminate(); this.#fail(); this.#start(); }
  #ask(msg, ms) {
    const id = ++this.n;
    return new Promise((done) => {
      const t = setTimeout(() => {
        // Out of time: the worker may be stuck on it, so it is replaced; everything waiting gets an answer.
        this.wait.delete(id); this.w?.terminate(); this.#fail(); this.#start(); done(null);
      }, ms);
      this.wait.set(id, (v) => { clearTimeout(t); done(v); });
      this.w.postMessage({ ...msg, id });
    });
  }
  /** Worst flash count of a look in a six second test run. */
  async measure(st, seconds = 6, seed = 1) {
    if (!this.w) return probe(this.module, this.effects, st, seconds, seed);
    return (await this.#ask({ st, seconds, seed }, 15000))?.worst ?? 99;
  }
  /** The test run for a real light (probeSend), only ever in the worker: it can take a second or more.
   *  null when there is no answer (no worker, out of time, cancelled): the look is then untested. */
  async measureSend(st, seconds = 6, seed = 1) {
    if (!this.w) return null;
    const r = await this.#ask({ st, seconds, seed, send: true }, 60000);
    return r && !r.failed && typeof r.worst === 'number' ? r.worst : null;
  }
  /** A presets file is read in the worker, within `ms`; a file that takes longer is refused. */
  async parse(text, ms = 3000) {
    if (!this.w) return parsePresets(text, this.effects);
    return (await this.#ask({ parse: text }, ms))?.result ?? { presets: [], error: 'timeout' }; // its own message
  }
}

/** Calls fn with the latest arguments at most once per `ms`: a page around an embedded player, or one
 *  that opened the simulator, cannot switch looks faster than that by changing the address. */
export function oncePer(ms, fn, now = () => performance.now()) {
  let last = -Infinity, timer = 0, args = [];
  return (...a) => {
    args = a; clearTimeout(timer);
    timer = setTimeout(() => { last = now(); fn(...args); }, Math.max(0, ms - (now() - last)));
  };
}

/** Consent to flashing is for one exact look: effect, every setting, size and segments. Any change needs
 *  a new yes. The matrix layout of a 1D effect (m12, only from
 *  presets files, not in share links) is part of the look too. */
export class Consent {
  constructor() { this.keys = new Set(); }
  static key(st) { return `${encode(st)}|m12=${st.segs.map((g) => g.m12 ?? '').join(',')}`; }
  allow(st) { this.keys.add(Consent.key(st)); }
  allows(st) { return this.keys.has(Consent.key(st)); }
}

/** The visitor's answer to the flashing light question, kept on this device in this site's own browser
 *  storage (never sent anywhere) for up to 12 months: 'play' or 'still', with the time of the answer.
 *  Every access is wrapped: where storage is blocked, nothing is kept and the answer holds for this page view. */
export const CHOICE_KEY = 'ms-flash-choice';
export const CHOICE_MS = 365 * 24 * 3600 * 1000;
/** This site's own browser storage when it can be written, else null (private windows, blocked storage, some frames). */
export function choiceStore() {
  try { const s = globalThis.localStorage; if (!s) return null; s.setItem(`${CHOICE_KEY}-t`, '1'); s.removeItem(`${CHOICE_KEY}-t`); return s; } catch { return null; }
}
/** The stored answer, or null when there is none, it is older than 12 months, dated in the future or not ours. */
export function readChoice(store, now = Date.now()) {
  if (!store) return null;
  try {
    const raw = store.getItem(CHOICE_KEY); if (!raw) return null;
    let v = null; try { v = JSON.parse(raw); } catch { v = null; } // unparseable: removed below
    if ((v?.c === 'play' || v?.c === 'still') && Number.isFinite(v.t) && v.t <= now + 60000 && now - v.t < CHOICE_MS) return v.c;
    store.removeItem(CHOICE_KEY);
  } catch { /* storage refused: asked again */ }
  return null;
}
export function saveChoice(store, c, now = Date.now()) {
  if (!store) return false;
  try { store.setItem(CHOICE_KEY, JSON.stringify({ c, t: now })); return true; } catch { return false; }
}
export function clearChoice(store) { try { store?.removeItem(CHOICE_KEY); } catch { /* nothing kept */ } }

/** Flashing previews on a page: asked once per device, never per look.
 *  - A calm look (not on the flash list) plays at once, with the live meter on.
 *  - The first look that needs an answer (on the flash list, or one the live meter stopped) shows the question,
 *    once. The answer is kept on the device for 12 months (choiceStore), or for this page view without storage.
 *  - Play: from then on nothing is changed or stopped. Every look plays exactly as WLED shows it, on every
 *    visit, from links, presets files and back and forward too, while the kept answer lasts.
 *  - Keep still: looks that need an answer show a still picture; the Play button plays them for this page view.
 *  - Before an answer the live meter only finds flashing: a look it catches is covered by the question at
 *    once (Player.check), instead of being shown.
 *  - Reduced motion: nothing starts moving by itself, whatever is stored.
 *  - `canAsk` false (the product page demo, or an embed without storage): the question is never shown and a
 *    look that needs an answer stays a still picture. */
export class PageGate {
  constructor({ reduced = false, store = null, flashy = () => false, canAsk = true, now = Date.now() } = {}) {
    this.reduced = reduced; this.store = store; this.flashy = flashy; this.canAsk = canAsk;
    this.choice = readChoice(store, now); this.viewYes = false; this.tripped = false; this.forceAsk = false;
    this.want = !reduced && this.choice !== 'still'; this.player = null; this.st = null;
  }
  get yes() { return this.choice === 'play' || this.viewYes; }
  /** The look on screen needs an answer before it moves. */
  get needs() { return this.st !== null && (this.tripped || this.flashy(this.st)); }
  /** The question is on screen. */
  get asking() { return this.canAsk && this.choice === null && (this.forceAsk || (this.want && this.needs && !this.viewYes)); }
  /** The look moves (or will, once drawn). */
  get playing() { return this.want && !this.asking && (!this.needs || this.yes); }
  attach(player) { this.player = player; this.apply(); }
  /** A new look, from anywhere. Once the meter has found flashing, the question stays until it is answered,
   *  so quick changes (by the visitor or a page around the player) cannot get past it. */
  show(st) { const fresh = this.st === null || encode(st) !== encode(this.st); this.st = st; if (fresh && this.choice !== null) this.tripped = false; if (this.player) { this.player.show(st); this.apply(); } }
  /** The Play / Pause button. Play on a look that needs an answer asks (first time), or plays it for this page view after Keep still. */
  toggle() {
    if (this.asking) return;
    if (this.playing) { this.want = false; } else { this.want = true; if (this.needs && !this.yes && this.choice === 'still') this.viewYes = true; }
    this.apply();
  }
  answer(play) {
    this.choice = play ? 'play' : 'still'; this.forceAsk = false; this.viewYes = play; this.want = play;
    saveChoice(this.store, this.choice); this.apply();
  }
  /** Another tab answered or reset (storage event): follow it. A new answer closes the question here; a reset
   *  asks again when a look needs it. */
  sync(now = Date.now()) {
    const c = readChoice(this.store, now);
    if (c === this.choice) return;
    this.choice = c; this.forceAsk = false; this.viewYes = c === 'play';
    this.want = !this.reduced && c !== 'still';
    this.apply();
  }
  /** Forget the answer and ask again now. */
  reset() { clearChoice(this.store); this.choice = null; this.viewYes = false; this.forceAsk = true; this.want = !this.reduced; this.apply(); }
  /** The live meter caught flashing before an answer: the question, at once. Where the question cannot be
   *  shown (the product page demo, an embed without storage) the look stays a still picture. After Play the
   *  meter is off, so this never happens then. */
  stopped() { if (this.yes) return; this.tripped = true; if (!this.canAsk) this.want = false; this.apply(); }
  /** The page around an embed covered, filtered or hid it before an answer: pause. */
  pause() { this.want = false; this.apply(); }
  apply() {
    const p = this.player;
    if (!p || this.st === null) return;
    if (this.asking) { p.flashOk = false; p.blank(); return; }
    p.flashOk = this.yes; // after Play the meter never interferes
    p.release();
    if (this.playing) p.play(); else p.pause();
  }
}

/** Strip on screen, in CSS pixels: LEDs this far apart at most, a short strip at least STRIP_MIN_W wide
 *  (LEDs up to STRIP_PITCH_MAX apart), dots in LED view at least DOT_PITCH apart (a 3.5 px dot and a gap). */
export const STRIP_PITCH = 12, STRIP_MIN_W = 320, STRIP_PITCH_MAX = 24, DOT_PITCH = 5;
/** Width of a strip of `n` LEDs in `room` CSS pixels, and how many dots LED view draws (n, or fewer when
 *  that many do not fit DOT_PITCH apart). Depends only on the room and the light, never on the view. */
export function stripFit(n, room) {
  const want = Math.max(n * STRIP_PITCH, Math.min(STRIP_MIN_W, n * STRIP_PITCH_MAX));
  const width = Math.max(1, Math.min(room, want));
  return { width, dots: Math.max(1, Math.min(n, Math.floor(width / DOT_PITCH))) };
}
const LIN = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const SRGB = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
/** `d` dots from the `n` LEDs of an RGBA strip: each dot the average light of the stretch of strip it stands
 *  for (n / d LEDs, the LEDs at its ends counted by the part of them inside it), so every dot is even. In each
 *  channel a dot keeps at least 3/4 of the brightest LED it covers (never more than that LED), so a single lit
 *  LED among dark ones (Juggle, Sparkle) stays a clearly visible dot. */
export const DOT_KEEP = 0.75;
/** Shown brighter than the raw LED values: a real LED is a bright point that the eye sees far brighter than
 *  the same value on a screen, so a dim LED (the soft parts of Pride 2015, a light at half brightness) would
 *  look nearly black here. Each LED's brightest channel goes through value ** LIFT and the other channels are
 *  scaled with it, so every color keeps its hue and saturation; off stays off and full stays full. */
export const LIFT = 0.5;
const LIFT_LUT = Array.from({ length: 256 }, (_, v) => (v ? 255 * (v / 255) ** LIFT / v : 0));
export function liftColors(px, count) {
  const out = new Uint8ClampedArray(count * 4);
  for (let o = 0; o < count * 4; o += 4) {
    const k = LIFT_LUT[Math.max(px[o], px[o + 1], px[o + 2])];
    out[o] = px[o] * k; out[o + 1] = px[o + 1] * k; out[o + 2] = px[o + 2] * k; out[o + 3] = px[o + 3];
  }
  return out;
}
export function averageDots(px, n, d) {
  const out = new Uint8ClampedArray(d * 4), span = n / d;
  for (let j = 0; j < d; j++) {
    const a = j * span, z = (j + 1) * span, sum = [0, 0, 0], top = [0, 0, 0];
    for (let i = Math.floor(a); i < Math.min(n, Math.ceil(z)); i++) {
      const w = Math.min(z, i + 1) - Math.max(a, i);
      for (let c = 0; c < 3; c++) { const v = LIN[px[i * 4 + c]]; sum[c] += w * v; if (v > top[c]) top[c] = v; }
    }
    for (let c = 0; c < 3; c++) out[j * 4 + c] = SRGB(Math.max(sum[c] / span, DOT_KEEP * top[c]));
    out[j * 4 + 3] = 255;
  }
  return out;
}
export const FADE_MS = 800;
export const OK_HOLD_MS = 1000;
export class Player {
  constructor(canvas, module, effects) {
    this.flash = new Set();
    this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
    this.module = module; this.effects = effects; // Map id -> parsed effect
    this.small = document.createElement('canvas'); this.sctx = this.small.getContext('2d');
    this.running = false; this.visible = true; this.acc = 0; this.last = 0; this.error = null;
    this.held = true; this.fade = -1; this.ok = false; this.okSince = 0; this.magnify = false;
    this.view = 'led'; this.dots = 0; this.onlayout = null; // onlayout({ leds, dots }): dots > 0 when LED view averages
    this.onerror = null; this.onpaint = null; // onpaint([r, g, b]): average color of each drawn picture
    this.ro = new ResizeObserver(() => this.draw()); this.ro.observe(canvas);
    this.io = new IntersectionObserver((e) => { this.visible = e[e.length - 1].isIntersecting; this.#kick(); }); this.io.observe(canvas);
    document.addEventListener('visibilitychange', () => this.#kick());
  }

  /** Prepares a state. Nothing new is drawn until release() (the look has been judged) or blank().
   *  Sliders and colors change in place; another effect or size starts fresh. */
  show(st) {
    const old = this.parts ?? [];
    const r = build(this.module, this.effects, st, old, (e) => { this.error = e; this.onerror?.(e); });
    const sized = r.W !== this.W || r.H !== this.H;
    Object.assign(this, r);
    this.held = true; this.running = false;
    // One meter for the page, fed with every picture drawn, whatever look it came from. Only a new
    // size of light needs a new one; the whole light average carries on across sizes.
    if (sized || !this.meter) { this.buf = new Uint8ClampedArray(this.W * this.H * 4); this.meter = new FlashMeter(this.W, this.H); this.meterL = new FlashMeter(this.W, this.H); }
    this.wholeL ??= new FlashMeter(1, 1); // like the raw whole light average: carries on across sizes
    this.whole ??= new FlashMeter(1, 1);
    for (const p of this.parts) { try { p.seg?.tick(FRAME_MS); } catch (e) { p.seg = null; this.error = e; this.onerror?.(e); } }
  }

  /** Yes to flashing for the look now shown. When a look with a yes ends, what it flashed is forgotten, but
   *  only when it stayed on screen for 1 s or more: switching to and from it faster would otherwise
   *  clear the meters on every switch and the switching itself could flash unseen. The last values stay,
   *  so the switch away from it counts as a change. */
  set flashOk(v) {
    const now = performance.now();
    if (this.ok && !v && now - this.okSince >= OK_HOLD_MS) { this.meter?.reset(true); this.whole?.reset(true); this.meterL?.reset(true); this.wholeL?.reset(true); this.screen?.reset(true); }
    if (v && !this.ok) this.okSince = now;
    this.ok = Boolean(v);
  }
  get flashOk() { return this.ok; }

  /** The judged look may be drawn. The first picture on a page fades in, so a page that reloads the
   *  player again and again cannot make it flash either. */
  release() {
    if (!this.parts) return;
    if (this.fade < 0) this.fade = performance.now();
    this.held = false; this.compose(); this.draw(); this.#kick();
  }

  /** Black, while a look waits for an answer. */
  blank() {
    this.held = true; this.running = false;
    if (!this.buf) return;
    this.buf.fill(0); for (let i = 3; i < this.buf.length; i += 4) this.buf[i] = 255;
    this.check(); this.draw();
  }

  step() {
    for (const p of this.parts) {
      if (!p.seg) continue;
      try { p.seg.tick(FRAME_MS); } catch (e) { p.seg = null; this.error = e; this.onerror?.(e); }
    }
    this.compose();
  }

  get fading() { return this.fade >= 0 && performance.now() - this.fade < FADE_MS; }

  compose() {
    const t = !(this.fade >= 0) ? 1 : Math.min(1, (performance.now() - this.fade) / FADE_MS);
    // R7: the fade in is one slow rise, not a flash. While it lasts, the meters measure the look at full
    // brightness (stricter than what is drawn), so the rise itself never counts as a transition.
    if (t < 1) {
      compose(this.parts, this.buf, this.bri, 1); this.check();
      if (!this.held) compose(this.parts, this.buf, this.bri, t);
      return;
    }
    compose(this.parts, this.buf, this.bri, t);
    this.check();
  }

  /** Safety net on the LED values: stop when the pictures on this page flash too often, also across
   *  looks. screenCheck() does the same on the painted canvas. */
  check() {
    const b = this.buf, p = b;
    const t = performance.now(), n = this.W * this.H, lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    let r = 0, g = 0, bl = 0;
    for (let i = 0; i < n * 4; i += 4) { r += lin(p[i]); g += lin(p[i + 1]); bl += lin(p[i + 2]); }
    const back = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
    this.whole ??= new FlashMeter(1, 1);
    let worst = Math.max(this.meter.push(p, t), this.whole.push(new Uint8ClampedArray([back(r / n), back(g / n), back(bl / n), 255]), t));
    // A strip is shown lifted (LIFT): it is measured as shown too, and the worse of the two counts.
    if (!this.matrix) {
      const q = liftColors(p, n); let lr = 0, lg = 0, lb = 0;
      for (let i = 0; i < n * 4; i += 4) { lr += lin(q[i]); lg += lin(q[i + 1]); lb += lin(q[i + 2]); }
      this.meterL ??= new FlashMeter(this.W, this.H); this.wholeL ??= new FlashMeter(1, 1);
      worst = Math.max(worst, this.meterL.push(q, t), this.wholeL.push(new Uint8ClampedArray([back(lr / n), back(lg / n), back(lb / n), 255]), t));
    }
    const over = worst > LIMIT;
    if (over && !this.flashOk && !this.held) {
      // Stop and go black at once; what happens next is up to the page (onflash shows the warning).
      this.running = false; this.held = true;
      b.fill(0); for (let i = 3; i < b.length; i += 4) b[i] = 255;
      this.onflash?.();
    }
  }

  draw() {
    if (!this.buf) return;
    const c = this.canvas, x = this.ctx, dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.max(1, Math.round(c.clientWidth * dpr)), ch = Math.max(1, Math.round(c.clientHeight * dpr));
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    x.fillStyle = '#050507'; x.fillRect(0, 0, cw, ch);
    // A strip is always one row, as on a wall, centered: LEDs STRIP_PITCH CSS pixels apart (60 LEDs per
    // meter at a natural size on a computer), a short strip at least STRIP_MIN_W wide, all of it shrunk to fit
    // a narrower screen. Two views, picked by the visitor and never changed by the size of the screen or the
    // light: LED view draws dots (when there are more LEDs than fit as dots, each dot is the average of the
    // LEDs it stands for), Line view one continuous line.
    const cols = this.W, rows = this.H, n = this.W * this.H, b = this.buf;
    const strip = !this.matrix, lineView = strip && this.view === 'line';
    // Room around the light, smaller on a small canvas (an embed can be only a few dozen pixels tall).
    const pad = Math.min((this.matrix ? 14 : 18) * dpr, ch * 0.15, cw * 0.04);
    const fit = stripFit(cols, (cw - 2 * pad) / dpr);
    const D = !strip ? cols : lineView ? cols : fit.dots; // units drawn across
    const len = fit.width * dpr; // strip length on screen
    const pitch = Math.max(0.05, this.matrix ? Math.min((cw - 2 * pad) / cols, (ch - 2 * pad) / rows) : len / D);
    const ledPitch = this.matrix ? pitch : len / cols; // from one LED of the light to the next
    // Height of the band the meter counts for one strip LED: the LED with its glow.
    const rowH = this.matrix ? pitch : Math.min(ledPitch * 5, ch - 2 * pad);
    // The LED meter measures the light as it is drawn here (window and area in CSS pixels).
    // 12: the picture can be bigger on screen than in this page. The embed (magnify) assumes it may be
    // scaled up to fill a 1024 x 768 screen, as the page around it can scale or zoom the frame unseen;
    // pinch zoom of the page itself comes from visualViewport.
    const zoom = (this.magnify ? Math.max(1, 1024 / Math.max(1, c.clientWidth), 768 / Math.max(1, c.clientHeight)) : 1) * (globalThis.visualViewport?.scale ?? 1);
    this.zoom = zoom;
    const view = { cols, rows, px: (ledPitch / dpr) * zoom, py: (rowH / dpr) * zoom, cell: ((ledPitch / dpr) * zoom) ** 2 };
    this.meter?.setView(view); this.meterL?.setView(view);
    const ox = this.matrix ? (cw - pitch * cols) / 2 : (cw - len) / 2, oy = (ch - pitch * rows) / 2, cy = ch / 2;
    // What is drawn: the light itself, or in LED view the averaged dots.
    const dw = D < cols && strip ? D : cols;
    // A strip is shown lifted (see LIFT); the matrix keeps the look it had at launch (1.0.0).
    const shown = strip ? liftColors(D < cols ? averageDots(b, cols, D) : b, dw) : b;
    if (this.small.width !== dw || this.small.height !== rows) { this.small.width = dw; this.small.height = rows; }
    const img = this.sctx.createImageData(dw, rows);
    img.data.set(shown.subarray(0, Math.min(shown.length, img.data.length)));
    this.sctx.putImageData(img, 0, 0);
    const dots = strip && !lineView && D < cols ? D : 0;
    if (dots !== this.dots) { this.dots = dots; this.onlayout?.({ leds: cols, dots }); }

    // Strip LEDs: a square package about half the pitch (a 5050 LED on a 60 per meter strip is a third),
    // more of it when the dots are close, never thinner than 3 CSS pixels, and twice that tall. The line: 10 CSS pixels.
    const line = lineView;
    const fill = 0.6 + 0.2 * Math.min(1, Math.max(0, (10 * dpr - pitch) / (5 * dpr)));
    const ledW = this.matrix ? pitch * 0.8 : line ? len : pitch * fill;
    // Strip LEDs and the line are drawn twice as tall as they are wide (owner 2026-12-12: easier to see).
    const ledH = this.matrix ? ledW : Math.min(line ? 10 * dpr : 2 * Math.max(pitch * fill, 3 * dpr), Math.max(2 * dpr, ch - 2 * pad)); // never taller than the picture
    const bandH = Math.max(ledH + 3 * dpr, Math.min(ledPitch, STRIP_PITCH * dpr) * 0.92);

    // The strip itself: a dark band the LEDs sit on.
    if (strip) {
      const edge = Math.max(Math.min(pitch, STRIP_PITCH * dpr) * 0.25, 2 * dpr);
      x.fillStyle = '#101015';
      this.#box(x, ox - edge, cy - bandH / 2, len + 2 * edge, bandH, Math.min(bandH * 0.2, 3 * dpr)); x.fill();
    }

    // Light around each LED: the LEDs at their own size, blurred on a half size canvas and added on top,
    // a tight glow and a faint wider one, both centered on the LEDs.
    const q = 2, hw = Math.ceil(cw / q), hh = Math.ceil(ch / q);
    this.halo ??= document.createElement('canvas');
    const h = this.halo, hx = (this.hctx ??= h.getContext('2d'));
    if (h.width !== hw || h.height !== hh) { h.width = hw; h.height = hh; }
    // Checked once, before anything is assigned to filter (which would add the property where it is missing).
    const blur = (this.canBlur ??= typeof hx.filter === 'string');
    if (blur) hx.filter = 'none';
    hx.globalCompositeOperation = 'source-over'; hx.globalAlpha = 1; hx.fillStyle = '#000'; hx.fillRect(0, 0, hw, hh);
    // The source of the glow: every LED as a block of its own color, the size of the LED (a strip shown
    // as a line: the line), drawn once per frame on a canvas of the halo's size. Each glow is that canvas
    // blurred and added. Without a canvas blur filter (older Safari) it is scaled down (averaged, so the
    // light keeps its strength) and back up, which softens it about as much.
    const glowW = this.matrix ? pitch : Math.max(ledW, pitch * 0.7), glowH = this.matrix ? pitch : ledH * 1.15;
    this.glowSrc ??= document.createElement('canvas');
    const gs = this.glowSrc, gx = (this.gctx ??= gs.getContext('2d'));
    if (gs.width !== hw || gs.height !== hh) { gs.width = hw; gs.height = hh; }
    gx.globalCompositeOperation = 'source-over'; gx.globalAlpha = 1; gx.fillStyle = '#000'; gx.fillRect(0, 0, hw, hh);
    gx.imageSmoothingEnabled = line; gx.imageSmoothingQuality = 'high';
    if (this.matrix) gx.drawImage(this.small, ox / q, oy / q, (pitch * cols) / q, (pitch * rows) / q);
    else if (line) gx.drawImage(this.small, ox / q, (cy - glowH / 2) / q, len / q, glowH / q);
    else for (let i = 0; i < dw; i++) gx.drawImage(this.small, i, 0, 1, 1, (ox + (i + 0.5) * pitch - glowW / 2) / q, (cy - glowH / 2) / q, glowW / q, glowH / q);
    const spread = (blurPx, a) => {
      hx.globalAlpha = a; hx.globalCompositeOperation = 'lighter';
      if (blur) { hx.filter = `blur(${Math.max(0.5, blurPx / q).toFixed(1)}px)`; hx.drawImage(gs, 0, 0); hx.filter = 'none'; return; }
      // Halved step by step (each step averages 2 x 2 pixels, so a thin strip is never skipped), then
      // scaled back up by exactly the same factor: the glow stays centered on the LEDs.
      const steps = Math.max(1, Math.round(Math.log2(Math.max(1, blurPx / q))));
      this.soft ??= [document.createElement('canvas'), document.createElement('canvas')];
      let src = gs, w = hw, hgt = hh;
      for (let k = 0; k < steps; k++) {
        const t = this.soft[k & 1], tx = t.getContext('2d'), nw = w / 2, nh = hgt / 2;
        if (t.width !== Math.ceil(hw / 2) || t.height !== Math.ceil(hh / 2)) { t.width = Math.ceil(hw / 2); t.height = Math.ceil(hh / 2); }
        tx.globalCompositeOperation = 'source-over'; tx.globalAlpha = 1; tx.imageSmoothingEnabled = true; tx.imageSmoothingQuality = 'high';
        tx.clearRect(0, 0, t.width, t.height); tx.drawImage(src, 0, 0, w, hgt, 0, 0, nw, nh);
        src = t; w = nw; hgt = nh;
      }
      hx.imageSmoothingEnabled = true; hx.imageSmoothingQuality = 'high';
      hx.drawImage(src, 0, 0, w, hgt, 0, 0, hw, hh);
    };
    // The matrix keeps the glow and LEDs it had at launch (1.0.0); a strip gets a tight glow and a faint wide one.
    if (this.matrix) { spread(pitch * 0.9, 1); spread(pitch * 2.2, 0.9); }
    else { const g1 = Math.max(Math.max(ledH, Math.min(pitch, STRIP_PITCH * dpr) * 0.5) * 0.9, 2 * dpr); spread(g1, 1); spread(Math.max(g1 * 2.8, 6 * dpr), 0.55); }
    if (blur) hx.filter = 'none';
    hx.globalAlpha = 1;
    x.globalCompositeOperation = 'lighter'; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.globalAlpha = this.matrix ? 0.75 : 1; x.drawImage(h, 0, 0, cw, ch);
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';

    // The LEDs. Off, a faint package; lit, its own color, each channel never below the package (fading out
    // as the LED gets brighter), so a dim LED keeps its color and is never darker than an off one, with a
    // hot, nearly white center that grows with brightness.
    const OFF = this.matrix ? [16, 16, 21] : [30, 30, 37];
    let sr = 0, sg = 0, sb = 0;
    if (line) {
      // One line of light, as a COB strip looks: the off line, then the LEDs side by side (each pixel the mix
      // of the LEDs it covers), even across the line and softening toward its edges, a little brighter in
      // the middle. No hard bands: the light goes through a smooth top to bottom profile.
      const offG = x.createLinearGradient(0, cy - ledH / 2, 0, cy + ledH / 2);
      offG.addColorStop(0, `rgba(${OFF},0)`); offG.addColorStop(0.3, `rgb(${OFF})`); offG.addColorStop(0.7, `rgb(${OFF})`); offG.addColorStop(1, `rgba(${OFF},0)`);
      x.fillStyle = offG; x.fillRect(ox, cy - ledH / 2, len, ledH);
      const lw = Math.max(1, Math.ceil(len)), lh = Math.max(1, Math.ceil(ledH));
      this.lineC ??= document.createElement('canvas');
      const lc = this.lineC, lx = (this.lineX ??= lc.getContext('2d'));
      if (lc.width !== lw || lc.height !== lh) { lc.width = lw; lc.height = lh; this.lineMask = null; }
      if (!this.lineMask) {
        const gr = lx.createLinearGradient(0, 0, 0, lh);
        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.3, 'rgba(0,0,0,1)'); gr.addColorStop(0.7, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        this.lineMask = gr;
      }
      lx.globalCompositeOperation = 'source-over'; lx.globalAlpha = 1; lx.clearRect(0, 0, lw, lh);
      lx.imageSmoothingEnabled = true; lx.imageSmoothingQuality = 'high';
      lx.drawImage(this.small, 0, 0, lw, lh);
      lx.globalCompositeOperation = 'destination-in'; lx.fillStyle = this.lineMask; lx.fillRect(0, 0, lw, lh);
      x.globalCompositeOperation = 'lighter'; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(lc, ox, cy - ledH / 2, len, ledH);
      // the brighter middle: the same light again, fading out smoothly to both edges (no edge of its own)
      this.lineC2 ??= document.createElement('canvas');
      const lc2 = this.lineC2, lx2 = (this.lineX2 ??= lc2.getContext('2d'));
      if (lc2.width !== lw || lc2.height !== lh) { lc2.width = lw; lc2.height = lh; this.lineMask2 = null; }
      if (!this.lineMask2) {
        const g2 = lx2.createLinearGradient(0, 0, 0, lh);
        g2.addColorStop(0.1, 'rgba(0,0,0,0)'); g2.addColorStop(0.5, 'rgba(0,0,0,1)'); g2.addColorStop(0.9, 'rgba(0,0,0,0)');
        this.lineMask2 = g2;
      }
      lx2.globalCompositeOperation = 'source-over'; lx2.clearRect(0, 0, lw, lh);
      lx2.imageSmoothingEnabled = true; lx2.imageSmoothingQuality = 'high';
      lx2.drawImage(this.small, 0, 0, lw, lh);
      lx2.globalCompositeOperation = 'destination-in'; lx2.fillStyle = this.lineMask2; lx2.fillRect(0, 0, lw, lh);
      x.globalAlpha = 0.45; x.drawImage(lc2, ox, cy - ledH / 2, len, ledH); x.globalAlpha = 1;
      x.globalCompositeOperation = 'source-over';
      for (let i = 0; i < n * 4; i += 4) { sr += b[i]; sg += b[i + 1]; sb += b[i + 2]; }
    } else {
      const round = ledW * (this.matrix ? 0.22 : 0.25);
      for (let i = 0; i < n * 4; i += 4) { sr += b[i]; sg += b[i + 1]; sb += b[i + 2]; }
      for (let i = 0; i < dw * rows; i++) {
        const o = i * 4, R = shown[o], G = shown[o + 1], B = shown[o + 2];
        const cx = ox + ((i % dw) + 0.5) * pitch, cyy = this.matrix ? oy + (Math.floor(i / cols) + 0.5) * pitch : cy;
        const top = Math.max(R, G, B);
        if (this.matrix) {
          const dark = R + G + B < 12;
          x.fillStyle = dark ? '#101015' : `rgb(${R},${G},${B})`;
          if (pitch < 6 * dpr) { x.beginPath(); x.arc(cx, cyy, Math.max(0.8 * dpr, pitch * 0.42), 0, 6.2832); x.fill(); continue; } // tiny: a dot
          this.#box(x, cx - ledW / 2, cyy - ledH / 2, ledW, ledH, round); x.fill();
          if (dark) continue;
          const k = 0.6 * (top / 255);
          x.fillStyle = `rgb(${R + (255 - R) * k | 0},${G + (255 - G) * k | 0},${B + (255 - B) * k | 0})`;
          x.beginPath(); x.arc(cx, cyy, pitch * 0.2 * (0.6 + 0.4 * (top / 255)), 0, 6.2832); x.fill();
          continue;
        }
        const f = 1 - top / 255;
        const r = Math.max(R, OFF[0] * f), g = Math.max(G, OFF[1] * f), bl = Math.max(B, OFF[2] * f);
        x.fillStyle = `rgb(${r | 0},${g | 0},${bl | 0})`;
        this.#box(x, cx - ledW / 2, cyy - ledH / 2, ledW, ledH, round); x.fill();
        if (top < 24) continue;
        const k = 0.7 * (top / 255) ** 1.5;
        x.fillStyle = `rgb(${r + (255 - r) * k | 0},${g + (255 - g) * k | 0},${bl + (255 - bl) * k | 0})`;
        x.beginPath(); x.arc(cx, cyy, Math.min(ledW, ledH) * (0.15 + 0.13 * (top / 255)), 0, 6.2832); x.fill();
      }
    }
    if (this.onpaint && n) this.onpaint([sr / n, sg / n, sb / n]);
    // What is painted (glow, bright centres) can flash where the LED values do not (dim colors, low
    // brightness): measured too, unless the visitor said yes to this look.
    if (!this.flashOk && !this.held) this.screenCheck(c, cw, ch, dpr);
    // R7: the fade in is one slow rise. Once it is over, the screen meter drops the one transition that rise
    // made in each place (a strobe during the fade still counts with all its other transitions).
    if (this.fade >= 0 && !this.fadeDone && !this.fading) { this.fadeDone = true; this.screen?.dropFadeRise(this.fade); }
  }

  /** Second safety net, on what is really on the screen (glow and bright centres included): the canvas
   *  read back on a 128 x 64 grid, measured per pixel; flashing pixels anywhere on the canvas count
   *  together against the WCAG area. */
  screenCheck(c, cw, ch, dpr) {
    // A fixed read-back grid, so a page that resizes the frame cannot reset what was measured; only
    // the size each grid pixel stands for follows the drawing.
    const sw = 128, sh = 64;
    this.rb ??= document.createElement('canvas');
    const x = (this.rbx ??= this.rb.getContext('2d', { willReadFrequently: true }));
    if (!x) return;
    if (this.rb.width !== sw || this.rb.height !== sh) { this.rb.width = sw; this.rb.height = sh; }
    // Averaged, not sampled: a thin strip or a single LED never falls between the read-back pixels.
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(c, 0, 0, sw, sh);
    const d = x.getImageData?.(0, 0, sw, sh)?.data;
    if (!d) return;
    // Stricter than one 10 degree field: flashing pixels anywhere on the canvas count together (21824 CSS px2).
    this.screen ??= new FlashMeter(sw, sh, { cols: sw, rows: sh, px: FIELD.w / sw, py: FIELD.h / sh, cell: 1 });
    this.screen.setView({ cols: sw, rows: sh, px: FIELD.w / sw, py: FIELD.h / sh, cell: (cw / sw / dpr) * (ch / sh / dpr) * (this.zoom ?? 1) ** 2 });
    if (this.screen.push(d, performance.now()) > LIMIT && !this.flashOk && !this.held) {
      this.running = false; this.held = true;
      this.buf.fill(0); for (let i = 3; i < this.buf.length; i += 4) this.buf[i] = 255;
      this.onflash?.(); this.draw();
    }
  }

  #box(x, l, t, w, hgt, r) {
    x.beginPath();
    if (x.roundRect) x.roundRect(l, t, w, hgt, r); else x.rect(l, t, w, hgt);
  }

  /** How a strip is drawn: 'led' (dots, the default) or 'line'. Only the visitor changes it. */
  setStripView(v) { this.view = v === 'line' ? 'line' : 'led'; this.draw(); }

  play() { if (this.held) return; this.running = true; this.#kick(); }
  pause() { this.running = false; }
  #kick() {
    if ((!this.running && !this.fading) || this.held || this.raf || !this.visible || document.hidden) return;
    this.last = performance.now();
    const loop = (t) => {
      this.raf = 0;
      if (this.held || !this.visible || document.hidden || !this.parts) return;
      if (!this.running) {
        // Paused while fading in: the same picture, a little brighter each time.
        if (this.fading || this.fade >= 0) { this.compose(); this.draw(); }
        if (this.fading) this.raf = requestAnimationFrame(loop);
        return;
      }
      this.acc = Math.min(this.acc + Math.max(0, t - this.last), FRAME_MS * 3); this.last = t;
      let moved = false;
      while (this.acc >= FRAME_MS) { this.acc -= FRAME_MS; for (const p of this.parts) if (p.seg) { try { p.seg.tick(FRAME_MS); } catch (e) { p.seg = null; this.onerror?.(e); } } moved = true; }
      if (moved) { this.compose(); this.draw(); }
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
}

/** True when a look must wait for a press: an effect that is known to flash, or the look itself goes
 *  over the limit in a six second test run. Used by the simulator, the embed and the tests. */
export function mustAsk(module, effects, flashIds, st) {
  if (st.segs.some((g) => g.on && onFlashList(g, flashIds))) return true;
  return probe(module, effects, st, 6, 1) > LIMIT;
}
