// Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2.
// Marks effects that can go over the flash limit (src/scripts/sim/flash.js) with some setting:
// speeds and intensities 0 to 255, the flash prone palettes (Red Flash, Blink Red, Rainbow Bands), white
// and red colors, strip and matrix. Writes the ids to effects.json ("flash"). The page also measures every
// look before it plays, so this list only decides which effects always ask first.
import { readFileSync, writeFileSync } from 'node:fs';
import { compile } from '../../src/sim/engine/engine.js';
import { parseEffect, newState, segment, withEffect } from '../../src/scripts/sim/codec.js';
import { probe } from '../../src/scripts/sim/player.js';
import { LIMIT } from '../../src/scripts/sim/flash.js';
const file = new URL('../../src/sim/engine/effects.json', import.meta.url);
const data = JSON.parse(readFileSync(file));
const module = await compile(readFileSync(new URL('effects.wasm', file)));
const effects = new Map(data.effects.map((e) => [e[0], parseEffect(e)]));
// An effect once listed stays listed: a rescan only adds.
const before = new Set(data.flash ?? []);
export const VARIANTS = [{}, { sx: 255 }, { sx: 255, ix: 255 }, { ix: 255 }, { sx: 0, ix: 255 }, { sx: 192, ix: 64 }, { pal: 66, sx: 255 }, { pal: 67, sx: 255 }, { pal: 66 }, { pal: 67 }, { pal: 12, sx: 255 }, { pal: 0, col: [0xffffff, 0, 0xffffff], sx: 255, ix: 255 }, { pal: 0, col: [0xff0000, 0, 0xffffff], sx: 255 }, { c1: 255, c2: 255, c3: 31, o1: 1, o2: 1, o3: 1, sx: 255 }, { c1: 0, c2: 0, c3: 0, sx: 255, ix: 255 }];
// An effect always asks first when it flashes at its own defaults, or when chance can make it flash
// later than the six second test run of the page would show (other seeds, twelve seconds).
const out = [];
for (const e of effects.values()) {
  let why = '';
  for (const [shape, n, w, h] of [['strip', 60, 16, 16], ['matrix', 60, 16, 16]]) {
    if (shape === 'strip' && e.only2D) continue;
    for (const v of VARIANTS) {
      const st = newState({ shape, n, w, h, segs: [{ ...withEffect(segment({ col: [0xffa000, 0, 0] }), e), ...v }] });
      const page = probe(module, effects, st, 6, 1) > LIMIT;
      if (page && v === VARIANTS[0]) { why = 'defaults'; break; }
      if (!page) for (const seed of [7, 99, 1234]) if (probe(module, effects, st, 12, seed) > LIMIT) { why = `chance ${JSON.stringify(v)}`; break; }
      if (why) break;
    }
    if (why) break;
  }
  if (!why && (e.sound || /strobe|blink|lightning|police|firework|flash|sparkle|starburst/i.test(e.name))) why = 'name or sound';
  if (!why && before.has(e.id)) why = 'listed before';
  if (why) out.push([e.id, e.name, why]);
}
data.flash = out.map((x) => x[0]);
writeFileSync(file, JSON.stringify(data));
console.log(out.length, 'of', effects.size); for (const x of out) console.log(x.join(' | '));
