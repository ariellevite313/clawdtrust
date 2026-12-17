// Petite bibliothèque d'objets en 3D, dessinés en direct (aucun fichier à télécharger) :
// cube arrondi, pièce, socle et bloc, avec lumière douce et ombre au sol, à la couleur de la marque.
import { clamp } from './engine.js';

function shade(hex, k) { // couleur éclaircie (k > 0) ou assombrie (k < 0)
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
  return `rgb(${c.join(',')})`;
}
// projection : rotation (lacet, tangage), puis perspective douce
function proj(p, { x, y, s, yaw, pitch, persp = 4 }) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const X = p[0] * cy - p[2] * sy, Z1 = p[0] * sy + p[2] * cy;
  const Y = p[1] * cp - Z1 * sp, Z = p[1] * sp + Z1 * cp;
  const k = persp / (persp + Z);
  return [x + X * s * k, y + Y * s * k, Z];
}
export function groundShadow(S, x, y, rx, ry, a = 0.18) {
  const g = S.g, gr = g.createRadialGradient(x, y, 0, x, y, rx);
  gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rx, 0, 7); g.fill(); g.restore();
}
/** Cube aux arêtes adoucies. faces : dessin optionnel sur chaque face visible (pastilles, pièces). */
export function cube(S, { x, y, size, yaw = 0.6, pitch = 0.5, color = '#f4f4f0', dots = null, dotColors = [] }) {
  const g = S.g, s = size / 2, o = { x, y, s, yaw, pitch };
  groundShadow(S, x + size * 0.1, y + size * 0.75, size * 0.9, size * 0.25);
  const V = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]].map(p => proj(p, o));
  const F = [[0, 1, 2, 3, [0, 0, -1]], [4, 5, 6, 7, [0, 0, 1]], [0, 1, 5, 4, [0, -1, 0]], [3, 2, 6, 7, [0, 1, 0]], [0, 3, 7, 4, [-1, 0, 0]], [1, 2, 6, 5, [1, 0, 0]]];
  const light = [-0.4, -0.8, -0.5];
  const faces = F.map(f => {
    const z = (V[f[0]][2] + V[f[1]][2] + V[f[2]][2] + V[f[3]][2]) / 4;
    const n = proj(f[4], { x: 0, y: 0, s: 1, yaw, pitch, persp: 1e9 }), nz = n[2];
    const l = -(f[4][0] * light[0] + f[4][1] * light[1] + f[4][2] * light[2]);
    return { f, z, front: nz < 0, l };
  }).filter(q => q.front).sort((a, b) => b.z - a.z);
  for (const { f, l } of faces) {
    const pts = f.slice(0, 4).map(i => V[i]);
    g.save(); g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py))); g.closePath();
    const c = shade(color, clamp(l, -1, 1) * 0.1 - (l < 0 ? 0.08 : 0));
    g.fillStyle = c; g.strokeStyle = c; g.lineJoin = 'round'; g.lineWidth = size * 0.12; g.stroke(); g.fill();
    if (dots) { // pastilles en relief sur la face
      const [a, b, , d] = pts;
      dots.forEach(([u, v], k) => {
        const px = a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, py = a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v;
        const r = size * 0.075, col = dotColors[k % Math.max(1, dotColors.length)] || '#c6f432';
        g.fillStyle = shade(col, -0.25); g.beginPath(); g.ellipse(px + r * 0.12, py + r * 0.2, r, r * 0.8, 0, 0, 7); g.fill();
        g.fillStyle = col; g.beginPath(); g.ellipse(px, py, r, r * 0.8, 0, 0, 7); g.fill();
      });
    }
    g.restore();
  }
}
/** Pièce qui tourne sur elle-même (spin en radians), avec tranche et symbole. */
export function coin(S, { x, y, r, spin = 0, color = '#f2c94c', symbol = '$', ink = '#8a6d12', shadow = true }) {
  const g = S.g, w = Math.max(0.06, Math.abs(Math.cos(spin))), th = r * 0.22;
  if (shadow) groundShadow(S, x, y + r * 1.25, r * 1.1, r * 0.28, 0.16);
  g.save(); g.translate(x, y);
  // tranche
  g.fillStyle = shade(color, -0.3); g.beginPath(); g.ellipse(th * Math.sign(Math.sin(spin) || 1) * 0.5, 0, r * w, r, 0, 0, 7); g.fill();
  for (let k = 0; k < 6; k++) { g.fillStyle = shade(color, -0.3 + k * 0.03); g.beginPath(); g.ellipse(th * (k / 6) * Math.sign(Math.sin(spin) || 1), 0, r * w, r, 0, 0, 7); g.fill(); }
  // face
  const gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, shade(color, 0.35)); gr.addColorStop(1, shade(color, -0.1));
  g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, r * w, r, 0, 0, 7); g.fill();
  g.strokeStyle = shade(color, -0.15); g.lineWidth = r * 0.08; g.beginPath(); g.ellipse(0, 0, r * w * 0.78, r * 0.78, 0, 0, 7); g.stroke();
  if (w > 0.3) { g.scale(w, 1); g.fillStyle = ink; g.font = `700 ${Math.round(r)}px Geist, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(symbol, 0, r * 0.04); }
  g.restore();
}
/** Socle cylindrique (pour un chiffre ou un objet). */
export function pedestal(S, { x, y, rx, ry = rx * 0.28, h = rx * 0.25, color = '#ffffff' }) {
  const g = S.g;
  groundShadow(S, x, y + h + ry * 0.4, rx * 1.2, ry * 1.1, 0.2);
  const gr = g.createLinearGradient(x - rx, 0, x + rx, 0); gr.addColorStop(0, shade(color, -0.12)); gr.addColorStop(0.45, color); gr.addColorStop(1, shade(color, -0.2));
  g.fillStyle = gr; g.beginPath(); g.ellipse(x, y + h, rx, ry, 0, 0, Math.PI); g.lineTo(x - rx, y); g.ellipse(x, y, rx, ry, 0, Math.PI, 0, true); g.closePath(); g.fill();
  g.fillStyle = shade(color, 0.05); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill();
  g.strokeStyle = shade(color, -0.08); g.lineWidth = 2 * S.U; g.stroke();
}
/** Bloc plat en perspective isométrique (étiquette sur le dessus). */
export function block(S, { x, y, w, d = w * 0.6, h = w * 0.18, color = '#ffffff', top = null, label = '', ink = '#111' }) {
  const g = S.g, c = Math.cos(Math.PI / 6), sn = 0.5;
  const P = (px, py, pz) => [x + (px - py) * c, y + (px + py) * sn - pz];
  groundShadow(S, x, y + (w + d) * sn * 0.5 + h * 0.4, (w + d) * 0.75, (w + d) * 0.22, 0.14);
  const poly = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach(([a, b], k) => (k ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.fill(); g.strokeStyle = col; g.lineJoin = 'round'; g.lineWidth = 6 * S.U; g.stroke(); };
  const hw = w / 2, hd = d / 2;
  poly([P(-hw, hd, 0), P(hw, hd, 0), P(hw, hd, h), P(-hw, hd, h)], shade(color, -0.14));
  poly([P(hw, -hd, 0), P(hw, hd, 0), P(hw, hd, h), P(hw, -hd, h)], shade(color, -0.24));
  poly([P(-hw, -hd, h), P(hw, -hd, h), P(hw, hd, h), P(-hw, hd, h)], top || shade(color, 0.04));
  if (label) {
    const [lx, ly] = P(0, 0, h); g.save(); g.translate(lx, ly); g.transform(c, sn, -c, sn, 0, 0);
    g.fillStyle = ink; g.font = `600 ${Math.round(w * 0.14)}px Geist, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, 0, 0); g.restore();
  }
  return { topAt: (px, py) => P(px, py, h) };
}
