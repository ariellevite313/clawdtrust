// Style « Rythme et glitch » : appris en faisant la vidéo du hackathon OMDOT.FUN.
//   - les scènes alternent fond noir et fond blanc, et chaque coupe tombe quand la basse revient ;
//   - les mots arrivent un à un, flous puis nets ; un grand mot se monte lettre par lettre ;
//   - pendant la pause de la musique (le « break »), un chiffre clé monte et l'image bugue sur chaque clic aigu
//     (couleurs séparées, bandes qui glissent, flash inversé) ;
//   - au drop, un mot s'écrase à l'écran en tremblant ; puis une ronde de mots-clés, et la fin avec un bouton cliqué.
// Sans musique, le même montage suit un tempo régulier.
import { clamp, ease, font, timeline, DISPLAY } from './engine.js';
import { pickWindow, windowed } from './musicmap.js';

export const RYTHME_DEFAULTS = {
  fr: ['Ce mois-ci, les créateurs prennent la main.', 'HACKATHON / 15 déc. → 25 déc.', 'Et chaque équipe a une arme secrète.', 'Trouve les failles avant les pirates.', 'gratuit', 'Contrats, Sites, API, Portefeuilles, Images sans fond, Vidéos motion', 'Inscris-toi'],
  en: ['This month, the builders take over.', 'HACKATHON / Dec 15 → Dec 25', 'And every team gets a secret weapon.', 'Find the flaws before hackers do.', 'free', 'Contracts, Websites, APIs, Wallets, Images without background, Motion videos', 'Apply now'],
};

