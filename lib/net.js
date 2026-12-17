// Réseau robuste et sûr.
// - safeFetch : pour les sites analysés. Le contrôle anti-SSRF a lieu AU MOMENT de la connexion
//   (fonction lookup), ce qui bloque aussi le « DNS rebinding ».
// - fetchRetry : pour les API connues (GitHub, Solana) avec nouvelles tentatives.
// - Budget : délai global pour rendre un résultat partiel plutôt qu'une erreur.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import zlib from 'node:zlib';
import { UserError } from './errors.js';

const UA = 'ClawdTrust-Scanner/1.0 (+passive security check)';

export function isPrivateIp(ip) {
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l.startsWith('::ffff:')) return isPrivateIp(l.slice(7));
    return l === '::1' || l === '::' || /^f[cd]/.test(l) || /^fe[89ab]/.test(l) || /^ff/.test(l)
      || l.startsWith('64:ff9b:') || l.startsWith('2002:') || l.startsWith('100:') || l.startsWith('2001:db8');
  }
  if (!net.isIPv4(ip)) return true;
  const [a, b] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}

/** Résolveur qui refuse toute adresse interne. resolver injectable pour les tests. */
export function makeLookup(resolver = dns.lookup) {
  return (hostname, opts, cb) => {
    if (typeof opts === 'function') { cb = opts; opts = {}; }
    resolver(hostname, { all: true }, (err, addrs) => {
      if (err) return cb(err);
      if (!addrs?.length || addrs.some(a => isPrivateIp(a.address))) return cb(Object.assign(new Error('private address'), { code: 'EPRIVATE' }));
      if (opts.all) return cb(null, addrs);
      cb(null, addrs[0].address, addrs[0].family);
    });
  };
}
const guardedLookup = makeLookup();

export function parseUrl(input) {
  const s = String(input ?? '').trim();
  if (!s) throw new UserError('Adresse vide.');
  if (s.length > 2048) throw new UserError('Adresse trop longue.');
  let u;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : 'https://' + s); } catch { throw new UserError('Adresse web invalide.'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new UserError('Seuls http et https sont acceptés.');
  if (u.username || u.password) throw new UserError('Les identifiants dans l\'adresse ne sont pas acceptés.');
  if (u.port && !['80', '443', '8080', '8443'].includes(u.port)) throw new UserError('Port non autorisé (80, 443, 8080, 8443).');
  const h = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (h === 'localhost' || /\.(local|internal|localhost|lan|home|corp)$/.test(h) || !h.includes('.') && !net.isIP(h)) throw new UserError('Adresse interne refusée.');
  if (net.isIP(h) && isPrivateIp(h)) throw new UserError('Adresse interne refusée.');
  return u;
}

function request(u, { method, headers, timeout, maxBytes, body }) {
  return new Promise((resolve, reject) => {
    const lib = u.protocol === 'https:' ? https : http;
    const req = lib.request(u, {
      method, lookup: guardedLookup, timeout,
      headers: { 'user-agent': UA, accept: '*/*', 'accept-encoding': 'gzip, deflate, br', ...headers, ...(body ? { 'content-length': Buffer.byteLength(body) } : {}) },
    }, res => {
      const enc = String(res.headers['content-encoding'] || '').toLowerCase();
      let stream = res;
      if (enc === 'gzip' || enc === 'x-gzip') stream = res.pipe(zlib.createGunzip());
      else if (enc === 'deflate') stream = res.pipe(zlib.createInflate());
      else if (enc === 'br') stream = res.pipe(zlib.createBrotliDecompress());
      const parts = []; let size = 0, done = false;
      const finish = () => {
        if (done) return; done = true; clearTimeout(timer);
        const h = res.headers;
        resolve({
          status: res.statusCode, url: u.href,
          headers: { get: k => { const v = h[k.toLowerCase()]; return Array.isArray(v) ? v.join(', ') : v ?? null; }, getSetCookie: () => [].concat(h['set-cookie'] || []) },
          body: Buffer.concat(parts).toString('utf8'),
        });
      };
      stream.on('data', c => { size += c.length; if (size > maxBytes) { parts.push(c.subarray(0, c.length - (size - maxBytes))); res.destroy(); finish(); } else parts.push(c); });
      stream.on('end', finish);
      stream.on('error', e => (parts.length ? finish() : reject(e)));
      stream.on('close', finish);
    });
    const timer = setTimeout(() => req.destroy(Object.assign(new Error('timeout'), { name: 'TimeoutError' })), timeout);
    req.on('timeout', () => req.destroy(Object.assign(new Error('timeout'), { name: 'TimeoutError' })));
    req.on('error', e => { clearTimeout(timer); reject(e); });
    req.end(body);
  });
}

/** Requête vers un site analysé : anti-SSRF à chaque saut, au plus 5 redirections. */
export async function safeFetch(input, { maxBytes = 2_000_000, timeout = 10_000, method = 'GET', headers = {}, follow = true, body } = {}) {
  let u = parseUrl(input);
  const chain = [];
  for (let hop = 0; hop < 6; hop++) {
    const r = await request(u, { method, headers, timeout, maxBytes, body });
    chain.push({ url: u.href, status: r.status });
    const loc = r.headers.get('location');
    if (follow && r.status >= 300 && r.status < 400 && loc) { u = parseUrl(new URL(loc, u).href); if (r.status !== 307 && r.status !== 308) { method = method === 'HEAD' ? 'HEAD' : 'GET'; body = undefined; } continue; }
    return { ...r, chain };
  }
  throw new UserError('Trop de redirections.');
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** fetch avec nouvelles tentatives sur 429, 5xx et erreurs réseau. */
export async function fetchRetry(url, opts = {}, { tries = 3, base = 400, timeout = 15_000 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeout) });
      if (r.status !== 429 && r.status < 500) return r;
      last = r;
      const ra = Number(r.headers.get('retry-after'));
      if (i < tries - 1) await sleep(Math.min(3000, ra > 0 ? ra * 1000 : base * 2 ** i));
    } catch (e) {
      last = e;
      if (i < tries - 1) await sleep(base * 2 ** i);
    }
  }
  if (last instanceof Response) return last;
  throw last;
}

/** Délai global d'une analyse. */
export const budget = ms => { const end = Date.now() + ms; return { left: () => end - Date.now(), over: () => Date.now() >= end }; };

/** Tâches asynchrones à concurrence limitée ; s'arrête proprement si stop() devient vrai. */
export async function pool(items, n, fn, stop = () => false) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length && !stop()) { const k = i++; try { out[k] = await fn(items[k], k); } catch (e) { out[k] = { error: e?.message || String(e) }; } }
  }));
  return out;
}
