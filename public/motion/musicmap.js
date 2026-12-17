// Carte d'une musique : où la basse s'arrête et revient, où est la pause (le « break »), où tombe le drop,
// et les petits clics aigus (« clicliclic ») sur lesquels l'image peut buguer.
// Tout est calculé ici, sur l'appareil, à partir des échantillons : rien n'est envoyé ailleurs.
// Entrée : un canal (Float32Array) et sa fréquence. Les temps rendus sont en secondes depuis le début du morceau.

const pct = (arr, q) => { const a = Float32Array.from(arr).sort(); return a[Math.min(a.length - 1, Math.max(0, Math.floor(q * (a.length - 1))))] || 0; };

export function musicMap(ch, sr) {
  const hop = Math.max(1, Math.round(sr * 0.01)), n = Math.floor(ch.length / hop);
  // basse : passe-bas simple (~90 Hz), énergie toutes les 10 ms
  const k = 1 - Math.exp(-2 * Math.PI * 90 / sr);
  const low = new Float32Array(n), hi = new Float32Array(n);
  let lp = 0, lp2 = 0, prev = 0, prev2 = 0;
  for (let i = 0; i < n; i++) {
    let sl = 0, sh = 0;
    for (let j = 0; j < hop; j++) {
      const v = ch[i * hop + j] || 0;
      lp += k * (v - lp); lp2 += k * (lp - lp2); sl += lp2 * lp2;
      const d = v - prev, dd = d - prev2; prev = v; prev2 = d; sh += Math.abs(dd); // aigus : différence seconde
    }
    low[i] = Math.sqrt(sl / hop); hi[i] = sh / hop;
  }
  const lowN = pct(low, 0.95) || 1, on = Array.from(low, v => v / lowN > 0.25);
  // passages basse coupée / basse revenue, en ignorant les clignements de moins de 0,12 s
  const ev = [];
  for (let i = 1; i < n; i++) if (on[i] !== on[i - 1]) { const t = i * 0.01; if (ev.length && t - ev[ev.length - 1].t < 0.12) ev.pop(); else ev.push({ t, on: on[i] }); }
  const hits = ev.filter(e => e.on).map(e => +e.t.toFixed(2));
  const breaks = [];
  for (let i = 0; i < ev.length; i++) if (!ev[i].on) { const back = ev.find((e, j) => j > i && e.on); if (back && back.t - ev[i].t >= 1.5) breaks.push({ start: +ev[i].t.toFixed(2), end: +back.t.toFixed(2) }); }
  const big = breaks.reduce((b, x) => (!b || x.end - x.start > b.end - b.start ? x : b), null);
  const drop = big && big.end - big.start >= 3 ? big.end : null;
  // fin réelle (le silence de fin ne compte pas)
  const env = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < hop; j++) { const v = ch[i * hop + j] || 0; s += v * v; } env[i] = Math.sqrt(s / hop); }
  const eN = pct(env, 0.95) || 1; let end = n * 0.01; for (let i = n - 1; i > 0; i--) if (env[i] / eN > 0.05) { end = i * 0.01; break; }
  // clics : attaques brèves dans les aigus, au moins 60 ms d'écart
  const on2 = new Float32Array(n); for (let i = 1; i < n; i++) on2[i] = Math.max(0, hi[i] - hi[i - 1]);
  const ref = big ? on2.slice(Math.floor(big.start * 100), Math.ceil(big.end * 100)) : on2;
  const thr = Math.max(pct(ref.length > 50 ? ref : on2, 0.99), pct(on2, 0.97) * 1.5, 1e-6);
  const clicks = []; for (let i = 1; i < n - 1; i++) if (on2[i] > thr && on2[i] >= on2[i - 1] && on2[i] >= on2[i + 1]) { const t = i * 0.01; if (!clicks.length || t - clicks[clicks.length - 1] >= 0.06) clicks.push(+t.toFixed(2)); }
  // coups de basse (pour un petit à-coup de l'image)
  const lo2 = new Float32Array(n); for (let i = 1; i < n; i++) lo2[i] = Math.max(0, low[i] - low[i - 1]);
  const kthr = pct(lo2, 0.985) || 1e-6, kicks = [];
  for (let i = 1; i < n - 1; i++) if (lo2[i] > kthr && lo2[i] >= lo2[i - 1] && lo2[i] >= lo2[i + 1]) { const t = i * 0.01; if (!kicks.length || t - kicks[kicks.length - 1] >= 0.25) kicks.push(+t.toFixed(2)); }
  // durée d'une mesure : écart le plus courant entre deux retours de basse
  const gaps = hits.slice(1).map((h, i) => h - hits[i]).filter(g => g > 1 && g < 8).sort((a, b) => a - b);
  const bar = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
  return { hits, breaks, drop, brk: big, clicks, kicks, bar, end: +end.toFixed(2), duration: +(ch.length / sr).toFixed(2) };
}

// Choisit le passage de la musique qui ira sous une vidéo de `len` secondes :
// il garde la pause et le drop dedans, et finit si possible avec la musique.
// `pre` : secondes voulues avant la pause (le temps des premières phrases).
export function pickWindow(map, len, pre = null) {
  if (!map) return 0;
  const end = map.end || map.duration;
  if (end <= len) return 0;
  if (map.brk && pre !== null) return +Math.max(0, Math.min(map.brk.start - pre, end - len)).toFixed(2);
  let start = end - len;
  if (map.brk && map.brk.start < start + 2) start = Math.max(0, map.brk.start - len * 0.5);
  if (map.drop && map.drop > start + len - 6) start = Math.max(0, map.drop - len + 12);
  return +Math.max(0, Math.min(start, end - len)).toFixed(2);
}

// Ramène la carte au passage choisi (temps depuis le début de la vidéo)
export function windowed(map, start, len) {
  const inW = t => t >= start && t <= start + len, sh = t => +(t - start).toFixed(2);
  return {
    hits: map.hits.filter(inW).map(sh), clicks: map.clicks.filter(inW).map(sh), kicks: map.kicks.filter(inW).map(sh),
    brk: map.brk && inW(map.brk.start) ? { start: sh(map.brk.start), end: sh(Math.min(map.brk.end, start + len)) } : null,
    drop: map.drop && inW(map.drop) ? sh(map.drop) : null, bar: map.bar, start, len,
  };
}
