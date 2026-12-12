// Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2.
// Writes what has to be added to the public source repository (MeowScript-LLC/fx-eupl-src) for the
// simulator: node scripts/sim-source-package.mjs <empty dir>. Copies files, pushes nothing.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const SOURCE_FILES = [
  'tools/sim-engine/README.md', 'tools/sim-engine/NOTICE', 'tools/sim-engine/LICENSE', 'tools/sim-engine/GPL-2.0.txt', 'tools/sim-engine/FDL-1.2.txt', 'tools/sim-engine/palettes.tsv',
  'tools/sim-engine/prepare.py', 'tools/sim-engine/build.sh', 'tools/sim-engine/imports.txt', 'tools/sim-engine/make-data.mjs', 'tools/sim-engine/flash-scan.mjs', 'tools/sim-engine/make-scripts.mjs',
  'tools/sim-engine/src', 'tools/sim-engine/shim',
  'src/sim/engine/engine.js', 'src/sim/engine/effects.json', 'src/sim/engine/effects.wasm',
  'src/scripts/sim/app.js', 'src/scripts/sim/flash.js', 'src/lib/sim/banner-plugin.mjs', 'src/scripts/sim/card.js', 'src/scripts/sim/codec.js', 'src/scripts/sim/embed.js', 'src/scripts/sim/player.js', 'src/scripts/sim/probe-worker.js', 'src/scripts/sim/scripts-table.js',
  'src/components/sim/SimulatorPage.astro', 'src/components/sim/LightDemo.astro',
  'src/lib/sim/copy.en.mjs', 'src/lib/sim/copy-index.mjs', 'src/lib/sim/release.mjs',
  'src/pages/wled/simulator/index.astro', 'src/pages/wled/embed/index.astro', 'src/pages/wled/card/index.astro', 'src/pages/wled/licenses/index.astro',
  'tests/sim.test.mjs', 'tests/sim-security.test.mjs', 'tests/vectors', 'scripts/sim-source-package.mjs', 'scripts/sim-source-gate.mjs',
  'public/wled/licenses/LICENSE.txt', 'public/wled/licenses/GPL-2.0.txt', 'public/wled/licenses/FDL-1.2.txt', 'public/wled/licenses/NOTICE.txt', 'public/wled/licenses/palettes.tsv',
];
export const walk = (p) => (statSync(p).isDirectory() ? readdirSync(p).sort().flatMap((n) => walk(join(p, n))) : [p]);
export const sourceFiles = () => SOURCE_FILES.flatMap(walk);

if (process.argv[1]?.endsWith('sim-source-package.mjs')) {
  const out = process.argv[2];
  if (!out || (existsSync(out) && readdirSync(out).length)) { console.error('need an empty directory'); process.exit(1); }
  const sums = [];
  for (const f of sourceFiles()) {
    const to = join(out, 'web-simulator', f);
    mkdirSync(dirname(to), { recursive: true }); cpSync(f, to);
    sums.push(`${createHash('sha256').update(readFileSync(f)).digest('hex')}  ${f}`);
  }
  writeFileSync(join(out, 'web-simulator', 'SHA256SUMS'), `${sums.join('\n')}\n`);
  console.log(`${sums.length} files`);
}
