// Simulator: share links, preset files, light links, engine, provenance, page rules.
// Page checks need a build: SIM_PREVIEW=1 npm run build.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { compile, Segment, listEffects, PALETTE_OFF, START_MS, FRAME_MS } from '../src/sim/engine/engine.js';
import { onFlashList, cleanText, decode, encode, newState, parseEffect, parsePresets, readColor, readHost, segment, toWinLink, toWledJson, withEffect, isWhole, overlaps, linkable, MAX_SEGS } from '../src/scripts/sim/codec.js';
import { stripFit, averageDots, liftColors, LIFT, DOT_KEEP, STRIP_PITCH, DOT_PITCH, layout, mustAsk, probe, probeSend, SEND_LENGTHS, SEND_MATRICES, SEND_STRIP_ON_MATRIX, WHITE_MODES, sendRuns, compose, build, Player, Consent, PageGate, CHOICE_KEY, CHOICE_MS, readChoice, saveChoice, clearChoice } from '../src/scripts/sim/player.js';
import { FlashMeter, LIMIT } from '../src/scripts/sim/flash.js';
import { differences } from '../scripts/sim-source-gate.mjs';
import { sourceFiles } from '../scripts/sim-source-package.mjs';
import * as release from '../src/lib/sim/release.mjs';
import * as en from '../src/lib/sim/copy.en.mjs';

const data = JSON.parse(readFileSync('src/sim/engine/effects.json'));
const effects = new Map(data.effects.map((e) => [e[0], parseEffect(e)]));
const module = await compile(readFileSync('src/sim/engine/effects.wasm'));
const rnd = (() => { let s = 42; return (n) => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s % n; }; })();

