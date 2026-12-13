/*
 * Derived from WLED (https://github.com/wled/WLED), EUPL-1.2.
 *
 * WLED: Copyright (c) 2016-present Christian Schwinne and individual WLED contributors.
 * Licensed under the EUPL v. 1.2 or later.
 * Parts based on FastLED (https://github.com/FastLED/FastLED),
 * Copyright (c) 2013 FastLED, MIT License (see NOTICE).
 *
 * Modifications Copyright (c) 2026 MeowScript LLC, licensed under EUPL-1.2.
 * Modified by MeowScript LLC in 2026, last modified on 2026-11-27.
 */

#include "FastLED.h"
#include <cmath>
#include <cstdlib>

CRGB CRGB::Black = CRGB(0, 0, 0);
const CRGB CRGB::Red = CRGB(255, 0, 0);
const CRGB CRGB::Green = CRGB(0, 255, 0);
const CRGB CRGB::Blue = CRGB(0, 0, 255);
const CRGB CRGB::White = CRGB(255, 255, 255);
const CRGB CRGB::Orange = CRGB(255, 165, 0);
const CRGB CRGB::DarkOrange = CRGB(255, 140, 0);
const CRGB CRGB::Yellow = CRGB(255, 255, 0);
const CRGB CRGB::Gray = CRGB(128, 128, 128);

float atan2_t(float y, float x) { return atan2f(y, x); }

CHSV rgb2hsv_approximate(CRGB rgb) {
  uint8_t r = rgb.r, g = rgb.g, b = rgb.b;
  uint8_t mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
  uint8_t mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
  uint8_t d = mx - mn;
  uint8_t h = 0, s = mx ? (uint8_t)((uint16_t)d * 255 / mx) : 0;
  if (d) {
    if (mx == r) h = (uint8_t)(((int)(g - b) * 43) / d);
    else if (mx == g) h = 85 + (uint8_t)(((int)(b - r) * 43) / d);
    else h = 171 + (uint8_t)(((int)(r - g) * 43) / d);
  }
  return CHSV(h, s, mx);
}

static const uint8_t _sin8_table[256] = {
  128,131,134,137,140,143,146,149,152,155,158,162,165,167,170,173,
  176,179,182,185,188,190,193,196,198,201,203,206,208,211,213,215,
  218,220,222,224,226,228,230,232,234,235,237,239,240,242,243,244,
  246,247,248,249,250,251,251,252,253,253,254,254,254,255,255,255,
  255,255,255,255,254,254,254,253,253,252,251,251,250,249,248,247,
  246,244,243,242,240,239,237,235,234,232,230,228,226,224,222,220,
  218,215,213,211,208,206,203,201,198,196,193,190,188,185,182,179,
  176,173,170,167,165,162,158,155,152,149,146,143,140,137,134,131,
  128,124,121,118,115,112,109,106,103,100,97,93,90,88,85,82,
  79,76,73,70,67,65,62,59,57,54,52,49,47,44,42,40,
  37,35,33,31,29,27,25,23,21,20,18,16,15,13,12,11,
  9,8,7,6,5,4,4,3,2,2,1,1,1,0,0,0,
  0,0,0,0,1,1,1,2,2,3,4,4,5,6,7,8,
  9,11,12,13,15,16,18,20,21,23,25,27,29,31,33,35,
  37,40,42,44,47,49,52,54,57,59,62,65,67,70,73,76,
  79,82,85,88,90,93,97,100,103,106,109,112,115,118,121,124
};

uint8_t sin8_t(uint8_t theta) { return _sin8_table[theta]; }
uint8_t cos8_t(uint8_t theta) { return _sin8_table[(uint8_t)(theta + 64)]; }

int16_t sin16_t(uint16_t theta) {
  return (int16_t)((sin8_t(theta >> 8) - 128) * 256);
}

int16_t cos16_t(uint16_t theta) {
  return sin16_t(theta + 16384);
}

float sin_t(float x) { return sinf(x); }
float cos_t(float x) { return cosf(x); }

extern unsigned long _wasm_millis;

uint8_t beat8(uint16_t bpm, uint32_t timebase) {
  return (uint8_t)(((uint32_t)((_wasm_millis - timebase) * bpm * 256)) / 60000);
}

uint16_t beat16(uint16_t bpm, uint32_t timebase) {
  return (uint16_t)(((uint32_t)((_wasm_millis - timebase) * bpm * 65536UL)) / 60000);
}

uint8_t beatsin8_t(uint16_t bpm, uint8_t lo, uint8_t hi, uint32_t timebase, uint8_t phase) {
  uint8_t beat = beat8(bpm, timebase);
  uint8_t beatsin = sin8_t(beat + phase);
  uint8_t range = hi - lo;
  return lo + scale8(beatsin, range);
}