const rnd = i => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };
const since = (arr, t, w) => { let g = 0; for (const c of arr) { const d = t - c; if (d >= 0 && d < w * 6) g = Math.max(g, Math.exp(-d / w)); } return g; };
const lastIdx = (arr, t) => { let k = -1; for (let i = 0; i < arr.length; i++) if (arr[i] <= t) k = i; return k; };
const back = x => { x = clamp(x); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

function ground(S, dark) {
  const g = S.g, W = S.W, H = S.H;
  if (dark) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); const r = g.createRadialGradient(W / 2, H * 1.15, 0, W / 2, H * 1.15, H * 0.9); r.addColorStop(0, '#1c1c20'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, W, H); }
  else { const l = g.createLinearGradient(0, H, 0, 0); l.addColorStop(0, '#d9d9de'); l.addColorStop(0.3, '#f1f1f3'); l.addColorStop(0.6, '#ffffff'); g.fillStyle = l; g.fillRect(0, 0, W, H); }
}
function fit(S, text, size, maxW, weight) { font(S, size, weight, DISPLAY); const w = S.g.measureText(text).width; if (w > maxW) { size *= maxW / w; font(S, size, weight, DISPLAY); } return size; }
// mots qui arrivent un à un, flous puis nets
function words(S, text, t, y, size, { color, weight = 600, step = 0.1, dur = 0.45, maxW = S.W * 0.86 } = {}) {
  const g = S.g, U = S.U; size = fit(S, text, size, maxW, weight);
  const ws = text.split(/\s+/), sp = g.measureText(' ').width, wd = ws.map(w => g.measureText(w).width);
  let x = S.W / 2 - (wd.reduce((a, b) => a + b, 0) + sp * (ws.length - 1)) / 2;
  g.textBaseline = 'middle'; g.textAlign = 'left';
  ws.forEach((w, i) => { const p = ease.out(clamp((t - i * step) / dur)); if (p > 0) { g.save(); g.globalAlpha = p; g.fillStyle = color; if ('filter' in g && p < 1) g.filter = `blur(${Math.round((1 - p) * 9 * U)}px)`; g.fillText(w, x, y + (1 - p) * 24 * U); g.restore(); } x += wd[i] + sp; });
}
// grand mot monté lettre par lettre
function letters(S, text, t, y, size, color) {
  const g = S.g, U = S.U; size = fit(S, text, size, S.W * 0.84, 800);
  const cs = [...text], wd = cs.map(c => g.measureText(c).width); let x = S.W / 2 - wd.reduce((a, b) => a + b, 0) / 2;
  g.textBaseline = 'middle'; g.textAlign = 'left';
  cs.forEach((c, i) => { const p = ease.out(clamp((t - i * 0.05) / 0.5)); if (p > 0) { g.save(); g.globalAlpha = p; g.fillStyle = color; if ('filter' in g && p < 1) g.filter = `blur(${Math.round((1 - p) * 12 * U)}px)`; g.fillText(c, x, y + (1 - p) * 110 * U); g.restore(); } x += wd[i]; });
}
function pill(S, text, cx, cy, size, dark, p = 1) {
  const g = S.g, U = S.U; font(S, size, 500, DISPLAY); const w = g.measureText(text).width + 60 * U, h = size * S.T * 1.9;
  g.save(); g.globalAlpha = p; g.translate(cx, cy + (1 - p) * 24 * U);
  g.shadowColor = dark ? 'transparent' : 'rgba(0,0,0,.10)'; g.shadowBlur = 30 * U; g.shadowOffsetY = 8 * U;
  g.fillStyle = dark ? '#141416' : '#fff'; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, h / 2); g.fill(); g.shadowColor = 'transparent';
  g.strokeStyle = dark ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.08)'; g.lineWidth = 1.5 * U; g.stroke();
  g.fillStyle = dark ? '#fff' : '#0b0b0c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 1); g.restore();
  return w;
}
// image teintée (rouge ou cyan), gardée en cache
function tint(img, color) {
  img._tint = img._tint || {}; if (img._tint[color]) return img._tint[color];
  const w = img.width, h = img.height, c = (typeof OffscreenCanvas !== 'undefined') ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, w, h);
  return (img._tint[color] = c);
}
// l'image qui bugue : couleurs séparées, bandes qui glissent
function glitchImage(S, img, x, y, w, h, gl, seed) {
  const g = S.g, U = S.U;
  if (gl > 0.05) {
    const sp = (10 + 30 * gl) * U;
    g.save(); g.globalAlpha = 0.8 * gl; g.drawImage(tint(img, '#ff0046'), x + sp, y, w, h); g.drawImage(tint(img, '#00ebff'), x - sp, y, w, h); g.restore();
  }
  g.save(); g.globalAlpha = 1 - 0.3 * gl; g.drawImage(img, x, y, w, h); g.restore();
  if (gl > 0.25) for (let i = 0; i < 6; i++) {
    if (rnd(seed * 9 + i) < 0.35) continue;
    const sy = img.height * i / 6, sh = img.height / 6, dy = y + h * i / 6, dh = h / 6, dx = (rnd(seed * 13 + i) - 0.5) * 160 * U * gl;
    g.drawImage(img, 0, sy, img.width, sh, x + dx, dy, w, dh);
  }
}
const invert = S => { const g = S.g; g.save(); g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(0, 0, S.W, S.H); g.restore(); };
const contain = (img, maxW, maxH) => { const k = Math.min(maxW / img.width, maxH / img.height); return [img.width * k, img.height * k]; };

