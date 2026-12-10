// Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2.
// Memory and string functions. First fit allocator with merging of free neighbours.
#include "std.h"
extern "C" {
extern unsigned char __heap_base;
struct Block { size_t size; Block *next; bool used; unsigned pad; };
static Block *first = nullptr; static size_t brk_end = 0;
[[noreturn]] void abort() { __builtin_trap(); }
static bool more(size_t need) {
  size_t have = (size_t)__builtin_wasm_memory_size(0) * 65536;
  if (brk_end + need <= have) return true;
  size_t pages = (brk_end + need - have + 65535) / 65536;
  if (have / 65536 + pages > 256) return false; // 16 MB limit
  return __builtin_wasm_memory_grow(0, pages) != (size_t)-1;
}
void *malloc(size_t n) {
  if (n > (1u << 24)) return nullptr;
  n = (n + 15) & ~(size_t)15; if (!n) n = 16;
  Block *last = nullptr;
  for (Block *b = first; b; last = b, b = b->next) {
    if (b->used) continue;
    while (b->next && !b->next->used) { b->size += sizeof(Block) + b->next->size; b->next = b->next->next; }
    if (b->size < n) continue;
    if (b->size >= n + sizeof(Block) + 16) { Block *r = (Block *)((char *)(b + 1) + n); r->size = b->size - n - sizeof(Block); r->next = b->next; r->used = false; b->size = n; b->next = r; }
    b->used = true; return b + 1;
  }
  if (!brk_end) brk_end = ((size_t)&__heap_base + 15) & ~(size_t)15;
  if (!more(n + sizeof(Block))) return nullptr;
  Block *b = (Block *)brk_end; brk_end += n + sizeof(Block);
  b->size = n; b->next = nullptr; b->used = true; if (last) last->next = b; else first = b;
  return b + 1;
}
void free(void *p) { if (p) ((Block *)p - 1)->used = false; }
void *calloc(size_t a, size_t b) { void *p = malloc(a * b); if (p) memset(p, 0, a * b); return p; }
void *realloc(void *p, size_t n) { if (!p) return malloc(n); size_t o = ((Block *)p - 1)->size; if (n <= o) return p; void *q = malloc(n); if (q) { memcpy(q, p, o); free(p); } return q; }
// volatile-free loops; built with -fno-builtin so they do not call themselves
void *memcpy(void *d, const void *s, size_t n) { char *a = (char *)d; const char *b = (const char *)s; while (n--) *a++ = *b++; return d; }
void *memmove(void *d, const void *s, size_t n) { char *a = (char *)d; const char *b = (const char *)s; if (a < b) while (n--) *a++ = *b++; else while (n--) a[n] = b[n]; return d; }
void *memset(void *d, int c, size_t n) { char *a = (char *)d; while (n--) *a++ = (char)c; return d; }
int memcmp(const void *x, const void *y, size_t n) { const unsigned char *a = (const unsigned char *)x, *b = (const unsigned char *)y; for (; n--; a++, b++) if (*a != *b) return *a - *b; return 0; }
size_t strlen(const char *s) { size_t n = 0; while (s[n]) n++; return n; }
int strncmp(const char *a, const char *b, size_t n) { for (; n--; a++, b++) { if (*a != *b) return (unsigned char)*a - (unsigned char)*b; if (!*a) break; } return 0; }
int strcmp(const char *a, const char *b) { return strncmp(a, b, (size_t)-1); }
char *strncpy(char *d, const char *s, size_t n) { size_t i = 0; for (; i < n && s[i]; i++) d[i] = s[i]; for (; i < n; i++) d[i] = 0; return d; }
char *strcpy(char *d, const char *s) { char *r = d; while ((*d++ = *s++)); return r; }
size_t strlcpy(char *d, const char *s, size_t n) { size_t k = strlen(s); if (n) { size_t m = k < n ? k : n - 1; memcpy(d, s, m); d[m] = 0; } return k; }
char *strrchr(const char *s, int c) { const char *r = nullptr; for (;; s++) { if (*s == (char)c) r = s; if (!*s) return (char *)r; } }
char *strstr(const char *h, const char *n) { size_t k = strlen(n); for (; *h; h++) if (!strncmp(h, n, k)) return (char *)h; return k ? nullptr : (char *)h; }
int atoi(const char *s) { int v = 0, neg = 0; while (*s == ' ') s++; if (*s == '-') { neg = 1; s++; } while (*s >= '0' && *s <= '9') v = v * 10 + (*s++ - '0'); return neg ? -v : v; }
static unsigned rs = 1; void srand(unsigned s) { rs = s; } int rand() { rs = rs * 1103515245u + 12345u; return (rs >> 1) & 0x7fffffff; }
int __cxa_atexit(void (*)(void *), void *, void *) { return 0; }
int __cxa_guard_acquire(char *g) { return !*g; } void __cxa_guard_release(char *g) { *g = 1; }
void __cxa_pure_virtual() { abort(); }
}
void *operator new(size_t n) { return malloc(n); } void *operator new[](size_t n) { return malloc(n); }
void operator delete(void *p) noexcept { free(p); } void operator delete[](void *p) noexcept { free(p); } void operator delete(void *p, size_t) noexcept { free(p); } void operator delete[](void *p, size_t) noexcept { free(p); }
