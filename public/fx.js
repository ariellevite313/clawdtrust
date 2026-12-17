// « Suivre la lumière » : le halo des bords en verre suit le pointeur ou le doigt.
// Sans interaction depuis quelques secondes, la lumière fait lentement le tour de l'écran.
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let last = 0, raf = 0, t0 = performance.now();
const set = (x, y) => { root.style.setProperty('--mx', x.toFixed(1) + 'px'); root.style.setProperty('--my', y.toFixed(1) + 'px'); };
const follow = e => { const p = e.touches ? e.touches[0] : e; if (!p) return; last = performance.now(); set(p.clientX, p.clientY); };
addEventListener('pointermove', follow, { passive: true });
addEventListener('touchmove', follow, { passive: true });
addEventListener('pointerdown', follow, { passive: true });
function drift(now) {
  if (now - last > 2500 && !document.hidden) {
    const a = (now - t0) / 9000 * Math.PI * 2, w = innerWidth, h = innerHeight;
    set(w / 2 + Math.cos(a) * w * 0.42, h / 2 + Math.sin(a * 1.3) * h * 0.38);
  }
  raf = requestAnimationFrame(drift);
}
if (!still) raf = requestAnimationFrame(drift);

/* ---------- Verre liquide ----------
   1. Réfraction : le décor derrière le bouton est courbé sur ses bords, comme à travers une lentille.
      Une carte de déplacement (SVG feDisplacementMap) est calculée pour chaque taille de bouton.
      Navigateurs basés sur Chromium seulement ; ailleurs, le verre CSS (flou + reflets) reste affiché.
   2. Élasticité : un bouton tenu suit un peu le doigt, s'étire, puis revient avec un rebond. */
const SEL = '.chip,.payi'; // les boutons sont pleins (sans verre) : plus de réfraction sur eux
const chromium = !!(navigator.userAgentData?.brands || []).find(b => /Chromium|Chrome|Edge/i.test(b.brand)) || (/Chrome\//.test(navigator.userAgent) && !/Edg\/|OPR\//.test(navigator.userAgent) && !/Firefox|FxiOS|CriOS/.test(navigator.userAgent) && !/iPhone|iPad/.test(navigator.userAgent));
const NS = 'http://www.w3.org/2000/svg';
let defs = null;
const made = new Map();
function lensMap(w, h, r) {
  // Rouge / vert = direction du décalage ; 128 = aucun décalage. Plus fort près du bord, nul au centre.
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h), band = Math.max(6, Math.min(w, h) * 0.42);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // distance signée au bord d'un rectangle arrondi
    const qx = Math.abs(x + .5 - w / 2) - (w / 2 - r), qy = Math.abs(y + .5 - h / 2) - (h / 2 - r);
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), out = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
    const d = -out; // distance vers l'intérieur
    let nx = 0, ny = 0;
    if (d < band && d > -1) {
      const len = Math.hypot(ox, oy) || 1;
      nx = qx > 0 || qy > 0 ? (ox / len) * Math.sign(x + .5 - w / 2) : 0;
      ny = qx > 0 || qy > 0 ? (oy / len) * Math.sign(y + .5 - h / 2) : 0;
      if (!(qx > 0 || qy > 0)) { if (qx > qy) nx = Math.sign(x + .5 - w / 2); else ny = Math.sign(y + .5 - h / 2); }
      const k = Math.pow(1 - Math.max(0, d) / band, 2.2);
      nx *= k; ny *= k;
    }
    const i = (y * w + x) * 4;
    img.data[i] = 128 + nx * 127; img.data[i + 1] = 128 + ny * 127; img.data[i + 2] = 128; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
}
function filterFor(w, h, r) {
  const key = `${w}x${h}r${r}`;
  if (made.has(key)) return made.get(key);
  if (!defs) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('lg-defs');
    defs = document.createElementNS(NS, 'defs'); svg.append(defs); document.body.append(svg);
  }
  const id = 'lgf' + made.size;
  const f = document.createElementNS(NS, 'filter');
  for (const [k, v] of Object.entries({ id, x: '0', y: '0', width: String(w), height: String(h), filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' })) f.setAttribute(k, v);
  const im = document.createElementNS(NS, 'feImage');
  for (const [k, v] of Object.entries({ href: lensMap(w, h, r), x: '0', y: '0', width: String(w), height: String(h), result: 'map', preserveAspectRatio: 'none' })) im.setAttribute(k, v);
  const dm = document.createElementNS(NS, 'feDisplacementMap');
  for (const [k, v] of Object.entries({ in: 'SourceGraphic', in2: 'map', scale: String(Math.round(Math.min(w, h) * 0.9)), xChannelSelector: 'R', yChannelSelector: 'G' })) dm.setAttribute(k, v);
  f.append(im, dm); defs.append(f);
  made.set(key, id);
  return id;
}
function refract(el) {
  const b = el.getBoundingClientRect(), w = Math.round(b.width), h = Math.round(b.height);
  if (w < 8 || h < 8 || w > 900 || h > 300) return;
  const r = Math.min(h / 2, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
  const id = filterFor(w, h, Math.round(r));
  el.style.setProperty('--lg-f', `url(#${id})`);
  el.classList.add('lgr');
}
if (chromium && !still) {
  const ro = new ResizeObserver(es => es.forEach(e => refract(e.target)));
  const scan = () => document.querySelectorAll(SEL).forEach(el => { if (!el.dataset.lg) { el.dataset.lg = '1'; ro.observe(el); } });
  scan();
  new MutationObserver(() => requestAnimationFrame(scan)).observe(document.body, { childList: true, subtree: true });
}

// Élasticité au toucher
if (!still) {
  let cur = null, sx = 0, sy = 0;
  const put = (el, tx, ty, kx, ky) => { el.style.setProperty('--tx', tx + 'px'); el.style.setProperty('--ty', ty + 'px'); el.style.setProperty('--kx', kx); el.style.setProperty('--ky', ky); };
  addEventListener('pointerdown', e => {
    const el = e.target.closest?.('.payi');
    if (!el || el.disabled) return;
    cur = el; sx = e.clientX; sy = e.clientY;
    el.classList.add('lg-held'); put(el, 0, 0, .965, .965);
  }, { passive: true });
  addEventListener('pointermove', e => {
    if (!cur) return;
    const dx = e.clientX - sx, dy = e.clientY - sy, b = cur.getBoundingClientRect();
    const tx = Math.max(-10, Math.min(10, dx * .22)), ty = Math.max(-7, Math.min(7, dy * .22));
    const kx = 1 + Math.min(.06, Math.abs(dx) / Math.max(b.width, 1) * .25) - Math.min(.03, Math.abs(dy) / 400);
    const ky = 1 + Math.min(.08, Math.abs(dy) / Math.max(b.height, 1) * .18) - Math.min(.03, Math.abs(dx) / 500);
    put(cur, tx, ty, kx * .985, ky * .985);
  }, { passive: true });
  const release = () => { if (!cur) return; const el = cur; cur = null; el.classList.remove('lg-held'); put(el, 0, 0, 1, 1); };
  addEventListener('pointerup', release, { passive: true });
  addEventListener('pointercancel', release, { passive: true });
  addEventListener('blur', release);
}
