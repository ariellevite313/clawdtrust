// Quatre styles appris des vidéos animées les plus partagées (recueil « awesome-opus5-5-videos », licence MIT) :
//   forme   : une seule forme qui ne se coupe jamais et devient tour à tour bouton, chargement, interrupteur, curseur,
//             carte, graphique, notification… (le style « UI states » très repris), en noir et blanc
//   typo    : typographie en mouvement, chaque phrase mise en scène autrement (mot géant, empilement, balayage, rotation)
//   etapes  : vidéo explicative pas à pas, un verre ou une jauge se remplit à chaque étape (le style « recette »)
//   eclats  : révélation du logo, d'abord en fil de fer, puis des éclats arrivent un à un et l'assemblent
import { clamp, lerp, ease, font, cover, timeline, DISPLAY, MONO } from './engine.js';
import { paintBg, readableAccent } from './palette.js';

const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); };
const ground = (S, I, dark = true) => { if (I.bg) return paintBg(S, I.bg); S.g.fillStyle = dark ? '#000' : '#f4f4f2'; S.g.fillRect(0, 0, S.W, S.H); };
const inkOf = (I, dark = true) => (I.bg ? I.ink : dark ? '#ffffff' : '#0b0b0c');
const split = (I, d) => (I.lines?.length ? I.lines : d).map(s => String(s).trim()).filter(Boolean);
function fitText(S, text, size, maxW, weight = 600, fam = DISPLAY) { font(S, size, weight, fam); const w = S.g.measureText(text).width; if (w > maxW) { size *= maxW / w; font(S, size, weight, fam); } return size; }

