// Moteur de vidéos animées de ClawdTrust : tout se calcule dans le navigateur (rien n'est envoyé).
// Une vidéo = une suite de scènes dessinées sur un canvas, calées sur les temps forts de la musique,
// puis encodée en MP4 (H.264 + AAC ou Opus), 60 s et 30 Mo au maximum.
import { Mp4Writer } from './mp4.js';

import { musicMap } from './musicmap.js';
export const MAX_SECONDS = 60, MAX_BYTES = 30 * 1024 * 1024, FPS = 30;
export const FORMATS = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:3': [1440, 1080], '4:5': [1080, 1350], '2:3': [1000, 1500], '16:9-720': [1280, 720], '9:16-720': [720, 1280] };

/* ---------- Petits outils de mouvement ---------- */
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = {
  out: t => 1 - (1 - clamp(t)) ** 3,
  inOut: t => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; },
  back: t => { t = clamp(t); const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
  in: t => clamp(t) ** 3,
};
export const prog = (t, a, d) => clamp((t - a) / d); // avancement 0..1 entre a et a+d
// hasard reproductible (même image → même dessin, en aperçu comme à l'export)
// hasard reproductible ; la « variante » (SEED) change tous les tirages : deux créations ne sont jamais identiques
let SEED = 0;
export function setSeed(v) { SEED = Number(v) || 0; }
export function rnd(seed) { let x = Math.sin((seed + SEED * 7.31) * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }

/* ---------- Médias ---------- */
/** Extrait [début, fin] d'une vidéo, avec son propre lecteur (deux extraits peuvent s'afficher en même temps pendant une transition). */
export async function clipOf(m, a, b) {
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = m.el.src;
  await new Promise(r => { v.onloadeddata = r; v.onerror = r; setTimeout(r, 8000); });
  return { kind: 'video', el: v, name: m.name, dur: m.dur, in: a, out: b };
}
export async function loadMedia(files = []) {
  const out = [];
  for (const f of files) {
    if (/^image\//.test(f.type)) {
      try { out.push({ kind: 'img', el: await createImageBitmap(f), name: f.name }); } catch { /* image illisible */ }
    } else if (/^video\//.test(f.type)) {
      const v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(f);
      await new Promise(r => { v.onloadeddata = r; v.onerror = r; setTimeout(r, 8000); });
      if (v.videoWidth) out.push({ kind: 'video', el: v, name: f.name, dur: v.duration || 1 });
    }
  }
  return out;
}
const sizeOf = m => m.kind === 'video' ? [m.el.videoWidth, m.el.videoHeight] : [m.el.width, m.el.height];

/* ---------- Musique : décodage et temps forts ---------- */
export async function loadMusic(file) {
  if (!file) return null;
  const buf = await file.arrayBuffer();
  const ctx = new OfflineAudioContext(2, 48000, 48000);
  const audio = await ctx.decodeAudioData(buf);
  let map = null; try { map = musicMap(audio.getChannelData(0), audio.sampleRate); } catch { /* carte facultative */ }
  return { audio, ...beats(audio), map };
}
// Détection du tempo : énergie qui monte d'un coup (« attaques »), puis période qui revient le plus (70 à 180 battements/min)
export function beats(audio) {
  const sr = audio.sampleRate, hop = 512, ch = audio.getChannelData(0), n = Math.floor(ch.length / hop);
  const env = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < hop; k++) { const v = ch[i * hop + k] || 0; s += v * v; } env[i] = Math.sqrt(s / hop); }
  const on = new Float32Array(n); for (let i = 1; i < n; i++) on[i] = Math.max(0, env[i] - env[i - 1]);
  const fpsE = sr / hop; let best = 0, bestLag = Math.round(fpsE / 2);
  for (let lag = Math.round(fpsE * 60 / 180); lag <= Math.round(fpsE * 60 / 70); lag++) {
    let s = 0; for (let i = lag; i < Math.min(n, fpsE * 40); i++) s += on[i] * on[i - lag];
    const w = 1 - Math.abs(60 * fpsE / lag - 120) / 300; // légère préférence autour de 120
    if (s * w > best) { best = s * w; bestLag = lag; }
  }
  let bestPh = 0, bp = -1;
  for (let ph = 0; ph < bestLag; ph++) { let s = 0; for (let i = ph; i < n; i += bestLag) s += on[i]; if (s > bp) { bp = s; bestPh = ph; } }
  const period = bestLag / fpsE;
  return { bpm: Math.round(60 / period), beat: period, offset: bestPh / fpsE, strength: best };
}

