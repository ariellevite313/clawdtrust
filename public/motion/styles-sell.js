// Styles « vendeur » : présenter ses produits un par un, avec des messages qui donnent envie d'acheter.
// galerie : fond noir, mur de cartes courbe qui tourne, un produit au centre (zoom sur le produit), cartes qui s'envolent.
// vitrine : fonds gris clair et noir, petits textes, champ qui s'écrit, cartes qui flottent, éventail, défilé, signature.
// Les extraits vidéo sont toujours lus au temps global de la vidéo : une même vidéo n'est jamais demandée à deux instants.
import { clamp, lerp, ease, rnd, font, cover, timeline, DISPLAY } from './engine.js';
import { camera, plane } from './space.js';
import { productOf, endLines, hookOf, kindOf } from './sell.js';
import { paintBg } from './palette.js';

const SCRIPT = '"Snell Roundhand", "Segoe Script", "Brush Script MT", "URW Chancery L", cursive';
function placeholder(S, x, y, w, h, i) { const g = S.g, gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, `hsl(${(i * 67) % 360} 60% 55%)`); gr.addColorStop(1, `hsl(${(i * 67 + 50) % 360} 60% 35%)`); g.fillStyle = gr; g.fillRect(x, y, w, h); }
const draw = (S, m, x, y, w, h, o, i = 0) => m ? cover(S, m, x, y, w, h, o) : placeholder(S, x, y, w, h, i);
// mots qui sortent du flou l'un après l'autre ; *mot* en couleur
function words(S, str, x, y, size, t, color, accent, weight = 500) {
  const g = S.g, toks = String(str || '').split(' ').filter(Boolean).map(w => ({ w: w.replace(/\*/g, ''), em: /\*/.test(w) }));
  font(S, size, weight, DISPLAY); let ws = toks.map(k => g.measureText(k.w).width), gap = size * 0.27 * S.T, tw = ws.reduce((a, b) => a + b, 0) + gap * (toks.length - 1);
  const k = tw > S.W * 0.9 ? S.W * 0.9 / tw : 1; if (k < 1) { size *= k; font(S, size, weight, DISPLAY); ws = ws.map(w => w * k); gap *= k; tw *= k; }
  let cx = x - tw / 2;
  toks.forEach((tk, i) => { const p = clamp((t - i * 0.09) / 0.4), e = ease.out(p); if (p > 0) { g.save(); g.globalAlpha = p; if (p < 1) g.filter = `blur(${((1 - e) * 8 * S.U).toFixed(1)}px)`; font(S, size, weight, DISPLAY); g.fillStyle = tk.em ? accent : color; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(tk.w, cx, y + (1 - e) * 10 * S.U); g.restore(); } cx += ws[i] + gap; });
}

// liste des produits : un par photo ou extrait, avec son nom et ses deux phrases
function products(I) {
  const n = Math.min(I.media.length || 1, 12), seen = {};
  // deux produits de la même famille n'ont pas la même phrase
  return Array.from({ length: n }, (_, i) => { const line = I.lines[i] || '', k = kindOf(line.split('|')[0]); seen[k] = (seen[k] ?? -1) + 1; return { ...productOf(line, I.season || 'toujours', I.lang, seen[k] + (I.seed || 0)), m: I.media[i] || null, i }; });
}