/* ---------------- forme : une forme, plusieurs états ---------------- */
export const FORME_DEFAULTS = {
  fr: ['Un bouton', 'Ça charge', 'Activé', 'Le bon réglage', 'Une carte', 'Les chiffres montent', 'Tout est prêt', 'Trouve tout'],
  en: ['A button', 'Loading', 'Switched on', 'The right setting', 'A card', 'Numbers go up', 'All set', 'Find anything'],
};
const STATES = ['button', 'loader', 'toggle', 'slider', 'card', 'chart', 'toast', 'search'];
function geo(k, W, H, U) {
  const m = Math.min(W, H);
  return {
    button: { w: m * 0.42, h: m * 0.11, r: m * 0.055 }, loader: { w: m * 0.16, h: m * 0.16, r: m * 0.08 }, toggle: { w: m * 0.22, h: m * 0.11, r: m * 0.055 },
    slider: { w: m * 0.6, h: m * 0.03, r: m * 0.015 }, card: { w: m * 0.5, h: m * 0.34, r: m * 0.04 }, chart: { w: m * 0.5, h: m * 0.34, r: m * 0.04 },
    toast: { w: m * 0.5, h: m * 0.1, r: m * 0.05 }, search: { w: m * 0.6, h: m * 0.1, r: m * 0.05 }, logo: { w: m * 0.2, h: m * 0.2, r: m * 0.05 },
  }[k];
}
export function forme(S, I) {
  const W = S.W, H = S.H, U = S.U, dark = !I.bg || I.ink === '#ffffff', ink = inkOf(I, dark), paper = dark ? '#000' : '#fff';
  const labels = split(I, FORME_DEFAULTS[I.lang === 'en' ? 'en' : 'fr']).slice(0, STATES.length);
  const seq = [...labels.map((l, i) => ({ k: STATES[i % STATES.length], l })), { k: 'logo', l: I.brand || 'ClawdTrust' }];
  const per = 1.5, dur = seq.length * per + 1.2;
  return timeline([{ dur, draw: (S, t) => {
    const g = S.g; ground(S, I, dark);
    const i = Math.min(seq.length - 1, Math.floor(t / per)), lt = t - i * per, cur = seq[i], prev = seq[Math.max(0, i - 1)];
    const m = ease.inOut(clamp(lt / 0.5)), a = geo(prev.k, W, H, U), b = geo(cur.k, W, H, U);
    const w = lerp(i ? a.w : b.w * 0.2, b.w, i ? m : ease.out(clamp(lt / 0.6))), h = lerp(i ? a.h : b.h * 0.2, b.h, i ? m : ease.out(clamp(lt / 0.6))), r = lerp(a.r, b.r, m);
    const x = W / 2 - w / 2, y = H / 2 - h / 2 - H * 0.04;
    // la forme
    g.save(); g.shadowColor = dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)'; g.shadowBlur = 40 * U; rr(g, x, y, w, h, r); g.fillStyle = ink; g.fill(); g.restore();
    const show = ease.out(clamp((lt - 0.45) / 0.3)), k = cur.k;
    g.save(); g.globalAlpha = show; g.fillStyle = paper; g.strokeStyle = paper; g.lineCap = 'round';
    if (k === 'button') { font(S, 30, 600, DISPLAY); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(I.lang === 'en' ? 'Get started' : 'Commencer', W / 2, y + h / 2); }
    if (k === 'loader') { g.lineWidth = 7 * U; const s = t * 5; g.beginPath(); g.arc(W / 2, y + h / 2, w * 0.28, s, s + 4.2); g.stroke(); }
    if (k === 'toggle') { const kp = ease.inOut(clamp((lt - 0.6) / 0.35)); g.beginPath(); g.arc(lerp(x + h / 2, x + w - h / 2, kp), y + h / 2, h * 0.38, 0, 7); g.fill(); }
    if (k === 'slider') { const kp = ease.inOut(clamp((lt - 0.5) / 0.8)); g.globalAlpha = show; g.fillStyle = ink; g.beginPath(); g.arc(lerp(x, x + w * 0.72, kp), y + h / 2, h * 1.6, 0, 7); g.fill(); g.strokeStyle = paper; g.lineWidth = 3 * U; g.stroke(); }
    if (k === 'card') { for (let j = 0; j < 3; j++) { rr(g, x + w * 0.08, y + h * (0.2 + j * 0.22), w * (0.84 - j * 0.2) * ease.out(clamp((lt - 0.5 - j * 0.1) / 0.4)), h * 0.09, h * 0.045); g.fill(); } }
    if (k === 'chart') { const vals = [0.35, 0.55, 0.42, 0.8, 0.95]; vals.forEach((v, j) => { const bh = h * 0.7 * v * ease.out(clamp((lt - 0.5 - j * 0.07) / 0.45)), bw = w * 0.11; rr(g, x + w * 0.1 + j * w * 0.17, y + h * 0.85 - bh, bw, bh, bw * 0.25); g.fill(); }); }
    if (k === 'toast') { g.lineWidth = 6 * U; g.beginPath(); g.arc(x + h * 0.55, y + h / 2, h * 0.24, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x + h * 0.44, y + h * 0.5); g.lineTo(x + h * 0.53, y + h * 0.6); g.lineTo(x + h * 0.68, y + h * 0.4); g.stroke(); font(S, 26, 600, DISPLAY); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(I.lang === 'en' ? 'Saved' : 'Enregistré', x + h * 1.05, y + h / 2); }
    if (k === 'search') { g.lineWidth = 5 * U; g.beginPath(); g.arc(x + h * 0.5, y + h * 0.47, h * 0.17, 0, 7); g.stroke(); g.beginPath(); g.moveTo(x + h * 0.62, y + h * 0.6); g.lineTo(x + h * 0.72, y + h * 0.7); g.stroke(); const q = I.lang === 'en' ? 'Search…' : 'Rechercher…', n = Math.round(q.length * clamp((lt - 0.5) / 0.7)); font(S, 26, 500, DISPLAY); g.textAlign = 'left'; g.textBaseline = 'middle'; g.globalAlpha = show * 0.7; g.fillText(q.slice(0, n), x + h * 0.95, y + h / 2); }
    if (k === 'logo' && I.logo) { g.globalAlpha = show; cover(S, I.logo, x + w * 0.15, y + h * 0.15, w * 0.7, h * 0.7, { radius: 12 * U }); }
    g.restore();
    // la légende, qui sort du flou
    const lp = ease.out(clamp((lt - 0.4) / 0.4)), out = i < seq.length - 1 ? 1 - ease.in(clamp((lt - per + 0.25) / 0.25)) : 1;
    g.save(); g.globalAlpha = lp * out; if (lp < 1) g.filter = `blur(${((1 - lp) * 8 * U).toFixed(1)}px)`;
    const sz = fitText(S, cur.l, k === 'logo' ? 72 : 56, W * 0.86, 600); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(cur.l, W / 2, y + h + (k === 'slider' ? 120 : 80) * U + (1 - lp) * 16 * U); void sz;
    g.restore();
  } }], I.maxSeconds || 60);
}