uint16_t beat88(uint16_t bpm88, uint32_t timebase) {
  return beat16(bpm88 >> 8, timebase);
}

uint16_t beatsin16_t(uint16_t bpm, uint16_t lo, uint16_t hi, uint32_t timebase, uint16_t phase) {
  uint16_t beat = beat16(bpm, timebase);
  uint16_t beatsin = (sin16_t(beat + phase) + 32768);
  uint16_t range = hi - lo;
  return lo + scale16(beatsin, range);
}

uint16_t beatsin88_t(uint16_t bpm88, uint16_t lo, uint16_t hi, uint32_t timebase, uint16_t phase) {
  uint16_t beat = beat16(bpm88 >> 8, timebase);
  uint16_t beatsin = (sin16_t(beat + phase) + 32768);
  uint16_t range = hi - lo;
  return lo + scale16(beatsin, range);
}

uint8_t cubicwave8(uint8_t in) {
  uint8_t n = in << 1;
  if (in & 0x80) n = ~n;
  return ((uint16_t)n * n * (3 * 256 - 2 * n)) >> 16;
}

uint8_t triwave8(uint8_t in) {
  if (in & 0x80) { return (uint8_t)(255 - ((in & 0x7F) << 1)); }
  return (uint8_t)((in & 0x7F) << 1);
}

uint8_t quadwave8(uint8_t in) {
  return sin8_t(in);
}

uint8_t scale8(uint8_t i, uint8_t scale) {
  return ((uint16_t)i * (uint16_t)(1 + scale)) >> 8;
}

uint16_t scale16(uint16_t i, uint16_t scale) {
  return ((uint32_t)i * (uint32_t)(1 + scale)) >> 16;
}

uint8_t lerp8by8(uint8_t a, uint8_t b, uint8_t frac) {
  if (b > a) return a + scale8(b - a, frac);
  return a - scale8(a - b, frac);
}

uint16_t lerp16by16(uint16_t a, uint16_t b, uint16_t frac) {
  if (b > a) return a + scale16(b - a, frac);
  return a - scale16(a - b, frac);
}

uint8_t ease8InOutQuad(uint8_t i) {
  uint8_t j = i;
  if (j & 0x80) j = 255 - j;
  uint8_t jj = scale8(j, j);
  uint8_t jj2 = jj << 1;
  if (i & 0x80) jj2 = 255 - jj2;
  return jj2;
}

uint8_t qadd8(uint8_t i, uint8_t j) {
  unsigned int t = i + j;
  if (t > 255) t = 255;
  return (uint8_t)t;
}

uint8_t qsub8(uint8_t i, uint8_t j) {
  int t = (int)i - (int)j;
  if (t < 0) t = 0;
  return (uint8_t)t;
}

int8_t qadd7(int8_t i, int8_t j) {
  int t = (int)i + (int)j;
  if (t > 127) t = 127;
  if (t < -128) t = -128;
  return (int8_t)t;
}

uint8_t blend8(uint8_t a, uint8_t b, uint8_t amountOfB) {
  return lerp8by8(a, b, amountOfB);
}

CRGB blend(const CRGB& p1, const CRGB& p2, uint8_t amountOfP2) {
  return CRGB(lerp8by8(p1.r, p2.r, amountOfP2),
              lerp8by8(p1.g, p2.g, amountOfP2),
              lerp8by8(p1.b, p2.b, amountOfP2));
}

void hsv2rgb_rainbow(const CHSV& hsv, CRGB& rgb) {
  uint8_t hue = hsv.h;
  uint8_t sat = hsv.s;
  uint8_t val = hsv.v;

  uint8_t offset = hue & 0x1F;
  uint8_t offset8 = offset << 3;
  uint8_t third = scale8(offset8, 85);

  uint8_t r, g, b;
  uint8_t section = hue >> 5;

  switch (section) {
    case 0: r = 255 - third; g = third; b = 0; break;
    case 1: r = 171; g = 85 + third; b = 0; break;
    case 2: r = 171 - (third << 1); g = 170 + third; b = 0; break;
    case 3: r = 0; g = 255 - third; b = third; break;
    case 4: r = 0; g = 171 - (third << 1); b = 85 + (third << 1); break;
    case 5: r = third; g = 0; b = 255 - third; break;
    case 6: r = 85 + third; g = 0; b = 171 - (third << 1); break;
    default: r = 170 + third; g = 0; b = 85 - third; break;
  }

  if (sat != 255) {
    uint8_t desat = 255 - sat;
    desat = scale8(desat, desat);
    uint8_t satscale = 255 - desat;
    r = scale8(r, satscale) + desat;
    g = scale8(g, satscale) + desat;
    b = scale8(b, satscale) + desat;
  }

  if (val != 255) {
    r = scale8(r, val);
    g = scale8(g, val);
    b = scale8(b, val);
  }

  rgb.r = r; rgb.g = g; rgb.b = b;
}

