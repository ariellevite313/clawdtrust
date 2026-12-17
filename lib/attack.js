// Simulation d'attaque : pour chaque faille trouvée, ce qu'un pirate ferait, pas à pas, ce qu'il obtiendrait,
// ce que ça coûterait, et en combien de temps. Rien n'est envoyé à personne : la simulation se déduit du rapport.
// Les étapes restent au niveau du scénario (jamais de charge d'attaque prête à l'emploi).
import { addDict } from './i18n.js';

// [motif sur titre/règle/CWE, profil, étapes, gain, impact, facilité (1 facile → 3 difficile), délai]
const S = [
  { id: 'wallet', re: /keypair|phrase de récupération|seed|mnemonic|clé secrète solana|portefeuille.*(vidé|drain)|drainer|envoi possible d'une clé/i,
    who: ['Robots qui surveillent GitHub et les paquets publiés', 'Bots that watch GitHub and published packages'],
    steps: [['Un robot repère la clé ou la phrase quelques minutes après la publication.', 'A bot spots the key or phrase minutes after it is published.'], ['Il importe le portefeuille dans son propre logiciel.', 'It imports the wallet into its own software.'], ['Il transfère tous les jetons et NFT vers ses adresses, en une seule transaction.', 'It moves every token and NFT to its own addresses in a single transaction.'], ['Les fonds passent par des mélangeurs : ils sont presque impossibles à récupérer.', 'The funds go through mixers: they are almost impossible to recover.']],
    gain: ['Tous les fonds du portefeuille, immédiatement.', 'Every fund in the wallet, immediately.'], impact: ['Perte totale et définitive des fonds.', 'Total and permanent loss of funds.'], ease: 1, time: ['quelques minutes', 'a few minutes'] },
  { id: 'secret', re: /clé d'api|secret|jeton|token|mot de passe .*(clair|dur|url)|\.env|webhook|credentials|identifiants codés|private key|clé privée/i,
    who: ['Robots qui fouillent le code public, ou toute personne qui lit le dépôt', 'Bots that crawl public code, or anyone reading the repository'],
    steps: [['La clé est trouvée en lisant le code ou l\'historique Git.', 'The key is found by reading the code or the Git history.'], ['Le pirate vérifie ce qu\'elle ouvre : base de données, paiements, e-mails, cloud.', 'The attacker checks what it opens: database, payments, email, cloud.'], ['Il s\'en sert en se faisant passer pour ton service.', 'They use it while impersonating your service.'], ['Il copie les données ou lance des ressources payantes à ton nom.', 'They copy data or start paid resources in your name.']],
    gain: ['L\'accès complet au service protégé par la clé.', 'Full access to the service the key protects.'], impact: ['Fuite de données, factures cloud ou API imprévues, comptes clients exposés.', 'Data leak, unexpected cloud or API bills, customer accounts exposed.'], ease: 1, time: ['quelques minutes', 'a few minutes'] },
  { id: 'sqli', re: /sql|nosql|mongodb|ldap|xpath/i,
    who: ['Tout visiteur, sans compte', 'Any visitor, no account needed'],
    steps: [['Le pirate repère un champ ou une adresse qui finit dans une requête à la base.', 'The attacker finds a field or URL that ends up in a database query.'], ['Il y glisse des caractères qui changent le sens de la requête.', 'They slip in characters that change the meaning of the query.'], ['La base lui renvoie d\'autres lignes que prévu : utilisateurs, e-mails, mots de passe hachés.', 'The database returns rows it should not: users, emails, password hashes.'], ['Il peut ensuite modifier ou effacer des données, ou se connecter comme administrateur.', 'They can then change or erase data, or log in as an administrator.']],
    gain: ['Lecture et modification de toute la base de données.', 'Read and write access to the whole database.'], impact: ['Fuite de tous les comptes clients, données effacées, amende RGPD.', 'Every customer account leaked, data erased, GDPR fine.'], ease: 1, time: ['moins d\'une heure', 'under an hour'] },
  { id: 'rce', re: /commande|command|exécution de code|code execution|désérialisation|deserializ|ssti|modèle de page|log4|template|eval|loadstring|code caché|rce|equifax|spring/i,
    who: ['Attaquant à distance, souvent automatisé', 'Remote attacker, often automated'],
    steps: [['Le pirate envoie une donnée piégée là où le serveur l\'exécute.', 'The attacker sends booby-trapped data where the server runs it.'], ['Le serveur exécute ses instructions avec ses propres droits.', 'The server runs their instructions with its own rights.'], ['Il installe une porte dérobée pour revenir quand il veut.', 'They install a backdoor to come back whenever they want.'], ['Il vole les secrets, se déplace vers les autres machines, ou chiffre tout (rançongiciel).', 'They steal secrets, move to other machines, or encrypt everything (ransomware).']],
    gain: ['Le contrôle total du serveur.', 'Full control of the server.'], impact: ['Serveur compromis, rançon, arrêt de l\'activité pendant des jours.', 'Server compromised, ransom, business down for days.'], ease: 2, time: ['quelques heures', 'a few hours'] },
  { id: 'xss', re: /xss|html brut|innerhtml|page html|clickjacking|intégré dans un autre site|csp/i,
    who: ['Attaquant qui vise tes visiteurs', 'Attacker targeting your visitors'],
    steps: [['Le pirate dépose un contenu piégé (commentaire, profil, lien).', 'The attacker plants booby-trapped content (comment, profile, link).'], ['Le navigateur des visiteurs l\'exécute comme s\'il venait de ton site.', 'Visitors\' browsers run it as if it came from your site.'], ['Il récupère leurs sessions, ou affiche une fausse demande de signature ou de paiement.', 'It grabs their sessions, or shows a fake signature or payment request.']],
    gain: ['Les comptes et sessions de tes visiteurs.', 'Your visitors\' accounts and sessions.'], impact: ['Comptes clients volés, portefeuilles vidés via une fausse transaction.', 'Customer accounts stolen, wallets drained through a fake transaction.'], ease: 2, time: ['quelques heures', 'a few hours'] },
  { id: 'access', re: /idor|propriétaire|authentification|auth|contrôle d'accès|access|cors|bola|route sensible|sans connexion|rôle|admin/i,
    who: ['Un client connecté, ou un simple visiteur', 'A signed-in customer, or a simple visitor'],
    steps: [['Le pirate observe les adresses utilisées par l\'application.', 'The attacker watches the URLs the application uses.'], ['Il change un identifiant ou appelle une route qui ne vérifie pas qui la demande.', 'They change an ID or call a route that does not check who is asking.'], ['Il fait défiler tous les identifiants avec un petit script.', 'They loop through every ID with a small script.']],
    gain: ['Les données des autres clients (factures, commandes, profils).', 'Other customers\' data (invoices, orders, profiles).'], impact: ['Fuite massive de données, perte de confiance, amende.', 'Massive data leak, loss of trust, fine.'], ease: 1, time: ['moins d\'une heure', 'under an hour'] },
  { id: 'jwt', re: /jwt|session|signature.*(none|sans)|hs256/i,
    who: ['Attaquant qui connaît le format des jetons', 'Attacker who knows the token format'],
    steps: [['Le pirate récupère un jeton normal en créant un compte.', 'The attacker gets a normal token by creating an account.'], ['Il fabrique un faux jeton en profitant de la vérification faible.', 'They forge a fake token by exploiting the weak check.'], ['Le serveur l\'accepte : il est connecté comme n\'importe qui, administrateur compris.', 'The server accepts it: they are signed in as anyone, administrators included.']],
    gain: ['Se connecter comme n\'importe quel utilisateur.', 'Signing in as any user.'], impact: ['Prise de contrôle des comptes et de l\'administration.', 'Takeover of accounts and administration.'], ease: 2, time: ['quelques heures', 'a few hours'] },
  { id: 'path', re: /chemin|path|zip slip|tar|traversal|fichier externe/i,
    who: ['Attaquant qui envoie un fichier ou un nom de fichier', 'Attacker who sends a file or file name'],
    steps: [['Le pirate envoie un nom de fichier qui remonte les dossiers.', 'The attacker sends a file name that climbs up the folders.'], ['Le serveur lit ou écrit en dehors du dossier prévu.', 'The server reads or writes outside the intended folder.'], ['Il récupère la configuration et les clés, ou remplace un fichier du programme.', 'They grab configuration and keys, or replace a program file.']],
    gain: ['Les fichiers sensibles du serveur.', 'The server\'s sensitive files.'], impact: ['Secrets volés, parfois prise de contrôle du serveur.', 'Secrets stolen, sometimes full server takeover.'], ease: 2, time: ['quelques heures', 'a few hours'] },
  { id: 'ssrf', re: /ssrf|requête du serveur/i,
    who: ['Attaquant à distance', 'Remote attacker'],
    steps: [['Le pirate donne au serveur une adresse interne à appeler.', 'The attacker gives the server an internal address to call.'], ['Le serveur l\'appelle depuis l\'intérieur du réseau.', 'The server calls it from inside the network.'], ['Il atteint les services internes et les identifiants du cloud.', 'They reach internal services and cloud credentials.']],
    gain: ['Un accès au réseau interne et au compte cloud.', 'Access to the internal network and the cloud account.'], impact: ['Compte cloud compromis, factures et fuite de données.', 'Cloud account compromised, bills and data leak.'], ease: 2, time: ['quelques heures', 'a few hours'] },
  { id: 'logic', re: /prix|montant|price|quantité|score|monnaie|achat|reçu|triche|cheat|joueur|player|fireserver|rpc serveur/i,
    who: ['Un client ou un joueur malin', 'A clever customer or player'],
    steps: [['Il intercepte la requête envoyée par l\'application.', 'They intercept the request the application sends.'], ['Il change la valeur (prix, quantité, score, pièces).', 'They change the value (price, quantity, score, coins).'], ['Le serveur l\'accepte sans recalculer.', 'The server accepts it without recalculating.']],
    gain: ['Des achats gratuits, de la monnaie infinie, la tête du classement.', 'Free purchases, infinite currency, top of the leaderboard.'], impact: ['Pertes de chiffre d\'affaires, économie du jeu détruite, joueurs honnêtes qui partent.', 'Lost revenue, game economy wrecked, honest players leave.'], ease: 1, time: ['quelques minutes', 'a few minutes'] },
  { id: 'transport', re: /https|tls|certificat|hsts|http |non chiffré|clear|en clair|mitm/i,
    who: ['Quelqu\'un sur le même Wi-Fi public', 'Someone on the same public Wi-Fi'],
    steps: [['Le pirate se place entre la victime et le serveur (Wi-Fi piégé).', 'The attacker sits between the victim and the server (rigged Wi-Fi).'], ['Il lit et modifie le trafic qui n\'est pas protégé.', 'They read and change the unprotected traffic.'], ['Il vole les mots de passe ou remplace une adresse de paiement.', 'They steal passwords or swap a payment address.']],
    gain: ['Les identifiants et les paiements des utilisateurs.', 'Users\' credentials and payments.'], impact: ['Comptes volés, paiements détournés.', 'Stolen accounts, diverted payments.'], ease: 2, time: ['sur place, en quelques minutes', 'on site, in minutes'] },
  { id: 'deps', re: /cve-|faille.? connue|known flaw|dépendance|dependency|bibliothèque|obsolète/i,
    who: ['Scanners automatiques qui testent les failles connues sur tout Internet', 'Automated scanners testing known flaws across the whole Internet'],
    steps: [['La faille est publique : le mode d\'emploi circule déjà.', 'The flaw is public: the recipe is already circulating.'], ['Des robots testent toutes les applications exposées.', 'Bots test every exposed application.'], ['La tienne répond comme une version vulnérable : elle est attaquée.', 'Yours answers like a vulnerable version: it gets attacked.']],
    gain: ['Selon la faille : données, contrôle du serveur, déni de service.', 'Depending on the flaw: data, server control, denial of service.'], impact: ['Attaque possible sans aucun effort de recherche.', 'Attack possible with no research effort at all.'], ease: 1, time: ['quelques heures après la publication', 'hours after disclosure'] },
  { id: 'ci', re: /workflow|pull_request_target|action tierce|ci\b/i,
    who: ['Contributeur externe ou auteur d\'une action piraté', 'External contributor or hacked action author'],
    steps: [['Le pirate ouvre une pull request ou compromet une action utilisée.', 'The attacker opens a pull request or compromises an action you use.'], ['Son code s\'exécute dans ta chaîne d\'intégration, avec les secrets du dépôt.', 'Their code runs in your pipeline, with the repository secrets.'], ['Il vole les secrets ou publie une version piégée de ton logiciel.', 'They steal the secrets or publish a booby-trapped release of your software.']],
    gain: ['Les secrets de publication et le contrôle du dépôt.', 'Publishing secrets and control of the repository.'], impact: ['Tes utilisateurs installent un logiciel piégé à ton nom.', 'Your users install booby-trapped software in your name.'], ease: 2, time: ['quelques heures', 'a few hours'] },
  { id: 'firebase', re: /firebase|bucket|stockage cloud public|base de données accessible|exposée/i,
    who: ['N\'importe qui sur Internet', 'Anyone on the Internet'],
    steps: [['Le pirate trouve l\'adresse de la base (elle est dans l\'application).', 'The attacker finds the database address (it is in the app).'], ['Il la lit directement, sans passer par ton application.', 'They read it directly, bypassing your application.'], ['Il copie ou modifie tout ce qu\'elle contient.', 'They copy or change everything in it.']],
    gain: ['Toute la base de données.', 'The entire database.'], impact: ['Fuite complète des données, comptes et scores modifiés.', 'Complete data leak, accounts and scores changed.'], ease: 1, time: ['quelques minutes', 'a few minutes'] },
  { id: 'token', re: /mint|gel|freeze|délégué|taxe|transfer hook|honeypot|offre|détient/i,
    who: ['Le créateur du jeton lui-même', 'The token creator themselves'],
    steps: [['Le créateur garde un pouvoir spécial sur le jeton.', 'The creator keeps a special power over the token.'], ['Il crée de nouveaux jetons, gèle les détenteurs ou prélève une taxe.', 'They mint new tokens, freeze holders or skim a tax.'], ['Il vend avant tout le monde : le prix s\'effondre.', 'They sell before everyone else: the price collapses.']],
    gain: ['L\'argent des acheteurs.', 'The buyers\' money.'], impact: ['Jeton sans valeur, investisseurs piégés (« rug pull »).', 'Worthless token, trapped investors ("rug pull").'], ease: 1, time: ['à tout moment', 'at any time'] },
  { id: 'quantum', re: /quantique|quantum|rsa|ecdsa|ed25519|ecdh|x25519|post-quantique/i,
    who: ['États et grands groupes, aujourd\'hui en enregistrant, demain en déchiffrant', 'States and large groups: recording today, decrypting tomorrow'],
    steps: [['Le trafic chiffré ou les clés publiques sont collectés dès aujourd\'hui.', 'Encrypted traffic or public keys are collected today.'], ['Un futur ordinateur quantique applique l\'algorithme de Shor.', 'A future quantum computer runs Shor\'s algorithm.'], ['Les données sont déchiffrées et les clés privées retrouvées.', 'The data is decrypted and private keys recovered.']],
    gain: ['Les secrets d\'aujourd\'hui, lus plus tard.', 'Today\'s secrets, read later.'], impact: ['Données à longue durée de vie exposées, signatures falsifiables.', 'Long-lived data exposed, forgeable signatures.'], ease: 3, time: ['dans les prochaines années', 'within the coming years'] },
  { id: 'crypto', re: /hach|hash|md5|sha-?1|chiffrement|cipher|hasard|random|des\b|rc4|ecb|bcrypt/i,
    who: ['Attaquant qui a déjà volé une partie des données', 'Attacker who already stole part of the data'],
    steps: [['Il récupère des empreintes ou des données chiffrées faiblement.', 'They obtain weakly protected hashes or encrypted data.'], ['Il les casse avec du matériel ordinaire ou des tables précalculées.', 'They crack them with ordinary hardware or precomputed tables.'], ['Il réutilise les mots de passe ou devine les jetons générés.', 'They reuse the passwords or guess the generated tokens.']],
    gain: ['Les mots de passe en clair, ou des jetons devinés.', 'Plain-text passwords, or guessed tokens.'], impact: ['Comptes pris ici et sur d\'autres sites (mêmes mots de passe).', 'Accounts taken here and on other sites (reused passwords).'], ease: 2, time: ['quelques heures', 'a few hours'] },
  { id: 'redirect', re: /redirect|redirection/i,
    who: ['Fraudeur qui prépare un hameçonnage', 'Fraudster preparing a phishing campaign'],
    steps: [['Il envoie un lien qui commence par ton vrai domaine.', 'They send a link that starts with your real domain.'], ['Ton site redirige la victime vers une copie piégée.', 'Your site redirects the victim to a booby-trapped copy.'], ['La victime, en confiance, y tape ses identifiants.', 'The victim, trusting it, types their credentials there.']],
    gain: ['Les identifiants de tes clients.', 'Your customers\' credentials.'], impact: ['Comptes volés, marque utilisée pour l\'arnaque.', 'Stolen accounts, brand used for the scam.'], ease: 1, time: ['quelques minutes', 'a few minutes'] },
];
const GENERIC = { id: 'generic', who: ['Attaquant opportuniste', 'Opportunistic attacker'], steps: [['Il repère la faiblesse en analysant l\'application.', 'They spot the weakness by analyzing the application.'], ['Il la combine avec d\'autres petites erreurs.', 'They combine it with other small mistakes.'], ['Il obtient plus d\'accès que prévu.', 'They get more access than intended.']], gain: ['Un point d\'appui pour aller plus loin.', 'A foothold to go further.'], impact: ['Risque qui grandit avec les autres failles.', 'A risk that grows with the other flaws.'], ease: 2, time: ['variable', 'variable'] };
const EASE = [null, ['Facile', 'Easy'], ['Moyenne', 'Moderate'], ['Difficile', 'Hard']];

