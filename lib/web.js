// Analyse passive d'un site web2 ou d'une dApp web3 : en-têtes, HTTPS, certificat,
// échange de clés post-quantique, scripts tiers et contenu des scripts du site.
import tls from 'node:tls';
import net from 'node:net';
import { F, finalize } from './report.js';
import { safeFetch as realFetch, parseUrl, pool, makeLookup, budget } from './net.js';

const lookup = makeLookup();
import { scanText, hitsToFindings } from './rules.js';
import { analyzeTaint } from './taint.js';
import { evalCors } from './api.js';
import { emailDns as realDns, outdatedLibs, mixedContent } from './webextra.js';

function headerChecks(h, f) {
  const hsts = h.get('strict-transport-security');
  if (!hsts) f.push(F('high', 'HTTPS non imposé (HSTS absent)', 'Sur un Wi-Fi piégé, un attaquant peut forcer une connexion non chiffrée et modifier la page, par exemple remplacer une adresse de paiement.', 'Ajouter : Strict-Transport-Security: max-age=31536000; includeSubDomains'));
  const csp = h.get('content-security-policy');
  if (!csp) f.push(F('high', 'Pas de politique de contenu (CSP)', 'Sans CSP, un script injecté peut s\'exécuter : sur une dApp, il peut proposer une fausse transaction à signer.', 'Définir une Content-Security-Policy qui n\'autorise que les domaines de scripts nécessaires.'));
  else if (/unsafe-eval|'unsafe-inline'|script-src[^;]*\*(\s|;|$)|default-src[^;]*\*(\s|;|$)/.test(csp)) f.push(F('med', 'CSP trop permissive', 'unsafe-inline, unsafe-eval ou * affaiblissent fortement la protection.', 'Retirer ces valeurs et utiliser des nonces ou des hash pour les scripts.'));
  else f.push(F('ok', 'Politique de contenu (CSP) présente', 'Les scripts autorisés sont limités.', 'Rien à faire.'));
  if (!h.get('x-frame-options') && !/frame-ancestors/.test(csp || '')) f.push(F('med', 'Le site peut être intégré dans un autre site', 'Risque de clickjacking : un faux site affiche le vrai en transparence pour faire cliquer, par exemple sur « Connecter le portefeuille ».', 'Ajouter frame-ancestors \'none\' dans la CSP, ou X-Frame-Options: DENY.'));
  if (!/nosniff/i.test(h.get('x-content-type-options') || '')) f.push(F('low', 'X-Content-Type-Options absent', 'Le navigateur peut mal interpréter certains fichiers.', 'Ajouter : X-Content-Type-Options: nosniff'));
  if (!h.get('referrer-policy')) f.push(F('low', 'Referrer-Policy absente', 'Les adresses de pages peuvent fuiter vers des sites tiers.', 'Ajouter : Referrer-Policy: strict-origin-when-cross-origin'));
  const leak = `${h.get('server') || ''} ${h.get('x-powered-by') || ''}`.trim();
  if (/\d/.test(leak)) f.push(F('low', 'Version du serveur affichée', `« ${leak} » indique aux attaquants quelles failles connues essayer.`, 'Masquer la version dans la configuration du serveur.'));
  for (const c of (h.getSetCookie?.() || [])) {
    if (!/;\s*secure/i.test(c) || !/;\s*httponly/i.test(c)) f.push(F('med', 'Cookie mal protégé', `Le cookie « ${c.split('=')[0].trim()} » n'a pas Secure et HttpOnly : il peut être volé par un script ou sur un réseau non chiffré.`, 'Ajouter Secure; HttpOnly; SameSite=Lax à ce cookie.'));
  }
}

/** Connexion TLS : certificat + test d'un échange de clés hybride post-quantique. */
function tlsProbe(host, ecdhCurve) {
  return new Promise(resolve => {
    let s;
    try {
      s = tls.connect({ host, port: 443, servername: net.isIP(host) ? undefined : host, lookup, rejectUnauthorized: false /* clawdtrust-ignore : on inspecte volontairement les certificats invalides */, ...(ecdhCurve ? { ecdhCurve } : {}), timeout: 8000 }, () => {
        const authorized = s.authorized, authErr = s.authorizationError;
        const c = s.getPeerCertificate();
        resolve({ ok: true, authorized, authErr, proto: s.getProtocol(), validTo: c?.valid_to, issuer: c?.issuer?.O || c?.issuer?.CN });
        s.end();
      });
    } catch (e) { return resolve({ ok: false, unsupported: true, error: e.message }); }
    s.on('error', e => resolve({ ok: false, error: e.message }));
    s.on('timeout', () => { s.destroy(); resolve({ ok: false, error: 'timeout' }); });
  });
}

