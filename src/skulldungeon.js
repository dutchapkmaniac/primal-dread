// update 91 (prompt 40c): THE DUNGEON in the mountain behind the Great Skull. update 93 (prompt 40d): rebuilt shelter,
// torches, the knight's hall with the stairs under him.
// Rooms and stairs are rasterised from CFG.skull.dungeon.rects on a 1 m grid in the skull's own frame (x across, z out of
// the mouth). One cell = one floor; every edge to rock, every edge to a room it does not open into, every step between two
// floors and every drop between two ceilings gets a drawn wall AND a collider, so nothing drawn can be walked through and
// nothing walkable lacks a wall. You come in between the two front teeth, cross the mouth, take the door in the rock face,
// climb through the knight's hall and the vein chamber, and come out in THE SHELTER: a rounded room of bone inside the skull,
// behind the left eye socket, with one round window cut through the back of the socket (the user's example picture). From
// outside the skull is a skull: a dark socket and the fire's light in it.
import * as THREE from "three";
import { CFG } from "./config.js?v=103";
import { STR } from "../strings.js?v=103";
import { skullToLocal, skullToWorld } from "./skull_shape.js?v=103";
import { boneHeap, boneGeo, mergeAt } from "./bones.js?v=103";

const D = () => CFG.skull.dungeon;
const V_REL = 4.2;   // head room over the stair to the deep
const FOGC = new THREE.Color(0x0b0806);

