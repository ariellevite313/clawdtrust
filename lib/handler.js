import { clientIp, strike } from './guard.js';
import { checkUpload } from './malware.js';
import { gzipSync } from 'node:zlib';
// Enveloppe commune des points d'API : validation, limite de débit, cache,
// identifiant de requête, erreurs internes masquées.
import { randomUUID } from 'node:crypto';
import { UserError, friendly } from './errors.js';
import { makeCache } from './cache.js';
import { withContext } from './context.js';
import { localize, langOf } from './i18n.js';
import { currentUser, usage, consume, scanCost, recordScan, teams, need, FREE, githubTokenOf } from './accounts.js';

/** Options communes aux analyses : mode, mode privé (rien dans l'historique), équipe. */
function scanOptions(src) {
  const mode = ['fast', 'deep'].includes(src.mode) ? src.mode : 'auto';
  return { mode, priv: src.private === true || src.private === '1', team: typeof src.team === 'string' && src.team ? src.team.slice(0, 40) : null };
}
function precheck(user, ip, cost, team) {
  if (team) { if (!user) throw new UserError('Connecte-toi pour analyser au nom d\'une équipe.', 401); need(teams()[team], user, 'member'); }
  const u = usage(user, ip);
  if (u.used + cost > u.limit) return consume(user, ip, cost); // lève l'erreur de limite avec la date de remise à zéro
  return null;
}

const hits = new Map();
function limited(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 60_000);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some(t => now - t < 60_000)) hits.delete(k);
  return list.length > 20; // 20 analyses par minute et par IP
}

async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 4_000_000) throw new UserError('Requête trop grosse (4 Mo maximum).', 413); }
  try { return raw ? JSON.parse(raw) : {}; } catch { throw new UserError('Requête JSON invalide.'); }
}

const send = (res, code, obj, id) => {
  res.statusCode = code;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  if (id) res.setHeader('x-request-id', id);
  const body = JSON.stringify(localize(obj, res.ctLang));
  // rapports volumineux : envoyés compressés (souvent 5 à 10 fois plus légers)
  if (res.ctGzip && body.length > 1500) { res.setHeader('content-encoding', 'gzip'); res.setHeader('vary', 'Accept-Encoding'); return res.end(gzipSync(body, { level: 6 })); }
  res.end(body);
};

/** Vérifie qu'un champ est une chaîne de longueur raisonnable. */
export function str(v, name, max = 300, required = true) {
  if (v === undefined || v === null || v === '') { if (required) throw new UserError(`Champ manquant : ${name}.`); return ''; }
  if (typeof v !== 'string') throw new UserError(`Le champ ${name} doit être du texte.`);
  if (v.length > max) throw new UserError(`Le champ ${name} est trop long.`);
  return v.trim();
}

const cache = makeCache();

export const handler = (fn, { key, meta = null } = {}) => async (req, res) => {
  const id = randomUUID().slice(0, 8);
  res.ctLang = langOf(req); res.ctGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method !== 'POST') return send(res, 405, { err: 'Utilise POST.' }, id);
  const ip = clientIp(req);
  if (limited(ip)) return send(res, 429, { err: 'Trop d\'analyses en une minute. Patiente un peu.' }, id);
  const t0 = Date.now();
  const user = currentUser(req);
  try {
    const body = await readJson(req);
    if (typeof body.code === 'string' && body.code) await checkUpload(Buffer.from(body.code), { ip }).catch(async e => { if (e.virus) await strike(ip, 'virus', { max: 3 }); throw e; }); // code collé : même antivirus
    if (body && body.lang) res.ctLang = langOf(req, body);
    if (typeof body !== 'object' || Array.isArray(body)) throw new UserError('Requête invalide.');
    // Sans « meta » : simple point d'API (retour d'avis…), hors limite et hors historique
    if (!meta) { const out = await fn(body, { ip, t0, user }); return send(res, 200, { ...out, ms: Date.now() - t0 }, id); }
    const { mode, priv, team } = scanOptions(body);
    const m = meta(body), cost = scanCost({ kind: m.kind, mode });
    await precheck(user, ip, cost, team);
    const ghToken = user ? githubTokenOf(user) : '';
    // Avec un compte GitHub connecté (dépôts privés), le résultat n'est jamais partagé par le cache
    const k = !ghToken && key?.(body) && mode !== 'deep' ? `${mode}:${key(body)}` : null;
    const cached = k && cache.get(k);
    let out = cached;
    if (!out) { out = await withContext({ mode, ghToken, learn: user?.prefs?.learn === true }, () => fn(body, { ip, t0, user })); if (k) cache.set(k, out); }
    const use = cached ? usage(user, ip) : await consume(user, ip, cost);
    const historyId = user && !priv ? await recordScan(user, { teamId: team, kind: m.kind, target: m.target, report: out }).catch(() => null) : null;
    send(res, 200, { ...out, ...(cached ? { cached: true } : { ms: Date.now() - t0 }), usage: use, cost: cached ? 0 : cost, ...(historyId ? { historyId } : {}) }, id);
  } catch (e) {
    const u = friendly(e);
    if (u) return send(res, u.status || 400, { err: u.message, ...(e.usage ? { usage: e.usage } : {}) }, id);
    console.error(`[${id}]`, e);
    send(res, 500, { err: `Erreur interne. Code à communiquer : ${id}` }, id);
  }
};

