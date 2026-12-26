// arc.h: what the translated arcade blocks (arcgen.js -> out/arc_ki1.c, arc_ki2.c) need: the machine, its memory and the
// instructions the game's js/engine/cpu.js does in helpers. Each does what the helper of the same name there does.
// On the Switch the blocks are not in the NRO: they are made from the player's own files (the installer, or build.sh for a
// personal build) as a module of their own, native/arc_kiN.bin, which arc.c loads (ARC_MODULE: compiled with no C library
// headers, as the installer's compiler has none; the few library calls left go to the NRO's, through arc.c's import table).
// ARC_ABI: what the loader and a module must agree on (this machine and these helpers); a module of another is not loaded.
#pragma once
#define ARC_ABI 1
#ifdef ARC_MODULE
typedef __INT8_TYPE__ int8_t; typedef __UINT8_TYPE__ uint8_t; typedef __INT16_TYPE__ int16_t; typedef __UINT16_TYPE__ uint16_t;
typedef __INT32_TYPE__ int32_t; typedef __UINT32_TYPE__ uint32_t; typedef __INT64_TYPE__ int64_t; typedef __UINT64_TYPE__ uint64_t;
#define NULL ((void *)0)
#define memcpy __builtin_memcpy
#define floor __builtin_floor
#define ceil __builtin_ceil
#define trunc __builtin_trunc
#define fabs __builtin_fabs
#define sqrt __builtin_sqrt
#define fmod __builtin_fmod
#define isnan __builtin_isnan
#else
#include <stdint.h>
#include <string.h>
#include <math.h>
#endif

typedef struct Arc {
    int64_t r[32], hi, lo, cyc; uint32_t fcsr;
    int32_t *fi, *cp0; uint8_t *ram, *ram2;      // the JavaScript machine's own arrays (fb, cp0, ram, ram2)
    int exit, check, cp0mode, iomode; int32_t *ide; uint8_t *idebuf;
    void *host;                                   // arc.c: the call back into the game's script
} Arc;
typedef uint32_t (*ArcFn)(Arc *);
typedef struct { int index; ArcFn fn; } ArcBlock;

int32_t arc_cb(Arc *X, int kind, double a, double b, double c);   // 0 cp0r(n, adj, pc), 1 io(p), 2 io(p, v), 3 cop1(w, pc)
uint32_t arc_fail(Arc *X, int kind, uint32_t pc);

static inline uint32_t arc_phys(uint32_t a) { if (a >= 0x80000000u && a < 0xC0000000u) return a & 0x1FFFFFFF; if (a < 0x1000) return 0x08090000 + a; return a; }
static inline uint8_t *arc_mem(Arc *X, uint32_t p) { return p - 0x08000000u < 0xA00000u ? X->ram2 + (p - 0x08000000u) : p < 0x80000u ? X->ram + p : NULL; }
static inline int32_t arc_io_rd(Arc *X, uint32_t p) {
    if (X->iomode && p - 0x10000100u < 8u) { int32_t *s = X->ide; if (s[1] == 1 && s[0] < 510 && s[2] < 0) { int v = X->idebuf[s[0]] | X->idebuf[s[0] + 1] << 8; s[0] += 2; return v; } }   // the drive's data, within a sector
    return arc_cb(X, 1, p, 0, 0);
}
static inline uint32_t arc_rd32(Arc *X, uint32_t a) { uint32_t p = arc_phys(a), v; uint8_t *q = arc_mem(X, p & ~3u); if (q) { memcpy(&v, q, 4); return v; } return (uint32_t)arc_io_rd(X, p); }
static inline uint32_t arc_rd16(Arc *X, uint32_t a) { uint32_t p = arc_phys(a); uint16_t v; uint8_t *q = arc_mem(X, p & ~1u); if (q) { memcpy(&v, q, 2); return v; } return (uint32_t)arc_io_rd(X, p) & 0xFFFF; }
static inline uint32_t arc_rd8(Arc *X, uint32_t a) { uint32_t p = arc_phys(a); uint8_t *q = arc_mem(X, p); if (q) return *q; return (uint32_t)arc_io_rd(X, p) & 0xFF; }
static inline void arc_wr32(Arc *X, uint32_t a, uint32_t v) { uint32_t p = arc_phys(a); uint8_t *q = arc_mem(X, p & ~3u); if (q) { memcpy(q, &v, 4); return; } arc_cb(X, 2, p, v, 0); }
static inline void arc_wr16(Arc *X, uint32_t a, uint32_t v) { uint32_t p = arc_phys(a); uint8_t *q = arc_mem(X, p & ~1u); uint16_t h = (uint16_t)v; if (q) { memcpy(q, &h, 2); return; } arc_cb(X, 2, p, v & 0xFFFF, 0); }
static inline void arc_wr8(Arc *X, uint32_t a, uint32_t v) { uint32_t p = arc_phys(a); uint8_t *q = arc_mem(X, p); if (q) { *q = (uint8_t)v; return; } arc_cb(X, 2, p, v & 0xFF, 0); }

