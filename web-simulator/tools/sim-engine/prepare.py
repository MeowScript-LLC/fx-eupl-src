#!/usr/bin/env python3
# Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2.
"""Makes src/ from a clean WLED checkout at tag v16.0.1 (commit 29b389df1c1aaec6ff53aea742d17063b985906c).
Every change made to a WLED file is in this script. Usage: prepare.py <WLED checkout>"""
import hashlib, os, re, shutil, subprocess, sys
WLED = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); OUT = HERE + '/src'
COMMIT = '29b389df1c1aaec6ff53aea742d17063b985906c'
got = subprocess.run(['git', '-C', WLED, 'rev-parse', 'HEAD'], capture_output=True, text=True).stdout.strip()
dirty = subprocess.run(['git', '-C', WLED, 'status', '--porcelain', 'wled00'], capture_output=True, text=True).stdout.strip()
if got != COMMIT or dirty: sys.exit(f'need a clean WLED at {COMMIT}, got {got} {dirty[:80]}')
os.makedirs(OUT + '/src/dependencies/fastled_slim', exist_ok=True)
HEAD = '''/*
 * Derived from WLED v16.0.1 (https://github.com/wled/WLED, commit 29b389df1c1aaec6ff53aea742d17063b985906c).
 * Copyright (c) 2016-present Christian Schwinne and individual WLED contributors. Original notices follow.
 * Licensed under the EUPL v. 1.2 or later. Modifications Copyright (c) 2026 MeowScript LLC.
 * Source: https://github.com/MeowScript-LLC/fx-eupl-src
 * %s
 */
'''
def rd(f): return open(f'{WLED}/wled00/{f}').read()
# change: what was changed, or a list of (date, what) when a file was changed more than once. Each change
# carries the date it was made, so the notice stays true when a later change is added.
def wr(f, s, change=None, date='2026-11-25'):
    if change is None: open(f'{OUT}/{f}', 'w').write(s); return
    parts = change if isinstance(change, list) else [(date, change)]
    open(f'{OUT}/{f}', 'w').write(HEAD % '\n * '.join(f'Modified on {d}: {c}' for d, c in parts) + s)
def cut(s, a, b, keep_b=True):
    i = s.index(a); j = s.index(b, i + len(a)); return s[:i] + s[j if keep_b else j + len(b):]
def one(s, a, b):
    assert s.count(a) == 1, (s.count(a), a); return s.replace(a, b)
for f in ['FXparticleSystem.cpp', 'FXparticleSystem.h', 'colors.h', 'prng.h', 'const.h', 'src/dependencies/fastled_slim/fastled_slim.cpp', 'src/dependencies/fastled_slim/fastled_slim.h', 'src/dependencies/fastled_slim/LICENSE.txt']:
    shutil.copy(f'{WLED}/wled00/{f}', f'{OUT}/{f}')  # unchanged