// Dictionnaire anglais de ces textes, ajouté au traducteur
const pairs = {};
const reg = p => { if (Array.isArray(p) && typeof p[0] === 'string') pairs[p[0]] = p[1]; };
for (const s of [...S, GENERIC]) { reg(s.who); reg(s.gain); reg(s.impact); reg(s.time); s.steps.forEach(reg); }
EASE.forEach(e => e && reg(e));
Object.assign(pairs, {
  'Simulation d\'attaque': 'Attack simulation', 'Ce qu\'un pirate peut faire avec ce projet': 'What a hacker can do with this project',
  'Aucune attaque réaliste avec ce qui a été trouvé.': 'No realistic attack with what was found.',
  'Pire scénario': 'Worst case', 'Facilité': 'Ease', 'Délai': 'Time', 'Qui': 'Who', 'Il obtient': 'They get', 'Ce que ça te coûte': 'What it costs you',
});
addDict(pairs);

const pickScenario = f => { const txt = `${f.title} ${f.rule || ''} ${f.kb?.cwe || ''} ${f.why || ''}`.slice(0, 600); return S.find(s => s.re.test(`${f.title} ${f.rule || ''}`)) || S.find(s => s.re.test(txt)) || GENERIC; };
const RANK = { crit: 0, high: 1, med: 2, pq: 3, low: 4 };

