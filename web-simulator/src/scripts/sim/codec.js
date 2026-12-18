/*! Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2. Source: https://github.com/MeowScript-LLC/fx-eupl-src/tree/web-simulator-1.0.8 */
// Looks: defaults, share links, WLED JSON, WLED web links, preset files. Pure functions, no DOM.
// Tests: tests/sim.test.mjs.

import { PALETTE_OFF } from '../../sim/engine/engine.js';
import { SCRIPT_NAMES, SCRIPT_STARTS, SCRIPT_IDS } from './scripts-table.js';

export const LIMITS = { strip: 600, side: 32, segs: 8, name: 40, file: 1024 * 1024, presets: 250, palettes: 72 };
export const DEFAULTS = { sx: 128, ix: 128, c1: 128, c2: 128, c3: 16, o1: 0, o2: 0, o3: 0, pal: 0 };
const LAYOUT = { start: 0, stop: 0, startY: 0, stopY: 0, grp: 1, spc: 0, of: 0, rev: 0, mi: 0, rY: 0, mY: 0, tp: 0, bri: 255, on: 1 };

/** Whole number in lo..hi from a number, a boolean or a digit string. Anything else (objects included,
 *  which could run code while being turned into a number) gives dflt. */
export const clampInt = (v, lo, hi, dflt) => {
  const n = typeof v === 'boolean' ? Number(v) : typeof v === 'number' ? v : typeof v === 'string' && /^-?\d{1,15}$/.test(v) ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.trunc(n))) : dflt;
};

/** Effect data string -> { name, sliders, checks, slots, flags, is2D, only2D, sound, defaults } */
export function parseEffect([id, data]) {
  const at = data.indexOf('@');
  const name = at < 0 ? data : data.slice(0, at);
  const [sl = '', cols = '', pal = '', flags = '', defs = ''] = at < 0 ? [] : data.slice(at + 1).split(';');
  const label = (v, d) => (v === undefined || v === '' ? null : v === '!' ? d : v.trim());
  const s = at < 0 ? ['!', '!'] : sl.split(',');
  const d = {};
  // "Flow Stripe" has its defaults in the flags field. WLED reads them from anywhere after the last ";".
  for (const part of (defs || (flags.includes('=') ? flags : '')).split(',')) {
    const [k, v] = part.split('=');
    if (v !== undefined && /^\d+$/.test(v)) d[k.trim()] = Number(v);
  }
  const f = flags.includes('=') ? '' : flags;
  const only2D = f.includes('2') && !f.includes('1') && !f.includes('0');
  const dflt = ['Speed', 'Intensity', 'Custom 1', 'Custom 2', 'Custom 3', 'Option 1', 'Option 2', 'Option 3'];
  return {
    id, name, only2D, is2D: f.includes('2'), sound: /[vf]/.test(f),
    sliders: [0, 1, 2, 3, 4].map((i) => label(s[i], dflt[i])),
    checks: [5, 6, 7].map((i) => label(s[i], dflt[i])),
    slots: at < 0 ? [true, true, true] : [0, 1, 2].map((i) => Boolean(cols.split(',')[i])),
    usesPalette: at < 0 || Boolean(pal),
    defaults: d, meta: { pal: d.pal ?? 0, m12: d.m12 ?? 0, slots: at < 0 || cols.split(',').some(Boolean) },
  };
}

export function segment(over = {}) {
  return { fx: 0, ...DEFAULTS, ...LAYOUT, col: [0xffa000, 0, 0], ...over };
}

export function newState(over = {}) {
  return { shape: 'strip', n: 60, w: 16, h: 16, bri: 255, segs: [segment()], ...over };
}

/** A segment with an effect and WLED's own start values for it. */
export function withEffect(seg, eff) {
  const d = eff.defaults, next = { ...seg, fx: eff.id };
  for (const k of ['sx', 'ix', 'c1', 'c2', 'c3', 'o1', 'o2', 'o3']) next[k] = d[k] ?? DEFAULTS[k];
  if (d.pal !== undefined) next.pal = d.pal;
  delete next.m12;
  return next;
}