/* ---------- Dessin ---------- */
export function stage(canvas, opts = {}) {
  const g = canvas.getContext('2d', { alpha: false });
  const W = canvas.width, H = canvas.height, U = Math.min(W, H) / 1080; // U : unité (1 = 1 px en 1080p)
  // T : taille des textes ; en vertical, le texte est un peu plus grand (écran de téléphone tenu en main)
  const tall = H > W * 1.4; // vrai vertical (9:16, 2:3) ; le 4:5 se compose comme un carré
  const S = { g, W, H, U, T: U * (tall ? 1.3 : 1), canvas, vertical: tall, beat: opts.beat || 0.5, ...opts };
  // grain photo (Manifeste)
  const nc = document.createElement('canvas'); nc.width = nc.height = 256; const ng = nc.getContext('2d'), id = ng.createImageData(256, 256);
  for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
  ng.putImageData(id, 0, 0); S.noise = nc;
  return S;
}
export function font(S, size, weight = 600, family = 'Geist, system-ui, sans-serif') { S.g.font = `${weight} ${Math.round(size * (S.T || S.U))}px ${family}`; }
export const SERIF = 'Georgia, "Times New Roman", "Noto Serif", serif';
export const DISPLAY = '"Inter Display", Geist, system-ui, sans-serif';
export const ANTON = 'Anton, "Geist", sans-serif';
// polices d'affichage livrées avec ClawdTrust (licence libre OFL), chargées seulement quand l'outil vidéo s'ouvre
export async function loadFonts(base = 'fonts/') {
  const list = [['Anton', 'Anton-Regular.woff', '400'], ['Inter Display', 'InterDisplay-Medium.woff', '500'], ['Inter Display', 'InterDisplay-SemiBold.woff', '600'], ['Inter Display', 'InterDisplay-Bold.woff', '700']];
  await Promise.all(list.map(async ([fam, file, weight]) => { try { const f = new FontFace(fam, `url(${base}${file})`, { weight }); await f.load(); document.fonts.add(f); } catch { /* police de secours */ } }));
  await Promise.all([400, 500, 600, 700].map(w => document.fonts.load(`${w} 40px Geist`))).catch(() => {});
}
export const MONO = '"Geist Mono", ui-monospace, monospace';
// texte serré (polices « condensées ») : Geist gras compressé en largeur, identique sur tous les appareils
export function condensed(S, text, x, y, size, { color = '#fff', align = 'center', squeeze = 0.68, weight = 700, maxW = S.W * 0.92 } = {}) {
  const g = S.g; font(S, size, weight);
  let w = g.measureText(text).width * squeeze, k = 1;
  if (w > maxW) { k = maxW / w; w = maxW; }
  g.save(); g.translate(x - (align === 'center' ? w / 2 : align === 'right' ? w : 0), y); g.scale(squeeze * k, k);
  g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, 0, 0); g.restore();
  return w;
}
export function text(S, str, x, y, size, { color = '#111', align = 'center', weight = 600, family, alpha = 1, base = 'middle' } = {}) {
  const g = S.g; font(S, size, weight, family);
  g.save(); g.globalAlpha *= alpha; g.fillStyle = color; g.textAlign = align; g.textBaseline = base; g.fillText(str, x, y); g.restore();
}
// image ou extrait vidéo, recadré pour remplir le rectangle (zoom et point d'intérêt réglables)
export function cover(S, m, x, y, w, h, { zoom = 1, px = 0.5, py = 0.5, t = 0, alpha = 1, radius = 0 } = {}) {
  if (!m) return;
  const el = frameOf(S, m, t); if (!el) return;
  const [iw, ih] = sizeOf(m); if (!iw || !ih) return;
  const s = Math.max(w / iw, h / ih) * zoom, dw = iw * s, dh = ih * s;
  const g = S.g; g.save(); g.globalAlpha *= alpha;
  g.beginPath(); radius ? g.roundRect(x, y, w, h, radius) : g.rect(x, y, w, h); g.clip();
  g.drawImage(el, x + (w - dw) * px, y + (h - dh) * py, dw, dh); g.restore();
}
// extraits vidéo : à l'export, l'image exacte est demandée d'abord (passe de repérage), puis dessinée
export function frameOf(S, m, t) {
  if (m.kind !== 'video') return m.el;
  // extrait d'une vidéo (« refaire ») : lecture entre son début et sa fin
  const a0 = m.in || 0, len = Math.max(0.1, (m.out ?? m.dur) - a0 - 0.05), at = a0 + Math.max(0, t) % len;
  if (S.collect) { S.collect.push([m, at]); return null; }
  if (S.preview && Math.abs(m.el.currentTime - at) > 0.25) m.el.currentTime = at;
  return m.el;
}
export function card(S, x, y, w, h, { r = 28, fill = '#fff', shadow = 0.18, stroke = null } = {}) {
  const g = S.g; g.save();
  if (shadow) { g.shadowColor = `rgba(0,0,0,${shadow})`; g.shadowBlur = 50 * S.U; g.shadowOffsetY = 18 * S.U; }
  g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r * S.U); g.fill(); g.restore();
  if (stroke) { g.save(); g.strokeStyle = stroke; g.lineWidth = 2 * S.U; g.beginPath(); g.roundRect(x, y, w, h, r * S.U); g.stroke(); g.restore(); }
}
export function grain(S, t, alpha = 0.07) {
  const g = S.g; g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = 'overlay';
  const ox = Math.floor(rnd(Math.floor(t * 24)) * 256), oy = Math.floor(rnd(Math.floor(t * 24) + 7) * 256);
  const p = g.createPattern(S.noise, 'repeat'); g.translate(-ox, -oy); g.fillStyle = p; g.fillRect(ox, oy, S.W, S.H); g.restore();
}
export function glow(S, cx, cy, r, colors, alpha = 1) { // halo de couleur (dégradé radial)
  const g = S.g, gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
  colors.forEach((c, i) => gr.addColorStop(i / (colors.length - 1), c));
  g.save(); g.globalAlpha *= alpha; g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2); g.restore();
}
export function glitch(S, amount, seed) { // bandes décalées et couleurs séparées
  const g = S.g, n = 7;
  for (let i = 0; i < n; i++) {
    const y = rnd(seed + i) * S.H, h = (0.02 + rnd(seed + i + 9) * 0.08) * S.H, dx = (rnd(seed + i + 3) - 0.5) * 120 * S.U * amount;
    g.drawImage(S.canvas, 0, y, S.W, h, dx, y, S.W, h);
  }
  g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.35 * amount;
  g.drawImage(S.canvas, 10 * S.U * amount, 0); g.fillStyle = 'rgba(0,255,255,0.15)'; g.fillRect(0, 0, S.W, S.H); g.restore();
}
export function flash(S, a, color = '#fff') { if (a <= 0) return; const g = S.g; g.save(); g.globalAlpha = clamp(a); g.fillStyle = color; g.fillRect(0, 0, S.W, S.H); g.restore(); }
export function cursor(S, x, y, { press = 0, color = '#fff', stroke = '#111', scale = 1 } = {}) { // flèche de souris, avec clic
  const g = S.g, k = 1.6 * S.U * scale * (1 - press * 0.15);
  if (press > 0) { g.save(); g.globalAlpha = 0.35 * (1 - press); g.fillStyle = stroke; g.beginPath(); g.arc(x, y, 60 * S.U * press, 0, 7); g.fill(); g.restore(); }
  g.save(); g.translate(x, y); g.scale(k, k);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 30); g.lineTo(8, 23); g.lineTo(14, 36); g.lineTo(19, 34); g.lineTo(13, 21); g.lineTo(23, 21); g.closePath();
  g.fillStyle = color; g.strokeStyle = stroke; g.lineWidth = 2.2; g.lineJoin = 'round'; g.fill(); g.stroke(); g.restore();
}
// texte mot par mot ; le dernier mot apparu peut avoir une couleur d'accent qui s'efface
export function words(S, str, x, y, size, p, { color = '#111', accent = null, weight = 600, family, align = 'center', per = null } = {}) {
  const ws = str.split(/\s+/).filter(Boolean), g = S.g; font(S, size, weight, family);
  const sp = g.measureText(' ').width, widths = ws.map(w => g.measureText(w).width), total = widths.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const step = per || 1 / Math.max(1, ws.length);
  ws.forEach((w, i) => {
    const a = prog(p, i * step * 0.85, step * 0.6);
    if (a > 0) {
      const fresh = accent ? clamp(1 - (p - i * step * 0.85) / (step * 1.6)) : 0;
      g.save(); g.globalAlpha *= a; g.fillStyle = fresh > 0.05 ? accent : color; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(w, cx, y + (1 - ease.out(a)) * 18 * S.U); g.restore();
    }
    cx += widths[i] + sp;
  });
}
// texte qui se « déchiffre » : des lettres au hasard se fixent une à une
export function scramble(S, str, x, y, size, p, t, { color = '#fff', weight = 500, family } = {}) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#%&*';
  const done = Math.floor(str.length * ease.out(p) + 0.001);
  let s = '';
  for (let i = 0; i < str.length; i++) s += i < done || str[i] === ' ' ? str[i] : chars[Math.floor(rnd(i * 31 + Math.floor(t * 20)) * chars.length)];
  text(S, s, x, y, size, { color, weight, family, alpha: clamp(p * 4) });
}
// machine à écrire avec curseur qui clignote
export function typewriter(S, str, x, y, size, p, t, { color = '#111', align = 'left', weight = 500, family, cursorOn = true } = {}) {
  const n = Math.floor(str.length * clamp(p)), shown = str.slice(0, n);
  text(S, shown + (cursorOn && Math.floor(t * 2.5) % 2 === 0 ? '_' : ''), x, y, size, { color, align, weight, family });
}
export function counter(from, to, p) { const v = Math.round(lerp(from, to, ease.out(p))); return v.toLocaleString('fr-FR').replace(/ /g, ' '); }

