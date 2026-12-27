// update 107 (prompt 42, part 4a): THE ICE SHELF - the white valley in the saddle west of the second camp. Sanne's third camp at its
// mouth; the cold (you need warmth: a fire, a torch, or the ember flask); a frozen lake whose middle is thin (sneak, or you go through);
// snowstorms (you can hardly see, and the cold doubles: find shelter); avalanches under the steep white walls (do not run there); the
// Yutyrannus, which follows your tracks through the snow; and the Cryolophosaurus at the far end, which sees far and hears badly
// (sneaking is not enough: break its line of sight behind a boulder).
// RULES: nothing that stood before moves (the three level places are cut into the BAKED ground on spots where nothing stood,
// mountain_shape.js flats106; the snow is only a look: iceK / snowLook); the two animals are placed with dice of their own (main.js);
// machinery fields start with "_" (the save skips them); what a save holds is the three plain fields in the constructor.
import * as THREE from "three";
import { CFG } from "./config.js?v=110";
import { STR } from "../strings.js?v=110";
import { Creature } from "./entities.js?v=110";
import { driveCreature } from "./skeletal.js?v=110";
import { rockGeo } from "./highlands.js?v=110";

const SN = () => CFG.highlands.snow;
const T = () => STR.high.ice;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const normYaw = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const rr = (a, b) => a + Math.random() * (b - a);   // a choice made while playing (never a placement)
const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const WHITE = new THREE.Color();

export class HighSnow {
  constructor(game) {
    this.g = game; this.w = game.world; this.scene = game.scene; this.assets = game.assets;
    // ---- progress (saved) ----
    this.warmth = 100;             // 100 warm ... 0 freezing
    this.flaskHeat = 300;          // seconds of heat left in the ember flask
    this.notes3Read = false;
    // ---- machinery ----
    this._ok = false; this._t = 0; this._k = 0; this._in = false; this._near = false; this._pSafe = false; this._onIce = false;
    this._soak = 0; this._coldTick = 0; this._told = { storm: false }; this._wasNight = false;
    this._crack = 0; this._creakT = 0; this._plungeCd = 0; this._holes = []; this._holeK = 0;
    this._storm = { on: false, t: 70, k: 0, gust: 0 }; this._fogK = 0; this._avFog = 0;
    this._avT = 0; this._avS = 0; this._avCool = 0; this._av = null;
    this._yu = { st: "rest", t: 4, look: 0, rx: 0, rz: 0, lost: 0, wait: 0, out: 0, calm: 0, bury: 0, lx: 0, lz: 0, trail: [], fireTold: false };
    this._cr = { st: "patrol", t: 0, a: 0, pause: 0, look: 0, lost: 0, lx: 0, lz: 0, tired: 0 };
    this._beasts = []; this._boulders = []; this._roam = []; this._lakes = []; this._camps = []; this._off = new THREE.Vector3();
  }

  // ---------------------------------------------------------------- the build (before the renderer compiles)
  build() {
    const hl = this.g.highlands, C = SN(); if (!hl || !hl._G || !C || !hl._S.iceK) return;
    this._hl = hl; this._S = hl._S; this._G = hl._G; this.flaskHeat = C.flask.time; this._storm.t = C.storm.first;
    this._wood = this.w.mat("t_darkwood", 1, 3, 0x4a3320);
    this.buildCamp3(); this.buildLake(); this.buildBoulders(); this.buildFx(); this.build110(); this.addPlaces();
    const safe0 = hl.isSafe.bind(hl);
    hl.isSafe = (x, z, y) => safe0(x, z, y) || this.isSafe(x, z, y);
    this._ok = true;
  }