export class SkullDungeon {
  constructor(skull) {
    this.sk = skull; this.g = skull.g; this.w = skull.w; this.cells = new Map(); this.holes = new Set(); this.lights = []; this.torches = []; this.t = 0;
    const C = D();
    for (const r of C.rects) for (let i = r.x[0]; i < r.x[1]; i++) for (let j = r.z[0]; j < r.z[1]; j++) this.cells.set(i * 4096 + j, r);
    for (const [x0, x1, z0, z1] of C.wells || []) for (let i = x0; i < x1; i++) for (let j = z0; j < z1; j++) { this.cells.delete(i * 4096 + j); this.holes.add(i * 4096 + j); }   /* the stairwell under the knight: no floor here, and no wall round it (his base stands there) */
    this.mat = this.w.mat("t_darkcliff", 1, 1, 0x7a726a); this.mat.side = THREE.DoubleSide; if (this.mat.normalScale) this.mat.normalScale.set(0.5, 0.5);
    this.cutScan();
    this.buildRoof();
    this.build();
    this.buildFace();
    this.buildProps();
    this.buildEye();
    this.buildKnight();
  }
  cell(i, j) { return this.cells.get(i * 4096 + j); }
  fy(r, lz) { return Array.isArray(r.y) ? r.y[0] + (r.y[1] - r.y[0]) * Math.max(0, Math.min(1, (lz - r.z[0]) / (r.z[1] - r.z[0]))) : r.y; }
  cy(r, lz) { const f = this.fy(r, lz); return Math.max(r.ceil !== undefined ? r.ceil : -1e9, r.rel !== undefined ? f + r.rel : -1e9); }
  W(lx, y, lz) { const [x, z] = skullToWorld(lx, lz); return [x, y, z]; }
  inside(x, z) { const [lx, lz] = skullToLocal(x, z); return !!this.cell(Math.floor(lx), Math.floor(lz)); }
  // two neighbouring cells open into each other only if a body fits through: their floor-to-ceiling ranges share 1.6 m
  linked(r, nb, za, zb) { let best = -1e9; for (const z of [za, zb]) best = Math.max(best, Math.min(this.cy(r, z), this.cy(nb, z)) - Math.max(this.fy(r, z), this.fy(nb, z))); return best >= 1.6; }
  // the floor under (x, z) - only for someone IN the room (not on the mountain above it, not on the sand under the eye)
  floorAt(x, z, y) {
    const [lx, lz] = skullToLocal(x, z), r = this.cell(Math.floor(lx), Math.floor(lz));
    if (r) { const f = this.fy(r, lz); if (y >= f - 1.0 && y <= this.cy(r, lz) + 0.4) return f; }   /* not from far below: the stair to the deep runs under the hall */
    if (this.face) { const h = this.faceH(lx, lz); if (h !== null && y >= h - 0.6 && y <= h + 4) return h; }   /* the socket's own floor and the cheek under it: the way out of the window */
    return this.cave ? this.cave.floorAt(x, z, y, lx, lz) : null;
  }
  /* update 94: inside the skull, from the teeth in: nothing hunts you here (a beast on the sand over the cave bit you 22 m under it) */
  sheltered(x, z, y) {
    const [lx, lz] = skullToLocal(x, z), r = this.cell(Math.floor(lx), Math.floor(lz));
    if (r) { const f = this.fy(r, lz); if (y >= f - 1.2 && y <= this.cy(r, lz) + 0.6) return true; }
    if (lz > D().face.z - 0.5 && lz < 17.5 && Math.abs(lx - 1) < 9 && y < 7) return true;   /* the mouth, behind the teeth */
    const cv = this.cave; if (!cv || y > 0.5) return false;
    if (cv.onStair(lx, lz)) return y < cv.stairY(lz) + V_REL;
    const F = cv.grid(cv.F, lx, lz); return F !== null && F > -0.3 && y < cv.yTop;
  }
  /* update 98: no beast sets foot in the Great Skull's mountain: its rooms, the mouth behind the teeth, the cave under it, and
     the skull's own rock (where its face stands higher than a beast can step). Inside it you are safe. */
  beastBarred(x, z) {
    const [lx, lz] = skullToLocal(x, z); if (lx < -80 || lx > 80 || lz < -170 || lz > 40) return false;
    if (this.cell(Math.floor(lx), Math.floor(lz))) return true;
    const F = D().face; if (F && lz > F.z - 4 && lz < 19 && Math.abs(lx - 1) < 11) return true;
    if (this.face) { const h = this.faceH(lx, lz); if (h !== null && h > 1.6) return true; }
    const cv = this.cave; if (cv) { if (cv.onStair(lx, lz)) return true; const Fc = cv.grid(cv.F, lx, lz); if (Fc !== null && Fc > -0.5) return true; }
    return false;
  }
  /* the floor of a hollow under a point (rooms, the stair, the cave), or null */
  under(x, z) { const [lx, lz] = skullToLocal(x, z); if (lx < -70 || lx > 70 || lz < -160 || lz > 30) return null; const r = this.cell(Math.floor(lx), Math.floor(lz)); if (r) return this.fy(r, lz); const cv = this.cave; if (!cv) return null; if (cv.onStair(lx, lz)) return cv.stairY(lz); const F = cv.grid(cv.F, lx, lz); return F !== null && F > -0.5 ? cv.grid(cv.FH, lx, lz) : null; }
  /* update 94: THE SKULL'S CROWN IS SOLID. The mountain is capped 2 m under the scan, and nothing stood on the scan itself: jump onto the
     skull and you sank into it. The scan's top is read once onto a half-metre grid (only what is high: the teeth and the mouth are not
     touched); from above you land on it, from the side it is a wall (player.js). Not for someone in a room or in the socket. */
  buildRoof() {
    const mesh = this.sk.skullMesh; if (!mesh) return; const s = 0.5, x0 = -26, z0 = -26, n = 104, h = new Float32Array(n * n).fill(-999), v = new THREE.Vector3();
    mesh.updateMatrixWorld(true);
    const put = (lx, lz, y) => { const i = Math.floor((lx - x0) / s), j = Math.floor((lz - z0) / s); if (i < 0 || j < 0 || i >= n || j >= n) return; const k = j * n + i; if (y > h[k]) h[k] = y; };
    mesh.traverse((o) => {
      if (!o.isMesh || !o.geometry.index) return; const P = o.geometry.attributes.position, I = o.geometry.index, L = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); const [lx, lz] = skullToLocal(v.x, v.z); L[i * 3] = lx; L[i * 3 + 1] = v.y; L[i * 3 + 2] = lz; }
      for (let k = 0; k < I.count; k += 3) {
        const a = I.getX(k) * 3, b = I.getX(k + 1) * 3, c = I.getX(k + 2) * 3, ax = L[a], ay = L[a + 1], az = L[a + 2], bx = L[b], by = L[b + 1], bz = L[b + 2], cx = L[c], cy = L[c + 1], cz = L[c + 2];
        if (Math.max(ay, by, cy) < 15) continue;
        put(ax, az, ay); put(bx, bz, by); put(cx, cz, cy);
        const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(den) < 1e-9) continue;
        const i0 = Math.floor((Math.min(ax, bx, cx) - x0) / s), i1 = Math.floor((Math.max(ax, bx, cx) - x0) / s), j0 = Math.floor((Math.min(az, bz, cz) - z0) / s), j1 = Math.floor((Math.max(az, bz, cz) - z0) / s);
        for (let j = Math.max(0, j0); j <= Math.min(n - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(n - 1, i1); i++) { const px = x0 + (i + 0.5) * s, pz = z0 + (j + 0.5) * s, u = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / den, w2 = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / den, t = 1 - u - w2; if (u < -0.02 || w2 < -0.02 || t < -0.02) continue; const y = u * ay + w2 * by + t * cy, q = j * n + i; if (y > h[q]) h[q] = y; }
      }
    });
    for (let pass = 0; pass < 2; pass++) { const g = h.slice(); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; if (g[k] > -900) continue; let c = 0, sum = 0; for (const d of [-n - 1, -n, -n + 1, -1, 1, n - 1, n, n + 1]) if (g[k + d] > -900) { c++; sum += g[k + d]; } if (c >= 5) h[k] = sum / c; } }
    this.roof = { x0, z0, s, n, h };
  }
  roofAt(lx, lz) { const R = this.roof; if (!R) return null; const i = Math.floor((lx - R.x0) / R.s), j = Math.floor((lz - R.z0) / R.s); if (i < 0 || j < 0 || i >= R.n || j >= R.n) return null; const y = R.h[j * R.n + i]; return y >= 17 ? y : null; }
  roofFor(x, z, y) { if (!this.roof || y < 13) return null; const [lx, lz] = skullToLocal(x, z); const rf = this.roofAt(lx, lz); if (rf === null || y < rf - 3.2) return null; return this.floorAt(x, z, y) === null ? rf : null; }
  /* a wall only where the mountain fills the skull (the brow over the socket is an overhang: under it you walk out of the window) */
  wallAt(x, z, y) { if (!this.roof || y < 13) return false; const [lx, lz] = skullToLocal(x, z); const rf = this.roofAt(lx, lz); if (rf === null || rf <= y + 0.75 || this.floorAt(x, z, y) !== null) return false; return this.w.groundHeight(x, z, rf - 1) >= rf - 4.5; }
  /* update 94: the window has the socket's own outline (it was a perfect circle: "a different shape than the actual eye"). Radius at angle a
     in the (x, y) plane round the window's centre, read off the scan; flat along the floor so you still walk out of it. */
  winR(a) { const W = D().eye.win; let r = W.r; if (W.shape) { const n = W.shape.r.length, t = ((((a / (Math.PI * 2)) % 1) + 1) % 1) * n, i = Math.floor(t) % n, f = t - Math.floor(t); r = (W.shape.r[i] * (1 - f) + W.shape.r[(i + 1) % n] * f) * W.shape.k; } const sn = -Math.sin(a); if (sn > 1e-3) r = Math.min(r, (W.y - 0.02) / sn); return r; }
  faceH(lx, lz) { const F = this.face, i = Math.floor((lx - F.x0) / F.s), j = Math.floor((lz - F.z0) / F.s); if (i < 0 || j < 0 || i >= F.nx || j >= F.nz) return null; const h = F.h[j * F.nx + i]; return h > -900 ? h : null; }
  // how dark it is in here: the day reaches a few metres past the door, then it is torch light
  envK(p, dayK = 0) {
    const [lx, lz] = skullToLocal(p.pos.x, p.pos.z), r = this.cell(Math.floor(lx), Math.floor(lz));
    if (r) { const f = this.fy(r, lz); if (p.pos.y >= f - 3 && p.pos.y <= this.cy(r, lz) + 0.4) { if (r.id === "eye") return null;   /* update 94: the shelter looks out on the valley - it keeps the real hour (it held a dusk of its own: daylight in the window at midnight) */ const t = r.id === "entry" ? Math.max(0, Math.min(1, (D().face.z - 0.5 - lz) / 9)) : 1; return dayK + (0.86 - dayK) * t; } }
    return this.cave ? this.cave.envK(p, dayK, lx, lz) : null;
  }
  applyFog(scene, p) {
    if (!scene.fog) return; const [lx, lz] = skullToLocal(p.pos.x, p.pos.z), r = this.cell(Math.floor(lx), Math.floor(lz));
    let t = 0, far = 70; if (r && r.id !== "eye" && p.pos.y <= this.cy(r, lz) + 0.4 && p.pos.y >= this.fy(r, lz) - 3) t = r.id === "entry" ? Math.max(0, Math.min(1, (D().face.z - 0.5 - lz) / 9)) : 1; else if (this.cave && this.cave.inside(p, lx, lz)) { t = 1; far = 95; }
    if (!t) return; scene.fog.color.lerp(FOGC, t); scene.fog.near += (6 - scene.fog.near) * t; scene.fog.far += (far - scene.fog.far) * t; if (scene.background && scene.background.isColor) scene.background.lerp(FOGC, t);
  }
  // ---------------- the scan: seen from outside only, and opened wherever a room runs through it ----------------
  // (v91 cut the GLB offline for the rooms of that day and drew it double-sided: the shelter was full of the skull's brown
  // inside faces and slivers of it stood in the stairs. Now the untouched scan is loaded, its inside faces are not drawn
  // at all, and every triangle that reaches into a room is dropped here, for whatever rooms the config has today.)
  cutScan() {
    const mesh = this.sk.skullMesh; if (!mesh) return; const C = D(), E = C.eye, v = new THREE.Vector3(), w3 = new THREE.Vector3();
    mesh.updateMatrixWorld(true);
    const inRoom = (lx, y, lz, pad) => { for (const r of C.rects) { if (r.id === "eye" || lx < r.x[0] - pad || lx > r.x[1] + pad || lz < r.z[0] - pad || lz > r.z[1] + pad) continue; const f = this.fy(r, lz); if (y > f - 0.3 && y < this.cy(r, lz) + 0.35) return true; } return false; };
    const inShell = (lx, y, lz) => { const a = (lx - E.x) / (E.r[0] + 0.3), b = (y - (E.y + E.cy)) / (E.r[1] + 0.3), c = (lz - E.z) / (E.r[2] + 0.3); return a * a + b * b + c * c < 1; };
    const inBore = (lx, y, lz) => lz > E.z + 1 && lz < E.win.zMax && Math.hypot(lx - E.x, y - (E.y + E.win.y)) < this.winR(Math.atan2(y - (E.y + E.win.y), lx - E.x)) + 0.1;   /* the round window through the back of the socket */
    mesh.traverse((o) => {
      if (!o.isMesh || !o.geometry.index) return;
      o.material = o.material.clone(); o.material.side = THREE.FrontSide;
      const P = o.geometry.attributes.position, I = o.geometry.index, memo = new Int8Array(P.count), keep = [];
      const L = (i) => { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); const [lx, lz] = skullToLocal(v.x, v.z); return [lx, v.y, lz]; };
      const bad = (i) => { if (!memo[i]) { const [lx, y, lz] = L(i); memo[i] = inRoom(lx, y, lz, 0.35) || inShell(lx, y, lz) ? 1 : 2; } return memo[i] === 1; };
      for (let k = 0; k < I.count; k += 3) {
        const a = I.getX(k), b = I.getX(k + 1), c = I.getX(k + 2); if (bad(a) || bad(b) || bad(c)) continue;
        v.fromBufferAttribute(P, a).add(w3.fromBufferAttribute(P, b)).add(w3.fromBufferAttribute(P, c)).multiplyScalar(1 / 3).applyMatrix4(o.matrixWorld); const [lx, lz] = skullToLocal(v.x, v.z);
        if (inRoom(lx, v.y, lz, 0.2) || inShell(lx, v.y, lz) || inBore(lx, v.y, lz)) continue;
        if (lz > E.z && lz < E.win.zMax + 1.5 && Math.hypot(lx - E.x, v.y - (E.y + E.win.y)) < E.win.r * 1.5 + 2) { const A = L(a), B = L(b), Q = L(c), mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]; if ([A, B, Q, mid(A, B), mid(B, Q), mid(Q, A)].some((q) => inBore(q[0], q[1], q[2]))) continue; }   /* update 94 */
        keep.push(a, b, c);
      }
      if (keep.length !== I.count) { const g2 = o.geometry.clone(); g2.setIndex(keep); o.geometry = g2; }
    });
  }
  build() {
    const pos = [], uv = [], idx = [], w = this.w;
    const quad = (a, b, c, d, us = 3) => { const k = pos.length / 3; for (const p of [a, b, c, d]) pos.push(...this.W(p[0], p[1], p[2])); const L = Math.hypot(b[0] - a[0], b[2] - a[2]) + Math.abs(b[1] - a[1]) * 0.3, Hh = Math.hypot(d[0] - a[0], d[2] - a[2], d[1] - a[1]); const u0 = (a[0] + a[2]) / us; uv.push(u0, a[1] / us, u0 + L / us, b[1] / us, u0 + L / us, (b[1] + Hh) / us, u0, (a[1] + Hh) / us); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    const solid = (lx, lz, y0, y1) => { const [x, z] = skullToWorld(lx, lz); w.addTree(x, z, 0.42, "rock", y0, y1); };
    const open = (r, side) => r.open === side;
    for (const [key, r] of this.cells) {
      const i = Math.round(key / 4096), j = key - i * 4096, vis = !r.novis;
      const f0 = this.fy(r, j), f1 = this.fy(r, j + 1), c0 = this.cy(r, j), c1 = this.cy(r, j + 1);
      if (vis) {
        if (Array.isArray(r.y)) {   // a stair: two treads a metre, each with its riser (you walk the ramp under them)
          for (let h = 0; h < 2; h++) { const za = j + h * 0.5, zb = za + 0.5, ya = this.fy(r, za), yb = this.fy(r, zb), up = r.y[1] > r.y[0]; const yt = up ? yb : ya; quad([i, yt, za], [i + 1, yt, za], [i + 1, yt, zb], [i, yt, zb]); const zr = up ? za : zb; quad([i, up ? ya : yb, zr], [i + 1, up ? ya : yb, zr], [i + 1, yt, zr], [i, yt, zr]); }
        } else quad([i, f0, j], [i + 1, f0, j], [i + 1, f1, j + 1], [i, f1, j + 1]);
        quad([i, c0, j], [i + 1, c0, j], [i + 1, c1, j + 1], [i, c1, j + 1]);
      }
      // the four edges: [neighbour di, dj, edge end A (lx, lz), edge end B, outward nx, nz, name]
      for (const [di, dj, ax, az, bx, bz, nx, nz, side] of [[-1, 0, i, j, i, j + 1, -1, 0, "x0"], [1, 0, i + 1, j, i + 1, j + 1, 1, 0, "x1"], [0, -1, i, j, i + 1, j, 0, -1, "z0"], [0, 1, i, j + 1, i + 1, j + 1, 0, 1, "z1"]]) {
        const nb0 = this.cell(i + di, j + dj), nb = nb0 && (nb0 === r || this.linked(r, nb0, az, bz)) ? nb0 : null;   /* update 93: a room above or below is rock to this one (the entry's wall was open for a metre under the shelter) */
        const fa = this.fy(r, az), fb = this.fy(r, bz), ca = this.cy(r, az), cb = this.cy(r, bz);
        if (!nb) {
          if (!vis || open(r, side) || this.holes.has((i + di) * 4096 + j + dj)) continue;
          quad([ax, fa - 0.1, az], [bx, fb - 0.1, bz], [bx, cb, bz], [ax, ca, az]);
          for (const t of [0.17, 0.5, 0.83]) solid(ax + (bx - ax) * t + nx * 0.42, az + (bz - az) * t + nz * 0.42, Math.min(fa, fb) - 0.4, Math.max(ca, cb) + 0.6);
          continue;
        }
        if (nb === r) continue;
        const ga = this.fy(nb, az), gb = this.fy(nb, bz), ha = this.cy(nb, az), hb = this.cy(nb, bz);
        // a step between the two floors: drawn once (from the higher side), solid for whoever stands on the lower one
        if (fa - ga > 0.05 || fb - gb > 0.05) {
          /* update 95: beside a stair the side wall follows the TREADS (it followed the ramp under them, so a saw-tooth of open triangles stood between the wall and each tread) */
          if (vis && Array.isArray(r.y) && nx !== 0) { const up = r.y[1] > r.y[0]; for (let h = 0; h < 2; h++) { const za = j + h * 0.5, zb = za + 0.5, yt = up ? this.fy(r, zb) : this.fy(r, za), g0 = Math.min(this.fy(nb, za), yt), g1 = Math.min(this.fy(nb, zb), yt); if (yt - Math.min(g0, g1) > 0.01) quad([ax, g0, za], [ax, g1, zb], [ax, yt, zb], [ax, yt, za]); } }
          else if (vis) quad([ax, Math.min(ga, fa), az], [bx, Math.min(gb, fb), bz], [bx, fb, bz], [ax, fa, az]);
          if (Math.max(fa - ga, fb - gb) > 0.62) for (const t of [0.17, 0.5, 0.83]) solid(ax + (bx - ax) * t - nx * 0.42, az + (bz - az) * t - nz * 0.42, Math.min(ga, gb) - 0.4, Math.min(fa, fb) - 0.3);
        }
        // a drop between the two ceilings: the lintel over the opening, drawn from the higher side
        if (vis && !nb.novis && (ca - ha > 0.05 || cb - hb > 0.05)) quad([ax, Math.min(ha, ca), az], [bx, Math.min(hb, cb), bz], [bx, cb, bz], [ax, ca, az]);
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, this.mat); m.receiveShadow = true; this.g.scene.add(m); this.mesh = m;
  }
  // the rock face inside the mouth with the door in it
  buildFace() {
    const F = D().face, w = this.w, pos = [], uv = [], idx = [];
    const quad = (x0, x1, y0, y1) => { const k = pos.length / 3; for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) { pos.push(...this.W(x, y, F.z)); uv.push(x / 3, y / 3); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    quad(F.x[0], F.door[0], -0.4, F.h); quad(F.door[1], F.x[1], -0.4, F.h); quad(F.door[0], F.door[1], F.doorH, F.h);
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    this.g.scene.add(new THREE.Mesh(geo, this.mat));
    for (let x = F.x[0] + 0.25; x < F.x[1]; x += 0.5) { if (x > F.door[0] && x < F.door[1]) continue; const [wx, wz] = skullToWorld(x, F.z - 0.35); w.addTree(wx, wz, 0.42, "rock", -1, F.h); }
    // a frame of bone round the door: two leg bones and a lintel
    const bone = this.sk.boneMat;
    for (const x of [F.door[0] - 0.25, F.door[1] + 0.25]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, F.doorH + 0.5, 8), bone); p.position.set(...this.W(x, (F.doorH + 0.5) / 2 - 0.1, F.z + 0.25)); this.g.scene.add(p); for (const y of [0.1, F.doorH + 0.35]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), bone); k.position.set(...this.W(x, y, F.z + 0.25)); k.scale.set(1, 0.7, 1); this.g.scene.add(k); } }
    { const L = F.door[1] - F.door[0] + 1.3, l = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, L, 8), bone); l.position.set(...this.W((F.door[0] + F.door[1]) / 2, F.doorH + 0.5, F.z + 0.25)); l.rotation.z = Math.PI / 2; l.rotation.y = CFG.skull.skullCave.yaw; this.g.scene.add(l); }
    this.mouthPos = new THREE.Vector3(...this.W(1, 0, 17.5));
    // the sand between the teeth and the door (the lattice cells under the face are not drawn)
    { const sm = this.w.mat("t_bonesand", 1, 1, CFG.skull.floorColor), pg = [], ug = []; for (const [x, z] of [[F.x[0], F.z - 3.5], [F.x[1], F.z - 3.5], [F.x[1], F.z + 5], [F.x[0], F.z + 5]]) { pg.push(...this.W(x, 0.025, z)); const [wx, wz] = skullToWorld(x, z); ug.push(wx / 14, -wz / 14); } const ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.Float32BufferAttribute(pg, 3)); ge.setAttribute("uv", new THREE.Float32BufferAttribute(ug, 2)); ge.setIndex([0, 2, 1, 0, 3, 2]); ge.computeVertexNormals(); const m = new THREE.Mesh(ge, sm); m.receiveShadow = true; this.g.scene.add(m); }
  }
  torchInit() {
    if (!this.torchMats) this.torchMats = { iron: new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.7, metalness: 0.6 }), wood: new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 1 }), head: new THREE.MeshStandardMaterial({ color: 0x1c140c, roughness: 1, emissive: 0xff5a10, emissiveIntensity: 0.9 }), flame: this.g.assets.flame ? new THREE.MeshBasicMaterial({ map: this.g.assets.flame, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }) : new THREE.MeshBasicMaterial({ color: 0xff8a30, transparent: true, opacity: 0.85 }) };
    if (!this.torchHW) this.torchHW = { iron: [], wood: [], head: [] };
  }
  // update 93: a torch in an iron ring on the wall (the user: "replace these lanterns for torches on the walls").
  // [lx, y, lz, nx, nz]: where its foot meets the wall, and the wall's normal into the room
  /* no-lag (update 93): 27 torches were 9 draw calls each (five pieces of hardware and two two-sided flames) = 243 calls in any view toward
     the skull. Now the hardware of ALL torches is three meshes (finishTorches), and a torch is one flame card that faces you, drawn within 60 m. */
  torch(lx, y, lz, nx, nz) {
    const scene = this.g.scene, p = this.W(lx, y, lz), [ax, az] = skullToWorld(0, 0), [bx, bz] = skullToWorld(nx, nz), dx = bx - ax, dz = bz - az;
    this.torchInit();
    const one = new THREE.Vector3(1, 1, 1), base = new THREE.Matrix4().compose(new THREE.Vector3(p[0], p[1], p[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.atan2(dx, dz), 0)), one);   /* local +z = out of the wall */
    const hw = (kind, geo, x, yy, z, rx = 0) => this.torchHW[kind].push([geo, base.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, yy, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), one))]);
    hw("iron", new THREE.BoxGeometry(0.16, 0.36, 0.05), 0, 0, 0.03);
    hw("iron", new THREE.TorusGeometry(0.075, 0.018, 6, 12), 0, 0.06, 0.2, Math.PI / 2 - 0.5);
    hw("iron", new THREE.BoxGeometry(0.035, 0.035, 0.2), 0, 0.04, 0.11);
    hw("wood", new THREE.CylinderGeometry(0.03, 0.04, 0.74, 7), 0, 0.18, 0.26, 0.5);
    hw("head", new THREE.CylinderGeometry(0.075, 0.05, 0.2, 8), 0, 0.52, 0.45, 0.5);
    const fp = new THREE.Vector3(0, 0.86, 0.52).applyMatrix4(base), flame = new THREE.Mesh(this.flameGeo || (this.flameGeo = new THREE.PlaneGeometry(0.4, 0.56)), this.torchMats.flame); flame.position.copy(fp); scene.add(flame);
    const l = new THREE.PointLight(0xffa050, 4.2, 20, 1.6); l.position.set(p[0] + (dx) * 0.55, p[1] + 0.9, p[2] + dz * 0.55); scene.add(l); this.lights.push(l);
    this.torches.push({ flame, light: l, x: fp.x, y: fp.y, z: fp.z, ph: this.torches.length * 1.7 });
  }
  finishTorches() {
    const H = this.torchHW; if (!H) return; this.torchHW = null;
    for (const k of ["iron", "wood", "head"]) if (H[k].length) this.g.scene.add(new THREE.Mesh(mergeAt(H[k]), this.torchMats[k]));
  }
  update(dt) {
    this.t += dt; const cam = this.g.camera.position;
    for (const T of this.torches) { const d2 = (T.x - cam.x) ** 2 + (T.z - cam.z) ** 2 + (T.y - cam.y) ** 2, on = d2 < 60 * 60; T.flame.visible = on; if (!on) continue; const k = 0.82 + 0.18 * Math.sin(this.t * 9 + T.ph) * Math.cos(this.t * 13 + T.ph); T.light.intensity = 4.2 * k; T.flame.scale.set(0.92 + 0.1 * Math.sin(this.t * 14 + T.ph * 2), 0.9 + 0.22 * Math.sin(this.t * 11 + T.ph), 1); T.flame.rotation.y = Math.atan2(cam.x - T.x, cam.z - T.z); }
    if (this.day !== this.g.dayNum) { this.day = this.g.dayNum; if (this.pick) { this.pick.left = true; this.pick.mesh.visible = true; } }
    if (this.cave) this.cave.update(dt);
  }
  interact(consider, p) {
    const g = this.g, S = STR.skull;
    if (this.pick && this.pick.left && Math.hypot(p.pos.x - this.pick.x, p.pos.z - this.pick.z) < 3.2) consider(this.pick.x, this.pick.z, this.pick.y, `${S.takePick} [${STR.interact}]`, () => { if (!p.inv.add("pickaxe", 1)) { g.ui.toast(STR.inventoryFull); g.audio.sDeny(); return; } this.pick.left = false; this.pick.mesh.visible = false; g.audio.sPickup(); g.ui.renderHotbar(p.inv); g.ui.toast(S.pickTaken); });
    if (this.cave) this.cave.interact(consider, p);
    /* update 98: pray to the knight once a day - he fills your hunger. You pray from the hall floor before his stairwell. */
    const KP = this.knightPos; if (KP && Math.abs(p.pos.y - KP[1]) < 2.4) { const kd = Math.hypot(p.pos.x - KP[0], p.pos.z - KP[2]);
      if (kd < 4.5) { const kr = Math.min(kd, 1.2), kx = p.pos.x + (KP[0] - p.pos.x) / (kd || 1) * kr, kz = p.pos.z + (KP[2] - p.pos.z) / (kd || 1) * kr;
        if (this.prayDay === g.dayNum) consider(kx, kz, p.pos.y, S.prayDone, () => { g.ui.toast(S.prayDone); g.audio.sDeny(); }, undefined, 3);
        else consider(kx, kz, p.pos.y, `${S.pray} [${STR.interact}]`, () => { this.prayDay = g.dayNum; p.hu = 100; g.ui.bars(p.hp, p.en, p.hu); g.audio.sPickup(); g.ui.toast(S.prayed); }); } }
  }
  buildProps() {
    const C = D(), A = this.g.assets.glb, w = this.w, sk = this.sk, scene = this.g.scene;
    for (const [lx, y, lz, nx, nz] of C.torches) this.torch(lx, y, lz, nx, nz);
    // bone heaps in the corners: long bones made in code (the 4k skull copies read as blobs up close)
    for (const [lx, lz, y = 0.06] of C.piles) { const p = this.W(lx, y, lz), m = new THREE.Mesh(boneHeap(26, 1.5, sk.rng, [0.7, 1.7], 0.075), sk.boneMat); m.position.set(p[0], p[1], p[2]); m.rotation.y = sk.rng() * 6.28; m.castShadow = false; scene.add(m); w.addTree(p[0], p[2], 1.25, "bone", y - 0.5, y + 2.5); }
    // the fossil veins (the three stones that always give one) and the chest that fills again each day
    for (const [lx, lz, y] of C.veins) { const p = this.W(lx, y, lz); sk.addStone(p[0], p[2], y, true); }
    const ch = A.sv_chest; if (ch) { const [lx, lz, y] = C.chest, p = this.W(lx, y, lz), m = ch.model.clone(); m.position.set(p[0], p[1], p[2]); m.rotation.y = CFG.skull.skullCave.yaw + Math.PI / 2; scene.add(m); this.chest = { x: p[0], z: p[2], y, opened: false, knife: false, snake: false, treasure: true, bone: true, daily: true, mesh: m }; w.chests.push(this.chest); w.addTree(p[0], p[2], 0.7, "chest", y - 0.5, y + 2); }
    // update 93: the pickaxe in the hall's corner - the thing itself, leaning in the corner, there again every morning
    if (C.pick) {
      const [lx, lz, turn = 0.8] = C.pick, p = this.W(lx, 0.06, lz), grp = new THREE.Group();
      const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2c, roughness: 0.95 }), iron = new THREE.MeshStandardMaterial({ color: 0x55585c, roughness: 0.55, metalness: 0.75 });
      const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.95, 8), wood); haft.position.y = 0.475; grp.add(haft);
      for (const s of [-1, 1]) { const tine = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.36, 6), iron); tine.rotation.z = -s * (Math.PI / 2 - 0.22); tine.position.set(s * 0.2, 0.9, 0); grp.add(tine); }
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.09, 0.075), iron); eye.position.y = 0.94; grp.add(eye);
      grp.position.set(p[0], p[1], p[2]); grp.rotation.set(0.42, CFG.skull.skullCave.yaw + turn, 0.12, "YXZ"); scene.add(grp);
      this.pick = { x: p[0], z: p[2], y: 0.06, mesh: grp, left: true };
    }
  }
  boneTex() { const cv = document.createElement("canvas"); cv.width = cv.height = 256; const c = cv.getContext("2d"); c.fillStyle = "#d9cdb8"; c.fillRect(0, 0, 256, 256); let s = 77; const r = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    for (let k = 0; k < 260; k++) { const x = r() * 256, y = r() * 256, rad = 8 + r() * 46, g = c.createRadialGradient(x, y, 0, x, y, rad), dark = r() < 0.55; g.addColorStop(0, dark ? "rgba(96,78,58,0.10)" : "rgba(255,250,236,0.10)"); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { c.setTransform(1, 0, 0, 1, ox, oy); c.fillRect(x - rad, y - rad, rad * 2, rad * 2); } } c.setTransform(1, 0, 0, 1, 0, 0);
    c.strokeStyle = "rgba(70,54,38,0.16)"; c.lineWidth = 0.8; for (let k = 0; k < 16; k++) { let x = r() * 256, y = r() * 256; c.beginPath(); c.moveTo(x, y); for (let n = 0; n < 7; n++) { x += (r() - 0.5) * 34; y += (r() - 0.2) * 22; c.lineTo(x, y); } c.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
  // ---------------- THE SHELTER (update 93) ----------------
  // A rounded room of bone inside the skull, behind the left socket - the user's example picture: smooth bone walls, one
  // round window (the eye) looking over the valley, a ledge with the sleeping bag, the fire in a ring of stones, a coil of
  // rope. The window is bored through the back of the socket; its reveal is fitted to the scan by rays, with a flange of
  // bone behind the scan's cut edge, so there is no gap to see through. Nothing is added to the socket itself.
  buildEye() {
    const E = D().eye, sk = this.sk, w = this.w, scene = this.g.scene, yaw = CFG.skull.skullCave.yaw, mesh = sk.skullMesh;
    const [rx, ry, rz] = E.r, cx = E.x, cz = E.z, fy = E.y, cyc = fy + E.cy, wy = fy + E.win.y, wr = E.win.r;
    const c = this.W(cx, fy, cz); this.eyePos = new THREE.Vector3(c[0], c[1], c[2]); this.climbFoot = this.W(cx, 0, E.win.zMax + 6);
    if (!mesh) return;
    mesh.updateMatrixWorld(true);
    const bone = new THREE.MeshStandardMaterial({ map: this.boneTex(), color: 0xe4d9c4, roughness: 0.9, side: THREE.DoubleSide });   /* its own smooth bone: the scan's texture is an atlas and tiled into leopard blotches */
    const nz3 = (a, b, c2) => Math.sin(a * 1.7 + b * 2.3) * 0.5 + Math.sin(b * 3.1 + c2 * 1.3 + 1.7) * 0.3 + Math.sin(c2 * 2.9 + a * 0.7 + 4.1) * 0.2;
    // the shell: an ellipsoid seen from inside, with the window and the door left open
    const NU = 64, NV = 30, P = [], UV = [], I = [], zOn = (x, y) => cz + rz * Math.sqrt(Math.max(0.02, 1 - ((x - cx) / rx) ** 2 - ((y - cyc) / ry) ** 2)) - 0.15;
    const R = (a) => this.winR(a);
    /* update 94: the bumps went round the room without meeting themselves (sin of 3.4 x the angle): where the last column met the first the wall stood open in a
       thin slit from floor to roof, and at the top every column ended at its own height. Now they are a function of the direction itself, and fade out at the pole. */
    const pt = (u, v) => { const th = u / NU * Math.PI * 2, ph = v / NV * Math.PI, k = 1 + 0.03 * Math.min(1, Math.sin(ph) * 3) * nz3(Math.cos(th) * 2, ph * 3, Math.sin(th) * 2 + ph); const q = [cx + rx * k * Math.sin(ph) * Math.cos(th), cyc + ry * k * Math.cos(ph), cz + rz * k * Math.sin(ph) * Math.sin(th), 0]; if (q[2] > cz) { const d = Math.hypot(q[0] - cx, q[1] - wy), a = d > 1e-4 ? Math.atan2(q[1] - wy, q[0] - cx) : th, w2 = R(a); if (d < w2) { q[0] = cx + w2 * Math.cos(a); q[1] = wy + w2 * Math.sin(a); q[2] = zOn(q[0], q[1]); q[3] = 1; } } return q; };   /* q[3]: drawn onto the window's rim */
    for (let v = 0; v <= NV; v++) for (let u = 0; u <= NU; u++) { const q = pt(u, v); P.push(...this.W(q[0], q[1], q[2])); UV.push(u / NU * 7, v / NV * 3.5); }
    const inWin = (q) => q[2] > cz && Math.hypot(q[0] - cx, q[1] - wy) < wr, inDoor = (q) => q[2] < cz - 1 && Math.abs(q[0] - cx) < 1.5 && q[1] < fy + 3.25;
    for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { const q = [pt(u, v), pt(u + 1, v), pt(u, v + 1), pt(u + 1, v + 1)], mid = [0, 1, 2].map((k) => (q[0][k] + q[1][k] + q[2][k] + q[3][k]) / 4); if (Math.max(q[0][1], q[1][1], q[2][1], q[3][1]) < fy - 0.02 || (q[0][3] && q[1][3] && q[2][3] && q[3][3]) || inDoor(mid)) continue; const a = v * (NU + 1) + u, b = a + 1, c2 = a + NU + 1, d = c2 + 1; I.push(a, c2, b, b, c2, d); }
    const mk = (pos, uv, idx, mat) => { const ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); ge.setIndex(idx); ge.computeVertexNormals(); const m = new THREE.Mesh(ge, mat); m.receiveShadow = true; scene.add(m); return m; };
    mk(P, UV, I, bone);
    // update 94: the door. The shell's opening is cut along its own quads (ragged, up to 0.4 m wider than the stair) and the stair's walls stop 0.7 m short of the
    // shell near the floor: slits you saw the sky through. A collar of bone stands just behind the shell round the opening, and jambs, a lintel and a threshold run
    // from the collar's edge to the stair - the doorway is one closed piece.
    { const dp = [], du = [], di = [], S2 = 1.045, dh = 3.6, zb = -2.0, zc = (x, y) => cz - rz * S2 * Math.sqrt(Math.max(0.02, 1 - ((x - cx) / (rx * S2)) ** 2 - ((y - cyc) / (ry * S2)) ** 2));
      const q4 = (a, b, c2, d) => { const k = dp.length / 3; for (const p of [a, b, c2, d]) { dp.push(...this.W(p[0], p[1], p[2])); du.push((p[0] + p[2]) / 1.3, p[1] / 1.3); } di.push(k, k + 1, k + 2, k, k + 2, k + 3); };
      const ys = []; for (let y = fy - 0.25; y < fy + dh - 0.05; y += 0.35) ys.push(y); ys.push(fy + dh);
      for (let n = 0; n < ys.length - 1; n++) { const y0 = ys[n], y1 = ys[n + 1]; for (const s of [-1, 1]) {
        for (let m = 0; m < 3; m++) { const xa = cx + s * (1.49 + m * 0.36), xb = cx + s * (1.49 + (m + 1) * 0.36); q4([xa, y0, zc(xa, y0)], [xb, y0, zc(xb, y0)], [xb, y1, zc(xb, y1)], [xa, y1, zc(xa, y1)]); }
        const xj = cx + s * 1.49; q4([xj, y0, zb], [xj, y0, zc(xj, y0)], [xj, y1, zc(xj, y1)], [xj, y1, zb]); } }
      const yt = fy + dh, N2 = 14, x0 = cx - 2.57, dx = 5.14 / N2; for (let m = 0; m < N2; m++) { const xa = x0 + m * dx, xb = xa + dx; q4([xa, yt, zc(xa, yt)], [xb, yt, zc(xb, yt)], [xb, yt + 0.8, zc(xb, yt + 0.8)], [xa, yt + 0.8, zc(xa, yt + 0.8)]); if (xb > cx - 1.5 && xa < cx + 1.5) q4([xa, yt, zb], [xb, yt, zb], [xb, yt, zc(xb, yt)], [xa, yt, zc(xa, yt)]); }
      q4([cx - 1.49, fy + 0.012, zb], [cx + 1.49, fy + 0.012, zb], [cx + 1.49, fy + 0.012, cz - 3.1], [cx - 1.49, fy + 0.012, cz - 3.1]);
      mk(dp, du, di, bone); }
    // the floor: worn bone, darker where feet and fire have been
    { const fm = bone.clone(); fm.color.set(0x9c8f7c); const fp = [...this.W(cx, fy, cz)], fu = [0, 0], fi = [], N = 40, k = Math.sqrt(Math.max(0.05, 1 - (E.cy / ry) ** 2)) + 0.06; for (let n = 0; n < N; n++) { const a = n / N * Math.PI * 2, lx = cx + Math.cos(a) * rx * k, lz = cz + Math.sin(a) * rz * k; fp.push(...this.W(lx, fy, lz)); fu.push(Math.cos(a) * 2, Math.sin(a) * 2); fi.push(0, 1 + (n + 1) % N, 1 + n); } mk(fp, fu, fi, fm); this.eyeFloorR = [rx * (k - 0.06), rz * (k - 0.06)]; }
    // the window's reveal: a ring of bone from the shell out to the scan, fitted by rays from in front; and behind the
    // scan's cut edge a flange, so the bore's rim is bone wherever the triangles were dropped
    { const rc = new THREE.Raycaster(); rc.far = 40; const [ax, az] = skullToWorld(0, 0), [bx, bz] = skullToWorld(0, 1), back = new THREE.Vector3(ax - bx, 0, az - bz).normalize(), N = 72, rp = [], ru = [], ri = [], rf = [], zs = [], zm = [], zf = [];
      /* the rays are cast at the part of the scan round the socket only: against the whole scan (30,000 triangles, 3 ms a ray) they took a second of the loading */
      const nearM = (() => { const pos = [], v3 = new THREE.Vector3(), tri = []; mesh.traverse((o) => { if (!o.isMesh) return; const Pa = o.geometry.attributes.position, Ia = o.geometry.index, cnt = Ia ? Ia.count : Pa.count, flip = o.matrixWorld.determinant() < 0;
          for (let k = 0; k < cnt; k += 3) { tri.length = 0; let ok = false; for (const q of flip ? [0, 2, 1] : [0, 1, 2]) { v3.fromBufferAttribute(Pa, Ia ? Ia.getX(k + q) : k + q).applyMatrix4(o.matrixWorld); tri.push(v3.x, v3.y, v3.z); const [lx, lz] = skullToLocal(v3.x, v3.z); if (lz > cz && Math.hypot(lx - cx, v3.y - wy) < wr + 3.5) ok = true; } if (ok) pos.push(...tri); } });
        const ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); return new THREE.Mesh(ge, new THREE.MeshBasicMaterial()); })();
      for (let n = 0; n < N; n++) { const a = n / N * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), wr = R(a), wr0 = wr; let h = null; for (let dr = 0.2; dr < 1.4 && !h; dr += 0.15) { rc.set(new THREE.Vector3(...this.W(cx + (wr0 + dr) * ca, wy + (wr0 + dr) * sa, 30)), back); h = rc.intersectObject(nearM, false)[0]; } zs.push(Math.max(cz + rz + 0.3, Math.min(E.win.zMax - 0.4, h ? 30 - h.distance : cz + rz + 2)));
        /* update 95: and where the socket's own surface stands 0.9 m and 1.9 m outside the rim (it climbs two metres toward the nose) */
        for (const [dr, list] of [[0.9, zm], [1.9, zf]]) { rc.set(new THREE.Vector3(...this.W(cx + (wr0 + dr) * ca, wy + (wr0 + dr) * sa, 30)), back); const h2 = rc.intersectObject(nearM, false)[0]; list.push(h2 ? 30 - h2.distance : null); } }
      /* the flange behind the scan's cut edge was FLAT (at the bore's own depth): on the nose side the socket's wall rises two metres in front of it, and from the
         left you looked between the two, through the hollow skull, at the sky - a bright sliver in the eye. Now it follows the socket's own surface, just behind it. */
      const sm3 = (list, n, fb) => { let s = 1e9; for (const d of [-2, -1, 0, 1, 2]) { const v = list[(n + d + N) % N]; if (v !== null) s = Math.min(s, v); } return s < 1e8 ? s : fb; };   /* the deepest of the five round it: an average stood out through the socket beside the nose as a dark patch */
      /* update 94: the reveal no longer starts inside the room (a second rim) and no longer leaves sky between itself and the shell's edge:
         it starts just behind the shell's rim, and behind the shell a flange backs the rim all round. Six points per angle:
         flange far, flange near, the reveal's start, the scan, and the two of the flange behind the scan's cut edge */
      const inE = (x, y) => { const q = ((x - cx) / rx) ** 2 + ((y - cyc) / ry) ** 2; return q > 0.88 ? Math.sqrt(0.88 / q) : 1; };
      for (let n = 0; n < N; n++) { const a = n / N * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), wr = R(a), sill = wy + (wr + 0.03) * sa < fy + 0.15, zo = (zs[n] + zs[(n + 1) % N] + zs[(n + N - 1) % N]) / 3;
        const at = (dr, off) => { let x = cx + (wr + dr) * ca, y = wy + (wr + dr) * sa; const k = inE(x, y); x = cx + (x - cx) * k; y = cyc + (y - cyc) * k; const z = zOn(x, y), nx = (x - cx) / (rx * rx), ny = (y - cyc) / (ry * ry), nz = (z - cz) / (rz * rz), nl = Math.hypot(nx, ny, nz) || 1; return this.W(x + nx / nl * off, y + ny / nl * off, z + nz / nl * off); };   /* off the shell along its own normal: straight back along z it came through the wall where the wall is steep (thin slivers over the window) */
        const c0 = this.W(cx + wr * ca, wy + wr * sa, zOn(cx + wr * ca, wy + wr * sa));   /* exactly the rim the wall itself is drawn onto: a start beside it stood through the wall's bumps as thin slivers */
        rp.push(...at(0.5, 0.32), ...at(0.14, 0.32), ...c0, ...this.W(cx + (wr + 0.12) * ca, wy + (wr + 0.12) * sa, zo + 0.15), ...this.W(cx + (wr + 0.12) * ca, wy + (wr + 0.12) * sa, zo - 0.3), ...this.W(cx + (wr + 0.9) * ca, wy + (wr + 0.9) * sa, Math.max(zo, sm3(zm, n, zo)) - 0.45), ...this.W(cx + (wr + 1.9) * ca, wy + (wr + 1.9) * sa, Math.max(zo, Math.min(sm3(zf, n, sm3(zm, n, zo)), sm3(zm, n, zo) + 1.2)) - 0.7)); const u = n / N * 6; ru.push(u, -0.6, u, -0.3, u, 0, u, 1, u, 1.1, u, 1.6, u, 2.2);
        const o = n * 7, o2 = ((n + 1) % N) * 7; for (const k of [0, 1, 2, 4, 5]) (k < 2 ? rf : ri).push(o + k, o2 + k, o + k + 1, o + k + 1, o2 + k, o2 + k + 1); }
      const rb = bone.clone(); rb.color.set(0x77766a); mk(rp, ru, ri, rb); mk(rp, ru, rf, bone); this.winZ = zs; nearM.geometry.dispose(); nearM.material.dispose(); }   /* the backing behind the wall in the wall's own bone: where the wall's edge cuts a corner it is not seen */   /* the skull's own grey: from outside the bore must not read as a pale ring in the socket */
    // the door: a frame of bone where the stair comes in
    { const items = [], M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), zd = cz - rz * Math.sqrt(1 - (1.5 / rx) ** 2) + 0.2; for (const s of [-1, 1]) { e.set(0, 0, s * 0.04); q.setFromEuler(e); items.push([boneGeo(3.7, 0.3, 8), M4.clone().compose(new THREE.Vector3(cx + s * 1.72, fy + 1.75, zd), q, one)]); } e.set(0, 0, Math.PI / 2); q.setFromEuler(e); items.push([boneGeo(4.3, 0.3, 8), M4.clone().compose(new THREE.Vector3(cx, fy + 3.5, zd), q, one)]); const fr = new THREE.Mesh(mergeAt(items), bone); const p0 = this.W(0, 0, 0); fr.position.set(p0[0], 0, p0[2]); fr.rotation.y = yaw; scene.add(fr); }
    // solid: the shell's foot all round, open at the door and at the window; the reveal's two sides
    let ox0 = 0, ox1 = 0, wx0 = 0, wx1 = 0; for (let n = 0; n < 144; n++) { const a = n / 144 * Math.PI * 2, r = R(a), x = r * Math.cos(a), y = E.win.y + r * Math.sin(a); wx0 = Math.min(wx0, x); wx1 = Math.max(wx1, x); if (y > 0.25 && y < 1.5) { ox0 = Math.min(ox0, x); ox1 = Math.max(ox1, x); } }   /* the opening at body height, and its full width */
    { const [fa, fb] = this.eyeFloorR; for (let n = 0; n < 44; n++) { const a = n / 44 * Math.PI * 2, lx = cx + Math.cos(a) * (fa + 0.35), lz = cz + Math.sin(a) * (fb + 0.35); if (lz < cz && Math.abs(lx - cx) < 1.35) continue; if (lz > cz && lx - cx > ox0 + 0.45 && lx - cx < ox1 - 0.45) continue; const [x, z] = skullToWorld(lx, lz); w.addTree(x, z, 0.5, "bone", fy - 0.6, fy + 5); }
      for (const s of [-1, 1]) for (let lz = cz + rz * 0.82; lz < E.win.zMax + 0.6; lz += 0.7) { const [x, z] = skullToWorld(cx + (s < 0 ? ox0 - 0.25 : ox1 + 0.25), lz); w.addTree(x, z, 0.5, "bone", fy - 0.6, fy + 5); } }
    // the socket's own floor and the cheek below it, read off the scan: where you walk when you climb out of the window
    { const F = { x0: cx + wx0 - 0.25, z0: E.win.zMax - 2.5, s: 0.5, nx: Math.ceil((wx1 - wx0 + 0.5) / 0.5), nz: 28 }; F.h = new Float32Array(F.nx * F.nz).fill(-999); const dn = new THREE.Raycaster(); dn.far = 16; const DOWN = new THREE.Vector3(0, -1, 0);
      for (let j = 0; j < F.nz; j++) for (let i = 0; i < F.nx; i++) { const lx = F.x0 + (i + 0.5) * F.s, lz = F.z0 + (j + 0.5) * F.s; if (this.cell(Math.floor(lx), Math.floor(lz))) continue; dn.set(new THREE.Vector3(...this.W(lx, fy + 1.4, lz)), DOWN); const h = dn.intersectObject(mesh, true)[0]; if (h && h.point.y > 2.5) F.h[j * F.nx + i] = h.point.y; }
      this.face = F; }
    // the things in it
    const at = (dx, dz, dy = 0) => this.W(cx + dx, fy + dy, cz + dz);
    { const p = at(0.9, 0.9); sk.addFire(p[0], p[2], p[1]); const l = new THREE.PointLight(0xffb070, 3.4, 17, 1.4); l.position.set(p[0], p[1] + 1.6, p[2]); scene.add(l); this.lights.push(l); }   /* the fire fills the room, as in the picture */
    // the ledge along the west wall, a slab of the skull's own bone, with the sleeping bag on it
    { const lg = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), bone); const p = at(-2.35, 0.2, 0.05); lg.position.set(p[0], p[1], p[2]); lg.scale.set(1.15, 0.5, 2.0); lg.rotation.y = yaw; scene.add(lg);
      const bed = this.g.assets.glb.bedroll; if (bed) { const q = at(-2.3, 0.2, 0.52), m = bed.model.clone(); m.position.set(q[0], q[1], q[2]); m.rotation.y = yaw + Math.PI / 2; scene.add(m); w.beds.push({ x: q[0], z: q[2], y: q[1], label: "eye" }); }
      for (let lz = -1.3; lz <= 1.7; lz += 0.75) { const q = at(-2.1, lz); w.addTree(q[0], q[2], 0.75, "bone", fy - 0.5, fy + 2); } }
    const ch = this.g.assets.glb.storagechest; if (ch) { const p = at(2.2, -1.5), m = ch.model.clone(); m.position.set(p[0], p[1], p[2]); m.rotation.y = yaw - Math.PI / 2 - 0.5; m.scale.multiplyScalar(0.75); scene.add(m); sk.eyeChest = { x: p[0], z: p[2], y: p[1] }; w.addTree(p[0], p[2], 0.55, "chest", fy - 0.5, fy + 2); }
    // a coil of rope by the window
    { const rm = new THREE.MeshStandardMaterial({ color: 0x6b5236, roughness: 1 }), grp = new THREE.Group(); for (let k = 0; k < 4; k++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.34 - k * 0.03, 0.035, 6, 20), rm); t.rotation.x = Math.PI / 2 + (k % 2 ? 0.06 : -0.05); t.position.y = 0.04 + k * 0.06; grp.add(t); } const p = at(1.7, 2.6); grp.position.set(p[0], p[1], p[2]); scene.add(grp); }
    // the drawings: painted ON the bone wall, left and right of the door
    const draw = (which) => { const cv = document.createElement("canvas"); cv.width = 256; cv.height = 256; const q = cv.getContext("2d"); q.clearRect(0, 0, 256, 256); q.strokeStyle = "#5a2a14"; q.lineWidth = 5; q.lineCap = "round"; q.lineJoin = "round";
      const st = (pts) => { q.beginPath(); pts.forEach(([x, y], i) => i ? q.lineTo(x, y) : q.moveTo(x, y)); q.stroke(); };
      if (which === 0) { st([[20, 170], [60, 120], [110, 128], [150, 90], [190, 135], [230, 118]]); st([[110, 128], [118, 185]]); st([[190, 135], [182, 190]]); st([[60, 60], [112, 42]]); st([[102, 32], [112, 42], [100, 52]]); for (let i = 0; i < 7; i++) st([[30 + i * 14, 232], [30 + i * 14, 212]]); }
      else { st([[40, 205], [50, 150], [72, 150], [82, 205]]); st([[61, 150], [61, 124]]); q.beginPath(); q.arc(61, 112, 11, 0, 6.3); q.stroke(); q.beginPath(); q.arc(170, 100, 40, 0, 6.3); q.stroke(); q.beginPath(); q.arc(156, 90, 8, 0, 6.3); q.stroke(); q.beginPath(); q.arc(186, 90, 8, 0, 6.3); q.stroke(); st([[150, 124], [190, 124]]); for (let i = 0; i < 4; i++) st([[156 + i * 10, 118], [156 + i * 10, 130]]); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
    [[-2.6, 0], [2.6, 1]].forEach(([dx, n]) => {
      const lx = cx + dx, ly = fy + 2.1, lz = cz - rz * Math.sqrt(Math.max(0.05, 1 - (dx / rx) ** 2 - ((ly - cyc) / ry) ** 2)) + 0.07;
      const nrm = new THREE.Vector3((cx - lx) / (rx * rx), (cyc - ly) / (ry * ry), (cz - lz) / (rz * rz)).normalize();   /* into the room */
      const [ax, az] = skullToWorld(0, 0), [bx, bz] = skullToWorld(nrm.x, nrm.z), wn = new THREE.Vector3(bx - ax, nrm.y, bz - az).normalize(), pw = new THREE.Vector3(...this.W(lx, ly, lz));
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshStandardMaterial({ map: draw(n), transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      pl.position.copy(pw).addScaledVector(wn, 0.04); pl.lookAt(pw.clone().add(wn)); scene.add(pl);
    });
  }
  // ---------------- THE KNIGHT (update 94): the stair goes down through an open hole in the hall's floor. A knee-high kerb of the statue's own
  // stone runs round it, with four corner posts (the two far ones carry a fire bowl), and he stands on a low plinth at the far end, facing the way you come in
  buildKnight() {
    const C = D(), K = C.knight; if (!K) return; const scene = this.g.scene, w = this.w, A = this.g.assets.glb, yaw = CFG.skull.skullCave.yaw, [x0, x1, z0, z1] = C.wells[0];
    // the statue's stone: its texture averages K.stone; speckled and veined so it reads as cut stone
    const cv = document.createElement("canvas"); cv.width = cv.height = 256; const q2 = cv.getContext("2d"), im = q2.createImageData(256, 256); let sd = 9431; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 65536; i++) { const u = (i & 255) / 256 * 6.2832, v = (i >> 8) / 256 * 6.2832, n = (rn() - 0.5) * 30 + 10 * Math.sin(u * 4 + Math.sin(v * 3) * 2) + 8 * Math.sin(v * 7 + u * 2) + 5 * Math.sin(u * 13 + v * 11); im.data[i * 4] = K.stone[0] + n; im.data[i * 4 + 1] = K.stone[1] + n; im.data[i * 4 + 2] = K.stone[2] + n * 0.85; im.data[i * 4 + 3] = 255; }
    q2.putImageData(im, 0, 0); q2.lineCap = "round";
    for (let c = 0; c < 7; c++) { q2.strokeStyle = `rgba(38,40,32,${0.35 + rn() * 0.3})`; q2.lineWidth = 0.8 + rn() * 1.2; q2.beginPath(); let x = 30 + rn() * 196, y = 30 + rn() * 196; q2.moveTo(x, y); for (let k = 0; k < 6; k++) { x = Math.max(8, Math.min(248, x + (rn() - 0.5) * 34)); y = Math.max(8, Math.min(248, y + (rn() - 0.5) * 34)); q2.lineTo(x, y); } q2.stroke(); }
    for (let c = 0; c < 60; c++) { q2.strokeStyle = `rgba(150,156,136,${0.12 + rn() * 0.14})`; q2.lineWidth = 1; const x = 10 + rn() * 236, y = 10 + rn() * 236, a2 = rn() * 3.14; q2.beginPath(); q2.moveTo(x, y); q2.lineTo(x + Math.cos(a2) * 6, y + Math.sin(a2) * 6); q2.stroke(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
    const stone = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0 });
    const grp = new THREE.Group(), o = this.W(0, 0, 0); grp.position.set(o[0], 0, o[2]); grp.rotation.y = yaw; scene.add(grp); grp.updateMatrix();
    const items = [];
    const box = (ax, bx, ay, by, az, bz) => { const g2 = new THREE.BoxGeometry(bx - ax, by - ay, bz - az), mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2, uvA = g2.attributes.uv, pA = g2.attributes.position, nA = g2.attributes.normal; for (let i = 0; i < uvA.count; i++) { const x = pA.getX(i) + mx, y = pA.getY(i) + my, z = pA.getZ(i) + mz; if (Math.abs(nA.getX(i)) > 0.5) uvA.setXY(i, z / 1.7, y / 1.7); else if (Math.abs(nA.getY(i)) > 0.5) uvA.setXY(i, x / 1.7, z / 1.7); else uvA.setXY(i, x / 1.7, y / 1.7); } items.push([g2, new THREE.Matrix4().makeTranslation(mx, my, mz)]); };
    const kh = K.kerb, ph = K.post, pl = K.plinth, cx = (x0 + x1) / 2, pz = z0 - 1.67;
    // the kerb on the west, the east and the far side: a foot course (it runs down into the hole, so the hole has stone sides), the body, a cap; small blocks carved along it
    for (const s of [-1, 1]) { const e = s < 0 ? x0 : x1;
      box(Math.min(e - s * 0.03, e + s * 0.52), Math.max(e - s * 0.03, e + s * 0.52), -0.4, 0.16, z0 - 0.52, z1);
      box(Math.min(e - s * 0.03, e + s * 0.44), Math.max(e - s * 0.03, e + s * 0.44), 0.16, kh - 0.12, z0 - 0.44, z1);
      box(Math.min(e - s * 0.06, e + s * 0.54), Math.max(e - s * 0.06, e + s * 0.54), kh - 0.12, kh, z0 - 0.54, z1 + 0.02);
      for (let z = z0 + 0.35; z < z1 - 0.5; z += 0.7) box(Math.min(e + s * 0.44, e + s * 0.48), Math.max(e + s * 0.44, e + s * 0.48), 0.22, kh - 0.17, z - 0.15, z + 0.15); }
    box(x0 - 0.52, x1 + 0.52, -0.4, 0.16, z0 - 0.52, z0 + 0.03); box(x0 - 0.44, x1 + 0.44, 0.16, kh - 0.12, z0 - 0.44, z0 + 0.03); box(x0 - 0.54, x1 + 0.54, kh - 0.12, kh, z0 - 0.54, z0 + 0.06);
    // the four posts; the two at the stair's mouth end in a point, the two beside him carry the fire
    const posts = [[x0 - 0.23, z1 + 0.05, 0], [x1 + 0.23, z1 + 0.05, 0], [x0 - 0.23, z0 - 0.23, 1], [x1 + 0.23, z0 - 0.23, 1]];
    for (const [px, pzz, fire] of posts) { box(px - 0.34, px + 0.34, 0, 0.2, pzz - 0.34, pzz + 0.34); box(px - 0.26, px + 0.26, 0.2, ph - 0.14, pzz - 0.26, pzz + 0.26); box(px - 0.34, px + 0.34, ph - 0.14, ph, pzz - 0.34, pzz + 0.34);
      for (const [dx, dz] of [[0.27, 0], [-0.27, 0], [0, 0.27], [0, -0.27]]) box(px + dx - (dx ? 0.02 : 0.13), px + dx + (dx ? 0.02 : 0.13), 0.42, ph - 0.36, pzz + dz - (dz ? 0.02 : 0.13), pzz + dz + (dz ? 0.02 : 0.13));   /* a raised panel on each face */
      if (!fire) { const cg = new THREE.ConeGeometry(0.42, 0.36, 4); items.push([cg, new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(px, ph + 0.18, pzz)]); } }
    // his plinth
    box(cx - 1.12, cx + 1.12, 0, 0.18, pz - 1.12, pz + 1.12); box(cx - 0.95, cx + 0.95, 0.18, pl - 0.16, pz - 0.95, pz + 0.95); box(cx - 1.08, cx + 1.08, pl - 0.16, pl, pz - 1.08, pz + 1.08);
    for (const f of [0, 1, 2, 3]) { const m = new THREE.Matrix4().makeRotationY(f * Math.PI / 2).setPosition(cx, 0, pz), bar = (w2, h2, x, y) => items.push([new THREE.BoxGeometry(w2, h2, 0.05), m.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, 0.965))]), ym = (0.18 + pl - 0.16) / 2, hh = (pl - 0.34) / 2 - 0.09;
      bar(1.5, 0.05, 0, ym + hh); bar(1.5, 0.05, 0, ym - hh); bar(0.05, hh * 2, -0.725, ym); bar(0.05, hh * 2, 0.725, ym);
      items.push([new THREE.BoxGeometry(0.26, 0.26, 0.05), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, ym, 0.965)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 4))]); }
    const sm = new THREE.Mesh(mergeAt(items), stone); sm.receiveShadow = true; grp.add(sm);
    // solid (rings, not boxes: the skull is turned in the world); the kerb only to hip height - nothing invisible above it
    const ring = (lx, lz, r, y1) => { const [x, z] = skullToWorld(lx, lz); w.addTree(x, z, r, "rock", -0.6, y1); };
    for (let lz = z0 - 0.2; lz <= z1 - 0.2; lz += 0.5) { ring(x0 - 0.23, lz, 0.33, kh + 0.5); ring(x1 + 0.23, lz, 0.33, kh + 0.5); }
    for (let lx = x0 + 0.25; lx <= x1 - 0.2; lx += 0.5) ring(lx, z0 - 0.23, 0.33, kh + 0.5);
    for (const [px, pzz] of posts) ring(px, pzz, 0.45, ph + 0.9);
    for (const dx of [-0.55, 0.55]) for (const dz of [-0.55, 0.55]) ring(cx + dx, pz + dz, 0.75, pl + 3.2);
    const st = A.knightstatue; if (st) { const m = st.model.clone(); m.position.set(cx, pl, pz); m.rotation.y = K.turn || 0; grp.add(m); this.knight = m; }
    { const hall = C.rects.find((r) => r.id === "hall"), cl = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), this.mat); cl.rotation.x = Math.PI / 2; cl.position.set(cx, hall.ceil, (z0 + z1) / 2); grp.add(cl); }   /* the hall's roof over the stairwell */
    // the two fire bowls (they take the place of the two torches that hung on the old base: the same number of lights)
    this.torchInit(); const one = new THREE.Vector3(1, 1, 1);
    for (const [px, pzz, fire] of posts) { if (!fire) continue; const base = grp.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(px, ph, pzz));
      const hw = (kind, geo, y, rx = 0) => this.torchHW[kind].push([geo, base.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(0, y, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), one))]);
      hw("iron", new THREE.CylinderGeometry(0.1, 0.17, 0.14, 8), 0.07); hw("iron", new THREE.SphereGeometry(0.4, 12, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0.5); hw("iron", new THREE.TorusGeometry(0.4, 0.035, 6, 16), 0.5, Math.PI / 2); hw("head", new THREE.CylinderGeometry(0.36, 0.3, 0.1, 10), 0.45);
      const fp = new THREE.Vector3(0, 1.0, 0).applyMatrix4(base), flame = new THREE.Mesh(this.bowlFlameGeo || (this.bowlFlameGeo = new THREE.PlaneGeometry(0.85, 1.15)), this.torchMats.flame); flame.position.copy(fp); scene.add(flame);
      const l = new THREE.PointLight(0xffa050, 4.2, 22, 1.6); l.position.set(fp.x, fp.y + 0.25, fp.z); scene.add(l); this.lights.push(l);
      this.torches.push({ flame, light: l, x: fp.x, y: fp.y, z: fp.z, ph: this.torches.length * 1.7 }); }
    this.knightPos = this.W(cx, 0, z1 + 2);
    this.prayDay = -1;   // update 98: the day you last prayed to him (saved with the game)
  }
}
