// Discuter avec ClawdTrust à propos d'un rapport : tout se passe sur l'appareil, sans IA externe.
// answer(rapport, question, langue, mémoire) → { blocks: [{ p } | { ol } | { code }], focus }
// Réponses humaines : jamais de suite de tirets ni de tiret long, ça fait robot
export const humanize = t => (typeof t === 'string' ? t.replace(/\s*[—–]\s*/g, ', ').replace(/(^|\s)-{2,}(\s|$)/g, '$1$2').replace(/[-=_*]{4,}/g, '').replace(/\s{2,}/g, ' ').trim() : t);
const SEVR = { crit: 4, high: 3, med: 2, low: 1, pq: 2 };
const W = {
  fr: {
    sev: { crit: 'critique', high: 'élevée', med: 'moyenne', low: 'faible', pq: 'quantique' },
    none: 'Franchement, rien à corriger ici, c\'est propre. Tu m\'envoies autre chose à regarder ?',
    help: 'Demande-moi ce que tu veux sur ce rapport. Par exemple :',
    ideas: ['Par quoi je commence ?', 'Explique la faille 1 simplement', 'Comment corriger la faille 2 ?', 'Où est le problème ?', 'Est-ce un faux positif ?', 'Que peut faire un pirate ?', 'Résume le rapport'],
    sum: (n, c, s) => `Score ${s}/100. ${n} problème${n > 1 ? 's' : ''} à corriger${c ? `, dont ${c} grave${c > 1 ? 's' : ''}` : ''}.`,
    first: 'Je ferais dans cet ordre, en commençant par ce qui ferait le plus mal si un pirate tombait dessus :',
    noFind: 'Je ne vois pas trop duquel tu parles. Voilà ceux du rapport :',
    at: 'Emplacement',
    flowIn: (l, c) => `La donnée entre ligne ${l} : ${c}`,
    flowVia: (l, c) => `Elle passe ligne ${l} : ${c}`,
    flowOut: (l, c) => `Elle arrive ligne ${l}, à l'endroit dangereux : ${c}`,
    flowVar: v => `La variable « ${v} » contient ce que l'utilisateur a envoyé, sans contrôle.`,
    fixIs: 'Pour corriger :',
    patch: 'Correctif prêt à copier, ligne',
    patchNote: 'Tu remplaces la ligne en rouge par la ligne en vert, et c\'est réglé.',
    noPatch: 'Pour celui-là je préfère ne pas corriger à ta place. Applique la solution juste au-dessus, puis relance l\'analyse : je vérifie avec toi.',
    simple: {
      sql: 'Imagine un formulaire où l\'on écrit son nom, et le programme recopie ce nom directement dans une phrase adressée à la base de données. Un pirate écrit autre chose qu\'un nom : une phrase qui dit à la base « montre-moi tout » ou « efface tout ». La base obéit, car elle ne sait pas distinguer ta phrase de celle du pirate.',
      cmd: 'Ton serveur tape une commande, comme toi dans un terminal, et une partie de cette commande vient de l\'utilisateur. Le pirate ajoute à la fin « ; puis fais ceci » : ton serveur exécute ses ordres.',
      xss: 'Ta page affiche un texte envoyé par quelqu\'un. Si ce texte contient un petit programme, le navigateur des visiteurs l\'exécute comme s\'il venait de toi : il peut voler leur connexion.',
      path: 'L\'utilisateur choisit le nom du fichier à ouvrir. Avec « ../ » il remonte les dossiers, comme dans un explorateur de fichiers, et lit tes fichiers secrets.',
      ssrf: 'Ton serveur va chercher une adresse donnée par l\'utilisateur. Le pirate lui donne une adresse interne, que lui ne peut pas atteindre : ton serveur y va à sa place.',
      redirect: 'Ton site renvoie le visiteur vers une adresse choisie dans le lien. Un fraudeur envoie un lien qui commence par ton vrai site et finit sur une copie piégée.',
      secret: 'Une clé, c\'est comme le mot de passe de ton service. Elle est écrite dans le code : toute personne qui lit le code, ou un robot qui fouille GitHub, peut l\'utiliser à ta place.',
      jwt: 'Le jeton de connexion est comme un badge. Ici le badge n\'est pas vraiment vérifié : quelqu\'un peut fabriquer un faux badge « administrateur ».',
      access: 'Une porte importante n\'a pas de serrure : n\'importe qui peut appeler cette action, même sans être connecté ou sans en avoir le droit.',
      price: 'Le prix vient de l\'appareil du client. Il peut le changer avant l\'envoi, et payer 0.',
      deser: 'Le programme reconstruit des objets à partir de données reçues. Un pirate envoie des données piégées qui, en se reconstruisant, lancent son propre code.',
      crypto: 'Le mot de passe ou le jeton est protégé par une méthode trop faible. Avec un ordinateur ordinaire, on le retrouve ou on le devine.',
      infra: 'Un réglage du serveur ouvre trop grand une porte : une base ou un service est joignable depuis Internet, ou un conteneur a trop de droits.',
      dep: 'Une bibliothèque que tu utilises a une faille connue et publiée. Des robots testent automatiquement tous les sites qui l\'utilisent.',
      generic: 'C\'est une erreur de sécurité qu\'un attaquant peut utiliser pour faire plus que ce que ton application prévoit.',
    },
    simpleHead: 'En gros :',
    whyHead: 'Pourquoi ça compte :',
    gravity: s => `Gravité ${s}.`,
    atkHead: 'Ce qu\'un pirate ferait avec ça :',
    gain: 'Il obtient', cost: 'Ce que ça te coûte', time: 'Délai',
    noAtk: 'Avec ce que j\'ai trouvé, honnêtement, je ne vois pas d\'attaque réaliste.',
    fpYes: 'Je pense que c\'est un vrai problème.',
    fpFlow: (a, b) => `J'ai suivi la donnée pas à pas, de la ligne ${a} à la ligne ${b}, sans croiser de nettoyage.`,
    fpRule: 'C\'est une règle précise qui correspond exactement à ce code.',
    fpMaybe: 'Ça pourrait être une fausse alerte.',
    fpWhy: 'Le motif ressemble à un problème, mais je n\'ai pas pu suivre la donnée de bout en bout.',
    fpCheck: 'Vérifie ceci : la valeur peut-elle venir de l\'utilisateur ou d\'un fichier externe ? Si non, ce n\'est pas exploitable.',
    fpVote: 'Si c\'en est une, appuie sur « Fausse alerte » sous le problème. Ça m\'aide à m\'améliorer.',
    fpVotes: p => `D'autres utilisateurs ont jugé ce type d'alerte : ${p}.`,
    score: (s, h) => `Score ${s}/100 : ${h}`,
    scoreHow: 'Le score part de 100 et baisse selon la gravité de chaque problème. Corrige d\'abord les problèmes critiques et élevés : ce sont eux qui pèsent le plus.',
    count: n => `${n} problème${n > 1 ? 's' : ''} :`,
    thanks: 'Avec plaisir ! Corrige, renvoie-moi le code, et je regarde si tout est bon.',
    hello: 'Salut ! Je peux t\'expliquer le rapport, te dire par où commencer, ou te montrer comment corriger.',
    finding: n => `Problème ${n}`,
    gloss: (t, d) => `${t[0].toUpperCase() + t.slice(1)} : ${d}`,
    glossMine: n => `Dans ce rapport : ${n}.`,
    last: 'C\'était le dernier, tu as tout vu.', first1: 'C\'est déjà le premier problème.',
    urgentYes: (c, wst) => `Oui, c'est urgent : ${c} problème${c > 1 ? 's' : ''} grave${c > 1 ? 's' : ''}. ${wst || ''}`.trim(),
    urgentMid: 'Pas de panique, rien de critique. Mais je corrigerais ça cette semaine.',
    urgentNo: 'Rien d\'urgent, juste des petits détails.',
    effort: (a, b) => `Compte environ ${a} à ${b} minutes pour une personne qui connaît le code.`,
    effortAll: (a, b, n) => `Pour les ${n} problèmes : environ ${a} à ${b} minutes au total, tests compris.`,
    effortAuto: 'Le correctif est prêt à copier : quelques minutes suffisent, plus le temps de tester.',
    allFix: n => `${n} correctif${n > 1 ? 's' : ''} prêt${n > 1 ? 's' : ''} à copier :`,
    noAllFix: 'Ici je n\'ai pas de correctif automatique sûr. Suis la solution de chaque problème, et on vérifie ensemble après.',
    trust: 'Je peux me tromper, comme tout le monde. Quand je suis la donnée pas à pas, c\'est très fiable. Quand je dis « piste », vérifie quand même.',
  },
  en: {
    sev: { crit: 'critical', high: 'high', med: 'medium', low: 'low', pq: 'quantum' },
    none: 'Honestly, nothing to fix here, it\'s clean. Want to send me something else?',
    help: 'Ask me anything about this report. For example:',
    ideas: ['Where do I start?', 'Explain issue 1 simply', 'How do I fix issue 2?', 'Where is the problem?', 'Is it a false positive?', 'What could a hacker do?', 'Summarize the report'],
    sum: (n, c, s) => `Score ${s}/100. ${n} issue${n > 1 ? 's' : ''} to fix${c ? `, ${c} of them serious` : ''}.`,
    first: 'I\'d go in this order, starting with what would hurt most if an attacker found it:',
    noFind: 'Not sure which one you mean. Here are the ones in the report:',
    at: 'Location',
    flowIn: (l, c) => `The data comes in on line ${l}: ${c}`,
    flowVia: (l, c) => `It goes through line ${l}: ${c}`,
    flowOut: (l, c) => `It reaches line ${l}, the dangerous spot: ${c}`,
    flowVar: v => `The variable "${v}" holds what the user sent, unchecked.`,
    fixIs: 'To fix it:',
    patch: 'Fix ready to copy, line',
    patchNote: 'Swap the red line for the green one and you\'re done.',
    noPatch: 'I\'d rather not fix this one for you. Apply the solution just above, then run it again and I\'ll check with you.',
    simple: {
      sql: 'Picture a form where you type your name, and the program copies that name straight into a sentence sent to the database. An attacker types something other than a name: a sentence telling the database "show me everything" or "delete everything". The database obeys, because it cannot tell your sentence from theirs.',
      cmd: 'Your server types a command, like you in a terminal, and part of that command comes from the user. The attacker adds "; then do this" at the end: your server runs their orders.',
      xss: 'Your page shows text sent by someone. If that text contains a small program, visitors\' browsers run it as if it came from you: it can steal their session.',
      path: 'The user picks the name of the file to open. With "../" they climb up the folders, like in a file explorer, and read your secret files.',
      ssrf: 'Your server fetches an address given by the user. The attacker gives it an internal address they cannot reach themselves: your server goes there for them.',
      redirect: 'Your site sends the visitor to an address chosen in the link. A scammer sends a link that starts with your real site and ends on a booby-trapped copy.',
      secret: 'A key is like your service\'s password. It is written in the code: anyone who reads the code, or a bot searching GitHub, can use it as you.',
      jwt: 'The login token is like a badge. Here the badge is not really checked: someone can make a fake "admin" badge.',
      access: 'An important door has no lock: anyone can call this action, even without being logged in or allowed to.',
      price: 'The price comes from the customer\'s device. They can change it before sending, and pay 0.',
      deser: 'The program rebuilds objects from data it receives. An attacker sends booby-trapped data that runs their own code while being rebuilt.',
      crypto: 'The password or token is protected by a method that is too weak. With an ordinary computer, it can be recovered or guessed.',
      infra: 'A server setting opens a door too wide: a database or service is reachable from the Internet, or a container has too many rights.',
      dep: 'A library you use has a known, published flaw. Bots automatically test every site that uses it.',
      generic: 'It is a security mistake an attacker can use to do more than your application allows.',
    },
    simpleHead: 'Basically:',
    whyHead: 'Why it matters:',
    gravity: s => `Severity: ${s}.`,
    atkHead: 'What an attacker could do with it:',
    gain: 'They get', cost: 'What it costs you', time: 'Time',
    noAtk: 'With what I found, honestly, I don\'t see a realistic attack.',
    fpYes: 'I think this one is real.',
    fpFlow: (a, b) => `I followed the data step by step, from line ${a} to line ${b}, without meeting any cleaning.`,
    fpRule: 'A precise rule matches this code exactly.',
    fpMaybe: 'This could be a false alarm.',
    fpWhy: 'The pattern looks like a problem, but I could not follow the data from end to end.',
    fpCheck: 'Check this: can the value come from the user or an external file? If not, it cannot be exploited.',
    fpVote: 'If it is, tap "False alarm" under the issue. It helps me get better.',
    fpVotes: p => `Other users rated this kind of alert: ${p}.`,
    score: (s, h) => `Score ${s}/100: ${h}`,
    scoreHow: 'The score starts at 100 and drops according to each issue\'s severity. Fix the critical and high issues first: they weigh the most.',
    count: n => `${n} issue${n > 1 ? 's' : ''}:`,
    thanks: 'Anytime! Fix it, send me the code again, and I\'ll check it\'s all good.',
    hello: 'Hey! I can explain the report, tell you where to start, or show you how to fix things.',
    finding: n => `Issue ${n}`,
    gloss: (t, d) => `${t[0].toUpperCase() + t.slice(1)}: ${d}`,
    glossMine: n => `In this report: ${n}.`,
    last: 'That was the last one, you\'ve seen it all.', first1: 'This is already the first issue.',
    urgentYes: (c, wst) => `Yes, it is urgent: ${c} serious issue${c > 1 ? 's' : ''}. ${wst || ''}`.trim(),
    urgentMid: 'No panic, nothing critical. But I\'d fix it this week.',
    urgentNo: 'Nothing urgent, just small stuff.',
    effort: (a, b) => `Allow about ${a} to ${b} minutes for someone who knows the code.`,
    effortAll: (a, b, n) => `For the ${n} issues: about ${a} to ${b} minutes in total, testing included.`,
    effortAuto: 'The fix is ready to copy: a few minutes are enough, plus testing time.',
    allFix: n => `${n} fix${n > 1 ? 'es' : ''} ready to copy:`,
    noAllFix: 'No safe automatic fix here. Follow each issue\'s solution and we\'ll check together after.',
    trust: 'I can be wrong, like anyone. When I follow the data step by step, it\'s very reliable. When I say "lead", double-check it.',
  },
};

