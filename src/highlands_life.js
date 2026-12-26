// update 106 (prompt 42, part 3): THE REST OF THE GREEN MOUNTAINS. Sanne's second camp on the shelf past the last pines; a small rock
// island in the mountain lake and the broken rope bridge to it (mend it with rope and branches); a hidden cave under a root curtain;
// five recording discs; the Deinonychus pack (asleep by day in the pine wood, hunting at night: they circle you and dart in one at
// a time, fire keeps them back, a feather can be plucked from a sleeper); three Leaellynasaura near the first camp (feed one greens
// and it leads you to the cave); and the sleeping bag (sleep in any safe place).
// RULES: nothing that stood before moves (the camp's ground is cut into the BAKED ground, mountain_shape.js flats106); the animals
// are placed with dice of their own (main.js); machinery fields start with "_" (the save skips them); what a save holds is the five
// plain fields in the constructor.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CFG } from "./config.js?v=106";
import { STR } from "../strings.js?v=106";
import { Creature } from "./entities.js?v=106";
import { driveCreature } from "./skeletal.js?v=106";
import { pineGeo, rockGeo, crystalGeo } from "./highlands.js?v=106";

const HL = () => CFG.highlands;
const LF = () => CFG.highlands.life;
const T = () => STR.high;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const normYaw = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const rr = (a, b) => a + Math.random() * (b - a);   // a choice made while playing (never a placement)
const DISC_IDS = ["camp2", "island", "cave", "ledge", "mine"];

// hanging roots: thin strips from the lintel down, in two layers. open: only what is left at the sides, and a heap on the ground
function rootGeo(open, half, top) {
  const P = [], C = [], lo = new THREE.Color(0x4a3a28), hi = new THREE.Color(0x56603a), col = new THREE.Color();
  const quad = (x0, y0, z0, x1, y1, z1, wd, q) => { col.copy(lo).lerp(hi, q);
    P.push(x0 - wd, y0, z0, x0 + wd, y0, z0, x1 + wd, y1, z1, x0 - wd, y0, z0, x1 + wd, y1, z1, x1 - wd, y1, z1);
    for (let k = 0; k < 6; k++) C.push(col.r, col.g, col.b); };
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 34; i++) {
    const x = -half + (i + hash(i, layer + 3) * 0.8) * (half * 2 / 34), side = Math.abs(x) > half - 0.55;
    if (open && !side) continue;
    const wd = 0.035 + hash(i, 7 + layer) * 0.05, y1 = top + hash(i, 11) * 0.35, y0 = open ? top - 0.7 - hash(i, 13) * 0.9 : 0.04 + hash(i, 17 + layer) * (layer ? 0.9 : 0.35), z = layer * 0.13 + hash(i, 19) * 0.06, q = hash(i, 23 + layer);
    let px = x, py = y1; const seg = 5;
    for (let s = 1; s <= seg; s++) { const ny = y1 + (y0 - y1) * s / seg, nx = x + Math.sin(s * 1.3 + i) * 0.05; quad(nx, ny, z, px, py, z, wd, q); px = nx; py = ny; }
    if (!open && hash(i, 29 + layer) > 0.45) for (let k = 0; k < 3; k++) { const ly = y0 + (y1 - y0) * (0.2 + hash(i, 31 + k) * 0.7), lx = x + (hash(i, 37 + k) - 0.5) * 0.1; quad(lx - 0.07, ly - 0.05, z + 0.02, lx + 0.07, ly + 0.07, z + 0.02, 0.05, 0.7 + hash(i, 41 + k) * 0.3); }
  }
  if (open) for (let i = 0; i < 16; i++) { const x = (hash(i, 51) - 0.5) * 2.6, z = 0.5 + hash(i, 53) * 1.1, a = hash(i, 57) * TAU, l = 0.5 + hash(i, 59) * 0.7; quad(x, 0.03 + i * 0.002, z, x + Math.cos(a) * l, 0.03 + i * 0.002, z + Math.sin(a) * l, 0.05, hash(i, 61)); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}

export class HighLife {
  constructor(game) {
    this.g = game; this.w = game.world; this.scene = game.scene; this.assets = game.assets;
    // ---- progress (saved) ----
    this.bridgeFixed = false;      // the rope bridge to the lake island is mended
    this.caveOpen = false;         // the Leaellynasaura has torn the root curtain away
    this.discs = { camp2: false, island: false, cave: false, ledge: false, mine: false };
    this.notes2Read = false;
    this.leaFed = 0;
    // ---- machinery ----
    this._ok = false; this._t = 0; this._deinos = []; this._leas = []; this._discs = []; this._spots = {}; this._lead = null; this._c = { x: 0, z: 0 }; this._pSafe = false; this._leaIdle = true;
    this._pack = { st: "sleep", t: 0, idle: true, spin: 0, ringR: 8, dart: null, dartT: 2, dartFor: 0, lost: 0, calm: 0, fireTold: false, rx: 0, rz: 0, roamT: 0, px: 0, pz: 0, n: 0 };
  }

  // ---------------------------------------------------------------- the build (before the renderer compiles)
  build() {
    const hl = this.g.highlands, w = this.w; if (!hl || !hl._G || !LF()) return;
    this._hl = hl; this._S = hl._S; this._G = hl._G; this._waterY = hl._waterY;
    this._rock = w.mat("t_rock", 1, 1, 0x80827f).clone(); this._rock.flatShading = true; this._rock.color.set(0xbfc1be); this._rock.needsUpdate = true;
    this._wood = w.mat("t_darkwood", 1, 3, 0x4a3320);
    this._ropeMat = new THREE.MeshStandardMaterial({ color: 0xc9b98a, roughness: 1 });
    this.buildCamp2(); this.buildIsland(); this.buildBridge(); this.buildCave(); this.buildDiscs(); this.addPlaces();
    const safe0 = hl.isSafe.bind(hl), col0 = hl.collide.bind(hl);
    hl.isSafe = (x, z, y) => safe0(x, z, y) || this.isSafe(x, z, y);
    hl.collide = (x, z, r, y) => this.collide(col0, x, z, r, y);
    w.highDeck = (x, z, y) => this.deck(x, z, y);
    this._pack.rx = LF().den.x; this._pack.rz = LF().den.z;
    this._ok = true; this._applyBridge(); this._applyCave();
  }

