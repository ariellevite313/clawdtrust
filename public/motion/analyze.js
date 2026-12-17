// Lecture d'une vidéo de référence, entièrement sur l'appareil : durée, format, plans et coupes,
// type de transition, couleurs, luminosité, mouvement de caméra de chaque plan, rythme de la musique.
// Le résultat est une « recette » que ClawdTrust applique ensuite aux images de l'utilisateur.
import { beats } from './engine.js';

const SW = 96; // largeur de l'image réduite analysée
const wait = (el, ev) => new Promise((ok, ko) => { const f = () => { el.removeEventListener(ev, f); ok(); }; el.addEventListener(ev, f); el.addEventListener('error', () => ko(new Error('video')), { once: true }); });

function stats(d, w, h) { // luminosité, couleur moyenne, histogramme de teintes, saturation
  let L = 0, R = 0, G = 0, B = 0, sat = 0; const hist = new Float32Array(48);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    L += 0.2126 * r + 0.7152 * g + 0.0722 * b; R += r; G += g; B += b; sat += mx - mn;
    let hue = 0; if (mx !== mn) { hue = mx === r ? ((g - b) / (mx - mn) + 6) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; }
    hist[Math.min(47, Math.floor(hue / 6 * 12) * 4 + Math.min(3, Math.floor(mx / 64)))]++;
  }
  const n = d.length / 4; for (let k = 0; k < 48; k++) hist[k] /= n;
  let det = 0; for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const i = (y * w + x) * 4, j = i + 4, k = i + w * 4; det += Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[k + 1]); }
  const band = (y0, y1) => { const c = [0, 0, 0]; let m = 0; for (let y = Math.floor(y0 * h); y < Math.floor(y1 * h); y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; c[0] += d[i]; c[1] += d[i + 1]; c[2] += d[i + 2]; m++; } return c.map(v => v / Math.max(1, m)); };
  // centre d'intérêt : là où il y a le plus de contours (visage, objet, texte)
  let ex = 0, ey = 0, es = 0, ex2 = 0; for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) { const i = (y * w + x) * 4, e = Math.abs(d[i] - d[i + 4]) + Math.abs(d[i] - d[i + w * 4]); if (e > 24) { ex += x * e; ey += y * e; es += e; ex2 += x * x * e; } }
  return { lum: L / n / 255, rgb: [R / n, G / n, B / n], sat: sat / n / 255, hist, detail: det / n / 255, top: band(0, 0.3), bottom: band(0.7, 1), focus: es ? [ex / es / w, ey / es / h] : [0.5, 0.5], spread: es ? Math.sqrt(Math.max(0, ex2 / es - (ex / es) ** 2)) / w : 0 };
}
const gray = (d) => { const o = new Float32Array(d.length / 4); for (let i = 0; i < o.length; i++) o[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]; return o; };
// déplacement et zoom entre deux images réduites (recherche simple, suffisante pour qualifier le mouvement)
function motionOf(a, b, w, h) {
  const diff = (dx, dy, s) => {
    let e = 0, n = 0; const cx = w / 2, cy = h / 2;
    for (let y = 6; y < h - 6; y += 2) for (let x = 6; x < w - 6; x += 2) {
      const sx = Math.round(cx + (x - cx) * s + dx), sy = Math.round(cy + (y - cy) * s + dy);
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue; e += Math.abs(a[y * w + x] - b[sy * w + sx]); n++;
    }
    return n ? e / n : 1e9;
  };
  let best = [0, 0, 1, diff(0, 0, 1)];
  for (const s of [0.94, 0.97, 1, 1.03, 1.06]) for (let dy = -3; dy <= 3; dy++) for (let dx = -4; dx <= 4; dx++) { const e = diff(dx, dy, s); if (e < best[3]) best = [dx, dy, s, e]; }
  return { dx: best[0] / w, dy: best[1] / h, zoom: best[2], err: best[3], still: diff(0, 0, 1) };
}
const hex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');