const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// Fautes de frappe : un mot à une lettre près d'un mot-clé est lu comme ce mot-clé (« corigé », « explik », « pourqoi »)
const KEYS = ['corriger', 'corrige', 'explique', 'expliquer', 'pourquoi', 'commencer', 'probleme', 'faille', 'attaque', 'resume', 'suivante', 'suivant', 'precedente', 'urgent', 'combien', 'comment', 'priorite', 'correctif', 'correctifs', 'danger', 'dangereux', 'simplement', 'explain', 'summary', 'summarize', 'priority', 'attacker', 'previous', 'serious'];
function lev1(a, b) { // distance d'édition ≤ 1 ?
  if (a === b) return true; const la = a.length, lb = b.length; if (Math.abs(la - lb) > 1) return false;
  let i = 0, j = 0, e = 0;
  while (i < la && j < lb) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (la > lb) i++; else if (lb > la) j++; else { i++; j++; } }
  return e + (la - i) + (lb - j) <= 1;
}
const canon = t => t.replace(/[a-z]{5,}/g, wd => KEYS.find(k => lev1(wd, k)) || wd).replace(/\bexplik\w*/g, 'explique').replace(/\bc grave\b/g, 'c\'est grave');

// Petit lexique de la sécurité, en mots simples
const GLOSS = {
  fr: {
    sql: ['injection SQL', 'Un pirate glisse des morceaux de commande dans un champ (recherche, identifiant) pour que la base de données obéisse à ses ordres : tout lire, modifier ou effacer.'],
    xss: ['XSS (script injecté)', 'Un pirate fait afficher par ton site un petit programme qui s\'exécute chez tes visiteurs : il peut voler leur connexion ou agir à leur place.'],
    csrf: ['CSRF', 'Un site piégé fait faire à ton visiteur une action sur ton site sans qu\'il le sache (changer son e-mail, payer), en profitant de sa connexion.'],
    ssrf: ['SSRF', 'Ton serveur est poussé à aller chercher une adresse choisie par le pirate, souvent une adresse interne qu\'il ne peut pas atteindre lui-même.'],
    idor: ['IDOR', 'En changeant un numéro dans l\'adresse (facture 41 → 42), on voit les données de quelqu\'un d\'autre parce que le serveur ne vérifie pas à qui elles sont.'],
    jwt: ['JWT', 'Un jeton de connexion signé. S\'il n\'est pas bien vérifié, un pirate peut fabriquer le sien et devenir n\'importe qui.'],
    cors: ['CORS', 'La règle qui dit quels autres sites ont le droit de lire les réponses de ton API. Trop ouverte, un site piégé lit les données de tes clients.'],
    csp: ['CSP', 'Une liste envoyée au navigateur : d\'où les scripts ont le droit de venir. Elle bloque la plupart des scripts injectés.'],
    hsts: ['HSTS', 'Demande au navigateur de toujours utiliser HTTPS pour ton site, même si on tape http : impossible d\'intercepter la première visite.'],
    rce: ['exécution de code à distance', 'Le pire cas : le pirate fait exécuter ses propres commandes sur ton serveur, il en prend le contrôle.'],
    path: ['parcours de dossiers', 'Avec « ../ » dans un nom de fichier, le pirate remonte les dossiers et lit des fichiers qu\'il ne devrait pas voir (mots de passe, clés).'],
    secret: ['secret exposé', 'Une clé ou un mot de passe écrit dans le code : toute personne qui voit le code peut l\'utiliser à ta place.'],
    reentrancy: ['réentrance', 'Dans un contrat, l\'attaquant rappelle la fonction de retrait avant que son solde soit mis à zéro, et vide le contrat en boucle.'],
    pq: ['post-quantique', 'Les ordinateurs quantiques pourront casser RSA et les courbes elliptiques. Les données volées aujourd\'hui pourront être lues plus tard : il faut prévoir des algorithmes résistants (ML-KEM, ML-DSA).'],
    deser: ['désérialisation', 'Le programme reconstruit des objets à partir de données reçues. Des données piégées peuvent, en se reconstruisant, lancer du code.'],
  },
  en: {
    sql: ['SQL injection', 'An attacker slips pieces of a command into a field (search, ID) so the database follows their orders: read, change or delete everything.'],
    xss: ['XSS (injected script)', 'An attacker gets your site to display a small program that runs in your visitors\' browsers: it can steal their session or act as them.'],
    csrf: ['CSRF', 'A booby-trapped site makes your visitor perform an action on your site without knowing (change their email, pay), using their login.'],
    ssrf: ['SSRF', 'Your server is pushed into fetching an address chosen by the attacker, often an internal one they cannot reach themselves.'],
    idor: ['IDOR', 'By changing a number in the address (invoice 41 → 42), you see someone else\'s data because the server does not check who it belongs to.'],
    jwt: ['JWT', 'A signed login token. If it is not checked properly, an attacker can make their own and become anyone.'],
    cors: ['CORS', 'The rule that says which other sites may read your API\'s answers. Too open, a booby-trapped site reads your customers\' data.'],
    csp: ['CSP', 'A list sent to the browser: where scripts are allowed to come from. It blocks most injected scripts.'],
    hsts: ['HSTS', 'Tells the browser to always use HTTPS for your site, even if someone types http: the first visit cannot be intercepted.'],
    rce: ['remote code execution', 'The worst case: the attacker runs their own commands on your server and takes control of it.'],
    path: ['path traversal', 'With "../" in a file name, the attacker climbs up folders and reads files they should not see (passwords, keys).'],
    secret: ['exposed secret', 'A key or password written in the code: anyone who sees the code can use it as you.'],
    reentrancy: ['reentrancy', 'In a contract, the attacker calls the withdraw function again before their balance is set to zero, draining the contract in a loop.'],
    pq: ['post-quantum', 'Quantum computers will be able to break RSA and elliptic curves. Data stolen today could be read later: plan for resistant algorithms (ML-KEM, ML-DSA).'],
    deser: ['deserialization', 'The program rebuilds objects from data it receives. Booby-trapped data can run code while being rebuilt.'],
  },
};
const GLOSS_RE = [['sql', /injection sql|\bsqli?\b/], ['xss', /\bxss\b|cross.site scripting/], ['csrf', /\bcsrf\b|\bxsrf\b/], ['ssrf', /\bssrf\b/], ['idor', /\bidor\b/], ['jwt', /\bjwt\b/], ['cors', /\bcors\b/], ['csp', /\bcsp\b|content.security/], ['hsts', /\bhsts\b/], ['rce', /\brce\b|execution de code|code execution/], ['path', /traversal|parcours de (dossier|repertoire)/], ['secret', /secret expose|cle d.?api|api key/], ['reentrancy', /reentr|reentrancy/], ['pq', /quantique|quantum|post.?q/], ['deser', /deserial/]];
// Temps de correction estimé (minutes), selon le type de problème
const EFFORT = { sql: [10, 30], cmd: [15, 45], xss: [10, 30], path: [10, 30], ssrf: [20, 60], redirect: [10, 20], secret: [15, 30], jwt: [15, 40], access: [20, 60], price: [30, 90], deser: [20, 60], crypto: [20, 60], infra: [5, 20], dep: [5, 30], generic: [15, 45] };

