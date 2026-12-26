// update 81 (prompt 40): SKULL VALLEY's shape - pure functions of CFG.skull, shared by world.js (the ground), entities.js
// (who may cross the line), map.js and skull.js (the valley itself). Nothing here imports the world, so nothing cycles.
// The valley is a wasteland of rock: the cliff ridge along the user's red line, a mountain wall along the map's edge,
// the drawn ridges, and a seeded field of rocky hills between them, with tunnels bored through the biggest.
import { CFG } from "./config.js?v=103";

// update 85: the first 60 m of the Bone Mentor's tunnel lie in the wall's rising foot. Where the rock's surface would cut
// through the tube (lower than its roof) it is pushed a metre under the tube's floor instead - inside the skull mouth that
// hollow is never seen; where the rock already clears the roof the tube is buried and nothing changes.
// update 91: where a point lies on the first stretch of the tunnel's way (the polyline; straight where it matters):
// arc length sl, distance to the way lat, the floor's height fy. The porch is the first faceS metres: open, level sand.
export function boneAt(x, z) {
  const B = CFG.bone; if (!B || !B.path) return null;
  const P = B.path; let s0 = 0, best = null;
  for (let i = 0; i + 1 < P.length && s0 < 90; i++) {
    const [ax, az, ay] = P[i], [bx, bz, by] = P[i + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (L * L)));
    const lat = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (!best || lat < best.lat) best = { sl: s0 + t * L, lat, fy: ay + (by - ay) * t };
    s0 += L;
  }
  return best;
}
function boneMouthCut(x, z, h) {
  const B = CFG.bone; if (!B || !B.path) return h;
  if (Math.abs(x - B.path[0][0] - 40) > 110 || Math.abs(z - B.path[0][1] - 20) > 110) return h;
  const q = boneAt(x, z), F = B.faceS || 24, H = B.height || 12;
  if (q.sl <= F + 5.5 && q.lat < (B.porchW || 30)) return Math.min(h, 0);   /* the porch under the rings and the sand before it: level, the valley's own floor */
  if (q.sl > F && q.sl < 90 && q.lat < (B.halfW || 7) + 6.5 && h < q.fy + H + 2) return Math.min(h, q.fy - 0.7);   /* the bore: rock that would cut through the tube goes under its floor */
  return h;
}

let WL = null;
function westLens(R) { if (WL) return WL; const lens = []; let L = 0; for (let i = 0; i + 1 < R.pts.length; i++) { const l = Math.hypot(R.pts[i + 1][0] - R.pts[i][0], R.pts[i + 1][1] - R.pts[i][1]); lens.push(l); L += l; } return (WL = { lens, L }); }
// update 91: skull-local metres (x across, z out of the mouth) <-> world, as skull.js's shelterLocal turns them
export function skullToLocal(x, z) { const C = CFG.skull.skullCave, c = Math.cos(C.yaw), s = Math.sin(C.yaw), dx = x - C.x, dz = z - C.z; return [dx * c - dz * s, dx * s + dz * c]; }
export function skullToWorld(lx, lz) { const C = CFG.skull.skullCave, c = Math.cos(C.yaw), s = Math.sin(C.yaw); return [C.x + lx * c + lz * s, C.z - lx * s + lz * c]; }
// the rock keeps clear of the mouth (level sand between the teeth and the door) and of every room it would cut through
function dungeonCut(x, z, h) {
  const C = CFG.skull.skullCave; if (Math.abs(x - C.x) > 75 || Math.abs(z - C.z) > 75) return h;
  const Dn = CFG.skull.dungeon, [lx, lz] = skullToLocal(x, z), q = Dn.cut;
  if (lx > q[0] && lx < q[1] && lz > q[2] && lz < q[3]) return 0;
  const T = Dn.top; if (T) { const row = T.rows[Math.round((lz - T.z0) / T.step)], t = row && row[Math.round((lx - T.x0) / T.step)]; if (t >= 18 && h - (t - 2) < 7.5) return Math.min(h, t - 2); }   /* under the skull: just below its own surface. Update 95: not where its rim has fallen 7.5 m or more below the mountain - there the rock was dug into a slot between skull and mountain (one, behind the crown, was a pit nobody climbed out of); now the mountain closes over the rim */
  return h;
}

export function pointInPoly(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
export function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  const u = clamp01(((x - ax) * dx + (z - az) * dz) / L2);
  return Math.hypot(x - (ax + dx * u), z - (az + dz * u));
}
/* update 98 (prompt: "not one mountain wall ... just make it into different mountains"; the valley should run on to the map's edge
   like the desert, not stop at a straight wall with a straight strip of forest grass behind it). The wall along the map's east and
   south edges becomes a chain of separate mountains with open ground between them; the stretch over the Bone Mentor's tunnel stays
   the long range it was. The valley's sand runs on to the map's edge, with a few smaller mountains of its own out there.
   EDGE98 is OFF while the world and the valley are laid out - every seeded placement asks the shape it was rolled against, so
   nothing is placed anywhere else - and the ground meshes are drawn with it on. main.js turns it on before the fresh world is
   read for the save; skull.js then sets what lay on rock that is gone down on the ground below it (same x and z). */
