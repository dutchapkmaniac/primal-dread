// update 101 (prompt41c): the FIXED ITEMS - things you keep that are not in your pack. Four books and one device. Each is
// found once in the world; from then on it lives in the pause menu, behind the button with the dinosaur's head:
//   the Book of Scrolls   - on its table in the temple's cellar (the corner by the white portal): every scroll, the ones you
//                           have learned in colour, the rest greyed out
//   the Book of Potions   - the witch's book: read it once in her hut and its pages are also in the menu
//   the Book of Portals   - on the cellar floor before the white portal: the five portals, awake in colour or asleep in grey,
//                           what wakes each one and how far you are
//   the Book of Weapons   - on a shelf in Jabb's hut: every weapon, how it is made or found
//   the Dinosaur Terminal - lies soaked in the puddle of the broken tank in the swamp lab. It is in your pack first: dry it
//                           at a campfire or a lit furnace (held in your hand), fit three batteries (one lies on the lab's
//                           office table every day; a chest holds one now and then), switch it on. Then it leaves the pack
//                           and records every dinosaur you see FROM THAT MOMENT ON - and each colour only once you saw it.
// The progress is plain data (two Sets and a few numbers), so the save takes it as it is. The meshes are machinery (fields
// that start with _) and are set from the progress, also after a load.
import * as THREE from "three";
import { CFG } from "./config.js?v=111";
import { STR } from "../strings.js?v=111";
import { iconUrl } from "./items.js?v=111";
import { PORTAL_IDS, emblemCanvas } from "./portals.js?v=111";

const F = () => CFG.fixed;
const TABS = [
  { key: "scrolls", icon: "./assets/ui_book_scrolls.png" },
  { key: "potions", icon: "./assets/ui_book_potions.png" },
  { key: "portals", icon: "./assets/ui_book_portals.png" },
  { key: "weapons", icon: "./assets/ui_book_weapons.png" },
  { key: "terminal", icon: "./assets/ui_terminal.png" },
];
const esc = (t) => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const cssHex = (hex) => "#" + (hex >>> 0).toString(16).padStart(6, "0");

// ---------------------------------------------------------------- which record an animal belongs to (and in which colour)
// A record is one page of the terminal. "variant" is the colour you saw it in: a page shows only the colours you have met.
function recordOf(c) {
  switch (c.type) {
    case "trex": return c.majunga ? ["majunga", ""] : c.imperator ? ["imperator", ""] : ["trex", c.chain ? "green" : "forest"];
    case "mother": return ["trex", "forest"];
    case "remotus": return ["remotus", ""];
    case "altai": return ["altai", ""];
    case "pachy": return ["pachy", ""];
    case "theri": return ["theri", ""];
    case "trike": return ["trike", ""];
    case "spino": case "spinobaby": return ["spino", "forest"];
    case "swspino": return ["spino", "swamp"];
    case "baryonyx": return ["baryonyx", ""];
    case "edmonto": return ["edmonto", ""];
    case "sarco": return ["sarco", ""];
    case "deino": return ["deino", ""];   /* update 106 */
    case "leaelly": return ["leaelly", ""];
    case "yuty": return ["yuty", ""];   /* update 107 */
    case "cryo": return ["cryo", ""];
    case "croc": return ["croc", ""];
    default: return null;
  }
}

export class FixedItems {
  constructor(game, opt = {}) {
    this._g = game; this._scrolls = opt.scrolls || [];   // [[item id, skill]] in the order the book lists them
    // ---- progress (saved)
    this.own = new Set();        // "scrolls" | "potions" | "portals" | "weapons" | "terminal"
    this.seen = new Set();       // what the terminal has recorded: "trex", "koro/brown", "spino/swamp", ...
    this.cells = 0;              // batteries fitted in the terminal
    this.batteryDay = -1;        // the day the office table's battery was last taken
    this.termDay = -1;           // the day the soaked terminal was last lifted out of the puddle
    this.fresh = false;          // something new since the menu was last opened (the dot on the button)
    // ---- machinery
    this._m = {}; this._tick = 0; this._hold = null; this._dir = new THREE.Vector3(); this._tab = null; this._page = null; this._ico = {};
    this._cand = []; this._nc = 0;   /* the look's candidates, reused every look */
  }

