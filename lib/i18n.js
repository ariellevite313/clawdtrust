// Traduction français → anglais des textes produits par le moteur et le serveur.
// Le moteur écrit en français ; la langue demandée (en-tête x-ct-lang ou champ lang) est appliquée
// à la sortie, juste avant l'envoi : le cache et l'historique restent en français, une seule source de vérité.
import { readFileSync } from 'node:fs';

const load = () => { try { return JSON.parse(readFileSync(new URL('../i18n/en.json', import.meta.url), 'utf8')); } catch { return {}; } };
const memo = new Map();
let ready = null;
const extra = {};
/** Ajoute des traductions fournies par un module (ex. la simulation d'attaque). */
export function addDict(obj) { Object.assign(extra, obj); ready = null; memo.clear(); }
function build() {
  const dict = { ...load(), ...extra }, exact = new Map(), tpl = [], plain = [];
  for (const [fr, en] of Object.entries(dict)) {
    if (!fr.includes('{}')) { exact.set(fr, en); if (fr.trim().length >= 12) plain.push([fr, en]); continue; }
    const parts = fr.split('{}'), fixed = parts.join('').trim().length;
    const src = parts.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.*?)');
    tpl.push({ en, fixed, full: new RegExp('^' + src + '$', 's'), part: fixed >= 14 ? new RegExp(src.replace(/\(\.\*\?\)/g, '([^\\n]{0,80}?)'), 's') : null });
  }
  plain.sort((a, b) => b[0].length - a[0].length);
  tpl.sort((a, b) => b.fixed - a.fixed);
  return { exact, tpl, plain };
}
const fill = (en, caps, rec) => { let i = 0; return en.replace(/\{\}/g, () => rec(caps[i++] ?? '')); };

/** Traduit une phrase (ou un morceau de phrase) en anglais ; renvoie le texte tel quel s'il est déjà traduit ou inconnu. */
export function toEn(s) {
  if (typeof s !== 'string' || s.length < 3) return s;
  if (memo.has(s)) return memo.get(s);
  ready ||= build();
  const { exact, tpl, plain } = ready;
  let out;
  const lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0], core = s.trim();
  if (exact.has(s)) out = exact.get(s);
  else if (exact.has(core)) out = lead + exact.get(core) + tail;
  else {
    for (const t of tpl) { const m = core.match(t.full); if (m) { out = lead + fill(t.en, m.slice(1), toEn) + tail; break; } }
    if (out === undefined) {
      out = s;
      for (const [fr, en] of plain) if (out.includes(fr)) out = out.split(fr).join(en);
      for (const t of tpl) { if (!t.part) continue; out = out.replace(new RegExp(t.part.source, 'gs'), (...m) => { const n = (m.length - 2) - (typeof m[m.length - 1] === 'object' ? 1 : 0); return fill(t.en, m.slice(1, 1 + Math.max(0, n)), toEn); }); }
    }
  }
  out = finish(out);
  if (memo.size > 20000) memo.clear();
  memo.set(s, out);
  return out;
}

// Formes qui varient (numéros, chemins, dates) : remplacements ciblés appliqués à la fin.
const DAYS = { lundi: 'Monday', mardi: 'Tuesday', mercredi: 'Wednesday', jeudi: 'Thursday', vendredi: 'Friday', samedi: 'Saturday', dimanche: 'Sunday' };
const MONTHS = { janvier: 'January', 'février': 'February', mars: 'March', avril: 'April', mai: 'May', juin: 'June', juillet: 'July', 'août': 'August', septembre: 'September', octobre: 'October', novembre: 'November', 'décembre': 'December' };
const post = s => s
  .replace(/\b(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) (\d{1,2}) (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)(?: à)? (\d{2}:\d{2})/g, (_, d, n, m, h) => `${DAYS[d]}, ${MONTHS[m]} ${n} at ${h}`)
  .replace(/\b[Ll]igne (\d+)/g, (_, n) => 'line ' + n)
  .replace(/ dans ([\w./@\\-]+\.[\w]+)/g, ' in $1')
  .replace(/\bbientôt\b/g, 'soon');
const finish = s => post(s);

// Champs qui contiennent du code, des adresses ou des identifiants : jamais traduits.
const RAW = new Set(['before', 'after', 'patch', 'text', 'snippet', 'line', 'code', 'evidence', 'match', 'diff', 'raw', 'url', 'path', 'file', 'id', 'rule', 'kind', 'sev', 'cat', 'at', 'hash', 'wallet', 'key', 'sig']);
/** Copie profonde d'une réponse avec tous ses textes en anglais. */
export function localize(v, lang, key = '') {
  if (lang !== 'en') return v;
  if (typeof v === 'string') return RAW.has(key) ? v : toEn(v);
  if (Array.isArray(v)) return v.map(x => localize(x, lang, key));
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = localize(v[k], lang, k); return o; }
  return v;
}
/** Langue demandée : en-tête x-ct-lang, sinon champ lang du corps. */
export const langOf = (req, body) => String(req?.headers?.['x-ct-lang'] || body?.lang || '').toLowerCase().startsWith('en') ? 'en' : 'fr';
