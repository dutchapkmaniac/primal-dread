// update 100 (prompt 41b): THE QUETZALCOATLUS (Swamp.quetz). At most once a game day, somewhere dry in the swamp, the mist
// thickens and one stands in front of you: two times in three the small red one (Q. lawsoni, 3 m), else the great black one
// (Q. northropi, 8 m).
// update 101 (prompt 41c): the mist is LOCAL. A bank of the swamp's own mist, thicker than the usual, forms in front of you
// (the sky and the far trees stay as they are); the bird comes through it toward you - for the first seconds only its shape
// behind the mist - and steps out of it at a stride. The rules below begin the moment it stands clear of the mist.
// What each does is the owner's rule set and is told NOWHERE in the game:
//   lawsoni  - walk AT it and it takes fright and flies off; step back or aside and it runs you down (on foot, slower than your
//              run, faster than your walk, a T-Rex's bite); stand still and it comes to look at you and walks off again. A beast
//              that goes for you frightens it away.
//   northropi - stand still: it comes, touches you, walks off. Move at all (looking about is not moving) and it screams and
//              hunts you, faster than you run, over the trees on the wing, one blow. A beast that goes for you it attacks; you
//              are safe from it only once it can no longer see you.
// Neither can be hurt. Nothing here is a placement: where and when one appears is chance while you play (Math.random).
// Machinery fields start with "_" (the save skips them); the day of the last meeting is Swamp.quetzDay.
import * as THREE from "three";
import { CFG } from "./config.js?v=102";
import { STR } from "../strings.js?v=102";
import { riggedCreature, driveCreature } from "./skeletal.js?v=102";
import { swampOn, inSwamp, swampEdgeDist, swampDepth, swampGround, inStillPond, inLabRect, inLabTrench } from "./swamp_shape.js?v=102";

const Q = () => CFG.quetz;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const normYaw = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
const rr = (a, b) => a + Math.random() * (b - a);
const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// the flying body: one mesh with its wings spread along x; two bones a wing (the arm and the hand) beat it
function flyRig(model) {
  let src = null; model.traverse((o) => { if (o.isMesh && !src) src = o; });
  if (!src) return null;
  src.updateWorldMatrix(true, false);
  const geo = src.geometry.clone(); geo.applyMatrix4(src.matrixWorld); geo.computeBoundingBox();
  const bb = geo.boundingBox, size = bb.getSize(new THREE.Vector3()), cx = (bb.min.x + bb.max.x) / 2, cy = (bb.min.y + bb.max.y) / 2, cz = (bb.min.z + bb.max.z) / 2;
  const half = size.x / 2, s0 = half * 0.1, s1 = half * 0.5, ramp = half * 0.07;
  const root = new THREE.Bone(); root.position.set(cx, cy, cz);
  const mk = (sg) => { const a = new THREE.Bone(); a.position.set(sg * s0, 0, 0); root.add(a); const b = new THREE.Bone(); b.position.set(sg * (s1 - s0), 0, 0); a.add(b); return [a, b]; };
  const [l1, l2] = mk(-1), [r1, r2] = mk(1), bones = [root, l1, l2, r1, r2];
  const P = geo.attributes.position, n = P.count, idx = new Uint16Array(n * 4), wgt = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const dx = P.getX(i) - cx, a = Math.abs(dx), b1 = dx < 0 ? 1 : 3, b2 = b1 + 1;
    let i0 = 0, w0 = 1, i1 = 0, w1 = 0;
    if (a > s1 + ramp) { i0 = b2; }
    else if (a > s1 - ramp) { const k = (a - (s1 - ramp)) / (2 * ramp); i0 = b2; w0 = k; i1 = b1; w1 = 1 - k; }
    else if (a > s0 + ramp) { i0 = b1; }
    else if (a > s0 - ramp) { const k = (a - (s0 - ramp)) / (2 * ramp); i0 = b1; w0 = k; i1 = 0; w1 = 1 - k; }
    idx[i * 4] = i0; wgt[i * 4] = w0; idx[i * 4 + 1] = i1; wgt[i * 4 + 1] = w1;
  }
  geo.setAttribute("skinIndex", new THREE.BufferAttribute(idx, 4));
  geo.setAttribute("skinWeight", new THREE.BufferAttribute(wgt, 4));
  const mesh = new THREE.SkinnedMesh(geo, src.material);
  mesh.add(root); mesh.bind(new THREE.Skeleton(bones)); mesh.frustumCulled = false;
  const g = new THREE.Group(); g.add(mesh);
  g.userData.fly = { l1, l2, r1, r2, root, ph: 0, cy: cy - bb.min.y };
  return g;
}

export class SwampQuetz {
  constructor(sw) {
    this._sw = sw; this._g = sw.g;
    this._b = { l: null, n: null };   // per kind: { stand, fly }
    this._on = null;                  // the one that is here now: "l" | "n" | null
    this._st = "none"; this._stT = 0; this._t = 0;
    this._x = 0; this._z = 0; this._y = 0; this._yaw = 0; this._v = 0; this._gs = 0; this._air = false; this._alt = 0; this._bank = 0;
    this._mist = 0; this._mistOn = false; this._roll = 0; this._inT = 0; this._pend = null;
    this._bank = null; this._ix = 0; this._iz = 0;   // the bank of mist it comes out of, and where it starts from
    this._px = 0; this._pz = 0; this._mx = 0; this._mz = 0; this._still = 0; this._moved = 0;   // what you did since you last stood still
    this._atk = 0; this._chT = 0; this._lose = 0; this._safe = 0; this._stall = 0; this._sx = 0; this._sz = 0; this._snd = 0; this._flap = 0; this._step = 0;
    this._foe = null; this._tx = 0; this._tz = 0; this._look = 0; this._pitch = 0; this._strike = 0; this._hit = false; this._hunting = false; this._err = 0;
  }

