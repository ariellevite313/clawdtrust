// Apprentissage : ClawdTrust retient les retours des utilisateurs.
// - Par règle : combien de fois elle a été jugée utile ou fausse → indice de confiance.
//   Une règle souvent fausse (≥ 70 % sur au moins 10 votes) baisse d'un cran de gravité.
// - Par personne : un constat marqué « faux positif » est rangé dans « ignorés » dans SON navigateur
//   uniquement. Ce choix n'est jamais partagé : sinon l'auteur d'un projet piégé pourrait cacher
//   ses propres alertes aux investisseurs.
// Stockage : Upstash Redis si UPSTASH_REDIS_REST_URL et UPSTASH_REDIS_REST_TOKEN sont définis,
// sinon en mémoire (perdu au redémarrage).
import { createHash } from 'node:crypto';

const h = s => createHash('sha256').update(String(s)).digest('hex').slice(0, 16);
export const ruleKey = f => f.rule || f.title.replace(/\s*\(fichiers de test ou de doc\)$/, '').replace(/\d+([.,]\d+)*/g, '#');
export const fingerprint = (target, f) => h(`${target}|${ruleKey(f)}|${(f.where || [])[0] || ''}`);
export const learningOn = () => process.env.CLAWDTRUST_LEARNING !== 'off';

const DOWN = { crit: 'high', high: 'med', med: 'low', low: 'low' };

/* ---------- Stockage ---------- */
const mem = new Map();
export const memoryStore = {
  async hgetall(keys) { return keys.map(k => ({ ...(mem.get(k) || {}) })); },
  async hincr(k, field) { const o = mem.get(k) || {}; o[field] = (Number(o[field]) || 0) + 1; mem.set(k, o); },
  async push(k, v) { const a = mem.get(k) || []; a.push(v); if (a.length > 5000) a.shift(); mem.set(k, a); },
  async setv(k, v) { mem.set(k, v); },
  async getv(keys) { return keys.map(k => (typeof mem.get(k) === 'string' ? mem.get(k) : null)); },
  async list(k) { return [...(mem.get(k) || [])]; },
  _reset() { mem.clear(); seen.clear(); },
};

