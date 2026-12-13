/*! Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2. Source: https://github.com/MeowScript-LLC/fx-eupl-src/tree/web-simulator-1.0.5 */
import { decode, encode, newState, parseEffect, segment, withEffect, onFlashList } from './codec.js';
import { loadEffects, Player, PageGate, oncePer, choiceStore, CHOICE_KEY } from './player.js';
const $ = (id) => document.getElementById(id);
const data = JSON.parse($('d').textContent);
const effects = new Map(data.effects.map((e) => [e[0], parseEffect(e)]));
const flash = new Set(data.flash);
const demo = new URLSearchParams(location.search).get('demo') === '1';
const mk = (fx, col, pal, sx) => newState({ n: 48, segs: [{ ...withEffect(segment({ col: [col, 0, 0] }), effects.get(fx)), ...(pal === undefined ? {} : { pal }), ...(sx === undefined ? {} : { sx }) }] });
const COLORS = [['#ff9a2e', 'Warm'], ['#ff2a2a', 'Red'], ['#22cc44', 'Green'], ['#2d6bff', 'Blue'], ['#b04dff', 'Purple']];
let color = 0xff9a2e, fx = 9;
// [effect, palette, speed]: Chase runs a little slower than its default, off the fast list.
const LOOKS = [[9, 0], [38, undefined], [28, 0, 110], [43, undefined], [15, 0], [74, undefined]].filter(([id, pal, sx]) => effects.has(id) && !onFlashList(mk(id, 0, pal, sx).segs[0], flash));
const build = () => { const l = LOOKS.find(([id]) => id === fx) ?? LOOKS[0]; return mk(l[0], color, l[1], l[2]); };
let st = demo ? build() : decode(location.hash, effects) ?? mk(9, 0xffa000);
let player = null;
// A browser that cannot report the frame's visibility (no IntersectionObserver v2: Safari, Firefox)
// cannot see a page's filters either, and a contrast or brightness filter can turn the smallest change
// into a strobe. So in a frame on someone else's page such a browser never animates: the look is shown as
// one still picture (faded in), with a link that opens it in the simulator in a new tab (warning and meters there).
// Our own pages (same origin, like the product page demo) and Chrome-family browsers play as before.
const IOV2 = typeof IntersectionObserverEntry !== 'undefined' && 'isVisible' in IntersectionObserverEntry.prototype;
const foreignParent = (() => { if (window.parent === window) return false; try { return window.parent.location.origin !== location.origin; } catch { return true; } })();
const STILL = foreignParent && !IOV2;
// Flashing previews are asked about once (PageGate), in this frame's own storage: on someone else's page the
// browser keeps it apart from meowscript.com. Calm looks play at once; the first look that flashes (flash list,
// or caught by the live meter) shows the question. After Play nothing is changed or stopped. Without storage
// the question is not shown: a look that flashes stays a still picture with a link that opens it in the
// simulator. The product page demo (?demo=1) has calm looks only and never asks.
const store = demo ? null : choiceStore();
const pageGate = new PageGate({ reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, store, canAsk: Boolean(store), flashy: (x) => !demo && x.segs.some((g) => g.on && onFlashList(g, flash)) });
pageGate.st = st;
$('warn').hidden = STILL || !pageGate.asking;
if (STILL) { $('play').hidden = true; $('still').hidden = false; }
function gate() {
  const ask = pageGate.asking, was = !$('warn').hidden;
  $('warn').hidden = !ask;
  if (!was && ask) $('wp').focus({ preventScroll: true });
  $('play').textContent = pageGate.playing ? data.t.pause : data.t.play;
  $('fc').hidden = ask || pageGate.choice === null;
  $('fcs').textContent = pageGate.choice === 'play' ? data.t.flashChoiceOn : data.t.flashChoiceOff;
  $('still').hidden = !(pageGate.needs && !pageGate.yes && !pageGate.canAsk && !demo); // still picture: open it in the simulator
  pageGate.apply();
  const watch1 = foreignParent && pageGate.playing && !pageGate.yes; // our own pages (the demo) filter nothing
  if (watch1 !== watching) { watching = watch1; watch(); }
}
let watching = false;
// A page around the frame can put a CSS filter on it (brightness, invert) that the meters cannot see.
// On someone else's page, where the browser reports visibility (IntersectionObserver v2: Chrome and Edge), a covered, filtered or
// see-through frame pauses (a still picture), as long as the visitor has not pressed Play. The watch starts
// each time the player starts moving, so its first report is about the frame as it is.
// Other browsers (Safari, Firefox) do not report visibility and keep playing as before.
let seen = null;
let watchRun = 0;
function watch() {
  seen?.disconnect(); seen = null;
  if (!foreignParent || !pageGate.playing || pageGate.yes) return;
  // Two frames later the warning is no longer on the screen, so it does not count as covering the picture.
  const run = ++watchRun;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (run !== watchRun || !pageGate.playing || pageGate.yes) return;
    try {
      seen = new IntersectionObserver((entries) => {
        if (entries[entries.length - 1].isVisible === false && pageGate.playing && !pageGate.yes) { pageGate.pause(); gate(); }
      }, { trackVisibility: true, delay: 100, threshold: [0] });
      seen.observe($('led'));
    } catch { seen = null; }
  }));
}
function showStill() {
  if (!player) return;
  player.show(st);
  for (let k = 0; k < 60; k++) for (const p of player.parts) { try { p.seg?.tick(23); } catch { /* shown as it is */ } } // a typical moment of the look
  player.onflash = null;
  // The picture fades in over 800 ms like every first picture, so a page that reloads the frame with
  // other looks cannot make a strobe out of stills. Paused: after the fade the loop stops, one picture stays.
  player.release(); player.pause();
}
function showLook() { if (STILL) { showStill(); return; } pageGate.show(st); gate(); }
function link() { $('open').href = $('stillopen').href = `/wled/simulator/#${encode(st)}`; $('led').setAttribute('aria-label', effects.get(st.segs[0].fx)?.name ?? ''); } // the effect only, never text from a link
$('play').onclick = () => { if (pageGate.asking) { $('wp').focus(); return; } pageGate.toggle(); gate(); };
$('wp').onclick = () => { pageGate.answer(true); gate(); $('play').focus(); };
$('ws').onclick = () => { pageGate.answer(false); gate(); $('play').focus(); };
$('fc').onclick = () => { pageGate.reset(); gate(); };
// Another open tab (in the same storage) answered or reset the question: this player follows.
if (store) addEventListener('storage', (e) => { if (e.key === CHOICE_KEY || e.key === null) { pageGate.sync(); if (!STILL) gate(); } });
// A new look from the address takes effect at most once a second, so the page around the player
// cannot make it flash by changing the address quickly.
addEventListener('hashchange', oncePer(1000, () => {
  const s2 = decode(location.hash, effects); if (!s2 || demo) return;
  st = s2; link(); showLook(); // from the page around the player: asked about only once, like every look
}));
// No demo buttons on the still picture (switching stills quickly would flash)
if (demo && !STILL) {
  $('demo').hidden = false;
  const press = (box, b) => { for (const x of box.children) x.setAttribute('aria-pressed', String(x === b)); };
  for (const [id] of LOOKS) { const b = document.createElement('button'); b.type = 'button'; b.textContent = effects.get(id).name; b.setAttribute('aria-pressed', String(id === fx)); b.onclick = () => { fx = id; press($('looks'), b); st = build(); link(); showLook(); }; $('looks').append(b); }
  COLORS.forEach(([c, n], i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'c'; b.style.background = c; b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', String(!i)); b.onclick = () => { color = parseInt(c.slice(1), 16); press($('cols'), b); st = build(); st.segs[0].pal = 2; link(); showLook(); }; $('cols').append(b); });
}
link();
loadEffects(data.wasm).then((m) => {
  player = new Player($('led'), m, effects);
  player.onflash = () => { pageGate.stopped(); gate(); }; // before an answer only: the first question, or a still picture
  player.magnify = true; // 12: any page may scale or zoom this frame
  if (STILL) { showLook(); performance.mark('sim-ready'); return; }
  pageGate.attach(player); showLook();

  performance.mark('sim-ready');
}).catch(() => { $('open').insertAdjacentText('beforebegin', data.t.failed); });
