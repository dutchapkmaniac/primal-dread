import * as THREE from "three";
import { lakeOutline, cityWorld as etWorld } from "./eternius_frame.js?v=108";   // update 40: the grass has a hole under the castle lake
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CFG } from "./config.js?v=108";
import { Desert } from "./desert.js?v=108";   // update 36
import { buildFarm, farmCands, farmSurface, inFarm } from "./farm.js?v=108";

// World geometry, colliders, zones and day/night environment.
// North = -Z. Three-floor roman ruin at the origin; a winding sandy path
// disappears into a dense forest and eventually finds the tree hut.

const V = { x: 0, z: 0 };
// update 99: one light preset leaning toward another (kept objects: updateEnv runs every step)
const _eA = new THREE.Color(), _eB = new THREE.Color();
function mixEnv(out, a, b, t) { for (const k of ["sky", "fog", "hemiSky", "hemiGnd", "sun"]) (out[k] ||= new THREE.Color()).copy(_eA.set(a[k])).lerp(_eB.set(b[k]), t); for (const k of ["fogNear", "fogFar", "hemi", "sunI"]) out[k] = a[k] + (b[k] - a[k]) * t; return out; }

import { makeHills } from "./forest.js?v=108";
import { pointInPoly, hiddenPathDist } from "./hidden.js?v=108";   // update 75   // update 69: the forest's mild hills
import { skullInside, skullH, skullCell, skullGround, skullDrawn, skullDrawn100, inSkullExt } from "./skull_shape.js?v=108";   // update 81: Skull Valley's floor and cliffs
import { swampOn, swampCell, swampCellAt, swampGround, swampDepth, swampMud, inSwamp, inStillPond } from "./swamp_shape.js?v=108";   // update 99: the Tethys Swamp
import { highOn, highCell, highCellAt, highGround, inHighland } from "./highland_zone.js?v=108";   // update 104: the green mountains

export class World {
  constructor(scene, assets, rng) {
    this.scene = scene;
    this.assets = assets;
    this.rng = rng;
    this.boxes = [];
    // update 32: live bodies — an animal you can walk into. Static boxes cannot
    // express these because they move every frame; whoever owns the creature
    // refills this list per frame and `collide` turns the player aside on it.
    this.softBodies = [];
    this.treeGrid = new Map();
    this.windows = [];    // {x,z,nx,nz,y} — holes the T-Rex can reach (floors 1-2)
    this.chests = [];
    this.hill = makeHills(this);   // update 69: the forest's hills (mild, masked to zero at the temple, paths and every landmark)
    this.floorRects = [];   // update 71: the forest-floor patches are rectangles the hill ground is painted brown in, not meshes of their own
    this.apples = [];
    this.beds = [];
    this.twigs = [];      // {x,z,rearm} — crack loudly when stepped on
    this.stove = null;    // hut kitchen (cooks everything)
    this.campfire = null; // ruin campfire (meat only)
    this.craftTable = null;
    this.storageChest = null;
    this.bill = null;     // the farmer's spot in the hut
    this.occluders = [];  // boulders + thick trees — break the T-Rex's line of sight
    this.desert = new Desert(this);   // update 36: the river's course and the desert's region tests
    this.lights = {};
    // path segments for distance queries
    this.pathSegs = [];
    const P = CFG.world.pathPoints;
    for (let i = 0; i < P.length - 1; i++) this.pathSegs.push([P[i], P[i + 1]]);
    this.build();
  }

