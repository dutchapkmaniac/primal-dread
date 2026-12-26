// update 36: THE DESERT — the south-west of the world, cut off from the forest
// by a winding river with three bridges. Rolling dunes of sand, a small oasis
// with one palm, cacti here and there, treasure chests (rarer than the
// forest's), and Idris's tent at the middle bridge — a safe place in the shade
// where the one water bottle in the game comes from.
//
// Heat: while you stand in the desert sun a THIRST bar shows under your hunger
// and drains 100 -> 0 in six minutes. Shade (the tent, the palm's crown)
// freezes it; leaving the desert hides it but keeps its value. A bottle with
// water holds thirst at 100 and empties in six desert-minutes (frozen in
// shade and outside the desert). Thirst at zero doubles your hunger drain.
//
// This module owns the geometry (river, banks, dunes, bridges), the region
// tests every other system asks (inDesert, inRiver, onBridge, duneH, shade),
// the build of every desert prop, the thirst/bottle rules, Idris, the wind,
// and the map painting. The two Alioramus live in entities.js and only ask
// this module where the desert is.
import * as THREE from "three";
import { boneGeo, ribGeo, mergeAt, spineChain } from "./bones.js?v=104";   /* update 91: the bone bridge */
import { CFG } from "./config.js?v=104";
import { cityFlatten, cityLakeDip } from "./eternius.js?v=104";   // update 39
import { cityFlatten0, cityMoved101 } from "./eternius_frame.js?v=104";   /* update 101 */
import { skullBank101 } from "./skull_shape.js?v=104";   /* update 101: which bank is Skull Valley's */
import { STR } from "../strings.js?v=104";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { clone as skeletonClone } from "three/addons/utils/SkeletonUtils.js";
import { ClipAnimator } from "./skeletal.js?v=104";

const D = () => CFG.desert;

// ---------- the river: a Catmull-Rom spline through the sketch's points ----------
function splinePoints(ctrl, per = 8) {
  const out = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, z]);
    }
  }
  out.push([ctrl[ctrl.length - 1][0], ctrl[ctrl.length - 1][1]]);
  return out;
}

