// Connexion d'un compte GitHub (OAuth « GitHub App » ou « OAuth App »).
// Sert à : se connecter avec GitHub, analyser ses dépôts privés, lister ses dépôts.
// Le jeton reçu est chiffré (AES-256-GCM) avant d'être enregistré ; il n'est jamais renvoyé au navigateur.
import crypto from 'node:crypto';
import { UserError } from './errors.js';
import { serverSecret } from './store.js';

const ID = () => process.env.GITHUB_CLIENT_ID || '';
const SECRET = () => process.env.GITHUB_CLIENT_SECRET || '';
// Réservé aux abonnés ClawdTrust Pro (vérifié dans api/account.js et lib/accounts.js)
export const githubEnabled = () => !!(ID() && SECRET());
const SCOPE = 'repo read:user user:email';
const key = () => crypto.createHash('sha256').update(serverSecret() + '|github-token').digest();
const mac = s => crypto.createHmac('sha256', serverSecret()).update('gh-state|' + s).digest('base64url');

export function encryptToken(tok) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(tok, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map(b => b.toString('base64url')).join('.');
}
export function decryptToken(s) {
  try {
    const [iv, tag, enc] = String(s || '').split('.').map(x => Buffer.from(x, 'base64url'));
    const d = crypto.createDecipheriv('aes-256-gcm', key(), iv); d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
  } catch { return ''; }
}

/** Début : adresse GitHub vers laquelle rediriger + cookie d'état (anti-CSRF, 10 min). */
export function githubStart(origin) {
  if (!githubEnabled()) throw new UserError('La connexion GitHub n\'est pas configurée sur ce serveur.', 404);
  const nonce = crypto.randomBytes(16).toString('base64url'), exp = Date.now() + 600_000;
  const state = `${nonce}.${exp}`;
  const url = new URL('https://github.com/login/oauth/authorize');
  url.search = new URLSearchParams({ client_id: ID(), redirect_uri: `${origin}/api/auth/github/callback`, scope: SCOPE, state, allow_signup: 'true' }).toString();
  return { url: url.toString(), cookie: `ct_gh=${state}.${mac(state)}; Path=/api/auth/github; HttpOnly; SameSite=Lax; Max-Age=600${/^https:/.test(origin) ? '; Secure' : ''}` };
}

const api = async (path, token) => {
  const r = await fetch('https://api.github.com' + path, { headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'ClawdTrust', 'x-github-api-version': '2022-11-28' }, signal: AbortSignal.timeout(15_000) });
  if (r.status === 401) throw new UserError('L\'accès GitHub a été retiré : reconnecte ton compte GitHub.', 401);
  if (!r.ok) throw new UserError(`GitHub ne répond pas correctement (HTTP ${r.status}). Réessaie plus tard.`, 502);
  return r.json();
};

/** Retour de GitHub : vérifie l'état, échange le code contre un jeton, lit le profil. */
export async function githubCallback(params, cookieHeader, origin) {
  if (params.get('error')) throw new UserError(params.get('error') === 'access_denied' ? 'Connexion GitHub annulée.' : 'GitHub a refusé la connexion.', 400);
  const c = String(cookieHeader || '').split(/;\s*/).find(x => x.startsWith('ct_gh='))?.slice(6) || '';
  const [nonce, exp, sig] = c.split('.'), state = `${nonce}.${exp}`;
  const good = mac(state);
  if (!nonce || !sig || sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good)) || params.get('state') !== state || Number(exp) < Date.now())
    throw new UserError('Session de connexion GitHub expirée : recommence.', 400);
  const code = params.get('code');
  if (!code || code.length > 100) throw new UserError('Réponse GitHub invalide.', 400);
  const r = await fetch('https://github.com/login/oauth/access_token', { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'ClawdTrust' },
    body: JSON.stringify({ client_id: ID(), client_secret: SECRET(), code, redirect_uri: `${origin}/api/auth/github/callback` }), signal: AbortSignal.timeout(15_000) });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) throw new UserError('GitHub a refusé la connexion.', 400);
  const me = await api('/user', j.access_token);
  return { id: String(me.id), login: me.login, name: me.name || me.login, avatar: me.avatar_url, scopes: j.scope || '', token: j.access_token };
}

/** Dépôts accessibles (y compris privés et ceux des organisations), les plus récents d'abord. */
export async function listRepos(token) {
  const out = [];
  for (let page = 1; page <= 3; page++) {
    const list = await api(`/user/repos?per_page=100&page=${page}&sort=pushed&affiliation=owner,collaborator,organization_member`, token);
    out.push(...list.map(r => ({ full: r.full_name, private: r.private, url: r.html_url, branch: r.default_branch, lang: r.language, pushed: r.pushed_at, desc: (r.description || '').slice(0, 140) })));
    if (list.length < 100) break;
  }
  return out;
}
/** Retire l'autorisation côté GitHub (best effort). */
export async function revokeGithub(token) {
  if (!githubEnabled() || !token) return;
  await fetch(`https://api.github.com/applications/${ID()}/grant`, { method: 'DELETE', headers: { authorization: 'Basic ' + Buffer.from(`${ID()}:${SECRET()}`).toString('base64'), accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'ClawdTrust' }, body: JSON.stringify({ access_token: token }), signal: AbortSignal.timeout(10_000) }).catch(() => null);
}
