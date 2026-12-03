// update 91 (prompt 40c): THE DUNGEON in the mountain behind the Great Skull.
// The user: "I hoped you put this thing inside of a mountain and that there's actually a dungeon in there. Part of the
// dungeon is that shelter... I walk through walls". So: rooms and stairs are rasterised from CFG.skull.dungeon.rects on a
// 1 m grid in the skull's own frame (x across, z out of the mouth). One cell = one floor; every edge to rock, every step
// between two floors and every drop between two ceilings gets a drawn wall AND a collider, so nothing drawn can be walked
// through and nothing walkable lacks a wall. You come in between the two front teeth, cross the mouth, take the door in
// the rock face, climb through the bone hall and the vein chamber, and come out of a small door at the back of the left
// eye socket: the shelter. The socket is the scan's own - its floor is fitted to its walls by rays, nothing sticks out.
import * as THREE from "three";
import { CFG } from "./config.js?v=92";
import { skullToLocal, skullToWorld } from "./skull_shape.js?v=92";
import { boneHeap } from "./bones.js?v=92";

const D = () => CFG.skull.dungeon;
const FOGC = new THREE.Color(0x0b0806);

export class SkullDungeon {
  constructor(skull) {
    this.sk = skull; this.g = skull.g; this.w = skull.w; this.cells = new Map(); this.lights = [];
    const C = D();
    for (const r of C.rects) for (let i = r.x[0]; i < r.x[1]; i++) for (let j = r.z[0]; j < r.z[1]; j++) this.cells.set(i * 4096 + j, r);
    this.mat = this.w.mat("t_darkcliff", 1, 1, 0x7a726a); this.mat.side = THREE.DoubleSide; if (this.mat.normalScale) this.mat.normalScale.set(0.5, 0.5);
    this.build();
    this.buildFace();
    this.buildProps();
    this.buildEye();
  }
  cell(i, j) { return this.cells.get(i * 4096 + j); }
  fy(r, lz) { return Array.isArray(r.y) ? r.y[0] + (r.y[1] - r.y[0]) * Math.max(0, Math.min(1, (lz - r.z[0]) / (r.z[1] - r.z[0]))) : r.y; }
  cy(r, lz) { const f = this.fy(r, lz); return Math.max(r.ceil !== undefined ? r.ceil : -1e9, r.rel !== undefined ? f + r.rel : -1e9); }
  W(lx, y, lz) { const [x, z] = skullToWorld(lx, lz); return [x, y, z]; }
  inside(x, z) { const [lx, lz] = skullToLocal(x, z); return !!this.cell(Math.floor(lx), Math.floor(lz)); }
  // the floor under (x, z) - only for someone IN the room (not on the mountain above it, not on the sand under the eye)
  floorAt(x, z, y) {
    const [lx, lz] = skullToLocal(x, z), r = this.cell(Math.floor(lx), Math.floor(lz)); if (!r) return null;
    const f = this.fy(r, lz); if (y < f - 3 || y > this.cy(r, lz) + 0.4) return null;
    return f;
  }
  // how dark it is in here: the day reaches a few metres past the door, then it is lamp light
  envK(p, dayK = 0) { const [lx, lz] = skullToLocal(p.pos.x, p.pos.z), r = this.cell(Math.floor(lx), Math.floor(lz)); if (!r || r.novis) return null; const f = this.fy(r, lz); if (p.pos.y < f - 3 || p.pos.y > this.cy(r, lz) + 0.4) return null; const t = r.id === "entry" ? Math.max(0, Math.min(1, (D().face.z - 0.5 - lz) / 9)) : 1; return dayK + (0.86 - dayK) * t; }
  applyFog(scene, p) { if (!scene.fog) return; const [lx, lz] = skullToLocal(p.pos.x, p.pos.z), r = this.cell(Math.floor(lx), Math.floor(lz)); if (!r || r.novis) return; const t = r.id === "entry" ? Math.max(0, Math.min(1, (D().face.z - 0.5 - lz) / 9)) : 1; scene.fog.color.lerp(FOGC, t); scene.fog.near += (6 - scene.fog.near) * t; scene.fog.far += (70 - scene.fog.far) * t; if (scene.background && scene.background.isColor) scene.background.lerp(FOGC, t); }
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
        const nb = this.cell(i + di, j + dj), fa = this.fy(r, az), fb = this.fy(r, bz), ca = this.cy(r, az), cb = this.cy(r, bz);
        if (!nb) {
          if (!vis || open(r, side)) continue;
          quad([ax, fa - 0.1, az], [bx, fb - 0.1, bz], [bx, cb, bz], [ax, ca, az]);
          for (const t of [0.17, 0.5, 0.83]) solid(ax + (bx - ax) * t + nx * 0.42, az + (bz - az) * t + nz * 0.42, Math.min(fa, fb) - 0.4, Math.max(ca, cb) + 0.6);
          continue;
        }
        if (nb === r) continue;
        const ga = this.fy(nb, az), gb = this.fy(nb, bz), ha = this.cy(nb, az), hb = this.cy(nb, bz);
        // a step between the two floors: drawn once (from the higher side), solid for whoever stands on the lower one
        if (fa - ga > 0.05 || fb - gb > 0.05) {
          if (vis) quad([ax, Math.min(ga, fa), az], [bx, Math.min(gb, fb), bz], [bx, fb, bz], [ax, fa, az]);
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
  lamp(lx, y, lz) {
    const lan = this.g.assets.glb.hf_minelantern || this.g.assets.glb.lantern, p = this.W(lx, y, lz);
    if (lan) { const m = lan.model.clone(); m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0xff7a18); o.material.emissiveIntensity = 0.2; } }); m.position.set(p[0], p[1] - 0.45, p[2]); m.scale.multiplyScalar(1.5); this.g.scene.add(m); }
    const l = new THREE.PointLight(0xffa050, 4.2, 20, 1.6); l.position.set(p[0], p[1], p[2]); this.g.scene.add(l); this.lights.push(l);
  }
  buildProps() {
    const C = D(), A = this.g.assets.glb, w = this.w, sk = this.sk, scene = this.g.scene;
    for (const [lx, y, lz] of C.lamps) this.lamp(lx, y, lz);
    // bone heaps in the corners: long bones made in code (the 4k skull copies read as blobs up close)
    for (const [lx, lz, y = 0.06] of C.piles) { const p = this.W(lx, y, lz), m = new THREE.Mesh(boneHeap(26, 1.5, sk.rng, [0.7, 1.7], 0.075), sk.boneMat); m.position.set(p[0], p[1], p[2]); m.rotation.y = sk.rng() * 6.28; m.castShadow = false; scene.add(m); w.addTree(p[0], p[2], 1.25, "bone", y - 0.5, y + 2.5); }
    // the fossil veins (the three stones that always give one) and the chest that fills again each day
    for (const [lx, lz, y] of C.veins) { const p = this.W(lx, y, lz); sk.addStone(p[0], p[2], y, true); }
    const ch = A.sv_chest; if (ch) { const [lx, lz, y] = C.chest, p = this.W(lx, y, lz), m = ch.model.clone(); m.position.set(p[0], p[1], p[2]); m.rotation.y = CFG.skull.skullCave.yaw + Math.PI / 2; scene.add(m); this.chest = { x: p[0], z: p[2], y, opened: false, knife: false, snake: false, treasure: true, bone: true, daily: true, mesh: m }; w.chests.push(this.chest); w.addTree(p[0], p[2], 0.7, "chest", y - 0.5, y + 2); }
  }
  // the shelter in the left eye socket: a floor fitted to the socket's own walls, the fire, the bedroll, the chest, the
  // drawings ON the back wall; solid walls from the scan itself, a rail of nothing along the lip
  buildEye() {
    const E = D().eye, sk = this.sk, w = this.w, scene = this.g.scene, yaw = CFG.skull.skullCave.yaw, mesh = sk.skullMesh;
    const c = this.W(E.x, E.y, E.z); this.eyePos = new THREE.Vector3(c[0], c[1], c[2]);
    if (!mesh) return;
    mesh.updateMatrixWorld(true);
    const rc = new THREE.Raycaster(); rc.near = 0.05; rc.far = E.r + 2;
    const dirW = (lx, lz) => { const [ax, az] = skullToWorld(0, 0), [bx, bz] = skullToWorld(lx, lz); return new THREE.Vector3(bx - ax, 0, bz - az).normalize(); };
    const N = 56, rim = [], outer = [], org = new THREE.Vector3(c[0], E.y + 0.3, c[2]); this.lipPts = [];
    const dn = new THREE.Raycaster(); dn.near = 0; dn.far = 3.2; const DOWN = new THREE.Vector3(0, -1, 0);
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2, lx = Math.sin(a), lz = Math.cos(a); rc.set(org, dirW(lx, lz));
      const hit = rc.intersectObject(mesh, true)[0]; let r = hit ? hit.distance - 0.04 : E.r, isLip = false, rimR = 0, rimY = E.y;
      if (lz > 0.05) { const rl = (E.lip - E.z) / lz; if (r > rl) r = rl;                              // the opening: the floor ends where the socket's own floor ends -
        const lim = r >= rl - 0.01 ? r + 1.2 : r; let rr = 0.5, lastR = 0.5, lastY = E.y; for (; rr <= lim; rr += 0.25) { const [qx, qz] = skullToWorld(E.x + lx * rr, E.z + lz * rr); dn.set(new THREE.Vector3(qx, E.y + 0.25, qz), DOWN); const hd = dn.intersectObject(mesh, true)[0]; if (!hd) break; lastR = rr; lastY = hd.point.y; }   // a ray straight down must still find the socket under it
        if (lastR < r - 0.2 || r >= rl - 0.01) { isLip = true; rimR = lastR; rimY = Math.min(E.y + 0.03, lastY + 0.06); r = Math.max(0.3, Math.min(r, rimR) - 1.5); } }
      if (lz < -0.05) { const rd = (E.z - 8.0) / -lz; if (r > rd) r = rd; }                              // the door: meet the stair's top
      r = Math.max(0.3, Math.min(E.r, r)); rim.push([E.x + lx * r, E.z + lz * r]); if (isLip) this.lipPts.push([E.x + lx * r, E.z + lz * r]);
      outer.push(isLip ? [E.x + lx * rimR, rimY, E.z + lz * rimR] : [E.x + lx * r, E.y + 0.03, E.z + lz * r]);
    }
    // update 91: the floor is level where you stand and then LIES DOWN onto the socket's own bowl toward the opening - sediment
    // that has run to the eyelid. No plate with an edge, no panel under it: from outside the eye is an eye with sand in it.
    const pos = [...this.W(E.x, E.y + 0.03, E.z)], uv = [E.x / 2.5, E.z / 2.5], idx = [];
    for (const [lx, lz] of rim) { pos.push(...this.W(lx, E.y + 0.03, lz)); uv.push(lx / 2.5, lz / 2.5); }
    for (const [lx, y, lz] of outer) { pos.push(...this.W(lx, y, lz)); uv.push(lx / 2.5, lz / 2.5); }
    for (let k = 0; k < N; k++) { const k1 = (k + 1) % N; idx.push(0, 1 + k, 1 + k1); idx.push(1 + k, 1 + N + k, 1 + k1, 1 + k1, 1 + N + k, 1 + N + k1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const fm = this.w.mat("t_bonesand", 1, 1, 0xb4ac9e); fm.side = THREE.DoubleSide; const floor = new THREE.Mesh(geo, fm); floor.receiveShadow = true; scene.add(floor); this.eyeFloor = floor;
    // the wall round the door: a collar of rock behind the scan's cut edge, so nothing shows past the door frame
    { const pg = [], ug = [], ig = []; const qd = (x0, x1, y0, y1) => { const k = pg.length / 3; for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) { pg.push(...this.W(x, y, 7.95)); ug.push(x / 3, y / 3); } ig.push(k, k + 1, k + 2, k, k + 2, k + 3); };
      qd(-11, -7, E.y - 1.5, E.y + 6); qd(-4, 0, E.y - 1.5, E.y + 6); qd(-7, -4, E.y + 3.6, E.y + 6); qd(-7, -4, E.y - 1.5, E.y - 0.02);
      const ge = new THREE.BufferGeometry(); ge.setAttribute("position", new THREE.Float32BufferAttribute(pg, 3)); ge.setAttribute("uv", new THREE.Float32BufferAttribute(ug, 2)); ge.setIndex(ig); ge.computeVertexNormals(); scene.add(new THREE.Mesh(ge, this.mat)); }
    // the scan's own walls at body height are the room's walls; the lip is closed for the feet, open for the eyes
    sk.solidify(mesh, { lo: E.y + 0.5, hi: E.y + 1.7, abs: true, cell: 0.6, r: 0.45, tag: "bone", cy0: E.y - 0.6, cy1: E.y + 4, only: (x, z) => { const [lx, lz] = skullToLocal(x, z); return lx > E.x - E.r - 1 && lx < E.x + E.r + 1 && lz > 6.2 && lz < E.lip + 2; } });
    for (const [lx, lz] of this.lipPts) { const [x, z] = skullToWorld(lx, lz + 0.45); w.addTree(x, z, 0.5, "rock", E.y - 0.6, E.y + 4); }
    // the things in it: the fire in the middle, the bedroll on one side, the chest on the other
    const at = (dx, dz) => this.W(E.x + dx, E.y + 0.03, E.z + dz);
    { const p = at(0.2, 1.0); sk.addFire(p[0], p[2], p[1]); }
    const bed = this.g.assets.glb.bedroll; if (bed) { const p = at(-1.9, -0.2), m = bed.model.clone(); m.position.set(p[0], p[1], p[2]); m.rotation.y = yaw + 0.25; scene.add(m); w.beds.push({ x: p[0], z: p[2], y: p[1] + 0.05, label: "eye" }); }
    const ch = this.g.assets.glb.storagechest; if (ch) { const p = at(2.0, -0.4), m = ch.model.clone(); m.position.set(p[0], p[1], p[2]); m.rotation.y = yaw - Math.PI / 2; m.scale.multiplyScalar(0.75); scene.add(m); sk.eyeChest = { x: p[0], z: p[2], y: p[1] }; w.addTree(p[0], p[2], 0.55, "chest", E.y - 0.5, E.y + 2); }
    // the drawings: painted on the back wall either side of the door - found by a ray, laid on the wall's own face
    const draw = (which) => { const cv = document.createElement("canvas"); cv.width = 256; cv.height = 256; const q = cv.getContext("2d"); q.clearRect(0, 0, 256, 256); q.strokeStyle = "#5a3418"; q.lineWidth = 5; q.lineCap = "round"; q.lineJoin = "round";
      const st = (pts) => { q.beginPath(); pts.forEach(([x, y], i) => i ? q.lineTo(x, y) : q.moveTo(x, y)); q.stroke(); };
      if (which === 0) { st([[20, 170], [60, 120], [110, 128], [150, 90], [190, 135], [230, 118]]); st([[110, 128], [118, 185]]); st([[190, 135], [182, 190]]); st([[60, 60], [112, 42]]); st([[102, 32], [112, 42], [100, 52]]); for (let i = 0; i < 7; i++) st([[30 + i * 14, 232], [30 + i * 14, 212]]); }
      else { st([[40, 205], [50, 150], [72, 150], [82, 205]]); st([[61, 150], [61, 124]]); q.beginPath(); q.arc(61, 112, 11, 0, 6.3); q.stroke(); q.beginPath(); q.arc(170, 100, 40, 0, 6.3); q.stroke(); q.beginPath(); q.arc(156, 90, 8, 0, 6.3); q.stroke(); q.beginPath(); q.arc(186, 90, 8, 0, 6.3); q.stroke(); st([[150, 124], [190, 124]]); for (let i = 0; i < 4; i++) st([[156 + i * 10, 118], [156 + i * 10, 130]]); }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; };
    [-2.6, 2.6].forEach((off, n) => {
      const o = new THREE.Vector3(...this.W(E.x + off, E.y + 1.7, E.z)); rc.far = 12; rc.set(o, dirW(off * 0.12, -1)); const hit = rc.intersectObject(mesh, true)[0]; if (!hit || !hit.face) return;
      const nrm = hit.face.normal.clone().transformDirection(hit.object.matrixWorld); if (nrm.dot(rc.ray.direction) > 0) nrm.negate();
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), new THREE.MeshStandardMaterial({ map: draw(n), transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      pl.position.copy(hit.point).addScaledVector(nrm, 0.05); pl.lookAt(hit.point.clone().add(nrm)); scene.add(pl);
    });
  }
}