export function galerie(S, I) {
  const bgFill = S => (I.bg ? paintBg(S, I.bg) : (S.g.fillStyle = '#121213', S.g.fillRect(0, 0, S.W, S.H))); // fond décrit par la personne, sinon noir
  const W = S.W, H = S.H, U = S.U, V = S.vertical, PINK = I.accent && I.accent !== '#000000' ? I.accent : '#ff7fb0', BG = '#121213';
  const P = products(I), n = P.length, per = Math.max(5, Math.min(10, (I.maxSeconds || 60) / n)), pool = I.media.length ? I.media : [null];
  const brand = I.brand || '', contact = I.contact || '', end = endLines(I.season || 'toujours', I.lang);
  const head = (S, a = 1) => { const g = S.g; g.save(); g.globalAlpha = a; g.fillStyle = 'rgba(255,255,255,0.45)'; for (let k = 0; k < 4; k++) g.fillRect(W * 0.1, (38 + k * 7) * U, (34 - k * 6) * U, 2 * U);
    font(S, 26, 500, DISPLAY); g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(brand || 'Collection', W * 0.1, 72 * U); g.fillText(I.lang === 'en' ? '+ Motion' : '+ Nouveautés', W * 0.1 - 42 * U, 102 * U); g.restore(); };
  const dots = (S, T, i) => { const g = S.g, k = 6, r = 20 * U, gap = 50 * U, x0 = W * 0.5 - (k - 1) * gap / 2 + (V ? 60 : 40) * U, y = (V ? 150 : 104) * U, act = Math.floor(T / 0.9);
    for (let j = 0; j < k; j++) { const m = pool[(i + j + act) % pool.length]; g.save(); g.translate(x0 + j * gap, y); g.beginPath(); g.arc(0, 0, r, 0, 7); g.clip(); draw(S, m, -r, -r, 2 * r, 2 * r, { t: T }, j); g.restore();
      if (j === 0) { g.save(); g.strokeStyle = PINK; g.lineWidth = 2 * U; g.beginPath(); g.arc(x0, y, r + 5 * U, 0, 7); g.stroke(); g.restore(); } } };
  const cardW = V ? W * 0.62 : W * 0.27, cardH = Math.min(cardW * 1.6, H * (V ? 0.5 : 0.58)), cy = H * (V ? 0.44 : 0.47);
  const scenes = [];
  P.forEach((p, i) => {
    const last = i === n - 1, wall = Math.min(1.8, per * 0.18), fly = last ? 0 : Math.min(1.8, per * 0.18), hold = per - wall - fly - (last ? 2.6 : 0);
    const others = k => pool[(i + 1 + k) % pool.length];
    scenes.push({ dur: wall, tin: i ? 'zoom' : undefined, draw: (S, t, d, T) => { const g = S.g; bgFill(S); head(S, i ? 1 : clamp(t / 0.5));
      const C = camera(S, { z: -W * 0.35 }), N = 14, R = Math.max(W, H * 0.8) * 0.95, cw = Math.max(W, H * 0.8) * 0.43, ch = cw * 1.3, k = clamp(t / d), spin = (1 - Math.pow(1 - k, 3)) * 1.6 + i * 0.7;
      for (const trail of [0.16, 0.08, 0]) for (let j = 0; j < N; j++) { const a = j / N * Math.PI * 2 + spin - trail * (1 - k) - 0.6 * (1 - k), z = Math.cos(a) * R; if (z < R * 0.25) continue;
        plane(S, C, { at: [Math.sin(a) * R, 0, z], w: cw, h: ch, ry: -a * 180 / Math.PI, r: 4 * U, src: j === 0 ? p.m : others(j), fill: '#222', shadow: trail ? 0 : 0.35, alpha: trail ? 0.3 : 1, t: T, shine: false }); }
      const out = ease.inOut(clamp((t - d + 0.6) / 0.6)); if (out > 0) { const w2 = lerp(cardW * 0.6, cardW, out), h2 = w2 * cardH / cardW; g.save(); g.globalAlpha = out; draw(S, p.m, W / 2 - w2 / 2, cy - h2 / 2, w2, h2, { t: T, radius: 4 * U }, i); g.restore(); }
    } });
    scenes.push({ dur: hold, draw: (S, t, d, T) => { const g = S.g; bgFill(S); head(S); dots(S, T, i);
      g.save(); g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 50 * U; g.fillStyle = '#000'; g.fillRect(W / 2 - cardW / 2, cy - cardH / 2, cardW, cardH); g.restore();
      // zoom sur le produit : on s'approche, on reste, on recule un peu
      const zp = 1 + 0.6 * ease.inOut(clamp((t - 1.2) / 1.6)) - 0.38 * ease.inOut(clamp((t - d + 1.5) / 1.2)), z = p.m?.kind === 'video' ? 1 : 1.02 + 0.05 * t / d;
      draw(S, p.m, W / 2 - cardW / 2, cy - cardH / 2, cardW, cardH, { t: T, radius: 4 * U, zoom: z * zp, px: 0.5, py: 0.45 }, i);
      g.save(); g.globalAlpha = ease.out(clamp((t - 0.3) / 0.5)); g.textBaseline = 'top';
      if (V) { font(S, 22, 500, DISPLAY); g.fillStyle = 'rgba(255,255,255,0.55)'; g.textAlign = 'center'; g.fillText(`${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`, W / 2, cy - cardH / 2 - 56 * U); font(S, 30, 600, DISPLAY); g.fillStyle = '#fff'; g.fillText(p.name, W / 2, cy + cardH / 2 + 24 * U); }
      else { const x = W / 2 - cardW / 2 - 30 * U, y0 = cy - cardH / 2; font(S, 22, 500, DISPLAY); g.fillStyle = 'rgba(255,255,255,0.55)'; g.textAlign = 'right'; g.fillText(`${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`, x, y0);
        const nw = p.name.split(' '); font(S, 30, 600, DISPLAY); g.fillStyle = '#fff'; g.fillText(nw.slice(0, 2).join(' '), x, y0 + 34 * U); g.fillText(nw.slice(2).join(' '), x, y0 + 72 * U); }
      g.restore();
      const my = cy + cardH / 2 + (V ? 110 : 62) * U;
      words(S, p.msg, W / 2, my, 38, t - 0.9, '#fff', PINK); if (p.msg2) words(S, p.msg2, W / 2, my + 50 * U, 38, t - 1.8, PINK, PINK);
      if (contact) { g.save(); g.globalAlpha = ease.out(clamp((t - 3.0) / 0.5)); font(S, 22, 500, DISPLAY); g.textBaseline = 'top';
        if (V) { g.textAlign = 'center'; g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillText(contact, W / 2, my + 110 * U); }
        else { g.textAlign = 'left'; g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillText(I.lang === 'en' ? 'Order now' : 'Commande ici', W / 2 + cardW / 2 + 30 * U, cy + cardH / 2 - 60 * U); g.fillStyle = '#fff'; g.fillText(contact, W / 2 + cardW / 2 + 30 * U, cy + cardH / 2 - 30 * U); }
        g.restore(); }
    } });
    if (fly) scenes.push({ dur: fly, tin: 'blur', draw: (S, t, d, T) => { const g = S.g; bgFill(S); head(S);
      const C = camera(S, { z: -W * 0.75 }), cw = (V ? W * 0.5 : W * 0.24), ch = cw * 1.3, items = [];
      for (let j = 0; j < 10; j++) { const a = ease.out(clamp((t - j * 0.05) / 0.8)), s = j + i * 13;
        items.push({ j, at: [lerp((rnd(s + 1) - 0.5) * W * 2.4, (rnd(s + 11) - 0.5) * W * 0.32, a), lerp((rnd(s + 5) - 0.5) * H * 1.6, (rnd(s + 17) - 0.5) * H * 0.3, a), lerp(-W * 0.5, j * 30 * U, a)], ry: lerp(90, (rnd(s + 3) - 0.5) * 80, a) + t * 25 * (j % 2 ? 1 : -1), rx: (rnd(s + 7) - 0.5) * 50, rz: (rnd(s + 9) - 0.5) * 40 }); }
      items.sort((a, b) => b.at[2] - a.at[2]).forEach(o => plane(S, C, { at: o.at, w: cw, h: ch, rx: o.rx, ry: o.ry, rz: o.rz, r: 4 * U, src: o.j === 0 ? p.m : others(o.j), fill: '#222', shadow: 0.45, t: T }));
    } });
  });
  scenes.push({ dur: 2.6, tin: 'blur', draw: (S, t) => { const g = S.g; bgFill(S); head(S);
    const L = 110 * U; g.save(); g.globalAlpha = ease.out(clamp(t / 0.4)); if (I.logo) cover(S, I.logo, W / 2 - L / 2, H * 0.26 - L / 2, L, L);
    font(S, 76, 400, SCRIPT); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; if (brand) g.fillText(brand, W / 2, H * 0.37); g.restore();
    words(S, end[0], W / 2, H * 0.52, 44, t - 0.3, '#fff', PINK, 600); words(S, end[1], W / 2, H * 0.59, 44, t - 0.8, PINK, PINK, 600);
    g.save(); g.globalAlpha = ease.out(clamp((t - 1.3) / 0.4)); g.textAlign = 'center'; g.textBaseline = 'middle'; font(S, 26, 500, DISPLAY); g.fillStyle = 'rgba(255,255,255,0.65)'; g.fillText(end[2], W / 2, H * 0.7);
    if (contact) { font(S, 34, 600, DISPLAY); g.fillStyle = '#fff'; g.fillText(contact, W / 2, H * 0.77); } g.restore();
  } });
  return timeline(scenes, I.maxSeconds || 60);
}