let EDGE98 = false; const CELL98 = new Map();
export function setSkullEdge(v) { EDGE98 = !!v; CELL98.clear(); NODEC = null; }
/* update 99: the owner's "a few passes" through the red line's cliff (CFG.skull.passes99: [x, z, forest length, valley length]).
   Off while the world places things, like the new edge; skull.applyEdge98 turns them on with it, and the valley's ground is
   drawn with them. Which cells belong to the valley does not change - only the rock's height inside each cut. */
let PASS99 = false, NOPASS = false, PASSL = null;
export function setSkullPass(v) { PASS99 = !!v; NODEC = null; }
export function skullPassDrawn(fn) { const was = PASS99; PASS99 = true; NODEC = null; try { return fn(); } finally { PASS99 = was; NODEC = null; } }
function passList() {
  if (PASSL) return PASSL;
  const S = CFG.skull, P = S.poly, out = [];
  for (const [px, pz, lf, lv] of S.passes99 || []) {
    let bi = 0, bd = 1e9;
    for (let i = 0; i < S.edgeN; i++) { const d = segDist(px, pz, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]); if (d < bd) { bd = d; bi = i; } }
    const a = P[bi], b = P[bi + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    let nx = -uz, nz = ux; if (!pointInPoly(P, px + nx * 30, pz + nz * 30)) { nx = -nx; nz = -nz; }
    const hw = S.passHw || 6, notch = S.passNotch || 12, end = S.passEnd || 10;
    out.push({ x: px, z: pz, ux, uz, nx, nz, lf, lv, hw, notch, end, R: Math.max(lf, lv) + end + hw + notch });
  }
  return (PASSL = out);
}
function passCut(x, z, h) {   // +n points into the valley; a flat floor hw wide, the sides notched, the ends blended back
  for (const p of passList()) {
    const dx = x - p.x, dz = z - p.z; if (dx > p.R || dx < -p.R || dz > p.R || dz < -p.R) continue;
    const a = Math.abs(dx * p.ux + dz * p.uz); if (a >= p.hw + p.notch) continue;
    const t = dx * p.nx + dz * p.nz, L = t > 0 ? p.lv : p.lf, at = Math.abs(t); if (at >= L + p.end) continue;
    const side = a < p.hw ? 0 : smooth((a - p.hw) / p.notch), e = at < L ? 0 : smooth((at - L) / p.end);
    h *= Math.max(side, e);
  }
  return h;
}
export function skullEdgeOn() { return EDGE98; }
const EXT98 = [[1345, 200], [1480, 100], [1480, 1480], [300, 1480], [297, 1400], [293, 1345], [1345, 1345]];
const KEEP98 = [470, 1060];   // metres along the east line (from z = 200) where the wall stays the long range over the Bone Mentor's tunnel
/* update 100: the square grew a fifth. The valley's new ground runs on to the new edge: east of the old ground (south of z = 100, where
   the red line's cliff now runs on due east) and south of it (east of the river). GROW100 is how far the edge moved. */
const GROW100 = CFG.world.square - (CFG.world.sq99 || CFG.world.square), E100 = CFG.world.square + 12;
const EXT100 = [[1345, 200], [1480, 100], [E100, 100], [E100, E100], [300, E100], [300, 1480], [297, 1400], [293, 1345], [1345, 1345]];
export function inSkullExt(x, z) { return pointInPoly(EXT100, x, z); }
export function skullGrow() { return GROW100; }
// the drawn shape, whatever the flag: what a mesh is built from (never a placement)
export function skullDrawn(fn) { const was = EDGE98; EDGE98 = true; try { return fn(); } finally { EDGE98 = was; } }
/* update 101: the drawn shape AS UPDATE 100 DREW IT. The forest of the ring the world gained in update 100 was rolled against that
   shape ("no tree on the valley's rock"): asked about today's shape, a few spots answer differently, a tree is rolled or not rolled
   there and trees elsewhere in the ring change with it. So that one question keeps being asked of the shape it was asked of. */