/* ---------------- typo : chaque phrase mise en scène ---------------- */
export const TYPO_DEFAULTS = {
  fr: ['On ne te le dira pas deux fois.', 'Ton code parle.', 'Les pirates écoutent.', 'Une faille, une seule.', 'Trouve-la avant eux.', 'ClawdTrust.'],
  en: ['Nobody will tell you twice.', 'Your code talks.', 'Hackers listen.', 'One flaw, just one.', 'Find it first.', 'ClawdTrust.'],
};
export function typo(S, I) {
  const W = S.W, H = S.H, U = S.U, dark = !I.bg || I.ink === '#ffffff', ink = inkOf(I, dark), acc = I.accent && I.accent !== ink ? I.accent : ink;
  const lines = split(I, TYPO_DEFAULTS[I.lang === 'en' ? 'en' : 'fr']);
  const scenes = lines.map((line, n) => {
    const words = line.split(/\s+/), dur = clamp(0.9 + words.length * 0.28, 1.3, 3.2), lay = n % 5;
    return { dur, tin: n ? 'impact' : 'blur', draw: (S, t, d) => {
      const g = S.g; ground(S, I, dark); g.fillStyle = ink; g.textBaseline = 'middle';
      const last = words.length - 1, colOf = j => (j === last ? acc : ink);
      if (lay === 0) { // mots qui tombent un à un, centrés
        let size = fitText(S, line, 110, W * 0.88, 800); font(S, size, 800, DISPLAY); const sp = g.measureText(' ').width, ws = words.map(w => g.measureText(w).width); let x = W / 2 - (ws.reduce((a, b) => a + b, 0) + sp * last) / 2;
        words.forEach((w, j) => { const p = ease.out(clamp((t - j * 0.12) / 0.3)); g.save(); g.globalAlpha = p; g.fillStyle = colOf(j); g.textAlign = 'left'; g.fillText(w, x, H / 2 - (1 - p) * 60 * U); g.restore(); x += ws[j] + sp; });
      }
      if (lay === 1) { // empilement à gauche, très gros, qui glisse
        const lh = Math.min(H / (words.length + 1), 170 * U);
        words.forEach((w, j) => { const p = ease.out(clamp((t - j * 0.1) / 0.35)); font(S, lh / U * 0.86, 900, DISPLAY); g.save(); g.globalAlpha = p; g.fillStyle = colOf(j); g.textAlign = 'left'; g.fillText(w.toUpperCase(), W * 0.07 - (1 - p) * 120 * U, H / 2 - (words.length - 1) * lh / 2 + j * lh); g.restore(); });
      }
      if (lay === 2) { // un mot géant à la fois, qui remplit la largeur
        const j = Math.min(last, Math.floor(t / (d / words.length))), w = words[j]; fitText(S, w.toUpperCase(), 400, W * 0.9, 900);
        const lt = t - j * d / words.length, p = ease.out(clamp(lt / 0.18)); g.save(); g.fillStyle = colOf(j); g.textAlign = 'center'; g.translate(W / 2, H / 2); g.scale(1.12 - 0.12 * p, 1.12 - 0.12 * p); g.fillText(w.toUpperCase(), 0, 0); g.restore();
      }
      if (lay === 3) { // balayage : la phrase se dévoile derrière un rideau
        fitText(S, line, 96, W * 0.86, 700); const p = ease.inOut(clamp(t / 0.7)), tw = g.measureText(line).width;
        g.save(); g.beginPath(); g.rect(W / 2 - tw / 2 - 10 * U, 0, (tw + 20 * U) * p, H); g.clip(); g.textAlign = 'center'; g.fillText(line, W / 2, H / 2); g.restore();
        g.fillStyle = acc; g.fillRect(W / 2 - tw / 2 - 10 * U + (tw + 20 * U) * p, H / 2 - 60 * U, 8 * U * (p < 1 ? 1 : 0), 120 * U);
      }
      if (lay === 4) { // la phrase tourne et se pose
        fitText(S, line, 100, W * 0.86, 800); const p = ease.out(clamp(t / 0.6));
        g.save(); g.translate(W / 2, H / 2); g.rotate((1 - p) * -0.5); g.scale(0.6 + 0.4 * p, 0.6 + 0.4 * p); g.globalAlpha = p; g.textAlign = 'center'; g.fillText(line, 0, 0); g.restore();
      }
    } };
  });
  return timeline(scenes, I.maxSeconds || 60);
}