  _chest(x, z, y, yaw) {
    const w = this.w, A = this.assets.glb.chest; let mesh;
    if (A) mesh = A.model.clone(); else { mesh = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 })); body.position.y = 0.25; mesh.add(body); }
    mesh.position.set(x, y, z); mesh.rotation.y = yaw; this.scene.add(mesh);
    w.addBox(x - 0.45, x + 0.45, y, y + 0.6, z - 0.4, z + 0.4);
    w.chests.push({ x, z, y, opened: false, knife: false, mesh, snake: false, treasure: true });
  }

  // ---- Sanne's third camp: at the mouth of the white valley, behind a low wall of snow blocks
  buildCamp3() {
    const hl = this._hl, w = this.w, A = this.assets.glb, C = SN().camp3, yaw = C.yaw, gy = (x, z) => hl.gy(x, z), y = gy(C.x, C.z);
    const rot = (lx, lz) => [C.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), C.z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
    const [tx, tz] = rot(-3.0, -2.0); if (hl.place("tent", tx, tz, yaw + 0.5, 1.25, gy(tx, tz) - 0.03)) w.addTree(tx, tz, 1.5, "camp", y - 1, y + 3);
    const [bx, bz] = rot(1.6, -2.4), by = gy(bx, bz);
    if (A.bedroll) { const m = A.bedroll.model.clone(); m.position.set(bx, by + 0.02, bz); m.rotation.y = yaw + 1.2; m.scale.multiplyScalar(1.15); this.scene.add(m); }
    else { const bag = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 2.0), new THREE.MeshStandardMaterial({ color: 0x8a4a3a, roughness: 1 })); bag.position.set(bx, by + 0.11, bz); bag.rotation.y = yaw + 1.2; this.scene.add(bag); }
    w.beds.push({ x: bx, z: bz, y: by + 0.1, label: "sanne3" });
    this._camp3 = { x: C.x, z: C.z, y, r: C.safeR }; this._camps.push(this._camp3);
    const [fx, fz] = rot(0.4, 1.3); hl.addFire(fx, fz, gy(fx, fz));
    const [nx, nz] = rot(-2.3, 2.6); this._note3 = hl.noteCrate(nx, nz, yaw + 0.3);
    { const [lx, lz] = rot(3.3, 0.4), ly = gy(lx, lz), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6), this._wood); pole.position.set(lx, ly + 1.3, lz); this.scene.add(pole);
      const lan = A.lantern; if (lan) { const m = lan.model.clone(); m.position.set(lx + 0.25, ly + 2.2, lz); m.scale.multiplyScalar(0.8); this.scene.add(m); }
      const l = new THREE.PointLight(0xffc070, 1.8, 14, 1.8); l.position.set(lx + 0.25, ly + 2.1, lz); this.scene.add(l); }
    { const [x, z] = rot(-4.3, 0.7); hl.place("a_crates", x, z, yaw - 0.4, 0.7, gy(x, z)); w.addTree(x, z, 0.6, "camp", y - 1, y + 2); }
    // the wind's side: a low curved wall of cut snow blocks
    { const snow = new THREE.MeshStandardMaterial({ color: 0xe9eef2, roughness: 1, flatShading: true }), geo = new THREE.BoxGeometry(1.05, 0.5, 0.55), n = 9, inst = new THREE.InstancedMesh(geo, snow, n * 2), d = new THREE.Object3D(); let k = 0;
      for (let i = 0; i < n; i++) { const a = yaw + Math.PI * 0.62 + (i - (n - 1) / 2) * 0.19, x = C.x + Math.cos(a) * 6.3, z = C.z + Math.sin(a) * 6.3, y0 = gy(x, z);
        for (let row = 0; row < 2; row++) { if (row && (i === 0 || i === n - 1)) { d.position.set(0, -50, 0); d.scale.setScalar(0.001); d.updateMatrix(); inst.setMatrixAt(k++, d.matrix); continue; }
          d.position.set(x + (hash(i, row) - 0.5) * 0.08, y0 + 0.24 + row * 0.47, z + (hash(i, row + 5) - 0.5) * 0.08); d.rotation.set(0, -a + Math.PI / 2 + (hash(i, row + 9) - 0.5) * 0.12, 0); d.scale.set(1, 1 - row * 0.08, 1); d.updateMatrix(); inst.setMatrixAt(k++, d.matrix); }
        w.addTree(x, z, 0.55, "camp", y0 - 1, y0 + 1.2); }
      inst.instanceMatrix.needsUpdate = true; inst.computeBoundingSphere(); inst.castShadow = true; inst.receiveShadow = true; this.scene.add(inst); }
    // the way on: Sanne's markers - poles with a strip of red cloth, each pointing at the next, up the gully to the lake
    { const MK = SN().markers, L = SN().lake, clothM = new THREE.MeshStandardMaterial({ color: 0xb8302a, roughness: 1, side: THREE.DoubleSide });
      const clothG = new THREE.PlaneGeometry(0.95, 0.3, 4, 1); { const q = clothG.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, Math.sin(q.getX(i) * 5) * 0.06); clothG.computeVertexNormals(); }
      const poleG = new THREE.CylinderGeometry(0.05, 0.07, 3.4, 6);
      MK.forEach(([px, pz], i) => { const nx = i + 1 < MK.length ? MK[i + 1][0] : L.x + 15, nz = i + 1 < MK.length ? MK[i + 1][1] : L.z + 4, a = Math.atan2(nz - pz, nx - px), py = gy(px, pz);
        const pole = new THREE.Mesh(poleG, this._wood); pole.position.set(px, py + 1.7, pz); this.scene.add(pole);
        const cloth = new THREE.Mesh(clothG, clothM); cloth.position.set(px + Math.cos(a) * 0.5, py + 3.1, pz + Math.sin(a) * 0.5); cloth.rotation.y = -a; this.scene.add(cloth);
        this.w.addTree(px, pz, 0.12, "rock", py - 1, py + 3.4); }); }
  }

  // ---- the frozen lake: pale thick ice at the rim, dark thin ice in the middle, a chest frozen in
  _iceR(a, r) { return (r || SN().lake.r) * (0.9 + 0.06 * Math.sin(a * 3 + 1.3) + 0.05 * Math.sin(a * 7 + 0.4)); }
  // the ice's own picture, one per size of lake (update 110: there are four lakes now)
  _iceMat(R) {
    const L = SN().lake, key = Math.round(R * 10); this._iceMats = this._iceMats || {}; if (this._iceMats[key]) return this._iceMats[key];
    const cv = document.createElement("canvas"); cv.width = cv.height = 512; const c = cv.getContext("2d");
    c.fillStyle = "#d6e8f1"; c.fillRect(0, 0, 512, 512);
    { const thin = (R * 0.9 - L.rimW) / (R * 2.1) * 512, gr = c.createRadialGradient(256, 256, thin * 0.2, 256, 256, thin * 1.12); gr.addColorStop(0, "rgba(72,112,138,0.95)"); gr.addColorStop(0.78, "rgba(96,138,162,0.85)"); gr.addColorStop(1, "rgba(150,190,208,0)"); c.fillStyle = gr; c.fillRect(0, 0, 512, 512); }
    c.lineCap = "round";
    for (let i = 0; i < 34; i++) { let x = 256 + (hash(i, 1) - 0.5) * 380, z = 256 + (hash(i, 2) - 0.5) * 380, a = hash(i, 3) * TAU; c.strokeStyle = `rgba(255,255,255,${0.35 + hash(i, 4) * 0.4})`; c.lineWidth = 0.8 + hash(i, 5) * 1.6; c.beginPath(); c.moveTo(x, z);
      for (let s = 0; s < 6; s++) { a += (hash(i, 10 + s) - 0.5) * 1.1; x += Math.cos(a) * (14 + hash(i, 20 + s) * 26); z += Math.sin(a) * (14 + hash(i, 20 + s) * 26); c.lineTo(x, z); } c.stroke(); }
    for (let i = 0; i < 70; i++) { const a = hash(i, 31) * TAU, r = 175 + hash(i, 32) * 80, s = 10 + hash(i, 33) * 26; c.fillStyle = `rgba(255,255,255,${0.2 + hash(i, 34) * 0.35})`; c.beginPath(); c.ellipse(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, s, s * 0.6, a, 0, TAU); c.fill(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    return (this._iceMats[key] = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.2, metalness: 0.05 }));
  }
  _lakeAt(lx, lz, R) {
    const y = this._hl.gy(lx, lz), seg = 56, pos = [0, 0, 0], uv = [0.5, 0.5], nor = [0, 1, 0], idx = [];
    for (let i = 0; i < seg; i++) { const a = i / seg * TAU, r = this._iceR(a, R), x = Math.cos(a) * r, z = Math.sin(a) * r; pos.push(x, 0, z); nor.push(0, 1, 0); uv.push(0.5 + x / (R * 2.1), 0.5 + z / (R * 2.1)); idx.push(0, 1 + (i + 1) % seg, 1 + i); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeBoundingSphere();
    const ice = new THREE.Mesh(geo, this._iceMat(R)); ice.position.set(lx, y + 0.04, lz); ice.receiveShadow = true; this.scene.add(ice);
    const lk = { x: lx, z: lz, y, r: R }; this._lakes.push(lk); return lk;
  }
  buildLake() {
    const L = SN().lake; this._lake = this._lakeAt(L.x, L.z, L.r); const y = this._lake.y;
    // the holes: black water and a ring of broken shards, shown where the ice gives way (one small store of them, for every lake)
    const water = new THREE.MeshBasicMaterial({ color: 0x0c1c26 }), shard = new THREE.MeshStandardMaterial({ color: 0xe6f1f6, roughness: 0.3, flatShading: true, side: THREE.DoubleSide });
    const hg = new THREE.CircleGeometry(L.holeR, 11).rotateX(-Math.PI / 2), sg = new THREE.ConeGeometry(0.34, 0.07, 3);
    for (let i = 0; i < 5; i++) { const grp = new THREE.Group(); grp.add(new THREE.Mesh(hg, water));
      for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + hash(i, k) * 0.5, m = new THREE.Mesh(sg, shard), r = L.holeR * (0.86 + hash(k, i) * 0.3); m.position.set(Math.cos(a) * r, 0.05 + hash(k, 7) * 0.07, Math.sin(a) * r); m.rotation.set((hash(k, 3) - 0.5) * 0.7, a, (hash(k, 5) - 0.5) * 0.9); m.scale.setScalar(0.8 + hash(k, 9) * 1.3); grp.add(m); }
      grp.visible = false; grp.position.set(L.x, y + 0.07, L.z); this.scene.add(grp); this._holes.push({ grp, x: 0, z: 0, on: false, lk: null }); }
    this._chest(L.x + L.chest[0], L.z + L.chest[1], y - 0.1, 0.7);
  }

  // ---- update 110: six more snowfields (mountain_shape.js icefields110). Three more camps and three more frozen lakes, each on another mountain,
  // each on a small shelf cut into the slope (mountain_shape.js flats106) on a spot where nothing stood
  build110() {
    const C = SN();
    this._snowMat = new THREE.MeshStandardMaterial({ color: 0xe9eef2, roughness: 1, flatShading: true });
    for (const K of C.camps110 || []) this._snowCamp(K);
    for (const K of C.lakes110 || []) { const lk = this._lakeAt(K.x, K.z, K.r); this._chest(K.x + K.chest[0], K.z + K.chest[1], lk.y - 0.1, K.chest[2]); }
  }
  // a snow camp: a tent, a bedroll, a fire that burns, a lantern on a pole, a crate, and a low wall of snow blocks on the wind's side
  _snowCamp(C) {
    const hl = this._hl, w = this.w, A = this.assets.glb, yaw = C.yaw, gy = (x, z) => hl.gy(x, z), y = gy(C.x, C.z);
    const rot = (lx, lz) => [C.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), C.z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
    const [tx, tz] = rot(-2.5, -1.7); if (hl.place("tent", tx, tz, yaw + 0.5, 1.15, gy(tx, tz) - 0.03)) w.addTree(tx, tz, 1.4, "camp", y - 1, y + 3);
    const [bx, bz] = rot(1.5, -2.1), by = gy(bx, bz);
    if (A.bedroll) { const m = A.bedroll.model.clone(); m.position.set(bx, by + 0.02, bz); m.rotation.y = yaw + 1.2; m.scale.multiplyScalar(1.15); this.scene.add(m); }
    else { const bag = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 2.0), new THREE.MeshStandardMaterial({ color: 0x8a4a3a, roughness: 1 })); bag.position.set(bx, by + 0.11, bz); bag.rotation.y = yaw + 1.2; this.scene.add(bag); }
    w.beds.push({ x: bx, z: bz, y: by + 0.1, label: "snowcamp" });
    this._camps.push({ x: C.x, z: C.z, y, r: C.safeR });
    const [fx, fz] = rot(0.4, 1.2); hl.addFire(fx, fz, gy(fx, fz));
    { const [lx, lz] = rot(3.0, 0.3), ly = gy(lx, lz), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6), this._wood); pole.position.set(lx, ly + 1.3, lz); this.scene.add(pole);
      const lan = A.lantern; if (lan) { const m = lan.model.clone(); m.position.set(lx + 0.25, ly + 2.2, lz); m.scale.multiplyScalar(0.8); this.scene.add(m); }
      const l = new THREE.PointLight(0xffc070, 1.8, 14, 1.8); l.position.set(lx + 0.25, ly + 2.1, lz); this.scene.add(l);
      w.addTree(lx, lz, 0.12, "rock", ly - 1, ly + 2.6); }
    { const [x, z] = rot(-3.7, 1.0); hl.place("a_crates", x, z, yaw - 0.4, 0.7, gy(x, z)); w.addTree(x, z, 0.6, "camp", y - 1, y + 2); }
    { const geo = new THREE.BoxGeometry(1.05, 0.5, 0.55), n = 8, R = C.safeR - 0.9, inst = new THREE.InstancedMesh(geo, this._snowMat, n * 2), d = new THREE.Object3D(); let k = 0;
      for (let i = 0; i < n; i++) { const a = yaw + Math.PI * 0.62 + (i - (n - 1) / 2) * 0.21, x = C.x + Math.cos(a) * R, z = C.z + Math.sin(a) * R, y0 = gy(x, z);
        for (let row = 0; row < 2; row++) { if (row && (i === 0 || i === n - 1)) { d.position.set(0, -50, 0); d.scale.setScalar(0.001); d.updateMatrix(); inst.setMatrixAt(k++, d.matrix); continue; }
          d.position.set(x + (hash(i, row + C.x) - 0.5) * 0.08, y0 + 0.24 + row * 0.47, z + (hash(i, row + 5 + C.z) - 0.5) * 0.08); d.rotation.set(0, -a + Math.PI / 2 + (hash(i, row + 9) - 0.5) * 0.12, 0); d.scale.set(1, 1 - row * 0.08, 1); d.updateMatrix(); inst.setMatrixAt(k++, d.matrix); }
        w.addTree(x, z, 0.55, "camp", y0 - 1, y0 + 1.2); }
      inst.instanceMatrix.needsUpdate = true; inst.computeBoundingSphere(); inst.castShadow = true; inst.receiveShadow = true; this.scene.add(inst); }
  }

  // ---- the boulders at the far end: the only cover from the Cryolophosaurus' eyes
  buildBoulders() {
    const hl = this._hl, w = this.w, B = SN().boulders, n = B.length, d = new THREE.Object3D();
    const rock = w.mat("t_rock", 1, 1, 0x80827f).clone(); rock.flatShading = true; rock.color.set(0xb4b8ba); rock.needsUpdate = true;
    const snow = new THREE.MeshStandardMaterial({ color: 0xeef2f5, roughness: 1, flatShading: true });
    const geo = rockGeo(41), body = new THREE.InstancedMesh(geo, rock, n), cap = new THREE.InstancedMesh(geo, snow, n);
    for (let i = 0; i < n; i++) { const [x, z, s] = B[i], y = hl.gy(x, z), ry = hash(i, 71) * TAU;
      d.position.set(x, y + s * 0.6, z); d.rotation.set(0, ry, 0); d.scale.set(s * 2, s * 2.2, s * 1.8); d.updateMatrix(); body.setMatrixAt(i, d.matrix);
      d.position.set(x, y + s * 1.1, z); d.scale.set(s * 1.86, s * 0.95, s * 1.66); d.updateMatrix(); cap.setMatrixAt(i, d.matrix);
      w.addTree(x, z, s * 0.85, "rock", y - 1, y + s * 1.6); this._boulders.push({ x, z, r: s * 0.8 }); }
    for (const m of [body, cap]) { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); m.castShadow = true; m.receiveShadow = true; this.scene.add(m); }
    const K = SN().cache; this._chest(K.x, K.z, hl.gy(K.x, K.z), 1.9);
  }

  // ---- the falling snow, and the avalanche's lumps (built once, shown when needed)
  buildFx() {
    const N = 1500, P = new Float32Array(N * 3), A = new Float32Array(N);
    for (let i = 0; i < N; i++) { P[i * 3] = hash(i, 1) * 36; P[i * 3 + 1] = hash(i, 2) * 36; P[i * 3 + 2] = hash(i, 3) * 36; A[i] = hash(i, 4); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(P, 3)); geo.setAttribute("aS", new THREE.BufferAttribute(A, 1)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false,
      uniforms: { uOff: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uSize: { value: 30 }, uK: { value: 0 }, uCol: { value: new THREE.Color(0xffffff) } },
      vertexShader: "uniform vec3 uOff; uniform vec3 uCam; uniform float uSize; uniform float uK; attribute float aS; varying float vA;\nvoid main() { vec3 p = position + uOff * (0.6 + aS * 0.8); p = mod(p - uCam + 18.0, 36.0) - 18.0 + uCam; vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uSize * (0.5 + aS) / max(0.4, -mv.z); vA = step(aS, uK * 1.02) * smoothstep(18.0, 11.0, length(p - uCam)); }",
      fragmentShader: "uniform vec3 uCol; varying float vA;\nvoid main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5 || vA < 0.01) discard; gl_FragColor = vec4(uCol, vA * (1.0 - d * 2.0) * 0.9); }" });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.visible = false; pts.renderOrder = 5; this.scene.add(pts); this._fx = pts;
    const n = 64, lump = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0xf4f7fa, emissive: 0x8d98a3, roughness: 1, flatShading: true }), n), d = new THREE.Object3D();
    d.position.set(0, -80, 0); d.scale.setScalar(0.01); d.updateMatrix(); for (let i = 0; i < n; i++) lump.setMatrixAt(i, d.matrix);
    lump.instanceMatrix.needsUpdate = true; lump.frustumCulled = false; lump.visible = false; this.scene.add(lump); this._avMesh = lump; this._avD = d;
  }

  addPlaces() {
    const C = SN().camp3, L = SN().lake;   /* each is a spot you can stand on: a portal may set you down there */
    const list = [{ id: "sanne_camp3", x: C.x + 3.7, z: C.z + 0.8, r: 12 }, { id: "frozen_lake", x: L.x + 11.5, z: L.z, r: 17 }, { id: "ice_shelf", x: L.x + 16, z: L.z + 4, r: 55 }];
    for (const K of SN().camps110 || []) list.push({ id: K.id, x: K.x + 0.6 * Math.cos(K.yaw) + 3.3 * Math.sin(K.yaw), z: K.z - 0.6 * Math.sin(K.yaw) + 3.3 * Math.cos(K.yaw), r: 12 });   /* update 110 */
    for (const K of SN().lakes110 || []) list.push({ id: K.id, x: K.x + K.r + 2.2, z: K.z, r: K.r + 5 });
    for (const P of list)
      if (!CFG.locations.some((l) => l.id === P.id)) CFG.locations.push(P);
  }

  // ---------------------------------------------------------------- the world asks
  isSafe(x, z, y) {
    if (!this._ok) return false;
    for (const c of this._camps) if (Math.abs(x - c.x) < c.r && Math.abs(y - c.y) < 4 && Math.hypot(x - c.x, z - c.z) < c.r) return true;
    return false;
  }
  inField(x, z) { return this._ok && this._S.iceK(x, z) > 0.35; }
  flaskHint() { const S = T(); return this.flaskHeat > 0 ? S.flaskWarm.replace("%t", mmss(this.flaskHeat)) : S.flaskDead; }
  useFlask() { this.g.ui.toast(`${STR.items.ember_flask.name}: ${this.flaskHint()}`); }

  afterLoad() {
    if (!this._ok) return;
    this.warmth = clamp(+this.warmth || 0, 0, 100); if (!(this.flaskHeat >= 0)) this.flaskHeat = SN().flask.time; this.flaskHeat = Math.min(this.flaskHeat, SN().flask.time);
    for (const h of this._holes) { h.on = false; h.grp.visible = false; }
    this._crack = 0; this._soak = 0; this._plungeCd = 0; this._av = null; this._avMesh.visible = false; this._avFog = 0; this._avT = 0; this._avCool = 0; this._told = { storm: false };
    this._storm.on = false; this._storm.k = 0; this._storm.t = SN().storm.first;
    for (const c of this._beasts) c._fresh = true;
  }

  // ---------------------------------------------------------------- the animals
  spawn(ctx) {
    if (!this._ok) return;
    const A = this.assets.glb, C = SN(), K = CFG.cryo;
    this._yuty = this._make("yuty", A.yuty, C.yutyHome.x, C.yutyHome.z, ctx, 1.9);
    this._cryo = this._make("cryo", A.cryo, C.lab.x + K.patrolR, C.lab.z, ctx, 0);
    this._yu = this._yuty._U; this._cr = this._cryo._R;   /* (the Weather Lab reads the first crested hunter's state) */
    this._cryo._ctr = { x: C.lab.x, z: C.lab.z }; this._cryo._ring = Array.from({ length: 7 }, (_, k) => [C.lab.x + Math.cos(k * TAU / 7) * K.patrolR, C.lab.z + Math.sin(k * TAU / 7) * K.patrolR]);
    // where the Yutyrannus can walk to from its place: a flood over a 3 m lattice of the white valley - never over steep ground,
    // so it can always walk back the way it came
    const st = 3, key = (i, j) => i * 4096 + j, hi = Math.round(C.yutyHome.x / st), hj = Math.round(C.yutyHome.z / st), seen = new Set([key(hi, hj)]), q = [[hi, hj]], G = this._G; let h = 0;
    const free = (x0, z0, x1, z1) => { if (this._bar0(x1, z1, 0.6)) return false; for (let n = 1; n <= 6; n++) if (G.steepAt(x0 + (x1 - x0) * n / 6, z0 + (z1 - z0) * n / 6)) return false; return true; };   /* _bar0: the valley as it was - the first two keep the ground they had */
    while (h < q.length && q.length < 3000) { const [i, j] = q[h++];
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const k = key(i + a, j + b); if (seen.has(k)) continue; if (!free(i * st, j * st, (i + a) * st, (j + b) * st)) continue; seen.add(k); q.push([i + a, j + b]); } }
    this._roam = q.map(([i, j]) => [i * st, j * st]).filter(([x, z]) => Math.hypot(x - C.camp3.x, z - C.camp3.z) > 16 && Math.hypot(x - C.lab.x, z - C.lab.z) > 24 && Math.hypot(x - C.yutyHome.x, z - C.yutyHome.z) < 80);
    this._yuty._roam = this._roam;
  }
  // update 110 (main.js: dice of their own): eight more, on the six new snowfields - each on ground it can walk, with a territory of its own
  spawn110(ctx) {
    if (!this._ok) return;
    const A = this.assets.glb; this._sites = [];
    for (const [type, x, z] of SN().beasts110 || []) {
      const s = this._site(x, z); if (!s) { this._sites.push({ type, x, z, ok: false }); continue; }
      let hx = s.x, hz = s.z, ring = null;
      if (type === "cryo") { ring = this._ringOf(s); hx = ring[0][0]; hz = ring[0][1]; }
      const c = this._make(type, A[type], hx, hz, ctx, ctx.rng() * TAU);
      c._ctr = { x: s.x, z: s.z }; c._roam = s.roam; c._ring = ring;
      { const cov = []; for (const q of this._hl._rockSpots || []) if (q[3] > 1.1 && Math.hypot(q[0] - s.x, q[1] - s.z) < 110) cov.push({ x: q[0], z: q[1], r: q[3] * 0.8 }); c._cover = cov; }   /* the mountain's own big rocks hide you from it, as the boulders do at the lab */
      this._sites.push({ type, x: s.x, z: s.z, hx, hz, ok: true, n: s.roam.length, ring: ring ? ring.length : 0, cover: c._cover.length });
    }
  }
  // the ground an animal can walk from (hx, hz): a flood over a 3 m lattice, never over steep ground, never out of the snow, at most R metres out
  _flood(hx, hz, R, cap) {
    const st = 3, key = (i, j) => i * 4096 + j, hi = Math.round(hx / st), hj = Math.round(hz / st), seen = new Set([key(hi, hj)]), q = [[hi, hj]], G = this._G; let h = 0;
    const free = (x0, z0, x1, z1) => { if (Math.hypot(x1 - hx, z1 - hz) > R || this._bar(x1, z1, 0.6)) return false; for (let n = 1; n <= 6; n++) if (G.steepAt(x0 + (x1 - x0) * n / 6, z0 + (z1 - z0) * n / 6)) return false; return true; };
    while (h < q.length && q.length < cap) { const [i, j] = q[h++];
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const k = key(i + a, j + b); if (seen.has(k)) continue; if (!free(i * st, j * st, (i + a) * st, (j + b) * st)) continue; seen.add(k); q.push([i + a, j + b]); } }
    return q.map(([i, j]) => [i * st, j * st]);
  }
  // the nearest spot to (x, z) with room to live: level snow, away from every camp and lake, with 800 square metres to walk if the field has it
  _site(x, z) {
    const st = 3, G = this._G, c0 = [], bx = Math.round(x / st) * st, bz = Math.round(z / st) * st;
    for (let i = -12; i <= 12; i++) for (let j = -12; j <= 12; j++) { const px = bx + i * st, pz = bz + j * st, d = Math.hypot(px - x, pz - z); if (d <= 36 && !G.steepAt(px, pz) && this._S.iceK(px, pz) > 0.5 && !this._bar(px, pz, 2)) c0.push([d, px, pz]); }
    c0.sort((p, q) => p[0] - q[0]);
    const tried = new Set(); let best = null;
    for (const [, px, pz] of c0) { if (tried.has(px * 4096 + pz)) continue; const roam = this._flood(px, pz, 70, 1600); for (const q of roam) tried.add(q[0] * 4096 + q[1]); if (roam.length >= 90) return { x: px, z: pz, roam }; if (!best || roam.length > best.roam.length) best = { x: px, z: pz, roam }; }
    return best && best.roam.length >= 40 ? best : null;   /* (a smaller piece of ground, if that is all the field has) */
  }
  // a crested hunter's round: up to seven spots of its own ground, about 8 m around its middle
  _ringOf(s) {
    const ring = [];
    for (let k = 0; k < 7; k++) { const a = k * TAU / 7; let best = null, bd = 0.5;
      for (const q of s.roam) { const dx = q[0] - s.x, dz = q[1] - s.z, d = Math.hypot(dx, dz); if (d < 5 || d > 13) continue; const da = Math.abs(normYaw(Math.atan2(dz, dx) - a)) + Math.abs(d - 8) * 0.03; if (da < bd) { bd = da; best = q; } }
      if (best && !ring.includes(best)) ring.push(best); }
    if (ring.length < 3) { ring.length = 0; for (const q of s.roam) { const d = Math.hypot(q[0] - s.x, q[1] - s.z); if (d > 2 && d < 16 && ring.length < 5) ring.push(q); } }
    if (!ring.length) ring.push([s.x, s.z]);
    return ring;
  }
  _make(type, asset, x, z, ctx, yaw) {
    const cfg = CFG[type], c = new Creature(type, asset || null, x, z, ctx, {});
    c.cfg = cfg; c.hp = cfg.hp || Infinity; c.maxHp = c.hp; c.highBeast = true; c.group.rotation.order = "YXZ";
    c._home = { x, z, yaw }; c.yaw = yaw; c._t = type === "cryo" ? 1.3 : 0; c._cool = 0; c._stuckT = 0; c._sx = x; c._sz = z; c._side = 0; c._sideT = 0; c._parked = false; c._fresh = false; c._nT = 0; c._nx = x; c._nz = z; c._blocked = false;
    c._ctr = { x, z }; c._roam = []; c._ring = null; c._cover = null;   /* update 110: each has its own ground and its own mind */
    c._U = { st: "rest", t: 4, look: 0, rx: 0, rz: 0, lost: 0, wait: 0, out: 0, calm: 0, bury: 0, lx: 0, lz: 0, trail: [], fireTold: false };
    c._R = { st: "patrol", t: 0, a: 0, pause: 0, look: 0, lost: 0, lx: 0, lz: 0, tired: 0, pt: 0 };
    c._ai = (dt) => (type === "yuty" ? this._yutyAi(c, dt) : this._cryoAi(c, dt));
    c._onHit = (dmg) => this._hit(c, dmg);
    c._onSpear = () => this._hit(c, 45);
    c.group.position.set(x, this._hl.gy(x, z), z); c.group.rotation.y = yaw;
    this.g.creatures.push(c); this._beasts.push(c);
    return c;
  }
  // may it stand there? only in the white valley, never on the lake's ice (it would not hold them), never in the camp
  _bar(x, z, pad = 0) {
    if (this._S.iceK(x, z) < 0.12) return true;
    for (const L of this._lakes) if (Math.abs(x - L.x) < L.r + 3 && Math.hypot(x - L.x, z - L.z) < L.r + 1.2 + pad) return true;
    for (const c of this._camps) if (Math.abs(x - c.x) < c.r + 3 && Math.hypot(x - c.x, z - c.z) < c.r + 1 + pad) return true;
    return this._hl.isSafe(x, z, this._G.now(x, z));   /* update 110: nor into any other camp where you are safe */
  }
  // (the white valley as it was before update 110: what the first two animals' ground was measured by)
  _bar0(x, z, pad = 0) {
    if (this._S.iceField(x, z) < 0.12) return true;
    const L = this._lake; if (Math.abs(x - L.x) < L.r + 3 && Math.hypot(x - L.x, z - L.z) < L.r + 1.2 + pad) return true;
    const c = this._camp3; return Math.hypot(x - c.x, z - c.z) < c.r + 1 + pad;
  }
  // is the player near enough to this animal's ground for it to be up and about?
  _act(c, p) { return this._near && Math.abs(p.pos.x - c._ctr.x) < 240 && Math.abs(p.pos.z - c._ctr.z) < 240; }
  _go(c, tx, tz, spd, dt, face, pitch) {
    const ox = c.pos.x, oz = c.pos.z;
    if (spd > 0) {
      if (c._sideT > 0) { c._sideT -= dt; const a = Math.atan2(tx - ox, tz - oz) + c._side; tx = ox + Math.sin(a) * 5; tz = oz + Math.cos(a) * 5; }
      c.moveToward(tx, tz, spd, dt, c.type === "cryo" ? 4.2 : 2.6);
      if (this._bar(c.pos.x, c.pos.z) && !this._bar(ox, oz)) { c.pos.x = ox; c.pos.z = oz; c.speed = 0; }
      c._nT = (c._nT || 0) + dt; if (c._nT > 5) { if (Math.hypot(c.pos.x - c._nx, c.pos.z - c._nz) < 3) c._blocked = true; c._nT = 0; c._nx = c.pos.x; c._nz = c.pos.z; }
      c._stuckT += dt;
      if (c._stuckT > 0.7) { const mv = Math.hypot(c.pos.x - c._sx, c.pos.z - c._sz); if (mv < spd * 0.7 * 0.3 && c._sideT <= 0) { c._side = (Math.random() < 0.5 ? 1 : -1) * 1.3; c._sideT = 1.4; } c._stuckT = 0; c._sx = c.pos.x; c._sz = c.pos.z; }
    } else { c.speed = 0; c._stuckT = 0; c._sx = ox; c._sz = oz; c._nT = 0; c._nx = ox; c._nz = oz; if (face !== null && face !== undefined) c.yaw += clamp(normYaw(face - c.yaw), -2.4 * dt, 2.4 * dt); }
    this._put(c, dt, c.speed, pitch);
  }
  // the body: on the ground, walking or breathing, the lunge of a bite
  _put(c, dt, speed, pitch) {
    const y = this._hl.gy(c.pos.x, c.pos.z);
    let lunge = 0; if (c.lungeT > 0) { c.lungeT -= dt; lunge = Math.sin(clamp(c.lungeT / 0.4, 0, 1) * Math.PI) * 0.3; }
    c.group.position.set(c.pos.x, y, c.pos.z); c.group.rotation.set(lunge, c.yaw, 0);
    if (c.rigged) driveCreature(c.rigged, speed, dt, pitch || 0, 0);
    const br = speed > 0.15 ? 0 : Math.sin(c._t * 1.5) * 0.014;   /* the chest rises and falls */
    c.group.scale.set(1 + br * 0.4, 1 + br, 1 + br * 0.4);
  }
  _clearWay(ax, az, bx, bz) { const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5)); for (let i = 1; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; if (this._bar(x, z, 0.4) || this._G.steepAt(x, z)) return false; } return true; }
  _park(c) { if (c._parked) return; c.pos.x = c._home.x; c.pos.z = c._home.z; c.yaw = c._home.yaw; this._put(c, 0.016, 0, 0); c._parked = true; }
  _torch(p) { const sel = p.inv.selected(); return !!sel && sel.id === "lit_torch"; }
  _fireNear(p) {
    const R = SN().cold.fireR;
    for (const f of this.w.extraFires || []) if (f.lit !== false && Math.abs(f.x - p.pos.x) < R && Math.abs(f.z - p.pos.z) < R && Math.abs(f.y - p.pos.y) < 4 && Math.hypot(f.x - p.pos.x, f.z - p.pos.z) < R) return true;
    for (const f of this.w.campfires || []) if (f && f.lit !== false && Math.abs(f.x - p.pos.x) < R && Math.abs(f.z - p.pos.z) < R && Math.hypot(f.x - p.pos.x, f.z - p.pos.z) < R) return true;
    return false;
  }
  // a boulder between two spots?
  _hidden(ax, az, bx, bz, cover) {
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    for (const b of cover || this._boulders) { const t = clamp(((b.x - ax) * dx + (b.z - az) * dz) / l2, 0, 1), px = ax + dx * t - b.x, pz = az + dz * t - b.z; if (px * px + pz * pz < b.r * b.r) return true; }
    return false;
  }

  // ---- the Yutyrannus: it follows your tracks. Walking keeps it behind you, sneaking does not; it will not come near fire, into
  // the camp or onto the lake's ice, and a snowstorm buries your tracks
  _yutyAi(c, dt) {
    const g = this.g, p = g.player, Y = CFG.yuty, U = c._U, S = T();
    c._t += dt; if (c._cool > 0) c._cool -= dt;
    if (!this._act(c, p)) { if (!c._parked) { U.st = "rest"; U.t = 4; U.trail.length = 0; this._park(c); } return; }
    c._parked = false;
    if (c._fresh) { c._fresh = false; U.st = "rest"; U.t = 4; U.trail.length = 0; U.calm = 0; c.pos.x = c._home.x; c.pos.z = c._home.z; }
    if (U.calm > 0) U.calm -= dt;
    const dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z, dp = Math.hypot(dx, dz), toP = Math.atan2(dx, dz);
    const storm = this._storm.k > 0.5, pIn = this._k > 0.12 && !p.dead;
    const sees = pIn && dp < (p.sneak ? Y.sightSneak : Y.sightR) * (storm ? Y.stormSight : 1) && Math.abs(p.pos.y - c.group.position.y) < 14;
    const fire = this._torch(p) || this._fireNear(p), hold = this._pSafe || this._onIce;
    let tx = c.pos.x, tz = c.pos.z, spd = 0, face = null, pitch = 0;
    if (U.st === "rest" || U.st === "roam" || U.st === "back") {
      c._blocked = false;
      if (sees && !this._pSafe && U.calm <= 0) { U.st = "stalk"; U.t = 0; U.lost = 0; U.wait = 0; U.out = 0; U.fireTold = false; U.trail.length = 0; U.lx = p.pos.x; U.lz = p.pos.z; g.ui.toast(S.yutySees); if (g.audio.sGrowl) g.audio.sGrowl(); }
      else if (U.st === "rest") { U.t -= dt; face = c._home.yaw + U.look; pitch = Math.sin(c._t * 0.5) * 0.1; if (U.t <= 0) { const R = c._roam; let q = null; for (let n = 0; n < 40 && !q && R.length; n++) { const s = R[Math.floor(Math.random() * R.length)], d = Math.hypot(s[0] - c.pos.x, s[1] - c.pos.z); if (d > 5 && d < 20 && this._clearWay(c.pos.x, c.pos.z, s[0], s[1])) q = s; }
          if (q) { U.rx = q[0]; U.rz = q[1]; U.st = "roam"; U.t = 0; } else { U.t = 5; U.look = rr(-1.2, 1.2); } } }
      else { U.t += dt; tx = U.st === "back" ? c._home.x : U.rx; tz = U.st === "back" ? c._home.z : U.rz; spd = Y.walk * (U.st === "back" ? 1.5 : 1); if (Math.hypot(tx - c.pos.x, tz - c.pos.z) < 1.6 || U.t > 50) { U.st = "rest"; U.t = rr(4, 9); U.look = rr(-1.2, 1.2); c._home.yaw = c.yaw; spd = 0; } }
    } else {
      U.t += dt;
      if (sees) { U.lost = 0; U.lx = p.pos.x; U.lz = p.pos.z; U.trail.length = 0; }
      else { U.lost += dt;
        if (pIn && !storm) { const L = U.trail[U.trail.length - 1]; if (!L || Math.hypot(L[0] - p.pos.x, L[1] - p.pos.z) > Y.crumb) { U.trail.push([p.pos.x, p.pos.z]); if (U.trail.length > 70) U.trail.shift(); } U.lost = Math.min(U.lost, 1); }
        else if (storm && U.trail.length) { U.bury += dt; if (U.bury > 1.5) { U.bury = 0; U.trail.pop(); } } }
      if (!pIn) U.out += dt; else U.out = 0;
      const quit = (msg) => { U.st = "back"; U.t = 0; U.calm = Y.calm; U.trail.length = 0; if (msg) g.ui.toast(msg); };
      if (U.out > 8) quit(S.yutyLeaves);
      else if (c._blocked) { c._blocked = false; quit(S.yutyLeaves); }   /* it cannot get to you (a ledge, a rock face): it gives it up */
      else if (U.st === "charge") {
        tx = p.pos.x; tz = p.pos.z; spd = Y.charge; pitch = -0.12;
        if (dp < Y.biteRange) { if (c._cool <= 0 && c.canStrike(p) && !this._pSafe) { p.damage(Y.biteDmg, "yuty", c.pos); c.lungeT = 0.4; c._cool = Y.biteCd; } spd = 0; face = toP; }
        if (!sees || dp > Y.chargeR + 12 || fire || hold) U.st = "stalk";
      } else {
        if (sees) { tx = p.pos.x; tz = p.pos.z; } else if (U.trail.length) { const q = U.trail[0]; tx = q[0]; tz = q[1]; if (Math.hypot(tx - c.pos.x, tz - c.pos.z) < 2.2) U.trail.shift(); } else { tx = U.lx; tz = U.lz; }
        spd = Y.stalk; pitch = sees ? -0.05 : 0.3;   /* nose to the ground on the trail */
        if (!sees && !U.trail.length && Math.hypot(tx - c.pos.x, tz - c.pos.z) < 2.5) { spd = 0; face = c.yaw + Math.sin(c._t * 0.9) * 0.02; }
        if (U.lost > Y.giveUp) quit(S.yutyLost);
        else if (sees && fire && dp < Y.fireR + 1.5) { spd = 0; face = toP; if (dp < Y.fireR - 2.5) { tx = c.pos.x - Math.sin(toP) * 5; tz = c.pos.z - Math.cos(toP) * 5; spd = Y.walk; } if (!U.fireTold) { U.fireTold = true; g.ui.toast(S.yutyFire); } U.wait += dt; if (U.wait > Y.giveUp * 2) quit(S.yutyLeaves); }
        else if (sees && hold && dp < 17) { spd = 0; face = toP; U.wait += dt; if (U.wait > Y.giveUp) quit(S.yutyLeaves); }
        else if (sees && dp < Y.chargeR && !fire && !hold) U.st = "charge";
      }
    }
    this._go(c, tx, tz, spd, dt, face, pitch);
  }

  // ---- the Cryolophosaurus: it walks its round at the far end and stops to look. It sees you from far off, sneaking or not, when
  // you are in front of it and nothing stands between; it hears only a runner close by. Seen, you cannot outrun it: get a boulder
  // between you and it, and stay there
  _cryoAi(c, dt) {
    const g = this.g, p = g.player, K = CFG.cryo, R = c._R, S = T(), lab = c._ctr;
    c._t += dt; if (c._cool > 0) c._cool -= dt;
    if (!this._act(c, p)) { if (!c._parked) { R.st = "patrol"; R.pause = 0; this._park(c); } return; }
    c._parked = false;
    if (c._fresh) { c._fresh = false; R.st = "patrol"; R.pause = 0; R.a = 0; c.pos.x = c._home.x; c.pos.z = c._home.z; }
    const dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z, dp = Math.hypot(dx, dz), toP = Math.atan2(dx, dz);
    const storm = this._storm.k > 0.5, can = !p.dead && this._k > 0.1 && !this._pSafe;
    const range = K.sightR * (storm ? K.stormSight : 1) * (g.isNight && !this._torch(p) ? K.nightSight : 1);
    const clear = can && dp < range && Math.abs(p.pos.y - c.group.position.y) < 12 && !this._hidden(c.pos.x, c.pos.z, p.pos.x, p.pos.z, c._cover);
    const hunting = R.st === "chase" || R.st === "alert";
    if (R.tired > 0) R.tired -= dt;
    const sees = clear && !(R.tired > 0) && (hunting || Math.abs(normYaw(toP - c.yaw)) < K.cone);
    const heard = can && !(R.tired > 0) && !p.sneak && Math.hypot(p.vel.x, p.vel.z) > 1 && dp < (p.sprinting ? K.hearRun : K.hearWalk);
    const dHome = Math.hypot(c.pos.x - lab.x, c.pos.z - lab.z);
    let tx = c.pos.x, tz = c.pos.z, spd = 0, face = null, pitch = 0;
    if (R.st === "patrol" || R.st === "search") {
      c._blocked = false;
      if (sees || heard) { R.st = "alert"; R.t = 0; g.ui.toast(sees ? S.cryoSees : S.cryoHears); g.audio.blip(620, 0.5, "sawtooth", 0.3, 260); g.audio.noise(0.4, 1800, 0.25, "highpass"); }
      else if (R.st === "search") { R.t += dt; face = R.look + Math.sin(c._t * 1.3) * 1.3; pitch = 0.05; if (R.t > K.searchT) { R.st = "patrol"; R.pause = 0; g.ui.toast(S.cryoLost); } }
      else if (R.pause > 0) { R.pause -= dt; face = R.look + Math.sin(c._t * 0.9) * 1.0; pitch = 0.08; }
      else { const q = c._ring[R.a % c._ring.length]; tx = q[0]; tz = q[1]; spd = dHome > K.patrolR + 8 ? K.walk * 2 : K.walk; R.pt = (R.pt || 0) + dt;   /* update 110: its round is a list of spots (the first one's: the same seven as before) */
        if (Math.hypot(tx - c.pos.x, tz - c.pos.z) < 1.3 || R.pt > 30) { R.a++; R.pt = 0; R.pause = rr(K.lookT[0], K.lookT[1]); R.look = Math.atan2(c.pos.x - lab.x, c.pos.z - lab.z) + rr(-0.5, 0.5); spd = 0; } }
    } else if (R.st === "alert") { face = toP; pitch = -0.15; R.t += dt; if (R.t > K.alertT) { R.st = "chase"; R.lost = 0; R.lx = p.pos.x; R.lz = p.pos.z; } }
    else {
      if (sees) { R.lost = 0; R.lx = p.pos.x; R.lz = p.pos.z; } else R.lost += dt;
      tx = R.lx; tz = R.lz; spd = K.run; pitch = -0.1;
      if (sees && dp < K.biteRange) { if (c._cool <= 0 && c.canStrike(p)) { p.damage(K.biteDmg, "cryo", c.pos); c.lungeT = 0.4; c._cool = K.biteCd; } spd = 0; face = toP; }
      if (!sees && (Math.hypot(tx - c.pos.x, tz - c.pos.z) < 1.6 || R.lost > K.lose)) { R.st = "search"; R.t = 0; R.look = c.yaw; spd = 0; }
      if (dHome > K.leash) { R.st = "patrol"; R.pause = 0; R.tired = 12; }
      else if (c._blocked) { c._blocked = false; R.st = "search"; R.t = 0; R.look = c.yaw; R.tired = 15; }   /* it cannot get to you: it looks about, then walks its round again */
    }
    this._go(c, tx, tz, spd, dt, face, pitch);
  }
  _hit(c, dmg) {
    const g = this.g, p = g.player; if (c.dead) return; g.audio.sHit();
    c.hp -= dmg || 10;
    if (c.type === "yuty") { const U = c._U; if (U.st !== "stalk" && U.st !== "charge") { U.st = "stalk"; U.t = 0; U.lost = 0; U.wait = 0; U.out = 0; U.calm = 0; U.lx = p.pos.x; U.lz = p.pos.z; } }
    else { const R = c._R; if (R.st !== "chase") { R.st = "chase"; R.lost = 0; R.lx = p.pos.x; R.lz = p.pos.z; } }
    if (c.hp <= 0) { c.group.scale.set(1, 1, 1); c.group.rotation.x = 0; c.die(g); c.respawnT = c.cfg.respawn || 900; c._fresh = true; g.ui.toast(c.type === "yuty" ? T().yutySlain : T().cryoSlain); }
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    if (!this._ok) return; this._t += dt;
    const g = this.g, p = g.player, inM = (this.w.highK || 0) > 0;
    const lab = g.highLab, inLab = !!(lab && lab.inside); this._labCold = inLab && !!lab.coldRoom;   /* update 108: down in the Weather Lab there is no weather and no animal can find you; its cold room is as cold as the snow */
    this._k = inM && !inLab ? this._S.iceK(p.pos.x, p.pos.z) : 0; this._in = this._k > 0.35;
    this._near = inM && !inLab;   /* update 110: there are snowfields all over the mountains - this is "in the mountains" now */
    this._pSafe = this._near && this.w.isSafe(p.pos.x, p.pos.z, p.pos.y);
    this._cold(dt, p);
    if (!this._near) { if (this._fx.visible) this._fx.visible = false; this._fogK = 0; this._onIce = false; return; }
    if (this._wasNight && !g.isNight) for (const h of this._holes) { h.on = false; h.grp.visible = false; }   /* the holes freeze over by morning */
    this._wasNight = !!g.isNight;
    this._stormTick(dt); this._ice(dt, p); this._avalanche(dt, p); this._snowFx(dt);
  }

  // ---- the cold: warmth drains in the snow; a fire, the camp or a hot ember flask brings it back; at nothing left you freeze
  _cold(dt, p) {
    const g = this.g, C = SN().cold, F = SN().flask, S = T(), inv = p.inv;
    if (p.dead) { this.warmth = 100; this._soak = 0; g.ui.warmth(null); g.ui.frost(0); return; }
    const fire = this._near && this._fireNear(p), has = (this._near || this._labCold) && inv.has("ember_flask");
    if (this._soak > 0) this._soak = Math.max(0, this._soak - dt * (fire ? 6 : 1));
    if (fire) {
      this.warmth = Math.min(100, this.warmth + C.warmFire * dt);
      if (has && this.flaskHeat < F.time) { if (this.flaskHeat < F.time * 0.6) { g.ui.toast(S.flaskHot); g.audio.sPickup(); } this.flaskHeat = F.time; }
    } else if (this._in || this._labCold) {
      const storm = this._storm.k > 0.5 && !this._pSafe;
      if (has && this.flaskHeat > 0) {
        this.flaskHeat = Math.max(0, this.flaskHeat - dt * (storm ? F.storm : 1) * (this._soak > 0 ? F.soaked : 1)); this.warmth = Math.min(100, this.warmth + C.warmFlask * dt);
        if (this.flaskHeat <= 0) { g.ui.toast(S.flaskCold); g.audio.sDeny(); }
      } else if (this._pSafe) this.warmth = Math.min(100, this.warmth + C.warmSafe * dt);
      else { let r = 100 / (g.isNight ? C.night : C.day); if (storm) r *= C.storm; if (this._soak > 0) r *= C.soaked; if (this._torch(p)) r *= C.torch; this.warmth = Math.max(0, this.warmth - r * dt); }
      if (!this._told.enter) { this._told.enter = true; g.ui.toast(has && this.flaskHeat > 0 ? S.coldEnterFlask : S.coldEnter); }
      if (this.warmth < C.lowAt && !this._told.low) { this._told.low = true; g.ui.toast(S.coldLow); g.audio.sDeny(); }
      if (this.warmth > 55) this._told.low = false;
      if (this.warmth <= 0) { this._coldTick -= dt; if (this._coldTick <= 0) { this._coldTick = 1; p.damage(C.freezeDmg, "cold"); } }
    } else {
      if (this.warmth < 100) this.warmth = Math.min(100, this.warmth + C.warmOut * dt);
      if (this._k <= 0) { this._told.enter = false; this._told.lake = false; this._told.creak = false; }
    }
    g.ui.warmth(this._in || this._labCold || this.warmth < 99.5 ? this.warmth : null);
    g.ui.frost(Math.max(this._frostAdd || 0, clamp((45 - this.warmth) / 45, 0, 1)));   /* update 108: the Frozen Ones' stare frosts the glass too */
  }

  // ---- the snowstorm: it comes and goes on its own clock while you are in these mountains
  _stormTick(dt) {
    const st = this._storm, C = SN().storm, g = this.g;
    st.t -= dt;
    if (st.t <= 0) { st.on = !st.on; st.t = st.on ? rr(C.blow[0], C.blow[1]) : rr(C.calm[0], C.calm[1]); }
    st.k += ((st.on ? 1 : 0) - st.k) * Math.min(1, dt * (st.on ? 0.4 : 0.25)); if (!st.on && st.k < 0.004) st.k = 0;
    if (this._k > 0.05 && this._told.storm !== st.on) { this._told.storm = st.on; g.ui.toast(st.on ? T().stormIn : T().stormOut); }
    if (st.k > 0.1 && this._k > 0.05) { st.gust -= dt; if (st.gust <= 0) { st.gust = rr(0.7, 1.5); g.audio.noise(1.6, 360 + Math.random() * 520, (0.05 + 0.1 * st.k) * clamp(this._k * 2, 0, 1)); } }
  }
  startStorm(sec) { const st = this._storm; st.on = true; st.t = sec || 60; }   /* (the dev harness and update 108 call this) */
  // the day's fog pulled in to a few metres of white (main.js calls this after the day's own fog is set)
  applyFog(scene) {
    if (!this._ok || !scene.fog) return;
    const K = Math.max(this._storm.k, this._avFog) * clamp(this._k * 2.5, 0, 1); this._fogK = K; if (K <= 0.003) return;
    const C = SN().storm, f = scene.fog, n = this.w.nightK || 0;
    WHITE.setRGB(0.8 - 0.66 * n, 0.84 - 0.68 * n, 0.88 - 0.68 * n);
    f.color.lerp(WHITE, K * 0.94); f.near += (C.fogNear - f.near) * K; f.far += (C.fogFar - f.far) * K;
    if (scene.background && scene.background.isColor) scene.background.lerp(WHITE, K * 0.94);
  }

  // ---- thin ice: in the dark middle of the lake a walker's weight cracks it, a runner's breaks it at once; a sneak passes
  _ice(dt, p) {
    const L = SN().lake, g = this.g, S = T(); let lk = null, dx = 0, dz = 0, d = 0;
    if (this._plungeCd > 0) this._plungeCd -= dt; if (this._creakT > 0) this._creakT -= dt;
    for (const q of this._lakes) { if (Math.abs(p.pos.x - q.x) > q.r + 2 || Math.abs(p.pos.z - q.z) > q.r + 2 || Math.abs(p.pos.y - q.y) > 1.3) continue; dx = p.pos.x - q.x; dz = p.pos.z - q.z; d = Math.hypot(dx, dz); if (d <= q.r + 2) { lk = q; break; } }   /* update 110: which lake are you on? */
    if (!lk) { this._crack = Math.max(0, this._crack - dt); this._onIce = false; return; }
    const rim = this._iceR(Math.atan2(dz, dx), lk.r), on = d < rim - 0.2 && p.onGround; this._onIce = d < rim - 0.2;
    if (!on) { this._crack = Math.max(0, this._crack - dt * 0.8); return; }
    if (!this._told.lake) { this._told.lake = true; g.ui.toast(S.iceOn); }
    if (this._plungeCd <= 0) for (const h of this._holes) if (h.on && h.lk === lk && Math.hypot(p.pos.x - h.x, p.pos.z - h.z) < L.holeR - 0.25) { this._plunge(p, h.x, h.z, true, lk); return; }
    if (d < rim - L.rimW && !p.sneak && Math.hypot(p.vel.x, p.vel.z) > 1.2) {
      this._crack += dt / (p.sprinting ? L.crackRun : L.crackWalk);
      if (this._crack > 0.25 && this._creakT <= 0) { this._creakT = 0.5; g.audio.noise(0.22, 2600, 0.32, "highpass"); g.audio.blip(95, 0.28, "sawtooth", 0.12, -30); if (!this._told.creak) { this._told.creak = true; g.ui.toast(S.iceCreak); } }
      if (this._crack >= 1) this._plunge(p, p.pos.x, p.pos.z, false, lk);
    } else this._crack = Math.max(0, this._crack - dt * 0.6);
  }
  _plunge(p, x, z, again, lk) {
    const L = SN().lake, g = this.g, S = T(); lk = lk || this._lake;
    if (!again) { const h = this._holes[this._holeK++ % this._holes.length]; h.x = x; h.z = z; h.on = true; h.lk = lk; h.grp.position.set(x, lk.y + 0.07, z); h.grp.rotation.y = Math.random() * TAU; h.grp.visible = true; }
    this._crack = 0; this._plungeCd = 3.5; this._soak = L.soak; this.warmth = Math.max(0, this.warmth - L.chill);
    p.vel.x = 0; p.vel.z = 0; p.damage(L.dmg, "ice"); g.ui.shake(0.9); g.audio.noise(0.5, 1400, 0.5, "highpass"); g.audio.blip(120, 0.35, "sine", 0.3, -60);
    g.ui.toast(again ? S.iceAgain : S.iceBreak);
  }

  // ---- the avalanche: run under a steep white wall and the snow above you comes down
  _avalanche(dt, p) {
    const A = SN().avalanche, g = this.g, G = this._G, S = T();
    if (this._avCool > 0) this._avCool -= dt;
    const av = this._av;
    if (av) {
      av.t += dt; this._avAnim(av);
      if (!av.hit && av.t >= A.fall) { av.hit = true;
        if (Math.hypot(p.pos.x - av.x, p.pos.z - av.z) < A.hitR && !this._pSafe && !p.dead) { p.damage(A.dmg, "avalanche"); p.vel.x += av.dx * A.knock; p.vel.z += av.dz * A.knock; g.ui.shake(1.3); g.ui.toast(S.avHit); } else g.ui.toast(S.avMiss); }
      this._avFog = clamp(av.t / 0.5, 0, 1) * clamp((A.fall + 1.6 - av.t) / 0.9, 0, 1) * 0.85;
      if (av.t > A.fall + 2.6) { this._av = null; this._avMesh.visible = false; this._avFog = 0; }
      return;
    }
    if (!this._in || !p.sprinting || this._avCool > 0 || this._pSafe) { this._avT = Math.max(0, this._avT - dt * 0.5); return; }
    this._avS -= dt; if (this._avS > 0) return; this._avS = 0.2;
    let best = 0, bx = 0, bz = 0;
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, cx = Math.cos(a), cz = Math.sin(a), x = p.pos.x + cx * A.reach, z = p.pos.z + cz * A.reach, rise = G.at(x, z) - p.pos.y; if (rise > A.rise && rise > best && G.steepAt(x, z)) { best = rise; bx = cx; bz = cz; } }
    if (!best) { this._avT = Math.max(0, this._avT - 0.1); return; }
    this._avT += 0.2;
    if (this._avT >= A.sprintT) { this._avT = 0; this._avCool = A.cool; this._av = { t: 0, x: p.pos.x, z: p.pos.z, dx: -bx, dz: -bz, wx: p.pos.x + bx * (A.reach + 4), wz: p.pos.z + bz * (A.reach + 4), hit: false };
      this._avMesh.visible = true; g.ui.shake(0.7); g.audio.blip(48, 1.9, "sawtooth", 0.4, -10); g.audio.noise(2.4, 220, 0.5); g.ui.toast(S.avStart); }
  }
  _avAnim(av) {
    const A = SN().avalanche, m = this._avMesh, d = this._avD, G = this._G, n = m.count, run = A.reach + 12, fade = clamp((A.fall + 2.6 - av.t) / 1.0, 0, 1);
    for (let i = 0; i < n; i++) { const lat = (hash(i, 1) - 0.5) * 20, v = run / A.fall * (0.7 + hash(i, 3) * 0.5), u = Math.min(run * (0.75 + hash(i, 6) * 0.5), v * Math.max(0, av.t - hash(i, 4) * 0.3)) - hash(i, 2) * 5;
      const x = av.wx + av.dx * u - av.dz * lat, z = av.wz + av.dz * u + av.dx * lat, s = (0.45 + hash(i, 5) * 1.1) * fade;
      d.position.set(x, G.at(x, z) + 0.2 + Math.abs(Math.sin(u * 0.7 + i)) * 0.9 * fade, z); d.rotation.set(u * 1.1 + i, i, u * 0.7); d.scale.setScalar(Math.max(0.001, s)); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
    m.instanceMatrix.needsUpdate = true;
  }

  // ---- the falling snow: a few flakes on a calm day, a white wall in a storm
  _snowFx(dt) {
    const fx = this._fx, on = this._k > 0.02; if (fx.visible !== on) fx.visible = on; if (!on) return;
    const U = fx.material.uniforms, sk = this._storm.k, n = this.w.nightK || 0;
    this._off.x += (1.0 + 10 * sk) * dt; this._off.y -= (1.5 + 3 * sk) * dt; this._off.z += (0.5 + 5 * sk) * dt;
    U.uOff.value.copy(this._off); U.uCam.value.copy(this.g.camera.position); U.uK.value = clamp(this._k * 2, 0, 1) * (0.22 + 0.78 * sk);
    U.uSize.value = this.g.renderer.domElement.height * 0.034; U.uCol.value.setScalar(1 - 0.62 * n);
  }

  // ---------------------------------------------------------------- what F does
  interact(consider, p) {
    if (!this._ok || !this._near) return;
    const S = T(), F = STR.interact, n = this._note3;
    if (n && Math.abs(p.pos.y - n.y) < 3 && Math.hypot(p.pos.x - n.x, p.pos.z - n.z) < 4) consider(n.x, n.z, n.y, `${S.notes3Prompt} [${F}]`, () => { this.notes3Read = true; this._hl.read(S.notes3Title, S.notes3); });
  }
}
