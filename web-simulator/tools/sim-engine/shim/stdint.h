#pragma once
// Copyright (c) 2026 MeowScript LLC. Licensed under the EUPL-1.2.
typedef signed char int8_t; typedef unsigned char uint8_t; typedef short int16_t; typedef unsigned short uint16_t;
typedef int int32_t; typedef unsigned int uint32_t; typedef long long int64_t; typedef unsigned long long uint64_t;
typedef unsigned int uint_fast8_t; typedef unsigned int uint_fast16_t; typedef unsigned int uint_fast32_t; typedef int int_fast8_t; typedef int int_fast16_t; typedef int int_fast32_t;
typedef __SIZE_TYPE__ size_t; typedef __PTRDIFF_TYPE__ ptrdiff_t; typedef unsigned long uintptr_t; typedef long intptr_t;
#define UINT8_MAX 255
#define INT8_MAX 127
#define INT16_MAX 32767
#define INT16_MIN (-32768)
#define UINT16_MAX 65535
#define INT32_MAX 2147483647
#define INT32_MIN (-2147483647-1)
#define UINT32_MAX 4294967295U
#define INT_MAX 2147483647
#define UINT_MAX 4294967295U
