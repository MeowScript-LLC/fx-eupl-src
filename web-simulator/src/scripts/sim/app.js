/*! Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2. Source: https://github.com/MeowScript-LLC/fx-eupl-src/tree/web-simulator-1.0.4 */
// The simulator page. Plain DOM, no framework. State is one look (codec.js); the address bar and the
// outputs follow it.
import { parseEffect, newState, withEffect, encode, decode, toWledJson, toWinLink, readHost, linkable, overlaps, parsePresets, onFlashList, hex6, LIMITS, clampInt } from './codec.js';
import { loadEffects, Player, Judge, PageGate, Consent, oncePer } from './player.js';
import { LIMIT } from './flash.js';

const $ = (id) => document.getElementById(id);
const data = JSON.parse($('simdata').textContent);
const ui = data.ui;
const BG2 = new Set([94, 108]); // effects that draw Color 2 as their background at every palette
const root = document.querySelector('.sim');
const effects = new Map(data.effects.map((e) => [e[0], parseEffect(e)]));
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SITE = 'https://meowscript.com';

const start = () => newState({ segs: [withEffect({ ...newState().segs[0], col: [0xff7a00, 0x2000ff, 0] }, effects.get(63) ?? effects.get(9))] });
let st = decode(location.hash, effects) ?? start();
let cur = 0, player = null, judge = null;
// The flashing light warning covers the stage before anything is drawn, for every look. One Play holds
// for the rest of this visit (kept in memory only). Reduced motion starts with still pictures.
const flash = new Set(data.flash), off = new Set(data.off), pageGate = new PageGate(!reduced);
root.classList.add('wait'); $('warn').hidden = false;
const listed = () => st.segs.some((g) => g.on && onFlashList(g, flash));
function gate() {
  root.classList.toggle('wait', !pageGate.allowed);
  const was = !$('warn').hidden;
  $('warn').hidden = pageGate.allowed;
  // The warning comes back (a look from outside, or one that flashed): its Play gets the focus.
  if (!was && !pageGate.allowed) $('warn-play').focus({ preventScroll: true });
  $('play').textContent = pageGate.allowed && pageGate.want ? ui.pause : ui.play;
  pageGate.apply();
  sendLink();
}

// ---------- effect list ----------
function fillEffects(q = '') {
  const groups = [[ui.groupBoth, (e) => !e.only2D && !e.sound], [ui.groupMatrix, (e) => e.only2D && !e.sound], [ui.groupSound, (e) => e.sound]];
  const sel = $('fx'); sel.replaceChildren();
  const needle = q.trim().toLowerCase();
  let hits = 0;
  for (const [label, test] of groups) {
    const g = document.createElement('optgroup'); g.label = label;
    for (const e of [...effects.values()].filter(test).sort((a, b) => a.id === 0 ? -1 : b.id === 0 ? 1 : a.name.localeCompare(b.name))) {
      if (needle && !e.name.toLowerCase().includes(needle)) continue;
      g.append(new Option(e.name, String(e.id))); hits++;
    }
    if (g.children.length) sel.append(g);
  }
  if (!hits) { const o = new Option(ui.noMatch, ''); o.disabled = true; sel.append(o); }
  sel.value = String(st.segs[cur].fx);
  // While searching, the first hit is offered but nothing changes until it is picked.
  if (sel.selectedIndex < 0 && hits) { const o = new Option(`${hits}`, ''); o.hidden = true; sel.prepend(o); sel.value = ''; }
}

const FIXED = { sx: ui.speed, ix: ui.intensity, c1: ui.custom1, c2: ui.custom2, c3: ui.custom3, o1: ui.option1, o2: ui.option2, o3: ui.option3 };
const KEYS = ['sx', 'ix', 'c1', 'c2', 'c3'], CHECKS = ['o1', 'o2', 'o3'];

