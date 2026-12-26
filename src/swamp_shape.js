// update 99 (prompt 41): THE TETHYS SWAMP's shape - pure functions of CFG.swamp and the forest's own hill heights. Shared by
// world.js (the ground under every foot), entities.js (who may cross the line), map.js and the swamp_*.js modules.
// Nothing here imports the world, so nothing cycles.
import { CFG } from "./config.js?v=106";
import { pointInPoly, segDist } from "./skull_shape.js?v=106";

/* The swamp is OFF while the world is laid out: every seeded placement (trees, flowers, mushrooms, the hunters' spots) asks the
   forest it was rolled against, so nothing is placed anywhere else. main.js turns it on after the last placement and before the
   fresh world is read for the save; what lay on the old ground is then set onto the swamp's ground below or above it (same x, z). */
let ON = false;
export function setSwampOn(v) { ON = !!v; }
export function swampOn() { return ON; }

const SW = () => CFG.swamp;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
let BB = null;
export function swampBounds() {
  if (BB) return BB;
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const [x, z] of SW().poly) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  return (BB = { x0, z0, x1, z1 });
}
// the drawn outline, whatever the flag: for the swamp's own builders, its own creatures and the rules that keep others out
export function inSwamp(x, z) {
  const b = swampBounds(); if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return false;
  return pointInPoly(SW().poly, x, z);
}
// signed distance to the outline (+ inside)
export function swampEdgeDist(x, z) {
  const P = SW().poly; let d = 1e9;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) d = Math.min(d, segDist(x, z, P[j][0], P[j][1], P[i][0], P[i][1]));
  return inSwamp(x, z) ? d : -d;
}

// value noise (stateless: no dice are drawn)
const hash = (ix, iz, s) => { let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(s, 1442695041) + 1013904223) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export function swampNoise(x, z, w, s = 0) {
  const gx = x / w, gz = z / w, ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, s), b = hash(ix + 1, iz, s), c = hash(ix, iz + 1, s), d = hash(ix + 1, iz + 1, s);
  return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz;
}
// a number from a place (for choices that must never shift: which tree a spot gets, a plant's lean)
export function swampHash(x, z, s = 0) { return hash(Math.round(x * 10), Math.round(z * 10), s); }

// the water: how far (x, z) lies inside the nearest water body (+ inside, - outside), that body's depth and the run over which
// its bed falls to that depth
export function waterField(x, z) {
  const S = SW(); let best = -1e9, dep = 0, ramp = 1;
  for (const c of S.channels) { const P = c.pts; for (let k = 0; k + 1 < P.length; k++) { const v = c.w / 2 - segDist(x, z, P[k][0], P[k][1], P[k + 1][0], P[k + 1][1]); if (v > best) { best = v; dep = c.depth; ramp = c.w / 2; } } }
  for (const p of S.pools) { const dx = (x - p.x) / p.rx, dz = (z - p.z) / p.rz, q = Math.sqrt(dx * dx + dz * dz), m = Math.min(p.rx, p.rz), v = (1 - q) * m; if (v > best) { best = v; dep = p.depth; ramp = m * 0.45; } }
  return [best, dep, ramp];
}

// the hill-grid (the forest's 5 m lattice): which cells the swamp draws, and its own height at every node
let GRID = null, HILL = null;
function grid() {
  if (GRID) return GRID;
  const b = swampBounds(), G = CFG.forestHills.grid || 5, i0 = Math.floor(b.x0 / G) - 2, j0 = Math.floor(b.z0 / G) - 2, ni = Math.ceil(b.x1 / G) + 3 - i0, nj = Math.ceil(b.z1 / G) + 3 - j0;
  const cell = new Uint8Array(ni * nj);
  for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) cell[j * ni + i] = inSwamp((i0 + i + 0.5) * G, (j0 + j + 0.5) * G) ? 1 : 0;
  return (GRID = { G, i0, j0, ni, nj, cell, h: null });
}
// a cell the swamp draws: its centre lies inside the outline (the forest's hill ground skips exactly these)
export function swampCell(ix, iz) { const g = grid(), i = ix - g.i0, j = iz - g.j0; return i >= 0 && j >= 0 && i < g.ni && j < g.nj && g.cell[j * g.ni + i] === 1; }
export function swampCellAt(x, z) { const G = grid().G; return swampCell(Math.floor(x / G), Math.floor(z / G)); }
export function swampGridInfo() { return grid(); }

// the lab under its hill: the rooms' rectangle, the cut in front of its door (a hole in the ground with walls on its lines)
export function inLabRect(x, z, pad = 0) { const L = SW().lab; return x >= L.x0 - pad && x <= L.x1 + pad && z >= L.z0 - pad && z <= L.z1 + pad; }
export function inLabTrench(x, z, pad = 0) { const T = SW().lab.trench; return x >= T.x0 - pad && x <= T.x1 + pad && z >= T.z0 - pad && z <= T.z1 + pad; }

/* The swamp's ground at one node. The outer edgeKeep metres keep the forest's own height to the millimetre (the cells either
   side of the line share those nodes, so there is no seam); over the next edgeFade metres it turns into the swamp: a low wet
   flat with hummocks, banks that run down to the water, beds carved below the water level, the lab's hill. */
