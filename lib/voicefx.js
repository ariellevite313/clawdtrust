// Voix de personnages fabriquées à partir des voix humaines : hauteur, tremblement, écho, robot,
// grognement léger, et petits bruitages doux (aboiement, miaulement). Tout est calculé ici, sans service extérieur.

/** Voix proposées. base : f (femme) ou m (homme) ; speed : vitesse ; pitch : hauteur (1 = naturelle). */
export const PRESETS = {
  narrateur: { fr: 'Narrateur', en: 'Narrator', base: 'm', speed: 0.92, pitch: 0.93, fx: ['hall'] },
  homme: { fr: 'Homme', en: 'Man', base: 'm' },
  femme: { fr: 'Femme', en: 'Woman', base: 'f' },
  douce: { fr: 'Femme douce', en: 'Soft woman', base: 'f', speed: 0.9, pitch: 1.02, fx: ['soft'] },
  ado: { fr: 'Adolescent', en: 'Teenager', base: 'm', speed: 1.05, pitch: 1.13 },
  fille: { fr: 'Enfant (fille)', en: 'Child (girl)', base: 'f', speed: 1.04, pitch: 1.32 },
  garcon: { fr: 'Enfant (garçon)', en: 'Child (boy)', base: 'm', speed: 1.04, pitch: 1.45 },
  papi: { fr: 'Grand-père', en: 'Grandfather', base: 'm', speed: 0.85, pitch: 0.87, fx: ['tremble'] },
  mamie: { fr: 'Grand-mère', en: 'Grandmother', base: 'f', speed: 0.86, pitch: 0.9, fx: ['tremble'] },
  geant: { fr: 'Géant', en: 'Giant', base: 'm', speed: 0.85, pitch: 0.7, fx: ['growl', 'hall'] },
  robot: { fr: 'Robot', en: 'Robot', base: 'm', speed: 0.95, pitch: 1, fx: ['robot'] },
  fantome: { fr: 'Fantôme', en: 'Ghost', base: 'f', speed: 0.85, pitch: 1.05, fx: ['tremble', 'cave'] },
  divin: { fr: 'Voix divine', en: 'Divine voice', base: 'm', speed: 0.88, pitch: 0.88, fx: ['cave'] },
  lutin: { fr: 'Lutin', en: 'Elf', base: 'f', speed: 1.1, pitch: 1.6 },
  chien: { fr: 'Chien', en: 'Dog', base: 'm', speed: 1, pitch: 0.82, fx: ['growl'], sfx: 'bark', alias: ['dog', 'toutou'] },
  chat: { fr: 'Chat', en: 'Cat', base: 'f', speed: 1, pitch: 1.28, fx: ['purr'], sfx: 'meow', alias: ['cat', 'minou'] },
};
// nom écrit dans le texte ([Chat], [dog], [grand-père]…) → voix
export function presetOf(name) {
  const k = String(name || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
  for (const [id, p] of Object.entries(PRESETS)) {
    const names = [id, p.fr, p.en, ...(p.alias || [])].map(x => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, ''));
    if (names.includes(k)) return id;
  }
  const near = { enfant: 'fille', child: 'fille', kid: 'garcon', grandpere: 'papi', grandfather: 'papi', grandmere: 'mamie', grandmother: 'mamie', monstre: 'geant', monster: 'geant', dieu: 'divin', god: 'divin', ange: 'divin', angel: 'divin', esprit: 'fantome', ghost: 'fantome', fee: 'lutin', fairy: 'lutin', elf: 'lutin', garcon: 'garcon', boy: 'garcon', girl: 'fille', fille: 'fille', narrator: 'narrateur', voix: 'narrateur' };
  return near[k] || null;
}

