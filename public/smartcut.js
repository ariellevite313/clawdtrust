// Détourage « intelligent », entièrement dans le navigateur (rien n'est envoyé), sans modèle d'IA :
// 1. Modèles de couleurs du sujet et du fond (mélanges de gaussiennes), appris sur l'image elle-même.
// 2. Coupe de graphe : la frontière passe là où sujet et fond se séparent le mieux (méthode « GrabCut »),
//    répétée en réapprenant les couleurs, puis une 2e passe fine sur la bande du contour, en pleine résolution.
// 3. Ombre portée collée au sujet retirée, bords adoucis en suivant l'image, couleur du fond retirée des bords.

/* ---------- Flot maximum (algorithme de Boykov-Kolmogorov) sur un graphe creux ---------- */
const TERMINAL = -2, ORPHAN = -3, NONE = -1;
export class Graph {
  constructor(nNodes, nArcsMax) {
    this.n = nNodes;
    this.first = new Int32Array(nNodes).fill(-1);
    this.tr = new Float64Array(nNodes);
    this.head = new Int32Array(nArcsMax); this.next = new Int32Array(nArcsMax); this.cap = new Float64Array(nArcsMax);
    this.na = 0;
  }
  addT(i, toSource, toSink) { this.tr[i] += toSource - toSink; }
  addE(i, j, c, rc) {
    const a = this.na, b = a + 1; this.na += 2;
    this.head[a] = j; this.cap[a] = c; this.next[a] = this.first[i]; this.first[i] = a;
    this.head[b] = i; this.cap[b] = rc; this.next[b] = this.first[j]; this.first[j] = b;
  }
  maxflow() {
    const { n, first, tr, head, next, cap } = this;
    const parent = new Int32Array(n).fill(NONE), sink = new Uint8Array(n), TS = new Int32Array(n), DIST = new Int32Array(n);
    const qa = new Int32Array(n + 1), inQ = new Uint8Array(n); let qh = 0, qt = 0, qn = 0;
    const push = i => { if (!inQ[i]) { inQ[i] = 1; qa[qt] = i; qt = (qt + 1) % (n + 1); qn++; } };
    const pop = () => { const i = qa[qh]; qh = (qh + 1) % (n + 1); qn--; inQ[i] = 0; return i; };
    let orph = [], time = 0, flow = 0;
    for (let i = 0; i < n; i++) if (tr[i] !== 0) { sink[i] = tr[i] < 0 ? 1 : 0; parent[i] = TERMINAL; TS[i] = 0; DIST[i] = 1; push(i); }
    let cur = -1;
    for (;;) {
      // 1. Croissance des arbres
      let i = cur, a = -1;
      if (i >= 0 && parent[i] === NONE) i = -1;
      while (a < 0) {
        if (i < 0) { if (!qn) return { flow, parent, sink }; i = pop(); if (parent[i] === NONE) { i = -1; continue; } }
        if (!sink[i]) {
          for (let e = first[i]; e >= 0; e = next[e]) if (cap[e] > 0) {
            const j = head[e];
            if (parent[j] === NONE) { sink[j] = 0; parent[j] = e ^ 1; TS[j] = TS[i]; DIST[j] = DIST[i] + 1; push(j); }
            else if (sink[j]) { a = e; break; }
            else if (TS[j] <= TS[i] && DIST[j] > DIST[i]) { parent[j] = e ^ 1; TS[j] = TS[i]; DIST[j] = DIST[i] + 1; }
          }
        } else {
          for (let e = first[i]; e >= 0; e = next[e]) if (cap[e ^ 1] > 0) {
            const j = head[e];
            if (parent[j] === NONE) { sink[j] = 1; parent[j] = e ^ 1; TS[j] = TS[i]; DIST[j] = DIST[i] + 1; push(j); }
            else if (!sink[j]) { a = e ^ 1; break; }
            else if (TS[j] <= TS[i] && DIST[j] > DIST[i]) { parent[j] = e ^ 1; TS[j] = TS[i]; DIST[j] = DIST[i] + 1; }
          }
        }
        if (a < 0) i = -1;
      }
      cur = i; time++;
      // 2. Augmentation le long du chemin trouvé (a : arc du côté source vers le côté puits)
      let b = cap[a];
      for (let k = head[a ^ 1]; ; ) { const p = parent[k]; if (p === TERMINAL) { b = Math.min(b, tr[k]); break; } b = Math.min(b, cap[p ^ 1]); k = head[p]; }
      for (let k = head[a]; ; ) { const p = parent[k]; if (p === TERMINAL) { b = Math.min(b, -tr[k]); break; } b = Math.min(b, cap[p]); k = head[p]; }
      cap[a ^ 1] += b; cap[a] -= b;
      for (let k = head[a ^ 1]; ; ) {
        const p = parent[k];
        if (p === TERMINAL) { tr[k] -= b; if (!tr[k]) { parent[k] = ORPHAN; orph.push(k); } break; }
        cap[p] += b; cap[p ^ 1] -= b; if (!cap[p ^ 1]) { parent[k] = ORPHAN; orph.push(k); }
        k = head[p];
      }
      for (let k = head[a]; ; ) {
        const p = parent[k];
        if (p === TERMINAL) { tr[k] += b; if (!tr[k]) { parent[k] = ORPHAN; orph.push(k); } break; }
        cap[p ^ 1] += b; cap[p] -= b; if (!cap[p]) { parent[k] = ORPHAN; orph.push(k); }
        k = head[p];
      }
      flow += b;
      // 3. Adoption des orphelins
      while (orph.length) {
        const list = orph; orph = [];
        for (let oi = 0; oi < list.length; oi++) {
          const i2 = list[oi];
          const isS = sink[i2];
          let best = -1, dmin = 1e9;
          for (let e = first[i2]; e >= 0; e = next[e]) {
            if (isS ? !cap[e] : !cap[e ^ 1]) continue;
            let j = head[e];
            if (sink[j] !== isS || parent[j] === NONE) continue;
            let d = 0, ok = false;
            for (let k = j; ; ) {
              if (TS[k] === time) { d += DIST[k]; ok = true; break; }
              const p = parent[k]; d++;
              if (p === TERMINAL) { TS[k] = time; DIST[k] = 1; ok = true; break; }
              if (p === ORPHAN || p === NONE) { d = 1e9; break; }
              k = head[p];
            }
            if (ok && d < 1e9) {
              if (d < dmin) { best = e; dmin = d; }
              for (let k = j; TS[k] !== time; k = head[parent[k]]) { TS[k] = time; DIST[k] = d; d--; }
            }
          }
          if (best >= 0) { parent[i2] = best; TS[i2] = time; DIST[i2] = dmin + 1; continue; }
          parent[i2] = NONE;
          for (let e = first[i2]; e >= 0; e = next[e]) {
            const j = head[e];
            if (sink[j] !== isS || parent[j] === NONE) continue;
            if (isS ? cap[e] : cap[e ^ 1]) push(j);
            const p = parent[j];
            if (p !== TERMINAL && p !== ORPHAN && p >= 0 && head[p] === i2) { parent[j] = ORPHAN; orph.push(j); }
          }
        }
      }
    }
  }
}