// update 80: the river's cross-section, by distance from its centre line - the flat bed, a bank rising to the forest floor,
// shared by the soil mesh below and the forest hills (forest.js makeHills dips the ground to it, so the water lies IN the
// ground instead of floating over the grass)
export function riverProfileY(d) {
  const R = D().river, HW = R.halfW;
  if (d <= HW - 1.2) return R.bedY;
  if (d <= HW + 1.6) { const u = (d - (HW - 1.2)) / 2.8, k = u * u * (3 - 2 * u); return R.bedY + (-0.12 - R.bedY) * k; }
  const e = HW + R.beach + 1.5; if (d >= e) return 0;
  const u = (d - (HW + 1.6)) / (e - (HW + 1.6)); return -0.12 * (1 - u);
}
export class Desert {
  constructor(world) {
    this.world = world;
    const C = D();
    this.pts = splinePoints(C.river.points);
    // update 80: the river was traced for the 1109 m square; now that the square is 1331 m its two ends are carried on
    // in their own directions to 60 m past the new edge, so the sand (its south-west bank) fills the whole corner again
    { const E = CFG.world.square + 60; const ext = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; let t = 1e9; if (dx < 0) t = Math.min(t, (-E - b[0]) / dx); if (dx > 0) t = Math.min(t, (E - b[0]) / dx); if (dz < 0) t = Math.min(t, (-E - b[1]) / dz); if (dz > 0) t = Math.min(t, (E - b[1]) / dz); return t > 0 && t < 1e8 ? [b[0] + dx * t, b[1] + dz * t] : null; };
      const P = this.pts; const h = ext(P[1], P[0]); if (h && Math.hypot(h[0] - P[0][0], h[1] - P[0][1]) > 1) P.unshift(h); const t2 = ext(P[P.length - 2], P[P.length - 1]); if (t2 && Math.hypot(t2[0] - P[P.length - 1][0], t2[1] - P[P.length - 1][1]) > 1) P.push(t2); }
    // per-segment tangents + cumulative length, for the nearest-point search
    this.seg = [];
    let acc = 0;
    for (let i = 0; i < this.pts.length - 1; i++) {
      const [ax, az] = this.pts[i], [bx, bz] = this.pts[i + 1];
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1e-6;
      this.seg.push({ ax, az, bx, bz, tx: dx / len, tz: dz / len, len, s0: acc });
      acc += len;
    }
    this.length = acc;
    // the three bridges: the river points nearest the sketch's dashes
    this.bridges = C.bridges.map(([bx, bz], bi) => {
      let best = null, bd = 1e9;
      for (const s of this.seg) {
        const d = Math.hypot(s.ax - bx, s.az - bz);
        if (d < bd) { bd = d; best = s; }
      }
      const nx = -best.tz, nz = best.tx;        // the normal that points INTO the desert
      return { x: best.ax, z: best.az, tx: best.tx, tz: best.tz, nx, nz, half: C.river.halfW + C.bridge.overhang, hw: C.bridge.halfWidth, bone: bi === 3 };   // update 81: the fourth is the bone bridge into Skull Valley
    });
    // Idris's tent: on the desert bank of the middle bridge
    const B = this.bridges[1];
    const T = C.tent;
    this.tent = { x: B.x + B.nx * T.fromBridge + B.tx * T.along, z: B.z + B.nz * T.fromBridge + B.tz * T.along, yaw: Math.atan2(-B.nx, -B.nz) };
    this.oasis = { x: C.oasis.x, z: C.oasis.z, r: C.oasis.r };
    this.palm = { x: C.oasis.palmX, z: C.oasis.palmZ };
    // update 39: each deck's desert end sits ON the dune there (the forest end on the grass)
    for (const b of this.bridges) b.endD = this.duneH(b.x + b.nx * b.half, b.z + b.nz * b.half);
    this.cacti = []; this.chests = [];
    // named places for the map / discovery — added once, before the game reads them
    if (!CFG.locations.some((l) => l.id === "tent")) {
      CFG.locations.push({ id: "tent", x: this.tent.x, z: this.tent.z, r: 12 });
      CFG.locations.push({ id: "oasis", x: this.oasis.x, z: this.oasis.z, r: 18 });
    }
  }

  // nearest point on the river: distance, the tangent there, and which side
  // (side > 0 = the desert bank, < 0 = the forest bank)
  riverInfo(x, z) {
    let best = null, bd = 1e18;
    for (const s of this.seg) {
      let t = ((x - s.ax) * s.tx + (z - s.az) * s.tz);
      t = Math.max(0, Math.min(s.len, t));
      const px = s.ax + s.tx * t, pz = s.az + s.tz * t;
      const d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
      if (d2 < bd) { bd = d2; best = { s, t, px, pz }; }
    }
    const { s, px, pz } = best;
    const ox = x - px, oz = z - pz;
    const cross = s.tx * oz - s.tz * ox;
    return { d: Math.sqrt(bd), side: cross >= 0 ? 1 : -1, tx: s.tx, tz: s.tz, px, pz };
  }
  riverDist(x, z) { return this.riverInfo(x, z).d; }
  inRiver(x, z) { return this.riverInfo(x, z).d < D().river.halfW; }
  // the desert: the river's south-west bank, inside the world's edge
  inDesertL(x, z) { return this.inDesert(x, z, CFG.world.laySquare); }   /* update 95: the desert as every seeded placement saw it (their boxes reach 330 m past the edge) */
  inDesert(x, z, edge) {
    const sq = (edge || CFG.world.square) - 1;
    if (Math.abs(x) > sq || Math.abs(z) > sq) return false;
    const R = this.riverInfo(x, z);
    return R.side > 0 && R.d >= D().river.halfW;
  }
  // on a bridge deck: |along the river| < hw, |across| < half
  bridgeAt(x, z) {
    for (const b of this.bridges) {
      const ox = x - b.x, oz = z - b.z;
      const along = ox * b.tx + oz * b.tz, across = ox * b.nx + oz * b.nz;
      if (Math.abs(along) < b.hw && Math.abs(across) < b.half) return { b, along, across };
    }
    return null;
  }
  inOasisWater(x, z) { return Math.hypot(x - this.oasis.x, z - this.oasis.z) < this.oasis.r; }
  // update 37: the deck's height across the river — a hump, deckY at both ends, deckY + arch in the middle
  deckY(across, b) {
    // update 38: a hump from ground level at one end to ground level at the other
    // update 39: the desert end (across > 0) meets the SAND's height, not a flat 0.03
    const B = D().bridge, half = D().river.halfW + B.overhang;
    const u = Math.max(-1, Math.min(1, across / half));
    const end0 = B.endY ?? 0.03, end1 = (b && b.endD !== undefined) ? b.endD : end0, mid = B.deckY + (B.arch || 0);
    const base = end0 + (end1 - end0) * (u + 1) / 2;
    return base + (mid - base) * (1 - u * u);
  }
  // update 39: the sand as BASE ground for World.groundHeight — walking off a bridge end, you
  // stand on the dune, you never slide under it (0 off the sand, on a deck, or in the forest)
  baseH(x, z) {
    if (!this.inDesert(x, z) || this.bridgeAt(x, z)) return 0;
    return this.duneH(x, z);   // update 79: the bowl itself
  }
  // shade: the tent (also a safe zone) and the palm's crown
  inTentZone(x, z) { return Math.hypot(x - this.tent.x, z - this.tent.z) < D().tent.zoneR; }
  inPalmShade(x, z) { return Math.hypot(x - this.palm.x, z - this.palm.z) < D().oasis.shadeR; }
  inShade(x, z) { return this.inTentZone(x, z) || this.inPalmShade(x, z); }

  // the dunes: rolling ridges 2-5 m high that flatten toward the water and the oasis
  duneH(x, z) {
    const C = D().dune;
    const rd = this.riverDist(x, z) - D().river.halfW;
    const fade = Math.max(0, Math.min(1, rd / C.fadeIn));
    const f = fade * fade * (3 - 2 * fade);
    const od = Math.hypot(x - this.oasis.x, z - this.oasis.z) - this.oasis.r - 4;
    const of = Math.max(0, Math.min(1, od / 24));
    const ridges =
      C.a1 * (0.5 + 0.5 * Math.sin(0.021 * x + 1.3 * Math.sin(0.009 * z + 1.1))) +
      C.a2 * (0.5 + 0.5 * Math.sin(0.017 * z + 0.9 * Math.sin(0.011 * x + 0.4))) +
      C.a3 * (0.5 + 0.5 * Math.sin(0.045 * (x + z) + 0.7 * Math.sin(0.02 * (x - z)))) +
      C.a4 * (0.5 + 0.5 * Math.sin(0.09 * x + 0.6 * Math.sin(0.05 * z + 2.0))) +
      C.a5 * (0.5 + 0.5 * Math.sin(0.14 * z + 0.05 * x + 0.5 * Math.sin(0.06 * x - 0.8)));
    // update 79: the oasis is a bowl in the sand - the dunes dip to oasis.depth under its water
    { const O = this.oasis, d = Math.hypot(x - O.x, z - O.z), R = O.r + 1.2; if (d < R) { const u = d / R; return C.base - (D().oasis.depth || 1.5) * (1 - u * u); } }
    return C.base + ridges * f * of * of * cityFlatten(x, z) - cityLakeDip(x, z);   // update 39: level around the city, a bowl for its lake
  }
  // a candidate for World.groundHeight
  groundCand(x, z, cands) {
    const br = this.bridgeAt(x, z);
    if (br) { cands.push(this.deckY(br.across, br.b)); return; }   // update 37: the arch
    if (!this.inDesert(x, z)) return;
    if (this.inOasisWater(x, z)) { cands.push(D().dune.base - 0.25); return; }
    cands.push(this.duneH(x, z));
  }
  // the dune crest test the sight-hunter uses: is the straight line between two
  // heads cut by the sand in between?
  crestBlocked(ax, az, ay, bx, bz, by) {
    const n = 7;
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      if (!this.inDesert(x, z)) continue;
      if (this.duneH(x, z) > ay + (by - ay) * t - 0.2) return true;
    }
    return false;
  }
  // nothing walks in the river: pushed out to the bank on its own side, unless it is on a bridge
  collide(x, z, r, y) {
    // update 37: the rails are SOLID walls along both sides of every bridge. In the
    // rail band you are pushed back to whichever side you came from, so the deck
    // can only be entered from its two ends; on the deck the river below does not count.
    const B = D().bridge;
    for (const b of this.bridges) {
      const ox = x - b.x, oz = z - b.z;
      const along = ox * b.tx + oz * b.tz, across = ox * b.nx + oz * b.nz;
      if (Math.abs(across) >= b.half + 0.2) continue;
      const a = Math.abs(along), sgn = along < 0 ? -1 : 1;
      const inner = b.hw - r - 0.05, outer = b.hw + (B.railT || 0.5) + r;
      if (a > inner && a < outer) {
        const t = a < b.hw ? inner : outer;
        x = b.x + b.tx * (sgn * t) + b.nx * across;
        z = b.z + b.tz * (sgn * t) + b.nz * across;
      }
      if (Math.abs(along) <= inner + 1e-6 && Math.abs(across) < b.half) return { x, z };
    }
    const R = this.riverInfo(x, z);
    const min = D().river.halfW + r + 0.3;
    if (R.d < min) {
      // but never off the end of a bridge: someone stepping off the deck lands on the bank
      const nx = R.side >= 0 ? -R.tz : R.tz, nz = R.side >= 0 ? R.tx : -R.tx;
      x = R.px + nx * min; z = R.pz + nz * min;
    }
    return { x, z };
  }

  // ---------- build ----------
  build(assets, scene, rng) {
    const C = D(), W = CFG.world;
    const w = this.world;
    // --- the sand: a heightfield over the south-west, hidden where the forest is
    const X0 = -W.laySquare - (C.edgePad || 4), X1 = C.padX1 || C.bounds.x1, Z0 = C.bounds.z0, Z1 = W.laySquare + (C.edgePad || 4);   /* update 91: east past the gorge */   // update 38: 260 m past the edge
    const nx = Math.ceil((X1 - X0) / 4), nz = Math.ceil((Z1 - Z0) / 4);
    const EDZ = C.eastDunesZ ? C.eastDunesZ + (W.square - W.sq99) : 0;   /* update 100: Skull Valley's ground runs on south to the new edge; the dunes on both banks begin where it ends */
    const geo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, nx, nz);
    geo.rotateX(-Math.PI / 2);
    geo.translate((X0 + X1) / 2, 0, (Z0 + Z1) / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const R = this.riverInfo(x, z);
      let y;
      if (R.side > 0 && R.d >= C.river.halfW) y = this.duneH(x, z);
      else if (R.side > 0) y = C.dune.base - 0.1 - (C.river.halfW - R.d) * 0.12;   // the bank slopes into the water
      else y = EDZ && z > EDZ ? (R.d >= C.river.halfW ? this.duneH(x, z) : C.dune.base - 0.1 - (C.river.halfW - R.d) * 0.12) : -3;   // the forest side: under the grass; update 91: south of the range it is dunes on both banks
      // update 40: under the mountain the sand drops away — the cavern floor is its own ground (no sand layer through the city)
      if (Math.hypot(x - CFG.eternius.cx, z - CFG.eternius.cz) < CFG.eternius.mountainR - 2) y = -40;
      pos.setY(i, y);
    }
    geo.computeVertexNormals();
    // update 57: no sand under the glass ring - the triangles inside the light shaft are dropped (the -40 m sand layer
    // was what you saw looking down through the glass instead of the park)
    { const idx = geo.index; if (idx) { const keep = [], cxm = CFG.eternius.cx, czm = CFG.eternius.cz, hole = Math.max(CFG.eternius.lower.shaftR + 9, (CFG.eternius.lower.shaftR2 || 0) * 0.7); for (let i = 0; i < idx.count; i += 3) { let inside = false; for (let k = 0; k < 3; k++) { const j = idx.getX(i + k); if (Math.hypot(pos.getX(j) - cxm, pos.getZ(j) - czm) < hole) { inside = true; break; } } if (!inside) keep.push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)); } geo.setIndex(keep); } }
    const sandMat = w.mat("t_sand", 60, 60, 0xc9a25a);
    if (sandMat.map) { sandMat.map.repeat.set((X1 - X0) / 9, (Z1 - Z0) / 9); }
    const sand = new THREE.Mesh(geo, sandMat);
    sand.receiveShadow = true;
    scene.add(sand);
    /* update 95: the river runs on north-west past the sand's box (north of z = 150): the desert's last corner at the west edge had no sand at all -
       you walked one to four metres in the air there. The new ring makes that corner larger, so it gets a strip of sand of its own, on the big
       field's own lattice: the two meet vertex for vertex along z = 150. */
    { const dx = (X1 - X0) / nx, dz = 4, i0 = Math.max(0, Math.floor((-W.sq99 - 60 - X0) / dx)), i1 = Math.ceil((-1150 - X0) / dx), rows = 64, cols = i1 - i0, pv = [], uvs = [], ind = [], des = [];
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const x = X0 + (i0 + i) * dx, z = Z0 - j * dz, R = this.riverInfo(x, z), on = R.side > 0; des.push(on ? 1 : 0); pv.push(x, on ? (R.d >= C.river.halfW ? this.duneH(x, z) : C.dune.base - 0.1 - (C.river.halfW - R.d) * 0.12) : -3, z); uvs.push((x - X0) / (X1 - X0), 1 - (z - Z0) / (Z1 - Z0)); }
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + 1, c2 = a + cols + 1, d2 = c2 + 1; if (!(des[a] || des[b] || des[c2] || des[d2])) continue; ind.push(a, b, c2, b, d2, c2); }
      const g2 = new THREE.BufferGeometry(); g2.setAttribute("position", new THREE.Float32BufferAttribute(pv, 3)); g2.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); g2.setIndex(ind); g2.computeVertexNormals();
      const s2 = new THREE.Mesh(g2, sandMat); s2.receiveShadow = true; scene.add(s2); }
    /* update 100: the square grew a fifth (1468 -> 1762 m). The sand runs on to the new west and south edges and 260 m past them into the
       mist, as it did, and the corner north of z = 150 follows the river on to the north-west. All of it lies on the big field's own lattice
       lines, so it meets the old sand vertex for vertex; it is built in pieces of 80 cells, so what is out of sight is not drawn. One set of
       heights and normals serves every piece: no line in the light where two meet. */
    { const GR = W.square - W.sq99; if (GR > 0) {
      const dx = (X1 - X0) / nx, dzo = (Z1 - Z0) / nz, iW = -Math.ceil((GR + 2) / dx), jS = nz + Math.ceil((GR + 2) / dzo), jN = Math.ceil((GR + 330) / 4), i95 = Math.max(0, Math.floor((-W.sq99 - 60 - X0) / dx));
      const zOf = (j) => (j >= 0 ? Z0 + j * dzo : Z0 + j * 4), xOf = (i) => X0 + i * dx;
      const LI = iW - 1, LJ = -jN - 1, NI = nx - iW + 3, NJ = jS + jN + 3, HC = new Float32Array(NI * NJ).fill(NaN), ON = new Uint8Array(NI * NJ);
      const hAt = (i, j) => { const k = (j - LJ) * NI + (i - LI); let v = HC[k]; if (v === v) return v; const x = xOf(i), z = zOf(j), Rv = this.riverInfo(x, z);
        if (Rv.side > 0 || (EDZ && z > EDZ)) { ON[k] = 1; v = Rv.d >= C.river.halfW ? this.duneH(x, z) : C.dune.base - 0.1 - (C.river.halfW - Rv.d) * 0.12; } else v = -3;
        return (HC[k] = v); };
      const piece = (i0, i1, j0, j1) => {
        const cols = i1 - i0, rows = j1 - j0, pv = new Float32Array((cols + 1) * (rows + 1) * 3), nv = new Float32Array((cols + 1) * (rows + 1) * 3), uvs = new Float32Array((cols + 1) * (rows + 1) * 2), on = new Uint8Array((cols + 1) * (rows + 1)), ind = [];
        let lo = 1e9, hi = -1e9;
        for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const gi = i0 + i, gj = j0 + j, k = j * (cols + 1) + i, x = xOf(gi), z = zOf(gj), y = hAt(gi, gj);
          pv[k * 3] = x; pv[k * 3 + 1] = y; pv[k * 3 + 2] = z; on[k] = ON[(gj - LJ) * NI + (gi - LI)]; uvs[k * 2] = (x - X0) / (X1 - X0); uvs[k * 2 + 1] = 1 - (z - Z0) / (Z1 - Z0); if (y < lo) lo = y; if (y > hi) hi = y;
          const sx = (hAt(gi + 1, gj) - hAt(gi - 1, gj)) / (2 * dx), sz = (hAt(gi, gj + 1) - hAt(gi, gj - 1)) / (zOf(gj + 1) - zOf(gj - 1)), l = Math.hypot(sx, 1, sz); nv[k * 3] = -sx / l; nv[k * 3 + 1] = 1 / l; nv[k * 3 + 2] = -sz / l; }
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a2 = j * (cols + 1) + i, b2 = a2 + 1, c2 = a2 + cols + 1, d2 = c2 + 1; if (!(on[a2] || on[b2] || on[c2] || on[d2])) continue; ind.push(a2, c2, b2, b2, c2, d2); }
        if (!ind.length) return;
        const g3 = new THREE.BufferGeometry(); g3.setAttribute("position", new THREE.BufferAttribute(pv, 3)); g3.setAttribute("normal", new THREE.BufferAttribute(nv, 3)); g3.setAttribute("uv", new THREE.BufferAttribute(uvs, 2)); g3.setIndex(ind);
        const ax = xOf(i0), bx = xOf(i1), az = Math.min(zOf(j0), zOf(j1)), bz = Math.max(zOf(j0), zOf(j1)); g3.boundingSphere = new THREE.Sphere(new THREE.Vector3((ax + bx) / 2, (lo + hi) / 2, (az + bz) / 2), Math.hypot(bx - ax, hi - lo, bz - az) / 2 + 0.5);
        const m3 = new THREE.Mesh(g3, sandMat); m3.receiveShadow = true; scene.add(m3); (this.sandRing100 ||= []).push(m3);
      };
      const CH = 80, block = (i0, i1, j0, j1) => { for (let j = j0; j < j1; j += CH) for (let i = i0; i < i1; i += CH) piece(i, Math.min(i1, i + CH), j, Math.min(j1, j + CH)); };
      block(iW, 0, 0, jS);        /* west of the old field */
      block(0, nx, nz, jS);       /* south of it */
      block(iW, i95, -jN, 0);     /* the corner north of it, west of the strip of update 95 */
    } }
    // --- the river: a dark bed, the water, a sand beach on the forest bank
    const ribbon = (inner, outer, y, mat, sideOnly = 0, uvLen = 12) => {
      const g = new THREE.BufferGeometry();
      const v = [], idx = [], uv = [];
      for (let i = 0; i < this.pts.length; i++) {
        const s = this.seg[Math.min(i, this.seg.length - 1)];
        const nx2 = -s.tz, nz2 = s.tx;   // toward the desert
        const [px, pz] = this.pts[i];
        const a = sideOnly ? sideOnly : -1, b = sideOnly ? sideOnly : 1;
        v.push(px + nx2 * inner * a, y, pz + nz2 * inner * a, px + nx2 * outer * b, y, pz + nz2 * outer * b);
        // update 37: real UVs — one tile per uvLen metres along the river, the width in the same scale
        const u = (i < this.seg.length ? s.s0 : this.length) / uvLen;
        uv.push(u, 0, u, (Math.abs(inner * a - outer * b)) / uvLen);
        // update 37: counter-clockwise seen from above — the old winding was back-facing, and a
        // double-sided material flips the normal on a back face, so the water was lit from below (black)
        if (i) { const k = (i - 1) * 2; if (sideOnly < 0) idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); else idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }   // a one-sided strip lists its pair the other way round
      }
      g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      // flat water and beds face the sky whatever the winding of the strip
      const nrm = new Float32Array(v.length); for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
      g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
      const m = new THREE.Mesh(g, mat);
      m.material.side = THREE.FrontSide;
      scene.add(m);
      return m;
    };
    const HW = C.river.halfW;
    // update 80: the river bed and the forest bank are ONE soil surface following riverProfileY - mud under the water,
    // a bank climbing to the forest floor (the old flat bed floated over the grass, and the grass showed through the water)
    { const offs = []; for (let o = -(HW + C.river.beach + 1.5); o <= HW + 1.0; o += 1.0) offs.push(o); if (offs[offs.length - 1] < HW + 1.0) offs.push(HW + 1.0);
      const M = offs.length, g = new THREE.BufferGeometry(), v = [], uv = [], idx = [];
      for (let i = 0; i < this.pts.length; i++) {
        const sg = this.seg[Math.min(i, this.seg.length - 1)], nx2 = -sg.tz, nz2 = sg.tx, [px, pz] = this.pts[i], u = (i < this.seg.length ? sg.s0 : this.length) / 8;
        const bx = px - nx2 * (HW + 4), bz = pz - nz2 * (HW + 4), valley = skullBank101(bx, bz);   /* update 101: along Skull Valley the soil ends UNDER the water's edge (a hand inside it) - the valley's bank is its own sand (the soil lay on top of it there, a dry brown strip with leaves) */
        for (let j = 0; j < M; j++) { const o = valley ? Math.max(offs[j], -(HW - 0.25)) : offs[j]; v.push(px + nx2 * o, riverProfileY(Math.abs(o)) + 0.04, pz + nz2 * o); uv.push(u, o / 8); }
        if (i) for (let j = 0; j < M - 1; j++) { const a = (i - 1) * M + j, b = a + 1, c = i * M + j, d = c + 1; idx.push(a, b, c, b, d, c); }
      }
      g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const soilMat = w.mat("t_soil", 1, 1, 0x4a3d2e); soilMat.side = THREE.DoubleSide;
      const soil = new THREE.Mesh(g, soilMat); soil.receiveShadow = true; scene.add(soil); }
    // update 37: water that reads as water — the flowing texture, its normal map, a pale tint over the dark bed
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x9fc6ce, transparent: true, opacity: 0.8, roughness: 0.08, metalness: 0.12, emissive: 0x0c2a32 });
    if (assets.tex.t_water) {
      const t = assets.tex.t_water.clone();
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1); t.needsUpdate = true;
      waterMat.map = t; waterMat.color.setHex(0xffffff);
      this.waterTex = t;
      if (assets.texN && assets.texN.t_water) {
        const n = assets.texN.t_water.clone(); n.wrapS = n.wrapT = THREE.RepeatWrapping; n.repeat.set(1, 1); n.needsUpdate = true;
        waterMat.normalMap = n; waterMat.normalScale.set(0.7, 0.7); this.waterTexN = n;
      }
    }
    this.water = ribbon(HW, HW, C.river.waterY, waterMat, 0, 10);
    // the forest bank: a strip of river sand on the far side (the desert side IS sand) — update 37: its own texture
    // (update 80: the forest-bank sand strip is gone - the soil surface above is the bank now)
    // --- the bridges (update 37): arched plank decks that rise in the middle, solid
    // plank rails along both sides (you step on only at the ends), piers up to the deck
    const plankMat0 = w.mat("t_woodplank", 1, 6, 0x6e5636);
    const railMat0 = new THREE.MeshStandardMaterial({ color: 0x5a4630, roughness: 1 });
    const railPlank0 = w.mat("t_woodplank", 3, 1, 0x6e5636);
    this.bridgeMeshes = [];
    // update 81: the BONE BRIDGE - the same deck in pale bone, rib hoops arching over it
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xd9d2bf, roughness: 0.95 }), boneRail = new THREE.MeshStandardMaterial({ color: 0xc9c1aa, roughness: 0.9 });
    for (const b of this.bridges) {
      const g = new THREE.Group();
      const deckW = b.hw * 2, N = 16, L = b.half * 2 + 2;
      const plankMat = b.bone ? boneMat : plankMat0, railMat = b.bone ? boneRail : railMat0, railPlank = b.bone ? boneMat : railPlank0;
      if (b.bone) {   // update 91: a bridge MADE of bones (the user: "a wooden bridge shape with bone texture... make a bridge actually made of bones")
        // the walk is the same arch (deckY), so the physics and the rails' colliders are untouched. What is drawn: a keel of
        // vertebrae under it, thigh bones laid side by side across it for a deck, bone posts and a bone rail either side,
        // ribs arching over the way, crossed femurs for piers, skulls at the four corners.
        const items = [], M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1); let sd = 17; const rnd = () => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; };
        const put = (geo, x, y, z, rx, ry, rz) => { e.set(rx, ry, rz); q.setFromEuler(e); items.push([geo, M4.clone().compose(new THREE.Vector3(x, y, z), q, one)]); };
        const dY = (z) => this.deckY(z, b), hw = b.hw;
        const plank = [boneGeo(deckW + 0.5, 0.125, 5), boneGeo(deckW + 0.2, 0.14, 5), boneGeo(deckW + 0.7, 0.115, 5)];
        for (let z = -L / 2 + 0.15, k = 0; z < L / 2; z += 0.255, k++) put(plank[k % 3], (rnd() - 0.5) * 0.18, dY(z) - 0.15, z, 0, (rnd() - 0.5) * 0.07, Math.PI / 2);
        const post = boneGeo(1.5, 0.085, 5);
        for (const sgn of [-1, 1]) {
          for (let z = -L / 2 + 0.4; z < L / 2; z += 1.15) put(post, sgn * (hw - 0.06), dY(z) + 0.6, z, (rnd() - 0.5) * 0.12, 0, (rnd() - 0.5) * 0.12);
          for (let z0 = -L / 2 + 0.2; z0 < L / 2 - 0.5; z0 += 2.3) { const z1 = Math.min(L / 2 - 0.2, z0 + 2.3), y0 = dY(z0), y1 = dY(z1), len = Math.hypot(z1 - z0, y1 - y0); for (const [h, r] of [[1.22, 0.09], [0.68, 0.07]]) put(boneGeo(len + 0.35, r, 5), sgn * (hw - 0.06), (y0 + y1) / 2 + h, (z0 + z1) / 2, Math.atan2(z1 - z0, y1 - y0), 0, 0); }
        }
        const hoop = ribGeo(deckW + 1.1, 3.4, 0.13, 12);
        for (let z = -L / 2 + 1.4; z < L / 2 - 0.8; z += 3.1) { const m = new THREE.Matrix4().makeTranslation(-(deckW + 1.1) / 2, dY(z) - 0.35, z); items.push([hoop, m]); }
        for (const k of [-1, 0, 1]) { const pz = k * (L / 3.2), top = dY(pz) - 1.1, H = top - C.river.bedY + 0.5, pier = boneGeo(H + 0.5, 0.26, 7); for (const sgn of [-1, 1]) put(pier, sgn * 0.75, (top + C.river.bedY) / 2 - 0.1, pz + sgn * 0.2, 0, 0, sgn * 0.2); }
        const kp = []; for (let z = -L / 2 + 0.3; z <= L / 2 - 0.2; z += 2.5) kp.push([0, dY(z) - 1.7, z]);
        items.push([spineChain(kp, 0.42, 0.42), new THREE.Matrix4()]);
        const mesh = new THREE.Mesh(mergeAt(items), boneMat); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh);
        /* two tall ribs crossed over each end, like tusks, mark the way on */
        { const tusk = ribGeo(deckW + 2.6, 5.2, 0.2, 12); for (const szn of [-1, 1]) { const m = new THREE.Mesh(tusk, boneMat); m.position.set(-(deckW + 2.6) / 2, dY(szn * (L / 2 - 0.2)) - 0.5, szn * (L / 2 - 0.1)); g.add(m); } }
      }
      for (let i = 0; i < N && !b.bone; i++) {
        const z0 = -L / 2 + (L / N) * i, z1 = z0 + L / N;
        const y0 = this.deckY(z0, b) - 0.11, y1 = this.deckY(z1, b) - 0.11;
        const len = Math.hypot(z1 - z0, y1 - y0);
        const tilt = -Math.atan2(y1 - y0, z1 - z0);
        const seg = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.22, len + 0.05), plankMat);
        seg.position.set(0, (y0 + y1) / 2, (z0 + z1) / 2); seg.rotation.x = tilt;
        g.add(seg);
        for (const sgn of [-1, 1]) {
          const wall = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, len + 0.05), railPlank);
          wall.position.set(sgn * (b.hw - 0.07), (y0 + y1) / 2 + 0.62, (z0 + z1) / 2); wall.rotation.x = tilt;
          g.add(wall);
          if (i % 2 === 0) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.25, 0.18), railMat);
            post.position.set(sgn * (b.hw - 0.07), y0 + 0.62, z0);
            g.add(post);
          }
        }
      }
      for (const k of b.bone ? [] : [-1, 0, 1]) {
        const pz = k * (L / 3.2), top = this.deckY(pz, b) - 0.1;
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.6, top - C.river.bedY + 0.2, 0.6), railMat);
        pier.position.set(0, (top + C.river.bedY) / 2 - 0.1, pz);
        g.add(pier);
      }
      g.position.set(b.x, 0, b.z);
      g.rotation.y = Math.atan2(b.nx, b.nz);   // the deck's long axis runs across the river
      scene.add(g);
      this.bridgeMeshes.push(g); if (b.bone) this.boneBridge = g;   // update 82
    }
    // --- the oasis: a small pool and one palm
    {
      const O = this.oasis;
      // update 79: no bed disc - the sand itself bowls down under the water (duneH); the pool sits just under the rim
      const pool = new THREE.Mesh(new THREE.CircleGeometry(O.r + 0.3, 48), waterMat);
      pool.rotation.x = -Math.PI / 2; pool.position.set(O.x, C.dune.base - 0.16, O.z);
      scene.add(pool);
      const pa = assets.glb.palm;
      const py = this.duneH(this.palm.x, this.palm.z);
      if (pa) {
        const m = pa.model.clone();
        m.position.set(this.palm.x, py - 0.05, this.palm.z);
        m.rotation.y = rng() * Math.PI * 2;
        scene.add(m);
      } else {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 7, 8), new THREE.MeshStandardMaterial({ color: 0x6e5636, roughness: 1 }));
        trunk.position.set(this.palm.x, py + 3.5, this.palm.z);
        const crown = new THREE.Mesh(new THREE.SphereGeometry(3.2, 10, 8), new THREE.MeshStandardMaterial({ color: 0x4d6a34, roughness: 1 }));
        crown.position.set(this.palm.x, py + 7.4, this.palm.z); crown.scale.y = 0.45;
        scene.add(trunk, crown);
      }
      w.addTree(this.palm.x, this.palm.z, 0.5);   // a trunk to walk round — and to cut branches from
      w.occluders.push({ x: this.palm.x, z: this.palm.z, r: 0.6 });
      w.palmTree = { x: this.palm.x, z: this.palm.z };
      // update 37: the palm's shadow on the sand — exactly the circle where thirst freezes
      {
        const cnv = document.createElement("canvas"); cnv.width = cnv.height = 256;
        const cx2 = cnv.getContext("2d");
        const grd = cx2.createRadialGradient(128, 128, 16, 128, 128, 126);
        grd.addColorStop(0, "rgba(0,0,0,0.6)"); grd.addColorStop(0.72, "rgba(0,0,0,0.5)"); grd.addColorStop(1, "rgba(0,0,0,0)");
        cx2.fillStyle = grd; cx2.beginPath(); cx2.arc(128, 128, 126, 0, Math.PI * 2); cx2.fill();
        cx2.fillStyle = "rgba(0,0,0,0.5)";
        for (let i = 0; i < 11; i++) {
          cx2.save(); cx2.translate(128, 128); cx2.rotate(i / 11 * Math.PI * 2 + 0.3);
          cx2.beginPath(); cx2.ellipse(72, 0, 56, 12, 0, 0, Math.PI * 2); cx2.fill(); cx2.restore();
        }
        const st = new THREE.CanvasTexture(cnv);
        const sh = new THREE.Mesh(new THREE.PlaneGeometry(C.oasis.shadeR * 2.2, C.oasis.shadeR * 2.2),
          new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
        sh.rotation.x = -Math.PI / 2;
        sh.position.set(this.palm.x, py + 0.08, this.palm.z);
        scene.add(sh);
      }
    }
    // --- cacti: seeded, spread out, clear of the river, the oasis and the tent
    {
      const ca = assets.glb.cactus;
      let guard = 0;
      while (this.cacti.length < C.cactusCount && guard++ < 40000) {
        let x = X0 + 10 + rng() * (X1 - X0 - 20), z = Z0 + 10 + rng() * (Z1 - Z0 - 20);
        if (!this.inDesertL(x, z) || this.riverDist(x, z) < 30) continue;
        if (Math.hypot(x - this.oasis.x, z - this.oasis.z) < 26) continue;
        if (Math.hypot(x - this.tent.x, z - this.tent.z) < 22) continue;
        if (cityFlatten0(x, z) < 1) continue;   // update 39: not in the city
        if (this.cacti.some((q) => Math.hypot(q.sx - x, q.sz - z) < C.cactusSpacing)) continue;
        const sx = x, sz = z, mv = cityMoved101(x, z);   /* update 101: a cactus on the spot the city now takes stands on the spot it left, the same step away (sx, sz: where the dice put it - what every later roll still measures from) */
        if (mv) { [x, z] = mv; }
        const y = this.duneH(x, z);
        let mesh;
        if (ca) { mesh = ca.model.clone(); }
        else {
          mesh = new THREE.Group();
          const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 3.6, 8), new THREE.MeshStandardMaterial({ color: 0x5f7a45, roughness: 1 }));
          m.position.y = 1.8; mesh.add(m);
        }
        mesh.position.set(x, y - 0.05, z);
        mesh.rotation.y = rng() * Math.PI * 2;
        scene.add(mesh);
        w.addTree(x, z, 0.45);                       // solid, like a trunk
        w.occluders.push({ x, z, r: 0.9 });          // and it hides you from the sight-hunter
        this.cacti.push({ x, z, y, mesh, sx, sz });
      }
    }
    // --- Idris's tent, his bedroll and the man himself
    {
      const T = this.tent, ta = assets.glb.tent;
      const ty = this.duneH(T.x, T.z);
      if (ta) {
        const m = ta.model.clone();
        m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.color = new THREE.Color(0xc8b48a); } });
        m.position.set(T.x, ty + 0.02, T.z);
        m.rotation.y = T.yaw + Math.PI / 2;
        scene.add(m);
      } else {
        const m = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.7, 4), new THREE.MeshStandardMaterial({ color: 0xc8b48a, roughness: 1 }));
        m.position.set(T.x, ty + 0.85, T.z); scene.add(m);
      }
      // the bedroll lies inside; the man stands by the flap, facing the bridge
      const fx = Math.sin(T.yaw), fz = Math.cos(T.yaw);
      const ba = assets.glb.bedroll;
      const bx = T.x - fx * 0.2, bz = T.z - fz * 0.2;
      if (ba) { const m = ba.model.clone(); m.position.set(bx, ty + 0.02, bz); m.rotation.y = T.yaw; scene.add(m); }
      this.bed = { x: bx, z: bz, y: ty };
      const nx2 = T.x + fx * 2.2 + fz * 1.4, nz2 = T.z + fz * 2.2 - fx * 1.4;
      const na = assets.glb.nomad;
      if (na) {
        const m = na.anims && na.anims.length ? skeletonClone(na.model) : na.model.clone();
        m.position.set(nx2, this.duneH(nx2, nz2), nz2);
        m.rotation.y = T.yaw;
        if (na.anims && na.anims.length) m.userData.anim = new ClipAnimator(m, na.anims);
        scene.add(m);
        this.nomad = m;
      } else {
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.1, 4, 8), new THREE.MeshStandardMaterial({ color: 0xb09a70, roughness: 1 }));
        m.position.set(nx2, this.duneH(nx2, nz2) + 0.85, nz2); scene.add(m); this.nomad = m;
      }
      this.nomadPos = { x: nx2, z: nz2 };
    }
    // --- treasure chests: rarer than the forest's, same loot rules (world.buildChests reads them)
    {
      let guard = 0;
      const spots = [];
      // update 37: the first eight anywhere the old desert was, six more only in the part the map grew
      const oldSq = C.oldSquare || 763;   // update 38: the u36 desert is the 'old' part
      while (spots.length < C.chestCount + (C.chestCountNew || 0) && guard++ < 80000) {
        const x = X0 + 12 + rng() * (X1 - X0 - 24), z = Z0 + 12 + rng() * (Z1 - Z0 - 24);
        const outer = Math.abs(x) > oldSq || Math.abs(z) > oldSq;
        if (spots.length < C.chestCount ? outer : !outer) continue;
        if (!this.inDesertL(x, z) || this.riverDist(x, z) < 26) continue;
        if (Math.hypot(x - this.oasis.x, z - this.oasis.z) < 22) continue;
        if (Math.hypot(x - this.tent.x, z - this.tent.z) < 18) continue;
        if (cityFlatten0(x, z) < 1) continue;   // update 39
        if (spots.some(([qx, qz]) => Math.hypot(qx - x, qz - z) < C.chestSpacing)) continue;
        if (this.cacti.some((q) => Math.hypot(q.sx - x, q.sz - z) < 6)) continue;
        spots.push([x, z]);
      }
      for (const sp of spots) { const mv = cityMoved101(sp[0], sp[1]); if (mv) { sp[0] = mv[0]; sp[1] = mv[1]; this.chestsMoved101 = (this.chestsMoved101 || 0) + 1; } }   /* update 101: as the cacti */
      this.chestSpots = spots.map(([x, z]) => [x, z, false, this.duneH(x, z)]);
    }
  }
  // where the hunters are born: remotus within the river band, altai deeper in
  spawnsFor(kind, count, rng) {
    const C = CFG[kind], W = CFG.world, out = [];
    let guard = 0;
    while (out.length < count && guard++ < 40000) {
      const x = -W.laySquare + 20 + rng() * (D().bounds.x1 + W.laySquare - 40), z = D().bounds.z0 + 10 + rng() * (W.laySquare - D().bounds.z0 - 20);
      if (!this.inDesertL(x, z)) continue;
      const rd = this.riverDist(x, z);
      if (kind === "remotus" ? (rd < 28 || rd > C.riverBand) : rd < C.riverMin) continue;
      if (Math.hypot(x - this.tent.x, z - this.tent.z) < 45) continue;
      if (Math.hypot(x - this.oasis.x, z - this.oasis.z) < 30) continue;
      if (cityFlatten0(x, z) < 1) continue;   // update 39: no hunter is born in the city
      if (out.some(([qx, qz]) => Math.hypot(qx - x, qz - z) < 40)) continue;
      out.push([x, z]);
    }
    return out;
  }
  /* update 101 (prompt 41c: "spread them around the entire desert so you're not getting chased too easily but you also have to be
     careful no matter where you are"): n home grounds spread evenly over the WHOLE desert as it now is, the grown ring included.
     A few thousand points of open sand, own dice; n of them chosen farthest apart, then each pulled to the middle of the sand
     nearest to it and the split made again, twelve times - which leaves every home about as far from its neighbours as any other.
     Open sand: not by the river, the tent, the oasis, the city or a named place. */
  homes101(n, seed) {
    const W = CFG.world, Q = W.square, ET = CFG.eternius; let sd = seed >>> 0;
    const rnd = () => { sd = (sd + 0x6D2B79F5) >>> 0; let t = sd; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const cand = [];
    for (let guard = 0; cand.length < 2600 && guard < 200000; guard++) {
      const x = -Q + 30 + rnd() * (700 + Q - 30), z = -Q + 30 + rnd() * (2 * Q - 60);
      if (!this.inDesert(x, z) || this.riverDist(x, z) < 34) continue;
      if (Math.hypot(x - this.tent.x, z - this.tent.z) < 60 || Math.hypot(x - this.oasis.x, z - this.oasis.z) < 40) continue;
      if (cityFlatten(x, z) < 1 || Math.hypot(x - ET.cx, z - ET.cz) < ET.mountainR + 90) continue;
      if ((CFG.locations || []).some((L) => !L.late && Math.hypot(x - (L.x0 === undefined ? L.x : L.x0), z - (L.z0 === undefined ? L.z : L.z0)) < (L.r || 12) + 40)) continue;
      cand.push([x, z]);
    }
    if (cand.length < n) return cand;
    let C = [cand[0]];
    while (C.length < n) { let best = 0, bd = -1; for (let i = 0; i < cand.length; i++) { let d = 1e9; for (const q of C) d = Math.min(d, Math.hypot(q[0] - cand[i][0], q[1] - cand[i][1])); if (d > bd) { bd = d; best = i; } } C.push(cand[best]); }
    for (let it = 0; it < 12; it++) {
      const sum = C.map(() => [0, 0, 0]);
      for (const p of cand) { let b = 0, bd = 1e9; for (let i = 0; i < C.length; i++) { const d = Math.hypot(C[i][0] - p[0], C[i][1] - p[1]); if (d < bd) { bd = d; b = i; } } sum[b][0] += p[0]; sum[b][1] += p[1]; sum[b][2]++; }
      C = C.map((q, i) => (sum[i][2] ? [sum[i][0] / sum[i][2], sum[i][1] / sum[i][2]] : q));
    }
    return C.map((q) => { let b = cand[0], bd = 1e9; for (const p of cand) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd) { bd = d; b = p; } } return [b[0], b[1]]; });
  }
  /* update 98: n more hunters of one kind, each on the open sand farthest from every hunter already there - the same rules as
     spawnsFor (its own band by the river, never in the city, the tent, the oasis), and never at a named place */
  spreadSpawns(kind, n, rng, taken) {
    const C = CFG[kind], W = CFG.world, cand = [];
    for (let guard = 0; cand.length < 900 && guard < 60000; guard++) {
      const x = -W.laySquare + 20 + rng() * (D().bounds.x1 + W.laySquare - 40), z = D().bounds.z0 + 10 + rng() * (W.laySquare - D().bounds.z0 - 20);
      if (!this.inDesertL(x, z)) continue;
      const rd = this.riverDist(x, z);
      if (kind === "remotus" ? (rd < 28 || rd > C.riverBand) : rd < C.riverMin) continue;
      if (Math.hypot(x - this.tent.x, z - this.tent.z) < 45 || Math.hypot(x - this.oasis.x, z - this.oasis.z) < 30) continue;
      if (cityFlatten(x, z) < 1) continue;
      if ((CFG.locations || []).some((L) => !L.late && Math.hypot(x - (L.x0 === undefined ? L.x : L.x0), z - (L.z0 === undefined ? L.z : L.z0)) < (L.r || 12) + 40)) continue;
      cand.push([x, z]);
    }
    const out = [], all = taken.slice();
    for (let k = 0; k < n && cand.length; k++) {
      let best = -1, bd = -1;
      for (let i = 0; i < cand.length; i++) { let d = 1e9; for (const [qx, qz] of all) d = Math.min(d, Math.hypot(qx - cand[i][0], qz - cand[i][1])); if (d > bd) { bd = d; best = i; } }
      const p = cand.splice(best, 1)[0]; out.push(p); all.push(p);
    }
    return out;
  }
  // the desert's animated water shares the lake's scroll
  tick(t) { if (this.waterTex) { this.waterTex.offset.x = (t * 0.03) % 1; this.waterTex.offset.y = (t * 0.008) % 1; if (this.waterTexN) this.waterTexN.offset.copy(this.waterTex.offset); } }
}