// Famille d'un problème, d'après ce que le moteur a trouvé
export function family(f) {
  const s = norm(`${f.sinkId || ''} ${f.rule || ''} ${f.title || ''}`);
  const tests = [
    ['sql', /\bsql\b|requete sql|sql query|injection sql/], ['cmd', /\bcmd\b|commande|command|shell|exec/], ['xss', /\bxss\b|reflect|html brut|raw html|innerhtml|v-html/],
    ['path', /\bpath\b|chemin|fichier|file path|traversal/], ['ssrf', /ssrf|requete du serveur|server request/], ['redirect', /redirect|redirection/],
    ['secret', /secret|cle |cle\b|key|token expose|mot de passe en clair|password in|hardcoded|ecrit en dur/], ['jwt', /jwt|jeton/], ['price', /prix|price|montant|amount/],
    ['access', /authentification|authentication|acces|access|idor|route sensible|sensitive route|admin|onlyowner|selfdestruct|delegatecall/],
    ['deser', /deserial|pickle|yaml|marshal|unserialize/], ['crypto', /md5|sha1|hachage|hash|aleatoire|random|chiffrement|cipher|quantique|quantum/],
    ['infra', /docker|kubernetes|conteneur|container|port|terraform|expose|cors/], ['dep', /faille.? connue|known (flaw|vuln)|cve|version/],
  ];
  for (const [k, re] of tests) if (re.test(s)) return k;
  return 'generic';
}
const issues = r => (r.f || []).filter(x => !['ok', 'info'].includes(x.sev) && x.cat !== 'qualite' && !x.tentative)
  .sort((a, b) => (SEVR[b.sev] || 0) - (SEVR[a.sev] || 0) || (b.confidence || 50) - (a.confidence || 50));