  // ---------------------------------------------------------------- the things as they lie in the world (all made before the renderer compiles)
  build() {
    const g = this._g, w = g.world, scene = g.scene, M = this._m;
    const std = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.8, metalness: 0.05 }, o));
    const part = (grp, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); grp.add(m); return m; };
    // a closed book, lying: two covers, the page block, the spine, a round metal emblem and two metal corners
    const book = (cover, metal, sx, sz, sy) => {
      const b = new THREE.Group(), lea = std(cover, { roughness: 0.68 }), pg = std(0xe6d6ae, { roughness: 0.95 }), met = std(metal, { roughness: 0.35, metalness: 0.4 });
      part(b, new THREE.BoxGeometry(sx, 0.012, sz), lea, 0, 0.006, 0);
      part(b, new THREE.BoxGeometry(sx - 0.03, sy - 0.024, sz - 0.02), pg, 0.012, sy / 2, 0);
      part(b, new THREE.BoxGeometry(sx, 0.012, sz), lea, 0, sy - 0.006, 0);
      part(b, new THREE.BoxGeometry(0.022, sy, sz), lea, -sx / 2 + 0.011, sy / 2, 0);
      part(b, new THREE.CylinderGeometry(sz * 0.2, sz * 0.2, 0.006, 16), met, 0.012, sy + 0.002, 0);
      for (const cz of [1, -1]) part(b, new THREE.BoxGeometry(0.045, 0.016, 0.045), met, sx / 2 - 0.0225, sy - 0.006, cz * (sz / 2 - 0.0225));
      return b;
    };
    // the Book of Portals: on the cellar floor, before the white portal and a little to its side
    const B = CFG.portals.basement;
    if (B) {
      const bp = book(0x24386a, 0xc8ccd4, 0.44, 0.33, 0.09), x = B.portal[0] - 2.1, z = B.portal[1] + 1.9;
      bp.position.set(x, B.y + 0.004, z); bp.rotation.y = 0.55; scene.add(bp);
      M.portals = { o: bp, x, z, y: B.y + 0.15 };
    }
    // the Book of Weapons: on a plank shelf on the south wall of Jabb's hut, west of his door
    const J = w.jabbHutRect, hy = w.anvil ? w.anvil.y : null;
    if (J && hy !== null) {
      const hx = (J.x0 + J.x1) / 2, zi = J.z1 - 0.175, sx = hx - 1.2, sy = hy + 1.22;
      const wood = std(0x5a4630, { roughness: 0.95 }), iron = std(0x2a2622, { roughness: 0.7, metalness: 0.5 });
      const sh = new THREE.Group(); sh.position.set(sx, sy, zi);
      part(sh, new THREE.BoxGeometry(0.9, 0.035, 0.27), wood, 0, 0, -0.135);
      for (const k of [-1, 1]) { part(sh, new THREE.BoxGeometry(0.03, 0.17, 0.03), iron, k * 0.36, -0.1, -0.015); part(sh, new THREE.BoxGeometry(0.03, 0.03, 0.22), iron, k * 0.36, -0.032, -0.12); }
      scene.add(sh);
      const bw = book(0x7c1d1d, 0xd0a040, 0.36, 0.27, 0.08);
      bw.position.set(sx + 0.03, sy + 0.0175, zi - 0.14); bw.rotation.y = -0.22; scene.add(bw);
      M.weapons = { o: bw, x: sx + 0.03, z: zi - 0.14, y: sy + 0.05, hut: J };
    }
    // the swamp lab: the soaked terminal in the puddle of the broken tank, the day's battery on the office table
    const lab = g.swamp && g.swamp.lab, L = CFG.swamp && CFG.swamp.lab;
    if (lab && L && lab._in && lab._tank && lab._desk) {
      const fl = L.floor, T = lab._tank, D = lab._desk;
      const t = new THREE.Group(), olive = std(0x66794a, { roughness: 0.35, metalness: 0.1 }), dark = std(0x0b120e, { roughness: 0.12, metalness: 0.3 }), rub = std(0x23291e, { roughness: 0.6 });
      part(t, new THREE.BoxGeometry(0.2, 0.034, 0.29), olive, 0, 0.017, 0);
      part(t, new THREE.BoxGeometry(0.15, 0.004, 0.17), dark, 0, 0.036, -0.03);
      for (const k of [-1, 0, 1]) part(t, new THREE.BoxGeometry(0.034, 0.006, 0.02), rub, k * 0.05, 0.037, 0.105);
      for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) part(t, new THREE.BoxGeometry(0.04, 0.04, 0.05), rub, cx * 0.088, 0.02, cz * 0.125);
      const an = part(t, new THREE.CylinderGeometry(0.008, 0.008, 0.13, 6), rub, -0.07, 0.022, -0.2); an.rotation.x = Math.PI / 2;
      const tx = T.x - 0.5, tz = T.z - T.sz / 2 - 0.55;
      t.position.set(tx, fl + 0.006, tz); t.rotation.y = 0.75; t.scale.setScalar(1.35); lab._in.add(t);
      M.term = { o: t, x: tx, z: tz, y: fl + 0.2 };
      const b = new THREE.Group(), body = std(0x1b1b1e, { roughness: 0.4, metalness: 0.4 }), cop = std(0xd98a45, { roughness: 0.35, metalness: 0.4 });
      part(b, new THREE.CylinderGeometry(0.03, 0.03, 0.085, 14), body, 0, 0.0425, 0);
      part(b, new THREE.CylinderGeometry(0.03, 0.03, 0.03, 14), cop, 0, 0.1, 0);
      part(b, new THREE.CylinderGeometry(0.011, 0.011, 0.012, 10), cop, 0, 0.121, 0);
      const bx = D.x + F().desk.dx, bz = D.z + F().desk.dz, by = fl + F().desk.top;
      b.position.set(bx, by, bz); b.scale.setScalar(1.6); lab._in.add(b);
      M.bat = { o: b, x: bx, z: bz, y: by };
    }
    this._sync();
  }

  // ---------------------------------------------------------------- the world shows what the progress says
  _carries() { const inv = this._g.player && this._g.player.inv; return !!inv && (inv.has("terminal_wet") || inv.has("terminal_dry")); }
  _sync() {
    const g = this._g, M = this._m, own = this.own, day = g.dayNum;
    if (M.portals) M.portals.o.visible = !own.has("portals");
    if (M.weapons) M.weapons.o.visible = !own.has("weapons");
    if (g.world && g.world.scrollBookMesh) g.world.scrollBookMesh.visible = !own.has("scrolls");
    if (M.term) M.term.o.visible = !own.has("terminal") && this.termDay !== day && !this._carries();
    if (M.bat) M.bat.o.visible = this.batteryDay !== day;
  }
  afterLoad() {
    const num = (v, d) => (typeof v === "number" && isFinite(v) ? v : d);
    this.cells = Math.max(0, Math.min(F().cells, Math.floor(num(this.cells, 0))));
    this.batteryDay = num(this.batteryDay, -1); this.termDay = num(this.termDay, -1); this.fresh = !!this.fresh;
    for (const k of [...this.own]) if (!TABS.some((t) => t.key === k)) this.own.delete(k);
    this._hold = null; this._tick = 0;
    this._sync();
  }

  // ---------------------------------------------------------------- taking, drying, fitting, switching on
  unlock(key) {
    if (this.own.has(key)) return false;
    const g = this._g, S = STR.fixed;
    this.own.add(key); this.fresh = true;
    g.ui.toast(S.got[key]);
    if (key === "terminal") { g.audio.blip(660, 0.14, "square", 0.16, 0); setTimeout(() => g.audio.blip(990, 0.3, "square", 0.14, 0), 150); }
    else g.audio.sPickup();
    this._sync();
    return true;
  }
  takeTerminal() {
    const g = this._g, inv = g.player.inv;
    if (!inv.add("terminal_wet", 1)) { g.ui.toast(STR.inventoryFull); return; }
    this.termDay = g.dayNum;
    g.audio.sPickup(); g.ui.toast(STR.fixed.tookTerminal); g.ui.renderHotbar(inv);
    this._sync();
  }
  takeBattery() {
    const g = this._g, inv = g.player.inv;
    if (!inv.add("battery", 1)) { g.ui.toast(STR.inventoryFull); return; }
    this.batteryDay = g.dayNum;
    g.audio.sPickup(); g.ui.toast(STR.fixed.tookBattery); g.ui.renderHotbar(inv);
    this._sync();
  }
  // a chest holds a battery now and then, for as long as the terminal does not run
  chestLoot(gained) { if (!this.own.has("terminal") && Math.random() < F().batteryChest) gained.push(["battery", 1, STR.fixed.batteryFound]); }
  wetInHand() { const s = this._g.player.inv.selected(); return !!s && s.id === "terminal_wet"; }
  // the label of a fire while the soaked terminal is in your hand
  fireLabel(base) { return `${this.wetInHand() ? STR.fixed.dryPrompt : base} [${STR.interact}]`; }
  // held to a fire: a few seconds, and it is dry (the cooking clock runs it, so walking away stops it)
  dry(src, cold) {
    const g = this._g;
    if (cold) { g.ui.toast(STR.fixed.fireCold); g.audio.sDeny(); return; }
    g.cooking = { t: F().dryTime, raw: "terminal_wet", src, dry: true, label: STR.fixed.drying };
    g.audio.sCook();
  }
  dried() {
    const g = this._g, inv = g.player.inv, s = inv.slots.find((q) => q && q.id === "terminal_wet");
    if (!s) return;
    s.id = "terminal_dry";
    g.audio.sPickup(); g.ui.toast(STR.fixed.dried.replace("%m", F().cells)); g.ui.renderHotbar(inv);
  }
  // the terminal or a battery, used from your hand
  useItem(id) {
    const g = this._g, inv = g.player.inv, S = STR.fixed, need = F().cells, no = (t) => { g.ui.toast(t); g.audio.sDeny(); };
    if (this.own.has("terminal")) return no(S.batteryIdle);
    if (id === "terminal_wet") return no(S.wetHint);
    if (id === "battery" && !inv.has("terminal_dry")) return no(inv.has("terminal_wet") ? S.batteryWet : S.batteryHint);
    if (this.cells < need) {
      const n = Math.min(need - this.cells, inv.count("battery"));
      if (!n) return no(S.needCells.replace(/%n/g, this.cells).replace(/%m/g, need));
      inv.remove("battery", n); this.cells += n;
      g.audio.sPickup(); g.ui.renderHotbar(inv);
      g.ui.toast((this.cells >= need ? S.cellsFull : S.cellsIn).replace("%n", this.cells).replace("%m", need));
      return;
    }
    inv.removeOne("terminal_dry"); g.ui.renderHotbar(inv);
    this.unlock("terminal");
  }
  hint(id, useKey) {
    const S = STR.fixed, need = F().cells;
    if (id === "terminal_wet") return S.hintWet;
    if (id === "battery") return S.hintBattery;
    return this.cells >= need ? `${useKey} ${S.hintOn}` : `${useKey} ${S.hintCells.replace("%n", this.cells).replace("%m", need)}`;
  }

  // ---------------------------------------------------------------- the prompts
  interact(consider, p) {
    const g = this._g, M = this._m, S = STR.fixed, I = STR.interact, own = this.own, px = p.pos.x, pz = p.pos.z, py = p.pos.y;
    const m1 = M.portals;
    if (m1 && !own.has("portals") && Math.abs(m1.y - py) < 3.2 && Math.abs(m1.x - px) < 4 && Math.abs(m1.z - pz) < 4) consider(m1.x, m1.z, m1.y, `${S.take.portals} [${I}]`, () => this.unlock("portals"), undefined, -0.6);
    const m2 = M.weapons;
    if (m2 && !own.has("weapons") && px > m2.hut.x0 && px < m2.hut.x1 && pz > m2.hut.z0 && pz < m2.hut.z1) consider(m2.x, m2.z, m2.y, `${S.take.weapons} [${I}]`, () => this.unlock("weapons"));
    const lab = g.swamp && g.swamp.lab, m3 = M.term, m4 = M.bat;
    if (lab && m3 && Math.abs(m3.x - px) < 24 && Math.abs(m3.z - pz) < 24) {
      const can = (m) => m.o.visible && Math.abs(m.x - px) < 4 && Math.abs(m.z - pz) < 4 && (!lab._reach || lab._reach(px, pz, m.x, m.z));
      if (can(m3)) consider(m3.x, m3.z, m3.y, `${S.take.terminal} [${I}]`, () => this.takeTerminal());
      if (m4 && can(m4)) consider(m4.x, m4.z, m4.y, `${S.take.battery} [${I}]`, () => this.takeBattery(), undefined, -0.6);   /* it lies in front of the computer: the battery first */
    }
  }

  // ---------------------------------------------------------------- the terminal at work: it records what you look at
  // every animal the terminal knows, as (record, colour, x, y, z); the lists are the game's own
  _each(fn) {
    const g = this._g, p = g.player;
    // a creature's pos.y is always 0: its body stands where its group is drawn. Past the mist its meshes are switched off (fogShow)
    for (const c of g.creatures) {
      const o = c.group; if (c.dead || c.gone || c.hidden || !o || !o.visible || o.userData.fogShow === false) continue;
      const r = recordOf(c); if (r) fn(r[0], r[1], c.pos.x, o.position.y + (c.cfg && c.cfg.height ? c.cfg.height * 0.5 : 1), c.pos.z, false, "");
    }
    const cave = g.skull && g.skull.dungeon && g.skull.dungeon.cave;   /* the herd under the Great Skull: only from down in the cave */
    if (cave && cave.koros && cave.root && cave.root.visible && p.pos.y < -1.5) for (const k of cave.koros) fn("koro", k.rico ? "grey" : "brown", k.pos.x, k.pos.y + 1.2, k.pos.z, false, "cave");
    const sw = g.swamp, q = sw && sw.quetz, qb = q && q._on && q._st !== "intro" && q._b[q._on];   /* not while it is a shape in its mist */
    if (qb && (qb.stand.visible || qb.fly.visible)) { const h = CFG.quetz[q._on].height; fn(q._on === "n" ? "quetz_n" : "quetz_l", "", q._x, qb.stand.visible ? q._y + h * 0.5 : qb.fly.position.y, q._z, true, ""); }
    const pt = sw && sw.life && sw.life._pt;   /* the flock high over the swamp: each bird circles its own point */
    if (pt && pt.inst.visible) for (const b of pt.list) fn("ptera", "", b.cx + Math.cos(b.a) * b.R, CFG.swamp.waterY + b.alt, b.cz + Math.sin(b.a) * b.R, true, "");
    const city = g.city;
    if (city && city.dinoStops) for (const st of city.dinoStops) if (st.model && st.model.visible) fn("hadro", "", st.x, st.y + 2.3, st.z, false, "");
  }
  // Is the line from your eye to it free? Not through a boulder or a thick trunk (the hunters' own test), not through a hill, not
  // through a wall, and not from under a roof of rock into the open or the other way round. A flyer is over all of that.
  _clear(ex, ey, ez, tx, ty, tz, air, where) {
    const g = this._g, w = g.world, lab = g.swamp && g.swamp.lab, R = lab && lab._R;
    if (R && ex > R.X0 && ex < R.X1 && ez > R.Z0 && ez < R.Z1) return false;   /* in the lab's rooms: walls and a roof on every side */
    if (air) return true;
    const dx = tx - ex, dy = ty - ey, dz = tz - ez, len = Math.hypot(dx, dz);
    if (where === "cave") {   /* down in the cave: the rock between its rooms (the cave's own field: above zero is open) */
      const cave = g.skull.dungeon.cave;
      for (let s = 1; s < len - 1; s += 1) { const k = s / len; if (cave.fieldW(ex + dx * k, ez + dz * k) <= 0) return false; }
      return true;
    }
    if (w.losBlocked(tx, tz, ex, ez)) return false;
    const top = (x, z) => w.groundHeight(x, z, 500);
    const under = top(ex, ez) - ey > 2.5, underT = top(tx, tz) - ty > 2.5;
    if (under !== underT) return false;
    if (len < 1) return true;
    // Eternius: its masonry - the castle's walls, the halls, the tunnel, the vault (the thick wall lines; kerbs and rails are thin)
    const city = g.city;
    if (city && city.walls && city.polar) {
      const A = city.polar(ex, ez);
      if (A.r < 330) {
        const Bq = city.polar(tx, tz), fy = ey - 1.65, d1a = Bq.a - A.a, d1b = Bq.b - A.b;
        for (const s of city.walls) {
          if (s.off || !(s.t >= 0.59)) continue;
          if (s.y0 !== undefined ? (fy < s.y0 || fy > s.y1) : fy < -100) continue;
          const d2a = s.a1 - s.a0, d2b = s.b1 - s.b0, den = d1a * d2b - d1b * d2a; if (Math.abs(den) < 1e-9) continue;
          const u = ((s.a0 - A.a) * d2b - (s.b0 - A.b) * d2a) / den, v = ((s.a0 - A.a) * d1b - (s.b0 - A.b) * d1a) / den;
          if (u > 0 && u < 1 && v > 0 && v < 1) return false;
        }
      }
    }
    if (!under) for (let s = 1; s < len - 3; s += s < 15 ? 1 : 2.5) { const k = s / len; if (top(ex + dx * k, ez + dz * k) > ey + dy * k + 0.05) return false; }   /* a hill or a crest between you: the middle of its body is hidden */
    for (let s = 0.6; s < len - 1.5; s += 0.5) {
      const k = s / len, x = ex + dx * k, z = ez + dz * k, y = ey + dy * k;
      for (const b of w.boxesNear(x, z, 0.3)) if (y > b.minY && y < b.maxY && x > b.minX - 0.25 && x < b.maxX + 0.25 && z > b.minZ - 0.25 && z < b.maxZ + 0.25) return false;
    }
    return true;
  }
  update(dt) {
    this._tick += dt; const C = F().scan;
    if (this._tick < C.every) return;
    const step = this._tick; this._tick = 0;
    this._sync();
    if (!this.own.has("terminal")) return;
    const g = this._g, p = g.player; if (!p || p.dead || g.menuOpen) { this._hold = null; return; }
    const cam = g.camera, d3 = cam.getWorldDirection(this._dir), ex = cam.position.x, ey = cam.position.y, ez = cam.position.z, seen = this.seen;
    const fg = g.scene.fog, fog = fg && fg.far > 0 ? fg.near + (fg.far - fg.near) * C.mist : 1e9;   /* not what the mist has all but swallowed */
    const L = this._cand; this._nc = 0;
    this._each((rec, col, x, y, z, air, where) => {
      const key = col ? rec + "/" + col : rec; if (seen.has(key)) return;
      const dx = x - ex, dy = y - ey, dz = z - ez, d = Math.hypot(dx, dy, dz);
      if (d > Math.min(air ? C.rAir : C.r, fog) || d < 0.3) return;
      if ((dx * d3.x + dy * d3.y + dz * d3.z) / d < C.cos) return;
      const q = L[this._nc] || (L[this._nc] = {}); this._nc++;
      q.key = key; q.d = d; q.x = x; q.y = y; q.z = z; q.air = !!air; q.where = where;
    });
    // the nearest one you have a free line to (one behind a wall does not hide the one standing in the open beside it)
    let bk = null;
    for (let n = 0; n < 4 && !bk; n++) {
      let q = null; for (let i = 0; i < this._nc; i++) if (!L[i].out && (!q || L[i].d < q.d)) q = L[i];
      if (!q) break;
      if (this._clear(ex, ey, ez, q.x, q.y, q.z, q.air, q.where)) bk = q.key; else q.out = true;
    }
    for (let i = 0; i < this._nc; i++) L[i].out = false;
    if (!bk) { this._hold = null; return; }
    if (this._hold && this._hold.key === bk) this._hold.t += step; else this._hold = { key: bk, t: 0 };
    if (this._hold.t < C.hold) return;
    this._hold = null;
    this._record(bk);
  }
  _record(key) {
    if (this.seen.has(key)) return;
    const g = this._g, S = STR.fixed, rec = key.split("/")[0], D = S.dex[rec]; if (!D) return;
    const first = ![...this.seen].some((k) => k.split("/")[0] === rec);
    this.seen.add(key); this.fresh = true;
    g.ui.toast((first ? S.scanned : S.scannedColour).replace("%n", D.name));
    g.audio.blip(880, 0.09, "square", 0.12, 0); setTimeout(() => g.audio.blip(1320, 0.16, "square", 0.1, 0), 110);
  }
  // the records you have, in the book's order, each with the colours you met
  records() {
    const S = STR.fixed, out = [];
    for (const rec of S.dexOrder) {
      const cols = [...this.seen].filter((k) => k.split("/")[0] === rec).map((k) => k.split("/")[1] || "");
      if (cols.length && S.dex[rec]) out.push({ rec, cols: (S.dex[rec].colours ? Object.keys(S.dex[rec].colours).filter((c) => cols.includes(c)) : [""]) });
    }
    return out;
  }

  // ---------------------------------------------------------------- the menu
  _icon(id) { return this._ico[id] || (this._ico[id] = iconUrl(id)); }
  open(onBack) {
    const g = this._g, ui = g.ui, S = STR.fixed, tabs = TABS.filter((t) => this.own.has(t.key));
    this.fresh = false;
    if (!tabs.some((t) => t.key === this._tab)) this._tab = tabs.length ? tabs[0].key : null;
    const tab = this._tab;
    const body = !tab ? `<div class="fxEmpty">${S.empty}</div>` : tab === "scrolls" ? this._htmlScrolls() : tab === "potions" ? this._htmlPotions() : tab === "portals" ? this._htmlPortals() : tab === "weapons" ? this._htmlWeapons() : this._htmlTerminal();
    const s = ui.screen(`<div class="fx">
      <div class="fxHead"><img src="./assets/ui_dinohead_big.png" alt=""></div>
      ${tabs.length ? `<div class="fxTabs">${tabs.map((t) => `<button class="fxTab${t.key === tab ? " on" : ""}" data-tab="${t.key}"><img src="${t.icon}" alt="">${S.tabs[t.key]}</button>`).join("")}</div>` : ""}
      <div class="fxBody" id="fxBody">${body}</div>
      <button id="pnlClose">${STR.billBack || "Back"}</button></div>`);
    const go = (key) => { this._tab = key; this.open(onBack); };
    for (const b of s.querySelectorAll("[data-tab]")) b.addEventListener("click", () => go(b.dataset.tab));
    s.querySelector("#pnlClose").addEventListener("click", () => onBack());
    if (tab === "portals") this._paintPortals(s);
    if (tab === "terminal") this._bindTerminal(s);
    // the keyboard: Q / E (and the arrow keys left and right) step through the tabs; the rest is the menu's own
    const at = tabs.findIndex((t) => t.key === tab);
    if (at >= 0) { ui.navIdx = at; ui.paintNav(); }
    ui.keyHook = (e) => {
      const d = e.code === "KeyQ" || e.code === "ArrowLeft" ? -1 : e.code === "KeyE" || e.code === "ArrowRight" ? 1 : 0;
      if (!d || tabs.length < 2) return false;
      go(tabs[(at + d + tabs.length) % tabs.length].key); return true;
    };
  }
  _htmlScrolls() {
    const g = this._g, S = STR.fixed, T = STR.scrollTeach, list = this._scrolls.filter(([, sk]) => T[sk]);
    const n = list.filter(([, sk]) => g.learned.has(sk)).length;
    return `<p class="fxNote">${S.scrollsNote.replace("%n", n).replace("%m", list.length)}</p><div class="fxGrid">${list.map(([id, sk]) => {
      const on = g.learned.has(sk);
      return `<div class="fxCard${on ? "" : " off"}"><img class="ic" src="${this._icon(id)}" alt=""><div><b>${esc(T[sk].name)}</b><span>${on ? esc(T[sk].what) : S.scrollOff}</span><i class="tag">${on ? S.scrollOnTag : S.scrollOffTag}</i></div></div>`;
    }).join("")}</div>`;
  }
  _htmlPotions() {
    const g = this._g, S = STR.forest || {};
    return `<p class="fxNote">${esc(S.bookIntro || "")}</p>${g.forest && g.forest.bookPages ? g.forest.bookPages() : ""}`;
  }
  _htmlPortals() {
    const g = this._g, S = STR.fixed, P = g.portals, N = CFG.portals;
    const prog = (id) => {   // [done, of]
      if (id === "red") return [P.apples.length, N.apples];
      if (id === "yellow") return [P.hungerDays, N.hungerDays];
      if (id === "green") return [P.chestsToday.size, N.chests];
      if (id === "blue") return [P.beds.size, N.beds];
      if (N.need[id]) return P.count(id);   /* update 103: the three new ones */
      return [PORTAL_IDS.slice(0, 4).filter((k) => P.on[k]).length, 4];
    };
    const awake = PORTAL_IDS.filter((id) => P.on[id]).length;
    return `<p class="fxNote">${S.portalsNote.replace("%n", awake).replace("%m", PORTAL_IDS.length)}</p><div class="fxGrid">${PORTAL_IDS.map((id) => {
      const on = !!P.on[id], hex = cssHex(N.colors[id]), [a, b] = prog(id), k = on ? 1 : Math.max(0, Math.min(1, a / (b || 1)));
      return `<div class="fxCard fxPortal${on ? "" : " off"}" style="--pt:${on ? hex : "#8a8f84"};--pc:${on ? hex + "88" : "transparent"};--pb:${on ? hex : "#5a6350"}"><canvas class="em" data-em="${id}" width="172" height="172"></canvas><div><b>${esc(STR.locations["portal_" + id])}</b><span>${esc(S.portalNeed[id].replace("%m", b))}</span><span style="margin-top:4px;color:${on ? "#d6dccb" : "#8a8f84"}">${on ? S.portalAwake : esc(P.progressLine(id))}</span><div class="fxBar"><u style="width:${Math.round(k * 100)}%"></u></div><i class="tag">${on ? S.portalOnTag : S.portalOffTag}</i></div></div>`;
    }).join("")}</div>`;
  }
  _paintPortals(s) {
    const P = this._g.portals, N = CFG.portals;
    for (const cv of s.querySelectorAll("canvas[data-em]")) { const id = cv.dataset.em, src = emblemCanvas(id, N.colors[id], !!P.on[id]); cv.getContext("2d").drawImage(src, 0, 0, cv.width, cv.height); }
  }
  _htmlWeapons() {
    const S = STR.fixed, W = S.weapons, P = CFG.player, X = CFG.crossbow, ET = CFG.eternius, nm = (id) => STR.items[id].name;
    const cost = (r) => Object.entries(r.cost).map(([id, n]) => `${n} × ${nm(id)}`).join(", ") + (r.needs ? " " + S.wNeeds.replace("%t", nm(r.needs)) : "");
    // what the game's own tables say: the crafting table, Jabb's anvil, the stalls of Eternius (so a changed recipe or price changes the page)
    const made = (it) => {
      const out = [];
      for (const r of CFG.recipes) if (r.id === it.id) out.push(`${S.wCraft}: ${cost(r)}${r.count ? ` (${S.wMakes.replace("%n", r.count)})` : ""}.${r.scroll ? " " + S.wScroll.replace("%s", STR.scrollTeach[r.scroll].name) : ""}`);
      for (const r of CFG.anvilRecipes) if (r.id === it.id) out.push(`${S.wAnvil}: ${cost(r)}.`);
      for (const st of ET.stalls) if (st.sells && st.sells.includes(it.id)) { const n = ET.bundles[it.id] || 1; out.push((n > 1 ? S.wShopLot : S.wShop).replace("%s", st.name).replace("%n", n).replace("%p", ET.prices[it.id])); }
      return out;
    };
    const stats = (it) => {
      const st = [];
      if (it.id === "crossbow" || it.id === "arrow") st.push(`${S.wDamage} ${X.dmg}`);
      else if (it.id === "silver_arrow") st.push(`${S.wDamage} ${X.dmg * X.silverMult}`);
      else { const k = P[it.stat || it.id]; st.push(`${S.wDamage} ${k.dmg}`, `${S.wReach} ${k.range} m`); }
      if (it.throws) st.push(`${S.wThrown} ${Math.round(CFG.spear.dmg * (it.id === "et_spear" ? CFG.etSpear.dmgMult : 1))}`);
      return st.concat(it.tags || []);
    };
    const card = (it) => `<div class="fxCard fxWeap"><img class="ic" src="${this._icon(it.id)}" alt=""><div><b>${esc(nm(it.id))}</b><div class="st">${stats(it).map((x) => `<em>${esc(x)}</em>`).join("")}</div>${it.note ? `<span>${esc(it.note)}</span>` : ""}<ul>${made(it).concat(it.how).map((h) => `<li>${esc(h)}</li>`).join("")}</ul></div></div>`;
    return `<p class="fxNote">${S.weaponsNote}</p>${W.map((grp) => `<div class="fxSec">${esc(grp.title)}</div><div class="fxGrid">${grp.items.map(card).join("")}</div>`).join("")}`;
  }
  _htmlTerminal() {
    const S = STR.fixed, recs = this.records();
    if (!recs.length) return `<div class="dex"><div class="dexView" style="display:flex;align-items:center;justify-content:center;text-align:center"><p>${S.dexEmpty}</p></div></div>`;
    if (!recs.some((r) => r.rec === this._page)) this._page = recs[0].rec;
    return `<p class="dexCount">${S.dexCount.replace("%n", recs.length).replace("%m", S.dexOrder.length)}</p><div class="dex"><div class="dexList">${recs.map((r) => `<button class="dexItem${r.rec === this._page ? " on" : ""}" data-rec="${r.rec}"><img src="./assets/dex/${r.rec}${r.cols[0] ? "_" + r.cols[0] : ""}.jpg" alt="" loading="lazy">${esc(S.dex[r.rec].name)}</button>`).join("")}</div><div class="dexView" id="dexView">${this._htmlRecord(recs.find((r) => r.rec === this._page))}</div></div>`;
  }
  _htmlRecord(r) {
    const S = STR.fixed, D = S.dex[r.rec], L = S.dexLabels;
    const V = D.colours || {};
    const pics = r.cols.map((c) => `<figure><img src="./assets/dex/${r.rec}${c ? "_" + c : ""}.jpg" alt="">${c && V[c] ? `<figcaption>${esc(V[c].name)}</figcaption>` : ""}</figure>`).join("");
    const vars = r.cols.filter((c) => c && V[c] && V[c].note).map((c) => `<p class="dexVar"><b>${esc(V[c].name)}.</b> ${esc(V[c].note)}</p>`).join("");
    const facts = [[L.kind, D.kind], [L.when, D.when], [L.size, D.size], [L.eats, D.eats]].filter((f) => f[1]).map(([a, b]) => `<div><small>${a}</small><span>${esc(b)}</span></div>`).join("");
    const sec = (h, t, cls = "") => (t ? `<h4>${h}</h4><p class="${cls}">${esc(t)}</p>` : "");
    return `<h3>${esc(D.name)}</h3><div class="sci">${esc(D.sci || "")}</div><div class="dexPics">${pics}</div>${vars}<div class="dexFacts">${facts}</div>${sec(L.toward, D.toward)}${sec(L.doThis, D.doThis, "warn")}${sec(L.behaviour, D.behaviour)}${sec(L.diet, D.diet)}${sec(L.hunts, D.hunts)}${sec(L.defends, D.defends)}${sec(L.fact, D.fact)}`;
  }
  _bindTerminal(s) {
    const view = s.querySelector("#dexView"), recs = this.records();
    for (const b of s.querySelectorAll("[data-rec]")) b.addEventListener("click", () => {
      this._page = b.dataset.rec;
      s.querySelectorAll("[data-rec]").forEach((x) => x.classList.toggle("on", x === b));
      const r = recs.find((q) => q.rec === this._page); if (view && r) { view.innerHTML = this._htmlRecord(r); view.scrollTop = 0; }
    });
  }
}
