// update 93 (prompt 40d): THE DEEP under the Great Skull. In the knight's base in the hall a stair goes down, a long way,
// into a cave that is not a room: a handful of hollows of different sizes and floor heights run into each other, the walls
// wander, there is a small lake, rocks, stalagmites, cracks in the roof that let the day in - and under those cracks the
// pinanga palms grow. A herd of Koreanosaurus lives here: brown, shy, harmless. Walk and they graze; run and they bolt. Feed
// one anything that is not meat and it licks you (+20 health) and noses up something it found down here (a chest's loot,
// nothing rare), once a day each. Rico is the grey one: he is not afraid, he comes to you, and fed he carries you to
// Hendrik's camp or to the Bone Mentor's door - if you have been there. Ricanda lives here too: seven metres tall, purple,
// kind - she got away from the Bone Mentor before he emptied her mind, and can never see daylight again.
//
// The shape is a field: each hollow an ellipse, each passage a capsule, a little noise; inside where the field is > 0. It is
// sampled once on a grid (floor and roof heights too); the walls are the field's zero line, traced cell by cell, and every
// stretch of wall gets its colliders. floorAt reads the same grid, so what is drawn is what you stand on.
import * as THREE from "three";
import { CFG } from "./config.js?v=104";
import { STR } from "../strings.js?v=104";
import { skullToLocal, skullToWorld } from "./skull_shape.js?v=104";
import { pickWeighted } from "./rng.js?v=104";
import { mergeAt } from "./bones.js?v=104";
import { riggedCreature, driveCreature, ClipAnimator } from "./skeletal.js?v=104";
import { meshyRig, driveMeshy, restOnly } from "./meshyrig.js?v=104";
import { clone as skeletonClone } from "three/addons/utils/SkeletonUtils.js";

const V = () => CFG.skull.cave;
const sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const n2 = (x, z) => Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.17 - 0.6) * 0.6 + Math.sin((x + z) * 0.43 + 2.1) * 0.25 + Math.sin(x * 0.83 - z * 0.71) * 0.15;
const segD = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return [Math.hypot(x - (ax + dx * u), z - (az + dz * u)), u]; };
const MEATS = () => { const m = CFG.cookMap, raw = Object.keys(m).filter((id) => id !== "egg" && id !== "bowl_milk"); return [...raw, ...raw.map((id) => m[id])]; };   // update 94: every meat, raw first (she is given the raw before the cooked)
const VEG = (id) => !!id && ((CFG.food[id] && !id.startsWith("cooked_")) || (CFG.theri.feeds || []).includes(id));   // anything you can eat or a plant-eater takes, that is not meat