CRGB ColorFromPalette(const CRGBPalette16& pal, uint8_t index, uint8_t brightness, TBlendType blendType) {
  uint8_t hi4 = index >> 4;
  uint8_t lo4 = index & 0x0F;

  const CRGB& entry = pal.entries[hi4];

  CRGB result;
  if (blendType == NOBLEND || lo4 == 0) {
    result = entry;
  } else {
    const CRGB& next = pal.entries[(hi4 + 1) & 0x0F];
    uint8_t f2 = lo4 << 4;
    result.r = lerp8by8(entry.r, next.r, f2);
    result.g = lerp8by8(entry.g, next.g, f2);
    result.b = lerp8by8(entry.b, next.b, f2);
  }

  if (brightness < 255) {
    result.r = scale8(result.r, brightness);
    result.g = scale8(result.g, brightness);
    result.b = scale8(result.b, brightness);
  }
  return result;
}

void nblendPaletteTowardPalette(CRGBPalette16& current, const CRGBPalette16& target, uint8_t maxChanges) {
  for (uint8_t i = 0; i < 16; i++) {
    current.entries[i] = blend(current.entries[i], target.entries[i], maxChanges);
  }
}

// Based on WLED util.cpp Perlin noise functions by Damian Schneider (DedeHai).
#define PERLIN_SHIFT 1

static inline __attribute__((always_inline)) int32_t hashToGradient(uint32_t h) {
  return (h & 0x03) - 2;
}

static inline __attribute__((always_inline)) int32_t gradient1D(uint32_t x0, int32_t dx) {
  uint32_t h = x0 * 0x27D4EB2D;
  h ^= h >> 15;
  h *= 0x92C3412B;
  h ^= h >> 13;
  h ^= h >> 7;
  return (hashToGradient(h) * dx) >> PERLIN_SHIFT;
}

static inline __attribute__((always_inline)) int32_t gradient2D(uint32_t x0, int32_t dx, uint32_t y0, int32_t dy) {
  uint32_t h = (x0 * 0x27D4EB2D) ^ (y0 * 0xB5297A4D);
  h ^= h >> 15;
  h *= 0x92C3412B;
  h ^= h >> 13;
  return (hashToGradient(h) * dx + hashToGradient(h>>PERLIN_SHIFT) * dy) >> (1 + PERLIN_SHIFT);
}

static inline __attribute__((always_inline)) int32_t gradient3D(uint32_t x0, int32_t dx, uint32_t y0, int32_t dy, uint32_t z0, int32_t dz) {
  uint32_t h = (x0 * 0x27D4EB2D) ^ (y0 * 0xB5297A4D) ^ (z0 * 0x1B56C4E9);
  h ^= h >> 15;
  h *= 0x92C3412B;
  h ^= h >> 13;
  return ((hashToGradient(h) * dx + hashToGradient(h>>(1+PERLIN_SHIFT)) * dy + hashToGradient(h>>(1 + 2*PERLIN_SHIFT)) * dz) * 85) >> (8 + PERLIN_SHIFT);
}

static uint32_t smoothstep(const uint32_t t) {
  uint32_t t_squared = (t * t) >> 16;
  uint32_t factor = (3 << 16) - ((t << 1));
  return (t_squared * factor) >> 18;
}

static inline int32_t lerpPerlin(int32_t a, int32_t b, int32_t t) {
    return a + (((b - a) * t) >> 14);
}

int32_t perlin1D_raw(uint32_t x, bool is16bit) {
  int32_t x0 = x >> 16;
  int32_t x1 = x0 + 1;
  if(is16bit) x1 = x1 & 0xFF;

  int32_t dx0 = x & 0xFFFF;
  int32_t dx1 = dx0 - 0x10000;
  int32_t g0 = gradient1D(x0, dx0);
  int32_t g1 = gradient1D(x1, dx1);
  int32_t tx = smoothstep(dx0);
  int32_t noise = lerpPerlin(g0, g1, tx);
  return noise;
}

