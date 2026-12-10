#pragma once
// Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2.
// What the effect code expects from the rest of WLED. No hardware, no network, no files.
#include "std.h"
#include "pgmspace.h"
#define ESP32
#define ARDUINO_ARCH_ESP32
#define LEDC_CHANNEL_MAX 8
#define LEDC_SPEED_MODE_MAX 2
typedef uint8_t byte; typedef unsigned int uint; typedef bool boolean;
struct String { const char *c_str() const { return ""; } };
using std::min; using std::max;
#define F(x) (x)
#define IRAM_ATTR
#define IRAM_ATTR_YN
#define WLED_O2_ATTR
#define WLED_O3_ATTR
#define ICACHE_FLASH_ATTR
#define constrain(x, a, b) ((x) < (a) ? (a) : ((x) > (b) ? (b) : (x)))
#define PI 3.1415926535897932384626433832795
#define HALF_PI 1.5707963267948966192313216916398
#define TWO_PI 6.283185307179586476925286766559
#define M_PI PI
#define M_PI_2 HALF_PI
#define M_PI_4 0.78539816339744830962
#define M_TWOPI TWO_PI
#define DEG_TO_RAD 0.017453292519943295769236907684886
#undef M_PI
#define M_PI PI
#define radians(d) ((d) * DEG_TO_RAD)
#define bitRead(v, b) (((v) >> (b)) & 1)
#define bitSet(v, b) ((v) |= (1UL << (b)))
#define bitClear(v, b) ((v) &= ~(1UL << (b)))
#define bitWrite(v, b, x) ((x) ? bitSet(v, b) : bitClear(v, b))
inline long map(long x, long a, long b, long c, long d) { return b == a ? c : (x - a) * (d - c) / (b - a) + c; }
#define DEBUG_PRINT(...)
#define DEBUG_PRINTLN(...)
#define DEBUG_PRINTF(...)
#define DEBUG_PRINTF_P(...)
#define WLED_DISABLE_HUESYNC
#define WLED_MAX_SEGNAME_LEN 32
extern uint32_t sim_millis;
inline unsigned long millis() { return sim_millis; } inline unsigned long micros() { return sim_millis * 1000UL; } inline void yield() {} inline void delay(int) {}
uint32_t sim_random();
#define HW_RND_REGISTER sim_random()
#include "const.h"
extern byte errorFlag, paletteBlend, blendingStyle, realtimeMode, bri; extern bool stateChanged, useHarmonicRandomPalette, gammaCorrectCol, gammaCorrectBri, realtimeRespectLedMaps, useMainSegmentOnly, correctWB; extern uint16_t transitionDelay; extern uint8_t randomPaletteChangeTime; extern uint8_t lastRandomIndex; extern int localTime;
enum um_types_t { UMT_BYTE = 0 };
struct um_data_t { size_t u_size; um_types_t *u_type; void **u_data; };
struct UsermodManager { static bool getUMData(um_data_t **d, uint8_t = 0) { *d = nullptr; return false; } };
struct Bus { bool isOk() const { return true; } bool hasRGB() const { return true; } bool hasWhite() const { return false; } bool hasCCT() const { return false; } uint16_t getStart() const { return 0; } uint16_t getLength() const { return 65535; } bool containsPixel(int) const { return true; } uint8_t getAutoWhiteMode() const { return 0; } static uint8_t getGlobalAWMode() { return 255; } static uint8_t getCCTBlend() { return 0; } };
struct BusManager { static bool canAllShow() { return true; } static size_t getNumBusses() { return 1; } static const Bus *getBus(size_t) { static Bus b; return &b; } static void setSegmentCCT(int, bool = false) {} };
#include "fcn_declare.h"
#include "FX.h"
extern WS2812FX strip;
