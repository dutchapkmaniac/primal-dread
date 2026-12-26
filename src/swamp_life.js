// update 99 (prompt 41): THE TETHYS SWAMP's animals (Swamp.life). Two brown sail-backs roam the whole swamp and now and then fish
// in the lagoon shallows; three hook-claws follow the smell of meat; two herds of five broadbills graze near their nests (feed one
// greens and it carries you to a place you found; take an egg and the herd charges); four lagoon giants lie under the water;
// pteranodons circle above the mist, dragonflies dart over the water, and the swamp's water has its own fish (the Lepidotes).
// RULES: every place is rolled with the swamp's own dice (sw.dice); nothing that stood before moves; machinery fields start with
// "_" (the save skips them - "eggs" is the one thing kept); a beast far from you costs next to nothing.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CFG } from "./config.js?v=103";
import { STR } from "../strings.js?v=103";
import { Creature } from "./entities.js?v=103";
import { driveCreature } from "./skeletal.js?v=103";
import { swampOn, inSwamp, swampBounds, swampEdgeDist, swampDepth, swampGround, swampMud, waterField, inStillPond, inLabRect, inLabTrench } from "./swamp_shape.js?v=103";

const SW = () => CFG.swamp;
const LC = () => CFG.swampLife;
const SS = () => STR.swamp || {};
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const normYaw = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const rr = (a, b) => a + Math.random() * (b - a);   // a choice made while playing (never a placement)

// the greens a broadbill takes, the everyday ones first; the rare ones only when it is the one in your hand
const GREENS = ["horsetail_shoots", "blueberries", "apple", "green_apple", "lemon", "pinanga", "rosemary", "yellow_flower", "white_flower", "aloe_vera",
  "valerian", "starflower", "emberleaf", "voidbloom", "void_bloom", "golden_apple", "mystic_apple", "belladonna", "infial_belladonna"];
// update 99: the potion herbs (belladonna too - "any herb") only when it is the one in your hand
const RARE = new Set(["valerian", "starflower", "emberleaf", "voidbloom", "void_bloom", "golden_apple", "mystic_apple", "belladonna", "infial_belladonna"]);
// meat: all that the fire turns from raw to cooked, and the cooked (not the eggs, not the milk)
const NOT_MEAT = new Set(["egg", "cooked_eggs", "edmonto_egg", "bowl_milk", "bowl_yogurt"]);
let MEAT = null;
function meatSet() {
  if (MEAT) return MEAT;
  MEAT = new Set();
  for (const [a, b] of Object.entries(CFG.cookMap || {})) { if (NOT_MEAT.has(a)) continue; MEAT.add(a); if (!NOT_MEAT.has(b)) MEAT.add(b); }
  return MEAT;
}
// a herd's places around its middle (x to the side, z ahead)
const SLOTS = [[0, 0], [10, 3], [-10, 3], [5, -10], [-5, -10]];
// per beast: its type, the walk it borrows (skeletal.js plans), how high its head rides, how slowly its legs swing for its size,
// how its whole body dips in a bite (the sail-back's plan is turned round), and the name its kills go by (ui.js)
const TYPE = { spino: "swspino", bary: "baryonyx", edmonto: "edmonto", sarco: "sarco" };
const RIG = { spino: "spino", bary: "bary", edmonto: "koro", sarco: "croc" };
const HEAD_Y = { spino: 0.75, bary: 0.78, edmonto: 0.8, sarco: 0.6 };
const GAIT = { spino: 1, bary: 1, edmonto: 0.6, sarco: 0.5 };
const LUNGE = { spino: -0.16, bary: 0.16, edmonto: 0.1, sarco: -0.22 };
const REASON = { spino: "swspino", bary: "baryonyx", edmonto: "edmonto", sarco: "sarco" };

// update 100: where along its spine (in half-lengths) a body is tested against the trunks, and how wide (in half-widths) it is there
const TREE_F = [[0.68, 0.5], [0.34, 0.85], [0, 0.9], [-0.36, 0.7]], TREE_H = [[0.3, 0.5], [0, 0.55]];
// a plane lying flat, image-up = +z (forest.js draws its Meganeura with the same three)
const flatPlane = (w, h, u0 = 0, u1 = 1, cx = 0) => { const g = new THREE.PlaneGeometry(w, h); g.rotateX(Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0)); g.translate(cx, 0, 0); return g; };

// a far-off flyer needs far fewer triangles: corners that share a small cell become one corner (the outline stays)
function decimate(geo, cell) {
  const P = geo.attributes.position, n = P.count, idx = geo.index ? geo.index.array : null;
  const map = new Map(), remap = new Int32Array(n), keep = [];
  for (let i = 0; i < n; i++) {
    const key = ((Math.round(P.getX(i) / cell) + 2048) * 4096 + (Math.round(P.getY(i) / cell) + 2048)) * 4096 + (Math.round(P.getZ(i) / cell) + 2048);
    let j = map.get(key);
    if (j === undefined) { j = keep.length; keep.push(i); map.set(key, j); }
    remap[i] = j;
  }
  const T = idx ? idx.length : n, tri = [];
  for (let t = 0; t + 2 < T; t += 3) {
    const a = remap[idx ? idx[t] : t], b = remap[idx ? idx[t + 1] : t + 1], c = remap[idx ? idx[t + 2] : t + 2];
    if (a !== b && b !== c && a !== c) tri.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  for (const name of ["position", "normal", "uv"]) {
    const A = geo.attributes[name]; if (!A) continue;
    const s = A.itemSize, arr = new Float32Array(keep.length * s);
    keep.forEach((i, j) => { arr[j * s] = A.getX(i); if (s > 1) arr[j * s + 1] = A.getY(i); if (s > 2) arr[j * s + 2] = A.getZ(i); });
    out.setAttribute(name, new THREE.BufferAttribute(arr, s));
  }
  out.setIndex(tri);
  return out;
}
// vertex colours for a nest part: its colour (straw on the rim's top), a little different at every corner
function paint(geo, col, r, top) {
  const P = geo.attributes.position, n = P.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = 0.78 + r() * 0.44, c = top && P.getY(i) > 0.3 ? top : col; a[i * 3] = c[0] * k; a[i * 3 + 1] = c[1] * k; a[i * 3 + 2] = c[2] * k; }
  geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
}

export class SwampLife {
  constructor(sw) {
    this._sw = sw; this._g = sw.g;
    const C = LC();
    this.eggs = new Array(C.herds * C.nestEggs).fill(0);   // saved: seconds until a taken egg lies in its nest again (0 = it is there)
    this._ready = false; this._t = 0; this._half = 0; this._fq = 0; this._fl = 0; this._danger = false; this._sa = [0, 0];
    this._all = []; this._spinos = []; this._barys = []; this._edmontos = []; this._sarcos = []; this._herds = []; this._nests = [];
    this._meat = false; this._meatDrops = []; this._said = {}; this._fight = null; this._fisher = null; this._dims = {};
    this._brown = null; this._pt = null; this._fly = null; this._plantG = null; this._homesAt = null; this._pts = null; this._sfT = -1; this._sfV = false;
  }

  // ================================================================ build: the nests and the flyers (before the first compile)
  build() {
    this._homes();
    this._buildNests();
    try { this._buildPteras(); } catch (e) { console.error("swamp pteranodons", e); }
    try { this._buildFlies(); } catch (e) { console.error("swamp dragonflies", e); }
  }