async function realTls(host, f, facts) {
  const t = await tlsProbe(host);
  if (!t.ok) { f.push(F('high', 'Connexion HTTPS impossible', `Échec TLS : ${t.error}.`, 'Installer un certificat valide (Let\'s Encrypt est gratuit).')); return; }
  facts.push(['TLS', t.proto], ['Certificat émis par', t.issuer || 'non indiqué']);
  if (!t.authorized) f.push(F('crit', 'Certificat HTTPS invalide', `Les navigateurs affichent une alerte (${t.authErr || 'certificat non reconnu'}). Les visiteurs peuvent être interceptés.`, 'Installer un certificat valide pour ce nom de domaine (Let\'s Encrypt est gratuit).'));
  if (t.proto && !/TLSv1\.3/.test(t.proto)) f.push(F('med', `Version TLS ancienne (${t.proto})`, 'TLS 1.3 est plus rapide, plus sûr et nécessaire pour l\'échange de clés post-quantique.', 'Activer TLS 1.3 sur le serveur ou le CDN.'));
  if (t.validTo) {
    const days = Math.round((new Date(t.validTo) - Date.now()) / 864e5);
    facts.push(['Certificat expire dans', `${days} jours`]);
    if (days < 14) f.push(F('med', 'Certificat bientôt expiré', `Il expire dans ${days} jours : le site affichera alors une alerte de sécurité.`, 'Activer le renouvellement automatique du certificat.'));
  }
  const pq = await tlsProbe(host, 'X25519MLKEM768');
  if (pq.unsupported || /unsupported|unknown|invalid.*curve|ECDH/i.test(pq.error || '')) {
    f.push(F('info', 'Test post-quantique indisponible sur ce serveur', 'La version de Node.js du serveur ClawdTrust ne gère pas encore ML-KEM.', 'Déployer ClawdTrust avec Node.js 24 ou plus récent.'));
  } else if (pq.ok) {
    f.push(F('ok', 'Échange de clés post-quantique accepté', 'Le site accepte X25519 + ML-KEM : les échanges enregistrés aujourd\'hui ne pourront pas être déchiffrés par un futur ordinateur quantique.', 'Rien à faire.'));
    facts.push(['Échange post-quantique', 'oui (X25519MLKEM768)']);
  } else {
    f.push(F('pq', 'Pas d\'échange de clés post-quantique', 'Le trafic chiffré peut être enregistré aujourd\'hui puis déchiffré plus tard par un ordinateur quantique (« récolter maintenant, déchiffrer plus tard »).', 'Activer l\'échange hybride X25519MLKEM768 (OpenSSL 3.5+, ou option de votre CDN comme Cloudflare).'));
    facts.push(['Échange post-quantique', 'non']);
  }
}