/* ---------------- etapes : explication pas à pas, le verre se remplit ---------------- */
export const ETAPES_DEFAULTS = {
  fr: ['Le problème : une clé oubliée dans le code', '1. Colle ton lien GitHub', '2. ClawdTrust lit chaque fichier', '3. Il trouve les failles', '4. Corrige en un clic', 'Résultat : un code propre'],
  en: ['The problem: a key left in the code', '1. Paste your GitHub link', '2. ClawdTrust reads every file', '3. It finds the flaws', '4. Fix in one click', 'Result: clean code'],
};
const LAYERS = ['#f2c4ce', '#ffd21a', '#ff6f61', '#7cc4ff', '#9caf88', '#b9a7e8', '#d4a72c', '#14b8a6'];
export function etapes(S, I) {
  const W = S.W, H = S.H, U = S.U, V = H > W, dark = I.bg ? I.ink === '#ffffff' : false, ink = inkOf(I, dark);
  const lines = split(I, ETAPES_DEFAULTS[I.lang === 'en' ? 'en' : 'fr']);
  const steps = lines.filter(l => /^\d+[.)]/.test(l)), head = lines.find(l => !/^\d+[.)]/.test(l)) || '', tail = [...lines].reverse().find(l => !/^\d+[.)]/.test(l) && l !== head) || '';
  const cols = I.palette?.length >= 2 ? I.palette : LAYERS;
  const scenes = [];
  if (head) scenes.push({ dur: 2.2, draw: (S, t) => { ground(S, I, dark); const g = S.g, p = ease.out(clamp(t / 0.5)); g.save(); g.globalAlpha = p; fitText(S, head, 64, W * 0.84, 700); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(head, W / 2, H / 2 + (1 - p) * 30 * U); g.restore(); } });
  const sd = 2.1;
  scenes.push({ dur: steps.length * sd + 0.6, draw: (S, t) => {
    const g = S.g; ground(S, I, dark);
    const k = Math.min(steps.length - 1, Math.floor(t / sd)), lt = t - k * sd;
    // le verre (ou la jauge), à gauche ou en haut
    const gw = V ? W * 0.34 : W * 0.2, gh = V ? H * 0.3 : H * 0.6, gx = V ? W / 2 - gw / 2 : W * 0.16, gy = V ? H * 0.12 : H / 2 - gh / 2;
    g.save(); g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + gw * 0.08, gy + gh); g.lineTo(gx + gw * 0.92, gy + gh); g.lineTo(gx + gw, gy); g.closePath(); g.clip();
    for (let j = 0; j <= k; j++) { const fill = j < k ? 1 : ease.inOut(clamp((lt - 0.3) / 0.9)), lh = gh / steps.length; g.fillStyle = cols[j % cols.length]; const top = gy + gh - lh * (j + fill); g.fillRect(gx, top, gw, lh * fill + 1); }
    // la goutte qui tombe
    const dp = clamp((lt - 0.05) / 0.35); if (dp < 1) { g.restore(); g.save(); g.fillStyle = cols[k % cols.length]; g.beginPath(); g.arc(gx + gw / 2, lerp(gy - 80 * U, gy + gh - gh / steps.length * k, ease.in(dp)), 12 * U, 0, 7); g.fill(); }
    g.restore();
    g.strokeStyle = ink; g.lineWidth = 4 * U; g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + gw * 0.08, gy + gh); g.lineTo(gx + gw * 0.92, gy + gh); g.lineTo(gx + gw, gy); g.stroke();
    // numéro et texte de l'étape
    const p = ease.out(clamp(lt / 0.4)), [num, ...rest] = steps[k].split(/(?<=^\d+[.)])\s*/), txt = rest.join(' ');
    const tx = V ? W * 0.08 : W * 0.44, ty = V ? H * 0.58 : H / 2;
    g.save(); g.globalAlpha = p; g.fillStyle = readableAccent(cols[k % cols.length], [dark ? '#000000' : '#f4f4f2']); font(S, V ? 120 : 150, 900, DISPLAY); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(num.replace(/[.)]/, ''), tx, ty - 10 * U + (1 - p) * 30 * U);
    g.fillStyle = ink; fitText(S, txt, 56, W * (V ? 0.84 : 0.5), 650); g.textBaseline = 'top'; g.fillText(txt, tx, ty + 20 * U + (1 - p) * 20 * U);
    // petite barre de progression
    g.globalAlpha = 1; g.fillStyle = dark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.1)'; rr(g, tx, ty + 110 * U, W * (V ? 0.84 : 0.4), 8 * U, 4 * U); g.fill();
    g.fillStyle = ink; rr(g, tx, ty + 110 * U, W * (V ? 0.84 : 0.4) * ((k + ease.out(clamp(lt / 0.8))) / steps.length), 8 * U, 4 * U); g.fill();
    g.restore();
  } });
  if (tail) scenes.push({ dur: 2.4, tin: 'blur', draw: (S, t) => { ground(S, I, dark); const g = S.g, p = ease.out(clamp(t / 0.5)); g.save(); g.globalAlpha = p; fitText(S, tail, 72, W * 0.84, 800); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(tail, W / 2, H / 2); if (I.brand) { font(S, 30, 500, DISPLAY); g.globalAlpha = p * 0.7; g.fillText(I.brand, W / 2, H / 2 + 80 * U); } g.restore(); } });
  return timeline(scenes, I.maxSeconds || 60);
}