/** Puts the state into the controls. */
function paint() {
  const g = st.segs[cur], e = effects.get(g.fx) ?? effects.get(0);
  root.dataset.shape = st.shape;
  $('segbox').hidden = st.segs.length < 2;
  if ($('segsel').length !== st.segs.length) $('segsel').replaceChildren(...st.segs.map((_, i) => new Option(String(i), String(i))));
  $('segsel').value = String(cur);
  if ([...$('fx').options].some((o) => o.value === String(g.fx))) $('fx').value = String(g.fx); else { $('find').value = ''; fillEffects(); }
  $('pal').value = String(g.pal);
  // Which colors the look uses: the effect's own color slots, and the palettes built from your colors
  // (* Color 1 uses the first, * Colors 1&2 the first two, * Color Gradient and * Colors Only all three).
  // With the Default palette WLED hands some effects your first color (Meteor, Sine, Metaballs), and a few
  // effects use Color 2 as their background whatever the palette (Sinelon Rainbow, Sine): checked by
  // changing each color for every effect in the engine. Only a color that is surely unused is faded.
  const fromPal = (i) => e.usesPalette && (g.pal === 0 ? i === 0 : g.pal === 2 ? i === 0 : g.pal === 3 ? i < 2 : g.pal === 4 || g.pal === 5) || (i === 1 && BG2.has(g.fx));
  let unused = 0;
  for (let i = 0; i < 3; i++) { const el = $(`col${i}`), off = !(e.slots[i] || fromPal(i)); el.value = `#${hex6(g.col[i])}`; el.parentElement.style.opacity = ''; el.parentElement.toggleAttribute('data-off', off); unused += off; }
  $('colnote').hidden = !unused; $('colnote').textContent = unused === 3 ? ui.colNone : unused ? ui.colSome : '';
  const english = document.documentElement.lang === 'en';
  KEYS.forEach((k, i) => { const el = $(k); el.value = String(g[k]); const box = el.closest('[data-slider]'); box.hidden = !e.sliders[i]; box.querySelector('label').textContent = english && e.sliders[i] || FIXED[k]; });
  CHECKS.forEach((k, i) => { const el = $(k); el.checked = Boolean(g[k]); const box = el.closest('[data-slider]'); box.hidden = !e.checks[i]; box.querySelector('span').textContent = english && e.checks[i] || FIXED[k]; });
  document.querySelector(`input[name=shape][value=${st.shape}]`).checked = true;
  for (const el of document.querySelectorAll('[data-for]')) el.hidden = el.dataset.for !== st.shape;
  $('n').value = st.n; $('w').value = st.w; $('h').value = st.h; $('bri').value = st.bri;
  $('led').setAttribute('aria-label', `${ui.canvas}: ${e.name}, ${data.palettes[g.pal] ?? ''}`);
  // A look is labelled by its effect and palette only. Looks carry no name: a name in an old link is never
  // read (a stranger's text could pose as support or point to some other site), and a preset's name from
  // the visitor's own file stays in the presets list.
  $('now-fx').textContent = e.name; $('now-pal').textContent = data.palettes[g.pal] ?? '';
  markList(g.fx);
}

const shareUrl = () => `${SITE}${data.links.simulator}#${encode(st)}`;
// Open in WLED Max: phones and tablets only. A link to this same site never opens the app (iOS and Android
// keep it in the browser), so the button hands the look over through the app's own address, wledmax://look.
// The app runs its own checks before anything reaches a real light. When nothing opened after a moment,
// the page says so and points to the store.
const onPhone = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (onPhone) { $('oa').hidden = false; $('oanote').hidden = false; }
$('oa').addEventListener('click', () => {
  // Left for the app: the page lost focus or was hidden (Safari first asks "Open in WLED Max?", which
  // takes focus but keeps the page visible). Only a page that kept focus and stayed visible says so.
  $('oamsg').textContent = ''; let left = false;
  const away = () => { left = true; $('oamsg').textContent = ''; };
  const hide = () => { if (document.visibilityState === 'hidden') away(); };
  addEventListener('blur', away, { once: true }); addEventListener('pagehide', away, { once: true }); document.addEventListener('visibilitychange', hide);
  location.href = `wledmax://look#${encode(st)}`;
  setTimeout(() => { removeEventListener('blur', away); if (!left && document.hasFocus() && document.visibilityState === 'visible') $('oamsg').textContent = ui.openAppMissing; }, 2500);
  setTimeout(() => document.removeEventListener('visibilitychange', hide), 60000);
});
function embedCode() {
  const h = st.shape === 'matrix' ? 320 : 120;
  const title = (effects.get(st.segs[0].fx)?.name || 'LED').replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c]);
  let s = `<iframe src="${SITE}${data.links.embed}#${encode(st).replace(/&/g, '&amp;')}" width="100%" height="${h}" style="border:0;border-radius:12px;max-width:640px" loading="lazy" title="${title}"></iframe>`;
  if ($('credit').checked) s += `\n<p>${ui.embedCreditText} <a href="${SITE}${data.links.simulator}" rel="nofollow">meowscript.com</a></p>`;
  return s;
}