let V100 = false;
export function skullDrawn100(fn) { const was = EDGE98, w2 = V100; EDGE98 = true; V100 = true; try { return fn(); } finally { EDGE98 = was; V100 = w2; } }
let MT98 = null, MT98ALL = null;
function edgePeaks() {
  if (MT98) return V100 ? MT98ALL : MT98;
  const S = CFG.skull, P = S.poly, E = S.edgeN; let sd = 98057; const rng = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const out = [];
  for (const i of [E, E + 1]) {
    const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, nx = uz, nz = -ux;   // n: out, toward the map's edge
    let ra = 40 + rng() * 32, al = i === E ? 30 + rng() * 30 : 60 + rng() * 30;
    while (al < L + 20) {
      const rw = 46 + rng() * 30, lat = rw - 78 + rng() * (60 - (rw - 78)), H = 36 + rng() * 30, tw = (rng() - 0.5) * 0.7;
      if (!(i === E && al > KEEP98[0] - 70 && al < KEEP98[1] + 40)) out.push([a[0] + ux * al + nx * lat, a[1] + uz * al + nz * lat, ra, rw, H, Math.atan2(uz, ux) + tw]);
      const ra2 = 40 + rng() * 32; al += ra + ra2 + 16 + rng() * 48; ra = ra2;
      if (i === E && al > KEEP98[0] - 70 && al < KEEP98[1] + 40) al = KEEP98[1] + 40 + ra;
    }
  }
  for (let k = 0, n = 0; k < 400 && n < 7; k++) {   // smaller mountains further out on the new ground
    const east = rng() < 0.5, x = east ? 1400 + rng() * 60 : 380 + rng() * 1000, z = east ? 260 + rng() * 1150 : 1400 + rng() * 60;
    const r = 22 + rng() * 18, H = 16 + rng() * 18, an = rng() * 6.28;
    if (!pointInPoly(EXT98, x, z) || out.some((o) => Math.hypot(o[0] - x, o[1] - z) < Math.max(o[2], o[3]) + r + 12)) continue;
    out.push([x, z, r * 1.3, r, H, an]); n++;
  }
  MT98ALL = out; MT98 = out.filter((o, i) => !DROP101.has(i));   /* update 101: every second mountain of the two rows is gone (the ones that stay are the ones rolled) */
  return V100 ? MT98ALL : MT98;
}
/* update 100: the mountains of the new ground, from their OWN dice (the ones of update 98 are rolled as they were). A broken row of big
   ones stands on the new south and east edges - the world ends in mountains, not in one wall - and separate ones, big and small, stand
   on the ground between. None reaches back over the old edge, so no height inside it changes. */
let MT100 = null;
function edgePeaks100() {
  if (MT100) return MT100;
  let sd = 100057; const rng = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const Q0 = CFG.world.sq99, Q1 = CFG.world.square, out = [];
  if (!(Q1 > Q0 + 100)) return (MT100 = out);
  for (const east of [true, false]) {
    let al = east ? 190 + rng() * 40 : 430 + rng() * 40;
    while (al < Q1 + 30) {
      const ra = 44 + rng() * 34, rw = 40 + rng() * 26, H = 34 + rng() * 30, lat = Q1 - 4 + rng() * 44, tw = (rng() - 0.5) * 0.6;
      out.push(east ? [lat, al, ra, rw, H, Math.PI / 2 + tw] : [al, lat, ra, rw, H, tw]);
      al += ra * 1.5 + 24 + rng() * 70;
    }
  }
  for (let k = 0, n = 0; k < 4000 && n < 30; k++) {
    const east = rng() < 0.52, x = east ? Q0 + rng() * (Q1 - Q0 - 60) : 400 + rng() * (Q1 - 460), z = east ? 190 + rng() * (Q1 - 250) : Q0 + rng() * (Q1 - Q0 - 60);
    const big = rng() < 0.4, r = big ? 38 + rng() * 26 : 20 + rng() * 16, H = big ? 30 + rng() * 28 : 14 + rng() * 16, an = rng() * 6.28, R = r * 1.3;
    if ((east ? x - R : z - R) < Q0 + 4 || x - R < 360 || (east && z - R < 150)) continue;
    if (out.some((o) => Math.hypot(o[0] - x, o[1] - z) < Math.max(o[2], o[3]) + R + 16)) continue;
    out.push([x, z, R, r, H, an]); n++;
  }
  return (MT100 = out);
}
export function skullPeaks100() { return edgePeaks100(); }
/* ===== update 101 (prompt 41c): old and new ground are ONE valley =====
   - the east wall is only the range over the Bone Mentor's tunnel (KEEP101), and that range is peaks with saddles, not a level wall;
   - every second mountain of the two rows of update 98 is gone (DROP101) - the rows read as a wall round the old ground;
   - the straight cliff along z = 100 east of x = 1480 is a broken line of separate mountains with bays (line101);
   - the new ground has rocky hills like the old ground's (hills101: the same shape, their OWN dice), level spots for its dens and herds;
   - the ground under the great spine is levelled (it lay balanced on a hilltop);
   - the valley's own ground runs on past the world's edge (pad101) - a strip of forest grass lay there.
   Nothing of this is read while the valley's things are laid out (the flag is off then): no dice fall differently. */