export function rythme(S, I) {
  const W = S.W, H = S.H, U = S.U, lang = I.lang === 'en' ? 'en' : 'fr';
  const all = (I.lines?.length ? I.lines : RYTHME_DEFAULTS[lang]).map(s => String(s).trim()).filter(Boolean);
  const imgs = (I.media || []).filter(m => m.kind === 'img').map(m => m.el);
  const logo = I.logo?.el || null, brand = I.brand || '';
  const isChips = l => l.split(/\s*[,|]\s*/).filter(Boolean).length >= 4;
  const isSlam = l => !/\s/.test(l) && l.length <= 12 && !/\//.test(l);
  const cta = I.end || (all.length > 2 ? all[all.length - 1] : (lang === 'en' ? 'Try it' : 'Essaie'));
  let body = I.end ? all : all.slice(0, -1);
  const slam = body.find(isSlam) || brand || (lang === 'en' ? 'Now' : 'Maintenant');
  const chips = body.find(isChips); body = body.filter(l => l !== slam && l !== chips);
  const num = I.number; // [valeur, libellé] ou null

  // durée visée, puis passage de la musique et carte des temps forts
  const beat = (() => { let b = S.beat || 0.5; while (b < 0.4) b *= 2; while (b > 0.8) b /= 2; return b; })();
  const want = clamp(body.length * 3.6 + (num || imgs.length ? 10 : 0) + 4 + (chips ? 3.5 : 0) + 6, 15, I.maxSeconds || 60);
  const full = S.map || null, start = full ? pickWindow(full, want, body.length * 3.2) : 0, M = full ? windowed(full, start, want) : null;
  const clicks = M ? M.clicks : [], kicks = M ? M.kicks : [];
  const bar = (M && M.bar) || beat * 4;

  // découpe : retours de basse avant la pause, puis la pause, puis des mesures
  const cuts = [];
  if (M && M.hits.length) { let last = 0; for (const h of M.hits) if (h - last >= 1.6 && (!M.brk || h < M.brk.start - 0.5)) { cuts.push(h); last = h; } }
  const brkStart = M?.brk ? M.brk.start : null, drop = M?.drop ?? null;
  const pre = body.map((l, i) => ({ kind: /\//.test(l) ? 'big' : 'words', line: l, img: i > 0 ? imgs[i - 1] : null, first: i === 0 }));
  const scenes = [];
  const add = (kind, dur, data) => scenes.push({ kind, dur, ...data });
  // avant la pause
  let t = 0, ci = 0;
  const firstCut = cuts.length && cuts[0] < 2.5 ? cuts[0] : 0; // la vidéo démarre avec la musique
  if (firstCut) { t = firstCut; ci = 1; }
  const prePlan = [];
  for (const sc of pre) {
    let end = cuts[ci] !== undefined && (!brkStart || cuts[ci] < brkStart) ? cuts[ci] : null;
    if (end !== null && end - t < 1.6) { ci++; end = cuts[ci] !== undefined && (!brkStart || cuts[ci] < brkStart) ? cuts[ci] : null; }
    const dur = end !== null ? end - t : Math.max(2.8, bar);
    prePlan.push([sc, dur]); t += dur; if (end !== null) ci++;
  }
  if (firstCut && prePlan.length) prePlan[0][1] += firstCut;
  // les phrases remplissent exactement le temps avant la pause, pour que le chiffre tombe dessus
  const sumPre = prePlan.reduce((a, x) => a + x[1], 0);
  if (brkStart !== null && sumPre > 0) { const r = brkStart / sumPre; if (r > 0.45 && r < 2.6) prePlan.forEach(x => { x[1] *= r; }); }
  for (const [sc, d] of prePlan) add(sc.kind, d, sc);
  // la pause : chiffre clé et image qui bugue
  const hero = imgs[0] || logo;
  if (num || hero) {
    const total = scenes.reduce((a, s) => a + s.dur, 0);
    let dur = brkStart !== null && drop !== null ? drop - total : Math.max(5, bar * 2);
    if (dur < 3) dur = Math.max(5, bar * 2);
    add('break', dur, { line: lang === 'en' ? 'And the best part?' : 'Et le meilleur ?' });
  }
  add('slam', bar * 1.5, { line: slam });
  if (chips) add('chips', bar, { line: chips });
  add('end', Math.max(4, bar * 1.6), { line: cta });

  const dark = i => i % 2 === 0;
  const tl = timeline(scenes.map((sc, i) => ({ dur: sc.dur, tin: null, draw: (S, t, d, T) => {
    const g = S.g, dk = dark(i), ink = dk ? '#ffffff' : '#0b0b0c', soft = dk ? '#9a9aa2' : '#55555c';
    const punch = 1 + 0.018 * since(kicks, T, 0.11);
    ground(S, dk); g.save(); g.translate(W / 2, H / 2); g.scale(punch, punch); g.translate(-W / 2, -H / 2);
    const gl = since(clicks, T, 0.09), cix = lastIdx(clicks, T);
    if (sc.kind === 'words') {
      if (sc.img) {
        words(S, sc.line, t, H * 0.12, 64, { color: ink });
        const [w, h] = contain(sc.img, W * 0.5, H * 0.62), p = ease.out(clamp((t - 0.15) / 0.5));
        g.save(); g.globalAlpha = p; glitchImage(S, sc.img, W / 2 - w / 2, H * 0.56 - h / 2 + (1 - p) * 50 * U + Math.sin(t * 2) * 6 * U, w, h, gl, cix); g.restore();
      } else {
        const p = sc.first && logo ? back(clamp((t - d * 0.62) / 0.45)) : 0, fo = sc.first && logo ? clamp((t - d * 0.48) / 0.2) : 0;
        if (fo < 1) { g.save(); g.globalAlpha = 1 - fo; if ('filter' in g && fo > 0) g.filter = `blur(${Math.round(fo * 10 * U)}px)`; words(S, sc.line, t, H / 2, 92, { color: ink }); g.restore(); }
        if (p > 0 && logo) { const [w, h] = contain(logo, H * 0.3, H * 0.3), k = 0.4 + 0.6 * p; g.save(); g.globalAlpha = clamp(p); g.translate(W / 2, H / 2); g.rotate((1 - p) * -0.2); g.scale(k, k); g.drawImage(logo, -w / 2, -h / 2, w, h); g.restore(); }
      }
    }
    if (sc.kind === 'big') {
      const [word, sub] = sc.line.split('/').map(s => s.trim());
      const z = 1.06 - 0.06 * ease.out(t / d); g.save(); g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-W / 2, -H / 2);
      if (brand) words(S, brand, t, H * 0.25, 54, { color: soft, weight: 500 });
      letters(S, word.toUpperCase(), t - 0.3, H * 0.43, 240, ink);
      if (sub) pill(S, sub, W / 2, H * 0.66, 42, dk, ease.out(clamp((t - 1.0) / 0.5)));
      g.restore();
    }
    if (sc.kind === 'break') {
      const q = 1 - clamp((t - Math.min(3, d * 0.3) + 0.3) / 0.3);
      if (q > 0) { g.save(); g.globalAlpha = q; words(S, sc.line, t, H / 2, 88, { color: ink, step: 0.22, dur: 0.8 }); g.restore(); }
      const t0 = Math.min(3, d * 0.3), on = t >= t0;
      if (on && hero) {
        const p = ease.out(clamp((t - t0) / 0.35)), [w, h] = contain(hero, H * 0.42, H * 0.42), jx = gl * (rnd(cix) - 0.5) * 60 * U, jy = gl * (rnd(cix + 7) - 0.5) * 24 * U;
        const cy = num ? H * 0.3 : H * 0.48;
        g.save(); g.translate(W / 2 + jx, cy + (1 - p) * 280 * U + jy); g.rotate(Math.sin(t * 1.6) * 0.03 + gl * (rnd(cix + 3) - 0.5) * 0.1); g.scale((0.7 + 0.3 * p) * (1 + 0.06 * gl), (0.7 + 0.3 * p) * (1 + 0.06 * gl));
        glitchImage(S, hero, -w / 2, -h / 2, w, h, gl, cix); g.restore();
      }
      if (on && num) {
        const pv = ease.inOut(clamp((t - t0) / Math.max(1, d - t0 - 1.2))), v = Math.round(num[0] * pv);
        const cur = I.currency || '', nb = v.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR'), txt = /^[$£¥₦]$/.test(cur) ? cur + nb : cur ? `${nb} ${cur.toUpperCase().replace('€', '€')}` : nb;
        font(S, 210, 800, DISPLAY); g.textAlign = 'center'; g.textBaseline = 'middle';
        const nx = W / 2 + gl * (rnd(cix + 11) - 0.5) * 40 * U, ny = H * 0.68;
        if (gl > 0.05) { g.save(); g.globalAlpha = 0.8 * gl; g.fillStyle = '#ff0046'; g.fillText(txt, nx + 6 * U * gl, ny); g.fillStyle = '#00ebff'; g.fillText(txt, nx - 6 * U * gl, ny); g.restore(); }
        g.fillStyle = ink; g.fillText(txt, nx, ny);
        if (num[1]) { const p = ease.out(clamp((t - (d - 1.1)) / 0.4)); if (p > 0) { g.save(); g.globalAlpha = p; font(S, 40, 500, DISPLAY); g.fillStyle = soft; g.fillText(num[1], W / 2, H * 0.84 + (1 - p) * 20 * U); g.restore(); } }
      }
      if (gl > 0.05) { g.save(); g.globalAlpha = gl * 0.5; g.fillStyle = dk ? '#fff' : '#000'; for (let y = 0; y < H; y += 6 * U) g.fillRect(0, y, W, 2 * U * 0.5); g.restore(); }
    }
    if (sc.kind === 'slam') {
      const p = back(clamp(t / 0.22)), sh = t < 1 ? Math.exp(-t / 0.18) : 0, out = ease.inOut(clamp((t - d + 0.5) / 0.5));
      const size = fit(S, sc.line, 400, W * 0.8, 800);
      g.save(); g.globalAlpha = clamp(p) * (1 - out); g.translate(W / 2 + Math.sin(t * 90) * 30 * U * sh, H / 2 + Math.cos(t * 70) * 18 * U * sh); g.scale(1.6 - 0.6 * p, 1.6 - 0.6 * p);
      font(S, size, 800, DISPLAY); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sc.line, 0, 0); g.restore();
    }
    if (sc.kind === 'chips') {
      const items = sc.line.split(/\s*[,|]\s*/).filter(Boolean);
      items.forEach((c, k) => {
        const a = k / items.length * Math.PI * 2 + t * 0.32, p = ease.out(clamp((t - 0.05 - k * 0.07) / 0.55));
        const rx = W * 0.42 * (0.75 + 0.25 * p), ry = H * 0.37 * (0.75 + 0.25 * p);
        g.save(); g.globalAlpha = p; g.translate(W / 2 + Math.cos(a) * rx, H * 0.48 + Math.sin(a) * ry); const s = 0.85 + 0.15 * p; g.scale(s, s); pill(S, c, 0, 0, 34, dk); g.restore();
      });
      if (brand) words(S, brand, t - 0.4, H * 0.48, 90, { color: ink, weight: 800 });
    }
    if (sc.kind === 'end') {
      let y = H * 0.3;
      if (logo) { const [w, h] = contain(logo, H * 0.2, H * 0.2), p = back(clamp(t / 0.5)); g.save(); g.globalAlpha = clamp(p); g.translate(W / 2, y); g.scale(0.6 + 0.4 * p, 0.6 + 0.4 * p); g.drawImage(logo, -w / 2, -h / 2, w, h); g.restore(); }
      if (brand) words(S, brand, t - 0.4, H * 0.52, 96, { color: ink, weight: 800 });
      const bp = ease.out(clamp((t - 1.0) / 0.45)), click = clamp((t - 2.4) / 0.15) - clamp((t - 2.6) / 0.2);
      g.save(); g.translate(W / 2, H * 0.72); g.scale(1 - 0.08 * click, 1 - 0.08 * click); g.translate(-W / 2, -H * 0.72);
      const bw = pill(S, sc.line, W / 2, H * 0.72, 44, !dk, bp); g.restore();
      // curseur qui vient cliquer
      const mp = ease.inOut(clamp((t - 1.5) / 0.8)), cx = W * 0.8 - (W * 0.8 - W / 2 - bw * 0.3) * mp, cy = H * 0.95 - (H * 0.95 - H * 0.74) * mp;
      if (t > 1.45) { g.save(); g.translate(cx, cy); const k = (1 - 0.15 * click) * 1.6 * U; g.scale(k, k); g.beginPath(); g.moveTo(0, 0); g.lineTo(15, 8); g.lineTo(8.5, 9.6); g.lineTo(5.8, 16); g.closePath(); g.fillStyle = dk ? '#0b0b0c' : '#fff'; g.fill(); g.strokeStyle = dk ? '#fff' : '#000'; g.lineWidth = 1.2; g.stroke(); g.restore(); }
      const fo = clamp((t - d + 0.8) / 0.8); if (fo > 0) { g.save(); g.globalAlpha = fo; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.restore(); }
    }
    g.restore();
    if (sc.kind === 'break' && clicks.some(c => T >= c && T - c < 0.05)) invert(S);
  } })), I.maxSeconds || 60);
  tl.musicAt = start;
  return tl;
}
