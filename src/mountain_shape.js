// update 104: the SHAPE of the green mountains in the north-west corner - pure maths, no three.js, so the game and the
// offline tests read the very same numbers. The biome lies behind the line the user drew on the map (M.line), between it and
// the world's north and west edges. Everything here is a RISE over the ground that was there before: 0 on the line, so the
// forest floor runs into the foothills without a seam.
//   1. peaks (cones with a rough skin), the lake's bowl, a valley from the lake down to the gap in the line
//   2. cliff bands: the slopes are cut into benches and risers - a riser is a rock face nothing walks up
//   3. trails: a levelled way, the bands open round it (the only way up without climbing)
//   4. set places: level patches (the camp, the mine's ledge, the portal's top...)
// The result is sampled once on the forest's own 5 m grid; the drawn mesh and the ground you walk on are both that grid.

const hash2 = (ix, iz, s) => { let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(s, 362437)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const sm = (t) => t * t * (3 - 2 * t);
const st = (a, b, v) => sm(Math.max(0, Math.min(1, (v - a) / (b - a))));
function vnoise(x, z, s) { const ix = Math.floor(x), iz = Math.floor(z), fx = sm(x - ix), fz = sm(z - iz);
  const a = hash2(ix, iz, s), b = hash2(ix + 1, iz, s), c = hash2(ix, iz + 1, s), d = hash2(ix + 1, iz + 1, s); return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; }
export function fbm(x, z, s, oct = 4) { let v = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < oct; i++) { v += a * vnoise(x * f, z * f, s + i * 17); n += a; a *= 0.5; f *= 2.03; } return v / n; }   // 0..1
const segDist = (x, z, x1, z1, x2, z2) => { const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / l2)) : 0; return [Math.hypot(x - x1 - dx * t, z - z1 - dz * t), t]; };
// a polyline with a height at every point: [distance to it, the height at the nearest spot on it, how far along it that is (m)]
export function along(P, x, z) { let best = Infinity, h = 0, run = 0, at = 0; for (let i = 0; i < P.length - 1; i++) { const [d, t] = segDist(x, z, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]), L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); if (d < best) { best = d; h = P[i][2] + (P[i + 1][2] - P[i][2]) * t; at = run + L * t; } run += L; } return [best, h, at]; }