let hashTimer = 0, outsideWaiting = false;
function outputs() {
  clearTimeout(hashTimer);
  // Not while a look from outside waits to be read: writing the address now would replace it.
  hashTimer = setTimeout(() => { if (outsideWaiting) return; try { history.replaceState(null, '', `#${encode(st)}`); } catch { /* ignore */ } }, 250);
  $('emb').value = embedCode();
  $('card').href = `${data.links.card}#${encode(st)}`;
  if (!$('qrbox').hidden) drawQr();
  sendLink();
}
// Every way onto a real light (the light link, its copy, Copy WLED JSON) waits until the warning is
// answered, and then for a tick on the box "Real lights can look different ...", for this exact look
// and for one use: a real light is not the preview (strip, firmware, length), whatever the test run says.
// The test run still decides the flash note and must have answered. Segments that share LEDs are
// never sent. The light link only for a look it can set (linkable).
const yes = { send: null, cj: null }; // the look (Consent key) each box was ticked for
const measured = new Map(); // Consent key -> worst flash count in the test run for a real light (answers only)
// The test run for a real light runs only in its own worker (sendJudge), only for the look on screen,
// 300 ms after the last change; a run for an older look is stopped. Without a worker, or when a run gives no
// answer, the look counts as untested: it gets the flash note, and the tick is still needed.
const SEND_WAIT_MS = 300, NOTE_AT = 4; // the flash note from a worst count of 4
let sendJudge = null, jobKey = null, jobTimer = 0, untested = null;
function measureForSend(k) {
  if (!sendJudge || measured.has(k) || untested === k || jobKey === k) return;
  clearTimeout(jobTimer);
  if (jobKey !== null) sendJudge.cancel(); // a stale job
  jobKey = k;
  jobTimer = setTimeout(() => {
    if (Consent.key(st) !== k) { jobKey = null; return; }
    sendJudge.measureSend(structuredClone(st)).then((worst) => {
      if (jobKey !== k) return; // cancelled or replaced
      jobKey = null;
      if (worst === null) untested = k; else { measured.set(k, worst); if (measured.size > 200) measured.delete(measured.keys().next().value); }
      if (Consent.key(st) === k) sendLink();
    });
  }, SEND_WAIT_MS);
}
function sendReady(route = 'send') {
  const k = Consent.key(st);
  measureForSend(k);
  const noTest = !sendJudge?.w || untested === k, worst = measured.get(k);
  const known = listed() || noTest || worst !== undefined, overlap = overlaps(st);
  const said = pageGate.allowed && yes[route] === k;
  return { k, said, known, overlap, untested: noTest && !listed(), flashy: listed() || noTest || (worst ?? 0) >= NOTE_AT, ready: said && known && !overlap && Boolean(player) };
}
/** After one use the box is cleared again, and nothing of that route stays on the page. */
let outFor = null; // the route whose text #out shows, if any
const clearOut = () => { $('out').value = ''; $('out').hidden = true; outFor = null; };
const used = (route) => { yes[route] = null; clearOut(); sendLink(); };
function sendLink() {
  const typed = $('ip').value, host = readHost(typed), a = $('send'), r = sendReady('send'), c = sendReady('cj'), link = linkable(st, effects);
  const on = Boolean(host) && r.ready && link;
  // The light link is a button without an address; it opens the link itself, once (sendOpen)
  $('sendcopy').disabled = !on; a.disabled = !on;
  if (outFor && !sendReady(outFor).ready) clearOut();
  for (const [route, x] of [['send', r], ['cj', c]]) {
    const box = pageGate.allowed && Boolean(player) && !x.overlap;
    $(`${route}yes-l`).hidden = !box; $(`${route}yes`).checked = box && yes[route] === x.k;
  }
  $('cj').disabled = !c.ready;
  // A look the test run could not check is not called flashing, but treated as one
  const note = (x) => (x.untested ? ui.untestedNote : x.flashy ? ui.flashSend : '');
  $('cjmsg').textContent = !player ? '' : !pageGate.allowed ? ui.sendWait : c.overlap ? ui.overlapNote : note(c);
  $('sendmsg').textContent = [typed.trim() && !host ? ui.sendBad : '', !pageGate.allowed ? ui.sendWait : '', r.overlap ? ui.overlapNote : !link ? ui.sendWhole : '', note(r)].filter(Boolean).join(' ');
}

