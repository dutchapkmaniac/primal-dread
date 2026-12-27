// update 104 (prompt 42): THE GREEN MOUNTAINS - the north-west corner, behind the line Jordi drew on the map.
// This module draws their ground (grass, rock, snow), the lake, the stream, the pines, the meadow flowers and the loose rock,
// and owns what is found there: Sanne's first camp, two climbs for the climbing anchors, three chests, the high mine with its
// Ectrecial crystal, and the top where the Purple Portal stands. The shape itself is mountain_shape.js (pure maths).
// RULES it keeps: nothing that stood before moves (the forest's trees are drawn as pines on their own spots; what lay on the
// old ground is set onto the new ground in y only, in applyEdge104); every new thing is placed with the mountains' own dice;
// machinery fields start with "_" so the save skips them.
import * as THREE from "three";
import { CFG } from "./config.js?v=111";
import { STR } from "../strings.js?v=111";
import { mulberry32 } from "./rng.js?v=111";
import { initHighland, setHighOn, highOn, highShape, inHighland, highWall } from "./highland_zone.js?v=111";
import { along, fbm } from "./mountain_shape.js?v=111";

const HL = () => CFG.highlands;
const TAU = Math.PI * 2;
const sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// several small shapes welded into one (position, normal, uv, colour) - one draw call per instanced set
function weld(parts) {
  const pos = [], nor = [], uv = [], col = [], v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const [g0, m, c] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0; nm.getNormalMatrix(m);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); const local = v.clone(); v.applyMatrix4(m); pos.push(v.x, v.y, v.z);
      n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(n.x, n.y, n.z);
      uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      if (c) { const cc = typeof c === "function" ? c(local, v) : c; col.push(cc[0], cc[1], cc[2]); }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (col.length) out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere(); return out;
}
// a spruce one metre tall (the instance gives it its height): a bare foot of trunk, then whorls of hanging boughs - each whorl a
// ragged star (long boughs and short ones in turn, every tip its own length and droop), dark at the stem and lighter at the tips.
// One sheet per whorl, seen from both sides (the material is double-sided), so a tree is about 190 triangles.
function pineGeo(variant) {
  const parts = [], bark = lin(0x3d2c20), lo = lin(variant ? 0x10261a : 0x14291a), hi = lin(variant ? 0x3d6b3c : 0x47703a), I = new THREE.Matrix4();
  parts.push([new THREE.CylinderGeometry(0.012, 0.026, 0.42, 5, 1, true).translate(0, 0.21, 0), I, bark]);
  const whorls = variant ? 12 : 11, y0 = variant ? 0.24 : 0.19, R = variant ? 0.16 : 0.2, N = 8;
  for (let i = 0; i < whorls; i++) {
    const t = i / (whorls - 1), r = R * Math.pow(1 - t, 0.82) + 0.012, top = y0 + t * (1 - y0 - 0.1) + 0.075 + (1 - t) * 0.03, drop = 0.06 + (1 - t) * 0.045, turn = i * 0.83 + variant * 1.7;
    const P = [], C = [], rim = [];
    for (let k = 0; k < N * 2; k++) {
      const long = k % 2 === 0, a = turn + k / (N * 2) * TAU + (hash(k + 1, i * 3 + variant * 17) - 0.5) * 0.22, rr = r * (long ? 0.86 + hash(k + 5, i * 11 + variant) * 0.3 : 0.5 + hash(k + 9, i * 7) * 0.16);
      rim.push([Math.cos(a) * rr, top - drop * (long ? 1 + hash(k, i + 40) * 0.5 : 0.62), Math.sin(a) * rr, long ? 1 : 0.42]);
    }
    for (let k = 0; k < N * 2; k++) { const a = rim[k], b = rim[(k + 1) % (N * 2)];
      P.push(0, top, 0, b[0], b[1], b[2], a[0], a[1], a[2]);
      for (const u of [0, b[3], a[3]]) { const q = u * (0.72 + t * 0.28); C.push(lo[0] + (hi[0] - lo[0]) * q, lo[1] + (hi[1] - lo[1]) * q, lo[2] + (hi[2] - lo[2]) * q); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
    let n = 0; parts.push([g, I, () => { const c = [C[n * 3], C[n * 3 + 1], C[n * 3 + 2]]; n++; return c; }]);
  }
  { const g = new THREE.ConeGeometry(0.02, 0.1, 5, 1, true).translate(0, 0.95, 0); parts.push([g, I, hi]); }   /* the leader at the very top */
  return weld(parts);
}
// clear water: a blue sheet with pale streaks of light (drawn once per use, so the lake and the stream each move their own)
function waterTex() {
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
  x.fillStyle = "#3f88b0"; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 70; i++) { const px = hash(i, 3) * 128, py = hash(i, 7) * 128, l = 10 + hash(i, 11) * 26, wv = 1 + hash(i, 13) * 2.2; x.fillStyle = i % 3 ? "rgba(190,232,244,0.2)" : "rgba(22,70,104,0.22)";
    for (const [ox, oy] of [[0, 0], [128, 0], [-128, 0], [0, 128], [0, -128]]) { x.beginPath(); x.ellipse(px + ox, py + oy, wv, l, 0, 0, TAU); x.fill(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
// a boulder one metre across: a lumpy ball, flat-shaded
function rockGeo(seed) {
  const g = new THREE.IcosahedronGeometry(0.5, 1), P = g.attributes.position, v = new THREE.Vector3();
  for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k); const q = 1 + (hash(Math.round(v.x * 40) + seed, Math.round(v.y * 40) + Math.round(v.z * 40) * 3) - 0.5) * 0.5; v.multiplyScalar(q); v.y *= 0.72; P.setXYZ(k, v.x, v.y, v.z); }
  const out = g.toNonIndexed(); out.computeVertexNormals(); out.computeBoundingSphere(); return out;
}
// a cluster of crystal shards: six-sided columns with a point, leaning apart
function crystalGeo() {
  const parts = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const shards = [[0, 0, 0.16, 1.05, 0, 0], [0.2, 0.05, 0.11, 0.72, 0.42, 0.3], [-0.19, 0.08, 0.1, 0.66, -0.4, 1.4], [0.04, -0.2, 0.09, 0.56, 0.5, 2.6], [-0.08, 0.2, 0.08, 0.48, -0.52, 4.0], [0.24, -0.14, 0.06, 0.36, 0.7, 5.1], [-0.25, -0.1, 0.06, 0.34, -0.66, 3.2]];
  for (const [x, z, r, h, tilt, yaw] of shards) {
    q.setFromEuler(e.set(tilt * Math.cos(yaw), yaw, tilt * Math.sin(yaw)));
    m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(1, 1, 1));
    parts.push([new THREE.CylinderGeometry(r * 0.92, r, h * 0.72, 6, 1, true).translate(0, h * 0.36, 0), m.clone(), null]);
    parts.push([new THREE.ConeGeometry(r * 0.92, h * 0.28, 6, 1, true).translate(0, h * 0.86, 0), m.clone(), null]);
  }
  const out = weld(parts); out.computeVertexNormals(); return out;
}

export class Highlands {
  constructor(game) {
    this.g = game; this.w = game.world; this.scene = game.scene; this.assets = game.assets;
    // ---- progress (saved) ----
    this.crystalsMined = 0;        // how many Ectrecial crystals you have ever mined (the Purple Portal counts these)
    this.minedNodes = [];          // which of the mine's crystals are gone
    this.notesRead = { camp1: false, mine: false };
    // ---- machinery ----
    this._t = 0; this._fires = []; this._crystals = []; this._climbs = []; this._carry = []; this._mining = null; this._stream = [];
  }

  // ---------------------------------------------------------------- the build (before the renderer compiles)
  build() {
    const w = this.w, t0 = performance.now();
    this._G = initHighland((ix, iz) => w.hill.at(ix, iz));
    this._S = highShape();
    this._rng = mulberry32((CFG.seed ^ 0x68a104) >>> 0);
    w.highZone = this; w.highWall = highWall; w.highK = 0;
    const M = HL(), S = this._S;
    this._waterY = M.lake.y - 0.05;
    this._camp = S.flat("camp1"); this._mineF = { ...S.flat("mine"), r: S.flat("mine").r - 5 };   /* the ground is laid on a 5 m grid: the level part is that much smaller than the cut */ this._ledge = S.flat("ledge"); this._top = S.flat("summit");
    this.summitPortal = { x: this._top.x, z: this._top.z, y: this._top.y, yaw: Math.atan2(-this._top.x, -this._top.z) };
    this.buildStreamLine();
    this.buildGround();
    this.buildWater();
    this.buildTrees();
    this.buildMeadow();
    this.buildRocks();
    this.buildCamp();
    this.buildClimbs();
    this.buildMine();
    this.buildChests();
    this.addPlaces();
    this._map = this.bakeMap();
    this._buildMs = Math.round(performance.now() - t0);
  }
  gy(x, z) { return this._G.at(x, z); }
  tex(id) { const t = this.assets.tex && this.assets.tex[id]; if (!t) return null; const c = t.clone(); c.wrapS = c.wrapT = THREE.RepeatWrapping; c.needsUpdate = true; return c; }
  trailDist(x, z) { return this._S.trailDist(x, z); }
  streamDist(x, z) { let d = Infinity; const L = this._stream; for (let i = 0; i < L.length; i += 3) { const q = Math.hypot(x - L[i][0], z - L[i][1]); if (q < d) d = q; } return d; }
  // a spot where nothing may be planted or dropped: the water, the ways, the set places
  kept(x, z, pad = 0) {
    const M = HL(), K = M.lake;
    if (Math.abs(x - K.x) < K.r * 1.5 + pad && this._S.lakeD(x, z) < K.r + 3.5 + pad) return true;
    if (this.streamDist(x, z) < 3.2 + pad) return true;
    if (this.trailDist(x, z) < M.trailW * 0.7 + pad) return true;
    for (const f of this._S.flats) if (!f.id.startsWith("apple") && Math.hypot(x - f.x, z - f.z) < f.r + 1.5 + pad) return true;
    for (const c of M.climbs) if (Math.hypot(x - c.foot[0], z - c.foot[1]) < 4 + pad) return true;
    for (const c of M.chests) if (Math.hypot(x - c.x, z - c.z) < 3 + pad) return true;
    return false;
  }

  // the stream's bed: down the valley from the lake's outlet to the gap, with a slow bend in it
  buildStreamLine() {
    const V = HL().valley.pts, out = [];
    let run = 0;
    for (let i = 0; i < V.length - 2; i++) {   // the last stretch lies outside the line: the water sinks into the forest floor before it
      const [ax, az] = V[i], [bx, bz] = V[i + 1], L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L, nz = (bx - ax) / L;
      for (let d = 0; d < L; d += 1.5) { const t = d / L, off = Math.sin((run + d) / 21) * 3.2 + Math.sin((run + d) / 7.5) * 0.8; out.push([ax + (bx - ax) * t + nx * off, az + (bz - az) * t + nz * off, run + d]); }
      run += L;
    }
    this._stream = out;
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, z] of out) { a = Math.min(a, x); b = Math.min(b, z); c = Math.max(c, x); d = Math.max(d, z); } this._streamBox = [a - 3, b - 3, c + 3, d + 3];
  }

  // ---------------------------------------------------------------- the ground: one mesh per 200 m, the forest's own grass, rock where it is steep or high, snow on the tops
  buildGround() {
    const w = this.w, G = this._G, M = HL(), S = this._S, s = G.s, CH = 40, K = M.lake;
    const gm = w.grassMat, mat = new THREE.MeshStandardMaterial({ map: gm ? gm.map : null, color: gm ? gm.color.clone() : new THREE.Color(0x4f6a3c), roughness: 1, metalness: 0 });
    const rockT = this.tex("t_rock") || this.tex("t_darkcliff"), dirtT = this.tex("t_gravel") || this.tex("t_campdirt") || rockT;
    if (mat.map && rockT) {
      this._hlFog = { value: 0 };
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { hlFogFar: this._hlFog, hlRock: { value: rockT }, hlDirt: { value: dirtT }, hlRockY: { value: M.rockY }, hlSnowY: { value: M.snowY }, hlLake: { value: new THREE.Vector4(K.x, K.z, K.r, this._waterY) } });
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float hlFogFar;\nattribute float tr;\nattribute float sl;\nvarying float vHlTr;\nvarying float vHlSl;\nvarying vec3 vHlW;\nvarying vec3 vHlN;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvHlTr = tr; vHlSl = sl; vHlW = (modelMatrix * vec4(position, 1.0)).xyz; vHlN = normal;")
          .replace("#include <project_vertex>", "#include <project_vertex>\n{ float hlA = -projectionMatrix[2][2], hlB = -projectionMatrix[3][2], hlF = hlB / max(hlA - 1.0, 1e-7), hlD = gl_Position.w, hlD0 = hlFogFar > 1.0 ? min(hlFogFar * 0.93, hlF * 0.9) : hlF * 0.9;\n  if (hlD > hlD0) { float hlZ0 = hlA - hlB / hlD0; gl_Position.z = mix(hlZ0, 0.99999, clamp((hlD - hlD0) / max(1700.0 - hlD0, 1.0), 0.0, 1.0)) * hlD; } }");   /* the mountains are seen from far off: their ground alone is never cut away by the view's far end (everything else still is, so nothing more is drawn) */
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
uniform sampler2D hlRock; uniform sampler2D hlDirt; uniform float hlRockY; uniform float hlSnowY; uniform vec4 hlLake;
varying float vHlTr; varying float vHlSl; varying vec3 vHlW; varying vec3 vHlN;
float hlH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hlN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hlH(i), hlH(i + vec2(1.0, 0.0)), f.x), mix(hlH(i + vec2(0.0, 1.0)), hlH(i + vec2(1.0, 1.0)), f.x), f.y); }`)
          .replace("#include <map_fragment>", `#include <map_fragment>