// ---------- the living part: thirst, the bottle, Idris, the wind ----------
export class DesertSystem {
  constructor(game) {
    this.g = game;
    this.bottle = { water: 0 };        // seconds of water in the one canteen
    this.warned = false;
    this.wind = 0;
    this.inDesert = false;
    this.shade = false;
  }
  get d() { return this.g.world.desert; }
  update(dt) {
    const g = this.g, p = g.player, w = g.world, des = this.d, C = D();
    if (!des) return;
    des.tick(g.time);
    // update 40: inside the mountain the heat is gone — the thirst bar goes with it
    const inD = des.inDesert(p.pos.x, p.pos.z) && !des.bridgeAt(p.pos.x, p.pos.z) && !(g.city && g.city.inMountain(p.pos.x, p.pos.z, p.pos.y));
    const shade = inD && des.inShade(p.pos.x, p.pos.z);
    this.inDesert = inD; this.shade = shade;
    const sun = inD && !shade;
    const has = p.inv.has("water_bottle");
    if (!has) this.bottle.water = 0;
    if (sun) {
      if (has && this.bottle.water > 0) {
        this.bottle.water = Math.max(0, this.bottle.water - dt);
        p.th = Math.min(100, p.th + C.thirst.drinkRate * dt);
      } else {
        p.th = Math.max(0, p.th - (100 / C.thirst.drainTime) * dt);
      }
    }
    p.thirstZero = inD && p.th <= 0;
    // the bar lives only in the desert
    g.ui.thirst(inD ? p.th : null);
    if (inD && p.th < 25 && !this.warned) { this.warned = true; g.ui.toast(STR.thirstWarn); g.audio.sDeny(); }
    if (p.th > 40) this.warned = false;
    // wind: while you are in the desert sun the air moves
    const wantWind = inD ? (shade ? 0.35 : 1) : 0;
    this.wind += (wantWind - this.wind) * Math.min(1, dt * 0.8);
    g.audio.windMix(this.wind);
    // Idris idles by his tent
    if (des.nomad && des.nomad.userData.anim) des.nomad.userData.anim.drive("idle", 0, 0, dt);
    // the drop tint of the bottle's hotbar hint follows its water
  }
  // the hotbar line for the bottle
  bottleHint() {
    const s = Math.ceil(this.bottle.water);
    if (s <= 0) return STR.bottleEmpty;
    const m = Math.floor(s / 60), r = s % 60;
    return STR.bottleFull.replace("%t", `${m}:${r < 10 ? "0" : ""}${r}`);
  }
  fill() {
    const g = this.g;
    const nv = g.potions ? g.potions.fillVials() : 0;   // update 73: every empty vial first
    if (!g.player.inv.has("water_bottle")) { if (nv > 0) return true; g.ui.toast(STR.noBottle); g.audio.sDeny(); return false; }
    this.bottle.water = D().thirst.bottleTime;
    g.audio.sDrink();
    g.ui.toast(STR.bottleFilled);
    g.ui.renderHotbar(g.player.inv);
    return true;
  }
  // a knife swing at a cactus: water for the bottle — or spines in your hand
  cutCactus(c) {
    const g = this.g, p = g.player;
    if (!p.inv.has("water_bottle")) { g.ui.toast(STR.noBottle); g.audio.sDeny(); return; }
    if (g.rng() < D().cactusFailChance) {
      p.damage(D().cactusDmg, "cactus", { x: c.x, z: c.z });
      g.ui.toast(STR.cactusHurt);
      return;
    }
    this.bottle.water = D().thirst.bottleTime;
    g.audio.sDrink();
    g.ui.toast(STR.cactusWater);
    g.ui.renderHotbar(p.inv);
  }
  // near enough to a water source to fill the bottle?
  waterSource(x, z) {
    { const hs = this.g.hidden && this.g.hidden.waterSource(x, z); if (hs) return hs; }   // update 75: the hidden lake, and the fountain by night
    const w = this.g.world, des = this.d;
    if (!des) return null;
    const R = des.riverInfo(x, z);
    if (R.d > D().river.halfW - 1 && R.d < D().river.halfW + 6 && !des.bridgeAt(x, z)) {
      // update 38: the fill point is the water's edge nearest you (the centre line was 12 m out — never in reach)
      const ux = (x - R.px) / (R.d || 1), uz = (z - R.pz) / (R.d || 1), hw = D().river.halfW;
      return { x: R.px + ux * hw, z: R.pz + uz * hw, name: "river" };
    }
    const od = Math.hypot(x - des.oasis.x, z - des.oasis.z);
    if (od > des.oasis.r - 1 && od < des.oasis.r + 3.5) {
      const a = Math.atan2(z - des.oasis.z, x - des.oasis.x);
      return { x: des.oasis.x + Math.cos(a) * des.oasis.r, z: des.oasis.z + Math.sin(a) * des.oasis.r, name: "oasis" };
    }
    if (w.nearShore(x, z)) return { x, z, name: "lake" };
    if (this.g.city) { const cs = this.g.city.waterSource(x, z, this.g.player.pos.y); if (cs) return cs; }   // update 40: the castle lake, the cavern river
    for (const t of w.farmTaps || []) if (Math.hypot(t.x - x, t.z - z) < 2.2) return { x: t.x, z: t.z, y: t.y + 0.9, name: "tap" };
    const F = CFG.farm.fountain;
    if (Math.hypot(F.x - x, F.z - z) < F.r + 1.6) return { x: F.x, z: F.z, name: "fountain" };
    return null;
  }
  interact(consider, p) {
    const g = this.g, des = this.d;
    if (!des) return;
    if (p.inv.has("water_bottle") || p.inv.has("vial")) {   // update 73: empty vials fill here too
      const src = this.waterSource(p.pos.x, p.pos.z);
      if (src) consider(src.x, src.z, src.y ?? p.pos.y, `${p.inv.has("vial") ? STR.brew.fillAll : STR.fillBottle} [${STR.interact}]`, () => this.fill());
    }
    if (des.nomadPos && Math.hypot(des.nomadPos.x - p.pos.x, des.nomadPos.z - p.pos.z) < 4) {
      consider(des.nomadPos.x, des.nomadPos.z, p.pos.y, `${STR.talkToIdris} [${STR.interact}]`, () => this.openIdris());
    }
    if (des.bed && Math.hypot(des.bed.x - p.pos.x, des.bed.z - p.pos.z) < 3) {
      consider(des.bed.x, des.bed.z, des.bed.y, `${STR.sleep} [${STR.interact}]`, () => g.trySleep());
    }
  }
  openIdris() {
    const g = this.g, p = g.player;
    const has = p.inv.has("water_bottle");
    const lines = this.met ? (has ? STR.idrisAgain : STR.idrisLost) : STR.idrisFirst;
    const btns = has ? [["idrisBye", STR.idrisBye]] : [["idrisTake", STR.idrisTake]];
    const s = g.npcPanel(STR.idrisTitle, lines, btns);
    this.met = true;
    const closeIt = () => { g.ui.closeScreen(); g.resume(); };
    if (has) s.querySelector("#idrisBye").addEventListener("click", closeIt);
    else s.querySelector("#idrisTake").addEventListener("click", () => {
      if (!p.inv.add("water_bottle", 1)) g.spawnDrop("water_bottle", 1, p.pos.x, p.pos.z, g.world.groundHeight(p.pos.x, p.pos.z, p.pos.y));
      this.bottle.water = 0;
      g.audio.sPickup();
      g.ui.renderHotbar(p.inv);
      g.ui.toast(STR.bottleGot);
      closeIt();
    });
  }
  // death: the canteen is lost for good — Idris has another
  onPlayerDeath() { this.bottle.water = 0; }