let swatchTimer = 0;
function swatch() {
  clearTimeout(swatchTimer);
  swatchTimer = setTimeout(() => {
    const seg = player?.parts[cur]?.seg;
    if (seg) $('swatch').style.background = `linear-gradient(90deg,${seg.palette().map((c) => `rgb(${c})`).join()})`;
  }, 60);
}

/** `outside`: the look came from outside the page's own controls (a link, back and forward, a presets
 *  file), so the warning covers it again before it is drawn. */
function update(restart = false, outside = false) {
  paint(); outputs();
  if (!player) return;
  if (restart) player.parts = [];
  pageGate.show(st, outside); swatch(); gate();
}
const note = (t = '') => { $('note').textContent = t; };

// ---------- controls ----------
$('find').addEventListener('input', () => fillEffects($('find').value));
$('find').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const o = [...$('fx').options].find((x) => x.value && !x.disabled); if (o) pick(Number(o.value)); } });
$('ctl').addEventListener('submit', (e) => e.preventDefault());
function pick(id) {
  const e = effects.get(id); if (!e) return;
  st.segs[cur] = withEffect(st.segs[cur], e);
  let t = e.sound ? ui.soundNote : off.has(st.segs[cur].pal) ? ui.paletteNote : '';
  if (e.only2D && st.shape !== 'matrix') { toShape('matrix'); t = ui.matrixNote; }
  note(t); update();
}
function toShape(s) {
  st.shape = s;
  st.segs = [{ ...st.segs[cur], start: 0, stop: 0, startY: 0, stopY: 0, grp: 1, spc: 0, of: 0 }]; cur = 0;
}
$('fx').addEventListener('change', () => { if ($('fx').value) pick(Number($('fx').value)); });
$('segsel').addEventListener('change', () => { cur = Number($('segsel').value); update(); });
$('pal').addEventListener('change', () => { note(); st.segs[cur].pal = Number($('pal').value); update(); });
for (let i = 0; i < 3; i++) $(`col${i}`).addEventListener('input', (e) => { st.segs[cur].col[i] = parseInt(e.target.value.slice(1), 16); update(); });
for (const k of KEYS) $(k).addEventListener('input', (e) => { st.segs[cur][k] = Number(e.target.value); update(); });
for (const k of CHECKS) $(k).addEventListener('change', (e) => { st.segs[cur][k] = e.target.checked ? 1 : 0; update(); });
$('bri').addEventListener('input', (e) => { st.bri = Number(e.target.value); update(); });
for (const el of document.querySelectorAll('input[name=shape]')) el.addEventListener('change', () => { toShape(el.value); note(); update(); });
for (const [k, lo, hi] of [['n', 1, LIMITS.strip], ['w', 1, LIMITS.side], ['h', 2, LIMITS.side]]) $(k).addEventListener('change', (e) => {
  st[k] = clampInt(e.target.value, lo, hi, st[k]);
  for (const g of st.segs) { const lx = st.shape === 'matrix' ? st.w : st.n; if (g.stop > lx || g.start >= lx || g.stopY > st.h) Object.assign(g, { start: 0, stop: 0, startY: 0, stopY: 0 }); }
  update();
});
$('play').addEventListener('click', () => {
  if (!pageGate.allowed) { $('warn-play').focus(); return; } // the warning answers first
  pageGate.want = !pageGate.want; gate();
});
$('warn-play').addEventListener('click', () => { pageGate.answer(true); gate(); $('play').focus(); });
$('warn-still').addEventListener('click', () => { pageGate.answer(false); gate(); $('play').focus(); });
$('again').addEventListener('click', () => update(true));
$('rnd').addEventListener('click', async () => {
  // Only calm looks: off the fast list and under the flash limit in a test run (in the worker).
  const list = [...effects.values()].filter((e) => e.id && !e.sound && (st.shape === 'matrix' || !e.only2D) && !flash.has(e.id));
  const r = (n) => Math.floor(Math.random() * n);
  const before = structuredClone(st), at = cur, b = $('rnd');
  b.disabled = true;
  let pickd = null;
  for (let tries = 0; tries < 25 && !pickd; tries++) {
    const x = structuredClone(before);
    const g = withEffect(x.segs[at], list[r(list.length)]);
    g.col = [0, 0, 0].map(() => [0xff0000, 0xff7a00, 0xffd000, 0x22ff22, 0x00c8ff, 0x2030ff, 0xb000ff, 0xff2a8a][r(8)]);
    do g.pal = 6 + r(data.palettes.length - 6); while (off.has(g.pal));
    x.segs[at] = g;
    if (x.segs.some((s) => s.on && onFlashList(s, flash))) continue;
    if (!judge) break;
    if ((await judge.measure(x)) <= LIMIT) pickd = x;
  }
  b.disabled = false;
  // The visitor may have changed the look while the test runs went on.
  if (!pickd || encode(st) !== encode(before)) return;
  st = pickd;
  note(effects.get(st.segs[cur].fx)?.sound ? ui.soundNote : ''); update();
});