vec3 hlNn = normalize(vHlN);
float hln = hlN(vHlW.xz * 0.045) * 0.55 + hlN(vHlW.xz * 0.19) * 0.3 + hlN(vHlW.xz * 0.83) * 0.15;
vec3 hlG = diffuseColor.rgb * mix(vec3(0.98, 1.3, 0.8), vec3(1.06, 1.5, 0.76), smoothstep(0.38, 0.72, hln)) * mix(0.84, 1.0, smoothstep(0.6, 0.95, hlNn.y));   // alpine green, fresher in patches, a shade deeper on a mountain side
float hlSt = 1.0 - smoothstep(0.36, 0.5, hlNn.y);   // only a real rock face is bare: the mountain sides stay green
vec3 hlBw = abs(hlNn); hlBw = hlBw * hlBw; hlBw /= (hlBw.x + hlBw.y + hlBw.z);   // the rock picture laid on from three sides: no smear down a face
vec3 hlR = texture2D(hlRock, vHlW.zy / 9.0).rgb * hlBw.x + texture2D(hlRock, vHlW.xz / 8.0).rgb * hlBw.y + texture2D(hlRock, vHlW.xy / 9.0).rgb * hlBw.z;
float hlL = dot(hlR, vec3(0.3, 0.55, 0.15));
hlR = mix(vec3(hlL), hlR, 0.35) * vec3(0.98, 1.0, 1.04) * mix(0.78, 1.16, hln);   // grey, streaked
float hlHi = smoothstep(vHlSl - 14.0, vHlSl - 4.0, vHlW.y + (hln - 0.5) * 12.0);   // the strip of bare rock under the snow
vec3 hlC = mix(hlG, hlR, max(hlSt, hlHi));
vec3 hlD = texture2D(hlDirt, vHlW.xz / 3.5).rgb;
hlC = mix(hlC, mix(hlD * vec3(0.84, 0.74, 0.6), hlR, hlHi), smoothstep(0.3, 0.75, vHlTr + (hln - 0.5) * 0.35) * (1.0 - hlSt));   // the worn way
float hlA = atan(vHlW.z - hlLake.y, vHlW.x - hlLake.x);
float hlLd = distance(vHlW.xz, hlLake.xy) / (1.0 + 0.2 * sin(3.0 * hlA + 1.3) + 0.11 * sin(5.0 * hlA + 0.4) + 0.05 * sin(9.0 * hlA + 2.2));   // the shore swings in and out (mountain_shape.js: lakeF)
float hlShore = (1.0 - smoothstep(hlLake.z + 1.0, hlLake.z + 7.0, hlLd)) * (1.0 - smoothstep(hlLake.w + 0.25, hlLake.w + 1.1, vHlW.y));
hlC = mix(hlC, hlD * vec3(0.8, 0.8, 0.78), hlShore);   // pebbles round the lake
hlC *= mix(1.0, 0.5, hlShore * smoothstep(hlLake.w, hlLake.w - 2.0, vHlW.y));   // the bed, darker the deeper
float hlSn = smoothstep(vHlSl - 5.0, vHlSl + 6.0, vHlW.y + (hln - 0.5) * 18.0) * smoothstep(0.2, 0.45, hlNn.y + 0.1);   // vHlSl: where this mountain's snow begins
hlC = mix(hlC, vec3(0.9, 0.93, 0.97), hlSn);
diffuseColor.rgb = hlC;`)
          .replace("#include <fog_fragment>", `#ifdef USE_FOG
