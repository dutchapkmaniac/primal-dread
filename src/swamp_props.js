// update 99 (prompt 41): what the station left behind in the swamp - the fence the roots ate and its old gate, the open cages,
// the planting rows, the rusted docks and walkways, the dead sensor poles, the faded painted numbers, the broken dome and its
// sputtering floodlight, the leaking pipe, the sample crates, the tagged bones, the Still Pond's fog and frost, the five sealed cases.
// RULES it keeps: nothing that stood before moves (every piece keeps clear of the trees, boxes, mushrooms and trunks); everything
// is placed with its own dice (sw.dice); machinery fields start with "_" (the save skips them); the one saved field is casesTaken.
// Static pieces are merged per site (and per 128 m block for the fence) into a few meshes; the poles are one InstancedMesh.
import * as THREE from "three";
import { CFG } from "./config.js?v=103";
import { STR } from "../strings.js?v=103";
import { inSwamp, swampBounds, swampEdgeDist, inLabRect, inLabTrench, inStillPond } from "./swamp_shape.js?v=103";

const TAG = "swprop";     // the colliders this module adds (posts, poles, rails): never a tree
const FB = 16;            // the walkable decks are looked up in 16 m buckets
const FCELL = 128;        // the fence is merged per 128 m block (hidden past the mist like the swamp's plants)
const OPEN = 1.95;        // how far an opened case's lid swings (rad)
const DEG = Math.PI / 180;
const UP = [0, 1, 0];
const FONT = "'Arial Narrow', 'Roboto Condensed', Arial, sans-serif";
const READ = { readPlaque: "Read the plaque", readSign: "Read the sign", readTag: "Read the tag", readLabel: "Read the label" };
const SPOTS = ["sw_gate", "sw_cages", "sw_rows", "sw_dome", "sw_docks"];   // the drives' spots, in case STR.swamp.drives is short

// vertex tints (the texture gives the colour; these darken, warm or cool it)
const C_RUST = [0.95, 0.9, 0.86], C_RUST2 = [0.7, 0.58, 0.5], C_DARK = [0.4, 0.37, 0.34], C_CONC = [0.82, 0.82, 0.78], C_CONC2 = [0.6, 0.62, 0.56];
const C_WHITE = [1, 1, 1], C_DECK = [0.8, 0.74, 0.68], C_BARK = [0.6, 0.53, 0.46], C_MOSS = [0.8, 0.9, 0.7], C_SOIL = [0.72, 0.64, 0.56];
const C_LINK = [0.86, 0.8, 0.74], C_FROST = [0.92, 0.96, 1.0], C_FOAM = [0.24, 0.23, 0.21];
const jit = (c, r, k = 0.14) => { const f = 1 - k / 2 + r() * k; return [c[0] * f, c[1] * f, c[2] * f]; };