// ---------- effect list below (plain HTML; here it gets a search box, filters, and picks on click) ----------
const fxl = $('fxl'), fxq = $('fxq'), chips = [...document.querySelectorAll('.fxf .chip')];
let listOn = null;
function markList(id) {
  const b = fxl.querySelector(`button[data-fx="${id}"]`);
  if (b === listOn) return;
  listOn?.setAttribute('aria-pressed', 'false'); b?.setAttribute('aria-pressed', 'true'); listOn = b;
}
for (const b of fxl.querySelectorAll('button')) b.setAttribute('aria-pressed', 'false');
function filterList() {
  const q = fxq.value.trim().toLowerCase(), f = chips.find((c) => c.getAttribute('aria-pressed') === 'true')?.dataset.f;
  let shown = 0;
  for (const li of fxl.children) {
    const b = li.firstElementChild, m = li.dataset.m === '1', s = li.dataset.s === '1';
    // Same groups as the effect menu: sound effects only under sound.
    const ok = (!f || (f === 'b' ? !m && !s : f === 'm' ? m && !s : s)) && (!q || b.dataset.fx === q || b.querySelector('.nm').textContent.toLowerCase().includes(q));
    li.hidden = !ok; if (ok) shown++;
  }
  $('fxnone').hidden = shown > 0;
}
for (const c of chips) c.addEventListener('click', () => { const on = c.getAttribute('aria-pressed') !== 'true'; for (const x of chips) x.setAttribute('aria-pressed', String(on && x === c)); filterList(); });
fxq.addEventListener('input', filterList);
fxl.addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-fx]'); if (!b) return;
  pick(Number(b.dataset.fx));
  $('stage').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
});
document.querySelector('.fxtools').hidden = false;