/** Envoi binaire (archive) : corps brut, taille limitée. */
export const rawHandler = (fn, { maxBytes, kind = 'archive', history = true }) => async (req, res) => {
  const id = randomUUID().slice(0, 8);
  res.ctLang = langOf(req); res.ctGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  if (req.method !== 'POST') return send(res, 405, { err: 'Utilise POST.' }, id);
  const ip = clientIp(req);
  if (limited(ip)) return send(res, 429, { err: 'Trop d\'analyses en une minute. Patiente un peu.' }, id);
  const t0 = Date.now();
  const user = currentUser(req);
  try {
    const { mode, priv, team } = scanOptions({ mode: req.headers['x-ct-mode'], private: req.headers['x-ct-private'], team: req.headers['x-ct-team'] });
    const pro = usage(user, ip).pro;
    const cap = pro ? maxBytes : Math.min(maxBytes, FREE.uploadMb * 1e6);
    const tooBig = () => new UserError(pro ? `Fichier trop gros (${Math.round(cap / 1e6)} Mo maximum).` : `Fichier trop gros pour l'offre gratuite (${FREE.uploadMb} Mo). ClawdTrust Pro accepte jusqu'à ${Math.round(maxBytes / 1e6)} Mo.`, 413);
    if (Number(req.headers['content-length'] || 0) > cap) throw tooBig();
    await precheck(user, ip, scanCost({ kind, mode }), team);
    let buf;
    if (Buffer.isBuffer(req.body)) buf = req.body;
    else {
      const parts = []; let size = 0;
      for await (const c of req) { size += c.length; if (size > cap) throw tooBig(); parts.push(c); }
      buf = Buffer.concat(parts);
    }
    if (buf.length > cap) throw tooBig();
    // antivirus avant toute lecture : un fichier infecté est refusé, jamais gardé, et l'adresse est surveillée
    await checkUpload(buf, { ip, name: req.headers['x-ct-name'] }).catch(async e => { if (e.virus) await strike(ip, 'virus', { max: 3 }); throw e; });
    const cost = scanCost({ kind, bytes: buf.length, mode });
    await precheck(user, ip, cost, team);
    const name = decodeURIComponent(String(req.headers['x-file-name'] || 'projet.zip')).replace(/[^\w.\- ]/g, '_').slice(0, 120);
    const out = await withContext({ mode, learn: user?.prefs?.learn === true }, () => fn(buf, name, { ip, t0, user }));
    const use = await consume(user, ip, cost);
    const historyId = history && user && !priv ? await recordScan(user, { teamId: team, kind, target: name, report: out }).catch(() => null) : null;
    send(res, 200, { ...out, ms: Date.now() - t0, usage: use, cost, ...(historyId ? { historyId } : {}) }, id);
  } catch (e) {
    const u = friendly(e);
    if (u) return send(res, u.status || 400, { err: u.message, ...(e.usage ? { usage: e.usage } : {}) }, id);
    console.error(`[${id}]`, e);
    send(res, 500, { err: `Erreur interne. Code à communiquer : ${id}` }, id);
  }
};
