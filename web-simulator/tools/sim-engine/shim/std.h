#pragma once
// Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2.
// The small part of the C and C++ standard library that the effect code uses.
#include "stdint.h"
extern "C" {
void *malloc(size_t); void *calloc(size_t, size_t); void *realloc(void *, size_t); void free(void *);
void *memcpy(void *, const void *, size_t); void *memmove(void *, const void *, size_t); void *memset(void *, int, size_t); int memcmp(const void *, const void *, size_t);
size_t strlen(const char *); int strncmp(const char *, const char *, size_t); int strcmp(const char *, const char *); char *strncpy(char *, const char *, size_t); char *strcpy(char *, const char *); size_t strlcpy(char *, const char *, size_t);
char *strrchr(const char *, int); char *strstr(const char *, const char *); int atoi(const char *); int rand(); void srand(unsigned); [[noreturn]] void abort();
// math functions come from the host (JavaScript Math)
double js_sin(double); double js_cos(double); double js_tan(double); double js_exp(double); double js_log(double); double js_log2(double); double js_log10(double); double js_pow(double, double); double js_atan2(double, double); double js_acos(double); double js_asin(double); double js_fmod(double, double);
}
#ifndef NULL
#define NULL 0
#endif
inline float sinf(float x) { return js_sin(x); } inline float cosf(float x) { return js_cos(x); } inline float tanf(float x) { return js_tan(x); }
inline float expf(float x) { return js_exp(x); } inline float logf(float x) { return js_log(x); } inline float log2f(float x) { return js_log2(x); } inline float log10f(float x) { return js_log10(x); }
inline float powf(float a, float b) { return js_pow(a, b); } inline float atan2f(float a, float b) { return js_atan2(a, b); } inline float acosf(float a) { return js_acos(a); } inline float asinf(float a) { return js_asin(a); } inline float fmodf(float a, float b) { return js_fmod(a, b); }
inline double sin(double x) { return js_sin(x); } inline double cos(double x) { return js_cos(x); } inline double tan(double x) { return js_tan(x); } inline double exp(double x) { return js_exp(x); } inline double log(double x) { return js_log(x); } inline double log10(double x) { return js_log10(x); } inline double log2(double x) { return js_log2(x); } inline double pow(double a, double b) { return js_pow(a, b); } inline double atan2(double a, double b) { return js_atan2(a, b); } inline double fmod(double a, double b) { return js_fmod(a, b); }
inline float sqrtf(float x) { return __builtin_sqrtf(x); } inline double sqrt(double x) { return __builtin_sqrt(x); } inline float fabsf(float x) { return __builtin_fabsf(x); } inline double fabs(double x) { return __builtin_fabs(x); }
inline float floorf(float x) { return __builtin_floorf(x); } inline double floor(double x) { return __builtin_floor(x); } inline float ceilf(float x) { return __builtin_ceilf(x); } inline double ceil(double x) { return __builtin_ceil(x); }
inline float truncf(float x) { return __builtin_truncf(x); }
inline double round(double x) { double t = __builtin_trunc(x); double f = __builtin_fabs(x - t); return f >= 0.5 ? t + (x < 0 ? -1 : 1) : t; } inline float roundf(float x) { return (float)round(x); } inline long lroundf(float x) { return (long)round(x); }
inline int abs(int x) { return x < 0 ? -x : x; } inline long abs(long x) { return x < 0 ? -x : x; } inline float abs(float x) { return __builtin_fabsf(x); } inline double abs(double x) { return __builtin_fabs(x); }
inline void *operator new(size_t, void *p) noexcept { return p; }
inline double fmin(double a, double b) { return a < b ? a : b; } inline double fmax(double a, double b) { return a > b ? a : b; } inline float fminf(float a, float b) { return a < b ? a : b; } inline float fmaxf(float a, float b) { return a > b ? a : b; }
namespace std { struct nothrow_t {}; constexpr nothrow_t nothrow{}; }
inline void *operator new(size_t n, const std::nothrow_t &) noexcept { return malloc(n); }
namespace std {
template<class T> struct remove_reference { using type = T; }; template<class T> struct remove_reference<T &> { using type = T; }; template<class T> struct remove_reference<T &&> { using type = T; };
template<class T> constexpr typename remove_reference<T>::type &&move(T &&t) noexcept { return static_cast<typename remove_reference<T>::type &&>(t); }
template<class T> constexpr T &&forward(typename remove_reference<T>::type &t) noexcept { return static_cast<T &&>(t); }
template<class T> constexpr const T &min(const T &a, const T &b) { return b < a ? b : a; } template<class T> constexpr const T &max(const T &a, const T &b) { return a < b ? b : a; }
template<class T> void swap(T &a, T &b) { T t = std::move(a); a = std::move(b); b = std::move(t); }
template<class T> T abs(T x) { return x < 0 ? -x : x; }
template<class T> class vector {
  T *d = nullptr; size_t n = 0, c = 0;
  void grow(size_t want) { if (want <= c) return; size_t k = c ? c * 2 : 4; if (k < want) k = want; T *p = (T *)malloc(k * sizeof(T)); for (size_t i = 0; i < n; i++) { new (p + i) T(std::move(d[i])); d[i].~T(); } free(d); d = p; c = k; }
public:
  typedef T *iterator; typedef const T *const_iterator;
  vector() {} vector(const vector &o) { for (auto &x : o) push_back(x); } ~vector() { clear(); free(d); }
  vector &operator=(const vector &o) { if (this != &o) { clear(); for (auto &x : o) push_back(x); } return *this; }
  size_t size() const { return n; } size_t capacity() const { return c; } bool empty() const { return !n; } T *begin() { return d; } T *end() { return d + n; } const T *begin() const { return d; } const T *end() const { return d + n; }
  T &operator[](size_t i) { return d[i]; } const T &operator[](size_t i) const { return d[i]; } T &at(size_t i) { return d[i]; } T &front() { return d[0]; } T &back() { return d[n - 1]; } T *data() { return d; }
  void reserve(size_t k) { grow(k); } void clear() { for (size_t i = 0; i < n; i++) d[i].~T(); n = 0; } void shrink_to_fit() {}
  void push_back(const T &x) { T y(x); grow(n + 1); new (d + n++) T(std::move(y)); } void push_back(T &&x) { grow(n + 1); new (d + n++) T(std::move(x)); } void pop_back() { d[--n].~T(); }
  template<class... A> T &emplace_back(A &&...a) { grow(n + 1); new (d + n) T(std::forward<A>(a)...); return d[n++]; }
  T *erase(T *p) { for (T *q = p; q + 1 < end(); q++) *q = std::move(q[1]); pop_back(); return p; }
  void resize(size_t k) { grow(k); while (n < k) new (d + n++) T(); while (n > k) pop_back(); }
};
}