const KEEP101 = [560, 1025], RAMP101 = 60, DROP101 = new Set([1, 5, 7, 9]);
const CAPS101 = [[640, 60], [760, 50], [858, 42], [968, 50]];
function wallCap101(al) { if (al < 640) return 1e9; let m = 0; for (const [c, w] of CAPS101) { const t = 1 - Math.abs(al - c) / w; if (t > 0) m = Math.max(m, smooth(t)); } return 18 + 26 * m; }
let L101 = null;
function line101() {
  if (L101) return L101;
  let sd = 101100; const rng = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const out = [[1494, 106, 40, 34, 30, 0.1]]; let x = 1534;
  while (x < E100 + 30) {
    const gap = 16 + rng() * 34, ra = 30 + rng() * 30, cz = 94 + rng() * 44, H = 22 + rng() * 26, tw = (rng() - 0.5) * 0.4, rw = Math.min(26 + rng() * 26, cz - 68);
    x += gap + ra; out.push([x, cz, ra, rw, H, tw]); x += ra;
  }
  return (L101 = out);
}
export function skullLine101() { return line101(); }
/* where the sand ends along that line as it is DRAWN (ground and map): not on a ruler */
export function north101(x) { return x < 1480 ? 100 : Math.max(100, 111 + 9 * Math.sin(x * 0.023 + 0.7) + 6 * Math.sin(x * 0.061 + 2.1)); }
const PAD101 = 46;
export function skullPad101(x, z) { return GROW100 > 0 && ((x >= E100 - 0.01 && x < E100 + PAD101 && z > 100 && z < E100 + PAD101) || (z >= E100 - 0.01 && z < E100 + PAD101 && x > 300 && x < E100 + PAD101)); }
/* update 101: is this point (4 m up the bank from the river's water) Skull Valley's bank? One answer for the river's soil (desert.js),
   the valley's sand strip on that bank and the colours of its ground there (skull.js). */
export function skullBank101(x, z) { if (!CFG.skull) return false; const Q = CFG.world.square - 6; x = Math.max(-Q, Math.min(Q, x)); z = Math.max(-Q, Math.min(Q, z));   /* the river's last stretch runs on past the world's edge: asked at the edge */
  return pointInPoly(CFG.skull.poly, x, z) || pointInPoly(EXT100, x, z) || skullPad101(x, z); }
