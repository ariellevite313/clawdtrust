import { frameOf } from './engine.js';

// Perspective réelle sur un canvas 2D : caméra, projection, images plaquées sur des plans qui tournent
// dans l'espace (découpés en petits triangles), cartes arrondies en relief, téléphone dessiné en 3D.

/** Caméra : position (x, y, z), rotation (rx, ry), focale proportionnelle à la largeur. */
export function camera(S, { x = 0, y = 0, z = 0, rx = 0, ry = 0, fov = 1.15 } = {}) {
  return { x, y, z, rx, ry, f: Math.max(S.W, S.H) * fov, cx: S.W / 2, cy: S.H / 2 };
}
// point du monde (centre de l'écran = 0, z vers le fond) → écran
export function project(C, p) {
  let [x, y, z] = [p[0] - C.x, p[1] - C.y, p[2] - C.z];
  const cy = Math.cos(C.ry), sy = Math.sin(C.ry); [x, z] = [x * cy - z * sy, x * sy + z * cy];
  const cx = Math.cos(C.rx), sx = Math.sin(C.rx); [y, z] = [y * cx - z * sx, y * sx + z * cx];
  const d = z + C.f, k = C.f / Math.max(1, d);
  return [C.cx + x * k, C.cy + y * k, d, k];
}
// rotation d'un point autour d'un centre (degrés : rx, ry, rz)
export function rot(p, c, { rx = 0, ry = 0, rz = 0 } = {}) {
  let [x, y, z] = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
  const a = rz * Math.PI / 180, b = ry * Math.PI / 180, e = rx * Math.PI / 180;
  [x, y] = [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  [x, z] = [x * Math.cos(b) + z * Math.sin(b), -x * Math.sin(b) + z * Math.cos(b)];
  [y, z] = [y * Math.cos(e) - z * Math.sin(e), y * Math.sin(e) + z * Math.cos(e)];
  return [x + c[0], y + c[1], z + c[2]];
}
// coins d'un rectangle arrondi dans son plan (pour le contour)
function roundedOutline(w, h, r, steps = 5) {
  const pts = [], c = [[w / 2 - r, -h / 2 + r, -90], [w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 90], [-w / 2 + r, -h / 2 + r, 180]];
  for (const [cx, cy, a0] of c) for (let k = 0; k <= steps; k++) { const a = (a0 + 90 * k / steps) * Math.PI / 180; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return pts;
}
// une image entière plaquée sur un triangle (transformation affine)
function tri(g, img, sw, sh, P, UV) {
  const [[x0, y0], [x1, y1], [x2, y2]] = P, [[u0, v0], [u1, v1], [u2, v2]] = UV.map(([u, v]) => [u * sw, v * sh]);
  const den = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0); if (!den) return;
  const a = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) / den, c = ((x2 - x0) * (u1 - u0) - (x1 - x0) * (u2 - u0)) / den;
  const b = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) / den, d = ((y2 - y0) * (u1 - u0) - (y1 - y0) * (u2 - u0)) / den;
  const e = x0 - a * u0 - c * v0, f = y0 - b * u0 - d * v0;
  // triangle légèrement élargi : pas de fines lignes entre les morceaux
  const mx = (x0 + x1 + x2) / 3, my = (y0 + y1 + y2) / 3, ex = (x, y) => { const dx = x - mx, dy = y - my, l = Math.hypot(dx, dy) || 1; return [x + dx / l * 0.7, y + dy / l * 0.7]; };
  g.save(); g.beginPath(); const p0 = ex(x0, y0), p1 = ex(x1, y1), p2 = ex(x2, y2); g.moveTo(...p0); g.lineTo(...p1); g.lineTo(...p2); g.closePath(); g.clip();
  g.transform(a, b, c, d, e, f); g.drawImage(img, 0, 0); g.restore();
}
/**
 * Plan dans l'espace : centre, taille, rotation, coins arrondis, contenu (image, vidéo ou canvas recadré pour remplir).
 * Retourne le contour projeté (pour une lueur ou un clic).
 */
