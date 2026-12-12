/*! Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2. Source: https://github.com/MeowScript-LLC/fx-eupl-src/tree/web-simulator-1.0.1 */
// Test runs of looks (player.js probe) away from the page, so a long one never holds up the page.
// First message: { module, effects } (the compiled effects and their text data). Then { id, st, seconds, seed }
// for each look (send: true for the test run before a real light, probeSend); the answer is { id, worst }. { id, parse } reads a presets file; the answer is { id, result }.
import { parseEffect, parsePresets } from './codec.js';
import { probe, probeSend } from './player.js';

let module = null, effects = null;
self.onmessage = ({ data }) => {
  if (data.module) { module = data.module; effects = new Map(data.effects.map((e) => [e[0], parseEffect(e)])); return; }
  if (data.parse !== undefined) {
    let result = { presets: [], error: 'shape' };
    try { result = parsePresets(data.parse, effects); } catch { /* a reason, as from parsePresets */ }
    self.postMessage({ id: data.id, result });
    return;
  }
  let worst = 99;
  try { if (module) worst = (data.send ? probeSend : probe)(module, effects, data.st, data.seconds, data.seed); } catch { /* counts as flashing */ }
  self.postMessage({ id: data.id, worst });
};
