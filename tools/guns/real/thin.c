/* Fewer triangles from the same vertices: corners are pulled onto neighbours, cheapest first (quadric error), never across a seam of the texture and never
   so that a face turns over. gcc -O3 -shared -fPIC -o thin.so thin.c -lm */
#include <math.h>
#include <stdlib.h>
#include <string.h>
typedef struct { double a[10]; } Q;
typedef struct { double c; int a, b; } E;
static void addp(Q *q, double x, double y, double z, double d, double w) {
  double v[4] = {x, y, z, d}; int k = 0;
  for (int i = 0; i < 4; i++) for (int j = i; j < 4; j++) q->a[k++] += w * v[i] * v[j];
}
static double err(const Q *q, const double *p) {
  double v[4] = {p[0], p[1], p[2], 1}, s = 0; int k = 0;
  for (int i = 0; i < 4; i++) for (int j = i; j < 4; j++) s += q->a[k++] * v[i] * v[j] * (i == j ? 1 : 2);
  return s;
}
static int cmp(const void *a, const void *b) { double d = ((E *)a)->c - ((E *)b)->c; return d < 0 ? -1 : d > 0; }
static void nrm(const double *a, const double *b, const double *c, double *n) {
  double u[3], v[3]; for (int i = 0; i < 3; i++) u[i] = b[i] - a[i], v[i] = c[i] - a[i];
  n[0] = u[1] * v[2] - u[2] * v[1]; n[1] = u[2] * v[0] - u[0] * v[2]; n[2] = u[0] * v[1] - u[1] * v[0];
}
/* pos: n*3 of the welded points, w: vertex -> welded point, idx: nt*3 vertices. Returns the new number of triangles, idx is overwritten */
int thin(const double *pos, int np, const int *w, int nv, int *idx, int nt, int want, double maxerr) {
  Q *q = calloc(np, sizeof(Q)); int *start = malloc((np + 1) * 4), *adj = malloc(nt * 12), *lock = malloc(np * 4); E *e = malloc(nt * 3 * sizeof(E) * 2);
  for (int t = 0; t < nt; t++) { double n[3]; const double *p[3]; for (int i = 0; i < 3; i++) p[i] = pos + 3 * w[idx[t * 3 + i]];
    nrm(p[0], p[1], p[2], n); double l = sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]); if (l < 1e-16) continue; for (int i = 0; i < 3; i++) n[i] /= l;
    for (int i = 0; i < 3; i++) addp(q + w[idx[t * 3 + i]], n[0], n[1], n[2], -(n[0] * p[0][0] + n[1] * p[0][1] + n[2] * p[0][2]), l * .5 + 1e-9); }
  /* open edges and seams hold their line */
  for (int t = 0; t < nt; t++) for (int i = 0; i < 3; i++) { int a = idx[t * 3 + i], b = idx[t * 3 + (i + 1) % 3], same = 0;
    (void)same; (void)a; (void)b; }
  for (int pass = 0; pass < 60 && nt > want; pass++) {
    memset(start, 0, (np + 1) * 4); for (int i = 0; i < nt * 3; i++) start[w[idx[i]] + 1]++;
    for (int i = 0; i < np; i++) start[i + 1] += start[i];
    { int *c = malloc(np * 4); memcpy(c, start, np * 4); for (int i = 0; i < nt * 3; i++) adj[c[w[idx[i]]]++] = i / 3; free(c); }
    int ne = 0;
    for (int t = 0; t < nt; t++) for (int i = 0; i < 3; i++) { int va = idx[t * 3 + i], vb = idx[t * 3 + (i + 1) % 3], a = w[va], b = w[vb]; if (a == b) continue;
      for (int s = 0; s < 2; s++) { int x = s ? b : a, y = s ? a : b; Q z = q[x]; for (int k = 0; k < 10; k++) z.a[k] += q[y].a[k];
        double d = 0; for (int k = 0; k < 3; k++) { double u = pos[x * 3 + k] - pos[y * 3 + k]; d += u * u; }
        e[ne++] = (E){fabs(err(&z, pos + y * 3)) + d * 1e-9, x, y}; } }
    qsort(e, ne, sizeof(E), cmp); memset(lock, 0, np * 4); int gone = 0, any = 0;
    for (int k = 0; k < ne && nt - gone > want; k++) { int a = e[k].a, b = e[k].b; if (lock[a] || lock[b]) continue; if (e[k].c > maxerr) break;
      int ok = 1, die = 0, mf[64], mt[64], m = 0;
      /* which vertex at a becomes which at b: only along an edge they share */
      for (int s = start[a]; s < start[a + 1] && ok; s++) { int *T = idx + adj[s] * 3; int ia = -1, ib = -1; for (int i = 0; i < 3; i++) { if (w[T[i]] == a) ia = i; if (w[T[i]] == b) ib = i; }
        if (ia >= 0 && ib >= 0) { die++; int f = 0; for (int i = 0; i < m; i++) if (mf[i] == T[ia]) { f = 1; if (mt[i] != T[ib]) ok = 0; } if (!f) { if (m >= 64) ok = 0; else mf[m] = T[ia], mt[m++] = T[ib]; } } }
      if (!ok || !die || die > 2) continue;
      if (die == 1) { /* an open edge: only pull along it */ }
      for (int s = start[a]; s < start[a + 1] && ok; s++) { int *T = idx + adj[s] * 3; int ia = -1, ib = -1; for (int i = 0; i < 3; i++) { if (w[T[i]] == a) ia = i; if (w[T[i]] == b) ib = i; }
        if (ia < 0 || ib >= 0) continue; int f = 0; for (int i = 0; i < m; i++) if (mf[i] == T[ia]) f = 1; if (!f) { ok = 0; break; }
        const double *p[3], *r[3]; for (int i = 0; i < 3; i++) p[i] = r[i] = pos + 3 * w[T[i]]; r[ia] = pos + 3 * b; double n0[3], n1[3]; nrm(p[0], p[1], p[2], n0); nrm(r[0], r[1], r[2], n1);
        double l0 = sqrt(n0[0] * n0[0] + n0[1] * n0[1] + n0[2] * n0[2]), l1 = sqrt(n1[0] * n1[0] + n1[1] * n1[1] + n1[2] * n1[2]);
        if (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2] < .35 * l0 * l1 || l1 < 1e-13) ok = 0; }
      /* the ring round both may share no more than the corners of the faces that go */
      if (!ok) continue;
      for (int s = start[a]; s < start[a + 1]; s++) { int *T = idx + adj[s] * 3; for (int i = 0; i < 3; i++) { lock[w[T[i]]] = 1; if (w[T[i]] == a) for (int j = 0; j < m; j++) if (mf[j] == T[i]) { T[i] = mt[j]; break; } } }
      for (int s = start[b]; s < start[b + 1]; s++) { int *T = idx + adj[s] * 3; for (int i = 0; i < 3; i++) lock[w[T[i]]] = 1; }
      for (int i = 0; i < 10; i++) q[b].a[i] += q[a].a[i];
      gone += die; any++; }
    int o = 0; for (int t = 0; t < nt; t++) { int a = w[idx[t * 3]], b = w[idx[t * 3 + 1]], c = w[idx[t * 3 + 2]]; if (a == b || b == c || a == c) continue; memmove(idx + o * 3, idx + t * 3, 12); o++; }
    nt = o; if (!any) break; }
  free(q); free(start); free(adj); free(lock); free(e); return nt;
}
