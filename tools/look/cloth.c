// A piece of cloth settling on a body, for tools/look/shirt.py. Points held together by threads (edges) and stiffened by struts across every
// edge; the body is a grid that says how far outside it a place is.
#include <math.h>
static const float *F; static int nx, ny, nz; static float ox, oy, oz, h;
static float at(float x, float y, float z) {
  x = (x - ox) / h; y = (y - oy) / h; z = (z - oz) / h;
  if (x < 0 || y < 0 || z < 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) return 1;
  int i = x, j = y, k = z; x -= i; y -= j; z -= k;
  const float *p = F + ((long)i * ny + j) * nz + k; long a = (long)ny * nz, b = nz;
#define L(q) ((q)[0] * (1 - z) + (q)[1] * z)
  return (L(p) * (1 - y) + L(p + b) * y) * (1 - x) + (L(p + a) * (1 - y) + L(p + a + b) * y) * x;
}
void settle(int n, float *x, const float *hold, const float *want, int m, const int *e, const float *len, const float *kin, const float *kout,
            const float *grid, const int *dim, const float *org, float cell, const float *down, float gap, int steps, int inner, float *v) {
  F = grid; nx = dim[0]; ny = dim[1]; nz = dim[2]; ox = org[0]; oy = org[1]; oz = org[2]; h = cell;
  const float dt = 1 / 300.f;
  for (int s = 0; s < steps; s++) {
    float damp = s < steps * 2 / 3 ? .995f : .97f;
    static float o[3 * 60000];
    for (int i = 0; i < 3 * n; i++) { o[i] = x[i]; v[i] = v[i] * damp + down[i % 3] * 9.8f * dt; x[i] += v[i] * dt; }
    for (int q = 0; q < inner; q++) {
      for (int c = 0; c < m; c++) {
        int w = (q & 1) ? m - 1 - c : c; float *a = x + 3 * e[2 * w], *b = x + 3 * e[2 * w + 1];
        float dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = sqrtf(dx * dx + dy * dy + dz * dz) + 1e-9f, d = l - len[w];
        d *= .5f * (d > 0 ? kout[w] : kin[w]) / l;
        a[0] += dx * d; a[1] += dy * d; a[2] += dz * d; b[0] -= dx * d; b[1] -= dy * d; b[2] -= dz * d;
      }
      for (int i = 0; i < n; i++) {
        float *p = x + 3 * i, k = hold[i];
        if (k > 0) for (int j = 0; j < 3; j++) p[j] += (want[3 * i + j] - p[j]) * k;
        float d = at(p[0], p[1], p[2]) - gap;
        if (d < 0) {
          float g[3] = { at(p[0] + .004f, p[1], p[2]) - at(p[0] - .004f, p[1], p[2]), at(p[0], p[1] + .004f, p[2]) - at(p[0], p[1] - .004f, p[2]),
                         at(p[0], p[1], p[2] + .004f) - at(p[0], p[1], p[2] - .004f) };
          float l = sqrtf(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]) + 1e-9f;
          for (int j = 0; j < 3; j++) { p[j] -= g[j] / l * d; p[j] += (o[3 * i + j] - p[j]) * .06f; }  // and it rubs
        }
      }
    }
    for (int i = 0; i < 3 * n; i++) v[i] = (x[i] - o[i]) / dt;
  }
}