export function mountainShape(M) {
  const E = M.edge, L = M.line, poly = [[-E, -E], ...L];
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const inside = (x, z) => { if (x < x0 || x > x1 || z < z0 || z > z1) return false; let c = false; for (let i = 0, n = poly.length; i < n; i++) { const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % n]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; } return c; };
  const lineDist = (x, z) => { let d = Infinity; for (let i = 0; i < L.length - 1; i++) { const q = segDist(x, z, L[i][0], L[i][1], L[i + 1][0], L[i + 1][1])[0]; if (q < d) d = q; } return d; };

  // ---- the raw land: peaks with a rough skin, the lake's bowl, the valley ----
  const K = M.lake, V = M.valley, PD = M.pond;
  // the lake is no circle: its shore swings in and out (the same measure for the bowl, the water's edge and the deep middle)
  const lakeF = (a) => 1 + 0.2 * Math.sin(3 * a + 1.3) + 0.11 * Math.sin(5 * a + 0.4) + 0.05 * Math.sin(9 * a + 2.2);   /* the shore's swing at an angle (the ground shader in highlands.js draws the same line) */
  const lakeD = (x, z) => { const dx = x - K.x, dz = z - K.z; return Math.hypot(dx, dz) / lakeF(Math.atan2(dz, dx)); };
  const ridge = (x, z, s) => 1 - Math.abs(2 * fbm(x, z, s, 4) - 1);   // 1 on a crest, 0 in a gully
  const raw = (x, z) => {
    // the upland: the land climbs away from the line to a high plain; the peaks stand on it. The peaks' outlines are bent by a
    // slow noise (no round cones), and all of them are joined softly (a saddle between two peaks, not a crease)
    const U = Math.min(M.upland.max, M.upland.k * lineDist(x, z)), P = 5;
    const wx = x + (fbm(x / 130, z / 130, 5) - 0.5) * M.warp, wz = z + (fbm(x / 130, z / 130, 9) - 0.5) * M.warp;
    let acc = 0, solid = 0;   /* a 'solid' peak keeps its own top (no gully is cut into it): the one the portal stands on */
    for (const p of M.peaks) { const d = Math.hypot(wx - p.x, wz - p.z); if (d < p.r) { const v = Math.pow(p.h * Math.pow(1 - d / p.r, p.pow || 1.25), P); if (p.solid) solid += v; else acc += v; } }
    // ridges and gullies: a crest keeps the mountain's height, between two crests the rock falls away - deeper the higher you are
    let e = Math.pow(acc, 1 / P); const R = M.ridge;
    if (R && e > 8) { const rg = ridge(wx / R.size, wz / R.size, 51), rg2 = ridge(x / (R.size * 0.37), z / (R.size * 0.37), 67); e *= 1 + (R.cut * (rg - 0.62) + R.cut2 * (rg2 - 0.5)) * st(8, 70, e); }   /* a crest stands a little higher, a gully lies lower: no top loses its snow to the dice */
    let h = Math.pow(Math.pow(U, P) + Math.pow(e, P) + solid, 1 / P);
    const n1 = fbm(x / 170, z / 170, 11) - 0.5, n2 = fbm(x / 46, z / 46, 23) - 0.5;   // broad swells, finer rock - stronger the higher you are
    h = Math.max(0, h + n1 * (M.swell || 10) * (1 + h * 0.02) + n2 * (3 + h * 0.06));
    // the lake: the land round it stands at least a little over the water (no dam), then the bowl with a low rim
    const ld = lakeD(x, z), pdist = Math.hypot(x - K.x, z - K.z);
    if (pdist < K.ped) h = Math.max(h, (K.y + 2.2) * st(K.ped, K.ped * 0.6, pdist));
    if (ld < K.r + K.shore) { const bowl = ld < K.r ? K.y - 0.25 - K.depth * (1 - Math.pow(ld / K.r, 2)) : K.y - 0.25 + (ld - K.r) * 0.12; h += (bowl - h) * st(K.r + K.shore, K.r + K.shore * 0.4, ld); }
    // the valley: its floor climbs from the gap to the lake's outlet, level across; the land may not stand higher than its sides
    const [vd, vh] = along(V.pts, x, z), cap = vh + Math.pow(Math.max(0, vd - V.half * 0.4), 1.25) * V.side; if (cap < h && !(ld < K.r)) h = cap;
    if (PD) { const pd = Math.hypot(x - PD.x, z - PD.z); if (pd < PD.r + 6) h += (PD.y - 0.9 * (1 - Math.min(1, pd / PD.r)) - h) * st(PD.r + 6, PD.r, pd); }
    return h;
  };
  // ---- cliff bands: a bench, then a riser riserW metres wide whatever the slope ----
  const B = M.bands;
  // where the snow begins at a spot: every mountain is white over its top part only (M.snowFrac of its height, never under
  // M.snowMin), so a low mountain and a giant both stand green with a white top. Between two mountains the line is blended.
  const snowAt = (x, z) => {
    const wx = x + (fbm(x / 130, z / 130, 5) - 0.5) * M.warp, wz = z + (fbm(x / 130, z / 130, 9) - 0.5) * M.warp; let sw = 0, sl = 0;
    for (const p of M.peaks) { const d = Math.hypot(wx - p.x, wz - p.z); if (d < p.r) { const v = Math.pow(p.h * Math.pow(1 - d / p.r, p.pow || 1.25), 5) + 1e-9; sw += v; sl += v * Math.max(M.snowMin, p.h * M.snowFrac); } }
    return sw ? sl / sw : 1e4;
  };
  // update 107: the Ice Shelf. iceK: 1 well inside the field, 0 outside, a ragged edge between. snowLook: the snow line the GROUND
  // IS PAINTED BY - inside the field it lies below the ground, so the saddle is white; everything that was planted reads snowAt
  const IF = M.icefield || null;
  const fieldK = (F, x, z) => { const ex = (x - F.x) / F.rx, ez = (z - F.z) / F.rz; if (ex * ex + ez * ez > 1.7) return 0;
    const e = Math.hypot(ex, ez) + (fbm(x / 38, z / 38, 71) - 0.5) * F.wobble; return 1 - st(1 - F.soft, 1, e); };
  const iceK0 = (x, z) => (IF ? fieldK(IF, x, z) : 0);   /* the Ice Shelf alone (what was placed by it stays placed by it) */
  /* update 110: six more snowfields, one around each new camp and frozen lake (M.icefields110) - the mountains stay green with white tops, the snow you can walk is spread over them */
  const IFS = (IF ? [IF] : []).concat(M.icefields110 || []);
  const iceK = (x, z) => { let k = 0; for (const F of IFS) { if (Math.abs(x - F.x) > F.rx * 1.31 || Math.abs(z - F.z) > F.rz * 1.31) continue; const v = fieldK(F, x, z); if (v > k) k = v; } return k; };
  const snowLook = (x, z, h) => { const sa = snowAt(x, z), k = iceK(x, z); return k <= 0 ? sa : sa + (Math.min(sa, h - IF.under) - sa) * k; };
  const terrace = (h, x, z) => { if (!B || !B.at || B.at.length < 2) return h; const hw = h + (fbm(x / 60, z / 60, 31) - 0.5) * B.wobble; if (hw <= B.at[0] || hw >= B.at[B.at.length - 1]) return h; let k = 0; while (hw > B.at[k + 1]) k++;
    const a = B.at[k], b = B.at[k + 1], t = (hw - a) / (b - a), e = 2.5, sl = Math.hypot(raw(x + e, z) - raw(x - e, z), raw(x, z + e) - raw(x, z - e)) / (2 * e);
    const r = Math.max(0.02, Math.min(0.45, B.riserW * sl / (b - a))), q = t < 1 - r ? t * (1 - B.rise) / (1 - r) : (1 - B.rise) + (t - (1 - r)) * B.rise / r; return h + (a + q * (b - a) - hw); };
  // ---- set places: y null = the height the land has there ----
  const flats = M.flats.map((p) => ({ ...p }));
  const landRaw = (x, z) => raw(x, z) * st(0, M.foot, lineDist(x, z));
  let land0 = landRaw;   /* the ways are laid on the land without its rock band; after that the band is cut in, open round a way */
  // the ways: a point every 4 m; its height is the land's own, smoothed, and never steeper than M.trailGrade (a way is CUT into
  // a slope that is too steep for it, never banked up over a dip)
  const trails = M.trails.map((T) => {
    const pts = []; for (let i = 0; i < T.pts.length - 1; i++) { const [ax, az] = T.pts[i], [bx, bz] = T.pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 4)); for (let k = (i ? 1 : 0); k <= n; k++) { const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; pts.push([x, z, land0(x, z)]); } }
    for (let pass = 0; pass < 3; pass++) { const hs = pts.map((p) => p[2]); for (let i = 1; i < pts.length - 1; i++) pts[i][2] = (hs[i - 1] + 2 * hs[i] + hs[i + 1]) / 4; }
    const g = M.trailGrade || 0.28;
    for (let i = 1; i < pts.length; i++) pts[i][2] = Math.min(pts[i][2], pts[i - 1][2] + g * Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    for (let i = pts.length - 2; i >= 0; i--) pts[i][2] = Math.min(pts[i][2], pts[i + 1][2] + g * Math.hypot(pts[i][0] - pts[i + 1][0], pts[i][1] - pts[i + 1][1]));
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const pad = M.trailW + M.trailBlend + 30; return { id: T.id, pts, box: [x0 - pad, z0 - pad, x1 + pad, z1 + pad] };
  });
  const trailAt = (x, z) => { let td = Infinity, th = 0; for (const T of trails) { if (x < T.box[0] || z < T.box[1] || x > T.box[2] || z > T.box[3]) continue; const [d, hh] = along(T.pts, x, z); if (d < td) { td = d; th = hh; } } return [td, th]; };
  const land = (x, z) => {   // the rise before the set places
    let h = landRaw(x, z);
    const [td, th] = trailAt(x, z);
    if (B && B.at && B.at.length > 1 && h > B.at[0] - 14) { const mask = st(M.trailW + 6, M.trailW + 26, td); if (mask > 0) h += (terrace(h, x, z) - h) * mask; }
    if (td < M.trailW + M.trailBlend) h += (th - h) * st(M.trailW + M.trailBlend, M.trailW, td);
    return h;
  };
  for (const p of flats) if (p.y === null || p.y === undefined) p.y = Math.round(land(p.x, p.z) * 100) / 100;
  const rise = (x, z) => {
    if (!inside(x, z)) return 0;
    let h = land(x, z);
    for (const p of flats) { const d = Math.hypot(x - p.x, z - p.z); if (d < p.r + p.blend) h += (p.y - h) * st(p.r + p.blend, p.r, d); }
    return Math.max(0, h);
  };
  const out = { inside, lineDist, rise, raw, land, poly, lakeD, lakeF, snowAt, iceK, iceField: iceK0, snowLook, trails, trailDist: (x, z) => trailAt(x, z)[0], flats, flat: (id) => flats.find((p) => p.id === id), bbox: { x0, x1, z0, z1 } };
  // ---- the grid: nodes at multiples of `step`, the cells the biome owns (any corner inside the line) ----
  const s = M.step, i0 = Math.floor(x0 / s) - 1, j0 = Math.floor(z0 / s) - 1, nx = Math.ceil(x1 / s) + 2 - i0, nz = Math.ceil(z1 / s) + 2 - j0;
  let IN = null, CELL = null;
  const marks = () => { if (IN) return; IN = new Uint8Array(nx * nz); CELL = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (inside((i0 + i) * s, (j0 + j) * s)) IN[j * nx + i] = 1;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i; if (IN[k] || IN[k + 1] || IN[k + nx] || IN[k + nx + 1]) CELL[k] = 1; } };
  out.cell = (ix, iz) => { marks(); const i = ix - i0, j = iz - j0; return i >= 0 && j >= 0 && i < nx - 1 && j < nz - 1 && CELL[j * nx + i] === 1; };
  out.cellAt = (x, z) => x < x1 + s && z < z1 + s && out.cell(Math.floor(x / s), Math.floor(z / s));
  // base(ix, iz) = the forest's own height at a node (the game passes the hill grid; the tests pass nothing = 0)
  out.bake = (base) => {
    marks(); const H = new Float32Array(nx * nz), R = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i, r = IN[k] ? rise((i0 + i) * s, (j0 + j) * s) : 0; R[k] = r; H[k] = r + (base ? base(i0 + i, j0 + j) : 0); }
    // the slope of every cell (the steeper of its two triangles): what nothing walks up
    const SL = new Float32Array(nx * nz), steep = new Uint8Array(nx * nz);
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i; if (!CELL[k]) continue; const a = H[k], b = H[k + 1], c = H[k + nx], d = H[k + nx + 1];
      const s1 = Math.hypot(b - a, c - a) / s, s2 = Math.hypot(d - c, d - b) / s; SL[k] = Math.max(s1, s2); const wy = snowAt((i0 + i + 0.5) * s, (j0 + j + 0.5) * s) - 4, lim = M.steep - (M.steep - (M.steepHigh || M.steep)) * st(wy - 10, wy + 8, (a + b + c + d) / 4);   /* snow is harder going than grass: a gentler slope already stops you there */
      steep[k] = (s1 > lim ? 1 : 0) | (s2 > lim ? 2 : 0);
      if (steep[k] && trailAt((i0 + i + 0.5) * s, (j0 + j + 0.5) * s)[0] < (M.trailW || 5) * 0.5 + s * 0.8) steep[k] = 0; }   /* a way is a way: the ground it is cut into never stops you, however the slope beside it falls */   /* bit 0: the triangle at the cell's low corner, bit 1: the other */
    // update 106: later set places (M.flats106) are cut into the BAKED ground, and the ground as it was is kept beside it - the dice
    // that planted the pines, the flowers and the rocks go on reading the old ground (G.useOld), so not one of them moves
    let H0 = H, SL0 = SL, steep0 = steep, Hc = H, SLc = SL, stc = steep;
    if (M.flats106 && M.flats106.length) {
      H0 = H.slice(); SL0 = SL.slice(); steep0 = steep.slice(); const touched = new Set();
      for (const p of M.flats106) { const R2 = p.r + p.blend, a0 = Math.max(0, Math.floor((p.x - R2) / s) - i0), a1 = Math.min(nx - 1, Math.ceil((p.x + R2) / s) - i0), b0 = Math.max(0, Math.floor((p.z - R2) / s) - j0), b1 = Math.min(nz - 1, Math.ceil((p.z + R2) / s) - j0);
        for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) { const k = j * nx + i; if (!IN[k]) continue; const d = Math.hypot((i0 + i) * s - p.x, (j0 + j) * s - p.z); if (d >= R2) continue;
          const dh = (p.y - H[k]) * st(R2, p.r, d); H[k] += dh; R[k] += dh; for (let a = -1; a <= 0; a++) for (let c = -1; c <= 0; c++) if (i + a >= 0 && j + c >= 0 && i + a < nx - 1 && j + c < nz - 1) touched.add((j + c) * nx + i + a); } }
      /* update 107: a way cut into the baked ground (M.ways106: [x, z, y] points, a width, a blend) - level across, climbing along; the same rule keeps every planted thing where it is */
      const wayAt = (W, x, z) => { let d = 1e9, hh = 0; const P = W.pts; for (let n = 0; n < P.length - 1; n++) { const ax = P[n][0], az = P[n][1], bx = P[n + 1][0] - ax, bz = P[n + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz))), dd = Math.hypot(x - ax - bx * t, z - az - bz * t); if (dd < d) { d = dd; hh = P[n][2] + (P[n + 1][2] - P[n][2]) * t; } } return [d, hh]; };
      for (const W of M.ways106 || []) { const hw = W.w / 2, R2 = hw + W.blend; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of W.pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
        const a0 = Math.max(0, Math.floor((x0 - R2) / s) - i0), a1 = Math.min(nx - 1, Math.ceil((x1 + R2) / s) - i0), b0 = Math.max(0, Math.floor((z0 - R2) / s) - j0), b1 = Math.min(nz - 1, Math.ceil((z1 + R2) / s) - j0);
        for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) { const k = j * nx + i; if (!IN[k]) continue; const [d, hh] = wayAt(W, (i0 + i) * s, (j0 + j) * s); if (d >= R2) continue;
          const dh = (hh - H[k]) * st(R2, hw, d); H[k] += dh; R[k] += dh; for (let a = -1; a <= 0; a++) for (let c = -1; c <= 0; c++) if (i + a >= 0 && j + c >= 0 && i + a < nx - 1 && j + c < nz - 1) touched.add((j + c) * nx + i + a); } }
      const onWay = (x, z) => { for (const W of M.ways106 || []) if (wayAt(W, x, z)[0] < W.w / 2 + s * 0.3) return true; return false; };
      for (const k of touched) { if (!CELL[k]) continue; const i = k % nx, j = (k - i) / nx, a = H[k], b = H[k + 1], c = H[k + nx], d = H[k + nx + 1];
        const s1 = Math.hypot(b - a, c - a) / s, s2 = Math.hypot(d - c, d - b) / s; SL[k] = Math.max(s1, s2); const wy = snowAt((i0 + i + 0.5) * s, (j0 + j + 0.5) * s) - 4, lim = M.steep - (M.steep - (M.steepHigh || M.steep)) * st(wy - 10, wy + 8, (a + b + c + d) / 4);
        steep[k] = (s1 > lim ? 1 : 0) | (s2 > lim ? 2 : 0);
        if (steep[k] && trailAt((i0 + i + 0.5) * s, (j0 + j + 0.5) * s)[0] < (M.trailW || 5) * 0.5 + s * 0.8) steep[k] = 0;
        if (steep[k] && onWay((i0 + i + 0.5) * s, (j0 + j + 0.5) * s)) steep[k] = 0; }
    }
    /* update 109: the PLAYER's own walls. steepP = the steep ground with the way out of every pit opened (M.open109); steepA = what still
       stops a climber with two anchors (a higher limit on the green sides). Only G.wall reads them (the player and the animals walk by it); steep itself is as it was. */
    const steepP = steep.slice(), steepA = new Uint8Array(nx * nz), LA = M.steepAnchor || M.steep, LH = M.steepHigh || M.steep;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i; if (!steep[k]) continue; const a = H[k], b = H[k + 1], c = H[k + nx], d = H[k + nx + 1];
      const s1 = Math.hypot(b - a, c - a) / s, s2 = Math.hypot(d - c, d - b) / s, wy = snowAt((i0 + i + 0.5) * s, (j0 + j + 0.5) * s) - 4, lim = LA - (LA - LH) * st(wy - 10, wy + 8, (a + b + c + d) / 4);
      steepA[k] = steep[k] & ((s1 > lim ? 1 : 0) | (s2 > lim ? 2 : 0)); }
    { const O = M.open109 || {}, cut = (L, both) => { for (let n = 0; n + 2 < (L || []).length; n += 3) { const i = L[n] - i0, j = L[n + 1] - j0; if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) continue; const k = j * nx + i; steepA[k] &= ~L[n + 2]; if (both) steepP[k] &= ~L[n + 2]; } };
      cut(O.walk, true); cut(O.anchor, false); }
    const G = { s, i0, j0, nx, nz, H, R, IN, CELL, SL, steep, steepP, steepA };
    G.useOld = (v) => { Hc = v ? H0 : H; SLc = v ? SL0 : SL; stc = v ? steep0 : steep; };
    G.k = (x, z) => { const i = Math.floor(x / s) - i0, j = Math.floor(z / s) - j0; return i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1 ? -1 : j * nx + i; };
    // the ground under (x, z): the same two triangles per cell as the forest's hill mesh (diagonal from (i+1, j) to (i, j+1))
    const atOf = (A, x, z) => { const fx = x / s - i0, fz = z / s - j0, i = Math.floor(fx), j = Math.floor(fz); if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return 0; const u = fx - i, v = fz - j, k = j * nx + i, a = A[k], b = A[k + 1], c = A[k + nx], d = A[k + nx + 1];
      return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); };
    G.at = (x, z) => atOf(Hc, x, z);
    G.now = (x, z) => atOf(H, x, z);   /* update 106: the ground as it lies now, whatever G.useOld says - what was planted by the old ground stands ON the new */
    G.steepAt = (x, z) => { const fx = x / s - i0, fz = z / s - j0, i = Math.floor(fx), j = Math.floor(fz); if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return false; return (stc[j * nx + i] & (fx - i + fz - j <= 1 ? 1 : 2)) !== 0; };
    G.slopeAt = (x, z) => { const k = G.k(x, z); return k < 0 ? 0 : SLc[k]; };
    // rock is solid: a step that ends higher on a steep cell than it began is not taken (down is always allowed)
    const bitAt = (A, x, z) => { const fx = x / s - i0, fz = z / s - j0, i = Math.floor(fx), j = Math.floor(fz); if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return false; return (A[j * nx + i] & (fx - i + fz - j <= 1 ? 1 : 2)) !== 0; };
    G.wall = (nxp, nzp, ox, oz, anchors) => bitAt(anchors ? steepA : steepP, nxp, nzp) && G.now(nxp, nzp) > G.now(ox, oz) + 1e-4;   /* update 109: anchors = two climbing anchors in hand */
    out.grid = G; return G;
  };
  return out;
}