export function skullDrawInside(x, z) { if (x > 1480 && z < north101(x)) return false; return skullInside(x, z) || (EDGE98 && skullPad101(x, z)); }
export function skullNew101(x, z) { return EDGE98 && pointInPoly(EXT100, x, z) && !pointInPoly(CFG.skull.poly, x, z); }
function flats101() { const F = CFG.skull.fill101, out = []; if (!F) return out; for (const D of F.dens) out.push([D.x + Math.sin(D.yaw) * 17, D.z + Math.cos(D.yaw) * 17, 16]); for (const [x, z] of F.herds) out.push([x, z, 24]); return out; }
let F101 = null;
function flat101(x, z) { const L = F101 || (F101 = flats101()); let f = 1; for (const [fx, fz, r] of L) { const d = Math.hypot(x - fx, z - fz); if (d < r + 24) f = Math.min(f, smooth((d - r) / 24)); } return f; }
let H101 = null, HG101 = null;
function hills101() {
  if (H101) return H101;
  const S = CFG.skull, F = S.fill101, Q = CFG.world.square, out = []; if (!F || !(GROW100 > 0)) return (H101 = out);
  for (const D of F.dens) out.push([D.x - Math.sin(D.yaw) * 19, D.z - Math.cos(D.yaw) * 19, 34, 22, D.yaw]);   /* the hill each den is carved into */
  let sd = F.hillSeed; const rng = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const fl = flats101(), pk = edgePeaks().concat(edgePeaks100(), line101());
  for (let k = 0, n = 0; k < 20000 && n < F.hills; k++) {
    const x = 300 + rng() * (Q - 300), z = 100 + rng() * (Q - 100), r = S.hillR[0] + rng() * (S.hillR[1] - S.hillR[0]), h = S.hillH[0] + rng() * (S.hillH[1] - S.hillH[0]), a = rng() * 6.28, R = r * 1.35;
    if (!(x - R > 1366 || z - R > 1366)) continue;   /* the new ground only, clear of the bones that lie over the old line */
    if (x - R < 346 || z - R < 152 || x > Q - 14 || z > Q - 14) continue;   /* the river's bank, the north line, the world's edge */
    if (x - R < 1432 && z + R > 690 && z - R < 1292) continue;   /* the range over the Bone Mentor's tunnel stays as it is */
    if (fl.some(([fx, fz, fr]) => Math.hypot(x - fx, z - fz) < fr + 24 + r * 0.5)) continue;
    if (pk.some((o) => Math.hypot(o[0] - x, o[1] - z) < Math.max(o[2], o[3]) * 0.85 + r)) continue;
    if (out.some((o) => Math.hypot(o[0] - x, o[1] - z) < (o[2] + r) * S.hillGap)) continue;
    out.push([x, z, r, h, a]); n++;
  }
  return (H101 = out);
}
export function skullHills101() { return hills101(); }
function hills101Near(x, z) {
  if (!HG101) { const C = 64, n = Math.ceil((E100 + 80) / C) + 1, cells = new Array(n * n); for (let i = 0; i < cells.length; i++) cells[i] = [];
    for (const h of hills101()) { const R = h[2] * 1.4, i0 = Math.max(0, Math.floor((h[0] - R) / C)), i1 = Math.min(n - 1, Math.floor((h[0] + R) / C)), j0 = Math.max(0, Math.floor((h[1] - R) / C)), j1 = Math.min(n - 1, Math.floor((h[1] + R) / C)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells[j * n + i].push(h); }
    HG101 = { C, n, cells }; }
  const i = Math.floor(x / HG101.C), j = Math.floor(z / HG101.C); if (!(i >= 0) || !(j >= 0) || i >= HG101.n || j >= HG101.n) return [];
  return HG101.cells[j * HG101.n + i];
}
export function skullInside(x, z) { return CFG.skull ? pointInPoly(CFG.skull.poly, x, z) || (EDGE98 && pointInPoly(EXT100, x, z)) : false; }
let B = null;
export function skullBounds() {
  if (B) return B;
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const [x, z] of CFG.skull.poly) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  return (B = { x0, z0, x1, z1 });
}
// the spots that stay level: the camp, the dens, the great skull, the bridge landing (factor 0 inside, 1 beyond the blend)
export function skullFlat(x, z) {
  const S = CFG.skull; let f = 1;
  for (const [fx, fz, r] of S.flats) { const d = Math.hypot(x - fx, z - fz); if (d < r + 24) f = Math.min(f, smooth((d - r) / 24)); }
  return f;
}
// the rocky hills: seeded once, kept off the level spots, the tunnels and the river bank
let HILLS = null, TUNNELS = null;
export function skullHills() {
  if (HILLS) return HILLS;
  const S = CFG.skull, P = S.poly, b = skullBounds();
  let seed = S.hillSeed; const rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const riverSide = []; for (let i = S.edgeN + 2; i < P.length; i++) riverSide.push([P[i], P[(i + 1) % P.length]]);
  const out = [];
  for (const [hx, hz, r, h, a] of S.fixedHills || []) out.push([hx, hz, r, h, a]);   // the hills the dens are carved into
  for (let k = 0; k < S.hillTries && out.length < S.hillCount; k++) {
    const x = b.x0 + rng() * (b.x1 - b.x0), z = b.z0 + rng() * (b.z1 - b.z0);
    if (!pointInPoly(P, x, z)) continue;
    const r = S.hillR[0] + rng() * (S.hillR[1] - S.hillR[0]), h = S.hillH[0] + rng() * (S.hillH[1] - S.hillH[0]);
    if (skullFlat(x, z) < 0.999) continue;
    if (riverSide.some(([a, c]) => segDist(x, z, a[0], a[1], c[0], c[1]) < r + 30)) continue;
    if (S.tunnels.some(([a, c]) => segDist(x, z, a[0], a[1], c[0], c[1]) < r + 12)) continue;
    if (out.some((o) => Math.hypot(o[0] - x, o[1] - z) < (o[2] + r) * S.hillGap)) continue;
    out.push([x, z, r, h, rng() * 6.28]);
  }
  HILLS = out; return out;
}
// the hills bucketed on a 60 m grid: a height query loops only the hills that reach its cell
let HGRID = null;
function hillGrid() {
  if (HGRID) return HGRID;
  const b = skullBounds(), C = 60, x0 = b.x0 - 80, z0 = b.z0 - 80, nx = Math.ceil((b.x1 + 80 - x0) / C) + 1, nz = Math.ceil((b.z1 + 80 - z0) / C) + 1;
  const cells = new Array(nx * nz); for (let i = 0; i < cells.length; i++) cells[i] = [];
  skullHills().forEach((h) => { const R = h[2] * 1.4; const i0 = Math.max(0, Math.floor((h[0] - R - x0) / C)), i1 = Math.min(nx - 1, Math.floor((h[0] + R - x0) / C)), j0 = Math.max(0, Math.floor((h[1] - R - z0) / C)), j1 = Math.min(nz - 1, Math.floor((h[1] + R - z0) / C)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells[j * nx + i].push(h); });
  HGRID = { x0, z0, C, nx, nz, cells }; return HGRID;
}
function hillsNear(x, z) { const G = hillGrid(); const i = Math.floor((x - G.x0) / G.C), j = Math.floor((z - G.z0) / G.C); if (!(i >= 0) || !(j >= 0) || i >= G.nx || j >= G.nz) return []; return G.cells[j * G.nx + i] || []; }
// the tunnels: the drawn four, plus one bored through each of the biggest hills
export function skullTunnels() {
  if (TUNNELS) return TUNNELS;
  const S = CFG.skull, list = S.tunnels.map((t) => t);
  const big = skullHills().slice().sort((a, b) => b[2] - a[2]).slice(0, S.hillTunnels);
  for (const [x, z, r, , a] of big) { const L = r * 0.8; /* ends just inside the hill's foot, so the bore frame stays buried */ list.push([[x - Math.sin(a) * L, z - Math.cos(a) * L], [x + Math.sin(a) * L, z + Math.cos(a) * L]]); }
  TUNNELS = list; return list;
}
export function tunnelDist(x, z) {
  let best = 1e9;
  for (const [a, b] of skullTunnels()) best = Math.min(best, segDist(x, z, a[0], a[1], b[0], b[1]));
  return best;
}
// the heightfield
export function skullH(x, z, uncut = false) {   /* update 98: uncut = the rock as if no tunnel were bored (the tunnels' closed tops) */
  const S = CFG.skull; if (!S) return 0;
  const b = skullBounds(); if (x !== x || z !== z || x < b.x0 - (S.westPad || 80) || x > b.x1 + (EDGE98 ? 180 + GROW100 : 80) || z < b.z0 - (EDGE98 ? 140 : 80) || z > b.z1 + (EDGE98 ? 180 + GROW100 : (S.southPad || 80))) return 0;
  let h = 0;
  const jag = 0.82 + 0.18 * Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.09) + 0.07 * Math.sin((x - z) * 0.2);
  const ridge = (ax, az, bx, bz, H, W) => {
    const d = segDist(x, z, ax, az, bx, bz); if (d >= W) return;
    const t = Math.min(1, (1 - d / W) / 0.55);
    h = Math.max(h, H * jag * smooth(t));
  };
  const peak101 = ([cx, cz, ra, rw, H, an]) => { const dx = x - cx, dz = z - cz, R = Math.max(ra, rw); if (dx > R || dx < -R || dz > R || dz < -R) return; const c = Math.cos(an), s = Math.sin(an), u = dx * c + dz * s, v = -dx * s + dz * c, d = Math.hypot(u / ra, v / rw); if (d < 1) { const f = 1 - d; h = Math.max(h, H * (0.78 + 0.22 * jag) * Math.pow(f, 1.25) * smooth(f / 0.2) * (1 + 0.16 * Math.sin(u * 0.19 + an * 3) * Math.cos(v * 0.23 - an))); } };
  const P = S.poly;
  for (let i = 0; i < S.edgeN; i++) {   // the cliff along the red line (its first stretch starts clear of the river)
    let ax = P[i][0], az = P[i][1]; const bx = P[i + 1][0], bz = P[i + 1][1];
    if (i === 0 && S.edgeStart) { const L = Math.hypot(bx - ax, bz - az) || 1; ax += (bx - ax) / L * S.edgeStart; az += (bz - az) / L * S.edgeStart; }
    ridge(ax, az, bx, bz, S.edgeRidge.h, S.edgeRidge.w);
  }
  for (const line of S.ridges) for (let i = 0; i < line.length - 1; i++) ridge(line[i][0], line[i][1], line[i + 1][0], line[i + 1][1], S.ridgeH, S.ridgeW);
  for (const [hx, hz, r, H, a] of hillsNear(x, z)) {   // the hills: a stretched bump, broken by the jag
    const dx = x - hx, dz = z - hz; if (Math.abs(dx) > r * 1.4 || Math.abs(dz) > r * 1.4) continue;
    const u = dx * Math.cos(a) + dz * Math.sin(a), v = -dx * Math.sin(a) + dz * Math.cos(a);
    const d = Math.hypot(u / 1.35, v) / r; if (d >= 1) continue;
    h = Math.max(h, H * jag * smooth((1 - d) / 0.7));
  }
  if (h > 0) h *= skullFlat(x, z);
  /* update 98: ground levelled under a big bone that lay balanced on a hilltop with its ends in the air (the giant skeleton).
     Only the height here - the hills are seeded as before, so nothing else in the valley changes. */
  if (h > 0 && S.boneFlats) for (const [fx, fz, r, w] of S.boneFlats) { const d = Math.hypot(x - fx, z - fz); if (d < r + w) h *= smooth((d - r) / w); }
  if (EDGE98 && !V100 && h > 0 && S.boneFlats101) for (const [fx, fz, r, w] of S.boneFlats101) { const d = Math.hypot(x - fx, z - fz); if (d < r + w) h *= smooth((d - r) / w); }   /* update 101: the great spine lay balanced on a hilltop too */
  // the mountain wall along the map's edge (the valley's south and east sides), never levelled
  if (S.edgeWall) { for (let i = S.edgeN; i < S.edgeN + 2; i++) { const d = segDist(x, z, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1]); if (d < S.edgeWall.w) {
    let k = 1, cap = 1e9; if (EDGE98) { if (i !== S.edgeN) continue; const al = ((x - P[i][0]) * (P[i + 1][0] - P[i][0]) + (z - P[i][1]) * (P[i + 1][1] - P[i][1])) / Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); if (V100) { k = smooth((al - KEEP98[0] + 80) / 80) * smooth((KEEP98[1] + 80 - al) / 80); if (k <= 0) continue; h = Math.max(h, k * S.edgeWall.h * (0.85 + 0.15 * jag) * smooth((1 - d / S.edgeWall.w) / 0.6)); continue; } k = smooth((al - KEEP101[0] + RAMP101) / RAMP101) * smooth((KEEP101[1] + RAMP101 - al) / RAMP101); if (k <= 0) continue; cap = wallCap101(al); }   /* update 98: only the Bone Mentor's stretch stays a wall. Update 101: a shorter stretch, and peaks with saddles (cap) */
    h = Math.max(h, k * Math.min(S.edgeWall.h * smooth((1 - d / S.edgeWall.w) / 0.6), cap) * (0.85 + 0.15 * jag)); } } }
  if (EDGE98 && (x > 1190 || z > 1190)) {   /* update 98: the separate mountains, the red line's cliff run on to the map's edge, the new ground's own mountains */
    ridge(P[S.edgeN][0], P[S.edgeN][1], 1480, 100, S.edgeRidge.h, S.edgeRidge.w);
    if (GROW100 > 0 && (x > CFG.world.sq99 - 110 || z > CFG.world.sq99 - 110)) {   /* update 100: the cliff runs on due east to the new edge; the new ground's mountains */
      if (V100) { if (x > 1430) ridge(1480, 100, E100 + 60, 100, S.edgeRidge.h, S.edgeRidge.w); }
      else if (z < 190 && x > 1440) { for (const m of line101()) peak101(m);   /* update 101: separate mountains with bays (it was one straight cliff) */
        if (z < 76 && x > 1616 && x < 1649) { const d = segDist(x, z, 1480, 100, E100 + 60, 100), W = S.edgeRidge.w; if (d < W) h = Math.max(h, S.edgeRidge.h * jag * smooth(Math.min(1, (1 - d / W) / 0.55)) * smooth(1 - Math.max(0, Math.abs(x - 1632.5) - 3) / 12) * smooth(1 - Math.max(0, z - 61) / 14)); } }   /* the foot of the old cliff under the one tree that stands on it: that tree's ground is as it was */
      for (const [cx, cz, ra, rw, H, an] of edgePeaks100()) { const dx = x - cx, dz = z - cz, R = Math.max(ra, rw); if (dx > R || dx < -R || dz > R || dz < -R) continue; const c = Math.cos(an), s = Math.sin(an), u = dx * c + dz * s, v = -dx * s + dz * c, d = Math.hypot(u / ra, v / rw); if (d < 1) { const f = 1 - d; h = Math.max(h, H * (0.78 + 0.22 * jag) * Math.pow(f, 1.25) * smooth(f / 0.2) * (1 + 0.16 * Math.sin(u * 0.19 + an * 3) * Math.cos(v * 0.23 - an))); } }
    }
    for (const [cx, cz, ra, rw, H, an] of edgePeaks()) { const dx = x - cx, dz = z - cz, R = Math.max(ra, rw); if (dx > R || dx < -R || dz > R || dz < -R) continue; const c = Math.cos(an), s = Math.sin(an), u = dx * c + dz * s, v = -dx * s + dz * c, d = Math.hypot(u / ra, v / rw); if (d < 1) { const f = 1 - d; h = Math.max(h, H * (0.78 + 0.22 * jag) * Math.pow(f, 1.25) * smooth(f / 0.2) * (1 + 0.16 * Math.sin(u * 0.19 + an * 3) * Math.cos(v * 0.23 - an))); } }   /* a peak, not a dome: steep to a point, broken by crags */
  }
  if (EDGE98 && !V100 && (x > 1300 || z > 1300)) for (const [hx, hz, r, H, a] of hills101Near(x, z)) {   /* update 101: the new ground's hills, shaped as the old ground's */
    const dx = x - hx, dz = z - hz; if (Math.abs(dx) > r * 1.4 || Math.abs(dz) > r * 1.4) continue;
    const u = dx * Math.cos(a) + dz * Math.sin(a), v = -dx * Math.sin(a) + dz * Math.cos(a), d = Math.hypot(u / 1.35, v) / r; if (d >= 1) continue;
    const hn = H * jag * smooth((1 - d) / 0.7) * flat101(x, z); if (hn > h) h = hn;
  }
  // update 91: the range runs on west of the river, lower and lower, into the dunes
  if (S.westRange) { const R = S.westRange, W = westLens(R); let acc = 0; for (let i = 0; i + 1 < R.pts.length; i++) { const [ax, az] = R.pts[i], [bx, bz] = R.pts[i + 1], dx = bx - ax, dz = bz - az, u = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)), d = Math.hypot(x - (ax + dx * u), z - (az + dz * u)), t = (acc + u * W.lens[i]) / W.L, Hh = R.h * Math.pow(1 - t, R.pow), Ww = R.w0 + (R.w1 - R.w0) * t; if (d < Ww && Hh > 0.3) h = Math.max(h, Hh * jag * smooth((1 - d / Ww) / 0.55)); acc += W.lens[i]; } }
  // update 91: the river's gorge through the range
  if (S.gorge && h > 0) { let dg = 1e9, west = false; const Gp = S.gorge.pts; for (let i = 0; i + 1 < Gp.length; i++) { const d = segDist(x, z, Gp[i][0], Gp[i][1], Gp[i + 1][0], Gp[i + 1][1]); if (d < dg) { dg = d; const dx = Gp[i + 1][0] - Gp[i][0], dz = Gp[i + 1][1] - Gp[i][1], u = ((x - Gp[i][0]) * dx + (z - Gp[i][1]) * dz) / (dx * dx + dz * dz || 1); west = !(i === 0 && u < 0) && dx * (z - Gp[i][1]) - dz * (x - Gp[i][0]) > 0; } }
    if (dg < S.gorge.hw || (S.gorge.westClear && west)) h = 0; else if (dg < S.gorge.hw + S.gorge.notch) h *= smooth((dg - S.gorge.hw) / S.gorge.notch); }   /* update 92: west of the river's line (the desert's bank) there is no rock at all */
  if (S.dungeon && h > 0) h = dungeonCut(x, z, h);   /* update 91: the Great Skull's mouth and the rooms behind it */
  if (h > 0 && !uncut) { const td = tunnelDist(x, z); if (td < S.tunnelHw) return 0; if (td < S.tunnelHw + S.tunnelNotch) h *= smooth((td - S.tunnelHw) / S.tunnelNotch); }   // the tunnels are cut through the rock, the cut's sides notched
  h = boneMouthCut(x, z, h);   /* update 85 */
  if (PASS99 && !NOPASS && !uncut && h > 0) h = passCut(x, z, h);   /* update 99: the passes */
  return h;
}
// a hill-grid cell (ix, iz, grid G) that belongs to the valley: its centre inside the poly, or the cliff rising at any corner
export function skullCell(ix, iz, G) {
  if (!CFG.skull) return false;
  if (EDGE98) {   /* update 98: the cells of the drawn valley: its old cells (the forest's ground was cut under them) and the new ground's; asked every frame, so kept */
    const key = ix * 65536 + iz; let r = CELL98.get(key); if (r !== undefined) return r;
    const np = NOPASS; NOPASS = true;   /* update 99: a cell belongs to the valley as it did before the passes */
    EDGE98 = false; r = skullCell(ix, iz, G); EDGE98 = true;
    if (!r) { const cx = (ix + 0.5) * G, cz = (iz + 0.5) * G, b = skullBounds(); r = !(cx < b.x0 - (CFG.skull.westPad || 80) || cx > b.x1 + 175 + GROW100 || cz < b.z0 - 140 || cz > b.z1 + 175 + GROW100) && (skullInside(cx, cz) || skullPad101(cx, cz) || skullH(cx, cz) > 0 || skullH(ix * G, iz * G) > 0 || skullH((ix + 1) * G, iz * G) > 0 || skullH(ix * G, (iz + 1) * G) > 0 || skullH((ix + 1) * G, (iz + 1) * G) > 0); }
    NOPASS = np; CELL98.set(key, r); return r;
  }
  const cx = (ix + 0.5) * G, cz = (iz + 0.5) * G, b = skullBounds();
  if (cx < b.x0 - (CFG.skull.westPad || 80) || cx > b.x1 + 80 || cz < b.z0 - 80 || cz > b.z1 + (CFG.skull.southPad || 80)) return false;
  if (skullInside(cx, cz)) return true;
  const np = NOPASS; NOPASS = true;   /* update 99: as before the passes */
  const r = skullH(cx, cz) > 0 || skullH(ix * G, iz * G) > 0 || skullH((ix + 1) * G, iz * G) > 0 || skullH(ix * G, (iz + 1) * G) > 0 || skullH((ix + 1) * G, (iz + 1) * G) > 0;
  NOPASS = np; return r;
}

