// update 99 (prompt 41): THE LAB UNDER THE HILL. The cut into the lab hill and its retaining walls, the heavy hill door, the rooms
// under the hill (the entry hall with its kitchen corner, the main lab, the sleeping room, the store), the reserve generator on the
// hill's north slope, the lamps, the cold store, the notes and the archive computer.
// RULES it keeps: everything stands at fixed numbers from CFG.swamp.lab, or where a fixed search / its own dice put it, clear of
// every tree, box and pickup that stood before; machinery fields start with "_" (the save skips them); the progress fields
// (power, doorOpen, wineDay, drives, drawer, chestA, chestB) are plain data and exist from the start.
import * as THREE from "three";
import { CFG } from "./config.js?v=104";
import { STR } from "../strings.js?v=104";
import { Inventory } from "./items.js?v=104";
import { swampGround } from "./swamp_shape.js?v=104";

const LB = () => CFG.swamp.lab;
const WT = 0.3;            // the rooms' outer walls
const PT = 0.2;            // the walls between the rooms
const DW = 2.2, DH = 2.4;  // the hill door: width, height
const PX = 0.4;            // the hill's concrete face stands this far in front of the rooms (in the cut)
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
const FOG_LIT = new THREE.Color(0x1d2427), FOG_DARK = new THREE.Color(0x030405);
const LAMP_SKY = new THREE.Color(0xdce8ee), LAMP_GND = new THREE.Color(0x4b5052);
const _c = new THREE.Color();
const FONT = '"Segoe UI", Arial, sans-serif';

// one merged mesh per material: flat faces with their own normal, uv in metres (the material's repeat sets the tile) or given
class GB {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; this.c = 0; }
  // 3 or 4 points round a flat face; turned so it faces n; uv: [[u, v], ...] per point, or null for metres on the face's plane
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
  // an axis box; skip: faces left out ("x-", "x+", "y-", "y+", "z-", "z+")
  box(x0, x1, y0, y1, z0, z1, skip = "") {
    if (!skip.includes("x-")) this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
    if (!skip.includes("x+")) this.face([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]);
    if (!skip.includes("y-")) this.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
    if (!skip.includes("y+")) this.face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]);
    if (!skip.includes("z-")) this.face([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]);
    if (!skip.includes("z+")) this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
  }
  // a box of size sx, sy, sz turned and placed by the matrix m4 (its centre at the matrix's origin)
  obox(m4, sx, sy, sz) {
    const hx = sx / 2, hy = sy / 2, hz = sz / 2, q = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m4);
    const v = (x, y, z) => { q.set(x, y, z).applyMatrix4(m4); return [q.x, q.y, q.z]; };
    const nv = (x, y, z) => { q.set(x, y, z).applyMatrix3(nm).normalize(); return [q.x, q.y, q.z]; };
    const C = [v(-hx, -hy, -hz), v(hx, -hy, -hz), v(hx, hy, -hz), v(-hx, hy, -hz), v(-hx, -hy, hz), v(hx, -hy, hz), v(hx, hy, hz), v(-hx, hy, hz)];
    this.face([C[0], C[4], C[7], C[3]], nv(-1, 0, 0)); this.face([C[1], C[5], C[6], C[2]], nv(1, 0, 0));
    this.face([C[0], C[1], C[5], C[4]], nv(0, -1, 0)); this.face([C[3], C[2], C[6], C[7]], nv(0, 1, 0));
    this.face([C[0], C[1], C[2], C[3]], nv(0, 0, -1)); this.face([C[4], C[5], C[6], C[7]], nv(0, 0, 1));
  }
  // a square bar from A to B (rails, pipes, the conduit)
  bar(A, B, r) {
    const d = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]), L = d.length(); if (L < 1e-4) return; d.divideScalar(L);
    const up = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const e1 = new THREE.Vector3().crossVectors(d, up).normalize(), e2 = new THREE.Vector3().crossVectors(e1, d).normalize();
    const K = [[1, 1], [-1, 1], [-1, -1], [1, -1]], N = [e2, e1.clone().negate(), e2.clone().negate(), e1];
    const P = (Q, a, b) => [Q[0] + (e1.x * a + e2.x * b) * r, Q[1] + (e1.y * a + e2.y * b) * r, Q[2] + (e1.z * a + e2.z * b) * r];
    for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4, n = N[k]; this.face([P(A, K[k][0], K[k][1]), P(A, K[k2][0], K[k2][1]), P(B, K[k2][0], K[k2][1]), P(B, K[k][0], K[k][1])], [n.x, n.y, n.z]); }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2));
    g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}

export class SwampLab {
  constructor(sw) {
    this._sw = sw; this._g = sw.g; this._w = sw.w;
    // progress (saved): the reserve generator runs, the door stands open, the day the last cold bottle was taken, the drives the
    // archive has read (their numbers), the sealed drawer was opened, and the two lab chests (24 slots of 100, like every chest)
    this.power = false; this.doorOpen = false; this.wineDay = -1; this.drives = []; this.drawer = false;
    this.chestA = new Inventory(CFG.storageSlots, CFG.storageStackMax);
    this.chestB = new Inventory(CFG.storageSlots, CFG.storageStackMax);
    // machinery
    this._built = false; this._t = 0; this._doorK = 0; this._lit = 1; this._startT = -1; this._startK = 0;
    this._flT = 0; this._flOn = 0; this._badK = 1; this._badT = 0; this._envT = 0; this._wasIn = false; this._safeAt = -999;
    this._ceil = LB().floor + LB().roof; this._zc = (LB().trench.z0 + LB().trench.z1) / 2;
    this._mine = new Set(); this._acts = {}; this._lights = []; this._gen = null; this._genObj = null; this._clashes = [];
  }