// ---------- presets, your light, embed: tabs ----------
const tabs = [...document.querySelectorAll('[role=tab]')];
function showTab(id, focus = false) {
  for (const t of tabs) {
    const on = t.dataset.tab === id, p = $(t.getAttribute('aria-controls'));
    t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; p.hidden = !on;
    if (on && focus) t.focus();
  }
}
for (const t of tabs) {
  const p = $(t.getAttribute('aria-controls'));
  p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', t.id); p.tabIndex = -1;
  t.addEventListener('click', () => showTab(t.dataset.tab));
  t.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(t), n = tabs.length;
    const to = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); showTab(tabs[to].dataset.tab, true); }
  });
}
document.querySelector('.tabs').hidden = false; document.querySelector('.more').classList.add('tabbed'); showTab('pre');

// ---------- share ----------
/** A copy for a real light: no text box to copy from by hand when the clipboard is refused. */
async function copyRoute(text, msg) {
  try { await navigator.clipboard.writeText(text); $(msg).textContent = ui.copied; } catch { $(msg).textContent = ui.copyBlocked; }
}
async function copy(text, msg = 'msg') {
  try { await navigator.clipboard.writeText(text); $(msg).textContent = ui.copied; if (msg === 'msg') $('out').hidden = true; }
  catch { $(msg).textContent = ui.copyFail; $('out').value = text; $('out').hidden = false; $('out').focus(); $('out').select(); }
}
$('cl').addEventListener('click', () => copy(shareUrl()));
$('cj').addEventListener('click', () => { if (sendReady('cj').ready) { copyRoute(JSON.stringify(toWledJson(st, effects)), 'cjmsg'); used('cj'); } });
$('embcopy').addEventListener('click', () => copy($('emb').value));
$('credit').addEventListener('change', outputs);
async function drawQr() {
  const { toString } = await import('qrcode');
  const box = $('qrbox'); box.innerHTML = await toString(shareUrl(), { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
  const svg = box.querySelector('svg'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', ui.qrAlt);
}
$('qr').addEventListener('click', () => { const b = $('qrbox'); b.hidden = !b.hidden; if (!b.hidden) drawQr(); });
$('ip').addEventListener('input', sendLink);
$('sendcopy').addEventListener('click', () => { const h = readHost($('ip').value); if (h && sendReady('send').ready && linkable(st, effects)) { copyRoute(toWinLink(st, h), 'sendmsg'); used('send'); } });
for (const route of ['send', 'cj']) $(`${route}yes`).addEventListener('change', (e) => { yes[route] = e.target.checked ? Consent.key(st) : null; sendLink(); });
function sendOpen() {
  const h = readHost($('ip').value);
  if (!h || !sendReady('send').ready || !linkable(st, effects)) return;
  window.open(toWinLink(st, h), '_blank', 'noopener,noreferrer'); used('send');
}
$('send').addEventListener('click', sendOpen);
$('send').addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); sendOpen(); } });