/** Analyse une vidéo (File). onProgress(0..1). Retourne la recette. */
export async function analyzeVideo(file, { onProgress = () => {}, fps = 6, signal } = {}) {
  const url = URL.createObjectURL(file), v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  try {
    await wait(v, 'loadedmetadata');
    const dur = Math.min(300, v.duration || 0), W = v.videoWidth, H = v.videoHeight; if (!dur || !W) throw new Error('video');
    const sh = Math.max(8, Math.round(SW * H / W)), c = document.createElement('canvas'); c.width = SW; c.height = sh;
    const g = c.getContext('2d', { willReadFrequently: true }), N = Math.max(2, Math.floor(dur * fps)), frames = [];
    for (let k = 0; k < N; k++) {
      if (signal?.aborted) throw new DOMException('stop', 'AbortError');
      const t = Math.min(dur - 0.05, k / fps); v.currentTime = t; await wait(v, 'seeked');
      g.drawImage(v, 0, 0, SW, sh); const d = g.getImageData(0, 0, SW, sh).data;
      frames.push({ t, ...stats(d, SW, sh), gray: gray(d) }); onProgress(k / N * 0.85);
    }
    // coupes : grand changement de teintes et d'image d'une mesure à la suivante
    const ch = frames.map((f, k) => { if (!k) return 0; const p = frames[k - 1]; let hd = 0; for (let i = 0; i < 48; i++) hd += Math.abs(f.hist[i] - p.hist[i]); let gd = 0; for (let i = 0; i < f.gray.length; i++) gd += Math.abs(f.gray[i] - p.gray[i]); return hd * 0.5 + gd / f.gray.length / 255 * 1.5; });
    const sorted = [...ch].sort((a, b) => a - b), med = sorted[Math.floor(sorted.length / 2)] || 0, thr = Math.max(0.28, med * 3.5);
    const cuts = []; for (let k = 1; k < frames.length; k++) if (ch[k] > thr && ch[k] >= (ch[k - 1] || 0) && ch[k] >= (ch[k + 1] || 0) && (!cuts.length || frames[k].t - cuts.at(-1) > 0.4)) cuts.push(frames[k].t);
    // fondu au noir / au blanc : luminosité très basse ou très haute juste au moment de la coupe
    const near = t => frames.filter(f => Math.abs(f.t - t) <= 0.35);
    const transOf = t => { const n = near(t); if (n.some(f => f.lum < 0.04)) return 'dip'; if (n.some(f => f.lum > 0.93)) return 'white'; const k = frames.findIndex(f => f.t >= t); return k > 0 && ch[k] < thr * 1.6 && ch[k - 1] > thr * 0.5 ? 'blur' : 'cut'; };
    const bounds = [0, ...cuts, dur], shots = [];
    for (let s = 0; s < bounds.length - 1; s++) {
      const a = bounds[s], b = bounds[s + 1], fr = frames.filter(f => f.t >= a && f.t < b); if (!fr.length) continue;
      let dx = 0, dy = 0, zl = 0, shake = 0, moving = 0;
      for (let k = 1; k < fr.length; k++) { const m = motionOf(fr[k - 1].gray, fr[k].gray, SW, sh); dx += m.dx; dy += m.dy; zl += Math.log(m.zoom); shake += Math.abs(m.dx) + Math.abs(m.dy); moving += m.still; }
      const n = Math.max(1, fr.length - 1), span = (b - a);
      const zoomRate = zl / Math.max(0.2, span), panX = dx / Math.max(0.2, span), panY = dy / Math.max(0.2, span), jitter = shake / n - Math.hypot(dx, dy) / n;
      const lum = fr.reduce((x, f) => x + f.lum, 0) / fr.length, rgb = [0, 1, 2].map(i => fr.reduce((x, f) => x + f.rgb[i], 0) / fr.length), sat = fr.reduce((x, f) => x + f.sat, 0) / fr.length;
      const detail = fr.reduce((x, f) => x + f.detail, 0) / fr.length, top = [0, 1, 2].map(i => fr.reduce((x, f) => x + f.top[i], 0) / fr.length), bottom = [0, 1, 2].map(i => fr.reduce((x, f) => x + f.bottom[i], 0) / fr.length);
      // plan « carton » : fond sombre ou dégradé presque sans détail (texte, logo) ; sinon plan d'image
      const kind = detail < 0.045 && (lum < 0.2 || sat > 0.25) ? 'card' : 'image';
      // mouvement de caméra le plus proche, dans le vocabulaire de ClawdTrust
      const move = Math.abs(zoomRate) > 0.12 && span < 1.2 ? 'crash' : zoomRate > 0.025 ? 'push' : zoomRate < -0.025 ? 'pull' : Math.abs(panX) > 0.03 || Math.abs(panY) > 0.03 ? 'orbit' : jitter > 0.01 ? 'handheld' : moving / n > 6 ? 'float' : 'push';
      const ids = fr.map(f => frames.indexOf(f)), mid = ids.filter(k => frames[k].t > a + span * 0.2 && frames[k].t < b - span * 0.2), pool = mid.length ? mid : ids;
      const best = pool.reduce((bk, k) => { const sc = frames[k].detail - 1.5 * (ch[k] || 0) - 1.5 * (ch[k + 1] || 0) - (frames[k].lum < 0.03 || frames[k].lum > 0.97 ? 1 : 0); return sc > bk[0] ? [sc, k] : bk; }, [-1e9, pool[0]])[1];
      const focus = [0, 1].map(c => fr.reduce((x, f) => x + f.focus[c], 0) / fr.length), spread = fr.reduce((x, f) => x + f.spread, 0) / fr.length;
      // plan long qui change beaucoup (caméra qui voyage, éléments qui arrivent) : d'autres moments à garder
      const keys = []; let ref = frames[best].gray;
      for (const k of ids) { const f = frames[k]; let dd = 0; for (let i = 0; i < f.gray.length; i += 2) dd += Math.abs(f.gray[i] - ref[i]); dd /= f.gray.length / 2 * 255;
        if (dd > 0.11 && (ch[k] || 0) < thr * 0.6 && Math.abs(f.t - frames[best].t) > 0.8 && keys.every(t => Math.abs(t - f.t) > 0.8)) { keys.push(f.t); ref = f.gray; } }
      shots.push({ best: frames[best].t, keys, focus, spread: +spread.toFixed(3), start: a, dur: span, lum, rgb, color: hex(rgb), top: hex(top), bottom: hex(bottom), kind, detail: +detail.toFixed(3), sat, move, energy: Math.min(1, moving / n / 25), trans: s ? transOf(a) : null });
    }
    // palette : couleurs dominantes des plans, des plus saturées aux plus neutres
    const palette = [...new Set(shots.slice().sort((p, q) => q.sat * q.dur - p.sat * p.dur).map(s => s.color))].slice(0, 5);
    const lum = shots.reduce((x, s) => x + s.lum * s.dur, 0) / dur, avgShot = dur / Math.max(1, shots.length);
    onProgress(0.9);
    // musique : rythme de la bande-son quand le navigateur sait la lire
    let bpm = 0, hasAudio = false;
    try { const ab = await file.arrayBuffer(), ctx = new OfflineAudioContext(1, 44100, 44100), audio = await ctx.decodeAudioData(ab); hasAudio = true; bpm = beats(audio).bpm || 0; } catch { /* pas de son lisible */ }
    onProgress(1);
    const ratio = W / H, format = ratio > 1.3 ? '16:9' : ratio < 0.8 ? '9:16' : '1:1';
    return { duration: +dur.toFixed(2), width: W, height: H, format, shots, cuts, palette, lum: +lum.toFixed(3), mood: lum < 0.2 ? 'sombre' : lum > 0.6 ? 'clair' : 'neutre', pace: avgShot < 1.2 ? 'rapide' : avgShot < 3 ? 'moyen' : 'lent', avgShot: +avgShot.toFixed(2), bpm, hasAudio };
  } finally { URL.revokeObjectURL(url); v.removeAttribute('src'); v.load(); }
}

