// update 96: the save. Free, in the browser, nothing over the internet.
//
// HOW IT WORKS. The world is built the same way at every start (one seed). Right after that build this module walks the
// game's own state - the player, the world's lists, every subsystem - and remembers the value of every plain field it
// finds (numbers, texts, yes/no, small lists, positions, whether a thing is shown). A SAVE is nothing but the list of
// fields that differ from that fresh start. LOADING is: build the fresh world as always, then write those fields back.
// So a save is small, it never holds the world itself, and after an update everything new is simply there: only what
// you had changed is laid over it. A field that no longer exists is skipped (that one thing starts fresh).
//
// What is NOT saved, on purpose: the animals (they are back at their places), things lying loose on the ground, and
// anything in the middle of happening (a chase, a cutscene).
import * as THREE from "three";
import { ASSET_V } from "./config.js?v=104";

const KEY = "pdSave", FORMAT = 1, MARK = "primal-dread-save";
const THREE_CTORS = new Set(Object.values(THREE).filter((v) => typeof v === "function"));
// classes that are machinery, not progress
const SKIP_CTOR = new Set(["Creature", "Koro", "ClipAnimator", "UI", "AudioMan", "GameMap", "SaveSystem", "ItemDrop"]);
// fields of the game object itself that are machinery
const SKIP_GAME = new Set(["ui", "audio", "renderer", "scene", "camera", "assets", "map", "ctx", "save", "creatures", "wolves", "rng", "lootRng", "gfx", "dev",
  "compassEl", "miniCanvas", "lpool", "vlights", "menuOpen", "playing", "dynMult", "gpuName", "dgpuRelevant", "drops", "arrows", "spears", "mother", "spino",
  "huntFoe", "huntTarget", "grabbed", "cooking", "fishing", "sitting", "seat", "sliding"]);
// field names that are machinery wherever they stand
const SKIP_FIELD = new Set(["ctx", "assets", "audio", "ui", "renderer", "walls", "keepExtra", "lowerFount"]);   /* update 103: "keepExtra" and "lowerFount" - the city's list of meshes it never merges, and the fountain's water on floor -1. The list's entries are named by PLACE and a dozen of them share one place: an old save laid "hidden, at height 0" on the water. Neither is a thing a save holds. */     /* update 102: "walls" - the city's wall list is its own build, not a thing a save holds. A save laid a COPY of the list over it; the gates then opened a wall segment the list no longer held (the city gate stood open and could not be passed) */
const NP = "\u0001";   // marks a signature that is not a plain value

const isVec = (v) => v.isVector3 || v.isVector2 || v.isVector4 || v.isEuler || v.isQuaternion || v.isColor;
const isPrim = (v) => v === null || typeof v === "string" || typeof v === "boolean" || (typeof v === "number");
function plain(v, b) {   // plain data all the way down, within a budget of b.n values
  if (--b.n < 0) return false;
  if (v === null) return true;
  const t = typeof v;
  if (t === "string" || t === "boolean") return true;
  if (t === "number") return Number.isFinite(v);
  if (t !== "object") return false;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) if (!plain(v[i], b)) return false; return true; }
  const p = Object.getPrototypeOf(v);
  if (p !== Object.prototype && p !== null) return false;
  for (const k in v) if (!plain(v[k], b)) return false;
  return true;
}
const r4 = (n) => Math.round(n * 1e4) / 1e4;
function o3dArr(o) {
  const a = [o.visible ? 1 : 0, r4(o.position.x), r4(o.position.y), r4(o.position.z), r4(o.rotation.x), r4(o.rotation.y), r4(o.rotation.z), r4(o.scale.x), r4(o.scale.y), r4(o.scale.z)];
  if (o.isLight) a.push(r4(o.intensity));
  return a;
}
function o3dUser(o) { const u = o.userData; if (!u) return null; let out = null; for (const k in u) { const v = u[k]; if (isPrim(v) && (typeof v !== "number" || Number.isFinite(v))) { (out || (out = {}))[k] = v; } } return out; }

