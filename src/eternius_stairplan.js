// update 103: the MOUNTAIN STAIR of Eternius - where it runs and how high every step lies. Pure arithmetic (no three.js):
// eternius_stair.js draws what this lays out, eternius.js walks it.
//
// A stair cut in the rock on the BACK of the mountain (the side away from the castle), in the city's own frame
// (a toward the castle, b to the side):
//   1. from the sand it climbs along the foot of the cliff, close against the rock, to the cliff's top;
//   2. it turns in over the edge and follows the slope up, the way a path does;
//   3. it ends on a ledge of rock - the turquoise portal stands there.
// The heights: never under the rock or the sand below (need), never falling, never steeper than S.slope.
//   need(a, b)  the ground under a point (rock or sand)
//   edgeR(c, s) the mountain's edge along the bearing (c, s)
export function planSummitStair(S, need, edgeR) {
  const D = Math.PI / 180, ds = S.ds || 0.5;
  // ---- the route: along the cliff, then the points inland; corners cut round, then stations every ds ----
  let pts = [];
  for (let t = S.th0; t <= S.th1 + 1e-9; t += 1) { const c = Math.cos(t * D), s = Math.sin(t * D), r = edgeR(c, s) + S.off; pts.push([r * c, r * s]); }
  for (const [r, t] of S.inland) pts.push([r * Math.cos(t * D), r * Math.sin(t * D)]);
  for (let k = 0; k < 3; k++) { const q = [pts[0]]; for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], n = pts[i + 1]; q.push([p[0] * 0.75 + n[0] * 0.25, p[1] * 0.75 + n[1] * 0.25], [p[0] * 0.25 + n[0] * 0.75, p[1] * 0.25 + n[1] * 0.75]); } q.push(pts[pts.length - 1]); pts = q; }
  let A = [], B = [];
  { let carry = 0; A.push(pts[0][0]); B.push(pts[0][1]);
    for (let i = 0; i < pts.length - 1; i++) { const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], L = Math.hypot(dx, dy); if (L < 1e-9) continue;
      let t = ds - carry; while (t <= L) { A.push(pts[i][0] + dx * t / L); B.push(pts[i][1] + dy * t / L); t += ds; } carry = L - (t - ds); } }
  let n = A.length;
  const tang = () => { const TA = new Array(n), TB = new Array(n); for (let i = 0; i < n; i++) { const j = Math.min(n - 1, i + 1), k = Math.max(0, i - 1), dx = A[j] - A[k], dy = B[j] - B[k], L = Math.hypot(dx, dy) || 1; TA[i] = dx / L; TB[i] = dy / L; } return [TA, TB]; };
  let [TA, TB] = tang();
  const wob = (s) => 0.6 * Math.sin(s * 0.21) + 0.4 * Math.sin(s * 0.057 + 1.3);
  let HW = A.map((_, i) => S.hw + S.hwVar * wob(i * ds));
  // is the point outside the mountain's edge (on the sand, against the cliff)?
  const outside = (a, b) => { const r = Math.hypot(a, b) || 1; return r > edgeR(a / r, b / r) + 0.2; };
  let OUT = A.map((a, i) => outside(a, B[i]));
  // ---- what each station must clear: the ground across its width (against the cliff only the sand's side counts) ----
  const nd = new Array(n);
  for (let i = 0; i < n; i++) { let m = -1e9; for (const f of [-1, -0.5, 0, 0.5, 1]) { const o = f * (HW[i] + 0.4), a = A[i] - TB[i] * o, b = B[i] + TA[i] * o; if (OUT[i] && f !== 0 && !outside(a, b)) continue; m = Math.max(m, need(a, b)); } nd[i] = m + S.lift; }
  // the ledge at the end: level, as high as the rock under it (less S.ledgeSink: its uphill side lies a little in the rock)
  const La = S.ledge.r * Math.cos(S.ledge.th * D), Lb = S.ledge.r * Math.sin(S.ledge.th * D), LR = S.ledge.R;
  { let m = need(La, Lb); for (let k = 0; k < 24; k++) for (const f of [0.35, 0.7, 1]) { const t = k / 24 * Math.PI * 2; m = Math.max(m, need(La + Math.cos(t) * LR * f, Lb + Math.sin(t) * LR * f)); } nd[n - 1] = Math.max(nd[n - 1], m - (S.ledgeSink || 0)); }
  // ---- the heights: back from the top no steeper than S.slope, then never falling ----
  let Y = nd.slice();
  for (let i = n - 2; i >= 0; i--) Y[i] = Math.max(Y[i], Y[i + 1] - S.slope * ds);
  let i0 = 0; for (let i = 0; i < n; i++) if (OUT[i] && Y[i] <= nd[i] + 1e-6) i0 = i;   // the foot: the last station that still lies on the sand
  A = A.slice(i0); B = B.slice(i0); HW = HW.slice(i0); OUT = OUT.slice(i0); Y = Y.slice(i0); n = A.length; [TA, TB] = tang();
  for (let i = 1; i < n; i++) Y[i] = Math.max(Y[i], Y[i - 1]);
  Y[0] -= S.lift;
  const Sarr = A.map((_, i) => i * ds), y0 = Y[0], rise = S.rise;
  const deckY = y0 + rise * Math.ceil((Y[n - 1] - y0) / rise - 1e-6);
  // which side is the mountain's (the other one looks out over the drop)
  const IN = A.map((a, i) => (-TB[i] * a + TA[i] * B[i] < 0 ? 1 : -1));   // +1: the left of the way up is toward the mountain's heart
  // the walker's grid: every station by its cell
  const cell = 8, grid = new Map();
  for (let i = 0; i < n; i++) { const k = Math.floor(A[i] / cell) * 4096 + Math.floor(B[i] / cell); let arr = grid.get(k); if (!arr) grid.set(k, arr = []); arr.push(i); }
  let maxR = Math.hypot(La, Lb) + LR + 2, minR = Math.hypot(La, Lb) - LR - 2; for (let i = 0; i < n; i++) { const r = Math.hypot(A[i], B[i]); maxR = Math.max(maxR, r + HW[i] + 2); minR = Math.min(minR, r - HW[i] - 2); }
  const plan = { n, A, B, HW, TA, TB, OUT, IN, S: Sarr, Y, y0, len: Sarr[n - 1], maxR2: maxR * maxR, minR2: minR * minR, deckY, rise, ledge: { a: La, b: Lb, R: LR, walk: LR - 1.5 } };
  plan.yAt = (i, s) => { const j = s >= Sarr[i] ? Math.min(n - 1, i + 1) : Math.max(0, i - 1); if (j === i) return Y[i]; const u = Math.max(0, Math.min(1, (s - Sarr[i]) / (Sarr[j] - Sarr[i]))); return Y[i] + (Y[j] - Y[i]) * u; };
  plan.tread = (yc) => Math.min(deckY, y0 + rise * Math.ceil((yc - y0) / rise - 1e-6));
  plan.onLedge = (a, b, pad = 0) => (a - La) * (a - La) + (b - Lb) * (b - Lb) <= (plan.ledge.walk + pad) * (plan.ledge.walk + pad);
  // the ground candidates at local (a, b): the ledge, and the tread of the stair under you
  plan.cands = (a, b, out) => {
    const r2 = a * a + b * b; if (r2 > plan.maxR2 || r2 < plan.minR2) return;
    if (plan.onLedge(a, b)) out.push(deckY);
    const ca = Math.floor(a / cell), cb = Math.floor(b / cell); let best = -1, bd = 1e18;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const arr = grid.get((ca + i) * 4096 + cb + j); if (!arr) continue; for (const k of arr) { const d = (a - A[k]) * (a - A[k]) + (b - B[k]) * (b - B[k]); if (d < bd) { bd = d; best = k; } } }
    if (best < 0) return;
    const da = a - A[best], db = b - B[best], along = da * TA[best] + db * TB[best], lat = -da * TB[best] + db * TA[best];
    if (Math.abs(lat) > HW[best] + 0.1 + (OUT[best] && lat * IN[best] > 0 ? S.inExt - 0.4 : 0)) return;   // against the cliff the slab runs on to the rock: no gap to fall in
    const s = Sarr[best] + along; if (s < -0.3 || s > Sarr[n - 1] + 0.6) return;
    out.push(plan.tread(plan.yAt(best, Math.max(0, Math.min(Sarr[n - 1], s)))));
  };
  return plan;
}
