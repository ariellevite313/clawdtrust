// Les 4 styles de ClawdTrust, tirés des vidéos modèles : chaque style transforme les textes, photos, extraits,
// logo et musique de l'utilisateur en une suite de scènes calées sur le rythme.
import { cube, coin, pedestal, block } from './objects3d.js';
import { clamp, lerp, ease, prog, rnd, font, condensed, text, cover, card, grain, glow, glitch, flash, cursor, words, scramble, typewriter, counter, timeline, SERIF, MONO, DISPLAY, ANTON, rise, textWidth, gradientFor, sparkles, setSeed } from './engine.js';
import { camera, project, plane, phone, offscreen, rot } from './space.js';
import { drawMove, moveFor, plainLayer } from './camera.js';
import { galerie, vitrine } from './styles-sell.js';
import { annonce, ANNONCE_DEFAULTS } from './styles-launch.js';
import { forme, typo, etapes, eclats, FORME_DEFAULTS, TYPO_DEFAULTS, ETAPES_DEFAULTS } from './styles-ideas.js';
import { rythme, RYTHME_DEFAULTS } from './styles-beat.js';
import { paintBg } from './palette.js';

// taille de texte qui tient dans la largeur
function fit(S, str, size, weight = 600, family, maxW = S.W * 0.86) {
  font(S, size, weight, family); const w = S.g.measureText(str).width;
  return w > maxW ? size * maxW / w : size;
}
// unité de rythme : un temps de la musique, ramené entre 0,4 et 0,8 s
const unit = S => { let b = S.beat || 0.5; while (b < 0.4) b *= 2; while (b > 0.8) b /= 2; return b; };
const pick = (I, i) => I.media.length ? I.media[((i % I.media.length) + I.media.length) % I.media.length] : null;
function placeholder(S, x, y, w, h, i, r = 0) { // pas de photo : un dégradé coloré à la place
  const g = S.g, gr = g.createLinearGradient(x, y, x + w, y + h);
  gr.addColorStop(0, `hsl(${(i * 67) % 360} 70% 55%)`); gr.addColorStop(1, `hsl(${(i * 67 + 50) % 360} 70% 35%)`);
  g.save(); g.fillStyle = gr; g.beginPath(); r ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fill(); g.restore();
}
function media(S, I, i, x, y, w, h, o = {}) { const m = pick(I, i); if (m) cover(S, m, x, y, w, h, o); else placeholder(S, x, y, w, h, i, o.radius || 0); }
// petit zoom lent de toute la scène autour du centre
function drift(S, k) { const g = S.g; g.translate(S.W / 2, S.H / 2); g.scale(k, k); g.translate(-S.W / 2, -S.H / 2); }
const upperWord = s => s.trim().toUpperCase();
const lastWord = s => (s.trim().split(/\s+/).pop() || '').toUpperCase();

export const DEFAULTS = {
  galerie: { fr: ['Bagues en fil doré', 'Collier prénom | Son prénom, en doré, | pour le réveillon.', 'Bracelets fleurs'], en: ['Gold wire rings', 'Name necklace | Her name, in gold, | for the big night.', 'Flower bracelets'], end: { fr: 'Commande maintenant', en: 'Order now' } },
  vitrine: { fr: ['Bagues initiales', 'Collier cerise', 'Gourde à son prénom'], en: ['Initial rings', 'Cherry necklace', 'Name bottle'], end: { fr: 'Commande maintenant', en: 'Order now' } },
  manifeste: { fr: ['Chaque grande chose', 'a commencé par', 'UNE IDÉE', 'et toi, tu attends quoi ? TOI'], en: ['Every big thing', 'started as a', 'TINY IDEA', 'what are we doing with our lives? YOU'], end: { fr: 'CRÉE', en: 'CREATE' } },
  produit: { fr: ['Les outils d\'aujourd\'hui', 'savent travailler avec', 'Textes', 'Images', 'Documents'], en: ['Today\'s tools', 'can work through', 'Text', 'Images', 'Documents'], end: { fr: 'Tout au même endroit.', en: 'All in one place.' } },
  lancement: { fr: ['Pas besoin d\'une équipe de <développeurs/>', 'Pas besoin de mois de travail', 'Juste d\'une IDÉE', '> crée une appli pour ma location de voitures', 'Ta prochaine entreprise peut commencer par une seule phrase'], en: ['You don\'t need a team of <developers/>', 'You don\'t need months of building', 'You just need an IDEA', '> create an app for my car rental business', 'Your next business could start with a single prompt'], end: { fr: 'Publier', en: 'Publish' } },
  histoire: { fr: ['Il était une fois une idée.', 'Personne n\'y croyait.', 'Elle a grandi dans l\'ombre.', 'Puis elle a trouvé la lumière.'], en: ['Once upon a time, there was an idea.', 'Nobody believed in it.', 'It grew in the dark.', 'Then it found the light.'], end: { fr: 'Crois en ce que tu construis.', en: 'Believe in what you build.' } },
  marque: { fr: ['Portefeuille', 'Échange', 'Marché', 'Gagner', 'Connexion', 'Instantané'], en: ['Wallet', 'Swap', 'Market', 'Earn', 'Connect', 'Instant'], end: { fr: 'Studio', en: 'Studio' } },
};
for (const k of ['conte', 'manga', 'horreur', 'docu']) DEFAULTS[k] = DEFAULTS.histoire;
DEFAULTS.annonce = ANNONCE_DEFAULTS;
DEFAULTS.rythme = { ...RYTHME_DEFAULTS, end: { fr: 'Inscris-toi', en: 'Apply now' } }; DEFAULTS.forme = FORME_DEFAULTS; DEFAULTS.typo = TYPO_DEFAULTS; DEFAULTS.etapes = ETAPES_DEFAULTS; DEFAULTS.eclats = { fr: [], en: [] };
// phrase de fin proposée pour chaque style qui n'en avait pas
for (const k of ['forme', 'typo', 'etapes', 'eclats']) DEFAULTS[k] = { ...DEFAULTS[k], end: DEFAULTS[k]?.end?.fr ? DEFAULTS[k].end : { fr: 'Découvre-le', en: 'Check it out' } };
DEFAULTS.surmesure = { fr: [], en: [], end: { fr: '', en: '' } };
DEFAULTS.pitch = {
  fr: ['Tu as une *idée*', 'mais pas d\'équipe pour la construire', '> j\'ai une idée d\'appli', '< super, on commence quand ?', 'Tout est prêt :', '- Site en ligne', '- Paiements', '- Statistiques', '= 12000 utilisateurs', '[Publier]', 'Lance-toi *aujourd\'hui*'],
  en: ['You have an *idea*', 'but no team to build it', '> I have an app idea', '< great, when do we start?', 'Everything is ready:', '- Website live', '- Payments', '- Analytics', '= 12000 users', '[Publish]', 'Launch *today*'],
  end: { fr: 'Disponible maintenant', en: 'Available now' },
};

/* ================= 1. Manifeste : éditorial, noir, blanc et rouge, rythme qui accélère ================= */
function manifeste(S, I) {
  const u = unit(S), red = I.accent || '#ff1a1a', paper = '#e9e7ea', cream = '#efeae0', W = S.W, H = S.H;
  const lines = I.lines.length ? I.lines : DEFAULTS.manifeste[I.lang];
  const scenes = [];
  const editorial = (S, bg) => { // décor de magazine : nom, colonnes de texte gris, barres rouges, vignette
    const g = S.g; g.fillStyle = bg; g.fillRect(0, 0, W, H);
    text(S, I.brand || 'Studio', W * 0.06, H * 0.2, 26, { color: '#888', align: 'left', weight: 500 });
    g.fillStyle = 'rgba(0,0,0,0.07)';
    for (let r = 0; r < 9; r++) g.fillRect(W * 0.06, H * (0.6 + r * 0.03), W * (0.36 - (r % 3) * 0.03), 5 * S.U);
    for (let r = 0; r < 14; r++) g.fillRect(W * 0.8, H * (0.12 + r * 0.025), W * 0.12, 4 * S.U);
    g.fillStyle = red; g.fillRect(W * 0.78, H * 0.05, W * 0.1, 12 * S.U); g.fillRect(W * 0.62, H * 0.82, W * 0.1, 14 * S.U);
    text(S, I.lang === 'fr' ? 'que fait-on de nos vies ?' : 'what are we doing with our lives?', W * 0.61, H * 0.82, 22, { color: '#999', align: 'right', weight: 500 });
  };
  lines.forEach((line, i) => {
    const kind = i % 4;
    if (kind === 0) scenes.push({ dur: 4 * u, draw: (S, t, d) => {
      S.g.save(); drift(S, 1 + 0.04 * t / d); editorial(S, paper); media(S, I, i, W * 0.06, H * 0.06, 90 * S.U, 90 * S.U, { t });
      words(S, line, W / 2, H / 2, fit(S, line, 84, 400, SERIF), prog(t, 0, d * 0.45), { color: '#111', weight: 400, family: SERIF });
      S.g.restore(); grain(S, t, 0.05);
    } });
    if (kind === 1) scenes.push({ dur: 3 * u, draw: (S, t, d) => {
      S.g.fillStyle = '#000'; S.g.fillRect(0, 0, W, H);
      scramble(S, line, W / 2, H / 2, fit(S, line, 44, 500), prog(t, 0.05, d * 0.45), t, { color: '#eee' });
    } });
    if (kind === 2) {
      // grand mot sur des photos qui défilent de plus en plus vite
      const steps = [1.6, 1.1, 0.8, 0.55, 0.4, 0.3, 0.3].map(k => k * u); const total = steps.reduce((a, b) => a + b, 0) + 0.6 * u;
      scenes.push({ dur: total, draw: (S, t, d) => {
        const g = S.g; g.fillStyle = red; g.fillRect(0, 0, W, H);
        const intro = ease.out(prog(t, 0, 0.6 * u));
        let acc = 0.6 * u, idx = 0; for (let k = 0; k < steps.length; k++) { if (t >= acc) idx = k; acc += steps[k]; }
        const x = lerp(W * 0.3, 0, intro), y = lerp(H * 0.25, 0, intro), w = lerp(W * 0.4, W, intro), h = lerp(H * 0.5, H, intro);
        g.save(); if ('filter' in g) g.filter = 'grayscale(0.55) contrast(1.15)';
        media(S, I, i + idx, x, y, w, h, { zoom: 1.08 + 0.05 * (t / d), t }); g.restore();
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x, y, w, h);
        const word = upperWord(line);
        condensed(S, word, W / 2, H * (S.vertical ? 0.78 : 0.8), Math.min(S.vertical ? 260 : 330, 330), { color: '#f4f4f4', squeeze: 0.62, maxW: W * 0.96 });
        grain(S, t, 0.1);
      } });
    }
    if (kind === 3) scenes.push({ dur: 5 * u, draw: (S, t, d) => {
      const g = S.g; editorial(S, cream);
      const head = I.brand ? `${I.brand}?` : (I.lang === 'fr' ? 'c\'est quoi l\'art ?' : 'what is art?');
      condensed(S, head, lerp(W * 1.05, W * 0.94, ease.out(prog(t, 0, d))), H * 0.12, 140, { color: 'rgba(0,0,0,0.22)', align: 'right', squeeze: 0.6 });
      const words2 = line.trim().split(/\s+/), caption = words2.slice(0, -1).join(' ') || line, stamp = lastWord(line);
      typewriter(S, caption, W * 0.06, H * 0.1, 26, prog(t, 0, d * 0.5), t, { color: '#777' });
      // photos qui changent toutes les 0,1 s (effet image par image), puis le mot tamponné
      const cw = Math.min(W, H) * 0.34, ch = cw * 1.15, cx = W / 2 - cw / 2, cy = H / 2 - ch / 2;
      const flick = Math.floor(t / 0.1);
      card(S, cx - 8 * S.U, cy - 8 * S.U, cw + 16 * S.U, ch + 16 * S.U, { r: 4, fill: '#222', shadow: 0.25 });
      g.save(); if ('filter' in g) g.filter = 'grayscale(1) contrast(1.2)'; media(S, I, i + (t < d * 0.45 ? flick : 0), cx, cy, cw, ch, { t }); g.restore();
      media(S, I, i + 3, W * 0.8, H * 0.78, 110 * S.U, 80 * S.U, { t });
      const st = prog(t, d * 0.45, 0.25 * u);
      if (st > 0) {
        const k = lerp(2.2, 1, ease.out(st)), sh = st < 1 ? (rnd(Math.floor(t * 60)) - 0.5) * 10 * S.U : 0;
        g.save(); g.translate(W / 2 + sh, H / 2); g.scale(k, k); g.globalAlpha = clamp(st * 2);
        condensed(S, stamp, 0, 0, 150, { color: '#fff', squeeze: 0.6 }); g.restore();
      }
      grain(S, t, 0.06);
    } });
  });
  // mot de fin qui pulse sur la musique, avec un glitch et un flash
  const end = (I.end || DEFAULTS.manifeste.end[I.lang]).toUpperCase();
  scenes.push({ dur: 8 * u, draw: (S, t, d) => {
    const g = S.g; g.fillStyle = red; g.fillRect(0, 0, W, H);
    const b = t / u, beat = Math.floor(b), ph = b - beat;
    const big = beat === 4 || beat === 5 ? 2.1 : 1, punch = 1 + 0.12 * (1 - ease.out(ph * 3));
    const showLogo = I.logo && t > d - 2 * u;
    if (!showLogo) condensed(S, end, W / 2, H / 2, 130 * big * punch, { color: '#fff', squeeze: 0.6 });
    else { const k = ease.back(prog(t, d - 2 * u, 0.5 * u)), s = Math.min(W, H) * 0.3 * k; cover(S, I.logo, W / 2 - s / 2, H / 2 - s / 2, s, s, { radius: 24 * S.U }); }
    if (beat === 6 && ph < 0.35) glitch(S, 1, beat * 13);
    if (beat === 6) flash(S, ph > 0.35 && ph < 0.6 ? 0.85 : 0);
    grain(S, t, 0.08);
  } });
  return timeline(scenes);
}