/* ---------- Vidéo : assemblage des scènes ---------- */
export function timeline(scenes, max = MAX_SECONDS) {
  let t = 0; for (const s of scenes) { s.start = t; t += s.dur; }
  const duration = Math.min(max, t);
  // voix off : chaque scène peut porter sa phrase lue ({ buf, at } relatif au début de la scène)
  const voices = scenes.filter(s => s.voice?.buf && s.start + s.voice.at < duration).map(s => ({ buf: s.voice.buf, at: s.start + s.voice.at }));
  return { scenes, duration, voices };
}
// une scène dessinée seule (dans le canvas principal ou un canvas de travail)
function drawScene(S, sc, t) { const g = S.g; g.save(); g.fillStyle = '#000'; g.fillRect(0, 0, S.W, S.H); g.restore(); g.save(); sc.draw(S, t - sc.start, sc.dur, t); g.restore(); }
function buffer(S, k) {
  S.bufs = S.bufs || [];
  let b = S.bufs[k];
  if (!b || b.canvas.width !== S.W || b.canvas.height !== S.H) { const c = document.createElement('canvas'); c.width = S.W; c.height = S.H; b = S.bufs[k] = { ...S, canvas: c, g: c.getContext('2d') }; }
  b.collect = S.collect; b.preview = S.preview; return b;
}
// Transitions entre deux scènes (a → b), p de 0 à 1
const TRANS = {
  zoom(S, A, B, p) { // la caméra traverse : l'ancienne scène grossit et s'efface, la nouvelle arrive de loin
    const g = S.g, e = ease.inOut(p);
    g.save(); g.translate(S.W / 2, S.H / 2); g.scale(1 + e * 0.9, 1 + e * 0.9); g.translate(-S.W / 2, -S.H / 2); g.globalAlpha = 1 - ease.in(p);
    if ('filter' in g) g.filter = `blur(${Math.round(e * 22 * S.U)}px)`; g.drawImage(A.canvas, 0, 0); g.restore();
    g.save(); g.translate(S.W / 2, S.H / 2); const k = 0.7 + 0.3 * ease.out(p); g.scale(k, k); g.translate(-S.W / 2, -S.H / 2); g.globalAlpha = ease.out(p);
    if ('filter' in g) g.filter = `blur(${Math.round((1 - e) * 18 * S.U)}px)`; g.drawImage(B.canvas, 0, 0); g.restore();
  },
  whip(S, A, B, p) { // glissement rapide avec flou de vitesse
    const g = S.g, e = ease.inOut(p), dx = -e * S.W;
    for (let k = 0; k < 6; k++) { const o = (k / 5 - 0.5) * 140 * S.U * Math.sin(Math.PI * p); g.save(); g.globalAlpha = 1 / 6 * 1.6; g.drawImage(A.canvas, dx + o, 0); g.drawImage(B.canvas, dx + S.W + o, 0); g.restore(); }
  },
  blur(S, A, B, p) { // fondu flou
    const g = S.g, m = Math.sin(Math.PI * p);
    g.save(); if ('filter' in g) g.filter = `blur(${Math.round(m * 26 * S.U)}px)`; g.drawImage(A.canvas, 0, 0); g.globalAlpha = ease.inOut(p); g.drawImage(B.canvas, 0, 0); g.restore();
  },
  dip(S, A, B, p) { // fondu au noir, comme au cinéma
    const g = S.g; g.drawImage((p < 0.5 ? A : B).canvas, 0, 0); g.save(); g.globalAlpha = clamp(1 - Math.abs(p - 0.5) * 2.2); g.fillStyle = '#000'; g.fillRect(0, 0, S.W, S.H); g.restore();
  },
  white(S, A, B, p) { // fondu au blanc
    const g = S.g; g.drawImage((p < 0.5 ? A : B).canvas, 0, 0); flash(S, clamp(1 - Math.abs(p - 0.5) * 2.2));
  },
  page(S, A, B, p) { // page qui tourne : la nouvelle scène glisse par-dessus avec une ombre de pli
    const g = S.g, e = ease.inOut(p), x = S.W * (1 - e);
    g.drawImage(A.canvas, 0, 0); g.save(); g.fillStyle = `rgba(0,0,0,${0.35 * e})`; g.fillRect(0, 0, S.W, S.H); g.restore();
    g.save(); g.beginPath(); g.rect(x, 0, S.W - x, S.H); g.clip(); g.drawImage(B.canvas, 0, 0); g.restore();
    const sh = g.createLinearGradient(x - 60 * S.U, 0, x + 30 * S.U, 0); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(0.7, 'rgba(0,0,0,0.45)'); sh.addColorStop(1, 'rgba(255,240,210,0.5)');
    g.fillStyle = sh; g.fillRect(x - 60 * S.U, 0, 90 * S.U, S.H);
  },
  impact(S, A, B, p) { // coupe sèche avec éclair blanc et secousse
    const g = S.g, k = 1 + 0.08 * Math.sin(Math.PI * p), dx = (rnd(Math.floor(p * 20)) - 0.5) * 30 * S.U * Math.sin(Math.PI * p);
    g.save(); g.translate(S.W / 2 + dx, S.H / 2); g.scale(k, k); g.translate(-S.W / 2, -S.H / 2); g.drawImage((p < 0.5 ? A : B).canvas, 0, 0); g.restore();
    flash(S, Math.max(0, 1 - Math.abs(p - 0.5) * 4));
  },
  vhs(S, A, B, p) { // bandes décalées et parasites, coupe au milieu
    const g = S.g, src = (p < 0.5 ? A : B).canvas, m = Math.sin(Math.PI * p);
    g.drawImage(src, 0, 0);
    for (let k = 0; k < 12; k++) { const y = rnd(k + Math.floor(p * 30)) * S.H, h = (0.01 + rnd(k + 7) * 0.06) * S.H, dx = (rnd(k + 3 + Math.floor(p * 30)) - 0.5) * 200 * S.U * m; g.drawImage(src, 0, y, S.W, h, dx, y, S.W, h); }
    g.save(); g.globalAlpha = 0.5 * m; g.fillStyle = g.createPattern(S.noise, 'repeat'); g.fillRect(0, 0, S.W, S.H); g.restore();
    g.save(); g.globalAlpha = clamp(1 - Math.abs(p - 0.5) * 3); g.fillStyle = '#000'; g.fillRect(0, 0, S.W, S.H); g.restore();
  },
  streak(S, A, B, p) { // traînées de lumière qui balaient l'écran, coupe au milieu
    const g = S.g; g.drawImage((p < 0.5 ? A : B).canvas, 0, 0);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 7; k++) {
      const y = S.H * (0.1 + 0.8 * rnd(k + 3)), h = S.H * (0.05 + 0.18 * rnd(k)), x = lerp(-S.W * 1.2, S.W * 1.2, ease.inOut(clamp(p * 1.3 - rnd(k + 9) * 0.3)));
      const gr = g.createLinearGradient(x - S.W * 0.6, 0, x + S.W * 0.2, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; if ('filter' in g) g.filter = `blur(${Math.round(18 * S.U)}px)`; g.beginPath(); g.ellipse(x - S.W * 0.2, y, S.W * 0.45, h, -0.08, 0, 7); g.fill();
    }
    g.restore(); flash(S, Math.sin(Math.PI * p) * 0.15);
  },
};
export const TRANS_LEN = 0.45;
const TLEN = { dip: 1.1, white: 1, page: 0.9, impact: 0.3, vhs: 0.6 };
export function renderFrame(S, tl, t) {
  const g = S.g;
  const i = tl.scenes.findIndex(s => t >= s.start && t < s.start + s.dur), idx = i < 0 ? tl.scenes.length - 1 : i, sc = tl.scenes[idx];
  if (!sc) return;
  // transition en cours avec la scène voisine ?
  const nx = tl.scenes[idx + 1], pv = tl.scenes[idx - 1], len = (k, a, b) => Math.min(TLEN[k] || TRANS_LEN, a.dur * 0.4, b.dur * 0.4);
  let pair = null, L;
  if (nx?.tin && TRANS[nx.tin] && t > nx.start - (L = len(nx.tin, sc, nx)) / 2) pair = [sc, nx, (t - (nx.start - L / 2)) / L, nx.tin];
  else if (sc.tin && TRANS[sc.tin] && pv && t < sc.start + (L = len(sc.tin, pv, sc)) / 2) pair = [pv, sc, (t - (sc.start - L / 2)) / L, sc.tin];
  if (pair) {
    const [a, b, p, kind] = pair, A = buffer(S, 0), B = buffer(S, 1);
    drawScene(A, a, Math.min(t, a.start + a.dur - 1e-3)); drawScene(B, b, Math.max(t, b.start));
    if (S.collect) return; // passe de repérage des extraits vidéo : rien à composer
    g.save(); g.fillStyle = '#000'; g.fillRect(0, 0, S.W, S.H); TRANS[kind](S, A, B, clamp(p)); g.restore();
  } else drawScene(S, sc, t);
  // fondu de fin
  const end = tl.duration - t; if (end < 0.5) flash(S, (0.5 - end) / 0.5, '#000');
}

