// Vérifications complémentaires des sites d'entreprise :
// sécurité du domaine et des emails, bibliothèques JS obsolètes, contenu mixte.
import dnsP from 'node:dns/promises';
import { F } from './report.js';
import { cmpVer } from './deps.js';

// Suffixes à deux niveaux courants (sinon on garde les deux derniers labels)
const SLD = /\.(co|com|org|net|gov|edu|ac|or|ne|go)\.[a-z]{2}$/i;
export function rootDomain(host) {
  const parts = host.toLowerCase().replace(/\.$/, '').split('.');
  return parts.slice(SLD.test(host) ? -3 : -2).join('.');
}

/** SPF, DMARC, CAA, MX. resolver injectable pour les tests. */
export async function emailDns(host, r = dnsP) {
  const domain = rootDomain(host), f = [], facts = [['Domaine', domain]];
  const txt = async n => (await r.resolveTxt(n).catch(() => [])).map(x => x.join(''));
  const [root, dmarcTxt, mx, caa] = await Promise.all([
    txt(domain), txt(`_dmarc.${domain}`),
    r.resolveMx(domain).catch(() => []), r.resolveCaa ? r.resolveCaa(domain).catch(() => []) : [],
  ]);
  const spf = root.filter(t => /^v=spf1/i.test(t));
  const dmarc = dmarcTxt.find(t => /^v=DMARC1/i.test(t));
  const sendsMail = mx.length > 0;
  facts.push(['Serveurs email (MX)', sendsMail ? String(mx.length) : 'aucun']);

  if (!spf.length) f.push(F(sendsMail ? 'high' : 'med', 'Pas d\'enregistrement SPF', 'N\'importe qui peut envoyer des emails en se faisant passer pour l\'entreprise (fausses factures, phishing de clients).', sendsMail ? 'Ajouter un enregistrement TXT « v=spf1 include:<ton fournisseur> -all ».' : 'Domaine sans email : ajouter « v=spf1 -all » pour interdire tout envoi.'));
  else if (spf.length > 1) f.push(F('med', 'Plusieurs enregistrements SPF', 'Avec deux SPF, les serveurs de réception considèrent la configuration invalide.', 'Fusionner en un seul enregistrement v=spf1.'));
  else if (/\+all\b/i.test(spf[0])) f.push(F('crit', 'SPF « +all » : tout le monde est autorisé', 'Cette règle autorise n\'importe quel serveur à envoyer au nom de l\'entreprise.', 'Remplacer +all par -all (ou ~all).'));
  else if (/\?all\b/i.test(spf[0]) || !/[-~]all\b/i.test(spf[0])) f.push(F('med', 'SPF trop permissif', 'La règle finale ne rejette pas les expéditeurs non autorisés.', 'Terminer l\'enregistrement SPF par -all.'));
  else f.push(F('ok', 'SPF configuré', spf[0].slice(0, 120), 'Rien à faire.'));

  if (!dmarc) f.push(F('high', 'Pas de politique DMARC', 'Sans DMARC, les faux emails au nom de l\'entreprise arrivent souvent en boîte de réception, et tu n\'en es jamais informé.', 'Ajouter un TXT sur _dmarc.' + domain + ' : « v=DMARC1; p=quarantine; rua=mailto:dmarc@' + domain + ' », puis passer à p=reject.'));
  else {
    const p = (dmarc.match(/;\s*p=(\w+)/i) || [])[1]?.toLowerCase();
    facts.push(['DMARC', p || '?']);
    if (p === 'none') f.push(F('med', 'DMARC en mode observation (p=none)', 'Les faux emails sont signalés mais pas bloqués.', 'Passer à p=quarantine puis p=reject après quelques semaines de rapports.'));
    else f.push(F('ok', `DMARC actif (p=${p})`, 'Les emails usurpant le domaine sont bloqués ou mis en quarantaine.', 'Rien à faire.'));
  }
  if (r.resolveCaa) {
    if (!caa.length) f.push(F('low', 'Pas d\'enregistrement CAA', 'N\'importe quelle autorité peut délivrer un certificat HTTPS pour ce domaine.', `Ajouter un CAA limitant les émetteurs, par exemple : ${domain} CAA 0 issue "letsencrypt.org".`));
    else facts.push(['CAA', caa.map(c => c.issue || c.issuewild).filter(Boolean).join(', ') || 'présent']);
  }
  return { f, facts };
}