export function plane(S, C, { at = [0, 0, 0], w, h, rx = 0, ry = 0, rz = 0, r = 0, src = null, fill = null, shadow = 0.3, grid = 10, alpha = 1, crop = null, t = 0, shine = true }) {
  const g = S.g, ctr = at;
  const P = (px, py) => project(C, rot([at[0] + px, at[1] + py, at[2]], ctr, { rx, ry, rz }));
  const outline = roundedOutline(w, h, Math.min(r, w / 2, h / 2)).map(([x, y]) => P(x, y));
  if (outline.some(p => p[2] <= 1)) return null; // derrière la caméra
  g.save(); g.globalAlpha *= alpha;
  if (shadow) { // ombre douce sous la carte
    g.save(); g.shadowColor = `rgba(0,0,0,${shadow})`; g.shadowBlur = 60 * S.U; g.shadowOffsetY = 30 * S.U;
    g.fillStyle = fill || '#000'; g.beginPath(); outline.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); g.restore();
  }
  g.beginPath(); outline.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (src) {
    const el = src.kind ? frameOf(S, src, t) : src, iw = src.kind === 'video' ? src.el.videoWidth : (src.el || src).width, ih = src.kind === 'video' ? src.el.videoHeight : (src.el || src).height;
    if (el && iw && ih) {
      // recadrage « remplir » : portion de l'image qui garde ses proportions
      let [u0, v0, u1, v1] = crop || (() => { const s = Math.max(w / iw, h / ih), cw = w / s / iw, ch = h / s / ih; return [(1 - cw) / 2, (1 - ch) / 2, (1 + cw) / 2, (1 + ch) / 2]; })();
      const n = grid, pts = [];
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pts.push(P(-w / 2 + w * i / n, -h / 2 + h * j / n));
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = pts[j * (n + 1) + i], b = pts[j * (n + 1) + i + 1], c = pts[(j + 1) * (n + 1) + i], d = pts[(j + 1) * (n + 1) + i + 1];
        const U = k => u0 + (u1 - u0) * k, V = k => v0 + (v1 - v0) * k;
        tri(g, el, iw, ih, [a, b, c], [[U(i / n), V(j / n)], [U((i + 1) / n), V(j / n)], [U(i / n), V((j + 1) / n)]]);
        tri(g, el, iw, ih, [b, d, c], [[U((i + 1) / n), V(j / n)], [U((i + 1) / n), V((j + 1) / n)], [U(i / n), V((j + 1) / n)]]);
      }
    }
  }
  // reflet lumineux qui glisse sur la surface
  if (shine) {
  const top = outline.reduce((m, p) => Math.min(m, p[1]), 1e9), bot = outline.reduce((m, p) => Math.max(m, p[1]), -1e9);
  const gr = g.createLinearGradient(0, top, 0, bot); gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.4, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, top, S.W, bot - top);
  }
  g.restore();
  return outline;
}
/** Téléphone en relief : coque à bords métalliques, écran (canvas ou image), encoche. */
export function phone(S, C, { at = [0, 0, 0], h = 900, rx = 0, ry = 0, rz = 0, screen = null, body = '#1d1d22' }) {
  const w = h * 0.48, r = h * 0.12, depth = h * 0.045, g = S.g;
  const back = roundedOutline(w, h, r).map(([x, y]) => project(C, rot([at[0] + x, at[1] + y, at[2] + depth], at, { rx, ry, rz })));
  const front = roundedOutline(w, h, r).map(([x, y]) => project(C, rot([at[0] + x, at[1] + y, at[2]], at, { rx, ry, rz })));
  if (front.some(p => p[2] <= 1)) return;
  // tranche : bandes entre l'arrière et l'avant, éclairées selon leur orientation
  g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 80 * S.U; g.shadowOffsetY = 40 * S.U;
  g.fillStyle = '#0c0c0f'; g.beginPath(); back.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); g.restore();
  for (let k = 0; k < front.length; k++) {
    const a = front[k], b = front[(k + 1) % front.length], c = back[(k + 1) % back.length], d = back[k];
    const lum = 0.35 + 0.5 * Math.abs(Math.sin(k / front.length * Math.PI * 2 + ry * Math.PI / 180));
    g.fillStyle = `rgb(${Math.round(90 * lum + 40)},${Math.round(92 * lum + 40)},${Math.round(100 * lum + 44)})`;
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); g.fill();
  }
  plane(S, C, { at, w, h, rx, ry, rz, r, fill: body, shadow: 0 });
  plane(S, C, { at: rot([at[0], at[1], at[2] - 1], at, {}), w: w * 0.92, h: h * 0.955, rx, ry, rz, r: r * 0.85, src: screen, fill: '#000', shadow: 0, grid: 8 });
  // îlot noir en haut de l'écran
  const isl = rot([at[0], at[1] - h * 0.43, at[2] - 2], at, { rx, ry, rz });
  plane(S, C, { at: isl, w: w * 0.3, h: h * 0.03, rx, ry, rz, r: h * 0.015, fill: '#000', shadow: 0 });
}
/** Petit écran rendu à part (contenu dessiné par une fonction), utilisable comme image d'un plan. */
export function offscreen(w, h, draw) {
  const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h);
  draw(c.getContext('2d'), c.width, c.height); return c;
}
