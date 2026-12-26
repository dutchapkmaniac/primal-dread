// update 99 (prompt 41): THE TETHYS SWAMP - north-east of the Hidden Forest, inside the line Jordi drew.
// This module draws its ground, its water (and the frozen Still Pond), its trees and plants, its mist and rain, plays its
// sound, paints it on the map, lists its places, and owns its three parts:
//   swamp_life.js  - its animals          swamp_lab.js - the lab under the hill
//   swamp_props.js - what the station left behind (fence, gate, docks, dome, cages, poles, pipe, crates, bones, rows, pond)
// RULES it keeps: nothing that stood before moves (its trees are drawn on the forest's own spots; what lay on the old ground is
// set onto the new ground in y only, in applyEdge99); every new thing is placed with the swamp's own dice; machinery fields
// start with "_" so the save skips them.
import * as THREE from "three";
import { CFG, ASSET_V } from "./config.js?v=104";
import { STR } from "../strings.js?v=104";
import { mulberry32 } from "./rng.js?v=104";
import { setSwampOn, swampOn, inSwamp, swampBounds, swampEdgeDist, swampNoise, swampHash, swampCell, swampCellAt, swampGridInfo, initSwamp, swampNode, swampGround, swampDepth, swampMud, swampK, inLabRect, inLabTrench, inStillPond, stillPondQ } from "./swamp_shape.js?v=104";
import { SwampLife } from "./swamp_life.js?v=104";
import { SwampLab } from "./swamp_lab.js?v=104";
import { SwampProps } from "./swamp_props.js?v=104";
import { SwampQuetz } from "./swamp_quetz.js?v=104";

const SW = () => CFG.swamp;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
// the sprite sheet: 4 x 2 cells of 512 px, filled as the pictures arrive
const SPR = ["spr_sw_fern", "spr_sw_liverwort", "spr_sw_horsetail", "spr_sw_cycadtop", "spr_sw_waterfern", "spr_sw_hangmoss", "spr_sw_frond"];
const SPR_KIND = { fern: 0, liverwort: 1, horsetail: 2, cycadtop: 3, waterfern: 4, hangmoss: 5, frond: 6 };
const PLANT3D = ["sw_treefern", "sw_cycad", "sw_horsetail"];
const TREES = ["sw_cypress", "sw_scaletree", "sw_araucaria", "sw_ginkgo"];
const CELL = 128;   // the swamp's plants and trees are drawn in 128 m blocks (one draw per kind per block), hidden past the mist

export class Swamp {
  constructor(g) {
    this.g = g; this.w = g.world; this.scene = g.scene; this.assets = g.assets;
    this.seen = false;          // saved: you have been inside (kept for later use; the map shows the swamp from the start, the owner's choice)
    this.entered = false;       // saved: the first-time toast was shown
    this._t = 0; this._k = 0; this._keep = []; this._plants = {}; this._sprites = []; this._shoots = []; this._uTime = { value: 0 };
    this._rain = { on: false, k: 0, t: 300 + Math.random() * 400, flash: 0, thunderT: 0 };
    this._stillToast = false; this._map = null;
    this.life = new SwampLife(this); this.lab = new SwampLab(this); this.props = new SwampProps(this);
    this.quetzDay = 0;          /* saved (update 100): the game day a Quetzalcoatlus last stood in front of you */
    this.quetz = new SwampQuetz(this); this._dt = 0;
  }

  // ---------------------------------------------------------------- helpers the parts use
  dice(salt) { return mulberry32((CFG.seed ^ salt) >>> 0); }   // own dice: the world's dice are never drawn
  ground(x, z) { return swampGround(x, z); }                   // the swamp's ground (use this while building: the flag is still off)
  depth(x, z) { return swampDepth(x, z); }                     // water over the ground (> 0 = in water)
  mud(x, z) { return swampMud(x, z); }
  inside(x, z) { return inSwamp(x, z); }
  spot(id) { return SW().spots.find((s) => s.id === id); }
  keepOut(x, z, r) { this._keep.push([x, z, r]); }             // no plant is scattered within r of (x, z)
  kept(x, z) { for (const [a, b, r] of this._keep) { const dx = x - a, dz = z - b; if (dx * dx + dz * dz < r * r) return true; } return false; }
  // a plant for the swamp's batched drawing: kind = a 3D plant ("sw_treefern", "sw_cycad", "sw_horsetail") or a sprite
  // ("fern", "liverwort", "horsetail", "cycadtop", "waterfern", "hangmoss", "frond"). opts: { y, frost, h, w, tint, cut }
  plant(kind, x, z, sc = 1, yaw = 0, opts = {}) {
    if (PLANT3D.includes(kind)) { (this._plants[kind] ||= []).push({ x, z, sc, yaw, y: opts.y, frost: !!opts.frost, cut: !!opts.cut, lean: opts.lean || 0 }); return; }
    if (SPR_KIND[kind] !== undefined) this._sprites.push({ k: SPR_KIND[kind], kind, x, z, sc, yaw, y: opts.y, frost: !!opts.frost, h: opts.h, w: opts.w });
  }
  nightK() { return this.w.nightK || 0; }
  toast(msg) { if (msg) this.g.ui.toast(msg); }
  envK() { return this._k; }

  // ---------------------------------------------------------------- the build (before the renderer compiles)
  build() {
    const w = this.w, t0 = performance.now();
    initSwamp((ix, iz) => w.hill.at(ix, iz));
    w.swampZone = this;
    w.swampFloor = (x, z, y, cands) => this.floor(x, z, y, cands);
    w.swampSurface = (x, z, y) => this.surface(x, z, y);
    w.swampSlow = (x, z, y) => this.slow(x, z, y);
    this.addPlaces();
    this.loadSprites();
    this.buildGround();
    this.buildWater();
    try { this.props.build(); } catch (e) { console.error("swamp props", e); }
    try { this.lab.build(); } catch (e) { console.error("swamp lab", e); }
    this.buildTrees();
    this.buildPlants();
    this.buildPlantMeshes();
    this.buildMist();
    this.buildRain();
    this.sickBand();
    try { this.life.build(); } catch (e) { console.error("swamp life", e); }
    try { this.quetz.build(); } catch (e) { console.error("swamp quetz", e); }   /* update 100 */
    this._buildMs = Math.round(performance.now() - t0);
  }
  // after the forest's creatures exist (main.js swaps the dice around this)
  spawn(ctx) { try { this.life.spawn(ctx); } catch (e) { console.error("swamp spawn", e); } }

  // the places: discovered by standing there (main.js), on the map, in every portal's list and the Edmontosaurus ride
  addPlaces() {
    for (const s of SW().spots) {
      if (!CFG.locations.some((l) => l.id === s.id)) CFG.locations.push({ id: s.id, x: s.x, z: s.z, r: s.r });
      if (s.arrive && CFG.portals && CFG.portals.arrivals) CFG.portals.arrivals[s.id] = s.arrive;
    }
  }

