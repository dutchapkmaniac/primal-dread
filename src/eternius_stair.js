// update 103: the MOUNTAIN STAIR of Eternius and the ledge the turquoise portal stands on.
// Steps cut in the mountain's own rock, on the back of the mountain (away from the castle): up along the foot of the
// cliff, over its edge, and on up the slope to a ledge. No masonry, no rails, no lamps - worn rock, a rough kerb of
// stones where the drop is deep. eternius_stairplan.js lays the route out; this file draws it (two meshes: the worn
// treads, the rock under and beside them) and sets what you cannot walk through.
import * as THREE from "three";
import { E, cityWorld } from "./eternius_frame.js?v=105";
import { planSummitStair } from "./eternius_stairplan.js?v=105";

export function buildSummitStair(city, grp) {
  const C = E(), S = C.summit, g = city.g, w = g.world, A = g.assets;
  if (!S || !city.mountainMesh || !city.mountainGrid) return null;
  // ---- the DRAWN rock under (a, b): the mountain mesh's own triangles (the ground function is smoother than the mesh) ----
  const NT = city.mountainGrid.NT, NR = city.mountainGrid.NR, pos = city.mountainMesh.geometry.attributes.position, TWO = Math.PI * 2;
  const V = (i, j) => { const k = i * (NT + 1) + j; return [pos.getZ(k), pos.getX(k), pos.getY(k)]; };
  const bary = (p, q, s, a, b) => { const d = (q[1] - s[1]) * (p[0] - s[0]) + (s[0] - q[0]) * (p[1] - s[1]); if (Math.abs(d) < 1e-9) return null;
    const u = ((q[1] - s[1]) * (a - s[0]) + (s[0] - q[0]) * (b - s[1])) / d, v = ((s[1] - p[1]) * (a - s[0]) + (p[0] - s[0]) * (b - s[1])) / d, x = 1 - u - v;
    return u >= -1e-6 && v >= -1e-6 && x >= -1e-6 ? u * p[2] + v * q[2] + x * s[2] : null; };
  const rockH = (a, b) => {
    const r = Math.hypot(a, b); let th = Math.atan2(b, a); if (th < 0) th += TWO;
    const j0 = Math.min(NT - 1, Math.floor(th / TWO * NT)), Re = city.edgeR(Math.cos(th), Math.sin(th)), ie = Math.floor(NR * Math.pow(Math.min(1, r / Re), 1 / 0.72));
    let best = null;
    for (let j = j0 - 1; j <= j0 + 1; j++) { const jj = (j + NT) % NT;
      for (let i = Math.max(0, ie - 3); i <= Math.min(NR - 1, ie + 3); i++) {
        const p0 = V(i, jj), p1 = V(i, jj + 1), p2 = V(i + 1, jj), p3 = V(i + 1, jj + 1);
        const h1 = bary(p0, p2, p1, a, b), h2 = bary(p1, p2, p3, a, b);
        if (h1 !== null && (best === null || h1 > best)) best = h1;
        if (h2 !== null && (best === null || h2 > best)) best = h2; } }
    return best === null ? 0 : best;
  };
  const need = (a, b) => { const [x, z] = cityWorld(a, b); let h = Math.max(rockH(a, b), city.mountainH(x, z)); if (Math.hypot(a, b) > C.mountainR - 14) h = Math.max(h, w.desert.duneH(x, z)); return h; };
  const P = planSummitStair(S, need, (c, s) => city.edgeR(c, s));
  city.summit = P;

  // ---- geometry ----
  const top = { p: [], u: [] }, rock = { p: [], u: [] };
  const L = (a, b, y) => [b, y, a];   // the city's group: local x = b, local z = a
  const uvOf = (p) => [p[0] / 16 + p[1] / 40, p[2] / 16 + p[1] / 11];   // the mountain's own mapping: the stair's rock runs on from the mountain's
  const quad = (G, p0, p1, p2, p3) => { G.p.push(...p0, ...p1, ...p2, ...p0, ...p2, ...p3); const f = G === top ? (p) => [p[0] / 5, p[2] / 5] : uvOf; G.u.push(...f(p0), ...f(p1), ...f(p2), ...f(p0), ...f(p2), ...f(p3)); };
  const tri = (G, p0, p1, p2) => { G.p.push(...p0, ...p1, ...p2); const f = G === top ? (p) => [p[0] / 5, p[2] / 5] : uvOf; G.u.push(...f(p0), ...f(p1), ...f(p2)); };
  const n = P.n, Sa = P.S, hash = (k) => { const v = Math.sin(k * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
  // a cross-section anywhere along the stair
  let ptr = 0;
  const X = (s) => { while (ptr < n - 2 && Sa[ptr + 1] < s) ptr++; while (ptr > 0 && Sa[ptr] > s) ptr--; const i = ptr, j = i + 1, u = Math.max(0, Math.min(1, (s - Sa[i]) / (Sa[j] - Sa[i])));
    const ta = P.TA[i] + (P.TA[j] - P.TA[i]) * u, tb = P.TB[i] + (P.TB[j] - P.TB[i]) * u, l = Math.hypot(ta, tb) || 1;
    return { i, a: P.A[i] + (P.A[j] - P.A[i]) * u, b: P.B[i] + (P.B[j] - P.B[i]) * u, ta: ta / l, tb: tb / l, hw: P.HW[i] + (P.HW[j] - P.HW[i]) * u, y: P.Y[i] + (P.Y[j] - P.Y[i]) * u, out: P.OUT[i] && P.OUT[j], inn: P.IN[i] }; };
  const ab = (x, o) => [x.a - x.tb * o, x.b + x.ta * o];   // o metres to the left of the way up
  const at = (x, o, y) => { const [a, b] = ab(x, o); return L(a, b, y); };

  // every step: one slab of rock between two risers, a little wider or narrower than its neighbours
  const cuts = [];
  for (let i = 0; i < n; i++) cuts.push(Sa[i]);
  for (let i = 0; i < n - 1; i++) { const y1 = P.Y[i], y2 = P.Y[i + 1]; if (y2 - y1 < 1e-9) continue;
    for (let k = Math.ceil((y1 - P.y0) / S.rise + 1e-9); P.y0 + k * S.rise < y2 - 1e-9; k++) cuts.push(Sa[i] + (P.y0 + k * S.rise - y1) / (y2 - y1) * (Sa[i + 1] - Sa[i])); }
  cuts.sort((x, y) => x - y);
  const kerbs = [];   // [a, b, y, free] where a kerb stone stands (for the colliders)
  let qPrev = P.y0, wPrev = null, topL = null, topR = null;
  for (let c = 0; c < cuts.length - 1; c++) {
    const s1 = cuts[c], s2 = cuts[c + 1]; if (s2 - s1 < 1e-5) continue;
    const x1 = X(s1), xm = X((s1 + s2) / 2), q = P.tread(xm.y), k = Math.round((q - P.y0) / S.rise), x2 = X(s2);
    const jl = (hash(k) - 0.5) * 0.7, jr = (hash(k + 71) - 0.5) * 0.7;
    // the widths to the left and to the right; against the cliff the slab runs on into the rock
    const wl = (x) => x.hw + jl + (x.out && x.inn > 0 ? S.inExt : 0), wr = (x) => x.hw + jr + (x.out && x.inn < 0 ? S.inExt : 0);
    const l1 = wl(x1), r1 = wr(x1), l2 = wl(x2), r2 = wr(x2);
    if (q > qPrev + 1e-6) { const lw = Math.max(l1, wPrev ? wPrev[0] : 0), rw = Math.max(r1, wPrev ? wPrev[1] : 0); quad(rock, at(x1, lw, qPrev), at(x1, -rw, qPrev), at(x1, -rw, q), at(x1, lw, q)); }   // the riser
    quad(top, at(x1, l1, q), at(x1, -r1, q), at(x2, -r2, q), at(x2, l2, q));
    // both sides: the rock under the slab, leaning out a little; a kerb stone on top where the drop is deep
    for (const sg of [1, -1]) {
      const o1 = sg > 0 ? l1 : -r1, o2 = sg > 0 ? l2 : -r2, e1 = ab(x1, o1), e2 = ab(x2, o2);
      const inner = xm.out && sg * xm.inn > 0;
      if (inner) { quad(rock, at(x1, o1, q - 9), at(x2, o2, q - 9), at(x2, o2, q), at(x1, o1, q)); continue; }   // hidden in the cliff
      /* the foot of the rock under the slab: one point per place along the stair, shared by the slabs on both sides of it (no slits) */
      const foot = (x) => { const ob = sg * (x.hw + 0.36), e = ab(x, ob), f = ab(x, ob + sg * 1.2), gr = Math.min(need(e[0], e[1]), need(f[0], f[1])); return [gr, at(x, ob + sg * Math.min(6, Math.max(0, x.y - gr) * S.batter), gr - 1.5)]; };
      const [g1, b1] = foot(x1), [g2, b2] = foot(x2), drop = q - Math.min(g1, g2);
      const kerb = drop > S.kerbDrop, kh = kerb ? 0.45 + 0.4 * hash(k + sg * 13) : 0, t1 = at(x1, o1, q + kh), t2 = at(x2, o2, q + kh);
      quad(rock, b1, b2, t2, t1);
      { const pt = sg > 0 ? topL : topR; if (pt) tri(rock, pt, t1, b1); if (sg > 0) topL = t2; else topR = t2; }
      if (kerb) { const t = 0.6, i1 = o1 - sg * t, i2 = o2 - sg * t;
        quad(rock, at(x1, i1, q), at(x2, i2, q), at(x2, i2, q + kh), at(x1, i1, q + kh));
        quad(rock, at(x1, i1, q + kh), at(x2, i2, q + kh), at(x2, o2, q + kh), at(x1, o1, q + kh));
        quad(rock, at(x1, o1, q), at(x1, i1, q), at(x1, i1, q + kh), at(x1, o1, q + kh)); quad(rock, at(x2, o2, q), at(x2, i2, q), at(x2, i2, q + kh), at(x2, o2, q + kh));
        const m = ab(xm, (o1 + o2) / 2 - sg * 0.3); kerbs.push([m[0], m[1], q, xm.out, Math.hypot(e2[0] - e1[0], e2[1] - e1[1])]); }
    }
    qPrev = q; wPrev = [l2, r2];
  }

  // ---- the ledge: a shelf of rock with a ragged edge, level with the last step ----
  const Lg = P.ledge, Y = P.deckY, NL = 30, ring = [];
  for (let k = 0; k < NL; k++) { const t = k / NL * TWO, r = Lg.R + 0.8 * Math.sin(3 * t + 1) + 0.45 * Math.sin(7 * t + 0.4); ring.push([Lg.a + Math.cos(t) * r, Lg.b + Math.sin(t) * r, t]); }
  const xe = X(Sa[n - 1]), arr = Math.atan2(xe.b - Lg.b, xe.a - Lg.a);   // the bearing (from the ledge's middle) the stair arrives from
  for (let k = 0; k < NL; k++) {
    const p = ring[k], q = ring[(k + 1) % NL], c = L(Lg.a, Lg.b, Y), p1 = L(p[0], p[1], Y), p2 = L(q[0], q[1], Y);
    tri(top, c, p1, p2);
    const out1 = [p[0] - Lg.a, p[1] - Lg.b], out2 = [q[0] - Lg.a, q[1] - Lg.b], n1 = Math.hypot(...out1), n2 = Math.hypot(...out2);
    const g1 = need(p[0] + out1[0] / n1 * 1.2, p[1] + out1[1] / n1 * 1.2), g2 = need(q[0] + out2[0] / n2 * 1.2, q[1] + out2[1] / n2 * 1.2);
    const lb = S.ledgeBatter || S.batter, le1 = Math.min(9, Math.max(0, Y - g1) * lb * (0.75 + 0.5 * hash(k * 3 + 1))), le2 = Math.min(9, Math.max(0, Y - g2) * lb * (0.75 + 0.5 * hash(((k + 1) % NL) * 3 + 1)));
    let dA = Math.abs(p[2] + Math.PI / NL - arr); if (dA > Math.PI) dA = TWO - dA;
    const kerb = Y - Math.min(g1, g2) > S.kerbDrop && dA * Lg.R > xe.hw + 1.6, kh = kerb ? 0.45 + 0.4 * hash(k * 7 + 3) : 0;
    quad(rock, L(p[0] + out1[0] / n1 * le1, p[1] + out1[1] / n1 * le1, g1 - 1.5), L(q[0] + out2[0] / n2 * le2, q[1] + out2[1] / n2 * le2, g2 - 1.5), L(q[0], q[1], Y + kh), L(p[0], p[1], Y + kh));
    if (kerb) { const s1 = 1 - 0.6 / n1, s2 = 1 - 0.6 / n2, i1 = [Lg.a + out1[0] * s1, Lg.b + out1[1] * s1], i2 = [Lg.a + out2[0] * s2, Lg.b + out2[1] * s2];
      quad(rock, L(i1[0], i1[1], Y), L(i2[0], i2[1], Y), L(i2[0], i2[1], Y + kh), L(i1[0], i1[1], Y + kh));
      quad(rock, L(i1[0], i1[1], Y + kh), L(i2[0], i2[1], Y + kh), L(q[0], q[1], Y + kh), L(p[0], p[1], Y + kh));
      quad(rock, L(p[0], p[1], Y), L(i1[0], i1[1], Y), L(i1[0], i1[1], Y + kh), L(p[0], p[1], Y + kh)); quad(rock, L(q[0], q[1], Y), L(i2[0], i2[1], Y), L(i2[0], i2[1], Y + kh), L(q[0], q[1], Y + kh));
      kerbs.push([(i1[0] + i2[0]) / 2 + (out1[0] / n1) * 0.3, (i1[1] + i2[1]) / 2 + (out1[1] / n1) * 0.3, Y, false, Math.hypot(q[0] - p[0], q[1] - p[1])]); }
  }

  const mesh = (G, mat) => { const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(G.p, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(G.u, 2)); geo.computeVertexNormals(); const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; grp.add(m); return m; };
  const tex = A.tex.t_mountain ? "t_mountain" : "t_cavern";
  const rm = w.mat(tex, 1, 1, 0x7a5a3c); rm.side = THREE.DoubleSide;
  const tm = w.mat(tex, 1, 1, 0x9a7c58); tm.side = THREE.DoubleSide; tm.emissive = new THREE.Color(0x9c8468); tm.emissiveIntensity = 0.11;   // the treads: the same rock, worn pale by feet
  city.summitMeshes = [mesh(top, tm), mesh(rock, rm)];

  // ---- what you cannot walk through: the kerb stones ----
  for (const [a, b, y, free, len] of kerbs) { const [x, z] = cityWorld(a, b); w.addTree(x, z, Math.max(0.45, len / 2 + 0.1), "city", free ? -6 : y - 2, y + 3.6); }

  // where the turquoise portal stands: on the ledge, a little toward the mountain, its face turned to whoever comes up
  const pa = Lg.a - Math.cos(arr) * 1.6, pb = Lg.b - Math.sin(arr) * 1.6, [px, pz] = cityWorld(pa, pb), [qx, qz] = cityWorld(pa + Math.cos(arr), pb + Math.sin(arr));
  city.summitPortal = { x: px, z: pz, y: Y, yaw: Math.atan2(qx - px, qz - pz) };
  return P;
}
