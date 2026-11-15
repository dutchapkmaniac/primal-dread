// update 91: bones made in code - long bones with knuckled ends, heaps of them, lashings. Used where a scan is too
// heavy or too coarse: the dungeon's bone heaps, the bone bridge's deck and rails, the Bone Mentor's wall.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// a long bone along +Y, centred: a waisted shaft and two knuckles at each end
export function boneGeo(L, r, seg = 7) {
  const parts = [];
  const shaft = new THREE.CylinderGeometry(r, r, L * 0.84, seg, 4);
  const P = shaft.attributes.position; for (let i = 0; i < P.count; i++) { const t = P.getY(i) / (L * 0.42), k = 0.72 + 0.28 * t * t; P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); }
  parts.push(shaft);
  for (const s of [-1, 1]) for (const o of [-1, 1]) { const k = new THREE.SphereGeometry(r * 1.3, seg, 5); k.scale(1, 0.8, 1.05); k.translate(o * r * 0.7, s * L * 0.44, 0); parts.push(k); }
  const g = mergeGeometries(parts.map((q) => q.index ? q.toNonIndexed() : q), false); g.computeVertexNormals(); return g;
}
// a rib: a flattened, tapering bow from (0,0,0) rising to height H and coming down at x = span
export function ribGeo(span, H, r, seg = 14) {
  const pts = []; for (let i = 0; i <= seg; i++) { const t = i / seg, a = Math.PI * t; pts.push(new THREE.Vector3(span / 2 - Math.cos(a) * span / 2, Math.sin(a) * H, 0)); }
  const curve = new THREE.CatmullRomCurve3(pts); const g = new THREE.TubeGeometry(curve, seg * 2, r, 6, false);
  const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getZ(i) * 1.7);   // flat, like a rib
  g.computeVertexNormals(); return g;
}
// merge [geometry, Matrix4] pairs into one geometry (non-indexed)
export function mergeAt(items) {
  const out = items.map(([g, m]) => { const c = (g.index ? g.toNonIndexed() : g.clone()); c.applyMatrix4(m); return c; });
  const g = mergeGeometries(out, false); g.computeVertexNormals(); return g;
}
// a vertebra, its body along +Z, centred: the drum, the tall spine on its back, a wing either side
export function vertebraGeo(r, seg = 8) {
  const parts = [];
  const body = new THREE.CylinderGeometry(r, r, r * 1.5, seg, 2); { const P = body.attributes.position; for (let i = 0; i < P.count; i++) { const k = 1 - 0.16 * (1 - Math.pow(Math.abs(P.getY(i)) / (r * 0.75), 2)); P.setX(i, P.getX(i) * k); P.setZ(i, P.getZ(i) * k); } }
  body.rotateX(Math.PI / 2); parts.push(body);
  const sp = new THREE.CylinderGeometry(r * 0.2, r * 0.46, r * 2.3, 6); sp.scale(0.5, 1, 1.5); sp.rotateX(-0.22); sp.translate(0, r * 1.75, -r * 0.2); parts.push(sp);
  for (const s of [-1, 1]) { const tp = new THREE.CylinderGeometry(r * 0.15, r * 0.4, r * 1.9, 6); tp.scale(1.3, 1, 0.6); tp.rotateZ(-s * 1.25); tp.translate(s * r * 1.55, r * 0.45, 0); parts.push(tp); }
  const g = mergeGeometries(parts.map((q) => q.index ? q.toNonIndexed() : q), false); g.computeVertexNormals(); return g;
}
// a chain of vertebrae along a curve through pts ([x, y, z]), the radius running from r0 to r1; one merged geometry
export function spineChain(pts, r0, r1, gap = 1.75) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]))), L = curve.getLength(), items = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(), Y = new THREE.Vector3(), B3 = new THREE.Matrix4();
  for (let s = 0; s < L;) { const u = s / L, r = r0 + (r1 - r0) * u, p = curve.getPointAt(u), t = curve.getTangentAt(u).normalize(); X.crossVectors(up, t); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); Y.crossVectors(t, X).normalize(); B3.makeBasis(X, Y, t); q.setFromRotationMatrix(B3); items.push([vertebraGeo(r), m.clone().compose(p, q, one)]); s += r * gap; }
  return mergeAt(items);
}
// a heap: n bones lying across each other on the ground round the origin, within radius R
export function boneHeap(n, R, rng, len = [0.7, 1.5], rad = 0.07) {
  const items = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const L = len[0] + rng() * (len[1] - len[0]), r = rad * (0.8 + rng() * 0.6), a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * R, layer = d < R * 0.5 ? rng() * 0.45 : rng() * 0.12;
    e.set(Math.PI / 2 + (rng() - 0.5) * 0.5, rng() * Math.PI * 2, (rng() - 0.5) * 0.5, "YXZ"); q.setFromEuler(e); p.set(Math.cos(a) * d, r * 1.2 + layer, Math.sin(a) * d);
    items.push([boneGeo(L, r, 6), m.clone().compose(p, q, s)]);
  }
  return mergeAt(items);
}