// what kind of value a field holds: p plain, v vector, o scene object, s set, b plain data, c container (walked on its own), x nothing for us
function kindOf(v) {
  if (v === undefined) return "x";
  if (isPrim(v)) return "p";
  if (typeof v !== "object") return "x";
  if (v.isObject3D) return "o";
  if (isVec(v)) return "v";
  if (v instanceof Set) { if (v.size > 4000) return "x"; for (const e of v) if (!isPrim(e)) return "x"; return "s"; }
  if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer || v instanceof Map || v instanceof WeakMap || v instanceof WeakSet || v instanceof Promise || v instanceof Date) return "x";
  if (typeof Node !== "undefined" && v instanceof Node) return "x";
  if (typeof AudioNode !== "undefined" && (v instanceof AudioNode || v instanceof AudioParam)) return "x";
  if (typeof BaseAudioContext !== "undefined" && v instanceof BaseAudioContext) return "x";
  if (typeof AudioBuffer !== "undefined" && v instanceof AudioBuffer) return "x";
  const c = v.constructor;
  if (c && THREE_CTORS.has(c)) return "x";
  if (c && SKIP_CTOR.has(c.name)) return "x";
  if (Array.isArray(v)) {
    if (v.length <= 2000 && plain(v, { n: 6000 })) return "b";
    let allPrim = true; for (let i = 0; i < v.length && allPrim; i++) if (!isPrim(v[i])) allPrim = false;
    return allPrim ? "x" : "c";   // a long list of bare numbers is the world's own data
  }
  const p = Object.getPrototypeOf(v);
  if ((p === Object.prototype || p === null) && plain(v, { n: 300 })) return "b";
  return "c";
}
function sigOf(v, k) {
  if (k === "p") return (typeof v === "number" && !Number.isFinite(v)) ? NP + "n" + v : v;
  if (k === "v") return NP + "v" + v.toArray().map((n) => (typeof n === "number" ? r4(n) : n)).join(",");
  if (k === "o") { const u = o3dUser(v); return NP + "o" + o3dArr(v).join(",") + "|" + (u ? JSON.stringify(u) : ""); }
  if (k === "s") return NP + "s" + JSON.stringify([...v].sort());
  if (k === "b") return NP + "b" + JSON.stringify(v);
  return undefined;
}
// boot = the fresh world's signature of the same field. Of a scene object only the parts that CHANGED are written (null = as it
// was built), so an update that moves a thing is not undone by an older save that only hid it.
function encOf(v, k, boot) {
  if (k === "p") return (typeof v === "number" && !Number.isFinite(v)) ? { $n: String(v) } : v;
  if (k === "v") return { $v: v.toArray().map((n) => (typeof n === "number" ? r4(n) : n)) };
  if (k === "o") {
    const a = o3dArr(v), b = typeof boot === "string" && boot.startsWith(NP + "o") ? boot.slice(2).split("|")[0].split(",") : null;
    const e = { $o: b ? a.map((q, i) => (String(q) === b[i] ? null : q)) : a }; const u = o3dUser(v); if (u) e.u = u; return e;
  }
  if (k === "s") return { $s: [...v] };
  if (k === "b") return { $b: JSON.parse(JSON.stringify(v)) };
  return undefined;
}
// the name of a list's entry: where it stands (so a save still finds it after an update adds or drops others), else its number
function posKey(el) {
  if (!el || typeof el !== "object") return null;
  let x = el.x, z = el.z;
  if (typeof x !== "number" || typeof z !== "number") { const p = el.pos || el.position || (el.mesh && el.mesh.position) || (el.body && el.body.position); if (p && typeof p.x === "number" && typeof p.z === "number") { x = p.x; z = p.z; } else return null; }
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  return "@" + Math.round(x * 10) / 10 + "," + Math.round(z * 10) / 10;
}

export class SaveSystem {
  constructor(game) {
    this.g = game; this.nodes = []; this.nodeOf = new WeakMap(); this.elKey = new WeakMap(); this.ready = false;
    this.job = null; this.lastAt = 0; this.every = 60000; this.savedAt = 0; this.fault = null;
    this.live = false;   // true from the moment a game is really being played: the start screen never writes a save
  }