/* ================= 2. Présentation produit : blanc épuré, mots en couleur, avion guide ================= */
function produit(S, I) {
  const u = unit(S), acc = I.accent || '#f08a4b', bg = '#fbfbfa', W = S.W, H = S.H;
  const lines = I.lines.length ? I.lines : DEFAULTS.produit[I.lang];
  const plane = (S, T) => { // avion en papier qui se promène
    const g = S.g, x = W * (0.5 + 0.35 * Math.sin(T * 0.7)), y = H * (0.18 + 0.06 * Math.sin(T * 1.3)), a = Math.cos(T * 0.7) * 0.6;
    g.save(); g.translate(x, y); g.rotate(a - 0.5); g.scale(S.U * 1.4, S.U * 1.4);
    g.fillStyle = acc; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(0, 0); g.lineTo(26, 10); g.lineTo(8, 14); g.closePath(); g.fill();
    g.fillStyle = '#f4c3a3'; g.beginPath(); g.moveTo(8, 14); g.lineTo(26, 10); g.lineTo(12, 22); g.closePath(); g.fill(); g.restore();
  };
  const base = (S, T) => { if (I.bg) paintBg(S, I.bg); else { S.g.fillStyle = bg; S.g.fillRect(0, 0, W, H); } plane(S, T); };
  const scenes = [];
  const [l0, l1, ...rest] = lines;
  for (const l of [l0, l1].filter(Boolean)) scenes.push({ dur: 3.5 * u, draw: (S, t, d, T) => { base(S, T); words(S, l, W / 2, H / 2, fit(S, l, 84, 500), prog(t, 0, d * 0.6), { color: '#111', accent: acc, weight: 500 }); } });
  rest.forEach((label, j) => scenes.push({ dur: 3 * u, draw: (S, t, d, T) => {
    base(S, T); const g = S.g, a = ease.out(prog(t, 0, 0.7 * u));
    const vert = S.vertical, lx = vert ? W / 2 : W * 0.3, ly = vert ? H * 0.3 : H / 2;
    text(S, label, lx, ly, 52, { color: '#111', weight: 500, alpha: clamp(t / (0.3 * u)) });
    const cw = vert ? W * 0.7 : W * 0.38, ch = cw * 0.66, cx = vert ? W / 2 - cw / 2 : W * 0.48, cy = (vert ? H * 0.58 : H / 2) - ch / 2;
    glow(S, cx + cw / 2, cy + ch / 2, cw * 0.8, [acc + 'aa', acc + '33', acc + '00'], 0.6 * a);
    g.save(); g.globalAlpha = a; if ('filter' in g) g.filter = `blur(${Math.round((1 - a) * 18 * S.U)}px)`;
    g.translate(cx + cw / 2, cy + ch / 2); g.scale(lerp(0.94, 1, a), lerp(0.94, 1, a)); g.translate(-(cx + cw / 2), -(cy + ch / 2));
    card(S, cx, cy, cw, ch, { r: 26, shadow: 0.12 }); media(S, I, j, cx, cy, cw, ch, { radius: 26 * S.U, zoom: 1 + 0.04 * t / d, t }); g.restore();
  } }));
  // nuage de vignettes en 3D avec un chiffre qui monte
  if (I.media.length >= 4 || I.number) {
    const N = 28, pts = Array.from({ length: N }, (_, k) => [(rnd(k) - 0.5) * 2.4, (rnd(k + 50) - 0.5) * 1.6, rnd(k + 99) * 2 + 0.4, (rnd(k + 7) - 0.5) * 0.5]);
    scenes.push({ dur: 6 * u, draw: (S, t, d, T) => {
      base(S, T); const g = S.g, p = t / d, cam = lerp(0, 1.2, ease.inOut(p));
      const order = pts.map((q, k) => [q, k]).sort((a, b) => (b[0][2] - cam) - (a[0][2] - cam));
      for (const [[x, y, z, r], k] of order) {
        const zz = z - cam + 1.2; if (zz <= 0.15) continue;
        const sc = 1 / zz, cw = 220 * S.U * sc, ch = cw * 0.62, px = W / 2 + x * W * 0.45 * sc, py = H / 2 + y * H * 0.5 * sc;
        g.save(); g.translate(px, py); g.rotate(r * 0.3); g.globalAlpha = clamp(zz * 0.9) * clamp(p * 4);
        media(S, I, k, -cw / 2, -ch / 2, cw, ch, { radius: 10 * S.U, t }); g.restore();
      }
      if (I.number) {
        const [n, lab] = I.number; card(S, W / 2 - 170 * S.U, H / 2 - 90 * S.U, 340 * S.U, 180 * S.U, { r: 30, fill: 'rgba(255,255,255,0.92)', shadow: 0.12 });
        text(S, counter(Math.round(n * 0.07), n, prog(t, 0, d * 0.8)), W / 2, H / 2 - 18 * S.U, 84, { color: '#111', weight: 600 });
        text(S, lab, W / 2, H / 2 + 48 * S.U, 24, { color: '#666', weight: 500 });
      }
    } });
  }
  // fin : logo, nom et phrase
  scenes.push({ dur: 5 * u, draw: (S, t, d, T) => {
    base(S, T); const k = ease.back(prog(t, 0, 0.6 * u)), s = 180 * S.U * k;
    if (I.logo) cover(S, I.logo, W / 2 - s / 2, H * 0.4 - s / 2, s, s, { radius: 36 * S.U });
    else { card(S, W / 2 - s / 2, H * 0.4 - s / 2, s, s, { r: 40, fill: acc }); }
    text(S, I.brand || 'ClawdTrust', W / 2, H * 0.6, 52, { color: '#111', weight: 600, alpha: clamp(prog(t, 0.4 * u, 0.4 * u)) });
    words(S, I.end || DEFAULTS.produit.end[I.lang], W / 2, H * 0.68, 30, prog(t, u, d * 0.4), { color: '#666', accent: acc, weight: 500 });
  } });
  return timeline(scenes);
}