/* ---------- Son du montage : musique recalée sur le premier temps, fondu final ---------- */
/* ---------- Musique douce intégrée ---------- */
// Nappe d'accords très douce et petites notes de boîte à musique : aucun bruit, aucune percussion,
// aucun coup aux changements d'image, volume bas et fondus lents (adapté aux oreilles sensibles).
export async function softScore(tl) {
  const rate = 48000, D = Math.max(2, tl.duration), ctx = new OfflineAudioContext(2, Math.ceil(D * rate), rate);
  const master = ctx.createGain(); master.gain.setValueAtTime(0, 0); master.gain.linearRampToValueAtTime(1, Math.min(3, D / 3)); master.gain.setValueAtTime(1, Math.max(0, D - 3.5)); master.gain.linearRampToValueAtTime(0, D);
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 2200; tone.Q.value = 0.3; tone.connect(master).connect(ctx.destination);
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  // accords : do, la mineur, fa, sol (voix graves et médium)
  const CH = [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59]];
  const marks = []; for (const sc of tl.scenes) { for (let a = sc.start; a < sc.start + sc.dur - 2; a += 8) marks.push(a); }
  if (!marks.length) marks.push(0); marks.push(D);
  for (let k = 0; k < marks.length - 1; k++) {
    const a = marks[k], b = Math.min(D, marks[k + 1] + 2), ch = CH[k % CH.length];
    for (const n of ch) for (const det of [-3, 3]) { // deux voix légèrement désaccordées : son chaud
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz(n); o.detune.value = det;
      const gn = ctx.createGain(); gn.gain.setValueAtTime(0, a); gn.gain.linearRampToValueAtTime(n < 50 ? 0.05 : 0.035, a + 2); gn.gain.setValueAtTime(n < 50 ? 0.05 : 0.035, Math.max(a + 2, b - 2)); gn.gain.linearRampToValueAtTime(0, b);
      o.connect(gn).connect(tone); o.start(a); o.stop(b + 0.05);
    }
    // boîte à musique : quelques notes de la gamme, espacées et très douces
    const PENTA = [72, 74, 76, 79, 81, 84], seq = [0, 2, 4, 3, 1, 2, 5, 4];
    for (let t = a + 1, j = 0; t < Math.min(D - 3, marks[k + 1]); t += 1.6 + (j % 3) * 0.4, j++) {
      const n = PENTA[(seq[(j + k) % seq.length] + ch[0]) % PENTA.length], o = ctx.createOscillator(), gn = ctx.createGain(), pan = ctx.createStereoPanner();
      o.type = 'sine'; o.frequency.value = hz(n); pan.pan.value = (j % 2 ? 0.25 : -0.25);
      gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.03, t + 0.02); gn.gain.exponentialRampToValueAtTime(0.0005, t + 2.2);
      o.connect(gn).connect(pan).connect(tone); o.start(t); o.stop(t + 2.3);
    }
  }
  const audio = await ctx.startRendering();
  // volume final bas et régulier : crête à -15 dB
  let peak = 0; for (let c = 0; c < 2; c++) { const d = audio.getChannelData(c); for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i])); }
  const k = peak ? 0.18 / peak : 1; for (let c = 0; c < 2; c++) { const d = audio.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= k; }
  return { audio, offset: 0, beat: 0.5, bpm: 0, soft: true };
}