  // ---------- helpers ----------
  addBox(minX, maxX, minY, maxY, minZ, maxZ) {
    this.boxes.push({ minX, maxX, minY, maxY, minZ, maxZ });
  }
  gridKey(x, z) { return `${Math.floor(x / 8)},${Math.floor(z / 8)}`; }
  addTree(x, z, r, tag = null, y0, y1) {   // update 42: `tag` marks a collider that is NOT a tree (nobody chops an Eternial); update 51: y0..y1 — the collider only counts at that height (floor -1)
    const k = this.gridKey(x, z);
    if (!this.treeGrid.has(k)) this.treeGrid.set(k, []);
    this.treeGrid.get(k).push({ x, z, r, tag, y0, y1 });
  }
  /* update 94: a collider without a height range blocks at EVERY height. Bones and boulders lying on the mountain 40-50 m over the
     Bone Mentor's tunnel (and over the rooms and the cave under the Great Skull) stopped you down inside them: "invisible objects".
     under(x, z, r) gives the floor of a hollow under that point, or null; what stands on ground far above it gets its own height. */
  liftSurfaceColliders(under) { let n = 0; for (const arr of this.treeGrid.values()) for (const t of arr) { if (t.y0 !== undefined) continue; const f = under(t.x, t.z, t.r); if (f === null || f === undefined) continue; const s = this.groundHeight(t.x, t.z, 999); if (s > f + 9) { t.y0 = s - 4; t.y1 = s + 80; n++; } } return n; }
  treesNear(x, z) {
    const out = [];
    const cx = Math.floor(x / 8), cz = Math.floor(z / 8);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const arr = this.treeGrid.get(`${cx + i},${cz + j}`);
      if (arr) out.push(...arr);
    }
    return out;
  }

  distToPath(x, z) {
    let best = 1e9;
    for (const [[ax, az], [bx, bz]] of this.pathSegs) {
      const dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
      if (d < best) best = d;
    }
    return best;
  }

  inRuin(x, z) {
    const R = CFG.ruin;
    return x > -R.halfX + 0.3 && x < R.halfX - 0.3 && z > -R.halfZ + 0.3 && z < R.halfZ - 0.3;
  }
  inAlcove(x, z, y = 0) {
    const A = CFG.ruin.alcove;
    return y < 3.2 && x > A.x0 && x < A.x1 && z > A.z0 && z < A.z1;
  }
  onHut(x, z, y) {
    const [hx, hz] = CFG.world.hutPos;
    return y > 1.8 && x > hx - 4.7 && x < hx + 4.7 && z > hz - 3.7 && z < hz + 3.7;
  }
  inPen(x, z) {
    const [hx, hz] = CFG.world.hutPos;
    const P = CFG.pen;
    return x > hx + P.x0 && x < hx + P.x1 && z > hz + P.z0 && z < hz + P.z1;
  }
  // safe AND unseen: the entire ground floor of the ruin (the only place a
  // T-Rex cannot see you), the hut platform, or anywhere inside the lighthouse.
  isSafe(x, z, y) {
    if (this.inRuin(x, z) && y < 3.2) return true;
    if (this.inLighthouse(x, z)) return true;
    if (this.inContainer(x, z)) return true;
    if (this.inRuinsHouse(x, z) || this.inChurch(x, z)) return true;
    if (this.inJabbHut(x, z)) return true;   // the dwarf's walls hold
    if (inFarm(x, z)) return true;           // update 29: the whole farm compound
    if (this.desert.inTentZone(x, z)) return true;   // update 36: Idris's tent
    if (CFG.witchHut && Math.hypot(x - CFG.witchHut.x, z - CFG.witchHut.z) < CFG.witchHut.size / 2 + 3.2) return true;   // update 70: the witch's hut and its doorstep
    if (this.hiddenZone && this.hiddenZone.active && this.hiddenZone.inside(x, z)) return true;   // update 75: the hidden night keeps every beast out
    if (this.city && this.city.isSafe(x, z, y)) return true;   // update 39: the city's walls (not the chained beast's reach)
    if (this.skullZone && this.skullZone.isSafe(x, z, y)) return true;   // update 81: Hendrik's tent, the eye-socket shelter, a fed den
    if (this.swampZone && this.swampZone.isSafe(x, z, y)) return true;   // update 99: the lab under its hill
    if (this.highZone && this.highZone.isSafe(x, z, y)) return true;   // update 104: Sanne's camp
    return this.onHut(x, z, y);
  }
  inFarm(x, z) { return inFarm(x, z); }
  inJabbHut(x, z) {
    const J = this.jabbHutRect;
    return !!J && x > J.x0 && x < J.x1 && z > J.z0 && z < J.z1;
  }
  // inside the wolf dungeon? Point-in-tunnel (near the spine polyline) or
  // point-in-chamber, computed in the dungeon's own diagonal frame.
  inDungeon(x, z) {
    const D = this.dungeon;
    if (!D) return false;
    const rx = x - D.ent.x, rz = z - D.ent.z;
    const s = rx * D.ux + rz * D.uz;
    const t = rx * D.vx + rz * D.vz;
    const send = D.sanctum ? D.sanctum.s1 : D.chamber.s1;
    if (s < -1.2 || s > send + 1) return false;
    if (s > D.chamber.s0 && s < D.chamber.s1 && Math.abs(t) < D.chamber.t) return true;
    if (D.ante && s > D.ante.s0 && s < D.ante.s1 && Math.abs(t) < D.ante.t) return true;
    // update 28: the exit passage out of the grand hall, and the statue
    // sanctum at the very end of the dungeon
    if (D.corr && s >= D.corr.s0 && s <= D.corr.s1 && Math.abs(t) < D.corr.hw + 0.8) return true;
    if (D.sanctum && s > D.sanctum.s0 && s < D.sanctum.s1 && Math.abs(t) < D.sanctum.t) return true;
    const lim = (D.hw + 0.8) * (D.hw + 0.8);
    for (let i = 0; i < D.spine.length - 1; i++) {
      const [a0, b0] = D.spine[i], [a1, b1] = D.spine[i + 1];
      const dx = a1 - a0, dz = b1 - b0;
      const len2 = dx * dx + dz * dz;
      let k = ((s - a0) * dx + (t - b0) * dz) / len2;
      k = Math.max(0, Math.min(1, k));
      const px = a0 + dx * k - s, pz = b0 + dz * k - t;
      if (px * px + pz * pz < lim) return true;
    }
    return false;
  }
  // floor two: inside, visible, and within reach of a neck through a hole
  inReachableInterior(x, z, y) {
    return this.inRuin(x, z) && y >= 3.2 && y <= 6.9;
  }
  // line of sight blocked by a boulder or thick tree?
  losBlocked(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const len2 = dx * dx + dz * dz;
    if (len2 < 1) return false;
    for (const o of this.occluders) {
      const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.z - az) * dz) / len2));
      const d = Math.hypot(o.x - (ax + dx * t), o.z - (az + dz * t));
      if (d < o.r && t > 0.02 && t < 0.98) return true;
    }
    return false;
  }

  // what the player is standing on — drives footstep sound
  surfaceAt(x, z, y) {
    if (this.inContainer(x, z)) return "metal";
    if (this.highZone) { const hs = this.highZone.surface(x, z, y); if (hs) return hs; }   // update 104: the mountain lake and stream, the rock
    if (swampOn() && swampCellAt(x, z)) { const sf = this.swampSurface && this.swampSurface(x, z, y); if (sf) return sf; if (swampDepth(x, z) > 0.03 && y < CFG.swamp.waterY + 0.05) return "water"; if (swampMud(x, z) > 0.3) return "mud"; }   // update 99: the swamp's water, banks, walkways and the lab           // update 28: steel rings like steel
    const fs = farmSurface(x, z, y);                      // update 29: the farmhouse floors and the terrace
    if (fs) return fs;
    if (this.inRuin(x, z) || this.inLighthouse(x, z)) return "stone";
    if (this.inRuinsHouse(x, z) || this.inChurch(x, z)) return "stone";
    if (this.onHut(x, z, y) || this.inJabbHut(x, z)) return "wood";  // both huts are planks
    // update 28: the mountain — and the dungeon bored into it — is bare rock
    if (this.dungeon && this.inDungeon(x, z) && y < this.dungeon.y + 7) return "rock";
    if (this.desert.inDesert(x, z) && !this.desert.bridgeAt(x, z)) return "sand";   // update 36
    if (this.desert.bridgeAt(x, z)) return "wood";
    const pen = this.lakePenetration(x, z);
    if (pen > 0 && y < 1) return "water";
    if (pen > -CFG.lake.beach && y < 1) return "sand";
    if (this.distToPath(x, z) < 2.6) return "sand";
    if (this.inMountain(x, z) && this.mountainH(x, z) > 0.3) return "rock";
    return "grass";
  }

  // walkable height with multi-floor support: highest candidate ≤ y + step
  groundHeight(x, z, y = 0) {
    // the dungeon floor overrides the mountain body it tunnels through —
    // without this the wall's rock height would swallow anyone inside.
    // Only near floor level (or for spawn snaps probing from 999): someone
    // standing on the rock ABOVE the tunnels must not fall through.
    if (this.dungeon && this.inDungeon(x, z) &&
        (y < this.dungeon.y + 7 || y > 900)) return this.dungeon.y;
    // update 37: the temple's cellar — its stairs (dropping westward) and its floor
    {
      const B = CFG.portals.basement, S = B.stairs;
      if (x > S.x0 - 0.3 && x < S.x1 + 0.3 && z > S.z0 && z < S.z1 && y < 1.0) return B.y * Math.min(1, Math.max(0, (x - S.x0) / (S.x1 - S.x0)));   // update 38: drops eastward
      if (x > B.x0 && x < B.x1 && z > B.z0 && z < B.z1 && y < -0.5) return B.y;
    }
    // update 39: Eternius City — its floors override everything (the cavern under the mountain, the courtyard, the bridge)
    if (this.city) { const cy = this.city.floorH(x, z, y); if (cy !== null && cy !== undefined) return cy; }
    if (this.highFloor) { const hf = this.highFloor(x, z, y); if (hf !== null && hf !== undefined) return hf; }   /* update 108: the Weather Lab's rooms under the mountain, while you are down in them */
    // update 70: the mountain's 0 outside its foot is not a floor (it kept every dip of the hills at sea level: you walked on air
    // over a hollow); the hill's own height, up or down, is the forest's ground
    const hi = highOn() && highCellAt(x, z);   /* update 104: in the green mountains their ground IS the ground, whatever height you ask from (there is nothing under it) */
    const mh = this.mountainH(x, z), hh = this.hill ? (hi ? highGround(x, z) : swampOn() && swampCellAt(x, z) ? swampGround(x, z) : this.hill.h(x, z)) : 0, cands = mh !== 0 ? [mh] : [];   /* update 99: the swamp's ground REPLACES the forest's under it (its beds lie lower; a lower candidate would never win) */
    if (this.hill) cands.push(hh);   // update 69
    if (this.hiddenFloor) { const hf = this.hiddenFloor(x, z, y); if (hf !== null && hf !== undefined) cands.push(hf); }   // update 75: the bridge over the hidden lake
    if (this.city) { const cm = this.city.mountainH(x, z); if (cm !== 0) cands.push(cm); }   // update 39: the city's mountain (update 70: its 0 outside is no floor either)
    if (this.city && this.city.summit) this.city.stairCands(x, z, y, cands);   // update 103: the summit stair and the crown deck
    this.desert.groundCand(x, z, cands);   // update 36: dunes, the oasis, the bridge decks
    if (this.highDeck) { const hd = this.highDeck(x, z, y); if (hd !== null) cands.push(hd); }   // update 106: the rope bridge over the mountain lake, and its island
    { if (skullCell(Math.floor(x / this.hill.G), Math.floor(z / this.hill.G), this.hill.G)) { const sg = skullGround(x, z, this.hill.G, this.hill.at); if (sg > 0.02 || (sg > hh + 0.02 && (x > CFG.world.sq99 || z > CFG.world.sq99))) cands.push(sg); /* update 100: also at a mountain's foot in a hollow of the new ground - the drawn sand, not the hollow under it */ if (this.skullTop) { const tt = this.skullTop(x, z); if (tt !== null) cands.push(tt); } } if (this.skullFloor) { const sf = this.skullFloor(x, z, y); if (sf !== null && sf !== undefined) return sf; if (this.skullRoof) { const rf = this.skullRoof(x, z, y); if (rf !== null) cands.push(rf); } }   /* update 91: a dungeon floor overrides the mountain it lies under; update 94: the skull's own crown is ground (you sank 2 m into it) */ if (this.boneFloor) { const bf = this.boneFloor(x, z, y); if (bf !== null && bf !== undefined) return bf; } }   // update 81: the valley's cliffs, the way up to the eye; update 82: the Bone Mentor's tunnel; update 85: the tunnel's floor OVERRIDES the plain above it (as a candidate the plain's 0 won and held you at the roof)
    if (this.swampFloor && swampOn()) { const sf = this.swampFloor(x, z, y, cands); if (sf !== null && sf !== undefined) return sf; }   // update 99: the lab's floor overrides the hill over it; walkways and docks are candidates
    // the treetop perch (update 27): while climbing, the crown holds you
    if (this.climbSpot && Math.abs(x - this.climbSpot.x) < 1.3
        && Math.abs(z - this.climbSpot.z) < 1.3 && y > this.climbSpot.y - 2) {
      cands.push(this.climbSpot.y);
    }
    const R = CFG.ruin;
    const [hx, hz] = CFG.world.hutPos;
    // update 29: the farmhouse floors, stairs, porch and balconies
    farmCands(x, z, cands);
    // hut platform + ramp
    if (x > hx - 4.5 && x < hx + 4.5 && z > hz - 3.5 && z < hz + 3.5) cands.push(2.2);
    const rz0 = hz + 3.5, rz1 = hz + 10.5;
    if (Math.abs(x - hx) < 1.2 && z >= rz0 && z <= rz1) cands.push(2.2 * (rz1 - z) / (rz1 - rz0));
    // ruin staircase (south-west room, ground -> floor2, rising westward)
    if (x > -8.3 && x < -0.6 && z > 4.6 && z < 6.95) {
      const t = (-0.6 - x) / 7.7;
      cands.push(R.floor2 * Math.min(1, Math.max(0, t)));
    }
    // (the old ramp to the roof is gone — only ground + first floor exist)
    // lighthouse: ground floor, helix stair (multi-revolution candidates), top deck
    const L = CFG.lighthouse;
    const ldx = x - L.x, ldz = z - L.z, ldd = Math.hypot(ldx, ldz);
    if (ldd < L.r - 0.8) {
      const k = L.top / L.revs;
      let ang = Math.atan2(ldx, ldz); // 0 at the door (+z side), winding up
      while (ang < 0) ang += Math.PI * 2;
      for (let n = 0; n <= L.revs; n++) {
        const h = Math.ceil((ang + Math.PI * 2 * n) / (Math.PI * 2 / 20) - 1e-6) * (k / 20);   // update 80: the treads are steps, not a ramp
        // the stair head is clamped flush so the hatch drop is one small step
        if (h <= L.top + 0.4 && ldd > 1.0) cands.push(Math.min(h, L.top));
      }
      // round top deck. The deck only carries you when you are AT deck level —
      // while you are below it on the stairs it must never yank you up through
      // the floor. The open hatch is a hole from both sides: step in from the
      // deck and you drop onto the stair head; climb the stairs and you rise
      // out through it.
      if (ldd < 4.0) {
        const inHatch = ldx > -0.78 && ldx < 0.78 && ldz > 1.25 && ldz < 2.78;
        const hatchOpen = this.lhHatch && this.lhHatch.open;
        if (!(inHatch && hatchOpen) && y >= L.top - 0.05) cands.push(L.top + 0.14);
      }
    }
    // the nest: climb the woven rim, drop into the bowl where the eggs lie
    const NE = CFG.nest;
    const nd = Math.hypot(x - NE.x, z - NE.z);
    if (nd < NE.r + 0.6) { const s0 = this.nestSoil(); cands.push(s0 + (nd > NE.r * 0.7 ? 0.32 : 0.08)); }   // update 98: the nest sits ON the soil now (it hung 0.3 m up), so its rim and bowl are 0.3 lower
    // floor-2 plate (minus atrium and the two ramp wells)
    if (this.inRuin(x, z)) {
      const A = R.atrium;
      const overAtrium = x > A.x0 && x < A.x1 && z > A.z0 && z < A.z1;
      const overStairs = x > -8.4 && x < -0.6 && z > 4.6;   // south-west stairwell
      if (!overAtrium && !overStairs) cands.push(R.floor2);
      // the roof is not walkable — floors stop at the first floor
    }
    let best = this.desert.baseH(x, z);   // update 39: the sand is GROUND — never a ceiling you walk under
    if (this.hill && (hh < best || hi)) best = hh;   // update 70: a hollow of the hills is lower ground, not a hole
    for (const c of cands) if (c <= y + 0.7 && c > best) best = c;
    return best;
  }

  // update 38: a random forest spot outside the old circle (the frontier), for the extra hunters
  randomOutsideForest(rng, minR) {
    const sq = CFG.world.laySquare - 40;
    for (let i = 0; i < 4000; i++) {
      const x = (rng() * 2 - 1) * sq, z = (rng() * 2 - 1) * sq;
      const r = Math.hypot(x, z);
      if (r < minR) continue;
      if (this.inMountain(x, z) || this.inNewLandmark(x, z, 20)) continue;
      if (this.desert.inDesert(x, z) || this.desert.riverDist(x, z) < 40) continue;
      if (Math.hypot(x - CFG.lake.x, z - CFG.lake.z) < CFG.lake.r + 30) continue;
      return [x, z];
    }
    return [sq * 0.7, 0];
  }

  // update 95: where a T-Rex may stand - the WHOLE forest, one rule for all thirty (the user: "equal chance anywhere").
  // The seven of the old map chose targets by angle and radius round the temple, which packs them at the centre.
  huntGround(x, z) {
    if (Math.max(Math.abs(x), Math.abs(z)) > CFG.world.square - 40) return false;
    if (this.inMountain(x, z) || this.inNewLandmark(x, z, 20)) return false;
    if (this.desert.inDesert(x, z) || this.desert.riverDist(x, z) < 40) return false;
    if (Math.hypot(x - CFG.lake.x, z - CFG.lake.z) < CFG.lake.r + 30) return false;
    return true;
  }
  randomHuntGround(rng, keepFrom, keepR = 0, edge = 0) {   /* update 100: edge - the square the dice are scaled to (the births keep the one they were rolled in) */
    const sq = (edge || CFG.world.square) - 40;
    for (let i = 0; i < 4000; i++) { const x = (rng() * 2 - 1) * sq, z = (rng() * 2 - 1) * sq; if (!this.huntGround(x, z)) continue; if (keepFrom && Math.hypot(x - keepFrom[0], z - keepFrom[1]) < keepR) continue; return [x, z]; }
    return [sq * 0.7, 0];
  }
  // the next leg of a wander: any allowed spot within R of where it stands, every spot as likely as another (a walk like this
  // spreads the hunters evenly over the ground; targets drawn from the whole map would crowd them toward its middle)
  randomHuntNear(rng, x, z, R) {
    for (let i = 0; i < 30; i++) { const a = rng() * Math.PI * 2, d = R * Math.sqrt(rng()), tx = x + Math.cos(a) * d, tz = z + Math.sin(a) * d; if (d > 25 && this.huntGround(tx, tz)) return [tx, tz]; }
    return null;
  }

  // ---------- construction ----------
  build() {
    const A = this.assets;
    const tex = (bank, id, rx, ry) => {
      const t = bank[id];
      if (!t) return null;
      const m = t.clone();
      m.wrapS = m.wrapT = THREE.RepeatWrapping;
      m.repeat.set(rx, ry);
      m.needsUpdate = true;
      return m;
    };
    this.mat = (id, rx, ry, fallback) => new THREE.MeshStandardMaterial({
      map: tex(A.tex, id, rx, ry), normalMap: tex(A.texN, id, rx, ry),
      color: A.tex[id] ? 0xffffff : fallback, roughness: 1, metalness: 0,
    });
    const mat = this.mat;

    // ground — sized for the map plus the frontier ring
    // update 37: sized for the 916 m square, with a hole where the temple's cellar stairs go down
    {
      const H = 1300, S = CFG.portals.basement.stairs;   // update 40: wide enough that the mountain's hole lies inside the outline (earcut drops a hole that crosses it)
      const shape = new THREE.Shape(); let etNotch = false;
      { /* update 101: Eternius stands deeper in the desert, and its mountain's circle now crosses this plane's south-west corner. A hole
           that crosses the outline is dropped by the triangulator (the grass would lie over the cavern city), so there the OUTLINE
           itself goes round the mountain. */
        const ET = CFG.eternius, rr = ET.mountainR - 1, ex = ET.cx, ey = -ET.cz, dxe = -H - ex, dye = -H - ey;
        if (Math.hypot(dxe, dye) < rr && Math.abs(dxe) < rr && Math.abs(dye) < rr) {
          const xa = ex + Math.sqrt(rr * rr - dye * dye), ya = ey + Math.sqrt(rr * rr - dxe * dxe), a0 = Math.atan2(ya - ey, dxe), a1 = Math.atan2(dye, xa - ex);
          shape.moveTo(xa, -H); shape.lineTo(H, -H); shape.lineTo(H, H); shape.lineTo(-H, H); shape.lineTo(-H, ya);
          for (let i = 1; i < 12; i++) { const t = a0 + (a1 - a0) * i / 12; shape.lineTo(ex + Math.cos(t) * rr, ey + Math.sin(t) * rr); }
          shape.closePath(); etNotch = true;
        } else { shape.moveTo(-H, -H); shape.lineTo(H, -H); shape.lineTo(H, H); shape.lineTo(-H, H); shape.closePath(); } }
      const hole = new THREE.Path(); hole.moveTo(S.x0, -S.z1); hole.lineTo(S.x1, -S.z1); hole.lineTo(S.x1, -S.z0); hole.lineTo(S.x0, -S.z0); hole.closePath();
      shape.holes.push(hole);
      // update 40: the castle lake and its moat are dug below the grass plane — cut the grass away under them
      { const lk = new THREE.Path(); lakeOutline(3).forEach(([a, b], i) => { const [x, z] = etWorld(a, b); i ? lk.lineTo(x, -z) : lk.moveTo(x, -z); }); lk.closePath(); shape.holes.push(lk); }
      // and under the mountain: the cavern city's floors lie below the grass plane
      if (!etNotch) { const ET = CFG.eternius, mh = new THREE.Path(), rr = ET.mountainR - 1; for (let i = 0; i < 48; i++) { const t = (i / 48) * Math.PI * 2, x = ET.cx + Math.cos(t) * rr, y = -ET.cz + Math.sin(t) * rr; i ? mh.lineTo(x, y) : mh.moveTo(x, y); } mh.closePath(); shape.holes.push(mh); }
      // ShapeGeometry's UVs are metres: one tile per 5.7 m, as the old 280-over-1600 plane had
      const ground = new THREE.Mesh(new THREE.ShapeGeometry(shape, 1), mat("t_grass", 0.175, 0.175, 0x4a5540));
      this.grassMat = ground.material;   // update 71: the hill ground wears the same grass (metre UVs, the same repeat)
      this.groundMesh = ground;   // update 72: buildHillGround cuts this plane away under the hills
      ground.rotation.x = -Math.PI / 2;
      this.scene.add(ground);
    }

    // winding sandy path: one quad per segment
    const sandMat = mat("t_sandpath", 1.4, 7, 0x8a7a5c);
    this.pathSegs.forEach(([[ax, az], [bx, bz]], i) => {
      const len = Math.hypot(bx - ax, bz - az) + 2.4;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(CFG.world.pathWidth, len), sandMat);
      p.rotation.x = -Math.PI / 2;
      p.rotation.z = -Math.atan2(bx - ax, -(bz - az));
      p.position.set((ax + bx) / 2, 0.02 + i * 0.001, (az + bz) / 2);
      this.scene.add(p);
    });

    // forest-floor patches under the tree ring
    const ffMat = mat("t_forestfloor", 22, 22, 0x3a4232);
    for (const [px, pz] of [[-95, -95], [95, -95], [-105, 40], [105, 40],
      [-200, -160], [200, -160], [-200, 160], [230, 140], [0, -215], [0, 215],
      [-280, 80], [280, -80], [90, 280], [-90, -280], [-240, 240], [250, 220]]) {
      this.floorTile(px, pz, 150, ffMat);
    }
    // update 28: the EXPANDED outer ring walks on brown forest floor too —
    // patches all along the frontier band (the mountain corner keeps its rock)
    for (const [px, pz] of [
      [-88, -468], [92, -468], [272, -468], [452, -468],                       // north edge
      [468, -448], [468, -268], [468, -88], [468, 92], [468, 272], [468, 452], // east edge
      [-448, 468], [-268, 468], [-88, 468], [92, 468], [272, 468],             // south edge
      [-468, -88], [-468, 92], [-468, 272], [-468, 452],                       // west edge
    ]) {
      this.floorTile(px, pz, 150, ffMat);
    }
    // update 29: ring6 walks on forest floor too — a second rank of patches
    // along the new frontier (the mountain corner keeps its rock)
    for (const [px, pz] of [
      [-88, -574], [92, -574], [272, -574], [452, -574], [574, -574],                       // north edge + NE corner
      [574, -448], [574, -268], [574, -88], [574, 92], [574, 272], [574, 452], [574, 574],  // east edge + SE corner
      [-448, 574], [-268, 574], [-88, 574], [92, 574], [272, 574], [-574, 574],             // south edge + SW corner
      [-574, -88], [-574, 92], [-574, 272], [-574, 452],                                    // west edge
    ]) {
      this.floorTile(px, pz, 150, ffMat);
    }

    // update 36: ring7 walks on forest floor too — a fourth rank along the new frontier
    for (let a = -700; a <= 700; a += 175) {
      for (const [px, pz] of [[a, -700], [a, 700], [-700, a], [700, a]]) {
        if (this.desert.inDesert(px, pz)) continue;   // the sand is its own ground
        this.floorTile(px, pz, 180, ffMat);
      }
    }
    // update 37: ring8 — a fifth rank of forest floor along the newest frontier
    for (let a = -880; a <= 880; a += 176) {
      for (const [px, pz] of [[a, -880], [a, 880], [-880, a], [880, a]]) {
        if (this.desert.inDesert(px, pz)) continue;
        this.floorTile(px, pz, 180, ffMat);
      }
    }
    // update 38: ring9 — a sixth rank of forest floor along the newest frontier
    for (let a = -970; a <= 970; a += 194) {
      for (const [px, pz] of [[a, -970], [a, 970], [-970, a], [970, a]]) {
        if (this.desert.inDesert(px, pz)) continue;
        this.floorTile(px, pz, 200, ffMat);   // update 71: these were flat planes - trees floated and sank on them
      }
    }
    this.buildHillGround(mat("t_forestfloor", 1 / 7, 1 / 7, 0x3a4232));   // update 71: the one ground of the forest
    // update 37: the new band's 30 apple trees and 40 chests — seeded once, clear of everything
    this.ring8Apples = []; this.ring8Chests = [];
    {
      const R8 = CFG.ring8, sq = CFG.world.laySquare - 14;
      const ok = (x, z, minOwn, list) => Math.abs(x) < sq && Math.abs(z) < sq && !this.inMountain(x, z) && !this.inNewLandmark(x, z, 8)
        && !this.desert.inDesert(x, z) && this.desert.riverDist(x, z) > 26 && !list.some(([px, pz]) => Math.hypot(px - x, pz - z) < minOwn);
      let g8 = 0;
      while (this.ring8Apples.length < R8.appleCount && g8++ < 200000) {
        const a = this.rng() * Math.PI * 2, r = R8.treeMinR + 10 + this.rng() * (R8.treeMaxR - R8.treeMinR - 20);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (ok(x, z, 36, this.ring8Apples)) this.ring8Apples.push([x, z]);
      }
      while (this.ring8Chests.length < R8.chestCount && g8++ < 500000) {
        const a = this.rng() * Math.PI * 2, r = R8.treeMinR + 8 + this.rng() * (R8.treeMaxR - R8.treeMinR - 16);
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (ok(x, z, 28, this.ring8Chests) && !this.ring8Apples.some(([px, pz]) => Math.hypot(px - x, pz - z) < 10)) this.ring8Chests.push([x, z]);
      }
      // update 80: a dozen more chests out in the seventh band (the same list, the same builder)
      { const R10 = CFG.ring10; let n10 = 0, g10 = 0;
        while (n10 < (R10.chestCount || 0) && g10++ < 500000) {
          const a = this.rng() * Math.PI * 2, r = R10.treeMinR + 8 + this.rng() * (R10.treeMaxR - R10.treeMinR - 16);
          const x = Math.cos(a) * r, z = Math.sin(a) * r;
          if (ok(x, z, 28, this.ring8Chests)) { this.ring8Chests.push([x, z]); n10++; }
        } }
    }
    // update 39: twenty more apple trees — each one goes to the emptiest stretch of forest left
    {
      const all = [...CFG.world.appleTrees, ...CFG.appleTrees2, ...this.ring8Apples];
      const sqA = CFG.world.laySquare - 20, F = CFG.farm;
      const okA = (x, z) => Math.hypot(x, z) > CFG.world.treeMinR + 10 && Math.abs(x) < sqA && Math.abs(z) < sqA
        && !this.inMountain(x, z) && !this.inNewLandmark(x, z, 12) && !this.desert.inDesert(x, z) && this.desert.riverDist(x, z) > 30
        && Math.hypot(x - CFG.lake.x, z - CFG.lake.z) > CFG.lake.r + CFG.lake.beach + 12
        && !(Math.abs(x - F.x) < F.hw + 12 && Math.abs(z - F.z) < F.hd + 12);
      for (let k = 0; k < (CFG.world.extraApples || 0); k++) {
        let bx = 0, bz = 0, bd = -1;
        for (let i = 0; i < 400; i++) {
          const x = (this.rng() * 2 - 1) * sqA, z = (this.rng() * 2 - 1) * sqA;
          if (!okA(x, z)) continue;
          let d = 1e9;
          for (const [ax, az] of all) d = Math.min(d, Math.hypot(ax - x, az - z));
          if (d > bd) { bd = d; bx = x; bz = z; }
        }
        if (bd > 0) { all.push([bx, bz]); this.ring8Apples.push([bx, bz]); }
      }
    }
    this.buildRuin();
    this.buildHut();
    this.buildTrees();
    this.buildBoulders();
    this.buildGrass();
    this.buildTwigs();
    this.desert.build(this.assets, this.scene, this.rng);   // update 36: sand, river, bridges, oasis, cacti, the tent
    this.buildChests();
    this.buildApples();
    this.buildLake();
    this.buildLighthouse();
    this.buildNest();
    this.buildContainer();
    this.buildCamp();
    this.buildRuinsVillage();
    buildFarm(this);           // update 29: Dirk's farm (south-east)
    this.buildMountain();
    this.buildLights();
    this.tempFires = [];
    // pre-warmed campfire light pool: adding a NEW PointLight mid-game
    // changes the light count and forces a full shader recompile — the
    // one-second freeze when placing a campfire. These lights exist from
    // frame one; campfires only borrow them.
    this.fireLightPool = [];
    for (let i = 0; i < 5; i++) {
      const l = new THREE.PointLight(0xd07a30, 0, CFG.tempFire.dist, 2);
      l.position.set(0, -60, 0);
      this.scene.add(l);
      this.fireLightPool.push(l);
    }
  }

  // ---- update 16: the ROCKY MOUNTAIN heightfield (north-west corner) ----
  // Piecewise profile measured from the world corner: walkable lower slope,
  // a sheer anchor-only cliff band, the high shelf, then the world's-end peak.
  mountainH(x, z) {
    const M = CFG.mountain;
    const dx = x - M.cx, dz = z - M.cz;
    const d = Math.hypot(dx, dz);
    if (d >= M.r) return 0;
    // Jabb's hut sits on a levelled pad cut into the slope
    const hd = Math.hypot(x - M.hut.x, z - M.hut.z);
    if (hd < 12) {
      const padH = this.mountainProfile(Math.hypot(M.hut.x - M.cx, M.hut.z - M.cz));
      const raw = this.mountainProfile(d);
      return hd < 8 ? padH : padH + (raw - padH) * (hd - 8) / 4;
    }
    return this.mountainProfile(d);
  }
  mountainProfile(d) {
    const M = CFG.mountain;
    if (d >= M.r) return 0;
    if (d > M.cliffLo) return M.walkTop * (M.r - d) / (M.r - M.cliffLo);
    if (d > M.cliffHi) return M.walkTop + (M.plateauH - M.walkTop) * (M.cliffLo - d) / (M.cliffLo - M.cliffHi);
    if (d > M.wallD) return M.plateauH;
    return Math.min(M.plateauH + (M.wallD - d) * 0.65, M.plateauH + (M.wallD - CFG.volcano.capD) * 0.65); // the unreachable summit — update 74: cut flat at capD: the crater
  }
  inMountain(x, z) { return this.mountainH(x, z) > 0.35; }

  // all lake circles (main body + lobes)
  lakeCircles() {
    const L = CFG.lake;
    return [{ x: L.x, z: L.z, r: L.r }, ...L.lobes];
  }
  // >0 = inside the water, measured from the nearest shore
  lakePenetration(x, z) {
    let best = -1e9;
    for (const c of this.lakeCircles()) best = Math.max(best, c.r - Math.hypot(x - c.x, z - c.z));
    return best;
  }
  /* update 104: the same for a set of the mountains' trees (those on rock, in the lake, on a trail, over the tree line) */
  cutTreeSet(cut) {
    if (!cut || !cut.size) return 0;
    const key = new Set([...cut].map(([x, z]) => x + "," + z));
    for (const [k, arr] of this.treeGrid) { const keep = arr.filter((t) => !(t.tag === null && key.has(t.x + "," + t.z))); if (keep.length !== arr.length) this.treeGrid.set(k, keep); }
    this.occluders = this.occluders.filter((o) => !key.has(o.x + "," + o.z));
    if (this.treePlacements) { const keepI = []; this.treePlacements.forEach((p, i) => { if (!cut.has(p)) keepI.push(i); }); this.treePoints = keepI.map((i) => this.treePoints[i]); this.treePlacements = keepI.map((i) => this.treePlacements[i]); }
    return cut.size;
  }
  /* update 98: the trees under Skull Valley's new ground leave the world (colliders, shade, the climbable list). Called once, by main.js. */
  cutValleyTrees() {
    const cut = this.valleyCut98; if (!cut || !cut.size) return 0;
    const key = new Set([...cut].map(([x, z]) => x + "," + z));
    for (const [k, arr] of this.treeGrid) { const keep = arr.filter((t) => !(t.tag === null && key.has(t.x + "," + t.z))); if (keep.length !== arr.length) this.treeGrid.set(k, keep); }
    this.occluders = this.occluders.filter((o) => !key.has(o.x + "," + o.z));
    if (this.treePlacements) { const keepI = []; this.treePlacements.forEach((p, i) => { if (!cut.has(p)) keepI.push(i); }); this.treePoints = keepI.map((i) => this.treePoints[i]); this.treePlacements = keepI.map((i) => this.treePlacements[i]); }
    return cut.size;
  }
  // keep new-area structures clear of vegetation
  inHidden(x, z) { return !!CFG.hidden && pointInPoly(CFG.hidden.poly, x, z); }   // update 76: inside the hidden forest's line
  inNewLandmark(x, z, pad = 6) {
    const H = CFG.lighthouse, N = CFG.nest, C = CFG.container;
    if (CFG.skull && (skullInside(x, z) || skullH(x, z) > 0.3)) return true;   // update 81: Skull Valley holds no forest
    if (this.lakePenetration(x, z) > -(pad + CFG.lake.beach)) return true;
    if (Math.hypot(x - H.x, z - H.z) < H.r + pad + 3) return true;
    if (Math.hypot(x - N.x, z - N.z) < N.r + pad) return true;
    if (Math.abs(x - C.x) < C.w / 2 + pad && Math.abs(z - C.z) < C.d / 2 + pad) return true;
    if (Math.hypot(x - CFG.camp.x, z - CFG.camp.z) < CFG.camp.r + pad + 2) return true;
    if (CFG.witchHut && Math.hypot(x - CFG.witchHut.x, z - CFG.witchHut.z) < CFG.witchHut.r + pad) return true;   // update 69: the witch's clearing
    if (CFG.hidden) { const HL = CFG.hidden.lake, HV = CFG.hidden.village; if (Math.hypot(x - HL.x, z - HL.z) < Math.max(HL.rx, HL.rz) + 6 + pad || Math.hypot(x - HV.x, z - HV.z) < HV.hutR + 9 + pad) return true; if (hiddenPathDist(x, z) < 3.5 + pad * 0.3) return true; }   // update 76: the oval lake, and the stone path between the bridge and the plaza   // update 75: the hidden lake and the Monial village
    if (Math.hypot(x - CFG.ruins.x, z - CFG.ruins.z) < 32 + pad) return true;
    // update 29: the farm compound — house, garden, field and pasture stay clear
    if (Math.abs(x - CFG.farm.x) < CFG.farm.hw + pad && Math.abs(z - CFG.farm.z) < CFG.farm.hd + pad) return true;
    // update 37: the four portals' clearings
    for (const [px, pz] of Object.values(CFG.portals.spots0)) if (Math.hypot(x - px, z - pz) < CFG.portals.clearR + pad) return true;   /* update 103: where they STOOD - the dice were rolled against these */
    return false;
  }

  // update 35: "the forest" — anywhere among the trees: outside the open field,
  // inside the map's edge, and not in a landmark, the farm, the camp, the
  // mountain, the dungeon or the lake. Elisia is only ever met here.
  inForestL(x, z) { return this.inForest(x, z, CFG.world.laySquare); }   /* update 95: the forest as every seeded placement and the hills saw it */
  inForest(x, z, edge) {
    const W = CFG.world;
    if (Math.hypot(x, z) < W.treeMinR) return false;
    if (Math.max(Math.abs(x), Math.abs(z)) > (edge || W.square) - 8) return false;
    if (this.inMountain(x, z) || this.inNewLandmark(x, z, 10)) return false;
    if (inFarm(x, z) || this.inCamp(x, z)) return false;
    if (this.dungeon && this.inDungeon(x, z)) return false;
    if (this.lakePenetration(x, z) > -8) return false;
    if (this.desert.inDesert(x, z) || this.desert.riverDist(x, z) < 20) return false;   // update 36
    return true;
  }

  // open-field check for the mother: is there ANY cover near this point?
  // Trees and boulders both register in the tree grid, so one query covers both.
  nearCover(x, z) {
    const r = CFG.mother.coverR;
    for (const t of this.treesNear(x, z)) {
      if (Math.hypot(x - t.x, z - t.z) < r + t.r) return true;
    }
    return false;
  }

  // ---- the lake: shaped water with real texture, a sand beach, shallow wading
  buildLake() {
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x8fb2b8, transparent: true, opacity: 0.88,
      roughness: 0.12, metalness: 0.08,
    });
    const wTex = this.assets.tex.t_water;
    if (wTex) {
      const t = wTex.clone();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(7, 7);
      t.needsUpdate = true;
      waterMat.map = t;
      waterMat.color.setHex(0xffffff);
      this.waterTex = t;
    } else waterMat.color.setHex(0x2e4a52);
    const beachMat = this.mat("t_beach", 9, 9, 0x9a8a68);
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x1c2a26, roughness: 1 });
    for (const c of this.lakeCircles()) {
      const beach = new THREE.Mesh(new THREE.CircleGeometry(c.r + CFG.lake.beach, 40), beachMat);
      beach.rotation.x = -Math.PI / 2;
      beach.position.set(c.x, 0.02, c.z);
      const bed = new THREE.Mesh(new THREE.CircleGeometry(c.r * 0.985, 40), bedMat);
      bed.rotation.x = -Math.PI / 2;
      bed.position.set(c.x, 0.035, c.z);
      const water = new THREE.Mesh(new THREE.CircleGeometry(c.r, 40), waterMat);
      water.rotation.x = -Math.PI / 2;
      water.position.set(c.x, 0.32, c.z);
      this.scene.add(beach, bed, water);
    }
  }
  nearShore(x, z) {
    const pen = this.lakePenetration(x, z);
    return pen > -4 && pen < CFG.lake.wade + 0.5;
  }

  // split a generated door model into FRAME (static) and LEAF (swings):
  // vertices near the center-bottom belong to the leaf, the rest is frame.
  splitDoorLeaf(model) {
    let mesh = null;
    model.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
    if (!mesh || !mesh.geometry.index) return null;
    mesh.updateWorldMatrix(true, false);
    const geo = mesh.geometry.clone();
    geo.applyMatrix4(mesh.matrixWorld);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const size = new THREE.Vector3(); bb.getSize(size);
    const cx = (bb.min.x + bb.max.x) / 2;
    const leafHalf = size.x * 0.36, leafTop = bb.min.y + size.y * 0.88;
    const pos = geo.attributes.position, idx = geo.index;
    const leafIdx = [], frameIdx = [];
    const v = new THREE.Vector3();
    const inLeaf = (i) => {
      v.fromBufferAttribute(pos, i);
      return Math.abs(v.x - cx) < leafHalf && v.y < leafTop;
    };
    for (let t = 0; t < idx.count; t += 3) {
      const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
      (inLeaf(a) && inLeaf(b) && inLeaf(c) ? leafIdx : frameIdx).push(a, b, c);
    }
    if (leafIdx.length < 60 || frameIdx.length < 60) return null;
    const mk = (arr) => {
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute("position", pos);
      if (geo.attributes.uv) g2.setAttribute("uv", geo.attributes.uv);
      if (geo.attributes.normal) g2.setAttribute("normal", geo.attributes.normal);
      g2.setIndex(arr);
      return new THREE.Mesh(g2, mesh.material);
    };
    return { frame: mk(frameIdx), leaf: mk(leafIdx), hingeX: cx - leafHalf };
  }

  // mount a generated door: static frame + swinging leaf; falls back to a panel
  mountDoor(asset, x, z, key) {
    const doorGrp = new THREE.Group();
    let split = null;
    if (asset) split = this.splitDoorLeaf(asset.model);
    if (split) {
      split.frame.position.set(x, 2.2 * (key === "hut" ? 1 : 0), z);
      if (key !== "hut") split.frame.position.y = 0;
      this.scene.add(split.frame);
      const leaf = split.leaf;
      leaf.position.x = -split.hingeX;
      doorGrp.add(leaf);
      doorGrp.position.set(x + split.hingeX, key === "hut" ? 2.2 : 0, z);
    } else if (asset) {
      const dm = asset.model.clone();
      dm.position.set(0.65, 0, 0);
      doorGrp.add(dm);
      doorGrp.position.set(x - 0.65, key === "hut" ? 2.2 : 0, z);
    } else {
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x2e2820, roughness: 1 });
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.05, 0.08), doorMat);
      panel.position.set(0.65, 1.03, 0);
      doorGrp.add(panel);
      doorGrp.position.set(x - 0.65, key === "hut" ? 2.2 : 0, z);
    }
    this.scene.add(doorGrp);
    return doorGrp;
  }

  // ---- the lighthouse: a tall safe tower with a helix stair and a cold beacon
  buildLighthouse() {
    const L = CFG.lighthouse;
    // generated mossy plaster textures — the proper lighthouse look
    const white = this.mat("t_lhwhite", 3.2, 1.1, 0xb8b4a6);
    const red = this.mat("t_lhred", 3.2, 1.1, 0x8c3a28);
    white.side = THREE.DoubleSide;
    red.side = THREE.DoubleSide;
    // shell: stacked, gently tapering banded cylinders (a third taller now).
    // The GROUND band has a real doorway gap cut into it — the door is
    // finally visible from the OUTSIDE instead of hiding inside the wall.
    const bands = 8, bandH = (L.top + 1.4) / bands;
    // the doorway is cut EXACTLY door-sized — the door sits alone in the
    // tower wall, no trim, no frame, nothing else around it
    const gapHalf = 0.14;
    for (let i = 0; i < bands; i++) {
      const t0 = i / bands, t1 = (i + 1) / bands;
      const rBot = L.r + 0.55 * (1 - t0), rTop = L.r + 0.55 * (1 - t1);
      const geo = i === 0
        ? new THREE.CylinderGeometry(rTop, rBot, bandH, 24, 1, true, gapHalf, Math.PI * 2 - gapHalf * 2)
        : new THREE.CylinderGeometry(rTop, rBot, bandH, 24, 1, true);
      const seg = new THREE.Mesh(geo, i % 2 ? red : white);
      seg.position.set(L.x, bandH * (i + 0.5), L.z);
      this.scene.add(seg);
    }
    // plain lighthouse wall above the door — part of the tower, not a frame
    const over = new THREE.Mesh(
      new THREE.CylinderGeometry(L.r + 0.47, L.r + 0.51, bandH - 2.25, 8, 1, true, -gapHalf, gapHalf * 2), white);
    over.position.set(L.x, 2.25 + (bandH - 2.25) / 2, L.z);
    this.scene.add(over);
    // a knife someone dropped by the stair — a fresh one appears each dawn
    this.addKnifeSpot(L.x + 1.3, L.z - 0.8, 0.05, 0.7);
    // gallery ring below the lamp
    const gallery = new THREE.Mesh(new THREE.TorusGeometry(L.r + 0.4, 0.14, 8, 26),
      new THREE.MeshStandardMaterial({ color: 0x2e3134, roughness: 0.7, metalness: 0.4 }));
    gallery.rotation.x = Math.PI / 2;
    gallery.position.set(L.x, L.top + 1.1, L.z);
    this.scene.add(gallery);
    // the generated METAL DOOR: alone in the wall, flush, and — finally —
    // its OWN collider is the one that moves when it opens. (The old code
    // captured a filler strip's collider by mistake, so the doorway stayed
    // solid even with the door wide open.)
    const doorGrp = this.mountDoor(this.assets.glb.metaldoor, L.x, L.z + L.r + 0.28, "lighthouse");
    this.addBox(L.x - 0.7, L.x + 0.7, 0, 2.4, L.z + L.r + 0.13, L.z + L.r + 0.43);
    this.lhDoor = {
      grp: doorGrp, open: false, x: L.x, z: L.z + L.r - 0.3, y: 0,
      boxRef: this.boxes[this.boxes.length - 1],
      closedBox: Object.assign({}, this.boxes[this.boxes.length - 1]),
    };
    // central column + helix steps
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, L.top + 0.5, 10), white);
    col.position.set(L.x, (L.top + 0.5) / 2, L.z);
    this.scene.add(col);
    const stepMat = this.mat("t_lhwhite", 0.8, 0.4, 0x9a978c);
    const stepGeos = [];
    const k = L.top / L.revs;
    const nSteps = L.revs * 20;
    // update 80: PROPER stairs - every step is a solid wedge round the column with a riser face under its tread (the old
    // stair was loose planks hovering on the helix); groundHeight climbs the same wedges, one tread at a time
    { const stepAng = Math.PI * 2 / 20, rise = k / 20, rIn = 0.52, rOut = 2.75;
      for (let i = 0; i < nSteps; i++) {
        const a0 = i * stepAng, a1 = (i + 1) * stepAng, top = rise * (i + 1);
        const sh = new THREE.Shape(); const N = 4;
        for (let q = 0; q <= N; q++) { const a = a0 + (a1 - a0) * q / N; const x = Math.sin(a) * rOut, y = -Math.cos(a) * rOut; if (q === 0) sh.moveTo(x, y); else sh.lineTo(x, y); }
        for (let q = N; q >= 0; q--) { const a = a0 + (a1 - a0) * q / N; sh.lineTo(Math.sin(a) * rIn, -Math.cos(a) * rIn); }
        sh.closePath();
        const g = new THREE.ExtrudeGeometry(sh, { depth: rise + 0.02, bevelEnabled: false });
        g.rotateX(-Math.PI / 2); g.translate(L.x, top - rise - 0.02, L.z);
        stepGeos.push(g);
        // the rail: a post every third step on the outer edge, a rail between the posts
        if (i % 3 === 0) { const a = (a0 + a1) / 2; const post = new THREE.CylinderGeometry(0.045, 0.05, 1.0, 6); post.translate(L.x + Math.sin(a) * (rOut - 0.12), top + 0.5, L.z + Math.cos(a) * (rOut - 0.12)); stepGeos.push(post.toNonIndexed());
          const ab = a + 3 * stepAng, topB = rise * (i + 4); const x0 = L.x + Math.sin(a) * (rOut - 0.12), z0 = L.z + Math.cos(a) * (rOut - 0.12), x1 = L.x + Math.sin(ab) * (rOut - 0.12), z1 = L.z + Math.cos(ab) * (rOut - 0.12);
          const len = Math.hypot(x1 - x0, z1 - z0, topB - top); const rail = new THREE.BoxGeometry(0.07, 0.07, len); const m = new THREE.Matrix4().lookAt(new THREE.Vector3(x0, top + 1.0, z0), new THREE.Vector3(x1, topB + 1.0, z1), new THREE.Vector3(0, 1, 0)); rail.applyMatrix4(m); rail.translate((x0 + x1) / 2, top + 1.0 + (topB - top) / 2, (z0 + z1) / 2); stepGeos.push(rail.toNonIndexed()); }   // (the wedges are unindexed - merge wants all alike)
      } }
    this.scene.add(new THREE.Mesh(mergeGeometries(stepGeos), stepMat));
    // top DECK: a ROUND platform matching the tower, with only the hatch
    // hole cut out of it — a circle shape with a rectangular hole, extruded.
    const deckShape = new THREE.Shape();
    deckShape.absarc(0, 0, 4.0, 0, Math.PI * 2, false);
    const hatchHole = new THREE.Path();
    hatchHole.moveTo(-0.78, -2.78);
    hatchHole.lineTo(0.78, -2.78);
    hatchHole.lineTo(0.78, -1.25);
    hatchHole.lineTo(-0.78, -1.25);
    hatchHole.closePath();
    deckShape.holes.push(hatchHole);
    const deckGeo = new THREE.ExtrudeGeometry(deckShape, { depth: 0.14, bevelEnabled: false });
    deckGeo.rotateX(-Math.PI / 2);          // lay flat: shape Y becomes -Z
    deckGeo.translate(L.x, L.top, L.z);
    const deckUv = deckGeo.attributes.uv;
    for (let i = 0; i < deckUv.count; i++) deckUv.setXY(i, deckUv.getX(i) * 0.35, deckUv.getY(i) * 0.35);
    this.scene.add(new THREE.Mesh(deckGeo, stepMat));
    // the generated TRAPDOOR: hinged at the hole's north edge, swings up
    const tdAsset = this.assets.glb.trapdoor;
    const hatch = new THREE.Group();
    if (tdAsset) {
      const td = tdAsset.model.clone();
      const tb = new THREE.Box3().setFromObject(td);
      const ts = new THREE.Vector3(); tb.getSize(ts);
      td.scale.multiplyScalar(1.62 / Math.max(ts.x, ts.z));
      td.position.z += 0.75;
      hatch.add(td);
    } else {
      // flat leaf carrying the GENERATED trapdoor art on its top face
      const woodM = this.mat("t_darkwood", 1, 1, 0x3a3226);
      let topM = woodM;
      if (this.assets.tex.t_trapdoor) {
        const tt = this.assets.tex.t_trapdoor.clone();
        tt.needsUpdate = true;
        topM = new THREE.MeshStandardMaterial({ map: tt, roughness: 1 });
      }
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 1.46),
        [woodM, woodM, topM, woodM, woodM, woodM]);
      leaf.position.set(0, 0.05, 0.75);
      hatch.add(leaf);
    }
    hatch.position.set(L.x, L.top + 0.15, L.z + 1.25);
    this.scene.add(hatch);
    // a closed hatch physically blocks the last stretch of stair below it
    this.addBox(L.x - 0.78, L.x + 0.78, L.top - 1.5, L.top + 0.14, L.z + 1.25, L.z + 2.78);
    this.lhHatch = {
      grp: hatch, open: false, rotX: true,
      x: L.x, z: L.z + 2.0, y: L.top + 0.14,
      boxRef: this.boxes[this.boxes.length - 1],
      closedBox: Object.assign({}, this.boxes[this.boxes.length - 1]),
    };
    const cap = new THREE.Mesh(new THREE.ConeGeometry(L.r + 0.4, 2.2, 22), red);
    cap.position.set(L.x, L.top + 4.4, L.z);
    this.scene.add(cap);
    for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 0.18), white);
      post.position.set(L.x + ox * 2.6, L.top + 1.7, L.z + oz * 2.6);
      this.scene.add(post);
    }
    // the generated lighthouse LAMP (fresnel lens assembly)
    const lampAsset = this.assets.glb.beaconlamp;
    if (lampAsset) {
      const lamp = lampAsset.model.clone();
      lamp.position.set(L.x, L.top + 0.9, L.z);
      this.scene.add(lamp);
      this.beaconLampMeshes = [];
      lamp.traverse((o) => { if (o.isMesh) this.beaconLampMeshes.push(o); });
      this.beaconLamp = lamp.children[0] || lamp;
    } else {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 10),
        new THREE.MeshStandardMaterial({ color: 0x3a3a34, emissive: 0x000000, emissiveIntensity: 0 }));
      s.position.set(L.x, L.top + 2.1, L.z);
      this.scene.add(s);
      this.beaconLamp = s;
      this.beaconLampMeshes = [s];
    }
    // a bedroll up top — every safe shelter lets you sleep
    const brAsset = this.assets.glb.bedroll;
    if (brAsset) {
      const bag = brAsset.model.clone();
      bag.position.set(L.x - 2.2, L.top + 0.16, L.z - 1.3);
      bag.rotation.y = 0.9;
      this.scene.add(bag);
    }
    this.beds.push({ x: L.x - 2.2, z: L.z - 1.3, y: L.top + 0.14, label: "lighthouse" });
    this.beaconLight = new THREE.PointLight(0xffd080, 0, 140, 1.6);
    this.beaconLight.position.set(L.x, L.top + 2.3, L.z);
    this.scene.add(this.beaconLight);
    this.beacon = { x: L.x, z: L.z, y: L.top, lit: false };
  }
  inLighthouse(x, z) {
    const L = CFG.lighthouse;
    return Math.hypot(x - L.x, z - L.z) < L.r - 0.9;
  }

  // ---- the T-Rex nest, far from everything gentle: a GENERATED woven bowl
  buildNest() {
    const N = CFG.nest;
    const nestAsset = this.assets.glb.nest;
    if (nestAsset) {
      const m = nestAsset.model.clone();
      // widen to the gameplay footprint, flatten so the rim stays climbable
      const bb = new THREE.Box3().setFromObject(m);
      const size = new THREE.Vector3(); bb.getSize(size);
      const sxz = (N.r * 2.2) / Math.max(size.x, size.z);
      const sy = 1.15 / size.y;
      m.scale.set(m.scale.x * sxz, m.scale.y * sy, m.scale.z * sxz);
      m.position.set(N.x, this.nestSoil() + 0.02, N.z);   // update 98: on the SOIL - it stood on its own walking height (0.3 m) and floated
      this.scene.add(m);
    } else {
      const dirt = new THREE.Mesh(new THREE.CylinderGeometry(N.r, N.r + 1.2, 0.5, 18),
        new THREE.MeshStandardMaterial({ color: 0x4a3b28, roughness: 1 }));
      dirt.position.set(N.x, 0.25, N.z);
      this.scene.add(dirt);
      const stickMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.2, 5), stickMat);
        s.position.set(N.x + Math.cos(a) * N.r, 0.6, N.z + Math.sin(a) * N.r);
        s.rotation.set(0.9, a, 0.3);
        this.scene.add(s);
      }
    }
    // the eggs: bigger now, half-sunk in the bowl floor
    this.nestEggs = [];
    const eggAsset = this.assets.glb.dinoegg;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      let m;
      if (eggAsset) m = eggAsset.model.clone();
      else {
        m = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 9),
          new THREE.MeshStandardMaterial({ color: 0xcfc0a0, roughness: 0.7 }));
        m.scale.y = 1.35;
      }
      m.position.set(N.x + Math.cos(a) * 1.5, this.nestSoil() + (nestAsset ? 0.06 : 0.5), N.z + Math.sin(a) * 1.5);   // update 98: lie in the bowl, not over it
      m.rotation.y = a * 2;
      this.scene.add(m);
      this.nestEggs.push(m);
    }
    this.nest = { x: N.x, z: N.z, r: N.r };
  }

  // ---- the sea container: a rusted safe room lost in the deepest jungle ----
  buildContainer() {
    const C = CFG.container;
    const W2 = C.w / 2, D2 = C.d / 2, H = C.h;
    const wallMat = this.mat("t_container", 3.2, 1.3, 0x6a4a38);
    wallMat.side = THREE.DoubleSide;
    wallMat.color.setHex(0xb8b0a8);   // mute the rust into the fog palette
    const endMat = this.mat("t_container", 1.4, 1.3, 0x6a4a38);
    endMat.side = THREE.DoubleSide;
    endMat.color.setHex(0xb8b0a8);
    const floorMat = this.mat("t_metalfloor", 3.4, 1.5, 0x4a4a48);
    const box = (cx, cy, cz, sx, sy, sz, m = wallMat, collide = true) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
      b.position.set(C.x + cx, cy, C.z + cz);
      this.scene.add(b);
      if (collide) this.addBox(C.x + cx - sx / 2, C.x + cx + sx / 2, cy - sy / 2, cy + sy / 2, C.z + cz - sz / 2, C.z + cz + sz / 2);
    };
    box(0, 0.05, 0, C.w, 0.1, C.d, floorMat, false);            // steel floor
    // long north wall — with a small WINDOW cut into it (look outside from
    // safety). Wall segments draw around the opening; one collider seals it.
    const wx = 0.9, wy0 = 1.15, wy1 = 1.75, ww = 0.8;            // window rect
    box((-W2 + (wx - ww / 2)) / 2, H / 2, -D2, (wx - ww / 2) + W2, H, 0.09, wallMat, false);
    box((wx + ww / 2 + W2) / 2, H / 2, -D2, W2 - (wx + ww / 2), H, 0.09, wallMat, false);
    box(wx, wy0 / 2, -D2, ww, wy0, 0.09, wallMat, false);
    box(wx, (wy1 + H) / 2, -D2, ww, H - wy1, 0.09, wallMat, false);
    this.addBox(C.x - W2, C.x + W2, 0, H, C.z - D2 - 0.05, C.z - D2 + 0.05);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wy1 - wy0),
      new THREE.MeshStandardMaterial({ color: 0xaebfc2, transparent: true, opacity: 0.22, roughness: 0.1, side: THREE.DoubleSide }));
    glass.position.set(C.x + wx, (wy0 + wy1) / 2, C.z - D2);
    this.scene.add(glass);
    const sillMat = this.mat("t_darkwood", 0.8, 0.3, 0x3a3226);
    for (const [sy, sw, sh] of [[wy0 - 0.04, ww + 0.12, 0.08], [wy1 + 0.04, ww + 0.12, 0.08]]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(sw, sh, 0.14), sillMat);
      s.position.set(C.x + wx, sy, C.z - D2);
      this.scene.add(s);
    }
    box(0, H / 2, D2, C.w, H, 0.09);                             // long south wall
    box(-W2, H / 2, 0, 0.09, H, C.d, endMat);                    // sealed west end
    box(0, H + 0.06, 0, C.w + 0.1, 0.12, C.d + 0.1, wallMat, false); // roof
    // east end: the doorway — jambs, lintel, and a swinging steel leaf
    box(W2, H / 2, -(0.66 + (D2 - 0.66) / 2), 0.09, H, D2 - 0.66, endMat);
    box(W2, H / 2, 0.66 + (D2 - 0.66) / 2, 0.09, H, D2 - 0.66, endMat);
    box(W2, 2.2 + (H - 2.2) / 2, 0, 0.09, H - 2.2, 1.4, endMat, false);
    const leafGrp = new THREE.Group();
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 1.3), endMat);
    leaf.position.set(0, 1.1, 0.65);
    // a faded safety-orange handle bar — the interactable accent
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.08),
      new THREE.MeshStandardMaterial({ color: 0xb06a2c, roughness: 0.7 }));
    handle.position.set(-0.09, 1.15, 1.1);
    leafGrp.add(leaf, handle);
    leafGrp.position.set(C.x + W2, 0, C.z - 0.65);
    this.scene.add(leafGrp);
    this.addBox(C.x + W2 - 0.08, C.x + W2 + 0.08, 0, 2.2, C.z - 0.65, C.z + 0.65);
    this.containerDoor = {
      grp: leafGrp, open: false, x: C.x + W2, z: C.z, y: 0,
      boxRef: this.boxes[this.boxes.length - 1],
      closedBox: Object.assign({}, this.boxes[this.boxes.length - 1]),
    };
    // corner campfire: warm light inside, cooks meat like any campfire
    const fg = new THREE.Group();
    const logMat = this.mat("t_bark", 1.2, 0.5, 0x4a3b28);
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.6, 6), logMat);
      log.rotation.z = Math.PI / 2.3;
      log.rotation.y = (i / 3) * Math.PI * 2;
      log.position.y = 0.12;
      fg.add(log);
    }
    const flameTex = this.assets.flame || new THREE.CanvasTexture(makeFlameCanvas());
    const fm = new THREE.MeshBasicMaterial({
      map: flameTex, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const cFlames = [];
    for (const rot of [0, Math.PI / 2]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), fm);
      f.position.y = 0.42;
      f.rotation.y = rot;
      fg.add(f);
      cFlames.push(f);
    }
    const cLight = new THREE.PointLight(0xd07a30, 9, 8, 2);
    cLight.position.y = 0.9;
    fg.add(cLight);
    fg.position.set(C.x - W2 + 0.85, 0.08, C.z - D2 + 0.75);
    this.scene.add(fg);
    this.containerFire = { x: C.x - W2 + 0.85, z: C.z - D2 + 0.75, y: 0, flames: cFlames, light: cLight };
    // a tinderbox on the floor — a fresh one washes up every morning
    const ctb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.15),
      new THREE.MeshStandardMaterial({ color: 0x6a6d70, roughness: 0.65, metalness: 0.4 }));
    ctb.position.set(C.x + 1.6, 0.15, C.z - D2 + 0.55);
    ctb.rotation.y = -0.4;
    this.scene.add(ctb);
    this.containerTinderMesh = ctb;
    this.containerTinder = { x: C.x + 1.6, z: C.z - D2 + 0.55, y: 0.1 };
    // the second daily knife lies beside it — the container is a survival cache
    this.addKnifeSpot(C.x + 1.0, C.z - D2 + 0.9, 0.05, -1.1);
    // a bedroll along the south wall — sleep out the night behind steel
    const brAsset = this.assets.glb.bedroll;
    if (brAsset) {
      const bag = brAsset.model.clone();
      bag.position.set(C.x - 0.6, 0.1, C.z + D2 - 0.72);
      bag.rotation.y = Math.PI / 2;
      this.scene.add(bag);
    }
    this.beds.push({ x: C.x - 0.6, z: C.z + D2 - 0.72, y: 0.08, label: "container" });
    // the generated lantern outside marks the door through the night murk
    const lnAsset = this.assets.glb.lantern;
    if (lnAsset) {
      const ln = lnAsset.model.clone();
      ln.position.set(C.x + W2 + 0.35, 1.85, C.z + 1.05);
      this.scene.add(ln);
    }
    const cPorch = new THREE.PointLight(0xd89a4a, 8, 12, 2);
    cPorch.position.set(C.x + W2 + 0.5, 2.1, C.z + 1.0);
    this.scene.add(cPorch);
  }
  inContainer(x, z) {
    const C = CFG.container;
    return Math.abs(x - C.x) < C.w / 2 - 0.15 && Math.abs(z - C.z) < C.d / 2 - 0.15;
  }

  // ---- update 9: the CAMPING — a fenced circle of firelight in the west ----
  buildCamp() {
    const CP = CFG.camp;
    // trodden campsite earth (generated texture once it lands)
    const dirtId = this.assets.tex.t_campdirt ? "t_campdirt" : "t_dirtpath";
    const pad = new THREE.Mesh(new THREE.CircleGeometry(CP.r + 2.5, 26), this.mat(dirtId, 7, 7, 0x6a5a42));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(CP.x, 0.03, CP.z);
    this.scene.add(pad);
    // the BIG campfire: the GENERATED fire pit when available, with the
    // living flames and light always on top
    const fg = new THREE.Group();
    const cfAsset = this.assets.glb.campfire;
    if (cfAsset) {
      const base = cfAsset.model.clone();
      const cb = new THREE.Box3().setFromObject(base);
      const cs = new THREE.Vector3(); cb.getSize(cs);
      base.scale.multiplyScalar(2.6 / Math.max(cs.x, cs.z));
      fg.add(base);
    } else {
      const stoneMat = this.mat("t_romanstone", 0.4, 0.4, 0x83887c);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.3), stoneMat);
        st.position.set(Math.cos(a) * 1.15, 0.13, Math.sin(a) * 1.15);
        st.rotation.y = a;
        fg.add(st);
      }
      const logMat = this.mat("t_bark", 1.2, 0.5, 0x4a3b28);
      for (let i = 0; i < 4; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.5, 6), logMat);
        log.rotation.z = Math.PI / 2.4;
        log.rotation.y = (i / 4) * Math.PI * 2;
        log.position.y = 0.3;
        fg.add(log);
      }
    }
    const flameTex = this.assets.flame || new THREE.CanvasTexture(makeFlameCanvas());
    const fm = new THREE.MeshBasicMaterial({
      map: flameTex, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const cpFlames = [];
    for (const rot of [0, Math.PI / 3, Math.PI * 2 / 3]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.8), fm);
      f.position.y = 1.05;
      f.rotation.y = rot;
      fg.add(f);
      cpFlames.push(f);
    }
    const cpLight = new THREE.PointLight(0xd07a30, 22, 24, 2);
    cpLight.position.y = 1.6;
    fg.add(cpLight);
    fg.position.set(CP.x, 0.02, CP.z);
    this.scene.add(fg);
    this.campFire = { x: CP.x, z: CP.z, y: 0, flames: cpFlames, light: cpLight };
    this.addBox(CP.x - 1.2, CP.x + 1.2, 0, 0.5, CP.z - 1.2, CP.z + 1.2);
    // the WOODEN FENCE ring, one gate gap. Tiny, but the beasts respect it —
    // invisible collision circles do the real work; the GENERATED fence
    // segment model dresses the ring once it lands (procedural rails until then).
    const woodMat = this.mat("t_darkwood", 0.5, 1.0, 0x4a3b28);
    const fenceAsset = this.assets.glb.fence;
    const postGeos = [], railGeos = [];
    let fenceSize = null;
    if (fenceAsset) {
      const fb = new THREE.Box3().setFromObject(fenceAsset.model);
      fenceSize = new THREE.Vector3();
      fb.getSize(fenceSize);
    }
    const inGate = (a) => {
      let d = a - CP.gateA;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return Math.abs(d) < CP.gateHalf;
    };
    const nPosts = 42;
    for (let i = 0; i < nPosts; i++) {
      const a = (i / nPosts) * Math.PI * 2;
      if (inGate(a)) continue;
      const px = CP.x + Math.cos(a) * CP.r, pz = CP.z + Math.sin(a) * CP.r;
      this.addTree(px, pz, 0.62); // collision circles — nothing squeezes through
      const a2 = ((i + 1) / nPosts) * Math.PI * 2;
      const gap2 = inGate(a2);
      const qx = CP.x + Math.cos(a2) * CP.r, qz = CP.z + Math.sin(a2) * CP.r;
      if (fenceAsset && !gap2) {
        const seg = fenceAsset.model.clone();
        const segLen = Math.hypot(qx - px, qz - pz);
        seg.scale.multiplyScalar(segLen / Math.max(fenceSize.x, fenceSize.z, 0.01));
        seg.position.set((px + qx) / 2, 0, (pz + qz) / 2);
        seg.rotation.y = -Math.atan2(qz - pz, qx - px);
        this.scene.add(seg);
        continue;
      }
      const post = new THREE.BoxGeometry(0.14, 1.05, 0.14);
      post.translate(px, 0.52, pz);
      postGeos.push(post);
      if (gap2) continue;
      for (const ry of [0.45, 0.9]) {
        const rail = new THREE.BoxGeometry(Math.hypot(qx - px, qz - pz) + 0.05, 0.07, 0.07);
        rail.rotateY(-Math.atan2(qz - pz, qx - px));
        rail.translate((px + qx) / 2, ry, (pz + qz) / 2);
        railGeos.push(rail);
      }
    }
    if (postGeos.length) this.scene.add(new THREE.Mesh(mergeGeometries(postGeos), woodMat));
    if (railGeos.length) this.scene.add(new THREE.Mesh(mergeGeometries(railGeos), woodMat));
    // the three tents: one generated model, three owners, three colors
    const tentAsset = this.assets.glb.tent;
    for (const t of CP.tents) {
      const tx = CP.x + Math.cos(t.a) * CP.tentDist;
      const tz = CP.z + Math.sin(t.a) * CP.tentDist;
      if (tentAsset) {
        const m = tentAsset.model.clone();
        m.traverse((o) => {
          if (o.isMesh) {
            o.material = o.material.clone();
            o.material.color = new THREE.Color(t.color);
          }
        });
        m.position.set(tx, 0.02, tz);
        m.rotation.y = t.a + Math.PI / 2;
        this.scene.add(m);
      } else {
        const m = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.5, 4),
          new THREE.MeshStandardMaterial({ color: t.color, roughness: 1 }));
        m.position.set(tx, 0.75, tz);
        this.scene.add(m);
      }
      this.addBox(tx - 1.0, tx + 1.0, 0, 1.4, tz - 1.0, tz + 1.0);
      if (t.id === "red") this.campBed = { x: tx + 1.6, z: tz + 0.4, y: 0 };
      if (t.id === "blue") {
        // the campers' COOL BOX: parked beside the blue tent, restocked with
        // one bottle of wine a day — the camp's answer to the bar fridge
        const bx = tx + Math.cos(t.a + Math.PI / 2) * 1.8;
        const bz = tz + Math.sin(t.a + Math.PI / 2) * 1.8;
        const cbAsset = this.assets.glb.coolbox;
        if (cbAsset) {
          // the GENERATED cooler — the real thing, scuffs and all
          const m = cbAsset.model.clone();
          m.position.set(bx, 0.02, bz);
          m.rotation.y = t.a;
          this.scene.add(m);
        } else {
          const cg = new THREE.Group();
          const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.44, 0.46),
            new THREE.MeshStandardMaterial({ color: 0xdde2e4, roughness: 0.55 }));
          body.position.y = 0.24;
          const lid = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.5),
            new THREE.MeshStandardMaterial({ color: 0x33507a, roughness: 0.5 }));
          lid.position.y = 0.5;
          const handle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.3),
            new THREE.MeshStandardMaterial({ color: 0x33507a, roughness: 0.5 }));
          handle.position.set(0.38, 0.3, 0);
          cg.add(body, lid, handle);
          cg.position.set(bx, 0.02, bz);
          cg.rotation.y = t.a;
          this.scene.add(cg);
        }
        this.addBox(bx - 0.42, bx + 0.42, 0, 0.6, bz - 0.3, bz + 0.3);
        this.coolBox = { x: bx, z: bz, y: 0.3 };
      }
    }
    // Hans's wooden chest by the red tent (unlocked by the rescue)
    const wcAsset = this.assets.glb.woodchest;
    const red = CP.tents.find((t) => t.id === "red");
    const cx = CP.x + Math.cos(red.a) * CP.tentDist + 1.6, cz = CP.z + Math.sin(red.a) * CP.tentDist - 1.4;
    if (wcAsset) {
      const wc = wcAsset.model.clone();
      wc.position.set(cx, 0.02, cz);
      wc.rotation.y = red.a;
      this.scene.add(wc);
    }
    this.addBox(cx - 0.45, cx + 0.45, 0, 0.7, cz - 0.4, cz + 0.4);
    this.campChest = { x: cx, z: cz, y: 0 };
    // where the campers stand
    this.hansPos = { x: CP.x + 2.6, z: CP.z - 1.8, yaw: -2.2 };
    this.emilyPos = { x: CP.x - 2.4, z: CP.z + 2.0, yaw: 0.9 };
    this.timoCampPos = { x: CP.x + 0.5, z: CP.z + 3.2, yaw: Math.PI };
  }
  inCamp(x, z) {
    const CP = CFG.camp;
    return Math.hypot(x - CP.x, z - CP.z) < CP.r - 0.3;
  }

  // ---- update 9/10: the OLD RUINS — a dead medieval village, done properly ----
  buildRuinsVillage() {
    const RV = CFG.ruins;
    const rng = this.rng;
    const A = this.assets;
    // lighter, readable stone — the old tints rendered near-black in the fog
    const stoneMat = this.mat("t_romanstone", 3, 1.2, 0x9a9a90);
    stoneMat.color.setHex(0xcfccc2);
    // ruined masonry: the generated cracked-brick texture. A neutral tint —
    // any stronger and the walls wash out to white in the fog again.
    const stoneMat2 = this.mat("t_ruinbrick", 2.4, 1.2, 0x8a8578);
    if (A.tex.t_ruinbrick) stoneMat2.color.setHex(0xd8d2c6);
    const plankMat = this.mat("t_woodplank", 2, 1, 0x6a5a42);
    const beamMat = this.mat("t_darkwood", 1.4, 0.4, 0x3a3226);
    // packed-earth clearing
    const pad = new THREE.Mesh(new THREE.CircleGeometry(30, 28), this.mat("t_forestfloor", 9, 9, 0x4a4438));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(RV.x, 0.03, RV.z);
    this.scene.add(pad);
    // COBBLED SQUARE + PATHS — a medieval village walks on stone, not dirt.
    // (Uses the generated cobblestone texture; roman stone stands in until
    // the t_cobble generation lands.)
    const cobbleId = A.tex.t_cobble ? "t_cobble" : "t_romanstone";
    const plazaMat = this.mat(cobbleId, 7, 7, 0x8a887e);
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(7.2, 22), plazaMat);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(RV.x, 0.06, RV.z);
    this.scene.add(plaza);
    const pathTo = (cx, cz, w = 2.4) => {
      const len = Math.hypot(cx, cz) + 1;
      const pm = this.mat(cobbleId, Math.max(1, len / 3.4), 1, 0x8a887e);
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(len, w), pm);
      strip.rotation.x = -Math.PI / 2;
      strip.rotation.z = -Math.atan2(cz, cx);
      strip.position.set(RV.x + cx / 2, 0.055, RV.z + cz / 2);
      this.scene.add(strip);
    };
    pathTo(-11, -7);   // to the stone house
    pathTo(11, -9);    // to the church
    pathTo(-1, 11);    // to the bar
    pathTo(-4, -16);   // to the fallen house with the nest
    pathTo(14, 7, 2);  // out toward the broken homes
    const wall = (cx, cy, cz, sx, sy, sz, m = stoneMat) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
      b.position.set(RV.x + cx, cy, RV.z + cz);
      this.scene.add(b);
      this.addBox(RV.x + cx - sx / 2, RV.x + cx + sx / 2, cy - sy / 2, cy + sy / 2, RV.z + cz - sz / 2, RV.z + cz + sz / 2);
    };
    // a BROKEN wall: a run of stacked segments with a jagged crumbling top
    const brokenWall = (cx, cz, len, along, hBase, m = stoneMat) => {
      const segs = Math.max(3, Math.round(len / 1.1));
      const segL = len / segs;
      for (let i = 0; i < segs; i++) {
        const h = Math.max(0.5, hBase * (0.5 + rng() * 0.65));
        const off = (i + 0.5) * segL - len / 2;
        const sx = along === "x" ? segL + 0.04 : 0.42;
        const sz = along === "x" ? 0.42 : segL + 0.04;
        const b = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), m);
        b.position.set(RV.x + cx + (along === "x" ? off : 0), h / 2, RV.z + cz + (along === "x" ? 0 : off));
        b.rotation.y = (rng() - 0.5) * 0.04;
        this.scene.add(b);
      }
      const bx0 = cx - (along === "x" ? len / 2 : 0.21), bx1 = cx + (along === "x" ? len / 2 : 0.21);
      const bz0 = cz - (along === "x" ? 0.21 : len / 2), bz1 = cz + (along === "x" ? 0.21 : len / 2);
      this.addBox(RV.x + bx0, RV.x + bx1, 0, hBase * 0.5, RV.z + bz0, RV.z + bz1);
    };
    // RUBBLE: heaps of fallen stone where walls gave up
    const boulderAsset = A.glb.boulder;
    const rubble = (cx, cz, n = 5, spread = 1.4) => {
      for (let i = 0; i < n; i++) {
        const a = rng() * Math.PI * 2, d = rng() * spread;
        if (boulderAsset && rng() < 0.55) {
          const rb = boulderAsset.model.clone();
          const s = 0.16 + rng() * 0.2;
          rb.scale.multiplyScalar(s);
          rb.position.set(RV.x + cx + Math.cos(a) * d, -0.12 * s, RV.z + cz + Math.sin(a) * d);
          rb.rotation.y = rng() * Math.PI * 2;
          this.scene.add(rb);
        } else {
          const st = new THREE.Mesh(new THREE.BoxGeometry(0.28 + rng() * 0.3, 0.2 + rng() * 0.2, 0.24 + rng() * 0.3), rng() < 0.5 ? stoneMat : stoneMat2);
          st.position.set(RV.x + cx + Math.cos(a) * d, 0.1, RV.z + cz + Math.sin(a) * d);
          st.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.4);
          this.scene.add(st);
        }
      }
    };
    // a fallen charred roof BEAM leaning where the roof used to be
    const beam = (cx, cz, yaw, len = 3.4, tilt = 0.5) => {
      const bm = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, len, 6), beamMat);
      bm.rotation.set(Math.PI / 2 - tilt, yaw, 0, "YXZ");
      bm.position.set(RV.x + cx, Math.sin(tilt) * len * 0.4, RV.z + cz);
      this.scene.add(bm);
    };
    // the dry FOUNTAIN in the village square — large, carved, and BONE dry.
    // The generated model dresses the square when it loads; the procedural
    // stone fountain stays as the fallback.
    const fnAsset = this.assets.glb.fountain;
    if (fnAsset) {
      const fn = fnAsset.model.clone();
      const fnB = new THREE.Box3().setFromObject(fn);
      const fnS = new THREE.Vector3(); fnB.getSize(fnS);
      fn.scale.multiplyScalar(5.4 / Math.max(fnS.x, fnS.z, 0.01)); // footprint rules — the square deserves a LARGE centerpiece
      fn.position.set(RV.x, 0.02, RV.z);
      this.scene.add(fn);
    } else {
      const fBasin = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 2.9, 0.95, 18, 1, true), stoneMat);
      fBasin.position.set(RV.x, 0.48, RV.z);
      const fRim = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.16, 8, 20), stoneMat);
      fRim.rotation.x = Math.PI / 2;
      fRim.position.set(RV.x, 0.96, RV.z);
      const fFloor = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.65, 0.4, 18), stoneMat2);
      fFloor.position.set(RV.x, 0.2, RV.z);
      const fPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 2.0, 10), stoneMat);
      fPillar.position.set(RV.x, 1.35, RV.z);
      const fBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.55, 0.4, 14, 1, true), stoneMat);
      fBowl.position.set(RV.x, 2.35, RV.z);
      const fBowlFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.1, 14), stoneMat2);
      fBowlFloor.position.set(RV.x, 2.25, RV.z);
      this.scene.add(fBasin, fRim, fFloor, fPillar, fBowl, fBowlFloor);
    }
    this.addBox(RV.x - 2.7, RV.x + 2.7, 0, 1.0, RV.z - 2.7, RV.z + 2.7);
    // THE STONE HOUSE (intact): a bed and a chest behind thick walls — safe
    const H = { x: -11, z: -7, w: 6.2, d: 5.2, h: 2.7 };
    this.ruinsHouse = { x0: RV.x + H.x - H.w / 2, x1: RV.x + H.x + H.w / 2, z0: RV.z + H.z - H.d / 2, z1: RV.z + H.z + H.d / 2 };
    wall(H.x, H.h / 2, H.z - H.d / 2, H.w, H.h, 0.4);                        // north
    wall(H.x - H.w / 2, H.h / 2, H.z, 0.4, H.h, H.d);                        // west
    wall(H.x + H.w / 2, H.h / 2, H.z, 0.4, H.h, H.d);                        // east
    wall(H.x - 1.9, H.h / 2, H.z + H.d / 2, H.w - 3.8, H.h, 0.4);            // south, door east
    wall(H.x + 2.2, H.h / 2, H.z + H.d / 2, 1.8, H.h, 0.4);
    wall(H.x + 0.55, H.h - 0.35, H.z + H.d / 2, 1.5, 0.7, 0.4);              // lintel
    const roof = new THREE.Mesh(new THREE.BoxGeometry(H.w + 0.6, 0.16, H.d + 0.6), plankMat);
    roof.position.set(RV.x + H.x, H.h + 0.08, RV.z + H.z);
    this.scene.add(roof);
    const hbAsset = this.assets.glb.hutbed;
    if (hbAsset) {
      const b = hbAsset.model.clone();
      b.position.set(RV.x + H.x - 1.6, 0.05, RV.z + H.z - 1.2);
      b.rotation.y = Math.PI / 2;
      this.scene.add(b);
    }
    this.addBox(RV.x + H.x - 2.4, RV.x + H.x - 0.8, 0, 0.7, RV.z + H.z - 2.2, RV.z + H.z - 0.2);
    this.beds.push({ x: RV.x + H.x - 1.6, z: RV.z + H.z - 1.2, y: 0.05, label: "ruins" });
    const scAsset = this.assets.glb.storagechest;
    if (scAsset) {
      const sc = scAsset.model.clone();
      sc.position.set(RV.x + H.x + 1.9, 0.02, RV.z + H.z - 1.6);
      sc.rotation.y = -Math.PI / 2;
      this.scene.add(sc);
    }
    this.addBox(RV.x + H.x + 1.5, RV.x + H.x + 2.3, 0, 0.7, RV.z + H.z - 2.0, RV.z + H.z - 1.2);
    this.ruinsChest = { x: RV.x + H.x + 1.9, z: RV.z + H.z - 1.6, y: 0 };
    // Timo hides tucked into the far corner of the stone house, sitting
    this.timoRuinsPos = { x: RV.x + H.x - 2.2, z: RV.z + H.z + 1.7, yaw: 2.23 };
    // THE CHURCH: a half-destroyed house of god. A tall gabled facade with
    // the doorway, window openings down the standing side, one side wall
    // crumbled to waist height, roof long gone — beams and rubble inside,
    // rows of rotting pews still facing the altar.
    const C = { x: 11, z: -9, w: 7, d: 11, h: 4.4 };
    this.ruinsChurch = { x0: RV.x + C.x - C.w / 2, x1: RV.x + C.x + C.w / 2, z0: RV.z + C.z - C.d / 2, z1: RV.z + C.z + C.d / 2 };
    // north wall (behind the altar) with a tall broken window opening
    wall(C.x - 2.4, C.h / 2, C.z - C.d / 2, 2.2, C.h, 0.45);
    wall(C.x + 2.4, C.h / 2, C.z - C.d / 2, 2.2, C.h, 0.45);
    wall(C.x, 0.6, C.z - C.d / 2, 1.8, 1.2, 0.45);                            // under the window
    wall(C.x, C.h - 0.5, C.z - C.d / 2, 1.8, 1.0, 0.45);                      // over the window
    // east wall: two arched-window openings between pillars
    wall(C.x + C.w / 2, C.h / 2, C.z - 4.4, 0.45, C.h, 2.2);
    wall(C.x + C.w / 2, C.h / 2, C.z, 0.45, C.h, 1.6);
    wall(C.x + C.w / 2, C.h / 2, C.z + 4.4, 0.45, C.h, 2.2);
    wall(C.x + C.w / 2, 0.55, C.z - 2.1, 0.45, 1.1, 2.5);                     // sills
    wall(C.x + C.w / 2, 0.55, C.z + 2.1, 0.45, 1.1, 2.5);
    wall(C.x + C.w / 2, C.h - 0.45, C.z - 2.1, 0.45, 0.9, 2.5);               // lintel band
    wall(C.x + C.w / 2, C.h - 0.45, C.z + 2.1, 0.45, 0.9, 2.5);
    // west wall: collapsed to a jagged waist-high ruin
    brokenWall(C.x - C.w / 2, C.z, C.d - 1, "z", 1.5, stoneMat);
    rubble(C.x - C.w / 2 - 0.9, C.z - 1.5, 6, 1.8);
    rubble(C.x - C.w / 2 + 0.9, C.z + 2.5, 4, 1.4);
    // south FACADE: doorway + a broken gable climbing over it
    wall(C.x - 2.5, 1.5, C.z + C.d / 2, 2.0, 3.0, 0.45);
    wall(C.x + 2.5, 1.5, C.z + C.d / 2, 2.0, 3.0, 0.45);
    wall(C.x, 3.45, C.z + C.d / 2, C.w, 0.9, 0.45);                           // over the door
    wall(C.x - 1.4, 4.5, C.z + C.d / 2, 2.4, 1.2, 0.45);                      // gable, one shoulder
    wall(C.x - 0.2, 5.3, C.z + C.d / 2, 1.4, 0.9, 0.45);                      // gable, broken peak
    // inside: pews, fallen beams, and the altar under the empty window
    const altAsset = A.glb.altar;
    if (altAsset) {
      const al = altAsset.model.clone();
      al.position.set(RV.x + C.x, 0.02, RV.z + C.z - C.d / 2 + 1.3);
      this.scene.add(al);
    } else {
      wall(C.x, 0.55, C.z - C.d / 2 + 1.3, 1.6, 1.1, 0.8, stoneMat2);
    }
    this.addBox(RV.x + C.x - 0.8, RV.x + C.x + 0.8, 0, 1.2, RV.z + C.z - C.d / 2 + 0.9, RV.z + C.z - C.d / 2 + 1.7);
    this.altar = { x: RV.x + C.x, z: RV.z + C.z - C.d / 2 + 2.2, y: 0 };
    for (let row = 0; row < 4; row++) {
      const pz = C.z - 0.6 + row * 1.5;
      for (const side of [-1.6, 1.6]) {
        const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.09, 0.5), plankMat);
        seat.position.set(RV.x + C.x + side, 0.5, RV.z + pz);
        const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.55, 0.08), plankMat);
        back.position.set(RV.x + C.x + side, 0.82, RV.z + pz + 0.24);
        back.rotation.x = -0.08;
        const legs = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.5, 0.08), beamMat);
        legs.position.set(RV.x + C.x + side, 0.25, RV.z + pz);
        this.scene.add(seat, back, legs);
        this.addBox(RV.x + C.x + side - 1.2, RV.x + C.x + side + 1.2, 0, 1.0, RV.z + pz - 0.3, RV.z + pz + 0.3);
      }
    }
    beam(C.x - 1.5, C.z - 2.5, 0.6, 4.2, 0.55);
    beam(C.x + 1.8, C.z + 1.8, -1.1, 3.6, 0.4);
    rubble(C.x + 1.2, C.z - 3.6, 5, 1.2);
    // THE BAR: an actual abandoned tavern inside a broken building — half a
    // roof, a proper counter with stools, a bottle shelf on the back wall,
    // a cold fridge, rubble where the roof came down, and a forgotten chest.
    const B = { x: -1, z: 11, w: 6.5, d: 5.5, h: 2.5 };
    wall(B.x, B.h / 2, B.z + B.d / 2, B.w, B.h, 0.4, stoneMat2);             // south (intact, holds the roof)
    wall(B.x - B.w / 2, B.h / 2, B.z + 1.1, 0.4, B.h, B.d - 2.2, stoneMat2); // west, rear half standing
    brokenWall(B.x - B.w / 2, B.z - 1.9, 1.7, "z", 1.3, stoneMat2);          // west, front crumbled
    wall(B.x + B.w / 2, B.h / 2, B.z, 0.4, B.h, B.d, stoneMat2);             // east + window hole
    wall(B.x - 2.1, B.h / 2, B.z - B.d / 2, B.w - 4.2, B.h, 0.4, stoneMat2); // north, door east
    brokenWall(B.x + 2.3, B.z - B.d / 2, 1.9, "x", 1.6, stoneMat2);          // north, jagged by the door
    const halfRoof = new THREE.Mesh(new THREE.BoxGeometry(B.w + 0.5, 0.14, B.d / 2 + 0.3), plankMat);
    halfRoof.position.set(RV.x + B.x, B.h + 0.07, RV.z + B.z + B.d / 4);
    halfRoof.rotation.x = 0.06;
    this.scene.add(halfRoof);
    beam(B.x - 1.6, B.z - 1.2, 0.9, 3.2, 0.45);
    rubble(B.x - 2.6, B.z - 1.8, 6, 1.3);
    // the counter: two of Bill's tables pushed together, stools in front
    const tAsset = A.glb.table;
    for (const off of [-0.8, 0.8]) {
      if (tAsset) {
        const tm = tAsset.model.clone();
        tm.position.set(RV.x + B.x + off, 0.02, RV.z + B.z + 0.8);
        this.scene.add(tm);
      }
    }
    for (const sx of [-1.4, -0.2, 1.0]) {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.52, 8), beamMat);
      stool.position.set(RV.x + B.x + sx, 0.26, RV.z + B.z - 0.15);
      stool.rotation.y = rng() * 2;
      this.scene.add(stool);
    }
    // the back-bar: two shelf boards on the south wall, bottles still standing
    for (const sy of [1.25, 1.75]) {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.07, 0.32), plankMat);
      shelf.position.set(RV.x + B.x - 0.4, sy, RV.z + B.z + B.d / 2 - 0.38);
      this.scene.add(shelf);
      for (let bi = 0; bi < 5; bi++) {
        if (rng() < 0.3) continue; // looters took a few
        const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.3, 7),
          new THREE.MeshStandardMaterial({ color: bi % 2 ? 0x2e4a2a : 0x4a2530, roughness: 0.25 }));
        bot.position.set(RV.x + B.x - 1.8 + bi * 0.72 + rng() * 0.2, sy + 0.19, RV.z + B.z + B.d / 2 - 0.38);
        this.scene.add(bot);
      }
    }
    this.addBox(RV.x + B.x - 1.6, RV.x + B.x + 1.6, 0, 0.9, RV.z + B.z + 0.1, RV.z + B.z + 1.5);
    this.barTable = { x: RV.x + B.x - 0.8, z: RV.z + B.z + 0.8, y: 0.82 };
    // a tinderbox someone left on the counter (a fresh one appears each dawn)
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.15),
      new THREE.MeshStandardMaterial({ color: 0x6a6d70, roughness: 0.65, metalness: 0.4 }));
    tb.position.set(RV.x + B.x - 0.8, 0.88, RV.z + B.z + 0.8);
    tb.rotation.y = 0.5;
    this.scene.add(tb);
    this.barTinderMesh = tb;
    const frAsset = this.assets.glb.fridge;
    if (frAsset) {
      const fr = frAsset.model.clone();
      fr.position.set(RV.x + B.x + 2.4, 0.02, RV.z + B.z + 1.6);
      fr.rotation.y = -Math.PI / 2;
      this.scene.add(fr);
    }
    this.addBox(RV.x + B.x + 1.95, RV.x + B.x + 2.85, 0, 1.8, RV.z + B.z + 1.15, RV.z + B.z + 2.05);
    this.fridge = { x: RV.x + B.x + 2.4, z: RV.z + B.z + 1.6, y: 0 };
    // the bar's treasure chest joins the world chest list (triple loot)
    const chAsset = this.assets.glb.chest;
    if (chAsset) {
      const ch = chAsset.model.clone();
      ch.position.set(RV.x + B.x - 2.3, 0.02, RV.z + B.z - 1.4);
      ch.rotation.y = 0.8;
      this.scene.add(ch);
      this.addBox(RV.x + B.x - 2.75, RV.x + B.x - 1.85, 0, 0.6, RV.z + B.z - 1.75, RV.z + B.z - 1.05);
      this.chests.push({ x: RV.x + B.x - 2.3, z: RV.z + B.z - 1.4, y: 0, opened: false, knife: false, mesh: ch, snake: false, treasure: true });
    }
    // DESTROYED HOMES: real house footprints reduced to jagged corners,
    // doorway stumps, fallen beams and heaps of their own stone
    // house ruin 1 (west of the square): an L of broken walls + doorway stump
    brokenWall(-14, 8, 5, "x", 1.9, stoneMat2);
    brokenWall(-16.4, 10.2, 4, "z", 1.5, stoneMat2);
    wall(-11.4, 1.1, 8, 0.5, 2.2, 0.42, stoneMat2);    // door jamb still standing
    beam(-14.6, 9.6, 0.4, 3.4, 0.5);
    rubble(-13, 10.5, 7, 2);
    rubble(-16.2, 7.4, 4, 1.2);
    // house ruin 2 (east): three wall runs, one taller gable corner
    brokenWall(14, 6, 5.4, "x", 1.7, stoneMat);
    brokenWall(16.6, 8.2, 4.2, "z", 1.9, stoneMat);
    wall(16.6, 1.6, 6.1, 0.42, 3.2, 0.5, stoneMat);    // the corner that refused to fall
    beam(15, 7.5, -0.7, 3.8, 0.5);
    rubble(14.8, 7.2, 8, 2.2);
    // house ruin 3 (south): mostly a floorprint and rubble
    brokenWall(2, -14, 5.6, "x", 1.2, stoneMat2);
    brokenWall(4.6, -15.8, 3.4, "z", 0.9, stoneMat);
    rubble(3, -15.4, 9, 2.4);
    beam(2.6, -14.8, 1.3, 3.0, 0.35);
    // the NEST house: four jagged broken walls, open sky, hatchlings inside
    const N = { x: -4, z: -16 };
    brokenWall(N.x, N.z - 3, 6, "x", 1.6, stoneMat);
    brokenWall(N.x - 3, N.z, 6, "z", 1.4, stoneMat2);
    brokenWall(N.x + 3, N.z, 6, "z", 1.6, stoneMat);
    brokenWall(N.x - 1.2, N.z + 3, 3.4, "x", 1.2, stoneMat2);
    rubble(N.x + 2.2, N.z + 2.6, 5, 1.4);
    const nestAsset = this.assets.glb.nest;
    if (nestAsset) {
      const nm = nestAsset.model.clone();
      const bb = new THREE.Box3().setFromObject(nm);
      const size = new THREE.Vector3(); bb.getSize(size);
      nm.scale.set(nm.scale.x * (5.2 / Math.max(size.x, size.z)), nm.scale.y * (0.8 / size.y), nm.scale.z * (5.2 / Math.max(size.x, size.z)));
      nm.position.set(RV.x + N.x, 0.03, RV.z + N.z);
      this.scene.add(nm);
    }
    this.spinoNest = { x: RV.x + N.x, z: RV.z + N.z };
    // the dead: a fallen T-Rex and the villagers the forest kept
    const tsAsset = this.assets.glb.trexskel;
    if (tsAsset) {
      const ts = tsAsset.model.clone();
      ts.position.set(RV.x + 6, 0.05, RV.z + 16);
      ts.rotation.y = 2.3;
      this.scene.add(ts);
    }
    const hsAsset = this.assets.glb.humanskel;
    for (const [sx, sz, sy] of [[-6, 4, 1.2], [9, -2, 4.4], [-2, 18, 0.4]]) {
      if (!hsAsset) break;
      const hs = hsAsset.model.clone();
      hs.position.set(RV.x + sx, 0.04, RV.z + sz);
      hs.rotation.y = sy;
      this.scene.add(hs);
    }
  }
  inRuinsHouse(x, z) {
    const h = this.ruinsHouse;
    return h && x > h.x0 + 0.2 && x < h.x1 - 0.2 && z > h.z0 + 0.2 && z < h.z1 - 0.2;
  }
  inChurch(x, z) {
    const c = this.ruinsChurch;
    return c && x > c.x0 + 0.2 && x < c.x1 - 0.2 && z > c.z0 + 0.2 && z < c.z1 - 0.2;
  }

  // player-made campfires: light anywhere, burn for a minute
  // ---- update 16: the ROCKY MOUNTAIN — grey stone, dead wood, thin air ----
  buildMountain() {
    const M = CFG.mountain;
    const rng = this.rng;
    // the DUNGEON's frame is declared FIRST so the terrain sheet below can
    // carve its passage — geometry is built further down
    const CV = M.cave;
    const caveY = this.mountainH(CV.x, CV.z);
    const ux = -Math.SQRT1_2, uz = -Math.SQRT1_2;   // s runs INTO the mountain
    const vx = -uz, vz = ux;                         // t is lateral
    const L = (s, t) => ({ x: CV.x + ux * s + vx * t, z: CV.z + uz * s + vz * t });
    const SPINE = [[0, 0], [16, 0], [30, 9], [44, -8], [58, 6], [72, 0]];
    const HW = 5.0;                             // update 28: a gallery, not a squeeze
    const ANTE = { s0: 26, s1: 46, t: 12 };     // the rock hall at the double bend
    const CH = { s0: 72, s1: 112, t: 21 };      // the GRAND HALL — the wolves' den
    const CORR = { s0: 112, s1: 122, hw: 3.2 }; // exit passage out the hall's far wall
    const SANCTUM = { s0: 122, s1: 142, t: 11 };// the statue room at the very end
    this.dungeon = { y: caveY, ent: { x: CV.x, z: CV.z }, ux, uz, vx, vz, spine: SPINE, hw: HW, ante: ANTE, chamber: CH, corr: CORR, sanctum: SANCTUM };
    // displaced terrain sheet: rock where the mountain rises, the skirt
    // dives under the grass where it doesn't
    const span = M.r * 2 + 20;
    const geo = new THREE.PlaneGeometry(span, span, 110, 110);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const vIn = new Uint8Array(pos.count), vSunk = new Uint8Array(pos.count);   // update 79
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + M.cx, z = pos.getZ(i) + M.cz;
      let h = this.mountainH(x, z);
      // carve the tunnel: sheet vertices that would cross the passage at eye
      // level sink under the dungeon floor. High rock stays — from inside its
      // underside is backface-culled anyway, and outside the face is whole.
      if (this.inDungeon(x, z)) {
        // the deep rooms (grand hall + sanctum) vault far higher — they sit
        // under the peak, where the rock towers above even the taller band
        const rs = (x - CV.x) * ux + (z - CV.z) * uz;
        vIn[i] = 1;
        if (h < caveY + (rs > 70 ? 13.5 : 8)) { h = caveY - 0.55; vSunk[i] = 1; }
      }
      pos.setY(i, h > 0.02 ? h + 0.04 : -1.6);   // update 74: below the hills' deepest hollow (it showed as grey rock in every dip)
    }
    // update 79: where the sunk strip meets rock kept high INSIDE the passage, the sheet climbed from under the floor to
    // above the roof within one grid cell - a grey slope standing across the mine. Those triangles are dropped (the roof
    // slabs cover the gap from above); the slopes down into the strip from OUTSIDE the passage stay, hidden by the liners
    { const idx = geo.index.array, keep = [];
      for (let k = 0; k < idx.length; k += 3) { const a = idx[k], b = idx[k + 1], c = idx[k + 2];
        const sunk = vSunk[a] + vSunk[b] + vSunk[c], high = (vIn[a] && !vSunk[a]) + (vIn[b] && !vSunk[b]) + (vIn[c] && !vSunk[c]);
        if (sunk > 0 && high > 0) continue; keep.push(a, b, c); }
      geo.setIndex(keep); }
    geo.computeVertexNormals();
    const rockGround = new THREE.Mesh(geo, this.mat("t_rock", 34, 34, 0x74776f));
    rockGround.position.set(M.cx, 0, M.cz);
    this.scene.add(rockGround);
    // dead wood instead of living forest (count 46, unchanged since u16).
    // Update 24: on the WALKABLE lower slope (below the anchor cliffs) every
    // fifth would-be tree becomes a crackable rock instead — 80% of the
    // surface trees remain, the shelf keeps all of its wood.
    const dtA = this.assets.glb.deadtree;
    this.slopeRockSpots = [];
    let placed = 0, guard = 0, surfaceN = 0;
    while (placed < (M.deadTrees || 46) && guard++ < 16000) {   // update 74: the whole circle, four times the wood
      const a = rng() * Math.PI * 2;
      const d = 115 + rng() * 175;
      const x = M.cx + Math.cos(a) * d, z = M.cz + Math.sin(a) * d;
      if (Math.abs(x) > CFG.world.laySquare - 4 || Math.abs(z) > CFG.world.laySquare - 4) continue;
      if (Math.hypot(x - M.hut.x, z - M.hut.z) < 14) continue;
      if (Math.hypot(x - M.cave.x, z - M.cave.z) < 15) continue;
      if (this.inDungeon(x, z)) continue;   // update 74
      const h = this.mountainH(x, z);
      if (h < 0.3) continue;
      if (d > M.cliffLo && ++surfaceN % 5 === 0) {
        this.slopeRockSpots.push([x, z]);   // a rock will stand here instead
        placed++;
        continue;
      }
      let m;
      if (dtA) {
        m = dtA.model.clone();
        m.scale.multiplyScalar(0.75 + rng() * 0.5);
      } else {
        m = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.3, 5.4, 6),
          new THREE.MeshStandardMaterial({ color: 0x5a5148, roughness: 1 }));
        trunk.position.y = 2.7;
        m.add(trunk);
      }
      m.position.set(x, h, z);
      m.rotation.y = rng() * Math.PI * 2;
      this.scene.add(m);
      this.addTree(x, z, 0.6);
      (this.deadTrees ||= []).push({ x, z });   // trike horns get stuck in these
      placed++;
    }
    // THE WOLF DUNGEON (update 23) — grown into the expanded map: a longer
    // crystal-lit tunnel boring diagonally from the high shelf INTO the
    // mountain's heart, widening into a rock-hall ANTECHAMBER halfway, and
    // ending in a grand chamber where the statue guards the silver.
    const rockMat = this.mat("t_rock", 3, 2, 0x63665f);
    const darkRock = this.mat("t_minefloor", 4, 4, 0x4a3a2a);   // update 74: the mine's soil floor
    const mineRock = this.mat("t_minerock", 3, 2, 0x3a3028); mineRock.fog = false; darkRock.fog = false;   // update 74: the emerald mine's rock on the walls and the vault; no fog inside (fogged far walls read as daylight openings)
    // craggy wall builder: short rotated rock boxes stepped along a line
    // update 80: the mouth of the mine is STONE - grey rock on every piece within the first thirty metres (the brown
    // mine rock read as wood beams round the arch), and the liner behind every wall run is ONE strip, not a row of
    // boxes: no slit between two boxes can show the sky again
    const entRock = this.mat("t_rock", 3, 2, 0x6e716a); entRock.fog = true;   /* update 98: fogged like the rock outside (unfogged it stood out dark as timber from outside) */
    const wallRun = (s0, t0, s1, t1, gapFn, hMul = 1) => {
      const len = Math.hypot(s1 - s0, t1 - t0);
      const n = Math.max(1, Math.round(len / 2.7));
      const nearMouth = (s0 + s1) / 2 < 28;
      { const steps = Math.max(2, Math.ceil((len + 3) / 0.5)), v = [], idx = [], uv = [], yb = caveY - 0.4, yt = caveY + 10 * hMul - 0.4; let prev = -1, row = 0;
        for (let i = 0; i <= steps; i++) { const kk = -1.5 / len + (len + 3) / len * i / steps; let sS = s0 + (s1 - s0) * kk, tS = t0 + (t1 - t0) * kk; if (sS < -0.3 && t0 === t1 && Math.abs(t0) > 3) sS = -0.3;
          if (gapFn && gapFn(sS, tS)) { prev = -1; continue; } const q = L(sS, tS); v.push(q.x, yb, q.z, q.x, yt, q.z); uv.push(i * 0.5 / 4, 0, i * 0.5 / 4, 10 * hMul / 4); if (prev >= 0) { const a = prev * 2, b = row * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); } prev = row; row++; }
        if (idx.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const mat = (nearMouth ? entRock : mineRock).clone(); mat.side = THREE.DoubleSide; this.scene.add(new THREE.Mesh(g, mat)); } }
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        const s = s0 + (s1 - s0) * k, t = t0 + (t1 - t0) * k;
        if (gapFn && gapFn(s, t)) continue;
        const p = L(s + (rng() - 0.5) * 0.8, t + (rng() - 0.5) * 0.9);
        const bh = (5.6 + rng() * 1.6) * hMul;
        const b = new THREE.Mesh(new THREE.BoxGeometry(3.0 + rng() * 1.4, bh, 1.6 + rng() * 0.9), s < 28 ? entRock : mineRock);
        b.position.set(p.x, caveY + bh * 0.46 + rng() * 0.5, p.z);
        b.rotation.y = -Math.PI / 4 + Math.atan2(t1 - t0, s1 - s0) + (rng() - 0.5) * 0.55;
        b.rotation.z = (rng() - 0.5) * 0.14;   // tilted slabs, not fitted panels
        this.scene.add(b);
        this.addBox(p.x - 1.55, p.x + 1.55, caveY, caveY + 6.4 * hMul, p.z - 1.55, p.z + 1.55);
      }
    };
    // tunnel side walls hug the spine at ±(HW + 0.9) — but never build INSIDE
    // the antechamber or past the grand chamber's mouth
    // the fence is wider past s1 so a bend-segment's END pieces never jut
    // across the junction where the tunnel leaves the hall
    const inAnte = (s, t) => s > ANTE.s0 - 0.8 && s < ANTE.s1 + 2.4 && Math.abs(t) < ANTE.t + 2.4;
    for (let i = 0; i < SPINE.length - 1; i++) {
      const [a0, b0] = SPINE[i], [a1, b1] = SPINE[i + 1];
      const dx = a1 - a0, dz = b1 - b0, dl = Math.hypot(dx, dz);
      const nx = -dz / dl, nz = dx / dl;   // local normal
      for (const side of [1, -1]) {
        wallRun(a0 + nx * side * (HW + 0.9), b0 + nz * side * (HW + 0.9),
          a1 + nx * side * (HW + 0.9), b1 + nz * side * (HW + 0.9),
          (s, t) => inAnte(s, t) || s > CH.s0);
      }
    }
    /* update 98: the outer side of every bend in the tunnel. The two wall runs part there like an open book, and the sky and
       the slope showed through the wedge between them (four places; the worst at the third bend). A curved strip of rock
       closes each wedge, round the bend at the walls' own distance, with a rock piece and a collider on it; never inside a
       room. The last piece joins the tunnel's wall to the grand hall's doorway. */
    { const inRoom = (s, t) => (s > ANTE.s0 - 0.2 && s < ANTE.s1 + 0.2 && Math.abs(t) < ANTE.t + 0.2) || (s > CH.s0 - 0.05 && Math.abs(t) < CH.t);
      const strip = (path, hMul = 1) => { const v = [], idx = [], uv = [], yb = caveY - 0.4, yt = caveY + 10 * hMul - 0.4; let prev = -1, row = 0, acc = 0, last = null;
        for (const [sS, tS] of path) { if (inRoom(sS, tS)) { prev = -1; last = null; continue; } const q = L(sS, tS); if (last) acc += Math.hypot(q.x - last.x, q.z - last.z); last = q;
          v.push(q.x, yb, q.z, q.x, yt, q.z); uv.push(acc / 4, 0, acc / 4, 10 * hMul / 4); if (prev >= 0) { const a = prev * 2, b = row * 2; idx.push(a, b, a + 1, b, b + 1, a + 1); } prev = row; row++; }
        if (!idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
        const mat = mineRock.clone(); mat.side = THREE.DoubleSide; this.scene.add(new THREE.Mesh(g, mat));
        for (let i = 0; i < path.length; i += 2) { const [sS, tS] = path[i]; if (inRoom(sS, tS)) continue; const q = L(sS, tS); this.addBox(q.x - 0.7, q.x + 0.7, caveY, caveY + 6.4, q.z - 0.7, q.z + 0.7); } };
      const R = HW + 1.1, rockAt = (sS, tS, a) => { if (inRoom(sS, tS)) return; const q = L(sS, tS), bh = 6.2;
        const b = new THREE.Mesh(new THREE.BoxGeometry(3.2, bh, 2.0), mineRock); b.position.set(q.x, caveY + bh * 0.46, q.z); b.rotation.y = -Math.PI / 4 + a; this.scene.add(b); };
      for (let i = 1; i < SPINE.length - 1; i++) {
        const [a0, b0] = SPINE[i - 1], [a1, b1] = SPINE[i], [a2, b2] = SPINE[i + 1];
        const d1 = [a1 - a0, b1 - b0], d2 = [a2 - a1, b2 - b1], l1 = Math.hypot(...d1), l2 = Math.hypot(...d2);
        const cr = d1[0] * d2[1] - d1[1] * d2[0], side = cr > 0 ? -1 : 1;   // turning toward +t: the outer side is -t
        const n1 = Math.atan2(side * d1[0] / l1, -side * d1[1] / l1), n2 = Math.atan2(side * d2[0] / l2, -side * d2[1] / l2);
        let da = n2 - n1; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        const path = [], steps = Math.max(4, Math.ceil(Math.abs(da) * R / 0.4)) + 4;
        for (let k = -2; k <= steps - 2; k++) { const a = n1 + da * k / (steps - 4); path.push([a1 + Math.cos(a) * R, b1 + Math.sin(a) * R]); }
        strip(path); const am = n1 + da / 2; rockAt(a1 + Math.cos(am) * (R + 0.7), b1 + Math.sin(am) * (R + 0.7), Math.atan2(-Math.cos(am), Math.sin(am)));
      }
      { const [a0, b0] = SPINE[SPINE.length - 2], [a1, b1] = SPINE[SPINE.length - 1], dl = Math.hypot(a1 - a0, b1 - b0);
        for (const side of [1, -1]) { const ex = a1 + (-(b1 - b0) / dl) * side * (HW + 0.9), ez = b1 + ((a1 - a0) / dl) * side * (HW + 0.9), sx = ex - (a1 - a0) / dl * 3, sz = ez - (b1 - b0) / dl * 3;
          const tt = side * (HW + 1.6), path = []; for (let k = 0; k <= 10; k++) { const f = k / 10; path.push([sx + (CH.s0 - 0.06 - sx) * f, sz + (tt - sz) * f]); } strip(path, 1.2); } }
    }
    // antechamber perimeter — openings where the tunnel enters (t≈6.4 on the
    // near wall) and leaves (t≈-6 on the far wall)
    wallRun(ANTE.s0, -ANTE.t, ANTE.s1, -ANTE.t);
    wallRun(ANTE.s0, ANTE.t, ANTE.s1, ANTE.t);
    wallRun(ANTE.s0, -ANTE.t, ANTE.s0, ANTE.t, (s, t) => Math.abs(t - 6.4) < HW + 1.2);
    wallRun(ANTE.s1, -ANTE.t, ANTE.s1, ANTE.t, (s, t) => Math.abs(t + 6) < HW + 1.2);
    // GRAND HALL perimeter (update 28: tall walls under a high vault) — one
    // opening where the tunnel arrives, one where the exit passage leaves
    wallRun(CH.s0, -CH.t, CH.s1, -CH.t, null, 1.9);
    wallRun(CH.s0, CH.t, CH.s1, CH.t, null, 1.9);
    wallRun(CH.s1, -CH.t, CH.s1, CH.t, (s, t) => Math.abs(t) < CORR.hw + 1.3, 1.9);
    wallRun(CH.s0, -CH.t, CH.s0, CH.t, (s, t) => Math.abs(t) < HW + 1.2, 1.9);
    // the exit passage walls, and the SANCTUM behind it — the statue's room
    for (const side of [1, -1]) {
      wallRun(CORR.s0 + 1.2, side * (CORR.hw + 0.9), CORR.s1 - 1.2, side * (CORR.hw + 0.9));
    }
    wallRun(SANCTUM.s0, -SANCTUM.t, SANCTUM.s1, -SANCTUM.t, null, 1.5);
    wallRun(SANCTUM.s0, SANCTUM.t, SANCTUM.s1, SANCTUM.t, null, 1.5);
    wallRun(SANCTUM.s1, -SANCTUM.t, SANCTUM.s1, SANCTUM.t, null, 1.5);
    wallRun(SANCTUM.s0, -SANCTUM.t, SANCTUM.s0, SANCTUM.t, (s, t) => Math.abs(t) < CORR.hw + 1.3, 1.5);
    // floors + roofs: rotated slabs along the spine, one big slab per chamber.
    // The first roof strip is VISIBLE on the shelf — it reads as the rocky
    // mound the cave mouth is carved into.
    const slab = (sMid, tMid, len, wid, y, h, mat2) => {
      const p = L(sMid, tMid);
      const b = new THREE.Mesh(new THREE.BoxGeometry(len, h, wid), mat2);
      b.position.set(p.x, y, p.z);
      b.rotation.y = -Math.PI / 4;
      this.scene.add(b);
      return b;
    };
    for (let i = 0; i < SPINE.length - 1; i++) {
      const [a0, b0] = SPINE[i], [a1, b1] = SPINE[i + 1];
      const mid = [(a0 + a1) / 2, (b0 + b1) / 2];
      const len = Math.hypot(a1 - a0, b1 - b0) + 4.5;
      const rot = Math.atan2(b1 - b0, a1 - a0);
      /* update 98: every strip a little apart in height - where two strips overlapped at a bend their faces lay in one plane and
         the soil flickered (and the vault above it) */
      const roof = slab(mid[0], mid[1], len, HW * 2 + 5, caveY + 5.9 + 0.02 * i, 1.4, mid[0] < 28 ? entRock : mineRock);   // update 80: the mouth's roof strip is grey stone too
      roof.rotation.y = -Math.PI / 4 + rot;
      const floor = slab(mid[0], mid[1], len, HW * 2 + 5, caveY - 0.31 - 0.015 * i, 0.6, darkRock);
      floor.rotation.y = -Math.PI / 4 + rot;
    }
    /* update 98: the outer corner of a bend had neither floor nor roof (the two strips stop short of it): you looked down at the
       slope and up at the sky there. A round floor and roof at every bend outside the rooms, set a hair apart from the strips. */
    for (let i = 1; i < SPINE.length - 1; i++) {
      const [bs, bt] = SPINE[i]; if (bs > ANTE.s0 - 6 && bs < ANTE.s1 + 1) continue;
      const p = L(bs, bt), R = HW + 2.6;
      const fl = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.6, 28), darkRock); fl.position.set(p.x, caveY - 0.31 + 0.004 + 0.003 * i, p.z); this.scene.add(fl);
      const rf = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1.4, 28), bs < 28 ? entRock : mineRock); rf.position.set(p.x, caveY + 5.9 + 0.05 + 0.01 * i, p.z); this.scene.add(rf);
    }
    /* and the last stretch before the grand hall: a floor and a ceiling cut to the passage's own outline (the strips there lie
       at an angle to it, and the slope showed through at the hall's doorway) */
    { let poly = [[57.5, -0.4], [70.2, -6.4], [CH.s0, -6.4], [CH.s0, 7.0], [60.0, 12.4]];
      const patch = (y, mat) => { const v = []; for (const [ps, pt] of poly) { const q = L(ps, pt); v.push(q.x, y, q.z); } const idx = []; for (let k = 1; k < poly.length - 1; k++) idx.push(0, k, k + 1);
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); const uv = []; for (let k = 0; k < v.length; k += 3) uv.push(v[k] / 20, v[k + 2] / 20); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
        const m = mat.clone(); m.side = THREE.DoubleSide; this.scene.add(new THREE.Mesh(g, m)); };
      patch(caveY - 0.0175, darkRock); patch(caveY + 5.27, mineRock);
      poly = [[ANTE.s1 - 0.5, -ANTE.t - 0.8], [ANTE.s1 + 5, -ANTE.t - 0.8], [ANTE.s1 + 5, -6], [ANTE.s1 - 0.5, -6]]; patch(caveY - 0.0325, darkRock); }   // and the floor in the corner where the tunnel leaves the rock hall
    slab(CH.s0 - 1.2, 0, 2.4, 16, caveY + 5.75, 1.0, mineRock);   // update 98: the doorway's head, down to the tunnel's ceiling (a slit of sky showed over it from the hall)
    slab(36, 0, 26, 28, caveY + 7.0, 1.6, mineRock);            // antechamber vault
    slab(36, 0, 26, 28, caveY - 0.31, 0.6, darkRock);          // antechamber floor
    slab(92, 0, 44, 46, caveY + 11.2, 2.0, mineRock);           // GRAND HALL vault — high
    slab(92, 0, 44, 46, caveY - 0.33, 0.6, darkRock);          // grand hall floor
    slab(117, 0, 12, CORR.hw * 2 + 4.5, caveY + 5.9, 1.4, mineRock);   // exit passage roof
    slab(117, 0, 12, CORR.hw * 2 + 4.5, caveY - 0.35, 0.6, darkRock); // exit passage floor
    slab(132, 0, 24, 26, caveY + 9.0, 1.8, mineRock);           // sanctum vault
    slab(132, 0, 24, 26, caveY - 0.37, 0.6, darkRock);         // sanctum floor
    // door LINTELS — the tall halls meet low doorways; these slabs fill the
    // open band between each door's top and the vault so no daylight leaks in
    slab(CH.s0, 0, 2.4, 16, caveY + 9.0, 5.6, mineRock);        // hall entry
    slab(CH.s1, 0, 2.4, 14, caveY + 9.0, 5.6, mineRock);        // hall exit
    slab(SANCTUM.s0, 0, 2.4, 12, caveY + 7.2, 3.4, mineRock);   // sanctum entry
    // the grand hall's natural columns — stalagmite pillars fused to the vault
    for (const [ps, pt] of [[80, -9], [84, 10], [98, -10], [102, 9]]) {
      const pp = L(ps, pt);
      let py = caveY;
      for (const [pw, ph] of [[3.0, 4.6], [2.3, 4.4], [1.7, 3.6]]) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pw * (0.85 + rng() * 0.3)), mineRock);
        seg.position.set(pp.x + (rng() - 0.5) * 0.4, py + ph / 2, pp.z + (rng() - 0.5) * 0.4);
        seg.rotation.y = rng() * Math.PI;
        this.scene.add(seg);
        py += ph - 0.5;
      }
      this.addBox(pp.x - 1.6, pp.x + 1.6, caveY, caveY + 11, pp.z - 1.6, pp.z + 1.6);
      this.occluders.push({ x: pp.x, z: pp.z, r: 1.8 });
    }
    // the ROCKY HILLOCK the cave bores into: a jumbled pile of great slabs
    // burying the exposed early tunnel (the mountain's own wall only rises
    // above the roofline ~21 m in), tapering up toward the peak face
    const bAsset = this.assets.glb.boulder;
    const greyRock2 = this.mat("t_rock", 1.7, 1.7, 0x8a8d86);
    // slabs piled ON TOP of the tunnel roof (never into the passage below) —
    // staggered sideways and unevenly sized so no two edges ever line up
    for (const [ms, mt, mw, mh, md2] of [
      [4, 1.5, 11, 3.6, 10], [9, -2.5, 13, 5.2, 12], [12, 3, 10, 4.4, 9],
      [16, -1, 14, 6.6, 12], [19, 4, 9, 5.2, 8], [22, 0.5, 15, 7.8, 13],
    ]) {
      const mp = L(ms, mt + (rng() - 0.5) * 1.2);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(mw, mh, md2), rockMat);
      cap.position.set(mp.x, caveY + 6.5 + mh / 2, mp.z);
      cap.rotation.set((rng() - 0.5) * 0.14, -Math.PI / 4 + (rng() - 0.5) * 0.5, (rng() - 0.5) * 0.14);
      this.scene.add(cap);
    }
    // ground-seated shoulders flanking the tunnel — well outside its walls
    for (const [ms, mt, mw, mh, md2] of [
      [5, -9.5, 6, 6.5, 6], [6, 9.5, 6, 7, 6], [13, -10, 7, 8.5, 6],
      [14, 10, 7, 9, 6], [20, -9.5, 8, 10.5, 7], [21, 9.5, 8, 11, 7],
    ]) {
      const mp = L(ms, mt);
      const sh = new THREE.Mesh(new THREE.BoxGeometry(mw, mh, md2), rockMat);
      sh.position.set(mp.x, caveY + mh * 0.42, mp.z);
      sh.rotation.set((rng() - 0.5) * 0.1, -Math.PI / 4 + (rng() - 0.5) * 0.3, (rng() - 0.5) * 0.1);
      this.scene.add(sh);
      this.addBox(mp.x - md2 / 2, mp.x + md2 / 2, caveY, caveY + mh, mp.z - md2 / 2, mp.z + md2 / 2);
    }
    // THE CAVE MOUTH — the generated stone arch (Higgsfield): a natural
    // granite archway with a true opening, planted over the tunnel mouth
    const archA = this.assets.glb.cavearch;
    if (archA) {
      const arch = archA.model.clone();
      const ap = L(-1.6, 0);
      arch.position.set(ap.x, caveY - 0.35, ap.z);
      arch.rotation.y = Math.PI / 4;   // opening faces out, down the shelf
      this.scene.add(arch);
    }
    // update 80: stone jambs between the arch's legs and the tunnel walls - the last slivers of sky at the mouth
    for (const side of [1, -1]) {
      const jp = L(1.4, side * (HW + 2.7));
      const jb = new THREE.Mesh(new THREE.BoxGeometry(3.4, 9.5, 3.8), entRock); jb.position.set(jp.x, caveY + 4.2, jp.z); jb.rotation.y = -Math.PI / 4; this.scene.add(jb);
      this.addBox(jp.x - 1.9, jp.x + 1.9, caveY, caveY + 9, jp.z - 1.9, jp.z + 1.9);
    }
    /* update 98: THE MINE'S HILL. From outside, the mouth was a row of bare stone boxes (the tunnel walls, its roof strips and
       the slabs on top, dark and square like timber) with sky between them and the mountain. One mound of the mountain's
       own rock now rises behind the arch and runs back into the slope: everything that stood there still stands, inside
       it. Its front leans back behind the arch with the doorway cut out; its foot is solid. */
    { const S0 = -3.0, SF = -2.6, S1 = 34, TW = 20, Hs = (s) => s < 4 ? 12.2 : s < 22 ? 12.2 + (s - 4) * 0.22 : 16.2 - (s - 22) * 0.7;
      const noise = (s, t) => 0.45 * Math.sin(s * 0.83 + t * 0.37) + 0.35 * Math.sin(t * 1.21 - s * 0.47 + 1.7) + 0.2 * Math.sin((s + t) * 2.1);
      const hAt = (s, t) => { const e = Math.min(1, Math.abs(t) / TW), base = Hs(s) * (1 - Math.pow(e, 3.5)); return base <= 0 ? 0 : Math.max(0, base + noise(s, t) * Math.min(1, base / 3)); };
      const v = [], uv = [], idx = [], put = (s, t, y, face) => { const q = L(s, t); v.push(q.x, caveY + y, q.z); uv.push((q.x - M.cx + span / 2) / span, face ? (caveY + y) / span : (M.cz - q.z + span / 2) / span); return v.length / 3 - 1; };
      // the top: rows along the tunnel, columns across it
      const ds = 1, dt = 1, ns = Math.round((S1 - SF) / ds), nt = Math.round(2 * TW / dt), top = [];
      for (let i = 0; i <= ns; i++) { const sS = SF + i * ds; top.push([]); for (let j = 0; j <= nt; j++) { const tT = -TW + j * dt; top[i].push(put(sS, tT, hAt(sS, tT) - (j === 0 || j === nt ? 0.6 : 0))); } }
      for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) { const a = top[i][j], b = top[i][j + 1], c = top[i + 1][j], d = top[i + 1][j + 1]; idx.push(a, b, c, b, d, c); }
      // the front: from the foot at S0 leaning back to the top's first row; the doorway is left open
      const rows = 12, front = [];
      for (let k = 0; k <= rows; k++) { front.push([]); for (let j = 0; j <= nt; j++) { const tT = -TW + j * dt, hT = hAt(SF, tT), f = k / rows; front[k].push(put(S0 + (SF - S0) * f, tT, -0.6 + (hT + 0.6) * f, true)); } }
      for (let k = 0; k < rows; k++) for (let j = 0; j < nt; j++) { const tT = -TW + (j + 0.5) * dt, yb = -0.6 + (hAt(SF, tT) + 0.6) * k / rows;
        if (Math.abs(tT) < HW + 0.9 && yb < 6.7) continue; idx.push(front[k][j], front[k][j + 1], front[k + 1][j], front[k][j + 1], front[k + 1][j + 1], front[k + 1][j]); }
      for (let j = 0; j <= nt; j++) { const a = front[rows][j], b = top[0][j]; v[a * 3] = v[b * 3]; v[a * 3 + 1] = v[b * 3 + 1]; v[a * 3 + 2] = v[b * 3 + 2]; }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const hill = new THREE.Mesh(g, rockGround.material); this.scene.add(hill); this.mineHill = hill;
      // its foot: blocks where it stands taller than a step, outside the tunnel's walls
      for (let sS = S0 + 0.5; sS < S1; sS += 1.6) for (let tT = -TW + 0.8; tT < TW; tT += 1.6) { if (Math.abs(tT) < HW + 1.6) continue; const hh = hAt(Math.max(SF, sS), tT); if (hh < 0.6) continue; const q = L(sS, tT); if (this.inDungeon(q.x, q.z) || this.mountainH(q.x, q.z) > caveY + hh - 0.3) continue; this.addBox(q.x - 0.85, q.x + 0.85, caveY - 1, caveY + hh, q.z - 0.85, q.z + 0.85); }
    }
    // the arch's legs are solid rock — walk THROUGH the opening, not the legs.
    // The leg offsets stay matched to the arch MODEL (the mouth is a 7 m
    // doorway that widens into the 10 m gallery behind it)
    for (const side of [1, -1]) {
      const p = L(-1.6, side * 5.6);
      this.addBox(p.x - 2.1, p.x + 2.1, caveY, caveY + 8, p.z - 2.1, p.z + 2.1);
      // a grey boulder settled against each leg
      if (bAsset) {
        const fb = bAsset.model.clone();
        fb.traverse((o) => { if (o.isMesh) o.material = greyRock2; });
        fb.scale.multiplyScalar(0.85 + rng() * 0.35);
        const fp = L(-4.9, side * 6.2);
        fb.position.set(fp.x, caveY, fp.z);
        fb.rotation.y = rng() * Math.PI * 2;
        this.scene.add(fb);
        this.addTree(fp.x, fp.z, 0.95);
      }
    }
    // update 74: the mine's light is LAMPS, not crystals - a timber post with a lantern at every spot a lit cluster stood
    this.dungeonLights = [];
    const lampWood = this.mat("t_darkwood", 1, 3, 0x4a3320), lampGlass = new THREE.MeshStandardMaterial({ color: 0xffd080, emissive: 0xffb050, emissiveIntensity: 1.6, roughness: 0.4 });
    const lampAt = (cs, ct, sc = 1) => {
      const p = L(cs, ct); const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.4 * sc, 6), lampWood); post.position.set(p.x, caveY + 1.2 * sc, p.z); this.scene.add(post);
      const la = this.assets.glb.hf_minelantern; if (la) { const m = la.model.clone(); m.scale.multiplyScalar(sc); m.position.set(p.x + 0.18, caveY + 1.72 * sc, p.z); this.scene.add(m); const arm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.05), lampWood); arm.position.set(p.x + 0.12, caveY + 2.38 * sc, p.z); this.scene.add(arm); }   // update 79: a real lantern
      else { const lan = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 0.3), lampGlass); lan.position.set(p.x, caveY + 2.3 * sc, p.z); this.scene.add(lan); }
      const gl = new THREE.PointLight(0xffb060, 5.2, 15 + (sc - 1) * 6, 1.8); gl.position.set(p.x, caveY + 2.4 * sc, p.z); this.scene.add(gl); this.dungeonLights.push(gl);
    };
    for (const [cs, ct, sc] of [[8, 1.5, 1], [24, 6, 1], [38, -8, 1], [52, 3, 1], [64, 4.4, 1],
      [80, -14, 2], [92, 15, 2], [104, -13, 2], [117, 2.4, 1], [134, 6, 1.6]]) lampAt(cs, ct, sc);
    // update 74: twelve SILVER ORES against the walls (the Higgsfield cluster), one ore each, back next day
    this.silverOres = [];
    { const oreA = this.assets.glb.et_silverore; for (const [os, ot] of CFG.volcano.ores) { const p = L(os, ot); let m;
      if (oreA) { m = oreA.model.clone(); m.rotation.y = rng() * Math.PI * 2; } else { m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 0.8, roughness: 0.3 })); m.position.y = 0.4; }
      m.position.x = p.x; m.position.z = p.z; m.position.y += caveY; this.scene.add(m); this.addTree(p.x, p.z, 0.55);
      this.silverOres.push({ x: p.x, z: p.z, y: caveY, mesh: m, scale0: m.scale.clone(), left: 1 }); } }
    // hide-behind rocks — cover from werewolf EYES, never a safe spot
    const greyRock = greyRock2;
    for (const [rs, rt, sc] of [[10, -3.8, 0.9], [22, 7.6, 1.05], [33, -8, 0.95], [41, -6.8, 1.1],
      [50, 3.9, 0.9], [64, -3.9, 1.0], [77, -15, 1.15], [82, 13, 1.0], [89, -10, 1.1],   // update 74: the two mid-tunnel rocks stand at the wall now
      [96, 16, 0.95], [104, -15, 1.05], [108, 9, 1.0], [127, -7, 0.95], [135, -7, 1.0]]) {
      const p = L(rs, rt);
      let m;
      if (bAsset) {
        m = bAsset.model.clone();
        m.traverse((o) => { if (o.isMesh) o.material = greyRock; });
        m.scale.multiplyScalar(sc);
        m.position.y = caveY;
      } else {
        m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.3 * sc, 0), greyRock);
        m.position.y = caveY + 0.9 * sc;
      }
      m.position.x = p.x; m.position.z = p.z;
      m.rotation.y = rng() * Math.PI * 2;
      this.scene.add(m);
      this.addTree(p.x, p.z, 1.1 * sc);
      this.occluders.push({ x: p.x, z: p.z, r: 1.35 * sc });
    }
    // the chamber's treasure chest
    const chA = this.assets.glb.chest;
    const chP = L(84, 13.5);
    if (chA) {
      const ch = chA.model.clone();
      ch.position.set(chP.x, caveY + 0.02, chP.z);
      ch.rotation.y = -2.2;
      this.scene.add(ch);
    }
    this.chests.push({ x: chP.x, z: chP.z, y: caveY, opened: false, knife: false, snake: false, treasure: true });
    // update 74: the werewolf statue and its silver bar are gone - the silver is in the rock now (see this.silverOres)
    this.cave = { x: CV.x, z: CV.z, r: CV.r, y: caveY };
    // ten wolf posts spread sparse through tunnel and chamber — tunnel posts
    // sit ON the spine so nobody wakes up inside the rock between two bends
    // update 28: the pack lives mostly in the GRAND HALL now — four posts on
    // the way in, five prowling the hall, one last guard in the sanctum
    this.dungeonSpawns = [];   // update 74: the pack left the mine
    // JABB'S MOUNTAIN HUT — on the free lower slope, no anchors needed
    const H = M.hut;
    const hy = this.mountainH(H.x, H.z);
    const wood = this.mat("t_darkwood", 1.6, 1, 0x4a3b28);
    const plank = this.mat("t_woodplank", 2, 1, 0x6a5a42);
    const hw = 9, hd = 7.5, hh = 2.7;   // roomier since update 17
    // inside these walls NOTHING reaches you — the mountain's safe room
    this.jabbHutRect = { x0: H.x - hw / 2, x1: H.x + hw / 2, z0: H.z - hd / 2, z1: H.z + hd / 2 };
    const hwall = (cx, cy, cz, sx, sy, sz) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), wood);
      b.position.set(H.x + cx, hy + cy, H.z + cz);
      this.scene.add(b);
      this.addBox(H.x + cx - sx / 2, H.x + cx + sx / 2, hy + cy - sy / 2, hy + cy + sy / 2, H.z + cz - sz / 2, H.z + cz + sz / 2);
    };
    // update 17: the hut GREW — two windows, a real door, a stove, a closet
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.28 });
    // NORTH wall (window looks UP the mountain)
    hwall(-hw / 2 + 1.35, hh / 2, -hd / 2, 2.7, hh, 0.35);
    hwall(hw / 2 - 1.35, hh / 2, -hd / 2, 2.7, hh, 0.35);
    hwall(0, 0.55, -hd / 2, hw - 5.4, 1.1, 0.35);                  // sill
    hwall(0, hh - 0.4, -hd / 2, hw - 5.4, 0.8, 0.35);              // lintel
    const winN = new THREE.Mesh(new THREE.PlaneGeometry(hw - 5.4, hh - 1.9), glassMat);
    winN.position.set(H.x, hy + 1.5, H.z - hd / 2);
    this.scene.add(winN);
    this.addBox(H.x - (hw - 5.4) / 2, H.x + (hw - 5.4) / 2, hy + 1.1, hy + hh - 0.8, H.z - hd / 2 - 0.06, H.z - hd / 2 + 0.06);
    // WEST wall (solid)
    hwall(-hw / 2, hh / 2, 0, 0.35, hh, hd);
    // EAST wall (window looks DOWN to the forest)
    hwall(hw / 2, hh / 2, -hd / 2 + 1.2, 0.35, hh, 2.4);
    hwall(hw / 2, hh / 2, hd / 2 - 1.2, 0.35, hh, 2.4);
    hwall(hw / 2, 0.55, 0, 0.35, 1.1, hd - 4.8);
    hwall(hw / 2, hh - 0.4, 0, 0.35, 0.8, hd - 4.8);
    const winE = new THREE.Mesh(new THREE.PlaneGeometry(hd - 4.8, hh - 1.9), glassMat);
    winE.rotation.y = Math.PI / 2;
    winE.position.set(H.x + hw / 2, hy + 1.5, H.z);
    this.scene.add(winE);
    this.addBox(H.x + hw / 2 - 0.06, H.x + hw / 2 + 0.06, hy + 1.1, hy + hh - 0.8, H.z - (hd - 4.8) / 2, H.z + (hd - 4.8) / 2);
    // SOUTH wall with the doorway (east side)
    hwall(-1.625, hh / 2, hd / 2, 5.75, hh, 0.35);
    hwall(3.625, hh / 2, hd / 2, 1.75, hh, 0.35);
    hwall(2.0, hh - 0.3, hd / 2, 1.5, 0.6, 0.35);                  // lintel over the door
    // the DOOR: plain honest wood, hinged at its west jamb
    const doorGrp = new THREE.Group();
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.12, 0.11), wood);
    leaf.position.x = 0.725;
    doorGrp.add(leaf);
    doorGrp.position.set(H.x + 1.27, hy + 1.06, H.z + hd / 2);
    this.scene.add(doorGrp);
    this.addBox(H.x + 1.27, H.x + 2.75, hy, hy + 2.12, H.z + hd / 2 - 0.1, H.z + hd / 2 + 0.1);
    this.jabbDoor = {
      grp: doorGrp, open: false, x: H.x + 2.0, z: H.z + hd / 2, y: hy + 1,
      boxRef: this.boxes[this.boxes.length - 1],
      closedBox: Object.assign({}, this.boxes[this.boxes.length - 1]),
    };
    const hroof = new THREE.Mesh(new THREE.BoxGeometry(hw + 0.9, 0.18, hd + 0.9), plank);
    hroof.position.set(H.x, hy + hh + 0.08, H.z);
    // update 80: the roof lies flat on the walls and an eave band of the wall's wood closes the join all round - the old
    // tilted plank left a slit of daylight above one wall
    for (const [cx, cz, sx, sz] of [[0, -hd / 2, hw + 0.6, 0.5], [0, hd / 2, hw + 0.6, 0.5], [-hw / 2, 0, 0.5, hd + 0.6], [hw / 2, 0, 0.5, hd + 0.6]]) { const eb = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.55, sz), wood); eb.position.set(H.x + cx, hy + hh - 0.1, H.z + cz); this.scene.add(eb); }
    this.scene.add(hroof);
    const hfloor = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.14, hd), plank);
    hfloor.position.set(H.x, hy + 0.02, H.z);
    this.scene.add(hfloor);
    // the KITCHEN STOVE — same as Bill's, cooks everything (eggs included)
    const ktA = this.assets.glb.kitchen;
    if (ktA) {
      const kt = ktA.model.clone();
      kt.position.set(H.x - 3.6, hy + 0.06, H.z + 1.6);
      kt.rotation.y = Math.PI / 2;
      this.scene.add(kt);
    }
    this.addBox(H.x - 4.2, H.x - 3.0, hy, hy + 1.4, H.z + 0.9, H.z + 2.3);
    this.jabbStove = { x: H.x - 3.6, z: H.z + 1.6, y: hy };
    // a CLOSET against the north wall — it just makes the place a home
    const clA = this.assets.glb.closet;
    if (clA) {
      const cl = clA.model.clone();
      cl.position.set(H.x - 3.6, hy + 0.06, H.z - 2.8);
      this.scene.add(cl);
      this.addBox(H.x - 4.3, H.x - 2.9, hy, hy + 2.0, H.z - 3.3, H.z - 2.3);
    }
    // a bed for any traveler — no questions asked
    const hbA = this.assets.glb.hutbed;
    if (hbA) {
      const b = hbA.model.clone();
      b.position.set(H.x - 2.2, hy + 0.1, H.z - 1.5);
      b.rotation.y = Math.PI / 2;
      this.scene.add(b);
    }
    this.addBox(H.x - 3.0, H.x - 1.4, hy, hy + 0.6, H.z - 2.4, H.z - 0.6);
    this.beds.push({ x: H.x - 2.2, z: H.z - 1.5, y: hy + 0.1, label: "jabb" });
    // the storage box — LOCKED until the silver bar comes home
    const scA = this.assets.glb.storagechest;
    if (scA) {
      const sc = scA.model.clone();
      sc.position.set(H.x - 0.55, hy + 0.06, H.z - 2.6); sc.scale.multiplyScalar(0.75);   // update 74: beside the bed, a quarter smaller
      sc.rotation.y = Math.PI;
      this.scene.add(sc);
    }
    this.addBox(H.x - 0.95, H.x - 0.15, hy, hy + 0.55, H.z - 3.0, H.z - 2.2);
    this.jabbChest = { x: H.x - 0.55, z: H.z - 2.6, y: hy };
    // update 74: the smelting FURNACE in the corner the chest left - cold until Jabb lights it with ember leaf
    { const fA = this.assets.glb.et_furnace; if (fA) { const f = fA.model.clone(); f.position.set(H.x + 2.6, hy + 0.06, H.z - 2.1); f.rotation.y = -Math.PI * 0.25; this.scene.add(f); }
      else { const f = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.3, 1.0), this.mat("t_cobble", 1, 1, 0x5a5048)); f.position.set(H.x + 2.6, hy + 0.65, H.z - 2.1); this.scene.add(f); }
      this.addBox(H.x + 2.0, H.x + 3.2, hy, hy + 1.4, H.z - 2.7, H.z - 1.5); this.furnace = { x: H.x + 2.6, z: H.z - 2.1, y: hy };
      const fl = new THREE.PointLight(0xff7a30, 0, 8, 2); fl.position.set(H.x + 2.2, hy + 0.9, H.z - 1.7); this.scene.add(fl); this.furnaceLight = fl; this.furnaceLit = false;
      const gw = new THREE.Mesh(new THREE.CircleGeometry(0.16, 10), new THREE.MeshStandardMaterial({ color: 0xff6a20, emissive: 0xff5a10, emissiveIntensity: 1.8 })); gw.position.set(H.x + 2.25, hy + 0.55, H.z - 1.75); gw.rotation.y = -Math.PI * 0.75; gw.visible = false; this.scene.add(gw); this.furnaceGlow = gw; }
    // the ANVIL — Jabb's pride
    const avA = this.assets.glb.anvil;
    if (avA) {
      const av = avA.model.clone();
      av.position.set(H.x + 2.1, hy + 0.06, H.z + 1.7); av.scale.multiplyScalar(0.75);   // update 74: a quarter smaller
      av.rotation.y = 0.6;
      this.scene.add(av);
    } else {
      const av = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.75, 0.4),
        new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.5, metalness: 0.7 }));
      av.position.set(H.x + 2.1, hy + 0.44, H.z + 1.7);
      this.scene.add(av);
    }
    this.addBox(H.x + 1.7, H.x + 2.5, hy, hy + 0.7, H.z + 1.3, H.z + 2.1);   // update 74
    this.anvil = { x: H.x + 2.1, z: H.z + 1.7, y: hy };
    // Jabb's spot + a warm lamp over the doorway
    this.jabbPos = { x: H.x - 0.9, z: H.z + 0.9, yaw: 2.4 };
    const jl = new THREE.PointLight(0xd08a40, 8, 11, 2);
    jl.position.set(H.x, hy + 2.2, H.z);
    this.scene.add(jl);
    // update 98: the lamp that light comes from - an iron lantern hanging from the ceiling on a short chain
    { const iron = new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.7, metalness: 0.5 }), glass = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa040, emissiveIntensity: 2.2, roughness: 0.4 });
      const lg = new THREE.Group(); lg.position.set(H.x, hy + 2.2, H.z);
      const part = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; lg.add(m); return m; };
      part(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 5), iron, 0.32);                 // the chain rod to the ceiling
      part(new THREE.TorusGeometry(0.035, 0.008, 5, 10), iron, 0.15).rotation.x = Math.PI / 2;
      part(new THREE.ConeGeometry(0.17, 0.12, 8), iron, 0.08);                           // the hood
      part(new THREE.CylinderGeometry(0.1, 0.1, 0.2, 8), glass, -0.06);                  // the glowing glass
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const b = part(new THREE.BoxGeometry(0.018, 0.22, 0.018), iron, -0.06); b.position.x = Math.cos(a) * 0.105; b.position.z = Math.sin(a) * 0.105; }
      part(new THREE.CylinderGeometry(0.13, 0.11, 0.03, 8), iron, -0.175);               // the base plate
      this.scene.add(lg); }
    // Jabb's spare HAMMER on the anvil stump — a fresh one every dawn
    const hm = new THREE.Group();
    const hmHead = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.09, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x4a4c50, roughness: 0.5, metalness: 0.6 }));
    hmHead.position.y = 0.14;
    const hmGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.3, 6),
      new THREE.MeshStandardMaterial({ color: 0x6a5636, roughness: 1 }));
    hmGrip.position.y = 0.02;
    hm.add(hmHead, hmGrip);
    hm.position.set(H.x + 1.55, hy + 0.82, H.z + 1.45);
    hm.rotation.z = 1.35;
    this.scene.add(hm);
    this.hammerMesh = hm;
    this.hammerSpot = { x: H.x + 1.55, z: H.z + 1.45, y: hy + 0.8 };
    // TRIKE ROCKS: 15 crackable boulders on the lower slope — only a charging
    // triceratops breaks them open
    this.trikeRocks = [];
    const bA = this.assets.glb.boulder;
    // update 22: half again bigger, and GREY — no moss grows on this rock.
    // The mossy boulder look stays in the forest where it belongs.
    const greyStone = this.mat("t_rock", 1.8, 1.8, 0x878a84);
    const addTrikeRock = (x, z) => {
      const y = this.mountainH(x, z);
      let m;
      if (bA) {
        m = bA.model.clone();
        m.traverse((o) => { if (o.isMesh) o.material = greyStone; });
        m.scale.multiplyScalar((0.55 + rng() * 0.2) * 1.5);
        m.position.y = y;
      } else {
        m = new THREE.Mesh(new THREE.DodecahedronGeometry(1.8, 0), greyStone);
        m.position.y = y + 1.2;
      }
      m.position.x = x; m.position.z = z;
      m.rotation.y = rng() * Math.PI * 2;
      this.scene.add(m);
      this.addBox(x - 1.8, x + 1.8, y, y + 2.4, z - 1.8, z + 1.8);
      const boxRef = this.boxes[this.boxes.length - 1];
      this.trikeRocks.push({ x, z, y, mesh: m, boxRef, closedBox: Object.assign({}, boxRef),
        broken: false, respawnT: 0, chest: null });
    };
    let rn = 0, rguard = 0;
    while (rn < CFG.trikeRocks.count && rguard++ < 3000) {
      const a = (0.08 + rng() * 0.84) * Math.PI / 2;
      const d = 218 + rng() * 74;                     // the walkable lower band
      const x = M.cx + Math.cos(a) * d, z = M.cz + Math.sin(a) * d;
      if (Math.hypot(x - H.x, z - H.z) < 16) continue;
      if (this.trikeRocks.some((r) => Math.hypot(x - r.x, z - r.z) < 14)) continue;
      addTrikeRock(x, z);
      rn++;
    }
    // update 24: the rocks that took a dead tree's place on the lower slope —
    // same crackable kind, same loot rules
    for (const [x, z] of this.slopeRockSpots || []) addTrikeRock(x, z);
  }

  // a lone kitchen knife on the floor — the weakest weapon is now findable:
  // two fixed spots restock every dawn, like the tinderboxes
  addKnifeSpot(x, z, y = 0.05, yaw = 0) {
    const g = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.016, 0.05),
      new THREE.MeshStandardMaterial({ color: 0xb8bec4, roughness: 0.35, metalness: 0.6 }));
    blade.position.x = 0.14;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.032, 0.056),
      new THREE.MeshStandardMaterial({ color: 0x3a3226, roughness: 0.9 }));
    grip.position.x = -0.08;
    g.add(blade, grip);
    g.position.set(x, y, z);
    g.rotation.y = yaw;
    this.scene.add(g);
    (this.knifeSpots ||= []).push({ x, z, y, mesh: g });
  }

  // update 79: the flame sheet with its red and blue swapped - a blue fire for the Monial night
  blueFlame(tex) { try { const img = tex.image, cv = document.createElement("canvas"); cv.width = img.width; cv.height = img.height; const c2 = cv.getContext("2d"); c2.drawImage(img, 0, 0); const id = c2.getImageData(0, 0, cv.width, cv.height), d = id.data; for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2]; d[i] = Math.round(b * 0.55 + g * 0.1); d[i + 1] = Math.round(g * 0.75 + b * 0.1); d[i + 2] = Math.min(255, Math.round(r * 1.05)); } c2.putImageData(id, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = tex.colorSpace; t.flipY = tex.flipY; return t; } catch (e) { return null; } }
  spawnTempFire(x, z, flameTex, fromY = 0) {
    const g = new THREE.Group();
    const logMat = this.mat("t_bark", 1.2, 0.5, 0x4a3b28);
    for (let i = 0; i < 3; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.7, 6), logMat);
      log.rotation.z = Math.PI / 2.3;
      log.rotation.y = (i / 3) * Math.PI * 2;
      log.position.y = 0.1;
      g.add(log);
    }
    const fm = new THREE.MeshBasicMaterial({
      map: flameTex, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    const flames = [];
    for (const rot of [0, Math.PI / 2]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.75), fm);
      f.position.y = 0.45;
      f.rotation.y = rot;
      g.add(f);
      flames.push(f);
    }
    // borrow a pre-warmed light — never create one mid-game (recompile freeze);
    // with the pool dry, the OLDEST fire dies early and donates its flame
    let light = this.fireLightPool.pop();
    if (!light) {
      const old = this.tempFires.shift();
      if (old) {
        this.scene.remove(old.g);
        old.g.remove(old.light);
        light = old.light;
        this.scene.add(light);
      }
    }
    if (light) {
      this.scene.remove(light);
      light.intensity = CFG.tempFire.light;
      light.position.set(0, 0.9, 0);
      g.add(light);
    }
    g.position.set(x, this.groundHeight(x, z, fromY + 0.6), z);
    this.scene.add(g);
    this.tempFires.push({ g, flames, light, ttl: CFG.tempFire.ttl, fm, x, z });
  }

  // mossy boulders: cover to hide behind (and they block your path too)
  buildBoulders() {
    const rng = this.rng;
    const asset = this.assets.glb.boulder;
    const fallGeo = new THREE.DodecahedronGeometry(1.4, 1);
    const fallMat = new THREE.MeshStandardMaterial({ color: 0x6a6f64, roughness: 1 });
    let placed = 0, guard = 0;
    while (placed < CFG.boulderCount && guard++ < 8000) {
      const x = (rng() * 2 - 1) * 140;
      const z = (rng() * 2 - 1) * 140;
      const r = Math.hypot(x, z);
      if (r < 45 || r > 140) continue;
      if (this.distToPath(x, z) < 4) continue;
      if (CFG.world.chests.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 3)) continue;
      if (this.treesNear(x, z).some((t) => Math.hypot(x - t.x, z - t.z) < 2.6)) continue;
      const s = 0.8 + rng() * 0.7;
      let m;
      if (asset) { m = asset.model.clone(); m.scale.multiplyScalar(s); }
      else { m = new THREE.Mesh(fallGeo, fallMat); m.scale.setScalar(s); m.position.y = 0.9 * s; }
      if (asset) m.position.set(x, 0, z); else { m.position.x = x; m.position.z = z; }
      m.rotation.y = rng() * Math.PI * 2;
      this.scene.add(m);
      this.addTree(x, z, 1.15 * s);              // collision
      this.occluders.push({ x, z, r: 1.35 * s }); // breaks line of sight
      placed++;
    }
  }

  // Three-floor roman ruin. Stone everywhere, mossy, holes on floors 1-2.
  buildRuin() {
    const R = CFG.ruin;
    const stoneGeos = [];
    const T = R.wallT;
    const box = (cx, cy, cz, sx, sy, sz, collide = true) => {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      g.translate(cx, cy, cz);
      stoneGeos.push(g);
      if (collide) this.addBox(cx - sx / 2, cx + sx / 2, cy - sy / 2, cy + sy / 2, cz - sz / 2, cz + sz / 2);
    };
    // wall with openings along X (at depth z), spanning [x0,x1], base..top
    const wallX = (z, x0, x1, base, top, openings) => {
      let parts = [[x0, x1]];
      for (const [o0, o1, oy0, oy1] of openings) {
        const next = [];
        for (const [a, b] of parts) {
          if (o1 <= a || o0 >= b) { next.push([a, b]); continue; }
          if (o0 > a) next.push([a, o0]);
          if (o1 < b) next.push([o1, b]);
          if (oy1 < top) box(stoneGeos && (o0 + o1) / 2, (oy1 + top) / 2, z, o1 - o0, top - oy1, T);
          if (oy0 > base) box((o0 + o1) / 2, (base + oy0) / 2, z, o1 - o0, oy0 - base, T);
        }
        parts = next;
      }
      for (const [a, b] of parts) box((a + b) / 2, (base + top) / 2, z, b - a, top - base, T);
    };
    const wallZ = (x, z0, z1, base, top, openings) => {
      let parts = [[z0, z1]];
      for (const [o0, o1, oy0, oy1] of openings) {
        const next = [];
        for (const [a, b] of parts) {
          if (o1 <= a || o0 >= b) { next.push([a, b]); continue; }
          if (o0 > a) next.push([a, o0]);
          if (o1 < b) next.push([o1, b]);
          if (oy1 < top) box(x, (oy1 + top) / 2, (o0 + o1) / 2, T, top - oy1, o1 - o0);
          if (oy0 > base) box(x, (base + oy0) / 2, (o0 + o1) / 2, T, oy0 - base, o1 - o0);
        }
        parts = next;
      }
      for (const [a, b] of parts) box(x, (base + top) / 2, (a + b) / 2, T, top - base, b - a);
    };
    const F2 = R.floor2, F3 = R.floor3;
    const win = (x, z, nx, nz, y) => this.windows.push({ x, z, nx, nz, y });

    // ---- floor 1 walls (0 .. F2) — holes are visual only; the T-Rex cannot
    // see or reach anyone on the ground floor ----
    // north (z=-7): grand doorway (exit one)
    wallX(-7, -R.halfX, R.halfX, 0, F2, [[-1.5, 1.5, 0, 2.9]]);
    // south (z=7): SECOND EXIT + one hole (escape whichever side is clear)
    wallX(R.halfZ, -R.halfX, R.halfX, 0, F2, [[-1.3, 1.3, 0, 2.7], [-8, -6, 1.0, 2.6]]);
    // east (x=12): one hole (north half — the alcove is the south half)
    wallZ(R.halfX, -R.halfZ, R.halfZ, 0, F2, [[-4, -2, 1.0, 2.6]]);
    // west (x=-12): one hole
    wallZ(-R.halfX, -R.halfZ, R.halfZ, 0, F2, [[-1, 1, 1.0, 2.6]]);

    // ---- floor 2 walls (F2 .. F3) — the T-Rex can reach these holes ----
    wallX(-7, -R.halfX, R.halfX, F2, F3, [[-7, -5, F2 + 1.0, F2 + 2.6], [5, 7, F2 + 1.0, F2 + 2.6]]);
    win(-6, -7, 0, -1, F2); win(6, -7, 0, -1, F2);
    wallX(7, -R.halfX, R.halfX, F2, F3, [[-2, 0, F2 + 1.0, F2 + 2.6]]);
    win(-1, 7, 0, 1, F2);
    wallZ(R.halfX, -7, 7, F2, F3, [[0, 2, F2 + 1.0, F2 + 2.6]]);
    win(R.halfX, 1, 1, 0, F2);
    wallZ(-R.halfX, -7, 7, F2, F3, [[-4, -2, F2 + 1.0, F2 + 2.6]]);
    win(-R.halfX, -3, -1, 0, F2);

    // ---- floor 3 parapet (ruined, crumbling — safe from the T-Rex) ----
    wallX(-7, -R.halfX, 2, F3, F3 + 1.15, []);
    wallX(7, -R.halfX, 5, F3, F3 + 1.15, []);
    wallZ(-R.halfX, -7, 7, F3, F3 + 1.15, []);
    wallZ(R.halfX, -7, -3, F3, F3 + 1.15, []);

    // ---- interior: entry hall walls + alcove ----
    wallZ(-4, -7, -2.2, 0, F2, []);          // hall west
    wallZ(4, -7, -2.2, 0, F2, []);           // hall east
    wallZ(6.2, 2.2, R.halfZ, 0, F2, [[4.3, 5.5, 0, 2.2]]); // alcove wall + doorway
    wallX(2.2, 6.2, R.halfX, 0, F2, []);     // alcove north wall

    // ---- crafting table on floor 2 (near the holes — earn it) ----
    const [ctx2, ctz2] = R.craftTable;
    const ctAsset = this.assets.glb.crafttable;
    if (ctAsset) {
      // the GENERATED workbench: scarred top, tools and all
      const m = ctAsset.model.clone();
      m.position.set(ctx2, F2 + 0.02, ctz2);
      m.rotation.y = Math.PI;
      this.scene.add(m);
    } else {
      const tblMat = new THREE.MeshStandardMaterial({ color: 0x3a3226, roughness: 1 });
      const tblTop = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.9), tblMat);
      tblTop.position.set(ctx2, F2 + 0.85, ctz2);
      this.scene.add(tblTop);
      for (const [lx, lz] of [[-0.7, -0.35], [0.7, -0.35], [-0.7, 0.35], [0.7, 0.35]]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), tblMat);
        leg.position.set(ctx2 + lx, F2 + 0.42, ctz2 + lz);
        this.scene.add(leg);
      }
      const tools = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.3),
        new THREE.MeshStandardMaterial({ color: 0xb06a2c, roughness: 0.8 }));
      tools.position.set(ctx2 + 0.4, F2 + 0.95, ctz2);
      this.scene.add(tools);
    }
    this.addBox(ctx2 - 0.8, ctx2 + 0.8, F2, F2 + 0.95, ctz2 - 0.45, ctz2 + 0.45);
    this.craftTable = { x: ctx2, z: ctz2, y: F2 };

    // ---- floor plates ----
    const plate = (x0, x1, z0, z1, y) => {
      const g = new THREE.BoxGeometry(x1 - x0, 0.28, z1 - z0);
      g.translate((x0 + x1) / 2, y - 0.14, (z0 + z1) / 2);
      stoneGeos.push(g);
      this.addBox(x0, x1, y - 0.3, y, z0, z1);
    };
    const A = R.atrium;
    // floor 2 plate around the atrium hole and the two ramp wells
    plate(-8.4, 8.4, -R.halfZ, A.z0, F2);            // north strip
    plate(-8.4, 8.4, A.z1, 4.6, F2);                 // south strip (stairwell cut)
    plate(-0.6, 8.4, 4.6, R.halfZ, F2);              // over the alcove
    plate(-R.halfX + 0.35, -8.4, -R.halfZ, R.halfZ, F2); // full west strip (ramp gone)
    plate(-8.4, A.x0, A.z0, A.z1, F2);               // west-of-atrium strip
    plate(A.x1, 8.4, A.z0, A.z1, F2);                // east strip
    plate(8.4, R.halfX, -R.halfZ, R.halfZ, F2);      // full east strip
    // the roof: covers the WHOLE first floor now — no more open sky upstairs
    plate(-R.halfX + 0.3, R.halfX, -R.halfZ, R.halfZ, F3);
    // ground floor stone slab
    // update 37: the ground slab has a hole where the cellar stairs go down (north-west corner)
    {
      const S = CFG.portals.basement.stairs, X = R.halfX + 0.35, Z = R.halfZ + 0.35;
      const slab = (x0, x1, z0, z1) => { const g2 = new THREE.BoxGeometry(x1 - x0, 0.12, z1 - z0); g2.translate((x0 + x1) / 2, 0.06, (z0 + z1) / 2); stoneGeos.push(g2); };
      slab(-X, X, -Z, S.z0); slab(-X, X, S.z1, Z); slab(-X, S.x0, S.z0, S.z1); slab(S.x1, X, S.z0, S.z1);
    }

    // ---- ramps (visual; walkable via groundHeight) ----
    const rampGeo = (cx, topZ, botZ, y0, y1) => {
      const len = Math.abs(topZ - botZ);
      const g = new THREE.BoxGeometry(2.6, 0.18, Math.hypot(len, y1 - y0));
      g.rotateX(Math.atan2(y1 - y0, len) * (topZ > botZ ? 1 : -1));
      g.translate(cx, (y0 + y1) / 2, (topZ + botZ) / 2);
      stoneGeos.push(g);
    };
    // the STAIRCASE: in the south-west room, straight up the south wall
    const steps = 14, sLen = 7.7;
    for (let i = 0; i < steps; i++) {
      const x1 = -0.6 - (sLen / steps) * (i + 1);
      const y1 = (F2 / steps) * (i + 1);
      const sg = new THREE.BoxGeometry(sLen / steps + 0.06, 0.26, 2.3);
      sg.translate(x1 + (sLen / steps) / 2, y1 - 0.13, 5.78);
      stoneGeos.push(sg);
    }
    // (no ramp above the first floor — the roof is out of reach, as intended)
    void rampGeo;

    // ---- columns: portico + atrium ----
    const colGeo = [];
    const column = (x, z, h, y0 = 0) => {
      const c = new THREE.CylinderGeometry(0.38, 0.44, h, 10);
      c.translate(x, y0 + h / 2, z);
      colGeo.push(c);
      const cap = new THREE.BoxGeometry(1.05, 0.22, 1.05);
      cap.translate(x, y0 + h + 0.11, z);
      colGeo.push(cap);
      this.addBox(x - 0.45, x + 0.45, y0, y0 + h, z - 0.45, z + 0.45);
    };
    for (const cx of [-6, -2, 2, 6]) column(cx, -8.6, 3.4);
    const lintel = new THREE.BoxGeometry(14.4, 0.5, 1.2);
    lintel.translate(0, 3.85, -8.6);
    colGeo.push(lintel);
    for (const [cx, cz] of [[A.x0 - 0.6, A.z0 - 0.6], [A.x1 + 0.6, A.z0 - 0.6], [A.x0 - 0.6, A.z1 + 0.6], [A.x1 + 0.6, A.z1 + 0.6]])
      column(cx, cz, F2);

    // ---- rubble blocks ----
    const rub = (x, z, s, rot, y = 0) => {
      const g = new THREE.BoxGeometry(s, s * 0.7, s * 0.85);
      g.rotateY(rot); g.rotateZ(rot * 0.3);
      g.translate(x, y + s * 0.3, z);
      stoneGeos.push(g);
      this.addBox(x - s / 2, x + s / 2, y, y + s * 0.7, z - s / 2, z + s / 2);
    };
    rub(-9, -4, 1.2, 0.7); rub(-6.5, 4.8, 0.9, 2.1); rub(10.5, -8.9, 1.4, 1.2);
    rub(-3, 5.8, 0.7, 0.4); rub(2.5, 7.9, 1.1, 2.8, 0); rub(5, -2, 0.8, 1.9, F2);

    const stoneMat = this.mat("t_romanstone", 3.4, 1.7, 0x7a7f74);
    const stoneMesh = new THREE.Mesh(mergeGeometries(stoneGeos), stoneMat);
    stoneMesh.castShadow = stoneMesh.receiveShadow = true; // walls contain the firelight
    this.scene.add(stoneMesh);
    const colMat = this.mat("t_romanstone", 1.2, 2.4, 0x83887c);
    const colMesh = new THREE.Mesh(mergeGeometries(colGeo), colMat);
    colMesh.castShadow = colMesh.receiveShadow = true;
    this.scene.add(colMesh);

    // ---- statues (generated GLB; obelisk fallback) ----
    const statue = this.assets.glb.statue;
    const statueSpots = [
      [-3.2, -8.4, Math.PI], [3.2, -8.4, Math.PI],
      [A.x0 - 1.6, 0, Math.PI / 2], [A.x1 + 1.6, 0, -Math.PI / 2],
      [-6, 5.6, 0, 0], [0, -6, Math.PI, F2],
    ];
    for (const [sx, sz, yaw, sy = 0] of statueSpots) {
      let m;
      if (statue) m = statue.model.clone();
      else {
        m = new THREE.Group();
        const ob = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2.4, 0.6),
          new THREE.MeshStandardMaterial({ color: 0x83887c, roughness: 1 }));
        ob.position.y = 1.2;
        m.add(ob);
      }
      m.position.set(sx, sy, sz);
      m.rotation.y = yaw;
      this.scene.add(m);
      this.addBox(sx - 0.5, sx + 0.5, sy, sy + 2.4, sz - 0.5, sz + 0.5);
    }

    // ---- the safe alcove: real mattress + sleeping bag, personal storage ----
    const [bx, bz] = R.sleepBag;
    const bedrollAsset = this.assets.glb.bedroll;
    if (bedrollAsset) {
      const bag = bedrollAsset.model.clone();
      bag.position.set(bx, 0.02, bz);
      bag.rotation.y = 0.4;
      this.scene.add(bag);
    } else {
      const bag = new THREE.Group();
      const mainBag = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 2.0),
        new THREE.MeshStandardMaterial({ color: 0x5c5636, roughness: 1 }));
      mainBag.position.y = 0.11;
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.8, 8),
        new THREE.MeshStandardMaterial({ color: 0x8a7a56, roughness: 1 }));
      roll.rotation.z = Math.PI / 2;
      roll.position.set(0, 0.26, -0.75);
      bag.add(mainBag, roll);
      bag.position.set(bx, 0.06, bz);
      bag.rotation.y = 0.4;
      this.scene.add(bag);
    }
    this.beds.push({ x: bx, z: bz, y: 0, label: "building" });

    const [scx, scz] = R.storageChest;
    const scAsset = this.assets.glb.storagechest;
    let scMesh;
    if (scAsset) scMesh = scAsset.model.clone();
    else {
      scMesh = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x2e3134, roughness: 0.6, metalness: 0.5 }));
      body.position.y = 0.28;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 0.57),
        new THREE.MeshStandardMaterial({ color: 0xb06a2c, roughness: 0.8 }));
      stripe.position.y = 0.45;
      scMesh.add(body, stripe);
    }
    scMesh.position.set(scx, 0, scz);
    scMesh.rotation.y = -0.9;
    this.scene.add(scMesh);
    this.addBox(scx - 0.5, scx + 0.5, 0, 0.7, scz - 0.4, scz + 0.4);
    this.storageChest = { x: scx, z: scz, y: 0 };

    const [cx, cz] = R.campfire;
    const fire = new THREE.Group();
    // real logs: bark-textured, charred toward the center
    const logMat = this.mat("t_bark", 1.6, 0.7, 0x4a3b28);
    const charMat = new THREE.MeshStandardMaterial({ color: 0x17130e, roughness: 1 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 1.0, 8), logMat);
      log.rotation.z = Math.PI / 2.25;
      log.rotation.y = a;
      log.position.y = 0.14;
      fire.add(log);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), charMat);
      tip.position.set(Math.cos(a + Math.PI / 2) * 0.12, 0.3, Math.sin(a + Math.PI / 2) * 0.12);
      fire.add(tip);
    }
    // charcoal bed
    const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.1, 10),
      new THREE.MeshStandardMaterial({ color: 0x201510, roughness: 1, emissive: 0xa8420e, emissiveIntensity: 0.6 }));
    coals.position.y = 0.07;
    fire.add(coals);
    this.coals = coals;
    const stoneRingMat = new THREE.MeshStandardMaterial({ color: 0x6a6f64, roughness: 1 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), stoneRingMat);
      st.position.set(Math.cos(a) * 0.6, 0.09, Math.sin(a) * 0.6);
      st.rotation.set(a, a * 2, 0);
      fire.add(st);
    }
    // flame: generated fire image on black -> additive billboards (3 layers)
    const flameTex = this.assets.flame || new THREE.CanvasTexture(makeFlameCanvas());
    flameTex.colorSpace = THREE.SRGBColorSpace;
    const flameMat = new THREE.MeshBasicMaterial({
      map: flameTex, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    this.flames = [];
    for (const [rot, s] of [[0, 1], [Math.PI / 2, 0.92], [Math.PI / 4, 0.7]]) {
      const f = new THREE.Mesh(new THREE.PlaneGeometry(0.95 * s, 1.15 * s), flameMat);
      f.position.y = 0.62 * s + 0.1;
      f.rotation.y = rot;
      fire.add(f);
      this.flames.push(f);
    }
    // embers drifting up
    const emberGeo = new THREE.BufferGeometry();
    const emberN = 14, emberPos = new Float32Array(emberN * 3);
    for (let i = 0; i < emberN; i++) {
      emberPos[i * 3] = (Math.random() - 0.5) * 0.4;
      emberPos[i * 3 + 1] = Math.random() * 1.6;
      emberPos[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
    }
    emberGeo.setAttribute("position", new THREE.BufferAttribute(emberPos, 3));
    const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({
      color: 0xff9a40, size: 0.035, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    fire.add(embers);
    this.embers = embers;
    fire.position.set(cx, 0, cz);
    this.scene.add(fire);
    // the light CASTS SHADOWS so it stays inside the room
    this.fireLight = new THREE.PointLight(0xd07a30, 14, 9, 2);
    this.fireLight.position.set(cx, 1.2, cz);
    this.fireLight.castShadow = true;
    this.fireLight.shadow.mapSize.set(512, 512);
    this.fireLight.shadow.camera.near = 0.2;
    this.fireLight.shadow.camera.far = 9;
    this.fireLight.shadow.bias = -0.01;
    this.scene.add(this.fireLight);
    this.campfire = { x: cx, z: cz, y: 0 };
    this.addBox(cx - 0.5, cx + 0.5, 0, 0.4, cz - 0.5, cz + 0.5);
    this.buildBasement();   // update 37
  }

  // update 37: a small stone cellar under the temple, reached by stairs in the
  // north-west corner of the ground floor. Nothing lives here but the white portal.
  buildBasement() {
    const B = CFG.portals.basement, S = B.stairs;
    const geos = [];
    const box = (cx, cy, cz, sx, sy, sz, collide = true) => {
      const g = new THREE.BoxGeometry(sx, sy, sz); g.translate(cx, cy, cz); geos.push(g);
      if (collide) this.addBox(cx - sx / 2, cx + sx / 2, cy - sy / 2, cy + sy / 2, cz - sz / 2, cz + sz / 2);
    };
    const H = -B.y, T = 0.5;
    // the floor and four walls (the ground slab above is the ceiling)
    box(0, B.y - 0.15, 0, B.x1 - B.x0 + 2, 0.3, B.z1 - B.z0 + 2, false);
    box((B.x0 + B.x1) / 2, B.y + H / 2, B.z0 - T / 2, B.x1 - B.x0 + 2 * T, H, T);
    box((B.x0 + B.x1) / 2, B.y + H / 2, B.z1 + T / 2, B.x1 - B.x0 + 2 * T, H, T);
    box(B.x0 - T / 2, B.y + H / 2, 0, T, H, B.z1 - B.z0);
    box(B.x1 + T / 2, B.y + H / 2, 0, T, H, B.z1 - B.z0);
    // update 38: the stairs turned round — the top step is in the north-west CORNER (x0, floor
    // level) and they drop EASTWARD to x1, so you walk off the bottom step into the room
    const n = 16, run = S.x1 - S.x0, rise = H / n;
    for (let i = 0; i < n; i++) {
      const x0 = S.x0 + (run / n) * i, x1 = x0 + run / n, top = -rise * (i + 1);
      const g = new THREE.BoxGeometry(run / n + 0.04, rise + 0.02, S.z1 - S.z0);
      g.translate((x0 + x1) / 2, top - rise / 2 + 0.01, (S.z0 + S.z1) / 2);
      geos.push(g);
    }
    const m = new THREE.Mesh(mergeGeometries(geos), this.mat("t_romanstone", 3.4, 1.7, 0x7a7f74));
    m.receiveShadow = true;
    this.scene.add(m);
    // update 38: REAL torches on the walls — an iron bracket, the generated torch leaning out of
    // it, two crossed flame billboards and a warm light (lights exist from frame one: a new light
    // mid-game recompiles every shader)
    const bracketMat = new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.8, metalness: 0.4 });
    const flameTex = this.assets.flame || new THREE.CanvasTexture(makeFlameCanvas());
    const flameMat = new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const torchAsset = this.assets.glb.torch3d;
    this.cellarFlames = [];
    // [x, z, facing yaw]: the torch leans AWAY from its wall, into the room
    for (const [lx, lz, yaw] of [[B.x0 + 0.12, -2.5, Math.PI / 2], [B.x0 + 0.12, 2.5, Math.PI / 2], [B.x1 - 0.12, 0, -Math.PI / 2], [0, B.z1 - 0.12, Math.PI]]) {
      const g = new THREE.Group();
      g.position.set(lx, B.y + 1.9, lz); g.rotation.y = yaw;   // local +z points into the room
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.26), bracketMat); br.position.set(0, 0, 0.13); g.add(br);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 6, 12), bracketMat); ring.position.set(0, 0.02, 0.26); ring.rotation.x = Math.PI / 2; g.add(ring);
      let torch;
      if (torchAsset) {
        torch = torchAsset.model.clone();
        const bb = new THREE.Box3().setFromObject(torch); const sz = new THREE.Vector3(); bb.getSize(sz);
        torch.scale.multiplyScalar(0.6 / Math.max(sz.x, sz.y, sz.z));
        const bb2 = new THREE.Box3().setFromObject(torch); torch.position.y -= bb2.min.y;
      } else {
        torch = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.6, 6), new THREE.MeshStandardMaterial({ color: 0x3a2a18, roughness: 1 }));
        torch.position.y = 0.3;
      }
      const lean = new THREE.Group(); lean.position.set(0, -0.12, 0.26); lean.rotation.x = 0.42;   // leans out of the bracket
      lean.add(torch); g.add(lean);
      for (const rot of [0, Math.PI / 2]) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.5), flameMat);
        f.position.set(0, 0.62, 0.44); f.rotation.y = rot; g.add(f); this.cellarFlames.push(f);
      }
      const l = new THREE.PointLight(0xd07a30, 5, 12, 2); l.position.set(0, 0.75, 0.5); g.add(l);
      this.scene.add(g);
    }
    this.buildScrollBook(B);   // update 98
    this.basement = B;
  }

  /* update 98: the ancient table with the great Book of Scrolls - in the cellar of the start temple, the corner across from the
     stairs (south-east), beside the white portal. The book shows every scroll you have studied (main.js openScrollBook). */
  // update 98: the soil under the nest (the ground there is levelled; its own rim and bowl heights are not the soil)
  nestSoil() { const N = CFG.nest; return this.groundHeight(N.x + N.r + 2.5, N.z, 0); }
  buildScrollBook(B) {
    const x = B.x1 - 1.35, z = B.z1 - 1.0, y = B.y, yaw = -Math.PI * 0.75;   // faces into the room, toward the portal
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw;
    const wood = this.mat("t_darkwood", 1, 1, 0x5a3e28), stone = this.mat("t_romanstone", 1, 1, 0x8a8576);
    const add = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
    add(new THREE.BoxGeometry(1.3, 0.16, 0.9), stone, 0, 0.08, 0);                       // a worn stone foot
    add(new THREE.CylinderGeometry(0.2, 0.28, 0.78, 8), stone, 0, 0.55, 0);              // the pillar
    add(new THREE.BoxGeometry(1.5, 0.12, 1.05), wood, 0, 0.98, 0);                        // the table top
    add(new THREE.BoxGeometry(1.58, 0.05, 1.13), wood, 0, 0.91, 0);                       // its carved rim
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.12, 0.7, 0.12), wood, sx * 0.62, 0.55, 0.38);
    for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.12, 0.7, 0.12), wood, sx * 0.62, 0.55, -0.38);
    // the book: lies open, tilted toward the reader, two thick page blocks on a leather cover
    const leather = new THREE.MeshStandardMaterial({ color: 0x4a1e14, roughness: 0.75, metalness: 0.05 });
    const pages = new THREE.MeshStandardMaterial({ color: 0xe6d6ae, roughness: 0.95 });
    const ink = new THREE.MeshBasicMaterial({ color: 0x3a2a1a, transparent: true, opacity: 0.55 });
    const bk = new THREE.Group(); bk.position.set(0, 1.06, 0.05); bk.rotation.x = -0.16; g.add(bk); this.scrollBookMesh = bk;   /* update 101: the book itself, so it can be taken */
    const cov = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.04, 0.74), leather); bk.add(cov);
    for (const sx of [-1, 1]) {
      const pb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.68), pages); pb.position.set(sx * 0.26, 0.08, 0); pb.rotation.z = sx * -0.06; bk.add(pb);
      for (let r = 0; r < 7; r++) { const ln = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.018), ink); ln.rotation.x = -Math.PI / 2; ln.position.set(sx * 0.26, 0.142 + (sx > 0 ? -0.016 : 0) + 0.001, -0.24 + r * 0.075); ln.rotation.y = 0; bk.add(ln); }
    }
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.74, 8), leather); spine.rotation.x = Math.PI / 2; spine.position.y = 0.02; bk.add(spine);
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.14), new THREE.MeshStandardMaterial({ color: 0xb08a3a, metalness: 0.8, roughness: 0.35 })); clasp.position.set(0.55, 0.02, 0); bk.add(clasp);
    this.scene.add(g);
    // a solid table: one box round it (turned 45 degrees, so its bounds cover it with a little to spare)
    this.addBox(x - 0.95, x + 0.95, y, y + 1.12, z - 0.95, z + 0.95);
    this.scrollBook = { x, z, y: y + 0.2 };
  }

  buildBed(x, z, floorY, yaw, label) {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.3, 2.1),
      new THREE.MeshStandardMaterial({ color: 0x4a3b28, roughness: 1 }));
    frame.position.y = 0.25;
    const matt = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 2.0),
      new THREE.MeshStandardMaterial({ color: 0x6a7258, roughness: 1 }));
    matt.position.y = 0.48;
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.45),
      new THREE.MeshStandardMaterial({ color: 0xb8b2a0, roughness: 1 }));
    pillow.position.set(0, 0.6, -0.7);
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.06, 1.2),
      new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 1 }));
    blanket.position.set(0, 0.59, 0.35);
    g.add(frame, matt, pillow, blanket);
    g.position.set(x, floorY, z);
    g.rotation.y = yaw;
    this.scene.add(g);
    this.addBox(x - 0.6, x + 0.6, floorY, floorY + 0.6, z - 1.1, z + 1.1);
    this.beds.push({ x, z, y: floorY, label });
  }

  // Tree hut — bigger, sealed (gables closed), one window, an openable door,
  // dinner table with two chairs. Bed / kitchen / Bill untouched by request.
  // update 69: a forest-floor tile that follows the hills (36 x 36 quads, vertices lifted by the hill height)
  // update 71: a forest-floor patch is a rectangle; buildHillGround paints the hill ground brown inside it
  floorTile(px, pz, size, m) { this.floorRects.push([px - size / 2, pz - size / 2, px + size / 2, pz + size / 2]); }
  // update 71: the forest's ground is ONE heightfield (hill.at on a G m grid). Every cell inside a floor rectangle, and every
  // cell outside one that carries any hill, becomes real mesh at the hill's height (brown floor / grass) with the same triangle
  // split hill.h interpolates on - what you see is exactly what you stand on. Flat grass cells keep the flat grass plane below.
  buildHillGround(ffMat) {
    const hill = this.hill, G = hill.G, CH = 48, S = CFG.world.square, LQ = CFG.world.laySquare, FILL = S + 40, n0 = Math.floor(-LQ / G) - 1 - CH * Math.ceil((FILL - LQ) / G / CH), n1 = Math.ceil(FILL / G) + 1;   /* update 95: the chunks start a whole chunk further out, so the old ones keep their cells */
    const rects = this.floorRects; this.ffMat = ffMat;   /* update 95: Skull Valley's range wears it at its foot */
    const inRect = (x, z) => { for (const [x0, z0, x1, z1] of rects) if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return true; return false; };
    let cells = 0, meshes = 0;
    const NC = n1 - n0, covered = new Uint8Array(NC * NC);   // update 72: 255 where the hill mesh covers a cell
    for (let cz = n0; cz < n1; cz += CH) for (let cx = n0; cx < n1; cx += CH) {
      const nx = Math.min(CH, n1 - cx), nz = Math.min(CH, n1 - cz), W1 = nx + 1;
      const pos = new Float32Array(W1 * (nz + 1) * 3), uv = new Float32Array(W1 * (nz + 1) * 2);
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const k = j * W1 + i, x = (cx + i) * G, z = (cz + j) * G; pos[k * 3] = x; pos[k * 3 + 1] = hill.at(cx + i, cz + j); pos[k * 3 + 2] = z; uv[k * 2] = x; uv[k * 2 + 1] = -z; }
      const lists = { floor: [], grass: [] };
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const ix = cx + i, iz = cz + j, floor = inRect((ix + 0.5) * G, (iz + 0.5) * G);
        if (skullDrawn(() => skullCell(ix, iz, G))) { covered[(iz - n0) * NC + (ix - n0)] = 255; continue; }
        if (highCell(ix, iz)) { covered[(iz - n0) * NC + (ix - n0)] = 255; continue; }   /* update 104: the green mountains draw their own ground on these cells */
        if (swampCell(ix, iz)) { covered[(iz - n0) * NC + (ix - n0)] = 255; continue; }   // update 99: the swamp draws its own ground on these cells   // update 81: Skull Valley draws its own ground on these cells (update 98: as it is drawn, out to the map's edge)
        if (!floor && hill.at(ix, iz) === 0 && hill.at(ix + 1, iz) === 0 && hill.at(ix, iz + 1) === 0 && hill.at(ix + 1, iz + 1) === 0) { const mx = (ix + 0.5) * G, mz = (iz + 0.5) * G, e = Math.max(Math.abs(mx), Math.abs(mz)); if (e <= LQ || e > FILL || this.desert.riverInfo(mx, mz).side > 0) continue; }   /* update 95: the flat grass plane ends at 1300 m - in the new ring a level cell is real grass too (not on the desert's bank: the sand lies there) */
        const a = j * W1 + i, b = (j + 1) * W1 + i, c = (j + 1) * W1 + i + 1, d = j * W1 + i + 1;
        (floor ? lists.floor : lists.grass).push(a, b, d, b, c, d); cells++; covered[(iz - n0) * NC + (ix - n0)] = 255;
      }
      for (const name of ["floor", "grass"]) {
        const list = lists[name]; if (!list.length) continue;
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setIndex(list); geo.computeVertexNormals(); geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, name === "floor" ? ffMat : this.grassMat); mesh.receiveShadow = true; this.scene.add(mesh); meshes++;
      }
    }
    // update 72: the flat grass plane at y=0 showed THROUGH every hollow (its hill mesh lies below zero there), so every pig,
    // chest and trunk in a dip sat 'inside the floor' and you walked under it. The plane keeps its holes and its reach beyond
    // the square, but its material now discards every fragment that lies in a cell the hill mesh covers - exactly those cells,
    // so there is no seam (the hill mesh meets it at zero on the edge nodes) and no second surface underneath.
    const base = this.groundMesh;
    if (base) {
      const tex = new THREE.DataTexture(covered, NC, NC, THREE.RedFormat, THREE.UnsignedByteType);
      tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
      const m = base.material.clone();
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uHillCells = { value: tex }; sh.uniforms.uHillOrigin = { value: new THREE.Vector2(n0 * G, n0 * G) }; sh.uniforms.uHillSpan = { value: NC * G };
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHillPos;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvHillPos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vHillPos; uniform sampler2D uHillCells; uniform vec2 uHillOrigin; uniform float uHillSpan;").replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (texture2D(uHillCells, (vHillPos.xz - uHillOrigin) / uHillSpan).r > 0.5) discard;");
      };
      m.customProgramCacheKey = () => "hillcut";
      base.material = m; m.needsUpdate = true;
    }
    this.hillGround = { cells, meshes };
    this.hillCovered = { data: covered, n0, NC, G };
  }
  buildHut() {
    const [hx, hz] = CFG.world.hutPos;
    const H = CFG.hut, W2 = H.w / 2, D2 = H.d / 2;
    const wh = H.wallH, wTop = 2.2 + wh;
    const woodGeos = [];
    const woodMat = this.mat("t_darkwood", 3, 3, 0x3a3226);
    const box = (cx, cy, cz, sx, sy, sz, collide = true) => {
      const g = new THREE.BoxGeometry(sx, sy, sz);
      g.translate(cx, cy, cz);
      woodGeos.push(g);
      if (collide) this.addBox(cx - sx / 2, cx + sx / 2, cy - sy / 2, cy + sy / 2, cz - sz / 2, cz + sz / 2);
    };
    // platform + stilts
    box(hx, 2.1, hz, H.w + 0.4, 0.2, H.d + 0.4, false);
    this.addBox(hx - W2, hx + W2, 0, 2.2, hz - D2, hz + D2);
    for (const [sx, sz] of [[-W2 + 0.3, -D2 + 0.3], [W2 - 0.3, -D2 + 0.3], [-W2 + 0.3, D2 - 0.3], [W2 - 0.3, D2 - 0.3], [0, -D2 + 0.3], [0, D2 - 0.3]])
      box(hx + sx, 1.05, hz + sz, 0.35, 2.1, 0.35);
    const wy = 2.2 + wh / 2, T = 0.22;
    // south wall: the doorway (the only entrance)
    box(hx - 0.65 - (W2 - 0.65) / 2, wy, hz + D2, W2 - 0.65, wh, T);
    box(hx + 0.65 + (W2 - 0.65) / 2, wy, hz + D2, W2 - 0.65, wh, T);
    box(hx, 2.2 + wh - 0.25, hz + D2, 1.4, 0.5, T, false);
    // north + east walls: sealed, no holes
    box(hx, wy, hz - D2, H.w, wh, T);
    box(hx + W2, wy, hz, T, wh, H.d);
    // west wall: ONE window to watch through (sill 1.0, top 2.2)
    box(hx - W2, wy, hz - 0.9 - (D2 - 0.9) / 2, T, wh, D2 - 0.9);
    box(hx - W2, wy, hz + 0.9 + (D2 - 0.9) / 2, T, wh, D2 - 0.9);
    box(hx - W2, 2.2 + 0.5, hz, T, 1.0, 1.8, false);
    box(hx - W2, 2.2 + wh - 0.2, hz, T, 0.4, 1.8, false);
    // shutters
    box(hx - W2 - 0.12, 2.2 + 1.6, hz - 1.15, 0.08, 1.2, 0.5, false);
    box(hx - W2 - 0.12, 2.2 + 1.6, hz + 1.15, 0.08, 1.2, 0.5, false);
    // pitched roof, sealed: slabs + ridge + eave beams + gable triangles
    const rise = H.ridge;
    const slopeH = D2 + 0.5;
    const slopeLen = Math.hypot(slopeH, rise) + 0.1;
    const pitch = Math.atan2(rise, slopeH);
    for (const side of [1, -1]) {
      const g = new THREE.BoxGeometry(H.w + 0.9, 0.14, slopeLen);
      g.rotateX(side * pitch);
      g.translate(hx, wTop + rise / 2 + 0.05, hz + side * slopeH / 2);
      woodGeos.push(g);
    }
    box(hx, wTop + rise + 0.1, hz, H.w + 1.0, 0.16, 0.5, false); // ridge beam
    box(hx, wTop + 0.06, hz + D2, H.w + 0.5, 0.28, 0.34, false); // eave beams
    box(hx, wTop + 0.06, hz - D2, H.w + 0.5, 0.28, 0.34, false);
    // gable triangles close the roof ends — double-sided so they render from
    // inside AND outside (the "open roof" hole was a one-sided face)
    const gableMat = woodMat.clone();
    gableMat.side = THREE.DoubleSide;
    for (const side of [-1, 1]) {
      const gx = hx + side * W2;
      const tri = new THREE.BufferGeometry();
      tri.setAttribute("position", new THREE.Float32BufferAttribute([
        gx, wTop - 0.1, hz - D2 - 0.6, gx, wTop - 0.1, hz + D2 + 0.6, gx, wTop + rise + 0.15, hz,
      ], 3));
      tri.setIndex([0, 1, 2]);
      tri.computeVertexNormals();
      tri.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 3, 0, 1.5, 1], 2));
      const m = new THREE.Mesh(tri, gableMat);
      this.scene.add(m);
    }
    // the window is for LOOKING, not leaving: invisible pane blocks the opening
    this.addBox(hx - W2 - 0.15, hx - W2 + 0.15, 2.2, wTop, hz - 1.0, hz + 1.0);
    // the DOOR — the frame stays put; ONLY the leaf swings on its hinge
    const doorGrp = this.mountDoor(this.assets.glb.door, hx, hz + D2, "hut");
    this.addBox(hx - 0.68, hx + 0.68, 2.2, 4.3, hz + D2 - 0.1, hz + D2 + 0.1);
    this.hutDoor = {
      grp: doorGrp, open: false,
      x: hx, z: hz + D2, y: 2.2,
      boxRef: this.boxes[this.boxes.length - 1],
      closedBox: Object.assign({}, this.boxes[this.boxes.length - 1]),
    };
    // a TRUE wooden staircase up to the door: stringers, treads, handrails.
    // (groundHeight already lerps this stretch, so the steps are pure looks.)
    const rz0 = hz + D2, rz1 = hz + D2 + 7.0;
    const nSteps = 12, stepRise = 2.2 / nSteps, stepRun = (rz1 - rz0) / nSteps;
    for (let i = 0; i < nSteps; i++) {
      const zc = rz1 - stepRun * (i + 0.5);
      const yTop = stepRise * (i + 1);
      // tread + riser board
      box(hx, yTop - 0.045, zc, 2.2, 0.09, stepRun + 0.08, false);
      box(hx, yTop - stepRise / 2 - 0.02, zc + stepRun / 2 - 0.03, 2.2, stepRise + 0.06, 0.06, false);
    }
    // stringers: two long boards following the slope
    for (const side of [-1, 1]) {
      const g = new THREE.BoxGeometry(0.14, 0.34, Math.hypot(7.0, 2.2) + 0.4);
      g.rotateX(Math.atan2(2.2, 7.0));
      g.translate(hx + side * 1.09, 1.06, rz0 + 3.5);
      woodGeos.push(g);
    }
    // handrails on posts
    for (const side of [-1, 1]) {
      const rail = new THREE.BoxGeometry(0.09, 0.09, Math.hypot(7.0, 2.2));
      rail.rotateX(Math.atan2(2.2, 7.0));
      rail.translate(hx + side * 1.14, 2.06, rz0 + 3.5);
      woodGeos.push(rail);
      for (let i = 0; i <= 3; i++) {
        const zc = rz1 - (7.0 / 3) * i;
        const yb = 2.2 * (rz1 - zc) / (rz1 - rz0);
        box(hx + side * 1.14, yb + 0.48, zc, 0.09, 0.96, 0.09, false);
      }
    }
    // kitchen (generated model — unchanged look)
    const kAsset = this.assets.glb.kitchen;
    if (kAsset) {
      const k = kAsset.model.clone();
      k.position.set(hx - 2.2, 2.2, hz - D2 + 0.35);
      this.scene.add(k);
      this.addBox(hx - 3.4, hx - 1.0, 2.2, 3.6, hz - D2, hz - D2 + 0.85);
      this.stoveBurner = null;
    } else {
      box(hx - 2.2, 2.2 + 0.45, hz - D2 + 0.5, 2.4, 0.9, 0.8);
      this.stoveBurner = null;
    }
    this.stove = { x: hx - 2.2, z: hz - D2 + 0.5, y: 2.2 };
    // Bill: stands by the kitchen — or sits at the dinner table sometimes
    this.bill = { x: hx + 0.5, z: hz - 2.4, y: 2.2, yaw: Math.PI * 0.85 };
    // dinner table + two chairs (generated models when available)
    const tx = hx - 1.2, tz = hz + 1.4;
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x352c20, roughness: 1 });
    const tAsset = this.assets.glb.table;
    if (tAsset) {
      const tm = tAsset.model.clone();
      tm.position.set(tx, 2.2, tz);
      this.scene.add(tm);
    } else {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 14), tableMat);
      top.position.set(tx, 2.2 + 0.8, tz);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.8, 8), tableMat);
      leg.position.set(tx, 2.2 + 0.4, tz);
      this.scene.add(top, leg);
    }
    // a sewing needle glints on the table — Bill sets out a fresh one each dawn
    {
      const nd = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.002, 0.17, 5),
        new THREE.MeshStandardMaterial({ color: 0xd4d9de, roughness: 0.25, metalness: 0.75 }));
      nd.rotation.z = Math.PI / 2 - 0.1;
      nd.rotation.y = 0.6;
      nd.position.set(tx + 0.3, 2.2 + 0.87, tz + 0.2);
      this.scene.add(nd);
      this.needleMesh = nd;
      this.needleSpot = { x: tx + 0.3, z: tz + 0.2, y: 3.0 };
    }
    this.addBox(tx - 0.75, tx + 0.75, 2.2, 3.1, tz - 0.75, tz + 0.75);
    const cAsset = this.assets.glb.chair;
    const chair = (cx, cz, yaw) => {
      if (cAsset) {
        const cm = cAsset.model.clone();
        cm.position.set(cx, 2.2, cz);
        cm.rotation.y = yaw;
        this.scene.add(cm);
      } else {
        const g = new THREE.Group();
        const seat = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.09, 0.52), tableMat);
        seat.position.y = 0.5;
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.08), tableMat);
        back.position.set(0, 0.85, 0.24);
        const ped = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), tableMat);
        ped.position.y = 0.25;
        g.add(seat, back, ped);
        g.position.set(cx, 2.2, cz);
        g.rotation.y = yaw;
        this.scene.add(g);
      }
      this.addBox(cx - 0.28, cx + 0.28, 2.2, 2.9, cz - 0.28, cz + 0.28);
    };
    // chairs face EACH OTHER across the table (turned 180° from before)
    chair(tx - 1.15, tz, Math.PI / 2);
    chair(tx + 1.15, tz, -Math.PI / 2);
    this.chairs = {
      bill: { x: tx - 1.15, z: tz, y: 2.2, yaw: Math.PI / 2 },
      sit: { x: tx + 1.15, z: tz, y: 2.2, yaw: Math.PI / 2 },
    };
    // crates + the GENERATED barrel + lantern
    box(hx + 3.6, 2.2 + 0.3, hz + 2.6, 0.6, 0.6, 0.6, false);
    box(hx + 3.1, 2.2 + 0.24, hz + 2.9, 0.48, 0.48, 0.48, false);
    const brlAsset = this.assets.glb.barrel;
    if (brlAsset) {
      const brl = brlAsset.model.clone();
      brl.position.set(hx + 5.2, 0, hz + 2.2);
      brl.rotation.y = 0.7;
      this.scene.add(brl);
    } else {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.0, 10),
        new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }));
      barrel.position.set(hx + 5.2, 0.5, hz + 2.2);
      this.scene.add(barrel);
    }
    this.addBox(hx + 4.75, hx + 5.65, 0, 1, hz + 1.75, hz + 2.65);
    const lnAsset = this.assets.glb.lantern;
    if (lnAsset) {
      const ln = lnAsset.model.clone();
      ln.position.set(hx + 1.3, 2.2 + 1.85, hz + D2 + 0.2);
      this.scene.add(ln);
    } else {
      const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x2a2c2e, emissive: 0xc98a4a, emissiveIntensity: 1.2 }));
      lantern.position.set(hx + 1.3, 2.2 + 2.1, hz + D2 + 0.15);
      this.scene.add(lantern);
    }
    // OUTSIDE light: spot the hut through the trees at night
    const porchLight = new THREE.PointLight(0xd89a4a, 10, 14, 2);
    porchLight.position.set(hx + 1.3, 2.2 + 2.2, hz + D2 + 0.6);
    this.scene.add(porchLight);
    // INSIDE light: a hanging oil lamp under the ridge — shelter with light
    const lampCord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 5),
      new THREE.MeshStandardMaterial({ color: 0x1c1a16, roughness: 1 }));
    lampCord.position.set(hx - 0.3, wTop + 0.75, hz);
    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: 0x2e3134, roughness: 0.7, metalness: 0.4 }));
    lampShade.position.set(hx - 0.3, wTop + 0.36, hz);
    const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffc060, emissiveIntensity: 2.2 }));
    lampBulb.position.set(hx - 0.3, wTop + 0.24, hz);
    this.scene.add(lampCord, lampShade, lampBulb);
    const lampLight = new THREE.PointLight(0xe8b060, 20, 12, 2);
    lampLight.position.set(hx - 0.3, wTop + 0.1, hz);
    this.scene.add(lampLight);

    const hbAsset = this.assets.glb.hutbed;
    if (hbAsset) {
      const b = hbAsset.model.clone();
      b.position.set(hx + 3.0, 2.3, hz + 0.4);
      this.scene.add(b);
      this.addBox(hx + 2.3, hx + 3.7, 2.3, 2.95, hz - 0.7, hz + 1.5);
      this.beds.push({ x: hx + 3.0, z: hz + 0.4, y: 2.3, label: "hut" });
    } else {
      this.buildBed(hx + 3.0, hz + 0.4, 2.3, 0, "hut");
    }

    // Bill's CLOSET: generated wardrobe with his books and clothes (decor)
    const clAsset = this.assets.glb.closet;
    if (clAsset) {
      const cl = clAsset.model.clone();
      cl.position.set(hx - 4.05, 2.2, hz - 1.9);
      cl.rotation.y = Math.PI / 2;
      this.scene.add(cl);
    }
    this.addBox(hx - 4.4, hx - 3.7, 2.2, 4.4, hz - 2.6, hz - 1.2);
    // Bill's WOODEN CHEST: extra storage he only unlocks for a true friend
    const wcAsset = this.assets.glb.woodchest;
    if (wcAsset) {
      const wc = wcAsset.model.clone();
      wc.position.set(hx + 3.8, 2.2, hz - 2.7);
      wc.rotation.y = -Math.PI / 2;
      this.scene.add(wc);
    } else {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.6), woodMat);
      body.position.set(hx + 3.8, 2.5, hz - 2.7);
      this.scene.add(body);
    }
    this.addBox(hx + 3.35, hx + 4.25, 2.2, 2.9, hz - 3.1, hz - 2.3);
    this.hutChest = { x: hx + 3.8, z: hz - 2.7, y: 2.2 };

    // chicken pen behind the hut
    const P = CFG.pen;
    const pz0 = hz + P.z0, pz1 = hz + P.z1, px0 = hx + P.x0, px1 = hx + P.x1;
    const rail = (cx, cy, cz, sx, sz) => box(cx, cy, cz, sx, 0.08, sz, false);
    const post = (cx, cz) => box(cx, 0.45, cz, 0.12, 0.9, 0.12, false);
    for (let x = px0; x <= px1 + 0.01; x += 1.5) post(x, pz0), post(x, pz1);
    for (let z = pz0; z <= pz1 + 0.01; z += 1.25) post(px0, z), post(px1, z);
    rail((px0 + px1) / 2, 0.42, pz0, px1 - px0, 0.06); rail((px0 + px1) / 2, 0.78, pz0, px1 - px0, 0.06);
    rail(px0, 0.42, (pz0 + pz1) / 2, 0.06, pz1 - pz0); rail(px0, 0.78, (pz0 + pz1) / 2, 0.06, pz1 - pz0);
    const gz = (pz0 + pz1) / 2;
    rail(px1, 0.42, (pz0 + gz - 0.6) / 2, 0.06, gz - 0.6 - pz0); rail(px1, 0.78, (pz0 + gz - 0.6) / 2, 0.06, gz - 0.6 - pz0);
    rail(px1, 0.42, (gz + 0.6 + pz1) / 2, 0.06, pz1 - gz - 0.6); rail(px1, 0.78, (gz + 0.6 + pz1) / 2, 0.06, pz1 - gz - 0.6);
    this.addBox(px0 - 0.06, px1 + 0.06, 0, 0.9, pz0 - 0.06, pz0 + 0.06);
    this.addBox(px0 - 0.06, px0 + 0.06, 0, 0.9, pz0, pz1);
    this.addBox(px1 - 0.06, px1 + 0.06, 0, 0.9, pz0, gz - 0.6);
    this.addBox(px1 - 0.06, px1 + 0.06, 0, 0.9, gz + 0.6, pz1);

    this.scene.add(new THREE.Mesh(mergeGeometries(woodGeos), woodMat));
  }

  buildTrees() {
    const rng = this.rng;
    const treeScale = () => { const u = rng(); return u < 0.14 ? 1.55 + rng() * 0.55 : u < 0.3 ? 0.55 + rng() * 0.22 : 0.85 + rng() * 0.55; };   // update 69: some giants, some saplings
    const positions = [];
    const [hx, hz] = CFG.world.hutPos;
    const W = CFG.world;
    let guard = 0;
    while (positions.length < W.treeCount && guard++ < 60000) {
      const x = (rng() * 2 - 1) * W.treeMaxR;
      const z = (rng() * 2 - 1) * W.treeMaxR;
      const r = Math.hypot(x, z);
      if (r < W.treeMinR || r > W.treeMaxR) continue;
      if (this.distToPath(x, z) < W.pathClearance) continue;
      if (Math.hypot(x - hx, z - hz) < 9) continue; // clearing matches the bigger hut
      if (W.chests.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 2.6)) continue;
      if (W.appleTrees.some(([ax, az]) => Math.hypot(x - ax, z - az) < 5)) continue;
      if (positions.some(([px, pz]) => Math.hypot(x - px, z - pz) < W.treeSpacing)) continue;
      positions.push([x, z, 0.8 + rng() * 0.5, rng() * Math.PI * 2]);
    }

    // the NEW AREA: a second, vast forest ring beyond the old boundary
    const NA = CFG.newArea;
    let guard2 = 0;
    const newStart = positions.length;
    while (positions.length - newStart < NA.treeCount && guard2++ < 90000) {
      const x = (rng() * 2 - 1) * NA.treeMaxR;
      const z = (rng() * 2 - 1) * NA.treeMaxR;
      const r = Math.hypot(x, z);
      if (r < NA.treeMinR || r > NA.treeMaxR) continue;
      if (this.inNewLandmark(x, z)) continue;
      if (CFG.newArea.chests.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 2.6)) continue;
      if (positions.some(([px, pz]) => Math.hypot(x - px, z - pz) < W.treeSpacing)) continue;
      positions.push([x, z, 0.8 + rng() * 0.5, rng() * Math.PI * 2]);
    }

    // the DEEP-JUNGLE ring (update 8): the old map untouched, more forest around it
    const allApples = [...CFG.world.appleTrees, ...CFG.appleTrees2];
    const R2 = CFG.ring2;
    let guard3 = 0;
    const r2Start = positions.length;
    while (positions.length - r2Start < R2.treeCount && guard3++ < 90000) {
      const x = (rng() * 2 - 1) * R2.treeMaxR;
      const z = (rng() * 2 - 1) * R2.treeMaxR;
      const r = Math.hypot(x, z);
      if (r < R2.treeMinR || r > R2.treeMaxR) continue;
      if (this.inMountain(x, z)) continue;   // the rocky biome grows only dead wood
      if (this.inNewLandmark(x, z)) continue;
      if (R2.chests.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 2.6)) continue;
      if (allApples.some(([ax, az]) => Math.hypot(x - ax, z - az) < 5)) continue;
      if (positions.some(([px, pz]) => Math.hypot(x - px, z - pz) < W.treeSpacing)) continue;
      positions.push([x, z, treeScale(), rng() * Math.PI * 2]);
    }

    // the FRONTIER ring (update 10): pure wild forest, room for future content
    const R3 = CFG.ring3;
    let guard4 = 0;
    const r3Start = positions.length;
    while (positions.length - r3Start < R3.treeCount && guard4++ < 90000) {
      const x = (rng() * 2 - 1) * R3.treeMaxR;
      const z = (rng() * 2 - 1) * R3.treeMaxR;
      const r = Math.hypot(x, z);
      if (r < R3.treeMinR || r > R3.treeMaxR) continue;
      if (this.inMountain(x, z)) continue;
      if (this.inNewLandmark(x, z)) continue;
      if (CFG.extraChests.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 2.6)) continue;
      if (allApples.some(([ax, az]) => Math.hypot(x - ax, z - az) < 5)) continue;
      if (positions.some(([px, pz]) => Math.hypot(x - px, z - pz) < W.treeSpacing)) continue;
      positions.push([x, z, treeScale(), rng() * Math.PI * 2]);
    }

    // update 23: the EXPANSION BAND — the square grew 10%, and the new ring
    // fills with the same wild forest (the mountain corner rejects it and
    // grows bare rock by its own radial profile instead)
    const R4 = CFG.ring4;
    let guard4b = 0;
    const r4Start = positions.length;
    while (positions.length - r4Start < R4.treeCount && guard4b++ < 90000) {
      const x = (rng() * 2 - 1) * R4.treeMaxR;
      const z = (rng() * 2 - 1) * R4.treeMaxR;
      const r = Math.hypot(x, z);
      if (r < R4.treeMinR || r > R4.treeMaxR) continue;
      if (this.inMountain(x, z)) continue;
      if (this.inNewLandmark(x, z)) continue;   // update 30: the outer bands keep clear of landmarks too
      if (positions.some(([px, pz]) => Math.hypot(x - px, z - pz) < W.treeSpacing)) continue;
      positions.push([x, z, treeScale(), rng() * Math.PI * 2]);
    }

    // update 27: the second expansion band, one ring further out
    const R5 = CFG.ring5;
    let guard4c = 0;
    const r5Start = positions.length;
    while (positions.length - r5Start < R5.treeCount && guard4c++ < 120000) {
      const x = (rng() * 2 - 1) * R5.treeMaxR;
      const z = (rng() * 2 - 1) * R5.treeMaxR;
      const r = Math.hypot(x, z);
      if (r < R5.treeMinR || r > R5.treeMaxR) continue;
      if (this.inMountain(x, z)) continue;
      if (this.inNewLandmark(x, z)) continue;   // update 30
      if (positions.some(([px, pz]) => Math.hypot(x - px, z - pz) < W.treeSpacing)) continue;
      positions.push([x, z, treeScale(), rng() * Math.PI * 2]);
    }
    // update 29: the third expansion band — same recipe, one ring further out
    const R6 = CFG.ring6;
    let guard4d = 0;
    const r6Start = positions.length;
    while (positions.length - r6Start < R6.treeCount && guard4d++ < 160000) {
      const x = (rng() * 2 - 1) * R6.treeMaxR;
      const z = (rng() * 2 - 1) * R6.treeMaxR;
      const r = Math.hypot(x, z);
      if (r < R6.treeMinR || r > R6.treeMaxR) continue;
      if (this.inMountain(x, z)) continue;
      if (this.inNewLandmark(x, z)) continue;   // update 30
      if (positions.some(([px, pz]) => Math.hypot(x - px, z - pz) < W.treeSpacing)) continue;
      positions.push([x, z, treeScale(), rng() * Math.PI * 2]);
    }

    // update 36: the fourth expansion band — same recipe, one ring further out
    const R7 = CFG.ring7;
    let guard4e = 0;
    const r7Start = positions.length;
    while (positions.length - r7Start < R7.treeCount && guard4e++ < 200000) {
      const x = (rng() * 2 - 1) * R7.treeMaxR;
      const z = (rng() * 2 - 1) * R7.treeMaxR;
      const r = Math.hypot(x, z);
      if (r < R7.treeMinR || r > R7.treeMaxR) continue;
      if (this.inMountain(x, z)) continue;
      if (this.inNewLandmark(x, z)) continue;
      if (this.desert.inDesert(x, z) || this.desert.riverDist(x, z) < 20) continue;
      if (positions.some(([px, pz]) => Math.hypot(x - px, z - pz) < W.treeSpacing)) continue;
      positions.push([x, z, treeScale(), rng() * Math.PI * 2]);
    }
    // update 37: the fifth expansion band — ring8
    const R8 = CFG.ring8;
    let guard8 = 0;
    const r8Start = positions.length;
    while (positions.length - r8Start < R8.treeCount && guard8++ < 300000) {
      const x = (rng() * 2 - 1) * R8.treeMaxR;
      const z = (rng() * 2 - 1) * R8.treeMaxR;
      const r = Math.hypot(x, z);
      if (r < R8.treeMinR || r > R8.treeMaxR) continue;
      if (this.inMountain(x, z)) continue;
      if (this.inNewLandmark(x, z)) continue;
      if (this.desert.inDesert(x, z) || this.desert.riverDist(x, z) < 20) continue;
      if (this.ring8Apples.some(([ax, az]) => Math.hypot(x - ax, z - az) < 5)) continue;
      if (this.ring8Chests.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 2.6)) continue;
      if (positions.some(([px, pz]) => Math.hypot(x - px, z - pz) < W.treeSpacing)) continue;
      positions.push([x, z, treeScale(), rng() * Math.PI * 2]);
    }
    // update 38: the sixth expansion band — ring9
    const R9 = CFG.ring9;
    let guard9 = 0;
    const r9Start = positions.length;
    while (positions.length - r9Start < R9.treeCount && guard9++ < 300000) {
      const x = (rng() * 2 - 1) * R9.treeMaxR;
      const z = (rng() * 2 - 1) * R9.treeMaxR;
      const r = Math.hypot(x, z);
      if (r < R9.treeMinR || r > R9.treeMaxR) continue;
      if (this.inMountain(x, z)) continue;
      if (this.inNewLandmark(x, z)) continue;
      if (this.desert.inDesert(x, z) || this.desert.riverDist(x, z) < 20) continue;
      if (positions.some(([px, pz]) => Math.hypot(x - px, z - pz) < W.treeSpacing)) continue;
      positions.push([x, z, treeScale(), rng() * Math.PI * 2]);
    }
    // update 80: the seventh expansion band (the square grew a fifth) — ring10
    const R10 = CFG.ring10;
    let guard10 = 0;
    const r10Start = positions.length;
    while (positions.length - r10Start < R10.treeCount && guard10++ < 300000) {
      const x = (rng() * 2 - 1) * R10.treeMaxR;
      const z = (rng() * 2 - 1) * R10.treeMaxR;
      const r = Math.hypot(x, z);
      if (r < R10.treeMinR || r > R10.treeMaxR) continue;
      if (this.inMountain(x, z)) continue;
      if (this.inNewLandmark(x, z)) continue;
      if (this.desert.inDesert(x, z) || this.desert.riverDist(x, z) < 20) continue;
      if (positions.some(([px, pz]) => Math.hypot(x - px, z - pz) < W.treeSpacing)) continue;
      positions.push([x, z, treeScale(), rng() * Math.PI * 2]);
    }
    // update 36: the desert and the river hold no forest — every earlier band is filtered too
    for (let i = positions.length - 1; i >= 0; i--) {
      const [px, pz] = positions[i];
      if (this.desert.inDesert(px, pz) || this.desert.riverDist(px, pz) < 20) positions.splice(i, 1);
    }

    // update 16: THE WORLD IS A SQUARE — wild forest floods the three corners
    // beyond the old circle. The fourth corner belongs to the mountain.
    const SQ = W.laySquare - 6;
    let guard5 = 0, cornerN = 0;
    while (cornerN < 5400 && guard5++ < 1100000) {   // update 38: the corners grew with the square
      const x = (rng() * 2 - 1) * SQ;
      const z = (rng() * 2 - 1) * SQ;
      if (Math.hypot(x, z) < W.boundaryR - 2) continue;  // corners only
      if (this.inMountain(x, z)) continue;
      if (this.inNewLandmark(x, z)) continue;   // update 30: Dirk's farm sits in the south-east corner now
      if (this.desert.inDesert(x, z) || this.desert.riverDist(x, z) < 20) continue;   // update 36
      if (this.ring8Apples.some(([ax, az]) => Math.hypot(x - ax, z - az) < 5)) continue;   // update 37
      if (this.ring8Chests.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 2.6)) continue;
      if (positions.some(([px, pz]) => Math.hypot(x - px, z - pz) < W.treeSpacing)) continue;
      positions.push([x, z, treeScale(), rng() * Math.PI * 2]);
      cornerN++;
    }

    // every facility now sits WRAPPED in forest — deliberate tree screens
    // with a gap left open toward each one's natural approach
    const screen = (cx, cz, radius, count, gapA, gapHalf) => {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        let da = a - gapA;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        if (Math.abs(da) < gapHalf) continue;
        const rr = radius + rng() * 3;
        const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
        // update 30: the square is the frontier now (the farm's screen lies past the old circle)
        if (Math.abs(x) > CFG.world.laySquare - 4 || Math.abs(z) > CFG.world.laySquare - 4) continue;
        if (this.distToPath(x, z) < W.pathClearance) continue;
        positions.push([x, z, 0.9 + rng() * 0.4, rng() * Math.PI * 2]);
      }
    };
    const LH = CFG.lighthouse, NE2 = CFG.nest, CT = CFG.container, CP2 = CFG.camp, RV2 = CFG.ruins;
    screen(LH.x, LH.z, 16, 14, Math.PI / 2, 0.7);        // lighthouse — path from the south kept open
    // update 29: a loose ring of wood around the farm, open toward the temple side
    screen(CFG.farm.x, CFG.farm.z, 41, 26, Math.atan2(-CFG.farm.z, -CFG.farm.x), 0.6);
    screen(NE2.x, NE2.z, 13, 12, Math.PI, 0.6);          // nest — western approach open
    screen(CT.x, CT.z, 12, 12, 0, 0.6);                  // container — door side open
    screen(CP2.x, CP2.z, 21, 16, CP2.gateA, 0.55);       // camp — the gate stays clear
    screen(RV2.x, RV2.z, 40, 22, -Math.PI / 2, 0.8);     // ruins — northern gap for the guardian's circle

    // deliberate screen of trees AROUND the hut — it must be found, not seen.
    // Gaps stay open: the ramp approach (south), the pen side, the pen gate.
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const deg = a * 180 / Math.PI;
      if (deg > 55 && deg < 125) continue;    // ENTRANCE gap — nothing in front of the door
      if (deg > 245 && deg < 295) continue;   // pen side
      if (deg > 340 || deg < 25) continue;    // pen gate side
      const rr = 10 + rng() * 3.5;
      const x = hx + Math.cos(a) * rr, z = hz + Math.sin(a) * rr * 1.25;
      if (this.inPen(x, z)) continue;
      if (Math.abs(x - hx) < 3.0 && z > hz + 2 && z < hz + 13) continue; // never block the ramp
      positions.push([x, z, 0.95 + rng() * 0.35, rng() * Math.PI * 2]);
    }

    // update 75: the hidden forest is denser - extra trees inside its line; none in its lake or its village
    if (CFG.hidden) {
      const HP = CFG.hidden.poly; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [px, pz] of HP) { x0 = Math.min(x0, px); x1 = Math.max(x1, px); z0 = Math.min(z0, pz); z1 = Math.max(z1, pz); }
      for (let i = positions.length - 1; i >= 0; i--) if (this.inNewLandmark(positions[i][0], positions[i][1], 2) && pointInPoly(HP, positions[i][0], positions[i][1])) positions.splice(i, 1);
      let added = 0, guardH = 0;
      while (added < CFG.hidden.extraTrees && guardH++ < 60000) {
        const x = x0 + rng() * (x1 - x0), z = z0 + rng() * (z1 - z0);
        if (!pointInPoly(HP, x, z) || !this.inForestL(x, z) || this.distToPath(x, z) < W.pathClearance || this.inNewLandmark(x, z, 2)) continue;   // update 76: never in the lake, the village or on the path
        if (positions.some(([px, pz]) => Math.abs(px - x) < 6 && Math.abs(pz - z) < 6 && Math.hypot(x - px, z - pz) < W.treeSpacing * 0.75)) continue;
        positions.push([x, z, treeScale(), rng() * Math.PI * 2]); added++;
      }
    }
    // update 95: the square grew 5% (1398 -> 1468 m). The new ring gets forest of its own, as dense as the old outer forest (one tree to some 850 m2),
    // from its OWN dice: the world's dice are not touched, so no tree, chest or stone that stood before stands anywhere else now.
    { const LQ = W.laySquare, NQ = W.sq99 - 6; let sd = (CFG.seed ^ 0x5eed95) >>> 0;   /* update 100: the ring of update 95 is rolled in the square it was rolled in */
      const br = () => { sd = (sd + 0x6D2B79F5) >>> 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const okB = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > LQ + 2 && !this.inMountain(x, z) && !this.inNewLandmark(x, z) && !this.desert.inDesert(x, z) && this.desert.riverDist(x, z) >= 20 && !(CFG.skull && (skullInside(x, z) || skullH(x, z) > 0));
      let cellsB = 0; for (let x = -NQ; x <= NQ; x += 10) for (let z = -NQ; z <= NQ; z += 10) if (okB(x, z)) cellsB++;
      const want = Math.round(cellsB * 100 / 850), grid = new Map(), gk = (x, z) => Math.floor(x / 4) * 100003 + Math.floor(z / 4); let nB = 0, guardB = 0;
      while (nB < want && guardB++ < 200000) {
        const t = (br() * 2 - 1) * NQ, d = LQ + 2 + br() * (NQ - LQ - 2), side = Math.floor(br() * 4), x = side === 0 ? d : side === 1 ? -d : t, z = side === 2 ? d : side === 3 ? -d : t;
        if (!okB(x, z)) continue;
        let clear = true; for (let a = -1; a <= 1 && clear; a++) for (let b = -1; b <= 1 && clear; b++) { const arr = grid.get(gk(x + a * 4, z + b * 4)); if (arr) for (const q of arr) if (Math.hypot(q[0] - x, q[1] - z) < W.treeSpacing) { clear = false; break; } }
        if (!clear) continue;
        const u = br(), sc = u < 0.14 ? 1.55 + br() * 0.55 : u < 0.3 ? 0.55 + br() * 0.22 : 0.85 + br() * 0.55, p4 = [x, z, sc, br() * Math.PI * 2];
        positions.push(p4); const k = gk(x, z); let arr = grid.get(k); if (!arr) grid.set(k, arr = []); arr.push(p4); nB++;
      }
      this.bandTrees = nB; }
    // update 100: the square grew a fifth (1468 -> 1762 m). The ring beyond the old edge gets forest of its own, as dense as the ring of
    // update 95 (one tree to some 850 m2), again from its OWN dice - no tree, chest or stone that stood before stands anywhere else.
    // Not on the desert's sand, not by the river, not on Skull Valley's new ground.
    { const LQ = W.sq99, NQ = W.square - 6; let sd = (CFG.seed ^ 0x5eed100) >>> 0;
      const br = () => { sd = (sd + 0x6D2B79F5) >>> 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const okB = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > LQ + 2 && !this.desert.inDesert(x, z) && this.desert.riverDist(x, z) >= 20 && !(CFG.skull && skullDrawn100(() => skullInside(x, z) || skullH(x, z) > 0));   /* update 101: asked of the valley as update 100 drew it (skullDrawn100) - the same answers, so the same trees */
      let cellsB = 0; for (let x = -NQ; x <= NQ; x += 10) for (let z = -NQ; z <= NQ; z += 10) if (okB(x, z)) cellsB++;
      const want = Math.round(cellsB * 100 / 850), grid = new Map(), gk = (x, z) => Math.floor(x / 4) * 100003 + Math.floor(z / 4); let nB = 0, guardB = 0;
      while (nB < want && guardB++ < 400000) {
        const t = (br() * 2 - 1) * NQ, d = LQ + 2 + br() * (NQ - LQ - 2), side = Math.floor(br() * 4), x = side === 0 ? d : side === 1 ? -d : t, z = side === 2 ? d : side === 3 ? -d : t;
        if (!okB(x, z)) continue;
        let clear = true; for (let a = -1; a <= 1 && clear; a++) for (let b = -1; b <= 1 && clear; b++) { const arr = grid.get(gk(x + a * 4, z + b * 4)); if (arr) for (const q of arr) if (Math.hypot(q[0] - x, q[1] - z) < W.treeSpacing) { clear = false; break; } }
        if (!clear) continue;
        const u = br(), sc = u < 0.14 ? 1.55 + br() * 0.55 : u < 0.3 ? 0.55 + br() * 0.22 : 0.85 + br() * 0.55, p4 = [x, z, sc, br() * Math.PI * 2];
        positions.push(p4); const k = gk(x, z); let arr = grid.get(k); if (!arr) grid.set(k, arr = []); arr.push(p4); nB++;
      }
      this.bandTrees100 = nB; }
    /* update 98: the trees that stood where Skull Valley now runs on to the map's edge (the straight strip of forest grass behind its wall) are not drawn.
       Their colliders stay until main.js turns the valley's new edge on (cutValleyTrees), so nothing placed after them is placed anywhere else. */
    const cut98 = this.valleyCut98 = new Set(positions.filter(([x, z]) => skullDrawn100(() => inSkullExt(x, z) || skullH(x, z) > 0.3)));   /* update 101: the same trees as update 100 took out, whatever the rock is now (no tree comes back, none goes) */
    const cut104 = this.highTrees104 = new Set(positions.filter(([x, z]) => inHighland(x, z)));   /* update 104: the trees behind the mountains' line are drawn by the mountains, as pines, on the same spots */
    const cut99 = this.swampTrees99 = new Set(positions.filter(([x, z]) => inSwamp(x, z)));   /* update 99: the trees inside the swamp's line are drawn by the swamp as its own trees, on the same spots (their colliders, shade and climbing stay) */
    const treeAsset = this.assets.glb.tree;
    const dummy = new THREE.Object3D();
    if (treeAsset) {
      const meshes = [];
      treeAsset.model.traverse((o) => { if (o.isMesh) meshes.push(o); });
      // one whole-world InstancedMesh can never be culled — bucket the forest
      // into 64m grid cells so cells off-screen or past the fog wall cost nothing
      const CELL = 64, HALF = CFG.world.laySquare + 6;
      const cells = new Map();
      // the CLIMBABLE trees (update 27) — actual forest trunks, never the
      // rocks and posts that also live in the collision grid
      this.treePoints = positions.map(([x, z]) => [x, z]);
      this.treePlacements = positions;   // update 77: x, z, scale, yaw - the hidden forest sets its carvings on the real bark
      for (const p of positions) {
        if (cut98.has(p) || cut99.has(p) || cut104.has(p)) continue;   // update 98; update 99
        const k = Math.floor((p[0] + HALF) / CELL) * 1000 + Math.floor((p[1] + HALF) / CELL);
        let arr = cells.get(k);
        if (!arr) cells.set(k, arr = []);
        arr.push(p);
      }
      for (const src of meshes.slice(0, 3)) {
        src.updateWorldMatrix(true, false);
        for (const arr of cells.values()) {
          const inst = new THREE.InstancedMesh(src.geometry, src.material, arr.length);
          for (let i = 0; i < arr.length; i++) {
            const [x, z, s, rot] = arr[i];
            dummy.position.set(x, this.hill ? this.hill.h(x, z) : 0, z);
            dummy.rotation.set(0, rot, 0);
            dummy.scale.setScalar(s);
            dummy.updateMatrix();
            dummy.matrix.multiply(src.matrixWorld);
            inst.setMatrixAt(i, dummy.matrix);
          }
          inst.instanceMatrix.needsUpdate = true;
          inst.computeBoundingSphere(); // instance-aware sphere — frustum culling works per cell
          this.scene.add(inst);
          (this.treeChunks ||= []).push(inst);
        }
      }
    } else {
      const trunkG = new THREE.CylinderGeometry(0.35, 0.55, 6, 6); trunkG.translate(0, 3, 0);
      const canG = new THREE.ConeGeometry(3.2, 8, 7); canG.translate(0, 9.5, 0);
      const trunkI = new THREE.InstancedMesh(trunkG, new THREE.MeshStandardMaterial({ color: 0x4a3b28, roughness: 1 }), positions.length);
      const canI = new THREE.InstancedMesh(canG, new THREE.MeshStandardMaterial({ color: 0x39432f, roughness: 1 }), positions.length);
      for (let i = 0; i < positions.length; i++) {
        const [x, z, s, rot] = positions[i];
        dummy.position.set(x, this.hill ? this.hill.h(x, z) : 0, z); dummy.rotation.set(0, rot, 0); dummy.scale.setScalar(s);
        dummy.updateMatrix();
        trunkI.setMatrixAt(i, dummy.matrix); canI.setMatrixAt(i, dummy.matrix);
      }
      trunkI.instanceMatrix.needsUpdate = canI.instanceMatrix.needsUpdate = true;
      this.scene.add(trunkI, canI);
    }
    for (const [x, z, s] of positions) {
      this.addTree(x, z, 0.55 * s);
      // thick trunks break the T-Rex's line of sight — hide behind them
      if (s > 1.18) this.occluders.push({ x, z, r: 0.8 * s });
    }

    const am = this.assets.glb.appletree;
    for (const [ax, az] of [...CFG.world.appleTrees, ...CFG.appleTrees2, ...this.ring8Apples]) {   // update 37: +30
      if (am) {
        const t = am.model.clone();
        t.position.set(ax, this.hill ? this.hill.h(ax, az) : 0, az);
        this.scene.add(t); (this.appleTreeMeshes ||= []).push(t);   // update 99: kept, so the swamp can take the four inside it away
      } else {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 2.6, 6),
          new THREE.MeshStandardMaterial({ color: 0x4a3b28 }));
        trunk.position.set(ax, 1.3, az);
        const crown = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6),
          new THREE.MeshStandardMaterial({ color: 0x44503a }));
        crown.position.set(ax, 3.6, az);
        this.scene.add(trunk, crown);
      }
      this.addTree(ax, az, 0.5);
    }
  }

  // instanced 3D grass tufts — the ground is not flat-bare anymore
  buildGrass() {
    const rng = this.rng;
    const R = CFG.ruin;
    const tuftTex = new THREE.CanvasTexture(makeGrassCanvas());
    tuftTex.colorSpace = THREE.SRGBColorSpace;
    const tuftMat = new THREE.MeshStandardMaterial({
      map: tuftTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1,
    });
    const single = new THREE.PlaneGeometry(0.62, 0.42);
    single.translate(0, 0.21, 0);
    const cross = mergeGeometries([single, single.clone().rotateY(Math.PI / 2)]);
    const grassTotal = CFG.world.grassCount + CFG.newArea.grassCount + CFG.ring2.grassCount + CFG.ring3.grassCount + CFG.ring4.grassCount + CFG.ring5.grassCount + CFG.ring6.grassCount + CFG.ring7.grassCount + CFG.ring8.grassCount + CFG.ring9.grassCount + CFG.ring10.grassCount;
    const GR = CFG.ring10.treeMaxR - 2;   // the grass disc hugs the outermost band (update 80: ring10)
    const inst = new THREE.InstancedMesh(cross, tuftMat, grassTotal);
    inst.frustumCulled = false;
    const dummy = new THREE.Object3D();
    let placed = 0, guard = 0;
    const [hx, hz] = CFG.world.hutPos;
    while (placed < grassTotal && guard++ < 200000) {
      const x = (rng() * 2 - 1) * GR;
      const z = (rng() * 2 - 1) * GR;
      const r = Math.hypot(x, z);
      if (r > GR) continue;
      if (this.inNewLandmark(x, z, 2)) continue;
      if (this.desert.inDesert(x, z) || this.desert.riverDist(x, z) < 18) continue;   // update 36: no grass on sand or in the river
      if (this.distToPath(x, z) < 2.8) continue;
      if (x > -R.halfX - 0.8 && x < R.halfX + 0.8 && z > -R.halfZ - 0.8 && z < R.halfZ + 0.8) continue;
      if (Math.hypot(x - hx, z - hz) < 4) continue;
      if (r > 56 && rng() < 0.4) continue; // sparser under the canopy
      dummy.position.set(x, this.hill ? this.hill.h(x, z) : 0, z);
      dummy.rotation.set(0, rng() * Math.PI, 0);
      const s = 0.7 + rng() * 0.8;
      dummy.scale.set(s, s * (0.8 + rng() * 0.55), s);
      dummy.updateMatrix();
      inst.setMatrixAt(placed++, dummy.matrix);
    }
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    this.scene.add(inst);
    // the quality presets thin the grass by capping the instance count
    this.grassInst = inst;
    this.grassTotal = placed;
  }

  // foliage density lever (quality presets): purely visual — grass only,
  // never trees (colliders/cover) or twigs (the alarm mechanic)
  setFoliage(frac) {
    if (!this.grassInst) return;
    this.grassInst.count = Math.max(1, Math.round(this.grassTotal * Math.min(1, frac)));
  }

  // dry branches that CRACK when stepped on — the forest's alarm system
  buildTwigs() {
    const rng = this.rng;
    const geo = new THREE.CylinderGeometry(0.025, 0.04, 0.85, 5);
    geo.rotateZ(Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({ color: 0x4e4030, roughness: 1 });
    const twigTotal = CFG.world.twigCount + CFG.newArea.twigCount + CFG.ring2.twigCount + CFG.ring3.twigCount;
    const inst = new THREE.InstancedMesh(geo, mat, twigTotal);
    const dummy = new THREE.Object3D();
    let placed = 0, guard = 0;
    while (placed < twigTotal && guard++ < 60000) {
      const x = (rng() * 2 - 1) * 392;
      const z = (rng() * 2 - 1) * 392;
      const r = Math.hypot(x, z);
      if (r < 40 || r > 392) continue;
      if (this.inNewLandmark(x, z, 2)) continue;              // forest + field edge only
      const dp = this.distToPath(x, z);
      if (dp > 12 && rng() < 0.55) continue;        // bias twigs toward the path
      dummy.position.set(x, 0.05 + (this.hill ? this.hill.h(x, z) : 0), z);
      dummy.rotation.set(0, rng() * Math.PI, (rng() - 0.5) * 0.2);
      dummy.updateMatrix();
      inst.setMatrixAt(placed++, dummy.matrix);
      this.twigs.push({ x, z, rearm: 0 });
    }
    void 0;
    inst.count = placed;
    inst.instanceMatrix.needsUpdate = true;
    this.scene.add(inst);
  }

  buildChests() {
    const asset = this.assets.glb.chest;
    const L = CFG.lighthouse;
    const all = [
      ...CFG.world.chests,
      ...CFG.newArea.chests.map(([x, z]) => [x, z, false, 0]),
      ...CFG.ring2.chests.map(([x, z]) => [x, z, false, 0]),
      ...CFG.extraChests.map(([x, z]) => [x, z, false, 0]),
      ...this.ring8Chests.map(([x, z]) => [x, z, false, 0]),   // update 37: 40 more over the new band
      [L.x + 2.2, L.z - 1.5, false, L.top + 0.14],   // the lighthouse chest
      ...(this.desert.chestSpots || []),             // update 36: rarer, on the dunes
    ];
    for (const [x, z, knife, y0 = 0] of all) {
      const y = y0 || (this.hill ? this.hill.h(x, z) : 0);   // update 69: a forest chest sits on its hill
      let mesh;
      if (asset) mesh = asset.model.clone();
      else {
        mesh = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.5, 0.5),
          new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }));
        body.position.y = 0.25;
        mesh.add(body);
      }
      mesh.position.set(x, y, z);
      mesh.rotation.y = this.rng() * Math.PI * 2;
      this.scene.add(mesh);
      this.addBox(x - 0.45, x + 0.45, y, y + 0.6, z - 0.35, z + 0.35);
      this.chests.push({ x, z, y, opened: false, knife, mesh, snake: this.rng() < CFG.snakeChance && !knife });
    }
  }

  buildApples() {
    const appleMat = new THREE.MeshStandardMaterial({ color: 0x9c3526, roughness: 0.5 });
    const appleGeo = new THREE.SphereGeometry(0.13, 8, 6);
    // update 37: every apple remembers which tree it fell from (the red portal counts trees)
    this.appleTreeList = [...CFG.world.appleTrees, ...CFG.appleTrees2, ...this.ring8Apples];
    this.appleTreeList.forEach(([ax, az], ti) => {
      for (let i = 0; i < CFG.world.applesPerTree; i++) {
        const ang = this.rng() * Math.PI * 2;
        const d = 1.2 + this.rng() * 1.6;
        const x = ax + Math.cos(ang) * d, z = az + Math.sin(ang) * d;
        const m = new THREE.Mesh(appleGeo, appleMat);
        m.position.set(x, 0.13 + (this.hill ? this.hill.h(x, z) : 0), z);
        this.scene.add(m);
        this.apples.push({ x, z, mesh: m, taken: false, tree: ti });
      }
    });
  }

  respawnApples() {
    for (const a of this.apples) { if (a.gone) continue; a.taken = false; a.mesh.visible = true; }   // update 99: an apple whose tree the swamp took never comes back
  }
  // each dawn: fresh random loot, and each chest re-rolls its snake
  refillChests(rng) {
    for (const c of this.chests) {
      c.opened = false;
      c.snake = !c.bone && (rng ? rng() : this.rng()) < CFG.snakeChance;   // update 81: no beetle ever climbs out of a bone chest
    }
  }

  buildLights() {
    this.lights.hemi = new THREE.HemisphereLight(0x9aa79b, 0x3f4a3a, 0.85);
    this.lights.sun = new THREE.DirectionalLight(0xc9c4b0, 0.75);
    this.lights.sun.position.set(40, 70, 20);
    this.scene.add(this.lights.hemi, this.lights.sun);
    this.buildFireflies();
  }

  // fireflies: glowing clusters that wake at night — pockets of light outside
  buildFireflies() {
    const rng = this.rng;
    const F = CFG.fireflies;
    const glow = new THREE.CanvasTexture(makeGlowCanvas());
    glow.colorSpace = THREE.SRGBColorSpace;
    this.fireflies = [];
    let placed = 0, guard = 0;
    while (placed < F.clusters && guard++ < 4000) {
      const x = (rng() * 2 - 1) * 135;
      const z = (rng() * 2 - 1) * 135;
      const r = Math.hypot(x, z);
      if (r < 25 || r > 135) continue;
      if (Math.hypot(x - CFG.world.hutPos[0], z - CFG.world.hutPos[1]) < 14) continue;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(F.per * 3);
      for (let i = 0; i < F.per; i++) {
        pos[i * 3] = (rng() - 0.5) * 5;
        pos[i * 3 + 1] = 0.5 + rng() * 2.2;
        pos[i * 3 + 2] = (rng() - 0.5) * 5;
      }
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({
        color: 0xd8e88a, size: 0.16, map: glow, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0,
      }));
      pts.position.set(x, 0, z);
      this.scene.add(pts);
      const entry = { pts, phase: rng() * 9, light: null };
      if (placed < F.litClusters) {
        const l = new THREE.PointLight(0xc8d87a, 0, 7, 2);
        l.position.set(x, 1.6, z);
        this.scene.add(l);
        entry.light = l;
      }
      this.fireflies.push(entry);
      placed++;
    }
  }

  // per-frame visual effects — campfire, embers, door swing, fireflies
  // rendering only: the linear fog is fully opaque at fog.far, so whatever sits
  // beyond that wall is invisible anyway — stop submitting it to the GPU.
  // Conservative: a cell hides only when its NEAREST edge is past the wall.
  cullFog(cam, maxDist) {
    for (const m of this.treeChunks || []) {
      const s = m.boundingSphere;
      m.visible = Math.hypot(cam.x - s.center.x, cam.z - s.center.z) - s.radius < maxDist;
    }
  }

  flicker(t, dt = 0.016) {
    if (this.fireLight) {
      this.fireLight.intensity = 12 + Math.sin(t * 11) * 2 + Math.sin(t * 23 + 1.7) * 1.5;
    }
    if (this.flames) {
      for (let i = 0; i < this.flames.length; i++) {
        const f = this.flames[i];
        f.scale.y = 1 + Math.sin(t * 13 + i * 2.1) * 0.13;
        f.scale.x = 1 + Math.sin(t * 9 + i) * 0.08;
      }
    }
    if (this.coals) this.coals.material.emissiveIntensity = 0.5 + Math.sin(t * 7) * 0.2;
    if (this.embers) {
      const p = this.embers.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) + dt * (0.45 + (i % 4) * 0.12);
        if (y > 1.7) y = 0.15;
        p.setY(i, y);
        p.setX(i, p.getX(i) + Math.sin(t * 2 + i) * dt * 0.05);
      }
      p.needsUpdate = true;
    }
    if (this.hutDoor) {
      const d = this.hutDoor;
      const target = d.open ? -1.9 : 0;
      d.grp.rotation.y += (target - d.grp.rotation.y) * Math.min(1, dt * 7);
    }
    // update 29: the farmhouse doors, the pasture gate, the lanterns and the fountain
    for (const d of this.farmDoors || []) {
      const target = d.open ? -1.9 : 0;
      d.grp.rotation.y += (target - d.grp.rotation.y) * Math.min(1, dt * 7);
    }
    if (this.farmGate) {
      const g = this.farmGate;
      const target = g.open ? -1.55 : 0;
      g.grp.rotation.y += (target - g.grp.rotation.y) * Math.min(1, dt * 5);
    }
    if (this.farmLights) {
      const k = this.nightK || 0;
      this.farmLights.porch.intensity = 1.5 + k * 9;
      if (this.farmLights.garden) this.farmLights.garden.intensity = k * 8;
      for (const b of this.farmLanternBulbs || []) b.material.emissiveIntensity = 0.15 + k * 2.2;
    }
    if (this.farmWater && this.farmWater.tex) {
      this.farmWater.tex.offset.x = Math.sin(t * 0.9) * 0.02;
      this.farmWater.tex.offset.y = (t * 0.05) % 1;
    }
    // update 31: the fountain's spout breathes and the water falling from the upper
    // bowl into the basin runs downward
    if (this.farmJet) {
      const J = this.farmJet;
      // update 32: the scroll ran negative, which reads as water climbing the
      // curtain. Offsetting v UPWARD samples higher in the texture, so the
      // pattern travels DOWN the sheet — which is what falling water does.
      if (J.tex) J.tex.offset.y = (t * 1.5) % 1;
      if (J.jet) {
        J.jet.scale.y = 1 + Math.sin(t * 7.3) * 0.07 + Math.sin(t * 11.1 + 1) * 0.04;
        J.jet.scale.x = J.jet.scale.z = 1 + Math.sin(t * 9.2 + 2) * 0.1;
      }
      if (J.curtain) J.curtain.material.opacity = 0.36 + Math.sin(t * 3.3) * 0.05;
    }
    if (this.tempFires) {
      for (let i = this.tempFires.length - 1; i >= 0; i--) {
        const f = this.tempFires[i];
        f.ttl -= dt;
        for (let j = 0; j < f.flames.length; j++) {
          f.flames[j].scale.y = 1 + Math.sin(t * 13 + j * 2) * 0.15;
        }
        if (f.light) f.light.intensity = CFG.tempFire.light * Math.min(1, f.ttl / 5) * (1 + Math.sin(t * 11 + i) * 0.15);
        // update 79: inside the hidden forest's night the fire burns blue like everything else there
        { const hk = this.hiddenZone && this.hiddenZone.k > 0 && this.hiddenZone.inside(f.x, f.z) ? this.hiddenZone.k : 0; if (hk !== (f.hk || 0)) { f.hk = hk; if (f.fm) { if (!this.flameBlue && f.fm.map && f.fm.map.image) this.flameBlue = this.blueFlame(f.fm.map); if (this.flameBlue) { f.fm.map = hk > 0.5 ? this.flameBlue : (this.flameOrange || (this.flameOrange = f.fm.map)); f.fm.needsUpdate = true; } } if (f.light) f.light.color.setHex(0xd07a30).lerp(new THREE.Color(0x5a78ff), hk); } }
        if (f.ttl <= 0) {
          this.scene.remove(f.g);
          if (f.light) {   // the flame goes back into the pool, parked underground
            f.g.remove(f.light);
            f.light.intensity = 0;
            f.light.position.set(0, -60, 0);
            this.scene.add(f.light);
            this.fireLightPool.push(f.light);
          }
          this.tempFires.splice(i, 1);
        }
      }
    }
    if (this.beacon && this.beacon.lit && this.beaconLight) {
      this.beaconLight.intensity = 46 + Math.sin(t * 2.2) * 8;
    }
    if (this.waterTex) {
      this.waterTex.offset.x = Math.sin(t * 0.08) * 0.06;
      this.waterTex.offset.y = t * 0.006 % 1;
    }
    if (this.jabbDoor) {
      const d = this.jabbDoor;
      const target = d.open ? -1.85 : 0;
      d.grp.rotation.y += (target - d.grp.rotation.y) * Math.min(1, t ? 0.12 : 0.12);
    }
    if (this.lhDoor) {
      const d = this.lhDoor;
      const target = d.open ? -1.9 : 0;
      d.grp.rotation.y += (target - d.grp.rotation.y) * Math.min(1, dt * 7);
    }
    if (this.containerDoor) {
      const d = this.containerDoor;
      const target = d.open ? 1.9 : 0;
      d.grp.rotation.y += (target - d.grp.rotation.y) * Math.min(1, dt * 7);
    }
    if (this.lhHatch) {
      const d = this.lhHatch;
      const target = d.open ? -1.72 : 0;
      d.grp.rotation.x += (target - d.grp.rotation.x) * Math.min(1, dt * 6);
    }
    if (this.containerFire) {
      for (let j = 0; j < this.containerFire.flames.length; j++) {
        this.containerFire.flames[j].scale.y = 1 + Math.sin(t * 12 + j * 2) * 0.14;
      }
      this.containerFire.light.intensity = 8 + Math.sin(t * 10) * 1.6;
    }
    if (this.campFire) {
      for (let j = 0; j < this.campFire.flames.length; j++) {
        this.campFire.flames[j].scale.y = 1 + Math.sin(t * 11 + j * 2.2) * 0.16;
        this.campFire.flames[j].scale.x = 1 + Math.sin(t * 8 + j) * 0.09;
      }
      this.campFire.light.intensity = 22 + Math.sin(t * 9) * 3.5;
    }
    if (this.fireflies) {
      const k = this.nightK || 0;
      for (const f of this.fireflies) {
        f.pts.material.opacity = k;
        f.pts.visible = k > 0.05;
        if (f.light) f.light.intensity = k * (2.2 + Math.sin(t * 3 + f.phase) * 0.8);
        if (k > 0.05) {
          f.phase += 0;
          f.pts.rotation.y = Math.sin(t * 0.25 + f.phase) * 0.6;
          f.pts.position.y = Math.sin(t * 0.7 + f.phase) * 0.25;
        }
      }
    }
  }

  // k: 0 = full day, 1 = full night
  updateEnv(k, warm = false) {
    this.nightK = k;
    let n = warm && CFG.env.cave ? CFG.env.cave : CFG.env.night;   // update 42: the cavern's warm night
    let d = CFG.env.day;
    if (this.hiddenK > 0 && CFG.env.hidden) { const Hn = CFG.env.hidden, hk = this.hiddenK, mc = (a, b) => new THREE.Color(a).lerp(new THREE.Color(b), hk), ml = (a, b) => a + (b - a) * hk; n = { sky: mc(n.sky, Hn.sky), fog: mc(n.fog, Hn.fog), fogNear: ml(n.fogNear, Hn.fogNear), fogFar: ml(n.fogFar, Hn.fogFar), hemiSky: mc(n.hemiSky, Hn.hemiSky), hemiGnd: mc(n.hemiGnd, Hn.hemiGnd), hemi: ml(n.hemi, Hn.hemi), sun: mc(n.sun, Hn.sun), sunI: ml(n.sunI, Hn.sunI) }; }   // update 75: the Monial night
    if (this.highK > 0.001 && CFG.env.highDay) { const hk = this.highK; d = mixEnv(this._hiD ||= {}, d, CFG.env.highDay, hk); n = mixEnv(this._hiN ||= {}, n, CFG.env.highNight, hk); }   /* update 104: the mountains' clear air: you see far */
    if (this.swampK > 0.001 && CFG.env.swampDay) { const sk = this.swampK; d = mixEnv(this._swD ||= {}, d, CFG.env.swampDay, sk); n = mixEnv(this._swN ||= {}, n, CFG.env.swampNight, sk); }   // update 99: the swamp's mist and light, by how far in you stand
    const lerpC = (a, b) => new THREE.Color(a).lerp(new THREE.Color(b), k);
    const lerp = (a, b) => a + (b - a) * k;
    this.scene.background = lerpC(d.sky, n.sky);
    if (!this.scene.fog) this.scene.fog = new THREE.Fog(0x8d988c, d.fogNear, d.fogFar);
    this.scene.fog.color = lerpC(d.fog, n.fog);
    // fogMult: the quality preset's draw-distance lever (1 = the classic look).
    // cullFog and the day far-plane clamp both read fog.far, so they follow.
    const fm = this.fogMult || 1;
    this.scene.fog.near = lerp(d.fogNear, n.fogNear) * fm;
    this.scene.fog.far = lerp(d.fogFar, n.fogFar) * fm;
    this.lights.hemi.color = lerpC(d.hemiSky, n.hemiSky);
    this.lights.hemi.groundColor = lerpC(d.hemiGnd, n.hemiGnd);
    this.lights.hemi.intensity = lerp(d.hemi, n.hemi);
    this.lights.sun.color = lerpC(d.sun, n.sun);
    this.lights.sun.intensity = lerp(d.sunI, n.sunI);
  }

  // `skipSoft`: creatures resolve their own movement through this routine too,
  // and the live bodies in softBodies ARE the creatures — a cow was colliding
  // with itself every frame and being thrown 1.2 m sideways (update 32's
  // "crazy fast, circling" herd). Live bodies stop the PLAYER only.
  // update 80: the colliders live in 24 m cells (rebuilt when a box is added); a box's x/z never change after it is added
  // (doors and hatches toggle their Y only), so the cell lists stay true. Boxes wider than a few cells go in one list
  boxGrid() {
    if (this._bg && this._bgN === this.boxes.length) return this._bg;
    const C = 24, m = new Map(), big = [];
    for (const b of this.boxes) {
      const gx0 = Math.floor(b.minX / C), gx1 = Math.floor(b.maxX / C), gz0 = Math.floor(b.minZ / C), gz1 = Math.floor(b.maxZ / C);
      if (!(gx1 >= gx0 && gz1 >= gz0) || (gx1 - gx0 + 1) * (gz1 - gz0 + 1) > 64) { big.push(b); continue; }
      for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) { const k = gx * 100003 + gz; let a = m.get(k); if (!a) { a = []; m.set(k, a); } a.push(b); }
    }
    this._bg = { m, big, C }; this._bgN = this.boxes.length; return this._bg;
  }
  boxesNear(x, z, r) {
    const G = this.boxGrid(), C = G.C, out = G.big.length ? G.big.slice() : [];
    const gx0 = Math.floor((x - r - 0.6) / C), gx1 = Math.floor((x + r + 0.6) / C), gz0 = Math.floor((z - r - 0.6) / C), gz1 = Math.floor((z + r + 0.6) / C);
    for (let gx = gx0; gx <= gx1; gx++) for (let gz = gz0; gz <= gz1; gz++) { const a = G.m.get(gx * 100003 + gz); if (a) for (const b of a) out.push(b); }
    return out;
  }
  collide(x, z, r, y = 0, h = 1.7, skipSoft = false) {
    for (const b of this.boxesNear(x, z, r)) {
      if (y + h < b.minY || y > b.maxY) continue;
      if (b.maxY <= y + 0.55) continue; // low enough to step onto (floor edges)
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      const dx = x - cx, dz = z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-9) {
          const dd = Math.sqrt(d2);
          x = cx + (dx / dd) * r; z = cz + (dz / dd) * r;
        } else {
          const pushL = Math.abs(x - b.minX), pushR = Math.abs(b.maxX - x);
          const pushN = Math.abs(z - b.minZ), pushS = Math.abs(b.maxZ - z);
          const m = Math.min(pushL, pushR, pushN, pushS);
          if (m === pushL) x = b.minX - r; else if (m === pushR) x = b.maxX + r;
          else if (m === pushN) z = b.minZ - r; else z = b.maxZ + r;
        }
      }
    }
    // update 32: live bodies. A cow is not a hologram — it turns you aside, and
    // the owner of the body nudges it back in return, so leaning into one
    // shoulders it out of the way instead of passing through it.
    for (const b of skipSoft ? [] : this.softBodies) {
      if (y + h < b.minY || y > b.maxY) continue;
      const dx = x - b.x, dz = z - b.z;
      const rr = r + b.r;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr) {
        if (d2 > 1e-9) {
          const dd = Math.sqrt(d2);
          x = b.x + (dx / dd) * rr; z = b.z + (dz / dd) * rr;
        } else {
          x = b.x + rr;
        }
      }
    }
    const overCity = y > 30 && this.city && this.city.summit && this.city.polar(x, z).r < CFG.eternius.mountainR;   /* update 103: up on the summit stair the city's ground floor lies far below */
    for (const t of this.treesNear(x, z)) {
      if (t.y0 !== undefined ? (y < t.y0 || y > t.y1) : (y < -100 || overCity)) continue;   // update 51/54: another floor's collider (no range = the surface and the ground floor)
      const dx = x - t.x, dz = z - t.z;
      const rr = r + t.r;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-9) {
        const dd = Math.sqrt(d2);
        x = t.x + (dx / dd) * rr; z = t.z + (dz / dd) * rr;
      }
    }
    // the lake: two-three steps into the water, then the deep turns you back
    for (const c of this.lakeCircles()) {
      let dx = x - c.x, dz = z - c.z;
      let dd2 = Math.hypot(dx, dz);
      if (dd2 < 1e-6) { dx = 1; dz = 0; dd2 = 1; } // dead center: pick a way out
      const minD = c.r - CFG.lake.wade;
      if (dd2 < minD) {
        x = c.x + (dx / dd2) * minD;
        z = c.z + (dz / dd2) * minD;
      }
    }
    // update 99: the swamp's deep water turns you back the same way (wade in up to CFG.swamp.wade, the deep pushes you toward the shallows)
    if (swampOn() && y < CFG.swamp.waterY + 0.1 && swampCellAt(x, z) && !inStillPond(x, z, 1)) { const W = CFG.swamp.wade; let d = swampDepth(x, z); for (let k = 0; k < 8 && d > W; k++) { const e = 0.6, gx = swampDepth(x + e, z) - swampDepth(x - e, z), gz = swampDepth(x, z + e) - swampDepth(x, z - e), gl = Math.hypot(gx, gz) || 1; x -= gx / gl * 0.45; z -= gz / gl * 0.45; d = swampDepth(x, z); } }
    // lighthouse shell: a ring with a door gap (south), passable when open
    const LH = CFG.lighthouse;
    {
      const dx = x - LH.x, dz = z - LH.z;
      const dd2 = Math.hypot(dx, dz);
      const inner = LH.r - 0.8, outer = LH.r + 0.25;
      if (y < LH.top + 2.5 && dd2 > inner - r && dd2 < outer + r && dd2 > 1e-6) {
        const inDoorArc = Math.abs(Math.atan2(dx, dz)) < 0.16 && y < 2.3;
        if (!inDoorArc) {
          const mid = (inner + outer) / 2;
          const target = dd2 < mid ? inner - r : outer + r;
          x = LH.x + (dx / dd2) * target;
          z = LH.z + (dz / dd2) * target;
        }
      }
    }
    // update 36: the river — nothing wades it; a bridge's rails keep you on the deck
    if (y > -100) {   // update 55: the desert river flows on the surface; 200 m under it (floor -1's mine) it pushes nobody
      const rc = this.desert.collide(x, z, r, y);
      x = rc.x; z = rc.z;
    }
    if (this.highZone) { const hc = this.highZone.collide(x, z, r, y); x = hc.x; z = hc.z; }   // update 104: the mountain lake's deep water turns you back
    if (this.city) { const cc = this.city.collide(x, z, r, y); x = cc.x; z = cc.z; }   // update 39: the city's walls, rails, the lake
    // the world is a SQUARE now — clamp to its edges
    const sq = CFG.world.square - 1;
    if (x > sq) x = sq; else if (x < -sq) x = -sq;
    if (z > sq) z = sq; else if (z < -sq) z = -sq;
    return V.x = x, V.z = z, V;
  }
}

