// Choisir un fond sans savoir le décrire : des fonds tout faits à toucher, ou une roue des couleurs
// (teinte et saturation), un curseur de clair, un de sombre, un de transparence, le code couleur, une pipette.
// Uni ou dégradé (deux couleurs). Renvoie une description que le studio comprend : « fond dégradé #... vers #... ».
import { PALETTES } from './motion/palette.js';

const T = {
  fr: { ideas: 'Des idées de fonds', mine: 'Ma couleur', solid: 'Uni', grad: 'Dégradé', c1: 'Couleur 1', c2: 'Couleur 2', light: 'Clair', dark: 'Sombre', alpha: 'Transparence', ok: 'Utiliser ce fond', edit: 'Écrire le code', pick: 'Pipette', bad: 'Code couleur invalide (ex. #FF0000).',
    names: { pastel: 'Pastel', neon: 'Néon', luxe: 'Luxe noir et or', terre: 'Terre', vintage: 'Vintage', ocean: 'Océan', sunset: 'Coucher de soleil', foret: 'Forêt', minimal: 'Minimal', bonbon: 'Bonbon', nordique: 'Nordique', tropical: 'Tropical', automne: 'Automne', hiver: 'Hiver', fetes: 'Fêtes', valentin: 'Saint-Valentin', business: 'Business', tech: 'Tech' } },
  en: { ideas: 'Background ideas', mine: 'My colour', solid: 'Solid', grad: 'Gradient', c1: 'Colour 1', c2: 'Colour 2', light: 'Light', dark: 'Dark', alpha: 'Transparency', ok: 'Use this background', edit: 'Type the code', pick: 'Eyedropper', bad: 'Invalid colour code (e.g. #FF0000).',
    names: { pastel: 'Pastel', neon: 'Neon', luxe: 'Black and gold luxury', terre: 'Earth', vintage: 'Vintage', ocean: 'Ocean', sunset: 'Sunset', foret: 'Forest', minimal: 'Minimal', bonbon: 'Candy', nordique: 'Nordic', tropical: 'Tropical', automne: 'Autumn', hiver: 'Winter', fetes: 'Holidays', valentin: 'Valentine', business: 'Business', tech: 'Tech' } },
};
const SOLIDS = ['#0b0b0c', '#f7f7f5', '#e0242a', '#6d1a2b', '#ff6f61', '#d4a017', '#9caf88', '#1d4d3a', '#0f5f6b', '#0d1b3e', '#8b5cf6', '#f2c4ce'];

// HSV <-> RGB
function hsv2rgb(h, s, v) { const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)].map(x => Math.round(x * 255)); }
function rgb2hsv([r, g, b]) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx]; }
const toHex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
const fromHex = h => { const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(h).trim()); if (!m) return null; let x = m[1]; if (x.length === 3) x = x.split('').map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(x.slice(i, i + 2), 16)); };