int32_t perlin2D_raw(uint32_t x, uint32_t y, bool is16bit) {
  int32_t x0 = x >> 16;
  int32_t y0 = y >> 16;
  int32_t x1 = x0 + 1;
  int32_t y1 = y0 + 1;

  if(is16bit) {
    x1 = x1 & 0xFF;
    y1 = y1 & 0xFF;
  }

  int32_t dx0 = x & 0xFFFF;
  int32_t dy0 = y & 0xFFFF;
  int32_t dx1 = dx0 - 0x10000;
  int32_t dy1 = dy0 - 0x10000;

  int32_t g00 = gradient2D(x0, dx0, y0, dy0);
  int32_t g10 = gradient2D(x1, dx1, y0, dy0);
  int32_t g01 = gradient2D(x0, dx0, y1, dy1);
  int32_t g11 = gradient2D(x1, dx1, y1, dy1);

  uint32_t tx = smoothstep(dx0);
  uint32_t ty = smoothstep(dy0);

  int32_t nx0 = lerpPerlin(g00, g10, tx);
  int32_t nx1 = lerpPerlin(g01, g11, tx);

  int32_t noise = lerpPerlin(nx0, nx1, ty);
  return noise;
}

int32_t perlin3D_raw(uint32_t x, uint32_t y, uint32_t z, bool is16bit) {
  int32_t x0 = x >> 16;
  int32_t y0 = y >> 16;
  int32_t z0 = z >> 16;
  int32_t x1 = x0 + 1;
  int32_t y1 = y0 + 1;
  int32_t z1 = z0 + 1;

  if(is16bit) {
    x1 = x1 & 0xFF;
    y1 = y1 & 0xFF;
    z1 = z1 & 0xFF;
  }

  int32_t dx0 = x & 0xFFFF;
  int32_t dy0 = y & 0xFFFF;
  int32_t dz0 = z & 0xFFFF;
  int32_t dx1 = dx0 - 0x10000;
  int32_t dy1 = dy0 - 0x10000;
  int32_t dz1 = dz0 - 0x10000;

  int32_t g000 = gradient3D(x0, dx0, y0, dy0, z0, dz0);
  int32_t g001 = gradient3D(x0, dx0, y0, dy0, z1, dz1);
  int32_t g010 = gradient3D(x0, dx0, y1, dy1, z0, dz0);
  int32_t g011 = gradient3D(x0, dx0, y1, dy1, z1, dz1);
  int32_t g100 = gradient3D(x1, dx1, y0, dy0, z0, dz0);
  int32_t g101 = gradient3D(x1, dx1, y0, dy0, z1, dz1);
  int32_t g110 = gradient3D(x1, dx1, y1, dy1, z0, dz0);
  int32_t g111 = gradient3D(x1, dx1, y1, dy1, z1, dz1);

  uint32_t tx = smoothstep(dx0);
  uint32_t ty = smoothstep(dy0);
  uint32_t tz = smoothstep(dz0);

  int32_t nx0 = lerpPerlin(g000, g100, tx);
  int32_t nx1 = lerpPerlin(g010, g110, tx);
  int32_t nx2 = lerpPerlin(g001, g101, tx);
  int32_t nx3 = lerpPerlin(g011, g111, tx);
  int32_t ny0 = lerpPerlin(nx0, nx1, ty);
  int32_t ny1 = lerpPerlin(nx2, nx3, ty);

  int32_t noise = lerpPerlin(ny0, ny1, tz);
  return noise;
}

uint16_t perlin16(uint32_t x) {
  return ((perlin1D_raw(x) * 1159) >> 10) + 32803;
}

uint16_t perlin16(uint32_t x, uint32_t y) {
 return ((perlin2D_raw(x, y) * 1537) >> 10) + 32725;
}

uint16_t perlin16(uint32_t x, uint32_t y, uint32_t z) {
  return ((perlin3D_raw(x, y, z) * 1731) >> 10) + 33147;
}

uint8_t perlin8(uint16_t x) {
  return (((perlin1D_raw((uint32_t)x << 8, true) * 1353) >> 10) + 32769) >> 8;
}

uint8_t perlin8(uint16_t x, uint16_t y) {
  return (((perlin2D_raw((uint32_t)x << 8, (uint32_t)y << 8, true) * 1620) >> 10) + 32771) >> 8;
}

uint8_t perlin8(uint16_t x, uint16_t y, uint16_t z) {
  return (((perlin3D_raw((uint32_t)x << 8, (uint32_t)y << 8, (uint32_t)z << 8, true) * 2015) >> 10) + 33168) >> 8;
}

static uint16_t _random16_seed = 1337;

uint16_t random16_get_seed() { return _random16_seed; }
void random16_set_seed(uint16_t seed) { _random16_seed = seed; }