function upstash() {
  const url = process.env.UPSTASH_REDIS_REST_URL, token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  const pipe = async cmds => {
    const r = await fetch(`${url}/pipeline`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(cmds), signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error(`Redis HTTP ${r.status}`);
    return (await r.json()).map(x => x.result);
  };
  const toObj = arr => { const o = {}; for (let i = 0; i < (arr || []).length; i += 2) o[arr[i]] = arr[i + 1]; return o; };
  return {
    async hgetall(keys) { return keys.length ? (await pipe(keys.map(k => ['HGETALL', k]))).map(toObj) : []; },
    async hincr(k, field) { await pipe([['HINCRBY', k, field, 1]]); },
    async push(k, v) { await pipe([['RPUSH', k, v], ['LTRIM', k, -5000, -1]]); },
    async setv(k, v) { await pipe([['SET', k, v, 'EX', 60 * 60 * 24 * 365]]); },
    async getv(keys) { return keys.length ? (await pipe([['MGET', ...keys]]))[0] || [] : []; },
    async list(k) { return (await pipe([['LRANGE', k, 0, -1]]))[0] || []; },
  };
}
let store = null;
export const getStore = () => store || upstash() || memoryStore;

/* ---------- Application au rapport ---------- */
export async function applyLearning(report) {
  if (!learningOn()) return report;
  const s = getStore();
  const keys = [...new Set(report.f.map(ruleKey))];
  let stats;
  try { stats = await s.hgetall(keys.map(k => `ct:rule:${h(k)}`)); }
  catch { return report; } // apprentissage indisponible : le rapport reste valable
  const byKey = new Map(keys.map((k, i) => [k, stats[i] || {}]));
  for (const f of report.f) {
    if (f.sev === 'ok' || f.sev === 'info') continue;
    f.fp = fingerprint(report.target, f);
    const st = byKey.get(ruleKey(f)) || {};
    const ok = Number(st.ok) || 0, fp = Number(st.fp) || 0, votes = ok + fp;
    f.confidence = Math.round(((ok + 1) / (votes + 2)) * 100); // estimation bayésienne
    f.votes = votes;
    if (votes >= 10 && fp / votes >= 0.7 && DOWN[f.sev] && DOWN[f.sev] !== f.sev) {
      f.learned = `Gravité abaissée : ${Math.round(fp / votes * 100)} % des utilisateurs ont jugé cette alerte fausse.`;
      f.sev = DOWN[f.sev];
    }
  }
  return report;
}

// Un même votant ne compte qu'une fois par règle et par jour (limite l'empoisonnement).
const seen = new Map();
export async function recordFeedback({ rule, verdict, voter, line, category }) {
  if (!learningOn()) return { ok: false };
  const day = new Date().toISOString().slice(0, 10), k = `${voter}|${rule}|${day}`;
  if (seen.has(k)) return { ok: true, counted: false };
  seen.set(k, 1);
  if (seen.size > 50_000) seen.clear();
  await getStore().hincr(`ct:rule:${h(rule)}`, verdict === 'fp' ? 'fp' : 'ok');
  // Mémoire d'exemples : la ligne (déjà masquée) devient un exemple d'entraînement pour `node train.js --memoire`
  if (line && typeof line === 'string' && line.length <= 400) await getStore().push('ct:samples', JSON.stringify({ line, label: verdict === 'fp' ? 'sure' : (category || 'inconnu'), rule, at: day }));
  return { ok: true, counted: true };
}

/* ---------- Exemples appris de l'usage (memory/ia-apprise.jsonl) ---------- */
import fs from 'node:fs';
import { learnAllowed } from './context.js';
const AI_FILE = new URL('../memory/ia-apprise.jsonl', import.meta.url);
const sinkLine = f => (f.snippet?.[f.snippet.length - 1] || '').replace(/^→ \S+:\d+ |^\d+ /, '').slice(0, 400);
const CAT = { sql: /SQL|NoSQL/, cmd: /commande|exécution de code|Log4j/, xss: /XSS|HTML/, path: /fichier|Zip Slip|tar/, ssrf: /SSRF/, deser: /désérialisation/i, secret: /clé|secret|mot de passe|identifiants/i, logique: /montant|prix|rôle|fusion|prototype|redirection|expression/i, 'jeu-confiance-client': /joueur|triche|Roblox|achat/i, auth: /authentification|IDOR|propriétaire|affectation/i };
const categoryOf = f => Object.entries(CAT).find(([, re]) => re.test(f.title))?.[0] || 'inconnu';

/* ---------- Apprendre du travail effectué, SANS garder le fichier ----------
 * Le fichier analysé n'est jamais conservé. Ce qui est gardé, ce sont de courtes
 * lignes déjà masquées (secrets remplacés par •) venant des failles les plus sûres
 * (flux source → sink prouvé), avec leur catégorie. Ces exemples nourrissent le
 * modèle (node train.js --memoire) : plus ClawdTrust est utilisé, plus il apprend.
 * Jamais de secret, jamais de ligne de qualité ou de simple piste.
 */
export async function learnFromReport(report) {
  if (!learningOn() || !learnAllowed()) return 0; // seulement si l'utilisateur l'a accepté
  const s = getStore();
  const lines = [];
  for (const f of report.f || []) {
    if (!f.flow || f.tentative || f.likelyFp || f.bundle) continue;           // uniquement les flux prouvés
    if (/clé|secret|mot de passe|phrase|jeton|identifiants/i.test(f.title)) continue; // jamais un secret
    const line = sinkLine(f);
    if (!line || line.length < 12 || line.length > 300) continue;
    if (/•/.test(line)) continue;                                              // un secret a été masqué ici : on écarte
    lines.push({ line, label: categoryOf(f), rule: ruleKey(f), source: 'usage', at: new Date().toISOString() });
    if (lines.length >= 15) break;
  }
  if (!lines.length) return 0;
  try {
    for (const l of lines) await s.push('ct:samples', JSON.stringify(l));
    await s.hincr('ct:usage', 'analyses');                                     // compteur : « plus on l'utilise… »
    if (process.env.CLAWDTRUST_MEMOIRE_DISQUE !== 'off') { try { fs.appendFileSync(AI_FILE, lines.map(l => JSON.stringify(l)).join('\n') + '\n'); } catch { /* disque en lecture seule */ } }
  } catch { /* mémoire indisponible : l'analyse reste valable */ }
  return lines.length;
}