/** Monte le sélecteur dans `host` ; `done(description, label)` est appelé quand la personne valide. */
export function mountPicker(host, { lang = 'fr', esc, done }) {
  const L = T[lang] || T.fr;
  host.innerHTML = `<div class="cpk">
    <div class="cpk-tabs"><button type="button" data-tab="ideas" class="on">${esc(L.ideas)}</button><button type="button" data-tab="mine">${esc(L.mine)}</button></div>
    <div class="cpk-ideas"><div class="cpk-tiles"></div><div class="cpk-solids"></div></div>
    <div class="cpk-mine" hidden>
      <div class="cpk-mode"><button type="button" data-mode="solid" class="on">${esc(L.solid)}</button><button type="button" data-mode="grad">${esc(L.grad)}</button></div>
      <div class="cpk-which" hidden><button type="button" data-w="0" class="on"><i></i>${esc(L.c1)}</button><button type="button" data-w="1"><i></i>${esc(L.c2)}</button></div>
      <div class="cpk-prev"></div>
      <div class="cpk-code"><span></span><input hidden maxlength="7" spellcheck="false" aria-label="hex"><button type="button" class="icon-btn sm" data-a="drop" title="${esc(L.pick)}"><svg class="i sm"><use href="#search"/></svg></button><button type="button" class="icon-btn sm" data-a="edit" title="${esc(L.edit)}"><svg class="i sm"><use href="#doc"/></svg></button></div>
      <div class="cpk-wheel"><canvas width="560" height="560"></canvas><b></b></div>
      <label class="cpk-sl"><span>${esc(L.light)}</span><input type="range" min="0" max="100" data-s="s"></label>
      <label class="cpk-sl"><span>${esc(L.dark)}</span><input type="range" min="0" max="100" data-s="v"></label>
      <label class="cpk-sl"><span>${esc(L.alpha)}</span><input type="range" min="0" max="100" data-s="a"></label>
    </div>
    <button type="button" class="btn sm dark cpk-ok">${esc(L.ok)}</button>
  </div>`;
  const $ = s => host.querySelector(s);
  const st = { tab: 'ideas', mode: 'solid', w: 0, cols: [{ h: 0, s: 1, v: 1, a: 1 }, { h: 260, s: 0.7, v: 0.55, a: 1 }], pick: null };
  const hexOf = c => { const rgb = hsv2rgb(c.h, c.s, c.v); return toHex(rgb.map(x => Math.round(x * c.a))); }; // transparence : fondue sur le noir de la vidéo
  // idées : palettes en dégradé et couleurs unies
  const tiles = $('.cpk-tiles');
  for (const [k, p] of Object.entries(PALETTES)) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cpk-tile'; b.dataset.k = k;
    b.style.setProperty('background', p.bg.length > 1 ? `linear-gradient(135deg, ${p.bg.join(', ')})` : p.bg[0]);
    const s = document.createElement('span'); s.textContent = L.names[k] || k; s.style.setProperty('color', luminance(p.bg[0]) > 0.45 ? '#0b0b0c' : '#fff'); b.append(s);
    const dot = document.createElement('i'); dot.style.setProperty('background', p.accent); b.append(dot);
    tiles.append(b);
  }
  const solids = $('.cpk-solids');
  for (const c of SOLIDS) { const b = document.createElement('button'); b.type = 'button'; b.className = 'cpk-solid'; b.dataset.c = c; b.style.setProperty('background', c); b.title = c; solids.append(b); }
  // roue : teinte autour, blanc au centre
  const cv = $('canvas'), g = cv.getContext('2d'), R = cv.width / 2;
  (function drawWheel() {
    const img = g.createImageData(cv.width, cv.height);
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      const dx = x - R, dy = y - R, r = Math.hypot(dx, dy) / R, i = (y * cv.width + x) * 4;
      if (r > 1) { img.data[i + 3] = 0; continue; }
      const h = (Math.atan2(-dy, -dx) * 180 / Math.PI + 360) % 360, [cr, cg, cb] = hsv2rgb(h, r, 1);
      img.data[i] = cr; img.data[i + 1] = cg; img.data[i + 2] = cb; img.data[i + 3] = r > 0.985 ? Math.round((1 - r) / 0.015 * 255) : 255;
    }
    g.putImageData(img, 0, 0);
  })();
  const knob = $('.cpk-wheel b');
  function render() {
    const c = st.cols[st.w], hex = hexOf(c), rgb = fromHex(hex);
    $('.cpk-code span').textContent = `${hex.toUpperCase()} · (${rgb.join(', ')})`;
    const a = (c.h * Math.PI / 180), r = c.s * 50;
    knob.style.setProperty('left', `${50 - Math.cos(a) * r}%`); knob.style.setProperty('top', `${50 - Math.sin(a) * r}%`);
    const pure = toHex(hsv2rgb(c.h, 1, 1)), sat = toHex(hsv2rgb(c.h, 1, c.v)), vv = toHex(hsv2rgb(c.h, c.s, 1));
    const sl = (k, bg, val) => { const el = host.querySelector(`[data-s="${k}"]`); el.value = Math.round(val * 100); el.style.setProperty('--track', bg); };
    sl('s', `linear-gradient(90deg, ${toHex(hsv2rgb(c.h, 0, c.v))}, ${sat})`, c.s);
    sl('v', `linear-gradient(90deg, #000, ${vv})`, c.v);
    sl('a', `linear-gradient(90deg, rgba(0,0,0,1), ${toHex(hsv2rgb(c.h, c.s, c.v))})`, c.a);
    const H = st.cols.map(hexOf);
    $('.cpk-prev').style.setProperty('background', st.mode === 'grad' ? `linear-gradient(135deg, ${H[0]}, ${H[1]})` : H[0]);
    host.querySelectorAll('.cpk-which i').forEach((i, k) => i.style.setProperty('background', H[k]));
    void pure;
  }
  const fromPoint = e => { const r = cv.getBoundingClientRect(), p = e.touches ? e.touches[0] : e, dx = (p.clientX - r.left) / r.width * 2 - 1, dy = (p.clientY - r.top) / r.height * 2 - 1; const c = st.cols[st.w]; c.h = (Math.atan2(-dy, -dx) * 180 / Math.PI + 360) % 360; c.s = Math.min(1, Math.hypot(dx, dy)); render(); };
  let dragging = false;
  cv.addEventListener('pointerdown', e => { dragging = true; cv.setPointerCapture(e.pointerId); fromPoint(e); e.preventDefault(); });
  cv.addEventListener('pointermove', e => dragging && fromPoint(e));
  cv.addEventListener('pointerup', () => { dragging = false; });
  host.querySelectorAll('[data-s]').forEach(el => el.addEventListener('input', () => { st.cols[st.w][el.dataset.s] = el.value / 100; render(); }));
  host.addEventListener('click', async e => {
    const t = e.target;
    const tab = t.closest('[data-tab]')?.dataset.tab; if (tab) { st.tab = tab; host.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab)); $('.cpk-ideas').hidden = tab !== 'ideas'; $('.cpk-mine').hidden = tab !== 'mine'; $('.cpk-ok').hidden = tab === 'ideas'; render(); }
    const mode = t.closest('[data-mode]')?.dataset.mode; if (mode) { st.mode = mode; host.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === mode)); $('.cpk-which').hidden = mode !== 'grad'; if (mode === 'solid') st.w = 0; render(); }
    const w = t.closest('[data-w]')?.dataset.w; if (w) { st.w = +w; host.querySelectorAll('[data-w]').forEach(b => b.classList.toggle('on', b.dataset.w === w)); render(); }
    const tile = t.closest('.cpk-tile'); if (tile) return done(`palette ${tile.dataset.k}`, L.names[tile.dataset.k]);
    const solid = t.closest('.cpk-solid'); if (solid) return done(`fond uni ${solid.dataset.c}`, solid.dataset.c.toUpperCase());
    if (t.closest('[data-a="edit"]')) { const inp = $('.cpk-code input'); inp.hidden = false; inp.value = hexOf(st.cols[st.w]); inp.focus(); inp.select(); }
    if (t.closest('[data-a="drop"]') && window.EyeDropper) { try { const r = await new window.EyeDropper().open(); setHex(r.sRGBHex); } catch { /* annulé */ } }
    if (t.closest('.cpk-ok')) { const H = st.cols.map(hexOf); done(st.mode === 'grad' ? `fond dégradé ${H[0]} vers ${H[1]}` : `fond uni ${H[0]}`, st.mode === 'grad' ? `${H[0].toUpperCase()} → ${H[1].toUpperCase()}` : H[0].toUpperCase()); }
  });
  const setHex = hx => { const rgb = fromHex(hx); if (!rgb) return false; const [h, s, v] = rgb2hsv(rgb); Object.assign(st.cols[st.w], { h, s, v, a: 1 }); render(); return true; };
  const inp = $('.cpk-code input');
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); if (setHex(inp.value)) inp.hidden = true; else inp.setCustomValidity(L.bad); } });
  inp.addEventListener('blur', () => { if (setHex(inp.value)) inp.hidden = true; });
  if (!window.EyeDropper) $('[data-a="drop"]').hidden = true; // pipette seulement là où le navigateur la propose
  $('.cpk-ok').hidden = true;
  render();
}
function luminance(h) { const [r, g, b] = fromHex(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
