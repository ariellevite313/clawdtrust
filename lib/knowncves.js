// Base locale des failles célèbres : fonctionne même sans accès à OSV.dev.
// Versions vérifiées sur NVD / avis des éditeurs. En ligne, OSV.dev reste la source complète.
import { F } from './report.js';
import { cmpVer } from './deps.js';

// [écosystème, paquet, plage vulnérable [min inclus, max exclu], CVE, surnom, gravité, explication, version corrigée]
export const KNOWN = [
  ['Maven', 'org.apache.logging.log4j:log4j-core', ['2.0', '2.17.1'], 'CVE-2021-44228 (+ 45046, 45105, 44832)', 'Log4Shell', 'crit', 'Un simple texte journalisé (pseudo, message de chat, en-tête User-Agent) suffit à faire exécuter du code sur le serveur. Exploitée massivement dès décembre 2021, y compris sur des serveurs Minecraft via le chat.', '2.17.1'],
  ['Maven', 'org.springframework:spring-webmvc', ['5.3.0', '5.3.18'], 'CVE-2022-22965', 'Spring4Shell', 'crit', 'Le « data binding » de Spring permet d\'écrire un fichier sur le serveur et d\'exécuter du code (Spring MVC sur JDK 9+ et Tomcat).', '5.3.18'],
  ['Maven', 'org.springframework:spring-webmvc', ['0', '5.2.20'], 'CVE-2022-22965', 'Spring4Shell', 'crit', 'Le « data binding » de Spring permet d\'écrire un fichier sur le serveur et d\'exécuter du code (Spring MVC sur JDK 9+ et Tomcat).', '5.2.20'],
  ['Maven', 'org.springframework:spring-beans', ['5.3.0', '5.3.18'], 'CVE-2022-22965', 'Spring4Shell', 'crit', 'Le « data binding » de Spring permet d\'exécuter du code à distance.', '5.3.18'],
  ['Maven', 'org.apache.struts:struts2-core', ['2.3.5', '2.3.32'], 'CVE-2017-5638', 'faille d\'Equifax', 'crit', 'Un en-tête Content-Type piégé exécute du code sur le serveur. C\'est la faille qui a servi au vol des données de 147 millions de personnes chez Equifax en 2017.', '2.3.32'],
  ['Maven', 'org.apache.struts:struts2-core', ['2.5', '2.5.10.1'], 'CVE-2017-5638', 'faille d\'Equifax', 'crit', 'Un en-tête Content-Type piégé exécute du code sur le serveur (faille Equifax 2017).', '2.5.10.1'],
  ['npm', 'lodash', ['0', '4.17.21'], 'CVE-2021-23337, CVE-2020-8203, CVE-2019-10744', 'pollution de prototype lodash', 'high', 'Fusionner un objet envoyé par l\'utilisateur (merge, defaultsDeep, set) permet de modifier le prototype de tous les objets, et parfois d\'exécuter du code (template).', '4.17.21'],
  ['npm', 'node-serialize', ['0', '999'], 'CVE-2017-5941', 'node-serialize RCE', 'crit', 'unserialize() exécute les fonctions contenues dans les données : un cookie piégé suffit à prendre le contrôle du serveur. Aucune version corrigée n\'existe.', 'aucune : remplacer par JSON.parse'],
  ['npm', 'minimist', ['0', '1.2.6'], 'CVE-2021-44906', 'pollution de prototype minimist', 'high', 'Des arguments piégés modifient le prototype des objets.', '1.2.6'],
  ['npm', 'jsonwebtoken', ['0', '9.0.0'], 'CVE-2022-23540, CVE-2022-23541, CVE-2022-23539', 'jsonwebtoken < 9', 'high', 'Les versions 8.x acceptent par défaut des jetons non signés (algorithme none) ou des combinaisons de clés dangereuses : contournement de l\'authentification.', '9.0.0'],
  ['npm', 'axios', ['0.8.1', '1.6.0'], 'CVE-2023-45857', 'fuite du jeton XSRF axios', 'med', 'Le jeton anti-CSRF est envoyé à n\'importe quel serveur tiers appelé par l\'application.', '1.6.0'],
  ['npm', 'express', ['0', '4.20.0'], 'CVE-2024-43796', 'XSS via res.redirect', 'med', 'res.redirect() avec une valeur venant de l\'utilisateur peut exécuter du script, même après nettoyage.', '4.20.0'],
  ['npm', 'path-to-regexp', ['0', '0.1.12'], 'CVE-2024-45296, CVE-2024-52798', 'ReDoS du routeur Express', 'med', 'Certaines routes génèrent une expression régulière qui bloque le serveur sur une requête piégée.', '0.1.12'],
  ['npm', 'ws', ['8.0.0', '8.17.1'], 'CVE-2024-37890', 'déni de service ws', 'med', 'Une requête avec beaucoup d\'en-têtes fait planter le serveur WebSocket.', '8.17.1'],
  ['PyPI', 'pyyaml', ['0', '5.4'], 'CVE-2020-14343, CVE-2020-1747', 'PyYAML RCE', 'crit', 'yaml.load / full_load sur des données externes exécute du code Python.', '5.4'],
  ['PyPI', 'requests', ['0', '2.31.0'], 'CVE-2023-32681', 'fuite d\'identifiants de proxy', 'med', 'Les identifiants du proxy peuvent être envoyés au serveur de destination lors d\'une redirection.', '2.31.0'],
];

export function knownVulns(deps) {
  const out = [];
  for (const d of deps) {
    if (!d.exact) continue; // une plage (^1.0.0) installe souvent une version déjà corrigée : OSV en ligne tranche
    const name = d.name.toLowerCase();
    for (const [eco, pkg, [min, max], cve, nick, sev, why, fixed] of KNOWN) {
      if (eco !== d.ecosystem || pkg !== name) continue;
      if (cmpVer(d.version, min) < 0 || cmpVer(d.version, max) >= 0) continue;
      out.push(Object.assign(F(sev, `${pkg.split(':').pop()} ${d.version} : ${nick} (${cve.split(/[ ,]/)[0]})`, `${why} Références : ${cve}.`, fixed.startsWith('aucune') ? `Supprimer cette bibliothèque (${fixed}).` : `Mettre à jour vers ${fixed} ou plus récent.`, [d.from || 'dépendances']), { rule: `Faille célèbre : ${nick}`, cve: cve.split(/[ ,]/)[0], pkg: name }));
    }
  }
  // une seule alerte par paquet et par CVE
  return [...new Map(out.map(f => [`${f.pkg}|${f.cve}`, f])).values()];
}