// ---------- presets ----------
let importSeq = 0;
async function openFile(file) {
  if (!file) return;
  // Each open has a number; a result that arrives after a newer open started is dropped.
  const seq = ++importSeq;
  showTab('pre');
  const list = $('prelist'); list.replaceChildren(); $('premsg').textContent = '';
  let text = null;
  // A folder or a file that cannot be read has no text.
  if (file.size <= LIMITS.file) { try { text = await file.text(); } catch { text = null; } }
  const r = file.size > LIMITS.file ? { presets: [], error: 'size' } : text === null ? { presets: [], error: 'json' } : judge ? await judge.parse(text) : parsePresets(text, effects); // in the worker, within 3 s
  if (seq !== importSeq) return;
  list.replaceChildren();
  $('premsg').textContent = r.error ? ui.presetsErr[r.error] : ui.presetsCount.replace('{n}', r.presets.length);
  for (const p of r.presets) {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.className = 'b'; b.setAttribute('aria-pressed', 'false');
    // The visitor's own file: its preset names (cleaned) label this list only, as text. A look picked here
    // is shared without a name like every other look.
    const label = p.name || (p.state ? effects.get(p.state.segs[0].fx)?.name ?? '' : '');
    b.textContent = p.state ? `${p.id}  ${label}` : `${p.id}  ${[label, `(${{ playlist: ui.presetPlaylist, command: ui.presetCommand, off: ui.presetOff }[p.kind]})`].filter(Boolean).join(' ')}`;
    b.disabled = !p.state; if (!p.state) b.title = ui.presetOnly;
    b.addEventListener('click', () => {
      for (const x of list.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b));
      st = structuredClone(p.state); cur = 0;
      // A look from a file: the warning covers it again before it is drawn.
      note(p.notes.map((n) => ui.presetNotes[n]).filter(Boolean).join(' ')); update(true, true);
    });
    li.append(b); list.append(li);
  }
}
$('file').addEventListener('change', (e) => { openFile(e.target.files[0]); e.target.value = ''; });
addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types ?? [])].includes('Files')) { e.preventDefault(); if (!root.classList.contains('drop')) showTab('pre'); root.classList.add('drop'); } });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) root.classList.remove('drop'); });
addEventListener('drop', (e) => { root.classList.remove('drop'); const f = e.dataTransfer?.files?.[0]; if (f) { e.preventDefault(); openFile(f); } });
// A new look from the address takes effect at most once a second, so a page that opened this one cannot
// make it flash by changing the address quickly (the page also cuts the tie to its opener, see _headers).
const fromOutside = oncePer(1000, (hash) => {
  outsideWaiting = false;
  const s = decode(hash, effects); if (s && encode(s) !== encode(st)) { st = s; cur = 0; update(true, true); }
});
// The address is read when it changes, so nothing the page writes in the meantime can replace it.
addEventListener('hashchange', () => { clearTimeout(hashTimer); outsideWaiting = true; fromOutside(location.hash); });

// ---------- LED view or Line view of a strip ----------
// LED view on every visit; a click changes it for the rest of this visit (kept in memory only).
let view = 'led';
function setView(v) {
  view = v === 'line' ? 'line' : 'led';
  for (const b of document.querySelectorAll('#vw button')) b.setAttribute('aria-pressed', String(b.dataset.view === view));
  player?.setStripView(view);
}
for (const b of document.querySelectorAll('#vw button')) b.addEventListener('click', () => setView(b.dataset.view));
setView(view);

fillEffects(); paint(); outputs();
// The engine is fetched after the page has been drawn.
setTimeout(async () => {
  try {
    const module = await loadEffects(data.wasm);
    judge = new Judge(module, effects, data.effects);
    sendJudge = new Judge(module, effects, data.effects); // its own worker, so a stale run can be stopped
    player = new Player($('led'), module, effects);
    player.onerror = () => note(ui.effectNote);
    // The light spills around the stage. Eased slowly, so the glow itself never flickers.
    const glow = [255, 122, 0], stage = $('stage'); let frame = 0;
    player.onpaint = (avg) => {
      for (let i = 0; i < 3; i++) glow[i] += (avg[i] - glow[i]) * 0.04;
      if (frame++ % 10) return; // about 6 times a second; the layer fades between values in CSS
      const top = Math.max(1, ...glow), k = 255 / top;
      stage.style.setProperty('--glow', glow.map((v) => Math.round(v * k)).join(' '));
      stage.style.setProperty('--glow-a', (0.08 + 0.5 * Math.min(1, top / 140)).toFixed(3));
    };
    player.onflash = () => { pageGate.ask(); gate(); };
    // LED view or Line view, the visitor's own choice for this visit.
    player.onlayout = ({ leds, dots }) => { $('dots').hidden = !dots; $('dots').textContent = dots ? ui.dotsNote.replace('{leds}', leds).replace('{dots}', dots) : ''; };
    setView(view);
    pageGate.attach(player); pageGate.show(st); swatch(); $('status').textContent = ''; gate();
    for (const id of ['play', 'again', 'rnd', 'cl', 'oa', 'qr', 'embcopy']) $(id).disabled = false;
    sendLink(); // Copy WLED JSON waits for the same yes as the light link
    performance.mark('sim-ready');
  } catch (e) { console.error(e); $('status').textContent = ui.failed; }
}, 0);
