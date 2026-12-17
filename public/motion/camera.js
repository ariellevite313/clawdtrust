// Mouvements de caméra de cinéma sur une simple photo, sans IA extérieure :
// le sujet est détouré (outil de détourage de ClawdTrust), le décor est reconstitué derrière lui,
// puis les deux couches bougent à des vitesses différentes (effet de profondeur).
import { clamp, lerp, ease, rnd } from './engine.js';

export const MOVES = {
  push: { fr: 'Travelling avant', en: 'Dolly in' },
  vertigo: { fr: 'Vertigo', en: 'Dolly zoom' },
  crash: { fr: 'Zoom de choc', en: 'Crash zoom' },
  orbit: { fr: 'Orbite', en: 'Orbit' },
  handheld: { fr: 'Caméra à l\'épaule', en: 'Handheld' },
  float: { fr: 'Sujet qui flotte', en: 'Floating subject' },
  reveal: { fr: 'Révélation', en: 'Reveal' },
  pull: { fr: 'Recul', en: 'Pull out' },
};
export const AUTO_ORDER = ['push', 'orbit', 'vertigo', 'float', 'handheld', 'crash', 'reveal', 'pull'];

const cache = new WeakMap();
export const ROUGH_MAX = 12; // contour trop découpé au-delà
export const CLEAN = { contrast: 150, spread: 25 }; // mesurés sur des sujets bien et mal séparés
/** Sépare le sujet et le décor d'une image (une fois par image). Sans sujet net : une seule couche (fg vide). */
export async function layersOf(m, { signal } = {}) {
  if (!m || m.kind === 'video') return null;
  if (cache.has(m)) return cache.get(m);
  const BG = await import('../bgremove.js');
  // petite image : agrandie avant le détourage, pour un contour lisse et non en escalier
  const el = m.el, k = Math.min(1400, Math.max(900, Math.max(el.width, el.height))) / Math.max(el.width, el.height), w = Math.round(el.width * k), h = Math.round(el.height * k);
  const src = document.createElement('canvas'); src.width = w; src.height = h; const sg = src.getContext('2d'); sg.imageSmoothingQuality = 'high'; sg.drawImage(el, 0, 0, w, h);
  let fg = null;
  try { const r = await BG.cutoutAsync(BG.prepare(src), { crop: false, holes: false }, { signal }); fg = r.kept > 0.03 && r.kept < 0.85 ? r.canvas : null; } catch (e) { if (e?.name === 'AbortError') throw e; }
  if (!fg) { const L = { w, h, fg: null, bg: src, cx: 0.5, cy: 0.5, box: [0, 0, 1, 1] }; cache.set(m, L); return L; } // pas de sujet net : une seule couche
  // centre, taille et netteté du contour du sujet
  const a = fg.getContext('2d').getImageData(0, 0, w, h).data; let sx = 0, sy = 0, n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0, edge = 0;
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && a[(y * w + x) * 4 + 3] > 128;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (on(x, y)) { sx += x; sy += y; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (!on(x + 2, y) || !on(x - 2, y) || !on(x, y + 2) || !on(x, y - 2)) edge++; }
  // contour très découpé (cheveux, fumée, sujet de la même couleur que le fond) : séparation peu sûre,
  // on garde l'image entière plutôt qu'un sujet mal détouré
  const rough = n ? edge / Math.sqrt(n) : 99;
  // contraste au bord (couleur juste dedans / juste dehors) et régularité du fond autour du sujet
  const px = sg.getImageData(0, 0, w, h).data, col = (x, y) => { const i = (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4; return [px[i], px[i + 1], px[i + 2]]; };
  const D = Math.max(3, Math.round(Math.max(w, h) * 0.006)); let cs = 0, cn = 0; const outs = [];
  for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) {
    if (!on(x, y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!on(x + dx * 3, y + dy * 3)) {
      const a1 = col(x - dx * D, y - dy * D), b1 = col(x + dx * (D + 3), y + dy * (D + 3)); cs += Math.hypot(a1[0] - b1[0], a1[1] - b1[1], a1[2] - b1[2]); cn++; if (!on(x + dx * (D + 3), y + dy * (D + 3))) outs.push(b1); break;
    }
  }
  const contrast = cn ? cs / cn : 0, mean = [0, 1, 2].map(c => outs.reduce((a, o) => a + o[c], 0) / Math.max(1, outs.length));
  const spread = Math.sqrt(outs.reduce((a, o) => a + (o[0] - mean[0]) ** 2 + (o[1] - mean[1]) ** 2 + (o[2] - mean[2]) ** 2, 0) / Math.max(1, outs.length));
  if (rough > ROUGH_MAX) { const L = { w, h, fg: null, bg: src, cx: 0.5, cy: 0.5, box: [0, 0, 1, 1], rough }; cache.set(m, L); return L; }
  // bord adouci d'un pixel : pas d'escalier quand l'image est agrandie
  const soft = document.createElement('canvas'); soft.width = w; soft.height = h; const sfg = soft.getContext('2d'); if ('filter' in sfg) sfg.filter = 'blur(0.8px)'; sfg.drawImage(fg, 0, 0); sfg.filter = 'none'; sfg.globalCompositeOperation = 'destination-over'; sfg.globalAlpha = 0.6; sfg.drawImage(fg, 0, 0); fg = soft;
  // décor : on efface le sujet (un peu élargi) puis on bouche le trou avec les couleurs voisines
  const bg = document.createElement('canvas'); bg.width = w; bg.height = h; const g = bg.getContext('2d');
  g.drawImage(src, 0, 0); g.globalCompositeOperation = 'destination-out';
  const R = Math.max(6, Math.round(Math.max(w, h) * 0.012));
  for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; g.drawImage(fg, Math.cos(an) * R, Math.sin(an) * R); }
  g.drawImage(fg, 0, 0); g.globalCompositeOperation = 'source-over';
  fillHoles(bg);
  // séparation fiable seulement si le sujet tranche nettement sur un fond régulier (objet sur fond uni, personnage dessiné…) ;
  // sinon (cheveux sur un mur de même couleur, fumée, ciel) l'image reste entière : jamais de sujet mal découpé qui flotte
  // sujet coupé par les bords de la photo (gros plan, objet qui sort du cadre) : la séparation laisserait
  // apparaître un morceau détaché quand les couches bougent ; seul un sujet posé en bas (buste) est accepté
  const bx = [x0 / w, y0 / h, x1 / w, y1 / h], mg = 0.015, touch = [bx[0] < mg, bx[1] < mg, bx[2] > 1 - mg, bx[3] > 1 - mg];
  const cut = touch[0] || touch[1] || touch[2];
  if (cut || contrast < CLEAN.contrast || spread > CLEAN.spread) { const L = { w, h, fg: null, bg: src, cx: 0.5, cy: 0.5, box: [0, 0, 1, 1], rough, contrast, spread }; cache.set(m, L); return L; }
  const L = { rough, contrast, spread, w, h, fg, bg, cx: n ? sx / n / w : 0.5, cy: n ? sy / n / h : 0.5, box: [x0 / w, y0 / h, x1 / w, y1 / h] };
  cache.set(m, L); return L;
}
// remplissage « tirer-pousser » : on réduit l'image trouée jusqu'à ce qu'il n'y ait plus de trou,
// puis on remonte niveau par niveau en glissant chaque version plus floue sous la précédente
function fillHoles(c) {
  const levels = [c]; let cur = c;
  while (cur.width > 4 && cur.height > 4) {
    const d = document.createElement('canvas'); d.width = Math.max(1, Math.round(cur.width / 2)); d.height = Math.max(1, Math.round(cur.height / 2));
    const dg = d.getContext('2d'); dg.imageSmoothingQuality = 'high'; dg.drawImage(cur, 0, 0, d.width, d.height); levels.push(d); cur = d;
  }
  // le plus petit niveau devient entièrement opaque (couleurs moyennes des bords)
  const last = levels.at(-1), lg = last.getContext('2d'), id = lg.getImageData(0, 0, last.width, last.height);
  let r = 0, gg = 0, b = 0, n = 0; for (let i = 0; i < id.data.length; i += 4) if (id.data[i + 3]) { const a = id.data[i + 3]; r += id.data[i] * a; gg += id.data[i + 1] * a; b += id.data[i + 2] * a; n += a; }
  for (let i = 0; i < id.data.length; i += 4) { if (!id.data[i + 3] && n) { id.data[i] = r / n; id.data[i + 1] = gg / n; id.data[i + 2] = b / n; } id.data[i + 3] = 255; }
  lg.putImageData(id, 0, 0);
  for (let k = levels.length - 2; k >= 0; k--) { const g = levels[k].getContext('2d'); g.save(); g.globalCompositeOperation = 'destination-over'; g.imageSmoothingQuality = 'high'; g.drawImage(levels[k + 1], 0, 0, levels[k].width, levels[k].height); g.restore(); }
}