// canvas helpers (procedural art still follows the FORMULA palette)
function makeGrassCanvas() {
  const c = document.createElement("canvas");
  c.width = 128; c.height = 96;
  const ctx = c.getContext("2d");
  const shades = ["#4e5c42", "#5a6b4a", "#647349", "#57634a", "#6d7a52"];
  for (let i = 0; i < 15; i++) {
    const x0 = 8 + Math.random() * 112;
    const lean = (Math.random() - 0.5) * 26;
    const h = 40 + Math.random() * 52;
    ctx.strokeStyle = shades[(Math.random() * shades.length) | 0];
    ctx.lineWidth = 2.5 + Math.random() * 2.5;
    ctx.beginPath();
    ctx.moveTo(x0, 96);
    ctx.quadraticCurveTo(x0 + lean * 0.4, 96 - h * 0.6, x0 + lean, 96 - h);
    ctx.stroke();
  }
  return c;
}

function makeGlowCanvas() {
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, "rgba(255,255,230,1)");
  g.addColorStop(0.4, "rgba(216,232,138,0.6)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return c;
}

function makeFlameCanvas() {
  const c = document.createElement("canvas");
  c.width = 64; c.height = 96;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 72, 4, 32, 60, 46);
  g.addColorStop(0, "rgba(255,214,140,0.95)");
  g.addColorStop(0.35, "rgba(220,130,50,0.8)");
  g.addColorStop(0.7, "rgba(150,60,20,0.35)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(32, 62, 24, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  return c;
}
