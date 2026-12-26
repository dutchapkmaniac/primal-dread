// update 81 (prompt 40): SKULL VALLEY. The south-east corner beyond the river's last bend: white sand between dark cliffs,
// the bones of dinosaurs far larger than anything alive - a skull the size of a hill with the eye-socket shelter inside it,
// a ribcage you walk through, a spine along a ridge, a whole skeleton lying in the sand - and tunnels bored through the
// cliffs. Three new animals: the Majungasaurus (the valley's T-Rex, with a horn bump that stuns), the Therizinosaurus (calm
// in its den unless you take its gift unfed; fed, it lets you sleep there), and the Pachycephalosaurus herds (one blocks,
// one rams from the side; only Eternial steel and the holy dagger kill it, and only from the side or behind).
// Hendrik the fossil hunter camps by the entrance: coffee, a pickaxe for five fossil veins (five a day), a spade, the
// collector's box for the ten fossils, and a reward for the full set (the amber amulet, the bone whistle or the fossil
// pickaxe). Bone treasure chests: the loot of any chest, no beetle, but one chest in five rattles and every hunter within
// sixty metres comes to look. Stones in the tunnels are mined with a pickaxe (fossil veins, and a fossil one time in a
// hundred, one in fifty with the fossil pickaxe); sand mounds are dug with the spade (bones, a Majungasaurus tooth, the
// same fossil roll).
import * as THREE from "three";
import { CFG } from "./config.js?v=105";
import { boneHeap, boneGeo, ribGeo, mergeAt, spineChain } from "./bones.js?v=105";   /* update 91 */
import { STR } from "../strings.js?v=105";
import { pickWeighted } from "./rng.js?v=105";
import { iconUrl } from "./items.js?v=105";
import { Inventory } from "./items.js?v=105";
import { riverProfileY } from "./desert.js?v=105";   /* update 101: the bank's sand strip lies on the river's own cross-section */
import { skullBank101, skullInside, skullH, skullCell, skullNode, skullGround, skullTunnels, skullHills, tunnelDist, segDist, skullToLocal, skullToWorld, boneAt, pointInPoly, skullDrawn, skullGrow, skullPeaks100, setSkullEdge, setSkullPass, skullPassDrawn, skullDrawInside, skullNew101, skullHills101, skullLine101, north101 } from "./skull_shape.js?v=105";
import { SkullDungeon } from "./skulldungeon.js?v=105";
import { SkullCave } from "./skullcave.js?v=105";   /* update 93 */   /* update 91 */
import { ClipAnimator } from "./skeletal.js?v=105";
import { meshyRig, driveMeshy, restOnly } from "./meshyrig.js?v=105";   /* update 85 */
import { clone as skeletonClone } from "three/addons/utils/SkeletonUtils.js";
let MAP_PAD = 60;   /* update 94: the map layer reaches the world's edge (the valley's mountains stand 53 m inside it) */

const K = () => CFG.skull;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
export const FOSSILS = ["fossil_dickinsonia", "fossil_trilobite", "fossil_anomalocaris", "fossil_eurypterid", "fossil_dunkleosteus",
  "fossil_ammonite", "fossil_eoraptor", "fossil_archaeopteryx", "fossil_velociraptor", "fossil_megalodon"];

export { skullInside, skullH };