// ---------- colors ----------
export const hex6 = (c) => (c & 0xffffff).toString(16).padStart(6, '0');
const hexC = (c) => (c >>> 24 ? (c >>> 0).toString(16).padStart(8, '0') : hex6(c));
/** WLED color: [r,g,b], [r,g,b,w], "RRGGBB", "WWRRGGBB" or "#rrggbb". Anything else: null. */
export function readColor(v) {
  if (Array.isArray(v)) {
    if (v.length < 3 || v.length > 5) return null;
    const [r, g, b, w = 0] = v.map((x) => clampInt(x, 0, 255, NaN));
    return [r, g, b, w].some(Number.isNaN) ? null : ((w << 24) | (r << 16) | (g << 8) | b) >>> 0;
  }
  if (typeof v === 'string' && /^#?([0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)) return parseInt(v.replace('#', ''), 16) >>> 0;
  return null;
}

// ---------- share link ----------
// #v=1&s=60&b=255&g=<seg>~<seg>      s: LED count, or 16x16 for a matrix
// A look carries no name or other free text. Old links may still hold t=<name>: it is never read.
// seg: fx.sx.ix.pal.c1.c2.c3.options.col1.col2.col3[.start.stop.startY.stopY.grp.spc.of.flags.bri]
// The part after # never leaves the browser.
export function encode(st) {
  const p = new URLSearchParams();
  p.set('v', '1');
  p.set('s', st.shape === 'matrix' ? `${st.w}x${st.h}` : String(st.n));
  if (st.bri !== 255) p.set('b', String(st.bri));
  const segs = st.segs.map((g) => {
    const a = [g.fx, g.sx, g.ix, g.pal, g.c1, g.c2, g.c3, g.o1 | (g.o2 << 1) | (g.o3 << 2), ...g.col.map(hexC)];
    const flags = g.rev | (g.mi << 1) | (g.rY << 2) | (g.mY << 3) | (g.tp << 4) | ((g.on ? 0 : 1) << 5);
    const b = [g.start, g.stop, g.startY, g.stopY, g.grp, g.spc, g.of, flags, g.bri];
    return (b.join('.') === '0.0.0.0.1.0.0.0.255' ? a : a.concat(b)).join('.');
  });
  p.set('g', segs.join('~'));
  return p.toString();
}

/** Reads the part after #. Returns null for anything that is not one of our links. Every value is clamped. */
export function decode(hash, known = null) {
  let p;
  try { p = new URLSearchParams(String(hash || '').replace(/^#/, '').slice(0, 4000)); } catch { return null; }
  if (p.get('v') !== '1' || !p.get('g')) return null;
  const st = newState({ segs: [] });
  const m = /^(\d{1,3})x(\d{1,3})$/.exec(p.get('s') || '');
  if (m) {
    st.shape = 'matrix';
    st.w = clampInt(m[1], 1, LIMITS.side, 16); st.h = clampInt(m[2], 2, LIMITS.side, 16);
  } else st.n = clampInt(p.get('s') ?? 60, 1, LIMITS.strip, 60);
  st.bri = clampInt(p.get('b') ?? 255, 1, 255, 255);
  for (const raw of p.get('g').split('~').slice(0, LIMITS.segs)) {
    const f = raw.split('.');
    if (f.length < 11 || !/^\d+$/.test(f[0])) return null;
    const byte = (i, d, hi = 255) => clampInt(f[i] ?? d, 0, hi, d);
    const o = byte(7, 0, 7);
    const g = segment({
      fx: byte(0, 0), sx: byte(1, 128), ix: byte(2, 128), pal: palette(byte(3, 0)), c1: byte(4, 128), c2: byte(5, 128), c3: byte(6, 16, 31),
      o1: o & 1, o2: (o >> 1) & 1, o3: (o >> 2) & 1,
      col: [8, 9, 10].map((i) => readColor(f[i]) ?? 0),
    });
    if (f.length > 11) {
      const fl = byte(18, 0, 63);
      Object.assign(g, {
        start: byte(11, 0, LIMITS.strip), stop: byte(12, 0, LIMITS.strip), startY: byte(13, 0, LIMITS.side), stopY: byte(14, 0, LIMITS.side),
        grp: Math.max(1, byte(15, 1)), spc: byte(16, 0), of: byte(17, 0, LIMITS.strip),
        rev: fl & 1, mi: (fl >> 1) & 1, rY: (fl >> 2) & 1, mY: (fl >> 3) & 1, tp: (fl >> 4) & 1, on: fl & 32 ? 0 : 1,
        bri: byte(19, 255),
      });
    }
    if (known && !known.has(g.fx)) g.fx = 0;
    st.segs.push(g);
  }
  fitSegments(st);
  return st.segs.length ? st : null;
}

/** Palettes the simulator has (0 to 71). Others (custom palettes of a light) play as Default. */
const palette = (v) => (v < LIMITS.palettes ? v : 0);

/** Every segment inside the light: start before stop, offset shorter than the segment. A segment that
 *  does not fit is reset to the whole light (on that axis). stop 0 means "to the end". Palettes outside
 *  the simulator become Default, except with `ownPalettes` (the visitor's own presets file: the light's
 *  custom palettes, up to 255, stay in the JSON and the light link; the simulator plays them as Default). */
export function fitSegments(st, ownPalettes = false) {
  const matrix = st.shape === 'matrix', limX = matrix ? st.w : st.n, limY = matrix ? st.h : 1;
  for (const g of st.segs) {
    g.stop = Math.min(g.stop, limX);
    if (g.start >= limX || (g.stop && g.start >= g.stop)) { g.start = 0; g.stop = 0; }
    if (matrix) {
      g.stopY = Math.min(g.stopY, limY);
      if (g.startY >= limY || (g.stopY && g.startY >= g.stopY)) { g.startY = 0; g.stopY = 0; }
    } else { g.startY = 0; g.stopY = 0; }
    const len = (g.stop || limX) - g.start;
    g.of = Math.min(g.of, len - 1);
    g.pal = ownPalettes ? Math.min(255, Math.max(0, g.pal)) : palette(g.pal);
  }
  return st;
}

// ---------- text cleaning for the printed card ----------
// An emoji: a character with the Unicode Emoji property above ASCII (digits, # and * count only as a keycap).
const isEmoji = (c) => c !== undefined && c.codePointAt(0) > 0x7f && /\p{Emoji}/u.test(c);
// Step 2: controls, format characters, separators, private use, lone surrogates, unassigned, every
// Default_Ignorable_Code_Point, and the listed look-alike blanks.
const REMOVE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cs}\p{Cn}\p{Default_Ignorable_Code_Point}\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u2060-\u2064\u3164\uffa0\ufe00-\ufe0f\ufff0-\ufff8\u200b-\u200f\u202a-\u202e\u2066-\u2069\u{1d173}-\u{1d17a}\u{e0000}-\u{e0fff}]/u;
// A joiner stays between two letters or marks with the same Unicode Script property, any script;
// Common and Inherited never count. The Script comes from a static range table of Unicode 15.1
// (scripts-table.js, binary search): the same answer on every platform and no slow first lookups.
/** Script name of one character, or null for Common, Inherited and Unknown. */
export function scriptOf(c) {
  const cp = c.codePointAt(0);
  let lo = 0, hi = SCRIPT_STARTS.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (SCRIPT_STARTS[mid] <= cp) lo = mid; else hi = mid - 1; }
  const id = SCRIPT_IDS[lo], name = id < 0 ? null : SCRIPT_NAMES[id];
  return name === 'Common' || name === 'Inherited' ? null : name;
}
const LETTER = /^[\p{L}\p{M}]$/u;
const sameScript = (a, b) => a !== undefined && b !== undefined && LETTER.test(a) && LETTER.test(b) && scriptOf(a) !== null && scriptOf(a) === scriptOf(b);
const FLAGS = new Set(['gbeng', 'gbsct', 'gbwls']);
const TAG = (c) => c !== undefined && c.codePointAt(0) >= 0xe0020 && c.codePointAt(0) <= 0xe007e;
const graphemes = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const MAX_SCALARS = 200;
const RAW_SCALARS = 1024; // the input is cut to this before any step

/** Step 2: removes invisible and control characters; keeps joiners between emoji or
 *  same-script letters, one FE0F after an emoji (or a keycap base before U+20E3), and whole flag tag
 *  sequences (which count as one emoji neighbour). */
function strip(cps) {
  const out = [];
  let prev;
  for (let i = 0; i < cps.length; i++) {
    const c = cps[i];
    // Only the three RGI subdivision flags keep their tags; every other tag character goes and a
    // lone black flag stays a black flag.
    if (c === '\u{1f3f4}' && TAG(cps[i + 1])) {
      let j = i + 1; while (TAG(cps[j])) j++;
      const tags = cps.slice(i + 1, j).map((t) => String.fromCharCode(t.codePointAt(0) - 0xe0000)).join('');
      if (cps[j] === '\u{e007f}' && FLAGS.has(tags)) { out.push(...cps.slice(i, j + 1)); prev = c; i = j; continue; }
    }
    // the next character as it will be seen: a flag tag sequence starts with the black flag, an emoji
    const next = cps[i + 1];
    let keep;
    if (c === '\u200d') keep = (isEmoji(prev) && isEmoji(next)) || sameScript(prev, next);
    else if (c === '\u200c') keep = sameScript(prev, next);
    else if (c === '\ufe0f') keep = out[out.length - 1] !== '\ufe0f' && (isEmoji(prev) || (/^[0-9#*]$/.test(prev ?? '') && next === '\u20e3'));
    else keep = !REMOVE.test(c);
    if (!keep) continue;
    out.push(c);
    // A kept FE0F carries the emoji before it on (heart, FE0F, ZWJ, fire stays one emoji).
    if (c !== '\ufe0f') prev = c;
  }
  return out;
}

/** Text the visitor typed for the printed card, or a preset name from the visitor's own presets file for
 *  the list on the page (both shown with textContent, never put into a look or sent to a light): no
 *  invisible characters, no direction marks, at most 40 characters as people count them. Anything that is
 *  not text gives ''. Linear time. Looks themselves carry no name or other text. */
export function cleanText(v) {
  if (typeof v === 'number') v = String(v);
  if (typeof v !== 'string') return '';
  // Cut, remove, normalize, remove again (a removed character never composes with a mark).
  const raw = [...v.slice(0, RAW_SCALARS * 2)].slice(0, RAW_SCALARS);
  let text = strip([...strip(raw).join('').normalize('NFKC')]).join('');
  // Step 3b: at most two combining marks after each character (no "Zalgo" names).
  let marks = 0, kept = '';
  for (const c of text) {
    if (/[\p{Mn}\p{Me}]/u.test(c)) { if (++marks > 2) continue; } else marks = 0;
    kept += c;
  }
  // Step 4: blank-looking symbols count as white space (U+2800 braille blank), then runs collapse.
  text = kept.replace(/\u2800/g, ' ').replace(/\s+/gu, ' ').trim();
  // Step 5: 40 characters as people count them, never more than 200 code points, trimmed again.
  let res = '', n = 0, count = 0;
  for (const x of graphemes ? graphemes.segment(text) : [...text].map((segment) => ({ segment }))) {
    const k = [...x.segment].length;
    if (++count > LIMITS.name || n + k > MAX_SCALARS) break;
    res += x.segment; n += k;
  }
  res = res.trim();
  // Only marks and white space is no name.
  return /[^\p{M}\s]/u.test(res) ? res : '';
}

// ---------- flashing light warning ----------
/** Effects that strobe when fast: a warning from speed 128 up, any other effect from 200 up. */
export const FAST_FLASH = [5, 7, 12, 13, 14, 16, 19, 28, 29, 30, 34, 37, 45, 54, 78, 82, 116];
const FAST = new Set(FAST_FLASH);
/** True when this segment is on the flash list or fast enough to flash (these rules alone).
 *  This is NOT the warning gate: every received look asks before it is drawn, whatever this returns
 *  (PageGate in player.js). Used for the light link note, the demo looks and Surprise me.
 *  `flashIds`: the effects known to flash, or null when that list could not be read (then always true).
 *  `known` (optional): the effect numbers that exist; any other number counts as listed. */
export function onFlashList(g, flashIds, known = null) {
  if (!flashIds) return true;
  const fx = Number(g.fx), sx = Number(g.sx);
  if (known && !known.has(fx)) return true;
  return flashIds.has(fx) || (fx !== 0 && sx >= 200) || (FAST.has(fx) && sx >= 128);
}

// ---------- for a light ----------
/** Body for WLED's JSON address (POST /json/state). No stop for a single whole segment, so the light keeps
 *  its own LED count. `effects`: the effect list, for the matrix layout (m12) the preview used. */
export const MAX_SEGS = 64; // WLED's highest segment limit (maxseg); a light ignores ids above its own. Ids above the look's last are cleared
export function toWledJson(st, effects = null) {
  const whole = isWhole(st), matrix = st.shape === 'matrix';
  const seg = st.segs.map((g, id) => ({
    id,
    // Everything that shapes the picture is carried, so the light shows what the preview showed
    // and the test run measured. A whole look starts at the first LED and keeps the light's own length.
    ...(whole ? { start: 0, ...(matrix ? { startY: 0 } : {}) } : { start: g.start, stop: g.stop || (matrix ? st.w : st.n),
      ...(matrix ? { startY: g.startY, stopY: g.stopY || st.h } : {}) }),
    grp: g.grp, spc: g.spc, of: g.of,
    // WLED turns a segment with brightness 0 off and then back on at its old brightness when "on"
    // is true, so such a segment is sent as off, without a brightness.
    ...(g.on && g.bri > 0 ? { on: true, bri: g.bri } : { on: false }),
    rev: Boolean(g.rev), mi: Boolean(g.mi),
    // The matrix layout of the effect is always sent; the light would keep its own otherwise
    // A strip look sends m12 0 too, so a matrix light shows it as one line of pixels, as tested
    ...(matrix ? { rY: Boolean(g.rY), mY: Boolean(g.mY), tp: Boolean(g.tp), m12: (g.m12 ?? effects?.get(g.fx)?.meta?.m12 ?? 0) & 7 } : { m12: 0 }),
    // Frozen off, color temperature and blend mode at their defaults, so nothing left on the light changes the look
    frz: false, cct: 127, bm: 0,
    fx: g.fx, sx: g.sx, ix: g.ix, pal: g.pal, c1: g.c1, c2: g.c2, c3: g.c3,
    o1: Boolean(g.o1), o2: Boolean(g.o2), o3: Boolean(g.o3),
    col: g.col.map((c) => (c >>> 24 ? [(c >> 16) & 255, (c >> 8) & 255, c & 255, c >>> 24] : [(c >> 16) & 255, (c >> 8) & 255, c & 255])),
  }));
  // The light's other segments are cleared ({"stop":0} removes a segment in WLED)
  for (let id = st.segs.length; id < MAX_SEGS; id++) seg.push({ id, stop: 0 });
  return { on: true, bri: st.bri, seg };
}

/** Segments that share LEDs. A light draws them differently from this preview (WLED 16
 *  blends them, 0.15 lets each repaint at its own pace), so such a look is never sent to a light. */
export function overlaps(st) {
  const matrix = st.shape === 'matrix', W = matrix ? st.w : st.n, H = matrix ? st.h : 1;
  const box = (g) => [g.start, g.stop || W, matrix ? g.startY : 0, matrix ? g.stopY || H : 1];
  const b = st.segs.map(box);
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
    const [a0, a1, a2, a3] = b[i], [c0, c1, c2, c3] = b[j];
    if (a0 < c1 && c0 < a1 && a2 < c3 && c2 < a3) return true;
  }
  return false;
}

/** The web light link (toWinLink) sets one plain segment over the whole light. Offered only when that is the
 *  look: one whole segment, a 1D effect only on a strip, and an effect every WLED from 0.15 has
 *  (0.15 lacks 151, 161 and everything from 187 on). */
export const linkable = (st, effects) => isWhole(st) && st.segs[0].on && !(st.shape === 'matrix' && !effects.get(st.segs[0].fx)?.only2D) && st.segs[0].fx < 187 && st.segs[0].fx !== 151 && st.segs[0].fx !== 161;

export const isWhole = (st) => st.segs.length === 1 && encode({ ...st, segs: st.segs }).split('&g=')[1].split('.').length === 11;

/** Address typed by a person -> host[:port], or null. Only private addresses, .local names and single
 *  words are accepted, so this page never makes a link to some other site. */
export function readHost(v) {
  const h = String(v || '').slice(0, 300).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); // bounded input
  const m = /^([a-z0-9.-]+?)(:\d{1,5})?$/.exec(h);
  if (!m) return null;
  const port = m[2] ?? '';
  if (port && (Number(port.slice(1)) < 1 || Number(port.slice(1)) > 65535)) return null;
  // What a browser would really connect to: 0x0a000001, 167772161 and 10.1 are all 10.0.0.1.
  let name;
  try { name = new URL(`http://${m[1]}/`).hostname; } catch { return null; }
  if (/^\d+(\.\d+){3}$/.test(name)) {
    const o = name.split('.').map(Number);
    if (o.some((x) => x > 255)) return null;
    const priv = o[0] === 10 || (o[0] === 192 && o[1] === 168) || (o[0] === 172 && o[1] >= 16 && o[1] <= 31) || (o[0] === 169 && o[1] === 254) || (o[0] === 100 && o[1] >= 64 && o[1] <= 127) || (o[0] === 4 && o[1] === 3 && o[2] === 2 && o[3] === 1);
    return priv ? name + port : null;
  }
  if (name !== m[1] || !/[a-z]/.test(name)) return null;
  return /^[a-z0-9-]+(\.(local|lan|home|internal|home\.arpa))?$/.test(name) ? name + port : null;
}

/** WLED web link for the first segment: http://<light>/win&FX=... opens in a normal tab. */
export function toWinLink(st, host) {
  const g = st.segs[0];
  const q = [['A', st.bri], ['FX', g.fx], ['SX', g.sx], ['IX', g.ix], ['FP', g.pal], ['X1', g.c1], ['X2', g.c2], ['X3', g.c3], ['M1', g.o1], ['M2', g.o2], ['M3', g.o3],
    ['CL', 'h' + hexC(g.col[0])], ['C2', 'h' + hexC(g.col[1])], ['C3', 'h' + hexC(g.col[2])]];
  return `http://${host}/win&T=1&${q.map(([k, v]) => `${k}=${v}`).join('&')}`;
}

// ---------- preset files ----------
/** Reads a presets.json (or one state). Never throws. */
export function parsePresets(text, known = null) {
  try { return readPresets(text, known); } catch { return { presets: [], error: 'shape' }; }
}

function readPresets(text, known) {
  const out = { presets: [], error: null };
  if (typeof text !== 'string' || text.length > LIMITS.file) return { ...out, error: 'size' };
  let j;
  try { j = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { return { ...out, error: 'json' }; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return { ...out, error: 'shape' };
  if (j.state && typeof j.state === 'object') j = j.state;
  const entries = j.seg ? [['1', j]] : Object.entries(j);
  for (const [id, p] of entries) {
    if (out.presets.length >= LIMITS.presets) break;
    // WLED preset ids are 1 to 250 (0 is the light's own start state in a backup).
    if (!/^\d{1,3}$/.test(id) || Number(id) < 1 || Number(id) > LIMITS.presets || !p || typeof p !== 'object' || Array.isArray(p) || !Object.keys(p).length) continue;
    // The preset's name is for the list on this page only (the visitor's own file, cleaned, set with
    // textContent). It never goes into the look: links, embeds, cards and titles carry no name.
    const item = { id: Number(id), name: cleanText(p.n), kind: 'look', state: null, notes: [] };
    if (p.playlist) item.kind = 'playlist';
    else if (p.on === false && !p.seg) item.kind = 'off';
    else if (!p.seg) item.kind = 'command';
    else {
      item.state = readState(p, item.notes, known);
    }
    out.presets.push(item);
  }
  if (!out.presets.length) out.error = 'none';
  return out;
}

function readState(p, notes, known) {
  const raw = (Array.isArray(p.seg) ? p.seg : [p.seg]).filter((s) => s && typeof s === 'object' && s.stop !== 0);
  const note = (k) => { if (!notes.includes(k)) notes.push(k); };
  const segs = [];
  let maxX = 0, maxY = 0;
  for (const s of raw.slice(0, LIMITS.segs)) {
    const b = (k, d, hi = 255) => clampInt(s[k], 0, hi, d);
    const bit = (k, d = 0) => (s[k] === undefined ? d : s[k] === true || s[k] === 1 ? 1 : 0);
    const col = (Array.isArray(s.col) ? s.col : []).slice(0, 3).map((c) => readColor(c) ?? 0);
    while (col.length < 3) col.push(0);
    if (!Array.isArray(s.col)) col[0] = 0xffa000;
    const g = segment({
      fx: b('fx', 0), sx: b('sx', 128), ix: b('ix', 128), pal: b('pal', 0), c1: b('c1', 128), c2: b('c2', 128), c3: b('c3', 16, 31),
      o1: bit('o1'), o2: bit('o2'), o3: bit('o3'), col,
      start: b('start', 0, 4096), stop: b('stop', 0, 4096), startY: b('startY', 0, 255), stopY: b('stopY', 0, 255),
      grp: Math.max(1, b('grp', 1)), spc: b('spc', 0), of: b('of', 0, 4096),
      rev: bit('rev'), mi: bit('mi'), rY: bit('rY'), mY: bit('mY'), tp: bit('tp'), bri: Math.max(0, b('bri', 255)), on: bit('on', 1),
    });
    // As WLED reads it, brightness 0 turns the segment off (and "on" after it turns it back on at
    // its old brightness, full here)
    if (g.bri === 0) { g.bri = 255; g.on = s.on === undefined ? 0 : bit('on', 0); }
    if (s.m12 !== undefined) g.m12 = b('m12', 0, 4);
    if (known && !known.has(g.fx)) { note('effect'); g.fx = 0; }
    if (g.pal >= LIMITS.palettes || PALETTE_OFF.has(g.pal)) note('palette');
    if (s.frz) note('frozen');
    if (s.i) note('pixels');
    maxX = Math.max(maxX, g.stop); maxY = Math.max(maxY, g.stopY);
    segs.push(g);
  }
  if (raw.length > LIMITS.segs) note('segments');
  if (!segs.length) segs.push(segment());
  const st = newState({ bri: clampInt(p.bri, 1, 255, 255), segs });
  if (maxY > 1) {
    st.shape = 'matrix';
    if (maxX > LIMITS.side || maxY > LIMITS.side) note('size');
    st.w = Math.min(LIMITS.side, maxX || 16); st.h = Math.min(LIMITS.side, maxY);
  } else if (maxX) {
    if (maxX > LIMITS.strip) note('size');
    st.n = Math.min(LIMITS.strip, maxX);
  }
  const limX = st.shape === 'matrix' ? st.w : st.n;
  fitSegments(st, true);
  for (const g of segs) {
    // A segment over the whole strip is the same as one without limits.
    if (segs.length === 1 && g.start === 0 && g.stop === limX && (st.shape === 'strip' || (g.startY === 0 && g.stopY === st.h))) { g.stop = 0; g.stopY = 0; }
  }
  return st;
}
