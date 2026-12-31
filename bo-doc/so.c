/* Lõi tính của bộ đọc số (so.js), viết bằng C để biên dịch ra WebAssembly SIMD.
   Dữ liệu xếp theo kênh, hàng, cột như bản JavaScript; bề rộng luôn là bội số của 8 nên không cần xử lý phần lẻ.
   Biên dịch: bash bien-dich.sh */
#include <wasm_simd128.h>
#define E(n) __attribute__((export_name(#n)))
typedef float f; typedef v128_t V; typedef unsigned long U;
extern unsigned char __heap_base; static U top = 0;
#define L(p) wasm_v128_load(p)
#define S(p, v) wasm_v128_store(p, v)
#define SP(x) wasm_v128_load32_splat(x)
#define MA(a, x, w) a = wasm_f32x4_add(a, wasm_f32x4_mul(x, w))
#define RE(v) wasm_f32x4_pmax(wasm_f32x4_const_splat(0), v)

E(cap) void *cap(U n) { // cấp vùng nhớ
  if (!top) top = (U)&__heap_base; top = (top + 63) & ~63ul; U p = top; top += n; U need = (top + 65535) >> 16, have = __builtin_wasm_memory_size(0);
  if (need > have && __builtin_wasm_memory_grow(0, need - have) == (U)-1) return 0; return (void *)p;
}
// Trộn kênh 1x1: O kênh ra, I kênh vào, N vị trí. them: phần cộng tắt; kieu 0: không cắt âm
E(tron) void tron(int O, int I, int N, const f *w, const f *b, const f *x, f *y, const f *them, int kieu) {
  int o = 0;
  for (; o + 4 <= O; o += 4) {
    const f *w0 = w + o * I, *w1 = w0 + I, *w2 = w1 + I, *w3 = w2 + I; f *y0 = y + o * N, *y1 = y0 + N, *y2 = y1 + N, *y3 = y2 + N; const f *k = them ? them + o * N : 0;
    for (int p = 0; p < N; p += 8) {
      V a0 = SP(b + o), a1 = a0, b0 = SP(b + o + 1), b1 = b0, c0 = SP(b + o + 2), c1 = c0, d0 = SP(b + o + 3), d1 = d0; const f *q = x + p;
      for (int i = 0; i < I; i++, q += N) {
        V u = L(q), v = L(q + 4), t;
        t = SP(w0 + i); MA(a0, u, t); MA(a1, v, t); t = SP(w1 + i); MA(b0, u, t); MA(b1, v, t);
        t = SP(w2 + i); MA(c0, u, t); MA(c1, v, t); t = SP(w3 + i); MA(d0, u, t); MA(d1, v, t);
      }
      if (k) { a0 = wasm_f32x4_add(a0, L(k + p)); a1 = wasm_f32x4_add(a1, L(k + p + 4)); b0 = wasm_f32x4_add(b0, L(k + N + p)); b1 = wasm_f32x4_add(b1, L(k + N + p + 4)); c0 = wasm_f32x4_add(c0, L(k + 2 * N + p)); c1 = wasm_f32x4_add(c1, L(k + 2 * N + p + 4)); d0 = wasm_f32x4_add(d0, L(k + 3 * N + p)); d1 = wasm_f32x4_add(d1, L(k + 3 * N + p + 4)); }
      if (kieu) { a0 = RE(a0); a1 = RE(a1); b0 = RE(b0); b1 = RE(b1); c0 = RE(c0); c1 = RE(c1); d0 = RE(d0); d1 = RE(d1); }
      S(y0 + p, a0); S(y0 + p + 4, a1); S(y1 + p, b0); S(y1 + p + 4, b1); S(y2 + p, c0); S(y2 + p + 4, c1); S(y3 + p, d0); S(y3 + p + 4, d1);
    }
  }
  for (; o < O; o++) for (int p = 0; p < N; p += 8) {
    const f *w0 = w + o * I, *q = x + p; V a0 = SP(b + o), a1 = a0; for (int i = 0; i < I; i++, q += N) { V t = SP(w0 + i); MA(a0, L(q), t); MA(a1, L(q + 4), t); }
    if (them) { a0 = wasm_f32x4_add(a0, L(them + o * N + p)); a1 = wasm_f32x4_add(a1, L(them + o * N + p + 4)); } if (kieu) { a0 = RE(a0); a1 = RE(a1); } S(y + o * N + p, a0); S(y + o * N + p + 4, a1);
  }
}
// Lọc 3x3 từng kênh, viền 0. mot = 1: mọi kênh ra dùng chung một kênh vào (lớp đầu)
E(loc3) void loc3(int C, int H, int W, int sh, int sw, const f *w, const f *b, const f *x, f *y, f *tam, int mot) {
  const int T = W + 16, h = (H - 1) / sh + 1, m = (W - 1) / sw + 1; for (int i = 0; i < T * (H + 2); i++) tam[i] = 0;
  for (int c = 0; c < C; c++, w += 9) {
    if (!c || !mot) { const f *q = x + (mot ? 0 : c) * H * W; for (int r = 0; r < H; r++) for (int p = 0; p < W; p += 8) { f *t = tam + (r + 1) * T + 1 + p; S(t, L(q + r * W + p)); S(t + 4, L(q + r * W + p + 4)); } }
    V k0 = SP(w), k1 = SP(w + 1), k2 = SP(w + 2), k3 = SP(w + 3), k4 = SP(w + 4), k5 = SP(w + 5), k6 = SP(w + 6), k7 = SP(w + 7), k8 = SP(w + 8), B = SP(b + c);
    for (int r = 0; r < h; r++, y += m) {
      const f *a = tam + r * sh * T, *d = a + T, *e = d + T;
      if (sw == 1) for (int p = 0; p < m; p += 4) {
        V s = B; MA(s, L(a + p), k0); MA(s, L(a + p + 1), k1); MA(s, L(a + p + 2), k2); MA(s, L(d + p), k3); MA(s, L(d + p + 1), k4); MA(s, L(d + p + 2), k5); MA(s, L(e + p), k6); MA(s, L(e + p + 1), k7); MA(s, L(e + p + 2), k8); S(y + p, RE(s));
      } else for (int p = 0; p < m; p += 4) {
#define CH(q, n) wasm_i32x4_shuffle(L((q) + 2 * p + (n)), L((q) + 2 * p + (n) + 4), 0, 2, 4, 6)
        V s = B; MA(s, CH(a, 0), k0); MA(s, CH(a, 1), k1); MA(s, CH(a, 2), k2); MA(s, CH(d, 0), k3); MA(s, CH(d, 1), k4); MA(s, CH(d, 2), k5); MA(s, CH(e, 0), k6); MA(s, CH(e, 1), k7); MA(s, CH(e, 2), k8); S(y + p, RE(s));
      }
    }
  }
}
// Lọc 1x7 từng kênh theo chiều ngang, viền 0
E(loc7) void loc7(int C, int W, const f *w, const f *b, const f *x, f *y, f *tam) {
  for (int i = 0; i < W + 16; i++) tam[i] = 0;
  for (int c = 0; c < C; c++, w += 7, x += W, y += W) {
    for (int p = 0; p < W; p += 4) S(tam + 3 + p, L(x + p)); V k[7], B = SP(b + c); for (int i = 0; i < 7; i++) k[i] = SP(w + i);
    for (int p = 0; p < W; p += 4) { V s = B; for (int i = 0; i < 7; i++) MA(s, L(tam + p + i), k[i]); S(y + p, RE(s)); }
  }
}