// Musique baissée pendant que la voix parle, puis remontée
function duck(gain, voices, duration, t0 = 0, now = 0) {
  const g = gain.gain; g.cancelScheduledValues(now); g.setValueAtTime(1, now);
  for (const v of voices) {
    const a = v.at - t0, b = a + v.buf.duration; if (b < 0) continue;
    g.setValueAtTime(1, now + Math.max(0, a - 0.35)); g.linearRampToValueAtTime(0.28, now + Math.max(0, a - 0.05));
    g.setValueAtTime(0.28, now + Math.max(0, b)); g.linearRampToValueAtTime(1, now + Math.max(0, b + 0.5));
  }
  if (duration - t0 > 1.2) { g.setValueAtTime(1, now + duration - t0 - 1.2); g.linearRampToValueAtTime(0, now + duration - t0); }
}
async function mixAudio(music, duration, voices = [], at = null) {
  const rate = 48000, len = Math.ceil(duration * rate), ctx = new OfflineAudioContext(2, len, rate);
  // limiteur doux et volume général modéré : jamais de son agressif
  const out = ctx.createGain(); out.gain.value = 0.8; out.connect(ctx.destination);
  const master = ctx.createDynamicsCompressor(); master.threshold.value = -18; master.knee.value = 24; master.ratio.value = 3; master.attack.value = 0.02; master.release.value = 0.4; master.connect(out);
  if (music) {
    const src = ctx.createBufferSource(); src.buffer = music.audio; src.loop = music.audio.duration < duration;
    const gain = ctx.createGain(); duck(gain, voices, duration);
    const fadeIn = ctx.createGain(); fadeIn.gain.setValueAtTime(0, 0); fadeIn.gain.linearRampToValueAtTime(1, 1.5);
    src.connect(fadeIn).connect(gain).connect(master);
    src.start(0, (at ?? music.offset) % Math.max(0.01, music.audio.duration));
  }
  for (const v of voices) { const s = ctx.createBufferSource(); s.buffer = v.buf; const vg = ctx.createGain(); vg.gain.value = 1.15; s.connect(vg).connect(master); s.start(v.at); }
  return ctx.startRendering();
}