/* ---------- Mélange de gaussiennes en couleur (RVB) ---------- */
function gmmFit(data, idx, K = 5) {
  const m = idx.length;
  if (m < K * 4) K = Math.max(1, Math.floor(m / 4));
  const step = Math.max(1, Math.floor(m / 20000)), S = [];
  for (let t = 0; t < m; t += step) S.push(idx[t]);
  // k-moyennes, départ « le plus éloigné »
  const C = [[data[S[0] * 3], data[S[0] * 3 + 1], data[S[0] * 3 + 2]]];
  while (C.length < K) {
    let bi = S[0], bd = -1;
    for (const p of S) { let md = 1e18; for (const c of C) { const d = (data[p * 3] - c[0]) ** 2 + (data[p * 3 + 1] - c[1]) ** 2 + (data[p * 3 + 2] - c[2]) ** 2; if (d < md) md = d; } if (md > bd) { bd = md; bi = p; } }
    C.push([data[bi * 3], data[bi * 3 + 1], data[bi * 3 + 2]]);
  }
  const lab = new Uint8Array(S.length);
  for (let it = 0; it < 6; it++) {
    const acc = C.map(() => [0, 0, 0, 0]);
    S.forEach((p, s) => { let bk = 0, bd = 1e18; C.forEach((c, k) => { const d = (data[p * 3] - c[0]) ** 2 + (data[p * 3 + 1] - c[1]) ** 2 + (data[p * 3 + 2] - c[2]) ** 2; if (d < bd) { bd = d; bk = k; } }); lab[s] = bk; const a = acc[bk]; a[0] += data[p * 3]; a[1] += data[p * 3 + 1]; a[2] += data[p * 3 + 2]; a[3]++; });
    acc.forEach((a, k) => { if (a[3]) C[k] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; });
  }
  return gmmLearn(data, S, lab, K);
}
function gmmLearn(data, S, lab, K) {
  const comps = [];
  for (let k = 0; k < K; k++) {
    let n = 0; const mu = [0, 0, 0], cv = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let s = 0; s < S.length; s++) if (lab[s] === k) { const p = S[s]; n++; for (let a = 0; a < 3; a++) mu[a] += data[p * 3 + a]; }
    if (!n) continue;
    for (let a = 0; a < 3; a++) mu[a] /= n;
    for (let s = 0; s < S.length; s++) if (lab[s] === k) { const p = S[s]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) cv[a * 3 + b] += (data[p * 3 + a] - mu[a]) * (data[p * 3 + b] - mu[b]); }
    for (let t = 0; t < 9; t++) cv[t] /= n;
    for (let a = 0; a < 3; a++) cv[a * 4] += 4; // régularisation
    const [a0, a1, a2, b0, b1, b2, c0, c1, c2] = cv;
    const det = a0 * (b1 * c2 - b2 * c1) - a1 * (b0 * c2 - b2 * c0) + a2 * (b0 * c1 - b1 * c0);
    const inv = [(b1 * c2 - b2 * c1) / det, (a2 * c1 - a1 * c2) / det, (a1 * b2 - a2 * b1) / det, (b2 * c0 - b0 * c2) / det, (a0 * c2 - a2 * c0) / det, (a2 * b0 - a0 * b2) / det, (b0 * c1 - b1 * c0) / det, (a1 * c0 - a0 * c1) / det, (a0 * b1 - a1 * b0) / det];
    comps.push({ w: n / S.length, mu, inv, lnorm: Math.log(n / S.length) - 0.5 * Math.log(Math.max(det, 1e-9)) });
  }
  return comps;
}
// -log p(x) et composante la plus probable
function gmmCost(g, r, gg, b) {
  let s = 0, best = 0, bv = -1e18;
  for (let k = 0; k < g.length; k++) {
    const c = g[k], x = r - c.mu[0], y = gg - c.mu[1], z = b - c.mu[2], iv = c.inv;
    const q = x * (iv[0] * x + iv[1] * y + iv[2] * z) + y * (iv[3] * x + iv[4] * y + iv[5] * z) + z * (iv[6] * x + iv[7] * y + iv[8] * z);
    const l = c.lnorm - 0.5 * q;
    if (l > bv) { bv = l; best = k; }
    s += Math.exp(l);
  }
  return [s > 1e-300 ? -Math.log(s) : 700, best];
}