// the node height of the valley mesh (skull.js builds its triangles from exactly this): the cliff where it rises, the
// forest's own hill height elsewhere (the river dip, the level sand)
function nodeRaw(ix, iz, G, hillAt) {
  const x = ix * G, z = iz * G, sh = skullH(x, z), hh = hillAt ? hillAt(ix, iz) : 0;
  return sh > 0 ? Math.max(sh, hh) : hh;
}
/* update 98: once the valley's shape is final (EDGE98 on) its lattice never changes, and the ground under every creature asks four
   nodes a call: each node is worked out once and kept */
let NODEC = null;
export function skullNode(ix, iz, G, hillAt) {
  if (EDGE98 && hillAt) {
    if (!NODEC || NODEC.fn !== hillAt || NODEC.G !== G) NODEC = { fn: hillAt, G, i0: Math.floor(-400 / G), n: Math.ceil((2000 + GROW100) / G), arr: null };
    const i = ix - NODEC.i0, j = iz - NODEC.i0, n = NODEC.n;
    if (i >= 0 && j >= 0 && i < n && j < n) { const arr = NODEC.arr || (NODEC.arr = new Float32Array(n * n).fill(NaN)), k = j * n + i; let v = arr[k]; if (v !== v) v = arr[k] = nodeRaw(ix, iz, G, hillAt); return v; }
  }
  return nodeRaw(ix, iz, G, hillAt);
}
// the height of the drawn surface at (x, z): the same two triangles per cell as the mesh (a,b,d / b,c,d)
export function skullGround(x, z, G, hillAt) {
  const gx = x / G, gz = z / G, ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz;
  const ha = skullNode(ix, iz, G, hillAt), hb = skullNode(ix, iz + 1, G, hillAt), hc = skullNode(ix + 1, iz + 1, G, hillAt), hd = skullNode(ix + 1, iz, G, hillAt);
  return fx + fz <= 1 ? ha + (hd - ha) * fx + (hb - ha) * fz : hc + (hb - hc) * (1 - fx) + (hd - hc) * (1 - fz);
}