/* ---------- Export MP4 ---------- */
export async function exportMp4(build, { format = '16:9', size = null, music = null, onProgress = () => {}, signal, hasVideo = true, autoMusic = false, maxSeconds = 0 } = {}) {
  if (typeof VideoEncoder === 'undefined') throw new Error('encoder');
  // size : taille libre (nettoyage d'une vidéo à sa taille d'origine), toujours paire pour l'encodeur
  const [W, H] = size ? size.map(v => Math.max(16, Math.round(v / 2) * 2)) : FORMATS[format];
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const S = stage(canvas, { beat: music?.beat || 0.5, map: music?.map || null });
  const tl = build(S);
  if (maxSeconds && tl.duration > maxSeconds) { tl.duration = maxSeconds; tl.voices = (tl.voices || []).filter(v => v.at < maxSeconds); } // limite de la plateforme choisie
  const dur = tl.duration, frames = Math.round(dur * FPS);
  if (!music && autoMusic) music = await softScore(tl);
  // son
  let audioCfg = null, pcm = null;
  if (music || tl.voices?.length) {
    pcm = await mixAudio(music, dur, tl.voices || [], tl.musicAt ?? null);
    for (const codec of ['mp4a.40.2', 'opus']) {
      const cfg = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 };
      try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) { audioCfg = cfg; break; } } catch { /* suivant */ }
    }
  }
  const cap = MAX_BYTES * Math.max(1, Math.ceil(dur / 60)); // 30 Mo par minute commencée
  let bitrate = Math.min(10_000_000, Math.floor(cap * 8 * 0.9 / dur) - (audioCfg ? 128000 : 0));
  for (let attempt = 0; attempt < 3; attempt++) {
    const blob = await encodeOnce({ S, tl, W, H, frames, bitrate, audioCfg, pcm, onProgress, signal, hasVideo });
    if (blob.size <= cap) return { blob, duration: dur, width: W, height: H, audio: audioCfg?.codec || null };
    bitrate = Math.floor(bitrate * cap / blob.size * 0.9); // trop lourd : on recommence un peu plus compressé
  }
  throw new Error('size');
}

