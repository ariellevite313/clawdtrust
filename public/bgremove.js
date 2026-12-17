// Retirer le fond d'une image, entièrement dans le navigateur (rien n'est envoyé).
// 1. Couleurs du fond estimées sur le bord de l'image (jusqu'à 4 teintes).
// 2. Remplissage depuis les bords : tout ce qui ressemble au fond et touche le bord devient transparent.
// 3. Fond « local » interpolé depuis les bords : dégradés, vignettage et ombres portées suivis.
// 4. Bords doux : transparence calculée entre la couleur du fond et celle du sujet, couleur du fond retirée (pas de halo).
// Options : trous intérieurs (l'intérieur d'un « O »), recadrage, et « toucher une zone » pour la retirer aussi.

import { smartMask } from './smartcut.js';

const MAXSIDE = 2600;
const lab = (r, g, b) => {
  const f = c => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; };
  const R = f(r), G = f(g), B = f(b);
  const x = (R * .4124 + G * .3576 + B * .1805) / .95047, y = R * .2126 + G * .7152 + B * .0722, z = (R * .0193 + G * .1192 + B * .9505) / 1.08883;
  const h = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const fx = h(x), fy = h(y), fz = h(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
};

/** Charge un fichier image dans un canvas (taille limitée pour rester fluide). */
export async function loadImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image')); i.src = url; });
    const k = Math.min(1, MAXSIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

/** Prépare l'image : couleurs Lab de chaque pixel et teintes du fond. */
export function prepare(canvas) {
  const w = canvas.width, h = canvas.height, src = canvas.getContext('2d').getImageData(0, 0, w, h);
  const L = new Float32Array(w * h * 3), d = src.data;
  const cache = new Map();
  for (let i = 0, j = 0; i < d.length; i += 4, j += 3) {
    const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    let v = cache.get(key); if (!v) { v = lab(d[i], d[i + 1], d[i + 2]); if (cache.size < 300000) cache.set(key, v); }
    L[j] = v[0]; L[j + 1] = v[1]; L[j + 2] = v[2];
  }
  // Teintes du bord (k-moyennes simples), en ignorant les pixels déjà transparents
  const border = [];
  const push = (x, y) => { const p = y * w + x; if (d[p * 4 + 3] > 20) border.push(p); };
  const step = Math.max(1, Math.floor((w + h) / 800));
  for (let x = 0; x < w; x += step) { push(x, 0); push(x, h - 1); push(x, 1 < h ? 1 : 0); push(x, h > 2 ? h - 2 : 0); }
  for (let y = 0; y < h; y += step) { push(0, y); push(w - 1, y); push(1 < w ? 1 : 0, y); push(w > 2 ? w - 2 : 0, y); }
  let cents = [];
  const pick = p => [L[p * 3], L[p * 3 + 1], L[p * 3 + 2]];
  if (border.length) {
    cents = [pick(border[0])];
    while (cents.length < 4) { // ajoute le point du bord le plus éloigné des teintes connues
      let best = -1, bd = 0;
      for (const p of border) { const v = pick(p); const m = Math.min(...cents.map(c => (c[0] - v[0]) ** 2 + (c[1] - v[1]) ** 2 + (c[2] - v[2]) ** 2)); if (m > bd) { bd = m; best = p; } }
      if (bd < 18 * 18 || best < 0) break; cents.push(pick(best));
    }
    for (let it = 0; it < 6; it++) {
      const acc = cents.map(() => [0, 0, 0, 0]);
      for (const p of border) { const v = pick(p); let bi = 0, bd = 1e9; cents.forEach((c, i) => { const dd = (c[0] - v[0]) ** 2 + (c[1] - v[1]) ** 2 + (c[2] - v[2]) ** 2; if (dd < bd) { bd = dd; bi = i; } }); const a = acc[bi]; a[0] += v[0]; a[1] += v[1]; a[2] += v[2]; a[3]++; }
      cents = acc.map((a, i) => a[3] ? [a[0] / a[3], a[1] / a[3], a[2] / a[3], a[3]] : [...cents[i].slice(0, 3), 0]);
    }
    const total = border.length; cents = cents.filter(c => c[3] / total > 0.06); // une teinte trop rare sur le bord fait partie du sujet
  }
  // RVB moyen de chaque teinte (pour retirer la couleur du fond des contours)
  const rgbOf = cents.map(() => [0, 0, 0, 0]);
  for (const p of border) { const v = pick(p); let bi = 0, bd = 1e9; cents.forEach((c, i) => { const dd = (c[0] - v[0]) ** 2 + (c[1] - v[1]) ** 2 + (c[2] - v[2]) ** 2; if (dd < bd) { bd = dd; bi = i; } }); const a = rgbOf[bi]; if (!a) continue; a[0] += d[p * 4]; a[1] += d[p * 4 + 1]; a[2] += d[p * 4 + 2]; a[3]++; }
  return { w, h, src, L, bg: cents.map((c, i) => ({ lab: c, rgb: rgbOf[i][3] ? rgbOf[i].slice(0, 3).map(x => x / rgbOf[i][3]) : [255, 255, 255] })) };
}

/** Fond « local » : couleur attendue du fond en chaque point, interpolée depuis les 4 bords (dégradés, vignettage, ombres). */
function localBackground(P) {
  const { w, h, src, L, bg } = P, d = src.data;
  if (!bg.length) return null;
  const okLab = (l0, a0, b0) => bg.some(c => (c.lab[0] - l0) ** 2 + (c.lab[1] - a0) ** 2 + (c.lab[2] - b0) ** 2 < 30 * 30);
  // une ligne de bord : Lab + RVB lissés, en sautant les pixels qui appartiennent au sujet (qui touche le bord)
  const edgeLine = (len, at) => {
    const v = new Float32Array(len * 6), good = new Uint8Array(len);
    for (let i = 0; i < len; i++) { const p = at(i); if (d[p * 4 + 3] > 20 && okLab(L[p * 3], L[p * 3 + 1], L[p * 3 + 2])) { good[i] = 1; for (let k = 0; k < 3; k++) { v[i * 6 + k] = L[p * 3 + k]; v[i * 6 + 3 + k] = d[p * 4 + k]; } } }
    if (!good.some(Boolean)) return null;
    // trous comblés par le plus proche bon voisin, puis moyenne glissante
    let last = -1; for (let i = 0; i < len; i++) if (good[i]) { for (let j = last + 1; j < i; j++) { const src = last < 0 || i - j < j - last ? i : last; v.copyWithin(j * 6, src * 6, src * 6 + 6); } last = i; }
    for (let j = last + 1; j < len; j++) v.copyWithin(j * 6, last * 6, last * 6 + 6);
    const r = Math.max(2, Math.round(len / 60)), out = new Float32Array(len * 6), acc = new Float64Array(6);
    for (let i = -r; i < len + r; i++) {
      if (i + r < len) for (let k = 0; k < 6; k++) acc[k] += v[(i + r) * 6 + k];
      if (i - r - 1 >= 0) for (let k = 0; k < 6; k++) acc[k] -= v[(i - r - 1) * 6 + k];
      if (i >= 0 && i < len) { const n = Math.min(len - 1, i + r) - Math.max(0, i - r) + 1; for (let k = 0; k < 6; k++) out[i * 6 + k] = acc[k] / n; }
    }
    return out;
  };
  const T = edgeLine(w, x => x), B = edgeLine(w, x => (h - 1) * w + x), Lf = edgeLine(h, y => y * w), R = edgeLine(h, y => y * w + w - 1);
  if (!T && !B && !Lf && !R) return null;
  // calculé à la demande (pas de grand tableau en mémoire) : at(p) → [L, a, b, R, V, B]
  const v = new Float32Array(6);
  return p => {
    const x = p % w, y = (p / w) | 0;
    const w0 = T ? 1 / (y + 1) ** 2 : 0, w1 = B ? 1 / (h - y) ** 2 : 0, w2 = Lf ? 1 / (x + 1) ** 2 : 0, w3 = R ? 1 / (w - x) ** 2 : 0, sum = w0 + w1 + w2 + w3;
    for (let k = 0; k < 6; k++) v[k] = ((T ? T[x * 6 + k] * w0 : 0) + (B ? B[x * 6 + k] * w1 : 0) + (Lf ? Lf[y * 6 + k] * w2 : 0) + (R ? R[y * 6 + k] * w3 : 0)) / sum;
    return v;
  };
}

/** Calcule l'image détourée. opts : { tol (5-60), holes, crop, seeds: [{x,y}] } → canvas RGBA */
export function cutout(P, { tol = 22, holes = true, crop = false, seeds = [], smart = true, smartResult = null } = {}) {
  const { w, h, src, L } = P, n = w * h, sd = src.data;
  const bgs = P.bg.slice();
  for (const s of seeds) { const p = (Math.round(s.y) * w + Math.round(s.x)); if (p >= 0 && p < n) bgs.push({ lab: [L[p * 3], L[p * 3 + 1], L[p * 3 + 2]], rgb: [sd[p * 4], sd[p * 4 + 1], sd[p * 4 + 2]], seed: p }); }
  const lb = P.lb === undefined ? (P.lb = localBackground(P)) : P.lb;
  // Distance de chaque pixel au fond (ΔE) : teinte globale la plus proche, ou fond local attendu à cet endroit
  const dist = new Float32Array(n), near = new Uint8Array(n), useLocal = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (sd[p * 4 + 3] < 10) { dist[p] = 0; continue; }
    let m = 1e9, bi = 0; const a = L[p * 3], b = L[p * 3 + 1], c = L[p * 3 + 2];
    for (let i = 0; i < bgs.length; i++) { const g = bgs[i].lab; const dd = (g[0] - a) ** 2 + (g[1] - b) ** 2 + (g[2] - c) ** 2; if (dd < m) { m = dd; bi = i; } }
    // le fond local sert à la couleur des contours ; il ne pousse le remplissage que s'il colle vraiment (ΔE < tol / 2)
    if (lb) { const v = lb(p), dl = (v[0] - a) ** 2 + (v[1] - b) ** 2 + (v[2] - c) ** 2; if (dl < m) useLocal[p] = 1; if (dl < m && dl < (tol * 0.5) ** 2 && !bgs[bi]?.seed) m = dl; }
    dist[p] = Math.sqrt(m); near[p] = bi;
  }
  if (!bgs.length && !lb) dist.fill(999);
  // Remplissage depuis les bords (et les points touchés)
  const bg = new Uint8Array(n), q = new Int32Array(n); let qh = 0, qt = 0;
  const seed = p => { if (!bg[p] && dist[p] < tol) { bg[p] = 1; q[qt++] = p; } };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  for (const b of bgs) if (b.seed !== undefined) { bg[b.seed] = 0; dist[b.seed] = 0; seed(b.seed); }
  while (qh < qt) {
    const p = q[qh++], x = p % w;
    if (x > 0) seed(p - 1); if (x < w - 1) seed(p + 1); if (p >= w) seed(p - w); if (p < n - w) seed(p + w);
  }
  // Trous intérieurs (centre d'un « O », anneau) : une zone n'est retirée que si elle est aussi lisse que le vrai fond.
  // Une zone sombre texturée à l'intérieur d'une photo (reflets, ombres) fait partie du sujet et reste.
  const floodBg = bg.slice(); // fond trouvé depuis les bords, avant les trous intérieurs
  if (holes) {
    const grad = p => { const x = p % w; let g = 0, k = 0; for (const o of [x < w - 1 ? 1 : 0, p < n - w ? w : 0]) if (o) { g += Math.abs(L[p * 3] - L[(p + o) * 3]) + Math.abs(L[p * 3 + 1] - L[(p + o) * 3 + 1]) + Math.abs(L[p * 3 + 2] - L[(p + o) * 3 + 2]); k++; } return k ? g / k : 0; };
    let bgG = 0, bgN = 0; for (let p = 0; p < n; p += 7) if (bg[p]) { bgG += grad(p); bgN++; }
    const flat = Math.min(6, Math.max(1.5, (bgN ? bgG / bgN : 1) * 2.2)); // trous seulement sur un fond vraiment uni
    const seen = new Uint8Array(n), comp = new Int32Array(n), mark = new Int32Array(n); let stamp = 0;
    for (let s0 = 0; s0 < n; s0++) {
      if (seen[s0] || bg[s0] || dist[s0] >= tol * 0.7) continue;
      let ch = 0, ct = 0, touch = false; comp[ct++] = s0; seen[s0] = 1;
      while (ch < ct) {
        const p = comp[ch++], x = p % w;
        for (const nb of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
          if (nb < 0 || nb >= n || seen[nb]) continue;
          if (bg[nb]) { touch = true; continue; }
          if (dist[nb] < tol * 0.7) { seen[nb] = 1; comp[ct++] = nb; }
        }
      }
      if (touch || ct < Math.max(12, n * 0.0002)) continue;
      stamp++; for (let k = 0; k < ct; k++) mark[comp[k]] = stamp;
      let g = 0, m = 0;
      for (let k = 0; k < ct; k++) { const p = comp[k], x = p % w; if (x > 0 && x < w - 1 && p >= w && p < n - w && mark[p - 1] === stamp && mark[p + 1] === stamp && mark[p - w] === stamp && mark[p + w] === stamp) { g += grad(p); m++; } }
      if (m >= Math.min(8, ct) && g / Math.max(1, m) <= flat) for (let k = 0; k < ct; k++) bg[comp[k]] = 1;
    }
  }
  // Petites miettes isolées (quelques pixels de fond restés collés, ou poussières de sujet perdues dans le fond)
  {
    const lab2 = new Int32Array(n).fill(-1), stack = new Int32Array(n), minKeep = Math.max(30, n * 0.00015);
    for (const want of [0, 1]) for (let s0 = 0; s0 < n; s0++) {
      if (bg[s0] !== want || lab2[s0] !== -1) continue;
      let sp = 0, cnt = 0; stack[sp++] = s0; lab2[s0] = s0; const members = [];
      while (sp) { const p = stack[--sp], x = p % w; members.push(p); cnt++; for (const nb of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (nb >= 0 && nb < n && bg[nb] === want && lab2[nb] === -1) { lab2[nb] = s0; stack[sp++] = nb; } }
      if (want === 0 && cnt < minKeep) for (const p of members) bg[p] = 1; // poussière de sujet au milieu du fond
    }
  }
  // Bande de contour : pixels du sujet à moins de 2 px du fond
  const edge = new Uint8Array(n);
  for (let p = 0; p < n; p++) {
    if (bg[p]) continue; const x = p % w, y = (p / w) | 0;
    outer: for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; if (bg[yy * w + xx]) { edge[p] = 1; break outer; } }
  }
  const bgRGB = p => (useLocal[p] || !bgs[near[p]]) && lb ? (v => [v[3], v[4], v[5]])(lb(p)) : bgs[near[p]]?.rgb || [255, 255, 255];
  // Couleur « pure » du sujet près d'un contour : moyenne des pixels du sujet un peu plus à l'intérieur
  const inner = p => {
    const x = p % w, y = (p / w) | 0; let r = 0, g = 0, b = 0, k = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const qp = yy * w + xx; if (bg[qp] || edge[qp]) continue; r += sd[qp * 4]; g += sd[qp * 4 + 1]; b += sd[qp * 4 + 2]; k++; }
    return k ? [r / k, g / k, b / k] : null;
  };
  const out = new ImageData(w, h), od = out.data, alpha = new Float32Array(n);
  const lo = tol * 0.6, hi = tol * 2.6;
  for (let p = 0; p < n; p++) {
    const i = p * 4;
    let a = sd[i + 3] / 255;
    od[i] = sd[i]; od[i + 1] = sd[i + 1]; od[i + 2] = sd[i + 2];
    if (bg[p]) a = 0;
    else if (edge[p]) {
      const B = bgRGB(p), Fc = inner(p), C = [sd[i], sd[i + 1], sd[i + 2]];
      let k;
      const FB = Fc && Math.hypot(Fc[0] - B[0], Fc[1] - B[1], Fc[2] - B[2]);
      if (Fc && FB > 24) {
        // modèle « couleur = sujet × a + fond × (1 − a) » : la part de fond se lit sur la droite fond → sujet
        k = ((C[0] - B[0]) * (Fc[0] - B[0]) + (C[1] - B[1]) * (Fc[1] - B[1]) + (C[2] - B[2]) * (Fc[2] - B[2])) / (FB * FB);
        k = Math.min(1, Math.max(0, k * 1.08 - 0.04));
      } else { const t = Math.min(1, Math.max(0, (dist[p] - lo) / (hi - lo))); k = t * t * (3 - 2 * t); }
      a *= k;
      if (a > 0.02 && a < 0.98) { // retire la couleur du fond mêlée au contour, sans dépasser la couleur réelle du sujet
        for (let c = 0; c < 3; c++) { let v = (C[c] - (1 - a) * B[c]) / a; if (Fc) v = v * 0.5 + Fc[c] * 0.5; od[i + c] = Math.max(0, Math.min(255, v)); }
      }
    }
    alpha[p] = a;
  }
  // Contour adouci : léger flou de la transparence sur la bande de contour (marches d'escalier atténuées)
  for (let p = 0; p < n; p++) {
    let a = alpha[p];
    if (edge[p] || (bg[p] && p % w > 0 && p % w < w - 1 && (edge[p - 1] || edge[p + 1] || (p >= w && edge[p - w]) || (p < n - w && edge[p + w])))) {
      const x = p % w; let s2 = 0, k = 0;
      for (const o of [0, -1, 1, -w, w]) { const qp = p + o; if (qp < 0 || qp >= n || (o === -1 && x === 0) || (o === 1 && x === w - 1)) continue; s2 += alpha[qp] * (o ? 1 : 2); k += o ? 1 : 2; }
      a = bg[p] ? Math.min(0.35, s2 / k) * (alpha[p] > 0 ? 1 : 0.6) : s2 / k;
      if (bg[p]) { const Fc = inner(p); if (Fc) { od[p * 4] = Fc[0]; od[p * 4 + 1] = Fc[1]; od[p * 4 + 2] = Fc[2]; } else a = 0; }
    }
    od[p * 4 + 3] = Math.round(a * 255);
  }
  // Passage intelligent : modèles de couleurs sujet / fond + coupe de graphe (premier passage = point de départ)
  if (smart) {
    const hint = new Uint8Array(n); for (let p = 0; p < n; p++) hint[p] = floodBg[p] ? 0 : 1;
    let S = null;
    if (smartResult) S = smartResult;
    else try { S = smartMask(src, hint, { seeds }); } catch { S = null; }
    if (S) {
      // près d'un trou intérieur (centre d'un « O »), on garde le contour calculé par le premier passage
      const hole = new Uint8Array(n); let anyHole = false;
      // seuls les vrais trous (assez grands) comptent ; les petites taches du premier passage sont ignorées
      { const st = new Int32Array(n), seen = new Uint8Array(n), minHole = Math.max(30, n * 0.0002);
        for (let s0 = 0; s0 < n; s0++) {
          if (seen[s0] || !(bg[s0] && !floodBg[s0])) continue;
          let sp = 0; const mem = []; st[sp++] = s0; seen[s0] = 1;
          while (sp) { const p = st[--sp], x = p % w; mem.push(p); for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < n && !seen[q] && bg[q] && !floodBg[q]) { seen[q] = 1; st[sp++] = q; } }
          if (mem.length >= minHole) { for (const p of mem) hole[p] = 1; anyHole = true; }
        } }
      const nearHole = new Uint8Array(n);
      if (anyHole) for (let p = 0; p < n; p++) if (hole[p]) { const x = p % w, y = (p / w) | 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h) nearHole[yy * w + xx] = 1; } }
      if (S.unreliable) { anyHole = false; nearHole.fill(0); hole.fill(0); }
      for (let p = 0; p < n; p++) {
        if (nearHole[p]) { if (hole[p]) od[p * 4 + 3] = 0; else if (!bg[p] && od[p * 4 + 3] === 0) od[p * 4 + 3] = Math.round(S.alpha[p] * 255); continue; }
        const a = S.alpha[p] * (sd[p * 4 + 3] / 255);
        od[p * 4] = S.fg[p * 3]; od[p * 4 + 1] = S.fg[p * 3 + 1]; od[p * 4 + 2] = S.fg[p * 3 + 2]; od[p * 4 + 3] = Math.round(a * 255);
      }
    }
  }
  let x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
  if (crop) {
    x0 = w; y0 = h; x1 = -1; y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (od[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
    const m = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02); x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
  }
  const c = document.createElement('canvas'); c.width = x1 - x0 + 1; c.height = y1 - y0 + 1;
  c.getContext('2d').putImageData(out, -x0, -y0);
  let kept = 0; for (let p = 0; p < n; p++) if (od[p * 4 + 3] > 8) kept++;
  return { canvas: c, kept: kept / n, offset: { x: x0, y: y0 }, hint: (() => { const hn = new Uint8Array(n); for (let p = 0; p < n; p++) hn[p] = floodBg[p] ? 0 : 1; return hn; })() };
}

