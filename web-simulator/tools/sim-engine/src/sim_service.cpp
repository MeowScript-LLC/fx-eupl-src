// Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2.
// One segment without transitions, LED output, network or files. The functions below take the place of
// the parts of WLED's FX_fcn.cpp that were removed (see prepare.py).
#include "wled.h"
#include "colors.h"

uint32_t sim_millis = 0;
byte errorFlag = 0, paletteBlend = 0, blendingStyle = 0, realtimeMode = 0, bri = 255;
bool stateChanged = false, useHarmonicRandomPalette = true, gammaCorrectCol = false, gammaCorrectBri = false, realtimeRespectLedMaps = true, useMainSegmentOnly = false, correctWB = false;
uint16_t transitionDelay = 0; uint8_t randomPaletteChangeTime = 5; uint8_t lastRandomIndex = 0; int localTime = 0;
std::vector<CRGBPalette16> customPalettes;
std::vector<UsermodPalette> usermodPalettes;
WS2812FX strip;

static uint32_t rnd = 0x9E3779B9;
uint32_t sim_random() { rnd ^= rnd << 13; rnd ^= rnd >> 17; rnd ^= rnd << 5; return rnd; }
void *allocate_buffer(size_t size, uint32_t type) { return (type & BFRALLOC_CLEAR) ? calloc(1, size) : malloc(size); }

// Gamma is applied by a light right before the LEDs. A screen has its own, so the tables are neutral here.
uint8_t NeoGammaWLEDMethod::gammaT[256], NeoGammaWLEDMethod::gammaT_inv[256];
void NeoGammaWLEDMethod::calcGammaTable(float) { for (int i = 0; i < 256; i++) gammaT[i] = gammaT_inv[i] = i; }
uint32_t NeoGammaWLEDMethod::inverseGamma32(uint32_t c) { return c; }

// ---- WS2812FX ----
void WS2812FX::service() {}
Segment &WS2812FX::getSegment(unsigned id) { return _segments[id < _segments.size() ? id : 0]; }
uint8_t WS2812FX::getFirstSelectedSegId() const { return 0; }
uint8_t WS2812FX::getActiveSegmentsNum() const { return 1; }
uint16_t WS2812FX::getLengthTotal() const { return Segment::maxWidth * Segment::maxHeight; }
uint16_t WS2812FX::getLengthPhysical() const { return getLengthTotal(); }
void WS2812FX::setUpMatrix() {}
void WS2812FX::updatePixelBuffer() {}
void WS2812FX::blendSegment(const Segment &) const {}
void WS2812FX::show() {}

// Gives this file access to what service() does for one segment.
struct SimAccess {
  static int start(int w, int h) {
    strip._segments.clear();
    strip.isMatrix = h > 1; Segment::maxWidth = w; Segment::maxHeight = h;
    strip._transitionDur = 0;
    free(strip._pixels); strip._pixels = (uint32_t *)calloc(w * h, 4); strip._length = w * h;
    strip.appendSegment(0, w, 0, h);
    Segment &s = strip._segments[0];
    s.refreshLightCapabilities();
    return s.isActive();
  }
  static uint32_t *frame() {
    strip.now = sim_millis + strip.timebase;
    Segment &s = strip._segments[0];
    s.resetIfRequired();
    strip._segment_index = 0; strip._isServicing = true;
    s.beginDraw();
    strip._currentSegment = &s;
    strip._mode[s.mode]();
    s.call++;
    memcpy(strip._pixels, s.pixels, s.length() * 4);
    Segment::handleRandomPalette();
    strip._isServicing = false;
    return s.pixels;
  }
};

extern "C" {
#define EXPORT(n) __attribute__((export_name(#n)))
EXPORT(init) int sim_init(int w, int h, uint32_t seed) {
  if (w < 1 || h < 1 || w * h > 1024) return 0;
  rnd = seed ? seed : 1;
  NeoGammaWLEDMethod::calcGammaTable(1.0f);
  return SimAccess::start(w, h);
}
EXPORT(set) void sim_set(int fx, int sx, int ix, int pal, uint32_t c0, uint32_t c1, uint32_t c2, int cu1, int cu2, int cu3, int o1, int o2, int o3, int m12) {
  Segment &s = strip.getSegment(0);
  s.setMode(fx);                       // also sets the effect's default palette, as on a light
  s.palette = pal; s.speed = sx; s.intensity = ix;
  s.colors[0] = c0; s.colors[1] = c1; s.colors[2] = c2;
  s.custom1 = cu1; s.custom2 = cu2; s.custom3 = cu3; s.check1 = o1; s.check2 = o2; s.check3 = o3;
  s.map1D2D = m12;
}
EXPORT(tick) uint32_t *sim_tick(int ms) { sim_millis += ms; return SimAccess::frame(); }
static CRGBPalette16 pal_copy;
EXPORT(palette) const void *sim_palette() { pal_copy = Segment::getCurrentPalette(); return &pal_copy; }
EXPORT(modes) int sim_modes() { return strip.getModeCount(); }
EXPORT(modeData) const char *sim_mode_data(int i) { return strip.getModeData(i); }
}
