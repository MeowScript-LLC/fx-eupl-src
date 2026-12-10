#!/bin/bash
# Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2.
# Builds effects.wasm from src/ and shim/. Needs clang++ and an LLD with WebAssembly support, nothing else.
#   CLANG=/path/to/clang++ WASM_LD=/path/to/wasm-ld ./build.sh [out.wasm]
# -DWLED_PS_DONT_REPLACE_FX: same as the release builds of WLED (platformio.ini [common]), the classic effects stay.
# The published file was made with clang 15.0.6 and LLD 21.1.8. Other versions give a file that behaves
# the same but has another hash.
set -euo pipefail
cd "$(dirname "$0")"
OUT="${1:-build/effects.wasm}"; mkdir -p build "$(dirname "$OUT")"
: "${CLANG:=clang++}" "${WASM_LD:=wasm-ld}"
FLAGS="--target=wasm32-unknown-unknown -std=gnu++17 -Os -g0 -flto -fno-exceptions -fno-rtti -fno-builtin -fno-threadsafe-statics -fno-ident -nostdinc -nostdlib -Ishim -Isrc -w -DWLED_PS_DONT_REPLACE_FX -ffile-prefix-map=$PWD=."
OBJ=()
for f in FX FX_fcn FX_2Dfcn FXparticleSystem colors palettes wled_math util_excerpt src/dependencies/fastled_slim/fastled_slim sim_service sim_libc; do
  o="build/$(basename "$f").bc"; "$CLANG" $FLAGS -c "src/$f.cpp" -o "$o"; OBJ+=("$o")
done
"$WASM_LD" --no-entry --gc-sections --strip-all --lto-O2 -O2 -z stack-size=131072 --export=__wasm_call_ctors --export-memory --allow-undefined-file=imports.txt "${OBJ[@]}" -o "$OUT"
shasum -a 256 "$OUT"; wc -c "$OUT"