/** Image → PNG (pour l'OCR : agrandie si trop petite, ce qui aide la lecture). */
export async function toPngForOcr(file) {
  const c = await loadImage(file);
  let out = c;
  const s = Math.max(c.width, c.height);
  if (s < 1400) { const k = Math.min(3, 1400 / s); out = document.createElement('canvas'); out.width = Math.round(c.width * k); out.height = Math.round(c.height * k); const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, out.width, out.height); }
  return new Promise(res => out.toBlob(res, 'image/png'));
}

/**
 * Détourage sans bloquer la page : un aperçu immédiat (premier passage), puis le détourage précis calculé
 * dans un fil séparé (Web Worker). onPreview(résultat) reçoit l'aperçu. signal : annule un calcul dépassé.
 */
export async function cutoutAsync(P, o, { onPreview, signal } = {}) {
  const quick = cutout(P, { ...o, smart: false });
  onPreview?.(quick);
  let S = null;
  try {
    if (typeof Worker === 'undefined') throw new Error('sans fil séparé');
    const w = new Worker(new URL('./smartcut-worker.js', import.meta.url), { type: 'module' });
    signal?.addEventListener('abort', () => w.terminate());
    const data = P.src.data.slice();
    S = await new Promise((res, rej) => {
      w.onmessage = e => { w.terminate(); res(e.data); };
      w.onerror = e => { w.terminate(); rej(e); };
      signal?.addEventListener('abort', () => rej(new DOMException('annulé', 'AbortError')));
      w.postMessage({ width: P.src.width, height: P.src.height, data, hint: quick.hint, seeds: o.seeds }, [data.buffer]);
    });
  } catch (e) {
    if (e?.name === 'AbortError') throw e;
    return cutout(P, o); // pas de fil séparé possible : calcul ici, comme avant
  }
  if (signal?.aborted) throw new DOMException('annulé', 'AbortError');
  return cutout(P, { ...o, smartResult: S });
}