/** Meilleures images d'une vidéo (une par plan), en pleine taille. Retourne [{ t, blob, w, h }]. */
export async function stillsOf(file, recipe, { onProgress = () => {}, max = 40, type = 'image/jpeg' } = {}) {
  const url = URL.createObjectURL(file), v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  try {
    await wait(v, 'loadedmetadata');
    const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext('2d'), out = []; let prev = null;
    // plans « carton » trop pauvres (écran noir, fondu) ignorés ; on garde l'ordre du temps
    const times = recipe.shots.filter(s => s.detail > 0.012 && s.lum > 0.03).flatMap(s => [s.best ?? s.start + s.dur / 2, ...(s.keys || [])]).sort((a, b) => a - b).slice(0, max);
    for (let k = 0; k < times.length; k++) {
      v.currentTime = times[k]; await wait(v, 'seeked');
      g.drawImage(v, 0, 0);
      // image presque identique à la précédente (logo qui grossit, plan fixe) : on ne la garde pas
      const sm = document.createElement('canvas'); sm.width = 32; sm.height = 18; const sg = sm.getContext('2d'); sg.drawImage(c, 0, 0, 32, 18); const px = sg.getImageData(0, 0, 32, 18).data;
      if (prev) { let dd = 0; for (let i = 0; i < px.length; i += 4) dd += Math.abs(px[i] - prev[i]) + Math.abs(px[i + 1] - prev[i + 1]); if (dd / (px.length / 2) / 255 < 0.05) { onProgress((k + 1) / times.length); continue; } }
      prev = px; out.push({ t: +v.currentTime.toFixed(2), w: c.width, h: c.height, blob: await new Promise(ok => c.toBlob(ok, type, 0.92)) }); onProgress((k + 1) / times.length);
    }
    return out;
  } finally { URL.revokeObjectURL(url); v.removeAttribute('src'); v.load(); }
}
