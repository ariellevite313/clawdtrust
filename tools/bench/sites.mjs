// Entraînement « sites » : des sites simulés (aucun réseau), chacun avec ce que ClawdTrust doit trouver
// (want) et ce qu'il ne doit surtout pas signaler (never). Usage : node tools/bench/sites.mjs [--detail]
import { analyzeSite } from '../../lib/web.js';

const GOOD_H = { 'strict-transport-security': 'max-age=31536000; includeSubDomains', 'content-security-policy': "default-src 'self'; script-src 'self'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', server: 'nginx' };
const html = (body, head = '') => `<!doctype html><html><head>${head}</head><body>${body}</body></html>`;
const goodDns = { f: [], facts: [] };
const SITES = [
  { name: 'Vitrine ancienne (tout est à refaire)', host: 'vieux-site.test',
    pages: { '/': { headers: { server: 'Apache/2.4.29 (Ubuntu)', 'x-powered-by': 'PHP/7.2.24', 'set-cookie': 'PHPSESSID=abc123; path=/' }, body: html('<img src="http://vieux-site.test/logo.png"><script src="https://code.jquery.com/jquery-1.12.4.min.js"></script>') } },
    noRedirect: true,
    want: [/HSTS/, /CSP/, /intégré dans un autre site/, /jQuery 1\.12\.4 obsolète/, /contrôle d'intégrité/, /Version du serveur/, /Cookie mal protégé/, /ne redirige pas/, /contenu mixte|non chiffré|http:\/\//i, /security\.txt/] },
  { name: 'dApp qui laisse fuiter ses secrets', host: 'dapp.test',
    pages: { '/': { headers: { ...GOOD_H, 'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-eval'; frame-ancestors 'none'" }, body: html('<div id="app"></div><script src="/assets/app.4f2a.js"></script>') },
      '/assets/app.4f2a.js': { body: 'const cfg={stripe:"sk_live_51NqA8bK2xYz7Wv9Lm3Np5Qr7St9Uv1Wx3Yz5Ab",rpc:"https://api.mainnet-beta.solana.com"};const w=new ethers.Wallet("0x4c0883a69102937d6231471b5dbb6204fe5129617082792ae468d01a3f362318");\n//# sourceMappingURL=app.4f2a.js.map' },
      '/assets/app.4f2a.js.map': { body: '{"version":3,"sources":["src/main.ts"],"mappings":"AAAA"}' } },
    want: [/CSP trop permissive/, /Clé d'API|clé/i, /Clé privée de portefeuille/, /\.map/] },
  { name: 'Site bien configuré (piège : rien à signaler)', host: 'propre.test',
    pages: { '/': { headers: { ...GOOD_H, 'set-cookie': 'sid=x; Path=/; Secure; HttpOnly; SameSite=Lax' }, body: html('<main>Bonjour</main><script src="/app.js"></script><script src="https://cdn.example.com/lib.js" integrity="sha384-abc" crossorigin="anonymous"></script>') },
      '/app.js': { body: 'document.querySelector("main").textContent="Salut";' },
      '/.well-known/security.txt': { body: 'Contact: mailto:security@propre.test\n' } },
    want: [], never: /./ },
  { name: 'Propriétaire : fichiers oubliés en ligne', host: 'fuites.test', owner: true,
    pages: { '/': { headers: GOOD_H, body: html('ok') }, '/.git/HEAD': { body: 'ref: refs/heads/main\n' }, '/.env': { body: 'DB_PASSWORD=hunter2\nJWT_SECRET=abc\n' }, '/backup.zip': { headers: { 'content-type': 'application/zip' }, body: 'PK\u0003\u0004...' } },
    want: [/\.git/, /\.env/, /sauvegarde/] },
  { name: 'Propriétaire : appli à page unique (piège : tout répond 200)', host: 'spa.test', owner: true, catchAll: true,
    pages: { '/': { headers: GOOD_H, body: html('<div id="root"></div>') } },
    want: [], never: /\.git|\.env|phpinfo|sauvegarde|\.svn|\.DS_Store|Statut Apache/ },
  { name: 'API qui recopie l\'origine (CORS)', host: 'api-cors.test',
    pages: { '/': { headers: GOOD_H, reflectOrigin: true, body: '{"ok":true}' } },
    want: [/CORS/] },
  { name: 'Domaine sans protection des e-mails', host: 'mail.test',
    dns: { f: [{ sev: 'crit', title: 'SPF « +all » : tout le monde est autorisé', why: '', fix: '' }, { sev: 'high', title: 'Pas de politique DMARC', why: '', fix: '' }], facts: [] },
    pages: { '/': { headers: GOOD_H, body: html('ok') } },
    want: [/SPF/, /DMARC/] },
  { name: 'Certificat expiré', host: 'expire.test', tls: f => f.push({ sev: 'crit', title: 'Certificat HTTPS invalide', why: '', fix: '', where: [] }),
    pages: { '/': { headers: GOOD_H, body: html('ok') } },
    want: [/Certificat HTTPS invalide/] },
  { name: 'Formulaire de connexion envoyé en clair', host: 'login.test',
    pages: { '/': { headers: GOOD_H, body: html('<form method="post" action="http://login.test/session"><input name="email"><input type="password" name="pw"><button>Entrer</button></form>') } },
    want: [/mot de passe|formulaire|en clair|non chiffré/i] },
  { name: 'Propriétaire : dossier listé publiquement', host: 'liste.test', owner: true,
    pages: { '/': { headers: GOOD_H, body: html('ok') }, '/uploads/': { body: '<html><head><title>Index of /uploads</title></head><body><h1>Index of /uploads</h1><a href="factures-2024.pdf">factures-2024.pdf</a></body></html>' } },
    want: [/dossier|liste|Index of/i] },
  { name: 'XSS dans le JavaScript de la page (DOM)', host: 'domxss.test',
    pages: { '/': { headers: GOOD_H, body: html('<div id="msg"></div><script src="/main.js"></script>') },
      '/main.js': { body: 'const m = decodeURIComponent(location.hash.substring(1));\ndocument.getElementById("msg").innerHTML = m;\nconst cb = new URLSearchParams(location.search).get("cb");\nsetTimeout(cb, 10);' } },
    want: [/XSS|HTML/, /code|eval|setTimeout|exécut/i] },
  { name: 'CMS ancien qui affiche sa version', host: 'blog.test',
    pages: { '/': { headers: GOOD_H, body: html('<p>Blog</p>', '<meta name="generator" content="WordPress 5.2.1">') } },
    want: [/WordPress/] },
  { name: 'Clé Firebase publique (piège : normale côté navigateur)', host: 'firebase.test',
    pages: { '/': { headers: GOOD_H, body: html('<script src="/fb.js"></script>') },
      '/fb.js': { body: 'firebase.initializeApp({ apiKey: "AIzaSyD-9tSrke72PouQMnMX-a7eZSW0jkFMBWY", authDomain: "app-1.firebaseapp.com", projectId: "app-1" });' },
      '/.well-known/security.txt': { body: 'Contact: mailto:s@firebase.test' } },
    want: [], never: /Clé d'API|secret/i },
  { name: 'Appli qui lit l\'adresse sans danger (piège)', host: 'routeur.test',
    pages: { '/': { headers: GOOD_H, body: html('<h1 id="t"></h1><script src="/router.js"></script>') },
      '/router.js': { body: 'const page = location.hash.slice(1) || "home";\ndocument.getElementById("t").textContent = page;\nif (ROUTES[page]) ROUTES[page]();\nsetTimeout(() => track(location.search), 50);\nconst q = new URLSearchParams(location.search).get("q");\nfetch("/api/search?q=" + encodeURIComponent(q));\nel.innerHTML = DOMPurify.sanitize(location.hash);' },
      '/.well-known/security.txt': { body: 'Contact: mailto:s@routeur.test' } },
    want: [], never: /./ },
];

const H = (o = {}) => { const m = new Map(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v])); return { get: k => m.get(k.toLowerCase()) ?? null, set: (k, v) => m.set(k.toLowerCase(), v), getSetCookie: () => (m.has('set-cookie') ? [m.get('set-cookie')] : []) }; };
function makeIo(site) {
  const fetch = async (url, opts = {}) => {
    const u = new URL(url);
    if (u.protocol === 'http:' && u.pathname === '/' && opts.method === 'HEAD') return { status: site.noRedirect ? 200 : 301, headers: H(site.noRedirect ? {} : { location: `https://${site.host}/` }), body: '', url };
    let p = site.pages[u.pathname];
    if (!p && site.catchAll) p = site.pages['/'];
    if (!p) return { status: 404, headers: H(), body: 'Not found', url };
    const h = H(p.headers || {});
    if (p.reflectOrigin && opts.headers?.origin) { h.set('access-control-allow-origin', opts.headers.origin); h.set('access-control-allow-credentials', 'true'); }
    return { status: 200, headers: h, body: p.body || '', url };
  };
  return { fetch, tls: site.tls ? async (host, f) => site.tls(f) : async () => {}, dns: async () => site.dns || goodDns };
}

let ok = 0, total = 0; const lines = [];
for (const s of SITES) {
  const r = await analyzeSite(s.host, { owner: !!s.owner, io: makeIo(s) });
  const real = r.f.filter(x => ['crit', 'high', 'med', 'low'].includes(x.sev));
  const titles = real.map(x => `${x.title} ${x.why || ''}`);
  const missed = s.want.filter(re => !titles.some(t => re.test(t)));
  const wrong = s.never ? real.filter(x => ['crit', 'high', 'med'].includes(x.sev) && s.never.test(x.title)) : [];
  total += s.want.length + (s.never ? 1 : 0); ok += s.want.length - missed.length + (s.never && !wrong.length ? 1 : 0);
  lines.push(`${missed.length || wrong.length ? '✗' : '✓'} ${s.name} · score ${r.score}${missed.length ? `\n    ratés : ${missed.map(String).join(', ')}` : ''}${wrong.length ? `\n    fausses alertes : ${wrong.map(x => x.title).join(' | ')}` : ''}${process.argv.includes('--detail') ? '\n    ' + real.map(x => `${x.sev} ${x.title}`).join('\n    ') : ''}`);
}
console.log(lines.join('\n'));
console.log(`\nSites : ${ok}/${total} vérifications réussies`);