export class SkullCave {
  constructor(skull, dungeon) {
    this.sk = skull; this.dg = dungeon; this.g = skull.g; this.w = skull.w; this.t = 0; this.koros = []; this.plants = []; this.blocks = []; this.shafts = [];
    this.root = new THREE.Group(); this.g.scene.add(this.root);
    let seed = 9301; this.rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    this.sample();
    this.buildStair();
    this.buildShell();
    this.buildDecor();
    this.buildLife();
  }
  W(lx, y, lz) { const [x, z] = skullToWorld(lx, lz); return [x, y, z]; }
  // ---------------- the field, analytic (build time) ----------------
  parts(lx, lz) {   // every hollow and passage: [field value, floor, roof height]
    const C = V(), out = [];
    for (const [, x, z, rx, rz, fy, ch] of C.rooms) { const g = 1 - (((lx - x) / rx) ** 2 + ((lz - z) / rz) ** 2); out.push([g, fy, ch]); }
    for (const [a, b, hw] of C.links) { const A = C.rooms[a], B = C.rooms[b], [d, u] = segD(lx, lz, A[1], A[2], B[1], B[2]); out.push([1 - (d / hw) ** 2, A[5] + (B[5] - A[5]) * sm(u), Math.min(A[6], B[6]) * 0.62]); }
    { const St = C.stair, A = C.rooms[0], [d] = segD(lx, lz, (St.x[0] + St.x[1]) / 2, St.z1 + 7, A[1], A[2]); out.push([1 - (d / 3.6) ** 2, A[5], 5]); }   /* the stair's foot opens into the first hollow */
    return out;
  }
  fieldRaw(lx, lz) { let m = -9; for (const [g] of this.parts(lx, lz)) if (g > m) m = g; return m + n2(lx, lz) * V().noise; }
  /* update 94: the cave ENDS at the stair's mouth. Its foot passage ran 10 m up along the stair, so the stair's shaft stood in the cave as a
     loose box with room to walk round it, and the cave's roof crossed the shaft as a sheet of rock you walked through. Now the cave's wall is
     the plane of the stair's last step, with the stair's opening in it. */
  field(lx, lz) { return Math.min(this.fieldRaw(lx, lz), (V().stair.z1 - lz) / 2); }
  heights(lx, lz) {
    const C = V(), ps = this.parts(lx, lz); let ws = 0, fs = 0, cs = 0, gm = -9, best = ps[0];
    for (const p of ps) { if (p[0] > gm) { gm = p[0]; best = p; } const w = Math.max(0, p[0] + 0.25) ** 2; ws += w; fs += w * p[1]; cs += w * p[2]; }
    let f = ws > 1e-5 ? fs / ws : best[1], c = ws > 1e-5 ? cs / ws : best[2];
    const L = C.lake, R = C.rooms[L.room], gl = 1 - (((lx - R[1]) / R[3]) ** 2 + ((lz - R[2]) / R[4]) ** 2); if (gl > 0) f -= L.dip * sm(gl * 1.25);
    f += 0.28 * n2(lx * 2.3 + 5, lz * 2.3 - 3);
    c = Math.max(3.4, c * (0.5 + 0.5 * sm((gm + n2(lx, lz) * C.noise) * 2.2)) + 0.7 * n2(lx * 1.7 - 9, lz * 1.7 + 4));
    return [f, f + c];
  }
  sample() {
    const C = V(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [, x, z, rx, rz] of C.rooms) { x0 = Math.min(x0, x - rx); x1 = Math.max(x1, x + rx); z0 = Math.min(z0, z - rz); z1 = Math.max(z1, z + rz); }
    const s = C.step; this.x0 = x0 - 9; this.z0 = z0 - 9; this.nx = Math.ceil((x1 - x0 + 18) / s) + 1; this.nz = Math.ceil((Math.max(z1, C.stair.z1 + 2) - z0 + 18) / s) + 1; this.s = s;
    const n = this.nx * this.nz; this.F = new Float32Array(n); this.F0 = new Float32Array(n); this.FH = new Float32Array(n); this.CH = new Float32Array(n); let top = -1e9;
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { const lx = this.x0 + i * s, lz = this.z0 + j * s, k = j * this.nx + i, [f, c] = this.heights(lx, lz); this.F0[k] = this.fieldRaw(lx, lz); this.F[k] = Math.min(this.F0[k], (C.stair.z1 - lz) / 2); this.FH[k] = f; this.CH[k] = c; if (this.F[k] > 0 && c > top) top = c; }
    this.yTop = top + 1;
  }
  // bilinear read of a grid: null outside it
  grid(A, lx, lz) { const u = (lx - this.x0) / this.s, v = (lz - this.z0) / this.s, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= this.nx - 1 || j >= this.nz - 1) return null; const fu = u - i, fv = v - j, k = j * this.nx + i; return (A[k] * (1 - fu) + A[k + 1] * fu) * (1 - fv) + (A[k + this.nx] * (1 - fu) + A[k + this.nx + 1] * fu) * fv; }
  stairY(lz) { const St = V().stair; return St.y0 + (St.y1 - St.y0) * Math.max(0, Math.min(1, (St.z0 - lz) / (St.z0 - St.z1))); }
  onStair(lx, lz) { const St = V().stair; return lx > St.x[0] && lx < St.x[1] && lz < St.z0 + 0.25 && lz > St.z1 - 0.2; }
  floorAt(x, z, y, lx, lz) {
    if (y > 6) return null;
    if (this.onStair(lx, lz)) { const f = this.stairY(lz); if (y >= f - 1.2 && y <= (lz > V().wellZ ? 6 : f + V().stair.rel + 0.4)) return f; }   /* update 94: the stairwell is open to the hall - over the kerb you come down on the stair */
    if (y > 1.5) return null;
    if (y > this.yTop) return null;
    const F = this.grid(this.F, lx, lz); if (F === null || F <= 0) return null;
    const f = this.grid(this.FH, lx, lz); return y >= f - 2.5 && y <= this.grid(this.CH, lx, lz) + 0.4 ? f : null;
  }
  inside(p, lx, lz) { if (p.pos.y > 0.5) return false; if (this.onStair(lx, lz)) return p.pos.y < -1.5; const F = this.grid(this.F, lx, lz); return F !== null && F > 0 && p.pos.y < this.yTop; }
  envK(p, dayK, lx, lz) { if (p.pos.y > 0.5) return null; if (this.onStair(lx, lz)) { if (p.pos.y > -0.4) return null; const t = Math.max(0, Math.min(1, (V().stair.z0 - 2 - lz) / 9)); return dayK + (0.86 - dayK) * t; } return this.inside(p, lx, lz) ? dayK + (V().dark - dayK) : null; }
  fieldW(x, z) { const [lx, lz] = skullToLocal(x, z); const F = this.grid(this.F, lx, lz); return F === null ? -1 : F; }
  floorW(x, z) { const [lx, lz] = skullToLocal(x, z); return this.grid(this.FH, lx, lz); }
  // a free spot: inside by a margin, dry, clear of everything already placed
  spot(room, margin = 0.3, clear = 2.2, tries = 60) {
    const C = V(), R = C.rooms[room];
    for (let k = 0; k < tries; k++) { const a = this.rng() * 6.283, d = Math.sqrt(this.rng()), lx = R[1] + Math.cos(a) * d * R[3] * 0.95, lz = R[2] + Math.sin(a) * d * R[4] * 0.95; const F = this.grid(this.F, lx, lz); if (F === null || F < margin) continue; const f = this.grid(this.FH, lx, lz); if (f < C.lake.y + 0.15) continue; if (this.onStair(lx, lz) || Math.hypot(lx - 1.5, lz - (C.stair.z1 - 3)) < 6) continue; const [x, z] = skullToWorld(lx, lz); if (this.blocks.some((b) => Math.hypot(b.x - x, b.z - z) < b.r + clear)) continue; return { lx, lz, x, z, y: f }; }
    return null;
  }
  // ---------------- the stair ----------------
  buildStair() {
    const St = V().stair, w = this.w, pos = [], uv = [], idx = [], [xa, xb] = St.x, well = V().wellZ;
    const quad = (a, b, c, d, us = 3) => { const k = pos.length / 3; for (const p of [a, b, c, d]) pos.push(...this.W(p[0], p[1], p[2])); const L = Math.hypot(b[0] - a[0], b[2] - a[2]) + Math.abs(b[1] - a[1]) * 0.3, Hh = Math.hypot(d[0] - a[0], d[2] - a[2], d[1] - a[1]); const u0 = (a[0] + a[2]) / us; uv.push(u0, a[1] / us, u0 + L / us, b[1] / us, u0 + L / us, (b[1] + Hh) / us, u0, (a[1] + Hh) / us); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const top = (z) => z > well ? 0.06 : Math.min(this.stairY(z) + St.rel, -0.3);
    for (let z = St.z0; z > St.z1; z -= 0.5) { const zb = z - 0.5, ya = this.stairY(z), yb = this.stairY(zb); quad([xa, ya, z], [xb, ya, z], [xb, ya, zb], [xa, ya, zb]); quad([xa, yb, zb], [xb, yb, zb], [xb, ya, zb], [xa, ya, zb]); }
    for (let z = St.z0; z > St.z1; z -= 1) { const zb = Math.max(St.z1, z - 1); for (const x of [xa, xb]) quad([x, this.stairY(z) - 0.1, z], [x, this.stairY(zb) - 0.6, zb], [x, top(zb), zb], [x, top(z), z]); if (zb < well) quad([xa, top(z), z], [xb, top(z), z], [xb, top(zb), zb], [xa, top(zb), zb]); }
    quad([xa, top(well - 0.01), well], [xb, top(well - 0.01), well], [xb, 0.06, well], [xa, 0.06, well]);   /* the lip of the hall's floor over the way down */
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    this.root.add(new THREE.Mesh(geo, this.dg.mat));
    for (let z = St.z0 - 0.3; z > St.z1 + 0.2; z -= 0.75) { const f = this.stairY(z); for (const x of [xa - 0.45, xb + 0.45]) { const [wx, wz] = skullToWorld(x, z); w.addTree(wx, wz, 0.5, "rock", f - 1, z > well ? -0.3 : Math.min(f + 4.5, -0.5)); } }   /* update 94: in the open stairwell only below the floor - above it the kerb is the wall */
  }
  // ---------------- floor, roof and the walls between ----------------
  buildShell() {
    const C = V(), w = this.w, s = this.s, nx = this.nx, nz = this.nz, F = this.F;
    const rock = w.mat("t_cavern", 1, 1, 0x8f867c); rock.side = THREE.DoubleSide; const ground = w.mat("t_minefloor", 1, 1, 0xa39a8c); this.rock = rock;
    const fp = [], fu = [], fi = [], cp = [], cu = [], ci = [], remap = new Int32Array(nx * nz).fill(-1);
    const vert = (i, j) => { const k = j * nx + i; if (remap[k] < 0) { remap[k] = fp.length / 3; const lx = this.x0 + i * s; let lz = this.z0 + j * s, f = this.FH[k], c = this.CH[k]; if (lz > C.stair.z1 && lz < C.stair.z1 + s + 0.01) { lz = C.stair.z1; f = this.grid(this.FH, lx, lz); c = this.grid(this.CH, lx, lz); }   /* floor and roof stop ON the mouth's wall, not a cell past it */ fp.push(...this.W(lx, f, lz)); fu.push(lx / 5, lz / 5); cp.push(...this.W(lx, c, lz)); cu.push(lx / 7, lz / 7); } return remap[k]; };
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const k = j * nx + i; if (Math.max(F[k], F[k + 1], F[k + nx], F[k + nx + 1]) < -0.02) continue; const a = vert(i, j), b = vert(i + 1, j), c = vert(i + 1, j + 1), d = vert(i, j + 1); fi.push(a, d, b, b, d, c); ci.push(a, b, d, b, c, d); }
    const mk = (p, u, ix, mat) => { const ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); ge.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); ge.setIndex(ix); ge.computeVertexNormals(); const m = new THREE.Mesh(ge, mat); m.receiveShadow = true; this.root.add(m); return m; };
    ground.side = THREE.DoubleSide; mk(fp, fu, fi, ground); mk(cp, cu, ci, rock);
    // the walls: the field's zero line through every cell, a strip from under the floor to over the roof, bulging into the rock
    const wp = [], wu = [], wi = [], ROWS = 6, segs = [];
    const out = (lx, lz) => { const e = 0.5, gx = this.field(lx + e, lz) - this.field(lx - e, lz), gz = this.field(lx, lz + e) - this.field(lx, lz - e), l = Math.hypot(gx, gz) || 1; return [-gx / l, -gz / l]; };
    const col = (lx, lz) => { const [ox, oz] = out(lx, lz), f = this.grid(this.FH, lx, lz), c = this.grid(this.CH, lx, lz), k = wp.length / 3; for (let r = 0; r < ROWS; r++) { const t = r / (ROWS - 1), off = 1.15 * Math.sin(Math.PI * t) * (0.55 + 0.45 * n2(lx * 3 + r, lz * 3)) + 0.12 * Math.sin(t * 11 + lx), y = f - 0.5 + t * (c - f + 1.0); wp.push(...this.W(lx + ox * off, y, lz + oz * off)); wu.push((Math.abs(ox) > Math.abs(oz) ? lz : lx) / 5, y / 5); } return k; };
    const TAB = [[], [[3, 0]], [[0, 1]], [[3, 1]], [[1, 2]], [[3, 0], [1, 2]], [[0, 2]], [[3, 2]], [[2, 3]], [[2, 0]], [[0, 1], [2, 3]], [[2, 1]], [[1, 3]], [[1, 0]], [[0, 3]], []];
    const ekey = new Map();
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const k = j * nx + i, a = F[k], b = F[k + 1], c = F[k + nx + 1], d = F[k + nx], mask = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0); if (!mask || mask === 15) continue;
      const X = this.x0 + i * s, Z = this.z0 + j * s, T = (p, q) => p / (p - q);
      const ept = [[X + T(a, b) * s, Z], [X + s, Z + T(b, c) * s], [X + T(d, c) * s, Z + s], [X, Z + T(a, d) * s]], eid = [k * 2, (k + 1) * 2 + 1, (k + nx) * 2, k * 2 + 1];
      const inStair = (q) => q[0] > C.stair.x[0] - 0.6 && q[0] < C.stair.x[1] + 0.6 && q[1] > C.stair.z1 - 0.8;   /* the field's edge crosses the stair's own mouth: no wall there */
      const onMouth = (q) => Math.abs(q[1] - C.stair.z1) < 0.06 && Math.abs(q[0] - 1.5) < 9;   /* the mouth's wall is one flat panel, built below */
      for (const [e0, e1] of TAB[mask]) { if (inStair(ept[e0]) || inStair(ept[e1]) || (onMouth(ept[e0]) && onMouth(ept[e1]))) continue; const cols = [e0, e1].map((e) => { let v = ekey.get(eid[e]); if (v === undefined) { v = col(ept[e][0], ept[e][1]); ekey.set(eid[e], v); } return v; }); for (let r = 0; r < ROWS - 1; r++) wi.push(cols[0] + r, cols[1] + r, cols[0] + r + 1, cols[0] + r + 1, cols[1] + r, cols[1] + r + 1); segs.push([ept[e0], ept[e1]]); }
    }
    this.wallMesh = mk(wp, wu, wi, rock);
    this.wallSegs = segs;
    for (const [p, q] of segs) for (const t of [0.25, 0.75]) { const lx = p[0] + (q[0] - p[0]) * t, lz = p[1] + (q[1] - p[1]) * t, [ox, oz] = out(lx, lz), f = this.grid(this.FH, lx, lz), [x, z] = skullToWorld(lx + ox * 0.5, lz + oz * 0.5); w.addTree(x, z, 0.62, "rock", f - 2, f + 14); }
    // update 94: the wall the stair comes out of - flat rock left and right of the opening and over it, solid
    { const St = C.stair, [xa, xb] = St.x, z = St.z1, mp = [], mu = [], mi = [], q4 = (ax, bx, y0, y1) => { const k = mp.length / 3; for (const [x, y] of [[ax, y0], [bx, y0], [bx, y1], [ax, y1]]) { mp.push(...this.W(x, y, z)); mu.push(x / 5, y / 5); } mi.push(k, k + 1, k + 2, k, k + 2, k + 3); };
      const f = St.y1, head = St.y1 + St.rel; let top = head + 0.4; for (let x = xa - 5; x <= xb + 5; x += 1) { const c = this.grid(this.CH, x, z - 0.05); if (c !== null && c + 1.6 > top) top = c + 1.6; }
      q4(xa - 5, xa, f - 0.8, top); q4(xb, xb + 5, f - 0.8, top); q4(xa, xb, head, top); mk(mp, mu, mi, rock);
      for (let k = 0; k < 6; k++) for (const x of [xa - 0.5 - k * 0.9, xb + 0.5 + k * 0.9]) { const [wx, wz] = skullToWorld(x, z + 0.55); w.addTree(wx, wz, 0.6, "rock", f - 2, f + 14); } }
    // the lake: still water over the deep part of its hollow
    { const L = C.lake, R = C.rooms[L.room], wm = new THREE.MeshStandardMaterial({ color: 0x2c6a74, transparent: true, opacity: 0.84, roughness: 0.08, metalness: 0.2, emissive: 0x041418, depthWrite: false }); const tw = this.g.assets.tex && this.g.assets.tex.t_water; if (tw) { const t = tw.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 5); t.needsUpdate = true; wm.bumpMap = t; wm.bumpScale = 0.4; }
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40), wm); m.rotation.x = -Math.PI / 2; m.scale.set(R[3] * 0.98, R[4] * 0.98, 1); const p = this.W(R[1], L.y, R[2]); m.position.set(p[0], p[1], p[2]); m.rotation.z = CFG.skull.skullCave.yaw; m.renderOrder = 2; this.root.add(m); this.lake = m; }
  }
  // the wall nearest a point, and the way into the room from it (for the torches)
  nearWall(lx, lz) { let best = null, bd = 1e9; for (const [p, q] of this.wallSegs) { const mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, d = Math.hypot(mx - lx, mz - lz); if (d < bd) { bd = d; best = [mx, mz]; } } const e = 0.5, gx = this.field(best[0] + e, best[1]) - this.field(best[0] - e, best[1]), gz = this.field(best[0], best[1] + e) - this.field(best[0], best[1] - e), l = Math.hypot(gx, gz) || 1; return { lx: best[0], lz: best[1], nx: gx / l, nz: gz / l }; }
  buildDecor() {
    const C = V(), A = this.g.assets.glb, w = this.w, rock = this.rock, geos = [], M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const push = (g, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) => { e.set(rx, ry, rz); q.setFromEuler(e); const c = g.clone(); c.applyMatrix4(M4.compose(v.set(x, y, z), q, sc.set(sx, sy, sz))); geos.push(c.index ? c.toNonIndexed() : c); };
    const cone = new THREE.ConeGeometry(1, 1, 7, 3); { const P = cone.attributes.position; for (let i = 0; i < P.count; i++) { const k = 1 + 0.18 * Math.sin(P.getY(i) * 9 + P.getX(i) * 5); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); } }
    /* Ricanda's place and her fire are kept clear of rock, palms and chests (a boulder stood in front of her) */
    { const R = C.rooms[C.ricanda.room], lx = R[1] + C.ricanda.dx, lz = R[2] + C.ricanda.dz, [x, z] = skullToWorld(lx, lz), [fx, fz] = skullToWorld(lx + 6.5, lz + 4.5); this.blocks.push({ x, z, r: 8.5, tmp: true }, { x: fx, z: fz, r: 4.5, tmp: true }); }
    // stalagmites near the walls (solid), stalactites all over the roof
    for (let n = 0, guard = 0; n < C.stalagmites && guard < 4000; guard++) { const room = Math.floor(this.rng() * C.rooms.length), sp = this.spot(room, 0.05, 2.6, 1); if (!sp) continue; const F = this.grid(this.F, sp.lx, sp.lz); if (F > 0.34) continue; const h = 1.4 + this.rng() * 3.2, r = 0.32 + h * 0.13; push(cone, sp.x, sp.y + h / 2 - 0.15, sp.z, r, h, r, 0, this.rng() * 6.28, 0); w.addTree(sp.x, sp.z, r * 0.8, "rock", sp.y - 1, sp.y + h); this.blocks.push({ x: sp.x, z: sp.z, r: r }); n++; }
    for (let n = 0, guard = 0; n < C.stalactites && guard < 4000; guard++) { const i = Math.floor(this.rng() * this.nx), j = Math.floor(this.rng() * this.nz), k = j * this.nx + i; if (this.F0[k] < 0.12) continue; const lx = this.x0 + i * this.s, lz = this.z0 + j * this.s, h = 0.9 + this.rng() * 3.4, r = 0.22 + h * 0.09, p = this.W(lx, this.CH[k] - h / 2 + 0.2, lz), ry = this.rng() * 6.28; if (this.F[k] >= 0.12) push(cone, p[0], p[1], p[2], r, h, r, Math.PI, ry, 0); n++; }   /* F0: the dice fall as they did in update 93 (every rock, palm and animal after them keeps its place) */
    if (geos.length) { let total = 0; for (const g of geos) total += g.attributes.position.count; const P = new Float32Array(total * 3), U = new Float32Array(total * 2); let o = 0; for (const g of geos) { P.set(g.attributes.position.array, o * 3); const ua = g.attributes.uv.array, pa = g.attributes.position.array; for (let i = 0; i < ua.length / 2; i++) { U[(o + i) * 2] = (pa[i * 3] + pa[i * 3 + 2]) / 4; U[(o + i) * 2 + 1] = pa[i * 3 + 1] / 4; } o += g.attributes.position.count; } const ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.BufferAttribute(P, 3)); ge.setAttribute("uv", new THREE.BufferAttribute(U, 2)); ge.computeVertexNormals(); this.root.add(new THREE.Mesh(ge, rock)); }
    // boulders
    const bld = A.boulder; if (bld) for (let n = 0, guard = 0; n < C.boulders && guard < 600; guard++) { const sp = this.spot(Math.floor(this.rng() * C.rooms.length), 0.12, 3.2, 1); if (!sp) continue; const mul = 0.9 + this.rng() * 1.6, m = bld.model.clone(); m.scale.multiplyScalar(mul); m.position.set(sp.x, sp.y - 0.25 * mul, sp.z); m.rotation.set(this.rng() * 0.5, this.rng() * 6.28, this.rng() * 0.5); m.traverse((o) => { if (o.isMesh) o.material = rock; }); this.root.add(m); const r = Math.max(0.5, 0.85 * mul); w.addTree(sp.x, sp.z, r, "rock", sp.y - 1, sp.y + 2.2 * mul); this.blocks.push({ x: sp.x, z: sp.z, r }); n++; }
    // the cracks in the roof: the day comes down in shafts (by day), and the palms grow under them
    const sm2 = new THREE.MeshBasicMaterial({ color: 0xdcebff, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }); this.shaftMat = sm2;
    for (const [lx, lz] of C.shafts) { const f = this.grid(this.FH, lx, lz), c = this.grid(this.CH, lx, lz), H = c - f + 0.6, p = this.W(lx, f + H / 2, lz), m = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 2.6, H, 14, 1, true), sm2); m.position.set(p[0], p[1], p[2]); m.rotation.z = 0.08; this.root.add(m); const l = new THREE.PointLight(0xdcebff, 3.2, 34, 1.5); l.position.set(p[0], f + 4.5, p[2]); this.root.add(l); this.shafts.push({ m, l }); }
    // torches on the walls, so the night is not black down here
    for (const [lx, lz] of C.torches) { const nw = this.nearWall(lx, lz), f = this.grid(this.FH, nw.lx, nw.lz), c = this.grid(this.CH, nw.lx, nw.lz), t = (2.3 + 0.5) / (c - f + 1), off = 1.15 * Math.sin(Math.PI * t) * (0.55 + 0.45 * n2(nw.lx * 3 + 1, nw.lz * 3)); this.dg.torch(nw.lx - nw.nx * (off - 0.15), f + 2.3, nw.lz - nw.nz * (off - 0.15), nw.nx, nw.nz); }
    // chests, filled again each dawn like every chest
    const ch = A.sv_chest; if (ch) for (const room of C.chestRooms) { const sp = this.spot(room, 0.3, 3); if (!sp) continue; const m = ch.model.clone(); m.position.set(sp.x, sp.y, sp.z); m.rotation.y = this.rng() * 6.28; this.root.add(m); w.chests.push({ x: sp.x, z: sp.z, y: sp.y, opened: false, knife: false, snake: false, treasure: true, bone: true, mesh: m }); w.addTree(sp.x, sp.z, 0.7, "chest", sp.y - 0.5, sp.y + 2); this.blocks.push({ x: sp.x, z: sp.z, r: 0.8 }); }
    // the pinanga palms: a clustering palm, and under its crown the fruit - oversized, orange-red, back every morning
    const pal = A.pinanga, fm = new THREE.MeshStandardMaterial({ color: 0xe2501c, roughness: 0.45, emissive: 0x3a0e00 }), fg = new THREE.SphereGeometry(1, 10, 8);
    if (pal) for (const [room, count] of C.palms) for (let n = 0; n < count; n++) { const sp = this.spot(room, 0.22, 3.4); if (!sp) continue; const mul = 0.85 + this.rng() * 0.3, m = pal.model.clone(); m.scale.multiplyScalar(mul); m.position.set(sp.x, sp.y - 0.08, sp.z); m.rotation.y = this.rng() * 6.28; this.root.add(m);
      const H = CFG.modelScale.pinanga * mul, fr = new THREE.Group(), a0 = this.rng() * 6.28; { const it = []; for (let k = 0; k < 5; k++) { const a = a0 + (k - 2) * 0.5; it.push([fg, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * 0.3, H * 0.56 - (k % 2) * 0.13 - Math.abs(k - 2) * 0.04, Math.sin(a) * 0.3), new THREE.Quaternion(), new THREE.Vector3(0.075, 0.12, 0.075))]); } fr.add(new THREE.Mesh(mergeAt(it), fm)); }   /* one mesh a bunch: 70 fruit were 70 draw calls */ fr.position.set(sp.x, sp.y, sp.z); this.root.add(fr);
      w.addTree(sp.x, sp.z, 0.4, "tree", sp.y - 1, sp.y + 3); this.blocks.push({ x: sp.x, z: sp.z, r: 0.5 }); this.plants.push({ x: sp.x, z: sp.z, y: sp.y, fruit: fr, left: true }); }
    this.blocks = this.blocks.filter((b) => !b.tmp);
  }
  // ---------------- the herd, Rico, Ricanda ----------------
  buildLife() {
    const C = V(), A = this.g.assets.glb, w = this.w;
    if (A.koreano) { for (const [room, n] of C.herd) for (let k = 0; k < n; k++) { const sp = this.spot(room, 0.3, 3.5) || this.spot(room, 0.2, 2.2, 200) || this.spot(room, 0.14, 1.4, 400); if (sp) this.koros.push(new Koro(this, sp, false)); } const sp = this.spot(0, 0.3, 3.5) || this.spot(0, 0.2, 2.2, 200) || this.spot(0, 0.14, 1.4, 400); if (sp)   /* a crowded hollow must not cost the herd an animal */ { this.rico = new Koro(this, sp, true); this.koros.push(this.rico); } }
    // Ricanda in her hollow, by her fire
    const R = C.rooms[C.ricanda.room], lx = R[1] + C.ricanda.dx, lz = R[2] + C.ricanda.dz, f = this.grid(this.FH, lx, lz), [x, z] = skullToWorld(lx, lz), a = A.ricanda;
    { const [fx, fz] = skullToWorld(lx + 6.5, lz + 4.5); const fy = this.grid(this.FH, lx + 6.5, lz + 4.5); const fs = C.ricanda.fire || 1; this.sk.addFire(fx, fz, fy, fs); this.blocks.push({ x: fx, z: fz, r: 0.65 * fs }); if (fs > 1) w.addTree(fx, fz, 0.42 * fs, "rock", fy - 1, fy + 3); const l = new THREE.PointLight(0xffa860, 11, 40, 1.2); l.position.set(fx, fy + 3.4, fz); this.root.add(l); }   /* her fire lights all 7 m of her; update 94: four times the size, as she is */
    let body = null; if (a) { const rigged = a.anims && a.anims.length; body = rigged ? skeletonClone(a.model) : a.model.clone(); if (rigged && !restOnly(a.anims)) this.ricAnim = new ClipAnimator(body, a.anims); else if (rigged) meshyRig(body, 1); body.position.set(x, f, z); this.root.add(body); }
    const [tx, tz] = skullToWorld(R[1], R[2] + R[4]); this.ricanda = { x, z, y: f, body, yaw0: Math.atan2(tx - x, tz - z), h: CFG.modelScale.ricanda }; if (body) body.rotation.y = this.ricanda.yaw0;
    w.addTree(x, z, 1.5, "npc", f - 1, f + 8); this.blocks.push({ x, z, r: 2.4 });
    this.buildRicHome(lx, lz, f);
  }
  // ---------------- Ricanda's home (update 94): a bed of straw her own size against the back wall, and what she drew on that wall with a finger ----------------
  buildRicHome(lx, lz, f) {
    const C = V(), H = C.ricanda.home; if (!H) return; let sd = 7717; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647, w = this.w;
    const wallZ = (x) => { let z = lz - 1; while (z > lz - 24 && this.field(x, z) > 0) z -= 0.1; return z; };
    const xa = lx + H.x[0], xb = lx + H.x[1], za = wallZ(xa), zb = wallZ(xb), LEN = Math.hypot(xb - xa, zb - za), d = [(xb - xa) / LEN, (zb - za) / LEN], n = [-d[1], d[0]];   /* d: along the wall; n: off it, into the room */
    const mx = (xa + xb) / 2, mz = (za + zb) / 2, HL = LEN / 2, HD = H.d / 2, bx = mx + n[0] * (HD + 0.5), bz = mz + n[1] * (HD + 0.5);
    const [o0x, o0z] = skullToWorld(0, 0), wv = (v) => { const [x, z] = skullToWorld(v[0], v[1]); return new THREE.Vector3(x - o0x, 0, z - o0z).normalize(); }, dW = wv(d), nW = wv(n);
    const at = (u, v, y) => { const x = bx + u * d[0] + v * n[0], z = bz + u * d[1] + v * n[1], fl = this.grid(this.FH, x, z); return this.W(x, (fl === null ? f : fl) + y, z); };
    const hgt = (u, v) => { const e = 1 - Math.abs(u / HL) ** 4 - Math.abs(v / HD) ** 4; return e <= 0 ? 0 : 0.62 * Math.pow(e, 0.3) * (1 - 0.24 * Math.exp(-(((u + 0.6) / 2.6) ** 2) - (v / 1.0) ** 2)) + 0.05 * Math.sin(u * 5.1 + v * 3.3) * Math.sin(v * 6.7 - u * 2.2) * Math.min(1, e * 3); };
    // straw: strands of six yellows, mostly lying one way
    const cv = document.createElement("canvas"); cv.width = cv.height = 512; const q = cv.getContext("2d"); q.fillStyle = "#a3853a"; q.fillRect(0, 0, 512, 512); q.lineCap = "round";
    { const pal = ["#d9bd62", "#c9a94e", "#b8963f", "#8f7430", "#e6cf7e", "#7a6228", "#efdc96"]; for (let i = 0; i < 5200; i++) { const x = rn() * 512, y = rn() * 512, a = (rn() < 0.82 ? (rn() - 0.5) * 0.9 : rn() * 3.14), l = 22 + rn() * 64; q.strokeStyle = pal[Math.floor(rn() * pal.length)]; q.globalAlpha = 0.5 + rn() * 0.45; q.lineWidth = 0.9 + rn() * 1.5; for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) { q.beginPath(); q.moveTo(x + ox, y + oy); q.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); q.stroke(); } } q.globalAlpha = 1; }
    const stx = new THREE.CanvasTexture(cv); stx.colorSpace = THREE.SRGBColorSpace; stx.wrapS = stx.wrapT = THREE.RepeatWrapping; stx.anisotropy = 4;
    const straw = new THREE.MeshStandardMaterial({ map: stx, roughness: 1, metalness: 0 });
    const items = [], ID = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1);
    { const NU = 44, NV = 20, pos = [], uv = [], idx = []; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const u = (i / NU - 0.5) * 2 * HL, v = (j / NV - 0.5) * 2 * HD, h = hgt(u, v); pos.push(...at(u, v, h - 0.03)); uv.push(u / 2.4, v / 2.4); }
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const u = ((i + 0.5) / NU - 0.5) * 2 * HL, v = ((j + 0.5) / NV - 0.5) * 2 * HD; if (Math.abs(u / HL) ** 4 + Math.abs(v / HD) ** 4 > 1.25) continue; const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, e = c + 1; idx.push(a, c, b, b, c, e); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); ge.setIndex(idx); ge.computeVertexNormals(); items.push([ge, ID]); }
    // loose straw: round the rim, on the floor before it, and standing out of the top
    { const yawOf = (v3) => Math.atan2(-v3.z, v3.x), y0 = yawOf(dW), qq = new THREE.Quaternion(), ee = new THREE.Euler();
      for (let i = 0; i < 330; i++) { const top = i >= 250, a = rn() * 6.283, k = top ? Math.sqrt(rn()) * 0.8 : 0.9 + rn() * 0.3, ca = Math.cos(a), sa = Math.sin(a), sup = 1 / Math.pow(Math.abs(ca) ** 4 + Math.abs(sa) ** 4, 0.25), u = ca * sup * HL * k, v = sa * sup * HD * k, len = 0.45 + rn() * 0.75;
        ee.set(0, y0 + (rn() - 0.5) * (top ? 6.3 : 1.6) + (top ? 0 : a), (rn() - 0.5) * (top ? 1.1 : 0.5), "YZX"); qq.setFromEuler(ee); const p = at(u, v, hgt(u, v) * (top ? 1 : 0.55) + 0.03 + (top ? 0.05 : 0)); const g2 = new THREE.BoxGeometry(len, 0.016, 0.024), U = g2.attributes.uv, u0 = rn(), v0 = rn(); for (let m = 0; m < U.count; m++) U.setXY(m, u0 + U.getX(m) * 0.2, v0 + U.getY(m) * 0.01);
        items.push([g2, new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), qq.clone(), one)]); } }
    // her pillow: a roll of straw as long as a man, bound twice
    const up = new THREE.Vector3(0, 1, 0), pp = at(HL - 1.05, 0.1, hgt(HL - 1.05, 0.1) + 0.36), pq = new THREE.Quaternion().setFromUnitVectors(up, nW);
    { const g2 = new THREE.CylinderGeometry(0.5, 0.5, 3.0, 16, 1), U = g2.attributes.uv; for (let m = 0; m < U.count; m++) U.setXY(m, U.getY(m) * 1.3, U.getX(m) * 1.4); items.push([g2, new THREE.Matrix4().compose(new THREE.Vector3(pp[0], pp[1], pp[2]), pq, one)]); }
    const bed = new THREE.Mesh(mergeAt(items), straw); bed.receiveShadow = true; this.root.add(bed);
    { const rope = new THREE.MeshStandardMaterial({ color: 0x4a3823, roughness: 1 }), rq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), nW), ri = []; for (const s of [-0.85, 0.85]) ri.push([new THREE.TorusGeometry(0.515, 0.04, 6, 18), new THREE.Matrix4().compose(new THREE.Vector3(pp[0], pp[1], pp[2]).addScaledVector(nW, s), rq, one)]); this.root.add(new THREE.Mesh(mergeAt(ri), rope)); }
    // a hide thrown over it
    { const hc = document.createElement("canvas"); hc.width = hc.height = 256; const h2 = hc.getContext("2d"); h2.clearRect(0, 0, 256, 256); h2.fillStyle = "#4b3524"; h2.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.2832, r = 96 + 22 * Math.sin(a * 4 + 0.6) + 12 * Math.sin(a * 7 + 2) + (Math.abs(Math.cos(a * 2)) > 0.86 ? 14 : 0), x = 128 + Math.cos(a) * r * 1.15, y = 128 + Math.sin(a) * r; i ? h2.lineTo(x, y) : h2.moveTo(x, y); } h2.closePath(); h2.fill(); h2.globalCompositeOperation = "source-atop";
      for (let i = 0; i < 1500; i++) { const x = rn() * 256, y = rn() * 256; h2.strokeStyle = ["#5d432d", "#3a2819", "#6b4f35", "#2f2014"][Math.floor(rn() * 4)]; h2.globalAlpha = 0.5; h2.lineWidth = 1.2; h2.beginPath(); h2.moveTo(x, y); h2.lineTo(x + 3 + rn() * 5, y + (rn() - 0.5) * 3); h2.stroke(); }
      for (let i = 0; i < 7; i++) { h2.fillStyle = "#2a1c12"; h2.globalAlpha = 0.35; h2.beginPath(); h2.ellipse(50 + rn() * 156, 50 + rn() * 156, 8 + rn() * 16, 6 + rn() * 10, rn() * 3, 0, 6.3); h2.fill(); }
      const ht = new THREE.CanvasTexture(hc); ht.colorSpace = THREE.SRGBColorSpace; const hm = new THREE.MeshStandardMaterial({ map: ht, alphaTest: 0.5, roughness: 1, side: THREE.DoubleSide });
      const NU = 18, NV = 14, pos = [], uv = [], idx = [], u0 = -HL * 0.8, u1 = HL * 0.28, v0 = -HD * 0.78, v1 = HD * 0.98; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const u = u0 + (u1 - u0) * i / NU, v = v0 + (v1 - v0) * j / NV; pos.push(...at(u, v, hgt(u, v) + 0.035 + 0.02 * Math.sin(u * 3 + v * 2))); uv.push(i / NU, j / NV); }
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, e = c + 1; idx.push(a, c, b, b, c, e); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); ge.setIndex(idx); ge.computeVertexNormals(); this.root.add(new THREE.Mesh(ge, hm)); }
    // solid: you walk round her bed, not through it
    for (const v of [-HD * 0.45, HD * 0.45]) for (let u = -HL + 1.1; u <= HL - 1.0; u += 1.7) { const p = at(u, v, 0); w.addTree(p[0], p[2], 1.1, "rock", p[1] - 1, p[1] + 1.7); this.blocks.push({ x: p[0], z: p[2], r: 1.4 }); }
    // her drawings: finger-wide lines of ochre, chalk and soot on the wall over the bed - at her height, not yours
    const P = H.paint; if (P && this.wallMesh) { const pc = document.createElement("canvas"); pc.width = 2048; pc.height = Math.round(2048 * (P.y[1] - P.y[0]) / P.w); const c2 = pc.getContext("2d"), Wd = pc.width, Hh = pc.height, OCH = "#a04d22", CHK = "#ddd5c2", SOOT = "#1f1915", RED = "#7c2216"; c2.lineCap = "round"; c2.lineJoin = "round";
      const st = (pts, col, wd = 17) => { for (let pass = 0; pass < 3; pass++) { c2.strokeStyle = col; c2.globalAlpha = pass ? 0.34 : 0.92; c2.lineWidth = wd * 1.55 * (pass ? 0.5 : 1); c2.beginPath(); pts.forEach(([x, y], i) => { const jx = pass ? (rn() - 0.5) * wd * 0.7 : (rn() - 0.5) * 3, jy = pass ? (rn() - 0.5) * wd * 0.7 : (rn() - 0.5) * 3; i ? c2.lineTo(x + jx, y + jy) : c2.moveTo(x + jx, y + jy); }); c2.stroke(); } c2.globalAlpha = 1; };
      const arc = (x, y, r, col, a0 = 0, a1 = 6.2832, wd = 17, ky = 1) => st(Array.from({ length: 27 }, (_, i) => { const a = a0 + (a1 - a0) * i / 26, rr = r * (1 + 0.05 * Math.sin(a * 3 + x)); return [x + Math.cos(a) * rr, y + Math.sin(a) * rr * ky]; }), col, wd);
      const dot = (x, y, r, col) => { c2.globalAlpha = 0.86; c2.fillStyle = col; c2.beginPath(); c2.ellipse(x, y, r, r * (0.85 + rn() * 0.3), rn() * 3, 0, 6.3); c2.fill(); c2.globalAlpha = 1; };
      const man = (x, y, h, col, wd) => { st([[x, y - h * 0.62], [x, y - h * 0.3]], col, wd); st([[x - h * 0.16, y], [x, y - h * 0.3], [x + h * 0.16, y]], col, wd); st([[x - h * 0.2, y - h * 0.5], [x, y - h * 0.56], [x + h * 0.2, y - h * 0.5]], col, wd); arc(x, y - h * 0.76, h * 0.11, col, 0, 6.2832, wd); };
      const sx = Wd / 2048, Y = (t) => t * Hh;   /* laid out on a 2048-wide sheet; Y(0..1) down the wall */
      // a spiral
      st(Array.from({ length: 60 }, (_, i) => { const a = i * 0.36, r = 8 + i * 2.5; return [205 + Math.cos(a) * r, Y(0.33) + Math.sin(a) * r]; }), OCH, 18);
      // an eye that weeps
      arc(560, Y(0.3), 120, SOOT, Math.PI, 6.2832, 16, 0.55); arc(560, Y(0.3), 120, SOOT, 0, Math.PI, 16, 0.55); dot(560, Y(0.3), 30, SOOT); for (let i = 0; i < 6; i++) st([[470 + i * 36, Y(0.3) + 78], [466 + i * 36, Y(0.3) + 120 + (i % 3) * 34]], SOOT, 11);
      // her own two hands
      for (const [hx, hy, fl] of [[880, Y(0.25), 1], [1040, Y(0.28), -1]]) { dot(hx, hy, 52, CHK); for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.34 * fl + (k === (fl > 0 ? 0 : 4) ? -0.5 * fl : 0), l = k === (fl > 0 ? 0 : 4) ? 74 : 104 - Math.abs(k - 2) * 9; st([[hx + Math.cos(a) * 44, hy + Math.sin(a) * 44], [hx + Math.cos(a) * l, hy + Math.sin(a) * l]], CHK, 19); } }
      // one tall and one small, and what is between them
      man(1330, Y(0.86), Hh * 0.64, OCH, 20); man(1500, Y(0.86), Hh * 0.2, OCH, 12); st([[1375, Y(0.55)], [1440, Y(0.7)], [1478, Y(0.77)]], RED, 9);
      // a house that is not of this valley, two before its door, a sun over it
      st([[1700, Y(0.5)], [1700, Y(0.28)], [1880, Y(0.28)], [1880, Y(0.5)], [1700, Y(0.5)]], CHK, 15); st([[1680, Y(0.29)], [1790, Y(0.12)], [1900, Y(0.29)]], CHK, 15); st([[1775, Y(0.5)], [1775, Y(0.39)], [1812, Y(0.39)], [1812, Y(0.5)]], CHK, 10); man(1930, Y(0.52), Hh * 0.15, CHK, 9); man(1975, Y(0.52), Hh * 0.15, CHK, 9);
      arc(1960, Y(0.14), 34, OCH, 0, 6.2832, 13); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; st([[1960 + Math.cos(a) * 52, Y(0.14) + Math.sin(a) * 52], [1960 + Math.cos(a) * 76, Y(0.14) + Math.sin(a) * 76]], OCH, 9); }
      // rings, and the dots that go round them
      for (const r of [38, 74, 110]) arc(690, Y(0.72), r, r === 74 ? CHK : OCH, 0, 6.2832, 14); for (let i = 0; i < 11; i++) { const a = i / 11 * 6.2832; dot(690 + Math.cos(a) * 146, Y(0.72) + Math.sin(a) * 146, 10, CHK); }
      // water, or a road
      for (let k = 0; k < 3; k++) st(Array.from({ length: 16 }, (_, i) => [70 + i * 21, Y(0.66) + k * 34 + Math.sin(i * 1.05) * 13]), CHK, 12);
      // a head with no face left, and the teeth
      arc(1085, Y(0.68), 70, SOOT, 0, 6.2832, 15); dot(1060, Y(0.65), 13, SOOT); dot(1112, Y(0.65), 13, SOOT); st([[1050, Y(0.68) + 30], [1120, Y(0.68) + 30]], SOOT, 9); for (let i = 0; i < 5; i++) st([[1056 + i * 15, Y(0.68) + 22], [1056 + i * 15, Y(0.68) + 40]], SOOT, 6);
      // a ladder that goes nowhere; three marks under a point
      st([[1640, Y(0.6)], [1625, Y(0.94)]], SOOT, 12); st([[1720, Y(0.6)], [1735, Y(0.94)]], SOOT, 12); for (let i = 0; i < 5; i++) st([[1636 - i * 3, Y(0.65 + i * 0.065)], [1724 + i * 3, Y(0.65 + i * 0.065)]], SOOT, 10);
      st([[1840, Y(0.92)], [1905, Y(0.66)], [1970, Y(0.92)], [1840, Y(0.92)]], RED, 14); dot(1905, Y(0.83), 12, RED);
      // the nights, counted in fives - and then no longer counted
      for (let i = 0; i < 46; i++) { const gx = 250 + Math.floor(i / 5) * 62 + (i % 5) * 9, gy = Y(0.93) + (rn() - 0.5) * 6; if (i > 37 && rn() < 0.5) continue; st([[gx, gy - 26], [gx + (rn() - 0.5) * 5, gy + 22]], SOOT, 6); if (i % 5 === 4) st([[gx - 44, gy + 14], [gx + 8, gy - 16]], SOOT, 6); }
      // smears where the hand wiped
      for (let i = 0; i < 9; i++) { c2.globalAlpha = 0.07; c2.fillStyle = [OCH, CHK, SOOT][i % 3]; c2.beginPath(); c2.ellipse(120 + rn() * 1800, Y(0.15 + rn() * 0.7), 60 + rn() * 90, 18 + rn() * 26, rn() * 3, 0, 6.3); c2.fill(); } c2.globalAlpha = 1;
      const pt = new THREE.CanvasTexture(pc); pt.colorSpace = THREE.SRGBColorSpace; pt.anisotropy = 4;
      const NU = 36, NV = 12, rc = new THREE.Raycaster(), into = nW.clone().negate(), pos = [], uv = [], idx = [], dist = []; rc.far = 14; this.wallMesh.updateMatrixWorld(true);
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const u = (i / NU - 0.5) * P.w + P.du, y = f + P.y[0] + j / NV * (P.y[1] - P.y[0]), o = new THREE.Vector3(...this.W(mx + u * d[0] + n[0] * 5, y, mz + u * d[1] + n[1] * 5)); rc.set(o, into); const h = rc.intersectObject(this.wallMesh, false)[0], k = j * (NU + 1) + i; dist[k] = h ? h.distance : (i ? dist[k - 1] : j ? dist[k - NU - 1] : 6); o.addScaledVector(into, dist[k] - 0.07); pos.push(o.x, o.y, o.z); uv.push(i / NU, j / NV); }
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + 1, c = a + NU + 1, e = c + 1; idx.push(a, b, c, b, e, c); }
      const ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); ge.setIndex(idx); ge.computeVertexNormals();
      const pm = new THREE.Mesh(ge, new THREE.MeshStandardMaterial({ map: pt, transparent: true, roughness: 1, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3 })); this.root.add(pm); this.ricPaint = pm; }
    this.ricBed = { x: at(0, 0, 0)[0], z: at(0, 0, 0)[2], y: at(0, 0, 0)[1] };
  }
  // ---------------- every frame ----------------
  update(dt) {
    const g = this.g, p = g.player, [lx, lz] = skullToLocal(p.pos.x, p.pos.z);
    const near = p.pos.y < 9 && lx > this.x0 - 30 && lx < this.x0 + this.nx * this.s + 30 && lz > this.z0 - 30 && lz < 60;   /* drawn from the skull's mouth on: the stairwell under the knight is seen down the whole entry corridor (it showed the sky's grey) */
    this.root.visible = near; if (!near) return;
    this.t += dt;
    if (this.day !== g.dayNum) { this.day = g.dayNum; for (const pl of this.plants) { pl.left = true; pl.fruit.visible = true; } }
    const dayK = Math.max(0, 1 - (this.w.nightK || 0) * 1.3); this.shaftMat.opacity = 0.07 * dayK; for (const s of this.shafts) { s.m.visible = dayK > 0.04; s.l.intensity = 3.2 * dayK; }
    if (p.pos.y < -1.5 || this.onStair(lx, lz)) for (const k of this.koros) k.update(dt, p);
    const R = this.ricanda; if (R && R.body) { const d = Math.hypot(p.pos.x - R.x, p.pos.z - R.z), want = d < 18 ? Math.atan2(p.pos.x - R.x, p.pos.z - R.z) : R.yaw0; let dy = want - R.body.rotation.y; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; R.body.rotation.y += dy * Math.min(1, dt * 1.6); if (this.ricAnim) this.ricAnim.drive("idle", 0, 1, dt); if (R.body.userData.mrig && d < 90) driveMeshy(R.body, dt, { state: "idle", h: R.h, headTurn: d < 18 ? dy : null, mood: this.ricFedT > 0 ? "calm" : "sad", rate: 4 }); if (this.ricFedT > 0) this.ricFedT -= dt; }
  }
  interact(consider, p) {
    if (p.pos.y > -2) return; const g = this.g, S = STR.cave, sel = p.inv.selected(), food = sel && VEG(sel.id) ? sel.id : null;
    for (const pl of this.plants) { if (!pl.left || Math.hypot(p.pos.x - pl.x, p.pos.z - pl.z) > 2.8) continue; consider(pl.x, pl.z, pl.y, `${S.pick} [${STR.interact}]`, () => { if (!p.inv.add("pinanga", 1)) { g.ui.toast(STR.inventoryFull); g.audio.sDeny(); return; } pl.left = false; pl.fruit.visible = false; g.audio.sPickup(); g.ui.renderHotbar(p.inv); g.ui.toast(S.picked); }); }
    /* update 98: a hint (nothing it eats in your hand, or fed today) never hides a real action in reach - the campfire between you and it
       stays a campfire. update 95: you feed one from in front of it. It is 7 m long and its place is the middle of its body, so the prompt (2.6 m) only reached it from INSIDE the animal. The prompt's point now lies a step from YOU toward it, for as far as its head can be from its middle. */
    for (const k of this.koros) { const kd = Math.hypot(p.pos.x - k.pos.x, p.pos.z - k.pos.z); if (kd > V().koro.feedR || Math.abs(p.pos.y - k.pos.y) > 2.4) continue;
      const kr = Math.min(kd, 0.9 + kd * 0.12), kx = p.pos.x + (k.pos.x - p.pos.x) / (kd || 1) * kr, kz = p.pos.z + (k.pos.z - p.pos.z) / (kd || 1) * kr;
      if (k.rico) consider(kx, kz, p.pos.y, food ? `${S.feedRico} [${STR.interact}]` : S.ricoHint, () => { if (!food) { g.ui.toast(S.ricoHint); return; } this.rideMenu(food); }, undefined, food ? 0 : 3);
      else if (k.fedDay === g.dayNum) consider(kx, kz, p.pos.y, S.koroFull, () => g.ui.toast(S.koroFull), undefined, 3);
      else consider(kx, kz, p.pos.y, food ? `${S.feedKoro} [${STR.interact}]` : S.koroHint, () => { if (!food) { g.ui.toast(S.koroHint); return; } this.feed(k, food); }, undefined, food ? 0 : 3); }
    /* she is 7 m tall: you speak to her from where you stand, not from her ankle (the prompt pass reaches 2.6 m) */
    const R = this.ricanda, rd = R ? Math.hypot(p.pos.x - R.x, p.pos.z - R.z) : 99; if (R && rd < 7.5) consider(p.pos.x + (R.x - p.pos.x) / (rd || 1) * 1.5, p.pos.z + (R.z - p.pos.z) / (rd || 1) * 1.5, p.pos.y, `${STR.bone.talk.replace("%n", S.ricName)} [${STR.interact}]`, () => this.talkRicanda());
  }
  feed(k, food) {
    if (k.state === "flee") { k.state = "idle"; k.tm = 2; k.target = null; }   /* update 95: food offered to one that bolted - it stops and takes it */
    const g = this.g, p = g.player, S = STR.cave; if (!p.inv.has(food)) return; p.inv.removeOne(food); k.fedDay = g.dayNum; k.lick(p);
    p.heal(V().lickHeal);
    const [id, , n] = pickWeighted(Math.random, CFG.chestLoot.filter((e) => e[1] >= V().giftMinWeight)); if (!p.inv.add(id, n || 1)) g.spawnDrop(id, n || 1, p.pos.x, p.pos.z, p.pos.y);
    g.audio.sEat && g.audio.sEat(); g.ui.renderHotbar(p.inv); g.ui.toast(S.koroGift.replace("%i", STR.items[id] ? STR.items[id].name : id));
  }
  rideMenu(food) {
    const g = this.g, p = g.player, S = STR.cave, K = CFG.skull, bt = g.bone, dests = [];
    if (g.discovered.has("hendrik")) dests.push(["ricoCamp", S.rideCamp, K.camp.x + (K.camp.r || 8) + 3, K.camp.z]);
    if (g.discovered.has("bonetunnel") && bt) dests.push(["ricoTunnel", S.rideTunnel, bt.pts[0].x - bt.tan[0].x * 10, bt.pts[0].z - bt.tan[0].z * 10]);
    if (g.discovered.has("portal_chartreuse") && g.portals && g.portals.byId("chartreuse")) { const a = g.portals.arrival("portal_chartreuse"); dests.push(["ricoPortal", S.ridePortal, a.x, a.z]); }   /* update 103: the chartreuse portal - found is enough, it need not be awake */
    if (!dests.length) { g.ui.toast(S.rideNone); return; }
    const s = g.npcPanel(S.ricoTitle, [S.ricoLine], dests.map(([id, label]) => [id, label]));
    for (const [id, , x, z] of dests) { const b = s.querySelector("#" + id); if (b) b.addEventListener("click", async () => { if (!p.inv.has(food)) return; p.inv.removeOne(food); g.ui.renderHotbar(p.inv); g.ui.closeScreen(); g.resume(); g.menuOpen = true; if (this.rico) this.rico.lick(p); await g.ui.fade(true, 700); p.pos.set(x, this.w.groundHeight(x, z, 60) + 0.2, z); p.vel.set(0, 0, 0); g.ui.toast(S.rideDone); await g.ui.fade(false, 600); g.menuOpen = false; }); }
  }
  /* update 94: her talk is laid out in groups of two columns, so left/right/up/down all go somewhere; and five pieces of meat buy you her help */
  talkRicanda(page = null) {
    const g = this.g, S = STR.cave, p = g.player;
    if (page) { const s = g.npcPanel(S.ricName, S.ricPages[page]); g.backToMain(s, () => this.talkRicanda()); return; }
    const have = MEATS().reduce((a, id) => a + p.inv.count(id), 0), need = V().ricanda.meat;
    const btn = (k) => `<button id="ric_${k}">${S.ricAsk[k]}</button>`, grp = (title, keys) => `<div class="dlgHead">${title}</div><div class="dlgGrid">${keys.map(btn).join("")}</div>`;
    const s = g.panelShell(S.ricName, S.ricIntro.map((l) => `<p style="text-align:left">${l}</p>`).join("") + grp(S.ricGroups.valley, ["mentor", "large", "escape", "plan"]) + grp(S.ricGroups.self, ["life", "love"])
      + `<div class="dlgHead">${S.ricGroups.give}</div><div class="dlgGrid one"><button id="ric_feed">${S.ricFeed.replace("%n", need).replace("%h", have)}</button></div><div class="sub">${S.navHint}</div>`);
    for (const k of Object.keys(S.ricAsk)) { const b = s.querySelector("#ric_" + k); if (b) b.addEventListener("click", () => this.talkRicanda(k)); }
    s.querySelector("#ric_feed").addEventListener("click", () => this.feedRicanda());
  }
  feedRicanda() {
    const g = this.g, p = g.player, S = STR.cave, need = V().ricanda.meat, ids = MEATS(), have = ids.reduce((a, id) => a + p.inv.count(id), 0);
    if (have < need) { g.audio.sDeny && g.audio.sDeny(); const s = g.npcPanel(S.ricName, S.ricHungry.map((l) => l.replace("%n", need).replace("%h", have))); g.backToMain(s, () => this.talkRicanda()); return; }
    let left = need; for (const id of ids) while (left > 0 && p.inv.has(id)) { p.inv.removeOne(id); left--; }
    p.hp = 100; p.en = 100; this.ricFedT = 40; g.audio.sEat && g.audio.sEat(); g.ui.renderHotbar(p.inv);
    const s = g.npcPanel(S.ricName, S.ricFed); g.backToMain(s, () => this.talkRicanda()); g.ui.toast(S.ricFedToast);
  }
}