static inline void arc_mult(Arc *X, int64_t a, int64_t b) { int64_t p = (int64_t)(int32_t)a * (int32_t)b; X->lo = (int32_t)p; X->hi = (int32_t)(p >> 32); }
static inline void arc_multu(Arc *X, int64_t a, int64_t b) { uint64_t p = (uint64_t)(uint32_t)a * (uint32_t)b; X->lo = (int32_t)p; X->hi = (int32_t)(p >> 32); }
static inline void arc_div(Arc *X, int64_t a_, int64_t b_) { int32_t a = (int32_t)a_, b = (int32_t)b_; if (!b) return; int32_t q = b == -1 ? (int32_t)(0u - (uint32_t)a) : a / b, r = b == -1 ? 0 : a % b; X->lo = q; X->hi = r; }
static inline void arc_divu(Arc *X, int64_t a_, int64_t b_) { uint32_t a = (uint32_t)a_, b = (uint32_t)b_; if (!b) return; X->lo = (int32_t)(a / b); X->hi = (int32_t)(a % b); }
static inline void arc_dmd(Arc *X, int fn, int64_t a, int64_t b) {
    if (fn == 28) { __int128 p = (__int128)a * b; X->lo = (int64_t)p; X->hi = (int64_t)(p >> 64); return; }
    if (fn == 29) { unsigned __int128 p = (unsigned __int128)(uint64_t)a * (uint64_t)b; X->lo = (int64_t)(uint64_t)p; X->hi = (int64_t)(uint64_t)(p >> 64); return; }
    if (!b) return;
    if (fn == 30) { if (b == -1) { X->lo = (int64_t)(0ull - (uint64_t)a); X->hi = 0; return; } X->lo = a / b; X->hi = a % b; return; }
    X->lo = (int64_t)((uint64_t)a / (uint64_t)b); X->hi = (int64_t)((uint64_t)a % (uint64_t)b);
}
static inline int64_t arc_cp0r(Arc *X, int n, int adj, uint32_t pc) {
    if (X->cp0mode) { if (n == 9) return (int32_t)(uint32_t)(uint64_t)((X->cyc - adj) >> 1); if (n != 13) return X->cp0[n]; if (X->cp0mode == 2) return X->cp0[13] & ~0xFC00; }
    return arc_cb(X, 0, n, adj, pc);
}
// 64-bit memory as the script reads it: two words, through the bus (I/O included)
static inline uint64_t arc_rd64(Arc *X, uint32_t al) { uint32_t lo = arc_rd32(X, al), hi = arc_rd32(X, al + 4); return (uint64_t)hi << 32 | lo; }
static inline void arc_ldl(Arc *X, int rt, uint32_t a) { uint32_t al = a & ~7u; int s = (7 - (a & 7)) * 8; uint64_t m = arc_rd64(X, al); if (!rt) return; uint64_t t = (uint64_t)X->r[rt]; X->r[rt] = (int64_t)(s ? (m << s) | (t & ((1ull << s) - 1)) : m); }
static inline void arc_ldr(Arc *X, int rt, uint32_t a) { uint32_t al = a & ~7u; int s = (a & 7) * 8; uint64_t m = arc_rd64(X, al); if (!rt) return; uint64_t t = (uint64_t)X->r[rt]; X->r[rt] = (int64_t)(s ? (m >> s) | (t & ~(~0ull >> s)) : m); }
static inline uint8_t *arc_ram8(Arc *X, uint32_t a) { if (!(a >= 0x80000000u && a < 0xC0000000u)) return NULL; uint32_t p = a & 0x1FFFFFFF; if (p >= 0x08000000u && p <= 0x08A00000u - 8) return X->ram2 + (p - 0x08000000u); if (p <= 0x80000u - 8) return X->ram + p; return NULL; }
static inline void arc_uld(Arc *X, int rt, uint32_t a) { uint8_t *q = arc_ram8(X, a); if (!q) { arc_ldl(X, rt, a + 7); arc_ldr(X, rt, a); return; } uint64_t v; memcpy(&v, q, 8); if (rt) X->r[rt] = (int64_t)v; }
static inline void arc_sdlr(Arc *X, int op, int rt, uint32_t a);
static inline void arc_usd(Arc *X, int rt, uint32_t a) { uint8_t *q = arc_ram8(X, a); if (!q) { arc_sdlr(X, 44, rt, a + 7); arc_sdlr(X, 45, rt, a); return; } uint64_t v = (uint64_t)X->r[rt]; memcpy(q, &v, 8); }
static inline void arc_lwlr(Arc *X, int op, int rt, uint32_t a) {
    int sh = a & 3; uint32_t mem = arc_rd32(X, a & ~3u), t = (uint32_t)X->r[rt], v;
    if (op == 34) { int s = (3 - sh) * 8; v = s ? (mem << s) | (t & ((1u << s) - 1)) : mem; } else { int s = sh * 8; v = s ? (mem >> s) | (t & ~(0xFFFFFFFFu >> s)) : mem; }
    if (rt) X->r[rt] = (int32_t)v;
}
static inline void arc_swlr(Arc *X, int op, int rt, uint32_t a) {
    int sh = a & 3; uint32_t mem = arc_rd32(X, a & ~3u), t = (uint32_t)X->r[rt], v;
    if (op == 42) { int s = (3 - sh) * 8; v = s ? (t >> s) | (mem & ~(0xFFFFFFFFu >> s)) : t; } else { int s = sh * 8; v = s ? (t << s) | (mem & ((1u << s) - 1)) : t; }
    arc_wr32(X, a & ~3u, v);
}
static inline void arc_sdlr(Arc *X, int op, int rt, uint32_t a) {
    uint32_t al = a & ~7u; int sh = a & 7; uint64_t t = (uint64_t)X->r[rt], v;
    uint32_t p = al >= 0x80000000u && al < 0xC0000000u ? al & 0x1FFFFFFF : 0xFFFFFFFFu; uint8_t *q = p - 0x08000000u < 0xA00000u ? X->ram2 + (p - 0x08000000u) : p < 0x80000u ? X->ram + p : NULL;
    uint64_t m; if (q) memcpy(&m, q, 8); else m = arc_rd64(X, al);
    if (op == 44) { int s = (7 - sh) * 8; v = s ? (t >> s) | (m & ~(~0ull >> s)) : t; } else { int s = sh * 8; v = s ? (t << s) | (m & ((1ull << s) - 1)) : t; }
    if (q) memcpy(q, &v, 8); else { arc_wr32(X, al, (uint32_t)v); arc_wr32(X, al + 4, (uint32_t)(v >> 32)); }
}
// the FPU: registers as the script keeps them (fi: 32-bit words, ff: a float in each even word, fd: a double in each pair)
static inline float arc_ff(Arc *X, int n) { float f; memcpy(&f, X->fi + n * 2, 4); return f; } static inline void arc_setff(Arc *X, int n, double x) { float f = (float)x; memcpy(X->fi + n * 2, &f, 4); }
static inline double arc_fd(Arc *X, int n) { double d; memcpy(&d, X->fi + n * 2, 8); return d; } static inline void arc_setfd(Arc *X, int n, double x) { memcpy(X->fi + n * 2, &x, 8); }
static inline double arc_jsround(double x) { double f = floor(x); return x - f >= 0.5 ? f + 1 : f; }   // Math.round
static inline int32_t arc_roundw(Arc *X, double x) {
    int rm = X->fcsr & 3; double r;
    if (rm == 0) { r = arc_jsround(x); if (fabs(fmod(x, 1)) == 0.5 && ((int64_t)r & 1)) r -= 1; } else if (rm == 1) r = trunc(x); else if (rm == 2) r = ceil(x); else r = floor(x);
    if (!(r >= -2147483648.0 && r <= 2147483647.0)) r = 2147483647.0;
    return (int32_t)r;
}
static inline void arc_cop1(Arc *X, uint32_t w, uint32_t pc) {
    int fmt = w >> 21 & 31, rt = w >> 16 & 31, fs = w >> 11 & 31, fdn = w >> 6 & 31, fn = w & 63, ft = rt; int32_t *fi = X->fi;
    switch (fmt) {
    case 0: if (rt) X->r[rt] = fi[fs * 2]; return;
    case 1: if (rt) X->r[rt] = (int64_t)((uint64_t)(uint32_t)fi[fs * 2 + 1] << 32 | (uint32_t)fi[fs * 2]); return;
    case 2: if (rt) X->r[rt] = (int32_t)(fs == 31 ? X->fcsr : fs == 0 ? 0x2000 : 0); return;
    case 4: fi[fs * 2] = (int32_t)X->r[rt]; return;
    case 5: fi[fs * 2] = (int32_t)X->r[rt]; fi[fs * 2 + 1] = (int32_t)(X->r[rt] >> 32); return;
    case 6: if (fs == 31) X->fcsr = (uint32_t)X->r[rt]; return;
    case 16: case 17: {
        int S = fmt == 16; double a = S ? arc_ff(X, fs) : arc_fd(X, fs), b = S ? arc_ff(X, ft) : arc_fd(X, ft);
        #define PUT(x_) do { double x__ = (x_); if (S) arc_setff(X, fdn, x__); else arc_setfd(X, fdn, x__); } while (0)
        switch (fn) {
        case 0: PUT(a + b); return; case 1: PUT(a - b); return; case 2: PUT(a * b); return; case 3: PUT(a / b); return;
        case 4: PUT(sqrt(a)); return; case 5: PUT(fabs(a)); return; case 6: PUT(a); return; case 7: PUT(-a); return;
        case 12: fi[fdn * 2] = arc_roundw(X, arc_jsround(a)); return; case 13: fi[fdn * 2] = arc_roundw(X, trunc(a)); return;
        case 14: fi[fdn * 2] = arc_roundw(X, ceil(a)); return; case 15: fi[fdn * 2] = arc_roundw(X, floor(a)); return;
        case 32: arc_setff(X, fdn, a); return; case 33: arc_setfd(X, fdn, a); return; case 36: fi[fdn * 2] = arc_roundw(X, a); return;
        }
        #undef PUT
        if (fn >= 48) { int un = isnan(a) || isnan(b), cc = fn & 15; int r = ((cc & 4) && a < b) || ((cc & 2) && a == b) || ((cc & 1) && un); X->fcsr = r ? X->fcsr | 0x800000 : X->fcsr & ~0x800000u; return; }
        break; }
    case 20: { int32_t x = fi[fs * 2]; if (fn == 32) { arc_setff(X, fdn, x); return; } if (fn == 33) { arc_setfd(X, fdn, x); return; } break; }
    }
    arc_cb(X, 3, w, pc, 0);   // anything else: the script's own cop1 (and its interpreter)
}
