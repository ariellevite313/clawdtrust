// SSO d'entreprise (OpenID Connect) : Google Workspace, Microsoft Entra ID, Okta, Auth0, Keycloak…
// Flux « authorization code » + PKCE ; le jeton d'identité est vérifié (signature, émetteur, audience, expiration, nonce).
// Configuration : OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, PUBLIC_URL
// Optionnel : OIDC_NAME (texte du bouton), OIDC_ALLOWED_DOMAINS (ex. acme.com,acme.fr), OIDC_TEAM, OIDC_ROLE
import crypto from 'node:crypto';
import { fetchRetry } from './net.js';
import { serverSecret } from './store.js';
import { UserError } from './errors.js';

export const ssoEnabled = () => !!(process.env.OIDC_ISSUER && process.env.OIDC_CLIENT_ID && process.env.OIDC_CLIENT_SECRET && process.env.PUBLIC_URL);
export const ssoName = () => process.env.OIDC_NAME || 'SSO entreprise';
const redirectUri = () => process.env.PUBLIC_URL.replace(/\/$/, '') + '/api/auth/sso/callback';
const b64u = b => Buffer.from(b).toString('base64url');

let disco = null;
async function discovery() {
  if (disco && Date.now() - disco.at < 3600_000) return disco.v;
  const iss = process.env.OIDC_ISSUER.replace(/\/$/, '');
  const r = await fetchRetry(`${iss}/.well-known/openid-configuration`, {}, { tries: 2, timeout: 8000 });
  if (!r.ok) throw new UserError('Fournisseur SSO injoignable.', 502);
  const v = await r.json();
  if (v.issuer.replace(/\/$/, '') !== iss) throw new UserError('Configuration SSO incohérente (émetteur).', 502);
  disco = { v, at: Date.now() };
  return v;
}
let jwks = null;
async function keyFor(kid, force = false) {
  if (!jwks || force || Date.now() - jwks.at > 3600_000) { const r = await fetchRetry((await discovery()).jwks_uri, {}, { tries: 2, timeout: 8000 }); jwks = { keys: (await r.json()).keys || [], at: Date.now() }; }
  const k = jwks.keys.find(x => x.kid === kid) || (jwks.keys.length === 1 ? jwks.keys[0] : null);
  if (!k && !force) return keyFor(kid, true);
  if (!k) throw new UserError('Clé de signature SSO inconnue.', 401);
  return crypto.createPublicKey({ key: k, format: 'jwk' });
}

/* Cookie d'état signé (state, nonce, vérificateur PKCE), valable 10 minutes */
const seal = o => { const b = b64u(JSON.stringify(o)); return `${b}.${crypto.createHmac('sha256', serverSecret()).update('sso' + b).digest('base64url')}`; };
const unseal = s => { const [b, m] = String(s || '').split('.'); if (!b || !m) return null; const good = crypto.createHmac('sha256', serverSecret()).update('sso' + b).digest('base64url'); if (m.length !== good.length || !crypto.timingSafeEqual(Buffer.from(m), Buffer.from(good))) return null; const o = JSON.parse(Buffer.from(b, 'base64url')); return o.exp > Date.now() ? o : null; };

export async function ssoStart() {
  const d = await discovery();
  const st = { state: b64u(crypto.randomBytes(16)), nonce: b64u(crypto.randomBytes(16)), verifier: b64u(crypto.randomBytes(32)), exp: Date.now() + 600_000 };
  const url = new URL(d.authorization_endpoint);
  Object.entries({ response_type: 'code', client_id: process.env.OIDC_CLIENT_ID, redirect_uri: redirectUri(), scope: 'openid email profile', state: st.state, nonce: st.nonce,
    code_challenge: b64u(crypto.createHash('sha256').update(st.verifier).digest()), code_challenge_method: 'S256' }).forEach(([k, v]) => url.searchParams.set(k, v));
  return { url: url.href, cookie: `ct_sso=${seal(st)}; Path=/api/auth/sso; HttpOnly; Secure; SameSite=Lax; Max-Age=600` };
}

export async function ssoCallback(query, cookieHeader) {
  const st = unseal(String(cookieHeader || '').split(/;\s*/).find(c => c.startsWith('ct_sso='))?.slice(7));
  if (!st || query.get('state') !== st.state) throw new UserError('Session SSO expirée : recommence la connexion.', 400);
  if (query.get('error')) throw new UserError(`Connexion refusée par le fournisseur : ${String(query.get('error')).slice(0, 80)}`, 401);
  const d = await discovery();
  const r = await fetchRetry(d.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + Buffer.from(`${encodeURIComponent(process.env.OIDC_CLIENT_ID)}:${encodeURIComponent(process.env.OIDC_CLIENT_SECRET)}`).toString('base64') },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: String(query.get('code') || ''), redirect_uri: redirectUri(), code_verifier: st.verifier }) }, { tries: 1, timeout: 10_000 });
  const tok = await r.json().catch(() => ({}));
  if (!r.ok || !tok.id_token) throw new UserError('Le fournisseur SSO n\'a pas délivré d\'identité.', 401);
  const claims = await verifyIdToken(tok.id_token, st.nonce);
  const allowed = (process.env.OIDC_ALLOWED_DOMAINS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  if (allowed.length) {
    const dom = String(claims.email || '').split('@')[1]?.toLowerCase();
    if (!dom || !allowed.includes(dom) || claims.email_verified === false) throw new UserError('Ce compte n\'appartient pas à un domaine autorisé.', 403);
  }
  return { sub: String(claims.sub), email: claims.email || null, name: claims.name || null, issuer: claims.iss };
}

export async function verifyIdToken(jwt, nonce) {
  const [h, p, s] = String(jwt).split('.');
  if (!h || !p || !s) throw new UserError('Jeton d\'identité invalide.', 401);
  const head = JSON.parse(Buffer.from(h, 'base64url')), claims = JSON.parse(Buffer.from(p, 'base64url'));
  const key = await keyFor(head.kid);
  const data = Buffer.from(`${h}.${p}`), sig = Buffer.from(s, 'base64url');
  const algs = { RS256: ['sha256', {}], RS384: ['sha384', {}], RS512: ['sha512', {}], PS256: ['sha256', { padding: crypto.constants.RSA_PKCS1_PSS_PADDING, saltLength: 32 }], ES256: ['sha256', { dsaEncoding: 'ieee-p1363' }], ES384: ['sha384', { dsaEncoding: 'ieee-p1363' }] };
  const a = algs[head.alg];
  if (!a) throw new UserError('Algorithme de signature refusé.', 401); // jamais « none » ni HS*
  if (!crypto.verify(a[0], data, { key, ...a[1] }, sig)) throw new UserError('Signature du jeton d\'identité invalide.', 401);
  const iss = process.env.OIDC_ISSUER.replace(/\/$/, ''), now = Date.now() / 1000;
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (String(claims.iss).replace(/\/$/, '') !== iss) throw new UserError('Émetteur du jeton inattendu.', 401);
  if (!aud.includes(process.env.OIDC_CLIENT_ID)) throw new UserError('Jeton destiné à une autre application.', 401);
  if (!(claims.exp > now - 60) || (claims.iat && claims.iat > now + 300)) throw new UserError('Jeton d\'identité expiré.', 401);
  if (nonce && claims.nonce !== nonce) throw new UserError('Jeton rejoué (nonce différent).', 401);
  return claims;
}