// une couche : le point (px, py) de l'image arrive au point (X, Y) de l'écran, à l'échelle base × scale
function layer(S, img, L, { scale = 1, dx = 0, dy = 0, rot = 0, alpha = 1, filter = '' }, { base, px, py, X, Y }) {
  const g = S.g, s = base * scale;
  g.save(); g.globalAlpha *= alpha; if (filter && 'filter' in g) g.filter = filter;
  g.translate(X + dx, Y + dy); g.rotate(rot); g.scale(s, s); g.translate(-px * L.w, -py * L.h);
  g.drawImage(img, 0, 0); g.restore();
}
// placement des deux couches : le décor remplit le cadre ; le sujet garde sa place s'il tient dans le cadre,
// sinon il est réduit et centré (photo verticale dans une vidéo horizontale, par exemple)
function placement(L, x, y, w, h) {
  const cover = Math.max(w / L.w, h / L.h), bg = { base: cover, px: L.cx, py: L.cy, X: x + w / 2 + (L.cx - 0.5) * L.w * cover, Y: y + h / 2 + (L.cy - 0.5) * L.h * cover };
  const bw = (L.box[2] - L.box[0]) * L.w, bh = (L.box[3] - L.box[1]) * L.h;
  const fits = bw * cover <= w * 0.92 && bh * cover <= h * 0.92 && bg.X - (L.cx - L.box[0]) * L.w * cover >= x && bg.Y - (L.cy - L.box[1]) * L.h * cover >= y;
  if (!L.fg || fits) return { bg, fg: bg };
  const fit = Math.min(w * 0.8 / bw, h * 0.82 / bh), mid = ((L.box[1] + L.box[3]) / 2 - L.cy) * L.h * fit;
  // sujet coupé par le bas de la photo (buste, portrait) : il reste posé sur le bas du cadre
  const Y = L.box[3] > 0.97 ? y + h - (L.box[3] - L.cy) * L.h * fit + 4 : y + h / 2 - mid;
  return { bg, fg: { base: fit, px: L.cx, py: L.cy, X: x + w / 2, Y, grounded: L.box[3] > 0.97 } };
}

