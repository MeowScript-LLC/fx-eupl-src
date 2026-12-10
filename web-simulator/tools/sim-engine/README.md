# WLED Effect Simulator by MeowScript: source

Copyright (c) 2026 MeowScript LLC, licensed under the EUPL 1.2 (LICENSE). Credits: NOTICE. Palettes: palettes.tsv.
Derived from WLED v16.0.1 (https://github.com/wled/WLED, commit 29b389df1c1aaec6ff53aea742d17063b985906c).
Not affiliated with or endorsed by the WLED project.

## Build

1. `git clone --branch v16.0.1 https://github.com/wled/WLED wled`
2. `python3 prepare.py wled` writes the changed WLED files into `src/`. The result is also checked in. Every change to a WLED file is in prepare.py.
3. `CLANG=clang++ WASM_LD=wasm-ld ./build.sh` writes `build/effects.wasm` and prints its SHA-256. No other dependency.
4. Copy it to `src/sim/engine/effects.wasm` in the parent tree, then `node make-data.mjs wled/wled00/FX_fcn.cpp` and `node flash-scan.mjs`.

The published file was built on macOS arm64 with clang 15.0.6 (Unity-Technologies/llvm-project 088f33605d8a61ff519c580a71b1dd57d16a03f8) and LLD 21.1.8 (rust-lang/llvm-project 00d23d10dc48c6bb9d57ba96d4a748d85d77d0c7).
Builds with these two versions are byte for byte the same. With other versions the hash differs because the compiler makes other choices.

## Tests

From the `web-simulator` folder, with Node 22 or newer and no other installs: `node --test tests/sim.test.mjs`. The checks on built pages and on our preset downloads are skipped here, because they need the rest of the website. With a rebuilt wasm of another hash, set WASM_SHA256 in src/lib/sim/release.mjs first.

## Release

`node scripts/sim-source-package.mjs <empty folder>` writes this folder with SHA256SUMS. After the tag is public, the website keeps a copy of that SHA256SUMS in src/sim/SOURCE_SHA256SUMS, and its build stops when any listed file differs (scripts/sim-source-gate.mjs).

## Files

- `src/`: WLED files (changed ones say so at the top), sim_service.cpp and sim_libc.cpp (ours).
- `shim/`: the few declarations the effect code needs from the rest of WLED and from a standard library (ours; fcn_declare.h has declarations taken from WLED).
- `../../src`: the page, player, share links, embed and card.

The scripts in `../../src/scripts/sim` are served from these files, bundled and minified by the website build (Astro 7 with Vite), with a license banner added at the top. The card bundles the npm package qrcode 1.5.4 (MIT License, credited in NOTICE). The rest of the website, its layout and styles are not part of this source and not covered by the EUPL.
