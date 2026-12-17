// Vérifie la connexion GitHub (OAuth) avec un faux GitHub : état anti-CSRF, échange du code, jeton chiffré, dépôts, déconnexion.
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ct-gh-'));
process.env.GITHUB_CLIENT_ID = 'Iv1.test'; process.env.GITHUB_CLIENT_SECRET = 'secret-test';
const calls = [];
globalThis.fetch = async (url, opts = {}) => {
  calls.push(String(url));
  const j = o => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
  if (String(url).startsWith('https://github.com/login/oauth/access_token')) { const b = JSON.parse(opts.body); return j(b.code === 'good' && b.client_secret === 'secret-test' ? { access_token: 'gho_SECRET123', scope: 'repo,read:user' } : { error: 'bad_verification_code' }); }
  if (String(url) === 'https://api.github.com/user') return j({ id: 4242, login: 'octo', name: 'Octo Cat', avatar_url: 'https://x/a.png' });
  if (String(url).startsWith('https://api.github.com/user/repos')) return j([{ full_name: 'octo/secret-app', private: true, html_url: 'https://github.com/octo/secret-app', default_branch: 'main', language: 'JavaScript', pushed_at: '2026-12-01T00:00:00Z', description: 'x' }]);
  if (String(url).includes('/applications/')) return new Response(null, { status: 204 });
  return new Response('{}', { status: 404 });
};
const G = await import('../lib/githubauth.js');
const A = await import('../lib/accounts.js');
let ok = 0; const t = (name, fn) => Promise.resolve().then(fn).then(() => { ok++; console.log('  ✓', name); });

await t('chiffrement du jeton : aller-retour, illisible sans la clé', () => { const e = G.encryptToken('gho_abc'); assert.equal(G.decryptToken(e), 'gho_abc'); assert.ok(!e.includes('gho_abc')); assert.equal(G.decryptToken(e.slice(0, -2) + 'AA'), ''); });
const st = G.githubStart('https://ct.example');
await t('démarrage : bonne adresse, portée repo, cookie d\'état sécurisé', () => { const u = new URL(st.url); assert.equal(u.host, 'github.com'); assert.equal(u.searchParams.get('redirect_uri'), 'https://ct.example/api/auth/github/callback'); assert.match(u.searchParams.get('scope'), /repo/); assert.match(st.cookie, /HttpOnly; SameSite=Lax; Max-Age=600; Secure/); });
const state = new URL(st.url).searchParams.get('state'), cookie = st.cookie.split(';')[0];
await t('état falsifié refusé', () => assert.rejects(G.githubCallback(new URLSearchParams({ code: 'good', state: 'x.1' }), cookie, 'https://ct.example'), /expirée/));
await t('cookie absent refusé', () => assert.rejects(G.githubCallback(new URLSearchParams({ code: 'good', state }), '', 'https://ct.example'), /expirée/));
await t('code refusé par GitHub', () => assert.rejects(G.githubCallback(new URLSearchParams({ code: 'bad', state }), cookie, 'https://ct.example'), /refusé/));
await t('annulation par l\'utilisateur', () => assert.rejects(G.githubCallback(new URLSearchParams({ error: 'access_denied' }), cookie, 'https://ct.example'), /annulée/));
const info = await G.githubCallback(new URLSearchParams({ code: 'good', state }), cookie, 'https://ct.example');
await t('échange du code : profil lu', () => { assert.equal(info.login, 'octo'); assert.equal(info.token, 'gho_SECRET123'); });
const { update } = await import('../lib/store.js');
await t('sans compte : refusé (il faut d\'abord se connecter)', () => assert.rejects(A.githubConnect(null, info), /Connecte-toi/));
const free = await update('users', {}, all => { all.w_free = { id: 'w_free', kind: 'wallet', address: 'FreeAddr', sv: 0 }; return all.w_free; });
await t('compte gratuit : refusé, GitHub réservé à Pro', () => assert.rejects(A.githubConnect(free, info), /réservée à ClawdTrust Pro/));
const pro0 = await update('users', {}, all => { all.w_pro = { id: 'w_pro', kind: 'wallet', address: 'ProAddr', sv: 0, plan: { until: Date.now() + 30 * 864e5 } }; return all.w_pro; });
const u = await A.githubConnect(pro0, info);
await t('compte Pro : GitHub relié, jeton chiffré sur disque, jamais exposé', () => {
  assert.equal(u.id, 'w_pro'); const disk = fs.readFileSync(path.join(process.env.DATA_DIR, 'users.json'), 'utf8');
  assert.ok(!disk.includes('gho_SECRET123')); assert.equal(A.githubTokenOf(A.users()[u.id]), 'gho_SECRET123');
  assert.deepEqual(A.publicUser(A.users()[u.id]).github, { login: 'octo', avatar: 'https://x/a.png' }); assert.ok(!JSON.stringify(A.publicUser(A.users()[u.id])).includes('enc'));
});
await t('Pro expiré : le jeton n\'est plus utilisé', async () => { await update('users', {}, all => { all.w_pro.plan.until = Date.now() - 1000; return all.w_pro; }); assert.equal(A.githubTokenOf(A.users().w_pro), ''); await update('users', {}, all => { all.w_pro.plan.until = Date.now() + 864e5; return all.w_pro; }); });
await t('liste des dépôts, privés compris', async () => { const r = await G.listRepos('gho_SECRET123'); assert.equal(r[0].full, 'octo/secret-app'); assert.equal(r[0].private, true); });
await t('un GitHub déjà relié ne peut pas être pris par un autre compte Pro', async () => {
  const other = await update('users', {}, all => { all.w_other = { id: 'w_other', kind: 'wallet', sv: 0, plan: { until: Date.now() + 864e5 } }; return all.w_other; });
  await assert.rejects(A.githubConnect(other, info), /déjà relié/);
});
await t('déconnexion : jeton supprimé, le compte portefeuille reste connecté', async () => { const r = await A.githubDisconnect(A.users().w_pro); assert.equal(r.tok, 'gho_SECRET123'); assert.equal(r.loggedOut, false); assert.equal(A.users().w_pro.github, undefined); });
console.log(`\n${ok} vérifications GitHub réussies.`);