// io : uniquement pour l'entraînement et les tests (sites simulés). En production, le vrai réseau est utilisé.
export async function analyzeSite(input, { owner = false, io = null } = {}) {
  const safeFetch = io?.fetch || realFetch, tlsChecks = io?.tls || realTls, emailDns = io?.dns || realDns;
  const u = parseUrl(input);
  const time = budget(34_000);
  const f = [], facts = [['Site', u.hostname]];

  let page, httpsOk = true;
  try { page = await safeFetch(`https://${u.host}${u.pathname}${u.search}`, { headers: { origin: 'https://evil.clawdtrust-test.com' } }); }
  catch (e) {
    // Certificat invalide ou HTTPS absent : on essaie quand même de lire le site en http pour le rapport.
    if (e?.code === 'EPRIVATE' || e?.name === 'UserError') throw e;
    page = await safeFetch(`http://${u.host}${u.pathname}${u.search}`, { headers: { origin: 'https://evil.clawdtrust-test.com' } });
    httpsOk = false;
    f.push(F('crit', 'Le site ne fonctionne pas en HTTPS', 'Tout ce qui est échangé (mots de passe, adresses de paiement) circule en clair et peut être modifié.', 'Activer HTTPS avec un certificat gratuit Let\'s Encrypt, puis rediriger tout le trafic http vers https.'));
  }
  facts.push(['Statut HTTP', String(page.status)]);
  headerChecks(page.headers, f);
  const cors = evalCors(page.headers.get);
  if (cors && cors.sev !== 'ok' && cors.sev !== 'low') f.push(cors);

  // Domaine et emails (SPF, DMARC, CAA) : en parallèle du reste
  const dnsJob = net.isIP(u.hostname.replace(/^\[|\]$/g, '')) ? Promise.resolve(null) : emailDns(u.hostname).catch(() => null);

  // Redirection http -> https
  try {
    const plain = await safeFetch(`http://${u.host}/`, { follow: false, method: 'HEAD', timeout: 6000 });
    const loc = plain.headers.get('location') || '';
    if (!(plain.status >= 300 && plain.status < 400 && loc.startsWith('https://'))) f.push(F('med', 'La version http:// ne redirige pas vers https://', 'Un visiteur qui tape l\'adresse sans https reste sur une connexion non chiffrée.', 'Rediriger tout le trafic http vers https (code 301).'));
  } catch { /* port 80 fermé : acceptable */ }

  if (httpsOk) await tlsChecks(u.hostname, f, facts);

  // Scripts de la page
  const html = page.body || '';
  const scripts = [...html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)].map(m => { try { return { tag: m[0], src: new URL(m[1], page.url).href }; } catch { return null; } }).filter(s => s && /^https?:/.test(s.src));
  const third = scripts.filter(s => new URL(s.src).hostname !== new URL(page.url).hostname);
  const noSri = third.filter(s => !/\bintegrity\s*=/.test(s.tag));
  facts.push(['Scripts', `${scripts.length} (dont ${third.length} externes)`]);
  if (noSri.length) f.push(F('med', `${noSri.length} script(s) externe(s) sans contrôle d'intégrité`, 'Si le fournisseur de ce script est piraté, le code malveillant s\'exécute sur ce site. Sur une dApp, c\'est ainsi que des drainers ont été injectés.', 'Héberger ces scripts soi-même, ou ajouter l\'attribut integrity (SRI).', noSri.slice(0, 10).map(s => s.src)));

  // Configuration Firebase : la clé « apiKey » est publique par conception (ce sont les règles d'accès qui protègent)
  let firebase = false;
  const pub = t => /initializeApp|firebaseapp\.com|firebaseConfig/.test(t) ? (firebase = true, t.replace(/(apiKey\s*[:=]\s*["'])AIza[0-9A-Za-z_-]{35}(["'])/g, '$1$2')) : t;
  const hits = scanText(pub(html), 'page');
  const own = scripts.filter(s => new URL(s.src).hostname === new URL(page.url).hostname).slice(0, 12);
  const bodies = [], maps = [], domFlows = [];
  await pool(own, 4, async s => {
    const r = await safeFetch(s.src, { maxBytes: 1_500_000, timeout: 8000 });
    bodies.push({ url: s.src, body: r.body });
    scanText(pub(r.body), new URL(s.src).pathname, hits);
    // Suivi de la donnée dans le JavaScript de la page : adresse (#, ?) → HTML ou code (XSS « DOM »)
    if (r.body.length < 400_000) for (const fl of analyzeTaint(r.body, new URL(s.src).pathname.replace(/\.\w+$/, '') + '.js')) domFlows.push(fl);
    const sm = r.body.slice(-500).match(/\/\/# sourceMappingURL=([^\s'"]+\.map)/);
    if (sm && !sm[1].startsWith('data:')) maps.push(new URL(sm[1], s.src).href);
  }, () => time.left() < 14_000);
  // Les règles « quantique » sur du JS de navigateur sont surtout du bruit : on garde le reste.
  const ruleF = hitsToFindings(hits).filter(x => x.sev !== 'pq');
  // un flux suivi remplace l'alerte générique sur la même ligne (« Affichage HTML brut »)
  const flowWhere = new Set(domFlows.flatMap(x => x.where || []));
  f.push(...ruleF.filter(x => !(x.where || []).some(w => flowWhere.has(w))), ...domFlows);
  // Supabase : la clé « anon » est faite pour le navigateur, mais elle ouvre toute table sans RLS
  const sb = [html, ...bodies.map(b => b.body)].map(t => t.match(/https:\/\/([a-z0-9]{20})\.supabase\.co/)).find(Boolean);
  if (sb) f.push(F('med', 'Base Supabase appelée depuis la page', `La page parle directement à la base ${sb[1]}.supabase.co avec sa clé publique. C'est normal, mais chaque table sans « row level security » (RLS) peut alors être lue ou modifiée par n'importe qui : c'est la faille la plus courante des applis faites avec l'IA.`, 'Dans Supabase, vérifier que RLS est activé sur toutes les tables (Table Editor : le badge « RLS disabled » ne doit apparaître nulle part), avec des règles qui limitent chaque utilisateur à ses données.', [sb[0]]));
  if (firebase) f.push(F('info', 'Configuration Firebase publique', 'La clé apiKey de Firebase est faite pour être visible dans le navigateur : ce sont les règles de sécurité Firestore / Storage qui protègent les données.', 'Vérifier que les règles Firestore et Storage n\'autorisent pas la lecture ou l\'écriture à tout le monde.'));
  // CMS qui affiche sa version
  const gen = html.match(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)["']/i)?.[1] || '';
  const wp = gen.match(/WordPress\s+(\d+)\.(\d+)/i), dr = gen.match(/Drupal\s+(\d+)/i), jo = gen.match(/Joomla!?\s+(\d+)(?:\.(\d+))?/i);
  if (wp && (+wp[1] < 6 || (+wp[1] === 6 && +wp[2] < 4))) f.push(F('high', `WordPress ${wp[1]}.${wp[2]} obsolète`, 'Cette version a des failles publiques : des robots testent automatiquement tous les sites WordPress anciens.', 'Mettre à jour WordPress et ses extensions, puis retirer la balise generator.', [gen]));
  else if (dr && +dr[1] < 10) f.push(F('high', `Drupal ${dr[1]} obsolète`, 'Cette version ne reçoit plus de correctifs de sécurité.', 'Passer à une version de Drupal maintenue.', [gen]));
  else if (jo && +jo[1] < 4) f.push(F('high', `Joomla ${jo[1]} obsolète`, 'Cette version ne reçoit plus de correctifs de sécurité.', 'Passer à une version de Joomla maintenue.', [gen]));
  else if (/\d/.test(gen)) f.push(F('low', 'Version du CMS affichée', `La page annonce « ${gen} » : les attaquants savent quelles failles essayer.`, 'Retirer la balise meta generator.', [gen]));
  // Formulaire de mot de passe envoyé sans chiffrement
  const loginHttp = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/gi)].find(m => /type\s*=\s*["']?password/i.test(m[0]) && (/action\s*=\s*["']http:\/\//i.test(m[0]) || !page.url.startsWith('https://')));
  if (loginHttp) f.push(F('crit', 'Mot de passe envoyé sans chiffrement', 'Le formulaire de connexion envoie le mot de passe en clair : sur un Wi-Fi public, n\'importe qui peut le lire.', 'Envoyer le formulaire en https (action="https://…" ou adresse relative) et forcer HTTPS sur tout le site.', [(loginHttp[0].match(/action\s*=\s*["']([^"']+)/i) || [])[1] || page.url]));
  f.push(...outdatedLibs([...bodies, ...third.map(s => ({ url: s.src, body: '' }))]));
  const mixed = mixedContent(html, page.url); if (mixed) f.push(mixed);

  // Fichiers .map publics : ils révèlent le code source original
  const exposedMaps = (await pool(maps.slice(0, 4), 4, async m => {
    const r = await safeFetch(m, { maxBytes: 2000, timeout: 5000 });
    return r.status === 200 && /"(mappings|sources)"/.test(r.body) ? m : null;
  }, () => time.left() < 10_000)).filter(x => typeof x === 'string');
  if (exposedMaps.length) f.push(F('med', 'Code source exposé (fichiers .map)', 'Les fichiers source map permettent de reconstruire le code original, commentaires et chemins internes compris.', 'Ne pas publier les .map en production (ou les réserver à l\'outil de suivi d\'erreurs).', exposedMaps));

  const d = await dnsJob;
  if (d) { f.push(...d.f); facts.push(...d.facts); }

  // security.txt (public, toujours vérifié)
  const sec = await safeFetch(`${new URL(page.url).origin}/.well-known/security.txt`, { maxBytes: 20_000, timeout: 6000 }).catch(() => null);
  if (sec?.status === 200 && /contact:/i.test(sec.body)) f.push(F('ok', 'Contact sécurité publié (security.txt)', 'Les chercheurs savent comment signaler une faille.', 'Rien à faire.'));
  else f.push(F('low', 'Pas de fichier security.txt', 'Les chercheurs ne savent pas comment signaler une faille en privé.', 'Publier /.well-known/security.txt avec une ligne Contact.'));

  // Fichiers exposés : seulement si l'utilisateur déclare être propriétaire du site
  if (owner && time.left() > 8000) {
    const probes = [
      ['/.git/HEAD', b => /^ref: refs\//.test(b), 'Dossier .git accessible', 'Tout le code source et son historique (avec d\'éventuels secrets) peuvent être téléchargés.', 'Bloquer l\'accès à /.git dans la configuration du serveur, et ne pas déployer ce dossier.'],
      ['/.env', b => /^[A-Z0-9_]+=/m.test(b) && !/<html/i.test(b), 'Fichier .env accessible', 'Les mots de passe et clés du serveur sont lisibles par tous.', 'Retirer le fichier du dossier public et changer immédiatement tous les secrets.'],
      ['/phpinfo.php', b => /phpinfo\(\)|PHP Version/i.test(b), 'Page phpinfo accessible', 'Elle révèle la configuration complète du serveur, chemins et variables comprises.', 'Supprimer ce fichier.'],
      ['/server-status', b => /Apache Server Status/i.test(b), 'Statut Apache public', 'Il montre en direct les adresses visitées et les IP des visiteurs.', 'Restreindre /server-status aux adresses internes.'],
      ['/.DS_Store', b => b.startsWith('\u0000\u0000\u0000\u0001Bud1') || /Bud1/.test(b.slice(0, 16)), 'Fichier .DS_Store accessible', 'Il liste les fichiers du dossier, y compris ceux qui ne sont pas liés.', 'Supprimer les .DS_Store du serveur.'],
      ['/wp-config.php.bak', b => /DB_PASSWORD/.test(b), 'Sauvegarde de configuration WordPress', 'Le mot de passe de la base de données est lisible.', 'Supprimer le fichier et changer le mot de passe de la base.'],
      ['/backup.zip', (b, r) => /^PK/.test(b) && /zip|octet/.test(r.headers.get('content-type') || ''), 'Archive de sauvegarde téléchargeable', 'Une sauvegarde complète du site (code, base de données) est accessible à tous.', 'Retirer l\'archive du dossier public.'],
      ['/uploads/', b => /<title>\s*Index of \//i.test(b), 'Dossier listé publiquement', 'N\'importe qui voit la liste des fichiers envoyés (factures, pièces d\'identité, sauvegardes) et peut les télécharger.', 'Désactiver le listage des dossiers (Options -Indexes sur Apache, autoindex off sur Nginx).'],
      ['/backup/', b => /<title>\s*Index of \//i.test(b), 'Dossier listé publiquement', 'N\'importe qui voit la liste des fichiers et peut les télécharger.', 'Désactiver le listage des dossiers.'],
      ['/.svn/entries', b => /^\d+\s*$/m.test(b.slice(0, 10)) || /svn:/.test(b), 'Dossier .svn accessible', 'Le code source peut être reconstruit.', 'Bloquer l\'accès à /.svn.'],
    ];
    const res = await pool(probes, 4, async ([p, test, title, why, fix]) => {
      const r = await safeFetch(`${new URL(page.url).origin}${p}`, { maxBytes: 5000, timeout: 6000, follow: false });
      return r.status === 200 && test(r.body, r) ? F(p === '/.DS_Store' || p === '/server-status' ? 'med' : /\/$/.test(p) ? 'high' : 'crit', title, why, fix, [p]) : null;
    }, () => time.left() < 4_000);
    f.push(...res.filter(x => x && x.sev));
    facts.push(['Fichiers sensibles', `${probes.length} emplacements vérifiés`]);
  }

  return finalize({ kind: 'site', target: page.url, facts, f, sub: 'Analyse passive : aucune attaque n\'est tentée.' });
}