/** Dessine l'image avec un mouvement de caméra. p : avancée de 0 à 1 dans le plan ; t : temps en secondes. */
export function drawMove(S, L, move, p, t, { x = 0, y = 0, w = S.W, h = S.H } = {}) {
  const g = S.g, U = S.U, e = ease.inOut(clamp(p)), P = placement(L, x, y, w, h);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const shake = (amp, f = 1) => [ (Math.sin(t * 7.1 * f) + Math.sin(t * 12.7 * f + 1.3) * 0.5) * amp, (Math.sin(t * 6.3 * f + 2.1) + Math.sin(t * 11.1 * f) * 0.5) * amp ];
  let B = { scale: 1.08 }, F = { scale: 1.08 }, dof = 0, zoomBlur = 0, shadow = 0;
  switch (move) {
    case 'push': B = { scale: lerp(1.06, 1.16, e) }; F = { scale: lerp(1.06, 1.3, e) }; dof = 2 * e; break;
    case 'pull': B = { scale: lerp(1.2, 1.05, e) }; F = { scale: lerp(1.35, 1.06, e) }; dof = 2 * (1 - e); break;
    case 'vertigo': F = { scale: 1.18 }; B = { scale: lerp(1.55, 1.04, e) }; dof = 1.5; break; // le sujet ne bouge pas, le décor s'éloigne
    case 'crash': {
      const c = ease.in(clamp((p - 0.3) / 0.12)), [sx, sy] = shake(c * 6 * U, 2);
      B = { scale: lerp(1.05, 1.6, c), dx: sx, dy: sy }; F = { scale: lerp(1.05, 1.95, c), dx: sx, dy: sy }; zoomBlur = c * (1 - clamp((p - 0.42) / 0.2)); break;
    }
    case 'orbit': { const a = lerp(-1, 1, e); B = { scale: 1.2, dx: -a * w * 0.07, rot: a * 0.025 }; F = { scale: 1.16, dx: a * w * 0.035, rot: -a * 0.01 }; dof = 1.5; break; }
    case 'handheld': { const [sx, sy] = shake(9 * U), [fx, fy] = shake(5 * U, 0.9); B = { scale: 1.12, dx: sx, dy: sy, rot: Math.sin(t * 1.7) * 0.008 }; F = { scale: 1.12, dx: sx * 1.4 + fx, dy: sy * 1.4 + fy, rot: Math.sin(t * 1.7) * 0.01 }; break; }
    case 'float': { const b = L.box[3] > 0.97 ? 0 : Math.sin(t * 1.6) * 14 * U; /* un sujet coupé par le bas ne décolle pas */ B = { scale: lerp(1.1, 1.16, e), dx: lerp(-1, 1, e) * w * 0.02 }; F = { scale: L.box[3] > 0.97 ? lerp(1, 1.05, e) : 1.12, dy: b - (L.box[3] > 0.97 ? 0 : 10 * U) }; shadow = L.box[3] > 0.97 ? 0 : 1; dof = 2.5; break; }
    case 'reveal': { const r = ease.out(clamp(p / 0.6)); B = { scale: lerp(1.25, 1.08, r) }; F = { scale: lerp(1.08, 1.14, e), dy: (1 - r) * h * 0.35, alpha: clamp(r * 1.5) }; dof = 6 * (1 - r) + 1; break; }
    case 'still': B = F = { scale: 1.06 }; break;
    default: B = F = { scale: lerp(1.04, 1.12, e) };
  }
  // décor (flou de profondeur léger), avec flou de vitesse pendant le zoom de choc
  const bf = dof > 0.2 ? `blur(${(dof * U).toFixed(1)}px)` : '';
  if (!L.fg && Math.abs(L.w / L.h - w / h) > 0.3) { // image entière d'un autre format : fond flouté, image complète au centre qui suit le mouvement
    layer(S, L.bg, L, { scale: 1.15, filter: `blur(${Math.round(30 * U)}px) brightness(0.45)` }, P.bg);
    const fit = Math.min(w * 0.9 / L.w, h * 0.86 / L.h), M = { ...B, ...F, scale: lerp(1, (F.scale || 1) / 1.08, 0.6) };
    g.save(); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 50 * U;
    if (zoomBlur > 0.02) for (let k = 3; k >= 0; k--) layer(S, L.bg, L, { ...M, scale: M.scale * (1 + k * 0.03 * zoomBlur), alpha: k ? 0.25 : 1 }, { base: fit, px: 0.5, py: 0.5, X: x + w / 2, Y: y + h / 2 });
    else layer(S, L.bg, L, M, { base: fit, px: 0.5, py: 0.5, X: x + w / 2, Y: y + h / 2 });
    g.restore(); g.restore(); return;
  }
  if (!L.fg) { B = { ...F, ...B }; } // une seule couche : elle suit le mouvement du décor
  if (zoomBlur > 0.02) for (let k = 4; k >= 0; k--) layer(S, L.bg, L, { ...B, scale: B.scale * (1 + k * 0.035 * zoomBlur), alpha: k ? 0.22 : 1, filter: L.fg ? bf : '' }, P.bg);
  else layer(S, L.bg, L, { ...B, filter: L.fg ? bf : '' }, P.bg);
  if (!L.fg) { g.restore(); return; }
  if (shadow) { // ombre douce sous le sujet qui flotte
    const base = P.fg.base * F.scale, sw = (L.box[2] - L.box[0]) * L.w * base * 0.45, cy = P.fg.Y + (L.box[3] - L.cy) * L.h * base + 20 * U;
    const sx = P.fg.X, gr = g.createRadialGradient(sx, cy, 0, sx, cy, sw); gr.addColorStop(0, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(sx, cy); g.scale(1, 0.2); g.translate(-sx, -cy); g.fillStyle = gr; g.beginPath(); g.arc(sx, cy, sw, 0, 7); g.fill(); g.restore();
  }
  if (zoomBlur > 0.02) for (let k = 3; k >= 0; k--) layer(S, L.fg, L, { ...F, scale: F.scale * (1 + k * 0.03 * zoomBlur), alpha: k ? 0.25 : 1 }, P.fg);
  else layer(S, L.fg, L, F, P.fg);
  g.restore();
}
/** Mouvement d'un plan : choisi par l'utilisateur, ou varié automatiquement. */
export const moveFor = (choice, i) => choice && choice !== 'auto' ? choice : AUTO_ORDER[(i + Math.floor(rnd(7) * AUTO_ORDER.length)) % AUTO_ORDER.length]; // varie selon la variante
/** Une image quelconque vue comme une seule couche (pour les mouvements de caméra sans détourage). */
export const plainLayer = m => m && m.kind !== 'video' ? { w: m.el.width, h: m.el.height, fg: null, bg: m.el, cx: 0.5, cy: 0.5, box: [0, 0, 1, 1] } : null;