/* ---------- Coupe sur une grille (une partie des pixels seulement : « actifs ») ---------- */
// fixed : 0 libre, 1 fond sûr, 2 sujet sûr ; label : étiquette actuelle (1 = sujet)
function gridCut(w, h, rgb, fixed, fgG, bgG, active, gamma = 50) {
  const n = w * h, map = new Int32Array(n).fill(-1); let m = 0;
  for (let p = 0; p < n; p++) if (active[p]) map[p] = m++;
  let beta = 0, bc = 0;
  for (let p = 0; p < n; p++) if (active[p]) { const x = p % w; if (x < w - 1) { beta += sq(rgb, p, p + 1); bc++; } if (p < n - w) { beta += sq(rgb, p, p + w); bc++; } }
  beta = 1 / (2 * Math.max(1e-6, beta / Math.max(1, bc)));
  const G = new Graph(m, m * 4 + 8), BIG = 1e9;
  for (let p = 0; p < n; p++) {
    const i = map[p]; if (i < 0) continue;
    if (fixed[p] === 1) G.addT(i, 0, BIG); else if (fixed[p] === 2) G.addT(i, BIG, 0);
    else { const [cf] = gmmCost(fgG, rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2]), [cb] = gmmCost(bgG, rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2]); G.addT(i, cb, cf); }
    const x = p % w;
    for (const q of [x < w - 1 ? p + 1 : -1, p < n - w ? p + w : -1, x > 0 ? p - 1 : -1, p >= w ? p - w : -1]) {
      if (q < 0) continue;
      const wt = gamma * Math.exp(-beta * sq(rgb, p, q));
      const j = map[q];
      if (j >= 0) { if (q > p) G.addE(i, j, wt, wt); }
      else if (fixed[q] === 2) G.addT(i, wt, 0); else if (fixed[q] === 1) G.addT(i, 0, wt); // voisin hors de la bande : déjà décidé
    }
  }
  const { parent, sink } = G.maxflow();
  const out = new Uint8Array(n);
  for (let p = 0; p < n; p++) { const i = map[p]; if (i >= 0) out[p] = parent[i] !== NONE && !sink[i] ? 1 : 0; }
  return out;
}
const sq = (rgb, p, q) => (rgb[p * 3] - rgb[q * 3]) ** 2 + (rgb[p * 3 + 1] - rgb[q * 3 + 1]) ** 2 + (rgb[p * 3 + 2] - rgb[q * 3 + 2]) ** 2;

