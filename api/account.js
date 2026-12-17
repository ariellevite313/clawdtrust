// Comptes, équipes, audit et abonnement : toutes les routes /api/auth/*, /api/me, /api/history, /api/teams/*, /api/billing/*
// Protection CSRF : toute requête qui modifie quelque chose doit porter l'en-tête « x-ct: 1 »
// (impossible à ajouter depuis un autre site sans autorisation CORS) ; cookie de session HttpOnly + SameSite=Lax.
import { clientIp, strike } from '../lib/guard.js';
import { randomUUID } from 'node:crypto';
import * as A from '../lib/accounts.js';
import * as B from '../lib/billing.js';
import { DAILY as IMAGES_DAY, status as imageStatus } from '../lib/imagegen.js';
import { ssoEnabled, ssoName, ssoStart, ssoCallback } from '../lib/sso.js';
import { githubEnabled, githubStart, githubCallback, listRepos, revokeGithub } from '../lib/githubauth.js';
import { UserError, friendly } from '../lib/errors.js';
import { localize, langOf } from '../lib/i18n.js';

const hits = new Map();
function limited(ip, n) {
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 60_000);
  list.push(now); hits.set(ip, list);
  if (hits.size > 10_000) hits.clear();
  return list.length > n;
}
async function body(req) {
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 100_000) throw new UserError('Requête trop grosse.', 413); }
  try { const j = raw ? JSON.parse(raw) : {}; if (typeof j !== 'object' || Array.isArray(j) || !j) throw 0; return j; } catch { throw new UserError('Requête JSON invalide.'); }
}
const send = (res, code, obj, headers = {}) => {
  res.statusCode = code;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(localize(obj, res.ctLang)));
};
const secure = req => req.headers['x-forwarded-proto'] === 'https' || /^https:/.test(process.env.PUBLIC_URL || '') || !!req.socket?.encrypted;
const originOf = req => process.env.PUBLIC_URL || `${secure(req) ? 'https' : 'http'}://${String(req.headers.host || 'localhost').replace(/[^\w.:-]/g, '')}`;
const s = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const csv = v => `"${String(v ?? '').replace(/"/g, '""')}"`;