uint8_t random8() {
  _random16_seed = (_random16_seed * 2053) + 13849;
  return (uint8_t)((_random16_seed + (_random16_seed >> 8)) & 0xFF);
}
uint8_t random8(uint8_t lim) { return lim ? random8() % lim : 0; }
uint8_t random8(uint8_t min, uint8_t lim) { return min + random8(lim - min); }
uint16_t random16() { return ((uint16_t)random8() << 8) | random8(); }
uint16_t random16(uint16_t lim) { return lim ? random16() % lim : 0; }
uint16_t random16(uint16_t min, uint16_t lim) { return min + random16(lim - min); }

CRGB HeatColor(uint8_t temperature) {
  CRGB heatcolor;
  uint8_t t192 = scale8(temperature, 191);
  uint8_t heatramp = t192 & 0x3F;
  heatramp <<= 2;
  if (t192 > 0x80) { heatcolor.r = 255; heatcolor.g = 255; heatcolor.b = heatramp; }
  else if (t192 > 0x40) { heatcolor.r = 255; heatcolor.g = heatramp; heatcolor.b = 0; }
  else { heatcolor.r = heatramp; heatcolor.g = 0; heatcolor.b = 0; }
  return heatcolor;
}

void fill_solid(CRGB* leds, int numToFill, CRGB color) {
  for (int i = 0; i < numToFill; i++) leds[i] = color;
}

void fill_rainbow(CRGB* leds, int numToFill, uint8_t initialhue, uint8_t deltahue) {
  CHSV hsv(initialhue, 240, 255);
  for (int i = 0; i < numToFill; i++) {
    hsv2rgb_rainbow(hsv, leds[i]);
    hsv.h += deltahue;
  }
}

// Based on WLED colors.cpp hsv2rgb_spectrum.
void hsv2rgb_spectrum(const CHSV32& hsv, CRGBW& rgb) {
  unsigned p, q, t;
  unsigned region = ((unsigned)hsv.h * 6) >> 16;
  unsigned remainder = (hsv.h - (region * 10923)) * 6;
  if (hsv.s == 0) { rgb.r = rgb.g = rgb.b = hsv.v; rgb.w = 0; return; }
  p = (hsv.v * (255 - hsv.s)) >> 8;
  q = (hsv.v * (255 - ((hsv.s * remainder) >> 16))) >> 8;
  t = (hsv.v * (255 - ((hsv.s * (65535 - remainder)) >> 16))) >> 8;
  switch (region) {
    case 0: rgb.r = hsv.v; rgb.g = (uint8_t)t; rgb.b = (uint8_t)p; break;
    case 1: rgb.r = (uint8_t)q; rgb.g = hsv.v; rgb.b = (uint8_t)p; break;
    case 2: rgb.r = (uint8_t)p; rgb.g = hsv.v; rgb.b = (uint8_t)t; break;
    case 3: rgb.r = (uint8_t)p; rgb.g = (uint8_t)q; rgb.b = hsv.v; break;
    case 4: rgb.r = (uint8_t)t; rgb.g = (uint8_t)p; rgb.b = hsv.v; break;
    default: rgb.r = hsv.v; rgb.g = (uint8_t)p; rgb.b = (uint8_t)q; break;
  }
  rgb.w = 0;
}

void hsv2rgb_spectrum(const CHSV& hsv, CRGB& rgb) {
  CHSV32 hsv32(hsv);
  CRGBW rgb32;
  hsv2rgb_spectrum(hsv32, rgb32);
  rgb.r = rgb32.r; rgb.g = rgb32.g; rgb.b = rgb32.b;
}

void rgb2hsv(const CRGBW& rgb, CHSV32& hsv) {
  int32_t r = rgb.r, g = rgb.g, b = rgb.b;
  uint32_t maxval = (r > g) ? ((r > b) ? r : b) : ((g > b) ? g : b);
  if (maxval == 0) { hsv.h = 0; hsv.s = 0; hsv.v = 0; return; }
  uint32_t minval = (r < g) ? ((r < b) ? r : b) : ((g < b) ? g : b);
  hsv.v = (uint8_t)maxval;
  int32_t delta = maxval - minval;
  if (delta != 0) {
    hsv.s = (uint8_t)((255 * delta) / maxval);
    int32_t h;
    if (maxval == (uint32_t)r)      h = (10923 * (g - b)) / delta;
    else if (maxval == (uint32_t)g) h = (10923 * (b - r)) / delta + 21845;
    else                            h = (10923 * (r - g)) / delta + 43690;
    if (h < 0) h += 65536;
    hsv.h = (uint16_t)h;
  } else {
    hsv.s = 0;
    hsv.h = 0;
  }
}

