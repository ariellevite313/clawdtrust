// Comptes ClawdTrust : connexion par portefeuille (Phantom, Solflare, MetaMask) ou SSO d'entreprise,
// sessions signées, abonnement, équipes avec rôles, historique des analyses, journal d'audit infalsifiable.
import { isAdmin } from './adminids.js';
import crypto from 'node:crypto';
import { load, save, update, append, readLines, serverSecret, newId } from './store.js';
import { verifySolana, verifyEvm, isSolanaAddress, isEvmAddress } from './walletsig.js';
import { UserError } from './errors.js';
import { encryptToken, decryptToken } from './githubauth.js';
import { walletBanned, canCreateAccount, ipHash, alert, count } from './guard.js';

export const SESSION_DAYS = 30;
const COOKIE = 'ct_session';
export const ROLES = ['viewer', 'member', 'admin', 'owner'];
const rank = r => ROLES.indexOf(r);
export const FREE = { uploadMb: Number(process.env.FREE_UPLOAD_MB || 10) };
export const WEEKLY = { free: Number(process.env.FREE_WEEKLY || 15), pro: Number(process.env.PRO_WEEKLY || 500) };
// multiplicateur d'usage de chaque offre payante (Plus = 3 × Pro, Max = 10 × Plus)
export const MULT = { pro: 1, plus: 3, max: 30 };
const tierName = t => (MULT[t] ? t : 'pro');
const WEEK = 7 * 864e5;
export const TEAM_SEATS = Number(process.env.TEAM_SEATS || 5);