float hlF = smoothstep(fogNear, fogFar, vFogDepth);
float hlCap = mix(1.0, 0.42 + 0.58 * smoothstep(fogFar, fogFar * 4.5, vFogDepth), smoothstep(30.0, 95.0, vHlW.y));   // haze lies low: the high rock and the snow stand out of it, far off
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(hlF, hlCap));
#endif`);
      };
      mat.customProgramCacheKey = () => "highground104g";
    }
    this._groundMat = mat; this._groundMeshes = [];
    const H = G.H, NX = G.nx, NZ = G.nz, hAt = (i, j) => H[Math.max(0, Math.min(NZ - 1, j)) * NX + Math.max(0, Math.min(NX - 1, i))];
    let cells = 0;
    for (let cj = 0; cj < NZ - 1; cj += CH) for (let ci = 0; ci < NX - 1; ci += CH) {
      const nx = Math.min(CH, NX - 1 - ci), nz = Math.min(CH, NZ - 1 - cj), W1 = nx + 1, idx = [];
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        if (!G.CELL[(cj + j) * NX + ci + i]) continue;
        const a = j * W1 + i, b = (j + 1) * W1 + i, c = (j + 1) * W1 + i + 1, d = j * W1 + i + 1;
        idx.push(a, b, d, b, c, d); cells++;
      }
      if (!idx.length) continue;
      const N = W1 * (nz + 1), pos = new Float32Array(N * 3), uv = new Float32Array(N * 2), nor = new Float32Array(N * 3), tr = new Float32Array(N), sl = new Float32Array(N);
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const k = j * W1 + i, gi = ci + i, gj = cj + j, x = (G.i0 + gi) * s, z = (G.j0 + gj) * s;
        pos[k * 3] = x; pos[k * 3 + 1] = hAt(gi, gj); pos[k * 3 + 2] = z; uv[k * 2] = x; uv[k * 2 + 1] = -z;
        const dx = hAt(gi - 1, gj) - hAt(gi + 1, gj), dz = hAt(gi, gj - 1) - hAt(gi, gj + 1), l = Math.hypot(dx, 2 * s, dz);
        nor[k * 3] = dx / l; nor[k * 3 + 1] = 2 * s / l; nor[k * 3 + 2] = dz / l;
        sl[k] = S.snowLook(x, z, pos[k * 3 + 1]);   /* update 107: white inside the Ice Shelf too */
        if (G.IN[gj * NX + gi]) { const td = this.trailDist(x, z), cd = Math.hypot(x - this._camp.x, z - this._camp.z); tr[k] = Math.max(1 - sm((td - M.trailW * 0.45) / 4.5), (1 - sm((cd - 5) / 6)) * 0.9, (1 - sm((Math.hypot(x - this._mineF.x, z - this._mineF.z) - 13) / 5)) * 0.85); }   /* worn ground: the ways, the camp, the mine's ledge */
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); geo.setAttribute("tr", new THREE.BufferAttribute(tr, 1)); geo.setAttribute("sl", new THREE.BufferAttribute(sl, 1));
      geo.setIndex(idx); geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.frustumCulled = false; this.scene.add(mesh); this._groundMeshes.push(mesh);
    }
    this._cells = cells;
  }

  // ---------------------------------------------------------------- the lake, the stream, the pool where it sinks away
  buildWater() {
    const M = HL(), K = M.lake;
    const wt = waterTex(); wt.repeat.set(5, 5);   /* clear mountain water: blue, with light on it */
    const lakeMat = new THREE.MeshStandardMaterial({ map: wt, color: 0xffffff, emissive: 0x0b2c40, emissiveIntensity: 0.55, transparent: true, opacity: 0.86, roughness: 0.14, metalness: 0.2 });
    // the water follows the shore's own line (a fan from the middle), a little under the bank all round
    const NS = 120, lp = new Float32Array((NS + 1) * 3), lu = new Float32Array((NS + 1) * 2), li = [];
    lp.set([K.x, this._waterY, K.z], 0); lu.set([0.5, 0.5], 0);
    for (let i = 0; i < NS; i++) { const a = i / NS * Math.PI * 2, R = (K.r + 3.2) * this._S.lakeF(a), x = Math.cos(a) * R, z = Math.sin(a) * R; lp.set([K.x + x, this._waterY, K.z + z], (i + 1) * 3); lu.set([0.5 + x / 110, 0.5 + z / 110], (i + 1) * 2); li.push(0, 1 + (i + 1) % NS, 1 + i); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(lp, 3)); lg.setAttribute("uv", new THREE.BufferAttribute(lu, 2)); lg.setIndex(li); lg.computeVertexNormals();
    const lake = new THREE.Mesh(lg, lakeMat); lake.renderOrder = 2; this.scene.add(lake);
    this._lakeTex = wt;
    // the stream: a ribbon on the valley's floor, its picture running downhill
    const L = this._stream, n = L.length, pos = new Float32Array(n * 6), uv = new Float32Array(n * 4), idx = [];
    for (let i = 0; i < n; i++) {
      const a = L[Math.max(0, i - 1)], b = L[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      const t = i / (n - 1), hw = (1.25 + 0.5 * Math.sin(L[i][2] / 13)) * Math.min(1, (1 - t) * 14) * Math.min(1, 0.5 + t * 6), [x, z] = L[i];
      const y = Math.max(this.gy(x, z), this.gy(x + nx * hw, z + nz * hw), this.gy(x - nx * hw, z - nz * hw)) + 0.06;
      pos.set([x + nx * hw, y, z + nz * hw, x - nx * hw, y, z - nz * hw], i * 6); uv.set([0, L[i][2] / 5, 1, L[i][2] / 5], i * 4);
      if (i < n - 1) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); sg.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); sg.setIndex(idx); sg.computeVertexNormals(); sg.computeBoundingSphere();
    const st = waterTex(); st.repeat.set(1, 0.6);
    const sMat = new THREE.MeshStandardMaterial({ map: st, color: 0xffffff, emissive: 0x0e3348, emissiveIntensity: 0.55, transparent: true, opacity: 0.8, roughness: 0.12, metalness: 0.08, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const stream = new THREE.Mesh(sg, sMat); stream.renderOrder = 2; this.scene.add(stream); this._streamTex = st;
    const end = L[n - 1], py = this.gy(end[0], end[1]) + 0.05, pool = new THREE.Mesh(new THREE.CircleGeometry(3.4, 20), lakeMat); pool.rotation.x = -Math.PI / 2; pool.position.set(end[0], py, end[1]); pool.renderOrder = 2; this.scene.add(pool);
  }

  // ---------------------------------------------------------------- the trees: the forest's own spots, drawn as pines. On rock, in the water, on a way or a set place, and above the tree line none stands.
  buildTrees() { this._G.useOld(true); try { this._buildTrees(); } finally { this._G.useOld(false); } }   /* update 106: the dice read the ground as it was before the later set places were cut */
  _buildTrees() {
    const w = this.w, G = this._G, M = HL(), S = this._S, all = [...(w.highTrees104 || [])], cut = new Set(), keep = [];
    for (const p of all) {
      const [x, z] = p, h = G.at(x, z), line = S.snowAt(x, z) * M.treeFrac + (fbm(x / 70, z / 70, 41) - 0.5) * 20;
      if (G.slopeAt(x, z) > 1.25 || h > line || this.kept(x, z) || Math.abs(x) > CFG.world.square + 30 || Math.abs(z) > CFG.world.square + 30) cut.add(p); else keep.push(p);
    }
    // the forests on the mountain sides: more pines, with dice of their own - thick in the woods, a few in the meadows, thinning to the tree line
    { const rnd = mulberry32((CFG.seed ^ 0x9e3104) >>> 0), B = S.bbox, cellOf = (x, z) => Math.floor(x / 5) * 4096 + Math.floor(z / 5), taken = new Map(); let n = 0, guard = 0;
      for (const p of keep) taken.set(cellOf(p[0], p[1]), p);
      const near = (x, z) => { for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const q = taken.get(cellOf(x + a * 5, z + c * 5)); if (q && Math.hypot(q[0] - x, q[1] - z) < 4.2) return true; } return false; };
      while (n < (M.pines || 0) && guard++ < 90000) {
        const x = B.x0 + rnd() * (B.x1 - B.x0), z = B.z0 + rnd() * (B.z1 - B.z0), sc = 0.7 + rnd() * 0.6, rot = rnd() * TAU, roll = rnd();
        if (!S.inside(x, z) || S.lineDist(x, z) < 5 || Math.abs(x) > CFG.world.square - 4 || Math.abs(z) > CFG.world.square - 4) continue;
        const h = G.at(x, z), line = S.snowAt(x, z) * M.treeFrac + (fbm(x / 70, z / 70, 41) - 0.5) * 20; if (h > line || G.slopeAt(x, z) > 1.25) continue;
        const wood = fbm(x / 85, z / 85, 77) > 0.5 ? 1 : 0.1, thin = 1 - sm((h - (line - 26)) / 26) * 0.75; if (roll > wood * thin) continue;
        if (this.kept(x, z, 1) || near(x, z)) continue;
        const p = [x, z, sc, rot]; keep.push(p); taken.set(cellOf(x, z), p); w.addTree(x, z, 0.38 * sc, "pine"); n++;
      }
      this._planted = n; }
    this._trees = { stood: all.length, cut: cut.size, pines: keep.length, planted: this._planted }; this._pineSet = new Set(keep);
    w.cutTreeSet(cut);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }), geos = [pineGeo(0), pineGeo(1)], CELL = 128, dummy = new THREE.Object3D(), col = new THREE.Color();
    for (let v = 0; v < 2; v++) {
      const cells = new Map();
      for (const p of keep) { if ((hash(p[0], p[1]) < 0.45 ? 1 : 0) !== v) continue; const k = Math.floor(p[0] / CELL) * 1000 + Math.floor(p[1] / CELL); let a = cells.get(k); if (!a) cells.set(k, (a = [])); a.push(p); }
      for (const arr of cells.values()) {
        const inst = new THREE.InstancedMesh(geos[v], mat, arr.length);
        arr.forEach(([x, z, sc, rot], i) => { const hgt = 14 * sc * (0.85 + hash(x + 5, z) * 0.4), wd = hgt * (0.92 + hash(x, z + 9) * 0.3);
          dummy.position.set(x, G.now(x, z) - 0.15, z); dummy.rotation.set(0, rot, 0); dummy.scale.set(wd, hgt, wd); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
          const q = 0.82 + hash(x + 1, z + 2) * 0.36; inst.setColorAt(i, col.setRGB(q, q * (0.96 + hash(x + 3, z) * 0.1), q * 0.94)); });
        inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.castShadow = true; inst.computeBoundingSphere(); this.scene.add(inst); (w.treeChunks ||= []).push(inst);
      }
    }
    this._pineTris = keep.length * Math.round(geos[0].attributes.position.count / 3);
  }

  // ---------------------------------------------------------------- flower meadows (for the eye only), with the mountains' own dice
  buildMeadow() { this._G.useOld(true); try { this._buildMeadow(); } finally { this._G.useOld(false); } }
  _buildMeadow() {
    const G = this._G, S = this._S, rng = this._rng, B = S.bbox, spots = [];
    let guard = 0;
    while (spots.length < 1500 && guard++ < 60000) {
      const x = B.x0 + rng() * (B.x1 - B.x0), z = B.z0 + rng() * (B.z1 - B.z0), sc = 0.7 + rng() * 0.7, yaw = rng() * Math.PI, kind = Math.floor(rng() * 4);
      if (!S.inside(x, z) || S.lineDist(x, z) < 6 || Math.abs(x) > CFG.world.square || Math.abs(z) > CFG.world.square) continue;
      const h = G.at(x, z); if (h > 84 || G.slopeAt(x, z) > 0.6 || this.kept(x, z)) continue;
      if (fbm(x / 34, z / 34, 77) < 0.56) continue;   // in patches
      spots.push([x, z, h, sc, yaw, kind]);
    }
    /* update 110: six new snowfields - the flowers that stood where it is white (or bare rock at the snow's rim) now are gone. After the dice: every other flower keeps its place */
    { const n0 = spots.length; for (let i = spots.length - 1; i >= 0; i--) { const x = spots[i][0], z = spots[i][1], h = G.now(x, z); if (S.iceK(x, z) > 0 && h > S.snowLook(x, z, h) - 14) spots.splice(i, 1); } this._flowersSnowed = n0 - spots.length; }
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64; const c = cv.getContext("2d");
    const cols = [["#f4f2ea", "#e8c84a"], ["#f0c832", "#b8860b"], ["#c88ae0", "#f0e060"], ["#e86a8a", "#f6e27a"]];
    for (let k = 0; k < 4; k++) { const ox = k * 64; c.strokeStyle = "#3f6a2e"; c.lineWidth = 2;
      for (const [fx, fh] of [[18, 44], [32, 54], [46, 38]]) { c.beginPath(); c.moveTo(ox + 32, 64); c.quadraticCurveTo(ox + (32 + fx) / 2, 64 - fh * 0.6, ox + fx, 64 - fh); c.stroke();
        c.fillStyle = cols[k][0]; for (let p = 0; p < 6; p++) { const a = p / 6 * TAU; c.beginPath(); c.arc(ox + fx + Math.cos(a) * 4, 64 - fh + Math.sin(a) * 4, 3.2, 0, TAU); c.fill(); }
        c.fillStyle = cols[k][1]; c.beginPath(); c.arc(ox + fx, 64 - fh, 2.4, 0, TAU); c.fill(); } }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 }), dummy = new THREE.Object3D();
    for (let k = 0; k < 4; k++) {
      const list = spots.filter((q) => q[5] === k); if (!list.length) continue;
      const g = new THREE.PlaneGeometry(0.62, 0.62); g.translate(0, 0.31, 0); const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setX(i, (k + U.getX(i)) / 4);
      const g2 = g.clone(); g2.rotateY(Math.PI / 2);
      for (const geo of [g, g2]) { const inst = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach(([x, z, h, sc, yaw], i) => { dummy.position.set(x, h - 0.02, z); dummy.rotation.set(0, yaw, 0); dummy.scale.setScalar(sc); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix); });
        inst.instanceMatrix.needsUpdate = true; inst.computeBoundingSphere(); this.scene.add(inst); (this.w.treeChunks ||= []).push(inst); }
    }
    this._flowers = spots.length; this._flowerSpots = spots;
  }

  // ---------------------------------------------------------------- loose rock: under the faces and on the high ground (the big ones are solid)
  buildRocks() { this._G.useOld(true); try { this._buildRocks(); } finally { this._G.useOld(false); } }
  _buildRocks() {
    const w = this.w, G = this._G, S = this._S, rng = this._rng, B = S.bbox, M = HL(), list = [];
    let guard = 0;
    while (list.length < 230 && guard++ < 40000) {
      const x = B.x0 + rng() * (B.x1 - B.x0), z = B.z0 + rng() * (B.z1 - B.z0), r = 0.5 + rng() * rng() * 2.6, yaw = rng() * TAU, tilt = (rng() - 0.5) * 0.5, kind = Math.floor(rng() * 3);
      if (!S.inside(x, z) || S.lineDist(x, z) < 25 || Math.abs(x) > CFG.world.square || Math.abs(z) > CFG.world.square) continue;
      const h = G.at(x, z), sl = G.slopeAt(x, z); if (G.steepAt(x, z) || this.kept(x, z, r)) continue;
      const nearFace = G.steepAt(x + 7, z) || G.steepAt(x - 7, z) || G.steepAt(x, z + 7) || G.steepAt(x, z - 7);
      if (!(nearFace || h > S.snowAt(x, z) - 34 || (sl > 0.4 && rng() < 0.5) || rng() < 0.04)) continue;
      list.push([x, z, h, r, yaw, tilt, kind]);
    }
    const mat = w.mat("t_rock", 1, 1, 0x80827f).clone(); mat.flatShading = true; mat.color.set(0xc9cbc8); mat.needsUpdate = true;
    const dummy = new THREE.Object3D();
    for (let k = 0; k < 3; k++) {
      const arr = list.filter((q) => q[6] === k); if (!arr.length) continue;
      const inst = new THREE.InstancedMesh(rockGeo(k * 13 + 1), mat, arr.length);
      arr.forEach(([x, z, h, r, yaw, tilt], i) => { dummy.position.set(x, G.now(x, z) + r * 0.12, z); dummy.rotation.set(tilt, yaw, tilt * 0.6); dummy.scale.set(r * 2, r * 1.7, r * 2.1); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix); });
      inst.instanceMatrix.needsUpdate = true; inst.castShadow = true; inst.receiveShadow = true; inst.computeBoundingSphere(); this.scene.add(inst); (w.treeChunks ||= []).push(inst);
    }
    for (const [x, z, h0, r] of list) if (r > 1.1) { const h = this._G.now(x, z); w.addTree(x, z, r * 0.82, "rock", h - 1, h + r * 1.6); }   /* solid where it lies now (a rock on re-cut ground came down with it) */
    this._rocks = list.length; this._rockSpots = list;
  }

  // one model, set on the mountains' ground
  place(id, x, z, yaw, mul = 1, y = null) {
    const a = this.assets.glb[id]; if (!a) return null;
    const m = a.model.clone(); m.position.set(x, y === null ? this.gy(x, z) : y, z); m.rotation.y = yaw; if (mul !== 1) m.scale.multiplyScalar(mul); this.scene.add(m); return m;
  }
  addFire(x, z, y) {
    const w = this.w, grp = new THREE.Group(); grp.position.set(x, y, z);
    const logMat = w.mat("t_bark", 1.2, 0.5, 0x4a3b28), stoneMat = new THREE.MeshStandardMaterial({ color: 0x8a8c88, roughness: 1, flatShading: true });
    for (let i = 0; i < 3; i++) { const log = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.7, 6), logMat); log.rotation.z = Math.PI / 2.3; log.rotation.y = (i / 3) * TAU; log.position.y = 0.08; grp.add(log); }
    for (let i = 0; i < 8; i++) { const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), stoneMat), a = i / 8 * TAU; st.position.set(Math.cos(a) * 0.52, 0.08, Math.sin(a) * 0.52); grp.add(st); }
    const fm = this.assets.flame ? new THREE.MeshBasicMaterial({ map: this.assets.flame, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }) : new THREE.MeshBasicMaterial({ color: 0xff8a30, transparent: true, opacity: 0.8 });
    const flames = []; for (let i = 0; i < 2; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.9), fm); f.position.y = 0.5; f.rotation.y = i * Math.PI / 2; grp.add(f); flames.push(f); }
    const light = new THREE.PointLight(0xff8a30, 3.2, 10, 1.8); light.position.y = 0.9; grp.add(light);
    this.scene.add(grp); const fire = { x, z, y, grp, flames, light, lit: true, temp: false, s: 1 }; this._fires.push(fire); (w.extraFires = w.extraFires || []).push(fire); return fire;
  }
  // a crate with a paper on it
  noteCrate(x, z, yaw) {
    const y = this.gy(x, z), cr = this.place("a_crates", x, z, yaw, 0.8, y);
    let top = y + 0.85; if (cr) { cr.updateMatrixWorld(true); top = new THREE.Box3().setFromObject(cr).max.y; } else { const b = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), this.w.mat("t_woodplank", 1, 1, 0x7a6448)); b.position.set(x, y + 0.4, z); b.rotation.y = yaw; this.scene.add(b); top = y + 0.8; }
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.25), new THREE.MeshStandardMaterial({ color: 0xd8cba6, roughness: 1 })); book.position.set(x, top + 0.03, z); book.rotation.y = yaw + 0.4; this.scene.add(book);
    this.w.addBox(x - 0.5, x + 0.5, y, top, z - 0.5, z + 0.5);
    return { x, z, y: top };
  }

  // ---------------------------------------------------------------- Sanne's first camp, on the grass where the stream leaves the mountains
  buildCamp() {
    const w = this.w, C = this._camp, gyAt = (x, z) => this.gy(x, z), y = gyAt(C.x, C.z), A = this.assets.glb, yaw = 0.6, rot = (lx, lz) => [C.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), C.z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
    const [tx, tz] = rot(-3.4, -2.2), tent = this.place("tent", tx, tz, yaw + 0.5, 1.25, gyAt(tx, tz) - 0.03);
    if (tent) w.addTree(tx, tz, 1.5, "camp", y - 1, y + 3);
    const [bx, bz] = rot(1.6, -2.6), by = gyAt(bx, bz);
    if (A.bedroll) { const m = A.bedroll.model.clone(); m.position.set(bx, by + 0.02, bz); m.rotation.y = yaw + 1.2; m.scale.multiplyScalar(1.15); this.scene.add(m); }
    else { const bag = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.22, 2.0), new THREE.MeshStandardMaterial({ color: 0x8a4a3a, roughness: 1 })); bag.position.set(bx, by + 0.11, bz); bag.rotation.y = yaw + 1.2; this.scene.add(bag); }
    w.beds.push({ x: bx, z: bz, y: by + 0.1, label: "sanne1" });
    this._campSafe = { x: (tx + bx) / 2, z: (tz + bz) / 2, r: 5.5, y };
    const [fx, fz] = rot(0.4, 1.4); this.addFire(fx, fz, gyAt(fx, fz));
    const [nx, nz] = rot(-2.2, 2.6); this._campNote = this.noteCrate(nx, nz, yaw + 0.3);
    { const [lx, lz] = rot(3.6, 0.8), y = gyAt(lx, lz), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6), w.mat("t_darkwood", 1, 3, 0x4a3320)); pole.position.set(lx, y + 1.3, lz); this.scene.add(pole);
      const lan = A.lantern; if (lan) { const m = lan.model.clone(); m.position.set(lx + 0.25, y + 2.2, lz); m.scale.multiplyScalar(0.8); this.scene.add(m); }
      const l = new THREE.PointLight(0xffc070, 1.8, 14, 1.8); l.position.set(lx + 0.25, y + 2.1, lz); this.scene.add(l); }
    // her pack and a coil of rope by the tent
    { const [px, pz] = rot(-1.6, -0.4), y = gyAt(px, pz), pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.6, 0.3), new THREE.MeshStandardMaterial({ color: 0xa8502e, roughness: 1 })); pack.position.set(px, y + 0.3, pz); pack.rotation.set(0.12, yaw + 0.8, 0); this.scene.add(pack);
      const rope = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 6, 14), new THREE.MeshStandardMaterial({ color: 0xc9b98a, roughness: 1 })); rope.position.set(px + 0.6, y + 0.06, pz + 0.3); rope.rotation.x = Math.PI / 2; this.scene.add(rope); }
  }

  // ---------------------------------------------------------------- the climbs: iron rings up a rock face, for two climbing anchors
  buildClimbs() {
    const iron = new THREE.MeshStandardMaterial({ color: 0x4a4744, roughness: 0.7, metalness: 0.6 }), ropeM = new THREE.MeshStandardMaterial({ color: 0xbfae84, roughness: 1 });
    for (const c of HL().climbs) {
      const f = this._S.flat(c.flat), fy = this.gy(c.foot[0], c.foot[1]), dx = f.x - c.foot[0], dz = f.z - c.foot[1], d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d;
      const in_ = Math.max(1.5, f.r - (f.r > 12 ? 7 : 6)), top = [f.x - ux * in_, f.z - uz * in_], ty = f.y;
      // the rings: up the face between the foot and the rim
      const rimD = d - f.r - 0.5, n = Math.max(7, Math.min(24, Math.round((ty - fy) / 1.5)));
      for (let i = 0; i < n; i++) { const t = (i + 0.6) / n, x = c.foot[0] + ux * rimD * t, z = c.foot[1] + uz * rimD * t, y = this.gy(x, z) + 0.35, ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.055, 6, 12), iron);
        ring.position.set(x + uz * (i % 2 ? 0.35 : -0.35), y, z - ux * (i % 2 ? 0.35 : -0.35)); ring.rotation.y = Math.atan2(ux, uz); this.scene.add(ring); }
      // an old rope, tied at the rim and hanging down the face
      { const pts = []; for (let i = 0; i <= 10; i++) { const t = 1 - i / 10 * 0.62, x = c.foot[0] + ux * rimD * t, z = c.foot[1] + uz * rimD * t; pts.push(new THREE.Vector3(x, this.gy(x, z) + 0.22, z)); }
        const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.03, 5, false), ropeM); this.scene.add(rope);
        const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.7, 6), iron); stake.position.set(pts[0].x, pts[0].y + 0.2, pts[0].z); stake.rotation.z = 0.3; this.scene.add(stake); }
      this._climbs.push({ id: c.id, foot: [c.foot[0], fy, c.foot[1]], top: [top[0], ty, top[1]] });
    }
  }

  // ---------------------------------------------------------------- the high mine: a boarded mouth in the grey rock, the cart, and the purple crystal
  buildMine() {
    const w = this.w, F = this._mineF, pk = HL().peaks.find((p) => p.id === "mine"), face = Math.atan2(pk.x - F.x, pk.z - F.z);   /* the mouth looks out from the mountain's side of the ledge */
    const ux = Math.sin(face), uz = Math.cos(face), rx = uz, rz = -ux, at = (f, r) => [F.x + ux * f + rx * r, F.z + uz * f + rz * r], y = this.gy(...at(F.r - 4, 0)) + 0.02;   /* the real ground by the mouth, not the cut's own height: the two differ by more than half a metre */
    const wood = w.mat("t_darkwood", 1, 2, 0x4a3320), dark = new THREE.MeshBasicMaterial({ color: 0x050506 });
    // the mouth: two posts and a lintel, the dark behind it, boards nailed across
    const [mx, mz] = at(F.r + 0.6, 0), yawM = face;
    const frame = new THREE.Group(); frame.position.set(mx, y, mz); frame.rotation.y = yawM; this.scene.add(frame);
    for (const sx of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.9, 0.32), wood); post.position.set(sx * 1.55, 1.45, 0); post.rotation.z = sx * -0.04; frame.add(post); }
    { const lint = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.34, 0.36), wood); lint.position.set(0, 2.95, 0); frame.add(lint);
      const hole = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 2.9), dark); hole.position.set(0, 1.45, 0.5); hole.rotation.y = Math.PI; frame.add(hole);
      for (const [by, rz2] of [[0.8, 0.12], [1.5, -0.1], [2.15, 0.07]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.22, 0.06), wood); b.position.set(0, by, -0.2); b.rotation.z = rz2; frame.add(b); } }
    w.addBox(mx - 2.2, mx + 2.2, y - 1, y + 3.4, mz - 2.2, mz + 2.2);
    // rock packed round the mouth
    { const mat = w.mat("t_rock", 1, 1, 0x80827f).clone(); mat.flatShading = true; mat.color.set(0xbfc1be);
      for (const [f, r, sc, yy] of [[0.9, -3.0, 2.6, 0.6], [0.9, 3.1, 2.4, 0.5], [1.6, -1.6, 2.2, 3.5], [1.6, 1.5, 2.5, 3.6], [1.9, 0, 2.3, 3.9], [0.2, -4.6, 1.6, 0.3], [0.3, 4.7, 1.8, 0.3]]) { const [x, z] = at(F.r + f, r), m = new THREE.Mesh(rockGeo(Math.round(f * 10 + r * 7)), mat); m.position.set(x, y + yy, z); m.scale.set(sc, sc * 0.9, sc); m.rotation.y = f * 3 + r; this.scene.add(m); } }
    // rails out of the mouth to the cart
    { const steel = new THREE.MeshStandardMaterial({ color: 0x5a554e, roughness: 0.6, metalness: 0.6 });
      for (const sx of [-0.45, 0.45]) { const [x, z] = at(F.r - 4.2, sx), rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 9.6), steel); rail.position.set(x, y + 0.08, z); rail.rotation.y = face; this.scene.add(rail); }
      for (let i = 0; i < 9; i++) { const [x, z] = at(F.r - 0.4 - i * 1.05, 0), tie = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.07, 0.2), wood); tie.position.set(x, y + 0.035, z); tie.rotation.y = face; this.scene.add(tie); }
      const [cx, cz] = at(F.r - 7.4, 0), cart = this.place("et_minecart", cx, cz, face + Math.PI / 2, 1, y + 0.1); if (cart) w.addTree(cx, cz, 0.9, "mine", y - 1, y + 2.4); }
    { const [x, z] = at(F.r - 1.2, -3.4), rack = this.place("et_pickrack", x, z, face + Math.PI, 1, y); if (rack) w.addTree(x, z, 0.7, "mine", y - 1, y + 2.4); }
    { const [x, z] = at(F.r + 0.25, 1.75); this.place("hf_minelantern", x, z, face, 1, y + 2.18); const l = new THREE.PointLight(0xffb060, 2.6, 13, 1.8); l.position.set(x - ux * 0.5, y + 2.2, z - uz * 0.5); this.scene.add(l); }
    { const [x, z] = at(F.r - 3.0, 2.7); this._mineNote = this.noteCrate(x, z, face + 0.5); }
    // the crystal: clusters in the rock, each on its own stone, glowing
    const geo = crystalGeo(), cm = new THREE.MeshStandardMaterial({ color: 0x9a52f4, emissive: 0x6a1fd0, emissiveIntensity: 1.25, roughness: 0.22, metalness: 0.1, flatShading: true });
    this._crystalMat = cm;
    const baseMat = w.mat("t_rock", 1, 1, 0x80827f).clone(); baseMat.flatShading = true; baseMat.color.set(0xa9abb0);
    HL().crystals.forEach(([f, r, sc], i) => {
      const [x, z] = at(f, r), gy = this.gy(x, z), base = new THREE.Mesh(rockGeo(i * 5 + 3), baseMat); base.position.set(x, gy + 0.15, z); base.scale.set(1.7 * sc, 0.9 * sc, 1.6 * sc); base.rotation.y = i * 1.3; this.scene.add(base);
      const mesh = new THREE.Mesh(geo, cm); mesh.position.set(x, gy + 0.38 * sc, z); mesh.rotation.y = i * 2.1; mesh.scale.setScalar(1.15 * sc); this.scene.add(mesh);
      w.addTree(x, z, 0.75 * sc, "mine", gy - 1, gy + 2.2);
      this._crystals.push({ i, x, z, y: gy + 0.4, mesh });
    });
    const gl = new THREE.PointLight(0xa050ff, 2.4, 16, 1.6); { const [x, z] = at(F.r - 3, 0); gl.position.set(x, y + 1.6, z); } this.scene.add(gl);
  }

  // ---------------------------------------------------------------- chests: two you can walk to, one on a ledge that only the anchors reach
  buildChests() {
    const w = this.w, A = this.assets.glb.chest;
    for (const c of HL().chests) {
      const y = this.gy(c.x, c.z); let mesh;
      if (A) mesh = A.model.clone(); else { mesh = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 })); body.position.y = 0.25; mesh.add(body); }
      mesh.position.set(c.x, y, c.z); mesh.rotation.y = c.yaw || 0; this.scene.add(mesh);
      w.addBox(c.x - 0.45, c.x + 0.45, y, y + 0.6, c.z - 0.35, c.z + 0.35);
      w.chests.push({ x: c.x, z: c.z, y, opened: false, knife: false, mesh, snake: false, treasure: !!c.treasure });
    }
  }

  // the places: found by standing there, on the map, in every portal's list
  addPlaces() {
    const K = HL().lake, C = this._camp, F = this._mineF;
    for (const L of [{ id: "highlands", x: -990, z: -1222, r: 60 }, { id: "sanne_camp1", x: C.x + 2.5, z: C.z + 4.5, r: 14 }, { id: "mountain_lake", x: K.x + Math.cos(0.12) * (K.r * this._S.lakeF(0.12) + 7), z: K.z + Math.sin(0.12) * (K.r * this._S.lakeF(0.12) + 7), r: 26 }, { id: "high_mine", x: F.x, z: F.z, r: F.r, yMin: F.y - 4 }])
      if (!CFG.locations.some((l) => l.id === L.id)) CFG.locations.push(L);
  }

  // ---------------------------------------------------------------- what the world asks
  isSafe(x, z, y) { const c = this._campSafe; return !!c && highOn() && Math.abs(y - c.y) < 3 && Math.hypot(x - c.x, z - c.z) < c.r; }
  // the lake is deep in the middle: nothing walks further in than where the water reaches the chest
  collide(x, z, r, y) {
    const o = (this._c ||= { x: 0, z: 0 }); o.x = x; o.z = z;
    if (!highOn()) return o;
    const K = HL().lake, dx = x - K.x, dz = z - K.z, lim = K.r * 0.925;
    if (Math.abs(dx) > lim * 1.4 || Math.abs(dz) > lim * 1.4 || y > this._waterY + 1.5) return o;
    const d = this._S.lakeD(x, z); if (d < lim) { const k = lim / (d || 1e-3); o.x = K.x + (d ? dx : 1) * k; o.z = K.z + dz * k; }   /* pushed straight out from the middle, to where the water reaches the chest */
    return o;
  }
  surface(x, z, y) {
    if (!highOn()) return null;
    const S = this._S.bbox; if (x > S.x1 || z > S.z1) return null;
    const M = HL(), K = M.lake;
    if (y < this._waterY + 0.25 && Math.abs(x - K.x) < K.r * 1.5 && this._S.lakeD(x, z) < K.r + 3) return "water";
    const sb = this._streamBox; if (sb && x > sb[0] && x < sb[2] && z > sb[1] && z < sb[3] && this.streamDist(x, z) < 1.7) return "water";
    if (!this._S.cellAt(x, z)) return null;
    const G = this._G; if (G.steepAt(x, z)) return "stone"; if (this._S.iceK(x, z) > 0.4) return "sand"; if (G.at(x, z) > this._S.snowAt(x, z) - 14) return "stone";   /* update 107: the Ice Shelf's snow is soft underfoot */
    return null;
  }

  // ---------------------------------------------------------------- after every placement, before the save reads the world: the new ground goes in, and what lay on the old ground is set onto it (in height only)
  applyEdge104() {
    const g = this.g, w = this.w, f = g.forest, rep = { mush: 0, plants: 0, appleTrees: 0, apples: 0 };
    const old = (x, z) => w.groundHeight(x, z, 999);
    const picks = [], trees = [], apples = [];
    if (f) for (const s of f.pickups || []) if (inHighland(s.x, s.z)) picks.push({ s, y: old(s.x, s.z), m: (s.shrooms || []).map((q) => old(q.x, q.z)) });
    for (const t of w.appleTreeMeshes || []) if (inHighland(t.position.x, t.position.z)) trees.push({ t, y: old(t.position.x, t.position.z) });
    for (const a of w.apples || []) if (inHighland(a.x, a.z)) apples.push({ a, y: old(a.x, a.z) });
    setHighOn(true);
    const now = (x, z) => w.groundHeight(x, z, 999);
    for (const q of picks) { q.s.y += now(q.s.x, q.s.z) - q.y; (q.s.shrooms || []).forEach((m, k) => { m.y += now(m.x, m.z) - q.m[k]; }); f.setPickVisible(q.s, q.s.n > 0); if (q.s.kind === "mushroom") rep.mush++; else rep.plants++; }
    if (f && f.mushroomInst) for (const inst of f.mushroomInst) if (inst.computeBoundingSphere) inst.computeBoundingSphere();
    for (const sp of picks) for (const tag of ["insta", "instb"]) { const inst = sp.s[tag]; if (inst && inst.computeBoundingSphere && !inst._hl104) { inst._hl104 = true; inst.computeBoundingSphere(); } }
    for (const q of trees) { q.t.position.y += now(q.t.position.x, q.t.position.z) - q.y; this._carry.push([q.t, q.t.position.y]); rep.appleTrees++; }
    for (const q of apples) { if (q.a.mesh) { q.a.mesh.position.y += now(q.a.x, q.a.z) - q.y; this._carry.push([q.a.mesh, q.a.mesh.position.y]); } rep.apples++; }
    this._edge = rep;
    return rep;
  }
  // a save made before the mountains stood holds the old height of an apple it had seen picked: back onto the mountain with it
  afterLoad() {
    for (const [o, y] of this._carry) o.position.y = y;
    if (!Array.isArray(this.minedNodes)) this.minedNodes = [];
    this.crystalsMined = Math.max(this.crystalsMined | 0, this.minedNodes.length);
    if (!this.notesRead || typeof this.notesRead !== "object") this.notesRead = { camp1: false, mine: false };
    for (const c of this._crystals) c.mesh.visible = !this.minedNodes.includes(c.i);
    this._mining = null;
  }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const g = this.g, p = g.player, w = this.w; this._t += dt;
    // the air clears as you come to the mountains (from 70 m before the line to 50 m behind it)
    let k = 0; const B = this._S.bbox;
    if (highOn() && p.pos.x < B.x1 + 80 && p.pos.z < B.z1 + 80) { const d = this._S.lineDist(p.pos.x, p.pos.z), sd = this._S.inside(p.pos.x, p.pos.z) ? d : -d; k = sm((sd + 70) / 120); }
    w.highK = k;
    { const c = g.camera.position, on = highOn() && c.x < B.x1 + 1500 && c.z < B.z1 + 1500, reach = Math.min(1500, g.scene.fog ? g.scene.fog.far * 4.5 + 20 : 1500);   /* past the fog's end the mountains' ground keeps its own depths (squeezed into the last sliver before the view's far end), so far slopes still hide each other in the right order */
      for (const m of this._groundMeshes) { const s = m.geometry.boundingSphere, d = Math.hypot(s.center.x - c.x, s.center.z - c.z); m.visible = on && d - s.radius < reach; }
      if (this._hlFog) this._hlFog.value = g.scene.fog ? g.scene.fog.far : 0; }
    if (k <= 0) return;
    const t = this._t;
    for (const f of this._fires) { if (Math.abs(f.x - p.pos.x) > 60 || Math.abs(f.z - p.pos.z) > 60) continue; f.flames.forEach((m, i) => { const q = 1 + 0.12 * Math.sin(t * 9 + i * 1.7); m.scale.set(q, 1 / q + 0.15 * Math.sin(t * 6 + i), 1); }); f.light.intensity = 3.0 + Math.sin(t * 11) * 0.5 + Math.sin(t * 23 + 1.7) * 0.3; }
    if (this._streamTex) this._streamTex.offset.y = (t * 0.22) % 1;
    if (this._lakeTex) { this._lakeTex.offset.x = Math.sin(t * 0.05) * 0.04; this._lakeTex.offset.y = (t * 0.006) % 1; }
    if (this._crystalMat) this._crystalMat.emissiveIntensity = 1.15 + Math.sin(t * 1.7) * 0.3;
    this.updateHolds(dt);
  }
  updateHolds(dt) {
    const g = this.g, p = g.player, S = STR.high, M = this._mining; if (!M) return;
    const sel = p.inv.selected();
    if (!g.mineHeld() || g.menuOpen || !sel || sel.id !== M.pick || Math.hypot(p.pos.x - M.c.x, p.pos.z - M.c.z) > 3.8) { this._mining = null; return; }
    M.t += dt; M.swingT += dt; if (M.swingT > 0.6) { M.swingT = 0; g.audio.sHit(); }
    if (M.t < M.need) return;
    this._mining = null; const c = M.c; c.mesh.visible = false; if (!this.minedNodes.includes(c.i)) this.minedNodes.push(c.i); this.crystalsMined++;
    if (!p.inv.add("ectrecial_crystal", 1)) g.spawnDrop("ectrecial_crystal", 1, p.pos.x, p.pos.z, p.pos.y);
    g.ui.toast(S.crystalGot.replace("%n", Math.min(this.crystalsMined, CFG.portals.crystals)).replace("%m", CFG.portals.crystals));
    g.audio.sPickup(); g.ui.renderHotbar(p.inv); if (g.portals) g.portals._poll = 0;
  }

  // ---------------------------------------------------------------- what you can do here
  interact(consider, p) {
    if (!highOn() || (this.w.highK || 0) <= 0) return;
    const g = this.g, S = STR.high, inv = p.inv, sel = inv.selected(), F = STR.interact;
    const near = (o, r) => Math.abs(p.pos.y - o.y) < 3 && Math.hypot(p.pos.x - o.x, p.pos.z - o.z) < r;
    if (this._campNote && near(this._campNote, 4)) consider(this._campNote.x, this._campNote.z, this._campNote.y, `${S.notesPrompt} [${F}]`, () => { this.notesRead.camp1 = true; this.read(S.notesTitle, S.notes); });
    if (this._mineNote && near(this._mineNote, 4)) consider(this._mineNote.x, this._mineNote.z, this._mineNote.y, `${S.orderPrompt} [${F}]`, () => { this.notesRead.mine = true; this.read(S.orderTitle, S.order); });
    for (const f of this._fires) if (near(f, 4)) consider(f.x, f.z, f.y, g.fixed ? g.fixed.fireLabel(STR.cookFirePrompt) : `${STR.cookFirePrompt} [${F}]`, () => g.tryCook(f, true));
    // the climbs: two anchors, held and selected, at the foot; down again needs nothing but the rings
    const anchors = inv.slots.reduce((n, s) => n + (s && s.id === "climbing_anchor" ? s.count : 0), 0), ok = !!sel && sel.id === "climbing_anchor" && anchors >= CFG.climbAnchorsNeeded;
    for (const c of this._climbs) {
      if (Math.abs(p.pos.y - c.foot[1]) < 3 && Math.hypot(p.pos.x - c.foot[0], p.pos.z - c.foot[2]) < 3.2) consider(c.foot[0], c.foot[2], p.pos.y, ok ? `${S.climbUp} [${F}]` : S.climbNeed, () => { if (!ok) { g.ui.toast(S.climbNeed); g.audio.sDeny(); return; } this.climb(c.top, S.climbed); });
      else if (Math.abs(p.pos.y - c.top[1]) < 3 && Math.hypot(p.pos.x - c.top[0], p.pos.z - c.top[2]) < 2.6) consider(c.top[0], c.top[2], p.pos.y, `${S.climbDown} [${F}]`, () => this.climb(c.foot, S.climbedDown));
    }
    // the crystal: hold F with a pickaxe
    const pick = sel && (sel.id === "pickaxe" || sel.id === "et_pickaxe" || sel.id === "fossil_pickaxe") ? sel.id : null;
    for (const c of this._crystals) { if (!c.mesh.visible || Math.abs(p.pos.y - c.y) > 3 || Math.hypot(p.pos.x - c.x, p.pos.z - c.z) > 3.4) continue;
      if (pick) consider(c.x, c.z, c.y, `${this._mining && this._mining.c === c ? S.mining.replace("%n", Math.round(100 * this._mining.t / this._mining.need)) : S.minePrompt} [${F}]`, () => this.mineStart(c, pick));
      else consider(c.x, c.z, c.y, S.needPick, () => { g.ui.toast(S.needPick); g.audio.sDeny(); }); }
  }
  read(title, lines) { const g = this.g; if (g.audio && g.audio.sPickup) g.audio.sPickup(); g.npcPanel(esc(title), lines.map((l) => esc(l))); }
  mineStart(c, pickId) { if (this._mining && this._mining.c === c) return; const T = HL().mineTime; this._mining = { c, pick: pickId, t: 0, need: pickId === "fossil_pickaxe" ? T / 2 : pickId === "et_pickaxe" ? T * 0.7 : T, swingT: 0 }; }
  async climb(to, line) { const g = this.g, p = g.player; if (this._climbing) return; this._climbing = true; g.menuOpen = true; try { await g.ui.fade(true, 700); p.pos.set(to[0], to[1] + 0.2, to[2]); p.vel.set(0, 0, 0); g.ui.toast(line); await g.ui.fade(false, 600); } finally { g.menuOpen = false; this._climbing = false; } }
  // the mountain lake has a fish of its own
  castLine(p) {
    const g = this.g, K = HL().lake;
    if (!highOn() || Math.abs(p.pos.y - this._waterY) > 3 || this._S.lakeD(p.pos.x, p.pos.z) > K.r + 5) return false;
    if (g.fishing) return true;
    if (!p.inv.has("bait")) { g.ui.toast(STR.needBait); g.audio.sDeny(); return true; }
    p.inv.remove("bait", 1); g.ui.renderHotbar(p.inv);
    g.fishing = { x: p.pos.x, z: p.pos.z, t: CFG.fishing.min + Math.random() * (CFG.fishing.max - CFG.fishing.min), high: true };
    g.ui.toast(STR.fishCast);
    return true;
  }

  // ---------------------------------------------------------------- the map: painted once (relief, rock, snow, water, the ways), then only laid on
  paint(c, tx, ty, s) {
    if (!this._map) return;
    const B = this._mapBox; c.drawImage(this._map, tx(B.x0), ty(B.z0), (B.x1 - B.x0) * s, (B.z1 - B.z0) * s);
  }
  bakeMap() {
    const G = this._G, S = this._S, M = HL(), E = CFG.world.square, mpp = 2.5;
    const B = this._mapBox = { x0: Math.max(S.bbox.x0, -E), z0: Math.max(S.bbox.z0, -E), x1: S.bbox.x1 + 2, z1: S.bbox.z1 + 2 };
    const W = Math.ceil((B.x1 - B.x0) / mpp), H = Math.ceil((B.z1 - B.z0) / mpp), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const c = cv.getContext("2d"), img = c.createImageData(W, H), D = img.data, K = M.lake;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = B.x0 + (i + 0.5) * mpp, z = B.z0 + (j + 0.5) * mpp; if (!S.inside(x, z)) continue;
      const h = G.at(x, z), e = 4, sx = (G.at(x - e, z) - G.at(x + e, z)) / (2 * e), sz = (G.at(x, z - e) - G.at(x, z + e)) / (2 * e), sl = Math.hypot(sx, sz);
      const shade = Math.max(0.5, Math.min(1.32, 0.96 + (sx + sz) * 0.42)), n = fbm(x / 60, z / 60, 5) - 0.5, edge = Math.min(1, S.lineDist(x, z) / 26);
      let r = 86, g = 138, b = 64;   // meadow green
      const sy = S.snowLook(x, z, h), rock = Math.max(sm((sl - 1.6) / 0.5), sm((h + n * 12 - (sy - 14)) / 10)); r += (150 - r) * rock; g += (150 - g) * rock; b += (146 - b) * rock;
      const snow = sm((h + n * 18 - (sy - 5)) / 11); r += (242 - r) * snow; g += (245 - g) * snow; b += (250 - b) * snow;
      const wet = S.lakeD(x, z) < K.r + 1.6; if (wet) { r = 74; g = 128; b = 158; }
      const k = (j * W + i) * 4, sh = wet ? 1 : shade; D[k] = Math.min(255, r * sh); D[k + 1] = Math.min(255, g * sh); D[k + 2] = Math.min(255, b * sh); D[k + 3] = Math.round(255 * (0.25 + 0.75 * edge));
    }
    c.putImageData(img, 0, 0);
    const px = (x) => (x - B.x0) / mpp, pz = (z) => (z - B.z0) / mpp;
    c.lineCap = "round"; c.lineJoin = "round";
    c.strokeStyle = "#4a80a0"; c.lineWidth = 1.6; c.beginPath(); this._stream.forEach(([x, z], i) => (i ? c.lineTo(px(x), pz(z)) : c.moveTo(px(x), pz(z)))); c.stroke();
    c.strokeStyle = "rgba(92,66,40,.9)"; c.lineWidth = 1.3; c.setLineDash([3, 3]);
    for (const T of S.trails) { c.beginPath(); T.pts.forEach(([x, z], i) => (i ? c.lineTo(px(x), pz(z)) : c.moveTo(px(x), pz(z)))); c.stroke(); }
    c.setLineDash([]);
    let seed = 1041; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const p of this._pineSet || []) { if (rnd() < 0.4) continue; c.beginPath(); c.arc(px(p[0]), pz(p[1]), 1.1 + p[2] * 0.6, 0, TAU); c.fillStyle = rnd() < 0.5 ? "rgba(34,60,38,.85)" : "rgba(46,74,46,.85)"; c.fill(); }
    return cv;
  }
}
export { pineGeo, rockGeo, crystalGeo };   /* update 106: highlands_life.js builds with the same pines, boulders and crystals */