/* ================= 3. Lancement d'app : fond sombre, halos, perspective, transitions, curseur ================= */
// Découpe une phrase trop longue en deux lignes
function lines2(S, str, size, weight = 600, family = DISPLAY, maxW = S.W * 0.84) {
  if (textWidth(S, str, size, weight, family) <= maxW) return [str];
  const w = str.split(/\s+/); let best = [str], bd = 1e9;
  for (let k = 1; k < w.length; k++) { const a = w.slice(0, k).join(' '), b = w.slice(k).join(' '), d = Math.abs(textWidth(S, a, size, weight, family) - textWidth(S, b, size, weight, family)); if (d < bd) { bd = d; best = [a, b]; } }
  return best;
}
// lignes + taille qui tiennent dans la largeur
function fitLines(S, str, size, weight = 600, maxW = S.W * 0.86) {
  for (let s = size; s > 18; s *= 0.92) { const L = lines2(S, str, s, weight, DISPLAY, maxW); if (L.every(l => textWidth(S, l, s, weight) <= maxW)) return [L, s]; }
  return [[str], 18];
}
function lancement(S, I) {
  const u = unit(S), acc = I.accent || '#ff4fa3', W = S.W, H = S.H, violet = '#7b5cff', warm = '#ff9a3c';
  const lines = I.lines.length ? I.lines : DEFAULTS.lancement[I.lang];
  const statements = lines.filter(l => !/^>/.test(l)), prompt = lines.find(l => /^>/.test(l))?.replace(/^>\s*/, '');
  const final = statements.length > 1 ? statements.pop() : null;
  const name = I.brand || 'ClawdTrust', months = Math.max(3, Math.min(12, I.number?.[0] || 6));
  const black = S => { if (I.bg) return paintBg(S, I.bg); S.g.fillStyle = '#050507'; S.g.fillRect(0, 0, W, H); };
  const arc = (S, T, a = 1, y = -0.2) => { // halo en arc qui respire
    const R = Math.max(W, H) * (0.78 + 0.03 * Math.sin(T * 1.3));
    glow(S, W / 2 + Math.sin(T * 0.5) * W * 0.04, H * y, R, ['rgba(5,5,7,1)', 'rgba(5,5,7,0.92)', acc, violet, 'rgba(5,5,7,0)'], a);
    glow(S, W * 0.3 + Math.cos(T * 0.4) * W * 0.05, H * (y + 0.05), R * 0.6, ['rgba(5,5,7,0)', 'rgba(123,92,255,0.35)', 'rgba(5,5,7,0)'], a);
  };
  const drift = (T, z = 0) => camera(S, { x: Math.sin(T * 0.35) * 18 * S.U, y: Math.cos(T * 0.3) * 10 * S.U, z });
  const SZ = S.vertical ? 60 : 76; // taille des titres
  // phrase avec un mot <code/> tapé en police à chasse fixe, en dégradé, avec curseur
  const headline = (S, line, y, p, t, size = SZ) => {
    const m = line.match(/^(.*?)(<[^>]+>)\s*$/);
    if (!m) { const [L, s] = fitLines(S, line, size); L.forEach((l, k) => rise(S, l, W / 2, y + (k - (L.length - 1) / 2) * s * 1.25 * S.T, s, clamp(p * 1.4 - k * 0.25), { fill: '#fff' })); return; }
    const head = m[1].trim(), code = m[2], [L, hs] = fitLines(S, head, size), cs = Math.min(hs * 0.92, fit(S, code, hs, 500, MONO, W * 0.86)), lh = hs * 1.22 * S.T;
    const top = y - (L.length * lh) / 2, yC = top + L.length * lh + lh * 0.3;
    L.forEach((l, k) => rise(S, l, W / 2, top + k * lh + lh * 0.4, hs, clamp(p * 1.6 - k * 0.2), { fill: '#fff' }));
    const n = Math.floor(code.length * prog(p, 0.45, 0.4)), shown = code.slice(0, n), cw = textWidth(S, code, cs, 500, MONO);
    font(S, cs, 500, MONO); S.g.save(); S.g.fillStyle = gradientFor(S, W / 2, cw, [acc, violet, '#4aa3ff']); S.g.textAlign = 'left'; S.g.textBaseline = 'middle';
    S.g.shadowColor = acc; S.g.shadowBlur = 30 * S.U; S.g.fillText(shown, W / 2 - cw / 2, yC); S.g.restore();
    if (p > 0.4 && Math.floor(t * 2.6) % 2 === 0) { const x = W / 2 - cw / 2 + textWidth(S, shown, cs, 500, MONO); S.g.fillStyle = '#fff'; S.g.fillRect(x + 4 * S.U, yC - cs * S.T * 0.45, 4 * S.U, cs * S.T * 0.9); }
  };
  const scenes = [];
  // 1. phrase d'ouverture sur une photo en perspective, floue au fond
  statements.slice(0, 2).forEach((line, i) => scenes.push({ dur: 4.5 * u, tin: i ? 'zoom' : null, draw: (S, t, d, T) => {
    black(S); const C = drift(T, t * 60 * S.U);
    if (i === 0) {
      const m = pick(I, 0);
      if (m) { const g = S.g; g.save(); if ('filter' in g) g.filter = `blur(${Math.round(3 * S.U)}px) brightness(0.8)`; plane(S, C, { at: [0, H * 0.1, 450 * S.U], w: W * 0.7, h: W * 0.62 * 0.6, ry: lerp(-14, -4, t / d), rx: 4, r: 30 * S.U, src: m, shadow: 0.5, grid: 6, t }); g.restore(); }
      glow(S, W / 2, H * 0.5, Math.max(W, H) * 0.6, ['rgba(5,5,7,0.55)', 'rgba(5,5,7,0.8)'], 1);
    } else { arc(S, T, ease.out(prog(t, 0, u))); sparkles(S, T, { n: 36, alpha: 0.5, area: [0.1, 0, 0.8, 0.6] }); }
    headline(S, line, i ? H * 0.38 : H * 0.5, prog(t, 0.1, d * 0.55), t);
    if (i === 1) { // frise des mois en perspective, posée « au sol »
      const tw = S.vertical ? W * 0.82 : Math.min(W * 0.92, 1700 * S.U), th = tw * 0.25, pg = ease.inOut(prog(t, 1.2 * u, d - 2 * u));
      const lab = I.lang === 'fr' ? ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'] : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const tl = offscreen(1400, 340, (g, w, h) => {
        g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 3; g.beginPath(); g.moveTo(60, 210); g.lineTo(w - 60, 210); g.stroke();
        for (let k = 0; k < months; k++) { const x = 60 + (w - 120) * k / (months - 1); g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.arc(x, 210, 7, 0, 7); g.fill(); g.font = '500 34px "Inter Display", Geist, sans-serif'; g.textAlign = 'center'; g.fillText(lab[k], x, 270); }
        const gr = g.createLinearGradient(60, 0, w - 60, 0); gr.addColorStop(0, acc); gr.addColorStop(1, violet);
        g.fillStyle = gr; g.shadowColor = acc; g.shadowBlur = 24; g.fillRect(60, 203, (w - 120) * pg, 14); g.shadowBlur = 0;
        const px = 60 + (w - 120) * pg; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(px - 70, 95, 140, 64, 18); g.fill(); g.beginPath(); g.moveTo(px - 12, 158); g.lineTo(px + 12, 158); g.lineTo(px, 176); g.fill();
        g.fillStyle = '#111'; g.font = '700 34px "Inter Display", Geist, sans-serif'; g.fillText(lab[Math.min(months - 1, Math.round(pg * (months - 1)))], px, 138);
      });
      plane(S, C, { at: [0, H * 0.17, (S.vertical ? 0 : -40) * S.U], w: tw, h: th, rx: 38, src: tl, shadow: 0, shine: false, grid: 4, alpha: ease.out(prog(t, 0.8 * u, u)) });
    }
  } }));
  // 2. « … une IDÉE » : dernier mot géant en dégradé, sphères brillantes qui surgissent
  statements.slice(2).forEach(line => scenes.push({ dur: 4 * u, tin: 'blur', draw: (S, t, d, T) => {
    black(S); arc(S, T, 0.8); sparkles(S, T, { n: 50, alpha: 0.55 });
    const w = line.trim().split(/\s+/), big = w.pop(), small = w.join(' ');
    if (small) rise(S, small, W / 2, H * 0.36, SZ * 0.8, prog(t, 0, d * 0.4), { fill: 'rgba(255,255,255,0.85)', weight: 500 });
    const bs = Math.min(S.vertical ? 230 : 260, fit(S, big, 260, 700, DISPLAY, W * 0.86)), bw = textWidth(S, big, bs, 700);
    const k = 0.92 + 0.08 * ease.back(prog(t, 0.5 * u, 0.8 * u)) + 0.015 * Math.sin(T * 3);
    S.g.save(); S.g.translate(W / 2, H * 0.56); S.g.scale(k, k); S.g.translate(-W / 2, -H * 0.56); S.g.shadowColor = acc; S.g.shadowBlur = 60 * S.U;
    rise(S, big, W / 2, H * 0.56, bs, prog(t, 0.45 * u, d * 0.5), { fill: gradientFor(S, W / 2, bw, ['#fff', acc, violet]), weight: 700, unit: 'letter', stagger: 0.05 });
    S.g.restore();
    for (let q = 0; q < 6; q++) { // sphères lumineuses
      const a = ease.back(prog(t, (0.9 + q * 0.18) * u, 0.5 * u)); if (a <= 0) continue;
      const ang = q / 6 * Math.PI * 2 + 0.4, R = Math.min(W, H) * 0.36, x = W / 2 + Math.cos(ang) * R * (S.vertical ? 0.85 : 1.6), y = H * 0.52 + Math.sin(ang) * R * 0.9 + Math.sin(T * 2 + q) * 10 * S.U, r = (26 + rnd(q) * 30) * S.U * a;
      const gr = S.g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, q % 2 ? acc : violet); gr.addColorStop(1, 'rgba(10,10,20,0.9)');
      S.g.fillStyle = gr; S.g.beginPath(); S.g.arc(x, y, r, 0, 7); S.g.fill();
    }
  } }));
  // 3. téléphone en relief qui tourne vers la caméra
  scenes.push({ dur: 3.5 * u, tin: 'zoom', draw: (S, t, d, T) => {
    black(S); glow(S, W / 2, H * 0.55, Math.min(W, H) * 0.7, ['rgba(123,92,255,0.45)', 'rgba(5,5,7,0)'], 1); sparkles(S, T, { n: 24, alpha: 0.4 });
    const p = ease.inOut(t / d), C = camera(S, { z: lerp(-200, 120, p) * S.U });
    const screen = offscreen(480, 1000, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#1b1740'); gr.addColorStop(1, '#3a1d4f'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.9)'; g.font = '600 58px "Inter Display", Geist, sans-serif'; g.textAlign = 'center'; g.fillText('9:41', w / 2, 150);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.roundRect(w / 2 - 120, h / 2 - 120, 240, 240, 60); g.fill();
      if (I.logo) { const im = I.logo.el; const s = Math.min(170 / im.width, 170 / im.height); g.drawImage(im, w / 2 - im.width * s / 2, h / 2 - im.height * s / 2, im.width * s, im.height * s); }
      else { g.fillStyle = '#fff'; g.font = '700 150px "Inter Display", Geist, sans-serif'; g.textBaseline = 'middle'; g.fillText('?', w / 2, h / 2 + 6); }
    });
    phone(S, C, { at: [0, 0, 0], h: H * (S.vertical ? 0.55 : 0.78), ry: lerp(-38, -8, p) + Math.sin(T) * 2, rx: lerp(12, 4, p), rz: lerp(-8, -3, p), screen });
  } });
  // 4. traînées de lumière, puis photo vivante (zoom lent, profondeur)
  scenes.push({ dur: 3.5 * u, tin: 'streak', draw: (S, t, d, T) => {
    black(S); const m = pick(I, I.media.length > 1 ? 1 : 0), z = 1.08 + 0.12 * (t / d);
    if (m) { media(S, I, I.media.length > 1 ? 1 : 0, 0, 0, W, H, { zoom: z, px: 0.5 + 0.08 * Math.sin(t * 0.6), t }); }
    else glow(S, W / 2, H / 2, W, [violet, '#050507'], 1);
    glow(S, W * 0.75, H * 0.4, W * 0.5, ['rgba(123,92,255,0.45)', 'rgba(5,5,7,0)'], 1);
    const v = S.g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.75)'); S.g.fillStyle = v; S.g.fillRect(0, 0, W, H);
  } });
  // 5. « Voici » puis logo et nom sur un ciel qui bouge
  scenes.push({ dur: 5 * u, tin: 'whip', draw: (S, t, d, T) => {
    const g = S.g, gr = g.createLinearGradient(0, H, 0, 0); gr.addColorStop(0, '#ff7eb6'); gr.addColorStop(0.5, '#a78bff'); gr.addColorStop(1, '#4aa3ff'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 14; k++) { const x = ((rnd(k) * 1.4 - 0.2 + T * 0.02 * (0.5 + rnd(k + 2))) % 1.4) * W, y = H * (0.5 + rnd(k + 3) * 0.6), r = W * (0.12 + rnd(k + 5) * 0.16); glow(S, x, y, r, ['rgba(255,255,255,0.85)', 'rgba(255,255,255,0)'], 0.75); }
    if (t < 1.6 * u) { const a = 1 - ease.in(prog(t, 1.2 * u, 0.4 * u)); g.save(); g.globalAlpha = a; black(S); arc(S, T); rise(S, I.lang === 'fr' ? 'Voici' : 'Introducing', W / 2, H / 2, SZ, prog(t, 0, u), { fill: '#fff', weight: 500 }); g.restore(); if (a > 0.5) return; }
    const p = prog(t, 1.5 * u, 1.2 * u), sz = 150 * S.U * ease.back(p), nameS = fit(S, name.toUpperCase(), 130, 700, DISPLAY, W * 0.6);
    const nw = textWidth(S, name.toUpperCase(), nameS, 700), total = (I.logo ? 170 * S.U : 0) + nw, x0 = W / 2 - total / 2;
    if (I.logo && sz > 0) { g.save(); g.shadowColor = 'rgba(80,0,80,0.35)'; g.shadowBlur = 40 * S.U; cover(S, I.logo, x0 + 75 * S.U - sz / 2, H / 2 - sz / 2, sz, sz, { radius: 32 * S.U }); g.restore(); }
    g.save(); g.shadowColor = 'rgba(60,0,80,0.35)'; g.shadowBlur = 30 * S.U;
    rise(S, name.toUpperCase(), x0 + (I.logo ? 170 * S.U : 0), H / 2, nameS, prog(t, 1.8 * u, 1.4 * u), { fill: '#fff', weight: 700, align: 'left', unit: 'letter', stagger: 0.045 }); g.restore();
  } });
  // 6. la demande tapée dans une zone de saisie en perspective, images glissées dedans, clic sur « envoyer »
  if (prompt) scenes.push({ dur: 5.5 * u, tin: 'zoom', draw: (S, t, d, T) => {
    const g = S.g, gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#20235a'); gr.addColorStop(1, '#5a2a6e'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    sparkles(S, T, { n: 30, alpha: 0.35 });
    const typed = prog(t, 0.9 * u, d * 0.45), press = prog(t, d * 0.8, 0.35 * u), drop = ease.out(prog(t, 0, 0.9 * u));
    const bw = 1600, bh = 520, thumbs = [pick(I, 1), pick(I, 2)].filter(Boolean);
    const box = offscreen(bw, bh, (c, w, h) => {
      c.fillStyle = 'rgba(248,248,250,0.97)'; c.beginPath(); c.roundRect(0, 0, w, h, 60); c.fill();
      thumbs.forEach((m, k) => { const s = 130 * (0.6 + 0.4 * drop), x = 60 + k * 160, y = 50; c.save(); c.globalAlpha = drop; c.beginPath(); c.roundRect(x, y, s, s, 22); c.clip(); const el = m.el, sc = Math.max(s / (el.width || el.videoWidth), s / (el.height || el.videoHeight)); try { c.drawImage(el, x, y, (el.width || el.videoWidth) * sc, (el.height || el.videoHeight) * sc); } catch { /* extrait pas prêt */ } c.restore(); });
      const txt = prompt.slice(0, Math.floor(prompt.length * typed)); c.fillStyle = '#1a1a1f'; c.font = '500 52px "Inter Display", Geist, sans-serif'; c.textBaseline = 'middle';
      const words = txt.split(' '), lns = ['']; for (const w2 of words) { const tt = (lns.at(-1) + ' ' + w2).trim(); if (c.measureText(tt).width > w - 260) lns.push(w2); else lns[lns.length - 1] = tt; }
      lns.forEach((l, k) => c.fillText(l + (k === lns.length - 1 && Math.floor(t * 2.6) % 2 === 0 && press === 0 ? '|' : ''), 60, 270 + k * 66));
      const bx = w - 110, by = h - 100, r = 56 * (1 - 0.15 * Math.sin(Math.PI * press)); c.fillStyle = '#111'; c.beginPath(); c.arc(bx, by, r, 0, 7); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(bx, by + 24); c.lineTo(bx, by - 22); c.moveTo(bx - 20, by - 2); c.lineTo(bx, by - 22); c.lineTo(bx + 20, by - 2); c.stroke();
      if (press > 0) { c.globalAlpha = 0.3 * (1 - press); c.fillStyle = '#111'; c.beginPath(); c.arc(bx, by, 56 + 120 * press, 0, 7); c.fill(); }
    });
    const C = camera(S, { z: lerp(-60, 80, ease.inOut(t / d)) * S.U }), bwS = Math.min(W * 0.84, 1400 * S.U), rx = lerp(16, 4, ease.out(t / d)), ry = lerp(-12, -3, ease.out(t / d));
    const out = plane(S, C, { at: [0, 0, 0], w: bwS, h: bwS * bh / bw, rx, ry, r: 0, src: box, shadow: 0.45, grid: 8 });
    // le curseur part vers le bouton « envoyer » (position projetée)
    if (out) { const tgt = project(C, rot([bwS / 2 - bwS * 110 / bw, bwS * bh / bw / 2 - bwS * 100 / bw, 0], [0, 0, 0], { rx, ry })); const cp = ease.inOut(prog(t, d * 0.55, d * 0.25));
      cursor(S, lerp(W * 0.85, tgt[0] + 6 * S.U, cp), lerp(H * 0.92, tgt[1] + 6 * S.U, cp), { press }); }
  } });
  // 7. démonstration : chaque capture sur un écran qui tourne dans l'espace, caméra qui glisse, survols et clics
  const shots = Math.max(1, Math.min(5, I.media.length - 1));
  for (let k = 0; k < shots; k++) scenes.push({ dur: 3.5 * u, tin: k ? 'whip' : 'zoom', draw: (S, t, d, T) => {
    black(S); arc(S, T, 0.55, 1.15); sparkles(S, T, { n: 20, alpha: 0.3 });
    const p = ease.inOut(t / d), C = camera(S, { x: lerp(-60, 60, p) * S.U, z: lerp(-80, 160, p) * S.U });
    const fw = Math.min(W * 0.86, H * (S.vertical ? 0.5 : 1.25)), fh = fw * 0.62, ry = lerp(k % 2 ? 14 : -14, k % 2 ? 4 : -4, p), rx = lerp(8, 2, p);
    const out = plane(S, C, { at: [0, 0, 0], w: fw, h: fh, rx, ry, r: 26 * S.U, src: pick(I, k + 1), fill: '#111', shadow: 0.55, t });
    if (!out) return;
    const hx = (0.25 + rnd(k) * 0.5 - 0.5) * fw, hy = (0.25 + rnd(k + 5) * 0.5 - 0.5) * fh, tgt = project(C, rot([hx, hy, 0], [0, 0, 0], { rx, ry }));
    const cp = ease.inOut(prog(t, 0.15 * d, 0.5 * d)), press = prog(t, d * 0.72, 0.3 * u);
    if (press > 0) { S.g.save(); S.g.strokeStyle = acc; S.g.lineWidth = 4 * S.U; S.g.globalAlpha = 1 - press; S.g.beginPath(); S.g.arc(tgt[0], tgt[1], 20 * S.U + 90 * S.U * press, 0, 7); S.g.stroke(); S.g.restore(); }
    cursor(S, lerp(W * 0.82, tgt[0], cp), lerp(H * 0.88, tgt[1], cp), { press });
  } });
  // 8. bouton final cliqué, éclats de couleur
  scenes.push({ dur: 3 * u, tin: 'blur', draw: (S, t, d, T) => {
    black(S); arc(S, T, 0.6, 1.1); const g = S.g, press = prog(t, d * 0.5, 0.25 * u), k = ease.back(prog(t, 0, 0.5 * u)) * (1 - 0.08 * Math.sin(Math.PI * press));
    const label = I.end || DEFAULTS.lancement.end[I.lang], ls = 70, bw = (textWidth(S, label, ls, 700) + 140 * S.U) * k, bh = 140 * S.U * k;
    g.save(); g.shadowColor = '#5b7cfa'; g.shadowBlur = 60 * S.U; const gr = g.createLinearGradient(0, H / 2 - bh / 2, 0, H / 2 + bh / 2); gr.addColorStop(0, '#7d97ff'); gr.addColorStop(1, '#4b63e8');
    g.fillStyle = gr; g.beginPath(); g.roundRect(W / 2 - bw / 2, H / 2 - bh / 2, bw, bh, 34 * S.U); g.fill(); g.restore();
    text(S, label, W / 2, H / 2, ls * k, { color: '#fff', weight: 700, family: DISPLAY });
    if (press > 0) for (let q = 0; q < 40; q++) { const ang = rnd(q) * Math.PI * 2, sp = (0.3 + rnd(q + 1)) * Math.min(W, H) * 0.6, e = ease.out(press); g.fillStyle = [acc, violet, '#4aa3ff', warm, '#fff'][q % 5]; g.globalAlpha = 1 - press; g.beginPath(); g.arc(W / 2 + Math.cos(ang) * sp * e, H / 2 + Math.sin(ang) * sp * e + e * e * 80 * S.U, (4 + rnd(q + 2) * 6) * S.U, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    const cp = ease.inOut(prog(t, 0.15 * d, 0.35 * d)); cursor(S, lerp(W * 0.8, W / 2 + 20 * S.U, cp), lerp(H * 0.88, H / 2 + 20 * S.U, cp), { press });
  } });
  // 9. phrase finale sur un halo chaud qui change de forme
  if (final) scenes.push({ dur: 5 * u, tin: 'zoom', draw: (S, t, d, T) => {
    black(S); const a = ease.out(prog(t, 0, u));
    for (let k = 0; k < 4; k++) glow(S, W / 2 + Math.sin(T * 0.7 + k * 1.6) * W * 0.12, H / 2 + Math.cos(T * 0.6 + k * 2.1) * H * 0.1, Math.min(W, H) * (0.45 + 0.05 * k), [[acc, warm, violet, '#ff6b6b'][k], 'rgba(5,5,7,0)'], 0.5 * a);
    glow(S, W / 2, H / 2, Math.min(W, H) * 0.5, ['rgba(5,5,7,0.55)', 'rgba(5,5,7,0)'], a);
    const [L, fs] = fitLines(S, final, SZ); L.forEach((l, k) => rise(S, l, W / 2, H / 2 + (k - (L.length - 1) / 2) * fs * 1.25 * S.T, fs, clamp(prog(t, 0.3 * u, d * 0.6) * 1.3 - k * 0.3), { fill: '#fff', weight: 600 }));
  } });
  // 10. fin : logo et nom, reflet lumineux qui passe
  scenes.push({ dur: 4 * u, tin: 'blur', draw: (S, t, d, T) => {
    black(S); arc(S, T, 0.5, 1.2); const g = S.g, s = 130 * S.U * ease.back(prog(t, 0, 0.5 * u));
    if (I.logo && s > 0) cover(S, I.logo, W / 2 - s / 2, H * 0.4 - s / 2, s, s, { radius: 28 * S.U });
    const ns = fit(S, name.toUpperCase(), 90, 700, DISPLAY, W * 0.7), nw = textWidth(S, name.toUpperCase(), ns, 700);
    rise(S, name.toUpperCase(), W / 2, H * 0.6, ns, prog(t, 0.4 * u, u), { fill: '#fff', weight: 700, unit: 'letter', stagger: 0.04 });
    const sx = lerp(W / 2 - nw, W / 2 + nw, ease.inOut(prog(t, 1.4 * u, 1.2 * u)));
    g.save(); g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(sx - 80 * S.U, 0, sx + 80 * S.U, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(W / 2 - nw / 2, H * 0.6 - ns * S.T * 0.7, nw, ns * S.T * 1.4); g.restore();
  } });
  return timeline(scenes);
}

/* ================= 4. Identité de marque : clair, vert citron, cartes en relief (2,5D) ================= */
function marque(S, I) {
  const u = unit(S), lime = I.accent || '#c6f432', bg = '#f2f3ee', ink = '#111', W = S.W, H = S.H;
  const labels = I.lines.length ? I.lines : DEFAULTS.marque[I.lang];
  const name = I.brand || 'route', partner = I.end || DEFAULTS.marque.end[I.lang];
  const base = S => { const g = S.g; g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(0,0,0,0.04)'; g.lineWidth = 1; for (let x = 0; x < W; x += 60 * S.U) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 60 * S.U) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } };
  const icon = (S, cx, cy, s, k = 1) => { // icône de la marque : logo fourni, sinon première lettre dans un carré arrondi
    if (k <= 0) return;
    const g = S.g; g.save(); g.translate(cx, cy); g.scale(k, k);
    card(S, -s / 2, -s / 2, s, s, { r: s / S.U * 0.26, fill: '#fff', shadow: 0.2, stroke: 'rgba(0,0,0,0.08)' });
    if (I.logo) cover(S, I.logo, -s * 0.38, -s * 0.38, s * 0.76, s * 0.76, { radius: s * 0.18 });
    else text(S, name[0]?.toUpperCase() || 'R', 0, 0, s / S.U * 0.55, { color: ink, weight: 700 });
    g.restore();
  };
  const scenes = [];
  // 1. le nom se construit lettre par lettre, l'icône surgit
  scenes.push({ dur: 4 * u, draw: (S, t, d) => {
    base(S); const n = Math.ceil(name.length * prog(t, 0, d * 0.45)), str = name.slice(0, n);
    const size = fit(S, name, 120, 600, undefined, W * (S.vertical ? 0.8 : 0.6)); font(S, size, 600); const w = S.g.measureText(name).width;
    text(S, str, W / 2 - w / 2, H / 2, size, { color: ink, align: 'left' });
    const k = ease.back(prog(t, d * 0.45, 0.5 * u));
    if (S.vertical) icon(S, W / 2, H / 2 - 230 * S.U, 170 * S.U, k); else icon(S, W / 2 + w / 2 + 110 * S.U, H / 2 - 30 * S.U, 150 * S.U, k);
  } });
  // 2. grille des couleurs
  const hexes = [lime, ink, '#6f7168', '#d9dbd2', '#e9f9c4', '#ffffff'];
  scenes.push({ dur: 4 * u, draw: (S, t, d) => {
    base(S); const cols = S.vertical ? 2 : 3, sz = Math.min(W / (cols + 1.4), H / (Math.ceil(6 / cols) + 1.6)), gx = W / 2 - cols * sz / 2, gy = H / 2 - Math.ceil(6 / cols) * sz / 2;
    hexes.forEach((c, k) => { const a = ease.back(prog(t, k * 0.25 * u, 0.5 * u)); if (a <= 0) return; const x = gx + (k % cols) * sz, y = gy + Math.floor(k / cols) * sz, s = (sz - 16 * S.U) * a;
      card(S, x + (sz - s) / 2, y + (sz - s) / 2, s, s, { r: 18, fill: c, shadow: 0.08, stroke: c === '#ffffff' ? 'rgba(0,0,0,0.08)' : null });
      text(S, c.toUpperCase(), x + 22 * S.U, y + sz - 34 * S.U, 18, { color: c === ink || c === '#6f7168' ? '#fff' : '#333', align: 'left', family: MONO, alpha: a }); });
  } });
  // 3. la police
  scenes.push({ dur: 4 * u, draw: (S, t, d) => {
    base(S); const p = ease.out(prog(t, 0, u));
    text(S, 'Geist', W * (S.vertical ? 0.5 : 0.25), H * 0.35, 130, { color: ink, weight: 600, alpha: p, align: S.vertical ? 'center' : 'left' });
    ['Regular', 'Medium', 'Bold'].forEach((wt, k) => text(S, wt, W * (S.vertical ? 0.2 + k * 0.3 : 0.25 + k * 0.12), H * 0.55, 30, { color: '#555', weight: [400, 500, 700][k], align: S.vertical ? 'center' : 'left', alpha: clamp(prog(t, (0.4 + k * 0.2) * u, 0.4 * u)) }));
    const g = S.g; g.fillStyle = 'rgba(0,0,0,0.25)';
    const dx0 = S.vertical ? W / 2 - 153 * S.U : W * 0.62, dy0 = S.vertical ? H * 0.62 : H * 0.3;
    for (let r = 0; r < 6; r++) for (let c = 0; c < 10; c++) if (rnd(r * 10 + c) > 0.3) { const a = clamp(prog(t, (r + c) * 0.05 * u, 0.3 * u)); g.globalAlpha = a; g.beginPath(); g.arc(dx0 + c * 34 * S.U, dy0 + r * 34 * S.U, 4 * S.U, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    // tube arrondi qui relie
    g.strokeStyle = '#fff'; g.lineWidth = 40 * S.U; g.lineCap = 'round'; g.shadowColor = 'rgba(0,0,0,0.12)'; g.shadowBlur = 24 * S.U;
    g.beginPath(); g.moveTo(-50, H * 0.78); g.lineTo(lerp(-50, W * 0.7, ease.inOut(prog(t, 0, d * 0.7))), H * 0.78); g.stroke(); g.shadowBlur = 0;
    icon(S, W * 0.72, H * 0.78, 110 * S.U, ease.back(prog(t, d * 0.6, 0.4 * u)));
  } });
  // 4. boutons de l'application qui apparaissent et glissent
  scenes.push({ dur: 5 * u, draw: (S, t, d) => {
    base(S); const g = S.g, cols = S.vertical ? 2 : 3, slide = lerp(0, -W * 0.08, ease.inOut(t / d));
    labels.slice(0, 12).forEach((l, k) => {
      const a = ease.back(prog(t, k * 0.18 * u, 0.4 * u)); if (a <= 0) return;
      const x = W * (S.vertical ? 0.08 : 0.12) + (k % cols) * W * (S.vertical ? 0.44 : 0.27) + slide, y = H * 0.28 + Math.floor(k / cols) * 130 * S.U;
      font(S, 44, 500); const pw = g.measureText(l).width + 120 * S.U, on = k % 3 === 0;
      g.save(); g.translate(x + pw / 2, y); g.scale(a, a); g.translate(-(x + pw / 2), -y);
      card(S, x, y - 44 * S.U, pw, 88 * S.U, { r: 16, fill: on ? lime : '#fff', shadow: 0.1 });
      g.fillStyle = on ? ink : '#999'; g.beginPath(); g.arc(x + 36 * S.U, y, 10 * S.U, 0, 7); g.fill();
      text(S, l, x + 70 * S.U, y, 44, { color: ink, weight: 500, align: 'left' }); g.restore();
    });
  } });
  // 5. objets en 3D : cube à pastilles qui tourne, pièces qui surgissent autour
  scenes.push({ dur: 5 * u, draw: (S, t, d) => {
    base(S); const sz = Math.min(W, H) * 0.34, a = ease.back(prog(t, 0, 0.6 * u));
    const dots = [[0.25, 0.25], [0.75, 0.25], [0.5, 0.5], [0.25, 0.75], [0.75, 0.75]];
    S.g.save(); S.g.translate(W / 2, H / 2); S.g.scale(a, a); S.g.translate(-W / 2, -H / 2);
    cube(S, { x: W / 2, y: H * 0.47, size: sz, yaw: 0.5 + t * 0.35, pitch: 0.45, color: '#f6f6f2', dots, dotColors: [lime, '#4f7cff', '#f2c94c', '#ff6b9a', '#111'] });
    S.g.restore();
    for (let k = 0; k < 4; k++) {
      const p = ease.back(prog(t, (0.8 + k * 0.35) * u, 0.5 * u)); if (p <= 0) continue;
      const ang = k * Math.PI / 2 + t * 0.4, R = sz * 1.05;
      coin(S, { x: W / 2 + Math.cos(ang) * R * (S.vertical ? 0.7 : 1.2), y: H * 0.47 + Math.sin(ang) * R * 0.45, r: sz * 0.13 * p, spin: t * 2.2 + k, color: k % 2 ? lime : '#f2c94c', ink: '#3c3c1e' });
    }
  } });
  // 6. blocs reliés par des câbles, une pièce circule de l'un à l'autre
  scenes.push({ dur: 5 * u, draw: (S, t, d) => {
    base(S); const g = S.g, bw = Math.min(W, H) * 0.3;
    const pos = S.vertical ? [[W * 0.5, H * 0.25], [W * 0.5, H * 0.5], [W * 0.5, H * 0.75]] : [[W * 0.22, H * 0.42], [W * 0.5, H * 0.62], [W * 0.78, H * 0.42]];
    // câbles
    g.strokeStyle = '#2b2b2b'; g.lineWidth = 6 * S.U; g.lineCap = 'round';
    for (let k = 0; k < 2; k++) { const [a1, b1] = pos[k], [a2, b2] = pos[k + 1], q = ease.inOut(prog(t, (0.6 + k * 0.5) * u, 0.6 * u)); if (q <= 0) continue; g.beginPath(); g.moveTo(a1, b1); g.quadraticCurveTo((a1 + a2) / 2, Math.max(b1, b2) + 80 * S.U, lerp(a1, a2, q), lerp(b1, b2, q)); g.stroke(); }
    pos.forEach(([x, y], k) => { const a = ease.back(prog(t, k * 0.3 * u, 0.5 * u)); if (a <= 0) return; g.save(); g.translate(x, y); g.scale(a, a); g.translate(-x, -y);
      block(S, { x, y, w: bw, color: '#ffffff', top: k === 1 ? lime : null, label: labels[k % labels.length] || name }); g.restore(); });
    const cp = prog(t, 2 * u, d - 2.5 * u);
    if (cp > 0 && cp < 1) { const seg = cp < 0.5 ? 0 : 1, q = (cp % 0.5) * 2, [a1, b1] = pos[seg], [a2, b2] = pos[seg + 1];
      const mx = (a1 + a2) / 2, my = Math.max(b1, b2) + 80 * S.U, x = (1 - q) ** 2 * a1 + 2 * (1 - q) * q * mx + q * q * a2, y = (1 - q) ** 2 * b1 + 2 * (1 - q) * q * my + q * q * b2;
      coin(S, { x, y: y - 40 * S.U, r: bw * 0.12, spin: t * 4, color: '#f2c94c', ink: '#5a4a10' }); }
  } });
  // 7. photos ou extraits sur des cartes en relief qui flottent
  const n = Math.min(6, I.media.length);
  for (let k = 0; k < n; k++) scenes.push({ dur: 3 * u, draw: (S, t, d) => {
    base(S); const g = S.g, a = ease.out(prog(t, 0, 0.6 * u)), fl = Math.sin(t * 2) * 8 * S.U;
    const cw = S.vertical ? W * 0.72 : Math.min(W * 0.62, H * 0.9), ch = cw * 0.62;
    g.save(); g.translate(W / 2, H / 2 + fl + (1 - a) * 80 * S.U); g.transform(1, -0.12, 0.38, 0.82, 0, 0);
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.beginPath(); g.roundRect(-cw / 2 + 30 * S.U, -ch / 2 + 50 * S.U, cw, ch, 28 * S.U); g.fill();
    card(S, -cw / 2, -ch / 2, cw, ch, { r: 28, fill: '#fff', shadow: 0 });
    media(S, I, k, -cw / 2 + 14 * S.U, -ch / 2 + 14 * S.U, cw - 28 * S.U, ch - 28 * S.U, { radius: 20 * S.U, t, zoom: 1 + 0.05 * t / d });
    g.restore();
    card(S, W * 0.08, H * 0.82 - 30 * S.U, 260 * S.U, 60 * S.U, { r: 14, fill: lime, shadow: 0.08 });
    text(S, labels[k % labels.length] || name, W * 0.08 + 130 * S.U, H * 0.82, 26, { color: ink, weight: 600, alpha: a });
  } });
  // 6. grand chiffre sur un socle
  if (I.number) scenes.push({ dur: 5 * u, draw: (S, t, d) => {
    base(S); const g = S.g;
    pedestal(S, { x: W / 2, y: H * 0.64, rx: Math.min(W * 0.32, H * 0.5), color: '#ffffff' });
    const [num, lab] = I.number;
    text(S, counter(Math.round(num * 0.8), num, prog(t, 0, d * 0.7)) + (lab ? '' : ''), W / 2, H * 0.48, fit(S, String(num), 220, 700) , { color: ink, weight: 700 });
    if (lab) text(S, lab, W / 2, H * 0.84, 34, { color: '#555', weight: 500 });
  } });
  // 7. une dalle qui se désintègre en particules, puis la carte de fin dans un cadre en tube
  scenes.push({ dur: 6 * u, draw: (S, t, d) => {
    base(S); const g = S.g, burst = prog(t, 0.2 * u, 1.6 * u);
    if (burst < 1) {
      const tw = Math.min(W, H) * 0.5, x0 = W / 2 - tw / 2, y0 = H / 2 - tw / 2, cells = 16, cs = tw / cells;
      for (let r = 0; r < cells; r++) for (let c = 0; c < cells; c++) {
        const k = r * cells + c, delay = (c + r) / (cells * 2) * 0.6, q = ease.in(clamp((burst - delay) / 0.4));
        const dx = (rnd(k) - 0.3) * W * 0.5 * q, dy = (rnd(k + 3) - 0.6) * H * 0.6 * q;
        g.globalAlpha = 1 - q; g.fillStyle = (r + c) % 7 === 0 ? ink : lime; g.fillRect(x0 + c * cs + dx, y0 + r * cs + dy, cs + 1, cs + 1);
      }
      g.globalAlpha = 1;
    }
    const e = ease.out(prog(t, 1.6 * u, u));
    if (e > 0) {
      const fw = W * 0.8 * e, fh = H * 0.7 * e;
      g.strokeStyle = '#fff'; g.lineWidth = 46 * S.U; g.shadowColor = 'rgba(0,0,0,0.14)'; g.shadowBlur = 30 * S.U;
      g.beginPath(); g.roundRect(W / 2 - fw / 2, H / 2 - fh / 2, fw, fh, 90 * S.U); g.stroke(); g.shadowBlur = 0;
      words(S, `${partner} x ${name}`, W / 2, H / 2, fit(S, `${partner} x ${name}`, 76, 500), prog(t, 2 * u, u), { color: ink, weight: 500 });
      for (let k = 0; k < 6; k++) { const a = t * 0.6 + k * Math.PI / 3; g.fillStyle = k % 2 ? ink : lime; g.beginPath(); g.arc(W / 2 + Math.cos(a) * fw / 2, H / 2 + Math.sin(a) * fh / 2, 12 * S.U * e, 0, 7); g.fill(); }
    }
  } });
  return timeline(scenes);
}

/* ================= 5. Histoire : plans de cinéma, bandes noires, sous-titres, ambiance selon chaque image ================= */
// lumière, rouge et contraste d'une image (calculés une fois)
function moodOf(m) {
  if (m._mood) return m._mood;
  const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d');
  let mood = { lum: 0.3, red: 0, sat: 0, top: 0.3 };
  try {
    g.drawImage(m.el, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data; let L = 0, R = 0, Sa = 0, top = 0;
    for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = 0.2126 * r + 0.7152 * gg + 0.0722 * b; L += l; Sa += mx - mn; R += Math.max(0, r - Math.max(gg, b)); if (i < d.length / 3) top += l; }
    const n = d.length / 4; mood = { lum: L / n, red: R / n, sat: Sa / n, top: top / (n / 3) };
  } catch { /* image illisible : ambiance neutre */ }
  return (m._mood = mood);
}
// découpe un texte lu en morceaux de sous-titre (phrases, puis virgules, 70 caractères au plus)
function chunksOf(txt) {
  const out = [];
  for (const sent of String(txt).split(/(?<=[.!?…])\s+/)) {
    let cur = '';
    for (const part of sent.split(/(?<=[,;:])\s+/)) {
      if ((cur + ' ' + part).trim().length > 70 && cur) { out.push(cur.trim()); cur = part; } else cur = (cur + ' ' + part).trim();
    }
    while (cur.length > 70) { const cut = cur.lastIndexOf(' ', 70); out.push(cur.slice(0, cut > 20 ? cut : 70)); cur = cur.slice(cut > 20 ? cut + 1 : 70); }
    if (cur) out.push(cur);
  }
  return out.filter(Boolean);
}
// Les cinq looks d'histoire : image, sous-titres, transitions, effets
const LOOKS = {
  cinema: { filter: '', bars: true, trans: ['dip'], cap: 'film', grain: 0.1, fx: 'mood' },
  conte: { filter: 'sepia(0.5) saturate(1.15) brightness(1.04) contrast(0.95)', bars: false, trans: ['page', 'dip'], cap: 'book', grain: 0.06, fx: 'dust' },
  manga: { filter: 'contrast(1.35) saturate(1.25)', bars: false, trans: ['impact', 'whip'], cap: 'bubble', grain: 0.04, fx: 'speed' },
  horreur: { filter: 'grayscale(0.65) contrast(1.35) brightness(0.82)', bars: true, trans: ['vhs', 'dip'], cap: 'scare', grain: 0.2, fx: 'scare' },
  docu: { filter: 'saturate(0.95) contrast(1.05)', bars: false, trans: ['blur'], cap: 'lower', grain: 0.05, fx: 'none' },
};
export const STORY_MAX = 300; // les histoires peuvent durer jusqu'à 5 min
// trame de points (manga) et texture de papier (conte), dessinées une fois
const textures = {};
function texture(kind, S) {
  const k = kind + S.W + 'x' + S.H; if (textures[k]) return textures[k];
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
  if (kind === 'dots') { g.fillStyle = 'rgba(0,0,0,0.5)'; for (let y = 0; y < 256; y += 8) for (let x = (y / 8) % 2 * 4; x < 256; x += 8) { g.beginPath(); g.arc(x, y, 1.4, 0, 7); g.fill(); } }
  if (kind === 'paper') { const d = g.createImageData(256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = 200 + rnd(i) * 55; d.data[i] = v; d.data[i + 1] = v * 0.9; d.data[i + 2] = v * 0.72; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }
  if (kind === 'scan') { g.fillStyle = 'rgba(0,0,0,0.35)'; for (let y = 0; y < 256; y += 4) g.fillRect(0, y, 256, 2); }
  return (textures[k] = c);
}
function overlay(S, kind, alpha, mode = 'multiply') { const g = S.g; g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = mode; g.fillStyle = g.createPattern(texture(kind, S), 'repeat'); g.fillRect(0, 0, S.W, S.H); g.restore(); }
// sous-titres selon le look
function caption(S, look, c, local, step, alpha, who, acc) {
  const g = S.g, W = S.W, H = S.H, V = S.vertical, by = look.bars ? H * (V ? 0.07 : 0.11) : 0;
  g.save(); g.globalAlpha = clamp(alpha);
  if (look.cap === 'film' || look.cap === 'scare') {
    const CAP = V ? 54 : 64, fam = look.cap === 'scare' ? MONO : SERIF, size = Math.min(CAP, fit(S, c, CAP, 400, fam, W * 0.86)), y = H - by - size * S.T * 1.1;
    if (who) text(S, who.toUpperCase(), W / 2, y - size * S.T * 1.05, size * 0.45, { color: acc, weight: 600, family: DISPLAY });
    g.shadowColor = 'rgba(0,0,0,0.95)'; g.shadowBlur = 18 * S.U;
    if (look.cap === 'scare') { const j = (rnd(Math.floor(local * 20)) - 0.5) * 4 * S.U; g.translate(j, 0); rise(S, c, W / 2, y, size, Math.max(0, local), { fill: '#e9d6d0', weight: 500, family: MONO, unit: 'letter', stagger: Math.min(0.05, step / 4), dur: 0.15, blur: false }); }
    else rise(S, c, W / 2, y, size, Math.max(0, local), { fill: '#f4efe6', weight: 400, family: SERIF, stagger: step, dur: 0.6 });
  } else if (look.cap === 'book') { // bandeau de parchemin
    const size = Math.min(V ? 50 : 58, fit(S, c, 58, 400, SERIF, W * 0.78)), bw = Math.min(W * 0.9, textWidth(S, c, size, 400, SERIF) + 140 * S.U), bh = size * S.T * (who ? 2.4 : 1.9), y = H * 0.86 - bh / 2;
    g.fillStyle = 'rgba(244,232,206,0.94)'; g.shadowColor = 'rgba(60,30,0,0.45)'; g.shadowBlur = 30 * S.U; g.beginPath(); g.roundRect(W / 2 - bw / 2, y, bw, bh, 18 * S.U); g.fill(); g.shadowBlur = 0;
    g.strokeStyle = 'rgba(120,80,30,0.55)'; g.lineWidth = 2 * S.U; g.beginPath(); g.roundRect(W / 2 - bw / 2 + 10 * S.U, y + 10 * S.U, bw - 20 * S.U, bh - 20 * S.U, 12 * S.U); g.stroke();
    if (who) text(S, who, W / 2, y + bh * 0.28, size * 0.55, { color: '#8a4b12', weight: 600, family: SERIF });
    rise(S, c, W / 2, y + bh * (who ? 0.64 : 0.5), size, Math.max(0, local), { fill: '#3b2410', weight: 400, family: SERIF, stagger: step, dur: 0.6 });
  } else if (look.cap === 'bubble') { // bulle de manga
    const size = Math.min(V ? 52 : 56, fit(S, c.toUpperCase(), 56, 700, DISPLAY, W * 0.7)), tw = textWidth(S, c.toUpperCase(), size, 700), bw = tw + 90 * S.U, bh = size * S.T * 2, x = W / 2 - bw / 2, y = H * 0.8 - bh / 2;
    const pop = ease.back(clamp(local / 0.25)); g.translate(W / 2, y + bh / 2); g.scale(pop, pop); g.rotate(-0.015); g.translate(-W / 2, -(y + bh / 2));
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 6 * S.U; g.beginPath(); g.ellipse(W / 2, y + bh / 2, bw / 2 + 30 * S.U, bh / 2 + 18 * S.U, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(W / 2 + bw * 0.2, y + bh + 8 * S.U); g.lineTo(W / 2 + bw * 0.32, y + bh + 60 * S.U); g.lineTo(W / 2 + bw * 0.06, y + bh + 10 * S.U); g.fill(); g.stroke();
    if (who) { const lw = textWidth(S, who.toUpperCase(), size * 0.45, 700) + 30 * S.U; g.fillStyle = '#000'; g.fillRect(x - 10 * S.U, y - 30 * S.U, lw, size * 0.8 * S.T); text(S, who.toUpperCase(), x - 10 * S.U + lw / 2, y - 30 * S.U + size * 0.4 * S.T, size * 0.45, { color: '#fff', weight: 700, family: DISPLAY }); }
    rise(S, c.toUpperCase(), W / 2, y + bh / 2, size, Math.max(0, local) + 0.2, { fill: '#000', weight: 700, family: DISPLAY, stagger: step * 0.6, dur: 0.25, blur: false });
  } else { // bandeau documentaire en bas à gauche
    const size = Math.min(V ? 44 : 46, fit(S, c, 46, 500, DISPLAY, W * 0.8)), tw = textWidth(S, c, size, 500), x = W * 0.06, y = H * 0.84, h = size * S.T * 1.7, slide = ease.out(clamp(local / 0.5));
    g.fillStyle = 'rgba(10,10,12,0.72)'; g.fillRect(x, y - h / 2, (tw + 60 * S.U) * slide, h); g.fillStyle = acc; g.fillRect(x, y - h / 2, 8 * S.U, h);
    if (who) text(S, who.toUpperCase(), x + 30 * S.U, y - h / 2 - size * 0.55 * S.T, size * 0.5, { color: acc, weight: 700, family: DISPLAY, align: 'left' });
    rise(S, c, x + 30 * S.U, y, size, Math.max(0, local - 0.15), { fill: '#fff', weight: 500, family: DISPLAY, align: 'left', stagger: step, dur: 0.5 });
  }
  g.restore();
}
function histoire(S, I, lookKey = 'cinema') {
  const look = LOOKS[lookKey] || LOOKS.cinema;
  const W = S.W, H = S.H, V = S.vertical, acc = I.accent || '#e8e2d4';
  const lines = I.lines.length ? I.lines : DEFAULTS.histoire[I.lang];
  const n = Math.max(1, Math.min(60, Math.max(lines.length, I.media.length, I.voice?.length || 0)));
  const bar = look.bars ? H * (V ? 0.07 : 0.11) : 0;
  const scenes = [];
  // titre d'ouverture si un nom est donné
  if (I.brand) scenes.push({ dur: 3.5, draw: (S, t, d, T) => {
    const g = S.g; g.fillStyle = lookKey === 'conte' ? '#2a1a0c' : '#000'; g.fillRect(0, 0, W, H); sparkles(S, T, { n: 30, alpha: 0.25, speed: 0.01, color: lookKey === 'conte' ? '255,200,120' : '255,255,255' });
    const fam = lookKey === 'manga' ? ANTON : lookKey === 'docu' ? DISPLAY : lookKey === 'horreur' ? MONO : SERIF;
    rise(S, I.brand.toUpperCase(), W / 2, H / 2, V ? 64 : 72, Math.max(0, t - 0.4), { fill: lookKey === 'horreur' ? '#c01818' : acc, weight: 400, family: fam, unit: 'letter', stagger: 0.09, dur: 0.9 });
  } });
  for (let i = 0; i < n; i++) {
    const m = pick(I, i), line = lines[i] || '', mood = m ? moodOf(m) : { lum: 0.2, red: 0, sat: 0, top: 0.2 };
    const moodFx = look.fx === 'mood' || look.fx === 'scare';
    const fear = look.fx === 'scare' || (moodFx && (mood.lum < 0.06 || (mood.lum < 0.16 && i < n / 2))), red = moodFx && mood.red > 0.12;
    const light = look.fx === 'mood' && !fear && ((i === n - 1 && mood.sat < 0.15) || (mood.lum > 0.3 && mood.sat < 0.12 && mood.top > 0.35));
    const ratio = m ? (m.kind === 'video' ? m.el.videoWidth / m.el.videoHeight : m.el.width / m.el.height) : W / H, framed = Math.abs(ratio - W / H) > 0.45;
    const dir = i % 2 ? -1 : 1, lay = I.camera !== 'none' && m ? I.layers?.get(m) : null, mv = moveFor(I.camera, i);
    // voix off : la scène dure le temps de ce qui est lu ; les sous-titres suivent chaque passage (et chaque personnage)
    const v = I.voice?.[i]?.buf ? I.voice[i] : null, VA = 0.9, vd = v ? v.buf.duration : 0;
    const parts = v ? (v.parts?.length ? v.parts : [{ text: v.text || line, at: 0, dur: vd, who: '' }]) : (line ? [{ text: line, at: 0, dur: 0, who: '' }] : []);
    const caps = []; // { text, a, b, who } en secondes depuis le début de la voix
    for (const pt of parts) { const ch = chunksOf(pt.text), tot = ch.reduce((x, c) => x + c.length, 0) || 1; let acc0 = 0; for (const c of ch) { const a = pt.at + acc0 / tot * pt.dur; acc0 += c.length; caps.push({ text: c, a, b: pt.at + acc0 / tot * pt.dur, who: pt.who }); } }
    const tin = i === 0 && !I.brand ? null : light ? 'white' : look.trans[i % look.trans.length];
    scenes.push({ dur: v ? Math.max(5, vd + VA + 1.3) : 6, voice: v ? { buf: v.buf, at: VA } : null, tin, draw: (S, t, d, T) => {
      const g = S.g; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      const p = t / d, beat = fear ? Math.max(0, Math.sin((t - 0.4) / 0.9 * Math.PI * 2)) ** 8 : 0;
      const punch = look.fx === 'speed' ? ease.out(clamp(1 - t / 0.35)) : 0;
      const shake = (fear && t < 0.5 ? (1 - t / 0.5) * 10 : 0) * S.U + punch * 18 * S.U, sx = (rnd(Math.floor(T * 30)) - 0.5) * shake, sy = (rnd(Math.floor(T * 30) + 5) - 0.5) * shake;
      const focus = look.fx === 'speed' ? 0 : clamp(1 - t / 0.9) * 14 + prog(t, d - 0.6, 0.6) * 6;
      g.save(); g.translate(sx, sy);
      let bright = 1; if (fear) bright = (look.fx === 'scare' ? 0.95 : 1.15) + 0.3 * rnd(Math.floor(T * 14)) * (rnd(Math.floor(T * 3) + 2) > 0.6 ? 1 : 0.2);
      const filt = [look.filter, focus > 0.3 ? `blur(${(focus * S.U).toFixed(1)}px)` : '', bright !== 1 ? `brightness(${bright.toFixed(2)})` : ''].filter(Boolean).join(' ');
      if ('filter' in g && filt) g.filter = filt;
      if (lookKey === 'manga' && m) { // case de manga : bord noir épais, légère inclinaison
        g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
        const fw = W * (framed ? 0.62 : 0.9), fh = framed ? fw / ratio : H * 0.86, zoom = 1.04 + 0.08 * p + punch * 0.12;
        g.save(); g.translate(W / 2, H * 0.46); g.rotate(dir * 0.012); g.beginPath(); g.rect(-fw / 2, -Math.min(fh, H * 0.86) / 2, fw, Math.min(fh, H * 0.86)); g.save(); g.clip();
        if (lay) drawMove(S, lay, mv, p, T, { x: -fw / 2, y: -Math.min(fh, H * 0.86) / 2, w: fw, h: Math.min(fh, H * 0.86) }); else cover(S, m, -fw / 2, -Math.min(fh, H * 0.86) / 2, fw, Math.min(fh, H * 0.86), { zoom, t }); g.restore(); g.filter = 'none'; g.lineWidth = 10 * S.U; g.strokeStyle = '#000'; g.stroke(); g.restore();
      } else if (lay) { drawMove(S, lay, mv, p, T); // mouvement de caméra en profondeur (sujet et décor séparés)
      } else if (framed && m) { // image d'un autre format : fond flouté et image entière au centre
        g.save(); if ('filter' in g) g.filter = `${look.filter} blur(${Math.round(40 * S.U)}px) brightness(0.35)`; cover(S, m, -40 * S.U, -40 * S.U, W + 80 * S.U, H + 80 * S.U, { zoom: 1.2, t }); g.restore();
        if ('filter' in g && filt) g.filter = filt;
        const fh = (H - bar * 2) * 0.7 * (1 + 0.08 * p), fw = fh * ratio, k = Math.min(1, W * 0.9 / fw);
        g.save(); g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 60 * S.U; cover(S, m, W / 2 - fw * k / 2, H * 0.44 - fh * k / 2, fw * k, fh * k, { zoom: 1.02, t }); g.restore();
      } else media(S, I, i, 0, 0, W, H, { zoom: 1.06 + 0.14 * ease.inOut(p) + beat * 0.02 + punch * 0.1, px: 0.5 + dir * (0.5 - p) * 0.12, py: 0.48 + (light ? -0.06 * p : 0), t });
      g.restore();
      // ambiance
      if (red) glow(S, W / 2, H * 0.45, Math.min(W, H) * 0.7, ['rgba(255,20,20,0.28)', 'rgba(255,0,0,0)'], 0.5 + 0.5 * Math.sin(T * 3));
      if (fear) { if (rnd(Math.floor(T * 8) + 31) > (look.fx === 'scare' ? 0.8 : 0.9)) glitch(S, 0.6, Math.floor(T * 30)); }
      if (look.fx === 'scare') { g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(150,20,20,0.35)'; g.fillRect(0, 0, W, H); g.restore(); overlay(S, 'scan', 0.5); }
      if (light) { g.save(); g.globalCompositeOperation = 'lighter'; glow(S, W / 2, H * 0.12, Math.max(W, H) * 0.6, ['rgba(255,250,235,0.35)', 'rgba(255,255,255,0)'], 0.6 + 0.4 * ease.inOut(p)); g.restore(); sparkles(S, T, { n: 50, alpha: 0.5, speed: 0.06 }); }
      if (look.fx === 'mood' && !fear && !light && !red) sparkles(S, T, { n: 18, alpha: 0.25, speed: 0.015 });
      if (look.fx === 'dust') { overlay(S, 'paper', 0.35); sparkles(S, T, { n: 30, alpha: 0.45, speed: 0.012, color: '255,210,140' }); }
      if (look.fx === 'speed') { // traits de vitesse au début de chaque case, et trame de points
        overlay(S, 'dots', 0.12);
        const sp = clamp(1 - t / 0.7); if (sp > 0) { g.save(); g.strokeStyle = `rgba(0,0,0,${0.7 * sp})`; for (let k = 0; k < 70; k++) { const a = rnd(k) * Math.PI * 2, r0 = Math.min(W, H) * (0.32 + rnd(k + 3) * 0.1), r1 = Math.max(W, H); g.lineWidth = (2 + rnd(k + 5) * 6) * S.U; g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0); g.lineTo(W / 2 + Math.cos(a) * r1, H / 2 + Math.sin(a) * r1); g.stroke(); } g.restore(); }
      }
      if (lookKey !== 'manga' && lookKey !== 'docu') { const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, lookKey === 'conte' ? 'rgba(60,30,5,0.7)' : `rgba(0,0,0,${fear ? 0.85 : 0.6})`); g.fillStyle = vg; g.fillRect(0, 0, W, H); }
      grain(S, T, look.grain);
      if (fear && t < 0.18) flash(S, (1 - t / 0.18) * 0.35);
      if (lookKey === 'docu') { font(S, 26, 600, DISPLAY); text(S, `${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`, W * 0.06, H * 0.08, 26, { color: 'rgba(255,255,255,0.8)', weight: 600, family: DISPLAY, align: 'left' }); }
      if (bar) { g.fillStyle = '#000'; g.fillRect(0, 0, W, bar); g.fillRect(0, H - bar, W, bar); }
      // sous-titre en cours
      if (caps.length) {
        let k = 0, local = t - VA, step = 0.17;
        if (v) { const q = t - VA; k = caps.findIndex(c => q < c.b); if (k < 0) k = caps.length - 1; local = q - caps[k].a; step = Math.min(0.2, (caps[k].b - caps[k].a) * 0.55 / Math.max(1, caps[k].text.split(/\s+/).length)); }
        const c = caps[k], last = k === caps.length - 1, gap = caps[k + 1] && caps[k + 1].a - c.b > 0.15;
        const out = last ? 1 - prog(t, d - 0.9, 0.6) : 1 - prog(local, c.b - c.a - (gap ? 0 : 0.25), 0.25);
        if (!v || t >= VA + c.a - 0.05) caption(S, look, c.text, local, step, out, c.who, acc);
      }
    } });
  }
  // fin
  const end = I.end || DEFAULTS.histoire.end[I.lang];
  scenes.push({ dur: 4.5, tin: look.trans[0] === 'impact' ? 'impact' : 'dip', draw: (S, t, d, T) => {
    const g = S.g, conte = lookKey === 'conte', manga = lookKey === 'manga';
    g.fillStyle = conte ? '#2a1a0c' : manga ? '#fff' : '#000'; g.fillRect(0, 0, W, H);
    if (conte) overlay(S, 'paper', 0.25); if (manga) overlay(S, 'dots', 0.15);
    sparkles(S, T, { n: 40, alpha: manga ? 0 : 0.35, speed: 0.01, color: conte ? '255,210,140' : '255,255,255' });
    const fam = manga ? ANTON : lookKey === 'docu' ? DISPLAY : lookKey === 'horreur' ? MONO : SERIF, w8 = manga ? 400 : lookKey === 'docu' ? 600 : 400;
    const size = Math.min(V ? 66 : 84, fit(S, end, 84, w8, fam, W * 0.84)), lw = textWidth(S, end, size, w8, fam);
    rise(S, end, W / 2, H / 2, size, Math.max(0, t - 0.3), { fill: manga ? '#000' : lookKey === 'horreur' ? '#c01818' : conte ? '#f2dcb0' : '#f4efe6', weight: w8, family: fam, stagger: 0.2, dur: 0.9 });
    const lp = ease.inOut(prog(t, 1.4, 1.2)); g.fillStyle = manga ? '#000' : acc; g.globalAlpha = 0.7; g.fillRect(W / 2 - lw / 2 * lp, H / 2 + size * S.T * 0.9, lw * lp, 2 * S.U); g.globalAlpha = 1;
    grain(S, T, look.grain);
  } });
  return timeline(scenes, STORY_MAX);
}

/* ================= 6. Sur mesure : suit une vidéo de référence ou une description ================= */
// Chaque plan de la recette (durée, mouvement, couleur, luminosité, transition) est rejoué avec les images de l'utilisateur.
function surmesure(S, I) {
  const W = S.W, H = S.H, V = S.vertical, R = I.recipe || { shots: [{ start: 0, dur: 6, move: 'push', lum: 0.4 }], duration: 6, mood: 'neutre', pace: 'moyen' };
  const shots = R.shots.slice(0, 150), n = I.media.length, off = n && !I.remake ? Math.floor(rnd(11) * n) : 0; // « refaire » garde l'ordre des plans // la variante change l'ordre de départ des images
  const fast = R.pace === 'rapide', dark = R.mood === 'sombre', acc = I.accent || R.palette?.[0] || '#ffffff';
  // textes : d'abord sur les plans « carton » de la référence (texte sur fond uni), puis répartis sur les autres
  const lines = I.lines.length ? I.lines : [], textShots = new Map(), cards = shots.map((s, k) => s.kind === 'card' ? k : -1).filter(k => k >= 0);
  // priorité : cartons assez longs pour être lus, puis plans d'image assez longs, puis le reste ; ensuite dans l'ordre du temps
  const all = shots.map((_, k) => k), rank = k => (shots[k].kind === 'card' ? 0 : 2) + (shots[k].dur >= 0.9 ? 0 : 1);
  const order = all.sort((a, b) => rank(a) - rank(b) || a - b), best = order.filter(k => rank(k) === rank(order[0]));
  // assez de bons plans : textes répartis régulièrement sur toute la vidéo (le dernier plan garde la signature)
  const pool = best.length > lines.length ? best.filter(k => k !== shots.length - 1 || best.length <= lines.length + 1) : best;
  const pickSlots = pool.length >= lines.length ? lines.map((_, j) => pool[Math.floor((j + 0.5) * pool.length / lines.length)]) : order.slice(0, lines.length).sort((a, b) => a - b);
  lines.forEach((l, j) => textShots.set(pickSlots[j], l));
  const letterAnim = rnd(23) > 0.5, lower = rnd(29) > 0.55; // variantes de mise en texte
  const scenes = shots.map((sh, k) => {
    const m = n ? I.media[(k + off) % n] : null, lay = m ? (I.layers?.get(m) || plainLayer(m)) : null;
    const line = textShots.get(k), mood = m ? moodOf(m) : { lum: 0.4 };
    // sujet bien détouré : son fond est remplacé par un décor aux couleurs du plan de référence (studio)
    let stage2 = null;
    if (!I.remake && lay?.fg && Math.abs((sh.lum ?? 0.4) - mood.lum) > 0.2) {
      const c = document.createElement('canvas'); c.width = lay.w; c.height = lay.h; const cg = c.getContext('2d');
      const gr = cg.createLinearGradient(0, 0, 0, lay.h); gr.addColorStop(0, sh.top || sh.color || '#111'); gr.addColorStop(1, sh.bottom || '#050507'); cg.fillStyle = gr; cg.fillRect(0, 0, lay.w, lay.h);
      const hue = R.palette?.[k % Math.max(1, R.palette.length)] || acc, rg = cg.createRadialGradient(lay.w * lay.cx, lay.h * lay.cy, 0, lay.w * lay.cx, lay.h * lay.cy, Math.max(lay.w, lay.h) * 0.6);
      rg.addColorStop(0, hue + 'aa'); rg.addColorStop(1, hue + '00'); cg.fillStyle = rg; cg.fillRect(0, 0, lay.w, lay.h);
      stage2 = { ...lay, bg: c };
    }
    const contain = !!I.remake && (sh.kind === 'card' || (sh.spread || 0) > 0.2) && m && Math.abs((m.el.videoWidth || 16) / (m.el.videoHeight || 9) - W / H) > 0.3;
    const tr = sh.trans && sh.trans !== 'cut' ? sh.trans : null, last = k === shots.length - 1, card = !I.remake && ((sh.kind === 'card' && (line || !m)) || (last && !!(I.brand || I.logo)));
    return { dur: Math.max(0.25, sh.dur), tin: tr, draw: (S, t, d, T) => {
      const g = S.g, p = clamp(t / d);
      if (card) { // carton : dégradé aux couleurs du plan de référence, halo qui respire, poussière lumineuse
        const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, sh.top || sh.color || '#050507'); gr.addColorStop(1, sh.bottom || '#050507'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
        const hue = R.palette?.[(k + 1) % Math.max(1, R.palette.length)] || acc;
        glow(S, W / 2 + Math.sin(T * 0.6 + k) * W * 0.08, H * (0.15 + 0.1 * Math.sin(T * 0.5)), Math.max(W, H) * 0.55, [hue, 'rgba(0,0,0,0)'], (sh.lum ?? 0.2) < 0.25 ? 0.35 : 0.2);
        sparkles(S, T, { n: 24, alpha: 0.3, speed: 0.02 });
      } else if (I.remake && m) { // refaire : l'extrait recadré sur son centre d'intérêt (utile pour passer de l'horizontal au vertical)
        const [iw, ih] = [m.el.videoWidth || m.el.width, m.el.videoHeight || m.el.height], z = 1.02 + 0.04 * p, sc = Math.max(W / iw, H / ih) * z, dw = iw * sc, dh = ih * sc;
        const f = sh.focus || [0.5, 0.5], px = dw > W ? clamp((W / 2 - f[0] * dw) / (W - dw)) : 0.5, py = dh > H ? clamp((H / 2 - f[1] * dh) / (H - dh)) : 0.5;
        if (contain) { // plan de texte : on garde toute l'image (sinon le texte serait coupé), sur un fond flouté
          g.save(); if ('filter' in g) g.filter = `blur(${Math.round(40 * S.U)}px) brightness(0.55)`; cover(S, m, -60 * S.U, -60 * S.U, W + 120 * S.U, H + 120 * S.U, { zoom: 1.1, t }); g.restore();
          const k2 = Math.min(W / iw, H / ih) * (1 + 0.02 * p); g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 40 * S.U; cover(S, m, W / 2 - iw * k2 / 2, H / 2 - ih * k2 / 2, iw * k2, ih * k2, { t, radius: 18 * S.U }); g.restore();
        } else cover(S, m, 0, 0, W, H, { zoom: z, px, py, t });
      } else if (stage2) drawMove(S, stage2, sh.move || 'push', p, T);
      else if (lay) drawMove(S, lay, sh.move || 'push', p, T);
      else if (m) media(S, I, (k + off) % n, 0, 0, W, H, { zoom: 1.05 + 0.1 * p, t });
      else { const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, sh.color || acc); gr.addColorStop(1, '#050507'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
      // étalonnage : teinte et luminosité du plan de référence
      if (sh.color && m && !card && !stage2 && !I.remake) { g.save(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.3; g.fillStyle = sh.color; g.fillRect(0, 0, W, H); g.restore(); }
      const dl = (sh.lum ?? 0.4) - mood.lum;
      if (m && !card && !stage2 && !I.remake && Math.abs(dl) > 0.05) { g.save(); g.globalCompositeOperation = dl < 0 ? 'multiply' : 'screen'; g.globalAlpha = Math.min(dl < 0 ? 0.35 : 0.5, Math.abs(dl) * 0.9); g.fillStyle = dl < 0 ? '#000' : '#fff'; g.fillRect(0, 0, W, H); g.restore(); }
      if (dark) { const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)'); g.fillStyle = v; g.fillRect(0, 0, W, H); }
      if (line) {
        const fam = fast ? ANTON : DISPLAY, w8 = fast ? 400 : 600, txt = fast ? line.toUpperCase() : line, size = Math.min(card ? (V ? 96 : 110) : (V ? 84 : 96), fit(S, txt, 110, w8, fam, W * 0.86));
        if (I.remake && !contain) { const bd = g.createLinearGradient(0, H * 0.7, 0, H); bd.addColorStop(0, 'rgba(0,0,0,0)'); bd.addColorStop(1, 'rgba(0,0,0,0.7)'); g.fillStyle = bd; g.fillRect(0, H * 0.7, W, H * 0.3); }
        g.save(); g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 24 * S.U;
        rise(S, txt, W / 2, I.remake ? (contain ? H * 0.16 : H * 0.86) : last && (I.brand || I.logo) ? H * 0.28 : lay?.fg && !card ? H * (V ? 0.9 : 0.88) : lower && !card ? H * 0.8 : H / 2, size, Math.max(0, t - 0.08), { fill: '#fff', weight: w8, family: fam, unit: letterAnim && txt.length < 22 ? 'letter' : 'word', stagger: Math.min(0.08, d * 0.5 / Math.max(1, txt.length)), dur: Math.min(0.5, d * 0.4) });
        g.restore();
      }
      if (last && (I.brand || I.logo) && !I.remake) { // signature finale (pas en « refaire » : la vidéo a déjà sa fin)
        const a = ease.out(clamp(t / 0.6)), s0 = 130 * S.U * ease.back(clamp(t / 0.5));
        if (!card) { g.save(); g.globalAlpha = a * 0.45; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.restore(); }
        if (I.logo && s0 > 0) cover(S, I.logo, W / 2 - s0 / 2, H * 0.42 - s0 / 2, s0, s0, { radius: 28 * S.U });
        if (I.brand) rise(S, I.brand.toUpperCase(), W / 2, I.logo ? H * 0.62 : H * 0.55, Math.min(V ? 120 : 150, fit(S, I.brand.toUpperCase(), 150, 700, DISPLAY, W * 0.8)), Math.max(0, t - 0.25), { fill: '#fff', weight: 700, family: DISPLAY, unit: 'letter', stagger: 0.04 });
      }
      grain(S, T, dark ? 0.08 : 0.04);
    } };
  });
  return timeline(scenes, STORY_MAX);
}

/* ================= 7. Pitch produit : le genre des vidéos de lancement modernes (SaaS, fintech, crypto) ================= */
// Petits signes dans les lignes de texte :
//   texte simple → mots qui apparaissent un par un ; *mot* → mot mis en avant ; $JETON → pastille
//   > message / < réponse → bulles de discussion ; - élément → liste qui se coche (la ligne d'avant qui finit par « : » sert de titre)
//   [Bouton] → clic sur un bouton ; = 12000 USD → chiffre qui défile ; [image] → place la prochaine image
function blocksOf(lines) {
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim(); if (!l) continue;
    if (/^[<>]\s?/.test(l)) { const last = out.at(-1); const msg = { me: l[0] === '>', text: l.slice(1).trim() }; if (last?.type === 'chat') last.msgs.push(msg); else out.push({ type: 'chat', msgs: [msg] }); continue; }
    if (/^[-•]\s+/.test(l)) { const last = out.at(-1), item = l.replace(/^[-•]\s+/, ''); if (last?.type === 'list') last.items.push(item); else { let title = ''; if (out.at(-1)?.type === 'words' && /:\s*$/.test(out.at(-1).text)) title = out.pop().text.replace(/:\s*$/, ''); out.push({ type: 'list', title, items: [item] }); } continue; }
    if (/^\[image\]$/i.test(l)) { out.push({ type: 'image' }); continue; }
    if (/^\[[^\]]{1,30}\]$/.test(l)) { out.push({ type: 'button', label: l.slice(1, -1) }); continue; }
    const n = /^=\s*([\d\s.,]+)\s*(.*)$/.exec(l); if (n) { out.push({ type: 'counter', to: Number(n[1].replace(/[\s,]/g, '').replace(/\.(?=\d{3}\b)/g, '')) || 0, unit: n[2] }); continue; }
    out.push({ type: 'words', text: l });
  }
  return out;
}
// mots d'une ligne : texte, mot mis en avant (*…*), pastille ($…)
const tokensOf = str => { let on = false; return str.split(/\s+/).filter(Boolean).map(w0 => { const open = /^\*/.test(w0) && !/^\*.+\*[.,!?]?$/.test(w0), close = !/^\*/.test(w0) && /\*[.,!?]?$/.test(w0); if (open) on = true; const inSpan = on; if (close) on = false; const w = inSpan ? `*${w0.replace(/\*/g, '')}*` : w0; return w; }).map(w => /^\*.+\*[.,!?]?$/.test(w) ? { w: w.replace(/\*/g, ''), em: true } : /^#[\p{L}\d-]{2,20}[.,!?]?$/u.test(w) ? { w: w.slice(1).replace(/[.,!?]$/, ''), pill: true, plain: true } : /^\$[A-Za-z0-9]{2,12}[.,!?]?$/.test(w) ? { w: w.replace(/[.,!?]$/, ''), pill: true } : { w }); };
function pitch(S, I) {
  const W = S.W, H = S.H, V = S.vertical, acc = I.accent || '#5b5bf7', U = S.U;
  const lines = I.lines.length ? I.lines : DEFAULTS.pitch[I.lang];
  let blocks = blocksOf(lines);
  // images placées automatiquement toutes les deux scènes si aucune n'est indiquée
  if (I.media.length && !blocks.some(b => b.type === 'image')) { const out = []; let k = 0; blocks.forEach((b, i) => { out.push(b); if (i % 2 === 1 && k < I.media.length) { out.push({ type: 'image' }); k++; } }); while (k < Math.min(I.media.length, 3)) { out.push({ type: 'image' }); k++; } blocks = out; }
  // ambiance : clair (fond gris très doux), dégradé de marque, ou sombre ; selon la description ou la variante
  const theme = I.theme || ['light', 'mesh', 'light', 'dark'][Math.floor(rnd(41) * 4)]; // pastel : sur demande (« rose », « pour fille »…)
  const soft = theme === 'pastel', ink = soft ? '#3b1830' : theme === 'light' ? '#111114' : '#ffffff', sub = soft ? 'rgba(59,24,48,0.5)' : theme === 'light' ? 'rgba(17,17,20,0.45)' : 'rgba(255,255,255,0.55)';
  const back = (S, T, k = 0) => {
    const g = S.g;
    if (I.bg) { paintBg(S, I.bg); return; } // fond décrit par la personne (uni ou dégradé)
    if (soft) { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#fff3f8'); gr.addColorStop(1, '#fbd6e8'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      glow(S, W * 0.2 + Math.sin(T * 0.35 + k) * W * 0.08, H * 0.25, Math.max(W, H) * 0.45, [acc + '55', acc + '00'], 1); glow(S, W * 0.85 + Math.cos(T * 0.3 + k) * W * 0.06, H * 0.8, Math.max(W, H) * 0.5, ['rgba(201,182,255,0.45)', 'rgba(201,182,255,0)'], 1);
      sparkles(S, T, { n: 26, alpha: 0.55, speed: 0.012 }); }
    else if (theme === 'light') { g.fillStyle = '#f3f3f4'; g.fillRect(0, 0, W, H); glow(S, W / 2 + Math.sin(T * 0.3 + k) * W * 0.1, H * 1.05, Math.max(W, H) * 0.6, [acc + '66', acc + '00'], 1); }
    else if (theme === 'mesh') { g.fillStyle = acc; g.fillRect(0, 0, W, H); for (let j = 0; j < 4; j++) glow(S, W * (0.2 + 0.6 * rnd(j + k * 3)) + Math.sin(T * 0.4 + j) * W * 0.08, H * (0.2 + 0.6 * rnd(j + 9 + k)) + Math.cos(T * 0.35 + j) * H * 0.08, Math.max(W, H) * 0.45, [j % 2 ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.3)', 'rgba(255,255,255,0)'], 1); }
    else { g.fillStyle = '#060608'; g.fillRect(0, 0, W, H); glow(S, W / 2, -H * 0.1, Math.max(W, H) * 0.7, [acc + '88', acc + '00'], 1); }
  };
  const pushIn = (S, p) => { const k = 1 + 0.03 * p; S.g.translate(W / 2, H / 2); S.g.scale(k, k); S.g.translate(-W / 2, -H / 2); };
  const BIG = V ? 92 : 100, fam = DISPLAY;
  // une ligne de mots qui apparaissent l'un après l'autre (flou → net, léger glissement)
  const wordsScene = (S, b, t, d) => {
    const g = S.g, toks = tokensOf(b.text), n = toks.length, size = n <= 2 ? BIG * 1.5 : n <= 5 ? BIG : BIG * 0.8, gap = size * 0.28 * S.T;
    font(S, size, 500, fam); const pad = size * 0.35 * S.T, wOf = tk => g.measureText(tk.w).width + (tk.pill ? (tk.plain ? pad * 2.4 : pad * 2.4) : 0);
    const rows = [[]]; let rw = 0; for (const tk of toks) { const w = wOf(tk); if (rw + w > W * 0.84 && rows.at(-1).length) { rows.push([]); rw = 0; } rows.at(-1).push(tk); rw += w + gap; }
    const lh = size * S.T * 1.25, y0 = H / 2 - (rows.length - 1) * lh / 2; let idx = 0;
    rows.forEach((row, r) => {
      const tw = row.reduce((a, tk) => a + wOf(tk), 0) + gap * (row.length - 1); let x = W / 2 - tw / 2;
      for (const tk of row) {
        const q = clamp((t - 0.15 - idx * 0.16) / 0.45), e = ease.out(q), w = wOf(tk), y = y0 + r * lh; idx++;
        if (q > 0) {
          g.save(); g.globalAlpha = q; if ('filter' in g && q < 1) g.filter = `blur(${((1 - e) * size * 0.12 * S.T).toFixed(1)}px)`; g.translate((1 - e) * 26 * U, 0);
          if (tk.pill) { g.fillStyle = theme === 'mesh' ? '#fff' : acc; if (soft) { g.shadowColor = acc + '66'; g.shadowBlur = 24 * U; } g.beginPath(); g.roundRect(x, y - size * 0.62 * S.T, w, size * 1.24 * S.T, size * 0.62 * S.T); g.fill(); g.shadowBlur = 0; const pc = theme === 'mesh' ? acc : '#fff'; g.fillStyle = pc; if (!tk.plain) { g.beginPath(); g.arc(x + pad * 1.05, y, size * 0.24 * S.T, 0, 7); g.fill(); } font(S, size * 0.9, 600, fam); g.fillStyle = pc; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(tk.w, x + (tk.plain ? pad * 1.2 : pad * 1.7), y + 2 * U); }
          else { font(S, size, tk.em ? 700 : 500, fam); g.fillStyle = tk.em ? (theme === 'light' || soft ? acc : '#fff') : ink; if (tk.em && theme !== 'light' && !soft) { g.shadowColor = acc; g.shadowBlur = 40 * U; } g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(tk.w, x, y); }
          g.restore();
        }
        x += w + gap;
      }
    });
  };
  const bubble = (S, x, y, w, h, me) => { const g = S.g; g.save(); g.shadowColor = 'rgba(0,0,0,0.12)'; g.shadowBlur = 24 * U; g.fillStyle = me ? (theme === 'mesh' ? '#111114' : acc) : (theme === 'dark' ? 'rgba(255,255,255,0.14)' : '#ffffff'); g.beginPath(); g.roundRect(x, y, w, h, Math.min(h / 2, 34 * U)); g.fill(); g.restore(); };
  // découpe un message en lignes qui tiennent dans la bulle
  const wrap = (S, str, size, maxW) => { const out = ['']; for (const w of str.split(/\s+/)) { const tt = (out.at(-1) + ' ' + w).trim(); if (out.at(-1) && textWidth(S, tt, size, 500, fam) > maxW) out.push(w); else out[out.length - 1] = tt; } return out; };
  const chatScene = (S, b, t) => {
    const g = S.g, cw = Math.min(W * 0.88, 1300 * U), x0 = W / 2 - cw / 2, fs = 54, padX = 36 * U, padY = 20 * U, step = 1.15, gapY = 18 * U;
    const msgs = b.msgs.map(m => { const L = wrap(S, m.text, fs, cw * 0.78 - padX * 2); const tw = Math.max(...L.map(l => textWidth(S, l, fs, 500, fam))) + padX * 2; return { ...m, L, tw, h: L.length * fs * S.T * 1.3 + padY * 2 }; });
    const shown = msgs.filter((_, i) => t > 0.3 + i * step).slice(-5), total = shown.reduce((a, m) => a + m.h + gapY, -gapY); let y = H / 2 - total / 2;
    for (const m of shown) {
      const i = msgs.indexOf(m), q = ease.back(clamp((t - 0.3 - i * step) / 0.35)), typing = !m.me && t < 0.3 + i * step + 0.45;
      const bw = typing ? 130 * U : m.tw, bh = typing ? fs * S.T * 1.3 + padY * 2 : m.h, bx = m.me ? x0 + cw - bw : x0;
      g.save(); g.translate(bx + (m.me ? bw : 0), y + bh / 2); g.scale(q, q); g.translate(-(bx + (m.me ? bw : 0)), -(y + bh / 2));
      bubble(S, bx, y, bw, bh, m.me);
      if (typing) for (let k = 0; k < 3; k++) { g.fillStyle = theme === 'dark' ? '#ddd' : '#999'; g.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 6 + k)); g.beginPath(); g.arc(bx + 35 * U + k * 30 * U, y + bh / 2, 8 * U, 0, 7); g.fill(); }
      else m.L.forEach((l, j) => text(S, l, bx + padX, y + padY + (j + 0.5) * fs * S.T * 1.3, fs, { color: m.me ? '#fff' : (theme === 'dark' ? '#fff' : '#111114'), weight: 500, family: fam, align: 'left' }));
      g.restore(); y += m.h + gapY;
    }
  };
  const listScene = (S, b, t) => {
    const g = S.g, fs = 48, rh = fs * S.T * 2, cw = Math.min(W * 0.88, 1300 * U), n = Math.min(7, b.items.length), th = b.title ? fs * S.T * 2.6 : 0, ch = th + rh * n + 40 * U, x = W / 2 - cw / 2, y = H / 2 - ch / 2;
    const a = ease.out(clamp(t / 0.4)); g.save(); g.globalAlpha = a; g.translate(0, (1 - a) * 40 * U);
    const lk = theme === 'dark' ? '#fff' : '#111114'; // encre de la carte (blanche sauf en sombre)
    card(S, x, y, cw, ch, { r: 30, fill: theme === 'dark' ? 'rgba(255,255,255,0.08)' : '#fff', shadow: theme === 'dark' ? 0 : 0.14 });
    if (b.title) text(S, b.title, x + 40 * U, y + th / 2 + 10 * U, Math.min(fs * 1.3, fit(S, b.title, fs * 1.3, 700, fam, cw - 80 * U)), { color: lk, weight: 700, family: fam, align: 'left' });
    b.items.slice(0, n).forEach((it, i) => {
      const q = clamp((t - 0.5 - i * 0.35) / 0.3), ok = clamp((t - 0.8 - i * 0.35) / 0.25), yy = y + th + 20 * U + i * rh + rh / 2; if (q <= 0) return;
      g.save(); g.globalAlpha *= q; g.translate((1 - ease.out(q)) * 30 * U, 0);
      g.fillStyle = `hsl(${(i * 67 + 200) % 360} 70% ${theme === 'dark' ? 30 : 92}%)`; g.beginPath(); g.roundRect(x + 40 * U, yy - fs * 0.7 * S.T, fs * 1.4 * S.T, fs * 1.4 * S.T, 10 * U); g.fill();
      text(S, it.slice(0, 1).toUpperCase(), x + 40 * U + fs * 0.7 * S.T, yy, fs * 0.8, { color: lk, weight: 700, family: fam });
      text(S, it, x + 40 * U + fs * 2 * S.T, yy, Math.min(fs, fit(S, it, fs, 500, fam, cw - fs * 2 * S.T - 140 * U)), { color: lk, weight: 500, family: fam, align: 'left' });
      const cx = x + cw - 60 * U; g.strokeStyle = ok > 0 ? acc : sub; g.lineWidth = 3 * U; g.beginPath(); g.arc(cx, yy, 18 * U, 0, 7); g.stroke();
      if (ok > 0) { g.fillStyle = acc; g.beginPath(); g.arc(cx, yy, 18 * U * ease.back(ok), 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 4 * U; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - 8 * U, yy); g.lineTo(cx - 2 * U, yy + 7 * U); g.lineTo(cx + 9 * U, yy - 7 * U); g.stroke(); }
      g.restore();
    });
    g.restore();
  };
  const buttonScene = (S, b, t, d) => {
    const g = S.g, fs = V ? 70 : 76, press = prog(t, d * 0.55, 0.3), k = ease.back(clamp(t / 0.4)) * (1 - 0.06 * Math.sin(Math.PI * press)), bw = (textWidth(S, b.label, fs, 600, fam) + 120 * U) * k, bh = fs * S.T * 2.1 * k;
    g.save(); g.shadowColor = acc + '88'; g.shadowBlur = 50 * U; g.fillStyle = acc; g.beginPath(); g.roundRect(W / 2 - bw / 2, H / 2 - bh / 2, bw, bh, bh / 2); g.fill(); g.restore();
    text(S, b.label, W / 2, H / 2, fs * k, { color: '#fff', weight: 600, family: fam });
    if (press > 0) { g.save(); g.strokeStyle = acc; g.lineWidth = 4 * U; g.globalAlpha = 1 - press; g.beginPath(); g.roundRect(W / 2 - bw / 2 - 40 * U * press, H / 2 - bh / 2 - 40 * U * press, bw + 80 * U * press, bh + 80 * U * press, bh); g.stroke(); g.restore(); }
    const cp = ease.inOut(prog(t, 0.2, d * 0.35)); cursor(S, lerp(W * 0.85, W / 2 + bw * 0.2, cp), lerp(H * 0.9, H / 2 + bh * 0.2, cp), { press });
  };
  const counterScene = (S, b, t) => {
    const fs = V ? 170 : 190, v = counter(b.to < 100 ? 0 : Math.round(b.to * 0.6), b.to, clamp((t - 0.1) / 1.2));
    rise(S, v, W / 2, H / 2 - (b.unit ? fs * 0.25 * S.T : 0), fs, 0.6, { fill: ink, weight: 700, family: fam });
    if (b.unit) rise(S, b.unit, W / 2, H / 2 + fs * 0.6 * S.T, fs * 0.28, Math.max(0, t - 0.3), { fill: sub, weight: 500, family: fam });
  };
  const imageScene = (S, k, t, d, T) => {
    const m = pick(I, k); if (!m) return; const [iw, ih] = m.kind === 'video' ? [m.el.videoWidth, m.el.videoHeight] : [m.el.width, m.el.height], ratio = iw / ih, p = t / d;
    const C = camera(S, { z: lerp(-40, 90, ease.inOut(p)) * U, x: Math.sin(T * 0.5) * 15 * U }), dir = k % 2 ? 1 : -1;
    const lay = I.layers?.get(m);
    if (lay?.fg) { // produit bien détouré : il flotte et tourne doucement, avec une ombre au sol
      const ph = H * (V ? 0.5 : 0.72), pw = ph * lay.w / lay.h, bob = Math.sin(T * 1.6) * 12 * U;
      const sp = project(C, [0, ph * 0.5 * (lay.box[3] - 0.5) * 2 + 30 * U, 0]), g = S.g, sw = pw * (lay.box[2] - lay.box[0]) * 0.45 * sp[3];
      const gr = g.createRadialGradient(sp[0], sp[1], 0, sp[0], sp[1], sw); gr.addColorStop(0, 'rgba(0,0,0,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(sp[0], sp[1]); g.scale(1, 0.16); g.translate(-sp[0], -sp[1]); g.fillStyle = gr; g.beginPath(); g.arc(sp[0], sp[1], sw, 0, 7); g.fill(); g.restore();
      plane(S, C, { at: [0, bob - 20 * U, 0], w: pw, h: ph, ry: lerp(dir * 28, dir * -10, ease.inOut(p)), rx: 4, rz: lerp(dir * -5, dir * 2, p), src: lay.fg, shadow: 0, shine: false, grid: 12 });
      return;
    }
    if (ratio < 0.62) phone(S, C, { at: [0, 0, 0], h: H * (V ? 0.62 : 0.8), ry: lerp(dir * 22, dir * 6, ease.out(p)), rx: lerp(10, 3, ease.out(p)), screen: m.kind === 'video' ? m : m.el });
    else { const fw = Math.min(W * (V ? 0.86 : 0.8), H * (V ? 0.6 : 0.78) * ratio), fh = fw / ratio; const out = plane(S, C, { at: [0, 0, 0], w: fw, h: fh, rx: lerp(10, 2, ease.out(p)), ry: lerp(dir * 14, dir * 3, ease.out(p)), r: 26 * U, src: m, fill: '#fff', shadow: theme === 'light' ? 0.25 : 0.5, t });
      if (out) { const tgt = project(C, rot([(rnd(k + 3) - 0.5) * fw * 0.5, (rnd(k + 5) - 0.5) * fh * 0.4, 0], [0, 0, 0], {})), cp = ease.inOut(prog(t, d * 0.25, d * 0.4)), press = prog(t, d * 0.72, 0.3); cursor(S, lerp(W * 0.86, tgt[0], cp), lerp(H * 0.9, tgt[1], cp), { press }); } }
  };
  const endScene = (S, t, d, T) => {
    const g = S.g; if (soft) { const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, acc); gr.addColorStop(1, '#b79cff'); g.fillStyle = gr; g.fillRect(0, 0, W, H); sparkles(S, T, { n: 40, alpha: 0.7, speed: 0.015 }); } else { g.fillStyle = theme === 'mesh' ? acc : '#060608'; g.fillRect(0, 0, W, H); } if (!soft) glow(S, W / 2, H * 1.1, Math.max(W, H) * 0.7, [acc + 'aa', acc + '00'], theme === 'mesh' ? 0.3 : 0.8);
    const name = I.brand || 'ClawdTrust', fs = Math.min(V ? 130 : 140, fit(S, name, 140, 600, fam, W * (I.logo ? 0.6 : 0.84))), ls = fs * S.T * 1.05, a = ease.back(clamp(t / 0.5));
    if (V && I.logo) { // vertical : grand logo au-dessus du nom
      const L2 = W * 0.34, k2 = ease.back(clamp(t / 0.6)); if (k2 > 0) { g.save(); g.translate(W / 2, H * 0.4); g.scale(k2, k2); cover(S, I.logo, -L2 / 2, -L2 / 2, L2, L2, { radius: 0 }); g.restore(); }
      rise(S, name, W / 2, H * 0.56, fs, Math.max(0, t - 0.35), { fill: '#fff', weight: 600, family: fam, unit: 'letter', stagger: 0.035 });
      if (I.end) rise(S, I.end, W / 2, H * 0.56 + fs * S.T * 1.1, Math.max(fs * 0.4, 34), Math.max(0, t - 0.9), { fill: 'rgba(255,255,255,0.8)', weight: 500, family: fam });
      return;
    }
    const nw = textWidth(S, name, fs, 600, fam), tot = (I.logo ? ls + 30 * U : 0) + nw, x0 = W / 2 - tot / 2;
    if (I.logo && a > 0) { g.save(); g.translate(x0 + ls / 2, H / 2); g.scale(a, a); cover(S, I.logo, -ls / 2, -ls / 2, ls, ls, { radius: ls * 0.24 }); g.restore(); }
    rise(S, name, x0 + (I.logo ? ls + 30 * U : 0), H / 2, fs, Math.max(0, t - 0.25), { fill: '#fff', weight: 600, family: fam, align: 'left', unit: 'letter', stagger: 0.035 });
    if (I.end) rise(S, I.end, W / 2, H / 2 + fs * S.T * 1.1, Math.max(fs * 0.4, 34), Math.max(0, t - 0.9), { fill: 'rgba(255,255,255,0.7)', weight: 500, family: fam });
  };
  let imgK = 0;
  const scenes = blocks.map((b, i) => {
    const k = b.type === 'image' ? imgK++ : 0;
    const dur = b.type === 'words' ? 1.1 + tokensOf(b.text).length * 0.2 + 0.7 : b.type === 'chat' ? 0.8 + b.msgs.length * 1.15 + 0.6 : b.type === 'list' ? 1.2 + Math.min(7, b.items.length) * 0.35 + 1 : b.type === 'button' ? 2.2 : b.type === 'counter' ? 2.2 : (blocks.filter(x => x.type === 'image').length > 8 ? 2.3 : 2.8); // beaucoup d'images : plans plus courts pour tenir dans la durée
    const tin = i === 0 ? null : b.type === 'image' || blocks[i - 1].type === 'image' ? (rnd(i + 51) > 0.5 ? 'zoom' : 'blur') : 'blur';
    return { dur, tin, draw: (S, t, d, T) => {
      back(S, T, i); S.g.save(); pushIn(S, t / d);
      if (b.type === 'words') wordsScene(S, b, t, d); else if (b.type === 'chat') chatScene(S, b, t); else if (b.type === 'list') listScene(S, b, t); else if (b.type === 'button') buttonScene(S, b, t, d); else if (b.type === 'counter') counterScene(S, b, t); else imageScene(S, k, t, d, T);
      S.g.restore(); grain(S, T, 0.03);
    } };
  });
  scenes.push({ dur: 3.2, tin: 'blur', draw: (S, t, d, T) => endScene(S, t, d, T) });
  return timeline(scenes);
}

export const STYLES = {
  galerie: { build: galerie, sell: true, name: { fr: 'Galerie produits', en: 'Product gallery' }, hint: { fr: 'Fond noir, mur de cartes qui tourne, un produit à la fois avec zoom et message de vente', en: 'Black, spinning card wall, one product at a time with zoom and a sales line' }, accent: '#ff7fb0' },
  vitrine: { build: vitrine, sell: true, name: { fr: 'Vitrine', en: 'Showcase' }, hint: { fr: 'Gris clair et noir, champ qui s\'écrit, cartes qui flottent, défilé, signature', en: 'Light grey and black, typed field, floating cards, carousel, signature' }, accent: '#ff3d8b' },
  forme: { build: forme, name: { fr: 'Une forme qui change', en: 'Morphing shape' }, hint: { fr: 'Une seule forme devient bouton, chargement, interrupteur, carte, graphique… En noir et blanc. Une ligne par état.', en: 'One shape becomes a button, loader, toggle, card, chart… Black and white. One line per state.' }, accent: '#ffffff', format: '1:1' },
  typo: { build: typo, name: { fr: 'Typographie en mouvement', en: 'Kinetic typography' }, hint: { fr: 'Chaque phrase mise en scène autrement : mot géant, empilement, balayage, rotation. Une phrase par ligne.', en: 'Each line staged differently: giant word, stack, wipe, spin. One sentence per line.' }, accent: '#ffffff' },
  etapes: { build: etapes, name: { fr: 'Explication pas à pas', en: 'Step-by-step explainer' }, hint: { fr: 'Le problème, puis « 1. … 2. … », puis le résultat. Un verre se remplit à chaque étape.', en: 'The problem, then "1. … 2. …", then the result. A glass fills up at each step.' }, accent: '#0b0b0c' },
  eclats: { build: eclats, name: { fr: 'Logo qui s\'assemble', en: 'Logo assembles' }, hint: { fr: 'Ton logo en fil de fer, puis des éclats arrivent un à un et l\'assemblent. Ajoute ton logo.', en: 'Your logo as a wireframe, then shards fly in one by one to assemble it. Add your logo.' }, accent: '#ffffff', format: '1:1' },
  rythme: { build: rythme, name: { fr: 'Rythme et glitch', en: 'Beat & glitch' }, hint: { fr: 'Noir et blanc qui alternent, coupes sur la musique, image qui bugue sur les clics, mot qui s\'écrase au drop. Mets ta musique, un chiffre clé et ton logo.', en: 'Alternating black and white, cuts on the music, image glitches on the clicks, a word slams on the drop. Add your music, a key number and your logo.' }, accent: '#ffffff', format: '16:9' },
  annonce: { build: annonce, name: { fr: 'Annonce de lancement', en: 'Launch announcement' }, hint: { fr: 'Format ordinateur, le danger d\'abord, fenêtre d\'app qui travaille, mots qui tournent, fin noire', en: 'Desktop format, the danger first, an app window at work, rolling words, black ending' }, accent: '#0b0b0c', format: '16:9' },
  pitch: { build: pitch, layers: true, name: { fr: 'Pitch produit', en: 'Product pitch' }, hint: { fr: 'Mots qui apparaissent, bulles, listes, clics, logo', en: 'Words appearing, bubbles, lists, clicks, logo' }, accent: '#5b5bf7' },
  surmesure: { build: surmesure, custom: true, name: { fr: 'Sur mesure', en: 'Custom' }, hint: { fr: 'Suit ta description ou ta vidéo de référence', en: 'Follows your description or reference video' }, accent: '#ffffff' },
  manifeste: { build: manifeste, name: { fr: 'Manifeste', en: 'Manifesto' }, hint: { fr: 'Éditorial, noir, blanc et rouge, rythme qui accélère', en: 'Editorial, black, white and red, speeding rhythm' }, accent: '#ff1a1a' },
  produit: { build: produit, name: { fr: 'Présentation produit', en: 'Product showcase' }, hint: { fr: 'Blanc épuré, mots en couleur, nuage d\'images', en: 'Clean white, colored words, image cloud' }, accent: '#f08a4b' },
  lancement: { build: lancement, name: { fr: 'Lancement d\'app', en: 'App launch' }, hint: { fr: 'Fond sombre, halos, saisie et démonstration', en: 'Dark, glows, typing and demo' }, accent: '#ff4fa3' },
  histoire: { build: (S, I) => histoire(S, I, 'cinema'), story: true, name: { fr: 'Histoire : cinéma', en: 'Story: cinema' }, hint: { fr: 'Bandes noires, sous-titres, ambiance selon chaque image', en: 'Black bars, subtitles, mood from each image' }, accent: '#e8e2d4' },
  conte: { build: (S, I) => histoire(S, I, 'conte'), story: true, name: { fr: 'Histoire : conte', en: 'Story: fairy tale' }, hint: { fr: 'Papier ancien, tons chauds, pages qui tournent', en: 'Old paper, warm tones, turning pages' }, accent: '#c88a3a' },
  manga: { build: (S, I) => histoire(S, I, 'manga'), story: true, name: { fr: 'Histoire : manga', en: 'Story: manga' }, hint: { fr: 'Cases, traits de vitesse, bulles qui frappent', en: 'Panels, speed lines, punchy bubbles' }, accent: '#111111' },
  horreur: { build: (S, I) => histoire(S, I, 'horreur'), story: true, name: { fr: 'Histoire : horreur', en: 'Story: horror' }, hint: { fr: 'Grésillements, rouge sombre, texte qui tremble', en: 'Static, dark red, shaking text' }, accent: '#c01818' },
  docu: { build: (S, I) => histoire(S, I, 'docu'), story: true, name: { fr: 'Histoire : documentaire', en: 'Story: documentary' }, hint: { fr: 'Sobre, bandeaux de titre, chapitres', en: 'Clean, lower thirds, chapters' }, accent: '#f5b301' },
  marque: { build: marque, name: { fr: 'Identité de marque', en: 'Brand identity' }, hint: { fr: 'Clair, vert citron, cartes en relief', en: 'Light, lime green, raised cards' }, accent: '#c6f432' },
};
// « 500 heures de vidéo » → [500, 'heures de vidéo']
export function parseNumber(s) {
  const m = String(s || '').replace(/\s/g, ' ').match(/(\d[\d\s.,]*)\s*([kKmM]?)\s*(.*)/);
  if (!m) return null;
  let n = Number(m[1].replace(/[\s.,]/g, '')); if (!n) return null;
  if (/k/i.test(m[2])) n *= 1000; if (/m/i.test(m[2])) n *= 1e6;
  return [n, m[3].trim()];
}
export function build(styleKey, I) {
  const st = STYLES[styleKey] || STYLES.manifeste;
  return S => { setSeed(I.seed || 0); return st.build(S, { lang: 'fr', lines: [], media: [], logo: null, brand: '', end: '', accent: '', number: null, ...I }); };
}
