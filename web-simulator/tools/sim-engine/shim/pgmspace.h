#pragma once
#include "std.h"
#define PROGMEM
#define PSTR(x) (x)
#define pgm_read_byte(a) (*(const uint8_t *)(a))
#define pgm_read_byte_near(a) (*(const uint8_t *)(a))
#define pgm_read_word(a) (*(const uint16_t *)(a))
#define pgm_read_dword(a) (*(const uint32_t *)(a))
#define pgm_read_ptr(a) (*(void *const *)(a))
#define memcpy_P memcpy
#define strncpy_P strncpy
#define strncmp_P strncmp
#define strlen_P strlen
