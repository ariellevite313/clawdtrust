// Garde du serveur : vraie adresse IP, listes d'interdiction, limite de nouveaux comptes par réseau,
// blocage automatique des attaques répétées et alertes de sécurité.
// Leçon d'une attaque réelle (des dizaines de faux comptes créés par script, puis des droits élevés) :
// ici aucun rôle ni aucune offre ne s'écrit depuis le navigateur ; tout passe par le serveur, vérifié, et journalisé.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { load, update, serverSecret, append } from './store.js';
import { UserError } from './errors.js';

/** Adresse IP du visiteur. Derrière un hébergeur (Render, Railway, Vercel, Caddy…), l'adresse ajoutée par le proxy est la dernière
 *  de x-forwarded-for : on ne croit que les TRUST_PROXY dernières (1 par défaut). Serveur exposé directement : TRUST_PROXY=0. */
export function clientIp(req) {
  const hops = Number(process.env.TRUST_PROXY ?? 1), sock = String(req.socket?.remoteAddress || '?').replace(/^::ffff:/, '');
  if (!hops) return sock;
  const list = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean);
  return (list.length >= hops ? list[list.length - hops] : sock).replace(/^::ffff:/, '');
}
export const ipHash = ip => crypto.createHmac('sha256', serverSecret()).update('ip:' + ip).digest('base64url').slice(0, 22);

/* ---------- Interdictions ---------- */
let base = null;
function denylist() {
  if (base) return base;
  try { const j = JSON.parse(fs.readFileSync(new URL('../security/denylist.json', import.meta.url), 'utf8')); base = { ips: new Set(j.ips || []), wallets: new Set((j.wallets || []).map(norm)) }; }
  catch { base = { ips: new Set(), wallets: new Set() }; }
  return base;
}
const norm = w => (/^0x/i.test(w) ? String(w).toLowerCase() : String(w));
const bans = () => load('bans', { ips: {}, wallets: {}, temp: {} });
export function ipBanned(ip) {
  const b = bans(), t = b.temp?.[ip];
  return denylist().ips.has(ip) || !!b.ips?.[ip] || !!b.ips?.[ipHash(ip)] || (t && t > Date.now());
}
export const walletBanned = w => denylist().wallets.has(norm(w)) || !!bans().wallets?.[norm(w)];
export async function banIp(ip, why = 'manuel', ms = 0) {
  await update('bans', { ips: {}, wallets: {}, temp: {} }, b => { b.temp ||= {}; if (ms) b.temp[ip] = Date.now() + ms; else (b.ips ||= {})[ip] = { at: Date.now(), why }; });
  alert('ip_ban', { ip, why, minutes: ms ? Math.round(ms / 60000) : 'toujours' });
}
export async function banWallet(w, why = 'manuel') { await update('bans', { ips: {}, wallets: {}, temp: {} }, b => { (b.wallets ||= {})[norm(w)] = { at: Date.now(), why }; }); alert('wallet_ban', { wallet: norm(w), why }); }

/* ---------- Compteurs glissants (attaques répétées) ---------- */
const counters = new Map();
export function count(key, windowMs) {
  const now = Date.now(), l = (counters.get(key) || []).filter(t => now - t < windowMs); l.push(now); counters.set(key, l);
  if (counters.size > 50_000) for (const [k, v] of counters) if (!v.some(t => now - t < windowMs)) counters.delete(k);
  return l.length;
}
/** Échecs répétés depuis une même adresse (mauvaises clés, signatures fausses, paiements refusés) : blocage d'une heure. */
export async function strike(ip, kind, { max = 20, windowMs = 10 * 60_000 } = {}) {
  const n = count(`strike:${kind}:${ip}`, windowMs);
  if (n === Math.ceil(max / 2)) alert('suspicious', { ip, kind, count: n });
  if (n >= max) await banIp(ip, `trop d'échecs (${kind})`, 60 * 60_000);
}

/* ---------- Nouveaux comptes limités par réseau ---------- */
export const NEW_ACCOUNTS_PER_IP = Number(process.env.NEW_ACCOUNTS_PER_IP || 3);
export function canCreateAccount(ip) {
  const h = ipHash(ip), day = Date.now() - 864e5;
  const n = Object.values(load('users', {})).filter(u => u.ipH === h && u.createdAt > day).length;
  if (n >= NEW_ACCOUNTS_PER_IP) { alert('signup_limit', { ipH: h, count: n }); throw new UserError('Trop de nouveaux comptes depuis ce réseau aujourd\'hui. Réessaie demain.', 429); }
}

/* ---------- Alertes de sécurité ---------- */
// Écrites dans data/security.jsonl, affichées dans les journaux, et envoyées à ALERT_WEBHOOK (Discord, Slack, Telegram via un relais…) si défini.
export function alert(type, details = {}) {
  const e = { at: new Date().toISOString(), type, ...details };
  console.warn('[sécurité]', type, JSON.stringify(details));
  try { append('security', e); } catch { /* disque en lecture seule */ }
  const hook = process.env.ALERT_WEBHOOK;
  if (hook && /^https:\/\//.test(hook)) fetch(hook, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ content: `ClawdTrust · alerte ${type} · ${JSON.stringify(details).slice(0, 1500)}`, text: `ClawdTrust alert ${type}`, ...e }) }).catch(() => {});
}