  // ---------------------------------------------------------------- build (before the first compile: nothing to build when one appears)
  build() {
    const A = this._g.assets.glb, scene = this._sw.scene;
    for (const k of ["l", "n"]) {
      const st = A["quetz_" + k], fl = A["quetz_" + k + "_fly"]; if (!st || !fl) continue;
      const stand = riggedCreature(st.model, "quetz_" + k) || st.model.clone(), fly = flyRig(fl.model) || fl.model.clone();
      const D = new THREE.Box3().setFromObject(st.model).getSize(new THREE.Vector3());
      for (const o of [stand, fly]) { o.visible = false; o.rotation.order = "YXZ"; scene.add(o); }
      this._b[k] = { stand, fly, h: D.y, hl: D.z / 2, r: Math.max(0.6, D.x * 0.3) };
    }
    this._buildBank();
  }
  /* update 101: the bank of mist a bird comes out of - the swamp's own mist (its picture, its planes that turn to face you), a few
     of them deep and close together. Built here, hidden, so that the first meeting builds nothing. */
  _buildBank() {
    const base = this._sw._mist; if (!base) return;
    const N = Q().bank.planes, k = { value: 0 };
    // one cloud a plane: thick in its middle, thin and ragged at its rim (the usual mist's picture is a long flat band - a stack of them stood there as a slab)
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 256; const c = cv.getContext("2d");
    let seed = 101; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 110; i++) { const a = rnd() * TAU, d = Math.pow(rnd(), 0.75) * 78, x = 128 + Math.cos(a) * d * 1.12, y = 128 + Math.sin(a) * d * 0.9, r = 20 + rnd() * 34 * (1 - d / 110), gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(255,255,255,0.13)"); gr.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = gr; c.fillRect(0, 0, 256, 256); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: 0x7d7552, opacity: 1 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uMistK = k;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vMistW;").replace("#include <project_vertex>", "#include <project_vertex>\nvMistW = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vMistW; uniform float uMistK;").replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.a *= uMistK * smoothstep(2.0, 9.0, distance(cameraPosition, vMistW));");
    };
    mat.customProgramCacheKey = () => "quetzbank101";
    const inst = new THREE.InstancedMesh(base.inst.geometry, mat, N); inst.frustumCulled = false; inst.visible = false; inst.renderOrder = 3; this._sw.scene.add(inst);
    const list = []; for (let i = 0; i < N; i++) list.push({ x: 0, y: 0, z: 0, w: 1, h: 1, vx: 0, vz: 0 });
    this._bank = { inst, mat, k, list, dummy: new THREE.Object3D() };
    this._bankPlace();
  }
  ready(k) { return !!this._b[k]; }
  active() { return !!this._on; }
  danger() { return this._hunting || this._st === "fight"; }
  kind() { return this._on; }

  // ---------------------------------------------------------------- every frame
  update(dt) {
    if (!swampOn()) return;
    try { this._tick(dt); } catch (e) { if (!this._err) { this._err = 1; console.error("swamp quetz", e); } }
  }
  _tick(dt) {
    const g = this._g, p = g.player; if (!p) return;
    this._t += dt;
    this._player(dt);
    if (!this._on) { this._wait(dt); return; }
    this._stT += dt; this._atk -= dt; this._snd -= dt;
    const C = Q()[this._on], d = Math.hypot(p.pos.x - this._x, p.pos.z - this._z);
    this._d = d;
    this._go = false; this._spd = 0; this._lookOn = true; this._pitchT = 0;
    if (p.dead && this._st !== "flee" && this._st !== "gone") this._leave(false);
    if (this._on === "l") this._lawsoni(dt, C, d); else this._northropi(dt, C, d);
    if (this._on) this._body(dt, C);
  }

  // what you are doing: standing, or moving (and which way) - by what your feet really did, so looking about is never moving
  _player(dt) {
    const p = this._g.player, dx = p.pos.x - this._px, dz = p.pos.z - this._pz;
    this._px = p.pos.x; this._pz = p.pos.z;
    const sp = Math.hypot(dx, dz) / Math.max(dt, 1e-4);
    if (sp > 40) return;   // a respawn, a ride, a door: not a step
    if (sp > 0.45 || (!p.onGround && p.vel.y > 1.5)) {
      this._mx += dx; this._mz += dz; this._still = 0;
      if (!p.onGround && p.vel.y > 1.5) this._moved = Math.max(this._moved, 0.5);   // a jump on the spot is a movement
      this._moved = Math.max(this._moved, Math.hypot(this._mx, this._mz));
    } else if ((this._still += dt) > 0.35) { this._mx = 0; this._mz = 0; this._moved = 0; }
  }
  // +1 you came at it, -1 you backed off or stepped aside, 0 you stand (a step is 0.35 m)
  _act() {
    if (this._moved < 0.35) return 0;
    const p = this._g.player, ux = this._x - p.pos.x, uz = this._z - p.pos.z, ud = Math.hypot(ux, uz) || 1, md = Math.hypot(this._mx, this._mz);
    if (md < 0.2) return -1;   // a jump
    return (this._mx * ux + this._mz * uz) / (md * ud) > 0.5 ? 1 : -1;
  }
  _clearAct() { this._mx = 0; this._mz = 0; this._moved = 0; }

  // ---------------------------------------------------------------- nobody here: is this the moment?
  _wait(dt) {
    const g = this._g, p = g.player, sw = this._sw, C = Q();
    if (this._pend) {   // the mist is closing in; then it stands there
      this._pend.t -= dt;
      if (!this._okHere()) { this._pend = null; this._mistOn = false; return; }
      if (this._pend.t <= 0) { const k = this._pend.k; this._pend = null; if (!this._appear(k, true)) this._mistOn = false; }
      return;
    }
    if (!this._okHere()) { this._inT = Math.max(0, this._inT - dt); return; }
    this._inT += dt;
    if (sw.quetzDay === g.dayNum || this._inT < C.minIn) return;
    if ((this._roll -= dt) > 0) return;
    this._roll = C.rollEvery;
    if (Math.random() > C.rollP) return;
    const k = Math.random() < C.chance ? "l" : "n";
    this._begin(k);   // nowhere to stand just now: another moment
  }
  /* update 101: the meeting begins - the place it will stand at (in front of you), the bank of mist behind that place along your
     line of sight, and the point in the back of the bank it starts from. */
  _begin(k) {
    const p = this._g.player, C = Q()[k], I = C.intro, B = this._b[k];
    if (!B || !this._spot(k)) return false;
    const ax = this._sx - p.pos.x, az = this._sz - p.pos.z, ad = Math.hypot(ax, az) || 1, ux = ax / ad, uz = az / ad;
    const f0 = Math.max(1.5, B.hl * 0.5), want = f0 + I.depth + 1;
    let back = 0;
    for (let s = 2; s <= want + 1.99; s += 2) { const q = Math.min(s, want); if (!this._wade(this._sx + ux * q, this._sz + uz * q, C)) break; back = q; }
    this._ix = this._sx + ux * back; this._iz = this._sz + uz * back;   // no room behind the place: it starts at the place itself, in the mist
    this._bankSet(k, ux, uz, Math.max(-2, back - 1 - I.depth), back - 1 > 2 ? back - 1 : 4);
    this._pend = { k, t: Q().bank.inT }; this._mistOn = true;
    return true;
  }
  // ground it can walk on: in the swamp, not too deep for it, none of the places it keeps out of
  _wade(x, z, C) {
    if (!inSwamp(x, z) || swampEdgeDist(x, z) < 4 || swampDepth(x, z) > C.wadeMax) return false;
    return !(inStillPond(x, z, 4) || inLabRect(x, z, 4) || inLabTrench(x, z, 4) || this._g.world.isSafe(x, z, swampGround(x, z)));
  }
  // the bank's planes: one behind the other from s0 to s1 metres behind the place, so that it shows more of itself with every step
  _bankSet(k, ux, uz, s0, s1) {
    const M = this._bank; if (!M) return;
    const I = Q()[k].intro, H = this._b[k].h * I.tall, N = M.list.length;
    M.list.forEach((m, i) => {
      const s = s0 + ((i + Math.random()) / N) * (s1 - s0), u = (Math.random() - 0.5) * I.width * 0.7;
      m.x = this._sx + ux * s - uz * u; m.z = this._sz + uz * s + ux * u;
      m.w = I.width * (0.75 + Math.random() * 0.7); m.h = H * (0.7 + Math.random() * 0.6);
      m.y = Math.max(swampGround(m.x, m.z), CFG.swamp.waterY) - m.h * (0.3 + Math.random() * 0.14);   // the cloud's thick middle stands on the ground, at the bird's height
      m.vx = (Math.random() - 0.5) * 0.3; m.vz = (Math.random() - 0.5) * 0.3;
    });
  }
  _bankPlace(dt = 0) {
    const M = this._bank, cam = this._g.camera && this._g.camera.position; if (!M || !cam) return;
    M.list.forEach((m, i) => {
      m.x += m.vx * dt; m.z += m.vz * dt;
      M.dummy.position.set(m.x, m.y, m.z); M.dummy.rotation.set(0, Math.atan2(cam.x - m.x, cam.z - m.z), 0); M.dummy.scale.set(m.w, m.h, 1); M.dummy.updateMatrix(); M.inst.setMatrixAt(i, M.dummy.matrix);
    });
    M.inst.instanceMatrix.needsUpdate = true;
  }
  // you: in the swamp, on dry ground, not in a safe place, nothing after you, not being carried
  _okHere() {
    const g = this._g, p = g.player, sw = this._sw;
    if (p.dead || g.menuOpen || !inSwamp(p.pos.x, p.pos.z) || swampEdgeDist(p.pos.x, p.pos.z) < 12) return false;
    if (swampDepth(p.pos.x, p.pos.z) > 0.05 || inStillPond(p.pos.x, p.pos.z, 4) || inLabRect(p.pos.x, p.pos.z, 6) || inLabTrench(p.pos.x, p.pos.z, 6)) return false;
    if (g.world.isSafe(p.pos.x, p.pos.z, p.pos.y) || sw.life.danger() || sw.life.carrying && sw.life.carrying()) return false;
    if (g.elisia && g.elisia.mist > 0.05) return false;
    return Math.abs(p.pos.y - swampGround(p.pos.x, p.pos.z)) < 1.2;
  }
  // a dry, open place in front of you, in the swamp, clear of every trunk
  _spot(k) {
    const g = this._g, p = g.player, C = Q()[k], B = this._b[k], fwd = new THREE.Vector3(0, 0, -1);
    if (g.camera) g.camera.getWorldDirection(fwd);
    const base = Math.atan2(fwd.x, fwd.z);
    for (let i = 0; i < 40; i++) {
      const a = base + rr(-0.45, 0.45) * (i < 20 ? 1 : 1.8), d = rr(C.appear[0], C.appear[1]), x = p.pos.x + Math.sin(a) * d, z = p.pos.z + Math.cos(a) * d;
      if (!this._dry(x, z, B.r + 0.8)) continue;
      if (g.world.losBlocked && g.world.losBlocked(x, z, p.pos.x, p.pos.z)) continue;
      this._sx = x; this._sz = z; return true;
    }
    return false;
  }
  _dry(x, z, rad) {
    const g = this._g;
    if (!inSwamp(x, z) || swampEdgeDist(x, z) < 6 || swampDepth(x, z) > -0.05) return false;
    if (inStillPond(x, z, 6) || inLabRect(x, z, 8) || inLabTrench(x, z, 8) || g.world.isSafe(x, z, swampGround(x, z))) return false;
    for (const t of g.world.treesNear(x, z)) if (Math.hypot(t.x - x, t.z - z) < t.r + rad) return false;
    for (const b of g.world.boxes) if (x > b.minX - rad && x < b.maxX + rad && z > b.minZ - rad && z < b.maxZ + rad && b.maxY > swampGround(x, z) + 0.3) return false;
    return true;
  }
  /* intro (update 101): it starts in the back of its bank of mist and comes out of it to the place; without it (the harness) it
     stands at the place at once. */
  _appear(k, intro = false) {
    const g = this._g, p = g.player, B = this._b[k];
    if (!B || !this._dry(this._sx, this._sz, B.r + 0.5)) { if (intro || !this._spot(k)) return false; }
    this._on = k; this._x = intro ? this._ix : this._sx; this._z = intro ? this._iz : this._sz; this._y = swampGround(this._x, this._z);
    this._yaw = Math.atan2(p.pos.x - this._x, p.pos.z - this._z); this._d = Math.hypot(p.pos.x - this._x, p.pos.z - this._z); this._stuck = 0; this._chk = 0; this._cx0 = this._x; this._cz0 = this._z;
    this._air = false; this._alt = 0; this._v = 0; this._gs = 0; this._hunting = false; this._foe = null; this._strike = 0; this._hit = false; this._fights = 0;
    this._set(intro ? "intro" : "watch"); this._clearAct(); this._still = 0; this._atk = 0; this._lose = 0; this._safe = 0; this._chT = 0; this._look = 0; this._pitch = 0;
    if (!intro) this._mistOn = false;
    this._sw.quetzDay = g.dayNum;
    B.stand.visible = true; B.fly.visible = false;
    this._place();
    this._sound("quetzCurious", 90, 1, k === "n" ? 0.72 : 1.1);
    return true;
  }
  _set(st) { this._st = st; this._stT = 0; }
  /* update 101: out of the mist, at a stride, to the place it stands at. Nothing you do counts yet: the rules begin when it stands
     clear (and a bird you walked up to in the mist stands where it is). */
  _intro(C) {
    const I = C.intro, toS = Math.hypot(this._sx - this._x, this._sz - this._z);
    this._pitchT = 0.08;
    if (toS > 0.7 && this._stT < I.maxT && this._d > C.appear[0] - 4 && !(this._stuck > 0)) { this._aim(this._sx, this._sz, I.speed, 3); return; }
    this._set("watch"); this._clearAct(); this._still = 0; this._mistOn = false;
  }

  // ---------------------------------------------------------------- Q. lawsoni
  _lawsoni(dt, C, d) {
    const g = this._g, p = g.player, st = this._st, act = this._stT < Q().grace && st === "watch" ? 0 : this._act();
    if (st === "flee" || st === "gone") { this._away(dt, C); return; }
    if (st === "intro") { this._intro(C); return; }
    // a beast that goes for you frightens it off - whatever it was doing
    if (this._sw.life.attacker && this._sw.life.attacker()) { this._fright(); return; }
    if (st === "attack") { this._lawAttack(dt, C, d); return; }
    if (act > 0) { this._fright(); return; }
    if (act < 0) { this._lawGo(); return; }
    if (st === "watch") {   // it stands tall, weaves, hisses: it looks as if it is about to come
      this._aim(p.pos.x, p.pos.z, 0, 2.5);
      this._pitchT = 0.12 + Math.sin(this._t * 2.3) * 0.1;
      if (this._snd <= 0) { this._snd = rr(3, 5); this._sound("quetzHiss", 70, 0.9, 1.15); }
      if (this._stT > Q().grace + C.stillTime) this._set("come");
    } else if (st === "come") {   // you stood: it comes slowly, stops an arm's length off
      if (d > C.sniffR) this._aim(p.pos.x, p.pos.z, C.walk, 2.2); else this._set("sniff");
      if (this._stT > 40) this._set("sniff");
    } else if (st === "sniff") {
      this._aim(p.pos.x, p.pos.z, 0, 2.2);
      this._pitchT = 0.3 + Math.sin(this._t * 3.1) * 0.12;
      if (this._snd <= 0) { this._snd = rr(2.5, 4); this._sound("quetzCurious", 50, 0.6, 1.2); }
      if (this._stT > C.sniffTime) { this._set("off"); const a = Math.atan2(this._x - p.pos.x, this._z - p.pos.z) + rr(-0.5, 0.5); this._tx = this._x + Math.sin(a) * 40; this._tz = this._z + Math.cos(a) * 40; }
    } else if (st === "off") {   // it has seen enough: it walks off, and once the mist has it, it is gone
      this._lookOn = false;
      this._aim(this._tx, this._tz, C.walk * 1.25, 1.8);
      if (d > Q().mistFar + 3 || this._stT > 30 || this._stuck > 2) this._takeOff(Math.atan2(this._x - p.pos.x, this._z - p.pos.z), false);
    }
  }
  _lawGo() {
    this._set("attack"); this._hunting = true; this._chT = 0; this._lose = 0; this._safe = 0; this._clearAct(); this._d0 = this._d;
    this._sound("quetzScream", 110, 0.9, 1.3); this._g.ui.shake(0.6);
  }
  _lawAttack(dt, C, d) {
    const g = this._g, p = g.player;
    this._chT += dt;
    if (g.world.isSafe(p.pos.x, p.pos.z, p.pos.y)) { if ((this._safe += dt) > 2.5) { this._leave(true); return; } this._aim(p.pos.x, p.pos.z, 0, 2.5); return; }
    this._safe = 0;
    this._lose = d > C.loseDist ? this._lose + dt : 0;
    // you outran it: far off, or you have been pulling away from it for a while (only a run does that), or it has chased long enough
    if (this._lose > C.loseTime || (this._chT > C.gainTime && d > this._d0 + C.gain) || (this._chT > C.tire && d > C.tireDist) || swampEdgeDist(this._x, this._z) < -C.leashOut) { this._leave(true); return; }
    const off = Math.abs(normYaw(Math.atan2(p.pos.x - this._x, p.pos.z - this._z) - this._yaw));
    this._aim(p.pos.x, p.pos.z, d < 1.2 ? 0 : C.attack * (off > 1.1 ? 0.4 : 1), 3.2);
    this._pitchT = d < C.biteRange + 1.5 ? 0.35 : 0.1;
    if (this._snd <= 0) { this._snd = rr(2.2, 3.6); this._sound("quetzHiss", 70, 1, 1.25); }
    if (d < C.biteRange && this._atk <= 0 && off < 1.0 && Math.abs(p.pos.y - this._y) < 3.4) {
      this._atk = C.biteCd; this._strike = 0.4;
      p.damage(C.biteDmg, "quetz_l", new THREE.Vector3(this._x, this._y, this._z));
    }
  }
  _fright() {
    const p = this._g.player;
    this._sound("quetzHiss", 90, 1, 1.5);
    this._takeOff(Math.atan2(this._x - p.pos.x, this._z - p.pos.z), false);
  }

  // ---------------------------------------------------------------- Q. northropi
  _northropi(dt, C, d) {
    const g = this._g, p = g.player, st = this._st, life = this._sw.life;
    if (st === "flee" || st === "gone") { this._away(dt, C); return; }
    if (st === "intro") { this._intro(C); return; }
    if (st === "fight") { this._fight(dt, C); return; }
    if (st === "hunt") { this._hunt(dt, C, d); return; }
    // a beast goes for you: it goes for the beast
    const foe = life.attacker && life.attacker();
    if (foe) { this._fightStart(foe, C); return; }
    const grace = st === "watch" && this._stT < Q().grace;
    if (!grace && this._act() !== 0) { this._huntStart(); return; }
    if (st === "watch") {
      this._aim(p.pos.x, p.pos.z, 0, 1.6);
      this._pitchT = 0.05 + Math.sin(this._t * 0.9) * 0.04;
      if (this._snd <= 0) { this._snd = rr(5, 8); this._sound("quetzCurious", 90, 0.7, 0.7); }
      if (this._stT > Q().grace + C.stillTime) this._set("come");
    } else if (st === "come") {
      if (d > C.touchR) this._aim(p.pos.x, p.pos.z, C.walk, 1.6); else this._set("touch");
      if (this._stT > 50) this._set("touch");
    } else if (st === "touch") {   // the head comes down to you; the beak touches you; it does not hurt
      this._aim(p.pos.x, p.pos.z, 0, 1.6);
      const k = this._stT / C.touchTime;
      this._pitchT = 0.62 * sm(k * 3) * (1 - sm((k - 0.75) * 4));
      if (!this._hit && k > 0.45) { this._hit = true; g.ui.shake(0.35); if (g.audio.buf.thud) g.audio.play("thud", { vol: 0.25, rate: 1.6 }); }
      if (this._stT > C.touchTime) { this._hit = false; this._set("off"); const a = Math.atan2(this._x - p.pos.x, this._z - p.pos.z) + rr(-0.4, 0.4); this._tx = this._x + Math.sin(a) * 60; this._tz = this._z + Math.cos(a) * 60; }
    } else if (st === "off") {
      this._lookOn = false;
      this._aim(this._tx, this._tz, C.walk * 1.2, 1.4);
      if (d > Q().mistFar + 4 || this._stT > 40 || this._stuck > 2) this._takeOff(Math.atan2(this._x - p.pos.x, this._z - p.pos.z), false);
    }
  }
  _huntStart() {
    const g = this._g;
    this._set("hunt"); this._hunting = true; this._safe = 0; this._stall = 0; this._stallT = 0; this._hx0 = this._x; this._hz0 = this._z; this._clearAct(); this._atk = 0.6;
    this._sound("quetzScream", 200, 1.3, 0.8); g.ui.shake(2.2);
  }
  // faster than you run; a trunk in the way and it is over it on the wing, which is faster still; one blow
  _hunt(dt, C, d) {
    const g = this._g, p = g.player;
    if (g.world.isSafe(p.pos.x, p.pos.z, p.pos.y)) { if ((this._safe += dt) > 3) { this._leave(true); return; } if (this._air) this._flyAt(dt, C, this._x, this._z, false); else this._aim(p.pos.x, p.pos.z, 0, 2.2); return; }
    this._safe = 0;
    if (swampEdgeDist(this._x, this._z) < -C.leashOut) { this._leave(true); return; }
    const foe = this._fights < 2 && this._sw.life.attacker && this._sw.life.attacker();   /* a beast goes for you while it hunts you: it turns on the beast */
    if (foe) { this._fightStart(foe, C); return; }
    if (this._snd <= 0) { this._snd = rr(3.5, 5.5); this._sound("quetzScream", 160, 0.9, 0.8); }
    const reach = d < C.biteRange && Math.abs(p.pos.y - (this._y + this._alt)) < C.height + 1;
    if (reach && this._atk <= 0) {
      this._atk = C.biteCd; this._strike = 0.45;
      p.damage(1e6, "quetz_n", new THREE.Vector3(this._x, this._y, this._z));
      return;
    }
    if (this._air) { this._flyAt(dt, C, p.pos.x, p.pos.z, true); return; }
    const off = Math.abs(normYaw(Math.atan2(p.pos.x - this._x, p.pos.z - this._z) - this._yaw));
    this._aim(p.pos.x, p.pos.z, d < 1.5 ? 0 : C.run * (off > 1.2 ? 0.45 : 1), 2.8);
    this._pitchT = d < C.biteRange + 3 ? 0.4 : 0.12;
    // held up (a trunk, deep water, a wall): into the air
    if ((this._stallT = (this._stallT || 0) + dt) > 0.8) {
      const made = Math.hypot(this._x - this._hx0, this._z - this._hz0);
      if (d > C.biteRange + 1 && made < C.run * 0.8 * 0.35) this._stall++; else this._stall = 0;
      this._stallT = 0; this._hx0 = this._x; this._hz0 = this._z;
      if (this._stall >= 1) { this._stall = 0; this._lift(); }
    }
  }
  _lift() { const B = this._b[this._on]; this._air = true; this._alt = 0.2; this._upT = 0; B.stand.visible = false; B.fly.visible = true; this._sound("quetzFlap", 120, 1, this._on === "n" ? 0.75 : 1.1); }
  // on the wing toward a place: up over the trees, and down again where there is room to stand by you
  _flyAt(dt, C, tx, tz, land) {
    const g = this._g, dx = tx - this._x, dz = tz - this._z, dd = Math.hypot(dx, dz) || 1e-3;
    const want = Math.atan2(dx, dz), dy = normYaw(want - this._yaw), tr = 2.6 * dt;
    this._yaw += clamp(dy, -tr, tr); this._bank += (clamp(dy * 1.2, -0.6, 0.6) - this._bank) * Math.min(1, dt * 3);
    const low = land && dd < C.landR, room = swampDepth(this._x, this._z) < C.wadeMax && this._free(this._x, this._z);
    let sp = C.fly * (Math.abs(dy) > 1.2 ? 0.5 : 1);
    if (low) sp = Math.min(sp, Math.max(2.5, dd * 1.6)); else sp *= clamp(this._alt / 7, 0.12, 1);   // it rises clear of the trunks before it comes on; over you it drops
    this._x += Math.sin(this._yaw) * sp * dt; this._z += Math.cos(this._yaw) * sp * dt; this._v = sp;
    const top = low ? (room ? 0 : 2.5) : C.alt;
    this._alt += clamp(top - this._alt, -C.sink * dt, C.climb * dt);
    if (land && dd < 6 && this._alt < 1.2 && room) {   // down on its feet where there is ground to stand on; else it strikes from the air
      const B = this._b[this._on]; this._air = false; this._alt = 0; this._bank = 0; B.fly.visible = false; B.stand.visible = true; this._hx0 = this._x; this._hz0 = this._z; this._stallT = 0;
    }
  }
  // ---- the fight: it screams, comes down on the beast and drives it off; you have that long
  _fightStart(foe, C) {
    this._foe = foe; this._set("fight"); this._hunting = false; this._clearAct(); this._atk = 0.8; this._fights = (this._fights || 0) + 1;
    this._sound("quetzScream", 200, 1.3, 0.8); this._g.ui.shake(1.8);
    this._sw.life.hold && this._sw.life.hold(foe, this._x, this._z, C.fightTime + 2);
    if (Math.hypot(foe.pos.x - this._x, foe.pos.z - this._z) > 14) this._lift();
  }
  _fight(dt, C) {
    const g = this._g, p = g.player, f = this._foe, life = this._sw.life;
    if (!f || f.dead || this._stT > C.fightTime) { this._fightEnd(C); return; }
    const dx = f.pos.x - this._x, dz = f.pos.z - this._z, dd = Math.hypot(dx, dz);
    if (f._qHold) { f._qHold.x = this._x; f._qHold.z = this._z; }
    this._lookOn = false;
    if (this._air) { this._flyAt(dt, C, f.pos.x - (dx / (dd || 1)) * 7, f.pos.z - (dz / (dd || 1)) * 7, true); if (dd < 9 && this._alt < 2.5) { const B = this._b[this._on]; this._air = false; this._alt = 0; this._bank = 0; B.fly.visible = false; B.stand.visible = true; } return; }
    const reach = C.biteRange + 3;
    this._aim(f.pos.x, f.pos.z, dd > reach ? C.run * 0.7 : 0, 2.4);
    this._pitchT = dd < reach + 2 ? 0.35 : 0.1;
    if (dd <= reach + 0.5 && this._atk <= 0) {
      this._atk = rr(1.3, 2.1); this._strike = 0.45;
      life.struck && life.struck(f);
      this._sound(Math.random() < 0.4 ? "quetzScream" : "quetzHiss", 160, 1, 0.8); if (this._d < 40) g.ui.shake(0.7);
    }
  }
  _fightEnd(C) {
    const g = this._g, p = g.player, f = this._foe, life = this._sw.life;
    if (f) life.release && life.release(f, this._x, this._z);
    this._foe = null;
    // can it still see you?
    const d = Math.hypot(p.pos.x - this._x, p.pos.z - this._z), fog = g.scene.fog, far = fog ? fog.far : 60;
    const seen = !p.dead && d < Math.min(C.sightR, far + 4) && !g.world.isSafe(p.pos.x, p.pos.z, p.pos.y) && !(g.world.losBlocked && g.world.losBlocked(this._x, this._z, p.pos.x, p.pos.z));
    if (seen) this._huntStart(); else this._leave(true);
  }

  // ---------------------------------------------------------------- leaving
  _leave(quiet) { const p = this._g.player; this._takeOff(Math.atan2(this._x - p.pos.x, this._z - p.pos.z) + rr(-0.5, 0.5), quiet); }
  _takeOff(yaw, quiet) {
    const B = this._b[this._on]; if (!B) { this._end(); return; }
    this._set("flee"); this._hunting = false; this._fy = yaw; this._lookOn = false;
    if (!this._air) { this._air = true; this._alt = 0.2; B.stand.visible = false; B.fly.visible = true; }
    if (!quiet || this._d < 60) this._sound("quetzFlap", 120, 1, this._on === "n" ? 0.75 : 1.1);
  }
  _away(dt, C) {
    const g = this._g, fog = g.scene.fog;
    const dy = normYaw(this._fy - this._yaw), tr = 2.2 * dt;
    this._yaw += clamp(dy, -tr, tr); this._bank += (clamp(dy, -0.5, 0.5) - this._bank) * Math.min(1, dt * 3);
    const sp = C.fly * Math.min(1, 0.35 + this._stT * 0.5);
    this._x += Math.sin(this._yaw) * sp * dt; this._z += Math.cos(this._yaw) * sp * dt; this._v = sp;
    this._alt += Math.min(C.alt * 1.6 - this._alt, C.climb * 1.2 * dt);
    if ((this._flap -= dt) <= 0 && this._stT < 4) { this._flap = 0.9; this._sound("quetzFlap", 120, 0.8, this._on === "n" ? 0.75 : 1.1); }
    if (this._stT > 9 || this._d > (fog ? fog.far : 60) + 14) this._end();
  }
  _end() {
    for (const k of ["l", "n"]) { const B = this._b[k]; if (B) { B.stand.visible = false; B.fly.visible = false; } }
    if (this._foe) { this._sw.life.release && this._sw.life.release(this._foe, this._x, this._z); this._foe = null; }
    this._on = null; this._st = "none"; this._hunting = false; this._mistOn = false; this._pend = null; this._air = false; this._alt = 0; this._inT = 0;
  }

  // ---------------------------------------------------------------- the body
  _aim(x, z, spd, turn) { this._gx = x; this._gz = z; this._spd = spd; this._turn = turn; this._go = true; }
  // nothing in the way of a body standing at x, z
  _free(x, z) {
    const g = this._g, R = this._b[this._on].r;
    if (inLabRect(x, z, 2) || inLabTrench(x, z, 2) || inStillPond(x, z, 2)) return false;
    for (const t of g.world.treesNear(x, z)) if (Math.hypot(t.x - x, t.z - z) < t.r + R) return false;
    return true;
  }
  _body(dt, C) {
    const g = this._g, p = g.player, B = this._b[this._on], sw = this._sw;
    if (!this._air) {
      const ox = this._x, oz = this._z; let v = 0;
      if (this._go) {
        const dx = this._gx - ox, dz = this._gz - oz, dd = Math.hypot(dx, dz);
        if (dd > 0.05) { const dy = normYaw(Math.atan2(dx, dz) - this._yaw), tr = this._turn * dt; this._yaw += clamp(dy, -tr, tr); }
        if (this._spd > 0 && dd > 0.3) {
          const k = sw.slow(ox, oz, this._y), st = Math.min(dd, this._spd * k * dt);
          let nx = ox + Math.sin(this._yaw) * st, nz = oz + Math.cos(this._yaw) * st;
          // trunks push it aside; the lab, the still pond and water too deep for it stop it
          const wall = this._on === "n" && this._st === "hunt";   /* too large to slip between trunks at a run: a trunk in its way holds it up, and then it takes to the air */
          for (const t of g.world.treesNear(nx, nz)) { const ex = nx - t.x, ez = nz - t.z, rr2 = B.r + t.r, e2 = ex * ex + ez * ez; if (e2 < rr2 * rr2 && e2 > 1e-9) { if (wall && (ox - t.x) * (ox - t.x) + (oz - t.z) * (oz - t.z) >= e2) { nx = ox; nz = oz; break; } const e = Math.sqrt(e2); nx = t.x + (ex / e) * rr2; nz = t.z + (ez / e) * rr2; } }
          const ok = (x, z) => !(inLabRect(x, z, 2) || inLabTrench(x, z, 2) || inStillPond(x, z, 2) || g.world.isSafe(x, z, this._y)) && (swampDepth(x, z) <= C.wadeMax || swampDepth(x, z) < swampDepth(ox, oz));
          if (!ok(nx, nz)) { if (ok(nx, oz)) nz = oz; else if (ok(ox, nz)) nx = ox; else { nx = ox; nz = oz; } }
          this._x = nx; this._z = nz; v = Math.hypot(nx - ox, nz - oz) / Math.max(dt, 1e-4);
        }
      }
      this._v = Math.min(v, this._spd || 0);
      // getting nowhere on a walk: it gives up the walk (the hunt takes to the air instead)
      if ((this._chk = (this._chk || 0) + dt) > 1.5) { const made = Math.hypot(this._x - (this._cx0 ?? this._x), this._z - (this._cz0 ?? this._z)); this._stuck = this._go && this._spd > 0.5 && made < 0.5 ? (this._stuck || 0) + 1 : 0; this._chk = 0; this._cx0 = this._x; this._cz0 = this._z; }
      this._y = inSwamp(this._x, this._z) ? swampGround(this._x, this._z) : g.world.groundHeight(this._x, this._z, this._y + 1.6);
    }
    else { const gy = inSwamp(this._x, this._z) ? Math.max(swampGround(this._x, this._z), CFG.swamp.waterY) : g.world.groundHeight(this._x, this._z, this._y + 3); this._y += (gy - this._y) * Math.min(1, dt * 2.5); }   // on the wing: the ground (or the water) below it
    this._place();
    const rig = B.stand.userData.rig;
    if (!this._air && rig) {
      this._gs += (this._v - this._gs) * Math.min(1, dt * 6);
      this._pitch += (this._pitchT - this._pitch) * Math.min(1, dt * 4);
      const strike = this._strike > 0 ? Math.sin((1 - this._strike / 0.45) * Math.PI) * 0.75 : 0;
      if (this._strike > 0) this._strike -= dt;
      driveCreature(B.stand, this._gs * C.gait, dt, this._pitch + strike, strike * B.hl * 0.25);
      let want = 0;
      if (this._lookOn) want = clamp(normYaw(Math.atan2(p.pos.x - this._x, p.pos.z - this._z) - this._yaw), -0.7, 0.7);
      else want = Math.sin(this._t * 0.5) * 0.25;
      this._look += (want - this._look) * Math.min(1, dt * 3);
      rig.head.rotation.y += this._look;
      // standing, it breathes and shifts its weight
      const still = this._gs < 0.15 ? 1 : 0, b = Math.sin(this._t * 1.7) * 0.014 * still;
      B.stand.scale.set(1 + b * 0.6, 1 + b, 1);
      B.stand.rotation.z = Math.sin(this._t * 0.8) * 0.02 * still;
      // heavy steps for the great one
      if (this._on === "n" && this._gs > 0.3 && (this._step -= dt) <= 0) { this._step = this._gs > 4 ? 0.32 : 0.75; if (g.audio.buf.thud) g.audio.play3d("thud", this._d, this._pan(), 70, this._gs > 4 ? 1 : 0.7); if (this._d < 22) g.ui.shake(Math.min(0.5, 1 - this._d / 22) * (this._gs > 4 ? 1.5 : 0.8)); }
    }
    if (this._air) {
      const F = B.fly.userData.fly;
      if (F) {
        const climb = this._st === "flee" || this._alt < 3, f = climb ? C.flap * 1.5 : C.flap;
        F.ph += dt * f * TAU;
        const A = climb ? 0.62 : 0.42, s = Math.sin(F.ph), s2 = Math.sin(F.ph - 0.9);
        F.r1.rotation.z = s * A + 0.1; F.l1.rotation.z = -(s * A + 0.1);
        F.r2.rotation.z = s2 * A * 0.9; F.l2.rotation.z = -(s2 * A * 0.9);
        F.root.position.y = F.rootY0 !== undefined ? F.rootY0 - s * 0.05 * B.h : (F.rootY0 = F.root.position.y);
      }
      if ((this._flap -= dt) <= 0 && this._st !== "flee") { this._flap = 1 / Math.max(0.5, C.flap); if (this._d < 90) this._sound("quetzFlap", 90, 0.55, this._on === "n" ? 0.75 : 1.1); }
    }
  }
  _place() {
    const B = this._b[this._on]; if (!B) return;
    if (this._air) { B.fly.position.set(this._x, this._y + this._alt + B.h * 0.35, this._z); B.fly.rotation.set(-0.12, this._yaw, -this._bank); }
    else { B.stand.position.set(this._x, this._y, this._z); B.stand.rotation.y = this._yaw; B.stand.rotation.x = 0; }
  }
  _pan() { const p = this._g.player, dx = this._x - p.pos.x, dz = this._z - p.pos.z, d = Math.hypot(dx, dz) || 1; return clamp((dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / d, -0.8, 0.8); }
  _sound(key, range, vol, rate) { const A = this._g.audio; if (A && A.buf && A.buf[key]) A.play3d(key, Math.min(this._d ?? 30, range * 0.85), this._pan(), range, vol, rate); }

  // ---------------------------------------------------------------- the mist (after the world's light is set for the frame)
  /* update 101: only the bank. The scene's own mist, its colour and the sky are not touched (update 100 drew the whole swamp in:
     "I don't need the entire sky to look this white. Just add more mist around it"). */
  applyMist(dt) {
    const M = this._bank; if (!M) return;
    const C = Q().bank, on = this._mistOn, rate = on ? 1 / C.inT : 1 / C.fade; dt = dt || 0;
    this._mist += clamp((on ? 1 : 0) - this._mist, -rate * dt, rate * dt);
    if (this._mist < 0.002) { this._mist = 0; if (M.inst.visible) M.inst.visible = false; return; }
    M.inst.visible = true; M.k.value = sm(this._mist) * C.k;
    /* the colour of the swamp's own mist at this hour (what the far trees fade into), a shade paler: thick mist standing close by,
       not a light. (The usual mist's cream, stacked this deep, stood there as a white glowing box.) */
    const f = this._g.scene.fog, lift = C.lift + C.liftNight * (this._g.world.nightK || 0); if (f) M.mat.color.setRGB(f.color.r * C.pale + lift, f.color.g * C.pale + lift, f.color.b * C.pale + lift);
    this._bankPlace(dt);
  }

  onPlayerDeath() { if (this._on) { if (this._air || this._st === "flee") this._end(); else this._leave(true); } this._pend = null; this._mistOn = false; }
  afterLoad() { this._end(); this._mist = 0; if (this._bank) this._bank.inst.visible = false; this._clearAct(); }
}