/* ---------------- eclats : le logo s'assemble ---------------- */
export function eclats(S, I) {
  const W = S.W, H = S.H, U = S.U, dark = !I.bg || I.ink === '#ffffff', ink = inkOf(I, dark);
  const side = Math.min(W, H) * 0.42, bx = W / 2 - side / 2, by = H / 2 - side / 2 - H * 0.05;
  // le logo (ou le nom) dessiné une fois sur une toile à part
  const off = document.createElement('canvas'); off.width = Math.round(side); off.height = Math.round(side); const og = off.getContext('2d');
  let drawn = false;
  const prep = () => {
    if (drawn) return; drawn = true;
    if (I.logo) { const sub = { ...S, g: og, W: side, H: side }; cover(sub, I.logo, 0, 0, side, side, { radius: side * 0.1 }); }
    else { og.fillStyle = ink; og.beginPath(); og.roundRect(0, 0, side, side, side * 0.18); og.fill(); og.fillStyle = dark ? '#000' : '#fff'; og.font = `800 ${Math.round(side * 0.42)}px ${DISPLAY}`; og.textAlign = 'center'; og.textBaseline = 'middle'; og.fillText((I.brand || 'C').slice(0, 2).toUpperCase(), side / 2, side / 2 + side * 0.03); }
  };
  // des triangles qui pavent le carré, chacun avec son point de départ
  const N = 7, tris = [];
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const x0 = i / N, y0 = j / N, x1 = (i + 1) / N, y1 = (j + 1) / N;
    for (const pts of [[[x0, y0], [x1, y0], [x0, y1]], [[x1, y0], [x1, y1], [x0, y1]]]) tris.push({ pts, dx: (rnd() - 0.5) * 2.4, dy: (rnd() - 0.5) * 2.4, rot: (rnd() - 0.5) * 3, at: 1.2 + rnd() * 1.6 });
  }
  const dur = 6.2;
  return timeline([{ dur, draw: (S, t) => {
    prep(); const g = S.g; ground(S, I, dark);
    // 1. fil de fer
    const wire = clamp(t / 1.1);
    g.save(); g.strokeStyle = ink; g.globalAlpha = 0.5 * (1 - clamp((t - 3) / 0.6)); g.lineWidth = 1.2 * U;
    tris.forEach((tr, k) => { if (k / tris.length > wire) return; g.beginPath(); tr.pts.forEach(([u, v], q) => (q ? g.lineTo : g.moveTo).call(g, bx + u * side, by + v * side)); g.closePath(); g.stroke(); });
    g.restore();
    // 2. les éclats arrivent et s'assemblent
    tris.forEach(tr => {
      const p = ease.out(clamp((t - tr.at) / 0.7)); if (p <= 0) return;
      const cx = tr.pts.reduce((a, q) => a + q[0], 0) / 3, cy = tr.pts.reduce((a, q) => a + q[1], 0) / 3;
      g.save(); g.globalAlpha = p; g.translate(bx + cx * side + (1 - p) * tr.dx * side, by + cy * side + (1 - p) * tr.dy * side); g.rotate((1 - p) * tr.rot); g.translate(-(bx + cx * side), -(by + cy * side));
      g.beginPath(); tr.pts.forEach(([u, v], q) => (q ? g.lineTo : g.moveTo).call(g, bx + u * side, by + v * side)); g.closePath(); g.clip(); g.drawImage(off, bx, by); g.restore();
    });
    // 3. éclair et nom
    const fl = clamp((t - 3.4) / 0.25) * (1 - clamp((t - 3.65) / 0.4));
    if (fl > 0) { g.save(); g.globalAlpha = fl * 0.5; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.restore(); }
    const np = ease.out(clamp((t - 3.7) / 0.6));
    if (np > 0) { g.save(); g.globalAlpha = np; if (np < 1) g.filter = `blur(${((1 - np) * 8 * U).toFixed(1)}px)`; fitText(S, I.brand || 'ClawdTrust', 72, W * 0.8, 700); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(I.brand || 'ClawdTrust', W / 2, by + side + 90 * U);
      if (I.end) { g.filter = 'none'; font(S, 30, 500, DISPLAY); g.globalAlpha = np * 0.7; g.fillText(I.end, W / 2, by + side + 150 * U, W * 0.85); } g.restore(); }
  } }], I.maxSeconds || 60);
}