async function encodeOnce({ S, tl, W, H, frames, bitrate, audioCfg, pcm, onProgress, signal, hasVideo = true }) {
  const codecs = ['avc1.640028', 'avc1.4D0028', 'avc1.42E028'];
  let vcfg = null;
  for (const codec of codecs) {
    const c = { codec, width: W, height: H, bitrate, framerate: FPS, avc: { format: 'avc' }, latencyMode: 'quality', bitrateMode: 'variable' };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) { vcfg = c; break; } } catch { /* suivant */ }
  }
  if (!vcfg) throw new Error('encoder');
  const mux = new Mp4Writer({ width: W, height: H, fps: FPS, audio: audioCfg ? { codec: audioCfg.codec === 'opus' ? 'opus' : 'aac', sampleRate: 48000, channels: 2 } : null });
  let err = null;
  const venc = new VideoEncoder({ output: (c, m) => mux.addVideo(c, m), error: e => { err = e; } });
  venc.configure(vcfg);
  const prevPreview = S.preview; S.preview = false;
  for (let f = 0; f < frames; f++) {
    if (signal?.aborted) { venc.close(); throw new DOMException('annulé', 'AbortError'); }
    if (err) throw err;
    const t = f / FPS;
    // 1. repérage des images d'extraits vidéo nécessaires, 2. positionnement exact, 3. dessin
    if (hasVideo) { S.collect = []; renderFrame(S, tl, t); const need = S.collect; S.collect = null; for (const [m, at] of need) await seek(m.el, at); }
    renderFrame(S, tl, t);
    const vf = new VideoFrame(S.canvas, { timestamp: Math.round(t * 1e6), duration: Math.round(1e6 / FPS) });
    venc.encode(vf, { keyFrame: f % (FPS * 2) === 0 }); vf.close();
    if (venc.encodeQueueSize > 6) await new Promise(r => setTimeout(r, 0));
    if (f % 10 === 0) { onProgress(f / frames * 0.92); await new Promise(r => setTimeout(r, 0)); }
  }
  await venc.flush(); venc.close();
  S.preview = prevPreview;
  if (audioCfg && pcm) {
    const aenc = new AudioEncoder({ output: (c, m) => mux.addAudio(c, m), error: e => { err = e; } });
    aenc.configure(audioCfg);
    const L = pcm.getChannelData(0), R = pcm.getChannelData(1), step = 4800;
    for (let i = 0; i < L.length; i += step) {
      const n = Math.min(step, L.length - i), data = new Float32Array(n * 2); data.set(L.subarray(i, i + n), 0); data.set(R.subarray(i, i + n), n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i / 48000 * 1e6), data });
      aenc.encode(ad); ad.close();
    }
    await aenc.flush(); aenc.close();
  }
  if (err) throw err;
  onProgress(1);
  return mux.finish();
}
function seek(v, at) {
  return new Promise(r => {
    if (Math.abs(v.currentTime - at) < 0.001) return r();
    const done = () => { v.removeEventListener('seeked', done); r(); };
    v.addEventListener('seeked', done); v.currentTime = at; setTimeout(done, 1500);
  });
}

