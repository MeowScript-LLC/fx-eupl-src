/*! Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2. Source: https://github.com/MeowScript-LLC/fx-eupl-src/tree/web-simulator-1.0.0 */
import { toString } from 'qrcode';
import { cleanText, decode, encode, readHost } from './codec.js';
const $ = (id) => document.getElementById(id);
const T = JSON.parse($('ct').textContent);
const SIM = 'https://meowscript.com/wled/simulator/';
const hash = (v) => { const i = v.indexOf('#'); const st = i < 0 ? null : decode(v.slice(i)); return st ? encode(st) : null; };
async function qr(id, text) { const f = $(id); f.hidden = !text; if (text) f.firstElementChild.innerHTML = await toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }); }
function draw() {
  for (const k of ['light', 'room', 'contact']) $(`c-${k}`).textContent = cleanText($(k).value, false); // the visitor's own text, printed only
  const a = $('addr').value.trim(), host = readHost(a), lv = $('look').value.trim(), h = lv ? hash(lv) : null;
  $('addr-e').textContent = a && !host ? T.badAddr : ''; $('look-e').textContent = lv && !h ? T.badLook : '';
  $('c-addr').textContent = host ?? ''; $('card').dataset.size = $('size').value;
  qr('q1', host ? `http://${host}/` : ''); qr('q2', h ? `${SIM}#${h}` : '');
}
const first = hash(location.hash); if (first) $('look').value = `${SIM}#${first}`;
$('cf').addEventListener('input', draw); $('cf').addEventListener('submit', (e) => e.preventDefault());
$('print').addEventListener('click', () => print());
draw();
