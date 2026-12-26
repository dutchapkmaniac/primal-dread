// update 82 (prompt 40b): THE BONE MENTOR'S TUNNEL. A bone-arched bore in the mountain wall on the valley's east edge,
// over four hundred metres long, curving south under the rock. Its first stretch is pitch dark; past that, lanterns hang
// left and right and the ribs of something enormous vault the roof. Deep inside the Bone Mentor walks between his four
// chained prisoners - giants who were people once. He hunts by sight alone: seen, he stops, the lanterns turn green, and
// he comes after you - a bone spear from afar (his hands rattle first), skeleton hands out of the floor (the ground cracks
// first), a bone wall across your path when you run, and up close a grab and a slam. He never enters the dark near the
// mouth; lose him there or behind the arches and the lanterns go back to orange. Past him: the amber mine and the great
// chest, once a day. Giant garlic bread lies at the mouth (he likes it).
import * as THREE from "three";
import { CFG } from "./config.js?v=106";
import { STR } from "../strings.js?v=106";
import { pickWeighted } from "./rng.js?v=106";
import { ClipAnimator } from "./skeletal.js?v=106";
import { meshyRig, driveMeshy, restOnly } from "./meshyrig.js?v=106";   /* update 85: a living driver for rest-pose Meshy rigs */
import { clone as skeletonClone } from "three/addons/utils/SkeletonUtils.js";
import { boneHeap, boneGeo, mergeAt } from "./bones.js?v=106";   /* update 91 */
const BLACK = new THREE.Color(0x000000);

