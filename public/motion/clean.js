// Outils vendeur, tout dans le navigateur :
// 1. repérer le filigrane TikTok d'une vidéo (logo blanc bordé de cyan et de rouge), image par image, et poser
//    exactement dessus l'étiquette de la marque (il change de côté au milieu de la vidéo : on le suit) ;
//    couvrir aussi des zones choisies (prix, incrustation) par une pastille ou une étiquette ;
// 2. sortir un logo de son fond (version blanche, noire et couleur) ;
// 3. poser l'étiquette de la marque sur une photo, à la place d'une ancienne carte.
import { exportMp4, timeline, cover, loadMedia } from './engine.js';

/* ---------- étiquettes ---------- */
const SERIF = 'Georgia, "Times New Roman", serif', SANS = '"Inter Display", Geist, system-ui, sans-serif';
function fitText(g, txt, size, family, weight, maxW) { g.font = `${weight} ${size}px ${family}`; while (g.measureText(txt).width > maxW && size > 5) { size -= 1; g.font = `${weight} ${size}px ${family}`; } return size; }
// étiquette de marque : en largeur (logo à gauche, nom et contact à droite) ou en hauteur (logo au-dessus)
export function tagCanvas(w, h, { logo = null, brand = '', contact = '', accent = '#ff3d8b' } = {}) {
  const s = 3, c = document.createElement('canvas'); c.width = Math.max(4, Math.round(w * s)); c.height = Math.max(4, Math.round(h * s));
  const g = c.getContext('2d'), W = c.width, H = c.height, wide = W > H * 1.5;
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(0, 0, W, H, Math.min(W, H) * (wide ? 0.18 : 0.06)); g.fill();
  const el = logo ? (logo.el || logo) : null;
  if (wide) {
    const lh = H * 0.72; let x = H * 0.16;
    if (el) { const lw = lh * (el.width || el.naturalWidth || 1) / (el.height || el.naturalHeight || 1); g.drawImage(el, x, (H - lh) / 2, lw, lh); x += lw + H * 0.12; }
    const room = W - x - H * 0.12, f1 = fitText(g, brand, H * 0.36, SERIF, 600, room); g.fillStyle = '#111'; g.textBaseline = 'top'; g.fillText(brand, x, H * 0.14);
    if (contact) { fitText(g, contact, f1 * 0.62, SERIF, 500, room); g.fillStyle = accent; g.fillText(contact, x, H * 0.14 + f1 * 1.12); }
  } else {
    if (el) { const lh = H * 0.4, lw = lh * (el.width || el.naturalWidth || 1) / (el.height || el.naturalHeight || 1); g.drawImage(el, (W - lw) / 2, H * 0.1, lw, lh); }
    g.textAlign = 'center'; g.textBaseline = 'top'; const f1 = fitText(g, brand, W * 0.11, SERIF, 600, W * 0.86); g.fillStyle = '#111'; g.fillText(brand, W / 2, H * 0.56);
    const y2 = H * 0.56 + f1 * 1.3; g.fillStyle = accent; g.fillRect(W * 0.3, y2, W * 0.4, Math.max(2, W * 0.006));
    if (contact) { fitText(g, contact, f1 * 0.55, SERIF, 500, W * 0.88); g.fillStyle = '#555'; g.fillText(contact, W / 2, y2 + f1 * 0.35); }
  }
  return c;
}
export function pillCanvas(w, h, text, accent = '#ff3d8b') {
  const s = 3, c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(h * s); const g = c.getContext('2d');
  g.fillStyle = accent; g.beginPath(); g.roundRect(0, 0, c.width, c.height, c.height / 2); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, text, c.height * 0.5, SANS, 600, c.width * 0.84); g.fillText(text, c.width / 2, c.height * 0.54); return c;
}

