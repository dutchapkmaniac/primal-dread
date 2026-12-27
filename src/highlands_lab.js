// update 108 (prompt 42, part 4b): THE WEATHER LAB - the end of Sanne's trail. A concrete front with a steel door stands against
// the north rock wall at the far end of the white valley; its eight rooms lie inside the mountain under it (stairs down: a fade,
// like the anchor climbs). Entrance hall, control room (weather machines driven by Ectrecial crystals), sleeping quarters, storage
// hall, generator room (with the ladder to the roof hatch: the side entrance, by anchors), the cold room with the father, the test
// area with the cells, and one hidden room. Sanne sits by the cold room's door, a little paler each visit: hand her a warm ember
// flask and she lives (she goes to the fire at camp 1), or let her go (she shows the hidden room and walks out to the Frozen Ones).
// The Frozen Ones: four stand in the white valley at night and in snowstorms, two by the cells in the lab. Slow, they keep
// following; a torch or a fire holds them back; look one in the eyes for two seconds and you may freeze for three.
// RULES: nothing that stood before moves (the front stands on a spot that was searched first; the rooms are under 25 m of rock);
// the lab is lit at all times; the outdoor Frozen Ones get their places from dice of their own (main.js); machinery fields start
// with "_" (the save skips them); what a save holds is the plain fields at the top of the constructor.
import * as THREE from "three";
import { clone as skeletonClone } from "three/addons/utils/SkeletonUtils.js";
import { CFG } from "./config.js?v=110";
import { STR } from "../strings.js?v=110";
import { meshyRig, driveMeshy } from "./meshyrig.js?v=110";
import { crystalGeo } from "./highlands.js?v=110";

const T = () => STR.high.lab;
const FZN = () => CFG.frozen;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const normYaw = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const FONT = '"Segoe UI", Arial, sans-serif';

// ---- where it is. The rooms: a 36 x 34 m footprint under the rock; local u (east) and v (south) in metres from its north-west corner
const X0 = -1758, Z0 = -1648, FY = 96, RH = 3.4, WT = 0.3, DW = 1.7, DH = 2.3;
const FX = -1741, FZ = -1610.6;   /* the front's door: its centre line and the face of the concrete */
const wx = (u) => X0 + u, wz = (v) => Z0 + v;
const R = {
  hall: [12, 22, 25, 34], control: [9, 25, 14, 24.7], sleep: [0, 8.7, 14, 24.7], store: [0, 11.7, 25, 34], gen: [25.3, 36, 14, 24.7],
  corr: [0, 36, 10.3, 13.7], frozen: [11, 23, 0, 10], cells: [23.3, 36, 0, 10], hidden: [0, 10.7, 0, 10],
};
// a doorway: through a wall across v ("z": centre u = c, the wall's gap p0..p1 in v) or across u ("x")
const DOORS = [
  { id: "hc", a: "hall", b: "control", ax: "z", c: 17, p0: 24.7, p1: 25 },
  { id: "cc", a: "control", b: "corr", ax: "z", c: 17, p0: 13.7, p1: 14 },
  { id: "cs", a: "control", b: "sleep", ax: "x", c: 19.3, p0: 8.7, p1: 9 },
  { id: "cg", a: "control", b: "gen", ax: "x", c: 19.3, p0: 25, p1: 25.3 },
  { id: "hs", a: "hall", b: "store", ax: "x", c: 29.5, p0: 11.7, p1: 12 },
  { id: "cf", a: "corr", b: "frozen", ax: "z", c: 17, p0: 10, p1: 10.3 },
  { id: "ct", a: "corr", b: "cells", ax: "z", c: 30, p0: 10, p1: 10.3, lock: "cells" },
  { id: "ch", a: "corr", b: "hidden", ax: "z", c: 4.5, p0: 10, p1: 10.3, lock: "hidden" },
];
const BARS_V = 4.2;   /* the cells' bars run along this line */
const FOG_C = new THREE.Color(0x0d1216), LAMP_SKY = new THREE.Color(0xdfe9f2), LAMP_GND = new THREE.Color(0x59606a);
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Color();

// one geometry per material: flat faces with world-metre uvs (the pattern of the swamp's lab)
class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; this.c = 0; }
  face(pts, n, uv = null) {
    const a = pts[0], b = pts[1], c = pts[2], d = pts[3];
    let ux, uy, uz, vx, vy, vz;
    if (d) { ux = c[0] - a[0]; uy = c[1] - a[1]; uz = c[2] - a[2]; vx = d[0] - b[0]; vy = d[1] - b[1]; vz = d[2] - b[2]; }
    else { ux = b[0] - a[0]; uy = b[1] - a[1]; uz = b[2] - a[2]; vx = c[0] - a[0]; vy = c[1] - a[1]; vz = c[2] - a[2]; }
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx;
    if (!n) { const l = Math.hypot(gx, gy, gz) || 1; n = [gx / l, gy / l, gz / l]; }
    else if (gx * n[0] + gy * n[1] + gz * n[2] < 0) { pts = pts.slice().reverse(); if (uv) uv = uv.slice().reverse(); }
    const o = this.c, ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    for (let k = 0; k < pts.length; k++) {
      const P = pts[k]; this.p.push(P[0], P[1], P[2]); this.n.push(n[0], n[1], n[2]);
      if (uv) this.u.push(uv[k][0], uv[k][1]);
      else if (ay >= ax && ay >= az) this.u.push(P[0], -P[2]);
      else if (ax >= az) this.u.push(n[0] < 0 ? P[2] : -P[2], P[1]);
      else this.u.push(n[2] > 0 ? P[0] : -P[0], P[1]);
    }
    this.i.push(o, o + 1, o + 2); if (pts.length === 4) this.i.push(o, o + 2, o + 3);
    this.c += pts.length;
  }
  box(x0, x1, y0, y1, z0, z1, skip = "") {
    if (!skip.includes("x-")) this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
    if (!skip.includes("x+")) this.face([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]);
    if (!skip.includes("y-")) this.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
    if (!skip.includes("y+")) this.face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]);
    if (!skip.includes("z-")) this.face([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]);
    if (!skip.includes("z+")) this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
  }
  obox(m4, sx, sy, sz) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2, q = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m4);
    const v = (x, y, z) => { q.set(x, y, z).applyMatrix4(m4); return [q.x, q.y, q.z]; };
    const nv = (x, y, z) => { q.set(x, y, z).applyMatrix3(nm).normalize(); return [q.x, q.y, q.z]; };
    const C = [v(-hx, -hy, -hz), v(hx, -hy, -hz), v(hx, hy, -hz), v(-hx, hy, -hz), v(-hx, -hy, hz), v(hx, -hy, hz), v(hx, hy, hz), v(-hx, hy, hz)];
    this.face([C[0], C[4], C[7], C[3]], nv(-1, 0, 0)); this.face([C[1], C[5], C[6], C[2]], nv(1, 0, 0));
    this.face([C[0], C[1], C[5], C[4]], nv(0, -1, 0)); this.face([C[3], C[2], C[6], C[7]], nv(0, 1, 0));
    this.face([C[0], C[1], C[2], C[3]], nv(0, 0, -1)); this.face([C[4], C[5], C[6], C[7]], nv(0, 0, 1));
  }
  bar(A, B, r) {
    const d = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]), L = d.length(); if (L < 1e-4) return; d.divideScalar(L);
    const up = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const e1 = new THREE.Vector3().crossVectors(d, up).normalize(), e2 = new THREE.Vector3().crossVectors(e1, d).normalize();
    const K = [[1, 1], [-1, 1], [-1, -1], [1, -1]], N = [e2, e1.clone().negate(), e2.clone().negate(), e1];
    const P = (Q, a, b) => [Q[0] + (e1.x * a + e2.x * b) * r, Q[1] + (e1.y * a + e2.y * b) * r, Q[2] + (e1.z * a + e2.z * b) * r];
    for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4, n = N[k]; this.face([P(A, K[k][0], K[k][1]), P(A, K[k2][0], K[k2][1]), P(B, K[k2][0], K[k2][1]), P(B, K[k][0], K[k][1])], [n.x, n.y, n.z]); }
  }
  // a four-sided spike from a square base (an icicle hangs: len < 0 points down)
  spike(x, y, z, r, len) {
    const tip = [x, y + len, z], q = [[x - r, y, z - r], [x + r, y, z - r], [x + r, y, z + r], [x - r, y, z + r]];
    for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4], nx = (a[0] + b[0]) / 2 - x, nz = (a[2] + b[2]) / 2 - z, l = Math.hypot(nx, nz) || 1; this.face([a, b, tip], [nx / l, 0, nz / l]); }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

export class HighLab {
  constructor(game) {
    this.g = game; this.w = game.world; this.scene = game.scene; this.assets = game.assets;
    // ---- progress (saved) ----
    this.inside = false;        // you are down in the rooms
    this.doorOpen = false;      // the steel door is frozen shut until you free it from the hall (the first way in is the roof hatch)
    this.visits = 0;            // how often you came in while Sanne waited (she is paler each time)
    this.met = false;           // you have spoken to Sanne
    this.sanne = 0;             // 0 she waits by the cold room, 1 saved (camp 1), 2 let go (with the Frozen Ones)
    this.father = false;        // you searched the body
    this.key = false;           // the lab key is yours
    this.cellsOpen = false;     // the test area's door
    this.hiddenOpen = false;    // the hidden room's panel
    this.heard = {};            // discs played
    // ---- machinery ----
    this._ok = false; this._t = 0; this._room = null; this._moving = false; this._M = {}; this._U = {}; this._discs = []; this._skins = {}; this._texs = {};
    this._out = []; this._inF = []; this._sn = { st: "bench", goals: [], t: 0, k: 1 }; this._told = {}; this._panelGo = false; this._panelK = 0; this._cellK = 0;
    this._stareT = 0; this._stareCd = 0; this._frozeT = 0; this._nav = new Map(); this.coldRoom = false;
  }