// Bibliothèques JS avec failles connues sous une certaine version
const LIBS = [
  { name: 'jQuery', re: [/jquery[.-](\d+\.\d+\.\d+)(\.min)?\.js/i, /jQuery (?:JavaScript Library )?v(\d+\.\d+\.\d+)/], below: '3.5.0', why: 'failles XSS connues (CVE-2020-11022/11023)' },
  { name: 'Bootstrap', re: [/bootstrap[.-](\d+\.\d+\.\d+)(\.min)?\.js/i, /Bootstrap v(\d+\.\d+\.\d+)/], below: '3.4.1', why: 'failles XSS connues (CVE-2019-8331)' },
  { name: 'AngularJS', re: [/angular[.-](1\.\d+\.\d+)(\.min)?\.js/i, /AngularJS v(1\.\d+\.\d+)/], below: '9.0.0', why: 'AngularJS 1.x n\'est plus maintenu depuis 2022 et contient des failles non corrigées' },
  { name: 'Lodash', re: [/lodash[.-](\d+\.\d+\.\d+)(\.min)?\.js/i, /lodash (?:lodash\.com\/license \| )?(?:Underscore\.js )?(\d+\.\d+\.\d+)/i], below: '4.17.21', why: 'pollution de prototype et injection de commande (CVE-2021-23337)' },
  { name: 'Moment.js', re: [/moment[.-](\d+\.\d+\.\d+)(\.min)?\.js/i, /\/\/! moment\.js\s*\n\/\/! version : (\d+\.\d+\.\d+)/], below: '2.29.4', why: 'blocage par expression régulière (CVE-2022-31129)' },
  { name: 'Vue.js 2', re: [/vue@(2\.\d+\.\d+)/i, /Vue\.js v(2\.\d+\.\d+)/], below: '9.0.0', why: 'Vue 2 n\'est plus maintenu depuis fin 2023' },
];

/** sources : [{ url, body }] */
export function outdatedLibs(sources) {
  const found = new Map();
  for (const { url, body } of sources) for (const lib of LIBS) for (const re of lib.re) {
    const m = String(url).match(re) || String(body || '').slice(0, 4000).match(re);
    if (m && !found.has(lib.name) && cmpVer(m[1], lib.below) < 0) found.set(lib.name, { lib, version: m[1], url });
  }
  return [...found.values()].map(({ lib, version, url }) => F('high', `${lib.name} ${version} obsolète`, `Cette version a des ${lib.why}.`, lib.below === '9.0.0' ? `Migrer vers une version maintenue de ${lib.name.replace(/ \d$/, '')}.` : `Mettre à jour vers ${lib.below} ou plus récent.`, [url]));
}

/** Ressources chargées en http sur une page https. */
export function mixedContent(html, pageUrl) {
  if (!pageUrl.startsWith('https://')) return null;
  const list = [...String(html).matchAll(/<(script|iframe|img|link|form|audio|video|source)\b[^>]*\b(src|href|action)\s*=\s*["'](http:\/\/[^"']+)["']/gi)]
    .filter(m => !(m[1].toLowerCase() === 'link' && !/stylesheet/i.test(m[0])))
    .map(m => m[3]);
  if (!list.length) return null;
  const active = list.some(u => /\.js(\?|$)/i.test(u)) || /<(script|iframe|form)\b[^>]*http:\/\//i.test(html);
  return F(active ? 'high' : 'low', 'Contenu chargé en http sur une page https', active ? 'Un script, un formulaire ou une iframe passe en clair : il peut être modifié pour voler les données saisies.' : 'Des images ou médias passent en clair (risque faible).', 'Charger toutes les ressources en https.', [...new Set(list)].slice(0, 10));
}
