// Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2.
// Writes effects.json (effect ids and their WLED data text, palette names) next to effects.wasm.
import { readFileSync, writeFileSync } from 'node:fs';
import { compile, listEffects, PALETTE_OFF } from '../../src/sim/engine/engine.js';
const dir = new URL('../../src/sim/engine/', import.meta.url);
const all = listEffects(await compile(readFileSync(new URL('effects.wasm', dir))));
// Copy Segment needs a second segment, Slow Transition has nothing to show in a preview.
const effects = all.filter(([id]) => id !== 77 && id !== 219);
const src = readFileSync(process.argv[2], 'utf8'); // WLED v16.0.1 wled00/FX_fcn.cpp, for the palette names
const palettes = JSON.parse(/JSON_palette_names.*?R"=====\((.*?)\)====="/s.exec(src)[1]);
writeFileSync(new URL('effects.json', dir), JSON.stringify({ effects, palettes, off: [...PALETTE_OFF.keys()] }));
console.log(effects.length, 'effects', palettes.length, 'palettes');