s = rd('FX.h')
s = one(s, '    friend class FontManager; // Allow', '    friend struct SimAccess; // sim_service.cpp\n    friend class FontManager; // Allow')
s = one(s, '\n    friend class Segment;\n};', '\n    friend class Segment;\n    friend struct SimAccess; // sim_service.cpp\n};')
wr('FX.h', s, 'two friend declarations added.')
s = rd('FX.cpp')
s = one(s, '#include "fontmanager.h"\n', '')
i = s.index('void mode_2Dscrollingtext('); j = s.index('static const char _data_FX_MODE_2DSCROLLTEXT', i); j = s.index('\n', j) + 1
s = s[:i] + s[j:]
s = re.sub(r'\n[^\n]*addEffect\(FX_MODE_2DSCROLLTEXT[^\n]*', '', s)
# Flow (110) on a light of one LED: SEGLEN / zones is 0 and the next line divides by it. At least one LED per zone.
s = one(s, '  int zoneLen = SEGLEN / zones;\n', '  int zoneLen = SEGLEN / zones;\n  if (zoneLen < 1) zoneLen = 1; // a single LED: no division by zero below\n')
wr('FX.cpp', s, [('2026-11-25', 'effect Scrolling Text and its font includes removed.'), ('2026-12-03', 'Flow keeps at least one LED per zone (no division by zero on a single LED).')])
s = rd('FX_fcn.cpp')
k = s.index('// WS2812FX class implementation'); i = s.rindex('\n///////', 0, k) + 1
wr('FX_fcn.cpp', s[:i], 'everything from "WS2812FX class implementation" on (LED output, files, JSON) removed; see sim_service.cpp.')
s = rd('FX_2Dfcn.cpp')
s = cut(s, 'void WS2812FX::setUpMatrix()', '///////////////////////////////////////////////////////////\n// Segment:: routines') if '// Segment:: routines' in s else s
wr('FX_2Dfcn.cpp', s, 'setUpMatrix (reads a file on the controller) removed.')
s = rd('colors.cpp')
a = s.index('void loadCustomPalettes() {'); b = s.index('size_t removeUsermodPalettes'); s = s[:a] + s[b:]
a = s.index('size_t removeUsermodPalettes'); a2 = s.index('\n}\n', a) + 3; s = s[:a] + s[a2:]
s = s[:s.index('void colorHStoRGB(')]
wr('colors.cpp', s, 'loading of custom palettes and the color text parsers removed.')
s = rd('wled_math.cpp'); wr('wled_math.cpp', s.replace('#include <Arduino.h> //PI constant', '#include "wled.h" // PI'), 'include line changed.')
# palettes.cpp: ten cpt-city palettes whose authors gave no clear permission to distribute are left out
s = rd('palettes.cpp')
OFF = ['rgi_15_gp', 'retro2_16_gp', 'departure_gp', 'rainbowsherbet_gp', 'gr65_hult_gp', 'gr64_hult_gp', 'ib_jul01_gp', 'ib15_gp', 'lava_gp', 'fierce_ice_gp']
for n in OFF:
    m = re.search(r'const uint8_t %s\[\] PROGMEM = \{.*?\};\n' % n, s, re.S); assert m, n
    s = s[:m.start()] + s[m.end():]
    assert len(re.findall(r'\b%s\b' % n, s)) <= 3, n
    s = re.sub(r'^(\s*)%s,' % n, r'\1not_included_gp,', s, flags=re.M)
m = re.search(r'const uint8_t \w+_gp\[\]', s)
s = s[:m.start()] + '// stands in for palettes that are not part of this program\nconst uint8_t not_included_gp[] PROGMEM = {0, 0, 0, 0, 255, 255, 255, 255};\n\n' + s[m.start():]
wr('palettes.cpp', s, 'ten palettes removed and replaced with not_included_gp in the table.')
u = rd('util.cpp')
def fn(sig):
    i = u.index(sig); j = u.index('\n}\n', i) + 3; return u[i:j] + '\n'
def rng(a, b): i = u.index(a); return u[i:u.index(b, i)]
x = '#include "wled.h"\n#include "fcn_declare.h"\n#include "src/dependencies/fastled_slim/fastled_slim.h"\n\n'
x += rng('// Generates a 16-bit "sawtooth" wave at a given BPM, with', '// end of FastLED functions')
x += rng('// Begin simulateSound', 'um_data_t* simulateSound') + fn('um_data_t* simulateSound')
for f in ['int16_t extractModeDefaults', 'uint8_t get_random_wheel_index', 'float mapf', 'uint32_t hashInt', 'uint32_t hw_random(uint32_t upperlimit)', 'int32_t hw_random(int32_t lowerlimit']: x += fn(f)
x += rng('#define PERLIN_SHIFT', 'String computeSHA1') if '#define PERLIN_SHIFT' in u else rng('static inline __attribute__((always_inline)) int32_t hashToGradient', 'String computeSHA1')
wr('util_excerpt.cpp', re.sub(r'//[^\n]*\n$', '', x), 'excerpt of util.cpp (beat functions, sound simulation, random numbers, Perlin noise); the functions are unchanged.')