/* ---------- Aperçu en direct ---------- */
export function preview(canvas, build, { music = null, onTime = () => {}, autoMusic = false, maxSeconds = 0 } = {}) {
  const S = stage(canvas, { beat: music?.beat || 0.5, map: music?.map || null, preview: true });
  const tl = build(S);
  if (maxSeconds && tl.duration > maxSeconds) { tl.duration = maxSeconds; tl.voices = (tl.voices || []).filter(v => v.at < maxSeconds); }
  let t0 = 0, playing = false, at = 0, raf = 0, src = null, actx = null, voiceSrc = [];
  if (!music && autoMusic) softScore(tl).then(m => { music = m; if (playing) { stop(); api.play(); } }).catch(() => {});
  const draw = () => { renderFrame(S, tl, at); onTime(at, tl.duration); };
  const loop = now => {
    if (!playing) return;
    at = actx ? actx.currentTime - t0 : (now - t0) / 1000;
    if (at >= tl.duration) { stop(); at = 0; draw(); return; }
    draw(); raf = requestAnimationFrame(loop);
  };
  const stop = () => { playing = false; cancelAnimationFrame(raf); try { src?.stop(); } catch { /* déjà arrêté */ } src = null; for (const s of voiceSrc) { try { s.stop(); } catch { /* déjà arrêté */ } } voiceSrc = []; };
  const api = {
    duration: tl.duration,
    play() {
      if (playing) return; playing = true;
      const vs = tl.voices || [];
      if (music || vs.length) {
        actx = actx || new AudioContext(); const now = actx.currentTime; voiceSrc = [];
        if (music) {
          src = actx.createBufferSource(); src.buffer = music.audio; src.loop = music.audio.duration < tl.duration;
          const gain = actx.createGain(); duck(gain, vs, tl.duration, at, now); src.connect(gain).connect(actx.destination);
          src.start(0, ((tl.musicAt ?? music.offset) + at) % music.audio.duration);
        }
        for (const v of vs) { if (v.at + v.buf.duration <= at) continue; const s = actx.createBufferSource(); s.buffer = v.buf; s.connect(actx.destination); s.start(now + Math.max(0, v.at - at), Math.max(0, at - v.at)); voiceSrc.push(s); }
        t0 = now - at;
      } else t0 = performance.now() - at * 1000;
      raf = requestAnimationFrame(loop);
    },
    pause() { stop(); },
    seek(x) { at = clamp(x, 0, tl.duration); if (playing) { stop(); api.play(); } else draw(); },
    get playing() { return playing; },
    destroy() { stop(); actx?.close(); },
  };
  draw();
  return api;
}

/* ---------- Textes animés « pro » ---------- */
// Mots (ou lettres) qui montent depuis un masque, avec flou qui disparaît. fill : couleur ou dégradé.
export function rise(S, str, x, y, size, p, { fill = '#fff', weight = 600, family = DISPLAY, align = 'center', unit: by = 'word', stagger = 0.08, dur = 0.55, blur = true, tracking = 0 } = {}) {
  const g = S.g; font(S, size, weight, family);
  const parts = by === 'letter' ? [...str] : str.split(/(\s+)/);
  const ws = parts.map(w => g.measureText(w).width + (by === 'letter' ? tracking * S.U : 0)), total = ws.reduce((a, b) => a + b, 0);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const px = Math.round(size * (S.T || S.U));
  let n = 0;
  parts.forEach((w, i) => {
    if (!w.trim()) { cx += ws[i]; return; }
    const q = clamp((p - n * stagger) / dur); n++;
    if (q > 0) {
      const e = ease.out(q);
      g.save(); g.beginPath(); g.rect(cx - px * 0.2, y - px * 0.85, ws[i] + px * 0.4, px * 1.7); g.clip();
      g.globalAlpha *= clamp(q * 1.8); if (blur && 'filter' in g && q < 1) g.filter = `blur(${Math.round((1 - e) * px * 0.12)}px)`;
      g.fillStyle = fill; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(w, cx, y + (1 - e) * px * 0.9); g.restore();
    }
    cx += ws[i];
  });
  return total;
}
export function textWidth(S, str, size, weight = 600, family = DISPLAY) { font(S, size, weight, family); return S.g.measureText(str).width; }
// Dégradé horizontal pour un texte centré
export function gradientFor(S, x, w, colors) { const gr = S.g.createLinearGradient(x - w / 2, 0, x + w / 2, 0); colors.forEach((c, i) => gr.addColorStop(i / (colors.length - 1), c)); return gr; }
// Poussière lumineuse qui flotte vers le haut
export function sparkles(S, t, { n = 40, color = '255,255,255', alpha = 0.6, area = [0, 0, 1, 1], size = 3, speed = 0.04 } = {}) {
  const g = S.g; g.save(); g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < n; k++) {
    const x = (area[0] + area[2] * rnd(k)) * S.W + Math.sin(t * 0.8 + k) * 12 * S.U;
    const y = ((area[1] + area[3] * ((rnd(k + 40) - t * speed * (0.5 + rnd(k + 9))) % 1 + 1) % 1)) * S.H;
    const a = alpha * (0.3 + 0.7 * Math.abs(Math.sin(t * 2 + k * 1.7)));
    const r = size * S.U * (0.6 + rnd(k + 3) * 1.4);
    const gr = g.createRadialGradient(x, y, 0, x, y, r * 4); gr.addColorStop(0, `rgba(${color},${a})`); gr.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = gr; g.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
  }
  g.restore();
}
