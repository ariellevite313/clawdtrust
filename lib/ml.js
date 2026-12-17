// Le cerveau appris de ClawdTrust : un classifieur bayésien naïf, 100 % local, sans API externe.
// Il apprend, à partir d'exemples de lignes de code étiquetées (« vulnérable : catégorie » ou « sûre »),
// quels mots et quelles constructions annoncent une faille.
// Sa mémoire est le fichier memory/model.json, produit par `node train.js`.
import fs from 'node:fs';

/** Découpe une ligne de code en indices : mots, appels, opérateurs, et paires de mots voisins. */
export function tokenize(line) {
  const s = String(line).slice(0, 400);
  const t = [];
  const words = s.match(/[A-Za-z_$][\w$]*|\d+|==|=>|\+=|\$\{|\.\.\/|[+%`'"(){}[\].;,=<>!&|*/\\-]/g) || [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i].length > 30 ? 'LONG' : /^\d+$/.test(words[i]) ? 'NUM' : words[i].toLowerCase();
    t.push(w);
    if (i > 0) t.push(`${t[t.length - 2] ?? ''}~${w}`);
  }
  if (/["'`][^"'`]*["'`]\s*\+\s*[A-Za-z_$]/.test(s) || /[A-Za-z_$][\w$]*\s*\+\s*["'`]/.test(s)) t.push('#concat');
  if (/\$\{[^}]+\}/.test(s) || /\bf["']/.test(s)) t.push('#interp');
  if (/\b(req|request|params|query|body|input|args|argv|_GET|_POST|player|client)\b/i.test(s)) t.push('#userdata');
  return t;
}

export function emptyModel() {
  return { version: 1, labels: {}, vocab: {}, trainedOn: 0, at: null };
}

/** Apprend un exemple. label : 'sure' ou une catégorie de faille (ex. 'sql', 'cmd', 'jeu-confiance-client'). */
export function learn(model, line, label, weight = 1) {
  const toks = [...new Set(tokenize(line))];
  const L = model.labels[label] || (model.labels[label] = { docs: 0, tokens: 0, counts: {} });
  L.docs += weight;
  for (const tk of toks) { L.counts[tk] = (L.counts[tk] || 0) + weight; L.tokens += weight; model.vocab[tk] = 1; }
  model.trainedOn += 1;
  return model;
}

const sizes = new WeakMap();
// vocabulaire sous forme d'ensemble (recherche rapide, et « constructor » ou « toString » ne sont plus pris pour des mots connus)
const vocabOf = m => { let v = sizes.get(m); if (!v || m.trainedOn !== v.n) { const set = new Set(Object.keys(m.vocab)); v = { n: m.trainedOn, size: set.size || 1, set }; sizes.set(m, v); } return v; };
const vocabSize = m => vocabOf(m).size;

/** Probabilités par étiquette pour une ligne (softmax des log-vraisemblances). */
export function predict(model, line) {
  const labels = Object.keys(model.labels);
  if (labels.length < 2) return null;
  const V = vocabSize(model);
  const totalDocs = labels.reduce((s, l) => s + model.labels[l].docs, 0);
  const voc = vocabOf(model).set;
  const toks = [...new Set(tokenize(line))].filter(t => voc.has(t));
  if (toks.length < 2) return null;
  const scores = labels.map(l => {
    const L = model.labels[l];
    let s = Math.log((L.docs + 1) / (totalDocs + labels.length));
    for (const t of toks) s += Math.log(((L.counts[t] || 0) + 1) / (L.tokens + V));
    return [l, s];
  });
  const max = Math.max(...scores.map(x => x[1]));
  const exp = scores.map(([l, s]) => [l, Math.exp(s - max)]);
  const sum = exp.reduce((a, [, v]) => a + v, 0);
  const probs = Object.fromEntries(exp.map(([l, v]) => [l, v / sum]));
  const best = Object.entries(probs).sort((a, b) => b[1] - a[1])[0];
  return { label: best[0], p: best[1], pVuln: 1 - (probs.sure || 0), probs };
}

let cached = null;
export function loadModel() {
  if (cached) return cached;
  try { cached = JSON.parse(fs.readFileSync(new URL('../memory/model.json', import.meta.url), 'utf8')); }
  catch { cached = emptyModel(); }
  return cached;
}
export const setModel = m => { cached = m; };

export const CATEGORY_NAMES = {
  sql: 'injection SQL', cmd: 'injection de commande', xss: 'XSS', path: 'chemin de fichier', ssrf: 'SSRF',
  secret: 'secret en clair', deser: 'désérialisation', crypto: 'cryptographie faible', auth: 'contrôle d\'accès',
  logique: 'logique métier', 'jeu-confiance-client': 'confiance au client du jeu', memoire: 'mémoire (C/C++)', config: 'configuration',
};