  // where the herds nest: dry, open and level, far from the water, the lab hill, the swamp's places and everything that stands
  _homes() {
    if (this._homesAt) return this._homesAt;
    const B = swampBounds(), r = this._sw.dice(0x5a99c3), out = [], bands = [[300, 680], [850, 1250]];
    for (let h = 0; h < LC().herds; h++) {
      const [xa, xb] = bands[h % bands.length]; let got = null;
      for (let relax = 0; relax < 2 && !got; relax++) {
        for (let i = 0; i < 6000 && !got; i++) { const x = xa + r() * (xb - xa), z = B.z0 + r() * (B.z1 - B.z0); if (this._nestOk(x, z, out, relax)) got = [x, z]; }
      }
      if (got) out.push(got);
    }
    return (this._homesAt = out);
  }
  _nestOk(x, z, others, relax) {
    const S = SW(), H = S.labHill;
    if (!inSwamp(x, z) || Math.hypot(x - H.x, z - H.z) < H.r + 40 || inStillPond(x, z, 30)) return false;
    if (swampDepth(x, z) > -0.3 || swampMud(x, z) > 0.1) return false;
    for (const [a, b] of others) if (Math.hypot(x - a, z - b) < 200) return false;
    for (const s of S.spots) if (Math.hypot(x - s.x, z - s.z) < s.r + 25) return false;
    if (swampEdgeDist(x, z) < (relax ? 30 : 50) || waterField(x, z)[0] > (relax ? -10 : -18)) return false;
    let lo = 1e9, hi = -1e9;
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, y = swampGround(x + Math.cos(a) * 2.8, z + Math.sin(a) * 2.8); if (y < lo) lo = y; if (y > hi) hi = y; }
    return hi - lo < 0.35 && this._clearAt(x, z, 3.2);
  }
  // nothing that stands is touched: trees (their collider + 0.8 m), walls and boxes, the forest's pickups and fallen trunks, the
  // places the other parts keep clear, and the swamp's own plants
  _clearAt(x, z, rad) {
    const g = this._g, w = g.world, f = g.forest;
    for (const t of w.treesNear(x, z)) if (Math.hypot(t.x - x, t.z - z) < t.r + 0.8 + rad) return false;
    for (const b of w.boxesNear(x, z, rad + 1)) { const cx = clamp(x, b.minX, b.maxX), cz = clamp(z, b.minZ, b.maxZ); if (Math.hypot(x - cx, z - cz) < rad + 0.8) return false; }
    if (f) {
      for (const s of f.pickups || []) if (Math.abs(s.x - x) < rad + 1.5 && Math.abs(s.z - z) < rad + 1.5) return false;
      if (f.trunkNear && f.trunkNear(x, z, rad + 0.8)) return false;
    }
    for (const k of this._sw._keep || []) if (Math.hypot(x - k[0], z - k[1]) < k[2] + rad) return false;
    const G = this._plants3d(), C = 8, m = rad + 1.2;
    for (let i = Math.floor((x - m) / C); i <= Math.floor((x + m) / C); i++) for (let j = Math.floor((z - m) / C); j <= Math.floor((z + m) / C); j++) {
      const a = G.get(i * 100003 + j); if (!a) continue;
      for (let k = 0; k < a.length; k += 2) if (Math.hypot(a[k] - x, a[k + 1] - z) < m) return false;
    }
    return true;
  }
  // the swamp's 3D plants (tree ferns, cycads, giant horsetails), read once from their instanced meshes
  _plants3d() {
    if (this._plantG) return this._plantG;
    const G = new Map(), C = 8;
    for (const inst of this._g.world.treeChunks || []) {
      if (!inst.isInstancedMesh || !inst.userData || !inst.userData.src) continue;
      const a = inst.instanceMatrix.array;
      for (let i = 0; i < inst.count; i++) { const x = a[i * 16 + 12], z = a[i * 16 + 14], k = Math.floor(x / C) * 100003 + Math.floor(z / C); let L = G.get(k); if (!L) G.set(k, (L = [])); L.push(x, z); }
    }
    return (this._plantG = G);
  }

  // the nests: a mound of mud and reeds ringed with sticks (one mesh each), and five speckled eggs (one instanced mesh each)
  _buildNests() {
    const homes = this._homes(), r = this._sw.dice(0x5a99c6), C = LC(), scene = this._sw.scene;
    if (!homes.length) return;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
    const eggGeo = new THREE.SphereGeometry(0.2, 12, 9);
    const eggMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0, map: this._speckles() });
    const prof = [[0, 0.36], [0.7, 0.34], [1.35, 0.46], [1.85, 0.52], [2.2, 0.36], [2.45, 0.08], [2.6, -0.35]].map(([a, b]) => new THREE.Vector2(a, b));
    homes.forEach(([x, z], h) => {
      const y = swampGround(x, z), parts = [];
      const mound = new THREE.LatheGeometry(prof, 18); paint(mound, [0.085, 0.064, 0.04], r, [0.16, 0.125, 0.06]); parts.push(mound);
      for (let k = 0; k < 16; k++) {
        const L = 0.9 + r() * 1.1, a = r() * TAU, d = 1.5 + r() * 0.8, tw = new THREE.BoxGeometry(0.07, 0.07, L);
        tw.rotateX((r() - 0.5) * 0.5); tw.rotateY(a + Math.PI / 2 + (r() - 0.5) * 0.9); tw.translate(Math.cos(a) * d, 0.4 + r() * 0.16, Math.sin(a) * d);
        paint(tw, [0.2, 0.14, 0.075], r); parts.push(tw);
      }
      const geo = mergeGeometries(parts, false); for (const q of parts) q.dispose();
      geo.translate(x, y, z); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat); scene.add(mesh);
      const eggs = new THREE.InstancedMesh(eggGeo, eggMat, C.nestEggs), pos = [];
      for (let i = 0; i < C.nestEggs; i++) { const a = (i / C.nestEggs) * TAU + r() * 0.5, d = i === 0 ? 0.04 : 0.4 + r() * 0.16; pos.push([x + Math.cos(a) * d, y + 0.56, z + Math.sin(a) * d, r() * Math.PI, (r() - 0.5) * 0.5]); }
      scene.add(eggs);
      this._nests.push({ h, x, z, y, mesh, eggs, pos });
    });
    this._eggApply();
    for (const N of this._nests) N.eggs.computeBoundingSphere();
  }
  _speckles() {
    const cv = document.createElement("canvas"); cv.width = cv.height = 64;
    const x = cv.getContext("2d"), r = this._sw.dice(0x5a99c8);
    x.fillStyle = "#e4d9bf"; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 80; i++) { x.fillStyle = r() < 0.5 ? "rgba(92,70,44,0.8)" : "rgba(128,104,74,0.6)"; x.beginPath(); x.arc(r() * 64, r() * 64, 0.5 + r() * 1.7, 0, TAU); x.fill(); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  // an egg that was taken is drawn at size nothing until it lies there again
  _eggApply() {
    const C = LC(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    for (const N of this._nests) {
      N.pos.forEach(([x, y, z, ry, rz], i) => {
        const here = !(this.eggs[N.h * C.nestEggs + i] > 0);
        e.set(0, ry, rz); q.setFromEuler(e); v.set(x, y, z); if (here) s.set(1, 1.3, 1); else s.set(0, 0, 0);
        m.compose(v, q, s); N.eggs.setMatrixAt(i, m);
      });
      N.eggs.instanceMatrix.needsUpdate = true;
    }
  }

  // the pteranodons: one instanced mesh of the model with far fewer triangles; the wings beat in the vertex shader (the model
  // has no animation), with long glides between
  _buildPteras() {
    const A = this._g.assets.glb.ptera, n = LC().pteras; if (!A || !n) return;
    let src = null; A.model.traverse((o) => { if (o.isMesh && !src) src = o; }); if (!src) return;
    A.model.updateMatrixWorld(true);
    const g0 = src.geometry.clone(); g0.applyMatrix4(src.matrixWorld);
    const geo = decimate(g0, 0.07); g0.dispose();
    geo.computeBoundingBox(); geo.computeBoundingSphere();
    const half = Math.max(0.5, (geo.boundingBox.max.x - geo.boundingBox.min.x) / 2);
    const r = this._sw.dice(0x5a99c5), B = swampBounds(), ph = new Float32Array(n), list = [];
    for (let i = 0; i < n; i++) {
      ph[i] = r() * TAU;
      let cx = (B.x0 + B.x1) / 2, cz = (B.z0 + B.z1) / 2;
      for (let k = 0; k < 200; k++) { const x = B.x0 + r() * (B.x1 - B.x0), z = B.z0 + r() * (B.z1 - B.z0); if (inSwamp(x, z) && swampEdgeDist(x, z) > 60) { cx = x; cz = z; break; } }
      list.push({ cx, cz, ox: (r() - 0.5) * 100, oz: (r() - 0.5) * 100, R: 30 + r() * 15, a: r() * TAU, alt: 35 + r() * 12, v: (8 + r() * 3) * (r() < 0.5 ? 1 : -1), ph: ph[i] });
    }
    geo.setAttribute("aPh", new THREE.InstancedBufferAttribute(ph, 1));
    const mat = (Array.isArray(src.material) ? src.material[0] : src.material).clone(), uT = this._sw._uTime;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = uT; sh.uniforms.uHalf = { value: half };
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uT;\nuniform float uHalf;\nattribute float aPh;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n\tfloat ptW = clamp(abs(transformed.x) / uHalf, 0.0, 1.0);\n\tfloat ptOn = smoothstep(-0.2, 0.6, sin(uT * 0.23 + aPh * 2.1));\n\ttransformed.y += sin(uT * 6.5 + aPh) * 0.9 * ptW * ptW * ptOn;");
    };
    mat.customProgramCacheKey = () => "swPtera99";
    const inst = new THREE.InstancedMesh(geo, mat, n);
    inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this._sw.scene.add(inst);
    const dm = new THREE.Object3D(); dm.rotation.order = "YXZ";
    this._pt = { inst, list, dm, callT: 20 + r() * 30 };
    this._pteraPlace(0);
  }
  _pteraPlace(dt) {
    const P = this._pt, d = P.dm, W = SW().waterY;
    P.list.forEach((b, i) => {
      b.a += (b.v / b.R) * dt;
      const sg = Math.sign(b.v), x = b.cx + Math.cos(b.a) * b.R, z = b.cz + Math.sin(b.a) * b.R, y = W + b.alt + Math.sin(this._t * 0.21 + b.ph) * 3;
      d.position.set(x, y, z); d.rotation.set(0, Math.atan2(-Math.sin(b.a) * sg, Math.cos(b.a) * sg), 0.32 * sg);   // banked into the turn
      d.updateMatrix(); P.inst.setMatrixAt(i, d.matrix);
    });
    P.inst.instanceMatrix.needsUpdate = true;
    P.inst.computeBoundingSphere(); if (P.inst.boundingSphere) P.inst.boundingSphere.radius += 2;   // the wing beat reaches past the model's own box
  }
  _pteraTick(dt) {
    const P = this._pt; if (!P) return;
    const sw = this._sw, p = this._g.player, on = sw._k > 0.02 && sw.nightK() < 0.6;
    if (P.inst.visible !== on) P.inst.visible = on;
    if (!on) return;
    const B = swampBounds(), k = Math.min(1, dt * 0.03);
    for (const b of P.list) {   // their circles drift slowly over to where you are, inside the swamp
      b.cx += (clamp(p.pos.x + b.ox, B.x0 + 60, B.x1 - 60) - b.cx) * k;
      b.cz += (clamp(p.pos.z + b.oz, B.z0 + 60, B.z1 - 60) - b.cz) * k;
    }
    this._pteraPlace(dt);
    if ((P.callT -= dt) <= 0) {
      P.callT = rr(25, 60);
      const b = P.list[Math.floor(Math.random() * P.list.length)], x = b.cx + Math.cos(b.a) * b.R, z = b.cz + Math.sin(b.a) * b.R;
      if (this._g.audio.buf.ptera) this._g.audio.play3d("ptera", Math.hypot(x - p.pos.x, z - p.pos.z, b.alt), this._pan(x, z), 160, 0.7);
    }
  }

  // the dragonflies: the forest's Meganeura picture, low over the water near you (three instanced meshes: body and two wings)
  _buildFlies() {
    const f = this._g.forest, n = LC().flies; if (!f || !f.mats || !f.mats.spr_meganeura || !n) return;
    const mat = f.mats.spr_meganeura.clone(), W = 1.6, H = 1.15;
    const geos = [flatPlane(W * 0.16, H, 0.42, 0.58), flatPlane(W * 0.44, H, 0, 0.44, -W * 0.22), flatPlane(W * 0.44, H, 0.56, 1, W * 0.22)];
    const meshes = geos.map((gg) => { const m = new THREE.InstancedMesh(gg, mat, n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.visible = false; this._sw.scene.add(m); return m; });
    const list = []; for (let i = 0; i < n; i++) list.push({ on: false, x: 0, y: 0, z: 0, hx: 0, hz: 0, tx: 0, ty: 0, tz: 0, yaw: 0, t: 0, ph: i * 1.37, life: 0 });
    this._fly = { meshes, list, vis: false, m4: new THREE.Matrix4(), mw: new THREE.Matrix4(), rz: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), s: new THREE.Vector3() };
  }
  _flyTick(dt) {
    const F = this._fly; if (!F) return;
    const sw = this._sw, p = this._g.player, on = sw._k > 0.3 && sw.nightK() < 0.5;
    if (on !== F.vis) { F.vis = on; for (const m of F.meshes) m.visible = on; }
    if (!on) return;
    const W = SW().waterY;
    for (let i = 0; i < F.list.length; i++) {
      const b = F.list[i];
      if (!b.on || (b.life -= dt) <= 0 || Math.hypot(b.x - p.pos.x, b.z - p.pos.z) > 45) { if ((b.life -= dt) <= 0 || b.on) this._flySpot(b, p); }
      if (b.on) {
        if ((b.t -= dt) <= 0) {   // a dart to somewhere close over the water, then it hangs there
          b.t = rr(1.2, 3.5);
          const x = b.hx + rr(-6, 6), z = b.hz + rr(-6, 6);
          if (swampDepth(x, z) > 0.05) { b.tx = x; b.tz = z; b.ty = W + rr(0.5, 1.7); }
        }
        const dx = b.tx - b.x, dy = b.ty - b.y, dz = b.tz - b.z, d = Math.hypot(dx, dy, dz);
        if (d > 0.05) { const st = Math.min(d, 7 * dt); b.x += (dx / d) * st; b.y += (dy / d) * st; b.z += (dz / d) * st; if (Math.hypot(dx, dz) > 0.3) b.yaw += normYaw(Math.atan2(dx, dz) - b.yaw) * Math.min(1, dt * 8); }
      }
      F.e.set(0, b.yaw, 0); F.q.setFromEuler(F.e); F.v.set(b.x, b.y + Math.sin(this._t * 3 + b.ph) * 0.08, b.z); F.s.setScalar(b.on ? 0.75 : 0);
      F.m4.compose(F.v, F.q, F.s); F.meshes[0].setMatrixAt(i, F.m4);
      const fl = Math.sin((this._t + b.ph) * TAU * 17) * 0.55;
      F.rz.makeRotationZ(fl); F.mw.multiplyMatrices(F.m4, F.rz); F.meshes[1].setMatrixAt(i, F.mw);
      F.rz.makeRotationZ(-fl); F.mw.multiplyMatrices(F.m4, F.rz); F.meshes[2].setMatrixAt(i, F.mw);
    }
    for (const m of F.meshes) m.instanceMatrix.needsUpdate = true;
  }
  _flySpot(b, p) {
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * TAU, d = rr(8, 35), x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d;
      if (!inSwamp(x, z) || swampDepth(x, z) < 0.15 || inStillPond(x, z, 4)) continue;
      const y = SW().waterY + rr(0.6, 1.6);
      b.x = b.hx = b.tx = x; b.y = b.ty = y; b.z = b.hz = b.tz = z; b.on = true; b.life = rr(20, 40); b.t = rr(0.5, 2); return;
    }
    b.on = false; b.life = rr(2, 5);
  }

  // ================================================================ spawn: the beasts (main.js swaps ctx.rng for the swamp's own dice)
  spawn(ctx) {
    this._ctx = ctx;
    try { this._spawnAll(ctx); } catch (e) { console.error("swamp life spawn", e); }
    this._ready = true;
  }
  _spawnAll(ctx) {
    const A = this._g.assets.glb, C = LC(), S = SW(), E = CFG.edmonto;
    this._points();
    // the sail-backs: on dry ground, far apart, well away from the gate
    { const r = this._sw.dice(0x5a99c1), got = [];
      for (let pass = 0; pass < 2 && got.length < C.spinos; pass++) for (let i = 0; i < 4000 && got.length < C.spinos; i++) {
        const x = this._rx(r), z = this._rz(r);
        if (this._spotOk(x, z, { edge: 45, dMin: -99, dMax: -0.1, gate: 120, apart: pass ? 120 : 250, got, clear: 1.5 })) got.push([x, z]);
      }
      for (const [x, z] of got) this._spinos.push(this._make("spino", A.spino, x, z, ctx)); }
    // the hook-claws: on the banks
    { const r = this._sw.dice(0x5a99c2), got = [];
      for (let pass = 0; pass < 2 && got.length < C.barys; pass++) for (let i = 0; i < 4000 && got.length < C.barys; i++) {
        const x = this._rx(r), z = this._rz(r);
        if (this._spotOk(x, z, { edge: 35, dMin: -0.8, dMax: 0.3, gate: 90, apart: pass ? 90 : 180, got, clear: 1.2 })) got.push([x, z]);
      }
      for (const [x, z] of got) this._barys.push(this._make("bary", A.baryonyx, x, z, ctx)); }
    // the herds: each grazes the dry ground within reach of its nest
    { const homes = this._homes(), r = this._sw.dice(0x5a99c7);
      for (let h = 0; h < C.herds && h < homes.length; h++) {
        const [nx, nz] = homes[h], pts = [];
        for (let i = 0; i < 400 && pts.length < 24; i++) { const a = r() * TAU, d = 15 + r() * (E.homeR - 15), x = nx + Math.sin(a) * d, z = nz + Math.cos(a) * d; if (this._herdSpot(x, z)) pts.push([x, z]); }
        if (!pts.length) pts.push([nx + 20, nz]);
        const H = { i: h, nest: [nx, nz], cx: pts[0][0], cz: pts[0][1], tx: pts[0][0], tz: pts[0][1], yaw: r() * TAU, mode: "graze", t: 20 + r() * 40,
          stampT: E.stampedeEvery[0] + r() * (E.stampedeEvery[1] - E.stampedeEvery[0]), cd: 30, callT: 10 + r() * 30, pT: 1, safeT: 0, members: [], pts };
        for (let k = 0; k < C.perHerd; k++) {
          const s = SLOTS[k % SLOTS.length], q = this._slotAt(H, s, H.cx, H.cz); let x = q[0], z = q[1];
          if (!this._herdSpot(x, z)) for (let t = 0; t < 30; t++) { const a = r() * TAU, d = 4 + r() * 14, x2 = H.cx + Math.sin(a) * d, z2 = H.cz + Math.cos(a) * d; if (this._herdSpot(x2, z2)) { x = x2; z = z2; break; } }
          const m = this._make("edmonto", A.edmonto, x, z, ctx);
          m._herd = H; m._slot = s; H.members.push(m); this._edmontos.push(m);
        }
        this._herds.push(H);
      } }
    // the lagoon giants: two in the lagoon, one in the east pool, one in the bone pool - in the deep water, away from the docks
    { const r = this._sw.dice(0x5a99c4), want = [["lagoon", 1.4], ["lagoon", 1.4], ["east", 0.7], ["bones", 0.55]], homes = [];
      const avoid = ["sw_docks", "sw_lagoon"].map((id) => this._sw.spot(id)).filter(Boolean);
      for (let i = 0; i < C.sarcos; i++) {
        const [pid, md] = want[i % want.length], P = S.pools.find((q) => q.id === pid); if (!P) continue;
        let got = null;
        for (let relax = 0; relax < 3 && !got; relax++) for (let k = 0; k < 400 && !got; k++) {
          const a = r() * TAU, q = Math.sqrt(r()) * 0.9, x = P.x + Math.cos(a) * P.rx * q, z = P.z + Math.sin(a) * P.rz * q, need = md - relax * 0.2;
          if (swampDepth(x, z) < need || inStillPond(x, z, 5) || avoid.some((s) => Math.hypot(x - s.x, z - s.z) < 30) || homes.some((o) => Math.hypot(x - o[0], z - o[1]) < 25)) continue;
          got = [x, z, need];
        }
        if (!got) continue;
        homes.push(got);
        const c = this._make("sarco", A.sarco, got[0], got[1], ctx);
        c._home = [got[0], got[1]]; c._minD = Math.max(0.3, got[2] * 0.8); c._y = this._sarcoY(c, 1); c.group.position.y = c._y;
        this._sarcos.push(c);
      } }
  }
  _rx(r) { const B = swampBounds(); return B.x0 + r() * (B.x1 - B.x0); }
  _rz(r) { const B = swampBounds(); return B.z0 + r() * (B.z1 - B.z0); }
  _spotOk(x, z, o) {
    const S = SW(), H = S.labHill;
    if (!inSwamp(x, z) || Math.hypot(x - H.x, z - H.z) < H.r + 30 || inStillPond(x, z, 15) || inLabTrench(x, z, 12)) return false;
    const dp = swampDepth(x, z); if (dp < o.dMin || dp > o.dMax) return false;
    const gate = this._sw.spot("sw_gate"); if (gate && Math.hypot(x - gate.x, z - gate.z) < o.gate) return false;
    for (const q of o.got) if (Math.hypot(x - q[0], z - q[1]) < o.apart) return false;
    return swampEdgeDist(x, z) >= o.edge && this._clearAt(x, z, o.clear);
  }
  _herdSpot(x, z) {
    const H = SW().labHill;
    if (!inSwamp(x, z) || swampDepth(x, z) > -0.2 || Math.hypot(x - H.x, z - H.z) < H.r + 20 || inStillPond(x, z, 12) || inLabTrench(x, z, 10)) return false;
    return swampEdgeDist(x, z) > 30 && this._clearAt(x, z, 1.5);
  }
  // the places they walk between (rolled once, with the swamp's dice): anywhere wadeable, the banks, the lagoon's shallows
  _points() {
    if (this._pts) return this._pts;
    const S = SW(), H = S.labHill, r = this._sw.dice(0x5a99ca), roam = [], bank = [];
    for (let i = 0; i < 2400 && (roam.length < 140 || bank.length < 90); i++) {
      const x = this._rx(r), z = this._rz(r);
      if (!inSwamp(x, z) || Math.hypot(x - H.x, z - H.z) < H.r + 12 || inStillPond(x, z, 10) || inLabTrench(x, z, 12) || swampEdgeDist(x, z) < 25) continue;
      const d = swampDepth(x, z);
      if (d < 0.8 && roam.length < 140) roam.push([x, z]);
      if (d > -0.8 && d < 0.3 && bank.length < 90) bank.push([x, z]);
    }
    const Lg = S.pools.find((p) => p.id === "lagoon"), dock = this._sw.spot("sw_docks"), fish = [];
    if (Lg) for (let k = 0; k < 24; k++) {   // out from the lagoon's middle until the water is knee-deep for a sail-back
      const a = (k / 24) * TAU;
      for (let t = 0.3; t < 1.3; t += 0.02) {
        const x = Lg.x + Math.cos(a) * Lg.rx * t, z = Lg.z + Math.sin(a) * Lg.rz * t, d = swampDepth(x, z);
        if (d > 0.4 && d < 1.0) { if (!dock || Math.hypot(x - dock.x, z - dock.z) > 25) fish.push([x, z, Math.atan2(Lg.x - x, Lg.z - z)]); break; }
      }
    }
    /* update 100: the dice are drawn exactly as before; afterwards the places within a body's width of a trunk are left out */
    const open = (q) => { for (const t of this._g.world.treesNear(q[0], q[1])) if (Math.hypot(t.x - q[0], t.z - q[1]) < t.r + 3.2) return false; return true; };
    const roam2 = roam.filter(open), bank2 = bank.filter(open);
    return (this._pts = { roam: roam2.length >= 30 ? roam2 : roam, bank: bank2.length >= 20 ? bank2 : bank, fish });
  }
  // one beast: a Creature on a borrowed walk, its own numbers, its own brain, and the rules that hand every blow to this file
  _make(kind, asset, x, z, ctx) {
    const g = this._g, type = TYPE[kind], cfg = kind === "spino" ? { ...CFG.spino, ...CFG.swspino } : CFG[type];
    const c = new Creature(type, asset || null, x, z, ctx, { rig: RIG[kind] });
    c.cfg = cfg; c.hp = cfg.hp || Infinity; c.maxHp = c.hp; c.swampBeast = true;
    c.group.rotation.order = "YXZ";   // the lunge pitches the body about its own sideways axis
    c._kind = kind; c._k = this._all.length; c._D = this._dimsOf(kind, asset, cfg);
    c._yo = kind === "spino" ? (CFG.modelYaw.spino || 0) : (CFG.modelYaw[type] || 0);
    c._st = kind === "sarco" ? "lurk" : "roam"; c._stT = 0; c._chasing = false; c._tx = undefined; c._tz = undefined; c._idle = 1 + (c._k % 4);
    c._go = false; c._gx = x; c._gz = z; c._spd = 0; c._turn = 3.4; c._pitchT = 0; c._lookOn = false; c._look = 0; c._dip = 0; c._dipT = 0;
    c._chkT = 3; c._cx0 = x; c._cz0 = z; c._stuck = 0; c._lastIn = [x, z]; c._wet = [x, z]; c._liT = 0; c._mT = (c._k % 5) * 0.1; c._bT = 0;
    c._safeT = 0; c._losT = 0; c._trT = 0; c._ct = 0; c._grT = 0; c._jx = 0; c._jz = 0; c._up = false; c._alert = false;
    c._fullT = 0; c._limpT = 0; c._fightCd = 0; c._cool = 0; c._fishing = false; c._fs = null; c._drop = null; c._prey = null; c._huntLabel = null; c._y = NaN; c._d = 1e9;
    c._qHold = null; c._qCool = 0; c._thru = 0; c._blk = 0;   /* update 100 */
    c._v = 0; c._br = 0; c._gs = 0; c._walk = false; c._ls = null; c._lsM = false; c._lsT = 0;   // update 99: its own speed of the last step (Creature.update zeroes c.speed before the brain runs), its breath, its gait's speed, walking on with its herd
    c.group.position.set(x, swampGround(x, z), z); c.group.rotation.y = c.yaw + c._yo;
    if (kind === "spino" && c.rigged) this._brownen(c);
    c._ai = (dt) => this._tick(c, dt);
    c._onHit = (dmg, game, weapon) => this._hit(c, dmg, weapon);
    c._onSpear = (game, head) => this._spear(c, head);
    c._spearAt = (P) => this._spearAt(c, P);
    c._meleeAt = (px, pz, py, fx, fz, range, arcCos) => this._meleeAt(c, px, pz, py, fx, fz, range, arcCos);
    g.creatures.push(c); this._all.push(c);
    return c;
  }
  // its body, measured from the model: half its length, half its width, its height, and where its head is
  _dimsOf(kind, asset, cfg) {
    if (this._dims[kind]) return this._dims[kind];
    let sx = cfg.height * 0.5, sy = cfg.height, sz = cfg.height * 2.5;
    if (asset && asset.model) { const s = new THREE.Box3().setFromObject(asset.model).getSize(new THREE.Vector3()); if (s.y > 0.1) { sx = s.x; sy = s.y; sz = s.z; } }
    const hl = sz / 2;
    return (this._dims[kind] = { hl, hw: Math.max(0.35, sx * 0.36), h: sy, headF: hl * 0.84, headY: sy * HEAD_Y[kind], headR: CFG.spear.headR || 1.15 });
  }
  // the two sail-backs wear their own brown (a copy of the guardian's material - the ruins' spino keeps its own)
  _brownen(c) {
    if (!this._brown) {
      let base = null; c.body.traverse((o) => { if (o.isMesh && !base) base = Array.isArray(o.material) ? o.material[0] : o.material; });
      if (!base) return;
      const m = base.clone();
      m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n\tdiffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))) * vec3(1.35, 0.95, 0.62), 0.85);"); };
      m.customProgramCacheKey = () => "swSpinoBrown99";
      this._brown = m;
    }
    c.body.traverse((o) => { if (o.isMesh) o.material = this._brown; });
  }

  // ================================================================ the hit tests main.js and player.js ask (a long body, not a post)
  // a thrown spear or an arrow at P: 2 = the skull, 1 = the body, 0 = a miss
  _spearAt(c, P) {
    if (c.dead) return 0;
    const D = c._D, dx = P.x - c.pos.x, dz = P.z - c.pos.z;
    if (Math.abs(dx) > D.hl + 2 || Math.abs(dz) > D.hl + 2) return 0;
    const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), gy = c.group.position.y;
    const hx = c.pos.x + sy * D.headF, hz = c.pos.z + cy * D.headF, hy = gy + D.headY;
    if ((P.x - hx) ** 2 + (P.y - hy) ** 2 + (P.z - hz) ** 2 < D.headR * D.headR) return 2;
    const f = dx * sy + dz * cy, s = dx * cy - dz * sy;
    if (Math.abs(f) > D.hl * 0.92 || Math.abs(s) > D.hw + 0.15) return 0;
    return P.y > gy + D.h * 0.08 && P.y < gy + D.h * (f < -D.hl * 0.35 ? 0.55 : 0.95) ? 1 : 0;   // the tail rides lower
  }
  // a blow by hand: anywhere along its length within reach, in front of you
  _meleeAt(c, px, pz, py, fx, fz, range, arcCos) {
    if (c.dead) return false;
    const D = c._D, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), f = clamp((px - c.pos.x) * sy + (pz - c.pos.z) * cy, -D.hl * 0.9, D.hl * 0.9);
    const vx = c.pos.x + sy * f - px, vz = c.pos.z + cy * f - pz, dd = Math.hypot(vx, vz), gy = c.group.position.y;
    if (dd - D.hw > range || py > gy + D.h + 1.5 || py < gy - 2.6) return false;
    return (vx * fx + vz * fz) / (dd || 1) >= (dd < D.hw + 0.6 ? 0 : arcCos);   // update 99: touching it widens the cone to your front half, never behind you
  }

  // ================================================================ blows, spears, deaths
  _hit(c, dmg, weapon) {
    const g = this._g, S = SS();
    if (c.dead) return;
    const arrow = weapon === "arrow" || weapon === "silver_arrow";
    g.audio.sHit();
    if (c._kind === "spino") { this._provoke(c); g.ui.toast(arrow ? STR.arrowImmune : STR.knifeUseless); return; }   // the hit's line after the spotted line, so it is the one you read
    if (c._kind === "bary") { g.ui.toast(arrow ? STR.arrowImmune : (S.baryMelee || "Your blade barely scratches it. Only a thrown spear goes deep enough.")); this._provoke(c); return; }
    if (c._kind === "edmonto") { this._herdAnger(c._herd, false); return; }
    const T = c.cfg.hitDmg || {}, v = T[weapon || "fists"];   // the lagoon giant: every blow counts, and it takes many
    c.hp -= v !== undefined ? v : (T.default || 20);
    g.huntTarget = c; c._huntLabel = S.huntSarco || "SARCOSUCHUS";
    if (c.hp <= 0) { this._kill(c); return; }
    this._sarcoHurt(c);
  }
  // a thrown spear: the T-Rex hunt's rule (its damage, the skull three times, the bleeding, the fury) for the hook-claw and the
  // lagoon giant; it snaps on a sail-back; a broadbill's herd charges
  _spear(c, head) {
    const g = this._g, SP = CFG.spear, S = SS();
    if (c.dead) return;
    g.audio.sHit();
    if (c._kind === "spino") { this._snap(c); c.roarT = 0; this._provoke(c); g.ui.toast(STR.spearImmune); return; }   // the snap's line after the spotted line
    if (c._kind === "edmonto") { this._herdAnger(c._herd, false); return; }
    c.hp -= SP.dmg * (g.spearMult || 1) * (head ? SP.headMult : 1);
    c.bleedT = SP.bleedTime;
    g.ui.toast(head ? STR.spearHead : STR.spearHit);
    g.huntTarget = c; c._huntLabel = c._kind === "bary" ? (S.huntBary || "BARYONYX") : (S.huntSarco || "SARCOSUCHUS");
    if (c.hp <= 0) { this._kill(c); return; }
    g.ui.shake(1.2);
    if (c._kind === "sarco") { this._sarcoHurt(c); return; }
    if (c._st !== "fight") { c._limpT = 0; if (c._st === "chase") c.loseT = 0; else { c.roarT = 0; this._engage(c); } }
    if (!c.enraged && c.hp <= c.maxHp * CFG.trexHunt.enrageFrac) { c.enraged = true; g.ui.toast(STR.trexEnraged); g.ui.shake(1.6); }
  }
  _provoke(c) { if (c.dead || c._st === "fight") return; if (c._st === "chase") c.loseT = 0; else this._engage(c); }
  // update 99: the spear SNAPS on a sail-back (as on the ruins' guardian): main.js has just laid it down at the beast's side - take it away
  _snap(c) {
    const g = this._g, k = g.spearKind || "spear", d = g.drops[g.drops.length - 1];
    if (k === "amber_spear_ench" || !d || d.id !== k) return;
    const D = c._D, dx = d.pos.x - c.pos.x, dz = d.pos.z - c.pos.z, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
    if (Math.abs(dx * sy + dz * cy) > D.hl + 3 || Math.abs(dx * cy - dz * sy) > D.hw + 3) return;
    d.dispose(g.scene); g.drops.pop();
  }
  _sarcoHurt(c) {
    if (c.dead || c._st === "fight" || c._st === "lunge") return;
    const g = this._g, p = g.player, D = c._D, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
    const dh = Math.hypot(p.pos.x - (c.pos.x + sy * D.headF), p.pos.z - (c.pos.z + cy * D.headF));
    if (g.audio.buf.sarcoHiss) g.audio.play3d("sarcoHiss", c._d, this._pan(c.pos.x, c.pos.z), 50, 1);
    if (dh < c.cfg.lungeR + 3) this._lunge(c, c._d);
    else { c._st = "retreat"; c._stT = 0; c._cool = 6; c._prey = null; }
  }
  // dead: the drops on dry ground (the lagoon giant's hide washes up on the nearest bank), back at its place after a while
  _kill(c) {
    const g = this._g, S = SS();
    if (c.dead) return;
    c.dead = true; c.state = "dead"; c.stateT = 0; c.hp = 0; c.bleedT = 0; c._st = "dead"; c._chasing = false; c.lungeT = 0;
    c.group.scale.set(1, 1, 1); c.group.rotation.x = 0; c._v = 0; c._gs = 0;   // update 99: it stops breathing; it falls from where it stood
    c.respawnT = c.cfg.respawn || CFG.respawnTime || 300;
    if (this._fight && (this._fight.b === c || this._fight.s === c)) this._fightEnd(true);
    if (g.huntTarget === c) g.huntTarget = null;
    let ax = c.pos.x, az = c.pos.z;
    if (c._kind === "sarco" || swampDepth(ax, az) > 0.3) [ax, az] = this._shore(ax, az);
    const ay = inSwamp(ax, az) ? swampGround(ax, az) : g.world.groundHeight(ax, az, c.group.position.y + 1.5);
    for (const [id, n] of c.cfg.drops || []) g.spawnDrop(id, n, ax, az, ay);
    this._sw.toast(c._kind === "sarco" ? (S.sarcoSlain || "The Sarcosuchus rolls over and goes still. Its hide drifts to the bank.")
      : (S.baryonyxSlain || "The Baryonyx crashes down into the mud and does not get up."));
    g.ui.shake(2); g.audio.play3d("thud", c._d, this._pan(c.pos.x, c.pos.z), 80, 1);
  }
  _shore(x, z) {
    for (const lim of [0, 0.5]) for (let r = 2; r <= 30; r += 2) for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (swampDepth(px, pz) < lim && inSwamp(px, pz)) return [px, pz];
    }
    return [x, z];
  }
  // Creature.respawn() set it back at its place: its own state starts fresh too
  _revive(c) {
    c._st = c._kind === "sarco" ? "lurk" : "roam"; c._stT = 0; c._chasing = false; c.state = "wander"; c.lungeT = 0; c.enraged = false;
    c._tx = undefined; c._idle = 3; c._stuck = 0; c._fullT = 0; c._limpT = 0; c._fightCd = 0; c._cool = 0; c._huntLabel = null; c._drop = null; c._prey = null;
    c._lastIn = [c.pos.x, c.pos.z]; c._wet = [c.pos.x, c.pos.z]; c._y = NaN;
    c.group.rotation.x = 0; c.group.rotation.z = 0;
  }

  // ================================================================ every frame, each beast (Creature.update hands over to here)
  _tick(c, dt) {
    if (!swampOn() || !this._ready) return;
    const p = this._g.player;
    if (c._st === "dead") this._revive(c);
    const d = Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z);
    c._d = d;
    if (c.bleedT > 0) { c.bleedT -= dt; c.hp -= (CFG.spear.bleedDps || 4) * dt; if (c.hp <= 0) { this._kill(c); return; } }
    c.atkT -= dt; c.roarT -= dt; c._trT -= dt;
    const act = d < LC().farR || c._chasing || c._st === "fight";
    c._go = false; c._spd = 0; c._pitchT = 0; c._lookOn = false; c._dipT = 0;
    if (c._qCool > 0) c._qCool -= dt;
    if (c._qHold) { this._heldTick(c, dt); if (!c.dead) this._body(c, dt, true); return; }   /* update 100: the great Quetzalcoatlus is on it */
    if (c._kind === "spino") this._spinoAI(c, dt, d, act);
    else if (c._kind === "bary") this._baryAI(c, dt, d, act);
    else if (c._kind === "edmonto") this._edmontoAI(c, dt, d, act);
    else this._sarcoAI(c, dt, c._qCool > 0 ? 999 : d, act);
    if (!c.dead) this._body(c, dt, act);
  }
  // ---------------------------------------------------------------- update 100: the Quetzalcoatlus and the swamp's beasts
  // the beast that is after you right now (nearest first), or null
  attacker() {
    let best = null, bd = 90;
    for (const c of this._all) {
      if (c.dead || c._qHold || c._d >= bd) continue;
      if (c._chasing || c._st === "lunge" || (c._kind === "edmonto" && c._herd && c._herd.mode === "charge")) { bd = c._d; best = c; }
    }
    return best;
  }
  // the great one sets upon it: it lets you be, turns on the bird and stands its ground for t seconds
  hold(c, x, z, t) {
    if (!c || c.dead) return;
    if (this._fight && (this._fight.b === c || this._fight.s === c)) this._fightEnd(true);
    if (this._fisher === c) this._stopFish(c);
    if (c._kind === "edmonto" && c._herd && c._herd.mode === "charge") this._herdCalm(c._herd);
    c._qHold = { x, z, t }; c._chasing = false; c.state = "wander"; c.loseT = 0; c._alert = false;
    if (this._g.huntTarget === c) this._g.huntTarget = null;
  }
  _heldTick(c, dt) {
    const h = c._qHold;
    if ((h.t -= dt) <= 0) { this.release(c, h.x, h.z); return; }
    this._aim(c, h.x, h.z, 0, 2.6); c._pitchT = 0.08;
  }
  // the bird's beak lands: it flinches and cries out
  struck(c) {
    if (!c || c.dead) return;
    c.lungeT = 0.4;
    const A = this._g.audio, k = c._kind === "spino" ? (A.buf.spinoCry ? "spinoCry" : "roar") : c._kind === "bary" ? "baryRoar" : c._kind === "sarco" ? "sarcoHiss" : "edmontoAlarm";
    if (A.buf[k]) A.play3d(k, c._d, this._pan(c.pos.x, c.pos.z), 110, 0.9);
  }
  // driven off: it has had enough of you for a while and walks away from where the bird stood
  release(c, x, z) {
    if (!c) return;
    c._qHold = null; c._qCool = 45;
    if (c.dead) return;
    if (c._kind === "sarco") { c._st = "retreat"; c._stT = 0; c._cool = 20; c._prey = null; return; }
    if (c._kind === "edmonto") return;
    this._calm(c);
    const dx = c.pos.x - x, dz = c.pos.z - z, dd = Math.hypot(dx, dz) || 1;
    c._tx = c.pos.x + (dx / dd) * 60; c._tz = c.pos.z + (dz / dd) * 60; c._idle = 0;
  }
  _aim(c, x, z, spd, turn = 3.4) { c._gx = x; c._gz = z; c._spd = spd; c._turn = turn; c._go = true; }
  // the body: far from you a straight walk with no bones and no walls (nobody is there to see it); near you real steps through the
  // water and the mud, round trees and walls, the legs and neck driven, the head turned to you
  _body(c, dt, act) {
    const ox0 = c.pos.x, oz0 = c.pos.z, oy0 = c.yaw;
    if (!act) {
      c._v = 0;
      if (c._go && c._spd > 0) {
        const dx = c._gx - c.pos.x, dz = c._gz - c.pos.z, dd = Math.hypot(dx, dz);
        if (dd > 0.3) {
          const st = Math.min(dd, c._spd * dt), nx = c.pos.x + (dx / dd) * st, nz = c.pos.z + (dz / dd) * st;
          // update 99: no bones and no walls out here, but the swamp's own rules hold (the lab, the ice, too deep, the lagoon giant's leash)
          if (this._okStep(c, c.pos.x, c.pos.z, nx, nz)) { c.pos.x = nx; c.pos.z = nz; c.yaw = Math.atan2(dx, dz); c._v = st / Math.max(dt, 1e-4); }
          else c._stuck = Math.min(12, c._stuck + 6);
        }
      }
      if (c._kind !== "sarco") { this._treeOut(c, dt, ox0, oz0, oy0); if (c._go && c._spd > 0.6 && c.pos.x === ox0 && c.pos.z === oz0) c._stuck = Math.min(12, c._stuck + dt * 2); }   /* update 100: no tree through a body, out here too; held between two trunks it chooses another way */
      c.speed = 0;
      c.group.position.set(c.pos.x, c._kind === "sarco" ? this._sarcoY(c, 1) : swampGround(c.pos.x, c.pos.z), c.pos.z);
      c.group.rotation.y = c.yaw + c._yo; c.group.rotation.x = 0;
      return;
    }
    if (c._go) this._move(c, c._gx, c._gz, c._spd, dt, c._turn);
    if (c._kind !== "sarco") { const pu = this._treeOut(c, dt, ox0, oz0, oy0), mv = Math.hypot(c.pos.x - ox0, c.pos.z - oz0) / Math.max(dt, 1e-4); c.speed = Math.min(Math.max(c.speed, pu > 0 ? mv : 0), mv + 0.01); }   /* update 100: its speed is what it really covered, a sidestep round a trunk included */
    c._v = c.speed;   // update 99: what this step really covered (the steps' sounds and the trample read it next frame)
    if ((c._chkT -= dt) <= 0) {   // not getting anywhere?
      c._chkT = 3;
      const moved = Math.hypot(c.pos.x - c._cx0, c.pos.z - c._cz0);
      c._stuck = c._go && c._spd > 0.6 && moved < 1.2 ? c._stuck + 3 : 0;
      c._cx0 = c.pos.x; c._cz0 = c.pos.z;
    }
    const y = c._kind === "sarco" ? this._sarcoY(c, dt) : inSwamp(c.pos.x, c.pos.z) ? swampGround(c.pos.x, c.pos.z) : this._g.world.groundHeight(c.pos.x, c.pos.z, c.group.position.y + 1.6);
    c.group.position.set(c.pos.x, y, c.pos.z);
    c.group.rotation.y = c.yaw + c._yo;
    const rig = c.rigged && c.rigged.userData.rig;
    if (rig) {
      c._gs += (c.speed - c._gs) * Math.min(1, dt * 6);   // update 99: the gait follows the speed smoothly - a step, a stop, a step never flails the legs
      const gsp = c._gs * GAIT[c._kind];
      driveCreature(c.rigged, gsp, dt, c._kind === "spino" ? 0 : c._pitchT, 0);
      this._settle(c, rig, dt, gsp > 0.15);
      if (c._kind === "sarco") {   // update 99: the croc plan's leg bones own half of this long body; it swims with its body and tail, the legs barely paddle
        for (const b of rig.legs) b.rotation.x *= 0.25;
        c.group.rotation.y += Math.sin(rig.phase) * 0.05 * Math.min(1, gsp * 2);
      }
      this._look(c, rig, dt);
    } else if (c.speed > 0.2) c.group.position.y += Math.abs(Math.sin(c.phase * 5)) * c.cfg.height * 0.03;
    if (c.lungeT > 0) { c.lungeT -= dt; c.group.rotation.x = LUNGE[c._kind] * Math.sin((1 - c.lungeT / 0.4) * Math.PI); } else c.group.rotation.x = 0;
    // update 99: standing, it breathes - the chest rises and widens a little, slowly (walking, the gait carries it)
    c._br += ((c._v < 0.15 ? 1 : 0) - c._br) * Math.min(1, dt * 2);
    if (c._br > 0.01) { const b = Math.sin(this._t * (c._kind === "sarco" ? 0.9 : 1.6) + c._k * 1.7) * 0.016 * c._br; c.group.scale.set(1 + b * 0.6, 1 + b, 1); }
    else if (c.group.scale.y !== 1) c.group.scale.set(1, 1, 1);
  }
  // update 100: NO TREE THROUGH A BODY. A step's own collision is one small circle at the hips: the chest, neck and tail of a
  // fourteen-metre animal passed straight through a trunk, and far from you it walked with no collision at all, so it could
  // come to rest with a tree inside it. Four circles along its spine are tested now: a step that drives any of them (further)
  // into a trunk is not taken, and the body sidesteps round the trunk instead (its legs step while it does). ox, oz: where it
  // stood before this frame's step.
  _treeProbe(c, x, z, yaw, hunt) {
    const D = c._D, w = this._g.world, sy = Math.sin(yaw), cy = Math.cos(yaw), o = this._tp || (this._tp = [0, 0, 0, 0]);
    let push = 0, deep = 0, rx = 0, rz = 0;
    for (const [f, k] of (hunt ? TREE_H : TREE_F)) {
      const sx = x + sy * D.hl * f, sz = z + cy * D.hl * f, R = D.hw * k;
      for (const t of w.treesNear(sx, sz)) {
        const dx = sx - t.x, dz = sz - t.z, rr2 = R + t.r, d2 = dx * dx + dz * dz;
        if (d2 >= rr2 * rr2) continue;
        const d = Math.sqrt(d2), dp = rr2 - d; if (dp > deep) deep = dp;
        if (d > 1e-4) { rx += (dx / d) * dp; rz += (dz / d) * dp; }
        const lon = dx * sy + dz * cy, lat = dx * cy - dz * sy;   /* the trunk lies -lon along the body, -lat to its side */
        push += (lat !== 0 ? Math.sign(lat) : (c._k & 1 ? 1 : -1)) * (Math.sqrt(Math.max(0, rr2 * rr2 - lon * lon)) - Math.abs(lat));
      }
    }
    o[0] = push; o[1] = deep; o[2] = rx; o[3] = rz; return o;
  }
  _treeOut(c, dt, ox, oz, oyaw) {
    // hunting you (a chase, a lunge, a charging or stampeding herd) it shoulders between the trunks: only its trunk and hips are
    // tested, slimmer; and held up for more than a second it breaks through, as it always did - no grove is a safe place
    const hunt = c._chasing || c._st === "lunge" || (c._herd && (c._herd.mode === "charge" || c._herd.mode === "stampede"));
    if (hunt) {
      if (c._thru > 0) { c._thru -= dt; return 0; }
    } else { c._thru = 0; c._blk = 0; }
    let o = this._treeProbe(c, c.pos.x, c.pos.z, c.yaw, hunt);
    if (o[1] <= 0) { if (hunt && c._blk > 0) c._blk = Math.max(0, c._blk - dt * 0.5); return 0; }
    const push = o[0], deep = o[1], rx = o[2], rz = o[3], sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
    if (hunt && (c._blk = (c._blk || 0) + dt) > 1.0) { c._blk = 0; c._thru = 1.6; return 0; }
    // the step or the turn it just made drove a part of it (further) into a trunk: it is not made
    if (c.pos.x !== ox || c.pos.z !== oz || c.yaw !== oyaw) { o = this._treeProbe(c, ox, oz, oyaw, hunt); if (o[1] < deep - 1e-4) { c.pos.x = ox; c.pos.z = oz; if (!hunt) c.yaw = oyaw; } }
    const lim = Math.max(1.4, c._spd || 0, c.cfg.speed || 2) * 1.25 * dt, bx = c.pos.x, bz = c.pos.z;
    // it sidesteps round the trunk; held between two, or with no room to its side, it backs straight out of them
    if (Math.abs(push) > 0.02) { const s = clamp(push, -lim, lim), nx = bx + cy * s, nz = bz - sy * s; if (this._okStep(c, bx, bz, nx, nz)) { c.pos.x = nx; c.pos.z = nz; return Math.abs(s); } }
    const rl = Math.hypot(rx, rz);
    if (rl > 0.02) { const s = Math.min(lim, deep), nx = bx + (rx / rl) * s, nz = bz + (rz / rl) * s; if (this._okStep(c, bx, bz, nx, nz)) { c.pos.x = nx; c.pos.z = nz; return s; } }
    return 0;
  }
  // update 99: when it stops or sets off, driveCreature changes the pose in one frame (legs mid-stride drop to rest, the tail's
  // sway changes beat); for a third of a second this blends from the pose it had to the new one
  _settle(c, rig, dt, mov) {
    const L = rig.legs, K = rig.knees, A = rig.ankles, n = L.length, T = n * 4;
    let s = c._ls;
    if (!s) { s = c._ls = new Float32Array(T + 4); c._lsM = mov; c._lsT = 0; this._grab(rig, s); return; }
    if (mov !== c._lsM) { c._lsM = mov; c._lsT = 0.35; }
    if (c._lsT <= 0) { this._grab(rig, s); return; }
    c._lsT -= dt;
    const k = Math.min(1, dt * 10), e = (i, v) => (s[i] += (v - s[i]) * k);
    for (let i = 0; i < n; i++) {
      const o = i * 4, lb = K ? K[i] : L[i];
      L[i].rotation.x = e(o, L[i].rotation.x);
      if (K) K[i].rotation.x = e(o + 1, K[i].rotation.x);
      lb.position.y = e(o + 2, lb.position.y);
      if (A) A[i].rotation.x = e(o + 3, A[i].rotation.x);
    }
    rig.head.rotation.x = e(T, rig.head.rotation.x);
    if (rig.tail) rig.tail.rotation.y = e(T + 1, rig.tail.rotation.y);
    if (rig.tail2) { rig.tail2.rotation.y = e(T + 2, rig.tail2.rotation.y); rig.tail2.rotation.x = e(T + 3, rig.tail2.rotation.x); }
  }
  _grab(rig, s) {
    const L = rig.legs, K = rig.knees, A = rig.ankles, T = L.length * 4;
    for (let i = 0; i < L.length; i++) { const o = i * 4; s[o] = L[i].rotation.x; s[o + 1] = K ? K[i].rotation.x : 0; s[o + 2] = (K ? K[i] : L[i]).position.y; s[o + 3] = A ? A[i].rotation.x : 0; }
    s[T] = rig.head.rotation.x; s[T + 1] = rig.tail ? rig.tail.rotation.y : 0; s[T + 2] = rig.tail2 ? rig.tail2.rotation.y : 0; s[T + 3] = rig.tail2 ? rig.tail2.rotation.x : 0;
  }
  _look(c, rig, dt) {
    let want = 0;
    if (c._lookOn) { const p = this._g.player; want = clamp(normYaw(Math.atan2(p.pos.x - c.pos.x, p.pos.z - c.pos.z) - c.yaw), -0.6, 0.6); }
    else if (c._br > 0.3) want = Math.sin(this._t * 0.31 + c._k * 2.1) * Math.max(0, Math.sin(this._t * 0.13 + c._k)) * (c._kind === "sarco" ? 0.2 : 0.45) * c._br;   // update 99: standing, it looks about now and then
    c._look += (want - c._look) * Math.min(1, dt * 3);
    c._dip += (c._dipT - c._dip) * Math.min(1, dt * 3);
    if (c._kind === "spino") {   // its plan is turned round: the "tail" bones carry its neck and head (a negative pitch lowers them)
      if (rig.tail) { rig.tail.rotation.y += c._look * 0.5; rig.tail.rotation.x = -c._dip; }
      if (rig.tail2) rig.tail2.rotation.y += c._look * 0.5;
    } else if (rig.head) rig.head.rotation.y += c._look;
  }
  // a step: slowed by the water and the mud exactly as you are (Swamp.slow), never deeper than it wades, never into the lab or onto
  // the ice; the lagoon giant never more than a few metres out of the water
  _move(c, tx, tz, spd, dt, turn) {
    const ox = c.pos.x, oz = c.pos.z;
    const k = spd > 0 ? this._sw.slow(ox, oz, c.group.position.y) : 1;
    c.moveToward(tx, tz, spd * k, dt, turn);
    if (this._okStep(c, ox, oz, c.pos.x, c.pos.z)) return;
    const nx = c.pos.x, nz = c.pos.z;
    if (this._okStep(c, ox, oz, nx, oz)) c.pos.z = oz;
    else if (this._okStep(c, ox, oz, ox, nz)) c.pos.x = ox;
    else { c.pos.x = ox; c.pos.z = oz; }
    c.speed = Math.min(c.speed, Math.hypot(c.pos.x - ox, c.pos.z - oz) / Math.max(dt, 1e-4));
  }
  _okStep(c, ox, oz, nx, nz) {
    if (!c._chasing && !inSwamp(nx, nz) && inSwamp(ox, oz)) return false;   // update 99: not chasing you, it never steps out over the line
    if ((inLabRect(nx, nz, 1.5) || inLabTrench(nx, nz, 1.5)) && !(inLabRect(ox, oz, 1.5) || inLabTrench(ox, oz, 1.5))) return false;
    if (inStillPond(nx, nz, 1.5) && !inStillPond(ox, oz, 1.5)) return false;
    const dn = swampDepth(nx, nz);
    if (c._kind === "sarco") {
      if (dn > 0.25) return true;
      const lim = c._st === "lunge" || c._st === "fight" ? c.cfg.lungeLeash : c.cfg.leash, w = c._wet, dN = Math.hypot(nx - w[0], nz - w[1]);
      return dN <= lim || dN < Math.hypot(ox - w[0], oz - w[1]);
    }
    return dn <= c.cfg.wadeMax || dn < swampDepth(ox, oz);
  }

  // ---------------------------------------------------------------- shared habits
  // walk to a place, stand a while, walk on (true when it has just arrived)
  _roam(c, dt, pts, spd) {
    if (c._idle > 0) { c._idle -= dt; return false; }
    if (c._tx === undefined) { const t = this._pick(pts, c); c._tx = t[0]; c._tz = t[1]; c._stuck = 0; }
    if (Math.hypot(c._tx - c.pos.x, c._tz - c.pos.z) < 3 || c._stuck >= 6) { c._tx = undefined; c._stuck = 0; c._idle = rr(4, 12); return true; }
    this._aim(c, c._tx, c._tz, spd, 2.2);
    return false;
  }
  _pick(pts, c) {
    if (!pts || !pts.length) return [c.spawn.x, c.spawn.z];
    let q = pts[0];
    for (let k = 0; k < 8; k++) { q = pts[Math.floor(Math.random() * pts.length)]; const dd = Math.hypot(q[0] - c.pos.x, q[1] - c.pos.z); if (dd > 40 && dd < 260) break; }
    return q;
  }
  _playerSafe() {
    const g = this._g;
    if (this._sfT !== g.time) { this._sfT = g.time; const p = g.player; this._sfV = !!g.world.isSafe(p.pos.x, p.pos.z, p.pos.y); }
    return this._sfV;
  }
  // the ruins guardian's senses: it hears you (your noise times its ear) or sees you (a clear line within its sight)
  _detect(c, d) {
    const g = this._g, p = g.player, S = c.cfg;
    if (p.dead || d > 130 || this._playerSafe() || c._qCool > 0) return false;   /* update 100: driven off by the great Quetzalcoatlus, it leaves you be for a while */
    if (c._alert) return true;
    const nr = p.noiseRadius() * (S.noiseMult || 1), sr = S.sightR * (p.sightMult || 1);
    if (d > nr && d > sr) return false;
    const los = !c.losCached(g.world, p);
    return (d < nr && (los || d < nr * 0.5)) || (d < sr && los);
  }
  _engage(c, quiet) {
    if (c.dead || c._st === "fight") return;
    const g = this._g, was = c._st === "chase";
    if (this._fisher === c) this._fisher = null;
    c._st = "chase"; c._stT = 0; c.state = "chase"; c._chasing = true; c._alert = false; c._fishing = false; c._fs = null; c._drop = null;
    c.loseT = 0; c._safeT = 0; c._losT = 0; c._stuck = 0;
    if (was || quiet || c.roarT > 0) return;
    c.roarT = c.cfg.roarCd || 7;
    const spino = c._kind === "spino", k = spino ? (g.audio.buf.spinoCry ? "spinoCry" : "roar") : (g.audio.buf.baryRoar ? "baryRoar" : "roar");
    g.audio.play3d(k, c._d, this._pan(c.pos.x, c.pos.z), 90, 1);
    if (spino) { this._say("spot", SS().swSpinoSpotted || "A brown sail turns your way. RUN.", 20); g.ui.shake(1.6); } else g.ui.shake(1);
  }
  // the T-Rex's chase: at you until you are safe, out of reach too long, or too far past the swamp's line; the head bites
  _chase(c, dt, d) {
    const g = this._g, p = g.player, S = c.cfg, D = c._D;
    if (p.dead) { this._calm(c); return; }
    if (!inSwamp(c.pos.x, c.pos.z)) { if (swampEdgeDist(c.pos.x, c.pos.z) < -((S.leashOut || 40) - 3)) { this._calm(c); return; } }
    else if ((c._liT -= dt) <= 0) { c._liT = 0.5; c._lastIn[0] = c.pos.x; c._lastIn[1] = c.pos.z; }
    if (this._playerSafe()) {   // the lab and every safe room hold: it waits a moment, then gives up
      c._safeT += dt;
      if (c._safeT > 2.5) { this._calm(c); if (d < 70) this._sw.toast(STR.trexLost); return; }
      this._aim(c, p.pos.x + (c.pos.x - p.pos.x) * 0.4, p.pos.z + (c.pos.z - p.pos.z) * 0.4, S.speed, 3.4);
      return;
    }
    c._safeT = 0;
    c.loseT = d > S.loseDist ? c.loseT + dt : 0;
    if (c.loseT > S.loseTime || c._stuck >= 12) { this._calm(c); if (d < 70) this._sw.toast(STR.trexLost); return; }
    if (c._kind === "bary") {   // a hook-claw hunts by eye: out of sight too long, it goes back to its nose
      c._losT = c.losCached(g.world, p) ? c._losT + dt : 0;
      if (c._losT > S.losLose) { this._calm(c); if (this._meat && inSwamp(c.pos.x, c.pos.z)) { c._st = "smell"; c._sniffT = 0; } return; }
    }
    const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), dh = Math.hypot(p.pos.x - (c.pos.x + sy * D.headF), p.pos.z - (c.pos.z + cy * D.headF));
    const off = Math.abs(normYaw(Math.atan2(p.pos.x - c.pos.x, p.pos.z - c.pos.z) - c.yaw));
    let sp = S.chaseSpeed * (c.enraged ? CFG.trexHunt.enrageSpeedMult : 1);
    if (dh < 1.2) sp = 0; else if (off > 1.0) sp *= 0.35;   // a long body turns before it runs on
    this._aim(c, p.pos.x, p.pos.z, sp, 2.6);
    c._lookOn = true; c._pitchT = c._kind === "bary" ? 0.08 : 0;
    if (dh < S.biteRange && c.atkT <= 0 && c.canStrike(p)) { c.atkT = S.biteCd; c.lungeT = 0.4; p.damage(S.biteDmg, REASON[c._kind], c.pos); }
  }
  _calm(c) {
    c._st = inSwamp(c.pos.x, c.pos.z) ? "roam" : "back"; c._stT = 0; c._chasing = false; c.state = "wander";
    c.loseT = 0; c._safeT = 0; c._losT = 0; c._tx = undefined; c._idle = rr(2, 5); c._stuck = 0;
  }
  // outside the line after a chase: back in by the way it came
  _back(c) {
    const L = c._lastIn;
    if (inSwamp(c.pos.x, c.pos.z)) { c._st = "roam"; c._tx = undefined; c._idle = rr(1, 3); return; }
    if (c._stuck >= 12 && c._d > 90) { c.pos.x = L[0]; c.pos.z = L[1]; c._stuck = 0; return; }   // cornered out there, well out of your sight
    this._aim(c, L[0], L[1], c.cfg.speed * 1.4, 2.4);
  }

  // ---------------------------------------------------------------- the brown sail-backs
  _spinoAI(c, dt, d, act) {
    const g = this._g, S = c.cfg;
    if (act && c._v > 0.2 && (c.stepT -= dt) <= 0) {   // heavy clawed steps (update 99: c._v - c.speed is zeroed before the brain runs)
      const ch = c._st === "chase"; c.stepT = ch ? 0.4 : S.stepInterval;
      g.audio.play3d("thud", d, this._pan(c.pos.x, c.pos.z), 70, ch ? 1 : 0.8);
      if (d < 26) g.ui.shake(Math.min(0.6, 1 - d / 26) * (ch ? 1.6 : 1));
    }
    if (c._st === "chase") { this._chase(c, dt, d); return; }
    if (c._st === "back") { this._back(c); return; }
    if (act && this._detect(c, d)) { this._engage(c); return; }
    if (c._st === "fish") { this._fish(c, dt, d); return; }
    if (this._roam(c, dt, this._pts.roam, S.speed) && !this._fisher && this._pts.fish.length && Math.random() < S.fishChance) {
      c._st = "fish"; c._fs = this._pts.fish[Math.floor(Math.random() * this._pts.fish.length)]; c._fishing = false; c._idle = 0; this._fisher = c;
    }
  }
  // fishing: it wades into the lagoon's shallows, stands facing the open water with its head low over it, and strikes now and then
  _fish(c, dt, d) {
    const F = c._fs;
    if (!F) { this._stopFish(c); return; }
    if (!c._fishing) {
      if (Math.hypot(F[0] - c.pos.x, F[1] - c.pos.z) > 2.5 && c._stuck < 6) { this._aim(c, F[0], F[1], c.cfg.speed, 2.2); return; }
      c._fishing = true; c._stuck = 0; c._fishT = rr(c.cfg.fishTime[0], c.cfg.fishTime[1]); c._strikeT = rr(3, 6);
      if (d < 60) this._sw.toast(SS().spinoFishing);
    }
    this._aim(c, c.pos.x + Math.sin(F[2]) * 6, c.pos.z + Math.cos(F[2]) * 6, 0, 1.2);
    c._fishT -= dt; c._strikeT -= dt;
    c._dipT = c._strikeT < 0 ? 0.62 : 0.32;
    if (c._strikeT < -0.5) { c._strikeT = rr(3, 6); const g = this._g; if (d < 50 && g.audio.buf.stepWater) g.audio.play3d("stepWater", d, this._pan(c.pos.x, c.pos.z), 50, 0.9, 0.6); }
    if (c._fishT <= 0) this._stopFish(c);
  }
  _stopFish(c) { c._st = "roam"; c._fishing = false; c._fs = null; c._tx = undefined; c._idle = rr(1, 3); if (this._fisher === c) this._fisher = null; }

  // ---------------------------------------------------------------- the hook-claws
  _baryAI(c, dt, d, act) {
    const g = this._g, p = g.player, S = c.cfg;
    if (c._fightCd > 0) c._fightCd -= dt;
    if (c._fullT > 0) c._fullT -= dt;
    if (act && c._v > 0.2 && (c.stepT -= dt) <= 0) {   // update 99: c._v (see the sail-back)
      const ch = c._st === "chase"; c.stepT = ch ? 0.3 : S.stepInterval;
      g.audio.play3d("thud", d, this._pan(c.pos.x, c.pos.z), 50, ch ? 0.6 : 0.4);
      if (ch && d < 16) g.ui.shake(Math.min(0.4, 1 - d / 16) * 0.8);
    }
    if (c._st === "fight") { this._fightMove(c); return; }
    if (c._st === "limp") {   // after the lagoon: slow, keeping away from everything for a while
      if ((c._limpT -= dt) > 0) { this._roam(c, dt, this._pts.bank, S.limpSpeed); c._pitchT = 0.18; return; }
      c._st = "roam"; c._tx = undefined; c._idle = rr(1, 3);
    }
    if ((c._mT -= dt) <= 0) { c._mT = 0.5; this._meatCheck(c); }
    if (c._st === "eat") { this._eat(c, dt, d); return; }
    if (c._st === "meat") { this._toMeat(c); return; }
    if (c._st === "chase") { this._chase(c, dt, d); return; }
    if (c._st === "back") { this._back(c); return; }
    if (act && this._detect(c, d)) { this._engage(c); return; }
    // the meat you carry, raw or cooked: it follows the smell, slower than you walk
    if (act && this._meat && c._fullT <= 0 && d < S.smellR && !p.dead && !this._playerSafe()) {
      if (c._st !== "smell") {
        c._st = "smell"; c._sniffT = 0;
        if (d < 90) { this._say("smell", SS().baryonyxSmell || "Something big is following the smell of your meat.", 120); if (g.audio.buf.baryGrowl) g.audio.play3d("baryGrowl", d, this._pan(c.pos.x, c.pos.z), 90, 0.7); }
      }
      if ((c._sniffT -= dt) <= 0) { c._sniffT = 2; c._tx = p.pos.x; c._tz = p.pos.z; }   // the trail as it smells it now
      this._aim(c, c._tx, c._tz, S.smellSpeed, 2.4); c._pitchT = 0.22 + Math.sin(this._t * 4 + c._k) * 0.08;
      return;
    }
    if (c._st === "smell") { c._st = "roam"; c._tx = undefined; c._idle = rr(1, 3); }
    this._roam(c, dt, this._pts.bank, S.speed);
  }
  // meat lying on the ground within its nose's reach comes first: it goes there and eats it
  _meatCheck(c) {
    if (c._st === "meat" && (!c._drop || !this._g.drops.includes(c._drop))) { c._st = "roam"; c._drop = null; c._tx = undefined; c._idle = rr(1, 2); }
    if (c._st === "eat" || c._st === "meat" || c._st === "fight" || c._st === "limp" || c._fullT > 0 || !this._meatDrops.length) return;
    let best = null, bd = c.cfg.smellR;
    for (const dr of this._meatDrops) { const dd = Math.hypot(dr.pos.x - c.pos.x, dr.pos.z - c.pos.z); if (dd < bd) { bd = dd; best = dr; } }
    if (!best) return;
    if (c._st === "chase") { c._chasing = false; c.state = "wander"; }
    c._st = "meat"; c._drop = best; c._stuck = 0;
  }
  _toMeat(c) {
    const dr = c._drop, D = c._D;
    if (!dr || c._stuck >= 6) { c._st = "roam"; c._drop = null; c._tx = undefined; c._idle = rr(1, 2); return; }
    const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), dh = Math.hypot(dr.pos.x - (c.pos.x + sy * D.headF), dr.pos.z - (c.pos.z + cy * D.headF));
    if (dh < 1.8) {   // it has it: the meat is gone
      const g = this._g, i = g.drops.indexOf(dr);
      if (i >= 0) { dr.dispose(g.scene); g.drops.splice(i, 1); }
      c._drop = null; c._st = "eat"; c._eatT = c.cfg.eatTime; c._chewT = 0;
      return;
    }
    this._aim(c, dr.pos.x, dr.pos.z, dh < 4 ? 1.2 : c.cfg.meatSpeed, 2.6);
  }
  _eat(c, dt, d) {
    c._eatT -= dt; c._pitchT = 0.55 + Math.sin(this._t * 7 + c._k) * 0.1;   // head down, tearing at it
    if ((c._chewT -= dt) <= 0) { c._chewT = rr(1.4, 2.4); const g = this._g; if (d < 45 && g.audio.buf.baryGrowl) g.audio.play3d("baryGrowl", d, this._pan(c.pos.x, c.pos.z), 45, 0.35, 1.15); }
    if (c._eatT <= 0) { c._st = "roam"; c._fullT = c.cfg.fullTime; c._tx = undefined; c._idle = rr(1, 3); }
  }

  // ---------------------------------------------------------------- the broadbills
  _edmontoAI(c, dt, d, act) {
    const g = this._g, p = g.player, H = c._herd, S = c.cfg;
    if (!H) { this._roam(c, dt, this._pts.roam, S.speed); return; }
    if (act && c._v > 2.5 && (c.stepT -= dt) <= 0) { c.stepT = 0.38; g.audio.play3d("thud", d, this._pan(c.pos.x, c.pos.z), 70, 0.6); if (d < 22) g.ui.shake(Math.min(0.5, 1 - d / 22) * 0.9); }
    if (H.mode === "charge") {   // the whole herd runs you down - through where you stand, not at it
      c._chasing = true; c.state = "chase";
      if ((c._ct -= dt) <= 0) { c._ct = 0.6; const dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z, dd = Math.hypot(dx, dz) || 1; c._ox = p.pos.x + (dx / dd) * 12; c._oz = p.pos.z + (dz / dd) * 12; }
      this._aim(c, c._ox, c._oz, S.chargeSpeed, 2.0); c._pitchT = -0.12; c._lookOn = true;
      this._trample(c);
      return;
    }
    if (c._chasing) { c._chasing = false; c.state = "wander"; }
    if (c._stuck >= 6) {
      c._jx = rr(-8, 8); c._jz = rr(-8, 8); c._stuck = 0;
      if (!inSwamp(c.pos.x, c.pos.z) && d > 90) { c.pos.x = H.pts[0][0]; c.pos.z = H.pts[0][1]; }
    }
    if (H.mode === "stampede") { const s = this._slotAt(H, c._slot, H.tx, H.tz); this._aim(c, s[0], s[1], S.stampedeSpeed, 2.0); c._pitchT = -0.1; this._trample(c); return; }
    // grazing, or walking on with the herd: each keeps to its own place
    const s = this._slotAt(H, c._slot, H.cx, H.cz), tx = s[0] + c._jx, tz = s[1] + c._jz, dd = Math.hypot(tx - c.pos.x, tz - c.pos.z);
    // update 99: one that is far from its herd and far from you (it carried you off, a charge scattered them) joins it again, unseen
    if (!act && dd > 60 && inSwamp(tx, tz) && swampDepth(tx, tz) < 0.3) { c.pos.x = tx; c.pos.z = tz; c._stuck = 0; c._cx0 = tx; c._cz0 = tz; }
    // update 99: once walking it walks on to its place, and with the herd it keeps the herd's pace (a hard stop at 2.5 m made it
    // step and stop every other frame)
    const mv = H.mode === "move";
    c._walk = dd > (mv ? 2.5 : 4.5) || (c._walk && dd > (mv ? 0.6 : 1.5));
    if (c._walk) { this._aim(c, tx, tz, mv && dd < 6 ? clamp(0.5 + dd * 0.35, 0.6, S.speed) : S.speed * (dd > 25 ? 1.6 : 1), 1.6); c._pitchT = 0.08; }
    else {
      if ((c._grT -= dt) <= 0) { c._grT = rr(6, 16); c._jx = rr(-3, 3); c._jz = rr(-3, 3); c._up = Math.random() < 0.3; }
      c._pitchT = c._up ? 0 : 0.6;
    }
    if (d < 20) { c._lookOn = true; if (d < 12) c._pitchT = -0.05; }   // you, close: it lifts its head and keeps an eye on you
  }
  _slotAt(H, s, cx, cz) { const sy = Math.sin(H.yaw), cy = Math.cos(H.yaw), o = this._sa; o[0] = cx + s[0] * cy + s[1] * sy; o[1] = cz - s[0] * sy + s[1] * cy; return o; }
  // under its feet or in front of its chest, while it runs: you are trampled
  _trample(c) {
    if (c._trT > 0 || c._v < 2.5) return;   // update 99: c._v, its real speed (c.speed is zeroed before the brain runs)
    const p = this._g.player, D = c._D, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z;
    const f = dx * sy + dz * cy, s = dx * cy - dz * sy;
    if (f < -D.hl * 0.4 || f > D.hl + 1.2 || Math.abs(s) > D.hw + 0.9 || Math.abs(p.pos.y - c.group.position.y) > D.h) return;
    if (p.dead || this._playerSafe()) return;
    c._trT = c.cfg.trampleCd;
    p.damage(c.cfg.trampleDmg, "edmonto", c.pos);
  }
  // the herd as one: it grazes, walks on, calls, charges, bolts
  _herdTick(H, dt, thunder) {
    const g = this._g, p = g.player, E = CFG.edmonto;
    H.cd -= dt; H.stampT -= dt;
    const dp = Math.hypot(p.pos.x - H.cx, p.pos.z - H.cz);
    if (dp < 160 && (H.callT -= dt) <= 0) {   // a deep call now and then
      H.callT = rr(25, 60);
      const m = H.members[Math.floor(Math.random() * H.members.length)];
      if (m && !m.dead && g.audio.buf.edmontoCall) g.audio.play3d("edmontoCall", m._d, this._pan(m.pos.x, m.pos.z), 170, 0.8, rr(0.9, 1.1));
    }
    if (H.mode === "charge") {
      H.t -= dt; H.safeT = this._playerSafe() ? H.safeT + dt : 0;
      let near = 1e9; for (const m of H.members) if (!m.dead && m._d < near) near = m._d;
      if (H.t <= 0 || near > 80 || H.safeT > 2.5 || p.dead) this._herdCalm(H);
      return;
    }
    if (H.mode === "stampede") { if ((H.t -= dt) <= 0) { H.cx = H.tx; H.cz = H.tz; H.mode = "graze"; H.t = rr(30, 90); } return; }
    if (H.cd <= 0 && dp < 200) {   // thunder right over it, a hunter close by, or now and then for no reason you can see: they bolt
      let from = null;
      if (thunder && Math.random() < E.thunderChance) from = "thunder";
      if (!from && (H.pT -= dt) <= 0) { H.pT = 1; from = this._predatorNear(H); }
      if (!from && H.stampT <= 0) from = "random";
      if (from) { this._stampede(H, from, dp); return; }
    }
    if (H.stampT <= 0) H.stampT = rr(E.stampedeEvery[0], E.stampedeEvery[1]);
    if (H.mode === "graze") {
      if ((H.t -= dt) <= 0) { const t = this._herdTarget(H); if (t) { H.tx = t[0]; H.tz = t[1]; H.mode = "move"; H.yaw = Math.atan2(t[0] - H.cx, t[1] - H.cz); } else H.t = rr(30, 90); }
      return;
    }
    const dx = H.tx - H.cx, dz = H.tz - H.cz, dd = Math.hypot(dx, dz);
    if (dd < 2) { H.mode = "graze"; H.t = rr(30, 90); return; }
    const v = dp < LC().farR && this._herdLag(H) > 14 ? 0.15 : 0.9;   // the middle walks on only as fast as the herd keeps up
    const st = Math.min(dd, v * dt); H.cx += (dx / dd) * st; H.cz += (dz / dd) * st;
  }
  _herdLag(H) { let n = 0, s = 0; for (const m of H.members) { if (m.dead) continue; const q = this._slotAt(H, m._slot, H.cx, H.cz); s += Math.hypot(q[0] - m.pos.x, q[1] - m.pos.z); n++; } return n ? s / n : 0; }
  _herdTarget(H) { for (let k = 0; k < 8; k++) { const q = H.pts[Math.floor(Math.random() * H.pts.length)]; if (Math.hypot(q[0] - H.cx, q[1] - H.cz) > 25) return q; } return null; }
  _predatorNear(H) {
    const R = CFG.edmonto.predatorR;
    for (const list of [this._spinos, this._barys]) for (const c of list) if (!c.dead && Math.hypot(c.pos.x - H.cx, c.pos.z - H.cz) < R) return c;
    return null;
  }
  _stampede(H, from, dp) {
    const g = this._g, E = CFG.edmonto;
    const away = from && from.pos ? Math.atan2(H.cx - from.pos.x, H.cz - from.pos.z) : Math.random() * TAU;
    let tgt = null;
    for (let k = 0; k < 12 && !tgt; k++) {   // away from what scared it, 70-110 m, over ground they can run on
      const a = away + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35, dist = rr(70, 110), x = H.cx + Math.sin(a) * dist, z = H.cz + Math.cos(a) * dist;
      if (Math.hypot(x - H.nest[0], z - H.nest[1]) < E.homeR * 1.6 && this._runOk(H.cx, H.cz, x, z)) tgt = [x, z, a];
    }
    H.stampT = rr(E.stampedeEvery[0], E.stampedeEvery[1]);
    if (!tgt) { H.cd = 20; return; }
    H.mode = "stampede"; H.t = E.stampedeTime; H.tx = tgt[0]; H.tz = tgt[1]; H.yaw = tgt[2]; H.cd = 60;
    const m = this._nearestMember(H);
    if (m && g.audio.buf.edmontoAlarm) g.audio.play3d("edmontoAlarm", m._d, this._pan(m.pos.x, m.pos.z), 170, 1);
    if (dp < 60) this._sw.toast(SS().stampede);
    if (dp < 45) g.ui.shake(1.2 * (1 - dp / 45));
  }
  _runOk(x0, z0, x1, z1) {
    const L = SW().labHill, n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 8));
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      if (!inSwamp(x, z) || swampDepth(x, z) > 0.9 || inStillPond(x, z, 4) || inLabTrench(x, z, 6) || Math.hypot(x - L.x, z - L.z) < L.r) return false;
    }
    return swampEdgeDist(x1, z1) > 20;
  }
  _herdAnger(H, egg) {
    if (!H) return;
    const g = this._g, S = SS(), fresh = H.mode !== "charge";
    H.mode = "charge"; H.t = CFG.edmonto.chargeTime; H.safeT = 0;
    if (!fresh) return;
    const p = g.player;
    for (const m of H.members) { m._ct = 0; m._walk = false; m._d = Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z); }   // update 99: how near each is, now (the charge's give-up reads it before they next think)
    const m = this._nearestMember(H);
    if (m && g.audio.buf.edmontoAlarm) g.audio.play3d("edmontoAlarm", m._d, this._pan(m.pos.x, m.pos.z), 170, 1);
    g.ui.shake(0.8);
    this._sw.toast(egg ? S.eggAlarm : S.herdAngry);
  }
  // the charge is over: they gather where they stand (on the nearest of their own grazing places) and go back to grazing
  _herdCalm(H) {
    H.mode = "graze"; H.t = rr(20, 40); H.safeT = 0;
    let sx = 0, sz = 0, n = 0;
    for (const m of H.members) { if (m.dead) continue; sx += m.pos.x; sz += m.pos.z; n++; m._chasing = false; m.state = "wander"; m._jx = 0; m._jz = 0; }
    if (!n) return;
    sx /= n; sz /= n;
    let best = H.pts[0], bd = 1e18;
    for (const q of H.pts) { const dd = (q[0] - sx) ** 2 + (q[1] - sz) ** 2; if (dd < bd) { bd = dd; best = q; } }
    H.cx = best[0]; H.cz = best[1];
  }
  _nearestMember(H) { let b = null, bd = 1e9; for (const m of H.members) if (!m.dead && m._d < bd) { bd = m._d; b = m; } return b; }

  // ---------------------------------------------------------------- the lagoon giants
  _sarcoAI(c, dt, d, act) {
    const p = this._g.player, S = c.cfg, D = c._D;
    if (c._fightCd > 0) c._fightCd -= dt;
    if (c._cool > 0) c._cool -= dt;
    if (swampDepth(c.pos.x, c.pos.z) > 0.4) { c._wet[0] = c.pos.x; c._wet[1] = c.pos.z; }
    if (c._st === "fight") { this._fightMove(c); return; }
    if (!act) { this._lurk(c, dt); return; }
    const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), dh = Math.hypot(p.pos.x - (c.pos.x + sy * D.headF), p.pos.z - (c.pos.z + cy * D.headF));
    if (c._st === "lunge") {   // out of the water at you, the jaws first
      c._stT += dt; c.state = "chase"; c._lookOn = true;
      this._aim(c, p.pos.x, p.pos.z, dh < 1 ? 0 : S.lungeSpeed, 3.0);
      if (dh < S.biteRange && c.atkT <= 0 && !p.dead && !this._playerSafe() && c.canStrike(p)) { c.atkT = S.biteCd; c.lungeT = 0.4; p.damage(S.biteDmg, "sarco", c.pos); c._stT = Math.max(c._stT, S.lungeTime - 0.3); }
      if (c._stT >= S.lungeTime) { c._st = "retreat"; c._stT = 0; c._cool = 4; c.state = "wander"; }
      return;
    }
    if (c._st === "retreat") {   // back down into its deep water
      c._stT += dt; this._aim(c, c._home[0], c._home[1], S.stalkSpeed, 2.0);
      if (c._stT > 10 || Math.hypot(c._home[0] - c.pos.x, c._home[1] - c.pos.z) < 4) { c._st = "lurk"; c._stT = 0; c._tx = undefined; c._idle = rr(3, 8); }
      return;
    }
    if (c._st === "stalk") {
      c._stT += dt;
      const b = c._prey;
      if (b) {   // a hook-claw hunting along its bank: it goes for it
        if (b.dead || b._st !== "chase" || c._stT > 25 || this._fight) { c._prey = null; c._st = "lurk"; c._stT = 0; c._tx = undefined; return; }
        this._aim(c, b.pos.x, b.pos.z, S.stalkSpeed * 1.4, 2.4);
        if (Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z) < S.fightR) this._fightStart(b, c);
        return;
      }
      if (p.dead || this._playerSafe() || dh > S.alertR + 8 || c._stT > 20 || !this._nearWater(p)) { c._st = "lurk"; c._stT = 0; c._tx = undefined; c._cool = 3; return; }
      this._aim(c, p.pos.x, p.pos.z, S.stalkSpeed, 2.4); c._lookOn = true;   // under the surface, toward you
      if (dh < S.lungeR) this._lunge(c, d);
      return;
    }
    this._lurk(c, dt);
    if (c._cool > 0 || p.dead) return;
    if (dh < S.alertR && this._nearWater(p) && !this._playerSafe()) { c._st = "stalk"; c._stT = 0; c._prey = null; return; }
    if ((c._bT -= dt) <= 0) { c._bT = 0.5; if (!this._fight && c._fightCd <= 0) { const b = this._chasingBaryNear(c, 30); if (b) { c._st = "stalk"; c._stT = 0; c._prey = b; } } }
  }
  // drifting about its deep water, only its eyes and back above the surface
  _lurk(c, dt) {
    c.state = "wander";
    if (c._idle > 0) { c._idle -= dt; return; }
    if (c._tx === undefined) {
      for (let k = 0; k < 6; k++) { const a = Math.random() * TAU, r = rr(3, 14), x = c._home[0] + Math.sin(a) * r, z = c._home[1] + Math.cos(a) * r; if (swampDepth(x, z) > c._minD) { c._tx = x; c._tz = z; break; } }
      if (c._tx === undefined) { c._tx = c._home[0]; c._tz = c._home[1]; }
    }
    if (Math.hypot(c._tx - c.pos.x, c._tz - c.pos.z) < 1.5 || c._stuck >= 6) { c._tx = undefined; c._idle = rr(8, 25); c._stuck = 0; return; }
    this._aim(c, c._tx, c._tz, c.cfg.speed, 1.2);
  }
  _lunge(c, d) {
    const g = this._g;
    c._st = "lunge"; c._stT = 0; c.lungeT = 0.4; c.state = "chase";
    const k = g.audio.buf.sarcoLunge ? "sarcoLunge" : g.audio.buf.sarcoHiss ? "sarcoHiss" : null;
    if (k) g.audio.play3d(k, d, this._pan(c.pos.x, c.pos.z), 60, 1);
  }
  _nearWater(p) { return inSwamp(p.pos.x, p.pos.z) && swampDepth(p.pos.x, p.pos.z) > -0.45; }
  _chasingBaryNear(c, R) { for (const b of this._barys) if (!b.dead && b._st === "chase" && b._fightCd <= 0 && Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z) < R && swampDepth(b.pos.x, b.pos.z) > -0.6) return b; return null; }
  // how high it lies: sunk to its eyes while it waits, half out of the water when it strikes or fights, on the ground out of it
  _sarcoY(c, dt) {
    const W = SW().waterY, gy = swampGround(c.pos.x, c.pos.z), h = c._D.h;
    let want = gy;
    if (W - gy > 0.25) want = c._st === "lunge" || c._st === "fight" ? Math.max(gy - 0.05, W - h * 0.5) : Math.max(gy - 0.05, W - c.cfg.sink);
    if (!(c._y > -1e4)) c._y = want;
    c._y += (want - c._y) * Math.min(1, dt * 2.5);
    return c._y;
  }

  // ---------------------------------------------------------------- the fight: a hook-claw hunting you comes within the lagoon giant's reach
  _fightCheck() {
    if (this._fight) return;
    for (const b of this._barys) {
      if (b.dead || b._st !== "chase" || b._fightCd > 0) continue;
      for (const s of this._sarcos) {
        if (s.dead || s._fightCd > 0 || swampDepth(s.pos.x, s.pos.z) < 0.3) continue;
        const R = s.cfg.fightR;
        if (Math.abs(b.pos.x - s.pos.x) < R && Math.abs(b.pos.z - s.pos.z) < R && Math.hypot(b.pos.x - s.pos.x, b.pos.z - s.pos.z) < R) { this._fightStart(b, s); return; }
      }
    }
  }
  _fightStart(b, s) {
    if (this._fight || b.dead || s.dead) return;
    const g = this._g, p = g.player, C = s.cfg;
    this._fight = { b, s, t: 0, T: rr(C.fightTime[0], C.fightTime[1]), nextL: 0.5, side: 0, mid: false };
    for (const c of [b, s]) { c._st = "fight"; c._stT = 0; c._chasing = false; c.state = "wander"; c._prey = null; c._drop = null; }
    const dp = Math.hypot(p.pos.x - s.pos.x, p.pos.z - s.pos.z);
    if (g.audio.buf.swFight) g.audio.play3d("swFight", dp, this._pan(s.pos.x, s.pos.z), 160, 1);
    if (dp < 60) this._sw.toast(SS().fight);
    if (dp < 30) g.ui.shake(0.8);
  }
  _fightTick(dt) {
    const F = this._fight;
    if (!F) { if ((this._fq -= dt) <= 0) { this._fq = 0.25; this._fightCheck(); } return; }
    if (F.b.dead || F.s.dead || F.b._st !== "fight" || F.s._st !== "fight") { this._fightEnd(true); return; }
    const g = this._g, p = g.player;
    F.t += dt;
    const dp = Math.hypot(p.pos.x - F.s.pos.x, p.pos.z - F.s.pos.z);
    if ((F.nextL -= dt) <= 0) {   // they strike in turn
      F.nextL = rr(0.9, 1.4); F.side ^= 1;
      const a = F.side ? F.b : F.s; a.lungeT = 0.4;
      const k = F.side ? (Math.random() < 0.4 ? "baryRoar" : "baryGrowl") : "sarcoHiss";
      if (g.audio.buf[k]) g.audio.play3d(k, dp, this._pan(a.pos.x, a.pos.z), 90, 0.9);
      if (dp < 30) g.ui.shake(0.45 * (1 - dp / 30));
    }
    if (!F.mid && F.t > F.T / 2) { F.mid = true; if (g.audio.buf.swFight) g.audio.play3d("swFight", dp, this._pan(F.s.pos.x, F.s.pos.z), 160, 1); }
    if (F.t >= F.T) this._fightEnd(false);
  }
  // over: the hook-claw limps off, hurt; the lagoon giant sinks back
  _fightEnd(broken) {
    const F = this._fight; if (!F) return;
    this._fight = null;
    const { b, s } = F, C = s.cfg;
    if (!b.dead) {
      b._st = "limp"; b._stT = 0; b._limpT = b.cfg.limpTime; b._fightCd = C.fightCd; b._tx = undefined; b._idle = 0;
      if (!broken) b.hp = Math.max(1, b.hp - b.maxHp * 0.3);
    }
    if (!s.dead) { s._st = "retreat"; s._stT = 0; s._fightCd = C.fightCd; s._cool = 6; }
  }
  _fightMove(c) {
    const F = this._fight;
    if (!F) { c._st = c._kind === "sarco" ? "retreat" : "roam"; c._stT = 0; c._tx = undefined; return; }
    const o = c === F.b ? F.s : F.b, dd = Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z), want = (c._D.hl + o._D.hl) * 0.5;
    this._aim(c, o.pos.x, o.pos.z, dd > want ? (c._kind === "sarco" ? c.cfg.stalkSpeed * 1.4 : 3.5) : 0, 2.8);   // face to face
    c._pitchT = c._kind === "bary" ? 0.15 : 0;
  }

  // ================================================================ every frame (Swamp.update, after its props and lab)
  update(dt) {
    if (!this._ready || !swampOn()) return;
    const g = this._g, p = g.player, sw = this._sw; if (!p) return;
    this._t += dt;
    if ((this._half -= dt) <= 0) { this._half = 0.5; this._refresh(); }
    const fl = sw._rain ? sw._rain.flash : 0, thunder = fl > 0.95 && this._fl <= 0.95; this._fl = fl;
    for (const H of this._herds) this._herdTick(H, dt, thunder);
    this._fightTick(dt);
    this._eggTick(dt);
    this._fishTick(dt);
    let dz = false;
    for (const c of this._all) if (!c.dead && c._d < 160 && (c._chasing || c._st === "lunge")) { dz = true; break; }
    this._danger = dz;
    this._pteraTick(dt);
    this._flyTick(dt);
  }
  // twice a second: do you carry meat, what meat lies on the ground in the swamp, which nests are near enough to draw
  _refresh() {
    const g = this._g, p = g.player, M = meatSet();
    this._meat = p.inv.slots.some((s) => s && M.has(s.id));
    const out = this._meatDrops; out.length = 0;
    for (const dr of g.drops) if (M.has(dr.id) && inSwamp(dr.pos.x, dr.pos.z) && swampDepth(dr.pos.x, dr.pos.z) <= CFG.baryonyx.wadeMax && !inStillPond(dr.pos.x, dr.pos.z, 1.5) && !inLabRect(dr.pos.x, dr.pos.z, 1.5) && !inLabTrench(dr.pos.x, dr.pos.z, 1.5)) out.push(dr);   // update 99: only meat it can reach
    for (const N of this._nests) { const v = Math.hypot(p.pos.x - N.x, p.pos.z - N.z) < 200; if (N.mesh.visible !== v) { N.mesh.visible = v; N.eggs.visible = v; } }
  }
  // a taken egg lies in its nest again after a while - never while you stand at the nest
  _eggTick(dt) {
    const C = LC(), p = this._g.player; let ch = false;
    for (const N of this._nests) {
      if (Math.hypot(p.pos.x - N.x, p.pos.z - N.z) < 30) continue;
      for (let i = 0; i < C.nestEggs; i++) { const k = N.h * C.nestEggs + i; if (!(this.eggs[k] > 0)) continue; this.eggs[k] -= dt; if (this.eggs[k] <= 0) { this.eggs[k] = 0; ch = true; } }
    }
    if (ch) this._eggApply();
  }
  // a line cast in the swamp's water (castLine): a Lepidotes on the hook when main.js's timer runs out
  _fishTick(dt) {
    const g = this._g, f = g.fishing, p = g.player;
    if (!f || !f.swamp || Math.hypot(p.pos.x - f.x, p.pos.z - f.z) > 1.6 || f.t - dt > 0) return;
    g.fishing = null;
    if (p.inv.add("raw_lepidotes", 1)) { this._sw.toast(SS().lepidotes); g.audio.sPickup(); } else this._sw.toast(STR.inventoryFull);
    g.ui.renderHotbar(p.inv);
  }
  danger() { return this._danger; }

  // ================================================================ what you can do here (Swamp.interact, inside the swamp only)
  interact(consider, p) {
    if (!this._ready) return;
    const S = SS(), C = LC();
    for (const N of this._nests) {   // take an egg
      if (Math.hypot(p.pos.x - N.x, p.pos.z - N.z) > 6) continue;
      N.pos.forEach((e, i) => {
        if (this.eggs[N.h * C.nestEggs + i] > 0 || Math.hypot(p.pos.x - e[0], p.pos.z - e[2]) > 3.2) return;
        consider(e[0], e[2], e[1], `${S.takeEgg} [${STR.interact}]`, () => this._takeEgg(N, i));
      });
    }
    for (const c of this._edmontos) {   // feed a broadbill: anywhere along its side
      if (c.dead || !c._herd || c._herd.mode === "charge" || c._herd.mode === "stampede") continue;
      const dx = p.pos.x - c.pos.x, dz = p.pos.z - c.pos.z; if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue;
      const D = c._D, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), f = clamp(dx * sy + dz * cy, -D.hl * 0.8, D.hl * 0.9);
      const vx = c.pos.x + sy * f - p.pos.x, vz = c.pos.z + cy * f - p.pos.z, dd = Math.hypot(vx, vz);
      if (dd - D.hw > CFG.edmonto.feedR) continue;
      const k = Math.min(dd, 1.2) / (dd || 1);
      consider(p.pos.x + vx * k, p.pos.z + vz * k, p.pos.y + 1, `${S.feedEdmonto} [${STR.interact}]`, () => this._feed(c), null, 3);
    }
  }
  _takeEgg(N, i) {
    const g = this._g, p = g.player, C = LC(), k = N.h * C.nestEggs + i;
    if (this.eggs[k] > 0) return;
    if (!p.inv.add("edmonto_egg", 1)) { this._sw.toast(STR.inventoryFull); return; }
    this.eggs[k] = C.eggRegrow; this._eggApply();
    g.audio.sPickup(); g.ui.renderHotbar(p.inv);
    const H = this._herds[N.h]; let near = 1e9;
    if (H) for (const m of H.members) if (!m.dead) near = Math.min(near, Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z));
    if (near <= 80) this._herdAnger(H, true);   // update 99: the herd charges only if it is near enough to see it (the charge gives up beyond 80 m)
  }
  // greens only: the one in your hand if it is a green, else the most everyday green you carry; then it carries you (Swamp.rideMenu)
  _feed(c) {
    const g = this._g, p = g.player, sel = p.inv.selected();
    const id = sel && GREENS.includes(sel.id) ? sel.id : GREENS.find((q) => !RARE.has(q) && p.inv.has(q));
    if (!id) { this._sw.toast(SS().edmontoWants); g.audio.sDeny(); return; }
    p.inv.removeOne(id); g.audio.sEat(); g.ui.renderHotbar(p.inv);
    this._sw.rideMenu((d) => this._carry(c, d));
  }
  // the one you fed carried you: it stands beside where you are set down, and later walks home to its herd
  _carry(c, d) {
    const a = this._g.portals.arrival(d.id);
    for (let k = 0; k < 16; k++) {
      const ang = k * 0.785 + 0.4, r = 8 + (k >> 3) * 4, x = a.x + Math.sin(ang) * r, z = a.z + Math.cos(ang) * r;
      if (!inSwamp(x, z) || swampDepth(x, z) > 0.3 || !this._clearAt(x, z, 1.2)) continue;
      c.pos.x = x; c.pos.z = z; c.yaw = Math.atan2(a.x - x, a.z - z) + Math.PI / 2;
      c.group.position.set(x, swampGround(x, z), z); c.group.rotation.y = c.yaw + c._yo;
      c._stuck = 0; c._jx = 0; c._jz = 0; c._cx0 = x; c._cz0 = z;
      return;
    }
  }

  // the fishing rod in the swamp (main.js tryFish asks here first): false = not in the swamp, main.js goes on as before
  castLine(p) {
    const g = this._g, S = SS();
    if (!swampOn() || !inSwamp(p.pos.x, p.pos.z)) return false;
    const frozen = inStillPond(p.pos.x, p.pos.z, 6);
    let ok = !frozen && !inLabRect(p.pos.x, p.pos.z, 4) && swampDepth(p.pos.x, p.pos.z) > 0.2;
    if (!ok && !frozen) for (let k = 0; k < 8 && !ok; k++) { const a = (k / 8) * TAU, x = p.pos.x + Math.sin(a) * 2.5, z = p.pos.z + Math.cos(a) * 2.5; if (swampDepth(x, z) > 0.35 && !inStillPond(x, z, 2)) ok = true; }
    if (!ok) { g.ui.toast(S.fishHere || "Cast it where the swamp's water runs deep."); g.audio.sDeny(); return true; }
    if (g.fishing) return true;
    if (!p.inv.has("bait")) { g.ui.toast(STR.needBait); g.audio.sDeny(); return true; }
    p.inv.remove("bait", 1); g.ui.renderHotbar(p.inv);
    g.fishing = { x: p.pos.x, z: p.pos.z, t: CFG.fishing.min + Math.random() * (CFG.fishing.max - CFG.fishing.min), swamp: true };
    g.ui.toast(STR.fishCast);
    return true;
  }

  // you died: every chase, lunge and charge ends (the beasts stay where they are)
  onPlayerDeath() {
    for (const c of this._all) {
      if (c.dead) continue;
      if (c._kind === "sarco") { if (c._st === "lunge" || c._st === "stalk") { c._st = "retreat"; c._stT = 0; c.state = "wander"; c._prey = null; } continue; }
      if (c._st === "chase" || c._st === "smell") this._calm(c);
    }
    for (const H of this._herds) if (H.mode === "charge") this._herdCalm(H);
  }
  // a save was loaded: the eggs that were taken are drawn taken
  afterLoad() {
    const n = LC().herds * LC().nestEggs;
    if (!Array.isArray(this.eggs)) this.eggs = [];
    for (let i = 0; i < n; i++) if (!(this.eggs[i] >= 0)) this.eggs[i] = 0;
    this._eggApply();
  }

  // ---------------------------------------------------------------- small things
  _pan(x, z) { const p = this._g.player, dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz) || 1; return clamp((dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / d, -0.8, 0.8); }
  _say(key, msg, gap) { if (!msg || this._t - (this._said[key] ?? -1e9) < gap) return; this._said[key] = this._t; this._sw.toast(msg); }
}
