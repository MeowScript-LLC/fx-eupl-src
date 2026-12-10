// Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2.
// Release gate for the simulator (EUPL): a build may carry it only when every file of it is exactly what
// is public in the source repository at SOURCE_TAG.
//   daily builds:  offline. Every file in sourceFiles() must match src/sim/SOURCE_SHA256SUMS, a copy of
//                  web-simulator/SHA256SUMS from the public tag, committed on release day.
//   release day:   SIM_CHECK_PUBLIC=1 npm run build also downloads the public SHA256SUMS and requires it to
//                  be the same as the committed copy.
//   local preview: SIM_PREVIEW=1 npm run build (refused on Cloudflare).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { SOURCE_REPO, SOURCE_TAG, WASM_SHA256, SIM_DRAFT } from '../src/lib/sim/release.mjs';
import { sourceFiles } from './sim-source-package.mjs';

export const SUMS = 'src/sim/SOURCE_SHA256SUMS';
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const fail = (m) => { console.error(`sim-source-gate: ${m}`); process.exit(1); };
export const parseSums = (t) => new Map(t.split('\n').filter(Boolean).map((l) => { const [h, ...f] = l.trim().split(/\s+/); return [f.join(' '), h]; }));
/** Files that differ from, or are missing in, a SHA256SUMS text. */
export function differences(text) {
  const want = parseSums(text), bad = [];
  for (const f of sourceFiles()) if (want.get(f) !== sha(f)) bad.push(f);
  for (const f of want.keys()) if (!sourceFiles().includes(f)) bad.push(`${f} (listed, not in the tree)`);
  return bad;
}

if (process.argv[1]?.endsWith('sim-source-gate.mjs')) {
  if (sha('src/sim/engine/effects.wasm') !== WASM_SHA256) fail('effects.wasm does not match WASM_SHA256 in release.mjs');
  if (process.env.SIM_PREVIEW === '1') {
    if (process.env.CF_PAGES) fail('SIM_PREVIEW is for local previews only');
    console.log('sim-source-gate: local preview, source release not checked');
  } else {
    if (SIM_DRAFT) fail('SIM_DRAFT is true. This branch is a draft and must not be deployed.');
    if (!existsSync(SUMS)) fail(`${SUMS} is missing: publish the source tag first, then commit its SHA256SUMS here`);
    const local = readFileSync(SUMS, 'utf8');
    const bad = differences(local);
    if (bad.length) fail(`files differ from the published source:\n  ${bad.join('\n  ')}`);
    if (process.env.SIM_CHECK_PUBLIC === '1') {
      const raw = `${SOURCE_REPO.replace('github.com', 'raw.githubusercontent.com')}/${SOURCE_TAG}/web-simulator/SHA256SUMS`;
      const res = await fetch(raw).catch((e) => ({ ok: false, status: e.message }));
      if (!res.ok) fail(`source is not public: ${raw} (${res.status})`);
      if ((await res.text()) !== local) fail(`${SUMS} is not the public SHA256SUMS of ${SOURCE_TAG}`);
      console.log(`sim-source-gate: ${SOURCE_TAG} is public and matches`);
    } else console.log(`sim-source-gate: all files match ${SUMS}`);
  }
}