  // ---- the walk, once, on the fresh world
  index() {
    const t0 = performance.now(), g = this.g, nodes = this.nodes = [], nodeOf = this.nodeOf = new WeakMap(), elKey = this.elKey = new WeakMap();
    const queue = [];
    const add = (obj, parent, key) => { const n = { o: obj, p: parent, k: key, f: null, keys: null }; nodeOf.set(obj, n); n.i = nodes.push(n) - 1; queue.push(n); return n; };
    add(g, -1, "");
    for (let qi = 0; qi < queue.length && nodes.length < 600000; qi++) {
      const n = queue[qi], o = n.o, f = n.f = {};
      if (Array.isArray(o)) {
        const used = new Map(), keys = n.keys = new Array(o.length);
        for (let i = 0; i < o.length; i++) {
          const el = o[i]; let key = posKey(el); if (key === null) key = String(i); else { const c = used.get(key) || 0; used.set(key, c + 1); if (c) key += "#" + c; }
          keys[i] = key; if (el && typeof el === "object") elKey.set(el, key);
          this.take(n, f, key, el, add, nodeOf);
        }
      } else {
        const isGame = o === g;
        for (const key of Object.keys(o)) {
          if (key.charCodeAt(0) === 95) continue;   // _private
          if (isGame ? SKIP_GAME.has(key) : SKIP_FIELD.has(key)) continue;
          let v; try { v = o[key]; } catch (e) { continue; }
          this.take(n, f, key, v, add, nodeOf);
        }
      }
    }
    // "hot": the game itself, its direct parts (the stores) and everything of the player: read together, in the autosave's last bite
    this.hot = []; for (const n of nodes) { const p = this.pathOf(n); n.hot = n.p <= 0 || p === "player" || p.startsWith("player/"); if (n.hot) this.hot.push(n); }
    this.ready = true; this.indexMs = Math.round(performance.now() - t0);
    return this.nodes.length;
  }
  take(n, f, key, v, add, nodeOf) {
    const k = kindOf(v);
    if (k === "x") return;
    if (k === "c") { if (!nodeOf.has(v)) add(v, n.i, key); return; }
    f[key] = sigOf(v, k);
  }
  pathOf(n) { if (n.path !== undefined) return n.path; return (n.path = n.p < 0 ? "" : (this.pathOf(this.nodes[n.p]) + "/" + n.k).replace(/^\//, "")); }

  // ---- what changed since the fresh world: one node
  // st (the autosave's bite): a long list is read in pieces, st.j = where it stopped; returns false while the node is not done
  diffNode(n, out, st) {
    const o = n.o, f = n.f; let d = st ? st.d : null;
    const put = (key, v, k) => { const s = sigOf(v, k); if (s !== f[key]) (d || (d = {}))[key] = encOf(v, k, f[key]); };
    if (Array.isArray(o)) {
      const i0 = st ? st.j : 0;
      for (let i = i0; i < o.length; i++) {
        if (st && i > i0 && (i & 31) === 0 && performance.now() > st.end) { st.j = i; st.d = d; return false; }
        const el = o[i]; const k = kindOf(el); if (k === "x" || k === "c") continue;
        const key = (el && typeof el === "object") ? this.elKey.get(el) : (n.keys && i < n.keys.length && /^\d+$/.test(n.keys[i]) ? String(i) : undefined);
        if (key === undefined) continue;
        put(key, el, k);
      }
    } else {
      const isGame = o === this.g;
      for (const key of Object.keys(o)) {
        if (key.charCodeAt(0) === 95) continue;
        if (isGame ? SKIP_GAME.has(key) : SKIP_FIELD.has(key)) continue;
        let v; try { v = o[key]; } catch (e) { continue; }
        const k = kindOf(v);
        if (k === "x" || k === "c") continue;
        put(key, v, k);
      }
    }
    if (d) out[this.pathOf(n)] = d;
    if (st) { st.j = 0; st.d = null; }
    return true;
  }
  // the whole save, in one go (a few tens of ms: only where a hitch cannot be seen)
  capture() {
    const out = {}; for (const n of this.nodes) this.diffNode(n, out);
    return this.wrap(out);
  }
  wrap(d) { const g = this.g; return { mark: MARK, f: FORMAT, v: String(ASSET_V).replace(/\D/g, ""), at: Date.now(), day: g.dayNum, d, x: g.saveExtras ? g.saveExtras() : null }; }

  // ---- writing it away
  // not while dead, grabbed, sliding or seated: those are moments, not places to wake up in
  canSave() { const g = this.g, p = g.player; return this.ready && this.live && g.playing && p && !p.dead && !g.grabbed && !g.sliding && !g.sitting; }
  store(save) {
    try { localStorage.setItem(KEY, JSON.stringify(save)); this.savedAt = save.at; this.fault = null; return true; }
    catch (e) { this.fault = String(e && e.message || e); return false; }
  }
  now() { if (!this.canSave()) return false; this.job = null; this.lastAt = performance.now(); return this.store(this.capture()); }
  // called every frame while playing: once a minute the save is taken in small bites (about 1.5 ms of a frame each). It reads
  // the world's long lists first and you, your pack and the stores last, in one bite, so those always belong together.
  tick(now) {
    if (!this.ready) return;
    if (!this.job) { if (now - this.lastAt < this.every || !this.canSave()) return; this.job = { i: this.nodes.length - 1, out: {}, j: 0, d: null, end: 0, text: null }; }
    if (!this.canSave()) { this.job = null; return; }
    const j = this.job, N = this.nodes; j.end = performance.now() + 1.5;
    if (j.text !== null) {   // the last bite: write it away
      try { localStorage.setItem(KEY, j.text); this.savedAt = Date.now(); this.fault = null; } catch (e) { this.fault = String(e && e.message || e); }
      this.job = null; this.lastAt = now; return;
    }
    while (j.i >= 0) { const n = N[j.i]; if (!n.hot && !this.diffNode(n, j.out, j)) return; j.i--; if ((j.i & 7) === 0 && performance.now() > j.end) return; }
    for (const n of this.hot) this.diffNode(n, j.out);
    j.text = JSON.stringify(this.wrap(j.out));
  }

  // ---- reading it back
  static read() { try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); return SaveSystem.valid(s) ? s : null; } catch (e) { return null; } }
  static valid(s) { return !!(s && s.mark === MARK && s.f === FORMAT && s.d && typeof s.d === "object"); }
  static info() { const s = SaveSystem.read(); return s ? { at: s.at, day: s.day, v: s.v } : null; }
  static erase() { try { localStorage.removeItem(KEY); } catch (e) { /* private mode */ } }
  // lay a save over the fresh world. Returns how many fields it wrote.
  apply(save) {
    if (!this.ready || !SaveSystem.valid(save)) return 0;
    if (this.g.migrateSave) { try { this.migrated = this.g.migrateSave(save); } catch (e) { /* the save is laid on as it is */ } }   /* update 101: a save of an older version, brought to this one (the city moved) */
    const byPath = new Map(); for (const n of this.nodes) byPath.set(this.pathOf(n), n);
    const cross = String(save.v) !== String(ASSET_V).replace(/\D/g, "");   // made by another version of the game
    let wrote = 0; const mig = save._m101 === 1 && !!this.g.migrateO3D;
    for (const path in save.d) {
      const n = byPath.get(path); if (!n) continue;
      const o = n.o, d = save.d[path], isArr = Array.isArray(o);
      for (const key in d) {
        const e = d[key]; let slot = key;
        if (isArr) { if (cross && /^\d+$/.test(key)) continue; slot = n.keys ? n.keys.indexOf(key) : -1; if (slot < 0) continue; }
        else if (key.charCodeAt(0) === 95 || (o === this.g ? SKIP_GAME.has(key) : SKIP_FIELD.has(key))) continue;
        try { if (mig && e && typeof e === "object" && e.$o && !e._m) { e._m = 1; this.g.migrateO3D(o[slot], e.$o); } if (this.setField(o, slot, e)) wrote++; } catch (err) { /* that one field starts fresh */ }
      }
    }
    return wrote;
  }
  setField(o, key, e) {
    const cur = o[key];
    if (e === null || typeof e !== "object") { if (cur !== null && cur !== undefined && typeof cur === "object") return false; o[key] = e; return true; }
    if ("$n" in e) { if (cur !== null && cur !== undefined && typeof cur === "object") return false; o[key] = Number(e.$n); return true; }
    if ("$v" in e) { if (!cur || !isVec(cur)) return false; cur.fromArray(e.$v); return true; }
    if ("$o" in e) {
      if (!cur || !cur.isObject3D) return false; const a = e.$o;
      const P = cur.position, R = cur.rotation, C = cur.scale, has = (i) => a[i] !== null && a[i] !== undefined;
      if (has(0)) cur.visible = !!a[0];
      if (has(1)) P.x = a[1]; if (has(2)) P.y = a[2]; if (has(3)) P.z = a[3];
      if (has(4)) R.x = a[4]; if (has(5)) R.y = a[5]; if (has(6)) R.z = a[6];
      if (has(7)) C.x = a[7]; if (has(8)) C.y = a[8]; if (has(9)) C.z = a[9];
      if (cur.isLight && has(10)) cur.intensity = a[10];
      if (e.u) Object.assign(cur.userData, e.u);
      return true;
    }
    if ("$s" in e) { if (!(cur instanceof Set)) return false; cur.clear(); for (const v of e.$s) cur.add(v); return true; }
    if ("$b" in e) {
      const k = cur === undefined ? "p" : kindOf(cur); if (k !== "p" && k !== "b") return false;
      const v = JSON.parse(JSON.stringify(e.$b));
      if (cur && typeof cur === "object" && Array.isArray(cur) === Array.isArray(v)) {   // same object, new contents
        if (Array.isArray(cur)) { cur.length = 0; for (const q of v) cur.push(q); }
        else { for (const q of Object.keys(cur)) delete cur[q]; Object.assign(cur, v); }
      } else o[key] = v;
      return true;
    }
    return false;
  }

  // ---- the file, to carry a save to another device
  download() {
    if (this.canSave()) this.now();
    const s = SaveSystem.read(); if (!s) return false;
    const blob = new Blob([JSON.stringify(s)], { type: "application/json" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `primal-dread-save-day${s.day || 1}.json`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000); return true;
  }
  static async importFile(file) {
    if (!file || file.size > 8e6) return false;
    let s; try { s = JSON.parse(await file.text()); } catch (e) { return false; }
    if (!SaveSystem.valid(s)) return false;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { return false; }
    return true;
  }
}