function nodeH(ix, iz, G) {
  const S = SW(), x = ix * G, z = iz * G, nat = HILL(ix, iz), e = swampEdgeDist(x, z);
  if (e <= S.edgeKeep) return nat;
  const fade = smooth((e - S.edgeKeep) / S.edgeFade);
  const low = S.lowY + (swampNoise(x, z, 38, 1) - 0.5) * 2 * S.lowNoise + (swampNoise(x, z, 11, 2) - 0.5) * 0.12;
  const [v, dep, ramp] = waterField(x, z), W = S.waterY;
  let t;
  if (v >= 0) t = W - dep * smooth(v / ramp);
  else { const u = Math.min(1, -v / S.bank); t = W + (low - W) * (1 - (1 - u) * (1 - u)); }
  const H = S.labHill; if (H) { const d = Math.hypot(x - H.x, z - H.z); if (d < H.r) t += H.h * smooth((H.r - d) / H.r) * smooth(-v / 12); }
  let h = nat + (t - nat) * fade;
  const L = S.lab;
  if (L) {
    const T = L.trench;
    if (x >= T.x0 - 0.01 && x <= T.x1 + 0.01 && z > T.z0 + 0.01 && z < T.z1 - 0.01) h = L.floor;   // the cut's floor and its mouth
    else { const dm = Math.hypot(Math.max(0, T.x0 - x, x - T.x1), Math.max(0, T.z0 - z, z - T.z1)); if (dm < 14 && x < T.x0 + 0.01) h = L.floor + (h - L.floor) * smooth(dm / 14); }   // the flat runs level into the cut
    if (x >= L.x0 - 0.01 && x <= L.x1 + 0.01 && z >= L.z0 - 0.01 && z <= L.z1 + 0.01) h = Math.max(h, L.floor + L.cover);   // the hill closes over the rooms
    if (x >= T.x0 - 0.01 && x < T.x1 - 0.01 && (Math.abs(z - T.z0) < 0.01 || Math.abs(z - T.z1) < 0.01)) h = Math.max(h, L.floor + 0.6);   // the cut's walls stand on these lines
  }
  return h;
}
// set once by the world (its hill nodes); every swamp node is worked out here, once
export function initSwamp(hillAt) {
  if (HILL === hillAt && GRID && GRID.h) return;
  HILL = hillAt; const g = grid(), W1 = g.ni + 1, h = new Float32Array(W1 * (g.nj + 1));
  for (let j = 0; j <= g.nj; j++) for (let i = 0; i <= g.ni; i++) h[j * W1 + i] = nodeH(g.i0 + i, g.j0 + j, g.G);
  g.h = h;
}
export function swampNode(ix, iz) {
  const g = grid(), i = ix - g.i0, j = iz - g.j0;
  if (!g.h || i < 0 || j < 0 || i > g.ni || j > g.nj) return HILL ? HILL(ix, iz) : 0;
  return g.h[j * (g.ni + 1) + i];
}
// the height of the drawn swamp ground at (x, z): the same two triangles per cell as the mesh and the forest (a,b,d / b,c,d)
export function swampGround(x, z) {
  const G = grid().G, gx = x / G, gz = z / G, ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
  const ha = swampNode(ix, iz), hb = swampNode(ix, iz + 1), hc = swampNode(ix + 1, iz + 1), hd = swampNode(ix + 1, iz);
  return fx + fz <= 1 ? ha + (hd - ha) * fx + (hb - ha) * fz : hc + (hb - hc) * (1 - fx) + (hd - hc) * (1 - fz);
}
// how deep the water stands over the ground here (<= 0: dry). Only inside the swamp's cells.
export function swampDepth(x, z) { return swampCellAt(x, z) ? SW().waterY - swampGround(x, z) : -9; }
// the soft ground: a bank that lies within a hand of the water (0..1, 1 = soaked)
export function swampMud(x, z) { if (!swampCellAt(x, z)) return 0; const a = swampGround(x, z) - SW().waterY; return a <= 0 ? 0 : 1 - smooth(a / 0.38); }

/* how far into the swamp you are, for its mist, light and sound: 0 outside the line's 25 m fringe, 1 from 55 m inside.
   Baked once on a 10 m grid (the line has 38 sides - never tested per frame). */
let KG = null;
function kGrid() {
  if (KG) return KG;
  const b = swampBounds(), C = 10, x0 = b.x0 - 60, z0 = b.z0 - 60, nx = Math.ceil((b.x1 - b.x0 + 120) / C) + 1, nz = Math.ceil((b.z1 - b.z0 + 120) / C) + 1, k = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) k[j * nx + i] = smooth((swampEdgeDist(x0 + i * C, z0 + j * C) + 25) / 80);
  return (KG = { C, x0, z0, nx, nz, k });
}
export function swampK(x, z) {
  const g = kGrid(), gx = (x - g.x0) / g.C, gz = (z - g.z0) / g.C;
  if (gx < 0 || gz < 0 || gx >= g.nx - 1 || gz >= g.nz - 1) return 0;
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, k = g.k, n = g.nx;
  return (k[j * n + i] * (1 - fx) + k[j * n + i + 1] * fx) * (1 - fz) + (k[(j + 1) * n + i] * (1 - fx) + k[(j + 1) * n + i + 1] * fx) * fz;
}

// the Still Pond (the pool "still"): its ellipse, 0..1 inside (1 = centre); its water is frozen - ice you can stand on
export function stillPondQ(x, z) { const P = SW().pools.find((p) => p.id === "still"); if (!P) return -1; const dx = (x - P.x) / P.rx, dz = (z - P.z) / P.rz; return 1 - Math.sqrt(dx * dx + dz * dz); }
export function inStillPond(x, z, pad = 0) { const P = SW().pools.find((p) => p.id === "still"); if (!P) return false; const dx = (x - P.x) / (P.rx + pad), dz = (z - P.z) / (P.rz + pad); return dx * dx + dz * dz < 1; }