const lineOf = s => { const m = /^(\d+)\s+(.*)$/.exec(s); return m ? [m[1], m[2]] : [null, s]; };

// Quel problème la question vise-t-elle ?
function pick(list, q, mem) {
  const n = norm(q);
  const num = n.match(/(?:#|n[o°]?\s*|faille|probleme|issue|alerte|alert|point|numero|number)\s*(\d{1,2})\b|\b(\d{1,2})(?:e|er|eme|st|nd|rd|th)?\b(?!\s*(?:\/|%|ans|lignes?|lines?))/);
  const ord = { premier: 1, premiere: 1, first: 1, deuxieme: 2, second: 2, seconde: 2, troisieme: 3, third: 3, quatrieme: 4, fourth: 4, cinquieme: 5, fifth: 5, dernier: -1, derniere: -1, last: -1 };
  for (const [w, i] of Object.entries(ord)) if (new RegExp(`\\b${w}\\b`).test(n)) return i < 0 ? list.at(-1) : list[i - 1];
  if (num) { const i = Number(num[1] || num[2]); if (i >= 1 && i <= list.length) return list[i - 1]; }
  const fam = [['sql', /\bsql\b|base de donnees|database/], ['cmd', /commande|command|shell|\bexec/], ['xss', /\bxss\b|script|html/], ['path', /chemin|path|fichier|file|\.\.\//],
    ['ssrf', /ssrf/], ['redirect', /redirect/], ['secret', /secret|cle|\bkey\b|token|mot de passe|password/], ['jwt', /jwt|jeton/], ['price', /prix|price/],
    ['access', /acces|access|auth|admin|route/], ['deser', /deserial|pickle|yaml/], ['crypto', /md5|sha1|hash|random|aleatoire/], ['infra', /docker|port|conteneur|container|cors/], ['dep', /dependan|librair|library|package|version|cve/]];
  for (const [k, re] of fam) if (re.test(n)) { const hit = list.find(x => family(x) === k); if (hit) return hit; }
  // un mot du titre ou de l'emplacement (ex. « login.php », « userId »)
  const words = n.match(/[\w.$/-]{4,}/g) || [];
  const hit = list.find(x => words.some(w => norm(`${x.title} ${(x.where || []).join(' ')} ${(x.snippet || []).join(' ')}`).includes(w) && !/^(faille|probleme|issue|alerte|corrige|corriger|explique|pourquoi|comment|where|what|which|this|cette|celle)$/.test(w)));
  return hit || (mem.focus && list.includes(mem.focus) ? mem.focus : null);
}

// Le chemin de la donnée, raconté à partir de la trace réelle du code
export function story(f, lang = 'fr') {
  const w = W[lang] || W.fr, out = [];
  if (!f.flow || !Array.isArray(f.snippet) || f.snippet.length < 1) return out;
  const steps = f.snippet.map(lineOf).filter(([l]) => l);
  steps.forEach(([l, c], i) => out.push(i === 0 && steps.length > 1 ? w.flowIn(l, c) : i === steps.length - 1 ? w.flowOut(l, c) : w.flowVia(l, c)));
  const v = steps.length > 1 && /^(?:(?:const|let|var|val|String|string|auto|\$)?\s*)([A-Za-z_$][\w$]*)\s*:?=/.exec(steps[0][1].replace(/^\$/, ''));
  if (v) out.push(w.flowVar(v[1]));
  return out;
}

export function answer(r, q, lang = 'fr', mem = {}) {
  const out = answerRaw(r, q, lang, mem);
  if (out?.blocks) out.blocks = out.blocks.map(b => b.code ? b : { ...b, ...(b.p ? { p: humanize(b.p) } : {}), ...(Array.isArray(b.ol) ? { ol: b.ol.map(humanize) } : {}) });
  return out;
}
function answerRaw(r, q, lang = 'fr', mem = {}) {
  q = String(q);
  const w = W[lang] || W.fr, list = issues(r), n = canon(norm(q)), B = [];
  const idx = f => list.indexOf(f) + 1;
  const name = f => `${w.finding(idx(f))} · ${f.title}`;
  const where = f => (f.where?.length ? `${w.at} : ${f.where.slice(0, 3).join(', ')}` : '').replace(' : ', lang === 'fr' ? ' : ' : ': ');
  const fixBlocks = f => {
    B.push({ p: `${w.fixIs} ${f.fix}` });
    if (f.autofix && !f.autofix.shared) { B.push({ p: `${w.patch} ${f.autofix.line} (${f.autofix.file}) :`.replace(' :', lang === 'fr' ? ' :' : ':') }); B.push({ code: `- ${f.autofix.before.trim()}\n+ ${f.autofix.after.trim()}` }); B.push({ p: f.autofix.note || w.patchNote }); }
    else B.push({ p: w.noPatch });
  };
  const has = re => re.test(n);
  if (has(/^(merci|thanks?|thank you|super|parfait|top|ok merci|cool)\b/)) return { blocks: [{ p: w.thanks }] };
  if (has(/^(bonjour|salut|hello|hi|hey|coucou)\b/) && n.length < 20) return { blocks: [{ p: w.hello }, { p: w.help }, { ol: w.ideas.slice(0, 4) }] };
  // Lexique : « c'est quoi une XSS ? », « what is CORS »
  const askDef = /c.?est quoi|qu.?est.ce|ca veut dire|veut dire|signifie|definition|what (is|are|does)|meaning|means/.test(n);
  const terms = GLOSS_RE.filter(([, re]) => re.test(n)).map(([k]) => k);
  if (terms.length && (askDef || n.split(/\s+/).length <= 3)) {
    const g = GLOSS[lang] || GLOSS.fr;
    for (const k of terms.slice(0, 2)) B.push({ p: w.gloss(g[k][0], g[k][1]) });
    const mine = list.filter(x => terms.some(k => family(x) === k || (k === 'rce' && family(x) === 'cmd') || (k === 'reentrancy' && /reentr|réentr/i.test(x.title))));
    if (mine.length) B.push({ p: w.glossMine(mine.map(x => `${w.finding(idx(x))} (${x.title})`).join(', ')) });
    return { blocks: B, focus: mine[0] || mem.focus };
  }
  if (/(fiable|fiabilite|confiance|reliable|trust|se tromper|can you be wrong)/.test(n)) return { blocks: [{ p: w.trust }] };
  if (!list.length) return { blocks: [{ p: w.none }] };
  // Suite de la conversation : « la suivante », « et après ? », « previous »
  if (/\b(suivante?|d.?apres|apres|prochaine?|next|autre)\b/.test(n) && !/\d/.test(n)) {
    const i = mem.focus ? list.indexOf(mem.focus) : -1;
    if (i >= list.length - 1 && i >= 0) return { blocks: [{ p: w.last }], focus: mem.focus };
    q = `problème ${i + 2}`; mem = { ...mem, focus: null };
  } else if (/\b(precedente?|avant|previous)\b/.test(n) && !/\d/.test(n)) {
    const i = mem.focus ? list.indexOf(mem.focus) : 0;
    if (i <= 0) return { blocks: [{ p: w.first1 }], focus: list[0] };
    q = `problème ${i}`; mem = { ...mem, focus: null };
  }
  // Urgence
  if (/\b(urgent|urgence|inquiet|inquieter|worry|worried|emergency)\b|(est.ce|c.?est|is it) (grave|serious)/.test(n) && !/(faille|probleme|issue|alerte) ?\d|\b\d\b|pourquoi|why/.test(n)) {
    const c = list.filter(x => x.sev === 'crit' || x.sev === 'high').length;
    B.push({ p: c ? w.urgentYes(c, r.attack?.worst) : list.some(x => x.sev === 'med') ? w.urgentMid : w.urgentNo });
    if (c) B.push({ ol: list.filter(x => x.sev === 'crit' || x.sev === 'high').slice(0, 5).map(x => `${x.title}${x.where?.[0] ? ` (${x.where[0]})` : ''}`) });
    return { blocks: B, focus: list[0] };
  }
  // Temps de correction
  if (/combien de temps|temps pour|duree|how long|time to fix|effort/.test(n)) {
    const est = x => x.autofix && !x.autofix.shared ? [3, 10] : EFFORT[family(x)] || EFFORT.generic;
    const one = /\d|cette|celle|this|that/.test(n) ? pick(list, q, mem) : null;
    if (one) { B.push({ p: name(one) }); B.push({ p: one.autofix && !one.autofix.shared ? w.effortAuto : w.effort(...est(one)) }); return { blocks: B, focus: one }; }
    const [a, b] = list.reduce(([s1, t1], x) => { const [u, v] = est(x); return [s1 + u, t1 + v]; }, [0, 0]);
    B.push({ p: w.effortAll(a, b, list.length) });
    return { blocks: B };
  }
  // Tous les correctifs prêts
  if (/(tous|toutes|all|chaque|every).{0,20}(correctif|corrig|fix|patch)|(correctif|fixes|patches).{0,12}(tous|all)/.test(n)) {
    const fx = list.filter(x => x.autofix && !x.autofix.shared);
    if (!fx.length) return { blocks: [{ p: w.noAllFix }] };
    B.push({ p: w.allFix(fx.length) });
    for (const x of fx) { B.push({ p: `${name(x)} · ${x.autofix.file}:${x.autofix.line}` }); B.push({ code: `- ${x.autofix.before.trim()}\n+ ${x.autofix.after.trim()}` }); }
    return { blocks: B, focus: fx[0] };
  }

  const wantSum = has(/resum|summar|en bref|overview|bilan|tl;?dr|recap/);
  const wantFirst = has(/commencer|commence|priorit|d'abord|en premier|urgent|start|first|begin|order|ordre/) && !has(/premier(e)? (faille|probleme)|first (issue|one)/);
  const wantScore = has(/\bscore\b|\bnote\b|sur 100|out of 100/);
  const wantCount = has(/combien|how many|nombre de/);
  const wantFp = has(/faux positif|fausse alerte|false (positive|alarm)|vraiment|really|sur que|sure|certain|se trompe|wrong|erreur de clawdtrust/);
  const wantAtk = has(/pirate|hacker|hackeur|attaqu|attack|exploit|risque|risk|que peut|what can|consequence/);
  const wantFix = has(/corrig|repar|regler|fix|patch|solution|resoudre|solve|comment (faire|on fait)|how (do|to|can)|remplacer|replace/);
  const wantWhere = has(/\bou\b|where|quelle ligne|which line|ligne|line|fichier|file|endroit/) && !wantFix;
  const wantSimple = has(/simple|simplement|debutant|beginner|comprends pas|comprend pas|don'?t understand|eli5|enfant|kid|c'?est quoi|what is|qu'?est.ce|veut dire|mean|explique|explain/);
  const wantWhy = has(/pourquoi|why|grave|serious|danger|important/);

  if (wantSum || (wantCount && !wantFirst)) {
    const c = list.filter(x => x.sev === 'crit' || x.sev === 'high').length;
    B.push({ p: w.sum(list.length, c, r.score) });
    B.push({ ol: list.slice(0, 8).map(x => `${x.title} (${w.sev[x.sev] || x.sev})`) });
    if (r.attack?.worst) B.push({ p: `${w.atkHead} ${r.attack.worst}` });
    return { blocks: B };
  }
  if (wantScore) { B.push({ p: w.score(r.score, r.head) }); B.push({ p: w.scoreHow }); return { blocks: B }; }
  const f = pick(list, q, mem);
  if (wantFirst && !f) {
    B.push({ p: w.first });
    B.push({ ol: list.slice(0, 5).map(x => `${x.title}${x.where?.[0] ? ` (${x.where[0]})` : ''} : ${x.fix}`.replace(' : ', lang === 'fr' ? ' : ' : ': ')) });
    return { blocks: B, focus: list[0] };
  }
  if (wantAtk && !f && r.attack?.chain?.length) {
    B.push({ p: r.attack.title });
    B.push({ ol: r.attack.chain.map(c => `${c.gain} (${c.title})`) });
    if (r.attack.worst) B.push({ p: r.attack.worst });
    return { blocks: B };
  }
  const target = f || (wantFix || wantWhere || wantWhy || wantSimple || wantFp || wantAtk ? list[0] : null);
  if (!target) { B.push({ p: w.help }); B.push({ ol: w.ideas }); return { blocks: B }; }
  if (!f && list.length > 1 && /\b(\d{1,2})\b/.test(n)) { B.push({ p: w.noFind }); B.push({ ol: list.map(x => x.title) }); return { blocks: B }; }

  B.push({ p: name(target) });
  const st = story(target, lang);
  if (wantWhere) {
    if (target.where?.length) B.push({ p: where(target) });
    if (st.length) B.push({ ol: st }); else if (target.snippet?.length) B.push({ code: target.snippet.join('\n') });
    return { blocks: B, focus: target };
  }
  if (wantFp) {
    const steps = (target.snippet || []).map(lineOf).filter(([l]) => l);
    const sure = target.flow || (target.confidence ?? 50) >= 70 || target.sev === 'crit';
    B.push({ p: sure ? w.fpYes : w.fpMaybe });
    if (target.flow && steps.length) B.push({ p: w.fpFlow(steps[0][0], steps.at(-1)[0]) });
    else if (sure) B.push({ p: w.fpRule }); else B.push({ p: w.fpWhy });
    if (target.learned) B.push({ p: w.fpVotes(target.learned) });
    if (!target.flow) B.push({ p: w.fpCheck });
    B.push({ p: w.fpVote });
    return { blocks: B, focus: target };
  }
  if (wantAtk) {
    const a = target.attack;
    if (!a) B.push({ p: w.noAtk });
    else { B.push({ p: `${w.atkHead} (${a.who})` }); B.push({ ol: a.steps }); B.push({ p: `${w.gain} : ${a.gain} · ${w.cost} : ${a.impact} · ${w.time} : ${a.time}`.replaceAll(' : ', lang === 'fr' ? ' : ' : ': ') }); }
    return { blocks: B, focus: target };
  }
  if (wantFix && !wantSimple) { if (st.length) B.push({ ol: st }); fixBlocks(target); return { blocks: B, focus: target }; }
  // explication : simple, puis le chemin réel dans le code, pourquoi c'est grave, et la correction
  B.push({ p: `${w.simpleHead} ${w.simple[family(target)] || w.simple.generic}` });
  if (st.length) B.push({ ol: st });
  else if (target.where?.length) B.push({ p: where(target) });
  B.push({ p: `${w.whyHead} ${target.why} ${w.gravity(w.sev[target.sev] || target.sev)}` });
  fixBlocks(target);
  return { blocks: B, focus: target };
}

// Une phrase en langage naturel, et pas du code, une adresse ou un lien ?
export function isQuestion(text) {
  const s = text.trim();
  if (!s || s.length > 400 || s.split('\n').length > 3) return false;
  if (/^(https?:\/\/|www\.)|^[\w-]+(\.[\w-]+)+(\/\S*)?$|^(0x[0-9a-f]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/i.test(s)) return false;
  if (/[{};]|=>|<\/?\w+[\s>]|\b(function|def|class|import|require|SELECT|const|let|var|return|public|private)\b|\w\(.*\)\s*$/.test(s) && !/\?\s*$/.test(s)) return false;
  return /\?\s*$/.test(s) || /^(pourquoi|comment|ou|quoi|quel|quelle|quels|est-ce|c'est|explique|resume|dis|montre|par quoi|combien|why|how|where|what|which|is|are|can|could|should|explain|summari[sz]e|tell|show|merci|thanks|bonjour|hello|salut|hi)\b/i.test(norm(s)) || s.split(/\s+/).length >= 3;
}
export const ideas = lang => (W[lang] || W.fr).ideas;