  // ---------------------------------------------------------------- the ground
  buildGround() {
    const w = this.w, GI = swampGridInfo(), G = GI.G, S = SW(), CH = 40;
    const A = this.assets, mat = w.mat("t_swampmud", 1 / 5, 1 / 5, 0x4a3d2a); mat.roughness = 1;
    const mossT = A.tex.t_swampmoss ? A.tex.t_swampmoss.clone() : null; if (mossT) { mossT.wrapS = mossT.wrapT = THREE.RepeatWrapping; mossT.needsUpdate = true; }
    const grassMap = (w.grassMat && w.grassMat.map) || mat.map, grassRep = w.grassMat && w.grassMat.map ? w.grassMat.map.repeat.x : 0.175, floorMap = (w.ffMat && w.ffMat.map) || grassMap, floorRep = w.ffMat && w.ffMat.map ? w.ffMat.map.repeat.x : grassRep;
    const inFloor = (x, z) => { for (const [a, b, c, d] of w.floorRects || []) if (x >= a && x <= c && z >= b && z <= d) return 1; return 0; };
    if (mat.map) {
      mat.color.set(0xffffff);
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { mossMap: { value: mossT || mat.map }, grassMap: { value: grassMap }, floorMap: { value: floorMap }, grassRep: { value: grassRep }, floorRep: { value: floorRep }, waterY: { value: S.waterY } });
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float fo;\nattribute float ff;\nvarying float vFo;\nvarying float vFf;\nvarying vec3 vSwW;")
          .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFo = fo; vFf = ff; vSwW = (modelMatrix * vec4(position, 1.0)).xyz;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
uniform sampler2D mossMap; uniform sampler2D grassMap; uniform sampler2D floorMap; uniform float grassRep; uniform float floorRep; uniform float waterY;
varying float vFo; varying float vFf; varying vec3 vSwW;
float swH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float swN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(swH(i), swH(i + vec2(1.0, 0.0)), f.x), mix(swH(i + vec2(0.0, 1.0)), swH(i + vec2(1.0, 1.0)), f.x), f.y); }`)
          .replace("#include <map_fragment>", `