export class SkullValley {
  constructor(g) {
    const S = K();
    this.g = g; this.w = g.world; this.t = 0; this.day = g.dayNum;
    this.w.skullZone = this;
    this.storage = new Inventory(CFG.storageSlots, CFG.storageStackMax);     // Hendrik's chest
    this.eyeStorage = new Inventory(CFG.storageSlots, CFG.storageStackMax);  // the shelter's chest
    this.eyeStorage.add("spade", 1);   // whoever lived here left their spade
    this.boxFill = FOSSILS.map(() => false);
    this.pickSold = 0; this.pickDay = g.dayNum; this.hendrikCoffeeDay = -1;
    this.whistleT = 0; this.howlT = 30 + g.rng() * 40; this.amuletLock = false; this.amuletOpenT = 0;
    this.stones = []; this.digs = []; this.dens = []; this.fires = []; this.floors = [];
    this.mining = null; this.digging = null;
    let seed = 7331; this.rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    this.boneMat = new THREE.MeshStandardMaterial({ color: 0xd9d2bf, roughness: 0.95, side: THREE.DoubleSide });
    this.darkMat = this.w.mat("t_darkcliff", 1, 1, 0x3b3c3e); if (this.darkMat.normalScale) this.darkMat.normalScale.set(0.28, 0.28);
    skullDrawn(() => skullPassDrawn(() => this.buildGround())); this.buildBank101();   /* update 98: the ground is drawn as the valley now is (out to the map's edge); everything placed below is laid out on the shape it always was */
    this.buildReach();
    this.buildTunnels();
    this.buildLandmarks();
    this.buildDungeon();
    this.buildCamp();
    this.buildDens();
    this.buildChests();
    this.buildStones();
    this.buildDigs();
    this.buildSolids();
    this.w.skullFloor = (x, z, y) => this.floorAt(x, z, y);
    this.w.skullTop = (x, z) => this.tunnelTop(x, z);   /* update 98: set last, so nothing placed while the valley was built stands any differently */
    this.w.skullRoof = (x, z, y) => this.dungeon ? this.dungeon.roofFor(x, z, y) : null; this.w.skullWall = (x, z, y) => !!this.dungeon && this.dungeon.wallAt(x, z, y);
    this.mapCache = { mini: this.bakeMap(true, MAP_PAD), full: this.bakeMap(false, MAP_PAD) };   /* update 91: baked while the game loads, never in play */
  }
  /* update 98: the valley's new edge goes on (main.js, before the fresh world is read for the save). What lay on rock that is gone,
     or on rock that rose, is set on the ground below or above it - the same x and z; the strip's trees leave; the maps are baked again. */
  applyEdge98() {
    const w = this.w, items = [];
    for (const L of [this.bones, this.rocks, this.stones, this.digs, this.fires]) for (const o of L || []) if (o && o.mesh) items.push(o);
    const old = items.map((o) => w.groundHeight(o.x, o.z, 999));
    setSkullEdge(true); setSkullPass(true);   /* update 99: the passes through the red line's cliff go on with the edge */
    let n = 0; items.forEach((o, i) => { const d = w.groundHeight(o.x, o.z, 999) - old[i]; if (Math.abs(d) > 0.005) { o.mesh.position.y += d; if (typeof o.y === "number") o.y += d; n++; } });
    this.reseated98 = n; this.treesCut98 = w.cutValleyTrees ? w.cutValleyTrees() : 0;
    if (K().fill101 && skullGrow() > 0) this.fill101();   /* update 101: the new ground gets what the old ground has */
    MAP_PAD = 135; this.mapHT = null; this.mapPX = null; this.mapHTx = null; this.mapPXx = null; this.mapCache = { mini: this.bakeMap(true, MAP_PAD), full: this.bakeMap(false, MAP_PAD) };
    if (skullGrow() > 0) { const E = this.mapExt(); this.mapCache.minix = this.bakeMap(true, MAP_PAD, null, E); this.mapCache.fullx = this.bakeMap(false, MAP_PAD, null, E); }   /* update 100: the new ground's picture, baked while the game loads too */
  }
  /* ================= update 101 (prompt 41c): the ground the valley gained is filled as the old ground is =================
     Called once the edge is on (the real heights), after everything older was set down, before the maps are baked and before the save
     reads the world. Its OWN dice (fill101.seed): the valley's dice and the game's fall as they always did, so nothing older moves.
     How many of each: the old ground's count times (new ground / old ground), both counted here on 5 m cells. */
  fill101() {
    const S = K(), F = S.fill101, w = this.w, g = this.g, Q = CFG.world.square, keepRng = this.rng;
    let seed = F.seed; const rng = this.rng = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const gh = (x, z) => w.groundHeight(x, z, 999), isNew = (x, z) => skullNew101(x, z) && (x > 1351 || z > 1351);
    { const G = 5, x0 = 60, z0 = 80, nx = Math.ceil((Q + 12 - x0) / G), nz = Math.ceil((Q + 12 - z0) / G), walk = new Uint8Array(nx * nz), seen = new Uint8Array(nx * nz);   /* the walkable floor of the whole valley as it now is, joined to the camp */
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + 0.5) * G, z = z0 + (j + 0.5) * G; if (this.inside(x, z) && skullH(x, z) < 2.5 && w.desert.riverDist(x, z) > 14) walk[j * nx + i] = 1; }
      const q = [[Math.floor((S.camp.x - x0) / G), Math.floor((S.camp.z - z0) / G)]]; seen[q[0][1] * nx + q[0][0]] = 1;
      while (q.length) { const [i, j] = q.pop(); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue; const k = b * nx + a; if (!walk[k] || seen[k]) continue; seen[k] = 1; q.push([a, b]); } }
      this._reach101 = { G, x0, z0, nx, nz, seen }; }
    let aOld = 0, aNew = 0; for (let z = 82.5; z < Q; z += 5) for (let x = 62.5; x < Q; x += 5) { if (!this.inside(x, z)) continue; if (isNew(x, z)) aNew++; else aOld++; }
    const kA = aNew / aOld, per = (n) => Math.round(n * kA), N = this._fill101 = { k: kA, oldM2: aOld * 25, newM2: aNew * 25 };
    const flats = F.dens.map((D) => [D.x, D.z, 30]).concat(F.herds.map(([x, z]) => [x, z, 24]));
    // the dens, each in its hill, with its chest and its dead trees
    this._dens0 = this.dens.length; const caves0 = (this.denMeshes || []).length;
    for (const D of F.dens) this.addDen(D);
    // the bones
    const boneSpot = (minGap, list, tries) => { for (let t = 0; t < tries; t++) { const x = 300 + rng() * (Q - 300), z = 100 + rng() * (Q - 100); if (!isNew(x, z)) continue; if (flats.some(([fx, fz, r]) => Math.hypot(x - fx, z - fz) < r + 6)) continue; if (w.desert.riverDist(x, z) < 26 || x > Q - 30 || z > Q - 30) continue; if (list.some((o) => Math.hypot(o.x - x, o.z - z) < minGap)) continue; return [x, z]; } return null; };
    const kinds = [["sv_skull", 0.3, [0.3, 0.75]], ["sv_ribcage", 0.25, [0.5, 1.3]], ["sv_spine", 0.2, [0.5, 1.4]], ["sv_skeleton", 0.25, [0.6, 1.6]]];
    const pick = () => { let r = rng(), acc = 0; for (const kd of kinds) { acc += kd[1]; if (r <= acc) return kd; } return kinds[3]; };
    const newBones = [];
    const put = (kind, mul, gap, sinkMax) => { const H = CFG.modelScale[kind[0]] * mul; let sp = null;
      for (let t = 0; t < 12 && !sp; t++) { const c = boneSpot(gap, this.bones, 80); if (!c) return; const r = H * 0.5, hs = [gh(c[0], c[1]), gh(c[0] + r, c[1]), gh(c[0] - r, c[1]), gh(c[0], c[1] + r), gh(c[0], c[1] - r)]; if (Math.max(...hs) - Math.min(...hs) < H * 0.35) sp = c; }
      if (!sp) return; const [x, z] = sp, yaw = rng() * Math.PI * 2, m = this.place(kind[0], x, z, yaw, mul); if (!m) return;
      m.position.y = gh(x, z) - rng() * sinkMax - H * 0.06; m.rotation.x = (rng() - 0.5) * 0.18; m.rotation.z = (rng() - 0.5) * 0.18;
      const o = { x, z, kind: kind[0], h: H, y: m.position.y, mesh: m }; this.bones.push(o); newBones.push(o); };
    for (let i = 0, n = per(S.bones.giant); i < n; i++) { const kd = pick(); put(kd, kd[2][0] + rng() * (kd[2][1] - kd[2][0]), 30, 1.6); }
    for (let i = 0, n = per(S.bones.medium); i < n; i++) { const kd = pick(); put(kd, (kd[2][0] + rng() * (kd[2][1] - kd[2][0])) * 0.22, 9, 0.5); }
    N.bones = newBones.length;
    // the boulders
    const bl = g.assets.glb.boulder, r0 = this.rocks.length;
    if (bl) for (let i = 0, n = per(S.bones.rocks); i < n; i++) { const sp = boneSpot(5, this.rocks, 40); if (!sp) continue; const [x, z] = sp, mul = 0.5 + rng() * rng() * 2.8, m = bl.model.clone();
      m.traverse((o) => { if (o.isMesh) o.material = this.darkMat; }); m.scale.multiplyScalar(mul); m.rotation.y = rng() * 6.28; m.rotation.z = (rng() - 0.5) * 0.3; m.position.set(x, gh(x, z) - 0.25 * mul, z); g.scene.add(m);
      this.rocks.push({ x, z, r: 0.9 * mul, mesh: m }); w.addTree(x, z, Math.max(0.4, 0.85 * mul), "rock"); }
    N.rocks = this.rocks.length - r0;
    // open sand you can walk to: the chests, the stones, the mounds
    const taken = [];
    const spot = (gap) => { for (let t = 0; t < 900; t++) { const x = 300 + rng() * (Q - 300), z = 100 + rng() * (Q - 100); if (!isNew(x, z) || skullH(x, z) > 0.2 || !this.reach101(x, z)) continue; if (this.dens.some((D) => Math.hypot(x - D.sx, z - D.sz) < 34)) continue; if (this.bones.some((o) => Math.hypot(o.x - x, o.z - z) < o.h * 0.6 + 2)) continue; if (w.desert.riverDist(x, z) < 26 || x > Q - 20 || z > Q - 20) continue; if (taken.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < gap)) continue; taken.push([x, z]); return [x, z]; } return null; };
    N.chests = 0; for (let i = 0, n = per(S.chestCount); i < n; i++) { const sp = spot(14); if (!sp) continue; const [x, z] = sp, m = this.place("sv_chest", x, z, rng() * Math.PI * 2, 1); w.chests.push({ x, z, y: gh(x, z), opened: false, knife: false, snake: false, treasure: true, bone: true, mesh: m }); N.chests++; }
    const st0 = this.stones.length; for (let i = 0, n = per(S.stoneCount + 4 * S.tunnels.length); i < n; i++) { const sp = spot(8); if (!sp) continue; this.addStone(sp[0], sp[1], gh(sp[0], sp[1])); }
    for (const [vx, vz] of F.veins) this.addStone(vx, vz, gh(vx, vz), true);
    N.stones = this.stones.length - st0;
    const dmat = w.mat("t_bonesand", 1, 1, 0xcfc8ba), d0 = this.digs.length;
    for (let i = 0, n = per(S.digCount); i < n; i++) { const sp = spot(12); if (!sp) continue; const [x, z] = sp, y = gh(x, z), m = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.55, 12), dmat); m.position.set(x, y + 0.1, z); g.scene.add(m); this.digs.push({ x, z, y, mesh: m, dugDay: -99 }); }
    N.digs = this.digs.length - d0;
    // solid by their own drawn shape, as the old ones are
    let sol = 0; for (const o of newBones) sol += this.solidify(o.mesh, { cell: o.h > 9 ? 0.9 : 0.7 }); for (let i = caves0; i < (this.denMeshes || []).length; i++) if (this.denMeshes[i]) sol += this.solidify(this.denMeshes[i], { cell: 0.9, tag: "den" });
    N.solids = sol; N.dens = this.dens.length - this._dens0;
    this.rng = keepRng;
  }
  reach101(x, z) { const R = this._reach101; if (!R) return false; const i = Math.floor((x - R.x0) / R.G), j = Math.floor((z - R.z0) / R.G); return i >= 0 && j >= 0 && i < R.nx && j < R.nz && !!R.seen[j * R.nx + i]; }
  /* a random spot on the new ground's open floor (its hunters' births and wander targets) */
  randomFloor101(rng, zone = null, from = null) {
    const Q = CFG.world.square, F = K().fill101; let tries = 0;
    for (let k = 0; k < 80; k++) {
      const x = zone ? zone.x + (rng() * 2 - 1) * zone.r : 300 + rng() * (Q - 320), z = zone ? zone.z + (rng() * 2 - 1) * zone.r : 100 + rng() * (Q - 120);
      if (!skullNew101(x, z) || skullH(x, z) > 0.2 || !this.reach101(x, z) || x > Q - 14 || z > Q - 14) continue;
      if (this.dens.some((D) => Math.hypot(x - D.x, z - D.z) < K().denR + 4)) continue;
      /* a hunter under way (from = where it stands) takes a place it can walk to over NEW ground: the new ground is an L round the old
         one, and a straight walk from its one arm to the other led across the old valley's corner or into the range */
      if (from && tries < 12) { tries++; const n = Math.ceil(Math.hypot(x - from[0], z - from[1]) / 25); let ok = true; for (let i = 1; i < n && ok; i++) { const px = from[0] + (x - from[0]) * i / n, pz = from[1] + (z - from[1]) * i / n; if (!skullNew101(px, pz) || !(px > 1351 || pz > 1351) || skullH(px, pz) > 2.5) ok = false; } if (!ok) continue; }
      return [x, z];
    }
    return zone ? [zone.x, zone.z] : [F.zones[0].x, F.zones[0].z];
  }
  /* the new ground's animals (main.js makes them, with dice of their own): hunters round their two grounds, herds of three, a keeper a den */
  spawn101(make, rng) {
    const F = K().fill101, glb = this.g.assets.glb; if (!F || !this._reach101) return 0; let n = 0;
    if (glb.majunga) for (const Z of F.zones) for (let i = 0; i < Z.n; i++) { const [x, z] = this.randomFloor101(rng, Z); make("trex", glb.majunga, x, z, { majunga: true, new101: true }); n++; }
    if (glb.pachy) F.herds.forEach((home, h) => { for (let i = 0; i < K().pachyPerHerd; i++) { const a = rng() * Math.PI * 2, dd = 3 + rng() * 8; make("pachy", glb.pachy, home[0] + Math.cos(a) * dd, home[1] + Math.sin(a) * dd, { herd: K().pachyHerds.length + h + 1, idx: i, home }); n++; } });
    if (glb.theri) for (let i = this._dens0; i < this.dens.length; i++) { const den = this.dens[i]; den.theri = make("theri", glb.theri, den.x + 2, den.z + 2, { den }); n++; }
    return n;
  }
  inside(x, z) { return skullInside(x, z); }
  bounds() { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, z] of K().poly) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); } return { x0, z0, x1, z1 }; }
  rot(px, pz, yaw) { return [px * Math.cos(yaw) + pz * Math.sin(yaw), -px * Math.sin(yaw) + pz * Math.cos(yaw)]; }

  // ---------------- the ground: white sand, dark rock where the cliffs rise ----------------
  buildGround() {
    // the same lattice as the forest's hill ground (world.buildHillGround skips exactly these cells and cuts the grass
    // plane under them), so the sand meets the grass at the nodes with no seam and no second surface.
    // update 91: ONE mesh, one material - rock and sand are blended per pixel by a weight that rises with the rock's
    // height and is broken by noise, so the stone veins into the sand instead of meeting it along cell edges; and the
    // lattice is drawn past the map's edge and west over the river (the range, its gorge, its slope into the dunes).
    const w = this.w, hill = w.hill, G = hill.G, S = K();
    const B = this.bounds(), x0 = Math.floor((B.x0 - (S.westPad || 60)) / G), GR = skullGrow(), x1o = Math.ceil((B.x1 + 155) / G) + 1, z1o = Math.ceil((B.z1 + 155) / G) + 1, x1 = Math.ceil((B.x1 + (GR > 0 ? 175 : 155) + GR) / G) + 1, z0 = Math.floor((B.z0 - 140) / G), z1 = Math.ceil((B.z1 + (GR > 0 ? 175 : 155) + GR) / G) + 1;   /* update 101: 20 m further - the sand runs on under the world's edge (a strip of forest grass lay there) */   /* update 100: and on to the new edge (x1o, z1o: where the lattice of update 98 ended) */   /* update 98: on past the map's edge on the east and south */
    const NX = x1 - x0 + 1, NZ = z1 - z0 + 1;
    const pos = new Float32Array(NX * NZ * 3), uv = new Float32Array(NX * NZ * 2), hs = new Float32Array(NX * NZ), rk = new Float32Array(NX * NZ), fo = new Float32Array(NX * NZ), ff = new Float32Array(NX * NZ), inFloor = (x, z) => { for (const [a, b, c, d] of w.floorRects || []) if (x >= a && x <= c && z >= b && z <= d) return 1; return 0; };   /* fo (update 95): how much FOREST FLOOR a node wears - all of it at the range's outer foot, none from 7 m up */
    const sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    /* update 101: the valley's bank of the river is sand to the water (its nodes on the river wore the forest's grass: a green rim along the water) */
    const RV = CFG.desert && CFG.desert.river, bankW = RV ? RV.halfW + RV.beach + 1.5 : 0, onBank = (x, z) => { if (!RV || !w.desert) return false; const R = w.desert.riverInfo(x, z); return R.d < bankW && skullBank101(R.px + R.tz * (RV.halfW + 4), R.pz - R.tx * (RV.halfW + 4)); };
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i, ix = x0 + i, iz = z0 + j, x = ix * G, z = iz * G, sh = skullH(x, z), h = skullNode(ix, iz, G, hill.at); pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z; uv[k * 2] = x / 14; uv[k * 2 + 1] = -z / 14; const ins = skullDrawInside(x, z) || onBank(x, z); hs[k] = sh; rk[k] = ins ? sm(0.05, 2.6, sh) : 1; fo[k] = ins || (w.desert && w.desert.inDesert(x, z)) ? 0 : 1 - sm(0.4, 7, sh); ff[k] = fo[k] > 0 ? inFloor(x, z) : 0; }   /* ff: 1 where the forest beside it is brown floor, 0 where it is grass */
    /* update 100: the cells of the new ground are drawn as pieces of their own (48 cells square, on the same nodes), so the ground
       beyond the old edge costs nothing while it is out of sight */
    const idxOld = [], ring = new Map(), NXo = x1o - x0 + 1, NZo = z1o - z0 + 1; let idx = idxOld;
    const fine101 = [];   /* update 101: the triangles left out whole at a bore (see below) */
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
      if (!skullCell(x0 + i, z0 + j, G)) continue;
      const a = j * NX + i, b = (j + 1) * NX + i, c = (j + 1) * NX + i + 1, d = j * NX + i + 1;
      if (i < NXo - 1 && j < NZo - 1) idx = idxOld; else { const ck = Math.floor(i / 48) * 1000 + Math.floor(j / 48); idx = ring.get(ck); if (!idx) ring.set(ck, idx = []); }
      if (S.dungeon && Math.abs((x0 + i) * G - S.skullCave.x) < 80 && Math.abs((z0 + j) * G - S.skullCave.z) < 80) {   // update 91: no rock THROUGH a room
        const inRoom = (x, y, z) => { const [lx, lz] = skullToLocal(x, z); for (const r of S.dungeon.rects) { if (lx < r.x[0] - 0.2 || lx > r.x[1] + 0.2 || lz < r.z[0] - 0.2 || lz > r.z[1] + 0.2) continue; const f = Array.isArray(r.y) ? r.y[0] + (r.y[1] - r.y[0]) * Math.max(0, Math.min(1, (lz - r.z[0]) / (r.z[1] - r.z[0]))) : r.y, top = Math.max(r.ceil !== undefined ? r.ceil : -1e9, r.rel !== undefined ? f + r.rel : -1e9); if (y > f + 0.05 && y < top + 0.3) return true; } return false; };
        const crosses = (p, q, r2) => { for (let u = 0; u <= 8; u++) for (let v = 0; v <= 8 - u; v++) { const fu = u / 8, fv = v / 8, fw = 1 - fu - fv; if (inRoom(pos[p * 3] * fw + pos[q * 3] * fu + pos[r2 * 3] * fv, pos[p * 3 + 1] * fw + pos[q * 3 + 1] * fu + pos[r2 * 3 + 1] * fv, pos[p * 3 + 2] * fw + pos[q * 3 + 2] * fu + pos[r2 * 3 + 2] * fv)) return true; } return false; };
        if (!crosses(a, b, d)) idx.push(a, b, d); if (!crosses(b, c, d)) idx.push(b, c, d); continue;
      }
      if (CFG.bone && Math.abs((x0 + i) * G - CFG.bone.path[0][0] - 40) < 95 && Math.abs((z0 + j) * G - CFG.bone.path[0][1] - 20) < 95) {   /* update 91: no hillside THROUGH the Bone Mentor's bore (it came down inside the portal like a curtain of sand) */
        const Bn = CFG.bone, inTube = (x, y, z) => { const q = boneAt(x, z); return q.sl > Bn.faceS - 0.5 && q.sl < 89 && q.lat < Bn.halfW + 0.7 && y > q.fy - 0.3 && y < q.fy + Bn.height + 1; };
        const crossesT = (p, q, r2) => { for (let u = 0; u <= 8; u++) for (let v = 0; v <= 8 - u; v++) { const fu = u / 8, fv = v / 8, fw = 1 - fu - fv; if (inTube(pos[p * 3] * fw + pos[q * 3] * fu + pos[r2 * 3] * fv, pos[p * 3 + 1] * fw + pos[q * 3 + 1] * fu + pos[r2 * 3 + 1] * fv, pos[p * 3 + 2] * fw + pos[q * 3 + 2] * fu + pos[r2 * 3 + 2] * fv)) return true; } return false; };
        if (!crossesT(a, b, d)) idx.push(a, b, d); if (!crossesT(b, c, d)) idx.push(b, c, d); continue;
      }
      if (tunnelDist((x0 + i + 0.5) * G, (z0 + j + 0.5) * G) < S.tunnelHw + G * 1.5) {   /* update 98: no slope of the old cut standing up inside a closed tunnel's bore (the bore has its own floor) */
        const inBore = (x, y, z) => { if (y < 0.12) return false; for (const [ta, tb] of skullTunnels()) { const ddx = tb[0] - ta[0], ddz = tb[1] - ta[1], LL = Math.hypot(ddx, ddz), rx = x - ta[0], rz = z - ta[1], ss = (rx * ddx + rz * ddz) / LL, uu = (-rx * ddz + rz * ddx) / LL; if (ss > 0.3 && ss < LL - 0.3 && Math.abs(uu) < S.tunnelHw) return true; } return false; };
        const crossesB = (p, q, r2) => { for (let u = 0; u <= 8; u++) for (let v = 0; v <= 8 - u; v++) { const fu = u / 8, fv = v / 8, fw = 1 - fu - fv; if (inBore(pos[p * 3] * fw + pos[q * 3] * fu + pos[r2 * 3] * fv, pos[p * 3 + 1] * fw + pos[q * 3 + 1] * fu + pos[r2 * 3 + 1] * fv, pos[p * 3 + 2] * fw + pos[q * 3 + 2] * fu + pos[r2 * 3 + 2] * fv)) return true; } return false; };
        if (!crossesB(a, b, d)) idx.push(a, b, d); else fine101.push(a, b, d); if (!crossesB(b, c, d)) idx.push(b, c, d); else fine101.push(b, c, d); continue;
      }
      idx.push(a, b, d, b, c, d);
    }
    const sandMat = w.mat("t_bonesand", 1, 1, K().floorColor); sandMat.roughness = 1;
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setAttribute("rk", new THREE.BufferAttribute(rk, 1)); geo.setAttribute("fo", new THREE.BufferAttribute(fo, 1)); geo.setAttribute("ff", new THREE.BufferAttribute(ff, 1));
    { const all = idxOld.slice(); for (const l of ring.values()) for (let q = 0; q < l.length; q++) all.push(l[q]); geo.setIndex(all); geo.computeVertexNormals(); }   /* one set of normals over old and new ground: no seam in the light */
    idx = idxOld; geo.setIndex(idx); geo.computeBoundingSphere();
    /* update 101 (prompt 41c: "weird openings where you can see the void"): a triangle of this ground that crosses a tunnel's bore is left
       out WHOLE - 5 m of it - and the part of it that lies before the mouth was a hole you saw the sky's colour through. Those
       triangles are drawn after all, cut off exactly on the mouth's line (0.3 m inside each end): what lies before the mouth is drawn,
       in the triangle's own plane with its own colours and light - it is the ground you walk on - and what lies between the two
       mouths is not (the tunnel's top, its faces and its vault hide that, as before). Where the ground stands higher than the bore's
       floor on that line, a riser of the same sand closes the step, so nothing is open from inside the tunnel either. */
    let fineGeo = null;
    if (fine101.length) {
      const nrm = geo.getAttribute("normal").array, HW = S.tunnelHw;
      const TNs = skullTunnels().map(([ta, tb]) => { const ddx = tb[0] - ta[0], ddz = tb[1] - ta[1], LL = Math.hypot(ddx, ddz); return { ax: ta[0], az: ta[1], ux: ddx / LL, uz: ddz / LL, L: LL }; });
      const rec = (k) => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], uv[k * 2], uv[k * 2 + 1], rk[k], fo[k], ff[k], nrm[k * 3], nrm[k * 3 + 1], nrm[k * 3 + 2]];
      const lerp = (p, q, t) => p.map((v, n) => v + (q[n] - v) * t);
      const P = [], U = [], RK = [], FO = [], FF = [], NR = [], FI = []; let risers = 0, multi = 0;
      const vtx = (r, n3) => { const k = P.length / 3; P.push(r[0], r[1], r[2]); U.push(r[3], r[4]); RK.push(r[5]); FO.push(r[6]); FF.push(r[7]); if (n3) NR.push(n3[0], n3[1], n3[2]); else { const nl = Math.hypot(r[8], r[9], r[10]) || 1; NR.push(r[8] / nl, r[9] / nl, r[10] / nl); } return k; };
      for (let t3 = 0; t3 < fine101.length; t3 += 3) {
        const V = [rec(fine101[t3]), rec(fine101[t3 + 1]), rec(fine101[t3 + 2])]; let causes = 0;
        for (const tn of TNs) {
          const sOf = (r) => (r[0] - tn.ax) * tn.ux + (r[2] - tn.az) * tn.uz, uOf = (r) => -(r[0] - tn.ax) * tn.uz + (r[2] - tn.az) * tn.ux;
          let cross = false; for (let u = 0; u <= 8 && !cross; u++) for (let v = 0; v <= 8 - u; v++) { const fu = u / 8, fv = v / 8, fw = 1 - fu - fv, x = V[0][0] * fw + V[1][0] * fu + V[2][0] * fv, y = V[0][1] * fw + V[1][1] * fu + V[2][1] * fv, z = V[0][2] * fw + V[1][2] * fu + V[2][2] * fv, ss = (x - tn.ax) * tn.ux + (z - tn.az) * tn.uz, uu = -(x - tn.ax) * tn.uz + (z - tn.az) * tn.ux; if (y >= 0.12 && ss > 0.3 && ss < tn.L - 0.3 && Math.abs(uu) < HW) { cross = true; break; } }
          if (!cross) continue; causes++;
          for (const end of [0, 1]) {
            const f = end === 0 ? (r) => sOf(r) - 0.3 : (r) => (tn.L - 0.3) - sOf(r);   /* kept: f <= 0 (before mouth a, beyond mouth b) */
            const poly = [], cut = [];
            for (let e = 0; e < 3; e++) { const p1 = V[e], p2 = V[(e + 1) % 3], f1 = f(p1), f2 = f(p2); if (f1 <= 0) poly.push(p1); if ((f1 <= 0) !== (f2 <= 0)) { const q = lerp(p1, p2, f1 / (f1 - f2)); poly.push(q); cut.push(q); } }
            if (poly.length < 3) continue;
            const ids = poly.map((r) => vtx(r)); for (let n = 1; n + 1 < ids.length; n++) FI.push(ids[0], ids[n], ids[n + 1]);
            if (cut.length === 2) {   /* the riser under the cut's edge, where it stands over the bore's floor inside the arch */
              const [q1, q2] = cut, lo = -0.05; if (Math.max(q1[1], q2[1]) <= 0.03 || Math.min(Math.abs(uOf(q1)), Math.abs(uOf(q2))) > HW + 0.6) continue;
              const dir = end === 0 ? 1 : -1, n3 = [tn.ux * dir, 0, tn.uz * dir], lit = [tn.ux * dir * 0.3, 0.954, tn.uz * dir * 0.3], b1 = q1.slice(), b2 = q2.slice(); b1[1] = lo; b2[1] = lo;   /* lit: the light the sand beside it gets, so the step is sand and not a dark line */
              const i1 = vtx(q1, lit), i2 = vtx(q2, lit), i3 = vtx(b2, lit), i4 = vtx(b1, lit);
              const ex = q2[0] - q1[0], ez = q2[2] - q1[2], gy = -(q1[1] - lo), nxg = -ez * gy, nzg = ex * gy;   /* (q2 - q1) x (b1 - q1): which way the quad q1 q2 b2 b1 faces */
              if (nxg * n3[0] + nzg * n3[2] >= 0) FI.push(i1, i2, i3, i1, i3, i4); else FI.push(i1, i3, i2, i1, i4, i3);
              risers++;
            }
          }
        }
        if (causes > 1) multi++;
      }
      this.fine101 = { left: fine101.length / 3, pieces: FI.length / 3, risers, multi };
      if (FI.length) { fineGeo = new THREE.BufferGeometry(); fineGeo.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); fineGeo.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); fineGeo.setAttribute("rk", new THREE.Float32BufferAttribute(RK, 1)); fineGeo.setAttribute("fo", new THREE.Float32BufferAttribute(FO, 1)); fineGeo.setAttribute("ff", new THREE.Float32BufferAttribute(FF, 1)); fineGeo.setAttribute("normal", new THREE.Float32BufferAttribute(NR, 3)); fineGeo.setIndex(FI); fineGeo.computeBoundingSphere(); }
    }
    const ringGeos = []; for (const l of ring.values()) { const g2 = new THREE.BufferGeometry(); for (const nm of ["position", "uv", "rk", "fo", "ff", "normal"]) g2.setAttribute(nm, geo.getAttribute(nm)); g2.setIndex(l);
      let ax = 1e9, ay = 1e9, az = 1e9, bx = -1e9, by = -1e9, bz = -1e9; for (let q = 0; q < l.length; q++) { const k3 = l[q] * 3, px = pos[k3], py = pos[k3 + 1], pz = pos[k3 + 2]; if (px < ax) ax = px; if (px > bx) bx = px; if (py < ay) ay = py; if (py > by) by = py; if (pz < az) az = pz; if (pz > bz) bz = pz; }
      g2.boundingBox = new THREE.Box3(new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz)); g2.boundingSphere = new THREE.Sphere(new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), Math.hypot(bx - ax, by - ay, bz - az) / 2 + 0.5); ringGeos.push(g2); }
    this.ringCells100 = 0; for (const l of ring.values()) this.ringCells100 += l.length / 6;
    const rockMap = this.darkMat.map, sandTint = new THREE.Color(K().floorColor), rockTint = this.darkMat.color.clone(), grassMap = (w.grassMat && w.grassMat.map) || rockMap, grassK = w.grassMat && w.grassMat.map ? 1 : 0, grassRep = w.grassMat && w.grassMat.map ? w.grassMat.map.repeat.x : 0.175, floorMap = (w.ffMat && w.ffMat.map) || grassMap, floorRep = w.ffMat && w.ffMat.map ? w.ffMat.map.repeat.x : grassRep;
    if (sandMat.map && rockMap) {
      sandMat.color.set(0xffffff);
      sandMat.onBeforeCompile = (sh) => {
        sh.uniforms.rockMap = { value: rockMap }; sh.uniforms.sandTint = { value: sandTint }; sh.uniforms.rockTint = { value: rockTint }; sh.uniforms.grassMap = { value: grassMap }; sh.uniforms.grassK = { value: grassK }; sh.uniforms.grassRep = { value: grassRep }; sh.uniforms.floorMap = { value: floorMap }; sh.uniforms.floorRep = { value: floorRep };
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float rk;\nattribute float fo;\nattribute float ff;\nvarying float vFf;\nvarying float vRk;\nvarying float vFo;\nvarying vec3 vWp;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRk = rk;\nvFo = fo;\nvFf = ff;\nvWp = (modelMatrix * vec4(position, 1.0)).xyz;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
uniform sampler2D rockMap; uniform sampler2D grassMap; uniform sampler2D floorMap; uniform float grassK; uniform float grassRep; uniform float floorRep; varying float vFf; uniform vec3 sandTint; uniform vec3 rockTint; varying float vRk; varying float vFo; varying vec3 vWp;
float svH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float svN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(svH(i), svH(i + vec2(1.0, 0.0)), f.x), mix(svH(i + vec2(0.0, 1.0)), svH(i + vec2(1.0, 1.0)), f.x), f.y); }`).replace("#include <map_fragment>", `
vec4 svSand = texture2D(map, vMapUv); vec4 svRock = texture2D(rockMap, vMapUv);
float svn = svN(vWp.xz * 0.16) * 0.5 + svN(vWp.xz * 0.55) * 0.3 + svN(vWp.xz * 2.1) * 0.2;
float svVein = 1.0 - abs(svN(vWp.xz * 0.33 + 17.0) - 0.5) * 2.0;   // thin lines where two noise cells meet: the veins
float svW = smoothstep(0.34, 0.66, vRk + (svn - 0.5) * 0.85 + (svVein - 0.72) * 0.55 * (1.0 - abs(vRk - 0.45) * 1.6));
vec3 svCol = mix(svSand.rgb * sandTint * mix(1.0, 0.86, smoothstep(0.0, 0.5, vRk)), svRock.rgb * rockTint, svW);
// update 95: outside the valley the range stands in the forest - its foot wears the forest's own grass (the same picture at the same
// size, so the two grounds are one at the edge), and the grass climbs the rock in tongues the noise draws, never along the cells
float svF = grassK * smoothstep(0.3, 0.7, vFo + ((svn - 0.5) * 1.5 + (svVein - 0.72) * 0.5) * 4.0 * vFo * (1.0 - vFo));
diffuseColor.rgb *= mix(svCol, mix(texture2D(grassMap, vec2(vWp.x, -vWp.z) * grassRep).rgb, texture2D(floorMap, vec2(vWp.x, -vWp.z) * floorRep).rgb, clamp(vFf, 0.0, 1.0)), svF);`);
      };
      sandMat.customProgramCacheKey = () => "skullblend95b";
      const m = new THREE.Mesh(geo, sandMat); m.receiveShadow = true; this.g.scene.add(m); this.groundMat = sandMat;
      for (const g2 of ringGeos) { const m2 = new THREE.Mesh(g2, sandMat); m2.receiveShadow = true; this.g.scene.add(m2); }
      if (fineGeo) { const m3 = new THREE.Mesh(fineGeo, sandMat); m3.receiveShadow = true; this.g.scene.add(m3); }
    } else {
      const m = new THREE.Mesh(geo, this.darkMat); m.receiveShadow = true; this.g.scene.add(m); this.groundMat = this.darkMat;
      for (const g2 of ringGeos) { const m2 = new THREE.Mesh(g2, this.darkMat); m2.receiveShadow = true; this.g.scene.add(m2); }
      if (fineGeo) { const m3 = new THREE.Mesh(fineGeo, this.darkMat); m3.receiveShadow = true; this.g.scene.add(m3); }
    }
    this.groundCells = idx.length / 6;
  }
  /* update 101 (prompt 41c: "Brown soil with these green leaves on top of it, next to the river. This should be underneath the river.
     On the land you should have the sand."): the river's soil ran up the valley's bank. It ends under the water's edge now (desert.js),
     and the bank it covered is drawn here in the valley's own sand, on exactly the surface the soil had. */
  buildBank101() {
    const des = this.w.desert, C = CFG.desert && CFG.desert.river; if (!des || !des.pts || !des.seg || !C || !this.groundMat) return;
    const HW = C.halfW, offs = []; for (let o = -(HW + C.beach + 1.5); o < -(HW - 0.25) - 0.01; o += 1.0) offs.push(o); offs.push(-(HW - 0.25));
    const M = offs.length, v = [], uv = [], idx = [], rows = [];
    for (let i = 0; i < des.pts.length; i++) {
      const sg = des.seg[Math.min(i, des.seg.length - 1)], nx2 = -sg.tz, nz2 = sg.tx, [px, pz] = des.pts[i];
      rows.push(skullBank101(px - nx2 * (HW + 4), pz - nz2 * (HW + 4)));
      for (let j = 0; j < M; j++) { const o = offs[j], x = px + nx2 * o, z = pz + nz2 * o; v.push(x, Math.max(riverProfileY(Math.abs(o)) + 0.04, C.waterY - 0.04), z); uv.push(x / 14, -z / 14); }   /* at the water's edge the sand lies a finger under the water's level (the bed dips 0.6 m lower there, and the forest's coarse ground showed through as a green line) */
      if (i && rows[i] && rows[i - 1]) for (let j = 0; j < M - 1; j++) { const a = (i - 1) * M + j, b = a + 1, c = i * M + j, d = c + 1; idx.push(a, b, c, b, d, c); }
    }
    if (!idx.length) return;
    { const a = idx[0] * 3, b = idx[1] * 3, c = idx[2] * 3, ny = (v[b + 2] - v[a + 2]) * (v[c] - v[a]) - (v[b] - v[a]) * (v[c + 2] - v[a + 2]); if (ny < 0) for (let t = 0; t < idx.length; t += 3) { const q = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = q; } }   /* its top faces up */
    const n = v.length / 3, g = new THREE.BufferGeometry(), zero = () => new THREE.Float32BufferAttribute(new Float32Array(n), 1);
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("rk", zero()); g.setAttribute("fo", zero()); g.setAttribute("ff", zero());
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.groundMat); m.receiveShadow = true; this.g.scene.add(m); this.bank101 = { rows: rows.filter(Boolean).length, tris: idx.length / 3 };
  }
  // the walkable floor joined to the camp (5 m cells): spawns, chests and targets go only where you can get to
  buildReach() {
    const G = 5, B = this.bounds(), S = K(); this.reachG = G; this.reachB = B;
    const nx = this.reachNX = Math.ceil((B.x1 - B.x0) / G), nz = this.reachNZ = Math.ceil((B.z1 - B.z0) / G);
    const walk = new Uint8Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = B.x0 + (i + 0.5) * G, z = B.z0 + (j + 0.5) * G; if (this.inside(x, z) && skullH(x, z) < 2.5 && this.w.desert.riverDist(x, z) > 14) walk[j * nx + i] = 1; }
    const seen = this.reach = new Uint8Array(nx * nz); const q = [[Math.floor((S.camp.x - B.x0) / G), Math.floor((S.camp.z - B.z0) / G)]]; seen[q[0][1] * nx + q[0][0]] = 1;
    while (q.length) { const [i, j] = q.pop(); for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue; const k = b * nx + a; if (!walk[k] || seen[k]) continue; seen[k] = 1; q.push([a, b]); } }
  }
  reachable(x, z) { if (!this.reach) return true; const i = Math.floor((x - this.reachB.x0) / this.reachG), j = Math.floor((z - this.reachB.z0) / this.reachG); if (i < 0 || j < 0 || i >= this.reachNX || j >= this.reachNZ) return false; return !!this.reach[j * this.reachNX + i]; }
  // a random spot on the open valley floor (the hunters' wander targets and spawns)
  randomFloor(rng, zone = null) {   // update 82: zone {x, z, r} - the hunters are born round the spine ridge
    const S = K(), B = this.bounds();
    for (let k = 0; k < 60; k++) {
      const x = zone ? zone.x + (rng() * 2 - 1) * zone.r : B.x0 + rng() * (B.x1 - B.x0), z = zone ? zone.z + (rng() * 2 - 1) * zone.r : B.z0 + rng() * (B.z1 - B.z0);
      if (!this.inside(x, z) || skullH(x, z) > 0.2 || !this.reachable(x, z) || this.inTent(x, z) || Math.hypot(x - S.camp.x, z - S.camp.z) < 20) continue;
      if (Math.abs(x) > CFG.world.laySquare - 12 || Math.abs(z) > CFG.world.laySquare - 12) continue;
      if (S.dens.some((D) => Math.hypot(x - D.x, z - D.z) < S.denR + 4)) continue;
      return [x, z];
    }
    return [S.skullCave.x + 60, S.skullCave.z + 60];
  }
  // ---------------- the tunnels through the cliffs: a roof slab and two bone-rock walls over each cut ----------------
  /* update 98: each tunnel is a CLOSED mountain with a bore through it. It was two hills with a flat slab laid across the gap
     (no ground on it: you fell through it and climbed out through it again). Now the rock's own shape runs on over the bore -
     the height the hill would have with no tunnel, never less than a thick roof - and that top is ground you walk over. Inside,
     an arched vault; at each mouth a face of rock round the arch. The cut below is untouched (the valley's height is the same
     for everything placed in it). */
  buildTunnels() {
    const S = K(), w = this.w, scene = this.g.scene, G = w.hill.G, hw = S.tunnelHw, A = hw, Hv = S.tunnelH + 0.5, Wt = hw + S.tunnelNotch, EX = 2 / 2.6, SEG = 14;
    const sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
    const archY = (u) => { const q = Math.min(1, Math.abs(u) / A); return Hv * Math.pow(1 - Math.pow(q, 2.6), 1 / 2.6); };
    const rock = this.darkMat.clone(); rock.side = THREE.DoubleSide; this.tunnelRock = rock; this.tops = [];
    for (const [a, b] of skullTunnels()) {
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz), ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
      const at = (s, u) => [a[0] + ux * s + nx * u, a[1] + uz * s + nz * u];
      // the top: a grid over the cut, s along the bore, u across it
      const ns = Math.max(2, Math.ceil(L / 1.5)), nu = Math.round(Wt * 2), ds = L / ns, du = 2 * Wt / nu, Hs = new Float32Array((ns + 1) * (nu + 1));
      const pos = [], uv = [], rk = [], zero = [], idx = [];
      for (let i = 0; i <= ns; i++) for (let j = 0; j <= nu; j++) {
        const s = i * ds, u = -Wt + j * du, [x, z] = at(s, u), au = Math.abs(u);
        const roof = (Hv + 1.6) * (1 - sm(A + 1.5, A + 7, au)), hg = skullGround(x, z, G, w.hill.at), e = sm(Wt - 5, Wt, au), y = Math.max(skullH(x, z, true) * (1 - e) + hg * e, roof, hg) + 0.06;   /* at its sides it meets the valley's ground as drawn (the lattice sits lower than the true rock there) */
        Hs[i * (nu + 1) + j] = y; pos.push(x, y, z); uv.push(x / 14, -z / 14); rk.push(sm(0.05, 2.6, y)); zero.push(0);
        if (i && j) { const D = i * (nu + 1) + j, C = D - 1, B = D - (nu + 1), A0 = B - 1; idx.push(A0, B, C, B, D, C); }
      }
      { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("rk", new THREE.Float32BufferAttribute(rk, 1)); g.setAttribute("fo", new THREE.Float32BufferAttribute(zero, 1)); g.setAttribute("ff", new THREE.Float32BufferAttribute(zero, 1)); g.setIndex(idx); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.groundMat || this.darkMat); m.receiveShadow = true; scene.add(m); }
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [s, u] of [[0, -Wt], [0, Wt], [L, -Wt], [L, Wt]]) { const [x, z] = at(s, u); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      this.tops.push({ ax: a[0], az: a[1], ux, uz, nx, nz, L, Wt, ns, nu, ds, du, Hs, bb: [x0, x1, z0, z1] });
      // the vault inside, the arch's own outline swept along the bore
      const vv = [], vu = [], vi = [], R = SEG + 1, n3 = Math.max(2, Math.ceil(L / 3));
      for (let i = 0; i <= n3; i++) { const s = -0.3 + (L + 0.6) * i / n3; for (let k = 0; k <= SEG; k++) { const th = Math.PI * k / SEG, c = Math.cos(th), sn = Math.sin(th), u = A * Math.sign(c) * Math.pow(Math.abs(c), EX), y = Hv * Math.pow(sn, EX) - (k === 0 || k === SEG ? 0.3 : 0), [x, z] = at(s, u); vv.push(x, y, z); vu.push(s / 6, k * 1.6 / 6); } if (i) for (let k = 0; k < SEG; k++) { const e = (i - 1) * R + k, g2 = i * R + k; vi.push(e, g2, e + 1, e + 1, g2, g2 + 1); } }
      // the two mouths: a face of rock from the arch (and the cut's ground beside it) up to the top's edge
      for (const [send, i] of [[0, 0], [L, ns]]) { const b0 = vv.length / 3; for (let j = 0; j <= nu; j++) { const u = -Wt + j * du, [x, z] = at(send, u), top = Hs[i * (nu + 1) + j], bot = Math.abs(u) < A ? archY(u) : skullGround(x, z, G, w.hill.at) - 0.4; vv.push(x, Math.min(bot, top), z, x, top, z); vu.push(u / 6, bot / 6, u / 6, top / 6); if (j) { const e = b0 + (j - 1) * 2; vi.push(e, e + 2, e + 1, e + 1, e + 2, e + 3); } } }
      { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(vv, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(vu, 2)); g.setIndex(vi); g.computeVertexNormals(); const m = new THREE.Mesh(g, rock); m.receiveShadow = true; scene.add(m); }
      { const fv = [], fu = [], fz = [], fi = []; for (let i = 0; i <= ns; i++) for (const u of [-A - 0.4, A + 0.4]) { const [x, z] = at(i * ds, u); fv.push(x, 0.02, z); fu.push(x / 14, -z / 14); fz.push(0); if (i && u > 0) { const e = (i - 1) * 2; fi.push(e, e + 1, e + 2, e + 1, e + 3, e + 2); } }
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(fv, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(fu, 2)); for (const nm of ["rk", "fo", "ff"]) g.setAttribute(nm, new THREE.Float32BufferAttribute(fz, 1)); g.setIndex(fi); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.groundMat || this.darkMat); m.receiveShadow = true; scene.add(m); }   /* the bore's own level floor */
      { const av = [], au = [], az = [], ai = []; for (const [s0, s1] of [[-1.2, 0.4], [L - 0.4, L + 1.2]]) { const b0 = av.length / 3; for (const sa of [s0, s1]) for (const u of [-(A + 0.4), A + 0.4]) { const [x, z] = at(sa, u); av.push(x, 0.02, z); au.push(x / 14, -z / 14); az.push(0); } ai.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2); }
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(av, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(au, 2)); for (const nm of ["rk", "fo", "ff"]) g.setAttribute(nm, new THREE.Float32BufferAttribute(az, 1)); g.setIndex(ai); g.computeVertexNormals(); const m = new THREE.Mesh(g, this.groundMat || this.darkMat); m.receiveShadow = true; scene.add(m); }   /* update 101: the bore's floor runs a step out past each mouth, under the ground's own edge there (a threshold: no gap between the two) */
      for (const [s0, i] of [[0.8, 0], [L - 0.8, ns]]) for (let u = A + 1.4; u <= Wt + 0.01; u += 1.4) for (const sd of [1, -1]) { const [x, z] = at(s0, u * sd), j = Math.round((u * sd + Wt) / du), top = Hs[i * (nu + 1) + Math.max(0, Math.min(nu, j))]; w.addBox(x - 0.8, x + 0.8, -1, top - 0.1, z - 0.8, z + 0.8); }   /* the mouths' faces are solid beside the arch: the hollow under the top is shut */
      // update 82: the arch of bone at both mouths (the scan), the rings of the dead thing's spine
      const arch = this.g.assets.glb.sv_bonearch;
      if (arch) { const bb = new THREE.Box3().setFromObject(arch.model), sz = bb.getSize(new THREE.Vector3()), mul = (S.tunnelHw * 2 + 8) / sz.x; for (const [ex, ez, dir] of [[a[0], a[1], -1], [b[0], b[1], 1]]) { const m = arch.model.clone(); m.scale.multiplyScalar(mul); m.position.set(ex + dx / L * dir * 1.5, this.w.groundHeight(ex, ez, 999) - 0.3, ez + dz / L * dir * 1.5); m.rotation.y = yaw + (dir < 0 ? Math.PI : 0); scene.add(m); } }
      const n = Math.ceil(L / 3);
      for (const side of [-1, 1]) { const [ox, oz] = this.rot(side * (S.tunnelHw + 0.6), 0, yaw); for (let i = 0; i <= n; i++) { const t = i / n, px = a[0] + dx * t + ox, pz = a[1] + dz * t + oz; w.addBox(px - 0.8, px + 0.8, 0, S.tunnelH, pz - 0.8, pz + 0.8); } }
      for (let i = 0; i < 2; i++) { const t = 0.3 + 0.4 * i; const l = new THREE.PointLight(0xd8c8a0, 2.2, 14, 1.8); l.position.set(a[0] + dx * t, S.tunnelH - 1.2, a[1] + dz * t); scene.add(l); }
    }
  }
  /* the closed top over a tunnel under (x, z), as its mesh draws it (the same two triangles per cell), or null */
  tunnelTop(x, z) {
    for (const T of this.tops || []) {
      if (x < T.bb[0] || x > T.bb[1] || z < T.bb[2] || z > T.bb[3]) continue;
      const rx = x - T.ax, rz = z - T.az, s = rx * T.ux + rz * T.uz, u = rx * T.nx + rz * T.nz; if (s < 0 || s > T.L || u < -T.Wt || u > T.Wt) continue;
      const gi = Math.min(T.ns - 1, Math.floor(s / T.ds)), gj = Math.min(T.nu - 1, Math.floor((u + T.Wt) / T.du)), fs = s / T.ds - gi, fu = (u + T.Wt) / T.du - gj, W = T.nu + 1, H = T.Hs;
      const hA = H[gi * W + gj], hB = H[gi * W + gj + 1], hC = H[(gi + 1) * W + gj], hD = H[(gi + 1) * W + gj + 1];
      return fs + fu <= 1 ? hA + (hB - hA) * fu + (hC - hA) * fs : hD + (hC - hD) * (1 - fu) + (hB - hD) * (1 - fs);
    }
    return null;
  }
  place(id, x, z, yaw, scaleMul = 1) {
    const a = this.g.assets.glb[id]; if (!a) return null;
    const m = a.model.clone(); m.position.set(x, this.w.groundHeight(x, z, 999), z); m.rotation.y = yaw; if (scaleMul !== 1) m.scale.multiplyScalar(scaleMul); this.g.scene.add(m); return m;
  }
  // ---------------- the giant bones ----------------
  buildLandmarks() {
    const S = K();
    this.skullMesh = this.place(this.g.assets.glb.sv_skullcliff ? "sv_skullcliff" : "sv_skull", S.skullCave.x, S.skullCave.z, S.skullCave.yaw);   /* update 86: the Great Skull is the carved skull-face rock (the user's pick), set against a hill; the shelter sits in its left eye socket */
    if (this.skullMesh) { let tex = null; this.skullMesh.traverse((o) => { if (!tex && o.isMesh && o.material && o.material.map) tex = o.material.map; }); if (tex) { const t2 = tex.clone(); t2.wrapS = t2.wrapT = THREE.RepeatWrapping; t2.repeat.set(0.6, 0.6); t2.needsUpdate = true; this.boneMat.map = t2; this.boneMat.color.set(0xffffff); this.boneMat.needsUpdate = true; const bg = this.w.desert && this.w.desert.boneBridge; if (bg) bg.traverse((o) => { if (o.isMesh) o.material = this.boneMat; }); } }   // update 82: the bone bridge is bone too
    if (this.skullMesh) this.skullMesh.position.y = -(S.skullCave.sink || 0);   /* update 91: on the valley's floor, sunk a little (it floated a hand over the sand) - NOT on the mountain that now rises under its back */
    if (this.skullMesh) {   // its LOCAL box (the fractions of the way to the eye are in the skull's own frame): measured unturned, then turned back
      const m = this.skullMesh, yaw = m.rotation.y; m.rotation.y = 0; m.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(m); m.rotation.y = yaw; m.updateMatrixWorld(true);
      this.skullBox = bb; this.skullSize = bb.getSize(new THREE.Vector3());
    }
    this.bones = []; this.rocks = [];
    for (const [id, L] of [["sv_ribcage", S.ribcage], ["sv_spine", S.spine], ["sv_skeleton", S.skeleton]]) { const m = this.place(id, L.x, L.z, L.yaw); if (id === "sv_ribcage") this.ribMesh = m; if (m) this.bones.push({ x: L.x, z: L.z, kind: id, h: CFG.modelScale[id], y: m.position.y, mesh: m }); }
    this.buildRibHall();
    this.buildBones();
    this.buildRocks();
  }
  // ---------------- the bone field: giants on the rock and in the sand, smaller pieces between ----------------
  boneSpot(minGap, list, tries = 60, onRock = null) {
    const S = K(), B = this.bounds(), T = skullTunnels();
    for (let k = 0; k < tries; k++) {
      const x = B.x0 + this.rng() * (B.x1 - B.x0), z = B.z0 + this.rng() * (B.z1 - B.z0);
      if (!this.inside(x, z)) continue;
      const h = skullH(x, z); if (onRock === true && h < 3) continue; if (onRock === false && h > 0.3) continue;
      if (S.flats.some(([fx, fz, r]) => Math.hypot(x - fx, z - fz) < r + 6)) continue;
      if (T.some(([a, b]) => segDist(x, z, a[0], a[1], b[0], b[1]) < S.tunnelHw + 10)) continue;
      if (this.w.desert.riverDist(x, z) < 26 || Math.abs(x) > CFG.world.laySquare - 30 || Math.abs(z) > CFG.world.laySquare - 30) continue;
      if (list.some((o) => Math.hypot(o.x - x, o.z - z) < minGap)) continue;
      return [x, z, h];
    }
    return null;
  }
  buildBones() {
    const S = K(), N = S.bones, kinds = [["sv_skull", 0.3, [0.3, 0.75]], ["sv_ribcage", 0.25, [0.5, 1.3]], ["sv_spine", 0.2, [0.5, 1.4]], ["sv_skeleton", 0.25, [0.6, 1.6]]];
    const pick = () => { let r = this.rng(), acc = 0; for (const k of kinds) { acc += k[1]; if (r <= acc) return k; } return kinds[3]; };
    const put = (kind, mul, gap, sinkMax) => {
      const H = CFG.modelScale[kind[0]] * mul; let sp = null;
      for (let t = 0; t < 12 && !sp; t++) {   // level enough for its size: no bone hanging off a cliff
        const c = this.boneSpot(gap, this.bones, 80); if (!c) return;
        const gh = (dx, dz) => this.w.groundHeight(c[0] + dx, c[1] + dz, 999), r = H * 0.5, hs = [gh(0, 0), gh(r, 0), gh(-r, 0), gh(0, r), gh(0, -r)];
        if (Math.max(...hs) - Math.min(...hs) < H * 0.35) sp = c;
      }
      if (!sp) return;
      const [x, z] = sp, yaw = this.rng() * Math.PI * 2, m = this.place(kind[0], x, z, yaw, mul); if (!m) return;
      m.position.y = this.w.groundHeight(x, z, 999) - this.rng() * sinkMax - H * 0.06;
      m.rotation.x = (this.rng() - 0.5) * 0.18; m.rotation.z = (this.rng() - 0.5) * 0.18;
      this.bones.push({ x, z, kind: kind[0], h: H, y: m.position.y, mesh: m });
    };
    for (let i = 0; i < N.giant; i++) { const k = pick(); put(k, k[2][0] + this.rng() * (k[2][1] - k[2][0]), 30, 1.6); }
    for (let i = 0; i < N.medium; i++) { const k = pick(); put(k, (k[2][0] + this.rng() * (k[2][1] - k[2][0])) * 0.22, 9, 0.5); }
  }
  // ---------------- the drowned ribs (update 89; update 91: one animal, laid out as it died) ----------------
  // The user: "two skeletons inside each other... more realistic" and "the water floats on something black". So: ONE rib
  // cage over the pool, its neck arching forward to the skull on the bank, its tail running out behind and down onto the
  // sand, every vertebra made (bones.js) in the cage's own bone. The pool is water and nothing else: no bed under it, its
  // edge thinning out over the sand.
  buildRibHall() {
    const S = K(), R = S.ribHall; if (!R) return; const A = this.g.assets.glb, scene = this.g.scene, w = this.w;
    const cage = A.sv_ribcage_lo || A.sv_ribcage, skull = A.sv_skull, rubble = A.sv_skull_lo || A.sv_skull; if (!cage) return;
    const dx = Math.sin(R.yaw), dz = Math.cos(R.yaw), gy = w.groundHeight(R.x, R.z, 999);
    const L2W = (lx, lz) => [R.x + dx * lz + dz * lx, R.z + dz * lz - dx * lx];   // the animal's own frame: z along it (head at +z), x across
    // the pool
    const pg = new THREE.Group(); pg.position.set(R.x, gy, R.z); pg.rotation.y = R.yaw; scene.add(pg);
    const cv = document.createElement("canvas"); cv.width = cv.height = 256; { const c = cv.getContext("2d"), gr = c.createRadialGradient(128, 128, 8, 128, 128, 128); gr.addColorStop(0, "rgba(22,58,68,0.97)"); gr.addColorStop(0.55, "rgba(40,92,100,0.94)"); gr.addColorStop(0.82, "rgba(92,150,150,0.86)"); gr.addColorStop(0.94, "rgba(150,196,190,0.5)"); gr.addColorStop(1, "rgba(190,220,212,0)"); c.fillStyle = gr; c.fillRect(0, 0, 256, 256); }
    const wt = new THREE.CanvasTexture(cv); wt.colorSpace = THREE.SRGBColorSpace;
    const wm = new THREE.MeshStandardMaterial({ map: wt, transparent: true, roughness: 0.1, metalness: 0.15, depthWrite: false, emissive: 0x06181c });
    const tw = this.g.assets.tex && this.g.assets.tex.t_water; if (tw) { const t = tw.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(9, 5); t.needsUpdate = true; wm.bumpMap = t; wm.bumpScale = 0.5; }
    const water = new THREE.Mesh(new THREE.CircleGeometry(1, 56), wm); water.rotation.x = -Math.PI / 2; water.scale.set(R.poolR[1], R.poolR[0], 1); water.position.y = 0.07; water.renderOrder = 2; pg.add(water); this.ribPool = water;
    // the cage
    const bb = new THREE.Box3().setFromObject(cage.model), sz = bb.getSize(new THREE.Vector3()), sc = R.w / sz.x, L = sz.z * sc, Hc = sz.y * sc;
    { const m = cage.model.clone(); m.scale.multiplyScalar(sc); m.position.set(R.x, gy - 0.5, R.z); m.rotation.y = R.yaw; scene.add(m); this.bones.push({ x: R.x, z: R.z, kind: "sv_ribcage", h: Hc, y: m.position.y, mesh: m }); }
    // the neck and the tail: vertebrae in a chain, from the cage's spine (at its crown) forward and down, backward and down
    const sp = new THREE.Group(); sp.position.set(R.x, gy, R.z); sp.rotation.y = R.yaw; scene.add(sp);
    const Hs = Hc * (R.spineAt || 0.9), hz = L / 2;
    const neckEnd = hz + 21, neck = new THREE.Mesh(spineChain([[0, Hs, hz - 2], [0, Hs + 1.5, hz + 5], [0.4, Hs * 0.86, hz + 12], [0.8, Hs * 0.58, hz + 17.5], [1, Hs * 0.36, neckEnd]], 1.5, 1.05), this.boneMat); sp.add(neck);
    const tail = new THREE.Mesh(spineChain([[0, Hs, -hz + 2], [0, Hs * 0.93, -hz - 6], [0.5, Hs * 0.6, -hz - 15], [2, Hs * 0.2, -hz - 23], [5, 1.1, -hz - 31], [10, 0.7, -hz - 40], [17, 0.45, -hz - 47], [26, 0.3, -hz - 51]], 1.55, 0.3), this.boneMat); sp.add(tail);
    { const [nx, nz] = L2W(0.5, hz + 12), [tx, tz] = L2W(6, -hz - 34); this.bones.push({ x: nx, z: nz, kind: "chain", h: Hs, y: gy, mesh: neck }, { x: tx, z: tz, kind: "chain", h: Hs, y: gy, mesh: tail }); }
    // the skull on the bank where the neck comes down
    if (skull) { const [x, z] = L2W(1, neckEnd + 7.5), m = skull.model.clone(); m.scale.multiplyScalar(0.5); m.position.set(x, gy - 0.9, z); m.rotation.y = R.yaw + 0.22; m.rotation.z = 0.1; scene.add(m); this.bones.push({ x, z, kind: "sv_skull", h: 14, y: m.position.y, mesh: m }); }
    // a few small skulls on the rim (the tunnel's kind, the size the user liked)
    if (rubble) for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.5, lx = Math.cos(a) * (R.poolR[1] + 3.5), lz = Math.sin(a) * (R.poolR[0] + 3.5); if (Math.abs(lx) < 9) continue; const m = rubble.model.clone(); m.scale.multiplyScalar(0.09 + (i % 3) * 0.03); const [px, pz] = L2W(lx, lz); m.position.set(px, w.groundHeight(px, pz, 999) - 0.3, pz); m.rotation.y = a + 1.2 + i; m.rotation.z = 0.15; scene.add(m); this.bones.push({ x: px, z: pz, kind: "sv_skull", h: 3, y: m.position.y, mesh: m }); }
    // the sun in shafts: crossed additive planes hanging along the sun's line from the ribs down to the water
    const sun = new THREE.Vector3(40, 70, 20).normalize(), sm = new THREE.MeshBasicMaterial({ color: 0xffe6b0, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sun); this.shafts = [];
    for (let i = 0; i < R.shafts; i++) { const t = (i / (R.shafts - 1) - 0.5) * L * 0.86, lat = Math.sin(i * 2.3) * 6; for (let c = 0; c < 2; c++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, Hc * 0.8), sm); m.quaternion.copy(q); m.rotateY(c * Math.PI / 2 + R.yaw); m.position.set(R.x + dx * t - dz * lat + sun.x * Hc * 0.12, gy + Hc * 0.36, R.z + dz * t + dx * lat + sun.z * Hc * 0.12); scene.add(m); this.shafts.push(m); } }
    if (!CFG.locations.some((l) => l.id === "ribhall")) CFG.locations.push({ id: "ribhall", x: R.x, z: R.z, r: 40 });
  }
  // ---------------- the boulders ----------------
  buildRocks() {
    const S = K(), b = this.g.assets.glb.boulder; if (!b) return;
    for (let i = 0; i < S.bones.rocks; i++) {
      const sp = this.boneSpot(5, this.rocks, 40); if (!sp) continue;
      const [x, z] = sp, mul = 0.5 + this.rng() * this.rng() * 2.8, m = b.model.clone();
      m.traverse((o) => { if (o.isMesh) o.material = this.darkMat; }); m.scale.multiplyScalar(mul); m.rotation.y = this.rng() * 6.28; m.rotation.z = (this.rng() - 0.5) * 0.3;
      m.position.set(x, this.w.groundHeight(x, z, 999) - 0.25 * mul, z); this.g.scene.add(m);
      this.rocks.push({ x, z, r: 0.9 * mul, mesh: m }); this.w.addTree(x, z, Math.max(0.4, 0.85 * mul), "rock");   /* update 91: every boulder is solid, the small ones too */
    }
  }
  // a random sand spot on the valley floor, clear of the cliffs, the landmarks and the camp
  spot(minLand = 26) {
    const S = K(), B = this.bounds();
    for (let k = 0; k < 400; k++) {
      const x = B.x0 + this.rng() * (B.x1 - B.x0), z = B.z0 + this.rng() * (B.z1 - B.z0);
      if (!this.inside(x, z) || skullH(x, z) > 0.2 || !this.reachable(x, z) || tunnelDist(x, z) < 8) continue;
      if (Math.hypot(x - S.camp.x, z - S.camp.z) < 24) continue;
      if (Math.hypot(x - S.skullCave.x, z - S.skullCave.z) < S.skullCave.clearR) continue;
      if ([S.ribcage, S.spine, S.skeleton].some((L) => Math.hypot(x - L.x, z - L.z) < minLand)) continue;
      if (S.dens.some((D) => Math.hypot(x - D.x, z - D.z) < 34)) continue;
      if (this.bones && this.bones.some((o) => Math.hypot(o.x - x, o.z - z) < o.h * 0.6 + 2)) continue;
      if (this.w.desert.riverDist(x, z) < 26 || Math.abs(x) > CFG.world.laySquare - 20 || Math.abs(z) > CFG.world.laySquare - 20) continue;
      return [x, z];
    }
    return [S.camp.x + 30, S.camp.z + 30];
  }
  // ---------------- the eye-socket shelter inside the great skull ----------------
  shelterLocal(fx, fy, fz) {   // fractions of the skull's local box (x across, y up, z along; the snout is +z) -> world
    const S = K().skullCave, sz = this.skullSize || new THREE.Vector3(40, 40, 40);
    const lx = fx * sz.x, lz = fz * sz.z, c = Math.cos(S.yaw), s = Math.sin(S.yaw);
    return new THREE.Vector3(S.x + lx * c + lz * s, fy * sz.y, S.z - lx * s + lz * c);   // three.js rotation.y: x' = x cos + z sin, z' = -x sin + z cos
  }
  // update 91: the dungeon in the mountain behind the skull (skulldungeon.js) - its rooms, the shelter in the eye
  buildDungeon() {
    this.dungeon = new SkullDungeon(this); this.dungeon.cave = new SkullCave(this, this.dungeon); this.dungeon.finishTorches();   /* update 93: the deep under the knight */
    this.eyePos = this.dungeon.eyePos; this.mouthPos = this.dungeon.mouthPos;
    this.buildMouthSides();
  }
  /* update 98: the mouth under the jaw was open on both sides (sky and the valley between the jaw and the rock, and the
     beasts walked in that way). Dark rock now closes each side from the sand to above the jaw; the way in is between the
     teeth. Each side is a row of rough boulders of the valley's own rock, with a solid foot. */
  buildMouthSides() {
    const SC = K().skullCave, NU = 40, NA = 24;
    for (const [cx, th, ph] of [[-11.2, -1, 0.7], [12.3, 1, 2.9]]) {
      const L0 = 3.6, L1 = 21.6, pos = [], uv = [], idx = [];
      for (let i = 0; i <= NU; i++) {
        const u = i / NU, lz = L0 + (L1 - L0) * u, f = Math.pow(Math.sin(Math.PI * u), 0.3);
        const Hh = (12.6 - 3.4 * u) * f, Wd = 2.1 * f;
        for (let j = 0; j <= NA; j++) {
          const a = Math.PI * j / NA, ca = Math.cos(a), sa = Math.sin(a);
          const n = 1 + 0.07 * Math.sin(lz * 1.3 + a * 3.1 + ph) + 0.05 * Math.sin(lz * 3.7 - a * 5.3 + ph * 2) + 0.03 * Math.sin(lz * 7.1 + a * 9.0);
          const lx = cx + Wd * n * Math.sign(ca) * Math.pow(Math.abs(ca), 0.55), y = -0.4 + Hh * n * Math.pow(sa, 0.45);
          const [x, z] = skullToWorld(lx, lz); pos.push(x, y, z); uv.push(lz * 0.2 + (lx - cx) * 0.2 * (j > NA / 2 ? -1 : 1), y * 0.2);
        }
      }
      for (let i = 0; i < NU; i++) for (let j = 0; j < NA; j++) { const A = i * (NA + 1) + j, B = A + 1, C = A + NA + 1, D = C + 1; idx.push(A, C, B, B, C, D); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, this.darkMat); this.g.scene.add(m); (this.mouthSides ||= []).push(m);
      for (let lz = 4.5; lz <= 20.2; lz += 1.4) for (let d = -1.6; d <= 1.6; d += 1.3) { const lx = cx + d; if (th < 0 ? lx > -9.4 : lx < 10.6) continue; const [x, z] = skullToWorld(lx, lz); this.w.addBox(x - 0.8, x + 0.8, -1, 12, z - 0.8, z + 0.8); }
    }
  }


  floorAt(x, z, y) { const f = this.dungeon ? this.dungeon.floorAt(x, z, y) : null; if (f !== null && f !== undefined) return f; return y < 4 && this.inBore(x, z) ? 0.02 : f; }
  /* update 98: under a closed tunnel's vault (its level floor overrides the old cut's slopes) */
  inBore(x, z) { for (const T of this.tops || []) { if (x < T.bb[0] || x > T.bb[1] || z < T.bb[2] || z > T.bb[3]) continue; const rx = x - T.ax, rz = z - T.az, s = rx * T.ux + rz * T.uz, u = rx * T.nx + rz * T.nz; if (s > 0 && s < T.L && Math.abs(u) < K().tunnelHw + 0.4) return true; } return false; }
  inNarrow(x, z) { return !!this.dungeon && this.dungeon.inside(x, z); }   // no hunter sets foot in the dungeon
  // update 91: WHATEVER IS DRAWN AT BODY HEIGHT IS SOLID. The triangles of a placed scan that cross the band from a
  // hand over the ground to head height are sampled onto a grid; every occupied cell becomes a round collider. A rib
  // cage becomes its ribs' feet (you still walk between them), a skull its outline, a spine its whole length.
  // o: { cell, r, tag, lo, hi, abs (lo/hi are world heights, else metres over the ground), cy0, cy1, only(x, z) }
  solidify(obj, o = {}) {
    // (raw arrays, no vector per vertex, numeric cell keys: 17,000 colliders from 4 million vertices cost 5 s at load with
    // a Vector3 and a string key per sample; the keys are per cell size and per height band, so two grids never collide)
    const cell = o.cell || 0.8, r = o.r || cell * 0.62, w = this.w, lo = o.lo !== undefined ? o.lo : 0.3, hi = o.hi !== undefined ? o.hi : 1.85, inv = 1 / cell;
    const all = this.solidSeen || (this.solidSeen = new Map()), tag = cell + "@" + (o.cy0 !== undefined ? Math.round(o.cy0) : "g"); let seen = all.get(tag); if (!seen) all.set(tag, seen = new Set());
    const gcache = new Map(); let n = 0;
    obj.updateWorldMatrix(true, true);   /* update 95: parents too. A bone inside a group that was not yet placed laid its colliders at the world's origin: an invisible wall beside the apple tree south of the temple. */
    const a = new THREE.Vector3();
    const bb = new THREE.Box3().setFromObject(obj); let gMin = 1e9, gMax = -1e9;
    if (!o.abs) for (const [x, z] of [[bb.min.x, bb.min.z], [bb.max.x, bb.min.z], [bb.min.x, bb.max.z], [bb.max.x, bb.max.z], [(bb.min.x + bb.max.x) / 2, (bb.min.z + bb.max.z) / 2]]) { const gy = w.groundHeight(x, z, 999); gMin = Math.min(gMin, gy); gMax = Math.max(gMax, gy); }
    const yLo = o.abs ? lo : gMin + lo, yHi = o.abs ? hi : gMax + hi;
    if (bb.max.y < yLo || bb.min.y > yHi) return 0;
    const mark = (x, y, z) => {
      const cx = Math.floor(x * inv), cz = Math.floor(z * inv), k = (cx + 32768) * 65536 + (cz + 32768); if (seen.has(k)) return;
      const px = (cx + 0.5) * cell, pz = (cz + 0.5) * cell;
      if (!o.abs) { let gy = gcache.get(k); if (gy === undefined) { gy = w.groundHeight(px, pz, 999); gcache.set(k, gy); } if (y < gy + lo || y > gy + hi) return; }
      if (o.only && !o.only(px, pz)) return;
      seen.add(k); w.addTree(px, pz, r, o.tag || "bone", o.cy0, o.cy1); n++;
    };
    obj.traverse((m) => {
      if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
      const P = m.geometry.attributes.position, I = m.geometry.index, e = m.matrixWorld.elements, nv = P.count, nt = (I ? I.count : nv) / 3;
      const W = new Float32Array(nv * 3);
      if (!P.isInterleavedBufferAttribute && !P.normalized && P.itemSize === 3) { const src = P.array; for (let i = 0, j = 0; i < nv; i++, j += 3) { const x = src[j], y = src[j + 1], z = src[j + 2]; W[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; } }
      else for (let i = 0; i < nv; i++) { a.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); W[i * 3] = a.x; W[i * 3 + 1] = a.y; W[i * 3 + 2] = a.z; }
      const ia = I ? I.array : null, step = cell * 0.6;
      for (let t = 0; t < nt; t++) {
        const i0 = (ia ? ia[t * 3] : t * 3) * 3, i1 = (ia ? ia[t * 3 + 1] : t * 3 + 1) * 3, i2 = (ia ? ia[t * 3 + 2] : t * 3 + 2) * 3;
        const y0 = W[i0 + 1], y1 = W[i1 + 1], y2 = W[i2 + 1]; if ((y0 < yLo && y1 < yLo && y2 < yLo) || (y0 > yHi && y1 > yHi && y2 > yHi)) continue;
        const ax = W[i0], az = W[i0 + 2], bx = W[i1], bz = W[i1 + 2], cx = W[i2], cz = W[i2 + 2];
        const el = Math.max(Math.hypot(bx - ax, bz - az, y1 - y0), Math.hypot(cx - ax, cz - az, y2 - y0), Math.hypot(cx - bx, cz - bz, y2 - y1)), ns = Math.max(1, Math.min(14, Math.ceil(el / step)));
        for (let u = 0; u <= ns; u++) for (let v = 0; v <= ns - u; v++) { const fu = u / ns, fv = v / ns, fw = 1 - fu - fv, y = y0 * fw + y1 * fu + y2 * fv; if (y < yLo || y > yHi) continue; mark(ax * fw + bx * fu + cx * fv, y, az * fw + bz * fu + cz * fv); }
      }
    });
    return n;
  }
  buildSolids() {
    let n = 0;
    for (const o of this.bones) if (o.mesh) n += this.solidify(o.mesh, { cell: o.h > 9 ? 0.9 : 0.7 });
    for (const m of this.denMeshes || []) if (m) n += this.solidify(m, { cell: 0.9, tag: "den" });
    if (this.skullMesh) n += this.solidify(this.skullMesh, { cell: 0.8, lo: 0.3, hi: 1.85, abs: true, cy0: -1.5, cy1: 3.2, only: (x, z) => { const [lx, lz] = skullToLocal(x, z); return !(lx > 0.15 && lx < 1.85 && lz > 13.5); } });   // the way in between the two front teeth stays open
    this.solidCount = n;
  }
  addFire(x, z, y, s = 1) {   /* update 94: s - how many times the size (Ricanda's is 4) */
    const w = this.w, scene = this.g.scene, grp = new THREE.Group(); grp.position.set(x, y, z); grp.scale.setScalar(s);
    const logMat = w.mat("t_bark", 1.2, 0.5, 0x4a3b28);
    for (let i = 0; i < 3; i++) { const log = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.7, 6), logMat); log.rotation.z = Math.PI / 2.3; log.rotation.y = (i / 3) * Math.PI * 2; log.position.y = 0.08; grp.add(log); }
    for (let i = 0; i < 7; i++) { const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), this.boneMat); const a = i / 7 * Math.PI * 2; st.position.set(Math.cos(a) * 0.5, 0.08, Math.sin(a) * 0.5); grp.add(st); }
    const flames = []; const fm = this.g.assets.flame ? new THREE.MeshBasicMaterial({ map: this.g.assets.flame, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }) : new THREE.MeshBasicMaterial({ color: 0xff8a30, transparent: true, opacity: 0.8 });
    for (let i = 0; i < 2; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.9), fm); f.position.y = 0.5; f.rotation.y = i * Math.PI / 2; grp.add(f); flames.push(f); }
    const light = new THREE.PointLight(0xff8a30, 3.2, 10, 1.8); light.position.y = 0.9; grp.add(light);
    scene.add(grp); const fire = { x, z, y, grp, flames, light, lit: true, temp: false, s }; this.fires.push(fire); (w.extraFires = w.extraFires || []).push(fire); return fire;
  }
  // ---------------- Hendrik's camp ----------------
  buildCamp() {
    const S = K(), C = S.camp, scene = this.g.scene, w = this.w, A = this.g.assets.glb, gy = w.groundHeight(C.x, C.z, 40);
    const tent = this.place("sv_tent", C.x, C.z, C.yaw);
    if (tent) { tent.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(tent); this.tentBox = bb; }
    // inside: two sleeping bags, the chest; outside: the table with his tools, a stool, the fire, a lantern pole
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x4e5a3a, roughness: 1 });
    for (const side of [-1, 1]) { const [bx, bz] = this.rot(side * 1.3, -1.2, C.yaw); const br = A.bedroll; if (br) { const m = br.model.clone(); m.position.set(C.x + bx, gy + 0.02, C.z + bz); m.rotation.y = C.yaw; m.scale.multiplyScalar(1.15); scene.add(m); } else { const bag = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.26, 2.0), bagMat); bag.position.set(C.x + bx, gy + 0.13, C.z + bz); bag.rotation.y = C.yaw; scene.add(bag); } w.beds.push({ x: C.x + bx, z: C.z + bz, y: gy + 0.1, label: "hendrik" }); }   // update 82: real bedrolls
    if (A.storagechest) { const m = A.storagechest.model.clone(); const [cx, cz] = this.rot(0, -2.6, C.yaw); m.position.set(C.x + cx, gy + 0.02, C.z + cz); m.rotation.y = C.yaw + Math.PI; m.scale.multiplyScalar(0.8); scene.add(m); this.campChest = { x: C.x + cx, z: C.z + cz, y: gy }; }
    const [fx, fz] = this.rot(-2.6, 7.0, C.yaw); this.addFire(C.x + fx, C.z + fz, gy);   // the fire stands clear of Hendrik, so his prompt is his own
    { const [tx, tz] = this.rot(4.4, 4.2, C.yaw); const wood = w.mat("t_woodplank", 2, 1, 0x7a6448); const top = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 1.0), wood); top.position.set(C.x + tx, gy + 0.78, C.z + tz); top.rotation.y = C.yaw + 0.4; scene.add(top);
      for (const [lx, lz] of [[-0.75, -0.4], [0.75, -0.4], [-0.75, 0.4], [0.75, 0.4]]) { const [ox, oz] = this.rot(lx, lz, C.yaw + 0.4); const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.08), wood); leg.position.set(C.x + tx + ox, gy + 0.39, C.z + tz + oz); scene.add(leg); }
      const toolMat = new THREE.MeshStandardMaterial({ color: 0x6b6b70, metalness: 0.5, roughness: 0.5 }); for (let i = 0; i < 5; i++) { const [ox, oz] = this.rot(-0.6 + i * 0.3, 0.1 - (i % 2) * 0.3, C.yaw + 0.4); const tool = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.5 + (i % 2) * 0.2), toolMat); tool.position.set(C.x + tx + ox, gy + 0.85, C.z + tz + oz); tool.rotation.y = C.yaw + 0.4 + (i - 2) * 0.1; scene.add(tool); }
      const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.55, 6), this.boneMat); const [bx2, bz2] = this.rot(0.55, 0.25, C.yaw + 0.4); bone.position.set(C.x + tx + bx2, gy + 0.86, C.z + tz + bz2); bone.rotation.z = Math.PI / 2; bone.rotation.y = C.yaw + 0.9; scene.add(bone);
      w.addBox(C.x + tx - 1.0, C.x + tx + 1.0, gy, gy + 0.9, C.z + tz - 0.7, C.z + tz + 0.7);
      this.tableWorld = { x: C.x + tx, z: C.z + tz }; }
    { const [sx, sz] = this.rot(-3.6, 4.6, C.yaw); const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.48, 10), w.mat("t_woodplank", 1, 1, 0x7a6448)); stool.position.set(C.x + sx, gy + 0.24, C.z + sz); scene.add(stool); }
    { const [lx, lz] = this.rot(3.4, 0.6, C.yaw); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.6, 6), w.mat("t_darkwood", 1, 3, 0x4a3320)); pole.position.set(C.x + lx, gy + 1.3, C.z + lz); scene.add(pole);
      const lan = this.g.assets.glb.lantern; if (lan) { const m = lan.model.clone(); m.position.set(C.x + lx + 0.25, gy + 2.2, C.z + lz); m.scale.multiplyScalar(0.8); scene.add(m); } const l = new THREE.PointLight(0xffc070, 1.8, 14, 1.8); l.position.set(C.x + lx + 0.25, gy + 2.1, C.z + lz); scene.add(l); this.campLight = l; }
    // Hendrik himself, by the table, turning to you when you come close
    const H = A.hendrik;
    if (H) { const rigged = H.anims && H.anims.length; const body = rigged ? skeletonClone(H.model) : H.model.clone(); const [hx, hz] = this.rot(5.2, 3.4, C.yaw); body.position.set(C.x + hx, gy, C.z + hz); body.rotation.y = C.yaw + Math.PI * 0.7; scene.add(body); this.hendrik = { body, anim: rigged && !restOnly(H.anims) ? new ClipAnimator(body, H.anims) : null, yaw0: C.yaw + Math.PI * 0.7, x: C.x + hx, z: C.z + hz }; if (rigged && restOnly(H.anims)) meshyRig(body, 1); if (this.hendrik.anim) this.hendrik.anim.drive("idle", 0, 1, 0.016); w.addTree(C.x + hx, C.z + hz, 0.45, "npc"); }
    // the valley's name and his camp are found by standing here
    for (const [id, x, z, r] of [["skullvalley", (this.bounds().x0 + this.bounds().x1) / 2, (this.bounds().z0 + this.bounds().z1) / 2, 150], ["hendrik", C.x, C.z, 16], ["skullcave", S.skullCave.x, S.skullCave.z, S.skullCave.clearR], ["eyeshelter", this.eyePos ? this.eyePos.x : S.skullCave.x, this.eyePos ? this.eyePos.z : S.skullCave.z, 7]]) if (!CFG.locations.some((l) => l.id === id)) CFG.locations.push({ id, x, z, r, labelBelow: id === "eyeshelter" });
  }
  inTent(x, z) { const C = K().camp; return Math.hypot(x - C.x, z - C.z) < C.r; }
  // ---------------- the Therizinosaurus dens: a small skull cave, the gift chest in its mouth ----------------
  buildDens() { for (const D of K().dens) this.addDen(D); }
  addDen(D) {
    const S = K();
    {
      // update 82: the den is a MOUTH in the rock (the carved-cave scan), teeth hanging over a dark cave; the chest sits
      // in the mouth and the keeper stands on the sand before it. (The small skull stays only if the scan is missing.)
      const useCave = !!this.g.assets.glb[S.denModel];
      const cave = useCave ? this.place(S.denModel, D.x, D.z, D.yaw, 1) : this.place("sv_skull", D.x, D.z, D.yaw, S.denScale);
      let L = (this.skullSize ? this.skullSize.z : 55) * S.denScale;
      if (useCave && cave) { cave.updateMatrixWorld(true); const yaw = cave.rotation.y; cave.rotation.y = 0; cave.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(cave); cave.rotation.y = yaw; cave.updateMatrixWorld(true); L = bb.max.z - bb.min.z; cave.position.y -= 0.6; }
      const [cx, cz] = this.rot(0, L * (useCave ? 0.34 : 0.3), D.yaw);    // the chest in the mouth
      const [ax, az] = this.rot(0, L * (useCave ? 0.8 : 0.95), D.yaw);    // the den itself: the sand in front of the open mouth
      const chest = this.place("sv_chest", D.x + cx, D.z + cz, D.yaw + Math.PI, 0.9);
      this.dens.push({ x: D.x + ax, z: D.z + az, sx: D.x, sz: D.z, yaw: D.yaw, cave, chest, cx: D.x + cx, cz: D.z + cz, fedDay: -1, giftDay: -99, taken: false, growlT: 0, theri: null });
      (this.denMeshes = this.denMeshes || []).push(cave);   /* update 91: solid by its own drawn shape (buildSolids) */
      // the keeper's trees: tall dead trees round the den, where it feeds
      const dt = this.g.assets.glb.deadtree;
      if (dt) for (let k = 0; k < S.denTrees; k++) { const a = D.yaw + Math.PI * 0.55 + (k / S.denTrees) * Math.PI * 0.9, r = L * 0.9 + 4 + this.rng() * 6; const x = D.x + ax * 0 + Math.sin(a) * r + ax, z = D.z + Math.cos(a) * r + az; const m = dt.model.clone(); m.scale.multiplyScalar(1.6 + this.rng() * 0.8); m.rotation.y = this.rng() * 6.28; m.position.set(x, this.w.groundHeight(x, z, 999) - 0.2, z); this.g.scene.add(m); this.w.addTree(x, z, 0.5); }
    }
  }
  den(i) { return this.dens[i]; }
  denFed(den) { return !!den && den.fedDay === this.g.dayNum; }
  // ---------------- bone chests, stones, dig mounds ----------------
  buildChests() {
    const S = K(), w = this.w;
    /* update 95: the dice are still thrown (so everything rolled after the chests stays where it is), but a chest stands at its written place */
    for (let i = 0; i < S.chestCount; i++) { const rolled = this.spot(14), ryaw = this.rng() * Math.PI * 2, fx = S.chestSpots && S.chestSpots[i], x = fx ? fx[0] : rolled[0], z = fx ? fx[1] : rolled[1]; const m = this.place("sv_chest", x, z, fx ? fx[2] : ryaw, 1); w.chests.push({ x, z, y: 0, opened: false, knife: false, snake: false, treasure: true, bone: true, mesh: m }); }
  }
  addStone(x, z, y, vein = false) {
    const b = this.g.assets.glb.boulder; let m = null;
    if (b) { m = b.model.clone(); m.traverse((o) => { if (o.isMesh) o.material = vein ? this.boneMat : this.darkMat; }); m.scale.multiplyScalar(vein ? 0.45 : 0.55 + this.rng() * 0.35); m.rotation.y = this.rng() * 6.28; m.position.set(x, y, z); this.g.scene.add(m); }
    this.stones.push({ x, z, y, mesh: m, scale0: m ? m.scale.clone() : null, left: 1, vein, emptyDay: -99 }); this.w.addTree(x, z, 0.6, null, y - 1, y + 3);   /* update 94: at its own height (a vein stone in the dungeon, a stone on the mountain over it) */
  }
  buildStones() {
    const S = K();
    for (const [a, b] of skullTunnels()) for (let i = 0; i < 4; i++) { const t = 0.15 + 0.7 * this.rng(), side = this.rng() < 0.5 ? -1 : 1; const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; const x = a[0] + dx * t - dz / L * side * (S.tunnelHw - 1.1), z = a[1] + dz * t + dx / L * side * (S.tunnelHw - 1.1); this.addStone(x, z, 0); }
    for (let i = 0; i < S.stoneCount; i++) { const [x, z] = this.spot(18); this.addStone(x, z, this.w.groundHeight(x, z, 40)); }
    for (const [vx, vz] of S.veinSpots || []) this.addStone(vx, vz, this.w.groundHeight(vx, vz, 999), true);   // update 82: the fossil veins lie round the spine ridge, in the hunters' ground
  }
  buildDigs() {
    const S = K(), mat = this.w.mat("t_bonesand", 1, 1, 0xcfc8ba);
    for (let i = 0; i < S.digCount; i++) { const [x, z] = this.spot(12); const m = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.55, 12), mat); m.position.set(x, 0.1, z); this.g.scene.add(m); this.digs.push({ x, z, mesh: m, dugDay: -99 }); }
  }

  // ---------------- safety ----------------
  isSafe(x, z, y) {
    if (this.inTent(x, z)) return true;
    if (this.dungeon && this.dungeon.sheltered(x, z, y)) return true;   /* update 94: the whole inside of the Great Skull - mouth, dungeon, shelter, the deep. Not its top. */
    if (this.eyePos && Math.hypot(x - this.eyePos.x, z - this.eyePos.z) < 7 && Math.abs(y - this.eyePos.y) < 3.5) return true;
    for (const d of this.dens) if (this.denFed(d) && Math.hypot(x - d.x, z - d.z) < K().denSafeR) return true;
    return false;
  }

  // ---------------- interaction ----------------
  interact(consider, p) {
    const g = this.g, S = STR.skull, inv = p.inv, sel = inv.selected();
    if (this.hendrik) consider(this.hendrik.x, this.hendrik.z, p.pos.y, `${S.talk} [${STR.interact}]`, () => this.openHendrik());
    if (this.campChest) consider(this.campChest.x, this.campChest.z, this.campChest.y, `${STR.openStorage} [${STR.interact}]`, () => g.openStorage(this.storage, S.campChest));
    if (this.eyeChest) consider(this.eyeChest.x, this.eyeChest.z, this.eyeChest.y, `${STR.openStorage} [${STR.interact}]`, () => g.openStorage(this.eyeStorage, S.eyeChest));
    for (const f of this.fires) consider(f.x, f.z, f.y, g.fixed.fireLabel(STR.cookFirePrompt), () => g.tryCook(f, true));
    // the dens: the gift, and feeding the keeper
    for (const d of this.dens) {
      const near = Math.hypot(p.pos.x - d.cx, p.pos.z - d.cz) < 3.2;
      if (near) { if (d.taken && this.g.dayNum < d.giftDay + K().giftRefillDays) consider(d.cx, d.cz, p.pos.y, S.giftEmpty, () => { g.ui.toast(S.giftEmpty); g.audio.sDeny(); }); else consider(d.cx, d.cz, p.pos.y, `${S.takeGift} [${STR.interact}]`, () => this.takeGift(d)); }
      if (d.theri && !d.theri.dead && Math.hypot(p.pos.x - d.theri.pos.x, p.pos.z - d.theri.pos.z) < 7 && d.theri.state !== "chase") consider(d.theri.pos.x, d.theri.pos.z, p.pos.y, `${S.feedPrompt} [${STR.interact}]`, () => this.openFeed(d));
    }
    // mining and digging: hold F
    const pick = sel && (sel.id === "pickaxe" || sel.id === "et_pickaxe" || sel.id === "fossil_pickaxe") ? sel.id : null;
    for (const s of this.stones) { if (s.left <= 0 || Math.hypot(p.pos.x - s.x, p.pos.z - s.z) > 3.4) continue; if (pick) consider(s.x, s.z, s.y, `${this.mining && this.mining.s === s ? S.mining.replace("%n", Math.round(100 * this.mining.t / this.mining.need)) : S.minePrompt} [${STR.interact}]`, () => this.mineStart(s, pick)); else consider(s.x, s.z, s.y, S.needPick, () => { g.ui.toast(S.needPick); g.audio.sDeny(); }); }
    for (const d of this.digs) { if (d.dugDay === g.dayNum || Math.hypot(p.pos.x - d.x, p.pos.z - d.z) > 3.0) continue; if (sel && sel.id === "spade") consider(d.x, d.z, d.y || 0, `${this.digging && this.digging.d === d ? S.digging.replace("%n", Math.round(100 * this.digging.t / this.digging.need)) : S.digPrompt} [${STR.interact}]`, () => this.digStart(d)); else consider(d.x, d.z, d.y || 0, S.needSpade, () => { g.ui.toast(S.needSpade); g.audio.sDeny(); }); }
    if (this.dungeon) { this.dungeon.interact(consider, p); }   /* update 93 */ /* the climb: two anchors, held and selected, at the foot of the skull below its eye */
    if (this.eyePos && this.skullMesh) { const SC = K().skullCave; const cf = this.dungeon.climbFoot || [this.eyePos.x, 0, this.eyePos.z], d = Math.hypot(p.pos.x - cf[0], p.pos.z - cf[2]); const anchors = inv.slots.reduce((n, s) => n + (s && s.id === "climbing_anchor" ? s.count : 0), 0); const ok = sel && sel.id === "climbing_anchor" && anchors >= CFG.climbAnchorsNeeded; if (d < SC.climbR && p.pos.y < 4) consider(p.pos.x, p.pos.z, p.pos.y, ok ? `${S.climb} [${STR.interact}]` : S.climbNeed, () => { if (!ok) { g.ui.toast(S.climbNeed); g.audio.sDeny(); return; } this.climbToEye(); }); }
  }
  async climbToEye() { const g = this.g, p = g.player; g.menuOpen = true; await g.ui.fade(true, 700); p.pos.set(this.eyePos.x, this.eyePos.y + 0.2, this.eyePos.z); p.vel.set(0, 0, 0); g.ui.toast(STR.skull.climbed); await g.ui.fade(false, 600); g.menuOpen = false; }
  mineStart(s, pickId) { if (this.mining && this.mining.s === s) return; const S = K(); this.mining = { s, pick: pickId, t: 0, need: pickId === "fossil_pickaxe" ? S.mineTime / 2 : pickId === "et_pickaxe" ? S.mineTime * 0.7 : S.mineTime, swingT: 0 }; }
  digStart(d) { if (this.digging && this.digging.d === d) return; this.digging = { d, t: 0, need: K().digTime, swingT: 0 }; }
  rollFossil(pick) {
    const S = K(), ch = pick === "fossil_pickaxe" ? S.fossilChancePick : S.fossilChance;
    for (const id of FOSSILS) if (Math.random() < ch) return id;   // ten rolls, one in a hundred each, never two
    return null;
  }
  updateHolds(dt) {
    const g = this.g, p = g.player, S = STR.skull, held = g.mineHeld(), sel = p.inv.selected();
    const M = this.mining;
    if (M) {
      if (!held || g.menuOpen || !sel || sel.id !== M.pick || Math.hypot(p.pos.x - M.s.x, p.pos.z - M.s.z) > 3.8) this.mining = null;
      else { M.t += dt; M.swingT += dt; if (M.swingT > 0.6) { M.swingT = 0; g.audio.sHit(); }
        if (M.t >= M.need) { this.mining = null; const s = M.s; s.left = 0; s.emptyDay = g.dayNum; if (s.mesh) s.mesh.scale.setScalar(0.001);
          const fossil = this.rollFossil(M.pick); const gained = [];
          if (fossil) gained.push([fossil, 1]); else if (s.vein || Math.random() < K().veinChance) gained.push(["fossil_vein", 1]);
          if (!gained.length) g.ui.toast(S.stoneNothing); for (const [id, n] of gained) { if (!p.inv.add(id, n)) g.spawnDrop(id, n, s.x, s.z, s.y); g.ui.toast(id.startsWith("fossil_") && id !== "fossil_vein" ? S.fossilFound.replace("%i", STR.items[id].name) : S.veinFound); }
          g.audio.sPickup(); g.ui.renderHotbar(p.inv); } }
    }
    const D = this.digging;
    if (D) {
      if (!held || g.menuOpen || !sel || sel.id !== "spade" || Math.hypot(p.pos.x - D.d.x, p.pos.z - D.d.z) > 3.4) this.digging = null;
      else { D.t += dt; D.swingT += dt; if (D.swingT > 0.7) { D.swingT = 0; g.audio.noise(0.18, 700, 0.3); }
        if (D.t >= D.need) { this.digging = null; const d = D.d; d.dugDay = g.dayNum; d.mesh.scale.y = 0.25;
          const fossil = this.rollFossil(null); const gained = fossil ? [[fossil, 1]] : [[pickWeighted(Math.random, K().digLoot)[0], 1]];
          for (const [id, n] of gained) { if (!p.inv.add(id, n)) g.spawnDrop(id, n, d.x, d.z, 0); g.ui.toast(fossil ? S.fossilFound.replace("%i", STR.items[id].name) : S.dugUp.replace("%i", STR.items[id].name)); }
          g.audio.sPickup(); g.ui.renderHotbar(p.inv); } }
    }
  }
  // ---------------- the gift and the feeding ----------------
  takeGift(den) {
    const g = this.g, p = g.player, S = STR.skull;
    if (!this.denFed(den)) {   // unfed: the keeper takes it as theft
      if (den.theri && !den.theri.dead) { den.theri.state = "chase"; den.theri.angryT = 25; den.theri.target = null; }
      g.ui.toast(S.giftAngry); g.audio.sGrowl(); g.loudAct && g.loudAct();
    } else g.ui.toast(S.giftTaken);
    const [id, , n] = pickWeighted(Math.random, CFG.chestLoot);
    if (!p.inv.add(id, n || 1)) g.spawnDrop(id, n || 1, den.cx, den.cz, 0);
    den.taken = true; den.giftDay = g.dayNum; g.audio.sChest(); g.ui.renderHotbar(p.inv);
  }
  openFeed(den) {
    const g = this.g, p = g.player, S = STR.skull, T = CFG.theri;
    const foods = T.feeds.filter((id) => p.inv.has(id)), bad = T.refuses.filter((id) => p.inv.has(id));
    const lines = [this.denFed(den) ? S.theriFedLine : S.theriLine];
    if (!foods.length) lines.push(bad.length ? S.theriRefuse : S.theriNoFood);
    const btns = foods.map((id) => ["feed_" + id, STR.volcano.wolfFeed.replace("%i", STR.items[id].name)]);
    const s = g.npcPanel(S.theriTitle, lines, btns);
    for (const id of foods) { const b = s.querySelector("#feed_" + id); if (!b) continue; b.addEventListener("click", () => {
      if (!p.inv.has(id)) return; p.inv.removeOne(id); den.fedDay = g.dayNum; if (den.theri) { den.theri.state = "wander"; den.theri.target = null; den.theri.angryT = 0; }
      g.audio.sEat(); g.ui.renderHotbar(p.inv); g.ui.closeScreen(); g.resume(); g.ui.toast(S.fed); }); }
  }
  // ---------------- Hendrik ----------------
  openHendrik(page = "main") {
    const g = this.g, p = g.player, S = STR.skull, inv = p.inv, K2 = K();
    if (page === "dinos" || page === "fossils") { const s = g.npcPanel(S.name, page === "dinos" ? S.dinoLines : S.fossilLines); g.backToMain(s, () => this.openHendrik()); return; }
    if (this.pickDay !== g.dayNum) { this.pickDay = g.dayNum; this.pickSold = 0; }
    const veins = inv.count("fossil_vein"), full = this.boxFill.every(Boolean), hasBox = inv.has("collector_box") || this.storage.has("collector_box") || g.storage.has("collector_box") || this.eyeStorage.has("collector_box");
    const lines = [g.rng() < 0.3 ? S.partnerLines[0] : S.lines[Math.floor(g.rng() * S.lines.length)], S.veinsHave.replace("%n", veins)];   // update 82: he misses her
    if (page === "partner") { const s2 = g.npcPanel(S.name, g.bonePartnerKnown ? [S.partnerLines[0], S.partnerKnown] : S.partnerLines); g.backToMain(s2, () => this.openHendrik()); return; }   // update 82
    // update 91: a trader's counter, not a column of buttons - what he says, what you carry, then cards by kind
    // (Trade / Rest / Ask), each with its picture, its price in veins and what is left today.
    const vi = iconUrl("fossil_vein"), filled = this.boxFill.filter(Boolean).length, pickLeft = K2.pickPerDay - this.pickSold, coffeeGone = this.hendrikCoffeeDay === g.dayNum;
    const cost = (n) => `<span class="hk-cost"><img src="${vi}" alt="">${n}</span>`;
    const card = (id, pic, title, sub, right, off) => `<button id="${id}" class="hk-card${off ? " off" : ""}">${pic.length < 8 ? `<span class="hk-emo">${pic}</span>` : `<img class="hk-ic" src="${pic}" alt="">`}<span class="hk-t"><b>${title}</b><small>${sub}</small></span>${right || ""}</button>`;
    const trade = [
      card("hkPick", iconUrl("pickaxe"), STR.items.pickaxe.name, pickLeft > 0 ? S.leftToday.replace("%n", pickLeft) : S.soldOut, cost(K2.pickTradeVeins), pickLeft <= 0 || veins < K2.pickTradeVeins),
      card("hkSpade", iconUrl("spade"), STR.items.spade.name, S.spadeSub, cost(K2.spadeVeins), veins < K2.spadeVeins),
      full && inv.has("collector_box") ? card("hkReward", iconUrl("collector_box"), S.claimReward, S.boxFullSub, `<span class="hk-cost hk-go">&#10148;</span>`, false)
        : hasBox ? `<div class="hk-card hk-info"><img class="hk-ic" src="${iconUrl("collector_box")}" alt=""><span class="hk-t"><b>${STR.items.collector_box.name}</b><small>${S.boxHave.replace("%n", filled)}</small></span></div>`
        : card("hkBox", iconUrl("collector_box"), STR.items.collector_box.name, S.boxSub, `<span class="hk-cost">${S.free}</span>`, false),
    ].join("");
    const html = `<style>
.hk-wrap{display:flex;flex-direction:column;gap:13px;text-align:left}
.hk-quote{font-style:italic;margin:0;padding:10px 14px;border-left:3px solid #c8793a;background:rgba(0,0,0,.28);border-radius:4px;line-height:1.45}
.hk-purse{display:inline-flex;align-items:center;gap:8px;align-self:flex-start;padding:4px 14px 4px 8px;border-radius:999px;background:rgba(200,121,58,.18);border:1px solid rgba(200,121,58,.55);font-size:14px}
.hk-purse img{width:26px;height:26px}
.hk-sec{font-size:11px;letter-spacing:.16em;text-transform:uppercase;opacity:.6;margin:4px 0 -7px}
.hk-grid{display:grid;grid-template-columns:1fr 1fr;gap:9px}
.hk-card{display:flex;align-items:center;gap:11px;padding:9px 12px;margin:0;text-align:left;font-size:14px;border-radius:10px;min-height:62px;width:100%;box-sizing:border-box;text-transform:none!important;letter-spacing:0!important}
.hk-card.off{opacity:.45;filter:grayscale(.6)}
.hk-info{border:1px dashed rgba(255,255,255,.25);background:rgba(0,0,0,.18)}
.hk-ic{width:42px;height:42px;flex:none}.hk-emo{font-size:28px;width:42px;text-align:center;flex:none}
.hk-t{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}.hk-t b{font-size:15px;letter-spacing:.02em}.hk-t small{opacity:.78;font-size:12px;font-weight:400;font-family:system-ui,'Segoe UI',sans-serif;letter-spacing:0;line-height:1.25}
.hk-cost{display:inline-flex;align-items:center;gap:4px;font-weight:700;white-space:nowrap;font-size:15px}.hk-cost img{width:22px;height:22px}.hk-go{color:#f0b060;font-size:18px}
.hk-ask{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.hk-ask button{margin:0;padding:9px 6px;font-size:13px!important;text-transform:none!important;letter-spacing:0!important;border-radius:10px}
@media (max-width:540px){.hk-grid,.hk-ask{grid-template-columns:1fr}}
</style><div class="hk-wrap">
<p class="hk-quote">${lines[0]}</p>
<span class="hk-purse"><img src="${vi}" alt="">${S.purse.replace("%n", veins)}</span>
<div class="hk-sec">${S.secTrade}</div><div class="hk-grid">${trade}</div>
<div class="hk-sec">${S.secRest}</div><div class="hk-grid">${card("hkCoffee", "&#9749;", S.coffeeTitle, coffeeGone ? S.coffeeGone : S.coffeeSub, `<span class="hk-cost">${S.free}</span>`, coffeeGone)}</div>
<div class="hk-sec">${S.secAsk}</div><div class="hk-ask"><button id="hkDinos">&#129430; ${S.askDinosShort}</button><button id="hkFossils">&#129460; ${S.askFossilsShort}</button><button id="hkPartner">&#128100; ${S.askPartnerShort}</button></div>
</div>`;
    const s = g.panelShell(S.name, html); g.ui.refreshNav && g.ui.refreshNav();
    const on = (id, fn) => { const b = s.querySelector("#" + id); if (b) b.addEventListener("click", fn); };
    on("hkDinos", () => this.openHendrik("dinos")); on("hkFossils", () => this.openHendrik("fossils")); on("hkPartner", () => this.openHendrik("partner"));
    on("hkCoffee", () => { if (this.hendrikCoffeeDay === g.dayNum) { g.ui.toast(S.coffeeUsed); g.audio.sDeny(); return; } this.hendrikCoffeeDay = g.dayNum; g.coffeeT = CFG.coffee.regenTime; g.ui.closeScreen(); g.resume(); g.ui.toast(S.coffee); g.audio.sDrink(); });
    on("hkPick", () => { if (this.pickSold >= K2.pickPerDay) { g.ui.toast(S.pickOut); g.audio.sDeny(); return; } if (veins < K2.pickTradeVeins) { g.ui.toast(S.needVeins.replace("%n", K2.pickTradeVeins)); g.audio.sDeny(); return; } inv.remove("fossil_vein", K2.pickTradeVeins); if (!inv.add("pickaxe", 1)) g.spawnDrop("pickaxe", 1, p.pos.x, p.pos.z, p.pos.y); this.pickSold++; g.ui.renderHotbar(inv); g.ui.closeScreen(); g.resume(); g.ui.toast(S.pickBought); g.audio.sChest(); });
    on("hkSpade", () => { if (veins < K2.spadeVeins) { g.ui.toast(S.needVeins.replace("%n", K2.spadeVeins)); g.audio.sDeny(); return; } inv.remove("fossil_vein", K2.spadeVeins); if (!inv.add("spade", 1)) g.spawnDrop("spade", 1, p.pos.x, p.pos.z, p.pos.y); g.ui.renderHotbar(inv); g.ui.closeScreen(); g.resume(); g.ui.toast(S.spadeBought); g.audio.sChest(); });
    on("hkBox", () => { this.boxFill = FOSSILS.map(() => false); if (!inv.add("collector_box", 1)) g.spawnDrop("collector_box", 1, p.pos.x, p.pos.z, p.pos.y); g.ui.renderHotbar(inv); g.ui.closeScreen(); g.resume(); g.ui.toast(S.boxGiven); g.audio.sChest(); });
    on("hkReward", () => this.openReward());
  }
  openReward() {
    const g = this.g, p = g.player, S = STR.skull;
    const s = g.npcPanel(S.name, S.rewardLines, [["rwAmulet", S.rewardAmulet], ["rwWhistle", S.rewardWhistle], ["rwPick", S.rewardPick]]);
    const give = (id) => { p.inv.removeOne("collector_box"); this.boxFill = FOSSILS.map(() => false); if (!p.inv.add(id, 1)) g.spawnDrop(id, 1, p.pos.x, p.pos.z, p.pos.y); g.ui.renderHotbar(p.inv); g.ui.closeScreen(); g.resume(); g.ui.toast(S.rewardGiven.replace("%i", STR.items[id].name)); g.audio.sChest(); };
    for (const [bid, id] of [["rwAmulet", "amber_amulet"], ["rwWhistle", "bone_whistle"], ["rwPick", "fossil_pickaxe"]]) { const b = s.querySelector("#" + bid); if (b) b.addEventListener("click", () => give(id)); }
  }
  // the collector's box: its ten slots, and the fossils in your pack that fit an empty one
  openBox() {
    const g = this.g, p = g.player, S = STR.skull;
    const lines = FOSSILS.map((id, i) => { const u = iconUrl(id); return `<span style="display:inline-flex;align-items:center;gap:10px;opacity:${this.boxFill[i] ? 1 : 0.45}"><img src="${u}" alt="" style="width:40px;height:40px;${this.boxFill[i] ? "" : "filter:grayscale(1) brightness(.5)"}">${this.boxFill[i] ? "&#10004;" : "&#9675;"} ${STR.items[id].name}</span>`; });   // update 82: the fossils as their icons, dark until placed
    lines.push(`<i>${S.boxCount.replace("%n", this.boxFill.filter(Boolean).length)}</i>`);
    const can = FOSSILS.filter((id, i) => !this.boxFill[i] && p.inv.has(id));
    const s = g.npcPanel(S.boxTitle, lines, can.map((id) => ["bx_" + id, S.putIn.replace("%i", STR.items[id].name)]));
    for (const id of can) { const b = s.querySelector("#bx_" + id); if (b) b.addEventListener("click", () => { if (!p.inv.has(id)) return; p.inv.removeOne(id); this.boxFill[FOSSILS.indexOf(id)] = true; g.ui.renderHotbar(p.inv); g.audio.sPickup(); g.ui.closeScreen(); g.resume(); g.ui.toast(this.boxFill.every(Boolean) ? S.boxFull : S.boxPut.replace("%i", STR.items[id].name)); }); }
  }
  // ---------------- the whistle, the amulet, the rattling chests, the night ----------------
  blowWhistle() {
    const g = this.g, p = g.player, S = STR.skull, K2 = K();
    if (!this.inside(p.pos.x, p.pos.z)) { g.ui.toast(S.whistleOutside); g.audio.sDeny(); return; }
    if (this.whistleT > 0) { g.ui.toast(S.whistleWait.replace("%n", Math.ceil(this.whistleT))); g.audio.sDeny(); return; }
    this.whistleT = K2.whistleCd;
    const x = p.pos.x - Math.sin(p.yaw) * K2.whistleAhead, z = p.pos.z - Math.cos(p.yaw) * K2.whistleAhead;
    g.audio.blip(880, 0.5, "sine", 0.35, -300); setTimeout(() => g.audio.blip(660, 0.7, "sine", 0.3, -200), 350);
    g.emitNoise(x, z, K2.whistleR); g.ui.toast(S.whistled);
  }
  amuletSave(source) {
    const g = this.g, p = g.player;
    if (this.amuletLock || !p.inv.has("amber_amulet") || !K().amuletSources.includes(source)) return false;   // a dinosaur's bite only
    this.amuletLock = true; this.amuletOpenT = 0; g.ui.toast(STR.skull.amuletSaved); g.ui.shake(1.2); return true;
  }
  chestOpened(c) {
    const g = this.g, K2 = K();
    if (Math.random() >= K2.rattleChance) return;
    g.ui.toast(STR.skull.rattle);
    for (let i = 0; i < 7; i++) setTimeout(() => { g.audio.noise(0.08, 1800 + Math.random() * 1200, 0.5, "bandpass"); g.audio.blip(160 + Math.random() * 90, 0.06, "square", 0.25, -40); }, i * 110);
    g.emitNoise(c.x, c.z, K2.rattleR);
  }
  // ---------------- every frame ----------------
  update(dt) {
    const g = this.g, p = g.player, K2 = K();
    this.t += dt;
    if (g.dayNum !== this.day) { this.day = g.dayNum; for (const s of this.stones) if (s.left <= 0 && g.dayNum > s.emptyDay) { s.left = 1; if (s.mesh && s.scale0) s.mesh.scale.copy(s.scale0); } for (const d of this.digs) d.mesh.scale.y = 1; for (const d of this.dens) if (d.taken && g.dayNum >= d.giftDay + K2.giftRefillDays) d.taken = false; }
    this.updateHolds(dt); if (this.dungeon) this.dungeon.update(dt);   /* update 93: the torches, the pickaxe's morning, the deep */
    if (this.shafts) { const k = Math.max(0, 1 - (this.w.nightK || 0) * 1.4); for (const m of this.shafts) m.visible = k > 0.05; if (this.shafts.length) this.shafts[0].material.opacity = 0.05 * k; }   /* update 89: no sun, no shafts */
    // bones and boulders beyond the fog are not drawn (the frustum alone leaves hundreds of scans in the draw list)
    this.cullT = (this.cullT || 0) - dt;
    if (this.cullT <= 0) { this.cullT = 0.3; const cam = g.camera.position, far = (g.scene.fog ? g.scene.fog.far : 400) + 20, f2 = far * far; for (const o of this.bones) if (o.mesh) o.mesh.visible = (o.x - cam.x) ** 2 + (o.z - cam.z) ** 2 < f2 + o.h * o.h; for (const o of this.rocks) if (o.mesh) o.mesh.visible = (o.x - cam.x) ** 2 + (o.z - cam.z) ** 2 < f2; }
    if (this.whistleT > 0) this.whistleT -= dt;
    // the amulet re-arms once the hunter that would have killed you has lost you (no chase within 60 m for four seconds)
    if (this.amuletLock) { const chased = g.creatures.some((c) => !c.dead && c.state === "chase" && Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) < 60) || g.wolves.some((c) => !c.dead && c.state === "chase" && Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z) < 60); this.amuletOpenT = chased ? 0 : this.amuletOpenT + dt; if (this.amuletOpenT > 4 && p.inv.has("amber_amulet")) { this.amuletLock = false; g.ui.toast(STR.skull.amuletReady); } }
    // the fires flicker
    for (const f of this.fires) { const k = 0.85 + 0.15 * Math.sin(this.t * 9 + f.x) * Math.cos(this.t * 13); f.light.intensity = 3.2 * k; for (const fl of f.flames) { fl.scale.y = 0.9 + 0.2 * Math.sin(this.t * 11 + f.z); fl.lookAt(g.camera.position.x, fl.position.y * (f.s || 1) + f.y, g.camera.position.z); } }
    // Hendrik turns to you when you are near
    if (this.hendrik) { const H = this.hendrik, d = Math.hypot(p.pos.x - H.x, p.pos.z - H.z); const want = d < 6 ? Math.atan2(p.pos.x - H.x, p.pos.z - H.z) : H.yaw0; let dy = want - H.body.rotation.y; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; H.body.rotation.y += dy * Math.min(1, dt * 4); if (H.anim) H.anim.drive("idle", 0, 1, dt); if (H.body.userData.mrig && d < 120) { let ht = want - H.body.rotation.y; while (ht > Math.PI) ht -= Math.PI * 2; while (ht < -Math.PI) ht += Math.PI * 2; driveMeshy(H.body, dt, { state: "idle", h: 1.75, headTurn: d < 6 ? ht : null, style: "busy" }); } }
    if (this.campLight) this.campLight.intensity = 0.5 + 1.6 * (g.world.nightK || 0);
    // the valley is seen further than the forest: the fog stands off while you are inside (a preset change is adopted as the new base)
    { const w = g.world; if (this.fogApplied === undefined || w.fogMult !== this.fogApplied) this.fogBase = w.fogMult; const want = this.inside(p.pos.x, p.pos.z) ? this.fogBase * K2.fogMult : this.fogBase; if (w.fogMult !== want) { w.fogMult = want; w.updateEnv && w.updateEnv(0); } this.fogApplied = want; }
    // the dens: the unfed keeper stands and growls when you walk in
    for (const d of this.dens) { if (!d.theri || d.theri.dead) continue; const inDen = Math.hypot(p.pos.x - d.x, p.pos.z - d.z) < K2.denR; d.growlT -= dt; if (inDen && !this.denFed(d) && d.theri.state !== "chase" && d.growlT <= 0) { d.growlT = 9; g.ui.toast(STR.skull.theriGrowl); g.audio.sGrowl(); } }
    // the night: Majungasaurus calls echo through the valley
    if (g.isNight) { this.howlT -= dt; if (this.howlT <= 0) { this.howlT = K2.howl[0] + g.rng() * (K2.howl[1] - K2.howl[0]); const ms = g.creatures.filter((c) => c.majunga && !c.dead); if (ms.length && (this.inside(p.pos.x, p.pos.z) || Math.hypot(p.pos.x - K2.skullCave.x, p.pos.z - K2.skullCave.z) < 500)) { const c = ms[Math.floor(g.rng() * ms.length)]; const dd = Math.hypot(c.pos.x - p.pos.x, c.pos.z - p.pos.z); g.audio.play3d("roar", Math.max(40, dd * 0.5), (c.pos.x - p.pos.x) * 0.01, 600, 0.5, 0.62); } } }
  }
  cull(cullEnt) { if (this.hendrik) cullEnt(this.hendrik.body); }

  // ---------------- the map ----------------
  // the valley's map layer is baked ONCE per kind (mini / full) into an offscreen canvas at 2 m per pixel: painting it live
  // sampled the heightfield thousands of times per minimap frame (300 ms every 120 ms = the whole game at 3 fps)
  // update 91: the layer is a RELIEF, not a white sheet with grey stripes. The heights are sampled once (4 m cells); each
  // cell is sand or rock by its height, lit from the north-west by its slope, so the ridges and the hills read as ground
  // seen from above; it is drawn smoothed, and its edge is feathered so the valley runs into the forest, the river and
  // the desert round it instead of ending on an ink line.
  paint(c, tx, ty, s, mini) {
    const B = this.bounds(), key = mini ? "mini" : "full", pad = MAP_PAD;
    this.mapCache = this.mapCache || {};
    if (!this.mapCache[key]) this.mapCache[key] = this.bakeMap(mini, pad);
    c.drawImage(this.mapCache[key], tx(B.x0 - pad), ty(B.z0 - pad), (B.x1 - B.x0 + 2 * pad) * s, (B.z1 - B.z0 + 2 * pad) * s);
    if (skullGrow() > 0 && pad === 135) { const E = this.mapExt(), k2 = key + "x"; if (!this.mapCache[k2]) this.mapCache[k2] = this.bakeMap(mini, pad, null, E); c.drawImage(this.mapCache[k2], tx(E.x0), ty(E.z0), (E.x1 - E.x0) * s, (E.z1 - E.z0) * s); }
  }
  /* update 100: the ground the valley gained (east of x = 1480 and south of z = 1480, to the new edge) has a picture of its own, in the
     same hand; the picture of the old ground is baked exactly as it was. Its mountains are the ones that stand there. */
  mapExt() { if (this._mapExt) return this._mapExt; const SQ = CFG.world.square, cx = 1480, cz = 1480;
    return (this._mapExt = { x0: 280, z0: 40, x1: 280 + 2 * Math.ceil((SQ - 280) / 2), z1: 40 + 2 * Math.ceil((SQ - 40) / 2), cx, cz, poly: (() => { const P = []; for (let x = cx; x < SQ; x += 12) P.push([x, north101(x)]); P.push([SQ, north101(SQ)], [SQ, SQ], [312, SQ], [312, 1520], [311, cz], [cx, cz]); return P; })(),   /* update 101: the sand's north line as it is drawn (not a ruler), and the river's east bank */
      hills: skullPeaks100().concat(skullLine101()).map(([x, z, ra, rw, H, an]) => [x, z, (ra + rw) * 0.36, H, an]).concat(skullHills101()) }); }
  // update 94: the valley's layer of the map, drawn from the REAL ground (the heights, sampled once on 4 m cells), so a mountain on the map
  // is a mountain in the valley and nothing else is drawn as one. v93 was pale sand with grey inked blobs and a grey band along the
  // east and south edge ("simple white with cheap gray dots", "a wall I never asked for"), and it stopped 53 m short of the world's
  // edge (a green strip). Now it runs to the edge; the mountains there are drawn as every other mountain. Baked once, then only blitted.
  mapPoly() { const SQ = CFG.world.square, b = this.bounds(), out = []; for (const [x, z] of K().poly) { if (skullGrow() > 0 && x >= b.x1 - 1 && z < b.z1 - 1) { out.push([x, z], [1480, 100], [SQ, 100]); continue; } if (skullGrow() > 0 && z >= b.z1 - 1 && x < b.x1 - 1) { out.push([312, SQ], [312, 1520], [309, 1400], [x, z]); continue; }   /* update 101: down the river's EAST bank (it ran straight to the corner, over half the river) */
    out.push([x >= b.x1 - 1 ? SQ : x, z >= b.z1 - 1 ? SQ : z]); } return out; }   /* update 100: its north-east corner follows the real line (the cliff runs on east along z = 100) */
  mapHeights(pad, W, Hc, mpp, ext) {
    if (ext) { if (this.mapHTx) return this.mapHTx; const SQ = CFG.world.square, G = 4, gx = Math.ceil(W * mpp / G) + 2, gz = Math.ceil(Hc * mpp / G) + 2, HT = new Float32Array(gx * gz);
      for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { const x = ext.x0 + i * G, z = ext.z0 + j * G; if (x > SQ || z > SQ || (x < ext.cx && z < ext.cz)) continue; HT[j * gx + i] = skullH(x, z); }
      return (this.mapHTx = { HT, gx, gz, G }); }
    if (this.mapHT) return this.mapHT;
    const S = K(), P0 = S.poly, P = this.mapPoly(), B = this.bounds(), X0 = B.x0 - pad, Z0 = B.z0 - pad, SQ = CFG.world.square, G = 4, gx = Math.ceil(W * mpp / G) + 2, gz = Math.ceil(Hc * mpp / G) + 2, HT = new Float32Array(gx * gz);
    const edge = []; for (let i = 0; i < S.edgeN + 2; i++) edge.push([P0[i], P0[i + 1]]);
    for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { const x = X0 + i * G, z = Z0 + j * G; if (x > SQ || z > SQ) continue; let h = skullH(x, z); if (h > 0 && !pointInPoly(P, x, z) && !edge.some(([p, q]) => segDist(x, z, p[0], p[1], q[0], q[1]) < 60)) h = 0; HT[j * gx + i] = h; }
    return (this.mapHT = { HT, gx, gz, G });
  }
  bakeMap(mini, pad, style, ext) {
    const S = K(), P0 = S.poly, P = ext ? ext.poly : this.mapPoly(), B = this.bounds(), mpp = 2, X0 = ext ? ext.x0 : B.x0 - pad, Z0 = ext ? ext.z0 : B.z0 - pad, PXK = ext ? "mapPXx" : "mapPX"; style = style || S.mapStyle || "atlas"; if (mini && style === "atlas") style = "relief";   /* the minimap shows 110 m: there the rock is drawn where it stands, not as a sign */
    const cv = document.createElement("canvas"); cv.width = ext ? (ext.x1 - ext.x0) / mpp : Math.ceil((B.x1 - B.x0 + 2 * pad) / mpp); cv.height = ext ? (ext.z1 - ext.z0) / mpp : Math.ceil((B.z1 - B.z0 + 2 * pad) / mpp);
    const c = cv.getContext("2d"), W = cv.width, Hc = cv.height, tx = (x) => (x - X0) / mpp, ty = (z) => (z - Z0) / mpp, k = 1 / mpp, INK = "#3a2f24";
    let seed = ext ? 100177 : 4177; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const { HT, gx, gz, G } = this.mapHeights(pad, W, Hc, mpp, ext);
    const hAt = (px, py) => { const fx = px * mpp / G, fz = py * mpp / G, i = Math.min(gx - 2, Math.max(0, Math.floor(fx))), j = Math.min(gz - 2, Math.max(0, Math.floor(fz))), u = fx - i, v = fz - j, o = j * gx + i; return (HT[o] * (1 - u) + HT[o + 1] * u) * (1 - v) + (HT[o + gx] * (1 - u) + HT[o + gx + 1] * u) * v; };
    // per pixel, once: the height, and the height with the rock's crags on it (the hills are smooth mounds: shaded as they are they read as pills)
    if (!this[PXK]) { const hsh = (i, j) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; }, vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v); return (hsh(i, j) * (1 - p) + hsh(i + 1, j) * p) * (1 - q) + (hsh(i, j + 1) * (1 - p) + hsh(i + 1, j + 1) * p) * q; };
      const HH = new Float32Array(W * Hc), HS = new Float32Array(W * Hc); for (let y = 0; y < Hc; y++) for (let x = 0; x < W; x++) { const h = hAt(x, y), o = y * W + x; HH[o] = h; if (h > 0.5) { const n = vn(x / 10, y / 10) * 0.55 + vn(x / 4.3, y / 4.3) * 0.3 + vn(x / 2.1, y / 2.1) * 0.15; HS[o] = h + (1 - Math.abs(2 * n - 1)) * 9 * Math.min(1, h / 7); } else HS[o] = h; }
      this[PXK] = { HH, HS }; }
    const { HH, HS } = this[PXK];
    // the ground: pale ash sand, uneven, with the wind's marks on it
    c.save(); c.beginPath(); P.forEach(([x, z], i) => i ? c.lineTo(tx(x), ty(z)) : c.moveTo(tx(x), ty(z))); c.closePath(); c.clip();
    c.fillStyle = mini ? "rgba(214,203,172,.94)" : "#d6cbac"; c.fillRect(0, 0, W, Hc);
    /* update 100: the new ground's picture first lays down the old picture's own clouds (the same dice, the same places), so a cloud that
       the old picture cuts off at its edge runs on here; its own clouds keep clear of that edge. No line shows where the two meet. */
    if (ext) { let s0 = 4177; const r0 = () => (s0 = (s0 * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, Wo = Math.ceil((B.x1 - B.x0 + 2 * pad) / mpp), Ho = Math.ceil((B.z1 - B.z0 + 2 * pad) / mpp), ox = (B.x0 - pad - X0) / mpp, oy = (B.z0 - pad - Z0) / mpp;
      for (let n = 0; n < 70; n++) { const x = r0() * Wo + ox, y = r0() * Ho + oy, r = 26 + r0() * 80, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, r0() < 0.55 ? "rgba(150,128,88,.26)" : "rgba(244,236,212,.3)"); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); } }
    for (let n = 0; n < (ext ? 82 : 70); n++) { const x = rnd() * W, y = rnd() * Hc, r = 26 + rnd() * 80, lite = rnd() >= 0.55; if (ext && x - r < (ext.cx - X0) / mpp + 2 && y - r < (ext.cz - Z0) / mpp + 2) continue; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, lite ? "rgba(244,236,212,.3)" : "rgba(150,128,88,.26)"); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
    c.strokeStyle = "rgba(108,90,60,.55)"; c.lineWidth = 1.1; c.lineCap = "round";
    for (let n = 0; n < (ext ? 610 : 520); n++) { const x = rnd() * W, y = rnd() * Hc, l = 3 + rnd() * 4.5; if (HH[(y | 0) * W + (x | 0)] > 0.8) continue; c.beginPath(); c.arc(x, y, l, 0.12 * Math.PI, 0.88 * Math.PI); c.stroke(); if (rnd() < 0.45) { c.beginPath(); c.arc(x + l * 1.5, y + 2.5, l * 0.7, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); } }
    c.restore();
    const iso = (lv) => { c.beginPath(); for (let j = 0; j < gz - 1; j++) for (let i = 0; i < gx - 1; i++) { const o = j * gx + i, p0 = HT[o], p1 = HT[o + 1], p2 = HT[o + gx + 1], p3 = HT[o + gx], m = (p0 > lv ? 1 : 0) | (p1 > lv ? 2 : 0) | (p2 > lv ? 4 : 0) | (p3 > lv ? 8 : 0); if (!m || m === 15) continue;
        const T = (p, q) => (lv - p) / (q - p), e = [[i + T(p0, p1), j], [i + 1, j + T(p1, p2)], [i + T(p3, p2), j + 1], [i, j + T(p0, p3)]];
        for (const [p, q] of [[], [[3, 0]], [[0, 1]], [[3, 1]], [[1, 2]], [[3, 0], [1, 2]], [[0, 2]], [[3, 2]], [[2, 3]], [[2, 0]], [[0, 1], [2, 3]], [[2, 1]], [[1, 3]], [[1, 0]], [[0, 3]], []][m]) { c.moveTo(e[p][0] * G / mpp, e[p][1] * G / mpp); c.lineTo(e[q][0] * G / mpp, e[q][1] * G / mpp); } } };
    // the rock, lit from the north-west: its colour by its height, its faces by their slope, and its shadow on the sand beside it
    const relief = (pal, soft) => { const im = c.getImageData(0, 0, W, Hc), d = im.data, mix = (o, r, g, b, a) => { const a0 = d[o + 3] / 255; if (a0 < 0.02) a = 1; d[o] = r * a + d[o] * (1 - a); d[o + 1] = g * a + d[o + 1] * (1 - a); d[o + 2] = b * a + d[o + 2] * (1 - a); d[o + 3] = 255; };
      for (let y = 8; y < Hc - 1; y++) for (let x = 8; x < W - 1; x++) { const o = y * W + x, h = HH[o], q = o * 4;
        if (h < 1.5) { if (!d[q + 3]) continue; const sh = Math.min(1, Math.max(0, HH[o - 3 - 3 * W] - h) / 24 + Math.max(0, HH[o - 7 - 7 * W] - h) / 60); if (sh > 0.03) { const f = 1 - 0.4 * sh * (soft ? 0.6 : 1); d[q] *= f; d[q + 1] *= f; d[q + 2] *= f * 0.97; } continue; }
        const ex = (HS[o + 1] - HS[o - 1]) / (2 * mpp), ey = (HS[o + W] - HS[o - W]) / (2 * mpp), t = ((0.62 * ex + 0.62 * ey + 0.48) / Math.sqrt(ex * ex + ey * ey + 1) - 0.48) * 1.75, u = Math.min(1, h / 40);
        let r = pal.low[0] + (pal.high[0] - pal.low[0]) * u, g = pal.low[1] + (pal.high[1] - pal.low[1]) * u, b = pal.low[2] + (pal.high[2] - pal.low[2]) * u; const tt = Math.min(1, Math.abs(t)), to = t > 0 ? pal.lit : pal.dark;
        r += (to[0] - r) * tt; g += (to[1] - g) * tt; b += (to[2] - b) * tt; mix(q, r, g, b, Math.min(1, (h - 1.5) / 2) * (soft ? 0.55 : 1)); }
      c.putImageData(im, 0, 0); };
    // a mountain as a map draws one: a lit face, a face in shadow, a spine down between them, and the ink along its top
    const mount = (px, py, w, hg) => { const j = () => rnd() - 0.5, ax = px + j() * w * 0.3, ay = py - hg, L = [px - w, py], R = [px + w * 0.96, py], l1 = [px - w * 0.62 + j() * w * 0.12, py - hg * 0.36 + j() * hg * 0.08], l2 = [px - w * 0.3 + j() * w * 0.1, py - hg * 0.74 + j() * hg * 0.08], r1 = [ax + w * 0.26, ay + hg * 0.3], r2 = [ax + w * 0.4, ay + hg * 0.24 + j() * hg * 0.05], r3 = [px + w * 0.7 + j() * w * 0.1, py - hg * 0.3], s1 = [ax + w * 0.12, ay + hg * 0.36], s2 = [ax - w * 0.05, ay + hg * 0.66], s3 = [ax + w * 0.14, py + w * 0.04];
      const path = (pts, close) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); if (close) c.closePath(); };
      c.fillStyle = "rgba(70,52,32,.22)"; c.beginPath(); c.ellipse(px + w * 0.2, py + w * 0.02, w * 1.12, w * 0.2, 0, 0, 6.3); c.fill();
      path([L, l1, l2, [ax, ay], s1, s2, s3], true); c.fillStyle = "#ece2c8"; c.fill();
      path([[ax, ay], r1, r2, r3, R, s3, s2, s1], true); c.fillStyle = "#93806a"; c.fill();
      c.strokeStyle = "rgba(58,47,36,.6)"; c.lineWidth = 0.9; for (let q = 0; q < 4; q++) { const t = 0.2 + q * 0.2, bx = ax + (R[0] - ax) * t, by = ay + (R[1] - ay) * t; c.beginPath(); c.moveTo(bx - w * 0.03, by + hg * 0.07); c.lineTo(bx - w * 0.2 * (1 - t * 0.5), by + hg * 0.3 * (1 - t * 0.35)); c.stroke(); }
      c.strokeStyle = INK; c.lineJoin = "round"; c.lineCap = "round"; c.lineWidth = 1.7; path([L, l1, l2, [ax, ay], r1, r2, r3, R]); c.stroke();
      c.lineWidth = 1; path([[ax, ay], s1, s2, s3]); c.stroke(); };
    /* the user chose this hand (4 Dec 2026) out of three real renders: drawn mountains on the big map, the rock as it stands on the minimap */
    const signs = (f) => { const syms = [], add = (x, z, w, hg) => { const px = tx(x), py = ty(z); if (px < 1 || py < 1 || px > W - 2 || py > Hc - 2 || HH[(py | 0) * W + (px | 0)] < 5) return; syms.push([px, py + w * 0.4, w * f, hg * f]); };
      for (const [hx, hz, r, h, a] of (ext ? ext.hills : skullHills())) { const w = r * k * 1.12; add(hx, hz, w, w * (0.85 + h / 55 * 0.7)); if (r > 33) for (const s3 of [-1, 1]) add(hx + Math.cos(a) * r * 0.75 * s3, hz + Math.sin(a) * r * 0.75 * s3 + 4, w * 0.6, w * 0.6); }
      const along = (pts, step, w, hk, jit, off = 0) => { for (let i = 0; i + 1 < pts.length; i++) { const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / L, nz = (x1 - x0) / L; for (let d = step * 0.5; d < L; d += step) { const j = (rnd() - 0.5) * jit + off, ww = w * (0.8 + rnd() * 0.45); add(x0 + (x1 - x0) * d / L + nx * j, z0 + (z1 - z0) * d / L + nz * j, ww, ww * hk); } } };
      if (!ext) for (const line of S.ridges) along(line, 27, 11.5, 1.15, 8);   /* update 101: the line along z = 100 is separate mountains now (they are in ext.hills) */
      if (!ext) for (const [hx, hz, r, h] of skullHills101()) { const w = r * k * 1.12; add(hx, hz, w, w * (0.85 + h / 55 * 0.7)); }   /* the new hills that stand on the old picture's ground */
      if (!ext) { const edge = []; for (let i = 0; i <= S.edgeN; i++) edge.push(P0[i]); along(edge, 30, 12.5, 1.2, 8); }
      if (S.edgeWall && !ext) { const wall = []; for (let i = S.edgeN; i <= S.edgeN + 2; i++) wall.push(P0[i]); along(wall, 46, 21, 1.45, 10, -6); along(wall, 40, 13.5, 1.2, 10, -34); }
      syms.sort((p, q) => p[1] - q[1]); for (const m of syms) mount(m[0], m[1], m[2], m[3]); };
    const ROCK = { low: [128, 108, 84], high: [176, 158, 130], lit: [243, 233, 208], dark: mini ? [96, 78, 60] : [62, 48, 38] };
    if (style === "relief") { relief(ROCK); iso(1.8); c.strokeStyle = "rgba(48,38,28,.8)"; c.lineWidth = mini ? 1 : 1.5; c.lineJoin = "round"; c.stroke(); }
    else { relief({ low: [176, 160, 128], high: [190, 174, 142], lit: [214, 201, 170], dark: [140, 122, 94] }, true); signs(1); }
    // the giants' bones: pale marks (the great ribcages as ribs)
    if (!mini) for (const o of this.bones || []) { if (!pointInPoly(P, o.x, o.z)) continue; const px = tx(o.x), py = ty(o.z); if (HH[(py | 0) * W + (px | 0)] > 6) continue; c.strokeStyle = "rgba(58,47,36,.75)"; c.fillStyle = "#f6f1e4";
      if (o.h >= 20 && o.kind === "sv_ribcage") { c.lineCap = "round"; for (const [lw, col] of [[3.4, "rgba(58,47,36,.8)"], [1.9, "#f6f1e4"]]) { c.strokeStyle = col; c.lineWidth = lw; for (let i = -2; i <= 2; i++) { c.beginPath(); c.arc(px + i * 4, py + 2, 5.5 - Math.abs(i) * 0.6, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); } } }
      else { c.lineWidth = 0.8; c.beginPath(); c.arc(px, py, o.h < 5 ? 1.1 : Math.min(2.8, 1.4 + o.h * 0.05), 0, 6.3); c.fill(); if (o.h >= 5) c.stroke(); } }
    return cv;
  }
  paintGlyphs(c, tx, ty, s, disc) {
    const S = K(), bone = "#efe9da", ink = "#3a3430";
    const skull = (x, z, r) => { c.fillStyle = bone; c.strokeStyle = ink; c.lineWidth = 1.2; c.beginPath(); c.arc(tx(x), ty(z) - r * 0.2, r, 0, Math.PI * 2); c.fill(); c.stroke(); c.fillStyle = ink; c.beginPath(); c.arc(tx(x) - r * 0.4, ty(z) - r * 0.3, r * 0.22, 0, Math.PI * 2); c.arc(tx(x) + r * 0.4, ty(z) - r * 0.3, r * 0.22, 0, Math.PI * 2); c.fill(); c.fillStyle = bone; c.fillRect(tx(x) - r * 0.5, ty(z) + r * 0.5, r, r * 0.5); c.strokeRect(tx(x) - r * 0.5, ty(z) + r * 0.5, r, r * 0.5); };
    if (disc.has("skullcave")) skull(S.skullCave.x, S.skullCave.z, Math.max(5, 22 * s));
    if (disc.has("skullvalley")) { const R = S.ribcage; c.strokeStyle = bone; c.lineWidth = Math.max(1.5, 3 * s); for (let i = -2; i <= 2; i++) { c.beginPath(); c.arc(tx(R.x + i * 7), ty(R.z), Math.max(3, 10 * s), Math.PI, Math.PI * 2); c.stroke(); } const Sp = S.spine; for (let i = -4; i <= 4; i++) { c.fillStyle = bone; c.beginPath(); c.arc(tx(Sp.x + i * 8), ty(Sp.z - i * 3), Math.max(1.5, 3 * s), 0, Math.PI * 2); c.fill(); } }
    if (disc.has("hendrik")) { const C = S.camp; c.fillStyle = "#c8793a"; c.strokeStyle = ink; c.lineWidth = 1; c.beginPath(); c.moveTo(tx(C.x), ty(C.z) - 8 * Math.max(0.5, s * 1.4)); c.lineTo(tx(C.x) - 8, ty(C.z) + 5); c.lineTo(tx(C.x) + 8, ty(C.z) + 5); c.closePath(); c.fill(); c.stroke(); }
  }
}