// one Koreanosaurus. Lives in world coordinates; the cave tells it where it may stand.
class Koro {
  constructor(cave, sp, rico) {
    this.cave = cave; this.rico = rico; const g = cave.g, a = g.assets.glb.koreano;
    this.pos = new THREE.Vector3(sp.x, sp.y, sp.z); this.yaw = cave.rng() * 6.28; this.state = "idle"; this.tm = 1 + cave.rng() * 4; this.speed = 0; this.neck = 0; this.fedDay = -1; this.lickT = 0; this.greetT = 0; this.home = { x: sp.x, z: sp.z };
    this.group = new THREE.Group(); const rig = riggedCreature(a.model, "koro"); this.rig = rig; this.body = rig || a.model.clone(); this.group.add(this.body);
    if (rico) this.body.traverse((o) => { if (!o.isMesh) return; o.material = o.material.clone(); o.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\nfloat kgr = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); diffuseColor.rgb = vec3(kgr) * vec3(0.92, 0.95, 1.0) * 1.08;"); }; o.material.customProgramCacheKey = () => "korogrey"; });
    this.group.position.copy(this.pos); cave.root.add(this.group);
  }
  ok(x, z) { const c = this.cave; if (c.fieldW(x, z) < 0.14) return false; const f = c.floorW(x, z); if (f === null || f < V().lake.y - 0.25) return false; for (const b of c.blocks) if (Math.hypot(b.x - x, b.z - z) < b.r + 0.9) return false; return true; }
  pick(dist0, dist1, away) { for (let k = 0; k < 14; k++) { const a = away !== undefined ? away + (this.cave.rng() - 0.5) * 1.6 : this.cave.rng() * 6.283, d = dist0 + this.cave.rng() * (dist1 - dist0), x = this.pos.x + Math.sin(a) * d, z = this.pos.z + Math.cos(a) * d; if (this.ok(x, z) && this.ok((x + this.pos.x) / 2, (z + this.pos.z) / 2)) return { x, z }; } return null; }
  lick(p) { this.state = "lick"; this.tm = 2.2; this.target = null; this.lickT = 2.2; }
  update(dt, p) {
    const C = V(), K = C.koro, dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz), toP = Math.atan2(dx, dz);
    this.tm -= dt; let want = this.yaw, sp = 0, neck = 0;
    if (!this.rico && this.state !== "flee" && p.sprinting && d < K.fleeR && Math.abs(p.pos.y - this.pos.y) < 6) { this.state = "flee"; this.tm = 3.5; this.target = this.pick(10, 18, toP + Math.PI); }   /* run near it and it bolts */
    if (this.state === "flee") { if (!this.target || Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 1.2) this.target = d < K.fleeR * 1.6 ? this.pick(8, 16, toP + Math.PI) : null; if (!this.target || this.tm <= 0 && d > K.fleeR) { this.state = "idle"; this.tm = 2 + this.cave.rng() * 2; } else sp = K.run; }
    else if (this.state === "lick") { want = toP; neck = 0.35 + 0.25 * Math.sin(this.cave.t * 9); if (this.tm <= 0) { this.state = "idle"; this.tm = 3; } }
    else if (this.rico && d < K.ricoR && Math.abs(p.pos.y - this.pos.y) < 6) {   // Rico comes to you
      if (d > K.standoff + 0.7) { this.target = { x: p.pos.x - Math.sin(toP) * K.standoff, z: p.pos.z - Math.cos(toP) * K.standoff }; this.state = "come"; sp = d > 11 ? K.walk * 2.2 : K.walk * 1.4; }   /* update 95: he stops with his head a step or two in front of you (he came on until it was past you) */
      else { this.state = "greet"; this.target = null; want = toP; neck = 0.15 + 0.1 * Math.sin(this.cave.t * 2.2); this.greetT -= dt; if (this.greetT <= 0 && !this.cave.g.menuOpen) { this.greetT = 50; this.cave.g.ui.toast(STR.cave.ricoLick); this.lickT = 1.6; } }
    }
    else if (this.state === "idle" || this.state === "greet" || this.state === "come") { this.state = "idle"; neck = this.graze ? 0.55 : 0; if (d < 7 && !this.rico) { want = toP; neck = 0; } if (this.tm <= 0) { const t = this.pick(5, 15); if (t && Math.hypot(t.x - this.home.x, t.z - this.home.z) < K.roam) { this.target = t; this.state = "wander"; this.tm = 14; } else { this.tm = 2 + this.cave.rng() * 4; this.graze = this.cave.rng() < 0.6; } } }
    else if (this.state === "wander") { if (!this.target || this.tm <= 0 || Math.hypot(this.target.x - this.pos.x, this.target.z - this.pos.z) < 0.9) { this.state = "idle"; this.tm = 2 + this.cave.rng() * 5; this.graze = this.cave.rng() < 0.6; this.target = null; } else sp = K.walk; }
    if (this.lickT > 0) { this.lickT -= dt; neck = 0.35 + 0.25 * Math.sin(this.cave.t * 9); }
    /* update 95: walk into one and it turns to you and gives ground, so it stays in front of you where you can see it */
    const crowd = this.state !== "flee" && d < K.keep && Math.abs(p.pos.y - this.pos.y) < 3; if (crowd) { sp = 0; this.target = null; if (this.state === "wander" || this.state === "come") { this.state = "idle"; this.tm = 2; } }
    if (this.target && sp > 0) want = Math.atan2(this.target.x - this.pos.x, this.target.z - this.pos.z);
    if (crowd) want = toP;
    let dy = want - this.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; const tr = (sp > K.walk * 1.5 ? 4.2 : 2.2) * dt; this.yaw += Math.max(-tr, Math.min(tr, dy));
    let moved = 0; if (sp > 0 && Math.abs(dy) < 1.3) { const st = sp * dt, nx = this.pos.x + Math.sin(this.yaw) * st, nz = this.pos.z + Math.cos(this.yaw) * st; const nd = Math.hypot(nx - p.pos.x, nz - p.pos.z); if (this.ok(nx, nz) && (this.state === "flee" || nd > K.keep || nd >= d)) { this.pos.x = nx; this.pos.z = nz; moved = sp; } else { this.target = null; if (this.state !== "flee") { this.state = "idle"; this.tm = 1; } } }
    if (crowd && d > 0.05) { const st = Math.min(6.5, (K.keep - d) * 5 + 0.6) * dt, bx = this.pos.x - Math.sin(toP) * st, bz = this.pos.z - Math.cos(toP) * st; if (this.ok(bx, bz)) { this.pos.x = bx; this.pos.z = bz; moved = Math.max(moved, Math.min(K.walk, st / dt)); } }
    /* update 95: and it is a body. With its back to the rock it cannot give ground - then it is you who is stopped, a nose's length in front of it */
    if (Math.abs(p.pos.y - this.pos.y) < 3) { const ex = p.pos.x - this.pos.x, ez = p.pos.z - this.pos.z, e = Math.hypot(ex, ez), kb = this.state === "flee" ? K.bodyRun : K.body; if (e < kb && e > 0.01) { const px = this.pos.x + ex / e * kb, pz = this.pos.z + ez / e * kb; if (this.cave.fieldW(px, pz) >= 0.08 && this.cave.floorW(px, pz) !== null) { const cc = this.cave.w.collide(px, pz, 0.4, p.pos.y, 1.7); if (Math.hypot(cc.x - px, cc.z - pz) < 0.02) { p.pos.x = px; p.pos.z = pz; } } } }
    this.speed += (moved - this.speed) * Math.min(1, dt * 6); this.neck += (neck - this.neck) * Math.min(1, dt * 3);
    const f = this.cave.floorW(this.pos.x, this.pos.z); if (f !== null) this.pos.y += (f - this.pos.y) * Math.min(1, dt * 10);
    this.group.position.copy(this.pos); this.group.rotation.y = this.yaw + (CFG.modelYaw.koreanoRun || 0);
    if (this.rig) driveCreature(this.rig, this.speed, dt, this.neck, 0);
    else this.body.position.y = Math.abs(Math.sin(this.cave.t * 6)) * 0.05 * (this.speed > 0.1 ? 1 : 0);
  }
}