  // ---------------------------------------------------------------- the build (before the renderer compiles)
  build() {
    const g = this.g, hl = g.highlands, hs = g.highSnow; if (!hl || !hl._G || !hs || !hs._ok || !STR.high.lab) return;
    this._hl = hl; this._hs = hs; this._G = hl._G; this._S = hl._S;
    this._in = new THREE.Group(); this._in.visible = false; this.scene.add(this._in);
    this._outG = new THREE.Group(); this.scene.add(this._outG);
    this._mats();
    const B = this._B = { floor: new GB(), wall: new GB(), ifloor: new GB(), iwall: new GB(), conc: new GB(), metal: new GB(), lamp: new GB(), ice: new GB(), cloth: new GB(), snow: new GB(), atlas: new GB(), dark: new GB(), oconc: new GB(), ometal: new GB(), olamp: new GB(), oatlas: new GB(), owarn: new GB() };
    this._crys = []; this._iceC = [];
    this._rooms(); this._furnish(); this._front(); this._people();
    const M = this._M, add = (b, m, grp) => { if (!b.c) return; const mesh = new THREE.Mesh(b.geo(), m); mesh.castShadow = false; mesh.receiveShadow = false; grp.add(mesh); return mesh; };
    add(B.floor, M.floor, this._in); add(B.wall, M.wall, this._in); add(B.ifloor, M.ifloor, this._in); add(B.iwall, M.iwall, this._in); add(B.conc, M.conc, this._in); add(B.metal, M.metal, this._in); add(B.lamp, M.lamp, this._in);
    add(B.ice, M.ice, this._in); add(B.cloth, M.cloth, this._in); add(B.atlas, M.atlas, this._in); add(B.dark, M.dark, this._in);
    add(B.oconc, M.conc, this._outG); add(B.snow, M.snow, this._outG); add(B.ometal, M.metal, this._outG); add(B.olamp, M.lamp, this._outG); add(B.oatlas, M.atlas, this._outG); add(B.owarn, M.warn, this._outG);
    if (this._crys.length) { const im = new THREE.InstancedMesh(crystalGeo(), M.crystal, this._crys.length), o = new THREE.Object3D();
      this._crys.forEach(([x, y, z, s, yaw], i) => { o.position.set(x, y, z); o.rotation.set(0, yaw, 0); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = false; this._in.add(im); }
    if (this._iceC.length) { const im = new THREE.InstancedMesh(crystalGeo(), M.ice, this._iceC.length), o = new THREE.Object3D();
      this._iceC.forEach(([x, y, z, s, yaw], i) => { o.position.set(x, y, z); o.rotation.set(0, yaw, 0); o.scale.set(s * 1.25, s, s * 1.25); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.castShadow = false; this._in.add(im); }
    // the ground: the rooms' floor, for whoever asks from below their ceiling while you are inside (never for a probe from the sky: nothing may be born down here)
    const w = this.w;
    w.highFloor = (x, z, y) => (this.inside && y !== undefined && y < FY + 8 && this._foot(x, z) ? FY : null);
    const hw = w.highWall; if (hw) w.highWall = (a, b, c, d, e) => (this.inside && this._foot(a, b) ? false : hw(a, b, c, d, e));   /* the steep rock over the rooms is no wall down here */
    this._lifted = w.liftSurfaceColliders((x, z) => (this._foot(x, z) ? FY : null));   /* pines and rocks on the mountain 25 m up must not stop you in the rooms */
    this._ok = true; this._placeSanne(); this._setDoors(true);
  }
  _foot(x, z) { return x > X0 - 1 && x < X0 + 37 && z > Z0 - 1 && z < Z0 + 35; }
  _box(x0, x1, y0, y1, z0, z1) { this.w.addBox(x0, x1, y0, y1, z0, z1); return this.w.boxes[this.w.boxes.length - 1]; }

  _mats() {
    const w = this.w, M = this._M;
    M.floor = w.mat("t_intfloor", 1 / 2.5, 1 / 2.5, 0x8f959a); M.floor.color.set(0xa9b2b8);
    M.wall = w.mat("t_labwall", 1 / 2.4, 1 / 2.4, 0xc4ccd0); M.wall.color.set(0xd4dde2);
    M.ifloor = w.mat("t_intfloor", 1 / 2.5, 1 / 2.5, 0xb9d3e6); M.ifloor.color.set(0xc4dcf0); M.ifloor.emissive = new THREE.Color(0x284a66); M.ifloor.emissiveIntensity = 0.5; M.ifloor.roughness = 0.35;
    M.iwall = w.mat("t_labwall", 1 / 2.4, 1 / 2.4, 0xc4d8e8); M.iwall.color.set(0xc9e0f4); M.iwall.emissive = new THREE.Color(0x24445e); M.iwall.emissiveIntensity = 0.45;
    M.conc = w.mat("t_intfloor", 1 / 3, 1 / 3, 0x8d8b84); M.conc.color.set(0xa3a6a6);
    M.metal = w.mat("t_rustmetal", 1 / 1.6, 1 / 1.6, 0x4a5258); M.metal.color.set(0x77828a); M.metal.metalness = 0.4; M.metal.roughness = 0.62;
    M.dark = new THREE.MeshStandardMaterial({ color: 0x1b2024, roughness: 0.5, metalness: 0.3 });
    M.lamp = new THREE.MeshStandardMaterial({ color: 0xdfe8ee, roughness: 0.5, emissive: 0xe6f1f8, emissiveIntensity: 1.0 });
    M.ice = new THREE.MeshStandardMaterial({ color: 0xcfe6f5, roughness: 0.22, metalness: 0.05, emissive: 0x24475f, emissiveIntensity: 0.55, flatShading: true });
    M.cloth = new THREE.MeshStandardMaterial({ color: 0x7f8884, roughness: 1, side: THREE.DoubleSide, flatShading: true });
    M.snow = new THREE.MeshStandardMaterial({ color: 0xf2f5f8, roughness: 1 });
    M.warn = new THREE.MeshStandardMaterial({ color: 0xe0b020, roughness: 0.7, metalness: 0.2 });
    M.crystal = new THREE.MeshStandardMaterial({ color: 0x9a52f4, emissive: 0x6a1fd0, emissiveIntensity: 1.25, roughness: 0.22, metalness: 0.1, flatShading: true });
    M.disc = new THREE.MeshStandardMaterial({ color: 0xc8d4dc, roughness: 0.25, metalness: 0.8, emissive: 0x4f8fb8, emissiveIntensity: 0.7 });
    const tex = this._atlas(); M.atlas = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.5, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  }

  // ---- the signs, screens and papers: one sheet
  _atlas() {
    const c = document.createElement("canvas"); c.width = c.height = 1024; const x = c.getContext("2d"), U = this._U, S = T().signs;
    const reg = (name, X, Y, W, H, fn) => { x.save(); x.translate(X, Y); x.beginPath(); x.rect(0, 0, W, H); x.clip(); fn(W, H); x.restore(); const u0 = X / 1024, u1 = (X + W) / 1024, v0 = 1 - (Y + H) / 1024, v1 = 1 - Y / 1024; U[name] = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; };
    const fit = (t, maxW, size, weight = 700) => { let s = size; for (; s > 9; s -= 1) { x.font = `${weight} ${s}px ${FONT}`; if (x.measureText(t).width <= maxW) break; } return s; };
    const plate = (bg, fg, text, sub) => (W, H) => { x.fillStyle = bg; x.fillRect(0, 0, W, H); x.strokeStyle = fg; x.lineWidth = 4; x.strokeRect(5, 5, W - 10, H - 10); x.fillStyle = fg; x.textAlign = "center"; x.textBaseline = "middle";
      fit(text, W - 30, H * (sub ? 0.4 : 0.5)); x.fillText(text, W / 2, sub ? H * 0.4 : H / 2); if (sub) { fit(sub, W - 30, H * 0.2, 500); x.fillText(sub, W / 2, H * 0.74); } };
    reg("front", 0, 0, 640, 128, plate("#20282e", "#dfe8ee", S.front, S.frontSub));
    reg("exit", 640, 0, 384, 128, plate("#0e5a34", "#e8fff0", S.exit, S.exitSub));
    reg("cold", 0, 128, 320, 96, plate("#12406a", "#e6f4ff", S.cold));
    reg("test", 320, 128, 448, 96, plate("#d8b020", "#16181a", S.test, S.testSub));
    reg("ctrl", 768, 128, 256, 96, plate("#2a3238", "#dfe8ee", S.ctrl));
    reg("quart", 0, 224, 256, 80, plate("#2a3238", "#dfe8ee", S.quart));
    reg("stores", 256, 224, 256, 80, plate("#2a3238", "#dfe8ee", S.stores));
    reg("genr", 512, 224, 256, 80, plate("#2a3238", "#dfe8ee", S.genr));
    reg("hatch", 768, 224, 256, 80, plate("#d8b020", "#16181a", S.hatch));
    reg("panel", 0, 304, 256, 400, (W, H) => { x.fillStyle = "#1a2127"; x.fillRect(0, 0, W, H); x.strokeStyle = "#5c6a74"; x.lineWidth = 3; x.strokeRect(6, 6, W - 12, H - 12);
      x.fillStyle = "#061a12"; x.fillRect(24, 24, W - 48, 110); x.strokeStyle = "#5dffb0"; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= 40; i++) { const px = 28 + i * (W - 56) / 40, py = 80 + Math.sin(i * 0.55) * 22 + Math.sin(i * 1.7) * 9; if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke();
      for (let i = 0; i < 3; i++) { const cx = 50 + i * 78, cy = 196; x.fillStyle = "#0c1014"; x.beginPath(); x.arc(cx, cy, 30, 0, TAU); x.fill(); x.strokeStyle = "#c8d4dc"; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, 30, 0, TAU); x.stroke(); x.strokeStyle = "#ff5a3c"; x.lineWidth = 3; const a = -2.4 + i * 1.3; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * 24, cy + Math.sin(a) * 24); x.stroke(); }
      for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { x.fillStyle = ["#b060ff", "#3cc8ff", "#ffd23c", "#5dffb0"][(i + j * 2) % 4]; x.fillRect(26 + i * 35, 252 + j * 30, 22, 14); }
      x.fillStyle = "#b060ff"; x.textAlign = "center"; x.textBaseline = "middle"; fit(S.machine, W - 36, 26); x.fillText(S.machine, W / 2, 364); });
    reg("screen", 256, 304, 320, 200, (W, H) => { x.fillStyle = "#04121c"; x.fillRect(0, 0, W, H); x.strokeStyle = "#2f7fb0"; x.lineWidth = 1.5; for (let k = 0; k < 7; k++) { x.beginPath(); x.ellipse(W * 0.42, H * 0.55, 30 + k * 26, 16 + k * 15, 0.35, 0, TAU); x.stroke(); }
      x.fillStyle = "#b060ff"; x.beginPath(); x.arc(W * 0.42, H * 0.55, 7, 0, TAU); x.fill(); x.fillStyle = "#9fd8ff"; x.textAlign = "left"; x.textBaseline = "top"; x.font = `600 15px ${FONT}`; x.fillText(S.screen, 10, 8); });
    reg("screen2", 576, 304, 320, 200, (W, H) => { x.fillStyle = "#061016"; x.fillRect(0, 0, W, H); for (let r = 0; r < 4; r++) { x.strokeStyle = ["#5dffb0", "#3cc8ff", "#ffd23c", "#b060ff"][r]; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= 50; i++) { const px = 10 + i * (W - 20) / 50, py = 36 + r * 42 + Math.sin(i * (0.3 + r * 0.17) + r) * 12 - (r === 0 ? i * 0.35 : 0); if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.stroke(); }
      x.fillStyle = "#cfe6f5"; x.textAlign = "left"; x.textBaseline = "top"; x.font = `600 15px ${FONT}`; x.fillText(S.screen2, 10, 8); });
    reg("plan", 256, 504, 400, 400, (W, H) => { x.fillStyle = "#e8e4d6"; x.fillRect(0, 0, W, H); x.fillStyle = "#1c2a36"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = `700 20px ${FONT}`; x.fillText(S.plan, W / 2, 20);
      const k = (W - 30) / 36, ox = 15, oy = 44; for (const [name, r] of Object.entries(R)) { const hid = name === "hidden"; x.fillStyle = hid ? "#e8e4d6" : "#cfd8dc"; x.fillRect(ox + r[0] * k, oy + r[2] * k, (r[1] - r[0]) * k, (r[3] - r[2]) * k); x.strokeStyle = "#1c2a36"; x.lineWidth = 2; if (hid) x.setLineDash([5, 5]); x.strokeRect(ox + r[0] * k, oy + r[2] * k, (r[1] - r[0]) * k, (r[3] - r[2]) * k); x.setLineDash([]);
        if (!hid) { x.fillStyle = "#1c2a36"; fit(S.rooms[name], (r[1] - r[0]) * k - 8, 15, 600); x.fillText(S.rooms[name], ox + (r[0] + r[1]) / 2 * k, oy + (r[2] + r[3]) / 2 * k); } } });
    reg("photos", 656, 504, 368, 300, (W, H) => { x.fillStyle = "#3a3026"; x.fillRect(0, 0, W, H); for (let i = 0; i < 6; i++) { const px = 18 + (i % 3) * 116, py = 16 + Math.floor(i / 3) * 140; x.save(); x.translate(px + 50, py + 60); x.rotate((hash(i, 9) - 0.5) * 0.16); x.fillStyle = "#f2efe6"; x.fillRect(-50, -60, 100, 120); x.fillStyle = ["#7fa7c4", "#9cb88a", "#c4a27f", "#8fa0b8", "#b8c4cc", "#a48fb8"][i]; x.fillRect(-43, -53, 86, 84);
        x.fillStyle = "#2a2a2a"; x.beginPath(); x.arc(-12, -14, 10, 0, TAU); x.fill(); x.fillRect(-20, -4, 16, 30); x.fillStyle = "#e0661c"; x.beginPath(); x.arc(14, -2, 7, 0, TAU); x.fill(); x.fillRect(8, 5, 12, 21); x.restore(); } });
    reg("warn", 0, 704, 256, 64, (W, H) => { x.fillStyle = "#e0b020"; x.fillRect(0, 0, W, H); x.fillStyle = "#16181a"; for (let i = -2; i < 10; i++) { x.beginPath(); x.moveTo(i * 36, H); x.lineTo(i * 36 + 18, H); x.lineTo(i * 36 + 18 + H, 0); x.lineTo(i * 36 + H, 0); x.fill(); } });
    reg("emblem", 0, 768, 256, 256, (W, H) => { x.fillStyle = "#4a545b"; x.fillRect(0, 0, W, H); x.strokeStyle = "#c9d2d8"; x.lineWidth = 8; x.beginPath(); x.arc(W / 2, H / 2, 108, 0, TAU); x.stroke(); x.lineWidth = 3; x.beginPath(); x.arc(W / 2, H / 2, 92, 0, TAU); x.stroke();
      x.fillStyle = "#c9d2d8"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = `800 84px ${FONT}`; x.fillText("7", W / 2, H / 2 - 6); x.font = `700 18px ${FONT}`; x.fillText(S.emblem, W / 2, H / 2 + 56); });
    reg("sub4", 656, 804, 120, 60, plate("#e8e4d6", "#1c2a36", S.sub4)); reg("sub7", 776, 804, 120, 60, plate("#e8e4d6", "#1c2a36", S.sub7)); reg("sub11", 896, 804, 128, 60, plate("#e8e4d6", "#1c2a36", S.sub11));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  // a flat plate facing n ("x+", "x-", "z+", "z-", or "y+" lying on a surface, read from the south)
  _panel(B, cx, cy, cz, n, w, h, uv) {
    const hw = w / 2, hh = h / 2; let P, N;
    if (n === "z+") { P = [[cx - hw, cy - hh, cz], [cx + hw, cy - hh, cz], [cx + hw, cy + hh, cz], [cx - hw, cy + hh, cz]]; N = [0, 0, 1]; }
    else if (n === "z-") { P = [[cx + hw, cy - hh, cz], [cx - hw, cy - hh, cz], [cx - hw, cy + hh, cz], [cx + hw, cy + hh, cz]]; N = [0, 0, -1]; }
    else if (n === "x+") { P = [[cx, cy - hh, cz + hw], [cx, cy - hh, cz - hw], [cx, cy + hh, cz - hw], [cx, cy + hh, cz + hw]]; N = [1, 0, 0]; }
    else if (n === "x-") { P = [[cx, cy - hh, cz - hw], [cx, cy - hh, cz + hw], [cx, cy + hh, cz + hw], [cx, cy + hh, cz - hw]]; N = [-1, 0, 0]; }
    else { P = [[cx - hw, cy, cz + hh], [cx + hw, cy, cz + hh], [cx + hw, cy, cz - hh], [cx - hw, cy, cz - hh]]; N = [0, 1, 0]; }
    B.face(P, N, uv);
  }

  // ---------------------------------------------------------------- the rooms: floors, ceilings, walls with their doorways
  _rooms() {
    const B = this._B, y0 = FY, y1 = FY + RH, yd = FY + DH, h2 = DW / 2, eq = (a, b) => Math.abs(a - b) < 1e-6;
    for (const [rk, [u0, u1, v0, v1]] of Object.entries(R)) {
      const BF = rk === "frozen" ? B.ifloor : B.floor, BW = rk === "frozen" ? B.iwall : B.wall;
      BF.face([[wx(u0), y0, wz(v0)], [wx(u1), y0, wz(v0)], [wx(u1), y0, wz(v1)], [wx(u0), y0, wz(v1)]], [0, 1, 0]);
      BW.face([[wx(u0), y1, wz(v0)], [wx(u1), y1, wz(v0)], [wx(u1), y1, wz(v1)], [wx(u0), y1, wz(v1)]], [0, -1, 0]);
      const side = (fixed, a, b, along, n, holes) => {
        holes.sort((p, q) => p - q); let s = a;
        const seg = (s0, s1, ya, yb) => { if (s1 - s0 < 0.01) return;
          BW.face(along === "u" ? [[wx(s0), ya, wz(fixed)], [wx(s1), ya, wz(fixed)], [wx(s1), yb, wz(fixed)], [wx(s0), yb, wz(fixed)]] : [[wx(fixed), ya, wz(s0)], [wx(fixed), ya, wz(s1)], [wx(fixed), yb, wz(s1)], [wx(fixed), yb, wz(s0)]], n);
          if (ya !== y0) return;
          const out = (along === "u" ? n[2] : n[0]) > 0 ? [fixed - WT, fixed] : [fixed, fixed + WT];
          if (along === "u") this._box(wx(s0), wx(s1), y0 - 0.3, y1, wz(out[0]), wz(out[1])); else this._box(wx(out[0]), wx(out[1]), y0 - 0.3, y1, wz(s0), wz(s1)); };
        for (const c of holes) { seg(s, c - h2, y0, y1); seg(c - h2, c + h2, yd, y1); s = c + h2; }
        seg(s, b, y0, y1);
      };
      side(v0, u0, u1, "u", [0, 0, 1], DOORS.filter((d) => d.ax === "z" && eq(d.p1, v0) && d.c > u0 && d.c < u1).map((d) => d.c));
      side(v1, u0, u1, "u", [0, 0, -1], DOORS.filter((d) => d.ax === "z" && eq(d.p0, v1) && d.c > u0 && d.c < u1).map((d) => d.c));
      side(u0, v0, v1, "v", [1, 0, 0], DOORS.filter((d) => d.ax === "x" && eq(d.p1, u0) && d.c > v0 && d.c < v1).map((d) => d.c));
      side(u1, v0, v1, "v", [-1, 0, 0], DOORS.filter((d) => d.ax === "x" && eq(d.p0, u1) && d.c > v0 && d.c < v1).map((d) => d.c));
    }
    for (const d of DOORS) { const a = d.c - h2, b = d.c + h2;
      if (d.ax === "z") {
        B.floor.face([[wx(a), y0, wz(d.p0)], [wx(b), y0, wz(d.p0)], [wx(b), y0, wz(d.p1)], [wx(a), y0, wz(d.p1)]], [0, 1, 0]);
        B.metal.face([[wx(a), y0, wz(d.p0)], [wx(a), y0, wz(d.p1)], [wx(a), yd, wz(d.p1)], [wx(a), yd, wz(d.p0)]], [1, 0, 0]);
        B.metal.face([[wx(b), y0, wz(d.p0)], [wx(b), y0, wz(d.p1)], [wx(b), yd, wz(d.p1)], [wx(b), yd, wz(d.p0)]], [-1, 0, 0]);
        B.metal.face([[wx(a), yd, wz(d.p0)], [wx(b), yd, wz(d.p0)], [wx(b), yd, wz(d.p1)], [wx(a), yd, wz(d.p1)]], [0, -1, 0]);
      } else {
        B.floor.face([[wx(d.p0), y0, wz(a)], [wx(d.p1), y0, wz(a)], [wx(d.p1), y0, wz(b)], [wx(d.p0), y0, wz(b)]], [0, 1, 0]);
        B.metal.face([[wx(d.p0), y0, wz(a)], [wx(d.p1), y0, wz(a)], [wx(d.p1), yd, wz(a)], [wx(d.p0), yd, wz(a)]], [0, 0, 1]);
        B.metal.face([[wx(d.p0), y0, wz(b)], [wx(d.p1), y0, wz(b)], [wx(d.p1), yd, wz(b)], [wx(d.p0), yd, wz(b)]], [0, 0, -1]);
        B.metal.face([[wx(d.p0), yd, wz(a)], [wx(d.p1), yd, wz(a)], [wx(d.p1), yd, wz(b)], [wx(d.p0), yd, wz(b)]], [0, -1, 0]);
      } }
    // the two doors that are shut: the test area's steel leaf (the father's key) and the hidden room's wall panel (Sanne opens it)
    const M = this._M;
    { const leaf = new THREE.Mesh(new THREE.BoxGeometry(DW + 0.02, DH + 0.02, 0.12), M.metal); leaf.position.set(wx(30), FY + DH / 2, wz(10.15)); this._in.add(leaf); this._leafC = leaf; this._leafC0 = leaf.position.x;
      this._boxC = this._box(wx(30) - h2, wx(30) + h2, FY - 0.2, FY + DH, wz(10), wz(10.3)); }
    { const pb = new GB(); pb.box(wx(4.5) - h2, wx(4.5) + h2, FY, FY + DH, wz(10.02), wz(10.3)); const pm = new THREE.Mesh(pb.geo(), M.wall); this._in.add(pm); this._leafH = pm;
      this._boxH = this._box(wx(4.5) - h2, wx(4.5) + h2, FY - 0.2, FY + DH, wz(10), wz(10.3)); }
  }
  _open(d) { return d.lock === "cells" ? this.cellsOpen : d.lock === "hidden" ? this.hiddenOpen && this._panelK > 0.9 : true; }
  _setDoors(snap) {
    if (snap) { this._cellK = this.cellsOpen ? 1 : 0; this._panelGo = this.hiddenOpen; this._panelK = this.hiddenOpen ? 1 : 0; }
    const sm = (t) => t * t * (3 - 2 * t);
    if (this._leafC) this._leafC.position.x = this._leafC0 + (DW + 0.06) * sm(this._cellK);
    if (this._leafH) this._leafH.position.x = -(DW + 0.06) * sm(this._panelK);
    const set = (b, open) => { if (!b) return; if (open) { b.minY = 1e6; b.maxY = 1e6 + 0.1; } else { b.minY = FY - 0.2; b.maxY = FY + DH; } };
    set(this._boxC, this.cellsOpen && this._cellK > 0.6); set(this._boxH, this.hiddenOpen && this._panelK > 0.6);
    this._nav.clear();
  }

  // ---------------------------------------------------------------- props
  _mk(id, yaw) {
    const A = this.assets.glb && this.assets.glb[id]; if (!A || !A.model) return null;
    const o = A.model.clone(); o.position.set(0, 0, 0); o.rotation.set(0, yaw, 0); o.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(o), sz = new THREE.Vector3(); bb.getSize(sz);
    o.traverse((q) => { if (q.isMesh) { q.castShadow = false; q.receiveShadow = false; } });
    return { o, sx: sz.x, sz: sz.z, h: sz.y, ox: (bb.min.x + bb.max.x) / 2, oz: (bb.min.z + bb.max.z) / 2, oy: bb.min.y };
  }
  _prop(id, u, v, yaw = 0, y = FY, col = true) {
    const m = this._mk(id, yaw);
    if (!m) { const fb = { sx: 0.9, sz: 0.9, h: 0.9 }; this._B.metal.box(wx(u) - 0.45, wx(u) + 0.45, y, y + 0.9, wz(v) - 0.45, wz(v) + 0.45); if (col) this._box(wx(u) - 0.45, wx(u) + 0.45, y - 0.05, y + 0.9, wz(v) - 0.45, wz(v) + 0.45); return fb; }
    m.o.position.set(wx(u) - m.ox, y - m.oy, wz(v) - m.oz); this._in.add(m.o);
    if (col) this._box(wx(u) - m.sx / 2 + 0.04, wx(u) + m.sx / 2 - 0.04, y - 0.05, y + m.h, wz(v) - m.sz / 2 + 0.04, wz(v) + m.sz / 2 - 0.04);
    return m;
  }
  // the same, turned so that its long side lies along u or v
  _propLong(id, u, v, axis, y = FY) { const a = this._mk(id, 0); const longU = !a || a.sx >= a.sz; return this._prop(id, u, v, (axis === "u") === longU ? 0 : Math.PI / 2, y); }
  // a strip lamp under the ceiling with its light
  _lamp(u, v, alongU = true, col = 0xe2eefc, int = 24) {
    const y = FY + RH, a = alongU ? 0.9 : 0.14, b = alongU ? 0.14 : 0.9;
    this._B.lamp.box(wx(u) - a, wx(u) + a, y - 0.07, y - 0.005, wz(v) - b, wz(v) + b);
    const l = new THREE.PointLight(col, int, 17, 1.6); l.position.set(wx(u), y - 0.5, wz(v)); this._in.add(l); return l;
  }
  _sign(name, u, y, v, n, w, h) { this._panel(this._B.atlas, wx(u), FY + y, wz(v), n, w, h, this._U[name]); }
  _disc(id, u, v, y, room, flat = false) {
    const m = new THREE.Mesh(this._discGeo || (this._discGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.014, 20)), this._M.disc); m.castShadow = false;
    m.position.set(wx(u), y, wz(v)); if (!flat) m.rotation.z = Math.PI / 2; this._in.add(m);
    this._discs.push({ id, x: wx(u), z: wz(v), y, room, m, flat });
  }

  _furnish() {
    const B = this._B, top = FY + RH;
    // ---- entrance hall: the stair door, the desk, the plan of the station
    B.metal.box(wx(17) - 1.0, wx(17) + 1.0, FY, FY + 2.5, wz(33.86), wz(34)); B.dark.box(wx(17) - 0.012, wx(17) + 0.012, FY, FY + 2.5, wz(33.85), wz(33.86));
    this._sign("exit", 17, 2.9, 33.99, "z-", 2.4, 0.6); this._sign("ctrl", 17, 2.82, 25.01, "z+", 1.7, 0.6); this._sign("stores", 12.01, 2.82, 29.5, "x+", 1.7, 0.5); this._sign("plan", 21.99, 1.7, 29.5, "x-", 2.4, 2.4);
    { const d = this._propLong("lab_desk", 14.3, 27.7, "v"); this._disc("hall", 14.3, 27.7, FY + d.h + 0.28, "hall"); }
    this._prop("a_crates", 20.5, 32.5); this._prop("barrel", 21.2, 26.0);
    this._lamp(17, 27.6); this._lamp(17, 31.6);
    // ---- control room: four weather machines with their crystals, two consoles, the floor's mark
    for (const cu of [11, 13.4, 20.6, 23]) { B.metal.box(wx(cu) - 0.95, wx(cu) + 0.95, FY, FY + 2.3, wz(14.02), wz(14.9)); this._box(wx(cu) - 0.95, wx(cu) + 0.95, FY, FY + 2.3, wz(14), wz(14.9));
      this._panel(B.atlas, wx(cu), FY + 1.22, wz(14.905), "z+", 1.25, 1.95, this._U.panel);
      for (const s of [-0.48, 0.48]) { this._crys.push([wx(cu + s), FY + 2.3, wz(14.46), 0.62, hash(cu, s) * TAU]); B.dark.box(wx(cu + s) - 0.2, wx(cu + s) + 0.2, FY + 2.3, FY + 2.36, wz(14.26), wz(14.66)); }
      B.metal.bar([wx(cu), FY + 2.3, wz(14.14)], [wx(cu), top, wz(14.14)], 0.06); }
    for (const [a, b] of [[10, 15.4], [18.6, 24]]) { B.metal.box(wx(a), wx(b), FY, FY + 0.86, wz(23.85), wz(24.68)); B.dark.box(wx(a) - 0.04, wx(b) + 0.04, FY + 0.86, FY + 0.9, wz(23.8), wz(24.68)); this._box(wx(a), wx(b), FY, FY + 0.9, wz(23.85), wz(24.7));
      this._sign("screen", a + 1.35, 1.72, 24.69, "z-", 1.7, 1.06); this._sign("screen2", b - 1.35, 1.72, 24.69, "z-", 1.7, 1.06); }
    this._disc("control", 12.6, 24.25, FY + 1.2, "control");
    this._sign("emblem", 17, 0.012, 19.3, "y+", 3.2, 3.2); this._sign("cold", 17, 2.82, 14.01, "z+", 1.7, 0.5); this._sign("quart", 9.01, 2.82, 19.3, "x+", 1.7, 0.5); this._sign("genr", 24.99, 2.82, 19.3, "x-", 1.7, 0.5);
    this._lamp(13, 17.2); this._lamp(21, 17.2); this._lamp(13, 21.6); this._lamp(21, 21.6);
    // ---- sleeping quarters
    for (const v of [15.4, 17.9, 20.9, 23.4]) this._propLong("lab_bed", 1.3, v, "u");
    this._prop("lab_fridge", 4.0, 14.55); this._prop("lab_fridge", 5.2, 14.55); this._prop("lab_fridge", 6.4, 14.55);
    { const d = this._propLong("lab_desk", 6.3, 24.05, "u"); this._disc("sleep", 6.3, 24.05, FY + d.h + 0.28, "sleep"); }
    this._lamp(4.3, 17, false); this._lamp(4.3, 22, false);
    // ---- storage hall: racks, barrels, crates, a chest
    { const a = 0.8, b = 10.4, v0 = 25.06, v1 = 25.66; for (let u = a; u <= b + 0.01; u += 2.4) for (const v of [v0, v1]) B.metal.bar([wx(u), FY, wz(v)], [wx(u), FY + 2.2, wz(v)], 0.03);
      for (const y of [0.5, 1.2, 1.9]) B.metal.box(wx(a), wx(b), FY + y, FY + y + 0.04, wz(v0), wz(v1)); this._box(wx(a), wx(b), FY, FY + 2.2, wz(25), wz(v1));
      for (let i = 0; i < 4; i++) this._prop("sample_case", 1.9 + i * 2.3, 25.36, 0, FY + 1.24, false); }
    for (let i = 0; i < 4; i++) this._prop("barrel", 0.65, 27.2 + i * 1.05);
    this._prop("a_crates", 5.2, 32.7); this._prop("a_crates", 8.1, 32.9, 0.5); this._prop("lab_fridge", 10.7, 33.3);
    this._chest(1.3, 33.1, 1.2);
    this._lamp(6, 27.6); this._lamp(6, 31.6);
    // ---- generator room: the machine, the fuel, the ladder to the roof hatch
    this._prop("generator", 31.0, 20.6); for (let i = 0; i < 3; i++) this._prop("barrel", 27.0 + i * 0.95, 24.1);
    for (const u of [34.15, 34.75]) B.metal.bar([wx(u), FY, wz(14.14)], [wx(u), top, wz(14.14)], 0.035);
    for (let y = 0.3; y < RH - 0.1; y += 0.3) B.metal.bar([wx(34.15), FY + y, wz(14.14)], [wx(34.75), FY + y, wz(14.14)], 0.022);
    B.dark.box(wx(33.85), wx(35.05), top - 0.06, top - 0.005, wz(14.05), wz(15.2)); this._sign("hatch", 32.8, 2.0, 14.01, "z+", 1.5, 0.48);
    B.metal.bar([wx(35.8), FY + 2.7, wz(14.3)], [wx(35.8), FY + 2.7, wz(24.4)], 0.07); B.metal.bar([wx(35.8), FY + 2.4, wz(14.3)], [wx(35.8), FY + 2.4, wz(24.4)], 0.045);
    this._lamp(30.6, 17, false); this._lamp(30.6, 22, false);
    // ---- the corridor: Sanne's bench, the pipes, the door plates
    B.metal.box(wx(13.2), wx(14.7), FY + 0.4, FY + 0.46, wz(10.32), wz(10.78)); for (const u of [13.3, 14.6]) B.metal.box(wx(u) - 0.04, wx(u) + 0.04, FY, FY + 0.4, wz(10.36), wz(10.74)); this._box(wx(13.2), wx(14.7), FY, FY + 0.46, wz(10.3), wz(10.78));
    for (const v of [13.45, 13.2]) B.metal.bar([wx(0.2), top - 0.3, wz(v)], [wx(35.8), top - 0.3, wz(v)], 0.05);
    this._sign("cold", 17, 2.82, 10.31, "z+", 1.7, 0.5); this._sign("test", 30, 2.82, 10.31, "z+", 2.4, 0.52); this._sign("ctrl", 17, 2.82, 13.69, "z-", 1.7, 0.6);
    this._lamp(6, 12); this._lamp(18, 12); this._lamp(30, 12);
    // ---- the cold room: ice on everything, the tanks, the beds; the father against the far wall
    { const ice = (u, v, sc, i) => this._iceC.push([wx(u), FY - 0.05, wz(v), sc, hash(i, 41) * TAU]);
      for (let i = 0; i < 16; i++) { const u = 11.35 + i * 0.75 + hash(i, 3) * 0.3; if (Math.abs(u - 17) > 1.0) ice(u, 0.3 + hash(i, 4) * 0.35, 0.45 + hash(i, 5) * 0.75, i); }                 /* along the far wall */
      for (let i = 0; i < 11; i++) { ice(11.3 + hash(i, 6) * 0.3, 0.9 + i * 0.85, 0.4 + hash(i, 7) * 0.6, i + 20); ice(22.7 - hash(i, 8) * 0.3, 0.9 + i * 0.85, 0.4 + hash(i, 9) * 0.6, i + 40); }   /* along the side walls */
      for (let i = 0; i < 9; i++) { const sd = i % 2 ? 1 : -1, u = 17 + sd * (2.9 + hash(i, 10) * 2.6); ice(u, 9.55 + hash(i, 11) * 0.2, 0.35 + hash(i, 12) * 0.45, i + 60); }   /* by the door wall, clear of the door */
      for (let i = 0; i < 6; i++) { const a = -0.5 + i * 0.85; ice(17 + (i % 2 ? 1 : -1) * (1.05 + hash(i, 14) * 0.5), 0.35 + (i >> 1) * 0.42, 0.26 + hash(i, 13) * 0.24, i + 80); } }   /* round the man who sat down here */
    for (let i = 0; i < 34; i++) { const u = 11.4 + hash(i, 14) * 11.2, v = 0.3 + hash(i, 15) * 9.3; B.ice.spike(wx(u), top - 0.005, wz(v), 0.035 + hash(i, 16) * 0.05, -(0.18 + hash(i, 17) * 0.6)); }
    this._prop("lab_tank", 12.6, 1.6); this._prop("lab_tank", 21.4, 1.6); this._propLong("lab_bed", 12.6, 6.2, "v"); this._propLong("lab_bed", 21.4, 6.2, "v");
    this._crys.push([wx(21.9), FY, wz(8.9), 0.5, 1.1]);
    this._lamp(17, 5, true, 0xbcdcff, 17);
    // ---- the test area: three cells behind bars, the torn lab clothes, the files
    { const bar = (u, v) => B.metal.bar([wx(u), FY, wz(v)], [wx(u), FY + 2.7, wz(v)], 0.018), gaps = [[24.7, 25.9], [33.3, 34.5]], inGap = (u) => gaps.some(([a, b]) => u > a && u < b);
      for (let u = 23.45; u < 35.95; u += 0.17) if (!inGap(u)) bar(u, BARS_V);
      for (const du of [27.5, 31.8]) { for (let v = 0.12; v < BARS_V; v += 0.17) bar(du, v); B.metal.bar([wx(du), FY + 2.7, wz(0.05)], [wx(du), FY + 2.7, wz(BARS_V)], 0.03); this._box(wx(du) - 0.06, wx(du) + 0.06, FY, FY + 2.7, wz(0), wz(BARS_V)); }
      for (const y of [0.06, 1.35, 2.7]) { let s = 23.3; for (const [a, b] of gaps) { B.metal.bar([wx(s), FY + y, wz(BARS_V)], [wx(a), FY + y, wz(BARS_V)], 0.03); s = b; } B.metal.bar([wx(s), FY + y, wz(BARS_V)], [wx(36), FY + y, wz(BARS_V)], 0.03); }
      { let s = 23.3; for (const [a, b] of gaps) { this._box(wx(s), wx(a), FY, FY + 2.7, wz(BARS_V) - 0.06, wz(BARS_V) + 0.06); s = b; } this._box(wx(s), wx(36), FY, FY + 2.7, wz(BARS_V) - 0.06, wz(BARS_V) + 0.06); }
      for (const [a] of gaps) { const th = 1.78; for (let t = 0.1; t < 1.2; t += 0.17) bar(a + Math.cos(th) * t, BARS_V + Math.sin(th) * t);
        for (const y of [0.06, 1.35, 2.6]) B.metal.bar([wx(a), FY + y, wz(BARS_V)], [wx(a + Math.cos(th) * 1.2), FY + y, wz(BARS_V + Math.sin(th) * 1.2)], 0.026); this._box(wx(a) - 0.3, wx(a) + 0.05, FY, FY + 2.6, wz(BARS_V), wz(BARS_V) + 1.2); } }
    for (const u of [25.4, 29.6, 33.9]) this._propLong("lab_bed", u, 1.05, "u");
    this._sign("sub4", 25.4, 2.95, BARS_V + 0.035, "z+", 1.0, 0.42); this._sign("sub7", 29.6, 2.95, BARS_V + 0.035, "z+", 1.0, 0.42); this._sign("sub11", 33.9, 2.95, BARS_V + 0.035, "z+", 1.0, 0.42);
    { const C = B.cloth, hang = (u, i) => { const y = FY + 1.38, z1 = wz(BARS_V) + 0.05, z0 = wz(BARS_V) - 0.05, w2 = 0.2 + hash(i, 21) * 0.1, L = 0.5 + hash(i, 22) * 0.45, L2 = 0.25 + hash(i, 23) * 0.3, x0 = wx(u) - w2, x1 = wx(u) + w2, xm = wx(u) + (hash(i, 24) - 0.5) * 0.15;
        C.face([[x0, y, z1], [x1, y, z1], [x1, y - L * 0.7, z1 + 0.03], [x0, y - L * 0.85, z1 + 0.04]], [0, 0, 1]); C.face([[x0, y - L * 0.85, z1 + 0.04], [xm, y - L * 0.72, z1 + 0.035], [x0 + w2 * 0.5, y - L, z1 + 0.05]], [0, 0, 1]); C.face([[xm, y - L * 0.72, z1 + 0.035], [x1, y - L * 0.7, z1 + 0.03], [x1 - w2 * 0.4, y - L * 1.05, z1 + 0.05]], [0, 0, 1]);
        C.face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0]); C.face([[x0, y, z0], [x1, y, z0], [x1 - 0.05, y - L2, z0 - 0.03], [x0 + 0.04, y - L2 * 0.8, z0 - 0.03]], [0, 0, -1]); };
      const heap = (u, v, i) => { for (let k = 0; k < 4; k++) { const a = hash(i, 25 + k) * TAU, r0 = 0.22 + hash(i, 30 + k) * 0.2, cx = wx(u) + (hash(i, 35 + k) - 0.5) * 0.3, cz = wz(v) + (hash(i, 40 + k) - 0.5) * 0.3, y = FY + 0.03 + k * 0.035, P = [];
          for (let j = 0; j < 4; j++) { const t = a + j * TAU / 4 + (hash(i * 7 + j, 45 + k) - 0.5) * 0.7, rr = r0 * (0.7 + hash(i * 5 + j, 50 + k) * 0.6); P.push([cx + Math.cos(t) * rr, y + (j % 2 ? 0.07 : 0) * hash(i + j, 55 + k), cz + Math.sin(t) * rr]); } C.face(P, [0, 1, 0]); } };
      [24.25, 26.6, 28.9, 30.6, 32.4, 35.2].forEach((u, i) => hang(u, i));
      [[24.4, 2.2], [26.3, 3.1], [29.0, 1.9], [30.4, 3.3], [33.0, 2.4], [35.0, 3.2], [26.9, 6.6], [31.2, 8.3], [28.6, 5.3]].forEach(([u, v], i) => heap(u, v, i + 10)); }
    { const d = this._propLong("lab_desk", 35.2, 6.7, "v"); this._disc("cells", 35.2, 6.7, FY + d.h + 0.28, "cells"); }
    this._prop("lab_fridge", 35.4, 9.2); this._prop("sample_case", 35.3, 4.9);
    this._lamp(27, 7.2); this._lamp(33, 7.2); this._lamp(29.6, 2.1, true, 0xbcdcff, 12);
    // ---- the hidden room: his desk, his photographs, a chest, the biggest crystal
    { const d = this._propLong("lab_desk", 2.5, 0.8, "u"); this._disc("hidden", 2.5, 0.8, FY + d.h + 0.28, "hidden"); }
    this._sign("photos", 6.2, 1.75, 0.01, "z+", 2.9, 2.36);
    this._propLong("lab_bed", 1.3, 8.6, "u"); this._prop("a_crates", 9.6, 8.8);
    B.metal.box(wx(7.4), wx(8.0), FY, FY + 0.85, wz(4.4), wz(5.0)); this._box(wx(7.4), wx(8.0), FY, FY + 1.6, wz(4.4), wz(5.0)); this._crys.push([wx(7.7), FY + 0.85, wz(4.7), 1.0, 0.6]);
    this._chest(1.1, 4.8, Math.PI / 2);
    this._lamp(5.3, 5, true, 0xffe2b8, 20);
  }
  // a treasure chest of the world's own kind (its loot and its saved state are the world's)
  _chest(u, v, yaw) {
    const w = this.w, A = this.assets.glb.chest, x = wx(u), z = wz(v); let mesh;
    if (A) mesh = A.model.clone(); else { mesh = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 })); body.position.y = 0.25; mesh.add(body); }
    mesh.position.set(x, FY, z); mesh.rotation.y = yaw; this._in.add(mesh);
    w.addBox(x - 0.45, x + 0.45, FY, FY + 0.6, z - 0.4, z + 0.4);
    w.chests.push({ x, z, y: FY, opened: false, knife: false, mesh, snake: false, treasure: true });
  }

  // ---------------------------------------------------------------- the front on the mountain: concrete, a steel door, the rings to the roof hatch
  _front() {
    const B = this._B, hl = this._hl, g0 = hl.gy(FX, FZ + 1.2), top = g0 + 5.0, zb = FZ - 6.4;
    this._g0 = g0;
    B.oconc.box(FX - 4.6, FX + 4.6, g0 - 0.8, top, zb, FZ); this._box(FX - 4.6, FX + 4.6, g0 - 1.5, top + 1.5, zb, FZ + 0.05);
    B.snow.box(FX - 4.75, FX + 4.75, top, top + 0.24, zb, FZ + 0.3);
    for (const s of [-1, 1]) { const a = FX + s * 4.6, b = FX + s * 5.2, x0 = Math.min(a, b), x1 = Math.max(a, b); B.oconc.box(x0, x1, g0 - 0.8, g0 + 2.3, FZ - 1.6, FZ + 1.7); B.snow.box(x0 - 0.06, x1 + 0.06, g0 + 2.3, g0 + 2.46, FZ - 1.6, FZ + 1.76); this._box(x0, x1, g0 - 1.5, g0 + 2.5, FZ - 1.6, FZ + 1.7); }
    // the door: two steel leaves in a concrete frame, a lamp and the station's name over it
    B.ometal.box(FX - 1.2, FX - 0.012, g0, g0 + 2.55, FZ, FZ + 0.1); B.ometal.box(FX + 0.012, FX + 1.2, g0, g0 + 2.55, FZ, FZ + 0.1);
    for (const s of [-1, 1]) { B.ometal.box(FX + s * 0.2 - 0.03, FX + s * 0.2 + 0.03, g0 + 1.0, g0 + 1.4, FZ + 0.1, FZ + 0.17); const a = FX + s * 1.2, b = FX + s * 1.62; B.oconc.box(Math.min(a, b), Math.max(a, b), g0 - 0.3, g0 + 3.0, FZ, FZ + 0.2); }
    B.oconc.box(FX - 1.62, FX + 1.62, g0 + 2.55, g0 + 3.0, FZ, FZ + 0.2); B.oconc.box(FX - 1.7, FX + 1.7, g0 - 0.4, g0 + 0.05, FZ, FZ + 1.3);
    B.olamp.box(FX - 0.55, FX + 0.55, g0 + 3.04, g0 + 3.12, FZ + 0.02, FZ + 0.3);
    { const l = new THREE.PointLight(0xcfe4ff, 7, 13, 1.8); l.position.set(FX, g0 + 2.9, FZ + 0.9); this._outG.add(l); }
    this._panel(B.oatlas, FX, g0 + 3.72, FZ + 0.012, "z+", 3.6, 0.72, this._U.front);
    // the side entrance: iron rings up the west half of the face to a round hatch on the roof
    const rx = FX - 3.4; this._ringX = rx;
    for (let y = 0.7; y < 5.0; y += 0.62) { const yy = g0 + y; B.ometal.bar([rx - 0.16, yy, FZ + 0.01], [rx - 0.16, yy, FZ + 0.15], 0.02); B.ometal.bar([rx + 0.16, yy, FZ + 0.01], [rx + 0.16, yy, FZ + 0.15], 0.02); B.ometal.bar([rx - 0.16, yy, FZ + 0.15], [rx + 0.16, yy, FZ + 0.15], 0.022); }
    const hx = rx, hz = FZ - 1.7, M = this._M;
    { const col = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.82, 0.5, 20), M.conc); col.position.set(hx, top + 0.25, hz); this._outG.add(col);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 0.74, 0.07, 20), M.warn); rim.position.set(hx, top + 0.535, hz); this._outG.add(rim);
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 20), M.metal); lid.position.set(hx, top + 0.6, hz); this._outG.add(lid);
      B.ometal.bar([hx - 0.25, top + 0.7, hz], [hx + 0.25, top + 0.7, hz], 0.025); B.ometal.bar([hx - 0.25, top + 0.64, hz], [hx - 0.25, top + 0.7, hz], 0.025); B.ometal.bar([hx + 0.25, top + 0.64, hz], [hx + 0.25, top + 0.7, hz], 0.025); }
    this._panel(B.oatlas, rx, g0 + 0.36, FZ + 0.012, "z+", 0.9, 0.3, this._U.hatch);
  }

  // ---------------------------------------------------------------- the people: Sanne, her father, the Frozen Ones
  _recolor(src, fx, k = 0) {
    const img = src.image, W = Math.min(1024, img.width || 1024), H = Math.min(1024, img.height || 1024), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const c2 = cv.getContext("2d", { willReadFrequently: true }); c2.drawImage(img, 0, 0, W, H); const id = c2.getImageData(0, 0, W, H), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const r = d[i], gr = d[i + 1], b = d[i + 2], mx = Math.max(r, gr, b), mn = Math.min(r, gr, b), sat = mx ? (mx - mn) / mx : 0, v = mx / 255;
      const l = 0.3 * r + 0.59 * gr + 0.11 * b, n = (Math.sin(i * 12.9898) * 43758.5453) % 1, fr = Math.abs(n) > 0.9 ? 70 : 0, f0 = Math.min(255, l * 0.55 + 62 + fr), f1 = Math.min(255, l * 0.62 + 80 + fr), f2 = Math.min(255, l * 0.7 + 108 + fr);
      if (fx === "parka") { let a = r, b2 = gr, c = b; if (sat < 0.16 && v > 0.55) { const q = v * v; a = 228 * q; b2 = 92 * q; c = 18 * q; } else if (b > r * 1.15 && v < 0.45) { a = r * 0.8 + 18; b2 = gr * 0.8 + 14; c = b * 0.55 + 8; }
        d[i] = a + (f0 - a) * k; d[i + 1] = b2 + (f1 - b2) * k; d[i + 2] = c + (f2 - c) * k; }
      else { d[i] = f0; d[i + 1] = f1; d[i + 2] = f2; } }
    c2.putImageData(id, 0, 0); const t = new THREE.CanvasTexture(cv); t.flipY = src.flipY; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = src.wrapS; t.wrapT = src.wrapT;
    try { if (this.g.renderer && this.g.renderer.initTexture) this.g.renderer.initTexture(t); } catch (e) { /* it is sent to the card on first sight instead */ }
    return t;
  }
  // one material per look, shared by everyone who wears it (both the colour and the glow use the recoloured picture)
  _skin(kind, model) {
    if (this._skins[kind]) return this._skins[kind];
    let src = null; model.traverse((o) => { if (!src && o.isMesh && o.material && o.material.map) src = o.material; });
    let m;
    if (src) { m = src.clone(); const tex = (key, fx, k) => this._texs[key] || (this._texs[key] = this._recolor(src.map, fx, k));
      if (kind === "sanne") this._sanneTex = [tex("parka", "parka", 0), tex("pale1", "parka", 0.38), tex("pale2", "parka", 0.72)];   /* her three looks: herself, paler, almost one of them */
      const t = kind === "frost" ? tex("frost", "frost", 0) : kind === "sanneF" ? tex("gone", "parka", 0.84) : tex("parka", "parka", 0);
      m.map = t; m.emissiveMap = t; m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = kind === "sanne" ? 0.16 : 0.34; m.metalness = 0; m.needsUpdate = true; }
    else m = new THREE.MeshStandardMaterial({ color: kind === "sanne" ? 0xe0661c : 0xb9d4ea, roughness: 0.9 });
    this._skins[kind] = m; return m;
  }
  _agent(kind, x, z, y, yaw, grp) {
    const A = this.assets.glb[kind === "frozenM" || kind === "father" ? "hl_man" : "hl_woman"], hold = new THREE.Group(); let body = null, rig = null, hip = 0.92;
    if (A && A.model) { body = skeletonClone(A.model); const mat = this._skin(kind === "sanne" || kind === "sanneF" ? kind : "frost", A.model);
      body.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } }); hold.add(body); }
    else { const b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.7, 0.3), this._skin(kind === "sanne" ? "sanne" : "frost", new THREE.Group())); b.position.y = 0.85; hold.add(b); }
    hold.position.set(x, y, z); hold.rotation.y = yaw; grp.add(hold); hold.updateMatrixWorld(true);
    if (body) { rig = meshyRig(body, 1); if (rig) { rig.B.Hips.getWorldPosition(_v); hip = _v.y - y; } }
    return { kind, hold, body, rig, hip, x, z, y, yaw, speed: 0, st: "idle", room: null, via: null, hx: x, hz: z, hyaw: yaw, cd: 0, sink: 0, pose: null, mood: "calm", stuck: 0 };
  }
  _people() {
    // Sanne on her bench by the cold room's door, and her seat by the fire at camp 1
    const sA = this._sanneA = this._agent("sanne", wx(13.95), wz(10.6), FY, 0, this._in);
    const hl = this._hl, C = hl._camp, cy = 0.6, rot = (lx, lz) => [C.x + lx * Math.cos(cy) + lz * Math.sin(cy), C.z - lx * Math.sin(cy) + lz * Math.cos(cy)];
    const [fx, fz] = rot(0.4, 1.4), [sx, sz] = rot(2.3, 2.5), gy = hl.gy(sx, sz), face = Math.atan2(fx - sx, fz - sz);
    this._campSeat = { x: sx, z: sz, y: gy, yaw: face };
    { const log = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 1.25, 8), this.w.mat("t_bark", 1.2, 0.5, 0x4a3b28)); log.rotation.set(0, face, Math.PI / 2); log.position.set(sx, gy + 0.17, sz); log.castShadow = false; log.visible = false; this.scene.add(log); this._log = log; }
    const sC = this._sanneC = this._agent("sanne", sx, sz, gy, face, this.scene); sC.hold.visible = false;
    // the father, frozen where he sat down: against the cold room's far wall. He is set once and never moves.
    const fa = this._fatherA = this._agent("father", wx(17), wz(0.5), FY, 0, this._in);
    fa.hold.position.y = FY - (fa.hip - 0.14); fa.hold.updateMatrixWorld(true);
    if (fa.body && fa.rig) driveMeshy(fa.body, 1, { state: "idle", h: 1.75, headTurn: 0.3, headPitch: 0.5, rate: 100, pose: { leg: 1.5, knee: -0.08, lean: 0.14, arm: 0.2, fore: 0.5 } });
    this._discFather = { x: wx(17.75), z: wz(0.95), y: FY + 0.03 };
    { const m = new THREE.Mesh(this._discGeo || (this._discGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.014, 20)), this._M.disc); m.position.set(this._discFather.x, this._discFather.y, this._discFather.z); m.castShadow = false; this._in.add(m); }
    // two Frozen Ones in the test area, in front of the cells
    this._inF.push(this._agent("frozenF", wx(26.0), wz(6.2), FY, 0.5, this._in), this._agent("frozenM", wx(33.4), wz(5.8), FY, -0.6, this._in));
    for (const a of this._inF) { a.st = "still"; a.room = "cells"; a.solid = true; }
    // four in the white valley (and Sanne, if you let her go): they stand hidden until night or a storm; their places come in spawn()
    const F = CFG.highlands.icefield;
    for (let i = 0; i < 5; i++) { const a = this._agent(i === 4 ? "sanneF" : i % 2 ? "frozenM" : "frozenF", F.x + (i - 2) * 9, F.z + ((i * 7) % 5 - 2) * 4, 0, 0, this.scene); a.st = "gone"; a.sanne = i === 4; this._out.push(a); }   /* they are drawn (far out of sight) for the game's first three frames, so their bodies are on the card before the first night: see update() */
  }
  // (main.js: dice of their own) where the outdoor Frozen Ones stand: on the snow the Yutyrannus can walk, well apart
  spawn(ctx) {
    if (!this._ok) return;
    const hs = this._hs, c3 = hs._camp3, rng = ctx.rng, cand = (hs._roam || []).filter(([x, z]) => Math.hypot(x - c3.x, z - c3.z) > 26 && !this._G.steepAt(x, z) && this._S.iceField(x, z) > 0.6 && !this._foot2(x, z) && Math.hypot(x - FX, z - FZ) > 22);
    const pick = [];
    for (let n = 0; n < 400 && pick.length < 5 && cand.length; n++) { const q = cand[Math.floor(rng() * cand.length)]; if (pick.every((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) > 18)) pick.push(q); }
    this._out.forEach((a, i) => { const q = pick[i]; if (q) { a.hx = q[0]; a.hz = q[1]; } a.x = a.hx; a.z = a.hz; a.y = this._hl.gy(a.x, a.z); a.hyaw = rng() * TAU; a.yaw = a.hyaw; a.hold.position.set(a.x, a.y, a.z); });
  }

  // ---------------------------------------------------------------- saves
  afterLoad() {
    if (!this._ok) return;
    const p = this.g.player;
    this.sanne = this.sanne === 1 || this.sanne === 2 ? this.sanne : 0; this.visits = clamp(Math.floor(+this.visits || 0), 0, 9); if (!this.heard || typeof this.heard !== "object") this.heard = {};
    this.inside = !!this.inside && this._foot(p.pos.x, p.pos.z); this.doorOpen = !!this.doorOpen;
    if (this.inside) { p.pos.y = FY; p.vel.set(0, 0, 0); }
    this._in.visible = this.inside; this._room = null; this._told = {}; this._stareT = 0; this._stareCd = 0; this._frozeT = 0;
    this._sn = { st: this.sanne === 0 ? "bench" : this.sanne === 1 ? "camp" : "gone", goals: [], t: 0, k: 1 };
    this._setDoors(true); this._placeSanne();
    for (const a of this._inF) { a.st = "still"; a.x = a.hx; a.z = a.hz; a.yaw = a.hyaw; a.via = null; a.room = "cells"; a.speed = 0; }
    for (const a of this._out) { a.st = "gone"; a.hold.visible = this._warm !== 0; a.x = a.hx; a.z = a.hz; }
  }
  _placeSanne() {
    const A = this._sanneA, C = this._sanneC, sn = this._sn; if (!A) return;
    if (sn.st === "bench") { A.x = wx(13.95); A.z = wz(10.6); A.yaw = 0; A.room = "corr"; A.via = null; sn.k = 1; }
    A.hold.visible = sn.st !== "gone" && sn.st !== "camp";
    C.hold.visible = false; if (this._log) this._log.visible = this.sanne === 1 && sn.st === "camp";
    this._tint();
  }
  // paler with your visits (the second, the fourth); her colour comes back when she is warm
  _tint() { const m = this._skins.sanne, T3 = this._sanneTex; if (!m || !T3) return; const st = this.sanne !== 0 ? 0 : this.visits >= 4 ? 2 : this.visits >= 2 ? 1 : 0; this._pale = st; if (m.map !== T3[st]) { m.map = T3[st]; m.emissiveMap = T3[st]; } m.emissiveIntensity = 0.16 + st * 0.08; }

  // ---------------------------------------------------------------- in and out
  async _move(to, yaw, line, mid) {
    const g = this.g, p = g.player; if (this._moving) return; this._moving = true; g.menuOpen = true;
    try { await g.ui.fade(true, 600); this._jump(to, yaw, mid); if (line) g.ui.toast(line); await g.ui.fade(false, 600); } finally { g.menuOpen = false; this._moving = false; }
  }
  _jump(to, yaw, mid) { const p = this.g.player; if (mid) mid(); p.pos.set(to[0], to[1] + 0.1, to[2]); p.vel.set(0, 0, 0); if (yaw !== null && yaw !== undefined) { p.yaw = yaw; p.pitch = 0; } }
  _spot(via) { return via === "hatch" ? [wx(34.45), FY, wz(15.7)] : [wx(17), FY, wz(32.5)]; }
  _outSpot(via) { const x = via === "hatch" ? this._ringX : FX, z = FZ + (via === "hatch" ? 1.5 : 2.0); return [x, this._hl.gy(x, z), z]; }
  enter(via, now) { const S = T(); const mid = () => this._arrive(); if (now) { this._jump(this._spot(via), via === "hatch" ? Math.PI * 0.75 : 0, mid); return; } this.g.audio.sChest(); this._move(this._spot(via), via === "hatch" ? Math.PI * 0.75 : 0, via === "hatch" ? S.hatchIn : S.entered, mid); }
  exit(via, now) { const S = T(); const mid = () => this._leave(); if (now) { this._jump(this._outSpot(via), Math.PI, mid); return; } this.g.audio.sChest(); this._move(this._outSpot(via), Math.PI, via === "hatch" ? S.hatchOut : S.left, mid); }
  _arrive() {
    this.inside = true; this._in.visible = true; this._room = null; this._told.wake = false; this._told.coldRoom = false;
    if (this.sanne === 0) { this.visits = Math.min(9, this.visits + 1); this._tint(); }
    for (const a of this._inF) { a.st = "still"; a.x = a.hx; a.z = a.hz; a.yaw = a.hyaw; a.via = null; a.room = "cells"; a.speed = 0; }
  }
  _leave() {
    this.inside = false; this._in.visible = false; this._room = null; this.coldRoom = false;
    const sn = this._sn; if (sn.st === "rise" || sn.st === "walk" || sn.st === "panel") { sn.st = this.sanne === 1 ? "camp" : "gone"; sn.goals = []; this._setDoors(true); this._placeSanne(); }
    const hs = this._hs; if (hs && hs._cr) hs._cr.tired = Math.max(hs._cr.tired || 0, 8);   /* the crested hunter needs a moment before it can spot you at the door */
  }

  // ---------------------------------------------------------------- light: the lamps burn at all times
  envK() { return this._ok && this.inside ? 0.34 : null; }
  applyFog(scene) {
    if (!this.inside) return; const f = scene && scene.fog, Lt = this.w.lights;
    if (f) { if (f.color) f.color.copy(FOG_C); f.near = 14; f.far = 80; }
    if (scene && scene.background && scene.background.isColor) scene.background.copy(FOG_C);
    if (Lt && Lt.sun) Lt.sun.intensity *= 0.05;
    if (Lt && Lt.hemi) { if (Lt.hemi.color) Lt.hemi.color.lerp(LAMP_SKY, 0.7); if (Lt.hemi.groundColor) Lt.hemi.groundColor.lerp(LAMP_GND, 0.7); }
  }

  // ---------------------------------------------------------------- where things can walk
  _roomAt(x, z) { const u = x - X0, v = z - Z0; for (const k in R) { const r = R[k]; if (u >= r[0] && u <= r[1] && v >= r[2] && v <= r[3]) return k; } return null; }
  _freeIn(x, z) {
    const u = x - X0, v = z - Z0, m = 0.32;
    for (const k in R) { const r = R[k]; if (u > r[0] + m && u < r[1] - m && v > r[2] + m && v < r[3] - m) return k !== "cells" || v > BARS_V + 0.45; }
    for (const d of DOORS) { if (!this._open(d)) continue; const h = DW / 2 - 0.3; if (d.ax === "z" ? (Math.abs(u - d.c) < h && v > d.p0 - 0.45 && v < d.p1 + 0.45) : (Math.abs(v - d.c) < h && u > d.p0 - 0.45 && u < d.p1 + 0.45)) return true; }
    return false;
  }
  _freeOut(x, z) { return !this._G.steepAt(x, z) && this._S.iceK(x, z) > 0.12 && !this._hs._camps.some((c) => Math.abs(x - c.x) < c.r + 1.5 && Math.hypot(x - c.x, z - c.z) < c.r + 1.5) && !this._foot2(x, z); }
  // update 110: the Frozen Ones are wherever the snow is. A spot some 40 m from you (behind you first) on snow one can walk, not beside another of them
  _spotBy(p, i) {
    const G = this._G;
    for (let n = 0; n < 14; n++) { const a = p.yaw + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.42 + i * 0.9, d = 36 + ((i * 7 + n * 5) % 14), x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d;
      if (!this._freeOut(x, z) || Math.abs(G.now(x, z) - p.pos.y) > 16 || G.steepAt((x + p.pos.x) / 2, (z + p.pos.z) / 2)) continue;
      if (this._out.some((o) => o.st !== "gone" && Math.hypot(o.x - x, o.z - z) < 12)) continue;
      return [x, z]; }
    return null;
  }
  _foot2(x, z) { return Math.abs(x - FX) < 5.6 && z < FZ + 1.9 && z > FZ - 7; }
  _nextDoor(ra, rb) {
    const key = ra + ">" + rb; if (this._nav.has(key)) return this._nav.get(key);
    const prev = new Map([[ra, null]]), q = [ra]; let found = null;
    for (let h = 0; h < q.length && !found; h++) { const r = q[h]; for (const d of DOORS) { if (!this._open(d)) continue; const o = d.a === r ? d.b : d.b === r ? d.a : null; if (!o || prev.has(o)) continue; prev.set(o, [r, d]); if (o === rb) { found = o; break; } q.push(o); } }
    let door = null; for (let r = found; r && prev.get(r); r = prev.get(r)[0]) door = prev.get(r)[1];
    this._nav.set(key, door); return door;
  }
  // the next point to walk to on the way to (tx, tz): the target itself in the same room, else up to the doorway and through it
  _navStep(a, tx, tz) {
    const here = this._roomAt(a.x, a.z); if (here && here !== a.room) { a.room = here; a.via = null; }
    const ra = a.room, rb = this._roomAt(tx, tz) || ra; if (!ra || ra === rb) return [tx, tz];
    const d = this._nextDoor(ra, rb); if (!d) return null;
    const north = d.ax === "z" ? Math.abs(R[ra][3] - d.p0) < 1e-6 : Math.abs(R[ra][1] - d.p0) < 1e-6, e = 0.75;
    const pa = north ? d.p0 - e : d.p1 + e, pb = north ? d.p1 + e : d.p0 - e;
    const P = d.ax === "z" ? [wx(d.c), wz(pa)] : [wx(pa), wz(d.c)], Q = d.ax === "z" ? [wx(d.c), wz(pb)] : [wx(pb), wz(d.c)];
    if (a.via === d.id || Math.hypot(a.x - P[0], a.z - P[1]) < 0.3) { a.via = d.id; return Q; }
    return P;
  }
  _walk(a, tx, tz, spd, dt, free) {
    const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz); if (d < 0.06) { a.speed = 0; return true; }
    a.yaw += clamp(normYaw(Math.atan2(dx, dz) - a.yaw), -3.4 * dt, 3.4 * dt);
    const st = Math.min(d, spd * dt), nx = a.x + dx / d * st, nz = a.z + dz / d * st;
    if (free(nx, nz)) { const ox = a.x, oz = a.z; a.x = nx; a.z = nz; if (a.solid) { const c = this.w.collide(nx, nz, 0.3, a.y, 1.7, true); if (c && free(c.x, c.z)) { a.x = c.x; a.z = c.z; } if (Math.hypot(a.x - ox, a.z - oz) < st * 0.25) { a.speed = 0; a.stuck += dt; return false; } } a.stuck = 0; } else if (Math.abs(dx) > 0.02 && free(a.x + Math.sign(dx) * st, a.z)) { a.x += Math.sign(dx) * st; a.stuck = 0; } else if (Math.abs(dz) > 0.02 && free(a.x, a.z + Math.sign(dz) * st)) { a.z += Math.sign(dz) * st; a.stuck = 0; } else { a.speed = 0; a.stuck += dt; return false; }
    a.speed = spd; return d - st < 0.1;
  }
  _show(a, dt, o) { a.hold.position.set(a.x, a.y - a.sink, a.z); a.hold.rotation.y = a.yaw; if (a.body && a.rig) driveMeshy(a.body, dt, o); }
  _toP(a, p) { return normYaw(Math.atan2(p.pos.x - a.x, p.pos.z - a.z) - a.yaw); }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    if (!this._ok) return; this._t += dt;
    const g = this.g, p = g.player, hs = this._hs;
    if (this._warm !== 0) { const f = g.renderer.info.render.frame; if (this._warm === undefined) this._warm = f + 3; else if (f >= this._warm) { this._warm = 0; for (const a of this._out) if (a.st === "gone") a.hold.visible = false; } }
    if (this.inside && !(this._foot(p.pos.x, p.pos.z) && p.pos.y < FY + 8)) this._leave();   /* you died, or were carried off: you are no longer down there */
    if (this._in.visible !== this.inside) this._in.visible = this.inside;
    if (this.inside) { this._room = this._roomAt(p.pos.x, p.pos.z) || this._room; this.coldRoom = this._room === "frozen";
      if (this.coldRoom && !this._told.coldRoom) { this._told.coldRoom = true; g.ui.toast(T().coldRoom); }
      for (const d of this._discs) { d.m.rotation.y += dt * 1.6; d.m.position.y = d.y + Math.sin(this._t * 1.7 + d.x) * 0.035; } }
    else { this._room = null; this.coldRoom = false; }
    // the two doors slide
    const ck = this.cellsOpen ? 1 : 0, pk = this.hiddenOpen && this._panelGo ? 1 : 0;
    if (this._cellK !== ck || this._panelK !== pk) { this._cellK += clamp(ck - this._cellK, -dt / 1.6, dt / 1.6); this._panelK += clamp(pk - this._panelK, -dt / 2.4, dt / 2.4); if (Math.abs(ck - this._cellK) < 1e-4) this._cellK = ck; if (Math.abs(pk - this._panelK) < 1e-4) this._panelK = pk; this._setDoors(false); }
    this._sanneTick(dt, p); this._frozenTick(dt, p); this._stare(dt, p);
    if (hs) hs._frostAdd = Math.max(this._frozeT > 0 ? 0.95 : 0, clamp(this._stareT / FZN().stareT, 0, 1) * 0.55);
  }

  // ---- Sanne: on her bench (paler each visit), on her way out, or by the fire at camp 1
  _sanneTick(dt, p) {
    const A = this._sanneA, C = this._sanneC, sn = this._sn, S = T();
    if (this.sanne === 1 && sn.st === "camp") {
      const s = this._campSeat, d = Math.hypot(p.pos.x - s.x, p.pos.z - s.z), on = d < 130 && Math.abs(p.pos.y - s.y) < 60; if (C.hold.visible !== on) C.hold.visible = on; if (!on) return;
      C.x = s.x; C.z = s.z; C.y = s.y; C.yaw = s.yaw; C.sink = C.hip - 0.34 - 0.1;
      if (d < 60) this._show(C, dt, { state: "idle", h: 1.7, headTurn: d < 9 ? clamp(this._toP(C, p), -1, 1) : null, pose: { leg: 1.32, knee: -1.15, lean: -0.1, arm: 0.3, fore: 0.85 } });
      return;
    }
    if (!this.inside || sn.st === "gone" || sn.st === "camp") return;
    const d = Math.hypot(p.pos.x - A.x, p.pos.z - A.z), look = d < 9 ? clamp(this._toP(A, p), -1, 1) : null, sit = { leg: 1.45, knee: -1.5, lean: -0.06, arm: 0.28, fore: 0.9 };
    if (sn.st === "bench") { A.sink = A.hip - 0.46 - 0.1; this._show(A, dt, { state: "idle", h: 1.7, headTurn: look, mood: "sad", sob: this.visits >= 3 ? 0 : 0.25, pose: sit }); return; }
    if (sn.st === "rise") { sn.t += dt; const k = clamp(1 - sn.t / 1.4, 0, 1); A.sink = (A.hip - 0.56) * k; A.z = wz(10.6 + 0.6 * (1 - k));
      this._show(A, dt, { state: "idle", h: 1.7, headTurn: look, pose: { leg: sit.leg * k, knee: sit.knee * k, lean: sit.lean * k, arm: sit.arm * k, fore: 0.15 + 0.75 * k } });
      if (sn.t > 1.9) { sn.st = "walk"; A.room = "corr"; A.via = null; } return; }
    if (sn.st === "panel") { sn.t += dt; A.yaw += clamp(normYaw(Math.PI - A.yaw), -2.5 * dt, 2.5 * dt); this._show(A, dt, { state: "idle", h: 1.7, headTurn: look });
      if (sn.t > 0.8 && !this._panelGo) { this._panelGo = true; this.g.audio.sChest(); this.g.ui.toast(S.panelOpens); }
      if (sn.t > 5.2) { this.g.ui.toast(S.sanneLast); sn.st = "walk"; } return; }
    // walking: to each goal in turn, through the doorways
    const goal = sn.goals[0]; A.sink = 0;
    if (!goal) { sn.st = this.sanne === 1 ? "camp" : "gone"; this._placeSanne(); return; }
    const step = this._navStep(A, goal[0], goal[1]) || goal, at = Math.hypot(A.x - goal[0], A.z - goal[1]) < 0.35;
    if (!at) this._walk(A, step[0], step[1], 1.55, dt, (x, z) => this._freeIn(x, z));
    this._show(A, dt, { state: at ? "idle" : "walk", speed: A.speed, h: 1.7, headTurn: null });
    if (at || A.stuck > 4) { sn.goals.shift(); A.stuck = 0; if (goal[2] === "panel") { sn.st = "panel"; sn.t = 0; } }
  }
  _talk() {
    const g = this.g, S = T(), hs = this._hs, inv = g.player.inv, has = inv.has("ember_flask"), warm = has && hs.flaskHeat > 0;
    const stage = this.visits >= 4 ? 2 : this.visits >= 2 ? 1 : 0, lines = [...(this.met ? S.sanneAgain[stage] : S.sanneFirst)];
    this.met = true; lines.push(warm ? S.flaskWarmHint : has ? S.flaskColdHint : S.flaskNoneHint);
    const btn = []; if (warm) btn.push(["labGive", S.btnGive]); btn.push(["labGo", S.btnLetGo]);
    const s = g.npcPanel(esc(S.sanneTitle), lines.map(esc), btn.map(([i, l]) => [i, esc(l)]));
    s.querySelector("#labGive")?.addEventListener("click", () => this._save());
    s.querySelector("#labGo")?.addEventListener("click", () => { const s2 = g.npcPanel(esc(S.sanneTitle), S.letGoAsk.map(esc), [["labGoYes", esc(S.btnLetGoYes)]]); s2.querySelector("#labGoYes")?.addEventListener("click", () => this._letGo()); });
  }
  // ending A: the warm flask. Its heat goes into her; she stands up, walks out, and from then on sits by the fire at camp 1
  _save() {
    const g = this.g, S = T(), hs = this._hs; if (this.sanne !== 0) return;
    this.sanne = 1; hs.flaskHeat = 0; this._tint(); g.audio.sPickup(); g.ui.renderHotbar(g.player.inv);
    this._sn = { st: "rise", goals: [[wx(17), wz(33.0)]], t: 0, k: 1 };
    g.npcPanel(esc(S.sanneTitle), S.savedLines.map(esc));
  }
  // ending B: she opens the hidden room, then walks out to the Frozen Ones
  _letGo() {
    const g = this.g, S = T(); if (this.sanne !== 0) return;
    this.sanne = 2; this.hiddenOpen = true; this._panelGo = false; this._tint();
    this._sn = { st: "rise", goals: [[wx(4.5), wz(11.35), "panel"], [wx(17), wz(33.0)]], t: 0, k: 1 };
    g.npcPanel(esc(S.sanneTitle), S.goLines.map(esc));
  }

  // ---- the Frozen Ones: four on the snow at night and in storms, two by the cells
  _frozenTick(dt, p) {
    const g = this.g, F = FZN(), hs = this._hs, S = T(), torch = hs._torch(p);
    const hurt = (a) => { if (a.cd > 0 || p.dead) return; a.cd = F.touchCd; p.damage(F.touchDmg, "frozen", a.hold.position); hs.warmth = Math.max(0, hs.warmth - F.touchCold); g.audio.noise(0.3, 2400, 0.3, "highpass"); if (!this._told.touch) { this._told.touch = true; g.ui.toast(S.touch); } };
    // ---- outdoors
    const active = !this.inside && hs._near && (g.isNight || hs._storm.k > 0.5), can = !p.dead && hs._in && !hs._pSafe;
    const keep = Math.max(torch ? F.torchR : 0, can && hs._fireNear(p) ? F.fireR : 0), freeO = (x, z) => this._freeOut(x, z);
    for (const a of this._out) {
      const dP = Math.hypot(p.pos.x - a.x, p.pos.z - a.z); if (a.cd > 0) a.cd -= dt;
      if (a.st === "gone") { if (active && (!a.sanne || this.sanne === 2)) { const dH = Math.hypot(p.pos.x - a.hx, p.pos.z - a.hz);
          if (dH > 18 && dH < 150) { a.st = "stand"; a.x = a.hx; a.z = a.hz; a.yaw = a.hyaw; a.hold.visible = true; if (!this._told.out) { this._told.out = true; g.ui.toast(S.out); } }
          else if (dH >= 150 && can && !a.sanne) { const i = this._out.indexOf(a); a.wT = (a.wT === undefined ? 4 + i * 6 : a.wT) - dt;   /* update 110: far from the lab they come out of the white near you, one after another */
            if (a.wT <= 0) { a.wT = 12; const q = this._spotBy(p, i); if (q) { a.st = "stand"; a.x = q[0]; a.z = q[1]; a.yaw = Math.atan2(p.pos.x - a.x, p.pos.z - a.z); a.hold.visible = true; if (!this._told.out) { this._told.out = true; g.ui.toast(S.out); } } } } }
        continue; }
      if (active && dP > 150) { a.st = "gone"; a.hold.visible = false; a.wT = 10 + this._out.indexOf(a) * 5; continue; }   /* update 110: left far behind, it is gone - and comes again where you are */
      if (!active || (a.sanne && this.sanne !== 2)) { if (this.inside || !hs._near || dP > 30) { a.st = "gone"; a.hold.visible = false; this._told.out = false; continue; }
        const aw = Math.atan2(a.x - p.pos.x, a.z - p.pos.z); this._walk(a, a.x + Math.sin(aw) * 6, a.z + Math.cos(aw) * 6, F.walk, dt, freeO); a.y = this._hl.gy(a.x, a.z); this._show(a, dt, { state: a.speed > 0 ? "walk" : "idle", speed: a.speed, h: 1.72 }); continue; }
      if (a.st === "stand" && can && dP < F.see) { a.st = "follow"; if (!this._told.seen) { this._told.seen = true; g.ui.toast(S.seen); } }
      if (a.st === "follow" && (!can || dP > F.lose)) a.st = "stand";
      let moving = false;
      if (a.st === "follow") {
        if (keep > 0 && dP < keep - 0.4) { const aw = Math.atan2(a.x - p.pos.x, a.z - p.pos.z); this._walk(a, a.x + Math.sin(aw) * 4, a.z + Math.cos(aw) * 4, F.walk, dt, freeO); moving = a.speed > 0; if (!this._told.fire) { this._told.fire = true; g.ui.toast(S.fire); } }
        else if (dP > Math.max(1.15, keep + 0.5)) { this._walk(a, p.pos.x, p.pos.z, F.walk, dt, freeO); moving = a.speed > 0;
          if (!moving && a.stuck > 0.6) { const side = Math.atan2(p.pos.x - a.x, p.pos.z - a.z) + (Math.floor(this._t / 3 + a.hx) % 2 ? 1.2 : -1.2); this._walk(a, a.x + Math.sin(side) * 3, a.z + Math.cos(side) * 3, F.walk, dt, freeO); moving = a.speed > 0; } }
        else { a.speed = 0; a.yaw += clamp(this._toP(a, p), -2.5 * dt, 2.5 * dt); if (keep === 0 && dP < F.touchR) hurt(a); }
      } else a.speed = 0;
      a.y = this._hl.gy(a.x, a.z);
      if (dP < 140) this._show(a, dt, { state: moving ? "walk" : "idle", speed: a.speed, h: 1.72, headTurn: a.st === "follow" ? clamp(this._toP(a, p), -1, 1) : null, mood: a.st === "follow" ? "calm" : "sad", headPitch: a.st === "follow" ? -0.05 : 0 });
    }
    // ---- in the lab
    if (!this.inside) return;
    const pr = this._room, freeI = (x, z) => this._freeIn(x, z), keepI = torch ? F.torchIn : 0;
    for (const a of this._inF) {
      const dP = Math.hypot(p.pos.x - a.x, p.pos.z - a.z); if (a.cd > 0) a.cd -= dt;
      if (a.st === "still") {
        if (this.cellsOpen && !p.dead && dP < F.wakeR && (pr === "cells" || pr === "corr")) { a.st = "follow"; a.via = null; if (!this._told.wake) { this._told.wake = true; g.ui.toast(S.wake); g.audio.noise(0.5, 900, 0.25); } }
        this._show(a, dt, { state: "idle", h: 1.72, mood: "sad", headTurn: null }); continue;
      }
      let moving = false; const same = a.room === pr;
      if (keepI > 0 && same && dP < keepI - 0.4) { const aw = Math.atan2(a.x - p.pos.x, a.z - p.pos.z); this._walk(a, a.x + Math.sin(aw) * 3, a.z + Math.cos(aw) * 3, F.walkIn, dt, freeI); moving = a.speed > 0; if (!this._told.fire) { this._told.fire = true; g.ui.toast(S.fire); } }
      else if (!same || dP > Math.max(1.15, keepI + 0.5)) { const step = this._navStep(a, p.pos.x, p.pos.z); if (step) { this._walk(a, step[0], step[1], F.walkIn, dt, freeI); moving = a.speed > 0;
          if (!moving && a.stuck > 0.5) { const side = Math.atan2(step[0] - a.x, step[1] - a.z) + (Math.floor(this._t / 2.5 + a.hx) % 2 ? 1.3 : -1.3); this._walk(a, a.x + Math.sin(side) * 2, a.z + Math.cos(side) * 2, F.walkIn, dt, freeI); moving = a.speed > 0; } } else a.speed = 0; }
      else { a.speed = 0; a.yaw += clamp(this._toP(a, p), -2.5 * dt, 2.5 * dt); if (keepI === 0 && dP < F.touchR) hurt(a); }
      this._show(a, dt, { state: moving ? "walk" : "idle", speed: a.speed, h: 1.72, headTurn: clamp(this._toP(a, p), -1, 1), headPitch: -0.05 });
    }
  }
  // ---- the freezing stare: look one in the eyes for two seconds and you may freeze for three
  _stare(dt, p) {
    const g = this.g, F = FZN(), S = T(), hs = this._hs, cam = g.camera;
    if (this._stareCd > 0) this._stareCd -= dt; if (this._frozeT > 0) this._frozeT -= dt;
    let looking = false;
    if (!p.dead && cam) { cam.getWorldDirection(_d); const cosC = Math.cos(F.stareCone);
      const test = (a, indoor) => { if (looking || !a.hold.visible || a.st === "gone" || !a.rig) return; if (indoor && a.room !== this._room) return;
        if (Math.hypot(p.pos.x - a.x, p.pos.z - a.z) > F.stareR || Math.abs(this._toP(a, p)) > 1.15) return;
        a.rig.B.Head.getWorldPosition(_v); _v.y += 0.06; _v.sub(cam.position); const l = _v.length(); if (l < 0.3 || _v.dot(_d) / l < cosC) return;
        if (!indoor && hs._hidden(a.x, a.z, p.pos.x, p.pos.z)) return; looking = true; };
      for (const a of this._out) test(a, false); if (this.inside) for (const a of this._inF) test(a, true); }
    if (looking && this._stareCd <= 0 && !(p.stunT > 0)) { this._stareT += dt;
      if (this._stareT >= F.stareT) { this._stareT = 0;
        if (Math.random() < F.stareChance) { p.stunT = F.stareFreeze; this._frozeT = F.stareFreeze; this._stareCd = F.stareFreeze + 4; g.ui.toast(S.stareFreeze); g.audio.noise(0.9, 3200, 0.35, "highpass"); g.audio.blip(180, 0.8, "sine", 0.3, -90); }
        else { this._stareCd = 1.5; if (!this._told.miss) { this._told.miss = true; g.ui.toast(S.stareMiss); } } } }
    else this._stareT = Math.max(0, this._stareT - dt * 1.5);
  }

  // ---------------------------------------------------------------- what F does
  interact(consider, p) {
    if (!this._ok || this._moving) return;
    const g = this.g, S = T(), F = STR.interact, y = p.pos.y;
    if (!this.inside) {
      if (Math.abs(y - this._g0) < 3) {
        if (Math.hypot(p.pos.x - FX, p.pos.z - (FZ + 0.6)) < 3.2) consider(FX, FZ + 0.3, y, this.doorOpen ? `${S.enter} [${F}]` : S.doorFrozen, () => { if (!this.doorOpen) { g.ui.toast(S.doorFrozen); g.audio.sDeny(); return; } this.enter("door"); });
        if (Math.hypot(p.pos.x - this._ringX, p.pos.z - (FZ + 0.6)) < 2.6) { const inv = p.inv, sel = inv.selected(), n = inv.slots.reduce((k, s) => k + (s && s.id === "climbing_anchor" ? s.count : 0), 0), ok = !!sel && sel.id === "climbing_anchor" && n >= CFG.climbAnchorsNeeded;
          consider(this._ringX, FZ + 0.2, y, ok ? `${S.hatchUp} [${F}]` : S.hatchNeed, () => { if (!ok) { g.ui.toast(S.hatchNeed); g.audio.sDeny(); return; } this.enter("hatch"); }, undefined, -0.4); }
      }
      const s = this._campSeat; if (this.sanne === 1 && this._sn.st === "camp" && s && Math.abs(y - s.y) < 3 && Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 3) consider(s.x, s.z, y, `${S.talk} [${F}]`, () => { const L = S.campLines; this._campN = ((this._campN || 0) + 1) % L.length; g.npcPanel(esc(S.sanneTitle), L[this._campN].map(esc)); });
      return;
    }
    const pr = this._room, near = (x, z, r) => Math.hypot(p.pos.x - x, p.pos.z - z) < r;
    if (pr === "hall" && near(wx(17), wz(33.6), 3)) consider(wx(17), wz(33.7), y, `${this.doorOpen ? S.exit : S.doorFree} [${F}]`, () => { if (!this.doorOpen) { this.doorOpen = true; g.audio.sChest(); g.ui.toast(S.doorFreed); return; } this.exit("door"); });
    if (pr === "gen" && near(wx(34.45), wz(14.6), 2.6)) consider(wx(34.45), wz(14.3), y, `${S.ladder} [${F}]`, () => this.exit("hatch"));
    for (const d of this._discs) if (d.room === pr && near(d.x, d.z, 2.6)) consider(d.x, d.z, y, `${this.heard[d.id] ? S.discAgain : S.discPrompt} [${F}]`, () => this._play(d.id));
    if (pr === "frozen" && near(wx(17), wz(0.9), 2.8)) consider(wx(17.3), wz(0.9), y, `${this.father ? S.discAgain : S.search} [${F}]`, () => this._search());
    const A = this._sanneA; if (this.sanne === 0 && this._sn.st === "bench" && pr === "corr" && near(A.x, A.z, 3)) consider(A.x, A.z + 0.3, y, `${S.talk} [${F}]`, () => this._talk());
    if (!this.cellsOpen && pr === "corr" && near(wx(30), wz(10.6), 2.6)) consider(wx(30), wz(10.4), y, this.key ? `${S.unlock} [${F}]` : S.locked, () => { if (!this.key) { g.ui.toast(S.locked); g.audio.sDeny(); return; } this.cellsOpen = true; g.audio.sChest(); g.ui.toast(S.unlocked); });
  }
  _play(id) { const D = T().discs[id]; if (!D) return; this.heard[id] = true; this._hl.read(D.title, D.lines); }
  _search() { const g = this.g, S = T(); if (!this.father) { this.father = true; this.key = true; g.ui.toast(S.keyGot); } this._play("father"); }
}
