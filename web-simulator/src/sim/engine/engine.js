/*! Derived from WLED v16.0.1 (https://github.com/wled/WLED). Copyright (c) 2016-present Christian Schwinne and individual WLED contributors. Modifications Copyright (c) 2026 MeowScript LLC. Modified 2026-12-11. Licensed under the EUPL-1.2. Source: https://github.com/MeowScript-LLC/fx-eupl-src/tree/web-simulator-1.0.4 */
// Loads effects.wasm and plays one segment per instance. No dependency, works in browsers and Node.
// A new instance is made whenever the effect or the size changes: effects keep state between frames.

export const FRAME_MS = 23; // 42 frames a second, like a light
export const MAX_PIXELS = 1024;
// The clock of a light that has been on for a while: 18 h 12 min 17.5 s. A light that has just started has
// millis() near 0, and effects whose parts run at slightly different speeds (Juggle, Pride 2015, Sinelon and
// more) then all start in step and move as one cluster for minutes. Picked once, so every start is the same:
// - Juggle's dots are spread at every speed;
// - the low 16 bits are small (1500), so effects that keep 16 bit times starting at 0 (ICU and others) start
//   at once, as on most lights;
// - in whole seconds as 16 bits (WLED's random palette timer) it is 1 s, so the random palette changes 5 s
//   later as on a light that just changed it, and random effects draw the same numbers as from millis() 0.
export const START_MS = 65_537_500;

// Palettes that are not part of this program, and what is shown instead (see palettes.tsv).
// Fire falls back to Lava; the others to the effect's own default colors.
export const PALETTE_OFF = new Map([[16, 0], [17, 0], [24, 0], [27, 0], [28, 0], [29, 0], [31, 0], [33, 0], [35, 8], [36, 0]]);

/** Compiles once. `source` is a URL string (browser) or bytes (tests). */
export async function compile(source) {
  if (typeof source !== 'string') return WebAssembly.compile(source);
  const res = await fetch(source);
  if (!res.ok) throw new Error(`effects file: HTTP ${res.status}`);
  return WebAssembly.compile(await res.arrayBuffer()); // works with any content type
}

const env = { js_fmod: (a, b) => a % b };
for (const k of ['sin', 'cos', 'tan', 'exp', 'log', 'log2', 'log10', 'pow', 'atan2', 'acos', 'asin']) env[`js_${k}`] = Math[k];

/** Text data of every effect: [[id, data], ...]. Used by the build script and the tests. */
export function listEffects(module) {
  const x = new WebAssembly.Instance(module, { env }).exports;
  x.__wasm_call_ctors(); x.init(10, 1, 1);
  const out = [];
  for (let i = 0; i < x.modes(); i++) {
    const b = new Uint8Array(x.memory.buffer);
    let p = x.modeData(i), s = '';
    while (b[p]) s += String.fromCharCode(b[p++]);
    if (s !== 'RSVD') out.push([i, s]);
  }
  return out;
}

export class Segment {
  /** @param module compiled WebAssembly.Module  @param look see codec.js */
  constructor(module, w, h, look, meta = {}, seed = 1) {
    if (!(w >= 1 && h >= 1 && w * h <= MAX_PIXELS)) throw new RangeError(`size ${w}x${h}`);
    this.w = w; this.h = h; this.n = w * h; this.fx = look.fx;
    this.x = new WebAssembly.Instance(module, { env }).exports;
    this.x.__wasm_call_ctors();
    if (!this.x.init(w, h, seed)) throw new Error('no memory for the light');
    this.apply(look, meta);
    this.ptr = 0; this.started = false;
  }

  apply(look, meta = {}) {
    const [a, b, c] = look.col.map((v) => v >>> 0);
    // Effects whose own default palette is not included use the stand in for "Default" as well.
    let pal = look.pal > 71 ? 0 : PALETTE_OFF.get(look.pal) ?? look.pal;
    if (look.pal === 0 && PALETTE_OFF.get(meta.pal) && !meta.slots) pal = PALETTE_OFF.get(meta.pal);
    this.x.set(look.fx, look.sx, look.ix, pal, a, b, c, look.c1, look.c2, look.c3, look.o1, look.o2, look.o3, (look.m12 ?? meta.m12 ?? 0) & 7);
  }

  /** One frame `ms` after the last. The first frame of an instance is START_MS + ms into the light's uptime
   *  (the effect itself still starts fresh: its first call is on that frame). */
  tick(ms = FRAME_MS) { this.ptr = this.x.tick(this.started ? ms : START_MS + ms); this.started = true; }

  /** Current pixels, 0xWWRRGGBB each. Valid until the next tick. */
  pixels() { return new Uint32Array(this.x.memory.buffer, this.ptr, this.n); }

  /** The 16 colors of the palette in use, [r,g,b] each. Call after a tick. */
  palette() {
    const b = new Uint8Array(this.x.memory.buffer, this.x.palette(), 48);
    return Array.from({ length: 16 }, (_, i) => [b[i * 3], b[i * 3 + 1], b[i * 3 + 2]]);
  }
}