vec2 swUv = vec2(vSwW.x, -vSwW.z);
vec3 swMud = texture2D(map, vMapUv).rgb;
float swL = dot(swMud, vec3(0.3, 0.55, 0.15));
swMud = mix(vec3(swL), swMud, 0.55) * vec3(1.12, 0.94, 0.7);   // the picture's bluish puddles turn to brown silt
vec3 swMoss = texture2D(mossMap, swUv / 7.0).rgb * vec3(0.92, 1.0, 0.78);
float swn = swN(vSwW.xz * 0.11) * 0.55 + swN(vSwW.xz * 0.37) * 0.3 + swN(vSwW.xz * 1.3) * 0.15;
float swAbove = vSwW.y - waterY;
float swDry = smoothstep(0.12, 0.6, swAbove + (swn - 0.5) * 0.7);
vec3 swCol = mix(swMud, swMoss, swDry * smoothstep(0.25, 0.6, swn + 0.15));
float swWet = 1.0 - smoothstep(0.0, 0.32, swAbove);
swCol *= mix(1.0, 0.58, swWet);
swCol = mix(swCol, swCol * vec3(0.75, 0.8, 0.62), smoothstep(-0.05, -0.6, swAbove));   // under the water: dark silt
float swF = smoothstep(0.3, 0.7, vFo + (swn - 0.5) * 1.6 * vFo * (1.0 - vFo) * 4.0);
vec3 swForest = mix(texture2D(grassMap, swUv * grassRep).rgb, texture2D(floorMap, swUv * floorRep).rgb, clamp(vFf, 0.0, 1.0));
diffuseColor.rgb *= mix(swCol, swForest, swF);`)
          .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.42, swWet * (1.0 - swF));");
      };
      mat.customProgramCacheKey = () => "swampground99";
    }
    this._groundMat = mat; this._groundMeshes = [];
    let cells = 0;
    for (let cj = 0; cj < GI.nj; cj += CH) for (let ci = 0; ci < GI.ni; ci += CH) {
      const nx = Math.min(CH, GI.ni - ci), nz = Math.min(CH, GI.nj - cj), W1 = nx + 1, idx = [];
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const ix = GI.i0 + ci + i, iz = GI.j0 + cj + j; if (!swampCell(ix, iz)) continue;
        if (inLabTrench((ix + 0.5) * G, (iz + 0.5) * G)) continue;   // the cut before the lab door: the lab draws its floor and walls
        const a = j * W1 + i, b = (j + 1) * W1 + i, c = (j + 1) * W1 + i + 1, d = j * W1 + i + 1;
        idx.push(a, b, d, b, c, d); cells++;
      }
      if (!idx.length) continue;
      const N = W1 * (nz + 1), pos = new Float32Array(N * 3), uv = new Float32Array(N * 2), fo = new Float32Array(N), ff = new Float32Array(N);
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const k = j * W1 + i, ix = GI.i0 + ci + i, iz = GI.j0 + cj + j, x = ix * G, z = iz * G, e = swampEdgeDist(x, z);
        pos[k * 3] = x; pos[k * 3 + 1] = swampNode(ix, iz); pos[k * 3 + 2] = z; uv[k * 2] = x; uv[k * 2 + 1] = -z;
        fo[k] = 1 - smooth((e - S.edgeKeep + 2) / 14); ff[k] = inFloor(x, z);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      geo.setAttribute("fo", new THREE.BufferAttribute(fo, 1)); geo.setAttribute("ff", new THREE.BufferAttribute(ff, 1));
      geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; this.scene.add(m); this._groundMeshes.push(m);
    }
    this._groundCells = cells;
  }

  // ---------------------------------------------------------------- the water (brown-green, at one level) and the Still Pond's ice
  buildWater() {
    const A = this.assets, GI = swampGridInfo(), G = GI.G, S = SW(), W = S.waterY, CH = 40;
    const nT = A.texN && A.texN.t_water ? A.texN.t_water.clone() : null;
    if (nT) { nT.wrapS = nT.wrapT = THREE.RepeatWrapping; nT.repeat.set(1 / 9, 1 / 9); nT.needsUpdate = true; }
    const wm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.14, metalness: 0.05, transparent: true, opacity: 0.92 });
    if (nT) { wm.normalMap = nT; wm.normalScale.set(0.35, 0.35); }
    this._uSky = { value: new THREE.Color(0x7d7552) };
    wm.onBeforeCompile = (sh) => {
      sh.uniforms.uT = this._uTime; sh.uniforms.uSky = this._uSky;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float dep;\nvarying float vDep;\nvarying vec3 vSwW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvDep = dep; vSwW = (modelMatrix * vec4(position, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
uniform float uT; uniform vec3 uSky; varying float vDep; varying vec3 vSwW; float swFr;
float swH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float swN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(swH(i), swH(i + vec2(1.0, 0.0)), f.x), mix(swH(i + vec2(0.0, 1.0)), swH(i + vec2(1.0, 1.0)), f.x), f.y); }`)
        .replace("#include <color_fragment>", `#include <color_fragment>
float swS = smoothstep(0.0, 1.6, vDep);
vec3 swC = mix(vec3(0.33, 0.27, 0.15), vec3(0.11, 0.13, 0.07), swS);   // silt-brown in the shallows, black-olive in the deep
float swScum = smoothstep(0.58, 0.8, swN(vSwW.xz * 0.09 + vec2(uT * 0.004, 0.0)) * 0.7 + swN(vSwW.xz * 0.43) * 0.3 + (1.0 - swS) * 0.22);
swC = mix(swC, vec3(0.2, 0.27, 0.07), swScum * 0.85);   // carpets of floating fern near the banks
vec3 swV = normalize(cameraPosition - vSwW); swFr = pow(1.0 - clamp(swV.y, 0.0, 1.0), 4.0) * (1.0 - swScum * 0.8);
diffuseColor.rgb = swC * (1.0 - swFr * 0.75);
diffuseColor.a *= mix(0.72, 0.95, smoothstep(0.05, 0.6, vDep));`)
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += uSky * swFr * 0.62;");
    };
    wm.customProgramCacheKey = () => "swampwater99";
    const im = new THREE.MeshStandardMaterial({ color: 0xc9dde2, roughness: 0.32, metalness: 0.05 });
    if (nT) { const t = nT.clone(); t.repeat.set(1 / 3, 1 / 3); t.needsUpdate = true; im.normalMap = t; im.normalScale.set(0.18, 0.18); }
    this._waterMat = wm; this._waterN = nT; this._iceMat = im; this._waterMeshes = [];
    for (let cj = 0; cj < GI.nj; cj += CH) for (let ci = 0; ci < GI.ni; ci += CH) {
      const nx = Math.min(CH, GI.ni - ci), nz = Math.min(CH, GI.nj - cj), W1 = nx + 1, wIdx = [], iIdx = [];
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const ix = GI.i0 + ci + i, iz = GI.j0 + cj + j; if (!swampCell(ix, iz)) continue;
        const lo = Math.min(swampNode(ix, iz), swampNode(ix + 1, iz), swampNode(ix, iz + 1), swampNode(ix + 1, iz + 1));
        if (lo >= W - 0.005) continue;
        const a = j * W1 + i, b = (j + 1) * W1 + i, c = (j + 1) * W1 + i + 1, d = j * W1 + i + 1;
        (inStillPond((ix + 0.5) * G, (iz + 0.5) * G, 4) ? iIdx : wIdx).push(a, b, d, b, c, d);
      }
      if (!wIdx.length && !iIdx.length) continue;
      const N = W1 * (nz + 1), pos = new Float32Array(N * 3), uv = new Float32Array(N * 2), dep = new Float32Array(N);
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const k = j * W1 + i, ix = GI.i0 + ci + i, iz = GI.j0 + cj + j; pos[k * 3] = ix * G; pos[k * 3 + 1] = W; pos[k * 3 + 2] = iz * G; uv[k * 2] = ix * G; uv[k * 2 + 1] = -iz * G; dep[k] = Math.max(0, W - swampNode(ix, iz)); }
      for (const [list, m, y] of [[wIdx, wm, 0], [iIdx, im, 0.02]]) {
        if (!list.length) continue;
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(y ? pos.map((v, q) => (q % 3 === 1 ? v + y : v)) : pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setAttribute("dep", new THREE.BufferAttribute(dep, 1));
        geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(N * 3).map((v, q) => (q % 3 === 1 ? 1 : 0)), 3)); geo.setIndex(list); geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; if (m === wm) mesh.renderOrder = 1; this.scene.add(mesh); this._waterMeshes.push(mesh);
      }
    }
  }

  // ---------------------------------------------------------------- the trees: the forest's own spots, drawn as swamp trees
  treeKind(x, z) {
    const above = -swampDepth(x, z), h = swampHash(x, z, 7);
    if (above < 0.22) return "sw_cypress";                                   // in and at the water: bald cypress
    if (above < 0.6) return h < 0.55 ? "sw_scaletree" : "sw_cypress";        // the wet flats: scale trees with diamond bark
    if (above > 2.2) return h < 0.6 ? "sw_araucaria" : "sw_ginkgo";           // the hill: monkey-puzzles and ginkgos
    return h < 0.38 ? "sw_araucaria" : h < 0.68 ? "sw_ginkgo" : h < 0.86 ? "sw_scaletree" : "sw_cypress";
  }
  buildTrees() {
    const w = this.w, pos = [...(w.swampTrees99 || [])], byKind = {};
    for (const p of pos) { const k = this.treeKind(p[0], p[1]); (byKind[k] ||= []).push(p); }
    this._treeKinds = Object.fromEntries(Object.entries(byKind).map(([k, a]) => [k, a.length]));
    const dummy = new THREE.Object3D(), m4 = new THREE.Matrix4();
    for (const kind of TREES) {
      const list = byKind[kind], asset = this.assets.glb[kind]; if (!list || !asset) continue;
      const cells = new Map(); for (const p of list) { const k = Math.floor(p[0] / CELL) * 1000 + Math.floor(p[1] / CELL); let a = cells.get(k); if (!a) cells.set(k, (a = [])); a.push(p); }
      const meshes = []; asset.model.traverse((o) => { if (o.isMesh) meshes.push(o); });
      for (const src of meshes) {
        src.updateWorldMatrix(true, false);
        for (const arr of cells.values()) {
          const inst = new THREE.InstancedMesh(src.geometry, src.material, arr.length);
          arr.forEach(([x, z, s, rot], i) => { dummy.position.set(x, swampGround(x, z) - 0.06, z); dummy.rotation.set(0, rot, 0); dummy.scale.setScalar(s); dummy.updateMatrix(); m4.multiplyMatrices(dummy.matrix, src.matrixWorld); inst.setMatrixAt(i, m4); });
          inst.instanceMatrix.needsUpdate = true; inst.computeBoundingSphere(); this.scene.add(inst); (w.treeChunks ||= []).push(inst);
        }
      }
      // hanging moss on the cypresses and the scale trees
      if (kind === "sw_cypress" || kind === "sw_scaletree") {
        const r = this.dice(0x5a99a1 + kind.length);
        for (const [x, z, s, rot] of list) { const n = kind === "sw_cypress" ? 2 + Math.floor(r() * 3) : Math.floor(r() * 2); const gy = swampGround(x, z), H = 13 * s;
          for (let i = 0; i < n; i++) { const a = rot + i * 2.1 + r() * 0.8, rr = (0.9 + r() * 1.3) * s; this.plant("hangmoss", x + Math.cos(a) * rr, z + Math.sin(a) * rr, s * (0.8 + r() * 0.5), r() * Math.PI, { y: gy + H * (0.48 + r() * 0.2) }); } }
      }
    }
  }

  // ---------------------------------------------------------------- the plants (own dice, scattered by how wet the ground is)
  buildPlants() {
    const w = this.w, B = swampBounds(), r = this.dice(0x5a9901), SP = 6.5, S = SW(), L = S.lab;
    const nearTree = (x, z, d) => { for (const t of w.treesNear(x, z)) if (Math.hypot(t.x - x, t.z - z) < d + t.r) return true; return false; };
    for (let z = B.z0 + SP / 2; z < B.z1; z += SP) for (let x = B.x0 + SP / 2; x < B.x1; x += SP) {
      const px = x + (r() - 0.5) * SP * 0.9, pz = z + (r() - 0.5) * SP * 0.9, a = r(), b = r(), c = r(), yaw = r() * Math.PI * 2, sc = 0.75 + r() * 0.6;
      if (!inSwamp(px, pz) || swampEdgeDist(px, pz) < 2.5) continue;
      if (inLabTrench(px, pz, 4) || (px > L.trench.x0 - 16 && px < L.trench.x0 && Math.abs(pz - (L.trench.z0 + L.trench.z1) / 2) < 8)) continue;   // the way to the lab door stays open
      if (this.kept(px, pz) || nearTree(px, pz, 0.9)) continue;
      const d = swampDepth(px, pz), still = inStillPond(px, pz, 9), frost = still;
      if (inStillPond(px, pz, 0.5)) continue;   // the ice itself is bare
      if (d > 0.9) { if (a < 0.1) this.plant("waterfern", px, pz, 0.9 + b, yaw, { y: S.waterY + 0.015 }); continue; }
      if (d > 0.05) {
        if (a < 0.42) this.plant("waterfern", px, pz, 0.8 + b * 1.4, yaw, { y: S.waterY + 0.015 });
        if (d < 0.35 && b < 0.3) this.plant("horsetail", px + 1.2, pz - 0.7, sc, yaw);
        if (d < 0.25 && c < 0.07) this.plant("sw_horsetail", px - 0.8, pz + 0.9, 0.8 + r() * 0.5, yaw, { cut: true });
        continue;
      }
      if (d > -0.4) {
        if (a < 0.45) this.plant("horsetail", px, pz, sc, yaw, { frost });
        if (b < 0.35) this.plant("liverwort", px + 1.4, pz + 0.6, 0.8 + c, yaw, { frost });
        if (c < 0.12 || (still && c < 0.4)) this.plant("sw_horsetail", px - 1.1, pz - 0.9, 0.85 + r() * 0.5, yaw, { cut: true, frost });
        if (r() < 0.15) this.plant("fern", px - 1.6, pz + 1.3, sc, yaw, { frost });
        continue;
      }
      const hill = d < -2.5;
      if (a < (hill ? 0.45 : 0.5)) this.plant("fern", px, pz, sc, yaw, { frost });
      if (b < 0.18) this.plant("frond", px + 1.5, pz - 1.1, sc * 1.2, yaw + 1, { frost });
      if (!hill && c < 0.2) this.plant("liverwort", px - 1.3, pz + 1.2, 0.8 + a, yaw, { frost });
      const q = r();
      if (q < (hill ? 0.05 : 0.07)) this.plant("sw_treefern", px + 0.4, pz + 0.4, 0.75 + r() * 0.55, yaw, { frost, lean: (r() - 0.5) * 0.12 });
      else if (q < (hill ? 0.14 : 0.13)) this.plant("sw_cycad", px - 0.5, pz + 0.3, 0.7 + r() * 0.6, yaw, { frost });
      else if (q < (hill ? 0.16 : 0.17)) this.plant("cycadtop", px, pz - 0.6, 0.7 + r() * 0.5, yaw, { frost });
      else if (!hill && q < 0.21) this.plant("horsetail", px, pz, sc, yaw, { frost });
      else if (still && q < 0.5) this.plant("sw_horsetail", px, pz, 0.9 + r() * 0.4, yaw, { cut: true, frost });
    }
  }
  loadSprites() {
    const cv = document.createElement("canvas"); cv.width = 2048; cv.height = 1024;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; this._atlas = tex;
    SPR.forEach((id, k) => { const im = new Image(); im.onload = () => { const c = cv.getContext("2d"); c.drawImage(im, (k % 4) * 512 + 8, Math.floor(k / 4) * 512 + 8, 496, 496); tex.needsUpdate = true; }; im.src = `./assets/tex/${id}.png${ASSET_V}`; });
    const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, metalness: 0, vertexColors: true });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = this._uTime;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float sway;\nuniform float uT;").replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat swA = sin(uT * 1.3 + position.x * 0.21 + position.z * 0.17) * 0.5 + sin(uT * 2.3 + position.x * 0.6) * 0.25;\ntransformed.x += swA * sway * 0.11; transformed.z += swA * sway * 0.07;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(mat3(viewMatrix) * vec3(0.0, 1.0, 0.0));\nnonPerturbedNormal = normal;");
    };
    mat.customProgramCacheKey = () => "swampsprite99";
    this._sprMat = mat;
  }
  // every sprite and 3D plant, drawn in 128 m blocks: one merged sprite mesh and one instanced mesh per 3D kind per block
  buildPlantMeshes() {
    const w = this.w, S = SW(), cellOf = (x, z) => Math.floor(x / CELL) * 1000 + Math.floor(z / CELL);
    // sprites
    const cells = new Map(); for (const s of this._sprites) { const k = cellOf(s.x, s.z); let a = cells.get(k); if (!a) cells.set(k, (a = [])); a.push(s); }
    const SIZE = { 0: [1.5, 1.2], 1: [1.3, 0.04], 2: [0.9, 1.4], 3: [1.3, 1.0], 4: [1.6, 0], 5: [1.1, 2.8], 6: [2.0, 1.5] };
    for (const arr of cells.values()) {
      const P = [], N = [], U = [], C = [], Wt = [], I = [];
      for (const s of arr) {
        const [bw, bh] = SIZE[s.k], wd = (s.w || bw) * s.sc, ht = (s.h || bh) * s.sc, gy = s.y !== undefined ? s.y : swampGround(s.x, s.z) - 0.03;
        const u0 = (s.k % 4) / 4 + 0.004, u1 = u0 + 0.242, v1 = 1 - Math.floor(s.k / 4) * 0.5 - 0.008, v0 = v1 - 0.484;
        const h = swampHash(s.x, s.z, 3), tint = s.frost ? [0.86, 0.95, 1.05] : [0.88 + h * 0.24, 0.92 + h * 0.14, 0.82 + (1 - h) * 0.2];
        const quad = (pts, sw, foot = 1) => { const o = P.length / 3; for (let q = 0; q < 4; q++) { P.push(...pts[q]); N.push(0, 1, 0); const f = q < 2 ? foot : 1; C.push(tint[0] * f, tint[1] * f, tint[2] * f); Wt.push(sw[q]); } U.push(u0, v0, u1, v0, u1, v1, u0, v1); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
        const cs = Math.cos(s.yaw), sn = Math.sin(s.yaw);
        if (s.kind === "waterfern" || s.kind === "liverwort") {   // flat on the water or the mud
          const hw = wd / 2, y = gy + (s.kind === "liverwort" ? 0.04 : 0), cr = (a, b) => [s.x + a * cs - b * sn, y, s.z + a * sn + b * cs];
          quad([cr(-hw, -hw), cr(hw, -hw), cr(hw, hw), cr(-hw, hw)], [0, 0, 0, 0]);
        } else if (s.kind === "hangmoss") {                        // hangs from a branch (its top is the anchor)
          for (const ang of [0, Math.PI / 2]) { const c2 = Math.cos(s.yaw + ang), s2 = Math.sin(s.yaw + ang), hw = wd / 2; quad([[s.x - hw * c2, gy - ht, s.z - hw * s2], [s.x + hw * c2, gy - ht, s.z + hw * s2], [s.x + hw * c2, gy, s.z + hw * s2], [s.x - hw * c2, gy, s.z - hw * s2]], [1, 1, 0, 0]); }
        } else {                                                    // two crossed panels standing on the ground
          for (const ang of [0, Math.PI / 2]) { const c2 = Math.cos(s.yaw + ang), s2 = Math.sin(s.yaw + ang), hw = wd / 2; quad([[s.x - hw * c2, gy, s.z - hw * s2], [s.x + hw * c2, gy, s.z + hw * s2], [s.x + hw * c2, gy + ht, s.z + hw * s2], [s.x - hw * c2, gy + ht, s.z - hw * s2]], [0, 0, 1, 1], 0.62); }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); geo.setAttribute("sway", new THREE.Float32BufferAttribute(Wt, 1)); geo.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(I, 1) : new THREE.Uint16BufferAttribute(I, 1)); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, this._sprMat); m.boundingSphere = geo.boundingSphere; this.scene.add(m); (w.treeChunks ||= []).push(m);   // world.cullFog reads .boundingSphere (an InstancedMesh carries its own)
    }
    this._spriteCount = this._sprites.length;
    // 3D plants: an instanced mesh per kind per block; the ones you can cut keep their slot (cut = scaled to nothing, regrows)
    const dummy = new THREE.Object3D(), m4 = new THREE.Matrix4(), frostCol = new THREE.Color(0.8, 0.92, 1.05), white = new THREE.Color(1, 1, 1);
    this._plantCounts = {};
    for (const kind of PLANT3D) {
      const list = this._plants[kind], asset = this.assets.glb[kind]; if (!list || !list.length || !asset) continue;
      this._plantCounts[kind] = list.length;
      const pc = new Map(); for (const p of list) { const k = cellOf(p.x, p.z); let a = pc.get(k); if (!a) pc.set(k, (a = [])); a.push(p); }
      const meshes = []; asset.model.traverse((o) => { if (o.isMesh) meshes.push(o); });
      for (const arr of pc.values()) {
        const insts = meshes.map((src) => { src.updateWorldMatrix(true, false); const inst = new THREE.InstancedMesh(src.geometry, src.material, arr.length); inst.userData.src = src; return inst; });
        arr.forEach((p, i) => {
          p.y0 = p.y !== undefined ? p.y : swampGround(p.x, p.z) - 0.04; p.insts = insts; p.idx = i; p.kind = kind;
          for (const inst of insts) { dummy.position.set(p.x, p.y0, p.z); dummy.rotation.set(p.lean, p.yaw, 0); dummy.scale.setScalar(p.sc); dummy.updateMatrix(); m4.multiplyMatrices(dummy.matrix, inst.userData.src.matrixWorld); inst.setMatrixAt(i, m4); if (arr.some((q) => q.frost)) inst.setColorAt(i, p.frost ? frostCol : white); }
          if (p.cut) this._shoots.push(p);
        });
        for (const inst of insts) { inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true; inst.computeBoundingSphere(); this.scene.add(inst); (w.treeChunks ||= []).push(inst); }
      }
    }
    // the cuttable horsetails, in 16 m cells for the prompt
    this._shootGrid = new Map(); for (const p of this._shoots) { p.left = 1; p.regrowT = 0; p.still = inStillPond(p.x, p.z, 10); const k = Math.floor(p.x / 16) * 100003 + Math.floor(p.z / 16); let a = this._shootGrid.get(k); if (!a) this._shootGrid.set(k, (a = [])); a.push(p); }
    this._plants = null; this._sprites = null;
  }
  setShoot(p, s) {   // s = 0..1 (how far it has grown back)
    const dummy = this._dm || (this._dm = new THREE.Object3D()), m4 = this._m4 || (this._m4 = new THREE.Matrix4());
    for (const inst of p.insts) { dummy.position.set(p.x, p.y0, p.z); dummy.rotation.set(p.lean, p.yaw, 0); dummy.scale.set(p.sc, p.sc * Math.max(0.0001, s), p.sc); dummy.updateMatrix(); m4.multiplyMatrices(dummy.matrix, inst.userData.src.matrixWorld); inst.setMatrixAt(p.idx, m4); inst.instanceMatrix.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- the mist that hangs over the water, and the rain
  buildMist() {
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 128; const c = cv.getContext("2d");
    let seed = 99; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 70; i++) { const x = 30 + rnd() * 196, y = 40 + rnd() * 50, r = 18 + rnd() * 38, gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(255,255,255,0.16)"); gr.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = gr; c.fillRect(0, 0, 256, 128); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: 0xc8c08e, opacity: 1 });
    this._mistK = { value: 0 };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uMistK = this._mistK;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vMistW;").replace("#include <project_vertex>", "#include <project_vertex>\nvMistW = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vMistW; uniform float uMistK;").replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.a *= uMistK * smoothstep(3.0, 12.0, distance(cameraPosition, vMistW));");
    };
    mat.customProgramCacheKey = () => "swampmist99";
    const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0);
    const N = 34, inst = new THREE.InstancedMesh(geo, mat, N); inst.frustumCulled = false; inst.visible = false; inst.renderOrder = 3; this.scene.add(inst);
    this._mist = { inst, mat, list: [], N };
    for (let i = 0; i < N; i++) this._mist.list.push({ x: 0, z: 0, y: 0, w: 10, h: 3, vx: 0, vz: 0, on: false });
  }
  buildRain() {
    const N = 1400, pos = new Float32Array(N * 6), geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0x9aa595, transparent: true, opacity: 0.32, depthWrite: false });
    const lines = new THREE.LineSegments(geo, mat); lines.frustumCulled = false; lines.visible = false; this.scene.add(lines);
    const drops = new Float32Array(N * 3); for (let i = 0; i < N; i++) { drops[i * 3] = (Math.random() - 0.5) * 44; drops[i * 3 + 1] = Math.random() * 24; drops[i * 3 + 2] = (Math.random() - 0.5) * 44; }
    this._rainMesh = { lines, pos, drops, N, mat };
  }
  // the forest just outside the line is dying: browner and paler, the nearer the swamp the worse (the trees do not move)
  sickBand() {
    const w = this.w, B = swampBounds(), m4 = new THREE.Matrix4(), c = new THREE.Color(), white = new THREE.Color(1, 1, 1); let n = 0;
    for (const inst of w.treeChunks || []) {
      if (!inst.isInstancedMesh) continue; const s = inst.boundingSphere; if (!s) continue;
      if (s.center.x + s.radius < B.x0 - 40 || s.center.x - s.radius > B.x1 + 40 || s.center.z + s.radius < B.z0 - 40 || s.center.z - s.radius > B.z1 + 40) continue;
      let any = false; const ks = [];
      for (let i = 0; i < inst.count; i++) { inst.getMatrixAt(i, m4); const x = m4.elements[12], z = m4.elements[14], e = swampEdgeDist(x, z); const k = e < 0 && e > -30 ? smooth((30 + e) / 30) * (0.55 + 0.45 * swampHash(x, z, 11)) : 0; ks.push(k); if (k > 0.02) any = true; }
      if (!any) continue;
      ks.forEach((k, i) => { c.copy(white).lerp(c.setRGB(0.98, 0.74, 0.46), k * 0.85); inst.setColorAt(i, c); if (k > 0.02) n++; });
      inst.instanceColor.needsUpdate = true;
    }
    this._sick = n;
  }

  // ---------------------------------------------------------------- after every placement: turn the swamp on (main.js, before the save reads the world)
  applyEdge99() {
    const g = this.g, w = this.w, f = g.forest, rep = { mush: 0, trunks: 0, gone: 0, apples: 0, grass: 0, under: 0 };
    const old = (x, z) => w.groundHeight(x, z, 999);
    // what stands on the old ground, and its height there
    const mush = [], trunks = [];
    if (f) {
      for (const s of f.pickups || []) {
        if (!inSwamp(s.x, s.z)) continue;
        if (s.kind === "mushroom") { mush.push({ s, y: old(s.x, s.z), m: (s.shrooms || []).map((q) => old(q.x, q.z)) }); continue; }
        s.n = 0; s.max = 0; s.gone99 = true; f.setPickVisible(s, false); rep.gone++;   // the wild flowers and herbs go (Jordi)
      }
      (f.trunks || []).forEach((t, i) => {
        const n = Math.max(3, Math.round(t.L / 1.4)), segs = [];
        for (let k = 0; k < n; k++) { const u = (k + 0.5) / n - 0.5, px = t.x + t.ux * u * t.L, pz = t.z + t.uz * u * t.L; if (inSwamp(px, pz)) segs.push([px, pz, old(px, pz)]); }
        if (segs.length || inSwamp(t.x, t.z)) trunks.push({ t, i, y: old(t.x, t.z), segs });
      });
    }
    setSwampOn(true);
    const now = (x, z) => w.groundHeight(x, z, 999);
    for (const q of mush) {
      const d = now(q.s.x, q.s.z) - q.y; q.s.y += d; (q.s.shrooms || []).forEach((m, k) => { m.y += now(m.x, m.z) - q.m[k]; });
      f.setPickVisible(q.s, q.s.n > 0); rep.mush++; if (swampDepth(q.s.x, q.s.z) > 0.05) rep.under++;
    }
    const m4 = new THREE.Matrix4();
    for (const q of trunks) {
      const d = now(q.t.x, q.t.z) - q.y;
      if (f.trunkMesh && Math.abs(d) > 0.003) { f.trunkMesh.getMatrixAt(q.i, m4); m4.elements[13] += d; f.trunkMesh.setMatrixAt(q.i, m4); f.trunkMesh.instanceMatrix.needsUpdate = true; }
      for (const [px, pz, oy] of q.segs) { const dy = now(px, pz) - oy; for (const b of w.boxes) if (Math.abs(b.minX - (px - 0.75)) < 1e-6 && Math.abs(b.minZ - (pz - 0.75)) < 1e-6 && Math.abs(b.maxX - (px + 0.75)) < 1e-6) { b.minY += dy; b.maxY += dy; } }
      rep.trunks++;
    }
    if (f && f.trunkMesh && f.trunkMesh.computeBoundingSphere) f.trunkMesh.computeBoundingSphere();
    // the apple trees and their apples go (Jordi); their trunks' colliders with them
    for (const t of w.appleTreeMeshes || []) if (inSwamp(t.position.x, t.position.z)) {
      t.visible = false; rep.apples++;
      const k = w.gridKey(t.position.x, t.position.z), arr = w.treeGrid.get(k); if (arr) { const i = arr.findIndex((c) => !c.tag && c.r === 0.5 && Math.abs(c.x - t.position.x) < 1e-6 && Math.abs(c.z - t.position.z) < 1e-6); if (i >= 0) arr.splice(i, 1); }
    }
    for (const a of w.apples || []) if (inSwamp(a.x, a.z)) { a.gone = true; a.taken = true; a.mesh.visible = false; }
    // the grass tufts inside go (Jordi): no grass in a Cretaceous swamp
    const gi = w.grassInst;
    if (gi) { for (let i = 0; i < (w.grassTotal || 0); i++) { gi.getMatrixAt(i, m4); const e = m4.elements; if (inSwamp(e[12], e[14])) { for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) e[k] = 0; gi.setMatrixAt(i, m4); rep.grass++; } } gi.instanceMatrix.needsUpdate = true; }   /* size 0, the spot kept */
    this._edge = rep;
    this._map = null;
    return rep;
  }

  // ---------------------------------------------------------------- the world's questions
  // groundHeight: the lab's floor overrides the hill over it; the ice and the walkways are floors you may stand on
  floor(x, z, y, cands) {
    if (!inSwamp(x, z)) return null;
    const lf = this.lab.floor ? this.lab.floor(x, z, y) : null; if (lf !== null && lf !== undefined) return lf;
    if (inStillPond(x, z, 0) && y > SW().waterY - 0.6) cands.push(SW().waterY + 0.03);
    if (this.props.floorCands) this.props.floorCands(x, z, y, cands);
    return null;
  }
  surface(x, z, y) {
    const s = (this.lab.surface && this.lab.surface(x, z, y)) || (this.props.surface && this.props.surface(x, z, y)); if (s) return s;
    if (inStillPond(x, z, 0) && Math.abs(y - SW().waterY) < 0.3) return "stone";
    return null;
  }
  isSafe(x, z, y) { return !!(this.lab.isSafe && this.lab.isSafe(x, z, y)); }
  envK(p, k) { try { const v = this.lab.envK ? this.lab.envK(p, k) : null; return v === undefined ? null : v; } catch (e) { return null; } }   // main.js: the light inside the lab (null = not inside)
  applyFog(scene) { if (this.lab.applyFog) this.lab.applyFog(scene); }
  // how fast you can move here (1 = as anywhere else): the soft banks hold you, the deep water drags, the sucking mud holds you fast
  slow(x, z, y) {
    if (!swampOn() || !swampCellAt(x, z)) return 1;
    const W = SW().waterY; if (y > W + 0.5 && y > swampGround(x, z) + 0.3) return 1;   // on a walkway, a dock, the lab hill's top
    if (inStillPond(x, z, 0)) return 1;
    const d = swampDepth(x, z), m = swampMud(x, z);
    if (m > 0.4 && swampNoise(x, z, 9, 5) > 0.74) return 0.34;   // sucking mud
    return 1 - 0.28 * m - 0.34 * clamp01(d / 0.9);
  }
  playerSlow(pl) {   // player.js, every frame: the same as slow(), and the sucking mud says so (at most once a minute and a half)
    const s = this.slow(pl.pos.x, pl.pos.z, pl.pos.y);
    if (s < 0.4 && this._t - (this._mudT ?? -999) > 90) { this._mudT = this._t; this.toast(STR.swamp.mud); if (this.g.audio.buf && this.g.audio.buf.mud) this.g.audio.play("mud", { vol: 0.7 }); }
    return s;
  }
  inSuckingMud(x, z) { return swampOn() && swampCellAt(x, z) && swampMud(x, z) > 0.4 && swampNoise(x, z, 9, 5) > 0.74; }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    const g = this.g, p = g.player, w = this.w; if (!p) return;
    this._t += dt; this._uTime.value = this._t;
    const k = this._k = w.swampK = swampK(p.pos.x, p.pos.z), nk = w.nightK || 0;   // world.updateEnv mixes the swamp's light and mist by this
    if (k > 0.6 && !this.entered) { this.entered = true; this.toast(STR.swamp.enter); }
    if (k > 0.3) this.seen = true;
    if (this._waterN) this._waterN.offset.set((this._t * 0.006) % 1, (this._t * 0.0035) % 1);
    if (this._uSky && this.scene.fog) this._uSky.value.copy(this.scene.fog.color);   // the water mirrors the mist's colour
    // the Still Pond: cold, still, and what is cut there grows back while you watch
    if (inStillPond(p.pos.x, p.pos.z, 14)) { if (!this._stillToast) { this._stillToast = true; this.toast(STR.swamp.stillCold); } } else if (!inStillPond(p.pos.x, p.pos.z, 40)) this._stillToast = false;
    for (const s of this._regrow || []) {
      s.regrowT -= dt;
      if (s.still) { if (s.regrowT < 1.2) this.setShoot(s, smooth(1 - s.regrowT / 1.2)); if (s.regrowT <= 0) { s.left = 1; this.setShoot(s, 1); if (Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < 14) this.toast(STR.swamp.stillRegrow); } }
      else if (s.regrowT <= 0) { s.left = 1; this.setShoot(s, 1); }
    }
    if (this._regrow) this._regrow = this._regrow.filter((s) => s.left < 1);
    this.updateMist(dt, k, nk);
    this.updateRain(dt, k);
    // the swamp's sounds: its day and night chorus, the rain (crickets and birds are ducked in main.js)
    const A = g.audio;
    if (A && A.loopMix) { const mu = 1 - (this.lab.muffle ? this.lab.muffle(p) : 0); A.loopMix("swampDay", k * (1 - nk) * mu, 0.55); A.loopMix("swampNight", k * nk * mu, 0.6); A.loopMix("swRain", this._rain.k * k * mu, 0.75); A.humMix(this.lab.hum ? this.lab.hum(p) : 0); }   /* update 99: the lab's walls keep the chorus and the rain out */
    try { this.props.update(dt); } catch (e) { if (!this._pe) { this._pe = 1; console.error("swamp props", e); } }
    try { this.lab.update(dt); } catch (e) { if (!this._le) { this._le = 1; console.error("swamp lab", e); } }
    try { this.life.update(dt); } catch (e) { if (!this._fe) { this._fe = 1; console.error("swamp life", e); } }
    this._dt = dt; this.quetz.update(dt);   /* update 100 */
  }
  // after the world's light is set for the frame: lightning, and the volcano's glow fades out inside the swamp
  afterEnv() {
    const w = this.w, r = this._rain;
    if (r.flash > 0 && w.lights && !(this.lab.under && this.lab.under(this.g.player))) { w.lights.hemi.intensity += r.flash * 2.2; w.lights.sun.intensity += r.flash * 0.8; }   /* update 99: no lightning under the lab's roof */
    try { this.quetz.applyMist(this._dt); } catch (e) { /* update 100: the mist that closes in round a Quetzalcoatlus */ }
  }
  updateMist(dt, k, nk) {
    const M = this._mist; if (!M) return;
    const want = k * (0.55 + 0.45 * nk) * (0.7 + 0.3 * this._rain.k);
    this._mistK.value += (want - this._mistK.value) * Math.min(1, dt * 0.8);
    M.inst.visible = this._mistK.value > 0.02; if (!M.inst.visible) return;
    M.mat.color.setRGB(0.78 - 0.5 * nk, 0.75 - 0.44 * nk, 0.55 - 0.3 * nk);
    const cam = this.g.camera.position, fx = -Math.sin(this.g.player.yaw), fz = -Math.cos(this.g.player.yaw), dummy = this._mdm || (this._mdm = new THREE.Object3D());
    M.list.forEach((m, i) => {
      if (!m.on || Math.hypot(m.x - cam.x, m.z - cam.z) > 60) {   // a new bank of mist, ahead of you more often than behind, over low wet ground
        for (let t = 0; t < 6; t++) { const a = Math.atan2(fx, fz) + (Math.random() - 0.5) * (Math.random() < 0.7 ? 2.2 : 6.2), d = 14 + Math.random() * 42, x = cam.x + Math.sin(a) * d, z = cam.z + Math.cos(a) * d; if (!inSwamp(x, z) || swampDepth(x, z) < -0.5) continue; m.x = x; m.z = z; m.y = SW().waterY - 0.1 + Math.random() * 0.5; m.w = 9 + Math.random() * 9; m.h = 2.2 + Math.random() * 2.6; m.vx = 0.25 + Math.random() * 0.3; m.vz = (Math.random() - 0.5) * 0.2; m.on = true; break; }
      }
      m.x += m.vx * dt; m.z += m.vz * dt;
      dummy.position.set(m.x, m.y, m.z); dummy.rotation.set(0, Math.atan2(cam.x - m.x, cam.z - m.z), 0); dummy.scale.set(m.on ? m.w : 0.001, m.on ? m.h : 0.001, 1); dummy.updateMatrix(); M.inst.setMatrixAt(i, dummy.matrix);
    });
    M.inst.instanceMatrix.needsUpdate = true;
  }
  updateRain(dt, k) {
    const r = this._rain, R = this._rainMesh, g = this.g;
    r.t -= dt; if (r.t <= 0) { r.on = !r.on; r.t = r.on ? 90 + Math.random() * 120 : 360 + Math.random() * 480; }
    r.k += ((r.on ? 1 : 0) - r.k) * Math.min(1, dt * 0.25);
    r.flash = Math.max(0, r.flash - dt * 6);
    if (r.on && r.k > 0.6 && k > 0.3) { r.thunderT -= dt; if (r.thunderT <= 0) { r.thunderT = 14 + Math.random() * 30; r.flash = 1; setTimeout(() => { r.flash = 0.7; }, 140); const delay = 400 + Math.random() * 2600; setTimeout(() => { if (g.audio && g.audio.buf && g.audio.buf.swThunder) g.audio.play("swThunder", { vol: 0.5 + 0.4 * (1 - delay / 3000) }); }, delay); } }
    const vis = r.k * k * (this.lab.under && this.lab.under(g.player) ? 0 : 1); R.lines.visible = vis > 0.04; if (!R.lines.visible) return;   /* update 99: no rain under the lab's roof */
    R.mat.opacity = 0.32 * vis;
    const cam = g.camera.position, P = R.pos, D = R.drops;
    for (let i = 0; i < R.N; i++) {
      let y = D[i * 3 + 1] - dt * 21; if (y < 0) { y += 24; D[i * 3] = (Math.random() - 0.5) * 44; D[i * 3 + 2] = (Math.random() - 0.5) * 44; } D[i * 3 + 1] = y;
      const x = cam.x + D[i * 3], z = cam.z + D[i * 3 + 2], yy = cam.y - 8 + y, o = i * 6;
      P[o] = x; P[o + 1] = yy; P[o + 2] = z; P[o + 3] = x + 0.08; P[o + 4] = yy + 0.7; P[o + 5] = z + 0.03;
    }
    R.lines.geometry.attributes.position.needsUpdate = true;
  }
  // the music: the swamp's own track inside it (a chase overrides, in main.js)
  music() { return this._k > 0.55 && this.g.audio.buf && this.g.audio.buf.swamp ? "swamp" : null; }
  danger() { return !!(this.life.danger && this.life.danger()) || this.quetz.danger(); }

  // ---------------------------------------------------------------- what you can do here
  interact(consider, p) {
    const S = STR.swamp;
    if (!swampOn() || !inSwamp(p.pos.x, p.pos.z)) { this.lab.interact && this.lab.interact(consider, p); return; }
    // cut horsetail shoots from a giant horsetail (the Edmontosaurus's favourite)
    const k0x = Math.floor(p.pos.x / 16), k0z = Math.floor(p.pos.z / 16);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const arr = this._shootGrid && this._shootGrid.get((k0x + a) * 100003 + (k0z + b)); if (!arr) continue;
      for (const s of arr) {
        if (s.left < 1) continue; const d = Math.hypot(s.x - p.pos.x, s.z - p.pos.z); if (d > 3) continue;
        consider(s.x, s.z, s.y0 + 0.4, `${S.cutShoots} [${STR.interact}]`, () => {
          const n = 1 + (swampHash(s.x, s.z, this.g.dayNum) < 0.4 ? 1 : 0);
          if (!p.inv.add("horsetail_shoots", n)) return this.toast(STR.inventoryFull);
          s.left = 0; s.regrowT = s.still ? 4 : 300 + swampHash(s.x, s.z, 9) * 300; this.setShoot(s, 0); (this._regrow ||= []).push(s);
          this.g.audio.sPickup(); this.g.ui.renderHotbar(p.inv);
        });
      }
    }
    try { this.props.interact(consider, p); } catch (e) { if (!this._pi) { this._pi = 1; console.error("swamp props", e); } }
    try { this.lab.interact(consider, p); } catch (e) { if (!this._li) { this._li = 1; console.error("swamp lab", e); } }
    try { this.life.interact(consider, p); } catch (e) { if (!this._fi) { this._fi = 1; console.error("swamp life", e); } }
  }
  // the Edmontosaurus ride: pick a swamp place you have found; the game waits while the list is open (life calls this)
  rideMenu(onGo) {
    const g = this.g, p = g.player, S = STR.swamp;
    const dests = SW().spots.filter((s) => g.discovered.has(s.id) && Math.hypot(s.x - p.pos.x, s.z - p.pos.z) > s.r + 12);
    if (!dests.length) { this.toast(S.rideNone); return false; }
    // update 100: a small map of the swamp; every place you found is a pin on it. W A S D or the arrows walk from pin to pin
    // by where they lie on the map, down from the lowest pin is Cancel; Enter, Space or F rides; Esc cancels; the mouse works too
    const B = swampBounds(), pad = 12, mw = B.x1 - B.x0 + 2 * pad, mh = B.z1 - B.z0 + 2 * pad, W = 640, H = Math.round(W * mh / mw);
    if (!this._map) this._map = this.bakeMap(pad);
    const fx = (x) => (x - (B.x0 - pad)) / mw * W, fy = (z) => (z - (B.z0 - pad)) / mh * H;
    const pins = dests.map((d) => ({ d, x: fx(d.x), y: fy(d.z), name: STR.locations[d.id] || d.id })).sort((a, b) => a.x - b.x);
    for (let it = 0; it < 12; it++) for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) {   // two places a few steps apart: their pins stand side by side
      const a = pins[i], b = pins[j], dx = b.x - a.x, dy = b.y - a.y, dd = Math.hypot(dx, dy), need = 30;
      if (dd >= need) continue; const ux = dd > 0.01 ? dx / dd : 1, uy = dd > 0.01 ? dy / dd : 0, k = (need - dd) / 2;
      a.x -= ux * k; a.y -= uy * k; b.x += ux * k; b.y += uy * k;
    }
    const placed = [];
    for (const q of pins) {   // the name under its pin - over it when another name is already there
      const w = q.name.length * 6.4 + 10; q.up = false;
      const hit = (up) => placed.some((r) => Math.abs(r.x - q.x) < (r.w + w) / 2 && Math.abs(r.y - (q.y + (up ? -21 : 21))) < 15);
      if (hit(false) && !hit(true)) q.up = true;
      if (q.y + 30 > H) q.up = true;
      placed.push({ x: q.x, y: q.y + (q.up ? -21 : 21), w });
    }
    const pinHtml = pins.map((q) => `<button id="swr_${q.d.id}" class="mapPin${q.up ? " up" : ""}" style="left:${(q.x / W * 100).toFixed(2)}%;top:${(q.y / H * 100).toFixed(2)}%"><i></i><span>${q.name}</span></button>`).join("");
    const you = `<div class="mapYou" style="left:${(clamp01(fx(p.pos.x) / W) * 100).toFixed(2)}%;top:${(clamp01(fy(p.pos.z) / H) * 100).toFixed(2)}%"></div>`;
    g.menuOpen = true;
    const s = g.ui.screen(`
      <h1 style="font-size:26px">${S.rideTitle}</h1>
      <p style="margin-bottom:10px">${S.rideLine}</p>
      <div class="mapNav" style="aspect-ratio:${W}/${H}"><canvas id="swrMap" width="${W}" height="${H}"></canvas>${you}${pinHtml}</div>
      <p class="sub" style="margin-top:10px">${S.rideKeys || ""}</p>
      <button id="pnlClose">${S.rideCancel || STR.close}</button>`);
    const cv = s.querySelector("#swrMap"); if (cv) { const c = cv.getContext("2d"); c.fillStyle = "#b9ac84"; c.fillRect(0, 0, W, H); c.drawImage(this._map, 0, 0, W, H); }
    s.querySelector("#pnlClose").addEventListener("click", () => { g.ui.closeScreen(); g.resume(); });
    for (const q of pins) {
      const d = q.d, b = s.querySelector("#swr_" + d.id); if (!b) continue;
      b.addEventListener("click", async () => {
        g.ui.closeScreen(); g.resume(); g.menuOpen = true;
        if (onGo) try { onGo(d); } catch (e) { /* the ride goes on */ }
        await g.ui.fade(true, 700);
        const a = g.portals.arrival(d.id); p.pos.set(a.x, a.y + 0.2, a.z); if (p.vel) p.vel.set(0, 0, 0); if (typeof a.yaw === "number") p.yaw = a.yaw;
        this.toast(S.rideDone); await g.ui.fade(false, 600); g.menuOpen = false;
      });
    }
    g.ui.navIdx = 0; g.ui.refreshNav(s);
    return true;
  }
  onPlayerDeath() { try { this.life.onPlayerDeath && this.life.onPlayerDeath(); } catch (e) { /* */ } try { this.quetz.onPlayerDeath(); } catch (e) { /* */ } }
  // after a save is loaded: the lab's light and power, what was cut, laid on again
  afterLoad() {
    try { this.lab.afterLoad && this.lab.afterLoad(); } catch (e) { /* */ }
    try { this.props.afterLoad && this.props.afterLoad(); } catch (e) { /* */ }
    try { this.life.afterLoad && this.life.afterLoad(); } catch (e) { /* */ }
    try { this.quetz.afterLoad(); } catch (e) { /* */ }
  }

  // ---------------------------------------------------------------- the map: drawn from the start (the owner's choice, 16 Dec 2026), baked once
  paint(c, tx, ty, s, mini) {
    const B = swampBounds(), pad = 12;
    if (!this._map) this._map = this.bakeMap(pad);
    c.drawImage(this._map, tx(B.x0 - pad), ty(B.z0 - pad), (B.x1 - B.x0 + 2 * pad) * s, (B.z1 - B.z0 + 2 * pad) * s);
    /* update 100: no name written on the map - nothing else on it carries one */
  }
  bakeMap(pad) {
    const S = SW(), B = swampBounds(), mpp = 2, X0 = B.x0 - pad, Z0 = B.z0 - pad, W = Math.ceil((B.x1 - B.x0 + 2 * pad) / mpp), H = Math.ceil((B.z1 - B.z0 + 2 * pad) / mpp);
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d"), tx = (x) => (x - X0) / mpp, ty = (z) => (z - Z0) / mpp;
    let seed = 991; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const poly = () => { c.beginPath(); S.poly.forEach(([x, z], i) => (i ? c.lineTo(tx(x), ty(z)) : c.moveTo(tx(x), ty(z)))); c.closePath(); };
    c.save(); poly(); c.clip();
    c.fillStyle = "#6e6a42"; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 140; i++) { const x = rnd() * W, y = rnd() * H, r = 12 + rnd() * 40, gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rnd() < 0.5 ? "rgba(70,78,40,.35)" : "rgba(140,128,82,.3)"); gr.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = gr; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
    // the water: channels and pools, dark olive, with a pale bank line
    c.lineCap = "round"; c.lineJoin = "round";
    for (const pass of [0, 1]) {
      c.strokeStyle = pass ? "#3e4a34" : "rgba(168,156,110,.7)"; c.fillStyle = c.strokeStyle;
      for (const ch of S.channels) { c.lineWidth = (ch.w + (pass ? 0 : 5)) / mpp; c.beginPath(); ch.pts.forEach(([x, z], i) => (i ? c.lineTo(tx(x), ty(z)) : c.moveTo(tx(x), ty(z)))); c.stroke(); }
      for (const pl of S.pools) { if (pl.id === "still") continue; c.beginPath(); c.ellipse(tx(pl.x), ty(pl.z), (pl.rx + (pass ? 0 : 3)) / mpp, (pl.rz + (pass ? 0 : 3)) / mpp, 0, 0, Math.PI * 2); c.fill(); }
    }
    const st = S.pools.find((q) => q.id === "still"); if (st) { c.beginPath(); c.ellipse(tx(st.x), ty(st.z), st.rx / mpp, st.rz / mpp, 0, 0, Math.PI * 2); c.fillStyle = "#c8d4d4"; c.fill(); c.strokeStyle = "#6a7a7a"; c.lineWidth = 1; c.stroke(); }
    // the lab's hill: a shaded mound
    const LH = S.labHill; if (LH) { const gr = c.createRadialGradient(tx(LH.x) - 6, ty(LH.z) - 6, 2, tx(LH.x), ty(LH.z), LH.r / mpp); gr.addColorStop(0, "rgba(150,140,96,.9)"); gr.addColorStop(1, "rgba(110,106,66,0)"); c.fillStyle = gr; c.beginPath(); c.arc(tx(LH.x), ty(LH.z), LH.r / mpp, 0, Math.PI * 2); c.fill(); }
    // trees: small dark crowns where the swamp's trees stand
    for (const p of this.w.swampTrees99 || []) { if (rnd() < 0.45) continue; const x = tx(p[0]), y = ty(p[1]); c.beginPath(); c.arc(x, y, 1.4 + p[2] * 0.9, 0, Math.PI * 2); c.fillStyle = rnd() < 0.5 ? "rgba(46,58,32,.85)" : "rgba(60,72,38,.85)"; c.fill(); }
    // reeds: short ink strokes along the banks
    c.strokeStyle = "rgba(48,52,30,.6)"; c.lineWidth = 0.8;
    for (let i = 0; i < 900; i++) { const x = X0 + rnd() * W * mpp, z = Z0 + rnd() * H * mpp, d = swampDepth(x, z); if (d < -0.35 || d > 0.15) continue; const px = tx(x), py = ty(z); c.beginPath(); c.moveTo(px, py); c.lineTo(px + 0.6, py - 2.6); c.moveTo(px + 1.4, py); c.lineTo(px + 1.6, py - 2.1); c.stroke(); }
    c.restore();
    // the old fence: a broken ink line just inside the edge
    poly(); c.setLineDash([5, 3]); c.strokeStyle = "rgba(40,36,24,.75)"; c.lineWidth = 1.4; c.stroke(); c.setLineDash([]);
    return cv;
  }
}