// --- traitements (échantillons flottants de -1 à 1) ---
const resample = (x, factor) => { // factor > 1 : plus court et plus aigu
  const n = Math.floor(x.length / factor), y = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = i * factor, j = Math.floor(p), f = p - j; y[i] = (x[j] || 0) * (1 - f) + (x[j + 1] || 0) * f; }
  return y;
};
const lowpass = (x, rate, hz) => { const a = 1 - Math.exp(-2 * Math.PI * hz / rate); let v = 0; for (let i = 0; i < x.length; i++) { v += a * (x[i] - v); x[i] = v; } return x; };
const reverb = (x, rate, size, mix) => { // échos doux (filtres en peigne)
  const tail = Math.round(rate * size * 1.4), y = new Float32Array(x.length + tail); y.set(x);
  const wet = new Float32Array(y.length);
  for (const [ms, fb] of [[29.7, 0.72], [37.1, 0.7], [41.1, 0.68], [43.7, 0.66]]) {
    const d = Math.round(rate * ms / 1000 * size * 3), buf = new Float32Array(y.length);
    for (let i = 0; i < y.length; i++) { buf[i] = y[i] + (i >= d ? buf[i - d] * fb : 0); wet[i] += buf[i] * 0.25; }
  }
  lowpass(wet, rate, 3000);
  for (let i = 0; i < y.length; i++) y[i] = y[i] * (1 - mix * 0.5) + wet[i] * mix;
  return y;
};
const tremble = (x, rate, hz, depth) => { for (let i = 0; i < x.length; i++) x[i] *= 1 - depth * (0.5 + 0.5 * Math.sin(2 * Math.PI * hz * i / rate)); return x; };
const growl = (x, rate) => { for (let i = 0; i < x.length; i++) { const t = i / rate; x[i] = Math.tanh(x[i] * 2.2) / Math.tanh(2.2) * (0.85 + 0.15 * Math.sin(2 * Math.PI * 28 * t)); } return lowpass(x, rate, 3200); };
const robot = (x, rate) => { for (let i = 0; i < x.length; i++) x[i] = x[i] * 0.45 + x[i] * Math.sin(2 * Math.PI * 70 * i / rate) * 0.75; return x; };
// bruitages doux, sans attaque brutale
function bark(rate) {
  const one = (dur, f0) => { const n = Math.round(rate * dur), y = new Float32Array(n); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / n, f = f0 * (1.15 - 0.4 * t); ph += 2 * Math.PI * f / rate; const env = Math.sin(Math.PI * Math.min(1, t * 1.4)) ** 1.5; y[i] = (Math.sin(ph) + 0.35 * Math.sin(2 * ph) + 0.15 * Math.sin(3 * ph)) * env * 0.5; }
    return lowpass(y, rate, 1400); };
  const a = one(0.16, 330), b = one(0.18, 300), gap = new Float32Array(Math.round(rate * 0.12));
  return Float32Array.from([...a, ...gap, ...b]);
}
function meow(rate) {
  const n = Math.round(rate * 0.75), y = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / n, f = 520 + 300 * Math.sin(Math.PI * Math.min(1, t * 1.3)) - 140 * t; ph += 2 * Math.PI * f / rate; const env = Math.sin(Math.PI * t) ** 1.2; y[i] = (Math.sin(ph) + 0.3 * Math.sin(2 * ph) + 0.12 * Math.sin(3 * ph)) * env * 0.4; }
  return lowpass(y, rate, 2400);
}

/** PCM 16 bits brut → PCM 16 bits traité selon la voix choisie. pitch déjà demandé au moteur via la vitesse. */
export function applyVoice(pcm, rate, preset) {
  let x = new Float32Array(pcm.length / 2);
  for (let i = 0; i < x.length; i++) x[i] = pcm.readInt16LE(i * 2) / 32768;
  const p = PRESETS[preset] || PRESETS.homme, fx = p.fx || [];
  if (p.pitch && p.pitch !== 1) x = resample(x, p.pitch); // hauteur (la durée a été compensée à la lecture)
  if (fx.includes('growl')) growl(x, rate);
  if (fx.includes('robot')) robot(x, rate);
  if (fx.includes('tremble')) tremble(x, rate, 5.5, 0.22);
  if (fx.includes('purr')) tremble(x, rate, 9, 0.12);
  if (fx.includes('hall')) x = reverb(x, rate, 0.6, 0.25);
  if (fx.includes('cave')) x = reverb(x, rate, 1.2, 0.5);
  lowpass(x, rate, fx.includes('soft') ? 5000 : 7500); // adoucit les sifflantes : agréable à l'oreille
  if (p.sfx) { const s = p.sfx === 'bark' ? bark(rate) : meow(rate), gap = new Float32Array(Math.round(rate * 0.25)); x = Float32Array.from([...s, ...gap, ...x]); }
  // volume régulier et modéré : crête à -6 dB
  let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  const k = peak ? 0.5 / peak : 1, out = Buffer.alloc(x.length * 2);
  for (let i = 0; i < x.length; i++) out.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * k * 32767))), i * 2);
  return out;
}