export function vitrine(S, I) {
  const W = S.W, H = S.H, U = S.U, PINK = I.accent && I.accent !== '#000000' ? I.accent : '#ff3d8b', INK = '#1d1d1f', LIGHT = '#efedee', FS = 50;
  const P = products(I), pool = I.media.length ? I.media : [null], at = k => pool[k % pool.length];
  const [hook, hook2] = hookOf(I.season || 'toujours', I.lang), end = endLines(I.season || 'toujours', I.lang), brand = I.brand || 'Collection';
  const tile = (S, m, x, y, w, h, T, { rot = 0, alpha = 1, dark = false, i = 0 } = {}) => { const g = S.g; g.save(); g.globalAlpha *= alpha; g.translate(x, y); g.rotate(rot); g.shadowColor = `rgba(0,0,0,${dark ? 0.6 : 0.2})`; g.shadowBlur = 50 * U; g.shadowOffsetY = 20 * U; g.fillStyle = dark ? '#111' : '#fff'; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 30 * U); g.fill(); g.shadowColor = 'transparent'; draw(S, m, -w / 2, -h / 2, w, h, { radius: 30 * U, t: T }, i); g.restore(); };
  const bg = (S, c) => { S.g.fillStyle = c; S.g.fillRect(0, 0, W, H); };
  const typed = (P[0]?.name || (I.lang === 'en' ? 'your name in gold' : 'ton prénom en doré')).toLowerCase();
  const scenes = [];
  scenes.push({ dur: 3.0, draw: (S, t) => { const g = S.g; bg(S, LIGHT); const a = ease.inOut(clamp(t / 1.3)), fade = 1 - clamp((t - 1.4) / 0.6);
    if (fade > 0) { g.save(); g.globalAlpha = fade; g.strokeStyle = PINK; g.lineWidth = 4 * U; g.lineCap = 'round'; g.beginPath(); g.arc(W * 0.95, H * 0.5, Math.min(W, H) * 0.75, Math.PI * 0.72, Math.PI * (0.72 + 0.6 * a)); g.stroke(); g.restore(); }
    words(S, `${I.lang === 'en' ? 'Imagine' : 'Imagine'} ${hook}`, W / 2, H / 2, FS, t - 0.4, INK, PINK); } });
  scenes.push({ dur: 3.6, draw: (S, t) => { const g = S.g; bg(S, '#000'); const tilt = ease.inOut(clamp((t - 2.6) / 1.0)); g.save(); g.translate(W / 2, H / 2); g.rotate(-0.07 * tilt); g.scale(1 + 0.12 * tilt, 1 + 0.12 * tilt); g.translate(-W / 2, -H / 2);
    words(S, 'Imagine', W / 2, H * 0.43, FS, t, '#fff', PINK); const pw = Math.min(W * 0.8, 900 * U) * ease.out(clamp((t - 0.35) / 0.5)), ph = 96 * U;
    if (pw > 10) { g.fillStyle = '#1c1c1e'; g.strokeStyle = '#3a3a3c'; g.lineWidth = 2 * U; g.beginPath(); g.roundRect(W / 2 - pw / 2, H / 2 - ph / 2, pw, ph, 22 * U); g.fill(); g.stroke();
      const bs = 60 * U, bx = W / 2 + pw / 2 - bs - 18 * U; if (pw > W * 0.4) { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(bx, H / 2 - bs / 2, bs, bs, 14 * U); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 5 * U; g.lineCap = 'round'; g.beginPath(); g.moveTo(bx + bs / 2, H / 2 + 14 * U); g.lineTo(bx + bs / 2, H / 2 - 14 * U); g.moveTo(bx + bs / 2 - 12 * U, H / 2 - 2 * U); g.lineTo(bx + bs / 2, H / 2 - 14 * U); g.lineTo(bx + bs / 2 + 12 * U, H / 2 - 2 * U); g.stroke(); }
      const s = typed.slice(0, Math.floor(typed.length * clamp((t - 0.8) / 1.3))); font(S, 36, 500, DISPLAY); g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(s, W / 2 - pw / 2 + 32 * U, H / 2 + 2 * U); }
    words(S, hook2, W / 2, H * 0.57, FS, t - 2.1, '#fff', PINK); g.restore(); } });
  scenes.push({ dur: 4.0, draw: (S, t, d, T) => { const g = S.g; bg(S, '#000'); const Q = [[0.2, 0.2, 0.3, -0.1], [0.8, 0.16, 0.26, 0.08], [0.84, 0.44, 0.22, 0.12], [0.16, 0.74, 0.28, 0.06], [0.76, 0.8, 0.3, -0.08], [0.32, 0.92, 0.2, 0.1]], s = Math.min(W, H);
    Q.forEach(([x, y, k, r], i) => { const a = ease.back(clamp((t - 0.15 * i) / 0.6)), dy = (t - d / 2) * (20 + 14 * i) * U * (i % 2 ? 1 : -1); if (a > 0) tile(S, at(i + 1), x * W, y * H + dy, k * s * a, k * s * 1.15 * a, T, { rot: r, dark: true, i }); });
    const r = ease.out(clamp((t - 0.4) / 1.3)); g.save(); g.translate(W / 2, H / 2); g.rotate(lerp(-1.2, -0.08, r)); g.translate(-W / 2, -H / 2);
    words(S, I.lang === 'en' ? 'Just' : 'Il suffit', W / 2, H * 0.47, FS, t - 0.4, '#fff', PINK); words(S, I.lang === 'en' ? 'ask *us*' : 'de *demander*', W / 2, H * 0.53, FS, t - 1.4, '#fff', PINK); g.restore(); } });
  scenes.push({ dur: 2.6, draw: (S, t) => { bg(S, LIGHT); if (t < 1.3) words(S, I.lang === 'en' ? 'and *boom*' : 'et *voilà*', W / 2, H / 2, FS * 1.3, t, INK, PINK); else words(S, I.lang === 'en' ? 'It\'s *ready*' : 'C\'est *prêt*', W / 2, H / 2, FS * 1.3, t - 1.3, INK, PINK); } });
  scenes.push({ dur: 4.0, draw: (S, t, d, T) => { bg(S, LIGHT); const cw = Math.min(W, H) * 0.32, ch = cw * 1.25, open = ease.inOut(clamp((t - 0.9) / 0.9)), cy = H * 0.44, offs = [-2, -1, 1, 2];
    if (open > 0) offs.map((o, k) => ({ o, m: at(k + 1) })).sort((a, b) => Math.abs(b.o) - Math.abs(a.o)).forEach(c => tile(S, c.m, W / 2 + c.o * cw * 0.42 * open, cy, cw * (1 - 0.06 * Math.abs(c.o)), ch * (1 - 0.06 * Math.abs(c.o)), T, { rot: c.o * 0.035 * open, alpha: open }));
    const pop = ease.back(clamp(t / 0.5)); tile(S, at(0), W / 2, cy, cw * pop, ch * pop, T); words(S, I.lang === 'en' ? 'Made for *you*' : 'Fait pour *toi*', W / 2, H * 0.68, FS, t - 1.9, INK, PINK); } });
  const showDur = Math.min(8, Math.max(4, P.length * 1.2)), per = showDur / P.length;
  scenes.push({ dur: showDur, tin: 'blur', draw: (S, t, d, T) => { const g = S.g; bg(S, '#000'); const k = t / per, i0 = Math.floor(k), f = k - i0, pos = Math.min(P.length - 1, i0 + ease.inOut(clamp((f - 0.62) / 0.38)));
    const cw = Math.min(W * 0.64, H * 0.42), ch = cw * 1.3, cy = H * 0.45;
    P.forEach((p, i) => { const o = i - pos; if (Math.abs(o) > 1.6) return; const sc = 1 - Math.min(1, Math.abs(o)) * 0.18; tile(S, p.m, W / 2 + o * Math.max(cw * 1.15, W * 0.3), cy, cw * sc, ch * sc, T, { alpha: 1 - Math.min(1, Math.abs(o)) * 0.55, dark: true, i }); });
    const cur = Math.round(pos), la = 1 - Math.abs(pos - cur) * 2;
    if (la > 0) { g.save(); g.globalAlpha = la; font(S, 46, 600, DISPLAY); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(P[cur].name || '', W / 2, cy + ch / 2 + 70 * U); font(S, 28, 500, DISPLAY); g.fillStyle = PINK; g.fillText(P[cur].msg2 || P[cur].msg || '', W / 2, cy + ch / 2 + 125 * U); g.restore(); } } });
  scenes.push({ dur: 2.8, draw: (S, t) => { const g = S.g; bg(S, LIGHT); font(S, 150, 400, SCRIPT); let sw = g.measureText(brand).width, size = 150; if (sw > W * 0.8) { size *= W * 0.8 / sw; font(S, size, 400, SCRIPT); sw = g.measureText(brand).width; }
    const shift = ease.inOut(clamp((t - 1.5) / 0.7)), L = 120 * U, x0 = W / 2 - sw / 2 + (I.logo ? shift * L * 0.6 : 0);
    g.save(); g.beginPath(); g.rect(x0 - 20 * U, 0, (sw + 40 * U) * ease.inOut(clamp((t - 0.1) / 1.3)), H); g.clip(); g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(brand, x0, H / 2); g.restore();
    if (I.logo && shift > 0) { g.save(); g.globalAlpha = shift; g.filter = 'brightness(0)'; cover(S, I.logo, x0 - L * 1.2, H / 2 - L / 2, L, L); g.restore(); } } });
  scenes.push({ dur: 3.0, draw: (S, t) => { const g = S.g; bg(S, '#000'); const L = 170 * U; g.save(); g.globalAlpha = ease.out(clamp(t / 0.5)); if (I.logo) cover(S, I.logo, W / 2 - L / 2, H * 0.36 - L / 2, L, L);
    font(S, 110, 400, SCRIPT); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(brand, W / 2, H * 0.5); g.restore();
    words(S, end[2], W / 2, H * 0.61, 30, t - 0.6, 'rgba(255,255,255,0.75)', PINK); if (I.contact) words(S, I.contact, W / 2, H * 0.67, 36, t - 1.0, '#fff', PINK, 600); } });
  return timeline(scenes, I.maxSeconds || 60);
}