/* ---------- filigrane TikTok ---------- */
// logo repéré : pixels cyan, rouges et blancs côte à côte, dans les deux zones où TikTok le place
export function detectTikTok(data, W, H) {
  const px = data.data, N = W * H, cy = new Uint8Array(N), rd = new Uint8Array(N), wh = new Uint8Array(N);
  for (let i = 0, j = 0; j < N; i += 4, j++) { const r = px[i], g = px[i + 1], b = px[i + 2];
    if (b > 170 && g > 170 && r < 120) cy[j] = 1; else if (r > 190 && g < 110 && b > 40 && b < 170) rd[j] = 1; else if (r > 225 && g > 225 && b > 225) wh[j] = 1; }
  // « élargi » de 4 pixels : présent dans un carré 9 × 9 (somme sur image intégrale)
  const integ = m => { const I = new Uint32Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += m[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } } return I; };
  const Ic = integ(cy), Ir = integ(rd), Iw = integ(wh), R = 4;
  const any = (I, x, y) => { const x0 = Math.max(0, x - R), y0 = Math.max(0, y - R), x1 = Math.min(W, x + R + 1), y1 = Math.min(H, y + R + 1); return I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0] > 0; };
  const both = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const inZone = (x < W * 0.35 && y >= H * 0.15 && y < H * 0.7) || (x >= W * 0.62 && y >= H * 0.5 && y < H * 0.97); if (inZone && any(Ic, x, y) && any(Ir, x, y) && any(Iw, x, y)) both[y * W + x] = 1; }
  // composantes connexes : la plus grande qui a la taille d'un logo
  const seen = new Uint8Array(N), stack = []; let best = null;
  for (let j = 0; j < N; j++) { if (!both[j] || seen[j]) continue; let a = 0, x0 = W, y0 = H, x1 = 0, y1 = 0; stack.push(j); seen[j] = 1;
    while (stack.length) { const k = stack.pop(), x = k % W, y = (k / W) | 0; a++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const n of [k - 1, k + 1, k - W, k + W]) if (n >= 0 && n < N && both[n] && !seen[n] && Math.abs((n % W) - x) <= 1) { seen[n] = 1; stack.push(n); } }
    const w = x1 - x0 + 1, h = y1 - y0 + 1; if (a < 12 || w > W * 0.12 || h > H * 0.07) continue; if (!best || a > best.a) best = { a, x0, y0, x1, y1 }; }
  if (!best) return null;
  // boîte du logo : pixels colorés autour de la composante
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = Math.max(0, best.y0 - 6); y <= Math.min(H - 1, best.y1 + 6); y++) for (let x = Math.max(0, best.x0 - 6); x <= Math.min(W - 1, best.x1 + 6); x++) { const j = y * W + x; if (cy[j] || rd[j] || wh[j]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  return x1 < 0 ? null : [x0, y0, x1, y1];
}
// bloc entier du filigrane (logo + « TikTok » + @nom) à partir de la boîte du logo
export function blockOf(box, W, H) {
  const [x0, y0, x1, y1] = box, L = Math.max(y1 - y0, x1 - x0, H * 0.025);
  let bx0, bx1; if ((x0 + x1) / 2 < W / 2) { bx0 = Math.max(0, x0 - 0.5 * L); bx1 = x0 + 5.6 * L; } else { bx1 = Math.min(W, x1 + 1.6 * L); bx0 = bx1 - 6.2 * L; }
  return { x: Math.round(bx0), y: Math.round(y0 - 0.45 * L), w: Math.round(bx1 - bx0), h: Math.round(3.2 * L) };
}
const median = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
function seekTo(v, t) { return new Promise(r => { const done = () => { v.removeEventListener('seeked', done); r(); }; v.addEventListener('seeked', done); v.currentTime = t; setTimeout(done, 1500); }); }
// suivi sur toute la vidéo : position médiane de chaque côté, et côté occupé à chaque instant
export async function trackTikTok(m, { step = 1 / 6, onProgress = () => {} } = {}) {
  const v = m.el, W = v.videoWidth, H = v.videoHeight, dur = Math.min(m.dur || v.duration, 60), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
  const samples = [];
  for (let t = 0; t < dur; t += step) { await seekTo(v, t); g.drawImage(v, 0, 0, W, H); const id = g.getImageData(0, 0, W, H), box = detectTikTok(id, W, H); let dark = 0; for (let i = 0; i < id.data.length; i += 64) if (id.data[i] + id.data[i + 1] + id.data[i + 2] < 100) dark++; samples.push({ t, box, outro: dark / (id.data.length / 64) > 0.8, side: box ? ((box[0] + box[2]) / 2 > W / 2 ? 'R' : 'L') : null }); onProgress(t / dur); }
  // fin TikTok (écran noir avec le logo et le nom du compte) : coupée
  let cut = samples.length; while (cut > 0 && samples[cut - 1].outro) cut--; const end = cut < samples.length ? samples[cut].t : dur; samples.length = Math.max(1, cut);
  const med = {}; for (const sd of ['L', 'R']) { const b = samples.filter(s => s.side === sd).map(s => s.box); if (b.length) med[sd] = blockOf([0, 1, 2, 3].map(i => median(b.map(x => x[i]))), W, H); }
  const known = samples.map((s, i) => s.side ? i : -1).filter(i => i >= 0);
  for (const s of samples) if (!s.side && known.length) { const i = samples.indexOf(s); s.side = samples[known.reduce((a, b) => Math.abs(b - i) < Math.abs(a - i) ? b : a)].side; }
  return { W, H, dur: Math.max(0.5, end), step, samples: samples.map(s => s.side), med, found: Object.keys(med).length > 0 };
}
// côtés à couvrir à l'instant t (un peu avant et après un changement de côté : les deux)
function sidesAt(track, t) { const i = Math.round(t / track.step), set = new Set(); for (let k = i - 2; k <= i + 2; k++) { const s = track.samples[Math.max(0, Math.min(track.samples.length - 1, k))]; if (s) set.add(s); } return [...set]; }
// nouvelle vidéo : la vidéo d'origine, son filigrane couvert par l'étiquette, et les zones choisies couvertes
// zones : [{ x, y, w, h (0 à 1), kind: 'tag' | 'pill', text, from, to }]
export async function cleanVideo(m, track, { logo, brand, contact, accent, zones = [], onProgress, signal } = {}) {
  const W = track.W, H = track.H, cache = new Map();
  const tagAt = (b, kind = 'tag', text = '') => { const k = `${kind}${b.w}x${b.h}${text}`; if (!cache.has(k)) cache.set(k, kind === 'pill' ? pillCanvas(b.w, b.h, text, accent) : tagCanvas(b.w, b.h, { logo, brand, contact, accent })); return cache.get(k); };
  const build = S => timeline([{ dur: track.dur, draw: (S, t) => { const g = S.g; cover(S, m, 0, 0, S.W, S.H, { t });
    for (const z of zones) if ((z.from ?? 0) <= t && t < (z.to ?? 1e9)) { const b = { x: z.x * S.W, y: z.y * S.H, w: Math.round(z.w * S.W), h: Math.round(z.h * S.H) }; g.drawImage(tagAt(b, z.kind, z.text), b.x, b.y, b.w, b.h); }
    for (const sd of sidesAt(track, t)) { const b = track.med[sd]; if (b) g.drawImage(tagAt(b), b.x, b.y, b.w, b.h); }
  } }], 60);
  const r = await exportMp4(build, { size: [W, H], hasVideo: true, onProgress, signal });
  return r.blob;
}

/* ---------- logo sans fond ---------- */
// le fond est la couleur des bords ; le reste devient le logo, en blanc, en noir et dans la couleur choisie
export async function logoCutout(file, accent = '#ff3d8b') {
  const [m] = await loadMedia([file]); const el = m.el, W = el.naturalWidth || el.width, H = el.naturalHeight || el.height;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(el, 0, 0);
  const d = g.getImageData(0, 0, W, H).data, lum = i => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const edge = []; for (let x = 0; x < W; x += 4) { edge.push(lum(x * 4), lum(((H - 1) * W + x) * 4)); } for (let y = 0; y < H; y += 4) { edge.push(lum(y * W * 4), lum((y * W + W - 1) * 4)); }
  const bgL = median(edge), dark = bgL < 128, alpha = new Uint8ClampedArray(W * H);
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let j = 0; j < W * H; j++) { const l = lum(j * 4), a = Math.max(0, Math.min(1, (dark ? l - bgL : bgL - l) / Math.max(40, (dark ? 255 - bgL : bgL) * 0.85))); alpha[j] = a * 255; if (a > 0.1) { const x = j % W, y = (j / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (x1 <= x0) { x0 = 0; y0 = 0; x1 = W - 1; y1 = H - 1; }
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.04); x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
  const out = {}, hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  for (const [name, rgb] of [['blanc', [255, 255, 255]], ['noir', [17, 17, 17]], ['couleur', hex(accent)]]) {
    const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; const og = o.getContext('2d'), id = og.createImageData(o.width, o.height);
    for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) { const k = (y * o.width + x) * 4, a = alpha[(y + y0) * W + x + x0]; id.data[k] = rgb[0]; id.data[k + 1] = rgb[1]; id.data[k + 2] = rgb[2]; id.data[k + 3] = a; }
    og.putImageData(id, 0, 0); out[name] = await new Promise(r => o.toBlob(r, 'image/png'));
  }
  return out;
}

/* ---------- étiquette sur une photo ---------- */
// box : { x, y, w, h } en fractions de l'image, angle en degrés ; renvoie un JPEG
export async function tagPhoto(m, box, angle = 0, opts = {}) {
  const el = m.el, W = el.naturalWidth || el.videoWidth || el.width, H = el.naturalHeight || el.videoHeight || el.height;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.drawImage(el, 0, 0, W, H);
  const w = box.w * W, h = box.h * H, t = tagCanvas(w, h, opts);
  g.save(); g.translate((box.x + box.w / 2) * W, (box.y + box.h / 2) * H); g.rotate(angle * Math.PI / 180); g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = w * 0.06; g.shadowOffsetY = w * 0.03; g.drawImage(t, -w / 2, -h / 2, w, h); g.restore();
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.93));
}