export default async function account(req, res) {
  const id = randomUUID().slice(0, 8);
  res.ctLang = langOf(req);
  const url = new URL(req.url, 'http://x'), p = url.pathname, method = req.method;
  const ip = clientIp(req);
  try {
    if (limited(ip, p === '/api/billing/rpc' ? 120 : 60)) throw new UserError('Trop de requêtes, patiente une minute.', 429);
    if (method === 'POST' && req.headers['x-ct'] !== '1') throw new UserError('Requête refusée (en-tête de sécurité manquant).', 403);
    const user = A.currentUser(req);
    const must = () => { if (!user) throw new UserError('Connecte-toi d\'abord.', 401); return user; };

    /* --- Session --- */
    if (p === '/api/me' && method === 'GET') return send(res, 200, { user: A.publicUser(user), usage: A.usage(user, ip), weekly: A.WEEKLY, freeUploadMb: A.FREE.uploadMb, methods: B.methods(), price: B.PRICE_USD, tiers: Object.fromEntries(Object.entries(B.TIERS).map(([k, v]) => [k, { usd: v.usd, mult: v.mult, name: v.name, weekly: A.WEEKLY.pro * v.mult, images: imageStatus().ready ? IMAGES_DAY[k] : 0 }])), discountClt: B.CLT_DISCOUNT, github: { enabled: githubEnabled() }, sso: { enabled: ssoEnabled(), name: ssoName() } });
    if (p === '/api/auth/nonce' && method === 'POST') { const b = await body(req); return send(res, 200, A.loginMessage(b.chain === 'evm' ? 'evm' : b.chain === 'solana' ? 'solana' : '', s(b.address, 64), originOf(req))); }
    if (p === '/api/auth/verify' && method === 'POST') {
      const b = await body(req);
      const u = await A.walletLogin({ chain: b.chain, address: s(b.address, 64), nonce: s(b.nonce, 64), signature: s(b.signature, 300), wallet: s(b.wallet, 20), ip }).catch(async e => { if (e.status === 401) await strike(ip, 'login'); throw e; });
      return send(res, 200, { user: A.publicUser(u), usage: A.usage(u, ip) }, { 'set-cookie': A.cookieHeader(A.makeToken(u.id), secure(req)) });
    }
    if (p === '/api/auth/logout' && method === 'POST') return send(res, 200, { ok: true }, { 'set-cookie': A.clearCookie(secure(req)) });
    if (p === '/api/auth/logout-all' && method === 'POST') { await A.logoutEverywhere(must()); return send(res, 200, { ok: true }, { 'set-cookie': A.clearCookie(secure(req)) }); }
    if (p === '/api/auth/sso/start' && method === 'GET') {
      if (!ssoEnabled()) throw new UserError('SSO non configuré sur ce serveur.', 404);
      const st = await ssoStart(); res.statusCode = 302; res.setHeader('set-cookie', st.cookie); res.setHeader('location', st.url); return res.end();
    }
    if (p === '/api/auth/sso/callback' && method === 'GET') {
      try {
        const u = await A.ssoLogin(await ssoCallback(url.searchParams, req.headers.cookie));
        res.statusCode = 302; res.setHeader('set-cookie', [A.cookieHeader(A.makeToken(u.id), true), 'ct_sso=; Path=/api/auth/sso; Max-Age=0']); res.setHeader('location', '/app.html'); return res.end();
      } catch (e) { res.statusCode = 302; res.setHeader('location', '/?sso_error=' + encodeURIComponent((friendly(e) || { message: 'Connexion SSO impossible.' }).message)); return res.end(); }
    }

    /* --- GitHub : connexion, dépôts --- */
    if (p === '/api/auth/github/start' && method === 'GET') {
      if (!user) { res.statusCode = 302; res.setHeader('location', '/app.html?github_error=' + encodeURIComponent('Connecte-toi d\'abord avec ton portefeuille, puis relie GitHub.')); return res.end(); }
      if (!A.planOf(user).pro) { res.statusCode = 302; res.setHeader('location', '/app.html?github_error=' + encodeURIComponent('La connexion GitHub est réservée à ClawdTrust Pro.') + '#pro'); return res.end(); }
      const st = githubStart(originOf(req)); res.statusCode = 302; res.setHeader('set-cookie', st.cookie); res.setHeader('location', st.url); return res.end();
    }
    if (p === '/api/auth/github/callback' && method === 'GET') {
      const done = (loc, extra = []) => { res.statusCode = 302; res.setHeader('set-cookie', ['ct_gh=; Path=/api/auth/github; Max-Age=0', ...extra]); res.setHeader('location', loc); return res.end(); };
      try {
        const info = await githubCallback(url.searchParams, req.headers.cookie, originOf(req));
        const u = await A.githubConnect(user, info);
        return done('/app.html?github=connected');
      } catch (e) { return done('/app.html?github_error=' + encodeURIComponent((friendly(e) || { message: 'Connexion GitHub impossible.' }).message)); }
    }
    if (p === '/api/github/repos' && method === 'GET') {
      const me = must();
      if (!A.planOf(me).pro) throw new UserError('La connexion GitHub est réservée à ClawdTrust Pro.', 402);
      const tok = A.githubTokenOf(me);
      if (!tok) throw new UserError('Connecte d\'abord ton compte GitHub.', 400);
      return send(res, 200, { repos: await listRepos(tok) });
    }
    if (p === '/api/github/disconnect' && method === 'POST') {
      const { tok, loggedOut } = await A.githubDisconnect(must());
      await revokeGithub(tok);
      return send(res, 200, { ok: true, loggedOut }, loggedOut ? { 'set-cookie': A.clearCookie(secure(req)) } : {});
    }

    /* --- Préférences et clés personnelles (MCP) --- */
    if (p === '/api/prefs' && method === 'POST') { const b = await body(req); const u = await A.setPrefs(must(), { learn: b.learn === true }); return send(res, 200, { user: A.publicUser(u) }); }
    if (p === '/api/keys' && method === 'GET') return send(res, 200, { keys: A.listKeys(must()), mcp: originOf(req) + '/mcp' });
    if (p === '/api/keys' && method === 'POST') return send(res, 200, await A.createKey(must(), s((await body(req)).name, 40)));
    if (p === '/api/keys/delete' && method === 'POST') return send(res, 200, await A.deleteKey(must(), s((await body(req)).id, 40)));

    /* --- Historique --- */
    if (p === '/api/history' && method === 'GET') { const team = s(url.searchParams.get('team'), 40) || null; return send(res, 200, { items: A.history(must(), team).slice(0, 200) }); }

    /* --- Équipes --- */
    if (p === '/api/teams' && method === 'POST') { const t = await A.createTeam(must(), (await body(req)).name); return send(res, 200, { team: A.teamView(t, user) }); }
    if (p === '/api/teams/join' && method === 'POST') { const t = await A.joinTeam(must(), s((await body(req)).code, 64)); return send(res, 200, { team: A.teamView(t, user) }); }
    const tm = p.match(/^\/api\/teams\/(t_[\w-]{6,20})(?:\/(invite|role|remove|audit))?$/);
    if (tm) {
      const [, tid, action] = tm; must();
      if (!action && method === 'GET') { const t = A.teams()[tid]; A.need(t, user, 'viewer'); return send(res, 200, { team: A.teamView(t, user) }); }
      if (action === 'invite' && method === 'POST') return send(res, 200, await A.invite(user, tid, s((await body(req)).role, 10)));
      if (action === 'role' && method === 'POST') { const b = await body(req); await A.setRole(user, tid, s(b.uid, 40), s(b.role, 10)); return send(res, 200, { team: A.teamView(A.teams()[tid], user) }); }
      if (action === 'remove' && method === 'POST') { const b = await body(req); await A.removeMember(user, tid, s(b.uid, 40)); return send(res, 200, { ok: true }); }
      if (action === 'audit' && method === 'GET') {
        const log = A.auditLog(user, tid);
        if (url.searchParams.get('format') === 'csv') {
          res.setHeader('content-type', 'text/csv; charset=utf-8'); res.setHeader('content-disposition', `attachment; filename="clawdtrust-audit-${tid}.csv"`);
          return res.end(['date,acteur,action,details,empreinte', ...log.entries.map(e => [e.at, e.actorLabel, e.action, JSON.stringify(e.details), e.hash].map(csv).join(','))].join('\n'));
        }
        return send(res, 200, log);
      }
    }

    /* --- Abonnement --- */
    if (p === '/api/billing/quote' && method === 'POST') { const b = await body(req); return send(res, 200, { quote: B.publicQuote(await B.makeQuote(must(), s(b.method, 20), s(b.payer, 64), s(b.tier, 10))) }); }
    if (p === '/api/billing/confirm' && method === 'POST') {
      const b = await body(req), u = must();
      const receipt = await B.confirmPayment(u, s(b.quoteId, 40), s(b.tx, 100)).catch(async e => { if (e.status !== 409) await strike(ip, 'payment', { max: 12 }); throw e; });
      const nu = await A.extendPlan(u.id, receipt.days, { method: receipt.method, usd: receipt.usd, tx: receipt.tx }, receipt.tier, Object.fromEntries(Object.entries(B.TIERS).map(([k, v]) => [k, v.usd])));
      return send(res, 200, { receipt, user: A.publicUser(nu), usage: A.usage(nu, ip) });
    }
    if (p === '/api/billing/tx' && method === 'POST') return send(res, 200, await B.solanaTransaction(must(), s((await body(req)).quoteId, 40)));
    if (p === '/api/billing/rpc' && method === 'POST') { must(); return send(res, 200, await B.relay(await body(req))); }

    throw new UserError('Route inconnue.', 404);
  } catch (e) {
    const u = friendly(e);
    if (u) return send(res, u.status || 400, { err: u.message });
    console.error(`[${id}]`, e);
    send(res, 500, { err: `Erreur interne. Code à communiquer : ${id}` });
  }
}