// small vector helpers on [x, y, z] arrays
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const madd = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = vlen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// v turned about the unit axis k by t (Rodrigues)
const rotA = (v, k, t) => { const c = Math.cos(t), s = Math.sin(t), kv = cross(k, v), d = dot(k, v) * (1 - c); return [v[0] * c + kv[0] * s + k[0] * d, v[1] * c + kv[1] * s + k[1] * d, v[2] * c + kv[2] * s + k[2] * d]; };
// a frame standing on the ground: ax along (dx, dz), ay up, az = ax x ay
const hframe = (dx, dz) => { const l = Math.hypot(dx, dz) || 1, ax = [dx / l, 0, dz / l]; return [ax, UP, [-ax[2], 0, ax[0]]]; };
const upx = (e) => [e[2], 0, -e[0]];   // UP x e: a flat quad spanned by e and this faces up
const wrapA = (a) => { a %= Math.PI * 2; return a < 0 ? a + Math.PI * 2 : a; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// one merged mesh's arrays (positions, normals, uvs in tile units, tints, the cold material's fade flag)
class Batch {
  constructor(mf) { this.P = []; this.N = []; this.U = []; this.C = []; this.F = mf ? [] : null; this.I = []; this.n = 0; }
  v(p, n, u, w, c, f) { this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.U.push(u, w); this.C.push(c[0], c[1], c[2]); if (this.F) this.F.push(f || 0); return this.n++; }
}
// a flat quad p0..p3 (counter-clockwise seen from its front); uv = [u0, v0, u1, v1] for p0 -> p2
function quad(B, p0, p1, p2, p3, uv, col, f) {
  const n = norm(cross(sub(p1, p0), sub(p3, p0))), o = B.n;
  B.v(p0, n, uv[0], uv[1], col, f); B.v(p1, n, uv[2], uv[1], col, f); B.v(p2, n, uv[2], uv[3], col, f); B.v(p3, n, uv[0], uv[3], col, f);
  B.I.push(o, o + 1, o + 2, o, o + 2, o + 3);
}
// a box on the axes ax, ay, az (a right-handed frame); skip: bit i leaves out face i (+X, -X, +Y, -Y, +Z, -Z)
function box(B, c, ax, ay, az, hx, hy, hz, col, tile = 1, skip = 0) {
  const F = [[ax, ay, az, hx, hy, hz], [mul(ax, -1), az, ay, hx, hz, hy], [ay, az, ax, hy, hz, hx], [mul(ay, -1), ax, az, hy, hx, hz], [az, ax, ay, hz, hx, hy], [mul(az, -1), ay, ax, hz, hy, hx]];
  for (let i = 0; i < 6; i++) {
    if (skip & (1 << i)) continue;
    const [n, s, t, hn, hs, ht] = F[i], m = madd(c, n, hn);
    quad(B, madd(madd(m, s, -hs), t, -ht), madd(madd(m, s, hs), t, -ht), madd(madd(m, s, hs), t, ht), madd(madd(m, s, -hs), t, ht), [0, 0, (2 * hs) / tile, (2 * ht) / tile], col);
  }
}
// an axis-aligned box from its min and max corner
function abox(B, x0, y0, z0, x1, y1, z1, col, tile = 1, skip = 0) { box(B, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [1, 0, 0], UP, [0, 0, 1], (x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2, col, tile, skip); }
// a box laid along p0 -> p1 (its other axes: up as far as it goes, and sideways)
function beam(B, p0, p1, hy, hz, col, tile = 1, skip = 0) {
  const ax = norm(sub(p1, p0)), L = vlen(sub(p1, p0)); let ay = sub(UP, mul(ax, ax[1])); if (vlen(ay) < 0.1) ay = [1, 0, 0]; ay = norm(sub(ay, mul(ax, dot(ay, ax))));
  box(B, mul(add(p0, p1), 0.5), ax, ay, cross(ax, ay), L / 2, hy, hz, col, tile, skip);
}
// a tube from a to b (radius r0 at a, r1 at b); caps: 1 = the a end, 2 = the b end
function tube(B, a, b, r0, r1, sides, col, tile = 1, caps = 0) {
  const t = norm(sub(b, a)), e1 = norm(cross(t, Math.abs(t[1]) < 0.9 ? UP : [1, 0, 0])), e2 = cross(t, e1), L = vlen(sub(b, a)), o = B.n, cu = (Math.PI * 2 * Math.max(r0, r1, 0.05)) / tile;
  for (let i = 0; i <= sides; i++) {
    const q = (i / sides) * Math.PI * 2, n = add(mul(e1, Math.cos(q)), mul(e2, Math.sin(q)));
    B.v(madd(a, n, r0), n, (i / sides) * cu, 0, col); B.v(madd(b, n, r1), n, (i / sides) * cu, L / tile, col);
  }
  for (let i = 0; i < sides; i++) { const q = o + i * 2; B.I.push(q, q + 2, q + 3, q, q + 3, q + 1); }
  for (const [end, sg, bit, r] of [[a, -1, 1, r0], [b, 1, 2, r1]]) {
    if (!(caps & bit) || r <= 0) continue;
    const n = mul(t, sg), c0 = B.v(end, n, 0.5, 0.5, col);
    for (let i = 0; i <= sides; i++) { const q = (i / sides) * Math.PI * 2; B.v(madd(madd(end, e1, Math.cos(q) * r), e2, Math.sin(q) * r), n, 0.5 + (Math.cos(q) * r) / tile, 0.5 + (Math.sin(q) * r) / tile, col); }
    for (let i = 0; i < sides; i++) { if (sg > 0) B.I.push(c0, c0 + 1 + i, c0 + 2 + i); else B.I.push(c0, c0 + 2 + i, c0 + 1 + i); }
  }
}
// a tube through the points pts (radius rads[k] at each), its rings carried along without twisting
function bent(B, pts, rads, sides, col, tile = 1) {
  const n = pts.length; if (n < 2) return;
  const t0 = norm(sub(pts[1], pts[0])), o = B.n, R = sides + 1; let e1 = norm(cross(t0, Math.abs(t0[1]) < 0.9 ? UP : [1, 0, 0])), acc = 0;
  for (let k = 0; k < n; k++) {
    const t = k === 0 ? t0 : k === n - 1 ? norm(sub(pts[k], pts[k - 1])) : norm(add(norm(sub(pts[k], pts[k - 1])), norm(sub(pts[k + 1], pts[k]))));
    e1 = norm(sub(e1, mul(t, dot(e1, t)))); const e2 = cross(t, e1), r = rads[k], cu = Math.max(0.3, Math.PI * 2 * r) / tile;
    if (k > 0) acc += vlen(sub(pts[k], pts[k - 1]));
    for (let i = 0; i <= sides; i++) { const q = (i / sides) * Math.PI * 2, nn = add(mul(e1, Math.cos(q)), mul(e2, Math.sin(q))); B.v(madd(pts[k], nn, r), nn, (i / sides) * cu, acc / tile, col); }
  }
  for (let k = 0; k < n - 1; k++) for (let i = 0; i < sides; i++) { const a0 = o + k * R + i, a1 = a0 + 1, b0 = a0 + R, b1 = b0 + 1; B.I.push(a0, a1, b1, a0, b1, b0); }
}
// a flat quad facing up: centre c, half-width hw along e (unit, flat), half-depth hd across
function hquad(B, c, e, hw, hd, uv, col, f) {
  const g = upx(e);
  quad(B, madd(madd(c, e, -hw), g, -hd), madd(madd(c, e, hw), g, -hd), madd(madd(c, e, hw), g, hd), madd(madd(c, e, -hw), g, hd), uv, col, f);
}
// a picture (an atlas region [u0, v0, u1, v1], v0 = its bottom) on a w x h rectangle: r = its right, u = its up, front = r x u
function plate(B, c, r, u, w, h, reg, col) {
  quad(B, madd(madd(c, r, -w / 2), u, -h / 2), madd(madd(c, r, w / 2), u, -h / 2), madd(madd(c, r, w / 2), u, h / 2), madd(madd(c, r, -w / 2), u, h / 2), reg, col || C_WHITE);
}
// a model's geometry, moved by the matrix M, into a batch
function addGeo(B, geo, M, col) {
  const P = geo.attributes.position, Nn = geo.attributes.normal, Uv = geo.attributes.uv, idx = geo.index, o = B.n, nm = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(M);
    if (Nn) n.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize(); else n.set(0, 1, 0);
    B.v([v.x, v.y, v.z], [n.x, n.y, n.z], Uv ? Uv.getX(i) : 0, Uv ? Uv.getY(i) : 0, col);
  }
  if (idx) for (let i = 0; i < idx.count; i++) B.I.push(o + idx.getX(i)); else for (let i = 0; i < P.count; i++) B.I.push(o + i);
}
// the height of a walkable strip at (x, z), or null off it
function stripH(s, x, z) {
  const dx = x - s.ax, dz = z - s.az, t = dx * s.ux + dz * s.uz;
  if (t < -0.05 || t > s.L + 0.05 || Math.abs(dz * s.ux - dx * s.uz) > s.hw) return null;
  const K = s.k, f = Math.max(0, Math.min(K.length - 1.001, t / s.step)), i = Math.floor(f);
  return K[i] + (K[Math.min(i + 1, K.length - 1)] - K[i]) * (f - i);
}

export class SwampProps {
  constructor(sw) {
    this._sw = sw; this._g = sw.g; this._w = sw.w; this._scene = sw.scene;
    this.casesTaken = [];   // saved: the sealed cases you opened (their numbers, 1..5)
    this._built = false; this._t = 0; this._reads = []; this._cases = []; this._fb = new Map(); this._zones = []; this._batches = new Map();
    this._mat = {}; this._myBoxes = new Set(); this._meshes = []; this._lamp = null; this._fx = null; this._coldNk = -1; this._stats = {};
    this._obs = new Map(); this._fence = null; this._gate = null; this._casePos = {}; this._glbMats = new Map(); this._postPts = []; this._cp = undefined; this._poleMesh = null;
  }

  // ---------------------------------------------------------------- helpers
  _b(grp, mk) { const k = grp + "|" + mk; let B = this._batches.get(k); if (!B) { B = new Batch(mk === "cold"); B.grp = grp; B.mk = mk; this._batches.set(k, B); } return B; }
  _gy(x, z) { return this._sw.ground(x, z); }
  _depth(x, z) { return this._sw.depth(x, z); }
  _dice(s) { return this._sw.dice(0x5b9900 + s); }
  _cell(x, z) { return "F" + Math.floor(x / FCELL) + "," + Math.floor(z / FCELL); }
  _spot(id) { return this._sw.spot(id) || (CFG.swamp.spots || []).find((s) => s.id === id) || null; }
  // what already lies on the ground in and around the swamp: the forest's mushrooms and its fallen trunks, in 16 m cells
  _index() {
    const B = swampBounds(), pad = 40, m = this._obs, F = this._g.forest;
    const put = (x, z, r) => { const k = Math.floor(x / 16) * 100003 + Math.floor(z / 16); let a = m.get(k); if (!a) m.set(k, (a = [])); a.push([x, z, r]); };
    const near = (x, z) => x > B.x0 - pad && x < B.x1 + pad && z > B.z0 - pad && z < B.z1 + pad;
    for (const s of (F && F.pickups) || []) if (s && Number.isFinite(s.x) && near(s.x, s.z)) put(s.x, s.z, 1.2);
    for (const t of (F && F.trunks) || []) {
      if (!t || !near(t.x, t.z)) continue;
      const n = Math.max(2, Math.ceil(t.L || 4)); for (let k = 0; k <= n; k++) { const f = k / n - 0.5; put(t.x + t.ux * f * t.L, t.z + t.uz * f * t.L, 1.0); }
    }
  }
  // is (x, z) taken by something that already stands there (pr = the piece's own radius)?
  _blocked(x, z, pr = 0) {
    for (const t of this._w.treesNear(x, z)) if (t.tag !== TAG && Math.hypot(t.x - x, t.z - z) < t.r + 0.8 + pr) return true;
    const q = pr + 0.4;
    for (const b of this._w.boxesNear(x, z, q)) { if (this._myBoxes.has(b)) continue; if (x > b.minX - q && x < b.maxX + q && z > b.minZ - q && z < b.maxZ + q) return true; }
    const kx = Math.floor(x / 16), kz = Math.floor(z / 16);
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const L = this._obs.get((kx + a) * 100003 + kz + c); if (L) for (const o of L) if (Math.hypot(o[0] - x, o[1] - z) < o[2] + pr) return true; }
    return false;
  }
  // the lab's ground (another part builds it): its rooms, its trench, the cut into the hill, the generator, the way to the door
  _labZone(x, z, pad = 0) {
    const T = CFG.swamp.lab.trench, mz = (T.z0 + T.z1) / 2;
    return inLabRect(x, z, pad) || inLabTrench(x, z, pad) || (x > 1255 - pad && x < 1290 + pad && z > -1135 - pad && z < -1115 + pad) ||
      (x > 1295 - pad && x < 1325 + pad && z > -1165 - pad && z < -1140 + pad) || (x > T.x0 - 16 - pad && x < T.x0 && Math.abs(z - mz) < 8 + pad);
  }
  _nearArrive(x, z, r) { for (const s of CFG.swamp.spots || []) if (s.arrive && Math.hypot(s.arrive[0] - x, s.arrive[1] - z) < r) return true; return false; }
  _inZone(x, z, pad = 0) { for (const [a, b, r] of this._zones) if (Math.hypot(a - x, b - z) < r + pad) return true; return false; }
  // dry, free ground for a piece of radius pr
  _free(x, z, pr = 0.5) { return inSwamp(x, z) && this._depth(x, z) < -0.05 && !this._blocked(x, z, pr) && !this._labZone(x, z, 6) && !this._nearArrive(x, z, 3) && !inStillPond(x, z, 2); }
  // the nearest spot around (x, z) that ok() accepts (a spiral of the module's own dice), or null
  _search(x, z, ok, salt, maxR = 14) {
    if (ok(x, z)) return [x, z];
    const r = this._dice(0x700 + salt);
    for (let i = 1; i <= 120; i++) { const d = (i / 120) * maxR, a = r() * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (ok(px, pz)) return [px, pz]; }
    return null;
  }
  _col(x, z, r, y0, y1) { this._w.addTree(x, z, r, TAG, y0, y1); this._stats.cols = (this._stats.cols || 0) + 1; }
  // colliders every `step` m from a to b ([x, z])
  _colLine(a, b, r, step, y0, y1) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step)); for (let i = 0; i <= n; i++) { const t = i / n; this._col(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r, y0, y1); } }
  _box(x0, x1, y0, y1, z0, z1) { this._w.addBox(x0, x1, y0, y1, z0, z1); const b = this._w.boxes[this._w.boxes.length - 1]; this._myBoxes.add(b); this._stats.boxes = (this._stats.boxes || 0) + 1; return b; }
  // a walkable strip from a to b ([x, z]), half-width hw, its height hfn(t) at t m along it (sampled every `step` m)
  _strip(ax, az, bx, bz, hw, hfn, surf, step = 1) {
    const L = Math.hypot(bx - ax, bz - az) || 0.01, n = Math.max(1, Math.ceil(L / step)), st = L / n, k = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) k[i] = typeof hfn === "number" ? hfn : hfn(i * st);
    const s = { ax, az, ux: (bx - ax) / L, uz: (bz - az) / L, L, hw, step: st, k, surf };
    const x0 = Math.min(ax, bx) - hw, x1 = Math.max(ax, bx) + hw, z0 = Math.min(az, bz) - hw, z1 = Math.max(az, bz) + hw;
    for (let i = Math.floor(x0 / FB); i <= Math.floor(x1 / FB); i++) for (let j = Math.floor(z0 / FB); j <= Math.floor(z1 / FB); j++) { const key = i * 100003 + j; let a = this._fb.get(key); if (!a) this._fb.set(key, (a = [])); a.push(s); }
    this._stats.floors = (this._stats.floors || 0) + 1;
    return s;
  }
  // a flat walkable rectangle: centre, its long axis e ([x, z], unit), half-length hl, half-width hw, height y
  _rect(cx, cz, e, hl, hw, y, surf) { return this._strip(cx - e[0] * hl, cz - e[1] * hl, cx + e[0] * hl, cz + e[1] * hl, hw, y, surf, hl * 2 + 1); }
  // something to read on E: its text is shown as a toast
  _readable(x, z, y, lk, text) { if (text) this._reads.push({ x, z, y, lk, text }); }

  // ---------------------------------------------------------------- materials (shared by every site) and the picture atlas
  _mkMats() {
    const w = this._w, M = this._mat;
    const std = (id, fb, rough) => { const m = w.mat(id, 1, 1, fb); m.vertexColors = true; m.roughness = rough; return m; };
    M.rust = std("t_rustmetal", 0x6b3d22, 0.84);
    M.panel = std("t_labwall", 0x8a8a80, 0.95);
    M.deck = std("t_metalfloor", 0x5a4a3e, 0.86);
    M.bark = std("t_bark", 0x4a3b2a, 1);
    M.moss = std("t_swampmoss", 0x4b5a2e, 1);
    M.soil = std("t_soil", 0x4a3a2a, 1);
    // the atlas: chain-link, the plaques, tags, labels, painted numbers, frost - cut out by alpha; its alpha is lifted as it
    // shrinks with distance so thin wire does not fade to nothing
    const at = new THREE.CanvasTexture(this._atlas()); at.colorSpace = THREE.SRGBColorSpace; at.anisotropy = 4;
    M.atlas = new THREE.MeshStandardMaterial({ map: at, alphaTest: 0.35, side: THREE.DoubleSide, vertexColors: true, roughness: 0.9, metalness: 0 });
    M.atlas.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n{ vec2 swd = vMapUv * 2048.0; float swL = max(0.0, 0.5 * log2(max(max(dot(dFdx(swd), dFdx(swd)), dot(dFdy(swd), dFdy(swd))), 1e-6))); diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + swL * 0.45)); }");
    };
    M.atlas.customProgramCacheKey = () => "swpropatlas99";
    if (M.atlas.extensions) M.atlas.extensions.derivatives = true;
    // the dome's glass: grimy, some panes cracked (right half of its picture)
    M.glass = new THREE.MeshStandardMaterial({ map: this._glassTex(), color: 0xd6e6da, roughness: 0.16, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexColors: true });
    // the Still Pond's fog sheets and the pipe's oily slick: unlit, faded out close to the eye (the "mf" flag)
    M.cold = new THREE.MeshBasicMaterial({ map: this._coldTex(), transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexColors: true, color: 0xdfe4e8 });
    M.cold.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float mf; varying float vMf; varying vec3 vColdW;").replace("#include <project_vertex>", "#include <project_vertex>\nvMf = mf; vColdW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vMf; varying vec3 vColdW;").replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.a *= mix(1.0, smoothstep(1.5, 7.0, distance(cameraPosition, vColdW)), vMf);");
    };
    M.cold.customProgramCacheKey = () => "swpropcold99";
    // the dome's floodlight
    M.lamp = new THREE.MeshStandardMaterial({ color: 0x3b362c, emissive: 0xffdca6, emissiveIntensity: 0, roughness: 0.4, metalness: 0 });
  }
  _glassTex() {
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = 256; const c = cv.getContext("2d"), r = this._dice(0x9100);
    for (const ox of [0, 256]) {
      const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "rgba(200,214,200,0.22)"); g.addColorStop(1, "rgba(120,130,100,0.5)"); c.fillStyle = g; c.fillRect(ox, 0, 256, 256);
      for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(${(70 + r() * 40) | 0},${(80 + r() * 30) | 0},${(50 + r() * 20) | 0},${(0.06 + r() * 0.12).toFixed(3)})`; c.fillRect(ox + r() * 250, r() * 120, 2 + r() * 6, 60 + r() * 196); }
      for (let i = 0; i < 18; i++) { const px = ox + 20 + r() * 216, py = 150 + r() * 106, rad = 10 + r() * 30, gg = c.createRadialGradient(px, py, 0, px, py, rad); gg.addColorStop(0, "rgba(60,80,40,0.35)"); gg.addColorStop(1, "rgba(60,80,40,0)"); c.fillStyle = gg; c.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
    }
    c.save(); c.beginPath(); c.rect(256, 0, 256, 256); c.clip();
    c.strokeStyle = "rgba(235,245,240,0.85)"; c.lineWidth = 1.4;
    const cx = 346 + r() * 76, cy = 80 + r() * 96;
    for (let i = 0; i < 11; i++) { let a = r() * Math.PI * 2, px = cx, py = cy; c.beginPath(); c.moveTo(px, py); for (let k = 0; k < 8; k++) { a += (r() - 0.5) * 0.6; px += Math.cos(a) * (10 + r() * 22); py += Math.sin(a) * (10 + r() * 22); c.lineTo(px, py); } c.stroke(); }
    for (let k = 1; k <= 3; k++) { c.beginPath(); for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2, d = k * (16 + r() * 8), px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d; if (i) c.lineTo(px, py); else c.moveTo(px, py); } c.stroke(); }
    c.restore();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  _coldTex() {
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = 256; const c = cv.getContext("2d"), r = this._dice(0x9200);
    c.save(); c.beginPath(); c.rect(0, 0, 256, 256); c.clip();
    for (let i = 0; i < 46; i++) { const x = 64 + r() * 128, y = 64 + r() * 128, rad = 20 + r() * 44, g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, "rgba(255,255,255,0.2)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    c.restore();
    c.save(); c.beginPath(); c.rect(256, 0, 256, 256); c.clip();
    for (let i = 0; i < 26; i++) { const x = 320 + r() * 128, y = 64 + r() * 128, rad = 16 + r() * 48, hue = (r() * 360) | 0, g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, `hsla(${hue},70%,55%,0.22)`); g.addColorStop(0.6, `hsla(${(hue + 120) % 360},60%,40%,0.14)`); g.addColorStop(1, "hsla(0,0%,0%,0)"); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    c.restore();
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  // the atlas (2048 px): four chain-link panels on top, the pictures packed on shelves below; this._reg[id] = [u0, v0, u1, v1]
  _atlas() {
    const S = 2048, cv = document.createElement("canvas"); cv.width = S; cv.height = S;
    const c = cv.getContext("2d"), r = this._dice(0x9000), A = (this._reg = {});
    const reg = (x, y, w, h) => [(x + 1) / S, 1 - (y + h - 1) / S, (x + w - 1) / S, 1 - (y + 1) / S];
    c.clearRect(0, 0, S, S);
    for (let k = 0; k < 4; k++) { const x = (k % 2) * 1024, y = Math.floor(k / 2) * 640; this._link(c, x, y, 1024, 640, k, r); A["link" + k] = reg(x, y, 1024, 640); }
    const P = (STR.swamp && STR.swamp.plaque) || {}, items = [["docks", 512, 320], ["gate", 512, 256], ["frost0", 256, 256], ["frost1", 256, 256]];
    for (let i = 0; i < 3; i++) items.push(["crate" + i, 320, 160]);
    items.push(["valve", 240, 150]);
    for (let i = 0; i < 4; i++) items.push(["paint" + i, 288, 144]);
    items.push(["foam", 128, 128], ["cages", 448, 112], ["dome", 448, 112]);
    for (let i = 0; i < 3; i++) items.push(["row" + i, 176, 88]);
    items.push(["collar", 144, 88]);
    for (let i = 0; i < 12; i++) items.push(["pole" + i, 112, 56]);
    items.sort((a, b) => b[2] - a[2]);
    let x = 0, y = 1284, sh = 0;
    for (const [id, w, h] of items) {
      if (x + w > S) { x = 0; y += sh + 8; sh = 0; }
      if (y + h > S) { console.warn("swamp props: the atlas is full at", id); break; }
      c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
      try { this._drawItem(c, id, x, y, w, h, r, P); } catch (e) { console.warn("swamp props: atlas", id, e); }
      c.restore();
      A[id] = reg(x, y, w, h); x += w + 8; sh = Math.max(sh, h);
    }
    return cv;
  }
  _poleName(i) { return String(((STR.swamp && STR.swamp.plaque) || {}).pole || "S-%n").replace("%n", String(i + 1).padStart(2, "0")); }
  _drawItem(c, id, x, y, w, h, r, P) {
    const pick = (v, i) => (Array.isArray(v) ? v[i] : v) || "";
    if (id === "gate") this._enamel(c, x, y, w, h, String(P.gate || "").split(" · "), r, { ink: "#1f3a2c", bg: "#d9d2bd" });
    else if (id === "docks") this._enamel(c, x, y, w, h, this._wrap(String(P.docks || ""), 14), r, { ink: "#7a1a14", bg: "#e0d8c4" });
    else if (id === "cages" || id === "dome") this._enamel(c, x, y, w, h, [String(P[id] || "")], r, { ink: "#1f2a30", bg: "#cfd0c4" });
    else if (id.startsWith("row")) this._stamped(c, x, y, w, h, [String(pick(P.rows, +id.slice(3)))], r);
    else if (id === "valve") this._stamped(c, x, y, w, h, String(P.valve || "").split(" · "), r);
    else if (id === "collar") this._stamped(c, x, y, w, h, [String(P.collar || "")], r);
    else if (id.startsWith("pole")) this._stamped(c, x, y, w, h, [this._poleName(+id.slice(4))], r);
    else if (id.startsWith("crate")) this._stencil(c, x, y, w, h, String(pick(P.crates, +id.slice(5))).split(" · "), r);
    else if (id.startsWith("paint")) this._painted(c, x, y, w, h, String(pick(P.painted, +id.slice(5))), r);
    else if (id.startsWith("frost")) this._frost(c, x, y, w, h, r);
    else if (id === "foam") this._foam(c, x, y, w, h, r);
  }
  _wrap(t, n) { const out = []; let line = ""; for (const wd of t.split(/\s+/).filter(Boolean)) { if (line && (line + " " + wd).length > n) { out.push(line); line = wd; } else line = line ? line + " " + wd : wd; } if (line) out.push(line); return out.length ? out : [""]; }
  // the biggest bold font (up to `size` px) at which t fits in maxW
  _fit(c, t, maxW, size, weight = "bold") { let s = Math.max(8, Math.floor(size)); for (; s > 8; s -= 2) { c.font = `${weight} ${s}px ${FONT}`; if (c.measureText(t).width <= maxW) break; } c.font = `${weight} ${s}px ${FONT}`; return s; }
  _rrect(c, x, y, w, h, q) { c.beginPath(); c.moveTo(x + q, y); c.lineTo(x + w - q, y); c.arcTo(x + w, y, x + w, y + q, q); c.lineTo(x + w, y + h - q); c.arcTo(x + w, y + h, x + w - q, y + h, q); c.lineTo(x + q, y + h); c.arcTo(x, y + h, x, y + h - q, q); c.lineTo(x, y + q); c.arcTo(x, y, x + q, y, q); c.closePath(); }
  // an enamel sign on rusted iron: border, words, grime from the top, chips down to the rust
  _enamel(c, x, y, w, h, lines, r, o) {
    const q = Math.min(w, h) * 0.08, n = lines.length, lh = (h - 48) / n;
    c.fillStyle = "#5a3522"; c.fillRect(x, y, w, h);
    c.fillStyle = o.bg; this._rrect(c, x + 6, y + 6, w - 12, h - 12, q); c.fill();
    c.lineWidth = Math.max(4, h * 0.03); c.strokeStyle = o.ink; this._rrect(c, x + 16, y + 16, w - 32, h - 32, q * 0.7); c.stroke();
    c.fillStyle = o.ink; c.textAlign = "center"; c.textBaseline = "middle";
    lines.forEach((t, i) => { this._fit(c, t, w - 64, lh * (i === 0 && n > 1 ? 0.84 : 0.72)); c.fillText(t, x + w / 2, y + 24 + lh * (i + 0.5)); });
    this._grime(c, x, y, w, h, r, 1); this._chipsRust(c, x, y, w, h, r, 16);
  }
  // a stamped steel tag: the letters pressed in, a light edge under them
  _stamped(c, x, y, w, h, lines, r) {
    const g = c.createLinearGradient(x, y, x, y + h), n = lines.length, lh = (h - 16) / n; g.addColorStop(0, "#8d8a80"); g.addColorStop(1, "#5f5b52"); c.fillStyle = g; c.fillRect(x, y, w, h);
    c.fillStyle = "#2a2622"; for (const [hx, hy] of [[x + 9, y + 9], [x + w - 9, y + 9], [x + 9, y + h - 9], [x + w - 9, y + h - 9]]) { c.beginPath(); c.arc(hx, hy, 3.2, 0, 7); c.fill(); }
    c.textAlign = "center"; c.textBaseline = "middle";
    lines.forEach((t, i) => { this._fit(c, t, w - 26, lh * 0.8); const cy = y + 8 + lh * (i + 0.5); c.fillStyle = "rgba(255,250,235,0.35)"; c.fillText(t, x + w / 2 + 1.2, cy + 1.4); c.fillStyle = "#24201c"; c.fillText(t, x + w / 2, cy); });
    this._grime(c, x, y, w, h, r, 0.5); this._chipsRust(c, x, y, w, h, r, 7);
  }
  // stencilled words straight on a crate (no background), worn
  _stencil(c, x, y, w, h, lines, r) {
    const n = lines.length, lh = (h - 12) / n;
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "rgba(226,214,180,0.92)";
    lines.forEach((t, i) => { this._fit(c, t, w - 20, lh * 0.82); c.fillText(t, x + w / 2, y + 6 + lh * (i + 0.5)); });
    c.globalCompositeOperation = "destination-out"; c.fillStyle = "rgba(0,0,0,1)";
    for (let i = 0; i < 26; i++) c.fillRect(x + r() * w, y + r() * h, 1.5 + r() * 2, 3 + r() * 10);
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(0,0,0,${(0.3 + r() * 0.7).toFixed(3)})`; c.beginPath(); c.arc(x + r() * w, y + r() * h, 0.6 + r() * 2.6, 0, 7); c.fill(); }
    c.globalCompositeOperation = "source-over";
  }
  // a big painted number, faded and flaking (no background)
  _painted(c, x, y, w, h, t, r) {
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "rgba(214,196,150,0.88)";
    this._fit(c, t, w - 24, h * 0.86, "900"); c.fillText(t, x + w / 2, y + h * 0.54);
    c.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 520; i++) { c.fillStyle = `rgba(0,0,0,${(0.25 + r() * 0.75).toFixed(3)})`; const s = 1 + r() * 5; c.fillRect(x + r() * w, y + r() * h, s * (0.6 + r()), s * (0.4 + r() * 0.6)); }
    c.fillStyle = "rgba(0,0,0,0.9)"; for (let i = 0; i < 9; i++) { c.beginPath(); c.ellipse(x + r() * w, y + r() * h, 6 + r() * 16, 3 + r() * 8, r() * 3, 0, 7); c.fill(); }
    c.globalCompositeOperation = "source-over";
  }
  _grime(c, x, y, w, h, r, k) {
    const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, `rgba(50,38,22,${(0.28 * k).toFixed(3)})`); g.addColorStop(0.4, "rgba(50,38,22,0)"); g.addColorStop(1, `rgba(40,34,20,${(0.22 * k).toFixed(3)})`); c.fillStyle = g; c.fillRect(x, y, w, h);
    for (let i = 0; i < 22 * k; i++) { c.fillStyle = `rgba(92,52,24,${(0.08 + r() * 0.14).toFixed(3)})`; c.fillRect(x + r() * w, y + r() * h * 0.5, 1.5 + r() * 4, 10 + r() * h * 0.6); }
  }
  _chipsRust(c, x, y, w, h, r, n) {
    for (let i = 0; i < n; i++) {
      const edge = r() < 0.6, px = edge ? (r() < 0.5 ? x + r() * 26 : x + w - r() * 26) : x + r() * w, py = edge ? y + r() * h : (r() < 0.5 ? y + r() * 22 : y + h - r() * 22), rad = 3 + r() * 11;
      c.fillStyle = r() < 0.5 ? "#6b3a1f" : "#83461f"; c.beginPath();
      for (let k = 0; k <= 9; k++) { const a = (k / 9) * Math.PI * 2, f = 0.6 + r() * 0.6, qx = px + Math.cos(a) * rad * f, qy = py + Math.sin(a) * rad * f; if (k) c.lineTo(qx, qy); else c.moveTo(qx, qy); }
      c.closePath(); c.fill();
    }
  }
  // frost: a glaze of ice crystals with needles growing out of it
  _frost(c, x, y, w, h, r) {
    const cx = x + w / 2, cy = y + h / 2, R = w / 2;
    for (let i = 0; i < 40; i++) { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R * 0.55, px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d, rad = R * (0.16 + r() * 0.22), g = c.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, "rgba(236,245,255,0.5)"); g.addColorStop(1, "rgba(236,245,255,0)"); c.fillStyle = g; c.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
    c.strokeStyle = "rgba(250,253,255,0.92)"; c.lineCap = "round";
    for (let i = 0; i < 140; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R * 0.8, px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d, L = 6 + r() * 20 * (1 - d / R), b = r() * Math.PI * 2;
      c.lineWidth = 0.8 + r() * 1.4; c.beginPath(); c.moveTo(px, py); c.lineTo(px + Math.cos(b) * L, py + Math.sin(b) * L);
      for (let k = 1; k <= 2; k++) { const f = k / 3, qx = px + Math.cos(b) * L * f, qy = py + Math.sin(b) * L * f, s = L * 0.35; c.moveTo(qx, qy); c.lineTo(qx + Math.cos(b + 0.7) * s, qy + Math.sin(b + 0.7) * s); c.moveTo(qx, qy); c.lineTo(qx + Math.cos(b - 0.7) * s, qy + Math.sin(b - 0.7) * s); }
      c.stroke();
    }
  }
  // the grey foam inside a case, with the empty pocket where the drive lay
  _foam(c, x, y, w, h, r) {
    c.fillStyle = "#3a3936"; c.fillRect(x, y, w, h);
    for (let i = 0; i < 400; i++) { c.fillStyle = r() < 0.5 ? "rgba(20,20,18,0.3)" : "rgba(84,82,76,0.3)"; c.fillRect(x + r() * w, y + r() * h, 1 + r() * 2, 1 + r() * 2); }
    c.fillStyle = "#161514"; c.fillRect(x + w * 0.3, y + h * 0.36, w * 0.4, h * 0.28);
    c.strokeStyle = "rgba(90,88,82,0.8)"; c.lineWidth = 2; c.strokeRect(x + w * 0.3, y + h * 0.36, w * 0.4, h * 0.28);
  }
  // rusted chain-link: k = 0 whole, 1 torn from the top, 2 eaten away at the foot, 3 a big hole low down
  _link(c, x, y, w, h, k, r) {
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
    for (const [lw, col] of [[3.6, "rgba(52,40,32,1)"], [1.4, "rgba(150,138,124,1)"]]) {
      c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
      for (let d = -h; d < w + h; d += 17) { c.moveTo(x + d, y); c.lineTo(x + d + h, y + h); c.moveTo(x + d + h, y); c.lineTo(x + d, y + h); }
      c.stroke();
    }
    c.strokeStyle = "rgba(60,46,36,1)"; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y + 3); c.lineTo(x + w, y + 3); c.moveTo(x, y + h - 3); c.lineTo(x + w, y + h - 3); c.stroke();
    c.globalCompositeOperation = "source-atop";
    for (let i = 0; i < 90; i++) { const px = x + r() * w, py = y + r() * h, rad = 20 + r() * 90, g = c.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(${(120 + r() * 40) | 0},${(52 + r() * 20) | 0},${(22 + r() * 10) | 0},${(0.5 + r() * 0.4).toFixed(3)})`); g.addColorStop(1, "rgba(110,50,22,0)"); c.fillStyle = g; c.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
    const gf = c.createLinearGradient(0, y + h * 0.55, 0, y + h); gf.addColorStop(0, "rgba(100,45,18,0)"); gf.addColorStop(1, "rgba(100,45,18,0.75)"); c.fillStyle = gf; c.fillRect(x, y, w, h);
    c.globalCompositeOperation = "destination-out"; c.fillStyle = "rgba(0,0,0,1)";
    const blob = (bx, by, rx, ry, n) => { c.beginPath(); for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, f = 0.7 + r() * 0.5, px = bx + Math.cos(a) * rx * f, py = by + Math.sin(a) * ry * f; if (i) c.lineTo(px, py); else c.moveTo(px, py); } c.closePath(); c.fill(); };
    for (let i = 0; i < 5; i++) blob(x + r() * w, y + r() * h, 6 + r() * 14, 6 + r() * 14, 9);
    if (k === 1) { let px = x + w * 0.38, py = y; c.beginPath(); c.moveTo(px, py); for (let i = 0; i < 12; i++) { px += (r() - 0.35) * 40; py += h * 0.06; c.lineTo(px, py); } for (let i = 0; i < 12; i++) { px += (r() - 0.2) * 40; py -= h * 0.06; c.lineTo(px + 40, py); } c.closePath(); c.fill(); }
    if (k === 2) for (let i = 0; i < 26; i++) blob(x + r() * w, y + h * (0.78 + r() * 0.25), 14 + r() * 40, 8 + r() * 26, 10);
    if (k === 3) blob(x + w * (0.35 + r() * 0.3), y + h * 0.72, w * 0.2, h * 0.3, 16);
    c.globalCompositeOperation = "source-over"; c.restore();
  }

  // ---------------------------------------------------------------- the build (swamp.js: before the plants are scattered)
  build() {
    const t0 = performance.now();
    this._index();
    this._mkMats();
    try { this._fencePath(); } catch (e) { console.error("swamp props: fence line", e); }
    const sites = [["gate", () => this._buildGate()], ["cages", () => this._buildCages()], ["rows", () => this._buildRows()], ["docks", () => this._buildDocks()],
      ["dome", () => this._buildDome()], ["pipe", () => this._buildPipe()], ["bones", () => this._buildBones()], ["walkways", () => this._buildWalkways()],
      ["labcrate", () => this._buildLabCrate()], ["pond", () => this._buildPond()], ["fence", () => this._buildFence()], ["poles", () => this._buildPoles()], ["cases", () => this._buildCases()]];
    for (const [id, fn] of sites) { try { fn(); } catch (e) { console.error("swamp props:", id, e); } }
    this._finish();
    this._built = true; this._stats.ms = Math.round(performance.now() - t0);
  }

  // ---------------------------------------------------------------- the fence line: 20 m inside the drawn outline, all round
  _fencePath() {
    const P = CFG.swamp.poly, D = 20, n = P.length, pts = [], ok = (x, z) => Math.abs(swampEdgeDist(x, z) - D) < 0.06;
    const inward = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; let nx = -dz / L, nz = dx / L; if (!inSwamp((a[0] + b[0]) / 2 + nx * 0.5, (a[1] + b[1]) / 2 + nz * 0.5)) { nx = -nx; nz = -nz; } return [nx, nz, L, dx / L, dz / L]; };
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], c = P[(i + 2) % n], [nx, nz, L, ux, uz] = inward(a, b);
      if (L < 0.01) continue;
      for (let s = 0; s <= L; s += 0.5) { const x = a[0] + ux * s + nx * D, z = a[1] + uz * s + nz * D; if (ok(x, z)) pts.push([x, z]); }
      // round the corner at b (a gap only opens there where the outline bends inward)
      const [mx, mz, L2] = inward(b, c); if (L2 < 0.01) continue;
      const a0 = Math.atan2(nz, nx); let da = Math.atan2(mz, mx) - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      const steps = Math.ceil((Math.abs(da) * D) / 0.5);
      for (let k = 1; k < steps; k++) { const q = a0 + (da * k) / steps, x = b[0] + Math.cos(q) * D, z = b[1] + Math.sin(q) * D; if (ok(x, z)) pts.push([x, z]); }
    }
    const runs = []; let cur = [];
    for (const p of pts) { if (cur.length && Math.hypot(p[0] - cur[cur.length - 1][0], p[1] - cur[cur.length - 1][1]) > 3) { runs.push(cur); cur = []; } cur.push(p); }
    if (cur.length) runs.push(cur);
    let closed = false;
    if (runs.length > 1) { const f = runs[0], l = runs[runs.length - 1]; if (Math.hypot(f[0][0] - l[l.length - 1][0], f[0][1] - l[l.length - 1][1]) <= 3) { runs[0] = l.concat(f); runs.pop(); } }
    if (runs.length === 1) { const f = runs[0]; closed = f.length > 10 && Math.hypot(f[0][0] - f[f.length - 1][0], f[0][1] - f[f.length - 1][1]) <= 3; }
    const out = [];
    for (const run of runs) {
      if (run.length < 2) continue;
      const posts = [run[0].slice()]; let acc = 0;
      for (let i = 1; i < run.length; i++) {
        const a = run[i - 1], b = run[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let s = 0;
        while (acc + (L - s) >= 3) { const t = s + (3 - acc); posts.push([a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L]); s = t; acc = 0; }
        acc += L - s;
      }
      if (closed && posts.length > 2 && Math.hypot(posts[0][0] - posts[posts.length - 1][0], posts[0][1] - posts[posts.length - 1][1]) < 1.2) posts.pop();
      out.push(posts);
    }
    this._fence = { runs: out, closed: closed && out.length === 1 };
  }
  // the fence's direction at post i, and the side that faces the swamp
  _tn(run, i) {
    const a = run[Math.max(0, i - 1)], b = run[Math.min(run.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, tx = dx / L, tz = dz / L, p = run[i];
    let nx = -tz, nz = tx; if (swampEdgeDist(p[0] + nx * 0.6, p[1] + nz * 0.6) < swampEdgeDist(p[0], p[1])) { nx = -nx; nz = -nz; }
    return [tx, tz, nx, nz];
  }
  // a gate leaf or a fence section in a frame: corners p0 (foot, hinge) p1 (foot) p2 (top) p3 (top, hinge)
  _leaf(Br, Ba, p0, p1, p2, p3, W, r, reg) {
    const col = jit(C_RUST2, r), q = 0.035, R = reg || this._reg.link0, u1 = R[0] + (R[2] - R[0]) * Math.min(1, W / 3);
    tube(Br, p0, p1, q, q, 5, col); tube(Br, p3, p2, q, q, 5, col); tube(Br, p0, p3, q, q, 5, col, 1, 2); tube(Br, p1, p2, q, q, 5, col, 1, 2); tube(Br, p0, p2, q * 0.7, q * 0.7, 4, col);
    quad(Ba, p0, p1, p2, p3, [R[0], R[1], u1, R[3]], jit(C_LINK, r));
  }

  // ---------------------------------------------------------------- the old gate (its plaque on the left pillar, 3-20 on the right)
  _buildGate() {
    const sp = this._spot("sw_gate"), F = this._fence; if (!sp || !F) return;
    let best = null, bd = 12;
    F.runs.forEach((run, ri) => run.forEach((p, i) => { const d = Math.hypot(p[0] - sp.x, p[1] - sp.z); if (d < bd) { bd = d; best = [ri, i]; } }));
    if (!best) return;
    const run = F.runs[best[0]], [gx, gz] = run[best[1]], [tx, tz, nx, nz] = this._tn(run, best[1]), T = [tx, 0, tz], N = [nx, 0, nz], TZ = cross(T, UP);
    const at = (u, v) => [gx + tx * u + nx * v, gz + tz * u + nz * v], r = this._dice(0x6a7e), P = STR.swamp.plaque || {};
    const Br = this._b("gate", "rust"), Bp = this._b("gate", "panel"), Ba = this._b("gate", "atlas"), Bm = this._b("gate", "moss");
    this._gate = { x: gx, z: gz, tx, tz, nx, nz };
    const pil = [];
    for (const s of [-1, 1]) {
      const [px, pz] = at(2.62 * s, 0), gs = [[0, 0], [0.36, 0.36], [-0.36, 0.36], [0.36, -0.36], [-0.36, -0.36]].map(([a, b]) => this._gy(px + a, pz + b)), g0 = Math.min(...gs), g1 = Math.max(...gs), top = g1 + 3.55;
      box(Bp, [px, (g0 - 0.3 + top) / 2, pz], T, UP, TZ, 0.36, (top - g0 + 0.3) / 2, 0.36, jit(C_CONC, r), 1, 8);
      box(Bp, [px, top + 0.07, pz], T, UP, TZ, 0.43, 0.07, 0.43, jit(C_CONC2, r), 1, 8);
      box(Bm, [px + (r() - 0.5) * 0.1, top + 0.15, pz + (r() - 0.5) * 0.1], T, UP, TZ, 0.34, 0.025, 0.37, C_MOSS, 1, 8);
      for (const hy of [0.45, 1.95]) { const h = at(2.27 * s, 0); box(Br, [h[0], g1 + hy, h[1]], T, UP, TZ, 0.05, 0.07, 0.05, C_DARK); }
      this._col(px, pz, 0.5);
      pil.push({ px, pz, g0, g1, top });
    }
    // the left leaf hangs open, swung 100 degrees in; the right one lies flat inside, torn off its hinges
    const hl = at(-2.2, 0), gl = this._gy(hl[0], hl[1]) + 0.1, dL = add(mul(T, Math.cos(100 * DEG)), mul(N, Math.sin(100 * DEG)));
    const L0 = [hl[0], gl, hl[1]], L1 = madd(L0, dL, 2.1);
    this._leaf(Br, Ba, L0, L1, add(L1, [0, 2.3, 0]), add(L0, [0, 2.3, 0]), 2.1, r, this._reg.link0);
    for (let k = 0; k <= 4; k++) { const f = 0.12 + (k / 4) * 1.92; this._col(hl[0] + dL[0] * f, hl[1] + dL[2] * f, 0.2); }
    const dR = rotA(mul(T, -1), UP, -16 * DEG), uR = norm(sub(N, mul(dR, dot(N, dR)))), q0 = at(2.35, 0.6), y = (x, z) => this._gy(x, z) + 0.07;
    const c0 = [q0[0], 0, q0[1]], c1 = madd(c0, dR, 2.1), c2 = madd(c1, uR, 2.3), c3 = madd(c0, uR, 2.3);
    for (const c of [c0, c1, c2, c3]) c[1] = y(c[0], c[2]);
    this._leaf(Br, Ba, c0, c1, c2, c3, 2.1, r, this._reg.link2);
    // the cut chain and its padlock on the ground
    let cx = at(0.2, 1.0)[0], cz = at(0.2, 1.0)[1], ca = Math.atan2(tz, tx) + (r() - 0.5);
    for (let k = 0; k < 8; k++) {
      const ux = Math.cos(ca), uz = Math.sin(ca), cy = this._gy(cx, cz) + 0.03, a = [cx, cy, cz], b = [cx + ux * 0.1, cy, cz + uz * 0.1], ay = k % 2 ? UP : norm([-uz, 0, ux]);
      box(Br, mul(add(a, b), 0.5), [ux, 0, uz], ay, cross([ux, 0, uz], ay), 0.055, 0.022, 0.008, C_DARK);
      cx += ux * 0.085; cz += uz * 0.085; ca += (r() - 0.5) * 0.7;
    }
    { const py = this._gy(cx, cz) + 0.045, e = [Math.cos(ca), 0, Math.sin(ca)]; box(Br, [cx, py, cz], e, UP, cross(e, UP), 0.035, 0.04, 0.015, C_DARK); bent(Br, [[cx - e[0] * 0.022, py + 0.04, cz - e[2] * 0.022], [cx - e[0] * 0.02, py + 0.075, cz - e[2] * 0.02], [cx, py + 0.09, cz], [cx + e[0] * 0.02, py + 0.075, cz + e[2] * 0.02]], [0.006, 0.006, 0.006, 0.006], 4, C_DARK); }
    // the plaque, on the left pillar's outer face (you read it coming in from the forest)
    const f = mul(N, -1), fr = upx(f), pq = at(-2.62, -0.372), yq = pil[0].g1 + 1.75;
    box(Br, [pq[0], yq, pq[1]], fr, UP, f, 0.49, 0.255, 0.012, jit(C_RUST2, r));
    plate(Ba, [pq[0] + f[0] * 0.014, yq, pq[1] + f[2] * 0.014], fr, UP, 0.9, 0.45, this._reg.gate);
    this._readable(pq[0] + f[0] * 0.3, pq[1] + f[2] * 0.3, pil[0].g1 + 0.6, "readPlaque", P.gate);
    // 3-20, faded paint on the right pillar's inner face
    const pr = at(2.62, 0.364);
    plate(Ba, [pr[0], pil[1].g1 + 1.45, pr[1]], upx(N), UP, 0.62, 0.31, this._reg.paint3, [0.82, 0.8, 0.76]);
    // the first sealed case, inside beside a pillar
    for (const [u, v] of [[3.4, 1.3], [-3.5, 1.6], [3.7, 2.4], [-3.8, 2.6], [4.6, 1.8]]) {
      const [x, z] = at(u, v); if (!this._free(x, z, 0.6)) continue;
      this._casePos[1] = { x, z, fx: -tx * Math.sign(u) * 0.6 + nx * 0.4, fz: -tz * Math.sign(u) * 0.6 + nz * 0.4 }; break;
    }
    this._sw.keepOut(gx, gz, 6.5);
  }

  // ---------------------------------------------------------------- the fence: rusted posts and mesh, many down or leaning, roots through it
  _buildFence() {
    const F = this._fence; if (!F || !this._reg) return;
    const r = this._dice(0xf00), rs = this._dice(0xf01), rp = this._dice(0xf02), G = this._gate, H = 2.1;
    let nPanels = 0, nPosts = 0, nGaps = 0;
    for (const run of F.runs) {
      const n = run.length, posts = [];
      for (let i = 0; i < n; i++) {
        let [x, z] = run[i], gate = false;
        if (G) {
          const ds = Math.hypot(x - G.x, z - G.z);
          if (ds < 1.5) { posts.push(null); continue; }
          if (ds <= 3.4) { const s = (x - G.x) * G.tx + (z - G.z) * G.tz >= 0 ? 1 : -1; x = G.x + G.tx * 2.98 * s; z = G.z + G.tz * 2.98 * s; gate = true; }
        }
        const ok = gate || (inSwamp(x, z) && this._depth(x, z) <= -0.05 && !this._blocked(x, z, 0.08) && !this._labZone(x, z, 10) && !this._nearArrive(x, z, 4) && !this._inZone(x, z, 1.5) && !inStillPond(x, z, 6));
        posts.push(ok ? { x, z, gate } : null);
      }
      const np = F.closed ? n : n - 1, kinds = new Array(n).fill(null);
      let blockRun = 0, prevGap = true;
      for (let i = 0; i < np; i++) {
        const A = posts[i], B = posts[(i + 1) % n], r1 = r(), r2 = r(), r3 = r(), r4 = r(), r5 = r(), r6 = r();
        const L = A && B ? Math.hypot(B.x - A.x, B.z - A.z) : 0;
        if (!A || !B || (A.gate && B.gate) || L < 0.5 || L > 4.6 || (F.closed && i === 0)) { blockRun = 0; prevGap = true; nGaps++; continue; }
        let kind = r1 < 0.36 ? "up" : r1 < 0.5 ? "torn" : r1 < 0.64 ? "lean" : r1 < 0.8 ? "down" : "gone";
        for (const t of [0.25, 0.5, 0.75]) { const x = A.x + (B.x - A.x) * t, z = A.z + (B.z - A.z) * t; if (this._depth(x, z) > -0.02 || this._blocked(x, z, 0.05)) kind = "gone"; }
        // update 99: every collider along a standing panel keeps clear of the old trees too (three samples let one panel by)
        if (kind === "up" || kind === "torn" || kind === "lean") { const nn = Math.max(1, Math.ceil(L / 0.45)); for (let k = 0; k <= nn; k++) { const x = A.x + ((B.x - A.x) * k) / nn, z = A.z + ((B.z - A.z) * k) / nn; if (this._blocked(x, z, 0.05)) { kind = "gone"; break; } } }
        if (kind === "up" || kind === "torn" || kind === "lean") { if (prevGap && r6 < 0.35) kind = r6 < 0.17 ? "down" : "gone"; else if (blockRun >= 6) kind = r6 < 0.5 ? "down" : "gone"; }
        const dx = (B.x - A.x) / L, dz = (B.z - A.z) / L, mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
        let nx = -dz, nz = dx; if (swampEdgeDist(mx + nx * 0.6, mz + nz * 0.6) < swampEdgeDist(mx, mz)) { nx = -nx; nz = -nz; }
        let side = r2 < 0.5 ? 1 : -1;
        if (kind === "down") {
          const free = (s) => !this._blocked(mx + nx * s * 0.6, mz + nz * s * 0.6, 0.3) && !this._blocked(mx + nx * s * 1.6, mz + nz * s * 1.6, 0.3);
          if (!free(side)) { side = -side; if (!free(side)) kind = "gone"; }
        }
        const blocking = kind === "up" || kind === "torn" || kind === "lean";
        if (blocking) { blockRun++; prevGap = false; } else { blockRun = 0; prevGap = true; nGaps++; }
        kinds[i] = kind;
        if (kind === "gone") continue;
        const cell = this._cell(mx, mz), Br = this._b(cell, "rust"), Ba = this._b(cell, "atlas"), Bb = this._b(cell, "bark");
        const ax = A.x + dx * 0.05, az = A.z + dz * 0.05, bx = B.x - dx * 0.05, bz = B.z - dz * 0.05, gA = this._gy(ax, az), gB = this._gy(bx, bz), Lp = L - 0.1;
        const R = this._reg[kind === "torn" ? "link1" : r5 < 0.55 ? "link0" : r5 < 0.8 ? "link2" : "link3"], u1 = R[0] + (R[2] - R[0]) * Math.min(1, Lp / 3), col = jit(C_LINK, r);
        nPanels++;
        if (kind === "down") {
          for (let k = 0; k < 2; k++) {
            const i0 = k * 1.05, i1 = (k + 1) * 1.05, cs = [[ax + nx * side * i0, az + nz * side * i0], [bx + nx * side * i0, bz + nz * side * i0], [bx + nx * side * i1, bz + nz * side * i1], [ax + nx * side * i1, az + nz * side * i1]].map(([x, z]) => [x, this._gy(x, z) + 0.05, z]);
            quad(Ba, cs[0], cs[1], cs[2], cs[3], [R[0], R[1] + (R[3] - R[1]) * k * 0.5, u1, R[1] + (R[3] - R[1]) * (k + 1) * 0.5], col);
          }
          continue;
        }
        // update 99: a panel never leans into an old tree - it leans the other way, or stands if both sides are taken
        let lean = kind === "lean";
        if (lean) {
          const lo = Math.sin((12 + r4 * 23) * DEG) * H;
          const clear = (s) => { for (let k = 0; k <= 6; k++) { const x = ax + ((bx - ax) * k) / 6, z = az + ((bz - az) * k) / 6; for (const f of [0.5, 1]) if (this._blocked(x + nx * s * lo * f, z + nz * s * lo * f, 0.05)) return false; } return true; };
          if (!clear(side)) { if (clear(-side)) side = -side; else lean = false; }
        }
        const th = lean ? (12 + r4 * 23) * DEG : 0, U = [nx * side * Math.sin(th), Math.cos(th), nz * side * Math.sin(th)];
        const pa = [ax, gA + 0.06, az], pb = [bx, gB + 0.06, bz], ta = madd(pa, U, H), tb = madd(pb, U, H);
        quad(Ba, pa, pb, tb, ta, [R[0], R[1], u1, R[3]], col);
        if (kind !== "torn") tube(Br, ta, tb, 0.024, 0.024, 5, jit(C_RUST2, r));
        this._colLine([ax, az], [bx, bz], 0.22, 0.45);
        if (lean && Math.sin(th) * H > 0.7) { const o = Math.sin(th) * H * 0.5 * side; this._colLine([ax + nx * o, az + nz * o], [bx + nx * o, bz + nz * o], 0.22, 0.45); }
        // roots grown through it: thick end inside, over or through the mesh, down outside
        for (const [want, t0] of [[r3 < 0.24, 0.2 + r5 * 0.6], [r3 < 0.24 && r4 < 0.3, 0.8 - r5 * 0.6]]) {
          if (!want) continue;
          const px = ax + (bx - ax) * t0, pz = az + (bz - az) * t0, h = 0.25 + rs() * 0.75, j = (rs() - 0.5) * 0.8, g0 = this._gy(px, pz), pts = [], ks = [[1.7 + rs() * 0.5, -0.1], [1.0, 0.6], [0.15, 1.0], [-0.2, 0.9], [-0.9, 0.4], [-1.5 - rs() * 0.3, -0.12]];
          ks.forEach(([v, f], k) => { const x = px + nx * v + dx * j * (k / 5), z = pz + nz * v + dz * j * (k / 5); pts.push([x, (f < 0 ? this._gy(x, z) : g0) + (f < 0 ? f : h * f), z]); });
          bent(Bb, pts, [0.16, 0.13, 0.11, 0.09, 0.07, 0.05].map((q) => q * (0.8 + rs() * 0.4)), 6, jit(C_BARK, rs), 1.2);
        }
      }
      // the posts: those alone between two gaps are often gone or snapped off
      for (let i = 0; i < n; i++) {
        const p = posts[i], a1 = rp(), a2 = rp(), a3 = rp(), a4 = rp(); if (!p || p.gate) continue;
        const left = i > 0 || F.closed ? kinds[(i - 1 + n) % n] : null, right = i < np ? kinds[i] : null, gap = (k) => !k || k === "down" || k === "gone";
        let h = 2.3; if (gap(left) && gap(right)) { if (a1 < 0.35) continue; if (a1 < 0.6) h = 0.6 + a2 * 0.8; }
        const g = this._gy(p.x, p.z), cell = this._cell(p.x, p.z), Br = this._b(cell, "rust");
        tube(Br, [p.x, g - 0.3, p.z], [p.x + (a3 - 0.5) * 0.08, g + h, p.z + (a4 - 0.5) * 0.08], 0.05, 0.05, 6, jit(C_RUST, rp), 1, 2);
        this._col(p.x, p.z, 0.1);
        this._postPts.push([p.x, p.z]); nPosts++;
      }
    }
    Object.assign(this._stats, { panels: nPanels, posts: nPosts, gaps: nGaps });
  }

  // ---------------------------------------------------------------- the holding pens: four cages, doors hanging open, nests in two
  _door(Br, p0, d, U, r, W = 1.8, H = 2.2) {
    const col = jit(C_RUST2, r), p1 = madd(p0, d, W), p2 = madd(p1, U, H), p3 = madd(p0, U, H);
    tube(Br, p0, p1, 0.03, 0.03, 5, col); tube(Br, p3, p2, 0.03, 0.03, 5, col); tube(Br, p0, p3, 0.035, 0.035, 5, col); tube(Br, p1, p2, 0.035, 0.035, 5, col);
    tube(Br, madd(p0, U, H * 0.5), madd(p1, U, H * 0.5), 0.025, 0.025, 4, col);
    for (let t = 0.15; t < W - 0.05; t += 0.15) tube(Br, madd(p0, d, t), madd(p3, d, t), 0.016, 0.016, 4, jit(C_RUST, r));
  }
  // a nest of sticks: the nest model if it loaded, else a ring of sticks
  _nest(grp, x, z, y, k, yaw, r) {
    const gl = this._g.assets && this._g.assets.glb && this._g.assets.glb.nest;
    if (gl && gl.model) {
      const M0 = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(k, k, k));
      gl.model.updateMatrixWorld(true);
      gl.model.traverse((o) => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
        const mat = Array.isArray(o.material) ? o.material[0] : o.material; if (!mat) return;
        const key = "glb:" + mat.uuid; this._glbMats.set(key, mat);
        addGeo(this._b(grp, key), o.geometry, new THREE.Matrix4().multiplyMatrices(M0, o.matrixWorld), C_WHITE);
      });
      return;
    }
    const Bb = this._b(grp, "bark");
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + r() * 0.3, rr = 0.55 + r() * 0.2, c = [x + Math.cos(a) * rr, y + 0.08 + r() * 0.1, z + Math.sin(a) * rr], t = [-Math.sin(a + 0.4), (r() - 0.5) * 0.3, Math.cos(a + 0.4)]; tube(Bb, madd(c, t, -0.45), madd(c, t, 0.45), 0.025, 0.02, 4, jit(C_BARK, r)); }
  }
  // a plaque on two legs: centre (x, z), facing f, the picture `reg` w x h, its top edge at `top` over the ground
  _stand(grp, x, z, f, reg, w, h, top, lk, text, r) {
    const Br = this._b(grp, "rust"), Ba = this._b(grp, "atlas"), fr = upx(f), g = this._gy(x, z), cy = g + top - h / 2 - 0.02;
    for (const s of [-w * 0.42, w * 0.42]) tube(Br, [x + fr[0] * s, g - 0.3, z + fr[2] * s], [x + fr[0] * s, g + top + 0.04, z + fr[2] * s], 0.03, 0.03, 5, jit(C_RUST, r), 1, 2);
    box(Br, [x - f[0] * 0.045, cy, z - f[2] * 0.045], fr, UP, f, w / 2 + 0.035, h / 2 + 0.03, 0.012, jit(C_RUST2, r));
    plate(Ba, [x - f[0] * 0.03, cy, z - f[2] * 0.03], fr, UP, w, h, reg);
    this._col(x, z, w * 0.42 + 0.05);
    this._readable(x + f[0] * 0.4, z + f[2] * 0.4, g + 0.5, lk, text);
    return g;
  }
  _buildCages() {
    if (!this._spot("sw_cages")) return;
    const r = this._dice(0xca6e), X = [453.6, 457.6, 461.6, 465.6, 469.6], ZB = -988.2, ZF = -983.2, P = STR.swamp.plaque || {};
    const Br = this._b("cages", "rust"), Bp = this._b("cages", "panel"), Ba = this._b("cages", "atlas"), Bb = this._b("cages", "bark"), L0 = this._reg.link0, L2 = this._reg.link2;
    let gmax = -99, gmin = 99; for (let x = 453.1; x <= 470.11; x += 1) for (let z = -988.7; z <= -982.19; z += 0.65) { const g = this._gy(x, z); gmax = Math.max(gmax, g); gmin = Math.min(gmin, g); }
    const y0 = gmax + 0.12, uw = (R, f) => [R[0], R[1], R[0] + (R[2] - R[0]) * f, R[3]];
    // the slab, the back wall
    abox(Bp, 453.1, gmin - 0.3, -988.7, 470.1, y0, -982.2, jit(C_CONC2, r), 2, 8);
    this._rect(461.6, -985.45, [1, 0], 8.5, 3.25, y0, "stone");
    abox(Bp, 453.1, y0 - 0.2, -988.65, 470.1, y0 + 2.6, -988.25, jit(C_CONC, r), 2, 8);
    this._box(453.1, 470.1, y0 - 0.5, y0 + 2.6, -988.65, -988.25);
    plate(Ba, [463.6, y0 + 1.55, -988.244], [1, 0, 0], UP, 0.7, 0.35, this._reg.paint0, [0.8, 0.78, 0.74]);
    // the walls between the pens (mesh in a frame)
    for (let i = 0; i < 5; i++) {
      const x = X[i], Rg = i % 2 ? L2 : L0;
      for (const [za, zb] of [[ZB, ZB + 2.5], [ZB + 2.5, ZF]]) quad(Ba, [x, y0 + 0.02, zb], [x, y0 + 0.02, za], [x, y0 + 2.5, za], [x, y0 + 2.5, zb], uw(Rg, 0.83), jit(C_LINK, r));
      tube(Br, [x, y0, ZF], [x, y0 + 2.55, ZF], 0.045, 0.045, 6, jit(C_RUST, r), 1, 2);
      tube(Br, [x, y0 + 2.5, ZB], [x, y0 + 2.5, ZF], 0.03, 0.03, 5, jit(C_RUST2, r));
      tube(Br, [x, y0 + 0.05, ZB], [x, y0 + 0.05, ZF], 0.025, 0.025, 4, jit(C_RUST2, r));
      this._box(x - 0.06, x + 0.06, y0 - 0.3, y0 + 2.6, ZB - 0.05, ZF + 0.05);
    }
    // the fronts: a fixed panel and a barred door each - pen 1 open, pen 2's door down, pen 3 wide open, pen 4 sagging half open
    const doorA = [75, null, 112, 48], roll = [0, 0, 0, 0.18];
    for (let i = 0; i < 4; i++) {
      const x0 = X[i];
      quad(Ba, [x0 + 0.05, y0 + 0.02, ZF], [x0 + 2.0, y0 + 0.02, ZF], [x0 + 2.0, y0 + 2.5, ZF], [x0 + 0.05, y0 + 2.5, ZF], uw(L0, 0.65), jit(C_LINK, r));
      tube(Br, [x0, y0 + 2.5, ZF], [X[i + 1], y0 + 2.5, ZF], 0.03, 0.03, 5, jit(C_RUST2, r));
      tube(Br, [x0 + 2.08, y0, ZF], [x0 + 2.08, y0 + 2.55, ZF], 0.04, 0.04, 6, jit(C_RUST, r), 1, 2);
      this._box(x0, x0 + 2.1, y0 - 0.3, y0 + 2.6, ZF - 0.06, ZF + 0.06);
      if (doorA[i] === null) {
        const xa = x0 + 2.2, za = ZF + 1.2, ga = this._gy(xa, za), gb = this._gy(xa + 1.8, za), gc = this._gy(xa, za + 2.2), p0 = [xa, ga + 0.05, za];
        this._door(Br, p0, norm([1.8, gb - ga, 0]), norm([0, gc - ga, 2.2]), r);
      } else {
        const a = doorA[i] * DEG, d = [Math.cos(a), 0, Math.sin(a)], H0 = [x0 + 2.12, y0 + 0.05, ZF + 0.04];
        this._door(Br, H0, d, rotA(UP, d, roll[i]), r);
        for (let k = 0; k <= 4; k++) { const f = 0.1 + k * 0.4; this._col(H0[0] + d[0] * f, H0[2] + d[2] * f, 0.15, y0 - 0.6, y0 + 2.5); }
      }
    }
    // roofs of mesh over pens 1 and 3, pen 4's sagging, pen 2's gone
    for (const [i, sag] of [[0, 0], [2, 0.05], [3, 0.55]]) {
      const xa = X[i], xb = X[i + 1], xm = (xa + xb) / 2, zm = (ZB + ZF) / 2, yt = y0 + 2.52;
      const pt = (x, z) => [x, yt - (x === xm && z === zm ? sag : x === xm || z === zm ? sag * 0.45 : 0), z];
      for (const [x1, x2] of [[xa, xm], [xm, xb]]) for (const [z1, z2] of [[ZB, zm], [zm, ZF]]) quad(Ba, pt(x1, z1), pt(x2, z1), pt(x2, z2), pt(x1, z2), uw(sag > 0.3 ? L2 : L0, 0.67), jit(C_LINK, r));
    }
    // nests of sticks in pens 2 and 4, loose sticks
    for (const [i, k] of [[1, 0.142], [3, 0.128]]) this._nest("cages", X[i] + 2 + (r() - 0.5) * 0.6, -986.6 + (r() - 0.5) * 0.5, y0 - 0.02, k, r() * 6.28, r);
    for (let i = 0; i < 7; i++) { const x = 454.2 + r() * 15, z = -987.6 + r() * 4, a = r() * Math.PI, d = [Math.cos(a), 0, Math.sin(a)], L = 0.4 + r() * 0.6, c = [x, y0 + 0.03, z]; tube(Bb, madd(c, d, -L / 2), madd(c, d, L / 2), 0.022, 0.016, 4, jit(C_BARK, r)); }
    // the plaque by the pens, facing the way you come
    this._stand("cages", 451.9, -982.2, norm([-0.634, 0, 0.774]), this._reg.cages, 0.9, 0.225, 1.3, "readPlaque", P.cages, r);
    this._casePos[2] = { x: 455.6, z: -986.8, y: y0, fx: 0, fz: 1 };
    this._zones.push([461.6, -985.5, 11]); this._sw.keepOut(461.6, -985.5, 11);
  }

  // ---------------------------------------------------------------- the planting rows: three ridges, a stake each, giant horsetail in row C
  _buildRows() {
    if (!this._spot("sw_rows")) return;
    const r = this._dice(0x7095), X0 = 1199, X1 = 1217, N = X1 - X0, ZS = [-918, -915, -912], P = STR.swamp.plaque || {}, rows = Array.isArray(P.rows) ? P.rows : [];
    const Bs = this._b("rows", "soil"), Br = this._b("rows", "rust"), Ba = this._b("rows", "atlas");
    ZS.forEach((Zr, i) => {
      const top = [], gm = [], gp = [], col = jit(C_SOIL, r);
      for (let k = 0; k <= N; k++) { const x = X0 + k; gm.push(this._gy(x, Zr - 0.62) - 0.05); gp.push(this._gy(x, Zr + 0.62) - 0.05); top.push(Math.max(gm[k], gp[k], this._gy(x, Zr) - 0.05) + 0.25); }
      for (let k = 0; k < N; k++) {
        const xa = X0 + k, xb = xa + 1;
        quad(Bs, [xa, top[k], Zr + 0.4], [xb, top[k + 1], Zr + 0.4], [xb, top[k + 1], Zr - 0.4], [xa, top[k], Zr - 0.4], [k, 0, k + 1, 0.8], col);
        quad(Bs, [xa, gp[k], Zr + 0.62], [xb, gp[k + 1], Zr + 0.62], [xb, top[k + 1], Zr + 0.4], [xa, top[k], Zr + 0.4], [k, 0, k + 1, 0.35], col);
        quad(Bs, [xb, gm[k + 1], Zr - 0.62], [xa, gm[k], Zr - 0.62], [xa, top[k], Zr - 0.4], [xb, top[k + 1], Zr - 0.4], [k + 1, 0, k, 0.35], col);
      }
      quad(Bs, [X0, gm[0], Zr - 0.62], [X0, gp[0], Zr + 0.62], [X0, top[0], Zr + 0.4], [X0, top[0], Zr - 0.4], [0, 0, 1.24, 0.3], col);
      quad(Bs, [X1, gp[N], Zr + 0.62], [X1, gm[N], Zr - 0.62], [X1, top[N], Zr - 0.4], [X1, top[N], Zr + 0.4], [0, 0, 1.24, 0.3], col);
      this._strip(X0, Zr, X1, Zr, 0.5, (t) => top[Math.min(N, Math.round(t))], "mud", 1);
      // rusted edging boards, some gone
      for (const s of [-1, 1]) for (let x = X0; x < X1 - 0.1; x += 3) {
        if (r() < 0.22) continue;
        const z = Zr + s * 0.7, xb = Math.min(X1, x + 3); beam(Br, [x, this._gy(x, z) + 0.06, z], [xb, this._gy(xb, z) + 0.06, z], 0.13, 0.012, jit(C_RUST, r), 1);
      }
      // the stake at the east end, its stamped plate facing east
      const sx = 1217.75, g = this._gy(sx, Zr);
      tube(Br, [sx, g - 0.3, Zr], [sx, g + 1.05, Zr], 0.025, 0.025, 5, jit(C_RUST, r), 1, 2);
      box(Br, [sx + 0.035, g + 0.85, Zr], [0, 0, -1], UP, [1, 0, 0], 0.24, 0.125, 0.008, jit(C_RUST2, r));
      plate(Ba, [sx + 0.045, g + 0.85, Zr], [0, 0, -1], UP, 0.44, 0.22, this._reg["row" + i]);
      this._col(sx, Zr, 0.08);
      this._readable(sx + 0.5, Zr, g + 0.4, "readPlaque", rows[i] || ["ROW A", "ROW B", "ROW C"][i]);
      // row C: giant horsetail, grown in a straight line; A and B: a few small plants come back by themselves
      if (i === 2) for (let k = 0; k < 18; k++) { const x = 1199.6 + k * 0.98; this._sw.plant("sw_horsetail", x, Zr + (r() - 0.5) * 0.12, 1.1 * (0.92 + 0.16 * r()), r() * 6.28, { cut: true, y: top[Math.min(N, Math.round(x - X0))] - 0.04 }); }
      else for (let k = 0; k < 5; k++) { const x = X0 + 1 + r() * 16; this._sw.plant(r() < 0.5 ? "liverwort" : "fern", x, Zr + (r() - 0.5) * 0.5, 0.45 + r() * 0.3, r() * 6.28, { y: top[Math.min(N, Math.round(x - X0))] - 0.03 }); }
    });
    this._casePos[3] = { x: 1219.4, z: -914.6, fx: -1, fz: 0 };
    this._zones.push([1208, -915, 12.5]); this._sw.keepOut(1208, -915, 12.5);
  }

  // ---------------------------------------------------------------- a rusted sample crate (label = index into the crates' texts)
  _crate(grp, x, z, yaw, label, paint, r, k = 1) {
    const Br = this._b(grp, "rust"), Ba = this._b(grp, "atlas"), ax = [Math.cos(yaw), 0, -Math.sin(yaw)], az = cross(ax, UP), hx = 0.5 * k, hy = 0.36 * k, hz = 0.35 * k;
    let g = 99; for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]]) g = Math.min(g, this._gy(x + ax[0] * hx * a + az[0] * hz * b, z + ax[2] * hx * a + az[2] * hz * b));
    const y0 = g - 0.05, c = [x, y0 + hy, z], col = jit(C_RUST, r, 0.2);
    box(Br, c, ax, UP, az, hx, hy, hz, col, 0.8, 8);
    box(Br, [x, y0 + hy * 2 + 0.015, z], ax, UP, az, hx + 0.02, 0.025, hz + 0.02, jit(C_RUST2, r), 0.8, 8);
    for (const s of [-1, 1]) for (const f of [-0.7, 0, 0.7]) box(Br, add(c, add(mul(ax, hx * f), mul(az, (hz + 0.012) * s))), ax, UP, az, 0.03, hy * 0.96, 0.012, jit(C_RUST2, r), 0.8, 12);
    const P = STR.swamp.plaque || {}, texts = Array.isArray(P.crates) ? P.crates : [];
    if (label !== null && label !== undefined && this._reg["crate" + label]) {
      const fc = add(c, mul(az, hz + 0.006)); fc[1] = y0 + hy * 1.1;
      plate(Ba, fc, upx(az), UP, 0.64 * k, 0.32 * k, this._reg["crate" + label], [0.86, 0.84, 0.8]);
      this._readable(x + az[0] * (hz + 0.5), z + az[2] * (hz + 0.5), g + 0.4, "readLabel", texts[label]);
    }
    if (paint && this._reg[paint]) { const fp = add(c, mul(az, -(hz + 0.006))); fp[1] = y0 + hy * 1.05; plate(Ba, fp, upx(mul(az, -1)), UP, 0.56 * k, 0.28 * k, this._reg[paint], [0.82, 0.8, 0.74]); }
    const ex = Math.abs(ax[0]) * hx + Math.abs(az[0]) * hz, ez = Math.abs(ax[2]) * hx + Math.abs(az[2]) * hz;
    this._box(x - ex, x + ex, y0, y0 + hy * 2 + 0.04, z - ez, z + ez);
    this._rect(x, z, [ax[0], ax[2]], hx, hz, y0 + hy * 2 + 0.04, "metal");
    this._sw.keepOut(x, z, 1.6);
  }
  _placeCrate(grp, x, z, yaw, label, paint, r, salt, k = 1) {
    const p = this._search(x, z, (a, b) => this._free(a, b, 0.75) && !this._inZone(a, b, 0.2), salt, 6); if (!p) return null;
    this._crate(grp, p[0], p[1], yaw, label, paint, r, k); this._zones.push([p[0], p[1], 1.0]); return p;
  }

  // ---------------------------------------------------------------- the docks: half the pier has gone into the lagoon, the boat is gone
  _buildDocks() {
    if (!this._spot("sw_docks")) return;
    const r = this._dice(0xd0c5), P = STR.swamp.plaque || {}, W = CFG.swamp.waterY, yD = -0.42, X0 = 754.8, X1 = 757.2, XC = 756, ZA = -1098, ZB = -1122, C_ROPE = [0.78, 0.68, 0.5];
    const Br = this._b("docks", "rust"), Bd = this._b("docks", "deck"), Bp = this._b("docks", "panel"), Bm = this._b("docks", "moss"), Bb = this._b("docks", "bark");
    const rc = (y0, y1) => [y0, y1];
    // the concrete landing on the bank
    let gmax = -99, gmin = 99; for (let x = 754.2; x <= 757.81; x += 0.9) for (let z = -1098.2; z <= -1095.39; z += 0.7) { const g = this._gy(x, z); gmax = Math.max(gmax, g); gmin = Math.min(gmin, g); }
    const yL = Math.max(-0.62, gmax + 0.1);
    abox(Bp, 754.2, Math.min(gmin, W) - 0.6, -1098.2, 757.8, yL, -1095.4, jit(C_CONC2, r), 2, 8);
    this._rect(756, -1096.8, [1, 0], 1.8, 1.4, yL, "stone");
    // the deck: eight grating panels on two stringers, cross beams and pilings, moss at the waterline
    for (let k = 0; k < 8; k++) { const za = ZA - 3 * k; abox(Bd, X0, yD - 0.06, za - 3 + 0.02, X1, yD, za - 0.02, jit(C_DECK, r, 0.22), 1.2, 8); }
    this._strip(XC, ZA + 0.2, XC, ZB, 1.2, yD, "metal", 30);
    for (const x of [755.0, 757.0]) beam(Br, [x, yD - 0.13, ZA], [x, yD - 0.13, ZB], 0.065, 0.045, jit(C_RUST2, r));
    for (let z = ZA - 1.5; z > ZB; z -= 3) beam(Br, [X0 - 0.05, yD - 0.24, z], [X1 + 0.05, yD - 0.24, z], 0.05, 0.05, jit(C_RUST2, r));
    for (let k = 0; k < 8; k++) { const z = ZA - 1.5 - 3 * k; for (const x of [754.9, 757.1]) { const g = this._gy(x, z); tube(Br, [x, g - 0.5, z], [x, yD - 0.06, z], 0.12, 0.12, 7, jit(C_RUST, r)); if (g < W) tube(Bm, [x, W - 0.1, z], [x, W + 0.14, z], 0.135, 0.13, 7, C_MOSS); } }
    this._box(X0, X1, -8, yD - 0.05, ZB + 0.1, ZA - 1.0);
    // the rails: a post every 2 m; east, the gap where the boat was tied; west, one post bent out over the water
    for (const [x, east] of [[X0 + 0.04, false], [X1 - 0.04, true]]) {
      const zs = []; for (let z = ZA - 0.4; z >= ZB + 1.3; z -= 2) zs.push(z);
      const top = zs.map((z) => (!east && Math.abs(z + 1108.4) < 0.1 ? [x - 0.35, yD + 0.78, z] : [x, yD + 1.0, z]));
      zs.forEach((z, i) => tube(Br, [x, yD - 0.1, z], top[i], 0.035, 0.035, 5, jit(C_RUST, r), 1, 2));
      for (let i = 0; i < zs.length - 1; i++) {
        if (east && zs[i] < -1116 && zs[i + 1] > -1119) continue;
        const a = top[i], b = top[i + 1], sag = !east && (Math.abs(zs[i] + 1108.4) < 0.1 || Math.abs(zs[i + 1] + 1108.4) < 0.1) ? 0.22 : 0;
        for (const f of [1, 0.5]) {
          const pa = [x + (a[0] - x) * f, yD + (a[1] - yD) * f, a[2]], pb = [x + (b[0] - x) * f, yD + (b[1] - yD) * f, b[2]], m = lerp3(pa, pb, 0.5); m[1] -= sag * f;
          bent(Br, [pa, m, pb], [0.022, 0.022, 0.022], 5, jit(C_RUST2, r));
        }
        this._colLine([x, zs[i]], [x, zs[i + 1]], 0.1, 0.5, ...rc(-8, yD + 1.6));   // update 99: from the bank too (the bank beside the shallow end is lower than the deck)
      }
    }
    // the end of what still stands: a chain across, sagging
    for (const x of [755.0, 757.0]) tube(Br, [x, yD - 0.1, -1121.8], [x, yD + 1.0, -1121.8], 0.04, 0.04, 5, jit(C_RUST, r), 1, 2);
    { const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push([755.0 + 2 * t, yD + 0.95 - Math.sin(t * Math.PI) * 0.28, -1121.8]); } bent(Br, pts, pts.map(() => 0.016), 4, C_DARK); }
    this._colLine([X0, -1121.8], [X1, -1121.8], 0.15, 0.4, yD - 0.3, yD + 1.6);
    // the collapsed half: a panel sloping into the lagoon, one sunk, the pilings snapped off; a rail hangs down into the water
    beam(Bd, [XC, yD - 0.03, ZB - 0.05], [XC + 0.3, W - 0.5, ZB - 3.0], 0.03, 1.15, jit(C_DECK, r, 0.2), 1.2);
    beam(Bd, [XC - 0.6, W - 1.0, -1127.0], [XC + 0.2, W - 0.8, -1130.0], 0.03, 1.1, jit(C_DARK, r, 0.2), 1.2);
    for (const z of [-1123.5, -1126.5, -1129.5, -1132.5]) for (const x of [754.9, 757.1]) {
      const a1 = r(), a2 = r(), a3 = r(), a4 = r(); if (a1 < 0.3) continue;
      const g = this._gy(x, z), tp = [x + (a3 - 0.5) * 0.4, W + 0.15 + a2 * 0.9, z + (a4 - 0.5) * 0.4];
      tube(Br, [x, g - 0.5, z], tp, 0.12, 0.1, 7, jit(C_RUST, r), 1, 2); tube(Bm, [x, W - 0.1, z], [x + (tp[0] - x) * 0.3, W + 0.12, z + (tp[2] - z) * 0.3], 0.135, 0.125, 7, C_MOSS);
      this._col(x, z, 0.15, -8, 3);
    }
    bent(Br, [[X1 - 0.04, yD + 1.0, -1120.4], [X1, yD + 0.6, -1121.6], [X1 + 0.1, W + 0.3, -1122.6], [X1 + 0.15, W - 0.3, -1123.2]], [0.022, 0.022, 0.022, 0.022], 5, jit(C_RUST2, r));
    // the empty mooring: a bollard, its rope wound round it and cut, the frayed end hanging over the edge
    const bx = 756.85, bz = -1117.5;
    tube(Br, [bx, yD, bz], [bx, yD + 0.32, bz], 0.11, 0.1, 8, jit(C_DARK, r), 1, 2);
    tube(Br, [bx, yD + 0.3, bz], [bx, yD + 0.37, bz], 0.15, 0.15, 8, jit(C_DARK, r), 1, 3);
    for (let k = 0; k < 3; k++) { const pts = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 2; pts.push([bx + Math.cos(a) * 0.125, yD + 0.1 + k * 0.055 + Math.sin(a) * 0.01, bz + Math.sin(a) * 0.125]); } bent(Bb, pts, pts.map(() => 0.024), 5, C_ROPE, 0.3); }
    const tail = [[bx + 0.12, yD + 0.13, bz], [bx + 0.36, yD + 0.03, bz + 0.1], [bx + 0.52, yD - 0.22, bz + 0.16], [bx + 0.6, yD - 0.52, bz + 0.2]];
    bent(Bb, tail, [0.024, 0.024, 0.022, 0.02], 5, C_ROPE, 0.3);
    for (let i = 0; i < 4; i++) { const e = tail[3], d = norm([(r() - 0.5) * 0.6, -1, (r() - 0.5) * 0.6]); tube(Bb, e, madd(e, d, 0.08 + r() * 0.08), 0.008, 0.003, 3, C_ROPE); }
    this._col(bx, bz, 0.15, yD - 0.3, yD + 1.6);
    // the sign on the bank, crates waiting by the landing, the fifth case on the deck
    this._stand("docks", 753.4, -1096.9, norm([-0.828, 0, 0.561]), this._reg.docks, 0.94, 0.6, 1.85, "readSign", P.docks, r);
    this._placeCrate("docks", 761.0, -1097.2, 0.35, 0, null, r, 11);
    this._placeCrate("docks", 762.3, -1096.0, -0.5, null, "paint2", r, 12, 0.85);
    this._casePos[5] = { x: 755.45, z: -1104.2, y: yD, fx: 1, fz: 0 };
    for (let z = -1096; z >= -1134; z -= 4) this._sw.keepOut(XC, z, 3.2);
    this._zones.push([756, -1110, 15]);
  }

  // ---------------------------------------------------------------- the propagation dome: a glass dome, its frame half fallen in on the north
  _hang(Br, p, cx, cz, L, r) {
    const inw = norm([cx - p[0], 0, cz - p[2]]), d = norm([inw[0] * 0.5 + (r() - 0.5) * 0.3, -1, inw[2] * 0.5 + (r() - 0.5) * 0.3]), m = madd(p, d, L * 0.5);
    m[0] += inw[0] * 0.15; m[2] += inw[2] * 0.15;
    bent(Br, [p, m, madd(p, d, L)], [0.065, 0.06, 0.05], 6, jit(C_RUST2, r));
  }
  _buildDome() {
    const sp = this._spot("sw_dome"); if (!sp) return;
    const r = this._dice(0xd03e), P = STR.swamp.plaque || {}, cx = sp.x, cz = sp.z, R = 8.5, H = 7.5, dD = Math.asin(1.3 / R) / DEG, phT = Math.acos(1.2 / R) / DEG, NS = 34;
    const Br = this._b("dome", "rust"), Bp = this._b("dome", "panel"), Bg = this._b("dome", "glass"), Ba = this._b("dome", "atlas"), Bs = this._b("dome", "soil"), Bl = this._b("dome", "lamp");
    let gmax = -99; for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2; for (const rr of [R - 0.3, R + 0.3]) gmax = Math.max(gmax, this._gy(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr)); }
    const yP = gmax + 0.45, sw = this._sw;
    const at = (th, ph, k = 1) => [cx + k * R * Math.cos(ph * DEG) * Math.cos(th * DEG), yP + H * Math.sin(ph * DEG), cz + k * R * Math.cos(ph * DEG) * Math.sin(th * DEG)];
    const deg = (th) => wrapA(th * DEG) / DEG, inDoor = (th) => Math.abs(deg(th) - 90) < dD + 0.01, wreck = (th) => deg(th) > 255 && deg(th) < 345;
    // the plinth (a ring of concrete you can step on), open at the door; 3-12 painted on its south-east face
    const k12 = Math.round(135 / (360 / NS) - 0.5);
    for (let k = 0; k < NS; k++) {
      const th = (k + 0.5) * (360 / NS); if (Math.abs(th - 90) < dD + 360 / NS / 2) continue;
      const a = th * DEG, t = [-Math.sin(a), 0, Math.cos(a)], o = [Math.cos(a), 0, Math.sin(a)], c0 = [cx + o[0] * R, 0, cz + o[2] * R], hl = (Math.PI * R) / NS + 0.03;
      const g = Math.min(this._gy(c0[0], c0[2]), this._gy(c0[0] + o[0] * 0.3, c0[2] + o[2] * 0.3), this._gy(c0[0] - o[0] * 0.3, c0[2] - o[2] * 0.3));
      box(Bp, [c0[0], (g - 0.3 + yP) / 2, c0[2]], t, UP, cross(t, UP), hl, (yP - g + 0.3) / 2, 0.25, jit(C_CONC, r), 1.5, 8);
      this._strip(c0[0] - t[0] * hl, c0[2] - t[2] * hl, c0[0] + t[0] * hl, c0[2] + t[2] * hl, 0.25, yP, "stone", 5);
      if (k === k12) { const hf = yP - this._gy(c0[0] + o[0] * 0.3, c0[2] + o[2] * 0.3); if (hf > 0.22) { const dh = Math.min(0.3, hf - 0.08); plate(Ba, [c0[0] + o[0] * 0.257, yP - 0.04 - dh / 2, c0[2] + o[2] * 0.257], upx(o), UP, dh * 2, dh, this._reg.paint1, [0.8, 0.78, 0.72]); } }
    }
    // twelve ribs to the crown ring; two on the north are snapped, their ends hanging
    const rib = (th, p0, p1) => { const pts = [], n = Math.max(2, Math.ceil((p1 - p0) / 9)); for (let i = 0; i <= n; i++) pts.push(at(th, p0 + ((p1 - p0) * i) / n)); bent(Br, pts, pts.map(() => 0.07), 6, jit(C_RUST, r)); };
    for (let k = 0; k < 12; k++) {
      const th = k * 30 + 15;
      if (k === 9) { rib(th, 0, 45); rib(th, 65, phT); this._hang(Br, at(th, 45), cx, cz, 1.6, r); this._hang(Br, at(th, 65), cx, cz, 1.1, r); }
      else if (k === 10) { rib(th, 0, 25); rib(th, 55, phT); this._hang(Br, at(th, 25), cx, cz, 1.3, r); this._hang(Br, at(th, 55), cx, cz, 1.5, r); }
      else rib(th, 0, phT);
      const f = at(th, 0); this._col(f[0], f[2], 0.14);
    }
    const ring = (ph, s0, s1) => { let pts = []; const flush = () => { if (pts.length > 1) bent(Br, pts, pts.map(() => 0.05), 5, jit(C_RUST2, r)); pts = []; }; for (let d = 0; d <= 360; d += 6) { if (s0 !== undefined && d > s0 && d < s1) { flush(); continue; } pts.push(at(d, ph)); } flush(); };
    ring(22); ring(45, 262, 338); ring(65, 250, 350); ring(phT);
    // the panes: some gone, some cracked; most of the north side lies in pieces
    const bands = [0, 22, 45, 65, phT];
    for (let s = 0; s < 12; s++) for (let h = 0; h < 2; h++) {
      const ta = s * 30 + 15 + h * 15, tb = ta + 15, tm = ta + 7.5;
      for (let b = 0; b < 4; b++) {
        const a1 = r(), a2 = r();
        if (b === 0 && inDoor(tm)) continue;
        if (a1 < (wreck(tm) ? (b === 0 ? 0.45 : 0.92) : 0.2)) continue;
        const u0 = a2 < 0.3 ? 0.5 : 0;
        quad(Bg, at(ta, bands[b], 0.97), at(tb, bands[b], 0.97), at(tb, bands[b + 1], 0.97), at(ta, bands[b + 1], 0.97), [u0, 0, u0 + 0.5, 1], C_WHITE);
        if (b === 0) { const A = at(ta, 0, 0.97), B = at(tb, 0, 0.97); this._colLine([A[0], A[2]], [B[0], B[2]], 0.24, 0.45); }
      }
    }
    // the door: two posts and a lintel; its glass leaf lies outside
    for (const s of [-1, 1]) { const p = at(90 + s * dD, 0), g = this._gy(p[0], p[2]); tube(Br, [p[0], g - 0.2, p[2]], [p[0], yP + 2.4, p[2]], 0.06, 0.06, 6, jit(C_RUST, r), 1, 2); this._col(p[0], p[2], 0.12); }
    { const a = at(90 - dD, 0), b = at(90 + dD, 0); tube(Br, [a[0], yP + 2.4, a[2]], [b[0], yP + 2.4, b[2]], 0.055, 0.055, 6, jit(C_RUST2, r)); }
    { const c = [cx + 0.6, 0, cz + R + 2.4], e = norm([Math.cos(0.3), 0, Math.sin(0.3)]), g2 = upx(e);
      const cs = [[-0.62, -1.1], [0.62, -1.1], [0.62, 1.1], [-0.62, 1.1]].map(([a, b]) => { const x = c[0] + e[0] * a + g2[0] * b, z = c[2] + e[2] * a + g2[2] * b; return [x, this._gy(x, z) + 0.05, z]; });
      quad(Bg, cs[0], cs[1], cs[2], cs[3], [0.5, 0, 1, 1], C_WHITE); for (let i = 0; i < 4; i++) tube(Br, cs[i], cs[(i + 1) % 4], 0.03, 0.03, 4, jit(C_RUST2, r)); }
    // planting troughs, cycads still in them
    for (const [th, rad] of [[160, 5.4], [210, 5.4], [330, 5.0]]) {
      const a = th * DEG, x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad, e = [-Math.sin(a), 0, Math.cos(a)], az = cross(e, UP);
      const g = Math.min(...[-1.2, 0, 1.2].map((s) => this._gy(x + e[0] * s, z + e[2] * s))), top = g + 0.62, cyy = (g - 0.2 + top) / 2, hy = (top - g + 0.2) / 2;
      for (const s of [-1, 1]) { box(Bp, [x + az[0] * 0.35 * s, cyy, z + az[2] * 0.35 * s], e, UP, az, 1.2, hy, 0.05, jit(C_CONC2, r), 1, 8); box(Bp, [x + e[0] * 1.15 * s, cyy, z + e[2] * 1.15 * s], e, UP, az, 0.05, hy, 0.3, jit(C_CONC2, r), 1, 8); }
      hquad(Bs, [x, top - 0.07, z], e, 1.1, 0.3, [0, 0, 2.2, 0.6], C_SOIL);
      for (const s of [-0.85, -0.28, 0.28, 0.85]) this._col(x + e[0] * s, z + e[2] * s, 0.42, g - 1, top - 0.5);
      this._rect(x, z, [e[0], e[2]], 1.2, 0.4, top - 0.05, "mud");
      for (const s of [-0.55, 0.5]) sw.plant("sw_cycad", x + e[0] * s, z + e[2] * s, 0.55 + r() * 0.2, r() * 6.28, { y: top - 0.07 });
    }
    // what grows through it now
    const fern = [[4.6, 298, 1.55], [3.4, 272, 1.3], [1.2, 150, 1.05]];
    for (const [rad, th, sc] of fern) sw.plant("sw_treefern", cx + Math.cos(th * DEG) * rad, cz + Math.sin(th * DEG) * rad, sc, r() * 6.28, { lean: (r() - 0.5) * 0.1 });
    const c4 = [cx + Math.cos(195 * DEG) * 3.9, cz + Math.sin(195 * DEG) * 3.9];
    const okIn = (x, z) => Math.hypot(x - c4[0], z - c4[1]) > 1.5 && [[160, 5.4], [210, 5.4], [330, 5.0]].every(([th, rad]) => Math.hypot(x - cx - Math.cos(th * DEG) * rad, z - cz - Math.sin(th * DEG) * rad) > 1.7) && fern.every(([rad, th]) => Math.hypot(x - cx - Math.cos(th * DEG) * rad, z - cz - Math.sin(th * DEG) * rad) > 1.2);
    for (const [kind, n, s0] of [["fern", 6, 0.8], ["frond", 3, 1.0], ["liverwort", 4, 0.8]]) for (let i = 0; i < n; i++) {
      for (let t = 0; t < 8; t++) { const a = r() * Math.PI * 2, d = 1.5 + r() * 5.5, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (!okIn(x, z) || Math.abs(deg(a / DEG) - 90) < 14) continue; sw.plant(kind, x, z, s0 + r() * 0.4, r() * 6.28); break; }
    }
    for (let i = 0; i < 6; i++) { let th = 0; for (let t = 0; t < 8; t++) { th = r() * 360; if (!(th > 258 && th < 342)) break; } const p = at(th, 45, 0.98); sw.plant("hangmoss", p[0], p[2], 0.8 + r() * 0.4, r() * 6.28, { y: p[1] }); }
    // glass on the ground, two fallen pieces of rib
    for (let i = 0; i < 16; i++) {
      const th = (250 + r() * 100) * DEG, d = R - 3 + r() * 6, x = cx + Math.cos(th) * d, z = cz + Math.sin(th) * d, s = 0.2 + r() * 0.3, a = r() * 6.28;
      const pts = [0, 2.1, 4.2].map((q) => { const px = x + Math.cos(a + q + r() * 0.6) * s, pz = z + Math.sin(a + q + r() * 0.6) * s; return [px, this._gy(px, pz) + 0.02, pz]; });
      quad(Bg, pts[0], pts[1], pts[2], pts[2], [0.5, 0, 0.7, 0.3], C_WHITE);
    }
    for (const [t0, d0, t1, d1] of [[278, 5.6, 296, 3.4], [310, 6.2, 322, 3.9]]) {
      const pts = [0, 0.5, 1].map((f) => { const th = (t0 + (t1 - t0) * f) * DEG, d = d0 + (d1 - d0) * f, x = cx + Math.cos(th) * d, z = cz + Math.sin(th) * d; return [x, this._gy(x, z) + 0.06, z]; });
      bent(Br, pts, [0.07, 0.07, 0.07], 6, jit(C_RUST2, r));
    }
    // the floodlight on the rib by the door, still wired: it sputters at night (its light goes through the game's light pool)
    { const th = 75 * DEG, ph = 42 * DEG, rp = R * Math.cos(ph), base = [cx + rp * Math.cos(th), yP + H * Math.sin(ph), cz + rp * Math.sin(th)], out = [Math.cos(th), 0, Math.sin(th)];
      const dirL = norm([out[0], -0.75, out[2]]), hc = madd(base, out, 0.32), ay = norm(sub(UP, mul(dirL, dot(UP, dirL)))), az = cross(dirL, ay), lc = madd(hc, dirL, 0.183);
      beam(Br, base, hc, 0.04, 0.04, C_DARK);
      box(Br, hc, dirL, ay, az, 0.18, 0.16, 0.2, C_DARK);
      plate(Bl, lc, mul(az, -1), ay, 0.34, 0.26, [0, 0, 1, 1], C_WHITE);
      const lp = madd(lc, dirL, 0.9), light = new THREE.PointLight(0xffe2b8, 0, 22, 1.6); light.position.set(lp[0], lp[1], lp[2]); this._scene.add(light);
      this._lamp = { light, x: lp[0], z: lp[2], mode: 0, t: 2, f: 1, blip: false };
    }
    // the plaque by the door; the fourth case inside
    const pa = 104 * DEG; this._stand("dome", cx + Math.cos(pa) * (R + 0.95), cz + Math.sin(pa) * (R + 0.95), [Math.cos(pa), 0, Math.sin(pa)], this._reg.dome, 0.9, 0.225, 1.3, "readPlaque", P.dome, r);
    this._casePos[4] = { x: c4[0], z: c4[1], fx: -Math.cos(195 * DEG), fz: -Math.sin(195 * DEG) };
    this._zones.push([cx, cz, 10.5]); sw.keepOut(cx, cz, 10.5);
  }

  // a finished mesh in world space: hidden past the mist with the swamp's plants (world.cullFog reads .boundingSphere)
  _addMesh(m, geo, shadow) {
    m.matrixAutoUpdate = false; m.receiveShadow = !!shadow; m.castShadow = false; m.boundingSphere = geo.boundingSphere;
    this._scene.add(m); (this._w.treeChunks ||= []).push(m); this._meshes.push(m);
  }

  // ---------------------------------------------------------------- the leaking pipe: out of the ground, a valve with its tag, dripping into the pool
  _buildPipe() {
    const r = this._dice(0x919e), P = STR.swamp.plaque || {}, W = CFG.swamp.waterY, X = 1236, zR = -1031, zE = -1010.2, rp = 0.16;
    const Br = this._b("pipe", "rust"), Bp = this._b("pipe", "panel"), Ba = this._b("pipe", "atlas"), Bc = this._b("pipe", "cold");
    let gmax = -99; for (let z = zR; z <= zE; z += 1) gmax = Math.max(gmax, this._gy(X, z));
    const yH = gmax + 0.34, yO = Math.max(W + 0.18, yH - 0.75), gR = this._gy(X, zR - 0.6), col = jit(C_RUST, r);
    // out of the ground through a concrete collar, along on A-frames, the outlet bent down over the pool
    bent(Br, [[X, gR - 0.7, zR - 0.95], [X, gR - 0.15, zR - 0.62], [X, yH - 0.06, zR - 0.18], [X, yH, zR + 0.4]], [rp, rp, rp, rp], 10, col);
    box(Bp, [X, gR + 0.02, zR - 0.6], [1, 0, 0], UP, [0, 0, 1], 0.38, 0.14, 0.38, jit(C_CONC2, r), 1, 8);
    tube(Br, [X, yH, zR + 0.4], [X, yH, zE - 0.3], rp, rp, 10, col);
    bent(Br, [[X, yH, zE - 0.3], [X, yH - 0.04, zE - 0.02], [X, yH - 0.2, zE + 0.1], [X, yO, zE + 0.14]], [rp, rp, rp, rp], 10, col);
    for (let z = zR + 2.5; z < zE - 1; z += 4.2) tube(Br, [X, yH, z - 0.03], [X, yH, z + 0.03], rp + 0.05, rp + 0.05, 10, jit(C_RUST2, r), 1, 3);
    for (let z = zR + 4.5; z < zE - 1.5; z += 4.2) {
      const g = this._gy(X, z), top = [X, yH - rp - 0.02, z];
      for (const s of [-1, 1]) beam(Br, [X + s * 0.42, g - 0.2, z], top, 0.035, 0.035, jit(C_RUST2, r));
      beam(Br, [X - 0.3, (g + yH) / 2 - 0.15, z], [X + 0.3, (g + yH) / 2 - 0.15, z], 0.03, 0.03, jit(C_RUST2, r));
    }
    this._box(X - 0.17, X + 0.17, yH - rp, yH + rp, zR + 0.4, zE);
    this._strip(X, zR + 0.4, X, zE - 0.3, 0.15, yH + rp, "metal", 40);
    // the valve, its wheel and its stamped tag on a wire
    const zv = -1024, wt = yH + 0.5;
    box(Br, [X, yH, zv], [1, 0, 0], UP, [0, 0, 1], 0.17, 0.2, 0.2, jit(C_RUST2, r));
    for (const s of [-1, 1]) tube(Br, [X, yH, zv + s * 0.2], [X, yH, zv + s * 0.27], rp + 0.06, rp + 0.06, 10, jit(C_RUST2, r), 1, 3);
    tube(Br, [X, yH + 0.2, zv], [X, wt, zv], 0.03, 0.03, 6, C_DARK);
    { const pts = []; for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2; pts.push([X + Math.cos(a) * 0.19, wt, zv + Math.sin(a) * 0.19]); } bent(Br, pts, pts.map(() => 0.018), 5, jit(C_RUST2, r)); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; tube(Br, [X, wt, zv], [X + Math.cos(a) * 0.19, wt, zv + Math.sin(a) * 0.19], 0.012, 0.012, 4, C_DARK); }
    const f = norm([-1, 0, 0.25]), fr = upx(f), wa = [X - 0.17, wt, zv + 0.09], tc = [wa[0] - 0.02, wt - 0.2, wa[2] + 0.005];
    tube(Br, wa, [tc[0], tc[1] + 0.1, tc[2]], 0.004, 0.004, 3, C_DARK);
    box(Br, tc, fr, UP, f, 0.17, 0.105, 0.005, jit(C_RUST2, r));
    plate(Ba, madd(tc, f, 0.0065), fr, UP, 0.32, 0.2, this._reg.valve);
    this._col(X, zv, 0.3);
    this._readable(tc[0] + f[0] * 0.5, tc[2] + f[2] * 0.5, this._gy(X - 0.5, zv) + 0.4, "readTag", P.valve);
    // the slick on the pool, and what drips and bubbles (animated in update)
    hquad(Bc, [X + 0.4, W + 0.012, -1008.8], norm([1, 0, 0.3]), 1.7, 1.2, [0.5, 0, 1, 1], C_WHITE, 0);
    const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0 }), 4);
    inst.frustumCulled = false; inst.visible = false; inst.castShadow = false; inst.receiveShadow = false;
    // update 99: three olive drops and the odd-coloured bubble (its colour set now, so no shader changes later)
    const z0 = new THREE.Matrix4().makeScale(0, 0, 0), cDrip = new THREE.Color(0x4d5a38), cBub = new THREE.Color(0xc060a8);
    for (let i = 0; i < 4; i++) { inst.setMatrixAt(i, z0); inst.setColorAt(i, i < 3 ? cDrip : cBub); }
    this._scene.add(inst);
    this._fx = { inst, ox: X, oy: yO - 0.06, oz: zE + 0.14, bx: X + 0.35, bz: -1009.3, drips: [0, 1, 2].map((i) => ({ y: yO, v: 0, wait: 0.4 + i * 0.7 })), bub: { t: 6, s: 0 }, m: new THREE.Matrix4(), on: false };
    for (let z = zR - 1; z <= zE + 1; z += 4) this._sw.keepOut(X, z, 1.6);
    this._zones.push([X, (zR + zE) / 2, 12]);
  }

  // ---------------------------------------------------------------- the tagged bones: a great skeleton half in the shallows, a collar on its neck
  _buildBones() {
    if (!this._spot("sw_bones")) return;
    const r = this._dice(0xb0e5), P = STR.swamp.plaque || {}, gl = this._g.assets && this._g.assets.glb && this._g.assets.glb.sv_skeleton, cx = 252, cz = -1227.5, k = 0.336;
    const Br = this._b("bones", "rust"), Ba = this._b("bones", "atlas");
    let src = null; if (gl && gl.model) { gl.model.updateMatrixWorld(true); gl.model.traverse((o) => { if (!src && o.isMesh && o.geometry && o.geometry.attributes.position) src = o; }); }
    const tag = (tc, f) => {
      const fr = upx(f); box(Br, tc, fr, UP, f, 0.1, 0.065, 0.006, jit(C_RUST2, r));
      plate(Ba, madd(tc, f, 0.0075), fr, UP, 0.18, 0.11, this._reg.collar); plate(Ba, madd(tc, f, -0.0075), upx(mul(f, -1)), UP, 0.18, 0.11, this._reg.collar);
    };
    if (src) {
      const g = this._gy(cx, cz), M = new THREE.Matrix4().compose(new THREE.Vector3(cx, g - 0.9, cz), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.048, 0.35, 0, "YXZ")), new THREE.Vector3(k, k, k)).multiply(src.matrixWorld);
      const geo = src.geometry.clone(); geo.applyMatrix4(M); geo.computeBoundingSphere();
      this._addMesh(new THREE.Mesh(geo, src.material), geo, true);
      const V = (x, y, z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(M); return [v.x, v.y, v.z]; };
      const neck = V(0.04, 0.03, 0.6), ax = norm(sub(V(0.04, 0.05, 0.7), neck)), e1 = norm(cross(ax, Math.abs(ax[1]) < 0.9 ? UP : [1, 0, 0])), e2 = cross(ax, e1), pts = []; let low = null;
      for (let i = 0; i <= 12; i++) { const q = (i / 12) * Math.PI * 2, p = madd(madd(neck, e1, Math.cos(q) * 0.46), e2, Math.sin(q) * 0.46); pts.push(p); if (!low || p[1] < low[1]) low = p; }
      bent(Br, pts, pts.map(() => 0.035), 5, C_DARK);
      let f = [ax[0], 0, ax[2]]; f = vlen(f) > 0.2 ? norm(f) : [e1[0], 0, e1[2]].every((v) => v === 0) ? [1, 0, 0] : norm([e1[0], 0, e1[2]]);
      const tc = [low[0], low[1] - 0.16, low[2]];
      tube(Br, low, [tc[0], tc[1] + 0.065, tc[2]], 0.009, 0.009, 4, C_DARK);
      tag(tc, f);
      this._readable(tc[0], tc[2], tc[1] - 0.8, "readTag", P.collar);
      for (const [x, z, rad] of [[0.08, 0.8, 0.5], [0.04, 0.55, 0.42], [0, 0.3, 1.35], [0, 0.05, 1.35], [-0.05, -0.2, 1.05], [-0.05, -0.45, 0.5], [-0.2, -0.7, 0.4], [-0.4, -0.85, 0.3]]) { const p = V(x, 0, z); this._col(p[0], p[2], rad); }
    } else {
      // no model: the collar lies where the animal fell
      const x = 249, z = -1218.5, g = this._gy(x, z), pts = []; for (let i = 0; i <= 12; i++) { const q = (i / 12) * Math.PI * 2; pts.push([x + Math.cos(q) * 0.4, g + 0.04, z + Math.sin(q) * 0.4]); }
      bent(Br, pts, pts.map(() => 0.035), 5, C_DARK);
      const tc = [x + 0.55, g + 0.02, z]; plate(Ba, tc, [1, 0, 0], [0, 0, -1], 0.18, 0.11, this._reg.collar);
      this._readable(tc[0], tc[2], g, "readTag", P.collar);
    }
    this._sw.keepOut(cx, cz, 8.5); this._zones.push([cx, cz, 9]);
  }

  // ---------------------------------------------------------------- the walkways over the channels (deck, rail on one side, pilings)
  _walkway(id, ax, az, bx, bz, r) {
    const W = CFG.swamp.waterY, hw = 0.7, L = Math.hypot(bx - ax, bz - az), u = [(bx - ax) / L, 0, (bz - az) / L], sd = [-u[2], 0, u[0]];
    const Bd = this._b(id, "deck"), Br = this._b(id, "rust"), Bm = this._b(id, "moss");
    const P = (t, w) => [ax + u[0] * t + sd[0] * w, az + u[2] * t + sd[2] * w], p3 = (t, w, y) => { const p = P(t, w); return [p[0], y, p[1]]; };
    const gAt = (t) => Math.max(...[-hw, 0, hw].map((w) => { const p = P(t, w); return this._gy(p[0], p[1]); }));
    const e0 = gAt(0) + 0.12, e1 = gAt(L) + 0.12, Hf = (t) => Math.max(gAt(t) + 0.12, Math.min(W + 0.58, e0 + 0.3 * t, e1 + 0.3 * (L - t)));
    const n = Math.ceil(L), st = L / n, Hs = []; for (let i = 0; i <= n; i++) Hs.push(Hf(i * st));
    for (let i = 0; i < n; i++) {
      const ta = i * st, tb = ta + st, ha = Hs[i], hb = Hs[i + 1], col = jit(C_DECK, r, 0.2), dk = 0.05;
      quad(Bd, p3(ta, -hw, ha), p3(ta, hw, ha), p3(tb, hw, hb), p3(tb, -hw, hb), [0, ta / 1.2, 1.4 / 1.2, tb / 1.2], col);
      quad(Bd, p3(ta, hw, ha - dk), p3(ta, -hw, ha - dk), p3(tb, -hw, hb - dk), p3(tb, hw, hb - dk), [0, ta / 1.2, 1.4 / 1.2, tb / 1.2], jit(C_DARK, r));
      quad(Bd, p3(ta, hw, ha - dk), p3(tb, hw, hb - dk), p3(tb, hw, hb), p3(ta, hw, ha), [ta, 0, tb, 0.05], col);
      quad(Bd, p3(tb, -hw, hb - dk), p3(ta, -hw, ha - dk), p3(ta, -hw, ha), p3(tb, -hw, hb), [tb, 0, ta, 0.05], col);
      for (const s of [-1, 1]) beam(Br, p3(ta, s * (hw - 0.12), ha - 0.11), p3(tb, s * (hw - 0.12), hb - 0.11), 0.05, 0.04, jit(C_RUST2, r));
    }
    for (let t = 1.5; t < L - 0.5; t += 3) {
      const H = Hf(t), g = gAt(t);
      if (H - g > 0.35) for (const s of [-1, 1]) { const p = P(t, s * (hw - 0.12)), gg = this._gy(p[0], p[1]); tube(Br, [p[0], gg - 0.5, p[1]], [p[0], H - 0.07, p[1]], 0.08, 0.08, 6, jit(C_RUST, r)); if (gg < W) tube(Bm, [p[0], W - 0.08, p[1]], [p[0], W + 0.12, p[1]], 0.095, 0.09, 6, C_MOSS); }
      beam(Br, p3(t, -hw - 0.05, H - 0.17), p3(t, hw + 0.05, H - 0.17), 0.045, 0.045, jit(C_RUST2, r));
    }
    // a rail on one side, some of it gone, some sagging
    const rs = r() < 0.5 ? 1 : -1, ts = []; for (let t = 0.4; t <= L - 0.4 + 1e-6; t += 2) ts.push(t);
    ts.forEach((t) => { const H = Hf(t); tube(Br, p3(t, rs * (hw - 0.04), H - 0.05), p3(t, rs * (hw - 0.04), H + 1.0), 0.032, 0.032, 5, jit(C_RUST, r), 1, 2); });
    for (let i = 0; i < ts.length - 1; i++) {
      const a1 = r(), ta = ts[i], tb = ts[i + 1], Ha = Hf(ta), Hb = Hf(tb); if (a1 < 0.2) continue;
      const sag = a1 < 0.32 ? 0.25 : 0, A = p3(ta, rs * (hw - 0.04), Ha + 1.0), B = p3(tb, rs * (hw - 0.04), Hb + 1.0), m = lerp3(A, B, 0.5); m[1] -= sag;
      bent(Br, [A, m, B], [0.022, 0.022, 0.022], 5, jit(C_RUST2, r));
      this._colLine(P(ta, rs * hw), P(tb, rs * hw), 0.1, 0.5, Math.min(Ha, Hb) - 0.3, Math.max(Ha, Hb) + 1.6);
    }
    // nobody walks under it where it stands high over the water
    for (let t = 0; t <= L; t += 0.6) { const H = Hf(t); if (H - gAt(t) <= 0.6) continue; for (const s of [-1, 1]) { const p = P(t, s * (hw + 0.05)); this._col(p[0], p[1], 0.3, -8, H - 0.35); } }
    this._strip(ax, az, bx, bz, hw, Hf, "metal", 1);
    for (let t = 0; t <= L + 0.01; t += 3.5) { const p = P(Math.min(t, L), 0); this._sw.keepOut(p[0], p[1], 2.0); }
    this._zones.push([(ax + bx) / 2, (az + bz) / 2, L / 2 + 2]);
    return { P, u, sd, L };
  }
  _buildWalkways() {
    const r = this._dice(0x3a1c);
    const w1 = this._walkway("walk1", 1097.8, -1054.6, 1090.2, -1037.4, r);
    this._walkway("walk2", 889.6, -1137.5, 884.4, -1118, r);
    this._walkway("walk3", 478, -1010, 494, -1010, r);
    // sample crate 3-115, left at the north end of the first walkway (on the way to the lab)
    const p = w1.P(0, 0), x = p[0] - w1.u[0] * 2.4 + w1.sd[0] * 1.7, z = p[1] - w1.u[2] * 2.4 + w1.sd[2] * 1.7;
    this._placeCrate("walk1", x, z, Math.atan2(w1.u[0], w1.u[2]) + 0.4, 1, null, r, 31);
  }
  // sample crate 3-121, by the way into the lab (and a smaller one beside it)
  _buildLabCrate() {
    const r = this._dice(0x1ab0);
    this._placeCrate("lab", 1244, -1134, 0.2, 2, null, r, 21);
    this._placeCrate("lab", 1245.6, -1132.4, 1.1, null, null, r, 22, 0.72);
  }

  // ---------------------------------------------------------------- the Still Pond: fog that never moves, frost on the bank (no words)
  _buildPond() {
    const Pd = (CFG.swamp.pools || []).find((p) => p.id === "still"); if (!Pd) return;
    const r = this._dice(0x5711), W = CFG.swamp.waterY, Bc = this._b("pond", "cold"), Ba = this._b("pond", "atlas"), mist = [0, 0, 0.5, 1];
    for (let i = 0; i < 11; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.55, x = Pd.x + Math.cos(a) * d * Pd.rx, z = Pd.z + Math.sin(a) * d * Pd.rz, b = r() * Math.PI;
      hquad(Bc, [x, i < 6 ? W + 0.3 : W + 0.75, z], [Math.cos(b), 0, Math.sin(b)], 10 + r() * 9, 7 + r() * 6, mist, C_WHITE, 1);
    }
    for (let i = 0; i < 6; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.6, x = Pd.x + Math.cos(a) * d * Pd.rx, z = Pd.z + Math.sin(a) * d * Pd.rz, b = r() * Math.PI, w = 9 + r() * 7, h = 2.4 + r() * 1.4, y0 = W - 0.05;
      for (const q of [b, b + Math.PI / 2]) { const e = [Math.cos(q), 0, Math.sin(q)], hw = w / 2; quad(Bc, [x - e[0] * hw, y0, z - e[2] * hw], [x + e[0] * hw, y0, z + e[2] * hw], [x + e[0] * hw, y0 + h, z + e[2] * hw], [x - e[0] * hw, y0 + h, z - e[2] * hw], mist, C_WHITE, 1); }
    }
    for (let i = 0; i < 34; i++) {
      const a = r() * Math.PI * 2, q = 0.98 + r() * 0.34, x = Pd.x + Math.cos(a) * Pd.rx * q, z = Pd.z + Math.sin(a) * Pd.rz * q, s = 0.8 + r() * 0.8, b = r() * Math.PI * 2, e = [Math.cos(b), 0, Math.sin(b)], g2 = upx(e), R = this._reg[r() < 0.5 ? "frost0" : "frost1"];
      const pt = (i2, j2) => { const px = x + e[0] * s * (i2 - 1) + g2[0] * s * (j2 - 1), pz = z + e[2] * s * (i2 - 1) + g2[2] * s * (j2 - 1); return [px, Math.max(this._gy(px, pz), W + 0.02) + 0.03, pz]; };
      for (let i2 = 0; i2 < 2; i2++) for (let j2 = 0; j2 < 2; j2++) {
        const u0 = R[0] + ((R[2] - R[0]) * i2) / 2, u1 = R[0] + ((R[2] - R[0]) * (i2 + 1)) / 2, v0 = R[1] + ((R[3] - R[1]) * j2) / 2, v1 = R[1] + ((R[3] - R[1]) * (j2 + 1)) / 2;
        quad(Ba, pt(i2, j2), pt(i2 + 1, j2), pt(i2 + 1, j2 + 1), pt(i2, j2 + 1), [u0, v0, u1, v1], C_FROST);
      }
    }
  }

  // ---------------------------------------------------------------- twelve dead sensor poles (one InstancedMesh), S-01 .. S-12
  _buildPoles() {
    const S = [[240, -1300], [300, -1190], [390, -1100], [430, -1290], [540, -1050], [650, -1240], [690, -1010], [840, -1300], [980, -1180], [1040, -990], [1160, -1250], [1330, -960]];
    const r = this._dice(0x9013), posts = this._postPts;
    const ok = (x, z) => inSwamp(x, z) && swampEdgeDist(x, z) > 6 && this._depth(x, z) < -0.05 && !this._blocked(x, z, 0.5) && !this._labZone(x, z, 8) && !this._nearArrive(x, z, 4) && !this._inZone(x, z, 3) && !inStillPond(x, z, 4) && posts.every((p) => Math.abs(p[0] - x) > 4 || Math.abs(p[1] - z) > 4 || Math.hypot(p[0] - x, p[1] - z) >= 4);
    const B = new Batch(false);
    tube(B, [0, -0.35, 0], [0, 4.45, 0], 0.065, 0.055, 7, C_RUST, 1, 0);
    box(B, [0, 4.66, 0], [1, 0, 0], UP, [0, 0, 1], 0.16, 0.18, 0.13, C_RUST2, 0.6);
    { const a = -30 * DEG, ay = [0, Math.cos(a), Math.sin(a)]; box(B, [0, 4.92, -0.05], [1, 0, 0], ay, cross([1, 0, 0], ay), 0.25, 0.015, 0.2, C_DARK, 0.6); }
    tube(B, [0.1, 4.84, 0.06], [0.12, 5.45, 0.06], 0.008, 0.006, 4, C_DARK, 1, 2);
    box(B, [0, 1.5, 0.068], [1, 0, 0], UP, [0, 0, 1], 0.115, 0.06, 0.004, C_RUST2, 0.6);
    for (const y of [1.42, 1.58]) tube(B, [0, y - 0.015, 0], [0, y + 0.015, 0], 0.072, 0.072, 7, C_DARK, 1, 0);
    const mats = [], Y = new THREE.Vector3(0, 1, 0);
    S.forEach(([sx, sz], i) => {
      const yaw = r() * Math.PI * 2, la = r() * Math.PI * 2, lean = [2, 5, 8, 10].includes(i) ? 0.1 + r() * 0.2 : 0;
      const p = this._search(sx, sz, ok, 0x90 + i, 16); if (!p) { console.warn("swamp props: no ground for pole", i + 1); return; }
      const [x, z] = p, g = this._gy(x, z), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.cos(la), 0, Math.sin(la)), lean).multiply(new THREE.Quaternion().setFromAxisAngle(Y, yaw));
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, g, z), q, new THREE.Vector3(1, 1, 1)); mats.push(m);
      const V = (a, b, c) => { const v = new THREE.Vector3(a, b, c).applyQuaternion(q); return [v.x, v.y, v.z]; }, c = add([x, g, z], V(0, 1.5, 0.076)), fr = V(1, 0, 0), fu = V(0, 1, 0), fw = V(0, 0, 1);
      plate(this._b(this._cell(x, z), "atlas"), c, fr, fu, 0.2, 0.1, this._reg["pole" + i]);
      this._col(x, z, 0.12);
      if (lean > 0.15) { const t = add([x, g, z], V(0, 1.2, 0)); this._col(t[0], t[2], 0.12, g - 0.5, g + 3); }
      const fh = norm([fw[0], 0, fw[2]]); this._readable(c[0] + fh[0] * 0.45, c[2] + fh[2] * 0.45, g + 0.5, "readPlaque", this._poleName(i));
      this._sw.keepOut(x, z, 1.5);
    });
    if (!mats.length) return;
    const inst = new THREE.InstancedMesh(this._geo(B), this._mat.rust, mats.length);
    mats.forEach((m, i) => inst.setMatrixAt(i, m)); inst.count = mats.length; inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = false; inst.receiveShadow = true; if (inst.computeBoundingSphere) inst.computeBoundingSphere();
    this._scene.add(inst); this._poleMesh = inst; this._stats.poles = mats.length;
  }

  // ---------------------------------------------------------------- the five sealed cases (the sample_case model, its lid split off)
  _caseParts() {
    if (this._cp !== undefined) return this._cp;
    const gl = this._g.assets && this._g.assets.glb && this._g.assets.glb.sample_case; let src = null;
    if (gl && gl.model) { gl.model.updateMatrixWorld(true); gl.model.traverse((o) => { if (!src && o.isMesh && o.geometry && o.geometry.attributes.position) src = o; }); }
    const out = { base: { p: [], n: [], u: [] }, lid: { p: [], n: [], u: [] } }, v = new THREE.Vector3(), nv = new THREE.Vector3();
    if (src) {
      const g = src.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, idx = g.index, bb = new THREE.Box3().setFromBufferAttribute(P), split = bb.min.y + 0.668 * (bb.max.y - bb.min.y);
      const M = src.matrixWorld, nm = new THREE.Matrix3().getNormalMatrix(M), tri = [0, 0, 0], nT = Math.floor((idx ? idx.count : P.count) / 3);
      for (let t = 0; t < nT; t++) {
        for (let k = 0; k < 3; k++) tri[k] = idx ? idx.getX(t * 3 + k) : t * 3 + k;
        const D = (P.getY(tri[0]) + P.getY(tri[1]) + P.getY(tri[2])) / 3 > split ? out.lid : out.base;
        for (const i of tri) {
          v.fromBufferAttribute(P, i).applyMatrix4(M); D.p.push(v.x, v.y, v.z);
          if (N) { nv.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); D.n.push(nv.x, nv.y, nv.z); } else D.n.push(0, 1, 0);
          D.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
        }
      }
      out.hinge = new THREE.Vector3(bb.min.x + 0.02, split, 0).applyMatrix4(M);
      out.axis = new THREE.Vector3(0, 0, 1).transformDirection(M);
      out.top = new THREE.Vector3(0, split, 0).applyMatrix4(M).y;
      out.mat = Array.isArray(src.material) ? src.material[0] : src.material;
    }
    if (!out.mat || !out.base.p.length || !out.lid.p.length) {
      // no model: a plain rusted case, its lid hinged at the back
      const B = new Batch(false); box(B, [0, 0.1, 0], [1, 0, 0], UP, [0, 0, 1], 0.25, 0.1, 0.18, C_RUST, 0.5); const nb = B.n;
      box(B, [0, 0.235, 0], [1, 0, 0], UP, [0, 0, 1], 0.25, 0.035, 0.18, C_RUST2, 0.5);
      out.base = { p: [], n: [], u: [] }; out.lid = { p: [], n: [], u: [] };
      for (const i of B.I) { const D = i < nb ? out.base : out.lid; D.p.push(B.P[i * 3], B.P[i * 3 + 1], B.P[i * 3 + 2]); D.n.push(B.N[i * 3], B.N[i * 3 + 1], B.N[i * 3 + 2]); D.u.push(B.U[i * 2], B.U[i * 2 + 1]); }
      out.hinge = new THREE.Vector3(0, 0.2, -0.18); out.axis = new THREE.Vector3(-1, 0, 0); out.top = 0.2; out.mat = this._mat.rust;
    }
    const bb2 = new THREE.Box3(); for (let i = 0; i < out.base.p.length; i += 3) bb2.expandByPoint(v.set(out.base.p[i], out.base.p[i + 1], out.base.p[i + 2]));
    out.fx0 = bb2.min.x; out.fx1 = bb2.max.x; out.fz0 = bb2.min.z; out.fz1 = bb2.max.z;
    return (this._cp = out);
  }
  _mkCase(n, x, z, y, fx, fz, grp) {
    const cp = this._caseParts(), yaw = Math.atan2(fx || 0, fz || (fx ? 0 : 1)), Wm = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
    const nb = cp.base.p.length / 3, nl = cp.lid.p.length / 3, pos = new Float32Array((nb + nl) * 3), nrm = new Float32Array((nb + nl) * 3), uv = new Float32Array((nb + nl) * 2), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(Wm);
    for (let i = 0; i < nb; i++) {
      v.set(cp.base.p[i * 3], cp.base.p[i * 3 + 1], cp.base.p[i * 3 + 2]).applyMatrix4(Wm); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
      v.set(cp.base.n[i * 3], cp.base.n[i * 3 + 1], cp.base.n[i * 3 + 2]).applyMatrix3(nm).normalize(); nrm[i * 3] = v.x; nrm[i * 3 + 1] = v.y; nrm[i * 3 + 2] = v.z;
    }
    uv.set(cp.base.u, 0); uv.set(cp.lid.u, nb * 2);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nrm, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array((nb + nl) * 3).fill(1), 3));
    const c = { n, x, z, y, geo, W: Wm, nb, nl, ang: -1, t: 1, from: 0, to: 0 };
    this._setLid(c, 0);
    geo.computeBoundingSphere(); geo.boundingSphere.radius += 0.45;
    const mesh = new THREE.Mesh(geo, cp.mat); this._addMesh(mesh, geo, true); c.mesh = mesh;
    // the grey foam inside, with the empty pocket (seen once the lid is up)
    const fy = cp.top - 0.012, a0 = cp.fx0 + 0.03, a1 = cp.fx1 - 0.03, b0 = cp.fz0 + 0.03, b1 = cp.fz1 - 0.03, Wp = (a, b) => { v.set(a, fy, b).applyMatrix4(Wm); return [v.x, v.y, v.z]; };
    if (a1 > a0 && b1 > b0) quad(this._b(grp, "atlas"), Wp(a0, b1), Wp(a1, b1), Wp(a1, b0), Wp(a0, b0), this._reg.foam, [0.8, 0.8, 0.8]);
    this._col(x, z, 0.36, y - 0.4, y + 0.6);
    this._sw.keepOut(x, z, 1.2);
    this._cases.push(c);
    return c;
  }
  // the lid at angle ang (0 = shut), turned about its hinge
  _setLid(c, ang) {
    if (c.ang === ang) return; c.ang = ang;
    const cp = this._caseParts(), h = cp.hinge, M = new THREE.Matrix4().makeTranslation(h.x, h.y, h.z).multiply(new THREE.Matrix4().makeRotationAxis(cp.axis, ang)).multiply(new THREE.Matrix4().makeTranslation(-h.x, -h.y, -h.z)).premultiply(c.W);
    const nm = new THREE.Matrix3().getNormalMatrix(M), pos = c.geo.attributes.position, nrm = c.geo.attributes.normal, v = new THREE.Vector3(), L = cp.lid;
    for (let i = 0; i < c.nl; i++) {
      const j = c.nb + i;
      v.set(L.p[i * 3], L.p[i * 3 + 1], L.p[i * 3 + 2]).applyMatrix4(M); pos.setXYZ(j, v.x, v.y, v.z);
      v.set(L.n[i * 3], L.n[i * 3 + 1], L.n[i * 3 + 2]).applyMatrix3(nm).normalize(); nrm.setXYZ(j, v.x, v.y, v.z);
    }
    pos.needsUpdate = true; nrm.needsUpdate = true;
  }
  _buildCases() {
    const drv = STR.swamp && Array.isArray(STR.swamp.drives) && STR.swamp.drives.length ? STR.swamp.drives : SPOTS.map((spot, i) => ({ n: i + 1, spot }));
    const grp = { sw_gate: "gate", sw_cages: "cages", sw_rows: "rows", sw_dome: "dome", sw_docks: "docks" };
    for (const d of drv) {
      const n = d.n | 0; if (n < 1 || n > 5 || this._cases.some((c) => c.n === n)) continue;
      const si = SPOTS.indexOf(d.spot); let p = si >= 0 ? this._casePos[si + 1] : null;
      if (!p) {
        const sp = this._spot(d.spot) || this._spot(SPOTS[n - 1]); if (!sp) continue;
        const q = this._search(sp.x, sp.z, (x, z) => this._free(x, z, 0.6) && !this._inZone(x, z, 0.5), 0x40 + n, 16); if (!q) continue;
        p = { x: q[0], z: q[1], fx: sp.x - q[0], fz: sp.z - q[1] };
      }
      this._mkCase(n, p.x, p.z, p.y !== undefined ? p.y : this._gy(p.x, p.z) - 0.01, p.fx, p.fz, grp[d.spot] || "gate");
    }
    this._stats.cases = this._cases.length;
  }

  // ---------------------------------------------------------------- the batches become meshes (one draw each), hidden past the mist
  _geo(B) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(B.P, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(B.N, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(B.U, 2));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(B.C, 3));
    if (B.F) geo.setAttribute("mf", new THREE.Float32BufferAttribute(B.F, 1));
    geo.setIndex(B.n > 65535 ? new THREE.Uint32BufferAttribute(B.I, 1) : new THREE.Uint16BufferAttribute(B.I, 1));
    geo.computeBoundingSphere();
    return geo;
  }
  _finish() {
    let tris = 0;
    for (const B of this._batches.values()) {
      if (!B.n || !B.I.length) continue;
      const mat = B.mk.startsWith("glb:") ? this._glbMats.get(B.mk) : this._mat[B.mk]; if (!mat) continue;
      const geo = this._geo(B), m = new THREE.Mesh(geo, mat);
      m.renderOrder = B.mk === "glass" ? 2 : B.mk === "cold" ? 3 : 0;
      this._addMesh(m, geo, B.mk !== "cold" && B.mk !== "glass");
      tris += B.I.length / 3;
    }
    this._stats.tris = tris; this._stats.meshes = this._meshes.length;
    this._batches.clear(); this._obs.clear(); this._postPts = [];
  }

  // ================================================================ run time (swamp.js calls these once the swamp is on)
  // world.groundHeight: every deck, walkway, slab and crate top under (x, z) is a candidate (it takes the highest <= y + 0.7).
  // Asked for every creature every frame: one 16 m bucket, then only the strips in it.
  floorCands(x, z, y, cands) {
    const a = this._fb.get(Math.floor(x / FB) * 100003 + Math.floor(z / FB)); if (!a) return;
    for (let i = 0; i < a.length; i++) { const h = stripH(a[i], x, z); if (h !== null) cands.push(h); }
  }
  // the footstep sound: the deck you stand on (its top within 0.3 m of your feet), else null
  surface(x, z, y) {
    const a = this._fb.get(Math.floor(x / FB) * 100003 + Math.floor(z / FB)); if (!a) return null;
    let best = null, bd = 0.3;
    for (let i = 0; i < a.length; i++) { const h = stripH(a[i], x, z); if (h !== null && Math.abs(y - h) < bd) { bd = Math.abs(y - h); best = a[i].surf; } }
    return best;
  }

  // every frame: next to nothing far away (a few comparisons); the lamp, the drips and an opening lid only near them
  update(dt) {
    if (!this._built) return;
    const p = this._g.player; if (!p) return;
    this._t += dt;
    const px = p.pos.x, pz = p.pos.z, nk = this._sw.nightK();
    if (Math.abs(nk - this._coldNk) > 0.01) this._tintCold(nk);
    if (this._lamp) this._lampTick(dt, px, pz, nk);
    if (this._fx) this._fxTick(dt, px, pz);
    if (this._anim && this._anim.length) this._lidTick(dt);
  }
  // the fog sheets and the slick are unlit: they would glow in the dark, so they darken with the night
  _tintCold(nk) {
    this._coldNk = nk; const m = this._mat.cold; if (!m) return;
    const b = (this._coldBase ||= m.color.clone()), k = 1 - 0.85 * nk, kb = 1 - 0.78 * nk;
    m.color.setRGB(b.r * k, b.g * k, b.b * kb);
  }
  // the dome's floodlight: off by day; at night it sputters on, burns, sputters, now and then dies for a few seconds
  _lampTick(dt, px, pz, nk) {
    const L = this._lamp, M = this._mat.lamp, amp = clamp((nk - 0.35) / 0.3, 0, 1), near = Math.abs(px - L.x) < 140 && Math.abs(pz - L.z) < 140;
    if (amp <= 0 || !near) {
      // by day it is dark; far off at night it simply burns (nobody sees it sputter from there)
      L.on = false; const e = amp > 0 ? amp * 2.2 : 0;
      if (L.e !== e) { L.e = e; if (M) M.emissiveIntensity = e; }
      if (L.light.intensity !== 0) L.light.intensity = 0;
      return;
    }
    if (!L.on) { L.on = true; L.mode = 1; L.t = 0.8 + Math.random() * 1.6; L.s = 0; L.f = 0; }
    L.t -= dt;
    if (L.mode === 0) {
      L.f = 0.93 + 0.07 * Math.sin(this._t * 41) * Math.sin(this._t * 7.3);
      if (L.t <= 0) { L.mode = 1; L.t = 0.4 + Math.random() * 2.2; L.s = 0; }
    } else if (L.mode === 1) {
      L.s = (L.s || 0) - dt;
      if (L.s <= 0) { L.s = 0.03 + Math.random() * 0.13; L.f = L.f > 0.45 ? Math.random() * 0.18 : 0.55 + Math.random() * 0.45; }
      if (L.t <= 0) { if (Math.random() < 0.3) { L.mode = 2; L.t = 1.5 + Math.random() * 5; } else { L.mode = 0; L.t = 3 + Math.random() * 11; } }
    } else {
      L.f = 0;
      if (L.t <= 0) { L.mode = 1; L.t = 0.5 + Math.random() * 1.5; L.s = 0; }
    }
    const e = L.f * amp;
    L.e = e * 2.2; if (M) M.emissiveIntensity = L.e;
    L.light.intensity = e * 7;
  }
  // the leaking pipe: drops gather at the outlet and fall into the pool; now and then an odd-coloured bubble swells and bursts
  _fxTick(dt, px, pz) {
    const F = this._fx, near = Math.abs(px - F.ox) < 45 && Math.abs(pz - F.oz) < 45;
    if (!near) { if (F.on) { F.on = false; F.inst.visible = false; } return; }
    if (!F.on) { F.on = true; F.inst.visible = true; }
    if (F.fy === undefined) { const W = CFG.swamp.waterY; F.fy = Math.max(W, this._gy(F.ox, F.oz)); F.by = Math.max(W, this._gy(F.bx, F.bz)); }
    const m = F.m;
    for (let i = 0; i < F.drips.length; i++) {
      const d = F.drips[i];
      if (d.wait > 0) {
        d.wait -= dt; d.y = F.oy; d.v = 0;
        const s = 0.022 * clamp(1 - d.wait / 0.9, 0.15, 1); m.makeScale(s, s * 1.25, s).setPosition(F.ox, F.oy - s, F.oz);
      } else {
        d.v += 9.8 * dt; d.y -= d.v * dt;
        if (d.y <= F.fy) { d.y = F.oy; d.v = 0; d.wait = 0.5 + Math.random() * 1.8; }
        m.makeScale(0.014, 0.03, 0.014).setPosition(F.ox, d.y, F.oz);
      }
      F.inst.setMatrixAt(i, m);
    }
    const B = F.bub; let s = 0;
    if (B.t > 0) B.t -= dt;
    else {
      B.s += dt / 1.4;
      if (B.s >= 1) { B.s = 0; B.t = 5 + Math.random() * 10; } else s = (0.035 + 0.12 * Math.sin(Math.min(1, B.s * 1.15) * Math.PI / 2)) * (1 + 0.04 * Math.sin(this._t * 23));
    }
    m.makeScale(s, s * 0.8, s).setPosition(F.bx, F.by, F.bz);
    F.inst.setMatrixAt(F.drips.length, m);
    F.inst.instanceMatrix.needsUpdate = true;
  }
  // an opening lid swings up, overshoots a little and settles
  _lidTick(dt) {
    const A = this._anim;
    for (let i = A.length - 1; i >= 0; i--) {
      const c = A[i]; c.t = Math.min(1, c.t + dt / 0.8);
      const q = c.t - 1, e = 1 + 2.2 * q * q * q + 1.2 * q * q;
      this._setLid(c, c.from + (c.to - c.from) * e);
      if (c.t >= 1) { this._setLid(c, c.to); A.splice(i, 1); }
    }
  }

  // what you can do here (Swamp.interact, inside the swamp only): read a plaque, sign, tag or label; open a sealed case
  interact(consider, p) {
    if (!this._built) return;
    const S = STR.swamp || {}, I = STR.interact, px = p.pos.x, pz = p.pos.z;
    for (const r of this._reads) {
      if (Math.abs(r.x - px) > 3 || Math.abs(r.z - pz) > 3) continue;
      consider(r.x, r.z, r.y, `${S[r.lk] || READ[r.lk]} [${I}]`, () => this._sw.toast(r.text));
    }
    for (const c of this._cases) {
      if (Math.abs(c.x - px) > 3 || Math.abs(c.z - pz) > 3) continue;
      const label = this.casesTaken.includes(c.n) ? S.caseLook || "Look in the case" : S.openCase || "Open the sealed case";
      consider(c.x, c.z, c.y + 0.3, `${label} [${I}]`, () => this._openCase(c));
    }
  }
  // the drive goes into your bag and the lid swings up; with a full bag nothing is taken and the case stays sealed
  _openCase(c) {
    const g = this._g, p = g.player, S = STR.swamp || {}, A = g.audio;
    if (this.casesTaken.includes(c.n)) { this._sw.toast(S.caseEmpty); return; }
    const id = "data_drive_" + c.n;
    if (!p.inv.add(id, 1)) { this._sw.toast(STR.inventoryFull); if (A && A.sDeny) A.sDeny(); return; }
    this.casesTaken.push(c.n); this.casesTaken.sort((a, b) => a - b);
    c.from = c.ang > 0 ? c.ang : 0; c.to = OPEN; c.t = 0;
    const L = (this._anim ||= []); if (!L.includes(c)) L.push(c);
    const nm = (STR.items && STR.items[id] && STR.items[id].name) || id;
    this._sw.toast(String(S.caseGot || "%i").replace("%i", nm));
    if (A && A.sChest) A.sChest();
    if (A && A.sPickup) A.sPickup();
    if (g.ui && g.ui.renderHotbar) g.ui.renderHotbar(p.inv);
  }
  // a save was loaded: the cases you opened stand open (and empty), the rest sealed
  afterLoad() {
    const t = Array.isArray(this.casesTaken) ? this.casesTaken : [];
    this.casesTaken = [...new Set(t.map((v) => v | 0))].filter((v) => v >= 1 && v <= 5).sort((a, b) => a - b);
    if (this._anim) this._anim.length = 0;
    for (const c of this._cases) { c.t = 1; this._setLid(c, this.casesTaken.includes(c.n) ? OPEN : 0); }
  }
}
