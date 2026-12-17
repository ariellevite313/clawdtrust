// Base de connaissances : relie chaque constat aux référentiels mondiaux
// (CWE = catalogue des faiblesses logicielles, OWASP = classement des risques web et API).
// Elle permet d'apprendre : chaque constat pointe vers une fiche de référence.

const W = 'OWASP Top 10 (2021)', A = 'OWASP API (2023)';
// [motif sur le titre, CWE, catégorie OWASP]
const KB = [
  [/historique Git/i, 798, `${W} A07 · Identification et authentification`],
  [/clé privée|keypair|clé secrète solana|phrase de récupération/i, 321, `${W} A02 · Défaillances cryptographiques`],
  [/clé d'api|mot de passe|secret|jeton (jwt|de bot)|webhook|clé de signature/i, 798, `${W} A07 · Identification et authentification`],
  [/injection sql/i, 89, `${W} A03 · Injection`],
  [/injection de commande|injection dans un workflow/i, 78, `${W} A03 · Injection`],
  [/xss|html brut/i, 79, `${W} A03 · Injection`],
  [/désérialisation/i, 502, `${W} A08 · Intégrité des logiciels et des données`],
  [/vérification https désactivée|certificat https invalide/i, 295, `${W} A02 · Défaillances cryptographiques`],
  [/hasard faible/i, 338, `${W} A02 · Défaillances cryptographiques`],
  [/chiffrement obsolète|hachage obsolète/i, 327, `${W} A02 · Défaillances cryptographiques`],
  [/quantique/i, 327, `${W} A02 · Défaillances cryptographiques`],
  [/mode debug|détails techniques|erreurs trop bavardes/i, 209, `${W} A05 · Mauvaise configuration`],
  [/cors/i, 942, `${W} A05 · Mauvaise configuration`],
  [/code caché|chaîne encodée|hexadécimal|invisibles|envoi possible d'une clé/i, 506, `${W} A08 · Intégrité des logiciels et des données`],
  [/faille.* connue|failles connues/i, 1395, `${W} A06 · Composants vulnérables et obsolètes`],
  [/obsolète$|n'est plus maintenu/i, 1104, `${W} A06 · Composants vulnérables et obsolètes`],
  [/script exécuté automatiquement|script internet|action tierce|image docker sans version|fichiers compilés/i, 829, `${W} A08 · Intégrité des logiciels et des données`],
  [/pull_request_target|tous les droits/i, 250, `${W} A01 · Contrôle d'accès`],
  [/hsts|https non imposé|ne redirige pas|contenu chargé en http|en http|ne fonctionne pas en https/i, 319, `${W} A02 · Défaillances cryptographiques`],
  [/politique de contenu|csp/i, 693, `${W} A05 · Mauvaise configuration`],
  [/intégré dans un autre site/i, 1021, `${W} A05 · Mauvaise configuration`],
  [/cookie/i, 614, `${W} A05 · Mauvaise configuration`],
  [/limite de débit|limitation de débit/i, 770, `${A} API4 · Consommation de ressources illimitée`],
  [/sans authentification|sans connexion|aucune authentification/i, 306, `${A} API2 · Authentification défaillante`],
  [/routes à identifiant/i, 639, `${A} API1 · Autorisation au niveau objet (BOLA)`],
  [/clé api dans l'url/i, 598, `${A} API2 · Authentification défaillante`],
  [/documentation|routes sensibles|introspection/i, 200, `${A} API9 · Inventaire mal géré`],
  [/\.map|code source exposé/i, 540, `${W} A05 · Mauvaise configuration`],
  [/\.git|\.env|\.svn|sauvegarde|phpinfo|statut apache|ds_store|base de données dans le dépôt/i, 538, `${W} A05 · Mauvaise configuration`],
  [/csrf/i, 352, `${W} A01 · Contrôle d'accès`],
  [/en-têtes de sécurité|helmet|talisman/i, 693, `${W} A05 · Mauvaise configuration`],
  [/allowed_hosts|hôtes autorisés/i, 644, `${W} A05 · Mauvaise configuration`],
  [/jwt.*(none|signature)/i, 347, `${W} A02 · Défaillances cryptographiques`],
];

export function enrich(f) {
  if (f.kb || f.sev === 'ok') return f;
  const hit = KB.find(([re]) => re.test(f.title));
  if (hit) f.kb = { cwe: `CWE-${hit[1]}`, url: `https://cwe.mitre.org/data/definitions/${hit[1]}.html`, owasp: hit[2] };
  return f;
}

/** Masque les secrets dans un extrait de code avant de l'afficher (ou de l'envoyer à l'IA),
 *  en gardant le reste lisible pour qu'on comprenne le problème. */
const ent = v => { const c = {}; for (const ch of v) c[ch] = (c[ch] || 0) + 1; return Object.values(c).reduce((e, n) => e - (n / v.length) * Math.log2(n / v.length), 0); };
const SECRETISH = /(pass|secret|token|key|auth|credential|private|mnemonic|seed|pwd)/i;
export function mask(line) {
  const l = String(line).slice(0, 200);
  const sensitive = SECRETISH.test(l);
  return l
    .replace(/(\d{1,3}\s*,\s*){8,}\d{1,3}/g, '…')
    .replace(/:\/\/([^:\s/]+):([^@\s]+)@/g, '://$1:••••••@')
    .replace(/(["'`])([^"'`]{6,})\1/g, (all, q, v) => (!/\s/.test(v) && (sensitive || (v.length >= 16 && ent(v) >= 3.5)) ? `${q}${v.slice(0, 2)}${'•'.repeat(6)}${q}` : all))
    .replace(/\b[A-Za-z0-9+/_-]{24,}\b/g, v => (ent(v) >= 3.5 ? `${v.slice(0, 4)}…${v.slice(-2)}` : v));
}