test('share link: 500 random looks survive encode and decode', () => {
  for (let i = 0; i < 500; i++) {
    const matrix = rnd(2) === 1;
    const st = newState({ shape: matrix ? 'matrix' : 'strip', n: matrix ? 60 : 1 + rnd(600), w: matrix ? 1 + rnd(32) : 16, h: matrix ? 2 + rnd(31) : 16, bri: 1 + rnd(255), segs: [] });
    // Segments inside the light (start before stop, offset shorter than the segment): those survive as they are.
    const X = matrix ? st.w : st.n, Y = matrix ? st.h : 1;
    const span = (lim) => { const a = rnd(lim), b = rnd(2) ? 0 : a + 1 + rnd(lim - a); return [a, b]; };
    for (let k = 1 + rnd(8); k--;) {
      const [start, stop] = span(X), [startY, stopY] = matrix ? span(Y) : [0, 0];
      st.segs.push(segment({ fx: rnd(220), sx: rnd(256), ix: rnd(256), pal: rnd(72), c1: rnd(256), c2: rnd(256), c3: rnd(32), o1: rnd(2), o2: rnd(2), o3: rnd(2), col: [rnd(0x1000000), rnd(0x1000000), rnd(0x7fffffff)], ...(rnd(2) ? { start, stop, startY, stopY, grp: 1 + rnd(9), spc: rnd(9), of: rnd((stop || X) - start), rev: rnd(2), mi: rnd(2), rY: rnd(2), mY: rnd(2), tp: rnd(2), bri: rnd(256), on: rnd(2) } : {}) }));
    }
    assert.deepEqual(decode(`#${encode(st)}`), st);
  }
});
test('share link: junk never throws and never leaves the limits', () => {
  for (const h of [null, '', '#', '#v=1', '#v=2&g=1.2.3', '#v=1&g=abc', '#v=1&g=1.2', '#v=1&g=%', '%E0%A4%A', '#v=1&s=x&g=1.1.1.1.1.1.1.1.0.0']) assert.equal(decode(h), null, String(h));
  const st = decode('#v=1&s=999999&b=0&t=%3Cscript%3E%E2%80%AEx&g=999.-5.1e9.NaN.x..99.9.zz.fff.000000.9999.99999.-3.77.0.-1.9.255.999');
  assert.equal(st.n, 600); assert.equal(st.bri, 1); assert.equal(st.segs[0].fx, 255); assert.equal(st.segs[0].sx, 0); assert.equal(st.segs[0].ix, 128); assert.equal(st.segs[0].c3, 31); assert.equal(st.segs[0].grp, 1);
  assert.ok(!('name' in st), 'a name in the link is never read');
  for (let i = 0; i < 400; i++) { let s = '#v=1&s=16x16&g='; for (let k = 0; k < 60; k++) s += String.fromCharCode(33 + rnd(90)); const r = decode(s); if (r) assert.ok(r.segs.length <= 8 && r.w <= 32); }
  assert.equal(decode(`#v=1&g=${Array(50).fill('9.1.1.1.1.1.1.1.ff0000.0.0').join('~')}`).segs.length, 8);
  assert.equal(decode('#v=1&g=77.1.1.1.1.1.1.1.ff0000.0.0', effects).segs[0].fx, 0);
});
test('a plain look has a short link and leaves the end of the light to the light in the JSON', () => {
  const st = newState({ segs: [withEffect(segment(), effects.get(9))] });
  assert.ok(encode(st).length < 90); assert.ok(isWhole(st));
  const j = toWledJson(st); assert.deepEqual(Object.keys(j), ['on', 'bri', 'seg']); assert.ok(!('stop' in j.seg[0])); assert.equal(j.seg[0].start, 0); // on, brightness and layout are carried too
  assert.equal(j.seg[0].on, true); assert.equal(j.seg[0].bri, 255); assert.equal(j.seg[0].grp, 1); assert.equal(j.seg[0].spc, 0); assert.deepEqual(j.seg[0].col[0], [255, 160, 0]);
  const two = newState({ segs: [segment({ stop: 10 }), segment({ start: 10, stop: 60 })] });
  assert.equal(toWledJson(two).seg[1].start, 10);
});
test('the WLED JSON gives back exactly the look that was shown and measured', () => {
  const s = { fx: 23, sx: 255, ix: 255, col: [0xffffff, 0, 0] };
  const looks = [
    newState({ segs: [segment({ ...s, start: 0, stop: 1, on: 0 }), segment({ fx: 0, col: [0x2030ff, 0, 0], start: 1, stop: 60 })] }),
    newState({ segs: [segment({ ...s, on: 0 })] }),
    newState({ segs: [segment({ ...s, start: 0, stop: 60 }), segment({ fx: 0, col: [0x2030ff, 0, 0], start: 0, stop: 60 })] }),
    newState({ segs: [segment({ ...s, bri: 0 })] }),
    newState({ shape: 'matrix', w: 16, h: 16, segs: [segment({ ...s, startY: 2, stopY: 9, start: 3, stop: 7, grp: 2, spc: 1, of: 1, rev: 1, mi: 1, mY: 1, rY: 1, tp: 1 })] }),
    newState({ segs: [segment(s)] }), newState({ bri: 40, segs: [segment({ ...s, grp: 3, spc: 2 })] }),
  ];
  for (const st of looks) {
    const j = toWledJson(st);
    for (const g of j.seg.filter((x) => 'fx' in x)) for (const k of ['on', 'start', 'grp', 'spc', 'of', 'rev', 'mi', 'frz', 'cct', 'bm']) assert.ok(k in g, `${k} carried`);
    const back = parsePresets(JSON.stringify(j), effects).presets[0].state;
    // a segment at brightness 0 shows nothing: it is sent as off and comes back as off
    const same = { ...st, segs: st.segs.map((g) => (g.bri === 0 ? { ...g, on: 0, bri: 255 } : g)) };
    assert.equal(encode({ ...back, shape: st.shape, n: st.n, w: st.w, h: st.h }), encode(same));
  }
  // the web light link only for one plain whole segment
  assert.ok(isWhole(looks[5])); for (const i of [0, 1, 2, 3, 4, 6]) assert.ok(!isWhole(looks[i]), String(i));
});
test('brightness 0 is off, overlaps are never sent, m12 always, the light\'s other segments cleared', () => {
  const s = { fx: 16, sx: 100, ix: 255, col: [0xffffff, 0, 0xffffff] };
  // {"on":true,"bri":0} would turn the segment back on at full brightness on the light
  const b0 = toWledJson(newState({ segs: [segment({ ...s, bri: 0 })] })).seg[0];
  assert.equal(b0.on, false); assert.ok(!('bri' in b0));
  const imp = parsePresets(JSON.stringify({ 1: { seg: [{ fx: 16, bri: 0 }], n: 'x' } }), effects).presets[0].state.segs[0];
  assert.equal(imp.on, 0, 'imported brightness 0 is off');
  const imp2 = parsePresets(JSON.stringify({ 1: { seg: [{ fx: 16, bri: 0, on: true }], n: 'x' } }), effects).presets[0].state.segs[0];
  assert.deepEqual([imp2.on, imp2.bri], [1, 255], 'as WLED reads it: on after bri 0 turns it back on');
  // overlapping segments
  assert.ok(overlaps(newState({ segs: [segment({ ...s, start: 0, stop: 60 }), segment({ fx: 0, start: 0, stop: 20 })] })));
  assert.ok(overlaps(newState({ segs: [segment({ ...s, start: 0, stop: 30 }), segment({ fx: 0, start: 29, stop: 60 })] })));
  assert.ok(overlaps(newState({ segs: [segment({ ...s }), segment({ fx: 0, start: 10, stop: 20 })] })), 'stop 0 runs to the end');
  assert.ok(!overlaps(newState({ segs: [segment({ ...s, start: 0, stop: 30 }), segment({ fx: 0, start: 30, stop: 60 })] })));
  assert.ok(!overlaps(newState({ shape: 'matrix', w: 16, h: 16, segs: [segment({ ...s, start: 0, stop: 16, startY: 0, stopY: 8 }), segment({ fx: 0, start: 0, stop: 16, startY: 8, stopY: 16 })] })));
  assert.ok(overlaps(newState({ shape: 'matrix', w: 16, h: 16, segs: [segment({ ...s, start: 0, stop: 16, startY: 0, stopY: 9 }), segment({ fx: 0, start: 0, stop: 16, startY: 8, stopY: 16 })] })));
  // m12 always on a matrix (the effect's own when the look has none), and a 1D effect on a matrix is no link look
  const mx = newState({ shape: 'matrix', w: 16, h: 16, segs: [segment({ fx: 3, sx: 199 })] });
  assert.equal(toWledJson(mx, effects).seg[0].m12, effects.get(3).meta.m12);
  assert.equal(toWledJson({ ...mx, segs: [{ ...mx.segs[0], m12: 4 }] }, effects).seg[0].m12, 4);
  assert.equal(toWledJson(newState({ segs: [segment(s)] }), effects).seg[0].m12, 0, 'a strip look sends m12 0 (one line of pixels on a matrix light)');
  assert.ok(!linkable(mx, effects)); assert.ok(linkable(newState({ segs: [segment(s)] }), effects));
  const twoD = [...effects.values()].find((e) => e.only2D);
  assert.ok(linkable(newState({ shape: 'matrix', w: 16, h: 16, segs: [segment({ fx: twoD.id })] }), effects));
  // effects a WLED 0.15 light does not have: no link
  for (const fx of [151, 161, 187, 200, 217]) assert.ok(!linkable(newState({ segs: [segment({ fx })] }), effects), String(fx));
  assert.ok(!linkable(newState({ segs: [segment({ ...s, on: 0 })] }), effects));
  // the light's other segments are cleared, frz, cct and bm sent
  const j = toWledJson(newState({ segs: [segment(s), segment({ fx: 0, start: 30 })] }), effects);
  assert.equal(MAX_SEGS, 64, 'maxseg'); assert.equal(j.seg.length, MAX_SEGS); assert.deepEqual(j.seg[2], { id: 2, stop: 0 }); assert.deepEqual(j.seg.at(-1), { id: MAX_SEGS - 1, stop: 0 });
  assert.deepEqual([j.seg[0].frz, j.seg[0].cct, j.seg[0].bm], [false, 127, 0]);
});
test('the test run for a real light covers white dropped or shown and other lengths', () => {
  const s0 = { fx: 0, col: [0xff8800, 0, 0] };
  const run = (g, n = 60) => [probe(module, effects, newState({ n, segs: [segment(g)] })), probeSend(module, effects, newState({ n, segs: [segment(g)] }))];
  // white only in color 2 previews as white; a strip without white shows black there
  assert.deepEqual(run({ fx: 16, sx: 100, ix: 255, col: [0xffffff, 0xff000000, 0xffffff] }).map((x) => x > LIMIT), [false, true]);
  assert.ok(run({ fx: 109, sx: 199, ix: 128, col: [0xffffff, 0xff000000, 0xffffff] })[1] > LIMIT);
  // calm on the previewed 60 LEDs, over the limit on another length
  for (const [fx, sx] of [[33, 199], [62, 199], [105, 199]]) { const [a, b] = run({ fx, sx, col: [0xffffff, 0, 0xffffff] }); assert.ok(a <= LIMIT && b > LIMIT, `${fx}: ${a} ${b}`); }
  assert.deepEqual(SEND_LENGTHS, [...Array.from({ length: 32 }, (_, i) => i + 1), 48, 64, 96, 150, 300, 600, 1024]);
  assert.deepEqual(SEND_MATRICES, [[4, 4], [6, 6], [8, 8], [16, 8], [8, 16], [32, 8], [16, 16], [32, 16], [32, 32]]);
  assert.deepEqual(SEND_STRIP_ON_MATRIX, [[8, 8], [10, 10], [12, 12], [16, 16], [32, 8], [8, 32], [32, 32]]);
  assert.deepEqual(WHITE_MODES, [1, 0, 2, 3]);
  // a strip look runs on 39 lengths and on 7 matrices with m12 0 to 4; a matrix look on 9 sizes
  const sr = sendRuns(newState({ segs: [segment(s0)] }));
  assert.equal(sr.length, 1 + 39 + 35);
  assert.deepEqual(sr.slice(40).map(([x]) => [x.w, x.h, x.segs[0].m12]), SEND_STRIP_ON_MATRIX.flatMap(([w, h]) => [0, 1, 2, 3, 4].map((m) => [w, h, m])));
  assert.equal(sendRuns(newState({ shape: 'matrix', w: 16, h: 16, segs: [segment(s0)] })).length, 10);
  assert.equal(probeSend(module, effects, newState({ segs: [segment({ fx: 0, col: [0xff8800, 0, 0] })] })), 0, 'a calm look stays calm');
});
test('regression test: auto white, every short length, other matrix sizes, strip looks in every m12', () => {
  const W = (fx, o = {}) => segment({ ...withEffect(segment(), effects.get(fx)), ...o });
  const over = (st) => [probe(module, effects, st), probeSend(module, effects, st)];
  // looks that are calm as previewed, at or over the limit on some real light
  const looks = {
    'auto white max, Phased Noise blue': newState({ segs: [W(109, { sx: 199, col: [0x0000ff, 0, 0x0000ff] })] }),
    'auto white max, Pride 2015': newState({ segs: [W(63, { col: [0x0000ff, 0, 0x0000ff] })] }),
    'Rainbow Runner sx128 on 20 LEDs': newState({ segs: [W(33, { sx: 128, col: [0xffffff, 0, 0xffffff] })] }),
    'Meteor sx128 on 24 LEDs': newState({ segs: [W(76, { sx: 128, col: [0xffffff, 0, 0xffffff] })] }),
    'Wipe sx199 on a 16x16 light at m12 4': newState({ segs: [W(3, { sx: 199, col: [0xffffff, 0, 0] })] }),
    'Sweep Random sx199 on a matrix': newState({ segs: [W(36, { sx: 199, col: [0xffffff, 0, 0] })] }),
    'Spaceships on 8x8': newState({ shape: 'matrix', w: 16, h: 16, segs: [W(118)] }),
    'Black Hole on 8x8': newState({ shape: 'matrix', w: 16, h: 16, segs: [W(183)] }),
  };
  for (const [k, st] of Object.entries(looks)) { const [a, b] = over(st); assert.ok(a < LIMIT && b >= LIMIT, `${k}: preview ${a}, real light ${b}`); }
  // auto white: max adds the brightest channel, min the darkest
  const b = new Uint8ClampedArray(4), part = (c) => [{ g: segment({ bri: 255 }), lay: { map: [[0]] }, seg: { pixels: () => [c] } }];
  compose(part(0x00200040), b, 255, 1, 2); assert.deepEqual([...b.slice(0, 3)], [96, 64, 128]); // R 32, G 0, B 64: white 64
  compose(part(0x00200040), b, 255, 1, 3); assert.deepEqual([...b.slice(0, 3)], [32, 0, 64]); // white 0
  compose(part(0x00204060), b, 255, 1, 3); assert.deepEqual([...b.slice(0, 3)], [64, 96, 128]); // white 32
  compose(part(0x80200040), b, 255, 1, 1); assert.deepEqual([...b.slice(0, 3)], [160, 128, 192]); // the look's own white shown
  compose(part(0x80200040), b, 255, 1, 0); assert.deepEqual([...b.slice(0, 3)], [32, 0, 64]);
});
test('regression test: more light shapes, and the flash note from 4', () => {
  const strip = (fx, sx = 128) => newState({ segs: [segment({ ...withEffect(segment(), effects.get(fx)), sx })] });
  // each was under the note or the limit before; on the shapes added now it reaches the limit
  for (const [fx, sx] of [[47, 128], [33, 128], [74, 128], [63, 40]]) { const w = probeSend(module, effects, strip(fx, sx)); assert.ok(w >= LIMIT, `${effects.get(fx).name}: ${w}`); }
  for (const fx of [126, 119, 162, 177]) { const st = newState({ shape: 'matrix', w: 16, h: 16, segs: [withEffect(segment(), effects.get(fx))] }); const w = probeSend(module, effects, st); assert.ok(w >= LIMIT, `${effects.get(fx).name}: ${w}`); }
  const app = readFileSync('src/scripts/sim/app.js', 'utf8');
  assert.match(app, /const SEND_WAIT_MS = 300, NOTE_AT = 4;/);
  assert.match(app, /flashy: listed\(\) \|\| noTest \|\| \(worst \?\? 0\) >= NOTE_AT/);
});
test('colors', () => {
  assert.equal(readColor([255, 0, 16]), 0xff0010); assert.equal(readColor([0, 0, 0, 255]), 0xff000000); assert.equal(readColor('FF8800'), 0xff8800); assert.equal(readColor('#ff8800'), 0xff8800);
  for (const x of [null, 5, 'red', [1, 2], ['a', 1, 2], {}]) assert.equal(readColor(x), null);
});
test('light address: private networks only', () => {
  for (const ok of ['192.168.1.5', 'http://192.168.1.5/', '10.0.0.9:8080', 'wled-porch.local', 'wled', '4.3.2.1', '172.16.0.1']) assert.ok(readHost(ok), ok);
  for (const bad of ['', 'example.com', '8.8.8.8', '1.2.3.4', 'javascript:alert(1)', 'a b', '192.168.1.5@evil.com', '300.1.1.1', '10.0.0.1:99999', 'evil.local.com', '<x>', '172.32.0.1']) assert.equal(readHost(bad), null, bad);
  const u = new URL(toWinLink(newState({ segs: [segment({ fx: 9, pal: 11, col: [0xff0000, 0x00ff00, 0xff0000ff] })] }), '192.168.1.5'));
  assert.equal(u.pathname, '/win&T=1&A=255&FX=9&SX=128&IX=128&FP=11&X1=128&X2=128&X3=16&M1=0&M2=0&M3=0&CL=hff0000&C2=h00ff00&C3=hff0000ff');
});
test('preset files: our three downloads', { skip: !existsSync('public/downloads/wled-christmas-presets.json') && 'site files not in the source package' }, () => {
  for (const [f, n] of [['christmas', 8], ['halloween', 1], ['new-year', 1]]) {
    const r = parsePresets(readFileSync(`public/downloads/wled-${f}-presets.json`, 'utf8'), effects);
    assert.equal(r.error, null); const looks = r.presets.filter((p) => p.state); assert.ok(looks.length >= n, f);
    for (const p of looks) { assert.ok(p.notes.every((x) => x === 'palette' || (false)), `${f} ${p.id}`); assert.deepEqual(decode(encode(p.state)), p.state); }
  }
  const x = parsePresets(readFileSync('public/downloads/wled-christmas-presets.json', 'utf8'));
  assert.equal(x.presets.find((p) => p.id === 9).kind, 'playlist'); assert.equal(x.presets.find((p) => p.id === 10).kind, 'off');
});
test('preset files: a real backup shape, matrix, padding segments, odd values', () => {
  const r = parsePresets(JSON.stringify({ 0: {}, 1: { n: 'Two‮ parts', on: true, bri: 128, seg: [{ id: 0, start: 0, stop: 30, fx: 9, sx: 10, col: [[255, 0, 0], [0, 0, 0], [0, 0, 0]], rev: true, mi: false }, { id: 1, start: 30, stop: 60, fx: 53, pal: 250, col: ['00FF00'], o1: true }, { stop: 0 }, { stop: 0 }] }, 2: { n: 'Mat', seg: { start: 0, stop: 16, startY: 0, stopY: 16, fx: 188, pal: 35 } }, 3: { n: 'cmd', win: 'T=2' }, 4: { n: 'big', seg: [{ start: 0, stop: 5000, fx: '~', sx: 'r', grp: 0, i: [0, 'FF0000'] }] }, x: { seg: [] }, 5: 'no', 6: [] }), effects);
  assert.deepEqual(r.presets.map((p) => p.kind), ['look', 'look', 'command', 'look']);
  const [a, b, , d] = r.presets;
  assert.equal(a.name, 'Two parts', 'list text, direction mark removed'); assert.ok(!('name' in a.state), 'the look itself has no name'); assert.equal(a.state.n, 60); assert.equal(a.state.segs.length, 2); assert.equal(a.state.segs[0].rev, 1); assert.equal(a.state.segs[1].fx, 0); assert.deepEqual(a.notes.sort(), ['effect', 'palette']);
  assert.equal(b.state.shape, 'matrix'); assert.equal(b.state.w, 16); assert.ok(isWhole(b.state)); assert.deepEqual(b.notes, ['palette']); assert.equal(b.state.segs[0].pal, 35);
  assert.equal(d.state.n, 600); assert.ok(d.notes.includes('size') && d.notes.includes('pixels')); assert.equal(d.state.segs[0].fx, 0); assert.equal(d.state.segs[0].grp, 1);
  assert.equal(parsePresets('{"on":true,"bri":9,"seg":[{"fx":9}]}').presets[0].state.bri, 9);
});
test('preset files: bad input gives a reason', () => {
  for (const [t, e] of [['', 'json'], ['[]', 'shape'], ['null', 'shape'], ['{}', 'none'], ['{"a":1}', 'none'], ['x'.repeat(1024 * 1024 + 1), 'size'], [null, 'size']]) assert.equal(parsePresets(t).error, e, String(t).slice(0, 10));
  assert.equal(cleanText('a\u0000b‮c'.padEnd(90, 'x')).length, 40);
});
test('segment layout covers the light', () => {
  assert.deepEqual(layout(segment({ rev: 1 }), 4, 1, false).map, [[3], [2], [1], [0]]);
  assert.deepEqual(layout(segment({ mi: 1 }), 4, 1, false).map, [[0, 3], [1, 2]]);
  assert.deepEqual(layout(segment({ grp: 2 }), 4, 1, false).map, [[0, 1], [2, 3]]);
  assert.deepEqual(layout(segment({ spc: 1 }), 4, 1, false).map, [[0], [2]]);
  for (const o of [{}, { rev: 1 }, { mi: 1 }, { mY: 1, mi: 1 }, { tp: 1 }, { rY: 1 }]) { const l = layout(segment(o), 6, 4, true); assert.equal(new Set(l.map.flat()).size, 24, JSON.stringify(o)); assert.equal(l.map.length, l.w * l.h); }
});
test('engine: the file is the recorded one and lists the recorded effects', () => {
  assert.equal(createHash('sha256').update(readFileSync('src/sim/engine/effects.wasm')).digest('hex'), release.WASM_SHA256);
  assert.deepEqual(listEffects(module).filter(([i]) => i !== 77 && i !== 219), data.effects);
  assert.equal(data.effects.length, 212); assert.equal(data.palettes.length, 72);
});
test('engine: every effect runs on four sizes and moves where it should', () => {
  const still = new Set([0, 35, 83, 84, 85, 104]);
  for (const [w, h] of [[2, 1], [60, 1], [16, 16], [32, 32]]) for (const e of effects.values()) {
    const s = new Segment(module, w, h, withEffect(segment({ pal: 11, col: [0xff8800, 0x2040ff, 0xffffff] }), e), e.meta);
    const seen = new Set(); let lit = false;
    for (let k = 0; k < 200; k++) { s.tick(); const p = s.pixels(); seen.add(p.join()); lit ||= p.some((c) => c & 0xffffff); }
    if (w > 2 && !still.has(e.id) && !(e.only2D && h === 1)) assert.ok(lit && seen.size > 1, `${e.id} ${e.name} ${w}x${h}`);
  }
});
test('engine: palettes reach the effects and colors do not leak between channels', () => {
  const L = { ...segment({ fx: 69, pal: 11 }) };
  const s = new Segment(module, 60, 1, L); s.tick(); assert.ok(new Set(s.pixels()).size > 5, 'palette used');
  const b = new Segment(module, 4, 1, segment({ fx: 2, col: [0xff8800, 0x2040ff, 0] }));
  for (let k = 0; k < 300; k++) { b.tick(); const c = b.pixels()[0], r = (c >> 16) & 255, g = (c >> 8) & 255, bl = c & 255; const t = (r - 0x20) / (0xff - 0x20); assert.ok(Math.abs(g - (0x40 + t * (0x88 - 0x40))) < 4 && Math.abs(bl - (0xff - t * 0xff)) < 4, `${r},${g},${bl}`); }
});
test('engine: extreme settings do not crash', () => {
  for (const e of effects.values()) for (const v of [0, 255]) for (const [w, h] of [[2, 1], [600, 1], [8, 32]]) {
    const s = new Segment(module, w, h, segment({ fx: e.id, sx: v, ix: v, pal: v, c1: v, c2: v, c3: v >> 3, o1: 1, o2: 1, o3: 1, col: [0xffffffff, 0, 0xffffffff] }), e.meta);
    for (let k = 0; k < 40; k++) s.tick();
  }
});
test('engine: every effect runs on a single LED, Flow (110) included', () => {
  for (const e of effects.values()) for (const v of [0, 128, 255]) for (const [w, h] of [[1, 1]]) {
    const s = new Segment(module, w, h, segment({ fx: e.id, sx: v, ix: v, pal: 11, col: [0xffffff, 0x2040ff, 0] }), e.meta);
    for (let k = 0; k < 40; k++) s.tick();
  }
  const f = new Segment(module, 1, 1, segment({ fx: 110, sx: 128, ix: 255, pal: 11 }), effects.get(110).meta); f.tick();
  assert.ok(f.pixels()[0] & 0xffffff, 'Flow lights its one LED');
  assert.match(readFileSync('tools/sim-engine/prepare.py', 'utf8'), /if \(zoneLen < 1\) zoneLen = 1;/, 'fixed in the source, through prepare.py');
});
test('engine: the clock starts like a light that has been on for a while, the same every time', () => {
  assert.ok(START_MS >= 10 * 60 * 1000 && START_MS < 24 * 3600 * 1000, 'minutes to hours of uptime');
  // Juggle (64): eight dots at slightly different speeds. On a clock starting at 0 they all start in the
  // middle and move as one cluster for minutes; on a light that has been on they are spread out.
  const juggle = (sx) => {
    const s = new Segment(module, 60, 1, { ...segment({ fx: 64, sx, ix: 0 }), pal: 0 });
    let spread = 0;
    for (let f = 0; f < 42; f++) {
      s.tick();
      const lit = [...s.pixels()].flatMap((c, i) => ((c & 0xffffff) ? [i] : []));
      spread += Math.max(...lit) - Math.min(...lit);
    }
    return spread / 42;
  };
  for (const sx of [0, 64, 128, 192, 255]) assert.ok(juggle(sx) > 30, `Juggle sx ${sx}: dots spread over the strip (${juggle(sx)})`);
  // The same start every time: Start again and share links show the same picture.
  const run = () => { const s = new Segment(module, 60, 1, segment({ fx: 63 })); for (let f = 0; f < 30; f++) s.tick(); return [...s.pixels()].join(); };
  assert.equal(run(), run());
  // The first frame is START_MS + one frame into the uptime: Fade (12) is tied to the clock (strip.now), as on
  // a light, where it is mid way when picked. Its level is triwave16(now * 10) at speed 0.
  const fade = new Segment(module, 10, 1, segment({ fx: 12, sx: 0, col: [0xff0000, 0x0000ff, 0] }));
  fade.tick();
  const in16 = ((START_MS + FRAME_MS) * 10) & 0xffff, lum = (in16 < 0x8000 ? in16 * 2 : 0xffff - (in16 - 0x8000) * 2) >> 8;
  const px = fade.pixels()[0];
  assert.ok(Math.abs(((px >> 16) & 255) - lum) <= 1 && Math.abs((px & 255) - (255 - lum)) <= 1, `Fade at ${lum}: ${px.toString(16)}`);
});
test('engine: the light has exactly the LEDs shown (SEGLEN is the LED count)', () => {
  for (const n of [1, 2, 30, 60, 144, 300, 600]) {
    for (const fx of [64, 92]) { // Juggle, Sinelon: dots that sweep from LED 0 to LED SEGLEN - 1
      const st = newState({ n, segs: [withEffect(segment({ col: [0xff0000, 0, 0] }), effects.get(fx))] });
      const { parts } = build(module, effects, st);
      const { seg, lay } = parts[0];
      assert.equal(seg.n, n); assert.equal(lay.map.length, n); assert.equal(seg.pixels().length, n);
      if (n < 3) continue;
      const seen = new Set();
      for (let f = 0; f < 42 * 20 && seen.size < n; f++) { seg.tick(); seg.pixels().forEach((c, i) => { if (c & 0xffffff) seen.add(i); }); }
      assert.ok(seen.has(0) && seen.has(n - 1), `fx ${fx} on ${n} LEDs reaches both ends`);
    }
  }
});
test('strip on screen: one row, natural size, LED view keeps dots apart and averages, the same for both views', () => {
  assert.deepEqual(stripFit(60, 1100), { width: 60 * STRIP_PITCH, dots: 60 }); // 60 LEDs per meter, centered
  assert.equal(stripFit(10, 1100).width, 240); // a short strip is not tiny
  assert.deepEqual(stripFit(600, 330), { width: 330, dots: 66 }); // 600 LEDs on a phone: 66 dots
  for (let n = 1; n <= 1024; n += 7) for (const room of [120, 330, 700, 1100, 1800]) {
    const f = stripFit(n, room);
    assert.ok(f.width <= room && f.dots >= 1 && f.dots <= n, `${n} in ${room}`);
    if (f.dots < n) assert.ok(f.width / f.dots >= DOT_PITCH && f.width / (f.dots + 1) < DOT_PITCH, `${n} in ${room}: as many dots as fit`);
  }
  // each dot is the average light of its LEDs: a solid color stays the same, full and off give the mid light
  const solid = new Uint8ClampedArray(600 * 4).map((_, i) => [200, 40, 90, 255][i % 4]);
  const d = averageDots(solid, 600, 66);
  assert.equal(d.length, 66 * 4); for (let i = 0; i < 66; i++) assert.deepEqual([...d.slice(i * 4, i * 4 + 4)], [200, 40, 90, 255]);
  const two = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
  assert.deepEqual([...averageDots(two, 2, 1)], [225, 225, 225, 255]); // 3/4 of the brightest LED's light, not the average (188)
  // the view never depends on the screen: the player keeps what the visitor picked
  const src = readFileSync('src/scripts/sim/player.js', 'utf8');
  assert.match(src, /const D = !strip \? cols : lineView \? cols : fit\.dots;/);
  assert.match(src, /setStripView\(v\) \{ this\.view = v === 'line' \? 'line' : 'led'; this\.draw\(\); \}/);
});
test('LED view: single lit LEDs stay clearly visible dots when many LEDs share a dot (Juggle, 600 LEDs, phone)', () => {
  const st = newState({ n: 600, segs: [withEffect(segment(), effects.get(64))] });
  const { parts, W } = build(module, effects, st);
  const buf = new Uint8ClampedArray(W * 4), { dots } = stripFit(600, 330);
  assert.equal(dots, 66);
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  let fewest = Infinity;
  for (let f = 0; f < 84; f++) {
    parts[0].seg.tick(); compose(parts, buf, st.bri);
    const d = averageDots(buf, 600, dots);
    // in every channel a dot keeps at least 3/4 of the light of the brightest LED it covers
    for (let j = 0; j < dots; j++) {
      const a = Math.floor((j * 600) / dots), z = Math.ceil(((j + 1) * 600) / dots);
      for (let c = 0; c < 3; c++) for (let i = a; i < z; i++) assert.ok(lin(d[j * 4 + c]) >= DOT_KEEP * lin(buf[i * 4 + c]) - 0.003, `frame ${f} dot ${j} channel ${c}`);
    }
    // a bright LED (a Juggle ball) makes a bright dot; the plain average of its 9 or so LEDs would be dim
    for (let i = 0; i < 600; i++) {
      if (Math.max(buf[i * 4], buf[i * 4 + 1], buf[i * 4 + 2]) < 200) continue;
      const j = Math.min(dots - 1, Math.floor((i * dots) / 600));
      fewest = Math.min(fewest, Math.max(d[j * 4], d[j * 4 + 1], d[j * 4 + 2]));
    }
  }
  assert.ok(fewest >= 170 && fewest < Infinity, `every Juggle ball is a clearly visible dot (dimmest ${fewest})`);
});
test('palettes: every id has a source row, the ten are off', () => {
  const rows = readFileSync('tools/sim-engine/palettes.tsv', 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t'));
  assert.deepEqual(rows.map((r) => Number(r[0])), [...Array(72).keys()]);
  rows.forEach((r, i) => { assert.equal(r.length, 8); assert.equal(r[1], data.palettes[i]); assert.ok(r.every(Boolean)); assert.equal(r[5] === 'no', PALETTE_OFF.has(i), r[1]); });
  const cpp = readFileSync('tools/sim-engine/src/palettes.cpp', 'utf8');
  for (const n of ['rgi_15_gp', 'retro2_16_gp', 'departure_gp', 'rainbowsherbet_gp', 'gr65_hult_gp', 'gr64_hult_gp', 'ib_jul01_gp', 'ib15_gp', 'lava_gp', 'fierce_ice_gp']) assert.ok(!cpp.includes(`${n}[]`), n);
  assert.equal(readFileSync('public/wled/licenses/palettes.tsv', 'utf8'), readFileSync('tools/sim-engine/palettes.tsv', 'utf8'));
  assert.equal(readFileSync('public/wled/licenses/NOTICE.txt', 'utf8'), readFileSync('tools/sim-engine/NOTICE', 'utf8'));
  assert.equal(readFileSync('public/wled/licenses/GPL-2.0.txt', 'utf8'), readFileSync('tools/sim-engine/GPL-2.0.txt', 'utf8'));
  assert.equal(readFileSync('public/wled/licenses/FDL-1.2.txt', 'utf8'), readFileSync('tools/sim-engine/FDL-1.2.txt', 'utf8'));
});
test('flash meter: three flashes a second is fine, four is not', () => {
  const run = (hz, frac = 1, lvl = 255) => { const m = new FlashMeter(40, 1); for (let f = 0; f < 200; f++) { const on = Math.floor((f * 23 * hz * 2) / 1000) % 2 === 0; m.push(new Uint32Array(40).map((_, i) => (on && i < 40 * frac ? lvl * 0x10101 : 0))); } return m.worst; };
  assert.ok(run(3) <= LIMIT); assert.ok(run(4) > LIMIT); assert.ok(run(5, 0.3) > LIMIT); assert.ok(run(6, 1, 20) <= LIMIT, 'dim');
  const red = new FlashMeter(10, 1); for (let f = 0; f < 200; f++) red.push(new Uint32Array(10).fill(Math.floor((f * 23 * 10) / 1000) % 2 ? 0xff0000 : 0x400000)); assert.ok(red.worst > LIMIT, 'red');
});
// Runs the player's own compose() (the live net) on the real engine, without a screen.
const live = (st, seconds, flashOk = false, seed = 1) => {
  const p = Object.assign(Object.create(Player.prototype), build(module, effects, st, [], () => {}, seed), { running: true, flashOk, stopped: -1 });
  p.buf = new Uint8ClampedArray(p.W * p.H * 4); p.meter = new FlashMeter(p.W, p.H); p.onflash = () => {};
  for (let f = 0; f < seconds * 43.5 && p.running; f++) { for (const x of p.parts) x.seg?.tick(23); p.compose(); if (!p.running) p.stopped = f; }
  return p;
};
test('flash gate judges the actual look', () => {
  const F = new Set(data.flash);
  const v = decode('#v=1&s=60&g=179.0.0.66.135.98.15.7.0000ff.ffffff.ffffff', effects);
  assert.ok(mustAsk(module, effects, F, v), 'verifier look must ask'); assert.ok(probe(module, effects, v) > LIMIT, 'and it is measured, not only listed');
  assert.ok(!mustAsk(module, effects, F, newState({ segs: [withEffect(segment(), effects.get(63))] })), 'calm start look plays');
  // Random looks with flash prone palettes and speeds: whenever a long run (other seeds) goes over the limit, the gate asks.
  const ids = [...effects.keys()]; let asks = 0, late = 0;
  for (let i = 0; i < 250; i++) {
    const e = effects.get(ids[rnd(ids.length)]), m = e.only2D || rnd(2) === 1;
    const st = newState({ shape: m ? 'matrix' : 'strip', n: 20 + rnd(200), w: 8 + rnd(25), h: 8 + rnd(25), bri: [255, 128, 30][rnd(3)], segs: [segment({ fx: e.id, sx: rnd(256), ix: rnd(256), pal: [0, 66, 67, 12, rnd(72)][rnd(5)], c1: rnd(256), c2: rnd(256), c3: rnd(32), o1: rnd(2), o2: rnd(2), o3: rnd(2), col: [[0xffffff, 0xff0000, rnd(0x1000000)][rnd(3)], [0, 0xffffff][rnd(2)], rnd(0x1000000)] })] });
    if (mustAsk(module, effects, F, st)) { asks++; continue; }
    // A few looks only flash after the six second test run; the live net (next test) stops those.
    if (Math.max(probe(module, effects, st, 20, 555), probe(module, effects, st, 20, 9)) > LIMIT) { late++; assert.ok(live(st, 20, false, 555).stopped >= 0, `net misses ${e.name} ${encode(st)}`); }
  }
  assert.ok(asks > 50 && asks < 225 && late < 15, `asks ${asks}, late ${late}`);
});
test('live safety net stops a look that passed the test run but flashes later', () => {
  const F = new Set(data.flash);
  const j = decode('#v=1&s=60&g=69.120.0.66.0.0.0.0.ff0000.000000.c4ab00', effects);
  const ask = mustAsk(module, effects, F, j), long = probe(module, effects, j, 120);
  assert.ok(!ask && long > LIMIT, 'this look passes the 6 s test run and flashes later');
  assert.ok(live(j, 120).stopped >= 0, 'so the net must stop it');
  assert.ok(long <= LIMIT || live(j, 120).stopped >= 0);
  assert.ok(live(j, 120, true).running, 'after a yes on the warning the net leaves it alone');
  // Long random run: every look that plays without asking is either under the limit for 60 s or stopped by the net.
  const ids = [...effects.keys()]; let stops = 0;
  for (let i = 0; i < 120; i++) {
    const e = effects.get(ids[rnd(ids.length)]), m = e.only2D || rnd(2) === 1;
    const st = newState({ shape: m ? 'matrix' : 'strip', n: 20 + rnd(200), w: 8 + rnd(25), h: 8 + rnd(25), segs: [segment({ fx: e.id, sx: rnd(256), ix: rnd(256), pal: [0, 66, 67, 12, rnd(72)][rnd(5)], c1: rnd(256), c2: rnd(256), c3: rnd(32), col: [[0xffffff, 0xff0000, rnd(0x1000000)][rnd(3)], [0, 0xffffff][rnd(2)], rnd(0x1000000)] })] });
    if (mustAsk(module, effects, F, st)) continue;
    const p = live(st, 60);
    if (p.stopped >= 0) { stops++; continue; }
    assert.ok(p.meter.worst <= LIMIT, `${e.name} ${encode(st)}`);
  }
});
test('a yes to flashing holds for that exact look only', () => {
  const F = new Set(data.flash), c = new Consent();
  const both = decode('#v=1&s=60&g=23.128.128.0.128.128.16.0.ffffff.000000.000000~64.128.128.66.228.73.14.3.ffffff.0000ff.0000ff', effects);
  assert.ok(mustAsk(module, effects, F, both) && !c.allows(both));
  c.allow(both);
  assert.ok(c.allows(both) && c.allows(structuredClone(both)), 'same look');
  const juggle = newState({ n: 60, segs: [structuredClone(both.segs[1])] });
  assert.ok(!c.allows(juggle), 'Juggle alone is a new look');
  // so the net stays on for it: the player's own compose() with flashOk = consent.allows(look)
  const p = Object.assign(Object.create(Player.prototype), build(module, effects, juggle), { running: true, flashOk: c.allows(juggle) });
  p.buf = new Uint8ClampedArray(p.W * p.H * 4); p.meter = new FlashMeter(p.W, p.H); p.onflash = () => {};
  for (let f = 0; f < 120 * 43.5 && p.running; f++) { for (const x of p.parts) x.seg?.tick(23); p.compose(); }
  assert.ok(!p.running, 'net stopped Juggle alone');
  for (const change of [{ sx: 129 }, { ix: 0 }, { pal: 11 }, { col: [0xff0000, 0, 0] }, { o1: 1 }]) {
    const x = structuredClone(both); Object.assign(x.segs[0], change); assert.ok(!c.allows(x), JSON.stringify(change));
  }
  const bigger = structuredClone(both); bigger.n = 61; assert.ok(!c.allows(bigger)); const brighter = structuredClone(both); brighter.bri = 200; assert.ok(!c.allows(brighter));
  const one = structuredClone(both); one.segs.pop(); assert.ok(!c.allows(one), 'segment removed');
  // m12 (matrix layout of a 1D effect, from presets files only) changes the picture, so it needs a new yes
  const mat = decode('#v=1&s=16x16&g=23.128.128.0.128.128.16.0.ffffff.000000.000000', effects), c2 = new Consent();
  c2.allow(mat);
  for (const m12 of [1, 2, 3, 4]) { const x = structuredClone(mat); x.segs[0].m12 = m12; assert.ok(!c2.allows(x), `m12=${m12}`); }
  const same = structuredClone(mat); assert.ok(c2.allows(same), 'same layout still allowed');
});
// ---------- flashing previews: asked once per device ----------
const memStore = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); } }; };
const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
const fakePlayer = () => ({ flashOk: false, moving: false, black: 0, show() {}, blank() { this.black++; this.moving = false; }, release() {}, play() { this.moving = true; }, pause() { this.moving = false; } });
const calmLook = newState({ segs: [withEffect(segment(), effects.get(63))] });
const flashLook = newState({ segs: [withEffect(segment(), effects.get([...new Set(data.flash)][0]))] });
const otherFlash = newState({ segs: [withEffect(segment(), effects.get([...new Set(data.flash)][5]))] });
const isFlashy = (x) => x.segs.some((g) => onFlashList(g, new Set(data.flash)));
const newGate = (o = {}) => { const g = new PageGate({ flashy: isFlashy, ...o }), p = fakePlayer(); g.attach(p); return { g, p }; };
test('flashing previews: calm looks play at once, the first flashing look asks once, and the answer is kept', () => {
  const store = memStore();
  let { g, p } = newGate({ store }); g.show(calmLook);
  assert.ok(!g.asking && g.playing && p.moving && !p.flashOk, 'calm look plays at once with the net on');
  g.show(flashLook); assert.ok(g.asking && !p.moving && p.black > 0, 'first flashing look: the question, black under it');
  g.answer(true); assert.ok(!g.asking && p.moving && p.flashOk, 'Play: it plays');
  assert.equal(JSON.parse(store.m.get(CHOICE_KEY)).c, 'play');
  g.show(otherFlash); assert.ok(!g.asking && p.moving, 'browsing to other flashing effects never asks again');
  // a reload, a share link, a presets file, back and forward: a new page or a new look with the same storage
  ({ g, p } = newGate({ store })); g.show(otherFlash);
  assert.ok(!g.asking && g.playing && p.moving && p.flashOk, 'later visits and links never ask');
});
test('flashing previews: Keep still is kept too; the Play button still plays for this page view', () => {
  const store = memStore();
  let { g, p } = newGate({ store }); g.show(flashLook); g.answer(false);
  assert.ok(!g.asking && !p.moving, 'Keep still: a still picture');
  ({ g, p } = newGate({ store })); g.show(calmLook);
  assert.ok(g.choice === 'still' && !g.asking && !g.playing && !p.moving, 'later visit starts still, no question');
  g.show(flashLook); assert.ok(!g.asking && !p.moving);
  g.toggle(); assert.ok(g.playing && p.moving && !g.asking, 'a small Play stays available');
  assert.equal(JSON.parse(store.m.get(CHOICE_KEY)).c, 'still', 'and the kept answer is not changed by it');
});
test('flashing previews: change forgets the answer and asks again', () => {
  const store = memStore();
  const { g, p } = newGate({ store }); g.show(calmLook); g.show(flashLook); g.answer(true);
  g.reset(); assert.ok(!store.m.has(CHOICE_KEY) && g.choice === null && g.asking && !p.moving, 'asked again right away, even over a calm look');
  g.answer(false); assert.equal(JSON.parse(store.m.get(CHOICE_KEY)).c, 'still');
});
test('flashing previews: the answer expires after 12 months, a date in the future or junk is not used', () => {
  const store = memStore(), now = Date.UTC(2027, 0, 1);
  saveChoice(store, 'play', now - CHOICE_MS + 60000); assert.equal(readChoice(store, now), 'play', 'just under 12 months');
  saveChoice(store, 'play', now - CHOICE_MS); assert.equal(readChoice(store, now), null, '12 months: asked again');
  assert.ok(!store.m.has(CHOICE_KEY), 'and the old answer is removed');
  saveChoice(store, 'play', now + 3600000); assert.equal(readChoice(store, now), null, 'future date');
  for (const junk of ['play', '{"c":"yes","t":1}', '{"c":"play"}', '[]', '{']) { store.m.set(CHOICE_KEY, junk); assert.equal(readChoice(store, now), null, junk); assert.ok(!store.m.has(CHOICE_KEY), `${junk}: removed`); }
  const { g } = newGate({ store, now }); g.show(flashLook); assert.ok(g.asking, 'an expired answer asks');
  clearChoice(store); clearChoice(null); clearChoice(blocked);
});
test('flashing previews: another tab answering or resetting is followed (storage event, sync)', () => {
  const store = memStore();
  const a = newGate({ store }), b = newGate({ store });
  a.g.show(flashLook); b.g.show(flashLook); assert.ok(a.g.asking && b.g.asking);
  a.g.answer(true); b.g.sync(); assert.ok(!b.g.asking && b.p.moving && b.p.flashOk, 'Play in the other tab: plays here too');
  a.g.reset(); b.g.sync(); assert.ok(b.g.asking && !b.p.moving, 'change in the other tab: asked here too');
  a.g.answer(false); b.g.sync(); assert.ok(!b.g.asking && !b.p.moving && b.g.choice === 'still', 'Keep still there: still here');
  b.g.sync(); assert.equal(b.g.choice, 'still', 'nothing new: no change');
});
test('flashing previews: blocked storage falls back to this page view; the embed shows a still picture instead', () => {
  assert.equal(readChoice(blocked), null); assert.equal(saveChoice(blocked, 'play'), false); assert.equal(readChoice(null), null);
  let { g, p } = newGate({ store: blocked }); g.show(flashLook); assert.ok(g.asking);
  g.answer(true); assert.ok(p.moving, 'the answer holds for this page view');
  g.show(otherFlash); assert.ok(!g.asking && p.moving);
  ({ g, p } = newGate({ store: null, canAsk: false, netAlways: true })); g.show(calmLook);
  assert.ok(g.playing && p.moving, 'embed without storage: calm looks play');
  g.show(flashLook); assert.ok(!g.asking && !g.playing && !p.moving, 'a flashing look stays a still picture, no question');
});
test('flashing previews: reduced motion never starts anything by itself, whatever is kept', () => {
  const store = memStore(); saveChoice(store, 'play');
  const { g, p } = newGate({ store, reduced: true }); g.show(flashLook);
  assert.ok(!g.asking && !g.playing && !p.moving, 'still, without a question');
  g.toggle(); assert.ok(g.playing && p.moving, 'Play plays');
  const r = newGate({ store: memStore(), reduced: true }); r.g.show(flashLook);
  assert.ok(!r.g.asking && !r.p.moving, 'no answer yet: still, no question until Play');
  r.g.toggle(); assert.ok(r.g.asking, 'Play on a flashing look asks the first time');
});
test('flashing previews: before an answer the meter only finds flashing (the question at once); after Play it never interferes', () => {
  // no answer yet: a calm looking look that the meter catches is covered by the first question
  let { g, p } = newGate({ store: memStore() }); g.show(calmLook); g.stopped();
  assert.ok(g.asking && !p.moving);
  const calm2 = structuredClone(calmLook); calm2.bri = 1; g.show(calm2); g.show(calmLook);
  assert.ok(g.asking && !p.moving, 'quick changes cannot get past the question');
  g.answer(true); assert.ok(p.moving && p.flashOk, 'Play: the meter is off');
  g.stopped(); assert.ok(p.moving && p.flashOk && !g.asking, 'a late report changes nothing after Play');
  // the embed: the same, inside its own storage
  const store = memStore(); saveChoice(store, 'play');
  ({ g, p } = newGate({ store })); g.show(flashLook);
  assert.ok(p.moving && p.flashOk && !g.asking, 'kept Play: flashing looks play untouched');
  g.show(otherFlash); assert.ok(p.moving && p.flashOk);
  // the product page demo never asks: what the meter catches there stays a still picture
  ({ g, p } = newGate({ store: null, canAsk: false, flashy: () => false })); g.show(calmLook); g.stopped();
  assert.ok(!g.asking && !p.moving, 'demo: still picture, no question');
});
test('flashing effects are marked', () => {
  const flash = new Set(data.flash);
  for (const e of effects.values()) if (e.sound || /strobe|blink|lightning|firework/i.test(e.name)) assert.ok(flash.has(e.id), e.name);
  for (const calm of [0, 9, 38, 63]) assert.ok(!flash.has(calm));
});
test('release gate: every published file is compared', () => {
  const sums = sourceFiles().map((f) => `${createHash('sha256').update(readFileSync(f)).digest('hex')}  ${f}`).join('\n');
  assert.deepEqual(differences(sums), []);
  assert.deepEqual(differences(sums.replace(/^[0-9a-f]{64}(?=  src\/scripts\/sim\/codec\.js)/m, '0'.repeat(64))), ['src/scripts/sim/codec.js']);
  assert.equal(differences(sums.split('\n').slice(1).join('\n')).length, 1);
  assert.ok(!readFileSync('scripts/sim-source-gate.mjs', 'utf8').match(/^\s*const res = await fetch/m) || readFileSync('scripts/sim-source-gate.mjs', 'utf8').includes("SIM_CHECK_PUBLIC === '1'"), 'network only on request');
});
test('source package: files exist, carry a licence line, no private paths', () => {
  for (const f of sourceFiles()) {
    if (/\.(wasm|json|tsv|txt)$|LICENSE|copy|\.astro$|release\.mjs|tests\/|LICENSE\.txt/.test(f)) { assert.ok(existsSync(f)); continue; }
    const t = readFileSync(f, 'utf8');
    assert.ok(/EUPL|MIT license|pgmspace|include "std\.h"/.test(t.slice(0, 1500)) || /prng|const\.h|colors\.h|FXparticle|fastled/.test(f), f);
    assert.ok(!/\/Users\/[^/]+\/|\/home\/[^/]+\//.test(t), f);
  }
});
test('copy: plain punctuation and complete languages', () => {
  const keys = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
  assert.ok(!/[–—]/.test(readFileSync('src/lib/sim/copy.en.mjs', 'utf8')));
  assert.ok(!/webassembly|wasm|engine|firmware code|ported|under the hood/i.test(JSON.stringify(en)));
  assert.deepEqual(release.SIM_LOCALES, ['en']); assert.ok(keys(en).length > 100);
});
const built = existsSync('dist/wled/simulator/index.html');
test('built pages', { skip: !built && 'needs a build' }, () => {
  const h = (p) => readFileSync(`dist/${p}/index.html`, 'utf8');
  for (const p of ['wled/simulator', 'wled/embed', 'wled/card', 'wled/licenses']) if (release.SIM_DRAFT) assert.match(h(p), /name="robots" content="noindex/, p);
  for (const p of ['wled/simulator', 'wled/embed', 'wled/licenses', 'wled/card']) assert.ok(h(p).includes(release.SOURCE_URL), p);
  assert.match(h('wled/card'), new RegExp(`<p class="sm noprint"><a href="${release.SOURCE_URL}" data-source>Source code and license</a> &middot; <a href="/wled/licenses/">License and credits</a></p>`), 'card: the same links as the embed bar, not printed');
  // every simulator source file and every built simulator chunk names the exact source tag
  for (const f of readdirSync('src/scripts/sim')) { const head = readFileSync(`src/scripts/sim/${f}`, 'utf8').split('\n')[0]; assert.ok(head.startsWith('/*!') && head.includes(`Source: ${release.SOURCE_URL} `), f); }
  for (const f of readdirSync('dist/_astro').filter((x) => x.endsWith('.js'))) { const c = readFileSync(`dist/_astro/${f}`, 'utf8'); if (c.startsWith('/*! WLED Effect Simulator')) assert.ok(c.slice(0, 600).includes(`Source: ${release.SOURCE_URL},`), f); }
  // The product page carries the simulator only with the launch shown (release, or a SIM_PREVIEW build);
  // where the demo is, the link to its exact source tag is right below it (EUPL). Without it, no simulator.
  const prod = h('apps/wled-max');
  if (prod.includes('id="light-demo"')) {
    // inside the LightDemo section itself
    const at = prod.indexOf('id="light-demo"'), section = prod.slice(prod.lastIndexOf('<section', at), prod.indexOf('</section>', at));
    assert.ok(section.includes('aria-labelledby="light-demo-h"'), 'the LightDemo section');
    assert.ok(section.includes(`href="${release.SOURCE_URL}" data-source>`), 'the demo links its exact source');
  }
  else assert.ok(!prod.includes('/wled/embed/'), 'no demo, no simulator on the product page');
  const s = h('wled/simulator');
  assert.equal((s.match(/<h1/g) || []).length, 1); for (const e of effects.values()) assert.ok(s.includes(e.name.replace(/&/g, '&amp;')), e.name);
  assert.ok(s.indexOf('data-not-affiliated') < s.indexOf('id="led"') && s.indexOf('flashnote') < s.indexOf('id="led"'), 'warning for people without JavaScript before the light');
  assert.ok(/<noscript><p class="flashnote"/.test(s), 'the separate warning box only without JavaScript');
  for (const j of s.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)) JSON.parse(j[1]);
  if (release.SIM_DRAFT) assert.ok(!readFileSync('dist/sitemap-0.xml', 'utf8').includes('/wled/simulator'));
  assert.ok(!/effects\.[\w-]+\.wasm|player\.[\w-]+\.js/.test(h('apps/wled-max')), 'product page does not preload the player'); assert.ok(!h('de/apps/wled-max').includes('light-demo'), 'no English block on translated pages');
  assert.ok(!/stats\.meowscript|ms-chat/.test(h('wled/embed')));
  assert.ok(/data-exclude-hash', 'true'/.test(s), 'statistics never see the look after #');
  for (const p of ['wled/simulator', 'wled/embed', 'wled/card']) for (const [js] of h(p).matchAll(/\/_astro\/[^"]+\.js/g)) {
    const code = readFileSync(`dist${js}`, 'utf8');
    if (/Layout\.astro/.test(js)) continue; // site shell
    assert.ok(code.startsWith('/*! '), `${js} has no licence notice`);
    for (const [dep] of code.matchAll(/\.\/[\w.-]+\.js/g)) { const d = readFileSync(`dist/_astro/${dep.slice(2)}`, 'utf8'); if (!/^(var|import)\b/.test(d.slice(0, 6)) || /qrcode|ECLevel/.test(d)) assert.ok(d.startsWith('/*! '), `${dep} has no licence notice`); }
  }
  const qr = readdirSync('dist/_astro').filter((f) => f.endsWith('.js') && /ECLevel|toSJIS/.test(readFileSync(`dist/_astro/${f}`, 'utf8')));
  assert.ok(qr.length && qr.every((f) => readFileSync(`dist/_astro/${f}`, 'utf8').includes('Ryan Day, MIT')), 'qrcode keeps its MIT notice');
  const hd = readFileSync('dist/_headers', 'utf8'); assert.equal((hd.match(/wasm-unsafe-eval/g) || []).length, 3, 'simulator (also under /:lang/) and embed; no translated embed yet'); assert.equal((hd.match(/frame-ancestors \*/g) || []).length, 1, 'only the embed page itself');
});

test('strip display lift: off stays off, full stays full, hue and alpha kept, never darker', () => {
  const px = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 200, 100, 0, 255, 31, 0, 31, 7, 1, 1, 1, 255]);
  const q = liftColors(px, 5);
  assert.deepEqual([...q.slice(0, 8)], [0, 0, 0, 255, 255, 255, 255, 255]);
  assert.equal(q[11], 255); assert.equal(q[15], 7, 'alpha passed through');
  assert.ok(Math.abs(q[9] / q[8] - 0.5) < 0.02 && q[10] === 0, 'channel ratio kept');
  assert.ok(Math.abs(q[12] - 255 * (31 / 255) ** LIFT) <= 1 && q[12] === q[14] && q[13] === 0, 'dim purple lifted, still purple');
  for (let i = 0; i < px.length; i++) if (i % 4 !== 3) assert.ok(q[i] >= px[i], 'never darker');
});
test('flash gate: a strip is judged as it is shown (lifted) too, not only by its raw values (verifier looks, dim range)', () => {
  const F = new Set(data.flash);
  for (const h of ['#v=1&s=60&g=73.199.128.26.128.128.16.0.ffa000.000000.000000.0.0.0.0.1.0.0.0.90', '#v=1&s=60&g=104.199.128.35.128.128.16.0.ffa000.000000.000000.0.0.0.0.1.0.0.0.90', '#v=1&s=60&g=104.199.128.35.128.128.16.0.ffa000.000000.000000.0.0.0.0.1.0.0.0.50']) {
    const st = decode(h, effects); assert.ok(st, h);
    assert.ok(mustAsk(module, effects, F, st), `${h} must ask before it plays`);
  }
});