  // ---------- the map ----------
  paint(c, tx, ty, s, mini) {
    const des = this.d, W = CFG.world;
    if (!des) return;
    // the desert: everything on the river's south-west side, out to the corner
    const pts = des.pts;
    c.save();
    c.beginPath();
    c.rect(tx(-W.square), ty(-W.square), 2 * W.square * s, 2 * W.square * s);
    c.clip();
    c.beginPath();
    c.moveTo(tx(pts[0][0]), ty(pts[0][1]));
    for (let i = 1; i < pts.length; i++) c.lineTo(tx(pts[i][0]), ty(pts[i][1]));
    c.lineTo(tx(-W.square - 40), ty(W.square + 40));
    c.closePath();
    c.fillStyle = mini ? "rgba(205,168,96,.75)" : "#cfa95f";
    c.fill();
    // dune shading on the full map
    if (!mini) {
      c.strokeStyle = "rgba(120,88,40,.35)"; c.lineWidth = 1;
      for (let k = 0; k < 40; k++) {
        const x = -W.laySquare + 20 + ((k * 137) % (W.laySquare - 40)), z = 320 + ((k * 89) % (W.laySquare - 340));
        if (!des.inDesert(x, z) || des.riverDist(x, z) < 30) continue;
        c.beginPath(); c.moveTo(tx(x - 14), ty(z + 3)); c.quadraticCurveTo(tx(x), ty(z - 4), tx(x + 14), ty(z + 3)); c.stroke();
      }
    }
    // the river
    c.strokeStyle = mini ? "rgba(120,160,168,.9)" : "#6f9aa3";
    c.lineWidth = Math.max(2, D().river.halfW * 2 * s);
    c.lineCap = "round"; c.lineJoin = "round";
    c.beginPath();
    c.moveTo(tx(pts[0][0]), ty(pts[0][1]));
    for (let i = 1; i < pts.length; i++) c.lineTo(tx(pts[i][0]), ty(pts[i][1]));
    c.stroke();
    // the bridges: short brown bars across it
    c.strokeStyle = "#7a5a34"; c.lineWidth = Math.max(2, 4 * s); c.lineCap = "butt";
    for (const b of des.bridges) {
      c.strokeStyle = b.bone ? "#efe9da" : "#7a5a34";   // update 81: the bone bridge
      c.beginPath();
      c.moveTo(tx(b.x - b.nx * b.half), ty(b.z - b.nz * b.half));
      c.lineTo(tx(b.x + b.nx * b.half), ty(b.z + b.nz * b.half));
      c.stroke();
    }
    // the oasis
    c.beginPath(); c.arc(tx(des.oasis.x), ty(des.oasis.z), Math.max(2, des.oasis.r * s), 0, Math.PI * 2);
    c.fillStyle = mini ? "rgba(120,160,168,.9)" : "#6f9aa3"; c.fill();
    c.restore();
  }
  // glyphs once found
  paintGlyphs(c, tx, ty, s, disc) {
    const des = this.d;
    if (!des) return;
    if (disc.has("tent")) {
      const T = des.tent;
      c.beginPath(); c.moveTo(tx(T.x) - 6, ty(T.z) + 4); c.lineTo(tx(T.x), ty(T.z) - 6); c.lineTo(tx(T.x) + 6, ty(T.z) + 4);
      c.closePath(); c.fillStyle = "#c8b48a"; c.fill(); c.strokeStyle = "#5a4630"; c.lineWidth = 1; c.stroke();
    }
    if (disc.has("oasis")) {
      const P = des.palm;
      c.beginPath(); c.moveTo(tx(P.x), ty(P.z) + 2); c.lineTo(tx(P.x), ty(P.z) - 7); c.strokeStyle = "#5a4630"; c.lineWidth = 1.2; c.stroke();
      c.beginPath(); c.arc(tx(P.x), ty(P.z) - 7, 4, 0, Math.PI * 2); c.fillStyle = "#4d6a34"; c.fill();
    }
  }
}