  _chest(x, z, y, yaw) {
    const w = this.w, A = this.assets.glb.chest; let mesh;
    if (A) mesh = A.model.clone(); else { mesh = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 })); body.position.y = 0.25; mesh.add(body); }
    mesh.position.set(x, y, z); mesh.rotation.y = yaw; this.scene.add(mesh);
    w.addBox(x - 0.45, x + 0.45, y, y + 0.6, z - 0.4, z + 0.4);
    w.chests.push({ x, z, y, opened: false, knife: false, mesh, snake: false, treasure: true });
  }

  // ---- Sanne's second camp: on the high shelf, where the last pines stand
  buildCamp2() {
    const hl = this._hl, w = this.w, A = this.assets.glb, C = LF().camp2, yaw = C.yaw, gy = (x, z) => hl.gy(x, z), y = gy(C.x, C.z);
    const rot = (lx, lz) => [C.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), C.z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
    const [tx, tz] = rot(-3.4, -2.2); if (hl.place("tent", tx, tz, yaw + 0.5, 1.25, gy(tx, tz) - 0.03)) w.addTree(tx, tz, 1.5, "camp", y - 1, y + 3);
    const [bx, bz] = rot(1.6, -2.6), by = gy(bx, bz);
    if (A.bedroll) { const m = A.bedroll.model.clone(); m.position.set(bx, by + 0.02, bz); m.rotation.y = yaw + 1.2; m.scale.multiplyScalar(1.15); this.scene.add(m); }
    else { const bag = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 2.0), new THREE.MeshStandardMaterial({ color: 0x8a4a3a, roughness: 1 })); bag.position.set(bx, by + 0.11, bz); bag.rotation.y = yaw + 1.2; this.scene.add(bag); }
    w.beds.push({ x: bx, z: bz, y: by + 0.1, label: "sanne2" });
    this._camp2 = { x: C.x, z: C.z, y, r: C.safeR };
    const [fx, fz] = rot(0.4, 1.4); hl.addFire(fx, fz, gy(fx, fz));
    const [nx, nz] = rot(-2.4, 2.8); this._note2 = hl.noteCrate(nx, nz, yaw + 0.3);
    { const [lx, lz] = rot(3.7, 0.6), ly = gy(lx, lz), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6), this._wood); pole.position.set(lx, ly + 1.3, lz); this.scene.add(pole);
      const lan = A.lantern; if (lan) { const m = lan.model.clone(); m.position.set(lx + 0.25, ly + 2.2, lz); m.scale.multiplyScalar(0.8); this.scene.add(m); }
      const l = new THREE.PointLight(0xffc070, 1.8, 14, 1.8); l.position.set(lx + 0.25, ly + 2.1, lz); this.scene.add(l); }
    // the way on: a marker pole with a strip of red cloth and two cairns at the camp's uphill edge - her notes point up into the ice
    let best = -1e9, ba = 0; for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, h = gy(C.x + Math.cos(a) * 24, C.z + Math.sin(a) * 24); if (h > best) { best = h; ba = a; } }
    { const px = C.x + Math.cos(ba) * 7.4, pz = C.z + Math.sin(ba) * 7.4, py = gy(px, pz), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.4, 6), this._wood); pole.position.set(px, py + 1.7, pz); this.scene.add(pole);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.3, 4, 1), new THREE.MeshStandardMaterial({ color: 0xb8302a, roughness: 1, side: THREE.DoubleSide })); { const q = cloth.geometry.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, Math.sin(q.getX(i) * 5) * 0.06); cloth.geometry.computeVertexNormals(); }
      cloth.position.set(px + Math.cos(ba) * 0.5, py + 3.1, pz + Math.sin(ba) * 0.5); cloth.rotation.y = -ba; this.scene.add(cloth);
      const stone = new THREE.MeshStandardMaterial({ color: 0x8f918c, roughness: 1, flatShading: true }), cg = new THREE.DodecahedronGeometry(0.5, 0), cairn = new THREE.InstancedMesh(cg, stone, 10), d = new THREE.Object3D(); let n = 0;
      for (const da of [-0.42, 0.42]) { const x = C.x + Math.cos(ba + da) * 8.3, z = C.z + Math.sin(ba + da) * 8.3, cy0 = gy(x, z); let yy = cy0;
        for (let k = 0; k < 5; k++) { const s = 0.62 - k * 0.1; d.position.set(x + (hash(k, n) - 0.5) * 0.08, yy + s * 0.3, z + (hash(k + 3, n) - 0.5) * 0.08); d.scale.set(s, s * 0.62, s * 0.9); d.rotation.set(0, hash(k, 5 + n) * 6, 0); d.updateMatrix(); cairn.setMatrixAt(n++, d.matrix); yy += s * 0.56; }
        w.addTree(x, z, 0.4, "camp", cy0 - 1, cy0 + 2); }
      cairn.instanceMatrix.needsUpdate = true; cairn.computeBoundingSphere(); cairn.castShadow = true; this.scene.add(cairn); }
    { const [x, z] = rot(2.9, 2.6); this._spots.camp2 = [x, z, gy(x, z)]; }
    { const [x, z] = rot(-4.6, 0.9); hl.place("a_crates", x, z, yaw - 0.4, 0.7, gy(x, z)); w.addTree(x, z, 0.6, "camp", y - 1, y + 2); }
  }

  // ---- the lake island: rock out of the deep water, a pine, a chest and a disc
  buildIsland() {
    const hl = this._hl, w = this.w, K = HL().lake, I = LF().island, ca = Math.cos(I.ang), sa = Math.sin(I.ang);
    const x = K.x + ca * I.dist, z = K.z + sa * I.dist, top = this._waterY + I.deck, bot = hl.gy(x, z) - 0.8, R = I.r, h = top - bot;
    this._isl = { x, z, y: top, r: R };
    const g0 = new THREE.CylinderGeometry(R * 0.97, R * 1.4, h, 18, 4, false), P = g0.attributes.position, v = new THREE.Vector3();
    for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k); if (Math.hypot(v.x, v.z) < 0.5) continue;
      const q = 1 + (hash(Math.round(Math.atan2(v.z, v.x) * 20), Math.round(v.y * 3)) - 0.5) * 0.24; v.x *= q; v.z *= q; P.setXYZ(k, v.x, v.y, v.z); }
    const geo = g0.toNonIndexed(); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const body = new THREE.Mesh(geo, this._rock); body.position.set(x, bot + h / 2, z); body.castShadow = true; body.receiveShadow = true; this.scene.add(body);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(R * 0.84, 18), this.w.mat("t_grass", 3, 3, 0x4f6b38)); cap.rotation.x = -Math.PI / 2; cap.position.set(x, top + 0.035, z); cap.receiveShadow = true; this.scene.add(cap);
    { const n = 9, rim = new THREE.InstancedMesh(rockGeo(7), this._rock, n), d = new THREE.Object3D();
      for (let i = 0; i < n; i++) { const a = I.ang + Math.PI * 0.22 + i / n * TAU * 0.86, s = 1.3 + hash(i, 3) * 0.9; d.position.set(x + Math.cos(a) * (R * 1.0), top - 0.1, z + Math.sin(a) * (R * 1.0)); d.scale.set(s, s * 0.9, s * 1.1); d.rotation.set(0, i * 1.7, 0); d.updateMatrix(); rim.setMatrixAt(i, d.matrix); }
      rim.instanceMatrix.needsUpdate = true; rim.computeBoundingSphere(); rim.castShadow = true; this.scene.add(rim); }
    const at = (f, s) => [x + ca * f - sa * s, z + sa * f + ca * s];
    { const [px, pz] = at(-2.3, 1.1), pine = new THREE.Mesh(pineGeo(0), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide })); pine.position.set(px, top - 0.15, pz); pine.scale.set(8.8, 8.4, 8.8); pine.castShadow = true; this.scene.add(pine); w.addTree(px, pz, 0.4, "pine", top - 1, top + 9); }
    { const [cx, cz] = at(-0.9, -2.7); this._chest(cx, cz, top + 0.03, I.ang + Math.PI / 2); }
    { const [dx, dz] = at(0.3, 2.9); this._spots.island = [dx, dz, top + 0.03]; }
  }

  // ---- the rope bridge: from the shore to the island. Broken: the ropes hang, the planks are gone but for the first few
  buildBridge() {
    const hl = this._hl, K = HL().lake, I = LF().island, B = LF().bridge, isl = this._isl, ca = Math.cos(I.ang), sa = Math.sin(I.ang);
    const shoreR = K.r * this._S.lakeF(I.ang) + B.inland, x0 = K.x + ca * shoreR, z0 = K.z + sa * shoreR, x1 = isl.x + ca * (isl.r - 0.9), z1 = isl.z + sa * (isl.r - 0.9);
    const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, y0 = Math.max(hl.gy(x0, z0), this._waterY) + 0.28, y1 = isl.y + 0.03;
    const yAt = (a) => { const t = clamp(a / L, 0, 1); return y0 + (y1 - y0) * t - B.sag * 4 * t * (1 - t); };
    this._br = { x0, z0, x1, z1, L, ux, uz, y0, y1, w: B.w, stub: B.stub, yAt };
    const at = (a, b, y) => new THREE.Vector3(x0 + ux * a - uz * b, y, z0 + uz * a + ux * b), yawB = Math.atan2(ux, uz), d = new THREE.Object3D(); d.rotation.order = "YXZ";
    { const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.1, 1.9, 6), this._wood, 4); let n = 0;
      for (const a of [-0.25, L + 0.25]) for (const s of [-1, 1]) { const p = at(a, s * (B.w / 2 + 0.1), 0); d.position.set(p.x, (a < 0 ? hl.gy(p.x, p.z) : isl.y) + 0.8, p.z); d.rotation.set(0, 0, s * 0.06); d.scale.set(1, 1, 1); d.updateMatrix(); posts.setMatrixAt(n++, d.matrix); }
      posts.instanceMatrix.needsUpdate = true; posts.computeBoundingSphere(); posts.castShadow = true; this.scene.add(posts); }
    const handY = (a) => { const t = clamp(a / L, 0, 1); return yAt(a) + 1.05 - 0.22 * 4 * t * (1 - t); };
    { const tubes = [];
      for (const s of [-1, 1]) { const hp = [], fp = []; for (let i = 0; i <= 14; i++) { const a = -0.25 + (L + 0.5) * i / 14; hp.push(at(a, s * (B.w / 2 + 0.1), i === 0 || i === 14 ? (i === 0 ? hl.gy(x0, z0) : isl.y) + 1.6 : handY(a))); fp.push(at(a, s * (B.w / 2 - 0.02), yAt(a) - 0.03)); }
        tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hp), 30, 0.028, 5), new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fp), 30, 0.03, 5)); }
      const ropes = new THREE.Mesh(mergeGeometries(tubes), this._ropeMat); ropes.castShadow = true; this.scene.add(ropes); }
    { const list = []; for (const s of [-1, 1]) for (let a = 0.9; a < L - 0.4; a += 1.25) list.push([a, s]);
      const ties = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 4), this._ropeMat, list.length);
      list.forEach(([a, s], i) => { const lo = yAt(a), hi = handY(a), p = at(a, s * (B.w / 2 + 0.04), (lo + hi) / 2); d.position.copy(p); d.rotation.set(0, 0, 0); d.scale.set(1, hi - lo, 1); d.updateMatrix(); ties.setMatrixAt(i, d.matrix); });
      ties.instanceMatrix.needsUpdate = true; ties.computeBoundingSphere(); this.scene.add(ties); }
    // the deck: the old planks at the shore end, and (once mended) branches lashed across the rest
    const slope = (a) => -Math.atan((yAt(a + 0.2) - yAt(a - 0.2)) / 0.4);
    { const list = []; for (let a = 0.18; a < B.stub; a += 0.44) list.push(a);
      const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(B.w, 0.055, 0.36), this._wood, list.length);
      list.forEach((a, i) => { const p = at(a, (hash(i, 3) - 0.5) * 0.06, yAt(a)); d.position.copy(p); d.rotation.set(slope(a), yawB + (hash(i, 5) - 0.5) * 0.1, (hash(i, 7) - 0.5) * 0.05); d.scale.set(1, 1, 1); d.updateMatrix(); planks.setMatrixAt(i, d.matrix); });
      planks.instanceMatrix.needsUpdate = true; planks.computeBoundingSphere(); planks.castShadow = true; planks.receiveShadow = true; this.scene.add(planks); }
    { const list = []; for (let a = B.stub + 0.05; a < L + 0.1; a += 0.17) list.push(a);
      const bark = this.w.mat("t_bark", 1.2, 0.5, 0x6a5236), sticks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.075, 0.085, B.w + 0.14, 6).rotateZ(Math.PI / 2), bark, list.length);
      list.forEach((a, i) => { const p = at(a, (hash(i, 13) - 0.5) * 0.12, yAt(a) - 0.01); d.position.copy(p); d.rotation.set(slope(a), yawB + (hash(i, 15) - 0.5) * 0.14, (hash(i, 17) - 0.5) * 0.05); const s = 0.8 + hash(i, 19) * 0.45; d.scale.set(1, s, s); d.updateMatrix(); sticks.setMatrixAt(i, d.matrix); });
      sticks.instanceMatrix.needsUpdate = true; sticks.computeBoundingSphere(); sticks.castShadow = true; sticks.receiveShadow = true; this.scene.add(sticks); this._sticks = sticks; }
    { const list = [B.stub + 0.9, B.stub + 2.6, L * 0.5, L * 0.72, L - 2.2], bits = new THREE.InstancedMesh(new THREE.BoxGeometry(B.w * 0.9, 0.055, 0.34), this._wood, list.length);
      list.forEach((a, i) => { const s = i % 2 ? 1 : -1, p = at(a, s * (B.w / 2 - 0.05), yAt(a) - B.w * 0.42); d.position.copy(p); d.rotation.set(0, yawB + (hash(i, 23) - 0.5) * 0.5, s * (Math.PI / 2 - 0.12)); d.scale.set(1, 1, 1); d.updateMatrix(); bits.setMatrixAt(i, d.matrix); });
      bits.instanceMatrix.needsUpdate = true; bits.computeBoundingSphere(); this.scene.add(bits); this._bits = bits; }
  }
  _applyBridge() { if (this._sticks) this._sticks.visible = !!this.bridgeFixed; if (this._bits) this._bits.visible = !this.bridgeFixed; }

  // ---- the hidden cave: a rock shelter at the foot of a face, its mouth behind a curtain of old roots
  buildCave() {
    const hl = this._hl, w = this.w, C = LF().cave, cy = Math.cos(C.yaw), sy = Math.sin(C.yaw), W = C.w, Ln = C.len, H = C.h, SUNK = 0.6;
    const toW = (lx, lz) => [C.x + lx * cy + lz * sy, C.z - lx * sy + lz * cy], gyL = (lx, lz) => { const [x, z] = toW(lx, lz); return hl.gy(x, z); };
    let lo = 1e9; for (let a = -W / 2; a <= W / 2 + 0.01; a += W / 6) for (let b = -Ln / 2; b <= Ln / 2 + 1.21; b += (Ln + 1.2) / 8) lo = Math.min(lo, gyL(a, b));
    const [mx, mz] = toW(0, Ln / 2 + 2.6);
    this._cave = { x: C.x, z: C.z, y: hl.gy(C.x, C.z), cy, sy, w: W, len: Ln, h: H, mx, mz };
    const grp = new THREE.Group(); grp.position.set(C.x, lo, C.z); grp.rotation.y = C.yaw; this.scene.add(grp);
    // the shell: a rough box seen from both sides, sunk into the ground, with the mouth cut out of its front
    const HT = H + SUNK, mouthTop = -SUNK + HT * 2 / 3;
    { const g0 = new THREE.BoxGeometry(W, HT, Ln, 4, 3, 6).translate(0, HT / 2 - SUNK, 0).toNonIndexed(), P = g0.attributes.position, U = g0.attributes.uv, pos = [], uv = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
      const jig = (q) => { const kx = Math.round(q.x * 8), ky = Math.round(q.y * 8), kz = Math.round(q.z * 8);
        return [q.x + (hash(kx + ky * 3, kz) - 0.5) * 0.5, q.y + (hash(kx, ky + kz * 5) - 0.5) * 0.5, q.z + (hash(kz + ky * 7, kx) - 0.5) * 0.5]; };
      for (let t = 0; t < P.count; t += 3) { for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, t + k);
        const front = v[0].z > Ln / 2 - 0.01 && v[1].z > Ln / 2 - 0.01 && v[2].z > Ln / 2 - 0.01, mxx = (v[0].x + v[1].x + v[2].x) / 3, myy = (v[0].y + v[1].y + v[2].y) / 3;
        if (front && Math.abs(mxx) < W / 4 && myy < mouthTop) continue;
        if (v[0].y < -SUNK + 0.01 && v[1].y < -SUNK + 0.01 && v[2].y < -SUNK + 0.01) continue;
        for (let k = 0; k < 3; k++) { pos.push(...jig(v[k])); uv.push(U.getX(t + k) * 3, U.getY(t + k) * 2); } }
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals(); geo.computeBoundingSphere();
      const mat = this._rock.clone(); mat.flatShading = true; mat.side = THREE.DoubleSide; mat.color.set(0xa39f98); mat.emissive = new THREE.Color(0x2a2236); mat.emissiveIntensity = 0.95;
      const shell = new THREE.Mesh(geo, mat); shell.castShadow = true; shell.receiveShadow = true; grp.add(shell); this._caveMat = mat; }
    // the floor: bare rock laid over the ground as it lies, out to a threshold before the mouth
    { const nx = 12, nz = 18, a0 = -W / 2 + 0.05, a1 = W / 2 - 0.05, b0 = -Ln / 2 + 0.05, b1 = Ln / 2 + 1.2, pos = [], uv = [], idx = [];
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const a = a0 + (a1 - a0) * i / nx, b = b0 + (b1 - b0) * j / nz, out = b > Ln / 2 ? (b - Ln / 2) / 1.2 : 0, aa = a * (1 - out * 0.45); pos.push(aa, gyL(aa, b) - lo + 0.12 - out * 0.1, b); uv.push(i / nx * 2, j / nz * 3); }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
      const fm = this._caveMat.clone(); fm.flatShading = false; fm.side = THREE.FrontSide; fm.color.set(0x8d8a86); const floor = new THREE.Mesh(geo, fm); floor.receiveShadow = true; grp.add(floor); }
    // boulders packed round and over it: from outside it is a rock outcrop under the slope. None reaches into the room
    { const hw = W / 2, hl2 = Ln / 2, list = [
        [-hw - 0.15, 0.9, hl2 + 0.5, 2.6, 3.2, 2.3], [hw + 0.15, 1.0, hl2 + 0.45, 2.7, 3.4, 2.4], [0, H + 0.55, hl2 + 0.35, 5.4, 2.2, 2.6],
        [-hw - 1.75, 1.2, 1.7, 3.6, 3.8, 3.8], [-hw - 1.8, 1.4, -1.9, 3.9, 4.2, 4.0], [hw + 1.75, 1.3, 1.4, 3.7, 4.0, 3.7], [hw + 1.8, 1.2, -2.1, 3.8, 3.9, 4.1],
        [-1.7, 1.3, -hl2 - 1.8, 4.0, 4.1, 3.6], [1.8, 1.2, -hl2 - 1.85, 4.2, 4.0, 3.8], [-hw - 1.2, 1.1, -hl2 - 1.3, 3.2, 3.6, 3.2], [hw + 1.2, 1.1, -hl2 - 1.3, 3.3, 3.5, 3.2],
        [-1.6, H + 0.95, 1.4, 4.4, 2.3, 4.2], [1.7, H + 1.0, 0.8, 4.3, 2.4, 4.0], [0.2, H + 1.05, -1.7, 4.6, 2.5, 4.3], [-1.9, H + 0.9, -2.9, 3.9, 2.2, 3.6], [2.0, H + 0.9, -3.0, 3.8, 2.2, 3.7],
        [-hw - 1.2, 3.1, 0, 3.0, 2.6, 3.4], [hw + 1.2, 3.2, -0.3, 3.1, 2.6, 3.4], [-hw - 0.9, H + 0.3, 2.6, 3.0, 2.4, 3.0], [hw + 0.9, H + 0.3, 2.4, 3.0, 2.4, 3.0]],
        hull = new THREE.InstancedMesh(rockGeo(31), this._rock, list.length), d = new THREE.Object3D();
      list.forEach(([lx, ly, lz, sx, sy2, sz], i) => { const g = gyL(lx, lz) - lo; d.position.set(lx, ly > H ? Math.max(ly, g + 1.2) : g + ly * 0.75, lz); d.scale.set(sx, sy2, sz); d.rotation.set(0, i * 1.9, 0); d.updateMatrix(); hull.setMatrixAt(i, d.matrix); });
      hull.instanceMatrix.needsUpdate = true; hull.computeBoundingSphere(); hull.castShadow = true; hull.receiveShadow = true; grp.add(hull); }
    // the curtain, and what is left of it once it is torn away
    { const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }), base = gyL(0, Ln / 2 + 0.3) - lo - 0.25;
      const shut = new THREE.Mesh(rootGeo(false, W / 4 + 0.45, mouthTop - base + 0.3), mat); shut.position.set(0, base, Ln / 2 + 0.3); grp.add(shut); this._curtain = shut;
      const torn = new THREE.Mesh(rootGeo(true, W / 4 + 0.45, mouthTop - base + 0.3), mat); torn.position.set(0, base, Ln / 2 + 0.3); grp.add(torn); this._torn = torn; }
    // inside: crystal high in the rock, a chest, a disc, and light enough to see by
    { const cm = hl._crystalMat || new THREE.MeshStandardMaterial({ color: 0x9a52f4, emissive: 0x6a1fd0, emissiveIntensity: 1.25, roughness: 0.22, flatShading: true }), geo = crystalGeo();
      for (const [lx, ly, lz, s, rz] of [[-W / 2 + 0.3, 2.3, -1.0, 0.75, -1.2], [W / 2 - 0.3, 2.6, 0.6, 0.65, 1.2], [0.6, H - 0.35, -Ln / 2 + 1.2, 0.8, Math.PI], [-1.2, 2.2, -Ln / 2 + 0.3, 0.6, -0.5]]) { const m = new THREE.Mesh(geo, cm); m.position.set(lx, ly, lz); m.rotation.set(rz === Math.PI ? Math.PI : 0, lx * 2, rz === Math.PI ? 0 : rz); m.scale.setScalar(s); grp.add(m); }
      const l = new THREE.PointLight(0xc9a8ff, 3.6, 13, 1.3); l.position.set(0, H - 0.8, -0.4); grp.add(l); }
    { const [x, z] = toW(-1.8, -Ln / 2 + 1.1); this._chest(x, z, hl.gy(x, z) + 0.1, C.yaw); }
    { const [x, z] = toW(1.7, -Ln / 2 + 1.3); this._spots.cave = [x, z, hl.gy(x, z) + 0.1]; }
    // solid: the two sides, the back, and the rock left and right of the mouth
    const rect = (a0, a1, b0, b1) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [a, b] of [[a0, b0], [a1, b0], [a0, b1], [a1, b1]]) { const [x, z] = toW(a, b); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } w.addBox(x0, x1, lo - 2, lo + 8, z0, z1); };
    if (Math.abs(Math.sin(C.yaw * 2)) < 0.01) { rect(-W / 2 - 3.4, -W / 2 + 0.25, -Ln / 2 - 3.4, Ln / 2 + 1.0); rect(W / 2 - 0.25, W / 2 + 3.4, -Ln / 2 - 3.4, Ln / 2 + 1.0); rect(-W / 2, W / 2, -Ln / 2 - 3.4, -Ln / 2 + 0.25); rect(-W / 2, -W / 4 - 0.15, Ln / 2 - 0.25, Ln / 2 + 1.0); rect(W / 4 + 0.15, W / 2, Ln / 2 - 0.25, Ln / 2 + 1.0); }
    else this._caveWalls = true;   /* a cave that stands askew to the map's axes: its walls are held by collide() below, not by boxes */
  }
  _applyCave() { if (this._curtain) this._curtain.visible = !this.caveOpen; if (this._torn) this._torn.visible = !!this.caveOpen; }
  _caveL(x, z) { const cv = this._cave, dx = x - cv.x, dz = z - cv.z; return [dx * cv.cy - dz * cv.sy, dx * cv.sy + dz * cv.cy]; }

  // ---- the discs: what happened here, in five voices
  buildDiscs() {
    const hl = this._hl, w = this.w, sp = this._spots;
    { const L = hl._ledge; if (L) { let x = L.x + 2.3, z = L.z - 1.7; for (const c of HL().chests || []) if (Math.hypot(c.x - x, c.z - z) < 1.6) { x = L.x - 2.3; z = L.z + 1.7; } sp.ledge = [x, z, hl.gy(x, z)]; } }
    { const N = hl._mineNote, F = hl._mineF; if (N && F) { const dx = F.x - N.x, dz = F.z - N.z, l = Math.hypot(dx, dz) || 1, x = N.x + dx / l * 1.7, z = N.z + dz / l * 1.7; sp.mine = [x, z, hl.gy(x, z)]; } }
    const stone = new THREE.MeshStandardMaterial({ color: 0x8c8e8a, roughness: 1, flatShading: true }), sg = rockGeo(11);
    const metal = new THREE.MeshStandardMaterial({ color: 0xd6dde8, metalness: 0.85, roughness: 0.22, emissive: 0x3a78b8, emissiveIntensity: 0.55 }), dg = new THREE.CylinderGeometry(0.115, 0.115, 0.014, 22).rotateZ(Math.PI / 2);
    for (const id of DISC_IDS) { const s = sp[id]; if (!s) continue; const [x, z, y] = s;
      const base = new THREE.Mesh(sg, stone); base.position.set(x, y + 0.1, z); base.scale.set(0.62, 0.42, 0.52); base.rotation.y = x * 0.37; this.scene.add(base);
      const disc = new THREE.Mesh(dg, metal); disc.position.set(x, y + 0.42, z); this.scene.add(disc);
      w.addTree(x, z, 0.3, "disc", y - 1, y + 1.2);
      this._discs.push({ id, x, z, y: y + 0.4, mesh: disc }); }
  }
  addPlaces() {
    const C = LF().camp2, isl = this._isl, cv = this._cave;
    for (const L of [{ id: "sanne_camp2", x: C.x + 3.2, z: C.z + 3.6, r: 13 }, { id: "lake_island", x: isl.x, z: isl.z, r: isl.r, yMin: isl.y - 1 }, { id: "hidden_cave", x: cv.x, z: cv.z, r: 2.8 }])
      if (!CFG.locations.some((l) => l.id === L.id)) CFG.locations.push(L);
  }

  // ---------------------------------------------------------------- the world asks
  // a place to stand: the island's top, the bridge's deck, the cave's floor (null: nothing of ours here)
  _deckAt(x, z) {
    const K = HL().lake;
    if (Math.abs(x - K.x) < 62 && Math.abs(z - K.z) < 62) {
      const isl = this._isl, br = this._br, dx = x - isl.x, dz = z - isl.z; if (dx * dx + dz * dz < isl.r * isl.r) return isl.y;
      const a = (x - br.x0) * br.ux + (z - br.z0) * br.uz; if (a > -0.4 && a < br.L + 0.4 && (this.bridgeFixed || a < br.stub)) { const b = -(x - br.x0) * br.uz + (z - br.z0) * br.ux; if (Math.abs(b) < br.w / 2 + 0.2) return br.yAt(a); }
      return null;
    }
    return null;
  }
  deck(x, z, y) { if (!this._ok) return null; const d = this._deckAt(x, z); return d === null || y < d - 0.75 ? null : d; }
  isSafe(x, z, y) {
    if (!this._ok) return false;
    const c = this._camp2; if (Math.abs(x - c.x) < c.r && Math.abs(y - c.y) < 4 && Math.hypot(x - c.x, z - c.z) < c.r) return true;
    const isl = this._isl; if (Math.abs(x - isl.x) < isl.r && y > isl.y - 1 && Math.hypot(x - isl.x, z - isl.z) < isl.r) return true;
    const cv = this._cave; if (this.caveOpen && Math.abs(x - cv.x) < 6 && Math.abs(z - cv.z) < 6 && Math.abs(y - cv.y) < 4) { const [lx, lz] = this._caveL(x, z); if (Math.abs(lx) < cv.w / 2 && Math.abs(lz) < cv.len / 2) return true; }
    return false;
  }
  // on the bridge and the island the deep water below does not turn you back; the ropes and the island's rim hold you on them; and
  // the root curtain is a wall until it is torn away
  collide(base, x, z, r, y) {
    if (!this._ok) return base(x, z, r, y);
    const K = HL().lake;
    if (Math.abs(x - K.x) < 62 && Math.abs(z - K.z) < 62) {
      const d = this._deckAt(x, z);
      if (d !== null && y > d - 0.9 && y < d + 3) {
        const o = this._c, isl = this._isl, br = this._br; o.x = x; o.z = z;
        const a = (x - br.x0) * br.ux + (z - br.z0) * br.uz, b = -(x - br.x0) * br.uz + (z - br.z0) * br.ux, onBr = a > -0.4 && a < br.L + 0.2 && Math.abs(b) < br.w / 2 + 0.2, di = Math.hypot(x - isl.x, z - isl.z);
        if (onBr) { let a2 = a, b2 = b; const lim = br.w / 2 - 0.3; if (a > 2.2) b2 = clamp(b, -lim, lim); if (!this.bridgeFixed) a2 = Math.min(a2, br.stub - 0.4); o.x = br.x0 + br.ux * a2 - br.uz * b2; o.z = br.z0 + br.uz * a2 + br.ux * b2; }
        else if (di > isl.r - 0.55) { const k = (isl.r - 0.55) / di; o.x = isl.x + (x - isl.x) * k; o.z = isl.z + (z - isl.z) * k; }
        return o;
      }
      return base(x, z, r, y);
    }
    const o = base(x, z, r, y), cv = this._cave;
    if (Math.abs(o.x - cv.x) < 12 && Math.abs(o.z - cv.z) < 12 && Math.abs(y - cv.y) < 6) {
      let [lx, lz] = this._caveL(o.x, o.z); const e = cv.len / 2, hw = cv.w / 2, lx0 = lx, lz0 = lz, door = cv.w / 4 - 0.25, pad = 0.3;
      if (!this.caveOpen && Math.abs(lx) < door + 0.5 && lz > e - 0.9 && lz < e + 1.15) lz = e + 1.15;
      if (this._caveWalls) {
        if (Math.abs(lx) < hw - 0.25 && lz > -e + 0.25 && lz < e - 0.25) { lx = clamp(lx, -hw + 0.25 + pad, hw - 0.25 - pad); lz = Math.max(lz, -e + 0.25 + pad); if (Math.abs(lx) > door) lz = Math.min(lz, e - 0.25 - pad); }   /* in the room: held by its walls */
        else if (Math.abs(lx) < door + 0.01 && lz >= e - 0.25 && lz < e + 1.0) lx = clamp(lx, -door + pad * 0.5, door - pad * 0.5);   /* in the doorway: between its jambs */
        else if (Math.abs(lx) < hw + 3.4 && lz > -e - 3.4 && lz < e + 1.0) {   /* in the rock: out by the nearest face */
          const dl = lx + hw + 3.4, dr = hw + 3.4 - lx, db = lz + e + 3.4, df = e + 1.0 - lz, m = Math.min(dl, dr, db, df);
          if (m === df) lz = e + 1.0 + pad; else if (m === dl) lx = -hw - 3.4 - pad; else if (m === dr) lx = hw + 3.4 + pad; else lz = -e - 3.4 - pad; }
      }
      if (lx !== lx0 || lz !== lz0) { o.x = cv.x + lx * cv.cy + lz * cv.sy; o.z = cv.z - lx * cv.sy + lz * cv.cy; }
    }
    return o;
  }

  afterLoad() {
    if (!this._ok) return;
    if (!this.discs || typeof this.discs !== "object") this.discs = {};
    this._applyBridge(); this._applyCave(); this._lead = null;
    const P = this._pack; P.st = this.g.isNight ? "roam" : "sleep"; P.dart = null; P.lost = 0; P.calm = 0; P.t = 0;
    for (const c of this._deinos) { c._parked = false; c._lie = P.st === "sleep" ? 1 : 0; }
  }

  // ---------------------------------------------------------------- the animals
  spawn(ctx) {
    if (!this._ok) return;
    const A = this.assets.glb, D = CFG.deino, Lc = CFG.leaelly, den = LF().den, home = LF().leaHome;
    for (let i = 0; i < D.count; i++) { const a = i / D.count * TAU + 0.5, r = i === 0 ? 0.5 : 2.1, x = den.x + Math.cos(a) * r, z = den.z + Math.sin(a) * r; this._deinos.push(this._make("deino", A.deino, x, z, ctx, i, a + 2.2)); }
    for (let i = 0; i < Lc.count; i++) { const a = i / Lc.count * TAU + 1.1, x = home.x + Math.cos(a) * 5, z = home.z + Math.sin(a) * 5; this._leas.push(this._make("leaelly", A.leaelly, x, z, ctx, i, a)); }
    this._field = this._pathField();
  }
  _make(type, asset, x, z, ctx, k, yaw) {
    const cfg = CFG[type], c = new Creature(type, asset || null, x, z, ctx, {});
    c.cfg = cfg; c.hp = cfg.hp || Infinity; c.maxHp = c.hp; c.highBeast = true; c.group.rotation.order = "YXZ";
    c._k = k; c._home = { x, z, yaw }; c.yaw = yaw; c._lie = type === "deino" ? 1 : 0; c._t = k * 1.7; c._stuckT = 0; c._sx = x; c._sz = z; c._side = 0; c._sideT = 0; c._feathers = cfg.feathers || 0; c._cool = 0; c._backT = 0; c._slotA = k * TAU / 4;
    c._drop = cfg.height * (type === "deino" ? 0.2 : 0.17); c._wx = x; c._wz = z; c._waitT = k * 2; c._fleeT = 0; c._was = false; c._parked = false;
    c._ai = (dt) => (type === "deino" ? this._deinoAi(c, dt) : this._leaAi(c, dt));
    c._onHit = (dmg, game, weapon) => this._hit(c, dmg, weapon);
    c._onSpear = () => this._hit(c, 45, "spear");
    c.group.position.set(x, this._hl.gy(x, z), z); c.group.rotation.y = yaw;
    this.g.creatures.push(c);
    return c;
  }
  // may it stand there? never outside the mountains, never inside the cave's rock; a hunter never in a safe place
  _barred(x, z, hostile) {
    const S = this._S; if (!S.inside(x, z) || S.lineDist(x, z) < 6) return true;
    const cv = this._cave; if (Math.abs(x - cv.x) < 10 && Math.abs(z - cv.z) < 10) { const [lx, lz] = this._caveL(x, z); if (Math.abs(lx) < cv.w / 2 + 3.6 && lz > -cv.len / 2 - 3.6 && lz < cv.len / 2 + 1.2) return true; }
    return hostile && this.w.isSafe(x, z, this._hl.gy(x, z));
  }
  // one step toward a spot (or a turn on the spot), then the body: on the ground, walking, breathing, lying
  _go(c, tx, tz, spd, dt, face, lie, pitch, hostile) {
    const ox = c.pos.x, oz = c.pos.z;
    if (spd > 0) {
      if (c._sideT > 0) { c._sideT -= dt; const a = Math.atan2(tx - ox, tz - oz) + c._side; tx = ox + Math.sin(a) * 4; tz = oz + Math.cos(a) * 4; }
      c.moveToward(tx, tz, spd, dt, c.type === "deino" ? 5.5 : 4.5);
      if (this._barred(c.pos.x, c.pos.z, hostile) && !this._barred(ox, oz, hostile)) { c.pos.x = ox; c.pos.z = oz; c.speed = 0; }
      c._stuckT += dt;
      if (c._stuckT > 0.7) { const mv = Math.hypot(c.pos.x - c._sx, c.pos.z - c._sz); if (mv < spd * 0.7 * 0.3 && c._sideT <= 0) { c._side = (Math.random() < 0.5 ? 1 : -1) * 1.25; c._sideT = 1.0; } c._stuckT = 0; c._sx = c.pos.x; c._sz = c.pos.z; }
    } else { c.speed = 0; c._stuckT = 0; c._sx = ox; c._sz = oz; if (face !== null && face !== undefined) c.yaw += clamp(normYaw(face - c.yaw), -3.2 * dt, 3.2 * dt); }
    this._put(c, dt, c.speed, lie, pitch);
  }
  _put(c, dt, speed, lie, pitch) {
    const y = this._hl.gy(c.pos.x, c.pos.z);
    c._lie += ((lie || 0) - c._lie) * Math.min(1, dt * 2.2);
    let lunge = 0; if (c.lungeT > 0) { c.lungeT -= dt; lunge = Math.sin(clamp(c.lungeT / 0.35, 0, 1) * Math.PI) * 0.32; }
    c.group.position.set(c.pos.x, y, c.pos.z); c.group.rotation.set(lunge, c.yaw, 0);
    const L = c._lie;
    if (c.rigged) {
      driveCreature(c.rigged, speed, dt, (pitch || 0) * (1 - L), 0);
      const rig = c.rigged.userData.rig;
      if (L > 0.002 && rig) {   /* asleep: both legs folded under, the body down on the ground, the head low and turned aside, the tail curled round */
        const Z = c.cfg.sleep;
        for (let i = 0; i < rig.legs.length; i++) { rig.legs[i].rotation.x = rig.legs[i].rotation.x * (1 - L) + Z.thigh * L; if (rig.knees) { rig.knees[i].rotation.x = rig.knees[i].rotation.x * (1 - L) + Z.knee * L; rig.knees[i].position.y = rig.kneeRestY[i]; } if (rig.ankles) rig.ankles[i].rotation.x = rig.ankles[i].rotation.x * (1 - L) + Z.ankle * L; }
        const body = c.rigged.children[0]; body.position.y = body.position.y * (1 - L) - Z.drop * c.cfg.height * L; body.rotation.x = Z.pitch * L;
        rig.head.rotation.x = rig.head.rotation.x * (1 - L) + Z.head * L; rig.head.rotation.y = rig.head.rotation.y * (1 - L) + Z.headYaw * L;
        if (rig.tail) rig.tail.rotation.y = rig.tail.rotation.y * (1 - L) + Z.tail * L; if (rig.tail2) rig.tail2.rotation.y = rig.tail2.rotation.y * (1 - L) + Z.tail * 1.3 * L;
      } else if (rig && c.rigged.children[0].rotation.x) c.rigged.children[0].rotation.x = 0;
    }
    const br = speed > 0.15 ? 0 : Math.sin(c._t * (L > 0.5 ? 1.3 : 2.3)) * (L > 0.5 ? 0.02 : 0.012);   /* the chest rises and falls: slow and deep asleep */
    c.group.scale.set(1 + br * 0.4, 1 + br, 1 + br * 0.4);
  }

  // ---- the Deinonychus pack
  _wake(msg) {
    const P = this._pack, D = CFG.deino, g = this.g; if (P.st === "hunt") return;
    P.st = "hunt"; P.t = 0; P.lost = 0; P.dart = null; P.dartT = 1.8; P.fireTold = false; P.ringR = D.circleR + 3; P.calm = 0;
    let n = 0; for (const c of this._deinos) if (!c.dead) n++; let i = 0; for (const c of this._deinos) if (!c.dead) c._slotA = i++ * TAU / Math.max(1, n);
    if (msg) g.ui.toast(msg); if (g.audio.sGrowl) g.audio.sGrowl();
  }
  _newRoam() {
    const P = this._pack, D = CFG.deino, den = LF().den;
    for (let k = 0; k < 14; k++) { const a = Math.random() * TAU, r = 14 + Math.random() * (D.roamR - 14), x = den.x + Math.cos(a) * r, z = den.z + Math.sin(a) * r; if (this._barred(x, z, true) || this._G.steepAt(x, z) || this._hl.kept(x, z, 2)) continue; P.rx = x; P.rz = z; break; }
    P.roamT = rr(16, 30);
  }
  _fire(p) {
    const sel = p.inv.selected(); if (sel && sel.id === "lit_torch") return true;
    for (const f of this.w.extraFires || []) if (f.lit !== false && Math.abs(f.x - p.pos.x) < 7 && Math.abs(f.z - p.pos.z) < 7 && Math.abs(f.y - p.pos.y) < 4 && Math.hypot(f.x - p.pos.x, f.z - p.pos.z) < 7) return true;
    return false;
  }
  _packThink(dt) {
    const g = this.g, p = g.player, P = this._pack, D = CFG.deino, den = LF().den, S = T();
    let n = 0, dmin = 1e9, near = null;
    for (const c of this._deinos) {
      if (c.dead) { c._was = true; if (P.dart === c) P.dart = null; continue; }
      if (c._was) { c._was = false; c._feathers = D.feathers; c._lie = P.st === "sleep" ? 1 : 0; c.pos.x = c._home.x; c.pos.z = c._home.z; c.yaw = c._home.yaw; c._parked = false; }
      n++; const d = Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z); if (d < dmin) { dmin = d; near = c; }
    }
    const pv = Math.hypot(p.pos.x - P.px, p.pos.z - P.pz) / Math.max(dt, 1e-4); P.px = p.pos.x; P.pz = p.pos.z; P.n = n;
    const dDen = Math.hypot(p.pos.x - den.x, p.pos.z - den.z);
    const inM = (this.w.highK || 0) > 0;   /* you are in the mountains (they never leave them) */
    P.idle = n === 0 || (P.st === "hunt" ? false : P.st === "return" ? dmin > 150 : dDen > 240);
    if (P.idle) { if (P.st !== "sleep" && !g.isNight) for (const c of this._deinos) c._feathers = D.feathers; P.st = g.isNight ? "roam" : "sleep"; P.dart = null;
      /* set each at its place here, not in its own turn: a far beast only thinks every other frame and would miss it */
      for (const c of this._deinos) if (!c.dead && !c._parked) { c.pos.x = c._home.x; c.pos.z = c._home.z; c.yaw = c._home.yaw; c._lie = g.isNight ? 0 : 1; c._sideT = 0; this._put(c, dt, 0, c._lie, 0); c._parked = true; }
      return; }
    P.spin += dt * 0.33; if (P.calm > 0) P.calm -= dt;
    const safe = this.w.isSafe(p.pos.x, p.pos.z, p.pos.y); this._pSafe = safe;
    if (P.st === "sleep") {
      if (g.isNight) { P.st = "roam"; this._newRoam(); }
      else if (!p.dead && near && near._lie > 0.6 && (dmin < D.wakeTouch || (!p.sneak && pv > 0.5 && dmin < (p.sprinting ? D.wakeRun : D.wakeWalk)))) this._wake(S.deinoWake);
    } else if (P.st === "roam") {
      if (!g.isNight) { P.st = "return"; P.t = 0; for (const c of this._deinos) c._feathers = D.feathers; }
      else { if ((P.roamT -= dt) <= 0) this._newRoam(); if (!p.dead && !safe && inM && P.calm <= 0 && dmin < (p.sneak ? D.sightSneak : D.sightR)) this._wake(S.deinoCircle); }
    } else if (P.st === "hunt") {
      P.t += dt; const fire = this._fire(p);
      P.ringR += ((fire || safe ? D.fireR : D.circleR) - P.ringR) * Math.min(1, dt * 2);
      if (fire && !P.fireTold) { g.ui.toast(S.deinoFire); P.fireTold = true; }
      if (fire || safe || !inM) P.dart = null;
      else if (P.dart) { if ((P.dartFor += dt) > 4.5) { P.dart._backT = 1; P.dart = null; P.dartT = 1; } }
      else if ((P.dartT -= dt) <= 0) { let best = null, bd = 16; for (const c of this._deinos) { if (c.dead || c._backT > 0) continue; const d = Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z); if (d < bd) { bd = d; best = c; } } if (best) { P.dart = best; P.dartFor = 0; } else P.dartT = 0.6; }
      if (safe || !inM || dmin > 11) P.lost += dt; else P.lost = Math.max(0, P.lost - dt * 2);
      const out = near && Math.hypot(near.pos.x - den.x, near.pos.z - den.z) > D.leash;
      if (p.dead || P.lost > D.giveUp || out || (!g.isNight && P.t > D.dayHunt)) { P.st = "return"; P.t = 0; P.dart = null; P.calm = 45; if (!p.dead) g.ui.toast(S.deinoLeave); }
    } else {   /* return */
      P.t += dt; let home = true; for (const c of this._deinos) if (!c.dead && Math.hypot(c.pos.x - c._home.x, c.pos.z - c._home.z) > 1.3) home = false;
      if (!home && P.t > 80 && dmin > 45) { for (const c of this._deinos) if (!c.dead) { c.pos.x = c._home.x; c.pos.z = c._home.z; } home = true; }
      if (home) { P.st = g.isNight ? "roam" : "sleep"; if (g.isNight) this._newRoam(); }
      else if (!p.dead && !safe && inM && P.calm <= 0 && !p.sneak && dmin < 5) this._wake(S.deinoCircle);
    }
  }
  _deinoAi(c, dt) {
    const g = this.g, p = g.player, P = this._pack, D = CFG.deino;
    c._t += dt; if (c._cool > 0) c._cool -= dt; if (c._backT > 0) c._backT -= dt;
    if (P.idle) return;   /* you are far away: it is at its place (set there by the pack), asleep by day, and costs nothing */
    c._parked = false;
    let tx = c._home.x, tz = c._home.z, spd = 0, lie = 0, pitch = 0, face = null;
    const dh = Math.hypot(tx - c.pos.x, tz - c.pos.z), dp = Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z), toP = Math.atan2(p.pos.x - c.pos.x, p.pos.z - c.pos.z);
    if (P.st === "sleep") { if (dh > 0.7) spd = D.walk * 1.4; else { lie = 1; face = c._home.yaw; } }
    else if (P.st === "return") { if (dh > 0.7) spd = D.run * 0.62; else face = c._home.yaw; }
    else if (P.st === "roam") { const a = c._k * 2.4 + 0.7; tx = P.rx + Math.cos(a) * 3.4; tz = P.rz + Math.sin(a) * 3.4; const d = Math.hypot(tx - c.pos.x, tz - c.pos.z); if (d > 1.3) spd = D.walk * (d > 14 ? 1.9 : 1); else pitch = 0.25 + Math.sin(c._t * 0.9) * 0.2; }
    else {   /* the hunt: its place on the ring round you, or the dart in */
      if (P.dart === c) { tx = p.pos.x; tz = p.pos.z; spd = D.dart;
        if (dp < D.biteRange) { if (c._cool <= 0 && c.canStrike(p) && !this._pSafe) { p.damage(D.biteDmg, "deino", c.pos); c.lungeT = 0.35; c._cool = D.biteCd; } P.dart = null; P.dartT = rr(D.dartEvery[0], D.dartEvery[1]); c._backT = 1.3; spd = 0; face = toP; } }
      else { const a = P.spin + c._slotA; tx = p.pos.x + Math.cos(a) * P.ringR; tz = p.pos.z + Math.sin(a) * P.ringR; const d = Math.hypot(tx - c.pos.x, tz - c.pos.z); if (d > 0.9) spd = d > 4.5 ? D.run : D.run * 0.5; else face = toP; pitch = -0.1; }
    }
    this._go(c, tx, tz, spd, dt, face, lie, pitch, true);
  }
  pluck(c) {
    const g = this.g, p = g.player, S = T(), D = CFG.deino;
    if (this._pack.st !== "sleep" || c.dead) return;
    if (c._feathers <= 0) { g.ui.toast(S.pluckNone); return; }
    if (!p.sneak) { this._wake(S.deinoWake); return; }
    c._feathers--; if (!p.inv.add("deino_feather", 1)) g.spawnDrop("deino_feather", 1, p.pos.x, p.pos.z, p.pos.y);
    g.ui.renderHotbar(p.inv); g.audio.sPickup(); g.ui.toast(S.plucked);
    if (Math.random() < D.pluckWake) this._wake(S.deinoWake);
  }
  _hit(c, dmg, weapon) {
    const g = this.g; if (c.dead) return; g.audio.sHit();
    if (c.type === "leaelly") { c._fleeT = 3.5; return; }
    c.hp -= dmg || 10; this._pack.calm = 0; if (this._pack.st !== "hunt") this._wake(T().deinoWake);
    if (c.hp <= 0) { c.group.scale.set(1, 1, 1); c.group.rotation.x = 0; c.die(g); c.respawnT = c.cfg.respawn || 600; g.ui.toast(T().deinoSlain); }
  }

  // ---- the Leaellynasaura
  // every 5 m square it can walk from, and the next square on the way to the cave's mouth (the rock is solid for it as for you)
  _pathField() {
    const G = this._G, S = this._S, cv = this._cave, K = HL().lake, s = 5, cell = (v) => Math.floor(v / s) * s + s / 2, key = (x, z) => x * 8192 + z;
    const sx = cell(cv.mx), sz = cell(cv.mz), next = new Map([[key(sx, sz), null]]), q = [[sx, sz]]; let head = 0;
    while (head < q.length) { const [x, z] = q[head++];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const nx = x + a * s, nz = z + b * s, k = key(nx, nz); if (next.has(k)) continue;
        if (Math.abs(nx - cv.x) > 430 || Math.abs(nz - cv.z) > 430 || !S.inside(nx, nz) || S.lineDist(nx, nz) < 6) continue;
        if (G.wall(x, z, nx, nz) || G.steepAt(nx, nz)) continue;
        if (Math.abs(nx - K.x) < 70 && Math.abs(nz - K.z) < 70 && S.lakeD(nx, nz) < K.r + 3) continue;
        if (this._barred(nx, nz, false)) continue;
        next.set(k, [x, z]); q.push([nx, nz]); } }
    return { next, cell, key };
  }
  _next(x, z) {
    const F = this._field, cv = this._cave; if (!F) return [cv.mx, cv.mz];
    let n = F.next.get(F.key(F.cell(x), F.cell(z))); if (!n) return [cv.mx, cv.mz];
    const n2 = F.next.get(F.key(n[0], n[1])); return n2 || n;
  }
  feed(c, food) {
    const g = this.g, p = g.player, S = T(), Lc = CFG.leaelly;
    if (!food) { g.ui.toast(S.leaWants); return; }
    p.inv.consumeSelected(); g.ui.renderHotbar(p.inv); this.leaFed++; if (g.audio.blip) g.audio.blip(1500, 0.09, "sine", 0.2, 600);
    if (this.caveOpen) { this._lead = { c, mode: "follow", t: 45, away: 0, told: false }; g.ui.toast(S.leaFed); }
    else { this._lead = { c, mode: "lead", t: 0, away: 0, told: false }; g.ui.toast(S.leaLead); }
    c._fleeT = 0;
  }
  _leaAi(c, dt) {
    const g = this.g, p = g.player, Lc = CFG.leaelly, S = T(), lead = this._lead && this._lead.c === c ? this._lead : null, cv = this._cave;
    c._t += dt;
    if (this._leaIdle && !lead) { if (!c._parked) { c.pos.x = c._home.x; c.pos.z = c._home.z; c._wx = c.pos.x; c._wz = c.pos.z; this._put(c, dt, 0, 0, 0); c._parked = true; } return; }
    c._parked = false;
    const dp = Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z), toP = Math.atan2(p.pos.x - c.pos.x, p.pos.z - c.pos.z);
    let tx = c.pos.x, tz = c.pos.z, spd = 0, face = null, pitch = 0;
    if (lead && lead.mode === "lead") {
      const dc = Math.hypot(cv.mx - c.pos.x, cv.mz - c.pos.z);
      if (dc < 2.4) { lead.mode = "show"; lead.t = 5; if (!this.caveOpen) { this.caveOpen = true; this._applyCave(); g.ui.toast(S.leaCave); if (g.audio.sPickup) g.audio.sPickup(); } }
      else if (dp > Lc.waitR) { face = toP; lead.away += dt; if (!lead.told) { g.ui.toast(S.leaWait); lead.told = true; } if (lead.away > 50 || dp > 95) { this._lead = null; c._home2 = null; } }
      else { lead.away = 0; if (dp < Lc.goR) lead.told = false; const n = this._next(c.pos.x, c.pos.z); tx = n[0]; tz = n[1]; if (dc < 9) { tx = cv.mx; tz = cv.mz; } spd = dp < 4.5 ? Lc.flee : dp < Lc.goR ? Lc.trot : Lc.trot * 0.6; }
    } else if (lead && lead.mode === "show") {   /* at the curtain: it scratches, its head going up and down */
      lead.t -= dt; face = Math.atan2(cv.x - c.pos.x, cv.z - c.pos.z); pitch = 0.45 + Math.sin(c._t * 9) * 0.3;
      if (lead.t <= 0) { lead.mode = "stay"; c._wx = c.pos.x; c._wz = c.pos.z; c._waitT = 2; }
    } else if (lead && lead.mode === "follow") {
      lead.t -= dt; if (lead.t <= 0 || dp > 60) this._lead = null; else if (dp > 3.2) { tx = p.pos.x; tz = p.pos.z; spd = dp > 9 ? Lc.flee : Lc.trot; } else face = toP;
    } else {
      // at ease: it grazes round its place (round the cave's mouth after it led you there, until you have gone)
      let hx = c._home.x, hz = c._home.z;
      if (lead) { hx = cv.mx; hz = cv.mz; if (dp > 75) { this._lead = null; c.pos.x = c._home.x; c.pos.z = c._home.z; c._wx = c.pos.x; c._wz = c.pos.z; } }
      if (c._fleeT > 0) { c._fleeT -= dt; tx = c.pos.x - Math.sin(toP) * 5; tz = c.pos.z - Math.cos(toP) * 5; spd = Lc.flee; c._wx = c.pos.x; c._wz = c.pos.z; }
      else { if (p.sprinting && dp < Lc.shyR * 1.6) c._fleeT = 1.4;
        const d = Math.hypot(c._wx - c.pos.x, c._wz - c.pos.z), sel = p.inv.selected(), treat = !!sel && Lc.eats.includes(sel.id);
        if (treat && dp < 9 && !p.sprinting) { if (dp > 1.7) { tx = p.pos.x; tz = p.pos.z; spd = Lc.trot * 0.7; } else { face = toP; pitch = -0.15; } c._wx = c.pos.x; c._wz = c.pos.z; }   /* you hold something it eats: it comes to you */
        else if (dp < 4.5 && !p.sprinting) { face = toP; pitch = 0.05; }   /* you are close and calm: it stops and looks at you */
        else if (d > 0.8) { tx = c._wx; tz = c._wz; spd = Lc.walk; }
        else { pitch = 0.5 + Math.sin(c._t * 3.1) * 0.12;   /* head down, nibbling */
          if (dp < 5) { face = toP; pitch = 0.05; }
          if ((c._waitT -= dt) <= 0) { c._waitT = rr(3, 8); for (let k = 0; k < 8; k++) { const a = Math.random() * TAU, r = 2 + Math.random() * (lead ? 7 : Lc.homeR * 0.6), x = hx + Math.cos(a) * r, z = hz + Math.sin(a) * r; if (this._barred(x, z, false) || this._G.steepAt(x, z) || this._hl.kept(x, z, 1)) continue; c._wx = x; c._wz = z; break; } } }
      }
    }
    this._go(c, tx, tz, spd, dt, face, 0, pitch, false);
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    if (!this._ok) return; this._t += dt;
    const p = this.g.player;
    this._packThink(dt);
    if ((this.w.highK || 0) <= 0) { this._leaIdle = true; return; }
    const h = LF().leaHome; this._leaIdle = Math.abs(p.pos.x - h.x) > 230 || Math.abs(p.pos.z - h.z) > 230;
    for (const d of this._discs) if (Math.abs(p.pos.x - d.x) < 45 && Math.abs(p.pos.z - d.z) < 45) d.mesh.rotation.y += dt * 1.1;
  }

  // ---------------------------------------------------------------- what F does
  interact(consider, p) {
    if (!this._ok || (this.w.highK || 0) <= 0) return;
    const g = this.g, S = T(), F = STR.interact, inv = p.inv, sel = inv.selected();
    const near = (o, r) => Math.abs(p.pos.y - o.y) < 3 && Math.hypot(p.pos.x - o.x, p.pos.z - o.z) < r;
    if (this._note2 && near(this._note2, 4)) consider(this._note2.x, this._note2.z, this._note2.y, `${S.notes2Prompt} [${F}]`, () => { this.notes2Read = true; this._hl.read(S.notes2Title, S.notes2); });
    for (const d of this._discs) if (near(d, 2.6)) consider(d.x, d.z, d.y, `${S.discPrompt} [${F}]`, () => this.playDisc(d));
    const br = this._br;
    if (br && !this.bridgeFixed) { const o = { x: br.x0 + br.ux * (br.stub - 0.8), z: br.z0 + br.uz * (br.stub - 0.8), y: br.yAt(br.stub - 0.8) };
      if (near(o, 4.2)) { const B = LF().bridge, ok = inv.count("rope") >= B.rope && inv.count("branch") >= B.branch, f = (s) => s.replace("%r", B.rope).replace("%b", B.branch);
        consider(o.x, o.z, o.y + 0.6, ok ? `${f(S.bridgeRepair)} [${F}]` : f(S.bridgeBroken), () => { if (!ok) { g.ui.toast(f(S.bridgeNeed)); g.audio.sDeny(); return; }
          inv.remove("rope", B.rope); inv.remove("branch", B.branch); g.ui.renderHotbar(inv); this.bridgeFixed = true; this._applyBridge(); g.ui.toast(S.bridgeDone); g.audio.sPickup(); }); } }
    const cv = this._cave;
    if (cv && !this.caveOpen) { const o = { x: cv.mx, z: cv.mz, y: cv.y }; if (near(o, 3.4)) consider(o.x, o.z, o.y + 1.2, S.caveShut, () => { g.ui.toast(S.caveShut); g.audio.sDeny(); }); }
    if (this._pack.st === "sleep" && !this._pack.idle) for (const c of this._deinos) { if (c.dead || c._lie < 0.8) continue; const o = { x: c.pos.x, z: c.pos.z, y: c.group.position.y }; if (!near(o, 2.8)) continue;
      consider(o.x, o.z, o.y + 0.4, c._feathers > 0 ? `${S.pluck} [${F}]` : S.pluckNone, () => this.pluck(c)); }
    for (const c of this._leas) { const o = { x: c.pos.x, z: c.pos.z, y: c.group.position.y }; if (!near(o, CFG.leaelly.feedR)) continue; const food = !!sel && CFG.leaelly.eats.includes(sel.id);
      consider(o.x, o.z, o.y + 0.5, food ? `${S.leaFeed} [${F}]` : S.leaWants, () => this.feed(c, food)); }
  }
  playDisc(d) {
    const g = this.g, S = T(), first = !this.discs[d.id]; this.discs[d.id] = true;
    let n = 0; for (const id of DISC_IDS) if (this.discs[id]) n++;
    if (first) g.ui.toast(S.discGot.replace("%n", n).replace("%m", this._discs.length));
    const t = S.discs[d.id]; if (t) this._hl.read(t.title, t.lines);
  }
  // the sleeping bag: any safe place, at night
  useBag() {
    const g = this.g, p = g.player;
    if (!this.w.isSafe(p.pos.x, p.pos.z, p.pos.y)) { g.ui.toast(T().bagNoSafe); g.audio.sDeny(); return; }
    if (!g.isNight) { g.ui.toast(STR.sleepNotNight); g.audio.sDeny(); return; }
    g.sleep();
  }
}