/** Ajoute f.attack à chaque faille réelle et renvoie le résumé de la chaîne d'attaque. */
export function simulate(report) {
  const real = (report.f || []).filter(f => RANK[f.sev] !== undefined && !f.likelyFp && !f.tentative && f.cat !== 'qualite' && f.cat !== 'licence');
  const seen = new Map();
  for (const f of real) {
    const s = pickScenario(f);
    f.attack = { scenario: s.id, who: s.who[0], steps: s.steps.map(x => x[0]), gain: s.gain[0], impact: s.impact[0], ease: EASE[s.ease][0], easeLevel: s.ease, time: s.time[0] };
    const prev = seen.get(s.id);
    if (!prev || RANK[f.sev] < RANK[prev.sev]) seen.set(s.id, f);
  }
  const chain = [...seen.values()].sort((a, b) => RANK[a.sev] - RANK[b.sev] || a.attack.easeLevel - b.attack.easeLevel).slice(0, 5)
    .map(f => ({ sev: f.sev, title: f.title, where: (f.where || [])[0] || '', gain: f.attack.gain, ease: f.attack.ease, easeLevel: f.attack.easeLevel, time: f.attack.time }));
  const worst = chain[0] ? (real.find(f => f.title === chain[0].title)?.attack.impact || '') : '';
  return { title: 'Ce qu\'un pirate peut faire avec ce projet', chain, worst, none: chain.length ? '' : 'Aucune attaque réaliste avec ce qui a été trouvé.' };
}