  // ---------------------------------------------------------------- the build (the swamp is still OFF: heights from swampGround)
  build() {
    const t0 = performance.now(), scene = this._sw.scene;
    this._out = new THREE.Group(); this._out.name = "lab99_out";   // the cut, the door, the generator: seen from outside
    this._in = new THREE.Group(); this._in.name = "lab99_in";      // the rooms: drawn only when you are in them or the door is open
    scene.add(this._out); scene.add(this._in);
    this._M = {}; this._mats();
    this._B = {};
    for (const k of ["conc", "oRust", "oMoss", "oAtlas", "oLamp", "floor", "wall", "iRust", "dark", "iMoss", "lamp", "bad", "glass", "iAtlas", "screen"]) this._B[k] = new GB();
    const parts = [["clash", () => this._clash()], ["cut", () => this._buildCut()], ["door", () => this._buildDoor()], ["rooms", () => this._buildRooms()],
      ["furniture", () => this._buildFurniture()], ["generator", () => this._buildGen()]];
    for (const [id, fn] of parts) { try { fn(); } catch (e) { console.error("swamp lab:", id, e); } }
    this._finish();
    this._built = true; this._ms = Math.round(performance.now() - t0);
  }
  _box(x0, x1, y0, y1, z0, z1) { this._w.addBox(x0, x1, y0, y1, z0, z1); const b = this._w.boxes[this._w.boxes.length - 1]; this._mine.add(b); return b; }
  // a flat panel centred at (cx, cy, cz) facing n (along x or z), w wide and h high; uv corners bottom-left, -right, top-right, top-left
  _panel(B, cx, cy, cz, n, w, h, uv = null) {
    const rx = n[2], rz = -n[0], hw = w / 2, hh = h / 2;
    B.face([[cx - rx * hw, cy - hh, cz - rz * hw], [cx + rx * hw, cy - hh, cz + rz * hw], [cx + rx * hw, cy + hh, cz + rz * hw], [cx - rx * hw, cy + hh, cz - rz * hw]], n, uv);
  }
  _uvR(x, y, w, h, W, H) { const u0 = x / W, u1 = (x + w) / W, v0 = 1 - (y + h) / H, v1 = 1 - y / H; return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]; }
  // a patch of moss: on the floor (turned by yaw) or on a wall (facing n)
  _moss(B, cx, cy, cz, n, w, h, yaw = 0) {
    const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
    if (n[1] > 0.5) { const c = Math.cos(yaw), s = Math.sin(yaw), hx = w / 2, hz = h / 2, P = (a, b) => [cx + a * c - b * s, cy, cz + a * s + b * c]; B.face([P(-hx, -hz), P(hx, -hz), P(hx, hz), P(-hx, hz)], [0, 1, 0], UV); }
    else this._panel(B, cx, cy, cz, n, w, h, UV);
  }

  // ---------------------------------------------------------------- materials and painted pictures
  _mats() {
    const w = this._w, M = this._M;
    M.conc = w.mat("t_intfloor", 1 / 3, 1 / 3, 0x8d8b84); M.conc.side = THREE.DoubleSide;
    M.floor = w.mat("t_intfloor", 1 / 2.5, 1 / 2.5, 0x9a9a92);
    M.wall = w.mat("t_labwall", 1 / 2.4, 1 / 2.4, 0xc9cfcc); M.wall.side = THREE.DoubleSide;
    M.rust = w.mat("t_rustmetal", 1 / 1.6, 1 / 1.6, 0x6b4a32); M.rust.metalness = 0.35; M.rust.roughness = 0.72;
    M.moss = w.mat("t_swampmoss", 1, 1, 0x3e5a2c); M.moss.alphaMap = this._blobTex(); M.moss.alphaTest = 0.42; M.moss.side = THREE.DoubleSide;
    M.moss.polygonOffset = true; M.moss.polygonOffsetFactor = -2; M.moss.polygonOffsetUnits = -2;
    M.dark = new THREE.MeshStandardMaterial({ color: 0x16191b, roughness: 0.42, metalness: 0.25 });
    M.lamp = new THREE.MeshStandardMaterial({ color: 0x3b4246, roughness: 0.5, emissive: 0xe2eff5, emissiveIntensity: 0 });
    M.bad = M.lamp.clone();
    M.glass = new THREE.MeshStandardMaterial({ color: 0xcdeeee, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
    this._atlas = this._atlasTex(); M.atlas = new THREE.MeshStandardMaterial({ map: this._atlas, roughness: 0.82, side: THREE.DoubleSide });
    this._scr = this._screenTex(); M.screen = new THREE.MeshBasicMaterial({ map: this._scr.tex });
  }
  // the moss's outline: soft blobs, never a straight edge
  _blobTex() {
    const cv = document.createElement("canvas"); cv.width = cv.height = 128;
    const c = cv.getContext("2d"), r = this._sw.dice(0x1ab99b);
    c.fillStyle = "#000"; c.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 24; i++) {
      const rr = 9 + r() * 22, x = rr + 3 + r() * (122 - 2 * rr), y = rr + 3 + r() * (122 - 2 * rr), g = c.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.55, "rgba(255,255,255,.75)"); g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g; c.fillRect(x - rr, y - rr, 2 * rr, 2 * rr);
    }
    return new THREE.CanvasTexture(cv);
  }
  _fit(c, t, maxW, size, weight, family = FONT) { let s = size; for (; s > 10; s -= 2) { c.font = `${weight} ${s}px ${family}`; if (c.measureText(t).width <= maxW) break; } return s; }
  _wrap(c, t, maxW) { const out = []; let line = ""; for (const wd of String(t).split(/\s+/).filter(Boolean)) { const tt = line ? line + " " + wd : wd; if (line && c.measureText(tt).width > maxW) { out.push(line); line = wd; } else line = tt; } if (line) out.push(line); return out.length ? out : [""]; }
  // the plaques (enamel, rust bleeding from the screws) and the two pinned notes, on one canvas
  _atlasTex() {
    const cv = document.createElement("canvas"); cv.width = 1024; cv.height = 512;
    const c = cv.getContext("2d"), S = STR.swamp || {}, P = S.plaque || {}, N = S.notes || {}, r = this._sw.dice(0x1ab9a7);
    c.fillStyle = "#2a2c2b"; c.fillRect(0, 0, 1024, 512);
    this._plate(c, 4, 4, 504, 120, P.labDoor || "", r);
    this._plate(c, 516, 4, 504, 120, P.generator || "", r);
    this._paper(c, 4, 132, 376, 248, N.beds || "", "#ebe6d6", "#2b2f3a", r);
    this._paper(c, 388, 132, 296, 248, N.fridge || "", "#efe7b4", "#3a2a24", r);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  _plate(c, x, y, w, h, text, r) {
    const parts = String(text).split(" · "), first = parts[0] || "", rest = parts.slice(1).join(" · ");
    c.save(); c.fillStyle = "#d8dbd4"; c.fillRect(x, y, w, h);
    c.strokeStyle = "#2d3236"; c.lineWidth = 6; c.strokeRect(x + 6, y + 6, w - 12, h - 12);
    c.fillStyle = "#23282c"; c.textAlign = "center"; c.textBaseline = "middle";
    this._fit(c, first, w - 48, rest ? 46 : 52, "800"); c.fillText(first, x + w / 2, y + (rest ? h * 0.37 : h / 2));
    if (rest) { this._fit(c, rest, w - 48, 30, "700"); c.fillText(rest, x + w / 2, y + h * 0.73); }
    for (const [sx, sy] of [[x + 17, y + 17], [x + w - 17, y + 17], [x + 17, y + h - 17], [x + w - 17, y + h - 17]]) {
      c.fillStyle = "#5b4a3c"; c.beginPath(); c.arc(sx, sy, 5, 0, 7); c.fill();
      const len = 22 + r() * 34, g = c.createLinearGradient(sx, sy, sx, sy + len); g.addColorStop(0, "rgba(120,70,30,.55)"); g.addColorStop(1, "rgba(120,70,30,0)");
      c.fillStyle = g; c.fillRect(sx - 3, sy, 6, Math.min(len, y + h - sy));
    }
    const g2 = c.createLinearGradient(0, y + h * 0.55, 0, y + h); g2.addColorStop(0, "rgba(60,70,40,0)"); g2.addColorStop(1, "rgba(60,70,40,.35)");
    c.fillStyle = g2; c.fillRect(x, y, w, h);
    c.restore();
  }
  _paper(c, x, y, w, h, text, bg, ink, r) {
    c.save(); c.fillStyle = bg; c.fillRect(x, y, w, h);
    for (let i = 0; i < 6; i++) { const px = x + r() * w, py = y + r() * h, rr = 10 + r() * 36, g = c.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, "rgba(120,100,60,.18)"); g.addColorStop(1, "rgba(120,100,60,0)"); c.fillStyle = g; c.fillRect(Math.max(x, px - rr), Math.max(y, py - rr), Math.min(2 * rr, x + w - Math.max(x, px - rr)), Math.min(2 * rr, y + h - Math.max(y, py - rr))); }
    c.fillStyle = ink; c.textAlign = "left"; c.textBaseline = "top";
    const fam = '"Segoe Print", "Bradley Hand", Georgia, serif';
    let s = 34, lines = [""]; for (; s > 14; s -= 2) { c.font = `italic ${s}px ${fam}`; lines = this._wrap(c, text, w - 36); if (lines.length * s * 1.3 <= h - 40) break; }
    lines.forEach((ln, i) => c.fillText(ln, x + 18, y + 24 + i * s * 1.3));
    c.fillStyle = "#8a2b22"; c.beginPath(); c.arc(x + w / 2, y + 12, 6, 0, 7); c.fill();
    c.restore();
  }
  // the screens: the archive's own (top) and two dead monitors (bottom: one cracked); the top is painted again when the power comes
  _screenTex() {
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = 256;
    const c = cv.getContext("2d"), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    for (const [x0, crack] of [[0, true], [256, false]]) {
      c.fillStyle = "#08090a"; c.fillRect(x0, 160, 256, 96);
      const g = c.createLinearGradient(x0, 160, x0 + 256, 256); g.addColorStop(0, "rgba(255,255,255,.07)"); g.addColorStop(0.45, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(x0, 160, 256, 96);
      if (crack) { c.strokeStyle = "rgba(150,160,165,.35)"; c.lineWidth = 1.5; const r = this._sw.dice(0x1ab9d1); for (let k = 0; k < 7; k++) { c.beginPath(); let px = x0 + 150, py = 200; c.moveTo(px, py); for (let s = 0; s < 4; s++) { px += (r() - 0.5) * 70; py += (r() - 0.5) * 50; c.lineTo(Math.max(x0 + 2, Math.min(x0 + 254, px)), Math.max(162, Math.min(254, py))); } c.stroke(); } }
    }
    const S = { cv, c, tex: t, on: null }; this._scr = S; this._paintScreen(); return S;
  }
  _paintScreen() {
    const S = this._scr; if (!S) return; const on = !!this.power && this._startT < 0; if (S.on === on) return; S.on = on;
    const c = S.c, C = (STR.swamp && STR.swamp.computer) || {}, mono = "Consolas, \"Courier New\", monospace";
    c.save(); c.fillStyle = on ? "#06191b" : "#050607"; c.fillRect(0, 0, 512, 160);
    if (on) {
      c.fillStyle = "rgba(120,230,200,.07)"; for (let y = 0; y < 160; y += 4) c.fillRect(0, y, 512, 1);
      c.textAlign = "center"; c.textBaseline = "middle";
      c.fillStyle = "#86e8cf"; this._fit(c, C.title || "", 470, 32, "700", mono); c.fillText(C.title || "", 256, 58);
      c.fillStyle = "#4fae98"; this._fit(c, C.insert || "", 470, 22, "400", mono); c.fillText(C.insert || "", 256, 104);
      c.fillRect(238, 132, 36, 4);
    } else { const g = c.createLinearGradient(0, 0, 512, 160); g.addColorStop(0, "rgba(255,255,255,.06)"); g.addColorStop(0.5, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, 512, 160); }
    c.restore(); S.tex.needsUpdate = true;
  }
  // a model as it will stand (turned by yaw), measured: { o, sx, sz, h }; null without the model
  _mk(id, yaw) {
    const A = this._sw.assets && this._sw.assets.glb && this._sw.assets.glb[id]; if (!A || !A.model) return null;
    const o = A.model.clone(); o.position.set(0, 0, 0); o.rotation.set(0, yaw, 0); o.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(o), sz = new THREE.Vector3(); bb.getSize(sz);
    o.traverse((q) => { if (q.isMesh) { q.castShadow = false; q.receiveShadow = false; } });
    return { o, sx: sz.x, sz: sz.z, h: sz.y, ox: (bb.min.x + bb.max.x) / 2, oz: (bb.min.z + bb.max.z) / 2 };
  }
  // set a measured model down with its footprint's centre at (x, z), standing on y; its collider (unless col is false)
  _put(m, x, z, y, grp, col = true) {
    m.o.position.set(x - m.ox, y, z - m.oz); grp.add(m.o); m.o.updateMatrixWorld(true);
    if (col) this._box(x - m.sx / 2 + 0.04, x + m.sx / 2 - 0.04, y - 0.05, y + m.h, z - m.sz / 2 + 0.04, z + m.sz / 2 - 0.04);
    return m.o;
  }
  // several copies of one model in one draw: list of [x, y, z, yaw]
  _inst(id, list, grp) {
    const A = this._sw.assets && this._sw.assets.glb && this._sw.assets.glb[id]; if (!A || !A.model || !list.length) return null;
    A.model.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(A.model.matrixWorld).invert(), dm = new THREE.Object3D(), m4 = new THREE.Matrix4(), rel = new THREE.Matrix4(), out = [];
    A.model.traverse((src) => {
      if (!src.isMesh) return;
      rel.multiplyMatrices(inv, src.matrixWorld);
      const inst = new THREE.InstancedMesh(src.geometry, src.material, list.length);
      list.forEach(([x, y, z, yaw], i) => { dm.position.set(x, y, z); dm.rotation.set(0, yaw, 0); dm.scale.setScalar(1); dm.updateMatrix(); m4.multiplyMatrices(dm.matrix, rel); inst.setMatrixAt(i, m4); });
      inst.instanceMatrix.needsUpdate = true; inst.computeBoundingSphere(); inst.castShadow = false; inst.receiveShadow = false; grp.add(inst); out.push(inst);
    });
    return out;
  }
  // a stand-in box (with its collider) when a model did not load
  _fb(B, x, z, sx, h, sz, y = LB().floor) {
    B.box(x - sx / 2, x + sx / 2, y, y + h, z - sz / 2, z + sz / 2);
    this._box(x - sx / 2, x + sx / 2, y - 0.05, y + h, z - sz / 2, z + sz / 2);
    return { sx, sz, h };
  }
  // a model against a wall: measured, set down (or a stand-in), its collider; returns its footprint
  _model(id, yaw, x, z, fb, B = this._B.iRust, grp = this._in, y = LB().floor) {
    const m = this._mk(id, yaw);
    if (m) { this._put(m, x, z, y, grp); return { sx: m.sx, sz: m.sz, h: m.h, o: m.o }; }
    return this._fb(B, x, z, fb[0], fb[1], fb[2], y);
  }
  _foot(id, yaw, fb) { const m = this._mk(id, yaw); return m ? { sx: m.sx, sz: m.sz, h: m.h } : { sx: fb[0], sz: fb[2], h: fb[1] }; }

  // ---------------------------------------------------------------- what stood here before (nothing moves: it is only reported)
  _clash() {
    const w = this._w, g = this._g, L = LB(), T = L.trench, out = this._clashes;
    const R = [[T.x0 - 0.2, L.x0, T.z0 - 0.4, T.z1 + 0.4], [L.x0 - PX, L.x1, L.z0, L.z1]];
    const hit = (x, z, pad) => R.some(([a, b, c, d]) => x > a - pad && x < b + pad && z > c - pad && z < d + pad);
    const seen = new Set();
    for (let x = T.x0 - 8; x <= L.x1 + 8; x += 8) for (let z = L.z0 - 8; z <= L.z1 + 8; z += 8) for (const t of w.treesNear(x, z)) {
      if (seen.has(t)) continue; seen.add(t);
      if (hit(t.x, t.z, (t.r || 0.5) + 0.8)) out.push(["tree", +t.x.toFixed(2), +t.z.toFixed(2)]);
    }
    for (const b of w.boxesNear((T.x0 + L.x1) / 2, this._zc, 32)) if (R.some(([a, bb, c, d]) => b.maxX > a && b.minX < bb && b.maxZ > c && b.minZ < d)) out.push(["box", +b.minX.toFixed(2), +b.minZ.toFixed(2)]);
    const Fo = g && g.forest;
    if (Fo) {
      for (const p of Fo.pickups || []) if (hit(p.x, p.z, 1)) out.push(["pickup", p.x, p.z]);
      for (const t of Fo.trunks || []) for (let s = -1; s <= 1.001; s += 0.1) { const x = t.x + (t.ux || 0) * (t.L || 0) * s, z = t.z + (t.uz || 0) * (t.L || 0) * s; if (hit(x, z, 1)) { out.push(["trunk", t.x, t.z]); break; } }
    }
    if (out.length) console.warn("swamp lab: something stood where the lab goes (left where it was):", JSON.stringify(out));
  }

  // ---------------------------------------------------------------- the cut: its floor, the two retaining walls and their rails, the kerb at the mouth
  _buildCut() {
    const L = LB(), T = L.trench, F = L.floor, B = this._B, PF = L.x0 - PX;
    B.conc.face([[T.x0, F, T.z0], [PF, F, T.z0], [PF, F, T.z1], [T.x0, F, T.z1]], [0, 1, 0]);
    const xs = []; for (let x = T.x0; x < PF - 0.05; x += 1) xs.push(x); xs.push(PF);
    const top = (x, zl, side) => Math.max(swampGround(x, zl + side * 0.05), swampGround(x, zl + side * 0.34), F + 0.6) + 0.14;
    this._walls = [];
    for (const [zl, side, salt] of [[T.z0, -1, 0x1ab9b2], [T.z1, 1, 0x1ab9b3]]) {
      const zi = zl - side * 0.3, zo = zl + side * 0.3, ys = xs.map((x) => top(x, zl, side));
      for (let i = 0; i + 1 < xs.length; i++) {
        const x0 = xs[i], x1 = xs[i + 1], y0 = ys[i], y1 = ys[i + 1];
        B.conc.face([[x0, F, zi], [x1, F, zi], [x1, y1, zi], [x0, y0, zi]], [0, 0, -side]);
        B.conc.face([[x0, y0, zi], [x1, y1, zi], [x1, y1, zo], [x0, y0, zo]], [0, 1, 0]);
        B.conc.face([[x0, y0 - 0.9, zo], [x1, y1 - 0.9, zo], [x1, y1, zo], [x0, y0, zo]], [0, 0, side]);
        B.oRust.bar([x0, y0 + 1.0, zl], [x1, y1 + 1.0, zl], 0.03);
        B.oRust.bar([x0, y0 + 0.52, zl], [x1, y1 + 0.52, zl], 0.02);
      }
      B.conc.face([[T.x0, F, zi], [T.x0, F, zo], [T.x0, ys[0], zo], [T.x0, ys[0], zi]], [-1, 0, 0]);
      for (let i = 0; i < xs.length; i++) if (i % 2 === 0 || i === xs.length - 1) B.oRust.bar([xs[i], ys[i] - 0.03, zl], [xs[i], ys[i] + 1.03, zl], 0.035);
      this._box(T.x0, PF, F - 0.05, Math.max(...ys) + 1.05, zl - 0.3, zl + 0.3);
      this._walls.push({ zl, ys });
      // moss climbing the wall's foot, and lying along it
      const r = this._sw.dice(salt);
      for (let k = 0; k < 7; k++) { const x = T.x0 + 1.2 + r() * (PF - T.x0 - 2.4), w = 1.2 + r() * 1.6, h = 0.45 + r() * 0.9; this._moss(B.oMoss, x, F + h / 2 - 0.04, zi - side * 0.012, [0, 0, -side], w, h); }
      for (let k = 0; k < 5; k++) { const x = T.x0 + 1.2 + r() * (PF - T.x0 - 2.4), w = 1.0 + r() * 1.5; this._moss(B.oMoss, x, F + 0.012, zi - side * (0.3 + r() * 0.35), [0, 1, 0], w, 0.5 + r() * 0.6, r() * 0.6 - 0.3); }
    }
    // the kerb at the mouth: outside, the ground dips to the floor in the middle and rises toward the walls
    const n = 20, za0 = T.z0 + 0.3, za1 = T.z1 - 0.3;
    for (let i = 0; i < n; i++) {
      const za = za0 + (za1 - za0) * i / n, zb = za0 + (za1 - za0) * (i + 1) / n;
      const ga = Math.max(F, swampGround(T.x0 - 0.02, za)), gb = Math.max(F, swampGround(T.x0 - 0.02, zb));
      if (ga > F + 0.01 || gb > F + 0.01) B.conc.face([[T.x0, F, za], [T.x0, F, zb], [T.x0, gb + 0.02, zb], [T.x0, ga + 0.02, za]], [1, 0, 0]);
    }
  }

  // ---------------------------------------------------------------- the hill's concrete face, the heavy door, its plaque and lamp
  _buildDoor() {
    const L = LB(), T = L.trench, F = L.floor, B = this._B, PF = L.x0 - PX, XI = L.x0 + WT, zc = this._zc;
    const za = zc - DW / 2, zb = zc + DW / 2, yd = F + DH, zN = T.z0 - 0.3, zS = T.z1 + 0.3;
    let topY = F + L.cover + 0.3;
    for (let z = zN; z <= zS + 0.01; z += 0.5) topY = Math.max(topY, swampGround(L.x0 + 0.1, z) + 0.3, swampGround(XI + 0.4, z) + 0.2);
    this._topY = topY;
    // the face, round the door
    B.conc.face([[PF, F, zN], [PF, F, za], [PF, topY, za], [PF, topY, zN]], [-1, 0, 0]);
    B.conc.face([[PF, F, zb], [PF, F, zS], [PF, topY, zS], [PF, topY, zb]], [-1, 0, 0]);
    B.conc.face([[PF, yd, za], [PF, yd, zb], [PF, topY, zb], [PF, topY, za]], [-1, 0, 0]);
    // its top, the back above the hill, its two ends
    B.conc.face([[PF, topY, zN], [XI, topY, zN], [XI, topY, zS], [PF, topY, zS]], [0, 1, 0]);
    B.conc.face([[XI, topY - 0.9, zN], [XI, topY - 0.9, zS], [XI, topY, zS], [XI, topY, zN]], [1, 0, 0]);
    B.conc.face([[PF, F, zN], [XI, F, zN], [XI, topY, zN], [PF, topY, zN]], [0, 0, -1]);
    B.conc.face([[PF, F, zS], [XI, F, zS], [XI, topY, zS], [PF, topY, zS]], [0, 0, 1]);
    // the way through: the jambs, the lintel's underside, a steel sill
    B.conc.face([[PF, F, za], [XI, F, za], [XI, yd, za], [PF, yd, za]], [0, 0, 1]);
    B.conc.face([[PF, F, zb], [XI, F, zb], [XI, yd, zb], [PF, yd, zb]], [0, 0, -1]);
    B.conc.face([[PF, yd, za], [XI, yd, za], [XI, yd, zb], [PF, yd, zb]], [0, -1, 0]);
    B.oRust.box(PF, XI, F, F + 0.012, za, zb, "y-");
    // a steel frame round the door
    B.oRust.box(PF - 0.08, PF, F, yd + 0.16, za - 0.16, za, "x+");
    B.oRust.box(PF - 0.08, PF, F, yd + 0.16, zb, zb + 0.16, "x+");
    B.oRust.box(PF - 0.08, PF, yd, yd + 0.16, za, zb, "x+");
    // the rail along the top
    for (let z = zN + 0.2; z <= zS - 0.19; z += (zS - zN - 0.4) / 4) B.oRust.bar([PF + 0.15, topY - 0.02, z], [PF + 0.15, topY + 1.03, z], 0.035);
    B.oRust.bar([PF + 0.15, topY + 1.0, zN + 0.2], [PF + 0.15, topY + 1.0, zS - 0.2], 0.03);
    B.oRust.bar([PF + 0.15, topY + 0.52, zN + 0.2], [PF + 0.15, topY + 0.52, zS - 0.2], 0.02);
    // the plaque, left of the door
    this._panel(B.oAtlas, PF - 0.012, F + 1.55, za - 0.75, [-1, 0, 0], 0.9, 0.214, this._uvR(4, 4, 504, 120, 1024, 512));
    this._plaqueDoor = { x: PF - 0.3, z: za - 0.75, y: F + 1.2 };
    // the lamp above the door: a steel hood with a light under it
    B.oRust.box(PF - 0.3, PF, yd + 0.3, yd + 0.42, zc - 0.32, zc + 0.32, "x+");
    B.oLamp.face([[PF - 0.27, yd + 0.298, zc - 0.28], [PF - 0.02, yd + 0.298, zc - 0.28], [PF - 0.02, yd + 0.298, zc + 0.28], [PF - 0.27, yd + 0.298, zc + 0.28]], [0, -1, 0]);
    // moss at the face's foot and creeping down from the hill
    const r = this._sw.dice(0x1ab9b4);
    for (let k = 0; k < 6; k++) { const z = zN + 0.6 + r() * (zS - zN - 1.2); if (z > za - 0.3 && z < zb + 0.3) continue; const h = 0.4 + r() * 0.8; this._moss(B.oMoss, PF - 0.012, F + h / 2 - 0.04, z, [-1, 0, 0], 0.8 + r() * 1.2, h); }
    for (let k = 0; k < 4; k++) { const z = zN + 0.6 + r() * (zS - zN - 1.2), h = 0.6 + r() * 1.1; this._moss(B.oMoss, PF - 0.014, topY - h / 2 + 0.02, z, [-1, 0, 0], 0.7 + r() * 1.3, h); }
    // colliders: the face either side of the door, the hill's edge above it (with the rail's height), the door itself
    this._box(PF, XI, F - 0.05, topY + 1.05, zN, za);
    this._box(PF, XI, F - 0.05, topY + 1.05, zb, zS);
    this._box(PF, XI, yd, topY + 1.05, za, zb);
    this._doorBox = this._box(PF + 0.25, PF + 0.5, F - 0.05, yd + 0.05, za, zb);
    this._doorY = [this._doorBox.minY, this._doorBox.maxY];
    // the leaf: one heavy steel slab with ribs and a handle each side; it slides north into the wall
    const D = new GB(), hz = DW / 2 + 0.1, y0 = F + 0.005, y1 = yd + 0.12;
    D.box(-0.06, 0.06, y0, y1, -hz, hz);
    for (const yy of [F + 0.35, F + 1.2, F + 2.05]) { D.box(-0.09, -0.06, yy - 0.06, yy + 0.06, -hz + 0.12, hz - 0.12, "x+"); D.box(0.06, 0.09, yy - 0.06, yy + 0.06, -hz + 0.12, hz - 0.12, "x-"); }
    for (const s of [-1, 1]) { D.bar([s * 0.17, F + 0.85, hz - 0.3], [s * 0.17, F + 1.45, hz - 0.3], 0.025); D.bar([s * 0.06, F + 0.88, hz - 0.3], [s * 0.17, F + 0.88, hz - 0.3], 0.02); D.bar([s * 0.06, F + 1.42, hz - 0.3], [s * 0.17, F + 1.42, hz - 0.3], 0.02); }
    const leaf = new THREE.Mesh(D.geo(), this._M.rust); leaf.name = "lab99_door"; leaf.castShadow = false; leaf.receiveShadow = false;
    leaf.position.set(PF + 0.35, 0, zc); this._out.add(leaf); this._leaf = leaf;
    this._placeLeaf(); this._setDoorBox();
  }
  _placeLeaf() { if (this._leaf) this._leaf.position.z = this._zc - (DW + 0.15) * smooth(this._doorK); }
  // the door's collider: its x/z never change, only its height (open = lifted far out of reach)
  _setDoorBox() {
    const b = this._doorBox; if (!b) return;
    const open = this.doorOpen && this._doorK > 0.6;
    if (open) { b.minY = 1e6; b.maxY = 1e6 + 0.1; } else { b.minY = this._doorY[0]; b.maxY = this._doorY[1]; }
  }
  // ---------------------------------------------------------------- the rooms: walls with their doorways, floor, ceiling, lamps, moss, the fallen panels
  _buildRooms() {
    const L = LB(), F = L.floor, C = this._ceil, B = this._B, zc = this._zc;
    const X0 = L.x0 + WT, X1 = L.x1 - WT, Z0 = L.z0 + WT, Z1 = L.z1 - WT;
    const zW1 = L.z0 + 6, xW2 = L.x0 + 10, xW3 = L.x0 + 7, h2 = PT / 2;
    this._R = { X0, X1, Z0, Z1, zW1, xW2, xW3 };
    this._doors = { w1: [[L.x0 + 3.0, L.x0 + 4.6], [L.x0 + 13.6, L.x0 + 15.2]], w3: [[zc - 1.2, zc + 1.2]] };   /* update 100: the doorways a hand can reach through */
    // one face of a wall at x (facing n = +1/-1) from z0 to z1, less its holes [za, zb, ya, yb]
    const faceX = (x, n, z0, z1, holes = []) => {
      let z = z0;
      for (const [ha, hb, ya, yb] of holes.slice().sort((a, b) => a[0] - b[0])) {
        if (ha > z) B.wall.face([[x, F, z], [x, F, ha], [x, C, ha], [x, C, z]], [n, 0, 0]);
        if (ya > F) B.wall.face([[x, F, ha], [x, F, hb], [x, ya, hb], [x, ya, ha]], [n, 0, 0]);
        if (yb < C) B.wall.face([[x, yb, ha], [x, yb, hb], [x, C, hb], [x, C, ha]], [n, 0, 0]);
        z = hb;
      }
      if (z1 > z) B.wall.face([[x, F, z], [x, F, z1], [x, C, z1], [x, C, z]], [n, 0, 0]);
    };
    const faceZ = (z, n, x0, x1, holes = []) => {
      let x = x0;
      for (const [ha, hb, ya, yb] of holes.slice().sort((a, b) => a[0] - b[0])) {
        if (ha > x) B.wall.face([[x, F, z], [ha, F, z], [ha, C, z], [x, C, z]], [0, 0, n]);
        if (ya > F) B.wall.face([[ha, F, z], [hb, F, z], [hb, ya, z], [ha, ya, z]], [0, 0, n]);
        if (yb < C) B.wall.face([[ha, yb, z], [hb, yb, z], [hb, C, z], [ha, C, z]], [0, 0, n]);
        x = hb;
      }
      if (x1 > x) B.wall.face([[x, F, z], [x1, F, z], [x1, C, z], [x, C, z]], [0, 0, n]);
    };
    // the sides of a hole through a wall of constant x (x0..x1) or constant z (z0..z1)
    const revX = (x0, x1, [za, zb, ya, yb]) => {
      B.wall.face([[x0, ya, za], [x1, ya, za], [x1, yb, za], [x0, yb, za]], [0, 0, 1]);
      B.wall.face([[x0, ya, zb], [x1, ya, zb], [x1, yb, zb], [x0, yb, zb]], [0, 0, -1]);
      if (ya > F + 0.001) B.wall.face([[x0, ya, za], [x1, ya, za], [x1, ya, zb], [x0, ya, zb]], [0, 1, 0]);
      if (yb < C - 0.001) B.wall.face([[x0, yb, za], [x1, yb, za], [x1, yb, zb], [x0, yb, zb]], [0, -1, 0]);
    };
    const revZ = (z0, z1, [xa, xb, ya, yb]) => {
      B.wall.face([[xa, ya, z0], [xa, ya, z1], [xa, yb, z1], [xa, yb, z0]], [1, 0, 0]);
      B.wall.face([[xb, ya, z0], [xb, ya, z1], [xb, yb, z1], [xb, yb, z0]], [-1, 0, 0]);
      if (ya > F + 0.001) B.wall.face([[xa, ya, z0], [xb, ya, z0], [xb, ya, z1], [xa, ya, z1]], [0, 1, 0]);
      if (yb < C - 0.001) B.wall.face([[xa, yb, z0], [xb, yb, z0], [xb, yb, z1], [xa, yb, z1]], [0, -1, 0]);
    };
    // the outer walls' inside faces (the hill door in the west wall)
    faceX(X0, 1, Z0, Z1, [[zc - DW / 2, zc + DW / 2, F, F + DH]]);
    faceX(X1, -1, Z0, Z1); faceZ(Z0, 1, X0, X1); faceZ(Z1, -1, X0, X1);
    // W1: the hall and the lab | the sleeping room and the store, a doorway into each
    const dW1 = [[L.x0 + 3.0, L.x0 + 4.6, F, F + 2.1], [L.x0 + 13.6, L.x0 + 15.2, F, F + 2.1]];
    faceZ(zW1 - h2, -1, X0, X1, dW1); faceZ(zW1 + h2, 1, X0, X1, dW1);
    for (const d of dW1) revZ(zW1 - h2, zW1 + h2, d);
    // W2: the sleeping room | the store
    faceX(xW2 - h2, -1, Z0, zW1 - h2); faceX(xW2 + h2, 1, Z0, zW1 - h2);
    // W3: the hall | the lab, a wide doorway and a broken observation window
    const dW3 = [[zc - 1.2, zc + 1.2, F, F + 2.3], [zc + 3.5, zc + 7.0, F + 1.0, F + 2.1]];
    faceX(xW3 - h2, -1, zW1 + h2, Z1, dW3); faceX(xW3 + h2, 1, zW1 + h2, Z1, dW3);
    for (const d of dW3) revX(xW3 - h2, xW3 + h2, d);
    this._win = dW3[1];
    // colliders: the outer walls (the west one either side of the door), W1 between its doorways, W2, W3 either side of its doorway
    const yb0 = F - 0.05, yb1 = C + 0.3;
    this._box(L.x0, X0, yb0, yb1, L.z0, zc - DW / 2); this._box(L.x0, X0, yb0, yb1, zc + DW / 2, L.z1);
    this._box(X1, L.x1, yb0, yb1, L.z0, L.z1); this._box(L.x0, L.x1, yb0, yb1, L.z0, Z0); this._box(L.x0, L.x1, yb0, yb1, Z1, L.z1);
    this._box(X0, dW1[0][0], yb0, yb1, zW1 - h2, zW1 + h2); this._box(dW1[0][1], dW1[1][0], yb0, yb1, zW1 - h2, zW1 + h2); this._box(dW1[1][1], X1, yb0, yb1, zW1 - h2, zW1 + h2);
    this._box(xW2 - h2, xW2 + h2, yb0, yb1, Z0, zW1 - h2);
    this._box(xW3 - h2, xW3 + h2, yb0, yb1, zW1 + h2, dW3[0][0]); this._box(xW3 - h2, xW3 + h2, yb0, yb1, dW3[0][1], Z1);
    // the floor
    B.floor.face([[X0, F, Z0], [X1, F, Z0], [X1, F, Z1], [X0, F, Z1]], [0, 1, 0]);
    // the ceiling: 1.25 m panels on a dark grid; a few have fallen and lie below their holes
    const P = 1.25, nx = Math.ceil((X1 - X0) / P - 1e-6), nz = Math.ceil((Z1 - Z0) / P - 1e-6), gap = 0.014;
    B.dark.face([[X0, C + 0.03, Z0], [X1, C + 0.03, Z0], [X1, C + 0.03, Z1], [X0, C + 0.03, Z1]], [0, -1, 0]);
    const fallen = [[L.x0 + 12.2, zc - 1.3, 0.9, 0.5], [L.x0 + 1.6, L.z0 + 3.2, -0.6, 0.35], [L.x0 + 17.6, L.z0 + 1.9, 2.1, 0.6], [L.x0 + 4.4, zc + 7.4, 1.4, 0.45]];
    const holes = new Set(fallen.map(([x, z]) => Math.floor((x - X0) / P) + "," + Math.floor((z - Z0) / P)));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if (holes.has(i + "," + j)) continue;
      const x0 = X0 + i * P + gap, x1 = Math.min(X1, X0 + (i + 1) * P) - gap, z0 = Z0 + j * P + gap, z1 = Math.min(Z1, Z0 + (j + 1) * P) - gap;
      B.wall.face([[x0, C, z0], [x1, C, z0], [x1, C, z1], [x0, C, z1]], [0, -1, 0]);
    }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (const [x, z, yaw, tilt] of fallen) {
      const i = Math.floor((x - X0) / P), j = Math.floor((z - Z0) / P), cx = X0 + (i + 0.5) * P, cz = Z0 + (j + 0.5) * P;
      e.set(tilt * 0.35, yaw, tilt * 0.2); q.setFromEuler(e); v.set(cx + Math.cos(yaw) * 0.5, F + 0.02 + Math.abs(Math.sin(tilt * 0.35)) * 0.6, cz + Math.sin(yaw) * 0.5);
      m4.compose(v, q, one); B.wall.obox(m4, P - 0.04, 0.025, P - 0.04);
      B.dark.bar([cx - 0.3, C + 0.02, cz + 0.1], [cx - 0.22 + tilt * 0.3, C - 0.75, cz + 0.25], 0.012);
      B.dark.bar([cx + 0.25, C + 0.02, cz - 0.2], [cx + 0.3, C - 0.45, cz - 0.3], 0.01);
    }
    // the strip lamps (one hangs by a single wire and flickers)
    const lamps = [[L.x0 + 3.6, zc], [L.x0 + 3.6, zc + 6], [L.x0 + 10.5, zc], [L.x0 + 16, zc], [L.x0 + 10.5, zc + 6], [L.x0 + 5, L.z0 + 3], [L.x0 + 15, L.z0 + 3]];
    for (const [x, z] of lamps) {
      B.dark.box(x - 0.66, x + 0.66, C - 0.06, C - 0.002, z - 0.13, z + 0.13, "y+");
      B.lamp.face([[x - 0.6, C - 0.062, z - 0.09], [x + 0.6, C - 0.062, z - 0.09], [x + 0.6, C - 0.062, z + 0.09], [x - 0.6, C - 0.062, z + 0.09]], [0, -1, 0]);
    }
    const bx = L.x0 + 16, bz = zc + 6;
    e.set(0, 0, 0.62); q.setFromEuler(e); v.set(bx - 0.28, C - 0.38, bz); m4.compose(v, q, one);
    B.dark.obox(m4, 1.32, 0.06, 0.26);
    const m5 = new THREE.Matrix4().makeTranslation(0, -0.032, 0); m5.premultiply(m4); B.bad.obox(m5, 1.2, 0.006, 0.18);
    B.dark.bar([bx + 0.27, C, bz], [bx + 0.27, C - 0.04, bz], 0.008);
    B.dark.bar([bx - 0.8, C, bz], [bx - 0.84, C - 0.72, bz], 0.006);
    this._lampPos = [[L.x0 + 5, C - 0.4, zc + 1], [L.x0 + 14, C - 0.4, zc + 1], [L.x0 + 5, C - 0.4, L.z0 + 3], [L.x0 + 15, C - 0.4, L.z0 + 3]];   /* update 99 fix: the two south strips light their rooms too (the sleeping room was dim) */
    // the observation window's broken glass, still in its frame
    const [wa, wb, wy0, wy1] = dW3[1];
    B.iRust.box(xW3 - h2 - 0.03, xW3 + h2 + 0.03, wy0 - 0.03, wy0, wa, wb);
    const gx = xW3, G = (z, y) => [gx, y, z];
    B.glass.face([G(wa, wy0), G(wa + 0.9, wy0), G(wa + 0.15, wy0 + 0.62)], [1, 0, 0]);
    B.glass.face([G(wb, wy0), G(wb, wy0 + 0.75), G(wb - 0.6, wy0)], [1, 0, 0]);
    B.glass.face([G(wa + 1.1, wy1), G(wa + 2.3, wy1), G(wa + 1.55, wy1 - 0.55)], [1, 0, 0]);
    B.glass.face([G(wb - 0.2, wy1), G(wb, wy1), G(wb, wy1 - 0.4)], [1, 0, 0]);
    // moss: along the walls' feet, on the floor beside them, a wet trail in from the door
    const r = this._sw.dice(0x1ab9c1), segs = [[X0, Z0, X0, Z1, 1, 0], [X1, Z0, X1, Z1, -1, 0], [X0, Z0, X1, Z0, 0, 1], [X0, Z1, X1, Z1, 0, -1], [xW3 - h2, zW1, xW3 - h2, Z1, -1, 0], [X0, zW1 + h2, X1, zW1 + h2, 0, 1]];
    const gapAt = (x, z, w) => (x < X0 + 0.1 && Math.abs(z - zc) < DW / 2 + w / 2) || (Math.abs(x - xW3) < 0.3 && Math.abs(z - zc) < 1.2 + w / 2)
      || (Math.abs(z - zW1) < 0.3 && dW1.some(([a, b]) => x > a - w / 2 && x < b + w / 2));
    for (let k = 0; k < 26; k++) {
      const s = segs[Math.floor(r() * segs.length)], t = 0.05 + r() * 0.9, x = s[0] + (s[2] - s[0]) * t, z = s[1] + (s[3] - s[1]) * t, w = 0.9 + r() * 1.5, h = 0.3 + r() * 0.8;
      if (gapAt(x, z, w)) continue;
      this._moss(B.iMoss, x + s[4] * 0.012, F + h / 2 - 0.03, z + s[5] * 0.012, [s[4], 0, s[5]], w, h);
      if (r() < 0.6) this._moss(B.iMoss, x + s[4] * (0.3 + r() * 0.3), F + 0.006 + k * 0.0002, z + s[5] * (0.3 + r() * 0.3), [0, 1, 0], w * 0.9, 0.5 + r() * 0.5, r() * 3);
    }
    for (let k = 0; k < 6; k++) this._moss(B.iMoss, X0 + 0.5 + k * 0.9 + r() * 0.4, F + 0.008 + k * 0.0003, zc + (r() - 0.5) * 1.2, [0, 1, 0], 1.0 + r() * 0.6, 0.6 + r() * 0.6, r() * 3);
    for (const [x, z] of fallen) this._moss(B.iMoss, x + 0.4, F + 0.01, z + 0.5, [0, 1, 0], 1.3, 1.0, r() * 3);
  }

  // ---------------------------------------------------------------- the furniture: bed, chests, cold store, counter, desk and screen, tank, racks, benches
  _buildFurniture() {
    const L = LB(), F = L.floor, B = this._B, zc = this._zc, { X0, X1, Z0, Z1, zW1, xW2, xW3 } = this._R, h2 = PT / 2;
    const A = this._acts = {}, cases = [];
    // the sleeping room: the bed against the north wall, the card above it, a locker
    const bf = this._foot("lab_bed", 0, [2.33, 0.75, 1.76]), bx = L.x0 + 5, bz = Z0 + bf.sz / 2 + 0.03;
    this._model("lab_bed", 0, bx, bz, [bf.sx, bf.h, bf.sz]);
    this._panel(B.iAtlas, bx - bf.sx * 0.22, F + 1.62, Z0 + 0.008, [0, 0, 1], 0.33, 0.218, this._uvR(4, 132, 376, 248, 1024, 512));
    B.dark.box(bx - bf.sx * 0.22 - 0.01, bx - bf.sx * 0.22 + 0.01, F + 1.71, F + 1.73, Z0, Z0 + 0.012);
    A.bed = { x: bx + bf.sx * 0.25, z: bz + bf.sz * 0.25, y: F + 0.5 }; this._bedXZ = { x: bx, z: bz };
    A.card = { x: bx - bf.sx * 0.22, z: Z0 + 0.5, y: F + 1.2 };
    B.iRust.box(xW2 - h2 - 0.62, xW2 - h2 - 0.02, F, F + 1.9, Z0, Z0 + 0.5);
    this._box(xW2 - h2 - 0.62, xW2 - h2, F - 0.05, F + 1.9, Z0, Z0 + 0.5);
    B.dark.face([[xW2 - h2 - 0.32, F + 0.05, Z0 + 0.502], [xW2 - h2 - 0.31, F + 0.05, Z0 + 0.502], [xW2 - h2 - 0.31, F + 1.85, Z0 + 0.502], [xW2 - h2 - 0.32, F + 1.85, Z0 + 0.502]], [0, 0, 1]);
    // the store: two lab chests against the north wall, a steel shelf with sample cases on the east wall
    const cf = this._foot("lab_chest", 0, [1.04, 0.8, 1.44]), cz = Z0 + cf.sz / 2 + 0.05, cxs = [xW2 + h2 + 1.6, xW2 + h2 + 3.9];
    const ci = this._inst("lab_chest", cxs.map((x) => [x, F, cz, 0]), this._in);
    for (const x of cxs) { if (!ci) B.iRust.box(x - cf.sx / 2, x + cf.sx / 2, F, F + cf.h, cz - cf.sz / 2, cz + cf.sz / 2); this._box(x - cf.sx / 2 + 0.03, x + cf.sx / 2 - 0.03, F - 0.05, F + cf.h, cz - cf.sz / 2 + 0.03, cz + cf.sz / 2 - 0.03); }
    A.chestA = { x: cxs[0], z: cz + cf.sz / 2 + 0.25, y: F + 0.6 };
    A.chestB = { x: cxs[1], z: cz + cf.sz / 2 + 0.25, y: F + 0.6 };
    const csx = this._foot("sample_case", 0, [0.784, 0.42, 0.62]);
    this._rack(B, X1 - 0.68, X1, Z0 + 0.6, Z0 + 3.6, "x", cases, csx, [[0, 0.3], [1, 0.62], [2, 0.35]]);
    // the hall: lockers by the door, the kitchen corner (cold store, counter, note), a table and a fallen chair
    for (let k = 0; k < 3; k++) {
      const z0 = zW1 + h2 + 0.05 + k * 0.52;
      B.iRust.box(X0, X0 + 0.5, F, F + 1.95, z0, z0 + 0.5);
      B.dark.face([[X0 + 0.502, F + 0.1, z0 + 0.05], [X0 + 0.502, F + 0.1, z0 + 0.45], [X0 + 0.502, F + 0.12, z0 + 0.45], [X0 + 0.502, F + 0.12, z0 + 0.05]], [1, 0, 0]);
    }
    this._box(X0, X0 + 0.5, F - 0.05, F + 1.95, zW1 + h2, zW1 + h2 + 1.65);
    const fd = this._foot("lab_fridge", Math.PI, [0.73, 1.85, 1.0]), fx = X0 + fd.sx / 2 + 0.06, fz = Z1 - fd.sz / 2 - 0.04;
    this._model("lab_fridge", Math.PI, fx, fz, [fd.sx, fd.h, fd.sz]);
    A.fridge = { x: fx, z: fz - fd.sz / 2 - 0.35, y: F + 1.0 };
    const k0 = fx + fd.sx / 2 + 0.06, k1 = Math.min(xW3 - h2 - 0.05, k0 + 3.3), kd = 0.62;
    B.wall.box(k0, k1, F, F + 0.88, Z1 - kd, Z1, "z+");
    B.iRust.box(k0 - 0.02, k1 + 0.02, F + 0.88, F + 0.92, Z1 - kd - 0.03, Z1, "z+");
    B.dark.face([[k0 + 1.4, F + 0.921, Z1 - 0.5], [k0 + 2.0, F + 0.921, Z1 - 0.5], [k0 + 2.0, F + 0.921, Z1 - 0.12], [k0 + 1.4, F + 0.921, Z1 - 0.12]], [0, 1, 0]);
    B.wall.box(k0 + 1.2, k1, F + 1.65, F + 2.3, Z1 - 0.36, Z1, "z+");
    this._box(k0, k1, F - 0.05, F + 0.92, Z1 - kd - 0.03, Z1);
    this._panel(B.iAtlas, k0 + 0.45, F + 1.42, Z1 - 0.008, [0, 0, -1], 0.27, 0.226, this._uvR(388, 132, 296, 248, 1024, 512));
    A.note = { x: k0 + 0.45, z: Z1 - 0.55, y: F + 1.3 };
    const tx = L.x0 + 3.8, tz = zc + 4.4;
    B.iRust.box(tx - 0.7, tx + 0.7, F + 0.72, F + 0.76, tz - 0.4, tz + 0.4);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.dark.bar([tx + sx * 0.62, F, tz + sz * 0.32], [tx + sx * 0.62, F + 0.72, tz + sz * 0.32], 0.022);
    this._box(tx - 0.7, tx + 0.7, F - 0.05, F + 0.76, tz - 0.4, tz + 0.4);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    e.set(-1.35, 0.5, 0); q.setFromEuler(e); v.set(tx + 1.25, F + 0.24, tz + 0.55); m4.compose(v, q, one); B.dark.obox(m4, 0.46, 0.04, 0.46);
    v.set(tx + 1.3, F + 0.04, tz + 0.85); e.set(-1.5, 0.5, 0); q.setFromEuler(e); m4.compose(v, q, one); B.dark.obox(m4, 0.44, 0.48, 0.035);
    // the main lab: the desk at the east wall with the archive screen above it
    const dk = this._foot("lab_desk", -Math.PI / 2, [1.07, 1.3, 2.25]), dx = X1 - dk.sx / 2 - 0.04, dz = zc + 3;
    this._model("lab_desk", -Math.PI / 2, dx, dz, [dk.sx, dk.h, dk.sz]);
    B.dark.box(X1 - 0.05, X1, F + 1.62, F + 2.36, dz - 0.82, dz + 0.82, "x+");
    this._panel(B.screen, X1 - 0.052, F + 1.99, dz, [-1, 0, 0], 1.5, 0.47, this._uvR(0, 0, 512, 160, 512, 256));
    A.computer = { x: X1 - dk.sx - 0.3, z: dz + 0.35, y: F + 1.0 };
    A.drawer = { x: X1 - dk.sx - 0.3, z: dz - dk.sz * 0.38, y: F + 0.55 };
    this._desk = { x: dx, z: dz, sx: dk.sx, sz: dk.sz, h: dk.h };   /* update 101: the office table (the day's battery lies on it) */
    // the broken tank, its glass across the floor and a wet patch where it drained
    const tk = this._foot("lab_tank", 0, [1.53, 2.0, 1.9]), kx = L.x0 + 14.5, kz = zc + 6.2;
    this._model("lab_tank", 0, kx, kz, [tk.sx, tk.h, tk.sz]);
    this._tank = { x: kx, z: kz, sx: tk.sx, sz: tk.sz };   /* update 101: the broken tank (the soaked terminal lies in its puddle) */
    const r = this._sw.dice(0x1ab9c7);
    this._moss(B.iMoss, kx - 0.4, F + 0.009, kz - 1.0, [0, 1, 0], 2.8, 1.6, 0.35);
    for (let k = 0; k < 16; k++) {
      const a = r() * 6.283, d = tk.sx / 2 + 0.2 + r() * 1.6, x = kx + Math.cos(a) * d, z = kz + Math.sin(a) * d, s = 0.05 + r() * 0.14, b = r() * 6.283;
      if (z > Z1 - 0.15 || x > X1 - 0.15) continue;
      B.glass.face([[x, F + 0.007, z], [x + Math.cos(b) * s, F + 0.007, z + Math.sin(b) * s], [x + Math.cos(b + 2.2) * s * 0.7, F + 0.007, z + Math.sin(b + 2.2) * s * 0.7]], [0, 1, 0]);
    }
    // the sample racks along W1's south face
    const rz0 = zW1 + h2, rz1 = rz0 + 0.66;
    this._rack(B, xW3 + h2 + 0.5, xW3 + h2 + 3.1, rz0, rz1, "z", cases, csx, [[0, 0.22], [1, 0.7], [2, 0.3]]);
    this._rack(B, X1 - 3.7, X1 - 0.5, rz0, rz1, "z", cases, csx, [[0, 0.3], [0, 0.8], [1, 0.55]]);
    cases.push([L.x0 + 11.2, F, rz1 + 0.9, 0.7]);
    // the dead monitors on a bench along the south wall
    const b0 = L.x0 + 9.4, b1 = L.x0 + 13.4;
    B.iRust.box(b0, b1, F + 0.82, F + 0.86, Z1 - 0.7, Z1, "z+");
    for (const xx of [b0 + 0.1, b1 - 0.1]) for (const zz of [Z1 - 0.62, Z1 - 0.08]) B.dark.bar([xx, F, zz], [xx, F + 0.82, zz], 0.025);
    this._box(b0, b1, F - 0.05, F + 0.86, Z1 - 0.7, Z1);
    for (const [mx, u] of [[b0 + 1.1, 0], [b0 + 2.9, 256]]) {
      B.dark.box(mx - 0.34, mx + 0.34, F + 0.98, F + 1.28, Z1 - 0.38, Z1 - 0.33);
      B.dark.box(mx - 0.04, mx + 0.04, F + 0.86, F + 0.99, Z1 - 0.36, Z1 - 0.3);
      this._panel(B.screen, mx, F + 1.13, Z1 - 0.382, [0, 0, -1], 0.62, 0.232, this._uvR(u, 160, 256, 96, 512, 256));
    }
    this._inst("sample_case", cases, this._in) || cases.forEach(([x, y, z]) => B.iRust.box(x - 0.39, x + 0.39, y, y + 0.42, z - 0.31, z + 0.31));
  }
  // a steel rack (posts and four boards); face "z": it runs along x, "x": along z; slots: [level, 0..1 along it] for sample cases
  _rack(B, x0, x1, z0, z1, along, cases, cs, slots) {
    const F = LB().floor, lv = [F + 0.1, F + 0.67, F + 1.24, F + 1.81];
    for (const y of lv) B.iRust.box(x0, x1, y, y + 0.03, z0, z1);
    for (const x of [x0 + 0.03, x1 - 0.03]) for (const z of [z0 + 0.03, z1 - 0.03]) B.iRust.bar([x, F, z], [x, F + 1.86, z], 0.022);
    this._box(x0, x1, F - 0.05, F + 1.86, z0, z1);
    for (const [l, t] of slots) {
      const y = lv[l] + 0.03;
      if (along === "z") cases.push([x0 + 0.42 + (x1 - x0 - 0.84) * t, y, (z0 + z1) / 2, 0]);
      else cases.push([(x0 + x1) / 2, y, z0 + 0.42 + (z1 - z0 - 0.84) * t, Math.PI / 2]);
    }
  }
  // ---------------------------------------------------------------- the reserve generator on the hill's north slope, its pad, its plaque, the line down to the lab
  _buildGen() {
    const w = this._w, g = this._g, B = this._B, L = LB(), Fo = g && g.forest, yaw = -Math.PI / 2;
    const gf = this._foot("generator", yaw, [1.08, 1.4, 2.15]), hx = Math.max(0.95, gf.sx / 2 + 0.42), hz = Math.max(1.45, gf.sz / 2 + 0.38);
    // a fixed search (no dice): the flattest free spot near the slope's middle, clear of every tree, box, pickup and trunk
    const clear = (x, z, ax, az, pad) => {
      for (const t of w.treesNear(x, z)) { const dx = Math.max(Math.abs(t.x - x) - ax, 0), dz = Math.max(Math.abs(t.z - z) - az, 0); if (Math.hypot(dx, dz) < (t.r || 0.5) + pad) return false; }
      for (const b of w.boxesNear(x, z, Math.max(ax, az) + 2)) if (!this._mine.has(b) && b.maxX > x - ax - 0.8 && b.minX < x + ax + 0.8 && b.maxZ > z - az - 0.8 && b.minZ < z + az + 0.8) return false;
      if (Fo) {
        for (const p of Fo.pickups || []) if (Math.abs(p.x - x) < ax + 2.5 && Math.abs(p.z - z) < az + 2.5) return false;
        for (const t of Fo.trunks || []) for (let s = -1; s <= 1.001; s += 0.1) { const tx = t.x + (t.ux || 0) * (t.L || 0) * s, tz = t.z + (t.uz || 0) * (t.L || 0) * s; if (Math.abs(tx - x) < ax + 1.5 && Math.abs(tz - z) < az + 1.5) return false; }
      }
      return true;
    };
    const wy = CFG.swamp.waterY ?? -1, tx0 = L.x0 + 20, tz0 = L.z0 - 17;
    let best = null, bestS = 1e9;
    for (let z = L.z0 - 25; z <= L.z0 - 8; z += 1.5) for (let x = L.x0 + 8; x <= L.x0 + 32; x += 1.5) {
      if (!clear(x, z, hx, hz, 1.2)) continue;
      let lo = 1e9, hi = -1e9;
      for (const sx of [-1, 0, 1]) for (const sz of [-1, 0, 1]) { const y = swampGround(x + sx * (hx + 0.3), z + sz * (hz + 0.3)); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      if (lo < wy + 0.35) continue;
      const s = (hi - lo) * 2 + Math.hypot(x - tx0, z - tz0) * 0.15;
      if (s < bestS) { bestS = s; best = [x, z, lo, hi]; }
    }
    if (!best) { const y = swampGround(tx0, tz0); best = [tx0, tz0, y - 0.6, y + 0.6]; console.warn("swamp lab: no free spot for the generator, it stands at", tx0, tz0); }
    const [gx, gz, lo, hi] = best, top = hi + 0.15, bot = lo - 0.45;
    this._gen = { x: gx, z: gz, top, hx, hz };
    // the concrete pad (a floor: you can stand on it) and the machine
    B.conc.box(gx - hx, gx + hx, bot, top, gz - hz, gz + hz, "y-");
    this._box(gx - hx, gx + hx, bot, top, gz - hz, gz + hz);
    const gm = this._mk("generator", yaw);
    if (gm) { this._put(gm, gx, gz, top, this._out); this._genObj = gm.o; this._genBase = gm.o.position.clone(); }
    else this._fb(B.oRust, gx, gz, gf.sx, gf.h, gf.sz, top);
    // the plaque on a post at the pad's front corner
    const px = gx - hx + 0.2, pz = gz + hz - 0.2;
    B.oRust.bar([px, top - 0.02, pz], [px, top + 1.12, pz], 0.03);
    B.oRust.box(px - 0.03, px, top + 1.1, top + 1.34, pz - 0.78, pz + 0.18);
    this._panel(B.oAtlas, px - 0.034, top + 1.22, pz - 0.3, [-1, 0, 0], 0.9, 0.214, this._uvR(516, 4, 504, 120, 1024, 512));
    this._acts.gen = { x: gx - gf.sx / 2 - 0.5, z: gz - 0.25, y: top + 0.7 };
    this._acts.genPlaque = { x: px - 0.35, z: pz - 0.3, y: top + 1.2 };
    // the line: from a side of the pad straight down to where it dives into the hill above the rooms, round any tree in the way
    let end = null;
    const sides = [[gx - 0.4, gz + hz, 0, 1], [gx - hx, gz + 0.5, -1, 0], [gx + 0.4, gz + hz, 0, 1], [gx + hx, gz + 0.5, 1, 0]];
    find: for (const [sx, sz, ox, oz] of sides) for (const ex of [L.x0 + 10, L.x0 + 12, L.x0 + 8, L.x0 + 14, L.x0 + 6, L.x0 + 16, L.x0 + 4]) {
      const ax = sx + ox * 0.2, az = sz + oz * 0.2, ez = L.z0 - 3, n = Math.max(2, Math.ceil(Math.hypot(ex - ax, ez - az)));
      let okp = true;
      for (let i = 0; i <= n && okp; i++) { const x = ax + (ex - ax) * i / n, z = az + (ez - az) * i / n; okp = clear(x, z, 0.3, 0.3, 0.4) && !(Math.abs(x - gx) < hx + 0.15 && Math.abs(z - gz) < hz + 0.15); }
      if (okp) { end = [sx, sz, ox, oz, ax, az, ex, ez, n]; break find; }
    }
    if (end) {
      const [sx, sz, ox, oz, ax, az, ex, ez, n] = end, pts = [[sx - ox * 0.05, top - 0.12, sz - oz * 0.05]];
      for (let i = 0; i <= n; i++) { const x = ax + (ex - ax) * i / n, z = az + (ez - az) * i / n; pts.push([x, swampGround(x, z) + 0.07, z]); }
      const ge = swampGround(ex, ez); pts.push([ex, ge - 0.6, ez + 0.05]);
      for (let i = 0; i + 1 < pts.length; i++) B.oRust.bar(pts[i], pts[i + 1], 0.06);
      B.oRust.box(ex - 0.26, ex + 0.26, ge - 0.15, ge + 0.38, ez - 0.26, ez + 0.26);
      this._box(ex - 0.26, ex + 0.26, ge - 0.2, ge + 0.38, ez - 0.26, ez + 0.26);
      for (let i = 1; i < pts.length; i += 2) this._sw.keepOut(pts[i][0], pts[i][2], 1.1);
      this._line = { from: [ax, az], to: [ex, ez] };
    } else console.warn("swamp lab: no free way for the generator's line; the generator still works");
    this._sw.keepOut(gx, gz, Math.hypot(hx, hz) + 1.5);
  }

  // ---------------------------------------------------------------- one mesh per material and group; the lamps' lights
  _finish() {
    const M = this._M, B = this._B, O = this._out, I = this._in;
    const spec = { conc: [M.conc, O, true], oRust: [M.rust, O], oMoss: [M.moss, O], oAtlas: [M.atlas, O], oLamp: [M.lamp, O],
      floor: [M.floor, I], wall: [M.wall, I], iRust: [M.rust, I], dark: [M.dark, I], iMoss: [M.moss, I], lamp: [M.lamp, I],
      bad: [M.bad, I], glass: [M.glass, I], iAtlas: [M.atlas, I], screen: [M.screen, I] };
    this._meshes = {};
    for (const [k, [mat, grp, rec]] of Object.entries(spec)) {
      const b = B[k]; if (!b || !b.c) continue;
      const m = new THREE.Mesh(b.geo(), mat); m.name = "lab99_" + k; m.castShadow = false; m.receiveShadow = !!rec;
      if (k === "glass") m.renderOrder = 2;
      grp.add(m); m.updateMatrix(); m.matrixAutoUpdate = false; this._meshes[k] = m;
    }
    this._B = null;
    for (const [x, y, z] of this._lampPos || []) { const l = new THREE.PointLight(0xdfeaf0, 0, 15, 2); l.position.set(x, y, z); l.castShadow = false; I.add(l); this._lights.push(l); }
    O.updateMatrixWorld(true); I.updateMatrixWorld(true);
    I.visible = false;
  }

  // ---------------------------------------------------------------- the ground, the surface, the safety, under the roof
  floor(x, z, y) {
    if (!this._built) return null;
    const L = LB(), T = L.trench, yy = y ?? 0;
    if (x >= T.x0 && x <= T.x1 && z >= T.z0 && z <= T.z1) return L.floor;
    if (x >= L.x0 && x <= L.x1 && z >= L.z0 && z <= L.z1) return yy < this._ceil + 0.3 ? L.floor : null;
    const G = this._gen;
    if (G && Math.abs(x - G.x) <= G.hx && Math.abs(z - G.z) <= G.hz && yy >= G.top - 0.6) return G.top;
    return null;
  }
  surface(x, z, y) {
    if (!this._built) return null;
    const L = LB(), T = L.trench, yy = y ?? 0;
    if (x >= T.x0 && x <= T.x1 && z >= T.z0 && z <= T.z1 && yy < L.floor + 1.5) return "stone";
    if (x >= L.x0 && x <= L.x1 && z >= L.z0 && z <= L.z1 && yy < this._ceil + 0.3) return "stone";
    const G = this._gen;
    if (G && Math.abs(x - G.x) <= G.hx && Math.abs(z - G.z) <= G.hz && yy >= G.top - 0.3) return "stone";
    return null;
  }
  // in the rooms, under the hill (the cut is open to the sky: not safe)
  _inRooms(x, z, y) { const L = LB(); return x > L.x0 && x < L.x1 && z > L.z0 && z < L.z1 && (y ?? 0) < this._ceil + 0.3; }
  isSafe(x, z, y) { return this._built && this._inRooms(x, z, y); }
  // the bed's spot, so the blue portal counts it as one bed wherever you lie down on it
  bedSpot() { return this._bedXZ || null; }
  // how much of the swamp's chorus and rain the walls keep out (for swamp.js's sound mix)
  muffle(p) { return this._built ? 0.8 * this._inT(p) : 0; }
  // under the roof: the rooms and the passage through the door (no rain, no lightning)
  under(p) { if (!this._built || !p) return false; const L = LB(), x = p.pos.x, z = p.pos.z; return x > L.x0 - PX && x < L.x1 && z > L.z0 && z < L.z1 && p.pos.y < this._ceil + 0.3; }
  // how far "inside" the player is: 1 deep in the rooms or with the door shut; the open door lets the day in for a few metres
  _inT(p) {
    if (!this.under(p)) return 0;
    const x = p.pos.x, z = p.pos.z, L = LB(), d = Math.hypot(x - (L.x0 - PX), z - this._zc);
    const open = smooth(this._doorK);
    return 1 - open * (1 - smooth(d / 6));
  }
  envK(p, k) {
    if (!this._built) return null;
    const t = this._inT(p); this._envT = t;
    if (t <= 0.001) return null;
    const target = 1 - 0.38 * this._lit;
    return k + (target - k) * t;
  }
  // the fog and lights after the sky has been set for the frame (everything here is set fresh by world.updateEnv every frame)
  applyFog(scene) {
    const t = this._envT; if (!(t > 0.001)) return;
    const lit = this._lit, f = scene && scene.fog, Lt = this._w.lights;
    _c.copy(FOG_DARK).lerp(FOG_LIT, lit);
    if (f) {
      if (f.color) f.color.lerp(_c, t);
      const nearT = 0.8 + 7.2 * lit, farT = 12 + 43 * lit;
      f.near += (nearT - f.near) * t; f.far += (farT - f.far) * t;
    }
    if (scene && scene.background && scene.background.isColor) scene.background.lerp(_c, t);
    if (Lt && Lt.sun) Lt.sun.intensity *= 1 - 0.92 * t;
    if (Lt && Lt.hemi) {
      Lt.hemi.intensity *= 1 - (0.82 - 0.58 * lit) * t;   /* update 99 fix: 76% of the sky light under the lit roof (was 68%) */
      if (lit > 0) { if (Lt.hemi.color) Lt.hemi.color.lerp(LAMP_SKY, 0.6 * lit * t); if (Lt.hemi.groundColor) Lt.hemi.groundColor.lerp(LAMP_GND, 0.6 * lit * t); }
    }
  }
  // the generator's hum: loud beside it, faint through the rooms' walls, nothing while it is off
  hum(p) {
    if (!this.power || !this._gen || !p) return 0;
    const dg = Math.hypot(p.pos.x - this._gen.x, p.pos.z - this._gen.z), near = Math.max(0, 1 - dg / 42);
    return Math.max(near * near, this._inRooms(p.pos.x, p.pos.z, p.pos.y) ? 0.14 : 0) * this._startK;
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    if (!this._built) return;
    const g = this._g, p = g && g.player; if (!p) return;
    this._t += dt;
    const L = LB(), far = Math.hypot(p.pos.x - (L.trench.x0 + L.x1) / 2, p.pos.z - this._zc);
    // the door slides (even unseen, so a save never finds it half way)
    const want = this.doorOpen ? 1 : 0;
    if (this._doorK !== want) {
      this._doorK = want > this._doorK ? Math.min(1, this._doorK + dt / 1.4) : Math.max(0, this._doorK - dt / 1.4);
      this._placeLeaf(); this._setDoorBox();
    }
    // the power: the start-up (lamps that catch, drop and catch again), then steady
    if (this.power) {
      if (this._startT >= 0) { const s = (this._t - this._startT) / 3.5; this._startK = clamp01(s * 1.4); if (s >= 1) this._startT = -1; }
      else this._startK = 1;
    } else this._startK = 0;
    this._lit = 1;   /* update 99 fix: the lamps burn from the start, by day and by night (the lab was pitch black until the generator ran); the generator powers the cold store and the archive computer */
    if (far > 160) { if (this._out.visible) { this._out.visible = false; this._in.visible = false; } return; }
    this._out.visible = true;
    const inside = this._inRooms(p.pos.x, p.pos.z, p.pos.y);
    const showIn = far < 75 && (this.under(p) || this._doorK > 0.004);
    this._in.visible = showIn;
    // the lamps: the strips glow with the power; the hanging one stutters; the lights follow
    const M = this._M;
    M.lamp.emissiveIntensity = 1.7 * this._lit;
    if (this._lit > 0) { this._badT -= dt; if (this._badT <= 0) { this._badK = Math.random() < 0.7 ? 0.6 + Math.random() * 0.5 : 0.04; this._badT = 0.04 + Math.random() * (this._badK < 0.1 ? 0.12 : 0.9); } M.bad.emissiveIntensity = 1.6 * this._lit * this._badK; }
    else M.bad.emissiveIntensity = 0;
    const li = showIn ? 20 * this._lit : 0;   /* update 99 fix: brighter (was 16) */
    for (let i = 0; i < this._lights.length; i++) this._lights[i].intensity = i === 1 ? li * (0.8 + 0.2 * this._badK) : li;
    this._paintScreen();
    // the generator shivers while it runs
    if (this._genObj && this._genBase) {
      const run = this.power && far < 120 ? 0.006 * this._startK : 0;
      this._genObj.position.set(this._genBase.x + (Math.random() - 0.5) * run, this._genBase.y + (Math.random() - 0.5) * run * 0.5, this._genBase.z + (Math.random() - 0.5) * run);
    }
    // entering: in the dark the place says so; with power, that nothing gets in
    if (inside && !this._wasIn) {
      if (this._t - this._safeAt > 90) { this._safeAt = this._t; this._sw.toast((STR.swamp && STR.swamp.labSafe) || ""); }   /* update 99 fix: lit from the start, so no "pitch dark" line */
    }
    this._wasIn = inside;
  }
  // ---------------------------------------------------------------- the prompts (only near the lab or the generator)
  interact(consider, p) {
    if (!this._built || !p) return;
    const L = LB(), A = this._acts, S = STR.swamp || {}, P = S.plaque || {}, N = S.notes || {}, I = STR.interact, g = this._g, F = L.floor;
    const px = p.pos.x, pz = p.pos.z, G = this._gen;
    const nearLab = px > L.trench.x0 - 6 && px < L.x1 + 4 && pz > L.z0 - 4 && pz < L.z1 + 4 && p.pos.y < this._ceil + 2;
    const nearGen = G && Math.abs(px - G.x) < 9 && Math.abs(pz - G.z) < 9;
    if (nearGen) {
      const a = A.gen, q = A.genPlaque;
      if (!this.power) consider(a.x, a.z, a.y, `${S.generatorPull} [${I}]`, () => this._pull());
      else consider(a.x, a.z, a.y, S.generatorRuns, () => this._sw.toast(S.generatorRuns));
      consider(q.x, q.z, q.y, `${S.readPlaque} [${I}]`, () => this._sw.toast(P.generator), null, 0.5);
    }
    if (!nearLab) return;
    // the hill door, from either side, and its plaque
    const PF = L.x0 - PX, lab = `${this.doorOpen ? S.labClose : S.labOpen} [${I}]`, door = () => this._toggleDoor();
    consider(PF - 0.45, this._zc, F + 1.0, lab, door);
    consider(L.x0 + WT + 0.45, this._zc, F + 1.0, lab, door);
    const pd = this._plaqueDoor; if (pd) consider(pd.x, pd.z, pd.y, `${S.readPlaque} [${I}]`, () => this._sw.toast(P.labDoor), null, 0.5);
    if (!A.bed) return;
    // inside: the bed and its card, the two chests, the cold store and its note, the computer and the sealed drawer
    // update 100: only what you can reach WITHOUT a wall between you and it (the chest was opened from the sleeping room, through the wall)
    const at = (a, label, fn) => { if (a && this._reach(px, pz, a.x, a.z)) consider(a.x, a.z, a.y, label, fn); };
    at(A.bed, `${S.bed} [${I}]`, () => g.trySleep());
    at(A.card, `${S.readCard} [${I}]`, () => this._read(S.cardTitle || "Card", [N.beds]));
    at(A.chestA, `${STR.openChest} [${I}]`, () => g.openStorage(this.chestA, S.chestTitle));
    at(A.chestB, `${STR.openChest} [${I}]`, () => g.openStorage(this.chestB, S.chestTitle));
    at(A.fridge, `${S.fridgeOpen} [${I}]`, () => this._fridge());
    at(A.note, `${S.readNote} [${I}]`, () => this._read(S.noteTitle || "Note", [N.fridge]));
    at(A.computer, `${S.useComputer} [${I}]`, () => this._computer());
    at(A.drawer, `${this.drawer ? (S.readNotebook || "Read the notebook") : S.openDrawer} [${I}]`, () => this._openDrawer());
  }
  // update 100: is the straight line from where you stand to a thing free of the lab's walls? (the outer walls, and the three
  // inner walls less their doorways; the broken window is a wall to a hand)
  _reach(px, pz, x, z) {
    const R = this._R, D = this._doors; if (!R || !D) return true;
    if (px < R.X0 || px > R.X1 || pz < R.Z0 || pz > R.Z1) return false;   // you stand outside the rooms
    const gap = (v, list) => list.some(([a, b]) => v > a + 0.05 && v < b - 0.05);
    const crossZ = (zw, x0, x1, doors) => { if ((pz - zw) * (z - zw) >= 0) return false; const xi = px + (x - px) * ((zw - pz) / (z - pz)); return xi >= x0 && xi <= x1 && !gap(xi, doors); };
    const crossX = (xw, z0, z1, doors) => { if ((px - xw) * (x - xw) >= 0) return false; const zi = pz + (z - pz) * ((xw - px) / (x - px)); return zi >= z0 && zi <= z1 && !gap(zi, doors); };
    if (crossZ(R.zW1, R.X0, R.X1, D.w1)) return false;        // the hall and the lab | the sleeping room and the store
    if (crossX(R.xW2, R.Z0, R.zW1, [])) return false;         // the sleeping room | the store
    if (crossX(R.xW3, R.zW1, R.Z1, D.w3)) return false;       // the hall | the lab
    return true;
  }

  _toggleDoor() {
    const g = this._g, p = g.player, L = LB(), PF = L.x0 - PX;
    // never shut it on someone standing in the doorway
    if (this.doorOpen && p && p.pos.x > PF - 0.15 && p.pos.x < PF + 0.9 && Math.abs(p.pos.z - this._zc) < DW / 2 + 0.1) { if (g.audio) g.audio.sDeny(); return; }
    this.doorOpen = !this.doorOpen;
    if (g.audio) g.audio.sChest();
    this._setDoorBox();
  }
  // the reserve line: once pulled, the generator runs for good
  _pull() {
    if (this.power) return;
    const g = this._g, S = STR.swamp || {};
    this.power = true; this._startT = this._t; this._flT = 0; this._flOn = 0;
    if (g.audio) g.audio.play("generator", { vol: 0.95 });
    this._sw.toast(S.generatorStart);
  }
  // the cold store: one bottle a day, and only with power
  _fridge() {
    const g = this._g, p = g.player, S = STR.swamp || {};
    if (!this.power) { this._sw.toast(S.fridgeDead); if (g.audio) g.audio.sDeny(); return; }
    if (this.wineDay === g.dayNum) { this._sw.toast(S.fridgeEmpty); if (g.audio) g.audio.sDeny(); return; }
    if (!p.inv.add("wine", 1)) { this._sw.toast(STR.inventoryFull); return; }
    this.wineDay = g.dayNum;
    if (g.audio) g.audio.sChest();
    this._sw.toast(S.fridgeWine);
    g.ui.renderHotbar(p.inv);
  }
  _openDrawer() {
    const S = STR.swamp || {}, N = S.notes || {};
    if (!this.drawer) { this.drawer = true; if (this._g.audio) this._g.audio.sChest(); }
    this._read(S.notebookTitle || "Notebook", N.notebook || []);
  }
  _read(title, lines) {
    const g = this._g; if (g.audio && g.audio.sPickup) g.audio.sPickup();
    g.npcPanel(esc(title), (Array.isArray(lines) ? lines : [lines]).map((l) => esc(l)));
  }

  // ---------------------------------------------------------------- the archive computer
  _computer() {
    const g = this._g, C = (STR.swamp && STR.swamp.computer) || {};
    if (!this.power) { this._sw.toast(C.dead); if (g.audio) g.audio.sDeny(); return; }
    this._compList();
  }
  // the drives it can play: those read before and those you carry
  _known() {
    const inv = this._g.player && this._g.player.inv, out = [];
    for (let n = 1; n <= 5; n++) if (this.drives.includes(n) || (inv && inv.has("data_drive_" + n))) out.push(n);
    return out;
  }
  _label(n) {
    const S = STR.swamp || {}, C = S.computer || {}, d = (S.drives || []).find((q) => q.n === n) || {};
    return String(C.label || "%n").replace("%n", n).replace("%t", d.topic || "").replace("%w", d.who || "");
  }
  _compList() {
    const g = this._g, C = (STR.swamp && STR.swamp.computer) || {}, list = this._known();
    const btns = list.map((n) => ["swc_d" + n, esc(this._label(n))]);
    if (g.audio && g.audio.voiceSrc) btns.push(["swc_stop", esc(C.stop)]);
    const panel = g.npcPanel(esc(C.title), [esc(list.length ? C.insert : C.none)], btns);
    for (const n of list) { const b = panel.querySelector("#swc_d" + n); if (b) b.addEventListener("click", () => this._play(n)); }
    const st = panel.querySelector("#swc_stop"); if (st) st.addEventListener("click", () => { if (g.audio) g.audio.stopVoice(); this._compList(); });
  }
  // a drive goes into the archive (out of your pack) and stays there to be played again
  _play(n) {
    const g = this._g, S = STR.swamp || {}, C = S.computer || {}, d = (S.drives || []).find((q) => q.n === n) || {}, inv = g.player.inv;
    if (!this.drives.includes(n)) {
      if (inv && inv.has("data_drive_" + n)) { inv.remove("data_drive_" + n, 1); g.ui.renderHotbar(inv); }
      this.drives.push(n); this.drives.sort((a, b) => a - b);
    }
    if (g.audio) g.audio.voice(d.voice || "drive" + n);
    const panel = g.npcPanel(esc(this._label(n)), [`<i>${esc(C.playing)}</i>`, esc(d.text || "")], [["swc_play", esc(C.play)], ["swc_stop", esc(C.stop)]]);
    const pl = panel.querySelector("#swc_play"); if (pl) pl.addEventListener("click", () => this._play(n));
    const st = panel.querySelector("#swc_stop"); if (st) st.addEventListener("click", () => { if (g.audio) g.audio.stopVoice(); this._compList(); });
  }

  // ---------------------------------------------------------------- after a save is read: the machinery follows the saved state
  afterLoad() {
    this.drives = [...new Set((Array.isArray(this.drives) ? this.drives : []).map(Number).filter((n) => n >= 1 && n <= 5 && Math.floor(n) === n))].sort((a, b) => a - b);
    if (typeof this.wineDay !== "number" || !isFinite(this.wineDay)) this.wineDay = -1;
    this.power = !!this.power; this.doorOpen = !!this.doorOpen; this.drawer = !!this.drawer;
    for (const k of ["chestA", "chestB"]) if (!(this[k] instanceof Inventory)) { const o = this[k]; this[k] = new Inventory(CFG.storageSlots, CFG.storageStackMax); if (o && Array.isArray(o.slots)) this[k].slots = o.slots; }
    this._startT = -1; this._startK = this.power ? 1 : 0; this._lit = 1;
    this._doorK = this.doorOpen ? 1 : 0; this._placeLeaf(); this._setDoorBox();
    const p = this._g && this._g.player; this._wasIn = !!(p && this._inRooms(p.pos.x, p.pos.z, p.pos.y));
    this._paintScreen();
  }
}

// the notes and labels go into the panel as HTML: keep them text
function esc(s) { return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
