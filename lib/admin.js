// Administrateur du site ClawdTrust.
// Qui est administrateur ? Uniquement les portefeuilles écrits dans ADMIN_WALLETS (fichier .env du serveur).
// Ce n'est JAMAIS une case dans la base de données : modifier users.json ne fait pas d'administrateur
// (c'est ce qui a permis les faux comptes administrateurs chez OMdotfun). Pour être reconnu, il faut se connecter
// en signant avec ce portefeuille. Les actions sensibles demandent une connexion de moins de 12 heures,
// et chacune est inscrite dans le journal de sécurité et envoyée en alerte.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, load, update } from './store.js';
import { EVM, walletId, isAdmin } from './adminids.js';
import { SESSION_DAYS, readToken, users } from './accounts.js';
import { banIp, banWallet, ipHash, alert } from './guard.js';

export { walletId, isAdmin };
export const FRESH_MS = 12 * 3600_000;

// âge de la connexion (la session dure SESSION_DAYS jours à partir de la signature)
export function sessionAge(req) {
  const c = String(req.headers.cookie || '').split(/;\s*/).find(x => x.startsWith('ct_session='));
  const t = readToken(c?.slice('ct_session='.length));
  return t ? SESSION_DAYS * 864e5 - (t.exp - Date.now()) : Infinity;
}

async function freeze(match, why) {
  const ids = Object.values(users()).filter(u => match(u) && !isAdmin(u)).map(u => u.id);
  if (!ids.length) return [];
  const hashes = [];
  await update('users', {}, all => { for (const id of ids) { const u = all[id]; u.banned = { at: Date.now(), why }; u.sv = (u.sv || 0) + 1; hashes.push(...(u.keys || []).map(k => k.hash)); u.keys = []; } });
  await update('apikeys', {}, idx => { for (const h of hashes) delete idx[h]; });
  return ids;
}
export async function banWalletAll(addr, why = 'banni par l\'administrateur') {
  await banWallet(addr, why);
  const w = EVM.test(addr) ? addr.toLowerCase() : addr;
  const ids = await freeze(u => u.address === w, why);
  const nets = new Set(Object.values(users()).filter(u => ids.includes(u.id)).flatMap(u => [u.ipH, u.lastIpH]).filter(Boolean));
  const more = await freeze(u => !u.banned && (nets.has(u.ipH) || nets.has(u.lastIpH)), why);
  return { frozen: ids.length, network: more.length };
}
export async function banIpAll(ip, why = 'banni par l\'administrateur') {
  await banIp(ip, why); const h = ipHash(ip);
  return { frozen: (await freeze(u => u.ipH === h || u.lastIpH === h, why)).length };
}
export async function unban(kind, value) {
  const v = kind === 'wallet' && EVM.test(value) ? value.toLowerCase() : value;
  await update('bans', { ips: {}, wallets: {}, temp: {} }, b => { if (kind === 'wallet') delete b.wallets?.[v]; else { delete b.ips?.[v]; delete b.temp?.[v]; } });
  if (kind === 'wallet') await update('users', {}, all => { for (const u of Object.values(all)) if (u.address === v && u.banned) { delete u.banned; u.sv = (u.sv || 0) + 1; } });
}

// Offrir un abonnement (partenaires, hackathon…). Le compte est créé s'il n'existe pas encore :
// la personne le retrouve en se connectant avec ce portefeuille.
export async function grantPlan(addr, tier, days, by) {
  const id = walletId(addr); if (!id) throw Object.assign(new Error('adresse'), { code: 'address' });
  if (!['pro', 'plus', 'max'].includes(tier)) throw Object.assign(new Error('offre'), { code: 'tier' });
  const d = Math.round(Number(days)); if (!(d >= 1 && d <= 366)) throw Object.assign(new Error('durée'), { code: 'days' });
  let until;
  await update('users', {}, all => {
    const evm = EVM.test(addr);
    const u = all[id] ||= { id, kind: 'wallet', chain: evm ? 'evm' : 'solana', address: evm ? addr.toLowerCase() : addr, createdAt: Date.now(), sv: 0 };
    const from = u.plan?.until > Date.now() && u.plan.tier === tier ? u.plan.until : Date.now();
    until = from + d * 864e5; u.plan = { until, tier, via: 'offert', by, at: Date.now() };
  });
  await update('grants', [], g => { g.push({ id, tier, days: d, by, at: Date.now() }); if (g.length > 5000) g.splice(0, g.length - 5000); });
  return { id, tier, until };
}
export async function revokePlan(addr) {
  const id = walletId(addr); if (!id) throw Object.assign(new Error('adresse'), { code: 'address' });
  await update('users', {}, all => { if (all[id]?.plan) all[id].plan.until = Date.now(); });
  return { id };
}

export function overview(lines = 40) {
  const all = Object.values(users()), now = Date.now();
  const subs = { pro: 0, plus: 0, max: 0 };
  for (const u of all) if (u.plan?.until > now) subs[u.plan.tier in subs ? u.plan.tier : 'pro']++;
  const pays = Object.values(load('payments', {})).filter(p => p && p.at).sort((a, b) => b.at - a.at);
  const month = pays.filter(p => now - p.at < 30 * 864e5);
  let alerts = [];
  try { // fin du journal de sécurité (les 200 derniers Ko suffisent)
    const f = path.join(DATA_DIR, 'security.jsonl'), st = fs.statSync(f), fd = fs.openSync(f, 'r'), n = Math.min(st.size, 200_000), buf = Buffer.alloc(n);
    fs.readSync(fd, buf, 0, n, st.size - n); fs.closeSync(fd);
    alerts = buf.toString('utf8').split('\n').slice(1).map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  } catch { /* pas encore d'alerte */ }
  const b = load('bans', { ips: {}, wallets: {}, temp: {} });
  return {
    users: { total: all.length, week: all.filter(u => now - (u.createdAt || 0) < 7 * 864e5).length, banned: all.filter(u => u.banned).length },
    subs, revenue30: Math.round(month.reduce((s, p) => s + (Number(p.usd) || 0), 0) * 100) / 100, payments30: month.length,
    lastPayments: pays.slice(0, 15).map(p => ({ at: p.at, tier: p.tier, usd: p.usd, method: p.method })),
    grants: load('grants', []).slice(-15).reverse(),
    bans: { wallets: Object.keys(b.wallets || {}).length, ips: Object.keys(b.ips || {}).length, temp: Object.values(b.temp || {}).filter(t => t > now).length },
    alerts: alerts.slice(-lines).reverse().map(a => ({ at: a.at, type: a.type, info: Object.entries(a).filter(([k]) => !['at', 'type'].includes(k)).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join(' · ').slice(0, 200) })),
  };
}

export const logAction = (action, target, by) => alert('admin_action', { action, target: String(target || '').slice(0, 80), by });