const B = () => CFG.bone;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export class BoneTunnel {
  constructor(g) {
    const C = B();
    this.g = g; this.w = g.world; this.t = 0; this.day = g.dayNum;
    this.w.boneTunnel = this;
    this.group = new THREE.Group(); g.scene.add(this.group);
    this.lanterns = []; this.prisoners = []; this.amber = []; this.spears = []; this.hands = null; this.wall = null;
    this.alert = 0; this.chestDay = -1; this.breadDay = -1; this.mining = null; this.talkedF1 = false;
    this.buildPath();
    this.chainMat = new THREE.MeshStandardMaterial({ color: 0x5a4a38, roughness: 0.9, metalness: 0.4 });
    this.buildTube();
    this.buildLanterns();
    this.buildBoneWalls();
    this.buildCover();
    this.buildPrisoners();
    this.buildMentor();
    this.buildDeep();
    this.buildExit();   /* update 95 */
    { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of this.pts) { a = Math.min(a, q.x); b = Math.max(b, q.x); c = Math.min(c, q.z); d = Math.max(d, q.z); } this.bb = [a, b, c, d]; }
    this.w.boneFloor = (x, z, y) => this.floorAt(x, z, y);
    if (!CFG.locations.some((l) => l.id === "bonetunnel")) CFG.locations.push({ id: "bonetunnel", x: C.path[0][0], z: C.path[0][1], r: 18 });
  }
  // ---------------- the path: a spline through the config points, sampled every 3 m ----------------
  buildPath() {
    const C = B(), P = C.path.map(([x, z, y]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(P, false, "catmullrom", 0.35);
    const L = curve.getLength(); this.length = L;
    const n = Math.ceil(L / 3); this.pts = []; this.tan = [];
    for (let i = 0; i <= n; i++) { const u = i / n; this.pts.push(curve.getPointAt(u)); this.tan.push(curve.getTangentAt(u).normalize()); }
    this.step = L / n;
  }
  // arc length and lateral offset of a point: the nearest sample, refined along its tangent
  where(x, z) {
    let bi = 0, bd = 1e9;
    for (let i = 0; i < this.pts.length; i++) { const p = this.pts[i], d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z); if (d < bd) { bd = d; bi = i; } }
    const p = this.pts[bi], t = this.tan[bi]; const dx = x - p.x, dz = z - p.z;
    const along = dx * t.x + dz * t.z, lat = -dx * t.z + dz * t.x;
    return { s: bi * this.step + along, lat, y: p.y + (bi === this.pts.length - 1 && along > 0 ? 0 : (this.tan[bi].y || 0) * along), i: bi };   /* update 98: level beyond the last sample - the round end's floor */
  }
  inside(x, z, margin = 0) { const q = this.where(x, z); return q.s > -2 && q.s < this.length + (this.apseD || 0) + 2 && Math.abs(q.lat) < B().halfW + margin; }
  /* update 94: IN the tunnel means under its roof. The footprint alone made the mountain 40 m over it as dark as the tunnel, and let the Mentor see you up there. */
  insideP(p, margin = 0) { const q = this.where(p.pos.x, p.pos.z); return q.s > -2 && q.s < this.length + (this.apseD || 0) + 2 && Math.abs(q.lat) < B().halfW + margin && p.pos.y <= q.y + 9.5; }
  /* the tunnel's floor under a point of its footprint (null outside): for world.liftSurfaceColliders */
  under(x, z, r = 0) { if (x < this.bb[0] - 14 || x > this.bb[1] + 14 || z < this.bb[2] - 14 || z > this.bb[3] + 14) return null; const q = this.where(x, z); return q.s > (this.faceS || 0) + 1 && q.s < this.length + (this.apseD || 0) + 3 && Math.abs(q.lat) < B().halfW + 2 + r ? q.y : null; }
  floorAt(x, z, y) { const q = this.where(x, z); if (q.s < (this.faceS || 0) - 0.2 || q.s > this.length + (this.apseD || 0) + 1 || Math.abs(q.lat) > B().halfW + 0.6) return null; if (y < q.y - 4 || y > q.y + 9) return null; return q.y; }
  darkHere(x, z) { const q = this.where(x, z); return this.inside(x, z, 2) && q.s < B().darkLen; }
  // ---------------- the tube: a floor ribbon, rock walls, a roof of ribs, colliders ----------------
  // update 91: the bore's cross-section is an ARCH (a squarish one), not a box: half-width a at the floor, height H at the crown
  archY(lat) { const C = B(), a = C.halfW + 0.4, q = Math.min(1, Math.abs(lat) / a); return C.height * Math.pow(1 - Math.pow(q, 2.6), 1 / 2.6); }
  buildTube() {
    const C = B(), w = this.w, hw = C.halfW, H = C.height, N = this.pts.length, A = hw + 0.4, SEG = 14, EX = 2 / 2.6;
    const i0 = Math.max(1, Math.round(C.faceS / this.step)); this.faceI = i0; this.faceS = i0 * this.step;
    /* update 93: the floor starts 9 m BEFORE the rock face, lying on the porch's sand in the porch's own colour and grain, and dims over the first metres inside - there was a black slit across the way where the valley's ground stopped and this floor began */
    const bone = w.mat("t_bonesand", 1, 1, 0xffffff); bone.side = THREE.DoubleSide; bone.vertexColors = true; bone.needsUpdate = true;
    const colA = new THREE.Color(CFG.skull.floorColor), colB = new THREE.Color(0xb4ac9e), colT = new THREE.Color(), floorC = [], iF = Math.max(0, i0 - 3);
    const rock = w.mat("t_darkcliff", 1, 1, 0xb8ae9e); rock.side = THREE.DoubleSide; if (rock.normalScale) rock.normalScale.set(0.6, 0.6);
    this.rockMat = rock;
    // the arch's outline: SEG + 1 points [lat, y] from the right foot over the crown to the left foot
    const ring = []; for (let k = 0; k <= SEG; k++) { const th = Math.PI * k / SEG, c = Math.cos(th), sn = Math.sin(th); ring.push([A * Math.sign(c) * Math.pow(Math.abs(c), EX), H * Math.pow(sn, EX)]); }
    const floorV = [], floorUV = [], floorI = [], wallV = [], wallUV = [], wallI = [], R = SEG + 1;
    for (let i = iF; i < N; i++) {
      const p = this.pts[i], t = this.tan[i], nx = -t.z, nz = t.x, u = i * this.step, fr = i - iF, fy = i < i0 ? 0.035 : p.y + 0.035 * Math.max(0, 1 - (i - i0) / 3);
      for (const sd of [1, -1]) { const fx = p.x + nx * (hw + 0.6) * sd, fz = p.z + nz * (hw + 0.6) * sd; floorV.push(fx, fy, fz); floorUV.push(fx / 14, -fz / 14); const k = Math.max(0, Math.min(1, (u - this.faceS) / 14)); colT.copy(colA).lerp(colB, k * k * (3 - 2 * k)); floorC.push(colT.r, colT.g, colT.b); }
      if (fr) { const a2 = (fr - 1) * 2, b2 = a2 + 1, c2 = fr * 2, d2 = c2 + 1; floorI.push(a2, c2, b2, b2, c2, d2); }
      if (i < i0) continue;
      const r = i - i0;
      for (let k = 0; k <= SEG; k++) { const [lat, y] = ring[k]; wallV.push(p.x + nx * lat, p.y + y - (k === 0 || k === SEG ? 0.3 : 0), p.z + nz * lat); wallUV.push(u / 8, k * 3.2 / 8); }
      if (r) {
        for (let k = 0; k < SEG; k++) { const e = (r - 1) * R + k, f = e + 1, g2 = r * R + k, h2 = g2 + 1; wallI.push(e, g2, f, f, g2, h2); }
      }
      for (const side of [1, -1]) { const x = p.x + nx * (hw + 2.0) * side, z = p.z + nz * (hw + 2.0) * side; w.addBox(x - 1.7, x + 1.7, p.y - 2, p.y + H + 4, z - 1.7, z + 1.7); }   /* solid walls along the bore. update 91: the boxes OVERLAP (3.4 m on a 3 m pitch) - 2.4 m ones left a 0.6 m slit between every pair and you could squeeze out through the wall */
    }
    const mk = (v, uv, idx, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.group.add(m); return m; };
    { const fm = mk(floorV, floorUV, floorI, bone); fm.geometry.setAttribute("color", new THREE.Float32BufferAttribute(floorC, 3)); } mk(wallV, wallUV, wallI, rock);
    /* update 95: the bore ENDS in rock. It had no end at all: a black hole you walked out of, onto the mountain 59 m above and off the map.
       A rough face of the walls' own stone closes the arch, and it is solid from wall to wall. A crack runs up its middle (the way out, with two anchors). */
    {
      /* update 98: the end is ROUND - the bore's own arch swept half round, a dome like an apse (it was a flat face). The crack
         (the way out, with two anchors) runs up the back of the dome. */
      const p = this.pts[N - 1], t = this.tan[N - 1], nx = -t.z, nz = t.x, ev = [], eu = [], ei = [], NP = 18, HS = SEG / 2;
      this.apseD = A;
      for (let f = 0; f <= NP; f++) { const ph = -Math.PI / 2 + Math.PI * f / NP, sp = Math.sin(ph), cp = Math.cos(ph);
        for (let k = 0; k <= HS; k++) { const [lat, y] = ring[k]; ev.push(p.x + nx * lat * sp + t.x * lat * cp, p.y + y - (k === 0 ? 0.3 : 0), p.z + nz * lat * sp + t.z * lat * cp); eu.push(lat * (ph + Math.PI / 2) / 8, k * 3.2 / 8); } }
      for (let f = 0; f < NP; f++) for (let k = 0; k < HS; k++) { const e = f * (HS + 1) + k, g2 = e + HS + 1; ei.push(e, g2, e + 1, e + 1, g2, g2 + 1); }
      this.endWall = mk(ev, eu, ei, rock);
      { const fv = [p.x, p.y, p.z], fu = [p.x / 14, -p.z / 14], fc = [colB.r, colB.g, colB.b], fi = [], R0 = hw + 0.6;
        for (let f = 0; f <= NP; f++) { const ph = -Math.PI / 2 + Math.PI * f / NP, x = p.x + (nx * Math.sin(ph) + t.x * Math.cos(ph)) * R0, z = p.z + (nz * Math.sin(ph) + t.z * Math.cos(ph)) * R0; fv.push(x, p.y, z); fu.push(x / 14, -z / 14); fc.push(colB.r, colB.g, colB.b); if (f) fi.push(0, f, f + 1); }
        const fm = mk(fv, fu, fi, bone); fm.geometry.setAttribute("color", new THREE.Float32BufferAttribute(fc, 3)); }
      for (let f = 0; f <= 14; f++) { const ph = -Math.PI / 2 + Math.PI * f / 14, rr = hw + 2.0, x = p.x + (nx * Math.sin(ph) + t.x * Math.cos(ph)) * rr, z = p.z + (nz * Math.sin(ph) + t.z * Math.cos(ph)) * rr; w.addBox(x - 1.7, x + 1.7, p.y - 2, p.y + H + 4, z - 1.7, z + 1.7); }
      const latAt = (y) => { const q = Math.max(0, Math.min(1, y / H)), th = Math.asin(Math.pow(q, 1 / EX)); return A * Math.pow(Math.cos(th), EX); };
      const yawN = Math.atan2(-nz, nx), bent = (pts, inset) => { const sh = new THREE.Shape(); pts.forEach(([a, b], k) => (k ? sh.lineTo(a, b) : sh.moveTo(a, b))); const g = new THREE.ShapeGeometry(sh), P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, -(latAt(P.getY(i)) - inset)); g.computeVertexNormals(); return g; };
      const crack = new THREE.Mesh(bent([[0, 0.25], [0.8, 1.2], [0.55, 3], [0.9, 5], [0.34, 7.5], [0.05, 9.7], [-0.3, 7.2], [-0.72, 5.2], [-0.45, 3.1], [-0.85, 1.4]], 0.16), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide }));
      crack.position.set(p.x, p.y, p.z); crack.rotation.y = yawN; this.group.add(crack);
      const glow = new THREE.Mesh(bent([[0.04, 7.0], [0.2, 7.6], [0.1, 8.8], [0.03, 9.5], [-0.1, 8.4], [-0.12, 7.4]], 0.2), new THREE.MeshBasicMaterial({ color: 0xa9c0d2, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
      glow.position.set(p.x, p.y, p.z); glow.rotation.y = yawN; this.group.add(glow); this.exitGlow = glow;
      this.endAt = { x: p.x, z: p.z, y: p.y };
    }
    // the rock face the bore is cut into: it closes the porch under the rings, with the arch open in it
    {
      const p = this.pts[i0], t = this.tan[i0], nx = -t.z, nz = t.x, W2 = 26.8, HT = 35.8, fv = [], fu = [], fi = [];
      for (let k = 0; k <= SEG; k++) { const [lat, y] = ring[k]; const sc = 1 / Math.sqrt((lat / W2) * (lat / W2) + (y / HT) * (y / HT));   /* the face is an arch too, inside the rings' own thickness - a square one stood out over the hill */ const ol = k === 0 ? W2 : k === SEG ? -W2 : lat * sc, oy = k === 0 || k === SEG ? -1 : y * sc; for (const [l2, y2] of [[lat, k === 0 || k === SEG ? -1 : y], [ol, oy]]) { fv.push(p.x + nx * l2, p.y + y2, p.z + nz * l2); fu.push(l2 / 8, y2 / 8); } if (k) { const e = (k - 1) * 2; fi.push(e, e + 2, e + 1, e + 1, e + 2, e + 3); } }
      mk(fv, fu, fi, rock);
      for (let l = hw + 1.6; l < W2; l += 1.8) for (const side of [1, -1]) { const x = p.x + nx * l * side + t.x * 0.9, z = p.z + nz * l * side + t.z * 0.9; w.addBox(x - 1.0, x + 1.0, -2, 46, z - 1.0, z + 1.0); }
    }
    // the ribs of the great dead thing stand INSIDE the bore (update 91: they were wider than it - the rock ran through them)
    const rib = this.g.assets.glb.sv_ribcage_lo || this.g.assets.glb.sv_ribcage; this.ribs = [];
    if (rib) {
      const bb = new THREE.Box3().setFromObject(rib.model), sz = bb.getSize(new THREE.Vector3()), mul = (hw * 2 - 1.5) / sz.x, len = sz.z * mul;
      for (let s = this.faceS + 16; s < this.length - 6; s += Math.max(C.ribEvery, len + 2.5)) {
        const i = Math.min(N - 1, Math.round(s / this.step)), p = this.pts[i], t = this.tan[i];
        const m = rib.model.clone(); m.scale.multiplyScalar(mul); m.position.set(p.x, p.y - 0.4, p.z); m.rotation.y = Math.atan2(t.x, t.z); this.group.add(m); this.ribs.push({ m, s });
      }
    }
    // the mouth: the stacked-vertebrae portal (sv_boneportal, the scan of the user's picture) is an open PORCH - the valley's
    // own sand under its rings, daylight between them - and the rock face with the bore stands faceS metres in.
    const i2 = Math.min(N - 1, Math.round(2 / this.step)), pm = this.pts[i2], tm = this.tan[i2], mouthYaw = Math.atan2(tm.x, tm.z);
    const portal = this.g.assets.glb.sv_boneportal;
    if (portal) { const m = portal.model.clone(); const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(new THREE.Vector3()); const k = C.portalH / sz.y; m.scale.multiplyScalar(k); const depth = sz.z * k; m.position.set(pm.x + tm.x * (depth / 2 - 8), pm.y - 0.3, pm.z + tm.z * (depth / 2 - 8)); m.rotation.y = mouthYaw + Math.PI; this.group.add(m); this.portal = m;
      {   /* update 91: the scan's back end ran through the bore - every triangle of it that reaches into the tube is dropped */
        m.updateMatrixWorld(true); const v = new THREE.Vector3(), w3 = new THREE.Vector3();
        m.traverse((o) => { if (!o.isMesh || !o.geometry.index) return; const P = o.geometry.attributes.position, I = o.geometry.index, memo = new Int8Array(P.count), keep = [];
          const inP = (x, y, z) => { const q = this.where(x, z); return q.s > this.faceS + 0.6 && Math.abs(q.lat) < A + 0.8 && y > q.y - 1.5 && y < q.y + this.archY(q.lat) + 1.2; };
          const ins = (i) => { if (!memo[i]) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); memo[i] = inP(v.x, v.y, v.z) ? 1 : 2; } return memo[i] === 1; };
          const memo2 = new Int8Array(P.count), shard = (i) => { if (!memo2[i]) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); const q = this.where(v.x, v.z); memo2[i] = q.s > 15 && q.s < this.faceS + 0.5 && Math.abs(q.lat) < 17 && v.y < 17 ? 1 : 2; } return memo2[i] === 1; };   /* the carved inner ring's leftovers before the rock face: black shards either side of the bore */
          for (let k = 0; k < I.count; k += 3) { const a = I.getX(k), b = I.getX(k + 1), c = I.getX(k + 2); if (ins(a) || ins(b) || ins(c)) continue; if (shard(a) && shard(b) && shard(c)) continue; v.fromBufferAttribute(P, a).add(w3.fromBufferAttribute(P, b)).add(w3.fromBufferAttribute(P, c)).multiplyScalar(1 / 3).applyMatrix4(o.matrixWorld); if (inP(v.x, v.y, v.z)) continue; keep.push(a, b, c); }
          if (keep.length !== I.count) { const g2 = o.geometry.clone(); g2.setIndex(keep); o.geometry = g2; } });
      }
      const sk = this.g.skull; if (sk && sk.solidify) { m.updateMatrixWorld(true); this.portalSolids = sk.solidify(m, { abs: true, lo: 0.35, hi: 1.85, cell: 0.9, tag: "bone", cy0: -2, cy1: 5 }); } }   /* its rings are solid where they are drawn, at body height */
    // the dark: no veil (it read as a black wall you could walk through). A stack of thin shades inside the bore, each a
    // little darker than the last, so from the porch the way in simply deepens to black; they fade as you walk in and
    // the tunnel's own darkness takes over.
    this.shadeMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.24, depthWrite: false, fog: false, side: THREE.DoubleSide });
    this.shades = [];
    for (let k = 0; k < 14; k++) { const s = this.faceS + 3 + k * 2.4, i = Math.min(N - 1, Math.round(s / this.step)), p = this.pts[i], t = this.tan[i], ex = s - i * this.step; const m = new THREE.Mesh(new THREE.PlaneGeometry(A * 2 + 0.6, H + 1.5), this.shadeMat); m.position.set(p.x + t.x * ex, p.y + H / 2 - 0.3, p.z + t.z * ex); m.rotation.y = Math.atan2(t.x, t.z); m.renderOrder = 5; this.group.add(m); this.shades.push(m); }
  }
  buildLanterns() {
    const C = B(), lan = this.g.assets.glb.hf_minelantern || this.g.assets.glb.lantern, hw = C.halfW;
    for (let s = C.darkLen; s < this.length - 10; s += C.lanternEvery) {
      for (const side of [1, -1]) {
        const i = Math.min(this.pts.length - 1, Math.round(s / this.step)), p = this.pts[i], t = this.tan[i], nx = -t.z, nz = t.x;
        const x = p.x + nx * (hw - 1.4) * side, z = p.z + nz * (hw - 1.4) * side, y = p.y + 5.2;
        if (lan) { const m = lan.model.clone(); m.traverse((o) => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0xff7a18); o.material.emissiveIntensity = 0.9; } }); m.position.set(x, y - 1.2, z); m.scale.multiplyScalar(3.4); this.group.add(m); const core = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd080 })); core.position.set(x, y - 0.2, z); this.group.add(core);   /* update 89: the lantern itself glows, with a flame core */ const cl = this.archY(hw - 1.4) - 5.6, ch = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, cl, 5), this.chainMat); ch.position.set(x, y + 0.4 + cl / 2, z); this.group.add(ch); }   /* update 88: a 1.7 m lantern on a chain from the vault */
        const l = new THREE.PointLight(C.lanternColor, 6.5, 42, 1.5); l.position.set(x, y, z); this.group.add(l);
        this.lanterns.push({ light: l, s, x, z });
      }
      s += 0;
    }
  }
  // ---------------- update 88: the architecture - stacked skulls and vertebra chains along the walls, chains from the vault in the hall ----------------
  buildBoneWalls() {
    const C = B(), A = this.g.assets.glb, hw = C.halfW, N = this.pts.length, sk = A.sv_skull_lo || A.sv_skull, sp = A.sv_spine_lo || A.sv_spine; if (!sk || !sp) return;
    let seed = 7; const rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    if (!this.ribs) this.ribs = [];
    const hall = (s) => s > 205 && s < 350;
    for (let s = C.darkLen + 4; s < this.length - 8; s += hall(s) ? 4.5 : 9) {
      for (const side of [1, -1]) {
        const i = Math.min(N - 1, Math.round(s / this.step)), p = this.pts[i], t = this.tan[i], nx = -t.z, nz = t.x, yaw = Math.atan2(t.x, t.z);
        const x = p.x + nx * (hw - 1.3) * side, z = p.z + nz * (hw - 1.3) * side;
        {   // a stack of skulls, two or three high, facing the way (update 89: the vertebra chains read as a blobby mess - skulls only)
          const n = 2 + (rng() < 0.5 ? 1 : 0);
          this.w.addTree(x, z, 1.1, "bone", p.y - 1, p.y + 7);   /* update 91: what you see is solid */
          (this.stacks || (this.stacks = [])).push({ s, side, list: [] });
          for (let k = 0; k < n; k++) { const m = sk.model.clone(); const sc = (2.3 + rng() * 1.1) / 28; m.scale.multiplyScalar(sc); m.position.set(x + (rng() - 0.5) * 0.6, p.y + k * 2.5, z + (rng() - 0.5) * 0.6); m.rotation.y = Math.atan2(-nx * side, -nz * side) + (rng() - 0.5) * 1.4; this.group.add(m); this.ribs.push({ m, s }); }
        }
      }
      if (hall(s)) { const i = Math.min(N - 1, Math.round(s / this.step)), p = this.pts[i], t = this.tan[i], nx = -t.z, nz = t.x; for (let k = 0; k < 2; k++) { const lat = (rng() - 0.5) * (hw * 2 - 6), len = 3 + rng() * 6; const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, len, 5), this.chainMat); ch.position.set(p.x + nx * lat + t.x * (rng() - 0.5) * 4, p.y + this.archY(lat) - len / 2, p.z + nz * lat + t.z * (rng() - 0.5) * 4); this.group.add(ch); this.ribs.push({ m: ch, s }); } }   // chains from the vault
    }
  }
  // ---------------- update 91: cover. Heaps of great skulls stand out from the walls all down the lit way; behind one he cannot see you ----------------
  buildCover() {
    const C = B(), A = this.g.assets.glb, sk = A.sv_skull_lo || A.sv_skull, N = this.pts.length; this.covers = [];
    const boneMat = (this.g.skull && this.g.skull.boneMat) || new THREE.MeshStandardMaterial({ color: 0xd8d0bc, roughness: 0.9 }); this.boneMat = boneMat;
    let seed = 31; const rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (const [s, side] of C.covers || []) {
      const i = Math.min(N - 1, Math.round(s / this.step)), p = this.pts[i], t = this.tan[i], nx = -t.z, nz = t.x, x = p.x + nx * C.coverLat * side, z = p.z + nz * C.coverLat * side;
      const heap = new THREE.Mesh(boneHeap(40, C.coverR + 0.6, rng, [0.9, 2.2], 0.1), boneMat); heap.position.set(x, p.y, z); this.group.add(heap); this.ribs.push({ m: heap, s });
      if (sk) for (const [dx, dz, dy, sc] of [[0, 0, 0, 3.6], [1.1, 0.8, 0, 2.6], [-1.0, 0.9, 0, 2.4], [0.1, 0.2, 2.9, 2.2]]) { const m = sk.model.clone(); m.scale.multiplyScalar(sc / 28); m.position.set(x + nx * dx * side + t.x * dz, p.y + dy, z + nz * dx * side + t.z * dz); m.rotation.y = rng() * 6.28; m.rotation.z = (rng() - 0.5) * 0.3; this.group.add(m); this.ribs.push({ m, s }); }
      this.w.addTree(x, z, C.coverR, "bone", p.y - 1, p.y + 6);
      this.covers.push({ x, z, r: C.coverR, s, y: p.y });
    }
  }
  // is the straight line between two points broken by a heap?
  blocked(ax, az, bx, bz, extra = 0) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1; for (const c of this.covers || []) { const u = ((c.x - ax) * dx + (c.z - az) * dz) / L2; if (u <= 0 || u >= 0.985) continue; if (Math.hypot(c.x - (ax + dx * u), c.z - (az + dz * u)) < c.r + extra) return true; } return false; }   /* the heap must stand BETWEEN the two; crouched, its shadow is wider (extra) */
  // ---------------- the prisoners: four giants chained to the walls where the lanterns are ----------------
  buildPrisoners() {
    const C = B(), A = this.g.assets.glb, hw = C.halfW;
    C.prisoners.forEach((P, k) => {
      const i = Math.min(this.pts.length - 1, Math.round(P.s / this.step)), p = this.pts[i], t = this.tan[i], nx = -t.z, nz = t.x;
      const x = p.x + nx * (hw - 2.6) * P.side, z = p.z + nz * (hw - 2.6) * P.side, yaw = Math.atan2(-nx * P.side, -nz * P.side);
      const a = A[P.model]; let body = null, anim = null;
      if (a) { const rigged = a.anims && a.anims.length; body = rigged ? skeletonClone(a.model) : a.model.clone(); if (rigged && !restOnly(a.anims)) anim = new ClipAnimator(body, a.anims); else if (rigged) meshyRig(body, 1); body.position.set(x, p.y, z); body.rotation.y = yaw; this.group.add(body); }
      // the chains: collar and both wrists to the wall
      const chainMat = new THREE.MeshStandardMaterial({ color: 0x5a4a38, roughness: 0.9, metalness: 0.4 });
      for (const [hy, off] of [[P.h * 0.86, 0], [P.h * 0.5, 0.9], [P.h * 0.5, -0.9]]) { const wx = p.x + nx * (hw + 0.2) * P.side + t.x * off, wz = p.z + nz * (hw + 0.2) * P.side + t.z * off; const L = Math.hypot(wx - (x + t.x * off * 0.5), wz - (z + t.z * off * 0.5)); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, L, 6), chainMat); c.position.set((x + wx) / 2 + t.x * off * 0.25, p.y + hy, (z + wz) / 2 + t.z * off * 0.25); c.rotation.z = Math.PI / 2; c.rotation.y = Math.atan2(nx, nz) + Math.PI / 2; this.group.add(c); }
      this.w.addTree(x, z, 1.4, "npc", p.y - 1, p.y + 14);   /* update 94: only down here (it also stood on the mountain above) */
      this.prisoners.push({ k, x, z, y: p.y, yaw, body, anim, h: P.h, name: STR.bone.prisonerNames[k], lines: STR.bone.prisonerLines[k], mood: this.g.rng() < 0.5 ? "calm" : "angry", moodT: 120 + this.g.rng() * 120, atkT: 0, telT: 0, sobT: 3 + this.g.rng() * 6, chainR: C.chainR, s: P.s, side: P.side });
    });
  }
  // ---------------- the Bone Mentor ----------------
  buildMentor() {
    const C = B(), A = this.g.assets.glb, a = A.bonementor;
    const i = Math.min(this.pts.length - 1, Math.round(C.mentor.home / this.step)), p = this.pts[i];
    const rigged = !!(a && a.anims && a.anims.length);
    const body = a ? (rigged ? skeletonClone(a.model) : a.model.clone()) : new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.2, 6, 8), new THREE.MeshStandardMaterial({ color: 0xcfc8b8 }));
    body.position.set(p.x, p.y, p.z); this.group.add(body); if (rigged && restOnly(a.anims)) meshyRig(body, 1);
    this.mentor = { body, anim: rigged && !restOnly(a.anims) ? new ClipAnimator(body, a.anims) : null, pos: new THREE.Vector3(p.x, p.y, p.z), yaw: 0, state: "patrol", target: null, speed: 0, stateT: 0, seeT: 0, lostT: 0, cd: { spear: 4, hands: 7, wall: 6, slam: 2 }, tel: null, phase: 0, idx: 0 };
    this.mentorCollider = null;   /* update 94: his collider never moved with him (w.trees does not exist): an invisible post stood at his first place for ever. Gone. */
  }
  // ---------------- the deep end: amber, the great chest, the bread at the mouth ----------------
  buildDeep() {
    const C = B(), A = this.g.assets.glb, hw = C.halfW;
    /* update 95: the amber is CRYSTAL grown out of the stone wall - a cluster of six-sided points rooted in a knot of the wall's own rock.
       (They were round boulders painted amber, standing a metre and a half off the wall, some of them inside a skull.) The same six, the same mining.
       Each one keeps its stretch of wall, and slides along it only as far as it must to stand clear of every skull, rib and bone that is drawn there. */
    // a cluster in its own frame: +X out of the wall, +Y up, +Z along it. Returns the mesh's geometry and each crystal as a segment [base, direction, length, radius] for the clearance test.
    const crystal = (seed) => {
      let sd = seed; const rnd = () => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; };
      const items = [], segs = [], M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sg = rnd() < 0.5 ? 1 : -1;
      for (let j = 0; j < 9; j++) {
        const cls = j === 0 ? 0 : j < 3 ? 1 : j < 6 ? 2 : 3, L = [3.6 + rnd() * 0.3, 2.3 + rnd() * 0.6, 1.3 + rnd() * 0.5, 0.6 + rnd() * 0.45][cls], r = [0.5, 0.33 + rnd() * 0.05, 0.21 + rnd() * 0.05, 0.12 + rnd() * 0.05][cls];
        const el = cls === 0 ? 0.52 : 0.2 + rnd() * 0.75, alt = (j % 2 ? 1 : -1) * sg, az = cls === 0 ? 0.1 * sg : alt * [0, 0.2 + rnd() * 0.25, 0.25 + rnd() * 0.4, 0.3 + rnd() * 0.6][cls];
        d.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).normalize(); q.setFromUnitVectors(up, d);
        const base = new THREE.Vector3(-0.3, cls === 0 ? 0 : (rnd() - 0.5) * 0.7, cls === 0 ? 0 : alt * (0.12 + rnd() * 0.3));
        const shaft = new THREE.CylinderGeometry(r * 0.78, r, L * 0.8, 6, 1); shaft.translate(0, L * 0.4, 0); const tip = new THREE.ConeGeometry(r * 0.78, L * 0.2, 6, 1); tip.translate(0, L * 0.9, 0);
        const spin = rnd() * 6.28; shaft.rotateY(spin); tip.rotateY(spin); M4.compose(base, q, one); items.push([shaft, M4.clone()], [tip, M4.clone()]);
        segs.push([base.x, base.y, base.z, d.x, d.y, d.z, L, r]);
      }
      // amber glows: the crystal is drawn in its own light, every facet its own shade (as if lit from above and in front), deeper at the root, brighter at the point
      const geo = mergeAt(items), P = geo.attributes.position, Nn = geo.attributes.normal, col = new Float32Array(P.count * 3);
      for (let f = 0; f < P.count; f += 3) { const k = (0.5 + 0.5 * Math.max(0, Nn.getX(f) * 0.45 + Nn.getY(f) * 0.8 + Nn.getZ(f) * 0.39)) * (0.9 + 0.2 * rnd()); for (let e = 0; e < 3; e++) { const out = Math.max(0, Math.min(1, (P.getX(f + e) + 0.3) / 2.6)), i3 = (f + e) * 3; col[i3] = Math.min(1, (0.9 + 0.1 * out) * k * 1.1); col[i3 + 1] = Math.min(1, (0.27 + 0.27 * out) * k * k); col[i3 + 2] = (0.01 + 0.07 * out) * k * k; } }
      geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); return { geo, segs };
    };
    const crystalMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
    const knotGeo = new THREE.IcosahedronGeometry(1, 1); { const P = knotGeo.attributes.position; for (let i = 0; i < P.count; i++) { const k = 1 + 0.22 * Math.sin(P.getX(i) * 5.1 + P.getY(i) * 3.3) * Math.cos(P.getZ(i) * 4.7); P.setXYZ(i, P.getX(i) * 0.55 * k, P.getY(i) * 1.0 * k, P.getZ(i) * 1.2 * k); } knotGeo.computeVertexNormals(); }
    // every drawn bone along this stretch of wall as points [along, out from the wall, height]: each vertex, and the middle of each triangle (the way is straight down here)
    const v3 = new THREE.Vector3(), va = new THREE.Vector3(), vb = new THREE.Vector3(), near = (s, side) => {
      const out = [], i0 = Math.min(this.pts.length - 1, Math.round(s / this.step)), p0 = this.pts[i0], t0 = this.tan[i0];
      const add = (v) => { const dx = v.x - p0.x, dz = v.z - p0.z, al = dx * t0.x + dz * t0.z; if (al > 9.5 || al < -9.5 || v.y - p0.y > 5.2) return; const off = hw + 0.4 - (-dx * t0.z + dz * t0.x) * side; if (off > 4.4 || off < -0.8) return; out.push(i0 * this.step + al, off, v.y - p0.y); };
      for (const rb of this.ribs || []) { if (Math.abs(rb.s - s) > 28 || !rb.m) continue; rb.m.updateWorldMatrix(true, true); rb.m.traverse((o) => { if (!o.isMesh) return; const P = o.geometry.attributes.position, I = o.geometry.index; for (let i = 0; i < P.count; i++) add(v3.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld)); const nT = I ? I.count : P.count; for (let k = 0; k < nT; k += 3) { v3.fromBufferAttribute(P, I ? I.getX(k) : k); va.fromBufferAttribute(P, I ? I.getX(k + 1) : k + 1); vb.fromBufferAttribute(P, I ? I.getX(k + 2) : k + 2); add(v3.add(va).add(vb).multiplyScalar(1 / 3).applyMatrix4(o.matrixWorld)); } }); }
      return out; };
    // the least room any crystal of the cluster has from any bone point, with the cluster's root at arc length c
    const room = (segs, pts, c, side) => { let m = 9; for (let e = 0; e < pts.length; e += 3) { const z = (pts[e] - c) * side; if (z > 3.2 || z < -3.2) continue; const x = pts[e + 1], y = pts[e + 2] - 1.0; for (const [bx, by, bz, dx, dy, dz, L, r] of segs) { const u = Math.max(0, Math.min(L, (x - bx) * dx + (y - by) * dy + (z - bz) * dz)), gap = Math.hypot(x - bx - dx * u, y - by - dy * u, z - bz - dz * u) - r; if (gap < m) m = gap; } } return m; };
    for (let k = 0; k < C.amberNodes; k++) {
      const s0 = C.amberFrom + k * ((C.amberTo - C.amberFrom) / (C.amberNodes - 1)), side = k % 2 ? 1 : -1, pts = near(s0, side), shapes = [0, 1, 2, 3, 4].map((v) => crystal(977 + k * 131 + v * 7919));
      let s = s0, best = -9, cr = shapes[0], size = 1; for (const sc of [1, 0.85, 0.72, 0.6]) { if (best >= 0.25) break; for (let j = 0; j <= 48 && best < 0.25; j++) { const c = s0 + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.25; for (const sh of shapes) { const m = room(sh.segs.map((g) => [g[0] * sc, g[1] * sc, g[2] * sc, g[3], g[4], g[5], g[6] * sc, g[7] * sc]), pts, c, side); if (m > best) { best = m; s = c; cr = sh; size = sc; } if (best >= 0.25) break; } } }   /* where the bones stand close, a smaller cluster */   /* five shapes of cluster at each place: the first that clears every bone by a hand's width */
      const i = Math.min(this.pts.length - 2, Math.floor(s / this.step)), f = s / this.step - i, pa = this.pts[i], pb = this.pts[i + 1], t = this.tan[i], nx = -t.z, nz = t.x;
      const cx = pa.x + (pb.x - pa.x) * f, cz = pa.z + (pb.z - pa.z) * f, py = pa.y + (pb.y - pa.y) * f, at = (lat) => [cx + nx * lat * side, cz + nz * lat * side];
      const [wx, wz] = at(hw + 0.4), [x, z] = at(hw - 0.9), [bx, bz] = at(hw - 0.45), [b2x, b2z] = at(hw - 1.75), [lx, lz] = at(hw - 2.3), yaw = Math.atan2(nz * side, -nx * side);
      const knot = new THREE.Mesh(knotGeo, this.rockMat); knot.position.set(wx, py + 1.0, wz); knot.rotation.y = yaw; this.group.add(knot);
      const m = new THREE.Mesh(cr.geo, crystalMat); m.position.set(wx, py + 1.0, wz); m.rotation.y = yaw; m.scale.setScalar(size); this.group.add(m);
      const l = new THREE.PointLight(0xffa040, 1.2, 9, 2); l.position.set(lx, py + 2.6, lz); this.group.add(l);
      this.amber.push({ x, z, y: py, mesh: m, light: l, left: 1, day: -99, s, side, room: best }); this.w.addTree(bx, bz, 0.8, "rock", py - 1, py + 3); this.w.addTree(b2x, b2z, 0.6, "rock", py - 1, py + 3.4);
    }
    { const i = Math.min(this.pts.length - 1, Math.round(C.chestS / this.step)), p = this.pts[i], t = this.tan[i]; const ch = A.sv_chest; if (ch) { const m = ch.model.clone(); m.scale.multiplyScalar(2.4); m.position.set(p.x, p.y, p.z); m.rotation.y = Math.atan2(t.x, t.z) + Math.PI; this.group.add(m); } this.chest = { x: p.x, z: p.z, y: p.y }; this.w.addTree(p.x, p.z, 1.6, "chest", p.y - 1, p.y + 5); }
    {   // update 91: the bread is the loaf itself, lying on the porch's sand (it was a floating icon sunk in the ground)
      const i = Math.min(this.pts.length - 1, Math.round(C.breadS / this.step)), p = this.pts[i], t = this.tan[i], bx = p.x - t.z * 3, bz = p.z + t.x * 3, by = this.w.groundHeight(bx, bz, 6);
      this.breadSpot = { x: bx, z: bz, y: by };
      const a = A.sv_garlic; if (a) { const m = a.model.clone(); const bb = new THREE.Box3().setFromObject(m), sz = bb.getSize(new THREE.Vector3()); m.scale.multiplyScalar(1.4 / Math.max(sz.x, sz.y, sz.z)); if (sz.y >= sz.x && sz.y >= sz.z) m.rotation.z = Math.PI / 2; m.rotation.y = 0.7; m.position.set(0, 0, 0); m.updateMatrixWorld(true); const b2 = new THREE.Box3().setFromObject(m); m.position.set(bx - (b2.min.x + b2.max.x) / 2, by - b2.min.y + 0.01, bz - (b2.min.z + b2.max.z) / 2); this.g.scene.add(m); this.breadMesh = m; }
    }
    {   // update 91: the bone gate of the mine. He never passes it - behind it the amber and the great chest are safe
      const i = Math.min(this.pts.length - 1, Math.round(C.safeS / this.step)), p = this.pts[i], t = this.tan[i], nx = -t.z, nz = t.x, mat = this.boneMat || new THREE.MeshStandardMaterial({ color: 0xd8d0bc, roughness: 0.9 }), items = [], M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
      const put = (L, r, lat, y, rx, rz) => { e.set(rx, 0, rz); q.setFromEuler(e); items.push([boneGeo(L, r, 7), M4.clone().compose(new THREE.Vector3(lat, y, 0), q, one)]); };
      for (const side of [1, -1]) { for (let k = 0; k < 4; k++) put(7.5 - k * 0.6, 0.42 - k * 0.04, side * (hw - 0.9 - k * 0.75), 3.6 - k * 0.2, 0, side * (0.05 + k * 0.05)); put(9, 0.36, side * 4.6, 8.6, 0, side * 1.05); }
      put(7.4, 0.4, 0, 11.3, 0, Math.PI / 2);
      for (let k = -3; k <= 3; k++) put(2.2 + (k & 1) * 0.8, 0.14, k * 1.0, 9.9 - Math.abs(k) * 0.12 - (k & 1) * 0.3, 0, 0);
      const gate = new THREE.Mesh(mergeAt(items), mat); gate.position.set(p.x, p.y, p.z); gate.rotation.y = Math.atan2(-t.x, -t.z); this.group.add(gate); this.ribs.push({ m: gate, s: C.safeS }); this.gate = gate;
      for (const side of [1, -1]) for (let k = 0; k < 3; k++) this.w.addTree(p.x + nx * side * (hw - 1.2 - k * 0.9), p.z + nz * side * (hw - 1.2 - k * 0.9), 0.6, "bone", p.y - 1, p.y + 8);
      const l = new THREE.PointLight(0xffb060, 3.2, 26, 1.6); l.position.set(p.x + t.x * 3, p.y + 6, p.z + t.z * 3); this.group.add(l);
    }
    this.spawnBread();
  }
  spawnBread() { if (this.breadDay === this.g.dayNum) return; this.breadDay = this.g.dayNum; const b = this.breadSpot; if (this.breadMesh) { this.breadLeft = true; this.breadMesh.visible = true; return; } if (!this.g.drops.some((d) => d.id === "garlic_bread" && Math.hypot(d.pos ? d.pos.x - b.x : 0, d.pos ? d.pos.z - b.z : 0) < 6)) this.g.spawnDrop("garlic_bread", 1, b.x, b.z, b.y); }

  // ---------------- safety and the darkness: the first stretch is black, the rest lantern-lit ----------------
  // update 88: the fog inside is darkness - black and close - not the valley's mist; applied after world.updateEnv each frame
  applyFog(scene) { const p = this.g.player; if (!scene.fog || !this.insideP(p, 1)) return; const q = this.where(p.pos.x, p.pos.z), F = this.faceS || 0; if (q.s < F) return; const t = Math.min(1, (q.s - F) / 24), dark = q.s < B().darkLen, near = dark ? 2 : 9, far = dark ? 24 : 80; scene.fog.color.lerp(BLACK, t); scene.fog.near += (near - scene.fog.near) * t; scene.fog.far += (far - scene.fog.far) * t; if (scene.background && scene.background.isColor) scene.background.lerp(BLACK, t); }
  /* update 94: which music the tunnel wants - the battle track from the moment he has seen you, the creeping one in the lit part, nothing in the dark */
  music(p) { if (!this.insideP(p, 1)) return null; const M = this.mentor; if (M && !M.dead && (M.state === "alert" || M.state === "chase" || M.tel)) return "boneBattle"; return this.where(p.pos.x, p.pos.z).s >= B().darkLen - 6 ? "boneAmbient" : null; }
  envK(p, dayK = 0) { if (!this.insideP(p, 1)) return null; const q = this.where(p.pos.x, p.pos.z); const dark = q.s < B().darkLen ? 1.0 : B().litK; const t = Math.max(0, Math.min(1, (q.s - (this.faceS || 0)) / 24)); return dayK + (dark - dayK) * t; }   /* update 85: the day's light reaches 3 m in and dies over the next 24 */
  isSafe() { return false; }

  // ---------------- interaction ----------------
  interact(consider, p) {
    const S = STR.bone, g = this.g, sel = p.inv.selected();
    for (const pr of this.prisoners) { if (Math.hypot(p.pos.x - pr.x, p.pos.z - pr.z) > 5) continue; if (pr.mood === "calm") consider(pr.x, pr.z, pr.y, `${S.talk.replace("%n", pr.name)} [${STR.interact}]`, () => this.talk(pr)); }
    const pick = sel && (sel.id === "pickaxe" || sel.id === "et_pickaxe" || sel.id === "fossil_pickaxe") ? sel.id : null;
    for (const a of this.amber) { if (a.left <= 0 || Math.hypot(p.pos.x - a.x, p.pos.z - a.z) > 3.4) continue; if (pick) consider(a.x, a.z, a.y, `${this.mining && this.mining.a === a ? S.mining.replace("%n", Math.round(100 * this.mining.t / this.mining.need)) : S.minePrompt} [${STR.interact}]`, () => { if (!(this.mining && this.mining.a === a)) this.mining = { a, pick, t: 0, need: pick === "fossil_pickaxe" ? B().mineTime / 2 : B().mineTime, swingT: 0 }; }); else consider(a.x, a.z, a.y, STR.skull.needPick, () => { g.ui.toast(STR.skull.needPick); g.audio.sDeny(); }); }
    if (this.breadLeft && this.breadMesh && Math.hypot(p.pos.x - this.breadSpot.x, p.pos.z - this.breadSpot.z) < 3.4) consider(this.breadSpot.x, this.breadSpot.z, this.breadSpot.y, `${S.takeBread} [${STR.interact}]`, () => { if (!p.inv.add("garlic_bread", 1)) { g.ui.toast(STR.inventoryFull); g.audio.sDeny(); return; } this.breadLeft = false; this.breadMesh.visible = false; g.audio.sPickup(); g.ui.renderHotbar(p.inv); g.ui.toast(S.breadGot); });   /* update 91 */
    if (this.endAt && B().exit) { const q = this.where(p.pos.x, p.pos.z); if (q.s > this.length - B().exit.reach && Math.abs(q.lat) < 4.5 && Math.abs(p.pos.y - q.y) < 4) { const anchors = p.inv.slots.reduce((n, sl) => n + (sl && sl.id === "climbing_anchor" ? sl.count : 0), 0), ok = !!(sel && sel.id === "climbing_anchor" && anchors >= CFG.climbAnchorsNeeded); consider(p.pos.x, p.pos.z, p.pos.y, ok ? `${S.exitClimb} [${STR.interact}]` : S.exitNeed, () => { if (!ok) { g.ui.toast(S.exitNeed); g.audio.sDeny(); return; } this.climbOut(); }); } }   /* update 95 */
    if (this.chest && Math.hypot(p.pos.x - this.chest.x, p.pos.z - this.chest.z) < 4.2) consider(this.chest.x, this.chest.z, this.chest.y, this.chestDay === g.dayNum ? S.chestDone : `${S.openChest} [${STR.interact}]`, () => this.openChest());
  }
  /* update 95: out through the crack. You are set down on the sand under it, facing the valley; nothing out there lets you back in. */
  async climbOut() { const g = this.g, p = g.player, E = this.exitSpot; if (!E || g.menuOpen) return; g.menuOpen = true; await g.ui.fade(true, 700); p.pos.set(E.x, this.w.groundHeight(E.x, E.z, 30) + 0.2, E.z); p.vel.set(0, 0, 0); p.yaw = E.yaw; g.ui.toast(STR.bone.exitDone); await g.ui.fade(false, 600); g.menuOpen = false; }
  // the crack as it shows outside: a dark split in the rock of the east wall, between two slabs, too high to reach from the sand
  buildExit() {
    const E = B().exit; if (!E) return; const w = this.w, [ex, ez] = E.land; let cx = ex; while (cx < ex + 40 && w.groundHeight(cx, ez, 999) < E.crackH) cx += 0.25;
    const cy = w.groundHeight(cx, ez, 999), slope = Math.atan2(w.groundHeight(cx + 1.5, ez, 999) - w.groundHeight(cx - 1.5, ez, 999), 3);
    this.exitSpot = { x: ex, z: ez, yaw: Math.PI / 2, crack: [cx, cy, ez] };
    const grp = new THREE.Group(); grp.position.set(cx, cy - 0.5, ez); grp.rotation.set(-Math.min(0.75, slope * 0.7), -Math.PI / 2, 0, "YXZ");
    const s = new THREE.Shape(); [[0, 0], [0.62, 0.9], [0.5, 2.2], [0.12, 3.3], [-0.38, 2.4], [-0.58, 1.0]].forEach(([a, b], k) => (k ? s.lineTo(a, b) : s.moveTo(a, b)));
    const hole = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide })); hole.position.z = 0.42; grp.add(hole);
    const rockMat = (this.g.skull && this.g.skull.darkMat) || this.rockMat, slab = new THREE.IcosahedronGeometry(1, 1); { const P = slab.attributes.position; for (let i = 0; i < P.count; i++) { const k = 1 + 0.2 * Math.sin(P.getX(i) * 4.3 + P.getY(i) * 2.9) * Math.cos(P.getZ(i) * 3.7); P.setXYZ(i, P.getX(i) * k, P.getY(i) * k, P.getZ(i) * k); } slab.computeVertexNormals(); }
    for (const [px, py, pz, sx, sy, sz, rz] of [[-1.05, 1.5, 0, 0.75, 2.3, 0.8, 0.16], [1.1, 1.45, 0, 0.8, 2.2, 0.8, -0.2], [0.05, 3.75, -0.1, 1.7, 0.75, 0.85, 0.06], [0, -0.35, 0.1, 1.5, 0.5, 0.8, 0]]) { const m = new THREE.Mesh(slab, rockMat); m.position.set(px, py, pz); m.scale.set(sx, sy, sz); m.rotation.z = rz; grp.add(m); }
    this.g.scene.add(grp); this.exitGroup = grp; w.addTree(cx, ez, 1.7, "rock", cy - 3, cy + 6);
  }
  talk(pr) {
    const g = this.g, S = STR.bone; const lines = [pr.lines[Math.floor(g.rng() * pr.lines.length)]];
    if (pr.k === 2) { lines.push(S.partnerLine); this.talkedF1 = true; g.bonePartnerKnown = true; }
    g.npcPanel(pr.name, lines, [["prAsk", S.askHow]]); const b = document.querySelector("#prAsk"); if (b) b.addEventListener("click", () => { g.npcPanel(pr.name, [S.howLines[pr.k]]); });
    g.audio.sGrowl();
  }
  openChest() {
    const g = this.g, p = g.player, S = STR.bone, C = B();
    if (this.chestDay === g.dayNum) { g.ui.toast(S.chestDone); g.audio.sDeny(); return; }
    this.chestDay = g.dayNum; g.audio.sChest();
    const got = [];
    for (let r = 0; r < 2; r++) { const [id] = pickWeighted(Math.random, C.loot); got.push([id, C.bundles[id] || 1]); }
    got.push(["garlic_bread", 3]);
    for (const [id, n] of got) { if (!p.inv.add(id, n)) g.spawnDrop(id, n, this.chest.x, this.chest.z, this.chest.y); }
    g.ui.renderHotbar(p.inv); g.ui.toast(S.chestGot.replace("%a", STR.items[got[0][0]].name).replace("%b", STR.items[got[1][0]].name));
  }
  // ---------------- every frame ----------------
  update(dt) {
    const g = this.g, p = g.player, C = B();
    this.t += dt;
    if (this.exitGlow) this.exitGlow.material.opacity = 0.08 + 0.45 * Math.max(0, 1 - (this.w.nightK || 0) * 1.3);   /* update 95: daylight far up the crack, by day */
    if (g.dayNum !== this.day) { this.day = g.dayNum; for (const a of this.amber) if (a.left <= 0 && g.dayNum > a.day) { a.left = 1; if (a.mesh) a.mesh.visible = true; a.light.intensity = 1.2; } this.spawnBread(); }
    const d0 = Math.hypot(p.pos.x - this.pts[0].x, p.pos.z - this.pts[0].z);
    this.group.visible = d0 < 520;
    if (!this.group.visible) return;
    if (this.shades) { const q = this.where(p.pos.x, p.pos.z), tin = this.insideP(p, 1) ? clamp01((q.s - this.faceS) / 24) : 0, vis = tin < 0.97 && d0 < 260; this.shadeMat.opacity = 0.24 * (1 - tin); for (const m of this.shades) m.visible = vis; }   /* update 91 */
    if (this.ribs) { const qs = this.where(p.pos.x, p.pos.z).s; for (const rb of this.ribs) rb.m.visible = Math.abs(rb.s - qs) < 100; }   /* update 85: only the cages within 130 m along the way are drawn */
    // mining
    if (this.mining) { const M = this.mining, held = g.mineHeld(), sel = p.inv.selected(); if (!held || g.menuOpen || !sel || sel.id !== M.pick || Math.hypot(p.pos.x - M.a.x, p.pos.z - M.a.z) > 3.8) this.mining = null; else { M.t += dt; M.swingT += dt; if (M.swingT > 0.6) { M.swingT = 0; g.audio.sHit(); } if (M.t >= M.need) { const a = M.a; this.mining = null; a.left = 0; a.day = g.dayNum; if (a.mesh) a.mesh.visible = false; a.light.intensity = 0; const n = 1 + (Math.random() < C.amberTwoChance ? 1 : 0); if (!p.inv.add("amber", n)) g.spawnDrop("amber", n, a.x, a.z, a.y); g.audio.sPickup(); g.ui.renderHotbar(p.inv); g.ui.toast(STR.bone.amberGot.replace("%n", n)); } } }
    this.updatePrisoners(dt);
    this.updateMentor(dt);
    this.updateSpears(dt);
    // lantern colour follows the alert
    const want = this.mentor && this.mentor.state !== "patrol" && this.mentor.state !== "return" ? 1 : 0; this.alert += (want - this.alert) * Math.min(1, dt * 3);
    const col = new THREE.Color(C.lanternColor).lerp(new THREE.Color(C.alertColor), this.alert); for (const l of this.lanterns) l.light.color.copy(col);
  }
  /* update 98: a blow from down here never reaches a player standing on the rock above the tunnel - same floor (2.6 m up, 2.6 m down)
     and, when a facing is given, in front of the striker */
  inReach(x, y, z, yaw) {
    const p = this.g.player, gap = p.pos.y - y;
    if (gap > 2.6 || gap < -2.6) return false;
    if (yaw === null || yaw === undefined) return true;
    const dx = p.pos.x - x, dz = p.pos.z - z, d = Math.hypot(dx, dz);
    return d < 1.0 || (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / d > -0.1;
  }
  updatePrisoners(dt) {
    const g = this.g, p = g.player, S = STR.bone, C = B();
    for (const pr of this.prisoners) {
      pr.moodT -= dt; if (pr.moodT <= 0) { pr.moodT = 120 + g.rng() * 120; pr.mood = g.rng() < 0.5 ? "calm" : "angry"; }
      const d = Math.hypot(p.pos.x - pr.x, p.pos.z - pr.z);
      if (pr.anim) pr.anim.drive("idle", 0, 1, dt);
      pr.sob = (pr.sob || 0) * Math.exp(-dt * 1.4);
      if (pr.body && pr.body.userData.mrig && d < 120) { let ht = (d < 14 ? Math.atan2(p.pos.x - pr.x, p.pos.z - pr.z) : pr.yaw) - pr.body.rotation.y; while (ht > Math.PI) ht -= Math.PI * 2; while (ht < -Math.PI) ht += Math.PI * 2; driveMeshy(pr.body, dt, { state: "idle", h: pr.h, headTurn: d < 14 ? ht : null, mood: pr.mood === "angry" ? "angry" : "sad", sob: pr.sob, tel: pr.tel ? 1 - pr.tel / C.prisonerTelegraph : 0, rate: pr.tel ? 12 : 5 }); }   /* update 85: hanging heads, sobs, chain tugs, the wind-up */
      if (pr.body) { const want = d < 14 ? Math.atan2(p.pos.x - pr.x, p.pos.z - pr.z) : pr.yaw; let dy = want - pr.body.rotation.y; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; pr.body.rotation.y += dy * Math.min(1, dt * 2); pr.body.position.y = pr.y + (pr.body.userData.mrig ? 0 : Math.sin(this.t * 1.3 + pr.k) * 0.02); pr.body.rotation.x = pr.body.userData.mrig ? 0 : pr.mood === "angry" ? Math.sin(this.t * 2.1 + pr.k) * 0.03 : 0.04 + Math.sin(this.t * 0.9 + pr.k) * 0.02; }
      // the crying: a sob every few seconds when you are near enough to hear it
      pr.sobT -= dt; if (pr.sobT <= 0 && d < 45) { pr.sobT = 4 + g.rng() * 6; pr.sob = 1; const v = Math.max(0.08, 0.5 * (1 - d / 45)); g.audio.blip(150 + g.rng() * 60, 0.5, "sine", v, -40); setTimeout(() => g.audio.noise(0.35, 500, v * 0.7), 420); }
      pr.atkT -= dt;
      if (pr.mood === "angry" && d < pr.chainR && pr.atkT <= 0 && this.inReach(pr.x, pr.y, pr.z, null)) {
        if (pr.tel === undefined || pr.tel === null) { pr.tel = C.prisonerTelegraph; g.ui.toast(S.prisonerRaises.replace("%n", pr.name)); g.audio.sGrowl(); }
        else { pr.tel -= dt; if (pr.tel <= 0) { pr.tel = null; pr.atkT = C.prisonerCd; if (Math.hypot(p.pos.x - pr.x, p.pos.z - pr.z) < pr.chainR && this.inReach(pr.x, pr.y, pr.z, pr.body ? pr.body.rotation.y : pr.yaw)) { p.damage(C.prisonerDmg, "prisoner", { x: pr.x, z: pr.z }); g.ui.toast(S.prisonerHits.replace("%n", pr.name)); g.ui.shake(1.5); } } }
      } else pr.tel = null;
    }
  }
  updateMentor(dt) {
    const g = this.g, p = g.player, M = this.mentor, C = B(), MC = C.mentor; if (!M) return;
    const d = Math.hypot(p.pos.x - M.pos.x, p.pos.z - M.pos.z);
    for (const k in M.cd) M.cd[k] -= dt;
    const qp = this.where(p.pos.x, p.pos.z), pInside = this.insideP(p, 1), pDark = pInside && qp.s < C.darkLen;
    // update 91: he SEES, and only what is in front of him. Unseen: in the dark stretch; past the bone gate (the mine);
    // behind a heap of skulls (the line from him to you is broken); behind his back (outside his cone); or crouched in
    // the shadow between two lanterns more than a few strides off. Up close he senses you whichever way he faces.
    const nearLantern = this.lanterns.some((l) => Math.hypot(l.x - p.pos.x, l.z - p.pos.z) < 8);
    const pSafe = pInside && qp.s > C.safeS;
    const hunting = M.state === "chase" || M.state === "alert";
    let rel = Math.atan2(p.pos.x - M.pos.x, p.pos.z - M.pos.z) - (M.yaw + (M.state === "patrol" ? (M.lookDir || 0) * 0.5 : 0)); while (rel > Math.PI) rel -= Math.PI * 2; while (rel < -Math.PI) rel += Math.PI * 2;
    const los = !this.blocked(M.pos.x, M.pos.z, p.pos.x, p.pos.z, p.sneak ? MC.crouchCover : 0), inCone = Math.abs(rel) < (hunting ? MC.coneChase : MC.cone), shadow = p.sneak && !nearLantern && d > MC.shadowD;
    const canSee = pInside && !pDark && !pSafe && !p.dead && los && ((d < MC.sightR && inCone && !shadow) || d < (p.sneak ? MC.senseSneak : MC.sense));
    if (pSafe !== !!this.wasSafe) { this.wasSafe = pSafe; if (pSafe) g.ui.toast(STR.bone.safe); }
    const moveTo = (x, z, speed) => { const dx = x - M.pos.x, dz = z - M.pos.z, dd = Math.hypot(dx, dz); if (dd < 0.3) { M.speed = 0; return true; } const want = Math.atan2(dx, dz); let dy = want - M.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; M.yaw += Math.max(-3 * dt, Math.min(3 * dt, dy)); const st = Math.min(dd, speed * dt); let nx = M.pos.x + Math.sin(M.yaw) * st, nz = M.pos.z + Math.cos(M.yaw) * st; const q = this.where(nx, nz); if (q.s < C.darkLen + 4 || q.s > C.safeS - 7 || Math.abs(q.lat) > C.halfW - 2) { M.speed = 0; return false; } M.pos.set(nx, q.y, nz); M.speed = speed; return dd < 0.6; };
    const spots = C.prisoners.map((P) => { const i = Math.min(this.pts.length - 1, Math.round(P.s / this.step)), pt = this.pts[i]; return [pt.x, pt.z]; });
    if (M.state === "patrol" || M.state === "return") {
      if (!M.target) M.target = spots[M.idx % spots.length];
      // update 91: a moment of doubt before he is sure - he stops, his head comes round; break the line and he walks on
      if (canSee) { M.seeT += dt * (d < 14 ? 2.4 : d < 28 ? 1.4 : 0.9); if (!M.noticed && M.seeT > 0.15) { M.noticed = true; g.ui.toast(STR.bone.noticing); g.audio.blip(220, 0.25, "sine", 0.2, -40); } } else { M.seeT = Math.max(0, M.seeT - dt * 0.5); if (M.seeT === 0) M.noticed = false; }
      if (M.seeT > 0.15) { M.speed = 0; const want = Math.atan2(p.pos.x - M.pos.x, p.pos.z - M.pos.z); let dy = want - M.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; if (canSee) M.yaw += dy * Math.min(1, dt * 0.8); }
      else if (moveTo(M.target[0], M.target[1], MC.walk)) { M.idx++; M.target = null; M.state = "patrol"; }
      M.lookT = (M.lookT || 0) - dt; if (M.lookT <= 0) { M.lookT = 3 + g.rng() * 3; M.lookDir = (g.rng() - 0.5) * 1.6; }
      if (M.seeT >= MC.grace) { M.seeT = 0; M.noticed = false; M.state = "alert"; M.stateT = 0; M.speed = 0; M.last = [p.pos.x, p.pos.z]; g.ui.toast(STR.bone.seen); g.audio.sGrowl(); g.loudAct && g.loudAct(); }
    } else if (M.state === "alert") {
      M.stateT += dt; M.speed = 0; const want = Math.atan2(p.pos.x - M.pos.x, p.pos.z - M.pos.z); let dy = want - M.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; M.yaw += dy * Math.min(1, dt * 2.5);
      if (M.stateT > MC.alertT) { M.state = "chase"; M.lostT = 0; }
    } else if (M.state === "chase") {
      if (canSee) { M.lostT = 0; M.last = [p.pos.x, p.pos.z]; } else M.lostT += dt;
      if (M.lostT > MC.loseT) { M.state = "return"; M.target = null; M.tel = null; M.seeT = 0; M.noticed = false; g.ui.toast(STR.bone.lost); }
      else if (!canSee && !M.tel) { if (M.last) moveTo(M.last[0], M.last[1], MC.chase * 0.7); }   /* update 91: unseen, he comes to where he saw you last - he throws nothing at what he cannot see */
      else {
        // the attacks: a telegraph first, always
        if (M.tel) {
          M.tel.t -= dt; M.speed = 0;
          if (M.tel.t <= 0) { this.fire(M.tel); M.tel = null; }
        } else if (d < 4.2 && M.cd.slam <= 0) { M.tel = { kind: "slam", t: MC.slamTel }; g.ui.toast(STR.bone.grab); }
        else if (d > 7 && d < 34 && M.cd.spear <= 0 && g.rng() < 0.55) { M.tel = { kind: "spear", t: MC.spearTel }; this.rattle(d); }
        else if (d > 4 && d < 26 && M.cd.hands <= 0) { M.tel = { kind: "hands", t: MC.handsTel, x: p.pos.x, z: p.pos.z }; this.cracks(p.pos.x, p.pos.z); g.ui.toast(STR.bone.cracks); }
        else if (d > 10 && M.cd.wall <= 0 && this.runningAway(p, M)) { this.raiseWall(p); M.cd.wall = MC.wallCd; }
        else moveTo(p.pos.x, p.pos.z, MC.chase);
      }
    }
    // the body follows
    const b = M.body; b.position.set(M.pos.x, M.pos.y, M.pos.z); b.rotation.y = M.yaw + (M.state === "patrol" ? (M.lookDir || 0) * 0.5 : 0) + (CFG.modelYaw.bonementor || 0);
    const rig = b.userData.mrig;
    M.phase += dt * (M.speed > 0.1 ? 3.2 : 0.6);
    b.position.y = M.pos.y + (rig ? 0 : (M.speed > 0.1 ? Math.abs(Math.sin(M.phase)) * 0.12 : Math.sin(M.phase) * 0.03));
    b.rotation.z = !rig && M.speed > 0.1 ? Math.sin(M.phase) * 0.035 : 0; b.rotation.x = !rig && M.state === "alert" ? 0.06 : 0;
    if (M.anim) M.anim.drive(M.speed > 0.1 ? "walk" : "idle", M.speed > 0.1 ? 1 : 0, 1, dt);
    if (rig && d < 160) { let ht = Math.atan2(p.pos.x - M.pos.x, p.pos.z - M.pos.z) - b.rotation.y; while (ht > Math.PI) ht -= Math.PI * 2; while (ht < -Math.PI) ht += Math.PI * 2; const tel = M.tel ? { kind: M.tel.kind, k: 1 - M.tel.t / (M.tel.kind === "slam" ? MC.slamTel : M.tel.kind === "spear" ? MC.spearTel : MC.handsTel) } : null; driveMeshy(b, dt, { state: M.speed > 0.1 ? "walk" : "idle", speed: M.speed, h: 6, headTurn: M.state === "patrol" || M.state === "return" ? null : ht, headPitch: M.state === "alert" ? 0.1 : 0, fx: tel, rate: M.tel ? 10 : 6 }); }   /* update 85: strides, a look, the wind-ups on his own bones */
    if (this.mentorCollider) { this.mentorCollider.x = M.pos.x; this.mentorCollider.z = M.pos.z; }
    // the hands that hold you
    if (this.hands) { const H = this.hands; H.t -= dt; H.grp.children.forEach((c, i) => { c.position.y = Math.min(1.6, c.position.y + dt * 4); }); if (H.t <= 0) { this.group.remove(H.grp); this.hands = null; } }
    if (this.wall) { const W = this.wall; W.t -= dt; W.mesh.position.y = Math.min(W.y, W.mesh.position.y + dt * 26); if (W.t < 0.5) W.mesh.position.y = W.y - (0.5 - W.t) * 2 * this.wallH; const px = p.pos.x - W.x, pz = p.pos.z - W.z; const along = px * W.tx + pz * W.tz, lat = -px * W.tz + pz * W.tx; if (Math.abs(along) < 1.2 && Math.abs(lat) < C.halfW) { const push = (along < 0 ? -1 : 1) * (1.3 - Math.abs(along)); p.pos.x += W.tx * push; p.pos.z += W.tz * push; } if (W.t <= 0) { this.group.remove(W.mesh); this.wall = null; } }
  }
  runningAway(p, M) { const vx = p.vel.x, vz = p.vel.z, sp = Math.hypot(vx, vz); if (sp < 3) return false; const dx = p.pos.x - M.pos.x, dz = p.pos.z - M.pos.z, dd = Math.hypot(dx, dz) || 1; return (vx * dx + vz * dz) / (sp * dd) > 0.6; }
  rattle(d) { const g = this.g; for (let i = 0; i < 6; i++) setTimeout(() => g.audio.blip(900 + Math.random() * 600, 0.05, "square", Math.max(0.08, 0.3 * (1 - d / 40)), -60), i * 90); g.ui.toast(STR.bone.rattle); }
  cracks(x, z) { const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 2.4, 18), new THREE.MeshBasicMaterial({ color: 0x1a1612, transparent: true, opacity: 0.85, side: THREE.DoubleSide })); const q = this.where(x, z); ring.rotation.x = -Math.PI / 2; ring.position.set(x, q.y + 0.06, z); this.group.add(ring); setTimeout(() => this.group.remove(ring), 2600); this.g.audio.noise(0.5, 300, 0.4); }
  fire(tel) {
    const g = this.g, p = g.player, M = this.mentor, C = B(), MC = C.mentor;
    if (tel.kind === "slam") { M.cd.slam = MC.slamCd; if (Math.hypot(p.pos.x - M.pos.x, p.pos.z - M.pos.z) < 5 && this.inReach(M.pos.x, M.pos.y, M.pos.z, null)) { p.damage(MC.slamDmg, "mentor", { x: M.pos.x, z: M.pos.z }); p.vel.y = 3; g.ui.shake(2); g.ui.toast(STR.bone.slam); } }
    else if (tel.kind === "spear") { M.cd.spear = MC.spearCd; const sp = g.assets.glb.sv_bonespear; const mesh = sp ? sp.model.clone() : new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 6), new THREE.MeshStandardMaterial({ color: 0xe0d8c0 })); if (sp) { const bb = new THREE.Box3().setFromObject(mesh), sz = bb.getSize(new THREE.Vector3()); mesh.scale.multiplyScalar(3.2 / Math.max(sz.x, sz.y, sz.z)); } const from = new THREE.Vector3(M.pos.x, M.pos.y + 4.2, M.pos.z), to = new THREE.Vector3(p.pos.x, p.pos.y + 0.6, p.pos.z); const dir = to.clone().sub(from).normalize(); mesh.position.copy(from); mesh.lookAt(to); mesh.rotateX(Math.PI / 2); this.group.add(mesh); this.spears.push({ mesh, vel: dir.multiplyScalar(MC.spearSpeed), t: 0 }); g.audio.noise(0.12, 1600, 0.3, "highpass"); }
    else if (tel.kind === "hands") { M.cd.hands = MC.handsCd; if (Math.hypot(p.pos.x - tel.x, p.pos.z - tel.z) < 2.4) { p.stunT = MC.holdT; g.ui.toast(STR.bone.held); g.ui.shake(1); const grp = new THREE.Group(); const mat = new THREE.MeshStandardMaterial({ color: 0xd8d0bc, roughness: 0.9 }); for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.2, 5), mat); const a = i / 5 * Math.PI * 2; f.position.set(p.pos.x + Math.cos(a) * 0.5, p.pos.y - 2.2, p.pos.z + Math.sin(a) * 0.5); f.rotation.z = (Math.random() - 0.5) * 0.4; grp.add(f); } this.group.add(grp); this.hands = { grp, t: MC.holdT + 0.6 }; } else g.ui.toast(STR.bone.dodged); }
  }
  raiseWall(p) {
    const q = this.where(p.pos.x - Math.sin(p.yaw) * 10, p.pos.z - Math.cos(p.yaw) * 10), C = B(); if (q.s > C.safeS - 9 || q.s < C.darkLen + 6) return;   /* never across the mine's gate, never in the dark */
    const i = Math.max(0, Math.min(this.pts.length - 1, q.i)), pt = this.pts[i], t = this.tan[i];
    if (!this.wallGeo) {   // update 91: a wall MADE of bones (it was a flat pale box): a palisade of thigh bones in three tiers under the arch, lashed with cross bones
      const items = [], M4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1); let sd = 5; const rnd = () => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd / 0x7fffffff; };
      const put = (L, r, x, y, z, rx, rz) => { e.set(rx, rnd() * 6.28, rz, "ZXY"); qq.setFromEuler(e); items.push([boneGeo(L, r, 6), M4.clone().compose(new THREE.Vector3(x, y, z), qq, one)]); };
      for (let x = -C.halfW + 0.3; x <= C.halfW - 0.3; x += 0.62) { const top = Math.min(this.archY(x) - 0.4, 11.5); for (let y = 0, k = 0; y < top; y += 3.1, k++) { const L = Math.min(3.5, top - y + 0.4); put(L, 0.2 + rnd() * 0.07, x + (rnd() - 0.5) * 0.15, y + L / 2 - 0.2, (k & 1 ? 0.22 : -0.22) + (rnd() - 0.5) * 0.2, (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.12); } }
      for (const y of [1.4, 4.4, 7.5, 10.2]) for (let x = -C.halfW + 2; x < C.halfW - 1; x += 3.6) { if (y > this.archY(x + 1.8) - 1) continue; put(4.2, 0.17, x + 1.8, y + (rnd() - 0.5) * 0.4, 0.5, 0, Math.PI / 2 + (rnd() - 0.5) * 0.25); }
      this.wallGeo = mergeAt(items); this.wallH = 12;
    }
    const mesh = new THREE.Mesh(this.wallGeo, this.boneMat || new THREE.MeshStandardMaterial({ color: 0xd4ccb6, roughness: 0.95 })); mesh.position.set(pt.x, pt.y - this.wallH, pt.z); mesh.rotation.y = Math.atan2(-t.x, -t.z); this.group.add(mesh);
    this.wall = { mesh, x: pt.x, z: pt.z, y: pt.y, tx: t.x, tz: t.z, t: C.mentor.wallT }; this.g.ui.toast(STR.bone.wall); this.g.audio.noise(0.6, 250, 0.5); this.g.ui.shake(0.8);
  }
  updateSpears(dt) {
    const g = this.g, p = g.player, MC = B().mentor;
    for (let i = this.spears.length - 1; i >= 0; i--) { const s = this.spears[i]; s.t += dt; s.mesh.position.addScaledVector(s.vel, dt); const P = s.mesh.position; if (Math.hypot(P.x - p.pos.x, P.z - p.pos.z) < 1.5 && Math.abs(P.y - p.pos.y - 0.6) < 1.6 && !p.dead) { p.damage(MC.spearDmg, "mentor", { x: P.x - s.vel.x, z: P.z - s.vel.z }); g.ui.toast(STR.bone.speared); this.group.remove(s.mesh); this.spears.splice(i, 1); continue; } const fl = this.floorAt(P.x, P.z, P.y); if ((this.covers || []).some((c) => Math.hypot(P.x - c.x, P.z - c.z) < c.r && P.y < c.y + 5.5) || this.where(P.x, P.z).s > B().safeS) { g.audio.noise(0.08, 2200, 0.25, "highpass"); this.group.remove(s.mesh); this.spears.splice(i, 1); continue; } if (s.t > 2.5 || (fl !== null && P.y < fl + 0.1) || !this.inside(P.x, P.z, 2)) { this.group.remove(s.mesh); this.spears.splice(i, 1); } }
  }
  cull(cullEnt) { if (this.mentor) cullEnt(this.mentor.body); for (const pr of this.prisoners) if (pr.body) cullEnt(pr.body); }
  // the map: the mouth as a dark arch once found
  paintGlyphs(c, tx, ty, s, disc) {
    if (!disc.has("bonetunnel")) return; const p = this.pts[0];
    c.strokeStyle = "#f2ede0"; c.lineWidth = 2; c.beginPath(); c.arc(tx(p.x), ty(p.z), Math.max(3, 9 * s), Math.PI, 0); c.stroke(); c.fillStyle = "#1c1d1b"; c.beginPath(); c.arc(tx(p.x), ty(p.z), Math.max(2, 6 * s), Math.PI, 0); c.fill();
  }
}