/* ---------- Sessions (jeton signé HMAC, cookie HttpOnly) ---------- */
const sign = data => crypto.createHmac('sha256', serverSecret()).update(data).digest('base64url');
export function makeToken(uid, days = SESSION_DAYS) {
  const body = Buffer.from(JSON.stringify({ uid, exp: Date.now() + days * 864e5, v: userVersion(uid) })).toString('base64url');
  return `${body}.${sign(body)}`;
}
export function readToken(tok) {
  const [body, mac] = String(tok || '').split('.');
  if (!body || !mac) return null;
  const good = sign(body);
  if (mac.length !== good.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(good))) return null;
  try { const j = JSON.parse(Buffer.from(body, 'base64url').toString()); return j.exp > Date.now() && j.v === userVersion(j.uid) ? j : null; } catch { return null; }
}
const userVersion = uid => users()[uid]?.sv || 0; // « déconnecter partout » incrémente sv
export const cookieHeader = (tok, secure) => `${COOKIE}=${tok}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`;
export const clearCookie = secure => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? '; Secure' : ''}`;
export function currentUser(req) {
  const c = String(req.headers.cookie || '').split(/;\s*/).find(x => x.startsWith(COOKIE + '='));
  const t = readToken(c?.slice(COOKIE.length + 1));
  const u = t ? users()[t.uid] || null : null;
  return u && !u.banned ? u : null;
}

/* ---------- Utilisateurs ---------- */
export const users = () => load('users', {});
export const teams = () => load('teams', {});
const pub = u => u && ({ github: u.github ? { login: u.github.login, avatar: u.github.avatar } : null, id: u.id, kind: u.kind, chain: u.chain, address: u.address, wallet: u.wallet, email: u.email, name: u.name, plan: planOf(u), prefs: { learn: u.prefs?.learn === true }, keys: (u.keys || []).length, teams: myTeams(u).map(t => ({ id: t.id, name: t.name, role: roleIn(t, u.id) })), createdAt: u.createdAt, admin: isAdmin(u) || undefined });
export const publicUser = pub;

/* Nonces de connexion (10 min, usage unique) */
const nonces = new Map();
export function loginMessage(chain, address, origin) {
  if (chain === 'solana' ? !isSolanaAddress(address) : chain === 'evm' ? !isEvmAddress(address) : true) throw new UserError('Adresse de portefeuille invalide.');
  for (const [k, v] of nonces) if (v.exp < Date.now()) nonces.delete(k);
  if (nonces.size > 20_000) throw new UserError('Trop de connexions en cours, réessaie dans une minute.', 429);
  const nonce = crypto.randomBytes(12).toString('hex');
  const host = (() => { try { return new URL(origin).host; } catch { return 'clawdtrust'; } })();
  const message = `${host} wants you to sign in to ClawdTrust with your ${chain === 'solana' ? 'Solana' : 'Ethereum'} account:\n${address}\n\nSign in to ClawdTrust. This request will not trigger a blockchain transaction or cost any fees.\n\nURI: ${origin || 'https://' + host}\nNonce: ${nonce}\nIssued At: ${new Date().toISOString()}`;
  nonces.set(nonce, { chain, address, message, exp: Date.now() + 600_000 });
  return { message, nonce };
}
export async function walletLogin({ chain, address, nonce, signature, wallet, ip = '?' }) {
  const n = nonces.get(String(nonce));
  if (!n || n.exp < Date.now() || n.chain !== chain || n.address !== address) throw new UserError('Demande de connexion expirée : recommence.', 401);
  nonces.delete(String(nonce));
  const ok = chain === 'solana' ? verifySolana(address, n.message, String(signature)) : verifyEvm(address, n.message, String(signature));
  if (!ok) throw new UserError('Signature invalide.', 401);
  const key = chain === 'evm' ? address.toLowerCase() : address;
  const id = 'w_' + crypto.createHash('sha256').update(`${chain}:${key}`).digest('base64url').slice(0, 18);
  if (walletBanned(key) || users()[id]?.banned) { alert('banned_login', { wallet: key }); throw new UserError('Ce portefeuille est interdit sur ClawdTrust.', 403); }
  if (!users()[id]) canCreateAccount(ip); // nouveaux comptes limités par réseau
  const ipH = ipHash(ip);
  const u = await update('users', {}, all => {
    all[id] ||= { id, kind: 'wallet', chain, address: key, createdAt: Date.now(), sv: 0, ipH };
    all[id].lastIpH = ipH;
    all[id].lastLogin = Date.now(); all[id].wallet = wallet && /^(phantom|solflare|metamask)$/.test(wallet) ? wallet : all[id].wallet;
    return all[id];
  });
  audit({ actor: u.id, action: 'login', details: { method: wallet || chain } });
  return u;
}
/* ---------- Compte GitHub ---------- */
/** Avec une session : rattache GitHub à ce compte. Sans session : se connecte (ou crée le compte) avec GitHub. */
export async function githubConnect(current, info) {
  if (!current) throw new UserError('Connecte-toi d\'abord avec ton portefeuille, puis relie GitHub.', 401);
  if (!planOf(current).pro) throw new UserError('La connexion GitHub est réservée à ClawdTrust Pro.', 402);
  const gh = { id: info.id, login: info.login, name: info.name, avatar: info.avatar, scopes: info.scopes, enc: encryptToken(info.token), at: Date.now() };
  const all0 = users();
  const owner = Object.values(all0).find(u => u.github?.id === info.id);
  if (current && owner && owner.id !== current.id) throw new UserError('Ce compte GitHub est déjà relié à un autre compte ClawdTrust.', 409);
  const id = current ? current.id : owner ? owner.id : 'g_' + crypto.createHash('sha256').update('github|' + info.id).digest('base64url').slice(0, 18);
  const u = await update('users', {}, all => {
    all[id] ||= { id, kind: 'github', createdAt: Date.now(), sv: 0, name: info.name };
    all[id].github = gh; all[id].lastLogin = Date.now();
    return all[id];
  });
  audit({ actor: u.id, action: current ? 'github_link' : 'login', details: { method: 'github', login: info.login } });
  return u;
}
export const githubTokenOf = u => (u?.github?.enc && planOf(u).pro ? decryptToken(u.github.enc) : ''); // Pro expiré : le jeton n'est plus utilisé
/** Retire GitHub. Un compte créé avec GitHub est en plus déconnecté (il n'a pas d'autre moyen d'accès). */
export async function githubDisconnect(u) {
  const tok = githubTokenOf(u), only = u.kind === 'github';
  await update('users', {}, all => { if (all[u.id]) { delete all[u.id].github; if (only) all[u.id].sv = (all[u.id].sv || 0) + 1; } return all[u.id]; });
  audit({ actor: u.id, action: 'github_unlink', details: {} });
  return { tok, loggedOut: only };
}

export async function ssoLogin({ sub, email, name, issuer }) {
  const id = 's_' + crypto.createHash('sha256').update(`${issuer}|${sub}`).digest('base64url').slice(0, 18);
  const u = await update('users', {}, all => {
    all[id] ||= { id, kind: 'sso', issuer, sub, createdAt: Date.now(), sv: 0 };
    Object.assign(all[id], { email: email || all[id].email, name: name || all[id].name, lastLogin: Date.now() });
    return all[id];
  });
  // Rattachement automatique à l'équipe de l'entreprise (OIDC_TEAM)
  const tid = process.env.OIDC_TEAM;
  if (tid && teams()[tid] && !teams()[tid].members.some(m => m.uid === u.id)) {
    await update('teams', {}, t => { t[tid].members.push({ uid: u.id, role: process.env.OIDC_ROLE && rank(process.env.OIDC_ROLE) >= 0 && process.env.OIDC_ROLE !== 'owner' ? process.env.OIDC_ROLE : 'member', since: Date.now() }); });
    audit({ team: tid, actor: u.id, action: 'member_join', details: { via: 'sso' } });
  }
  audit({ actor: u.id, action: 'login', details: { method: 'sso', email } });
  return u;
}
export async function logoutEverywhere(u) { await update('users', {}, all => { all[u.id].sv = (all[u.id].sv || 0) + 1; }); audit({ actor: u.id, action: 'logout_all' }); }

/* ---------- Abonnement ---------- */
export function planOf(u) {
  if (!u) return { pro: false, until: null, via: null, tier: 'free', mult: 0 };
  if (isAdmin(u)) return { pro: true, until: null, via: 'administrateur', tier: 'max', mult: MULT.max };
  if (u.plan?.until > Date.now()) { const tier = tierName(u.plan.tier); return { pro: true, until: u.plan.until, via: 'abonnement', tier, mult: MULT[tier] }; }
  // Membres d'une équipe dont le propriétaire est abonné (dans la limite des places)
  for (const t of myTeams(u)) {
    const owner = users()[t.ownerId];
    if (owner?.plan?.until > Date.now()) {
      const seats = t.members.slice(0, TEAM_SEATS).map(m => m.uid);
      if (seats.includes(u.id)) { const tier = tierName(owner.plan.tier); return { pro: true, until: owner.plan.until, via: `équipe ${t.name}`, tier, mult: MULT[tier] }; }
    }
  }
  return { pro: false, until: u.plan?.until || null, via: null, tier: 'free', mult: 0 };
}
// Changer d'offre en cours de mois : le temps qui reste est converti au prix de la nouvelle offre (rien n'est perdu)
export async function extendPlan(uid, days, payment, tier = 'pro', prices = { pro: 6, plus: 10, max: 30 }) {
  tier = tierName(tier);
  const u = await update('users', {}, all => {
    const now = Date.now(), cur = all[uid].plan, old = tierName(cur?.tier);
    let left = Math.max(0, (cur?.until || 0) - now);
    if (left && old !== tier) left = left * (prices[old] || 1) / (prices[tier] || 1);
    all[uid].plan = { until: now + left + days * 864e5, tier, last: payment };
    return all[uid];
  });
  audit({ actor: uid, action: 'payment', details: payment });
  return u;
}

/* ---------- Limite hebdomadaire (gratuit et Pro) ----------
   Chaque analyse coûte des points selon son poids ; la semaine démarre à la première analyse
   et se réinitialise 7 jours plus tard (comme les limites d'usage de Claude). */
export function scanCost({ kind, bytes = 0, mode = 'auto' }) {
  let c = kind === 'code' || kind === 'site' || kind === 'api' || kind === 'address' || kind === 'ocr' ? 1 : 2; // dépôt, archive, APK
  if (kind !== 'ocr') c += Math.floor(bytes / 20e6);                       // +1 point par tranche de 20 Mo
  if (mode === 'deep') c *= 2;                          // Approfondi : dépendances, licences
  return Math.max(1, c);
}
const anon = new Map(); // visiteurs non connectés (par IP), en mémoire
function windowOf(rec, now) { return rec && rec.start + WEEK > now ? rec : { start: now, used: 0 }; }
export function usage(u, ip, now = Date.now()) {
  const pl = planOf(u), pro = pl.pro, limit = pro ? WEEKLY.pro * (pl.mult || 1) : WEEKLY.free;
  const rec = windowOf(u ? users()[u.id]?.usage : anon.get(ip), now);
  // Offre gratuite : la limite suit aussi l'adresse IP, pour qu'ouvrir plusieurs comptes ne contourne pas le paiement
  if (u && !pro) { const byIp = windowOf(anon.get(ip), now); if (byIp.used > rec.used) return { used: byIp.used, limit, left: Math.max(0, limit - byIp.used), percent: Math.min(100, Math.round(byIp.used * 100 / limit)), resetAt: byIp.start + WEEK, pro, tier: pl.tier, mult: pl.mult }; }
  return { used: rec.used, limit, left: Math.max(0, limit - rec.used), percent: Math.min(100, Math.round(rec.used * 100 / limit)), resetAt: rec.used ? rec.start + WEEK : null, pro, tier: pl.tier, mult: pl.mult };
}
export async function consume(u, ip, cost) {
  const now = Date.now(), cur = usage(u, ip, now);
  if (cur.used + cost > cur.limit) {
    const when = cur.resetAt ? new Date(cur.resetAt).toISOString() : null;
    throw Object.assign(new UserError(cur.pro
      ? `Limite hebdomadaire atteinte${cur.tier === 'pro' ? ' (passe à Plus pour 3 fois plus)' : cur.tier === 'plus' ? ' (passe à Max pour 10 fois plus)' : ''}. Elle se réinitialise le ${when ? new Date(cur.resetAt).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' (UTC)' : 'bientôt'}.`
      : `Limite gratuite de la semaine atteinte. Passe à ClawdTrust Pro (6 $/mois) pour une limite bien plus haute, ou attends la remise à zéro.`, 429), { usage: cur, resetAt: when });
  }
  if (u) await update('users', {}, all => { const r = windowOf(all[u.id].usage, now); r.used += cost; all[u.id].usage = r; });
  if (u && !cur.pro) { if (anon.size > 50_000) anon.clear(); const r = windowOf(anon.get(ip), now); r.used += cost; anon.set(ip, r); }
  else { if (anon.size > 50_000) anon.clear(); const r = windowOf(anon.get(ip), now); r.used += cost; anon.set(ip, r); }
  return usage(u, ip, now);
}

/* ---------- Équipes et rôles ---------- */
export const myTeams = u => Object.values(teams()).filter(t => t.members.some(m => m.uid === u.id));
export const roleIn = (t, uid) => t.members.find(m => m.uid === uid)?.role || null;
export function need(t, u, role) {
  if (!t) throw new UserError('Équipe introuvable.', 404);
  const r = roleIn(t, u.id);
  if (!r || rank(r) < rank(role)) throw new UserError('Ton rôle dans cette équipe ne permet pas cette action.', 403);
  return r;
}
export async function createTeam(u, name) {
  if (!planOf(u).pro || planOf(u).via !== 'abonnement') throw new UserError('Créer une équipe demande un abonnement ClawdTrust Pro actif.', 402);
  name = String(name || '').trim().slice(0, 60);
  if (name.length < 2) throw new UserError('Nom d\'équipe trop court.');
  if (myTeams(u).filter(t => t.ownerId === u.id).length >= 10) throw new UserError('Maximum 10 équipes par compte.');
  const id = newId('t_');
  await update('teams', {}, all => { all[id] = { id, name, ownerId: u.id, members: [{ uid: u.id, role: 'owner', since: Date.now() }], invites: [], createdAt: Date.now() }; });
  audit({ team: id, actor: u.id, action: 'team_create', details: { name } });
  return teams()[id];
}
export async function invite(u, tid, role) {
  const t = teams()[tid]; need(t, u, 'admin');
  if (!['viewer', 'member', 'admin'].includes(role)) throw new UserError('Rôle invalide.');
  if (role === 'admin' && roleIn(t, u.id) !== 'owner') throw new UserError('Seul le propriétaire peut inviter un administrateur.', 403);
  const code = crypto.randomBytes(16).toString('base64url');
  await update('teams', {}, all => { all[tid].invites = all[tid].invites.filter(i => i.exp > Date.now()).slice(-49); all[tid].invites.push({ hash: hashCode(code), role, exp: Date.now() + 7 * 864e5, by: u.id }); });
  audit({ team: tid, actor: u.id, action: 'invite_create', details: { role } });
  return { code, expiresInDays: 7 };
}
const hashCode = c => crypto.createHash('sha256').update(String(c)).digest('hex');
export async function joinTeam(u, code) {
  const h = hashCode(code);
  const t = Object.values(teams()).find(x => x.invites.some(i => i.hash === h && i.exp > Date.now()));
  if (!t) throw new UserError('Invitation invalide ou expirée.', 404);
  if (t.members.some(m => m.uid === u.id)) throw new UserError('Tu fais déjà partie de cette équipe.');
  if (t.members.length >= 200) throw new UserError('Équipe complète.');
  const inv = t.invites.find(i => i.hash === h);
  await update('teams', {}, all => { all[t.id].invites = all[t.id].invites.filter(i => i.hash !== h); all[t.id].members.push({ uid: u.id, role: inv.role, since: Date.now() }); });
  audit({ team: t.id, actor: u.id, action: 'member_join', details: { role: inv.role } });
  return teams()[t.id];
}
export async function setRole(u, tid, uid, role) {
  const t = teams()[tid]; const mine = need(t, u, 'admin');
  const target = roleIn(t, uid);
  if (!target) throw new UserError('Membre introuvable.', 404);
  if (!ROLES.includes(role) || role === 'owner') throw new UserError('Rôle invalide (le transfert de propriété n\'est pas disponible ici).');
  if (target === 'owner' || (mine !== 'owner' && (rank(target) >= rank('admin') || rank(role) >= rank('admin')))) throw new UserError('Seul le propriétaire peut modifier un administrateur.', 403);
  await update('teams', {}, all => { all[tid].members.find(m => m.uid === uid).role = role; });
  audit({ team: tid, actor: u.id, action: 'role_change', details: { member: uid, from: target, to: role } });
  if (count(`roles:${u.id}`, 10 * 60_000) > 5) alert('role_burst', { actor: u.id, team: tid }); // trop de changements de rôle d'un coup
}
export async function removeMember(u, tid, uid) {
  const t = teams()[tid];
  const self = uid === u.id;
  if (!self) need(t, u, 'admin'); else if (!roleIn(t, uid)) throw new UserError('Membre introuvable.', 404);
  const target = roleIn(t, uid);
  if (target === 'owner') throw new UserError('Le propriétaire ne peut pas quitter son équipe.', 403);
  if (!self && roleIn(t, u.id) !== 'owner' && rank(target) >= rank('admin')) throw new UserError('Seul le propriétaire peut retirer un administrateur.', 403);
  await update('teams', {}, all => { all[tid].members = all[tid].members.filter(m => m.uid !== uid); });
  audit({ team: tid, actor: u.id, action: self ? 'member_leave' : 'member_remove', details: { member: uid } });
}
export function teamView(t, u) {
  const r = roleIn(t, u.id), all = users();
  return { id: t.id, name: t.name, role: r, createdAt: t.createdAt, seats: TEAM_SEATS,
    members: t.members.map((m, i) => ({ uid: m.uid, role: m.role, since: m.since, label: label(all[m.uid]), pro: i < TEAM_SEATS })),
    invites: rank(r) >= rank('admin') ? t.invites.filter(i => i.exp > Date.now()).map(i => ({ role: i.role, exp: i.exp })) : undefined };
}
export const label = u => !u ? 'Inconnu' : u.email || u.name || (u.address ? `${u.address.slice(0, 4)}…${u.address.slice(-4)}` : u.id);

/* ---------- Historique (résumé seulement : le code n'est jamais conservé) ---------- */
export async function recordScan(u, { teamId, kind, target, report }) {
  if (!u) return;
  if (teamId) { const t = teams()[teamId]; need(t, u, 'member'); }
  const owner = teamId ? `team_${teamId}` : `user_${u.id}`;
  const entry = { id: newId('s_'), at: Date.now(), by: u.id, kind, target: String(target || '').slice(0, 200), score: report.score, head: report.head,
    counts: ['crit', 'high', 'med', 'low', 'pq'].reduce((o, s) => (o[s] = (report.f || []).filter(f => f.sev === s && f.cat !== 'qualite').length, o), {}),
    top: (report.f || []).filter(f => !['ok', 'info'].includes(f.sev) && f.cat !== 'qualite').slice(0, 15).map(f => ({ sev: f.sev, title: f.title, where: (f.where || []).slice(0, 3), fixable: !!f.autofix })) };
  await update(`history/${owner}`, [], list => { list.unshift(entry); list.length = Math.min(list.length, 300); });
  if (teamId) audit({ team: teamId, actor: u.id, action: 'scan', details: { kind, target: entry.target, score: entry.score } });
  return entry.id;
}
export function history(u, teamId) {
  if (teamId) { need(teams()[teamId], u, 'viewer'); return load(`history/team_${teamId}`, []); }
  return load(`history/user_${u.id}`, []);
}

/* ---------- Journal d'audit chaîné (chaque entrée scelle la précédente) ---------- */
const lastHash = new Map();
export function audit({ team = null, actor, action, details = {} }) {
  const name = team ? `audit/team_${team}` : 'audit/global';
  if (!lastHash.has(name)) lastHash.set(name, readLines(name, 1).pop()?.hash || '0'.repeat(64));
  const e = { at: new Date().toISOString(), team, actor, action, details, prev: lastHash.get(name) };
  e.hash = crypto.createHash('sha256').update(JSON.stringify(e)).digest('hex');
  lastHash.set(name, e.hash);
  try { append(name, e); } catch (err) { console.error('Audit non écrit', err.message); }
  return e;
}
export function auditLog(u, tid) {
  need(teams()[tid], u, 'admin');
  const lines = readLines(`audit/team_${tid}`, 10_000);
  let prev = '0'.repeat(64), intact = true;
  for (const e of lines) { const { hash, ...rest } = e; if (rest.prev !== prev || crypto.createHash('sha256').update(JSON.stringify(rest)).digest('hex') !== hash) { intact = false; break; } prev = hash; }
  const all = users();
  return { intact, entries: lines.reverse().slice(0, 1000).map(e => ({ ...e, actorLabel: label(all[e.actor]) })) };
}
/* ---------- Préférences ---------- */
export async function setPrefs(u, p) {
  const out = await update('users', {}, all => { const cur = all[u.id].prefs || {}; if (typeof p.learn === 'boolean') cur.learn = p.learn; all[u.id].prefs = cur; return all[u.id]; });
  audit({ actor: u.id, action: 'prefs', details: { learn: out.prefs.learn === true } });
  return out;
}

/* ---------- Clés personnelles (connecter Claude, ChatGPT, Cursor… par MCP) ----------
   La clé n'est montrée qu'une fois ; seule son empreinte SHA-256 est gardée. */
const KEY_MAX = 10;
const keyHash = k => crypto.createHash('sha256').update(String(k)).digest('hex');
export const keyView = k => ({ id: k.id, name: k.name, prefix: k.prefix, createdAt: k.createdAt, lastUsed: k.lastUsed || null, calls: k.calls || 0 });
export const listKeys = u => (users()[u.id]?.keys || []).map(keyView);
export async function createKey(u, name) {
  if (!planOf(u).pro) throw new UserError('Connecter une IA à ClawdTrust est réservé aux offres payantes (dès 6 $/mois).', 402);
  if ((users()[u.id]?.keys || []).length >= KEY_MAX) throw new UserError(`${KEY_MAX} clés au maximum. Supprime une ancienne clé d'abord.`);
  const secret = 'ct_' + crypto.randomBytes(24).toString('base64url');
  const k = { id: newId('k_'), name: String(name || 'Ma clé').trim().slice(0, 40) || 'Ma clé', prefix: secret.slice(0, 10), hash: keyHash(secret), createdAt: Date.now() };
  await update('users', {}, all => { (all[u.id].keys ||= []).push(k); });
  await update('apikeys', {}, idx => { idx[k.hash] = u.id; });
  audit({ actor: u.id, action: 'key_create', details: { id: k.id, name: k.name } });
  return { key: keyView(k), secret };
}
export async function deleteKey(u, id) {
  let gone = null;
  await update('users', {}, all => { const list = all[u.id].keys || []; const i = list.findIndex(k => k.id === id); if (i >= 0) gone = list.splice(i, 1)[0]; });
  if (!gone) throw new UserError('Clé introuvable.', 404);
  await update('apikeys', {}, idx => { delete idx[gone.hash]; });
  audit({ actor: u.id, action: 'key_delete', details: { id } });
  return { ok: true };
}
/** Retrouve l'utilisateur d'une clé ; met à jour « dernière utilisation » au plus une fois par minute. */
export function userByKey(secret) {
  if (!/^ct_[\w-]{20,60}$/.test(String(secret || ''))) return null;
  const h = keyHash(secret), uid = load('apikeys', {})[h];
  const u = uid && users()[uid];
  const k = u?.keys?.find(x => x.hash === h);
  if (!k) return null;
  k.calls = (k.calls || 0) + 1;
  if (!k.lastUsed || Date.now() - k.lastUsed > 60_000) { k.lastUsed = Date.now(); save('users'); }
  return { user: u, key: k };
}
export { save };
