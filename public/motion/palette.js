import { cover } from './engine.js';
// Couleurs et palettes « comme un pro » : ClawdTrust comprend « fond rouge uni », « dégradé bleu nuit vers violet »,
// « palette pastel », « noir et or luxe », « plus clair », « plus foncé », et garde toujours un texte lisible (contraste WCAG).

// Nuancier : noms courants en français et en anglais (sans accents, en minuscules)
export const NAMED = {
  rouge: '#e0242a', red: '#e0242a', bordeaux: '#6d1a2b', burgundy: '#6d1a2b', carmin: '#a4161a', cerise: '#c1121f', cherry: '#c1121f',
  corail: '#ff6f61', coral: '#ff6f61', saumon: '#fa8072', salmon: '#fa8072', peche: '#ffb38a', peach: '#ffb38a', orange: '#ff8a1e',
  ambre: '#ffb000', amber: '#ffb000', moutarde: '#d4a017', mustard: '#d4a017', jaune: '#ffd21a', yellow: '#ffd21a', citron: '#f5e663', lemon: '#f5e663',
  creme: '#f6efe2', cream: '#f6efe2', ivoire: '#fffbf0', ivory: '#fffbf0', beige: '#e8dcc8', sable: '#d8c3a5', sand: '#d8c3a5', taupe: '#8b7d72', nude: '#e3bc9a',
  chocolat: '#4a2c1d', chocolate: '#4a2c1d', marron: '#6b4226', brown: '#6b4226', caramel: '#c68642', terracotta: '#c8553d', rouille: '#b7410e', rust: '#b7410e',
  olive: '#6b7a3a', kaki: '#8a8a5c', khaki: '#8a8a5c', sauge: '#9caf88', sage: '#9caf88', vert: '#22c55e', green: '#22c55e', menthe: '#98e2c6', mint: '#98e2c6',
  emeraude: '#0f9d75', emerald: '#0f9d75', sapin: '#1d4d3a', pine: '#1d4d3a', turquoise: '#14b8a6', cyan: '#22d3ee', teal: '#0f766e', canard: '#0f5f6b',
  ciel: '#7cc4ff', sky: '#7cc4ff', bleu: '#2b6cff', blue: '#2b6cff', roi: '#1f3fbf', royal: '#1f3fbf', nuit: '#0d1b3e', navy: '#0d1b3e', marine: '#13294b', indigo: '#3b2f8f',
  lavande: '#b9a7e8', lavender: '#b9a7e8', lilas: '#c8a2c8', lilac: '#c8a2c8', violet: '#8b5cf6', purple: '#8b5cf6', prune: '#5e2750', plum: '#5e2750',
  magenta: '#d4148c', fuchsia: '#e8279a', rose: '#ff4fa3', pink: '#ff4fa3', poudre: '#f2c4ce', powder: '#f2c4ce', framboise: '#c72c63', raspberry: '#c72c63',
  or: '#d4a72c', dore: '#d4a72c', gold: '#d4a72c', argent: '#c0c4cc', silver: '#c0c4cc', bronze: '#a46628', cuivre: '#b87333', copper: '#b87333', champagne: '#f1e2c4',
  blanc: '#f7f7f5', white: '#f7f7f5', gris: '#8a8a93', gray: '#8a8a93', grey: '#8a8a93', anthracite: '#2b2d31', charcoal: '#2b2d31', noir: '#0b0b0c', black: '#0b0b0c',
};
// Noms composés (cherchés avant les mots seuls)
const COMPOUND = [[/bleu (de )?nuit|midnight blue/, '#0d1b3e'], [/bleu (de )?roi|royal blue/, '#1f3fbf'], [/bleu ciel|sky blue/, '#7cc4ff'], [/bleu canard|petrol blue/, '#0f5f6b'],
  [/rose poudre|powder pink|dusty pink/, '#f2c4ce'], [/vert (d')?eau/, '#b9e4d0'], [/vert sapin|forest green/, '#1d4d3a'], [/vert olive|olive green/, '#6b7a3a'],
  [/gris clair|light gr[ae]y/, '#d9d9de'], [/gris fonce|dark gr[ae]y/, '#3a3a40'], [/blanc casse|off white/, '#f3efe6'], [/rouge bordeaux/, '#6d1a2b']];

// Palettes de pros : fond (1 ou 2 couleurs), accent, et l'ambiance
export const PALETTES = {
  pastel: { re: /pastel/, bg: ['#fde2e4', '#e2ece9'], accent: '#c8a2c8' },
  neon: { re: /neon|fluo|cyber/, bg: ['#0a0614', '#1a0b3a'], accent: '#39ff14', alt: '#ff2bd6' },
  luxe: { re: /luxe|luxury|premium|chic|noir et or|black and gold/, bg: ['#0b0b0c', '#1c1812'], accent: '#d4a72c' },
  terre: { re: /terre|earth|terracotta|boheme|boho/, bg: ['#f3e3d3', '#e6c9ad'], accent: '#c8553d' },
  vintage: { re: /vintage|retro/, bg: ['#f1e4c3', '#e2c799'], accent: '#b7410e' },
  ocean: { re: /ocean|mer\b|sea|plage|beach/, bg: ['#0f5f6b', '#7cc4ff'], accent: '#ffd21a' },
  sunset: { re: /coucher de soleil|sunset|crepuscule/, bg: ['#ff7e5f', '#7b2ff7'], accent: '#ffe29a' },
  foret: { re: /foret|forest|nature|botanique|botanical/, bg: ['#1d4d3a', '#9caf88'], accent: '#f6efe2' },
  minimal: { re: /minimal|epure|sobre|clean|monochrome|noir et blanc|black and white/, bg: ['#f7f7f5'], accent: '#0b0b0c' },
  bonbon: { re: /bonbon|candy|girly|kawaii/, bg: ['#ffd1e8', '#c9f0ff'], accent: '#ff4fa3' },
  nordique: { re: /nordique|scandinave|nordic|scandi/, bg: ['#eef1f3', '#d9e2e7'], accent: '#2b2d31' },
  tropical: { re: /tropical|exotique|ete\b|summer/, bg: ['#14b8a6', '#ffd21a'], accent: '#ff6f61' },
  automne: { re: /automne|autumn|fall/, bg: ['#6b4226', '#d4a017'], accent: '#f6efe2' },
  hiver: { re: /hiver|winter|neige|snow/, bg: ['#e9f1fb', '#b8cfe8'], accent: '#13294b' },
  fetes: { re: /noel|christmas|fetes|reveillon/, bg: ['#7a0f1a', '#1d4d3a'], accent: '#d4a72c' },
  valentin: { re: /valentin|valentine|amour|love/, bg: ['#ffd1dc', '#c72c63'], accent: '#ffffff' },
  business: { re: /corporate|business|entreprise|professionnel/, bg: ['#13294b', '#1f3fbf'], accent: '#7cc4ff' },
  tech: { re: /\btech\b|futuriste|futuristic|startup/, bg: ['#0b0b0c', '#13294b'], accent: '#22d3ee' },
};

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const hex = h => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const toHex = rgb => '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));
export const lighten = (c, t = 0.35) => mix(c, '#ffffff', t);
export const darken = (c, t = 0.35) => mix(c, '#000000', t);
// luminance relative et contraste (WCAG 2.1)
const lum = c => { const [r, g, b] = hex(c).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** Couleur de texte lisible sur ce fond (noir ou blanc, le plus contrasté). */
export const inkOn = colors => { const avg = colors.length > 1 ? mix(colors[0], colors[colors.length - 1], 0.5) : colors[0]; return contrast(avg, '#0b0b0c') >= contrast(avg, '#ffffff') ? '#0b0b0c' : '#ffffff'; };
/** Accent assez visible sur le fond ; sinon on l'éclaircit ou l'assombrit jusqu'à 3:1. */
export function readableAccent(accent, colors) {
  const avg = colors.length > 1 ? mix(colors[0], colors[colors.length - 1], 0.5) : colors[0];
  let a = accent; for (let k = 0; k < 8 && contrast(a, avg) < 3; k++) a = lum(avg) > 0.4 ? darken(a, 0.18) : lighten(a, 0.18);
  return a;
}

/** Lit les consignes de couleur d'une description. Renvoie { bg: { type, colors, angle }, accent, ink, palette, understood } ou null. */
export function parseColors(text, lang = 'fr') {
  const t = norm(text); if (!t.trim()) return null;
  const found = [];
  let rest = t;
  for (const [re, c] of COMPOUND) { const m = re.exec(rest); if (m) { found.push([m.index, c]); rest = rest.replace(re, ' '.repeat(m[0].length)); } }
  for (const [k, c] of Object.entries(NAMED)) { const m = new RegExp(`\\b${k}s?\\b`).exec(rest); if (m) found.push([m.index, c, m[0].length]); }
  // « vert sauge », « jaune moutarde », « rose fuchsia » : deux couleurs collées = la seconde précise la première
  found.sort((a, b) => a[0] - b[0]);
  for (let k = found.length - 2; k >= 0; k--) { const [i, , len] = found[k], nx = found[k + 1]; if (len && nx[0] - (i + len) <= 1) found.splice(k, 1); }
  for (const m of String(text).matchAll(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi)) found.push([m.index, m[0].toLowerCase()]);
  const named = Object.entries(PALETTES).find(([, p]) => p.re.test(t));
  if (!found.length && !named) return null;
  let cols = [...new Set(found.sort((a, b) => a[0] - b[0]).map(x => x[1]))];
  const out = { understood: [] };
  const fr0 = lang === 'fr', tAt = (/\b(texte|text|ecriture|lettres|titre)\b/.exec(t) || {}).index;
  // seulement une couleur de texte (« texte rouge ») : le fond du style ne change pas
  if (!named && tAt !== undefined && !/\b(fond|arriere[- ]plan|background|bg|degrade|gradient)\b/.test(t) && found.every(x => x[0] > tAt)) return { understood: [fr0 ? `texte ${cols[0]}` : `text ${cols[0]}`], accent: cols[0], text: cols[0] };
  // sans « fond », « dégradé » ni palette nommée, une couleur citée est une couleur d'accent (le fond du style reste)
  if (!named && !/\b(fond|arriere[- ]plan|background|bg|degrade|gradient|uni|solid)\b/.test(t)) return { understood: [fr0 ? `couleurs ${cols.join(' ')}` : `colours ${cols.join(' ')}`], accent: cols[0], palette: cols };
  let bgCols = named ? [...named[1].bg] : [];
  // « fond X » : la couleur juste après « fond / background » est le fond ; les autres servent d'accent
  const fondAt = (/\b(fond|arriere[- ]plan|background|bg)\b/.exec(t) || {}).index, txtAt0 = (/\b(texte|text|ecriture|lettres|titre)\b/.exec(t) || {}).index;
  if (cols.length) {
    if (fondAt !== undefined) { const after = found.filter(x => x[0] > fondAt && (txtAt0 === undefined || x[0] < txtAt0 || txtAt0 < fondAt)).sort((a, b) => a[0] - b[0]).map(x => x[1]); bgCols = after.length ? after.slice(0, /degrade|gradient|vers|to /.test(t) ? 3 : 1) : bgCols; }
    else if (!named) bgCols = cols.slice(0, /degrade|gradient|vers|\bto\b/.test(t) ? 3 : 1);
  }
  if (!bgCols.length) bgCols = cols.slice(0, 1);
  const bgBase = [...bgCols];
  // « texte X » : couleur du texte demandée
  const txtAt = (/\b(texte|text|ecriture|lettres|titre)\b/.exec(t) || {}).index;
  const txtCol = txtAt !== undefined ? found.filter(x => x[0] > txtAt).sort((a, b) => a[0] - b[0])[0]?.[1] : null;
  // nuances : clair, foncé, pastel
  if (/\b(clair|light|pale)\b/.test(t)) bgCols = bgCols.map(c => lighten(c, 0.45));
  if (/\b(fonce|sombre|dark|profond|deep)\b/.test(t)) bgCols = bgCols.map(c => darken(c, 0.35));
  // dégradé ou uni
  const wantsGrad = /degrade|gradient|vers|\bto\b|transition/.test(t), wantsSolid = /\b(uni|plein|solid|flat|plain)\b/.test(t);
  let type = wantsSolid ? 'solid' : wantsGrad || bgCols.length > 1 ? 'gradient' : 'solid';
  if (type === 'gradient' && bgCols.length === 1) bgCols = [bgCols[0], darken(bgCols[0], 0.35)]; // dégradé ton sur ton
  if (type === 'solid') bgCols = bgCols.slice(0, 1);
  const angle = /(degrade|gradient) vertical|vertical (degrade|gradient)|haut en bas|top to bottom/.test(t) ? 90 : /(degrade|gradient) horizontal|horizontal (degrade|gradient)|gauche a droite|left to right/.test(t) ? 0 : /radial|centre|center/.test(t) ? -1 : 45; // 45 : du haut à gauche vers le bas à droite
  out.bg = { type, colors: bgCols, angle };
  const accentRaw = txtCol || cols.find(c => !bgBase.includes(c)) || named?.[1].accent || (lum(bgCols[0]) > 0.5 ? '#0b0b0c' : '#ffffff');
  out.ink = txtCol && contrast(txtCol, mix(bgCols[0], bgCols[bgCols.length - 1], 0.5)) >= 3 ? txtCol : inkOn(bgCols);
  out.accent = readableAccent(accentRaw, bgCols);
  out.palette = [...bgCols, out.accent];
  const fr = lang === 'fr';
  out.understood.push((named ? (fr ? `palette ${named[0]}` : `${named[0]} palette`) + ', ' : '') + (fr ? `fond ${type === 'solid' ? 'uni' : 'dégradé'} ${bgCols.join(' → ')}` : `${type === 'solid' ? 'solid' : 'gradient'} background ${bgCols.join(' → ')}`));
  return out;
}

/** Peint le fond demandé (uni, dégradé linéaire ou radial). */
export function paintBg(S, bg) {
  const g = S.g, W = S.W, H = S.H, c = bg.colors;
  if (bg.type === 'image') { cover(S, bg.m, 0, 0, W, H, { t: 0 }); g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(0, 0, W, H); return; } // image envoyée : couvre tout, voile sombre pour lire le texte
  if (bg.type === 'solid' || c.length < 2) { g.fillStyle = c[0]; g.fillRect(0, 0, W, H); return; }
  let gr;
  if (bg.angle === -1) gr = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2);
  else { const a = bg.angle * Math.PI / 180, dx = Math.cos(a) * W / 2, dy = Math.sin(a) * H / 2; gr = g.createLinearGradient(W / 2 - dx, H / 2 - dy, W / 2 + dx, H / 2 + dy); }
  c.forEach((col, i) => gr.addColorStop(i / (c.length - 1), col));
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
}