/* ---------- Petits outils de masque ---------- */
function largest(mask, w, h) {
  const n = w * h, lab = new Int32Array(n), st = new Int32Array(n); let best = 0, bestId = 0, id = 0;
  for (let s = 0; s < n; s++) if (mask[s] && !lab[s]) { id++; let sp = 0, c = 0; st[sp++] = s; lab[s] = id; while (sp) { const p = st[--sp], x = p % w; c++; for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < n && mask[q] && !lab[q]) { lab[q] = id; st[sp++] = q; } } if (c > best) { best = c; bestId = id; } }
  // tailles de chaque morceau : on garde ceux d'au moins 1 % du plus grand (lettres, points d'un logo)
  const size = new Int32Array(id + 1); for (let p = 0; p < n; p++) size[lab[p]]++;
  const out = new Uint8Array(n); for (let p = 0; p < n; p++) out[p] = lab[p] && size[lab[p]] >= Math.max(6, best * 0.01) ? 1 : 0; return out;
}
// Morceaux du sujet : le plus grand est gardé ; un autre morceau n'est gardé que s'il a les couleurs du sujet principal
// (les lettres d'un logo oui, une tache de couleur du fond restée à côté non)
function pruneParts(mask, w, h, rgb, K = 5) {
  const n = w * h, lab = new Int32Array(n), st = new Int32Array(n), sizes = [0]; let id = 0;
  for (let s0 = 0; s0 < n; s0++) if (mask[s0] && !lab[s0]) { id++; let sp = 0, c = 0; st[sp++] = s0; lab[s0] = id; while (sp) { const p = st[--sp], x = p % w; c++; for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < n && mask[q] && !lab[q]) { lab[q] = id; st[sp++] = q; } } sizes.push(c); }
  if (id <= 1) return mask.slice();
  let main = 1; for (let i = 2; i <= id; i++) if (sizes[i] > sizes[main]) main = i;
  const mI = [], bI = []; for (let p = 0; p < n; p++) { if (lab[p] === main) mI.push(p); else if (!mask[p]) bI.push(p); }
  const out = new Uint8Array(n);
  if (mI.length < 20 || bI.length < 20) { for (let p = 0; p < n; p++) out[p] = lab[p] === main ? 1 : 0; return out; }
  const fG = gmmFit(rgb, mI, K), bG = gmmFit(rgb, bI, K), score = new Float64Array(id + 1);
  for (let p = 0; p < n; p++) { const l = lab[p]; if (!l || l === main) continue; score[l] += gmmCost(bG, rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2])[0] - gmmCost(fG, rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2])[0]; }
  for (let p = 0; p < n; p++) { const l = lab[p]; out[p] = l && (l === main || (sizes[l] >= 6 && score[l] / sizes[l] > 0.5)) ? 1 : 0; }
  return out;
}
function fillHoles(mask, w, h) { // trous fermés du sujet rebouchés
  const n = w * h, out = new Uint8Array(n).fill(1), st = new Int32Array(n); let sp = 0;
  const go = p => { if (!mask[p] && out[p]) { out[p] = 0; st[sp++] = p; } };
  for (let x = 0; x < w; x++) { go(x); go((h - 1) * w + x); } for (let y = 0; y < h; y++) { go(y * w); go(y * w + w - 1); }
  while (sp) { const p = st[--sp], x = p % w; if (x > 0) go(p - 1); if (x < w - 1) go(p + 1); if (p >= w) go(p - w); if (p < n - w) go(p + w); }
  return out;
}
function distTo(mask, w, h, val, maxD) { // distance (en pas de grille) au pixel le plus proche où mask === val
  const n = w * h, d = new Uint16Array(n).fill(65535), q = new Int32Array(n); let qh = 0, qt = 0;
  for (let p = 0; p < n; p++) if (mask[p] === val) { d[p] = 0; q[qt++] = p; }
  while (qh < qt) { const p = q[qh++], x = p % w; if (d[p] >= maxD) continue; for (const r of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (r >= 0 && r < n && d[r] === 65535) { d[r] = d[p] + 1; q[qt++] = r; } }
  return d;
}
// filtre guidé (guide en niveaux de gris) : la transparence suit les vrais contours de l'image
function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += src[o + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { tmp[o + x] = s / (2 * r + 1); s += src[o + Math.min(w - 1, x + r + 1)] - src[o + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = s / (2 * r + 1); s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
  return out;
}
function guided(I, P, w, h, r, eps) {
  const n = w * h, mI = boxBlur(I, w, h, r), mP = boxBlur(P, w, h, r), IP = new Float32Array(n), II = new Float32Array(n);
  for (let p = 0; p < n; p++) { IP[p] = I[p] * P[p]; II[p] = I[p] * I[p]; }
  const mIP = boxBlur(IP, w, h, r), mII = boxBlur(II, w, h, r), A = new Float32Array(n), B = new Float32Array(n);
  for (let p = 0; p < n; p++) { const v = mII[p] - mI[p] * mI[p]; A[p] = (mIP[p] - mI[p] * mP[p]) / (v + eps); B[p] = mP[p] - A[p] * mI[p]; }
  const mA = boxBlur(A, w, h, r), mB = boxBlur(B, w, h, r), q = new Float32Array(n);
  for (let p = 0; p < n; p++) q[p] = mA[p] * I[p] + mB[p];
  return q;
}

/**
 * Masque du sujet par coupe de graphe.
 * src : ImageData ; hint : Uint8Array (1 = sujet probable, d'après le premier passage) ; seeds : pixels « fond » touchés par l'utilisateur
 * → { alpha: Float32Array (0..1), fg: Float32Array RVB décontaminé } ou null si l'image ne s'y prête pas
 */
// Une segmentation complète (cadre, coupe, 2e passe fine, ombre) avec un réglage donné → masque 0/1
function segment(src, hint, seeds, keepSeeds, { RES = 420, KC = 5, ITER = 5, gamma = 50, rect = false } = {}) {
  const W = src.width, H = src.height, N = W * H, d = src.data;
  // cadre autour du sujet probable (comme le cadre qu'on trace à la main), avec une marge
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let p = 0; p < N; p++) if (hint[p]) { const x = p % W, y = (p / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const mg = Math.round(Math.max(W, H) * 0.012);
  x0 = Math.max(0, x0 - mg); y0 = Math.max(0, y0 - mg); x1 = Math.min(W - 1, x1 + mg); y1 = Math.min(H - 1, y1 + mg);
  let hintN = 0; for (let p = 0; p < N; p++) hintN += hint[p];
  const sides = (x0 === 0) + (y0 === 0) + (x1 === W - 1) + (y1 === H - 1);
  // Fond chargé (texture, flou, photo) : le premier passage n'a pas su séparer le fond. On fait comme à la main :
  // un cadre un peu en retrait des bords, tout ce qui est dehors est du fond, et les couleurs font le reste.
  const unreliable = rect || sides >= 3 || hintN > N * 0.7;
  if (unreliable) { const m2 = Math.round(Math.min(W, H) * 0.04); x0 = m2; y0 = m2; x1 = W - 1 - m2; y1 = H - 1 - m2; }
  const touches = !unreliable && x0 === 0 && y0 === 0 && x1 === W - 1 && y1 === H - 1;
  // 1. Travail à résolution réduite
  const k = Math.min(1, RES / Math.max(W, H)), w = Math.max(8, Math.round(W * k)), h = Math.max(8, Math.round(H * k)), n = w * h;
  const rgb = new Float32Array(n * 3), fixed = new Uint8Array(n), hintS = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // moyenne du bloc correspondant
    const sx0 = Math.floor(x / k), sy0 = Math.floor(y / k), sx1 = Math.min(W, Math.floor((x + 1) / k)), sy1 = Math.min(H, Math.floor((y + 1) / k));
    let r = 0, g = 0, b = 0, c = 0, hv = 0;
    for (let yy = sy0; yy < Math.max(sy0 + 1, sy1); yy++) for (let xx = sx0; xx < Math.max(sx0 + 1, sx1); xx++) { const p = yy * W + xx; r += d[p * 4]; g += d[p * 4 + 1]; b += d[p * 4 + 2]; hv += hint[p]; c++; }
    const p = y * w + x; rgb[p * 3] = r / c; rgb[p * 3 + 1] = g / c; rgb[p * 3 + 2] = b / c; hintS[p] = hv * 2 >= c ? 1 : 0;
    const X = (x + 0.5) / k, Y = (y + 0.5) / k;
    if (!touches && (X < x0 || X > x1 || Y < y0 || Y > y1)) fixed[p] = 1;
  }
  if (touches) { // le sujet touche les bords : le fond sûr vient du premier passage, loin du sujet
    const dd = distTo(hintS, w, h, 1, 12);
    for (let p = 0; p < n; p++) if (!hintS[p] && dd[p] >= 6) fixed[p] = 1;
  }
  for (const s of seeds) { const p = Math.round(s.y * k) * w + Math.round(s.x * k); if (p >= 0 && p < n) { const x = p % w; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const q = p + dy * w + dx; if (q >= 0 && q < n && Math.abs((q % w) - x) <= 1) fixed[q] = 1; } } }
  for (const s of keepSeeds) { const p = Math.round(s.y * k) * w + Math.round(s.x * k); if (p >= 0 && p < n) fixed[p] = 2; }
  let label = new Uint8Array(n); for (let p = 0; p < n; p++) label[p] = fixed[p] === 1 ? 0 : 1;
  const all = new Uint8Array(n).fill(1);
  for (let it = 0; it < ITER; it++) {
    const fgI = [], bgI = []; for (let p = 0; p < n; p++) (label[p] ? fgI : bgI).push(p);
    if (fgI.length < 20 || bgI.length < 20) return null;
    const fgG = gmmFit(rgb, fgI, KC), bgG = gmmFit(rgb, bgI, KC);
    const nl = gridCut(w, h, rgb, fixed, fgG, bgG, all, gamma);
    let ch = 0; for (let p = 0; p < n; p++) if (nl[p] !== label[p]) ch++;
    label = nl; if (ch < n * 0.0005) break;
  }
  label = fillHoles(pruneParts(largest(label, w, h), w, h, rgb), w, h);
  // 2. Retour en pleine résolution, puis 2e passe fine sur la bande du contour (comme un second GrabCut)
  const full = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) full[y * W + x] = label[Math.min(h - 1, Math.floor(y * k)) * w + Math.min(w - 1, Math.floor(x * k))];
  const band = Math.max(3, Math.ceil(1.5 / k) + 2);
  const dIn = distTo(full, W, H, 0, band + 1), dOut = distTo(full, W, H, 1, band + 1);
  const frgb = new Float32Array(N * 3); for (let p = 0; p < N; p++) { frgb[p * 3] = d[p * 4]; frgb[p * 3 + 1] = d[p * 4 + 1]; frgb[p * 3 + 2] = d[p * 4 + 2]; }
  const ffix = new Uint8Array(N), act = new Uint8Array(N);
  for (let p = 0; p < N; p++) { if (full[p] && dIn[p] > band) ffix[p] = 2; else if (!full[p] && dOut[p] > band) ffix[p] = 1; else act[p] = 1; }
  for (const s of seeds) { const p = Math.round(s.y) * W + Math.round(s.x); if (p >= 0 && p < N) { ffix[p] = 1; act[p] = 1; } }
  // modèles de couleurs appris près du contour (plus justes là où la décision se joue)
  const fgI = [], bgI = [];
  for (let p = 0; p < N; p++) { if (full[p] && dIn[p] <= band * 4) fgI.push(p); else if (!full[p] && dOut[p] <= band * 4) bgI.push(p); }
  let fine = full;
  if (fgI.length > 40 && bgI.length > 40) {
    const cut = gridCut(W, H, frgb, ffix, gmmFit(frgb, fgI, KC), gmmFit(frgb, bgI, KC), act);
    fine = new Uint8Array(N); for (let p = 0; p < N; p++) fine[p] = act[p] ? cut[p] : ffix[p] === 2 ? 1 : 0;
    fine = fillHoles(largest(fine, W, H), W, H);
  }
  // 3. Couleur moyenne du fond (pour les bords), puis petit nettoyage du masque
  const bgMean = [0, 0, 0]; let bgN = 0;
  for (let p = 0; p < N; p += 3) if (!fine[p]) { bgMean[0] += d[p * 4]; bgMean[1] += d[p * 4 + 1]; bgMean[2] += d[p * 4 + 2]; bgN++; }
  if (bgN) {
    for (let c = 0; c < 3; c++) bgMean[c] /= bgN;
    // petit lissage : on retire les épines d'un pixel
    for (let p = W; p < N - W; p++) if (fine[p]) { const x = p % W; if (x > 0 && x < W - 1 && fine[p - 1] + fine[p + 1] + fine[p - W] + fine[p + W] <= 1) fine[p] = 0; }
    fine = fillHoles(largest(fine, W, H), W, H);
  }
  return { fine, unreliable, bgMean };
}

export function smartMask(src, hint, { seeds = [], keepSeeds = [] } = {}) {
  const W = src.width, H = src.height, N = W * H, d = src.data;
  // Note : un mode « soigné » plus long (plusieurs découpages votés, 5 à 10 s) a été mesuré sur les bancs d'essai :
  // aucun gain mesurable. Il n'est donc pas proposé : une seule passe, plus rapide, donne le même résultat.
  const seg = segment(src, hint, seeds, keepSeeds);
  if (!seg) return null;
  const { fine, unreliable, bgMean } = seg;
  // 4. Bords doux guidés par l'image, puis retrait de la couleur du fond
  const gray = new Float32Array(N), P = new Float32Array(N);
  for (let p = 0; p < N; p++) { gray[p] = (0.299 * d[p * 4] + 0.587 * d[p * 4 + 1] + 0.114 * d[p * 4 + 2]) / 255; P[p] = fine[p]; }
  const q = guided(gray, P, W, H, Math.max(2, Math.round(Math.max(W, H) / 400)), 1e-3);
  const dI = distTo(fine, W, H, 0, 4), dO = distTo(fine, W, H, 1, 4);
  const alpha = new Float32Array(N);
  // couleur locale du fond : moyenne des pixels de fond voisins
  const bm = new Float32Array(N), ch = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  for (let p = 0; p < N; p++) { const isB = !fine[p] && dO[p] >= 2 ? 1 : 0; bm[p] = isB; for (let c = 0; c < 3; c++) ch[c][p] = isB * d[p * 4 + c]; }
  const R = Math.max(6, Math.round(Math.max(W, H) / 50)), bmB = boxBlur(bm, W, H, R), chB = ch.map(c => boxBlur(c, W, H, R));
  // couleur « pure » du sujet : moyenne des pixels du sujet un peu à l'intérieur
  const im = new Float32Array(N), ic = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  for (let p = 0; p < N; p++) { const isF = fine[p] && dI[p] >= 3 ? 1 : 0; im[p] = isF; for (let c = 0; c < 3; c++) ic[c][p] = isF * d[p * 4 + c]; }
  const imB = boxBlur(im, W, H, 4), icB = ic.map(c => boxBlur(c, W, H, 4));
  const fg = new Float32Array(N * 3), C = [0, 0, 0], B = [0, 0, 0], F = [0, 0, 0];
  for (let p = 0; p < N; p++) {
    for (let c = 0; c < 3; c++) { C[c] = d[p * 4 + c]; fg[p * 3 + c] = C[c]; }
    const inBand = fine[p] ? dI[p] <= 2 : dO[p] <= 1;
    if (!inBand) { alpha[p] = fine[p] ? 1 : 0; continue; }
    for (let c = 0; c < 3; c++) B[c] = bmB[p] > 1e-3 ? chB[c][p] / bmB[p] : bgMean[c];
    const hasF = imB[p] > 1e-3; if (hasF) for (let c = 0; c < 3; c++) F[c] = icB[c][p] / imB[p];
    const FB = hasF ? Math.hypot(F[0] - B[0], F[1] - B[1], F[2] - B[2]) : 0;
    let a;
    if (FB > 24) { // couleur = sujet × a + fond × (1 − a) : la part de sujet se lit sur la droite fond → sujet
      a = ((C[0] - B[0]) * (F[0] - B[0]) + (C[1] - B[1]) * (F[1] - B[1]) + (C[2] - B[2]) * (F[2] - B[2])) / (FB * FB);
      a = Math.min(1, Math.max(0, a * 1.08 - 0.04));
    } else a = Math.min(1, Math.max(0, (q[p] - 0.08) / 0.84));
    a = fine[p] ? Math.max(0.5, a) : Math.min(0.5, a); // la coupe décide du côté, la couleur de la finesse
    alpha[p] = a;
    if (a > 0.02 && a < 0.98) for (let c = 0; c < 3; c++) { let v = (C[c] - (1 - a) * B[c]) / a; if (hasF) v = v * 0.5 + F[c] * 0.5; fg[p * 3 + c] = Math.max(0, Math.min(255, v)); }
  }

  return { alpha, fg, mask: fine, unreliable };
}
