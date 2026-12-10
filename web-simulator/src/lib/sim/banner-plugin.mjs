import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SOURCE_URL } from './release.mjs';
// Keeps the licence notices in the built files of the simulator. Minifying removes the comment at the
// top of each source file, so every output chunk that holds simulator code or the QR code library
// gets the notices back at its top (EUPL Art. 5, MIT licence of qrcode).
const SIM = '/*! WLED Effect Simulator by MeowScript. Derived from WLED v16.0.1 (https://github.com/wled/WLED), Copyright (c) 2016-present Christian Schwinne and individual WLED contributors. Modifications Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2. Source: ' + SOURCE_URL + ', notices: https://meowscript.com/wled/licenses/ */\n';
const QR = '/*! qrcode 1.5.4, Copyright (c) 2012 Ryan Day, MIT License, https://github.com/soldair/node-qrcode. Full text: https://meowscript.com/wled/licenses/NOTICE.txt */\n';
export const isSim = (id) => /\/src\/(scripts\/sim|sim\/engine|components\/sim)\//.test(id) || /\/src\/pages\/wled\//.test(id);
export const isQr = (id) => /node_modules\/(qrcode|dijkstrajs|pngjs)\//.test(id);
export function simBanner() {
  return {
    name: 'sim-licence-banner',
    apply: 'build',
    enforce: 'post',
    // writeBundle: after Vite's own additions to the top of a chunk (preload helper), so ours stays first.
    writeBundle(opts, bundle) {
      for (const c of Object.values(bundle)) {
        if (c.type !== 'chunk' || !opts.dir) continue;
        const ids = c.moduleIds ?? Object.keys(c.modules ?? {});
        const top = (ids.some(isSim) ? SIM : '') + (ids.some(isQr) ? QR : '');
        const file = join(opts.dir, c.fileName);
        const code = readFileSync(file, 'utf8');
        if (top && !code.startsWith(top)) writeFileSync(file, top + code);
      }
    },
  };
}
