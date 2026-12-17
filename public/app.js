// Application ClawdTrust : analyse, historique, équipe, compte, limite hebdomadaire, abonnement.
import { $, esc, short, api, toast, login, logout, connect, pay, applyTheme, getLang, setLang, WALLETS } from './wallet.js';
import './fx.js';
import { answer, isQuestion, story, ideas } from './chat.js';
import { typeOut, finishTyping } from './typewriter.js';
import { startWork } from './work.js';
import { openSettings } from './settings.js';
import { startTour, tourSeen } from './tour.js';
import { startVideoChat, wantsText, answerText } from './videochat.js';
const CHAT = { report: null, mem: {} }; // dernier rapport, pour en discuter

/* ---------- Langue ---------- */
const FR = {
  tabScan: 'Analyser', tabHistory: 'Historique', tabTeam: 'Équipe', analyze: 'Analyser', privNote: 'Mode privé : cette analyse ne sera pas gardée dans ton historique.',
  mFile: 'Fichiers (ZIP, APK, code)', mRepo: 'Lien GitHub', mSite: 'Site web', mApi: 'API', mAddr: 'Adresse crypto', mVs: 'Extension VS Code', mCi: 'Intégrations CI',
  mOcr: 'Image en texte', mBg: 'Retirer le fond', mVid: 'Vidéo animée', mImg: 'Créer une image', sOcr: 'Lire le texte d\'une image', sBg: 'Retirer le fond d\'une image', ocrTitle: 'Texte trouvé', words: 'mots', noText: 'Aucun texte trouvé dans cette image. Essaie une photo plus nette.', copyText: 'Copier le texte', dlTxt: 'Télécharger .txt', ocrWait: 'Lecture du texte', ocrEdit: 'Tu peux corriger le texte avant de le copier.',
  bgTitle: 'Fond retiré', before: 'Avant', after: 'Après', tol: 'Tolérance', holes: 'Retirer aussi l\'intérieur (lettres, anneaux)', crop: 'Recadrer au sujet', tapHint: 'Touche une zone restante pour la retirer.', undo: 'Annuler la touche', dlPng: 'Télécharger le PNG', copyImg: 'Copier l\'image', bgTip: 'Idéal pour les logos, produits et captures sur fond uni. Rien n\'est envoyé : tout se fait sur ton appareil.', imgWhat: 'Que faire avec cette image ?', notImg: 'Choisis une image (PNG, JPEG, WebP).', bgWork: 'Détourage', imgCopied: 'Image copiée', ocrDemo: 'La lecture de texte se fait sur le site ClawdTrust déployé.',
  perkGh: 'Connexion GitHub : analyse de tes dépôts privés', ghPro: 'La connexion GitHub est réservée à ClawdTrust Pro.', ghConnect: 'Connecter GitHub', ghRepos: 'Mes dépôts GitHub', ghOptSub: 'Dépôts privés compris', ghOff: 'Retirer GitHub', ghFind: 'Chercher un dépôt…', ghConnected: 'GitHub connecté', ghNone: 'Aucun dépôt trouvé.', ghPrivate: 'Privé', ghWho: 'Connecté en tant que', ghNeedLogin: 'Connecte-toi pour relier GitHub.', ghOffDone: 'GitHub retiré', ghScanning: 'Analyse de',
  atkTitle: 'Simulation d\'attaque', atkSub: 'Ce que ferait un pirate avec ces failles. Simulation à partir du rapport : aucune attaque n\'est envoyée.', atkWorst: 'Pire scénario', atkHow: 'Comment un pirate l\'exploiterait', atkWho: 'Qui', atkGain: 'Il obtient', atkCost: 'Ce que ça te coûte', atkEase: 'Facilité', atkTime: 'Délai', atkStep: 'Étape',
  trialTitle: 'Offre gratuite : pour tester seulement', trialText: 'Le mode gratuit sert à découvrir ClawdTrust, pas à un travail normal. Pour analyser tes projets régulièrement, passe à ClawdTrust Pro : limite bien plus haute, fichiers jusqu\'à 100 Mo, historique, équipes et mode approfondi.', trialShort: 'Offre gratuite : pour tester, pas pour un travail régulier.',
  askHint: 'Pose-moi une question sur ce rapport', dataPath: 'Le chemin de la donnée', askPh: 'Pose une question ou envoie un autre code…',
  recents: 'Récents', greet: 'Qu\'est-ce qu\'on vérifie aujourd\'hui ?', newScan: 'Nouvelle analyse', pro: 'ClawdTrust Pro', home: 'Accueil', settings: 'Paramètres', tour: 'Visite guidée', language: 'Langue', theme: 'Thème', auto: 'Auto', light: 'Clair', dark: 'Sombre',
  signIn: 'Se connecter', signInSub: 'Ton portefeuille prouve qui tu es. Aucune transaction, aucun frais.', close: 'Fermer', ciSub: 'Analyse chaque pull request. Copie l\'extrait dans ton dépôt.', copy: 'Copier', copied: 'Copié',
  ph: 'Lien GitHub, URL, adresse ou code…', phRepo: 'https://github.com/organisation/projet', phSite: 'exemple.com', phApi: 'https://api.exemple.com/v1', phAddr: 'Adresse Solana, Ethereum ou Bitcoin', phFile: 'Ajoute un message (facultatif)…',
  sGh: 'Analyser un dépôt GitHub', sZip: 'Envoyer un projet', sSite: 'Tester un site', sApi: 'Vérifier une API', sDemo: 'Exemple vulnérable',
  mAuto: 'Auto', mAutoD: 'Choisit selon ce que tu envoies', mFast: 'Rapide', mFastD: 'Règles locales, sans réseau · 1×', mDeep: 'Approfondi', mDeepD: 'Dépendances, licences, analyse détaillée · 2×',
  wait: 'Analyse en cours…', waitRepo: 'Lecture du dépôt (jusqu\'à une minute)…', waitUp: 'Envoi et analyse',
  inSummary: 'En résumé', facts: 'Détails de l\'analyse', solution: 'Solution', ready: 'Correctif prêt', apply: 'Copier', patchAll: 'correctif(s) prêt(s) pour ce projet', dlPatch: 'Télécharger le patch',
  useful: 'Utile', fp: 'Faux positif', isRight: 'Cette alerte est-elle juste ?', thanks: 'Merci, ClawdTrust en tient compte.', quality: 'Qualité du code', qualityD: 'N\'affecte pas le score de sécurité.', cleanup: 'Nettoyage automatique', copyReport: 'Copier le rapport',
  week: 'Utilisation hebdomadaire', resets: 'Se réinitialise', notUsed: 'Pas encore utilisée cette semaine.', used: 'utilisés', ofWeek: 'de la semaine utilisée', goPro: 'Passer à Pro · dès 6 $/mois', tierPick: 'Choisis ton offre', tierCur: 'Offre actuelle', tierUse: m => m === 1 ? 'Usage de base' : `${m} fois l'usage de Pro`, tierWeek: n => `${n.toLocaleString('fr-FR')} points d'analyse par semaine`, perMonth: '/mois', proUntil: 'Pro jusqu\'au', free: 'Gratuit', guest: 'Invité', guestSub: 'Connecte-toi pour garder ton historique.',
  logout: 'Se déconnecter', logoutAll: 'Se déconnecter partout', connectWallet: 'Se connecter', limitHit: 'Limite atteinte', proSub: 'Comme les offres de Claude : plus tu prends haut, plus tu peux utiliser ClawdTrust. Payé en crypto, vérifié directement sur la blockchain.',
  perk1: 'Limite hebdomadaire bien plus haute', perk2: 'Fichiers et APK jusqu\'à 100 Mo (10 Mo en gratuit)', perk3: 'Historique, équipes (5 places), journal d\'audit', perk4: 'De quoi utiliser le mode Approfondi (dépendances, licences) toute la semaine', perkMcp: 'ClawdTrust dans ton IA : Claude, ChatGPT, Grok, Cursor, VS Code (jusqu\'à 10 clés)', perkImg: n => `Création d'images sur notre serveur : ${n} par jour`, perkAll: 'Pour tout le monde, même en gratuit : vidéos motion, retrait de fond, image en texte, analyse de sites et d\'API.', payWith: 'Payer avec', payOff: 'Le paiement n\'est pas encore activé sur ce serveur.', demoPay: 'Démo : l\'abonnement se prend sur le site ClawdTrust déployé (USDC sur Arc ou Solana, SOL, ou CLT −20 %).',
  stQuote: 'Préparation du paiement…', stSign: 'Confirme dans ton portefeuille…', stConfirm: 'Vérification sur la blockchain…', welcomePro: 'Bienvenue dans ClawdTrust', mustLogin: 'Connecte-toi d\'abord pour t\'abonner.',
  personal: 'Personnel', noHistory: 'Aucune analyse pour l\'instant.', loginHistory: 'Connecte-toi pour retrouver tes analyses.', loginTeam: 'Connecte-toi pour créer ou rejoindre une équipe.',
  createTeam: 'Créer une équipe', createSub: 'Réservé aux abonnés Pro. Jusqu\'à 5 places incluses.', teamName: 'Nom de l\'équipe', create: 'Créer', joinTeam: 'Rejoindre une équipe', joinSub: 'Colle le code d\'invitation reçu.', join: 'Rejoindre', code: 'Code',
  members: 'Membres', invite: 'Inviter', inviteSub: 'Le lien est valable 7 jours et ne sert qu\'une fois.', makeLink: 'Créer le lien', auditT: 'Journal d\'audit', intact: 'Chaîne intacte', broken: 'Chaîne modifiée', exportCsv: 'Exporter (CSV)', load: 'Charger',
  scanFor: 'Analyser au nom de cette équipe', remove: 'Retirer', leave: 'Quitter', you: 'toi', roles: { owner: 'Propriétaire', admin: 'Admin', member: 'Membre', viewer: 'Lecteur' },
  emptyErr: 'Colle un lien, une adresse, du code ou ajoute un fichier.', offline: 'Le serveur ClawdTrust ne répond pas.', cancelled: 'Action annulée.', joined: 'Tu as rejoint l\'équipe',
  ocrHint: 'Touche + puis choisis une image : ClawdTrust lit son texte.', kinds: { file: 'Fichier', repo: 'GitHub', site: 'Site web', api: 'API', address: 'Adresse', code: 'Code' },
};
const EN = {
  tabScan: 'Analyze', tabHistory: 'History', tabTeam: 'Team', analyze: 'Analyze', privNote: 'Private mode: this analysis won\'t be saved in your history.',
  mFile: 'Files (ZIP, APK, code)', mRepo: 'GitHub link', mSite: 'Website', mApi: 'API', mAddr: 'Crypto address', mVs: 'VS Code extension', mCi: 'CI integrations',
  mOcr: 'Image to text', mBg: 'Remove background', mVid: 'Motion video', mImg: 'Create an image', sOcr: 'Read text from an image', sBg: 'Remove an image background', ocrTitle: 'Text found', words: 'words', noText: 'No text found in this image. Try a sharper photo.', copyText: 'Copy text', dlTxt: 'Download .txt', ocrWait: 'Reading the text', ocrEdit: 'You can fix the text before copying it.',
  bgTitle: 'Background removed', before: 'Before', after: 'After', tol: 'Tolerance', holes: 'Also remove enclosed areas (letters, rings)', crop: 'Crop to subject', tapHint: 'Tap a leftover area to remove it.', undo: 'Undo tap', dlPng: 'Download PNG', copyImg: 'Copy image', bgTip: 'Best for logos, products and screenshots on a plain background. Nothing is uploaded: it all runs on your device.', imgWhat: 'What should I do with this image?', notImg: 'Choose an image (PNG, JPEG, WebP).', bgWork: 'Cutting out', imgCopied: 'Image copied', ocrDemo: 'Text reading runs on the deployed ClawdTrust site.',
  perkGh: 'GitHub connection: scan your private repositories', ghPro: 'GitHub connection is for ClawdTrust Pro.', ghConnect: 'Connect GitHub', ghRepos: 'My GitHub repositories', ghOptSub: 'Private repositories included', ghOff: 'Disconnect GitHub', ghFind: 'Search a repository…', ghConnected: 'GitHub connected', ghNone: 'No repository found.', ghPrivate: 'Private', ghWho: 'Signed in as', ghNeedLogin: 'Sign in to link GitHub.', ghOffDone: 'GitHub disconnected', ghScanning: 'Scanning',
  atkTitle: 'Attack simulation', atkSub: 'What a hacker would do with these flaws. Simulated from the report: no attack is sent.', atkWorst: 'Worst case', atkHow: 'How a hacker would exploit it', atkWho: 'Who', atkGain: 'They get', atkCost: 'What it costs you', atkEase: 'Ease', atkTime: 'Time', atkStep: 'Step',
  trialTitle: 'Free plan: for testing only', trialText: 'The free plan is for trying ClawdTrust, not for regular work. To scan your projects routinely, go Pro: much higher limit, files up to 100 MB, history, teams and deep mode.', trialShort: 'Free plan: for testing, not for regular work.',
  askHint: 'Ask me a question about this report', dataPath: 'How the data travels', askPh: 'Ask a question or send more code…',
  recents: 'Recents', greet: 'What should we check today?', newScan: 'New analysis', pro: 'ClawdTrust Pro', home: 'Home', settings: 'Settings', tour: 'Guided tour', language: 'Language', theme: 'Theme', auto: 'Auto', light: 'Light', dark: 'Dark',
  signIn: 'Sign in', signInSub: 'Your wallet proves who you are. No transaction, no fees.', close: 'Close', ciSub: 'Scan every pull request. Copy the snippet into your repository.', copy: 'Copy', copied: 'Copied',
  ph: 'GitHub link, URL, address or code…', phRepo: 'https://github.com/org/project', phSite: 'example.com', phApi: 'https://api.example.com/v1', phAddr: 'Solana, Ethereum or Bitcoin address', phFile: 'Add a message (optional)…',
  sGh: 'Scan a GitHub repo', sZip: 'Upload a project', sSite: 'Test a website', sApi: 'Check an API', sDemo: 'Vulnerable example',
  mAuto: 'Auto', mAutoD: 'Picks based on what you send', mFast: 'Fast', mFastD: 'Local rules, no network · 1×', mDeep: 'Deep', mDeepD: 'Dependencies, licenses, detailed analysis · 2×',
  wait: 'Analyzing…', waitRepo: 'Reading the repository (up to a minute)…', waitUp: 'Uploading and analyzing',
  inSummary: 'In short', facts: 'Analysis details', solution: 'Fix', ready: 'Fix ready', apply: 'Copy', patchAll: 'fix(es) ready for this project', dlPatch: 'Download the patch',
  useful: 'Useful', fp: 'False positive', isRight: 'Is this alert right?', thanks: 'Thanks, ClawdTrust will take it into account.', quality: 'Code quality', qualityD: 'Does not affect the security score.', cleanup: 'Automatic cleanup', copyReport: 'Copy the report',
  week: 'Weekly usage', resets: 'Resets', notUsed: 'Not used yet this week.', used: 'used', ofWeek: 'of the week used', goPro: 'Go Pro · from $6/month', tierPick: 'Pick your plan', tierCur: 'Current plan', tierUse: m => m === 1 ? 'Base usage' : `${m}× Pro usage`, tierWeek: n => `${n.toLocaleString('en-US')} scan points per week`, perMonth: '/month', proUntil: 'Pro until', free: 'Free', guest: 'Guest', guestSub: 'Sign in to keep your history.',
  logout: 'Sign out', logoutAll: 'Sign out everywhere', connectWallet: 'Sign in', limitHit: 'Limit reached', proSub: 'Like Claude\'s plans: the higher you go, the more you can use ClawdTrust. Paid in crypto, checked directly on the blockchain.',
  perk1: 'Much higher weekly limit', perk2: 'Files and APKs up to 100 MB (10 MB on free)', perk3: 'History, teams (5 seats), audit log', perk4: 'Room to use Deep mode (dependencies, licenses) all week', perkMcp: 'ClawdTrust in your AI: Claude, ChatGPT, Grok, Cursor, VS Code (up to 10 keys)', perkImg: n => `Image creation on our server: ${n} per day`, perkAll: 'For everyone, even free: motion videos, background removal, image to text, website and API scans.', payWith: 'Pay with', payOff: 'Payments are not enabled on this server yet.', demoPay: 'Demo: subscribe on the deployed ClawdTrust site (USDC on Arc or Solana, SOL, or CLT −20%).',
  stQuote: 'Preparing the payment…', stSign: 'Confirm in your wallet…', stConfirm: 'Checking on the blockchain…', welcomePro: 'Welcome to ClawdTrust', mustLogin: 'Sign in first to subscribe.',
  personal: 'Personal', noHistory: 'No analysis yet.', loginHistory: 'Sign in to find your analyses.', loginTeam: 'Sign in to create or join a team.',
  createTeam: 'Create a team', createSub: 'For Pro subscribers. Up to 5 seats included.', teamName: 'Team name', create: 'Create', joinTeam: 'Join a team', joinSub: 'Paste the invitation code you received.', join: 'Join', code: 'Code',
  members: 'Members', invite: 'Invite', inviteSub: 'The link is valid for 7 days and works once.', makeLink: 'Create link', auditT: 'Audit log', intact: 'Chain intact', broken: 'Chain modified', exportCsv: 'Export (CSV)', load: 'Load',
  scanFor: 'Analyze on behalf of this team', remove: 'Remove', leave: 'Leave', you: 'you', roles: { owner: 'Owner', admin: 'Admin', member: 'Member', viewer: 'Viewer' },
  emptyErr: 'Paste a link, an address, code or add a file.', offline: 'The ClawdTrust server is not responding.', cancelled: 'Cancelled.', joined: 'You joined the team',
  ocrHint: 'Tap + and pick an image: ClawdTrust reads its text.', kinds: { file: 'File', repo: 'GitHub', site: 'Website', api: 'API', address: 'Address', code: 'Code' },
};
let lang = getLang();
const t = k => (lang === 'fr' ? FR : EN)[k] ?? EN[k] ?? k;
const fmtDate = (ms, opts = { weekday: 'long', hour: '2-digit', minute: '2-digit' }) => new Date(ms).toLocaleString(lang === 'fr' ? 'fr-FR' : 'en-US', opts);

/* ---------- État ---------- */
// création d'images : « Bientôt » tant que le moteur n'est pas installé sur le serveur
let IMG_READY = false;
if (!window.CT_DEMO) fetch('/api/imagine', { credentials: 'same-origin' }).then(r => r.json()).then(j => { if (j.ready) { IMG_READY = true; document.querySelectorAll('[data-tool="imagine"]').forEach(e => { e.classList.remove('off'); e.removeAttribute('aria-disabled'); e.removeAttribute('tabindex'); }); } }).catch(() => {});
const S = { me: null, mode: 'auto', kind: null, file: null, priv: localStorage.getItem('ct-private') === '1', team: localStorage.getItem('ct-team') || null, wallet: null, hist: 'me' };
const SEV = { crit: ['Critique', 'Critical'], high: ['Élevé', 'High'], med: ['Moyen', 'Medium'], low: ['Faible', 'Low'], pq: ['Quantique', 'Quantum'], ok: ['Bon point', 'Good'], info: ['Info', 'Info'] };
const sevName = s => (SEV[s] || SEV.info)[lang === 'fr' ? 0 : 1];
const I = (n, c = 'i') => `<svg class="${c}"><use href="#${n}"/></svg>`;
const ICON = { ocr: I('scan-text'), cut: I('cutout'), gh: I('branch'), file: I('doc'), globe: I('globe'), api: I('braces'), bug: I('alert'), check: I('check', 'i check'), rocket: I('rings'), bolt: I('bars'), bulb: I('radar') };
const MODE_ICON = { auto: 'rings', fast: 'bars', deep: 'radar' };
const COLON = () => (lang === 'fr' ? ' :' : ':');
const LOAD = '<span class="ld-dots"><i></i><i></i><i></i><i></i></span>';
// Étapes montrées pendant une analyse : ce que le moteur fait vraiment, dans l'ordre
const PLANS = {
  fr: {
    repo: u => [[`Récupère le dépôt ${u}`], ['Choisit les fichiers à lire'], ['Cherche les clés, les mots de passe et les injections'], ['Suit les données d\'un fichier à l\'autre'], ['Vérifie les dépendances et leurs failles connues'], ['Rédige le rapport et les corrections']],
    site: u => [[`Ouvre ${u}`], ['Lit le certificat et les en-têtes de sécurité'], ['Cherche les fichiers oubliés en ligne'], ['Analyse les scripts de la page'], ['Vérifie les e-mails du domaine (SPF, DMARC)'], ['Rédige le rapport et les corrections']],
    api: u => [[`Appelle l'API ${u}`], ['Lit sa description (OpenAPI)'], ['Teste l\'accès sans identifiant et le partage entre sites (CORS)'], ['Rédige le rapport et les corrections']],
    address: u => [[`Lit l'adresse ${u}`], ['Regarde le programme et ses droits'], ['Cherche les signes d\'arnaque connus'], ['Rédige le rapport']],
    code: () => [['Lit le code'], ['Cherche les clés, les mots de passe et les injections'], ['Suit le trajet des données'], ['Rédige le rapport et les corrections']],
    file: n => [[`Envoie ${n}`], ['Ouvre l\'archive et choisit les fichiers à lire'], ['Cherche les clés, les mots de passe et les injections'], ['Suit les données d\'un fichier à l\'autre'], ['Vérifie les dépendances et leurs failles connues'], ['Rédige le rapport et les corrections']],
  },
  en: {
    repo: u => [[`Fetches the repository ${u}`], ['Picks the files to read'], ['Looks for keys, passwords and injections'], ['Follows data from file to file'], ['Checks dependencies for known flaws'], ['Writes the report and the fixes']],
    site: u => [[`Opens ${u}`], ['Reads the certificate and security headers'], ['Looks for files left online'], ['Analyzes the page scripts'], ['Checks the domain email setup (SPF, DMARC)'], ['Writes the report and the fixes']],
    api: u => [[`Calls the API ${u}`], ['Reads its description (OpenAPI)'], ['Tests access without credentials and cross-site sharing (CORS)'], ['Writes the report and the fixes']],
    address: u => [[`Reads the address ${u}`], ['Looks at the program and its permissions'], ['Looks for known scam signs'], ['Writes the report']],
    code: () => [['Reads the code'], ['Looks for keys, passwords and injections'], ['Follows the data path'], ['Writes the report and the fixes']],
    file: n => [[`Uploads ${n}`], ['Opens the archive and picks the files to read'], ['Looks for keys, passwords and injections'], ['Follows data from file to file'], ['Checks dependencies for known flaws'], ['Writes the report and the fixes']],
  },
};
// Ce que le rapport a trouvé, en une ou deux lignes pour le résumé
function workNotes(r) {
  const n = {}; for (const x of r.f || []) if (!['ok', 'info'].includes(x.sev) && !x.tentative) n[x.sev] = (n[x.sev] || 0) + 1;
  const total = Object.values(n).reduce((a, b) => a + b, 0), fr = lang === 'fr';
  const names = fr ? { crit: 'critique', high: 'élevé', med: 'moyen', low: 'faible', pq: 'post-quantique' } : { crit: 'critical', high: 'high', med: 'medium', low: 'low', pq: 'post-quantum' };
  const parts = Object.entries(n).map(([k, v]) => `${v} ${names[k] || k}`);
  return [...(r.facts || []).slice(0, 3).map(([a, b]) => `${a} : ${b}`), total ? (fr ? `${total} problème${total > 1 ? 's' : ''} trouvé${total > 1 ? 's' : ''} (${parts.join(', ')})` : `${total} issue${total > 1 ? 's' : ''} found (${parts.join(', ')})`) : (fr ? 'Aucun problème trouvé' : 'No issue found'), `${fr ? 'Score' : 'Score'} : ${Number(r.score) || 0}/100`];
}

/* ---------- Langue / thème ---------- */
function applyLang() {
  setLang(lang);
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
  setPlaceholder(); renderSugg(); renderModes(); renderDrawer(); syncSeg();
  if (!$('#tab-history').hidden) loadHistory();
  if (!$('#tab-team').hidden) renderTeam();
}
function syncSeg() {
  document.querySelectorAll('#langSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === lang));
  const th = localStorage.getItem('ct-theme') || 'system';
  document.querySelectorAll('#themeSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === th));
}
$('#langSeg').addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v) { lang = v; applyLang(); } });
$('#themeSeg').addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v) { applyTheme(v); syncSeg(); } });
applyTheme();

/* ---------- Onglets ---------- */
function showTab(name) {
  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
  for (const n of ['scan', 'history', 'team']) $(`#tab-${n}`).hidden = n !== name;
  $('#dock').hidden = name !== 'scan';
  $('#empty').hidden = name !== 'scan' || !!$('#thread').children.length;
  setTimeout(() => setBlank?.(), 0);
  if (name === 'history') loadHistory();
  if (name === 'team') renderTeam();
  scrollTo({ top: 0 });
}
document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); });

/* ---------- Mode privé ---------- */
function syncPriv() {
  $('#privBtn').classList.toggle('on', S.priv); $('#privBtn').setAttribute('aria-pressed', String(S.priv));
  $('#privNote').hidden = !S.priv;
}
$('#privBtn').addEventListener('click', () => { S.priv = !S.priv; localStorage.setItem('ct-private', S.priv ? '1' : '0'); syncPriv(); toast(S.priv ? t('privNote') : (lang === 'fr' ? 'Mode privé désactivé.' : 'Private mode off.'), 2000); });

/* ---------- Suggestions, menus ---------- */
const DEMO = `const express = require('express');\nconst app = express();\nconst STRIPE_KEY = "sk_live_51Habc0Demo0Key0Example0Only0xyzABCDEFG";\napp.get('/user', (req, res) => {\n  db.query("SELECT * FROM users WHERE id=" + req.query.id);\n});\ndocument.getElementById('out').innerHTML = location.hash.slice(1);`;
function renderSugg() {
  const items = [['gh', 'sGh', () => pickKind('repo')], ['ocr', 'sOcr', () => pickTool('ocr')], ['cut', 'sBg', () => pickTool('bg')], ['file', 'sZip', () => pickKind('file')], ['globe', 'sSite', () => pickKind('site')], ['api', 'sApi', () => pickKind('api')], ['bug', 'sDemo', () => { setKind(null); $('#input').value = DEMO; autosize(); $('#input').focus(); }]];
  const box = $('#sugg'); box.textContent = '';
  for (const [ic, k, fn] of items) { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = ICON[ic] + `<span>${esc(t(k))}</span>`; b.addEventListener('click', fn); box.append(b); }
}
const menus = ['#plusMenu', '#modeMenu'];
function openMenu(sel, anchor) {
  const m = $(sel), open = m.hidden;
  menus.forEach(x => { $(x).hidden = true; });
  if (!open) return;
  m.hidden = false;
  const r = anchor.getBoundingClientRect(), mh = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = Math.max(8, r.top - mh - 10) + 'px';
}
document.addEventListener('click', e => { if (!e.target.closest('.menu,#plusBtn,#modeBtn')) menus.forEach(x => { $(x).hidden = true; }); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { menus.forEach(x => { $(x).hidden = true; }); closeSheets(); closeDrawer(); } });
$('#plusBtn').addEventListener('click', e => openMenu('#plusMenu', e.currentTarget));
$('#modeBtn').addEventListener('click', e => openMenu('#modeMenu', e.currentTarget));
$('#plusMenu').addEventListener('click', e => { if (e.target.closest('[data-gh]')) { $('#plusMenu').hidden = true; githubAction(); return; } const b = e.target.closest('[data-pick]'); if (b) { pickKind(b.dataset.pick); $('#plusMenu').hidden = true; } const tl = e.target.closest('[data-tool]'); if (tl) { pickTool(tl.dataset.tool); $('#plusMenu').hidden = true; } });
function renderModes() {
  const m = $('#modeMenu'); m.textContent = '';
  for (const [id, ic, n, d, badge] of [['deep', 'bulb', 'mDeep', 'mDeepD'], ['fast', 'bolt', 'mFast', 'mFastD'], ['auto', 'rocket', 'mAuto', 'mAutoD']]) {
    const b = document.createElement('button'); b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', String(S.mode === id));
    b.innerHTML = `${ICON[ic]}<span><b>${esc(t(n))}${badge ? `<span class="badge">${badge}</span>` : ''}</b><small>${esc(t(d))}</small></span>${ICON.check}`;
    b.addEventListener('click', () => { S.mode = id; renderModes(); m.hidden = true; });
    m.append(b);
  }
  $('#modeName').textContent = t({ auto: 'mAuto', fast: 'mFast', deep: 'mDeep' }[S.mode]);
  $('#modeIcon use').setAttribute('href', `#${MODE_ICON[S.mode]}`);
}
function pickKind(k) { if (k === 'file') return $('#file').click(); setKind(k); $('#input').focus(); }
function setKind(k) {
  S.kind = k;
  $('#kindChip').hidden = !k || k === 'file';
  if (k && k !== 'file') $('#kindChip').innerHTML = `${esc(t('kinds')[k])}${I('close', 'i sm')}`;
  setPlaceholder();
}
$('#kindChip').addEventListener('click', () => setKind(null));
function setPlaceholder() { $('#input').placeholder = S.file ? t('phFile') : CHAT.report && !S.kind ? t('askPh') : t({ repo: 'phRepo', site: 'phSite', api: 'phApi', address: 'phAddr' }[S.kind] || 'ph'); }
$('#file').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; S.file = f; $('#attach').hidden = false; $('#attachName').textContent = `${f.name} · ${(f.size / 1e6).toFixed(1)} ${lang === 'fr' ? 'Mo' : 'MB'}`; setKind('file'); });
$('#attachX').addEventListener('click', () => { S.file = null; $('#file').value = ''; $('#attach').hidden = true; setKind(null); });
const autosize = () => { const i = $('#input'); i.style.height = 'auto'; i.style.height = Math.min(i.scrollHeight, innerHeight * 0.4) + 'px'; };
$('#input').addEventListener('input', autosize);
$('#input').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !/Android|iPhone|iPad/i.test(navigator.userAgent) && $('#input').value.split('\n').length === 1 && !/[{};]/.test($('#input').value)) { e.preventDefault(); $('#composer').requestSubmit(); } });
['dragover', 'drop'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); if (ev === 'drop' && e.dataTransfer.files[0]) { const dt = new DataTransfer(); dt.items.add(e.dataTransfer.files[0]); $('#file').files = dt.files; $('#file').dispatchEvent(new Event('change')); } }));

/* ---------- Analyse ---------- */
function detect(text) {
  const s = text.trim();
  if (/^(https?:\/\/)?(www\.)?github\.com\/[\w.-]+\/[\w.-]+/i.test(s)) return 'repo';
  if (/^(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44}|bc1[02-9ac-hj-np-z]{11,71}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/.test(s)) return 'address';
  if (/^https?:\/\/\S+$/i.test(s) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(s)) return /\/(api|v\d+|graphql|rest)\b|swagger|openapi/i.test(s) ? 'api' : 'site';
  return 'code';
}
const thread = $('#thread');
/* Discussion à propos du dernier rapport : réponses calculées sur l'appareil, aucune IA externe */
function chatReply(q) {
  bubble(esc(q), 'msg-user');
  const a = answer(CHAT.report, q, lang, CHAT.mem);
  if (a.focus) CHAT.mem.focus = a.focus;
  const html = a.blocks.map(b => b.p ? `<p>${esc(b.p)}</p>` : b.ol ? `<ol>${b.ol.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : `<pre class="snip">${esc(b.code)}</pre>`).join('');
  const d = bubble(html, 'msg-bot');
  typeOut(d, { seconds: 2.2 });
  if (a.blocks.some(b => b.code)) { const c = document.createElement('button'); c.className = 'btn sm'; c.textContent = t('copy'); c.addEventListener('click', e => copy(a.blocks.find(b => b.code).code.split('\n').filter(l => l.startsWith('+ ')).map(l => l.slice(2)).join('\n'), e.target)); d.append(c); }
}
function askChips(box) {
  const c = document.createElement('div'); c.className = 'askrow';
  c.innerHTML = `<small>${esc(t('askHint'))}</small>${ideas(lang).slice(0, 3).map(x => `<button type="button" class="kindchip">${esc(x)}</button>`).join('')}`;
  c.addEventListener('click', e => { const b = e.target.closest('button'); if (b) chatReply(b.textContent); });
  box.append(c);
}
function bubble(html, cls) { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; thread.append(d); $('#empty').hidden = true; $('#sugg').hidden = true; d.scrollIntoView({ behavior: 'smooth', block: 'end' }); return d; }
$('#composer').addEventListener('submit', async e => {
  finishTyping(); // un nouveau message : la réponse en cours s'affiche d'un coup
  e.preventDefault();
  const text = $('#input').value.trim();
  if (wantsText() && text) { $('#input').value = ''; autosize(); return answerText(text); } // réponse à une question de ClawdTrust (vidéo)
  if (!S.file && !text) return toast(t('emptyErr'));
  if (S.file && /^image\//.test(S.file.type)) { const f = S.file; $('#attachX').click(); return askImage(f); }
  // « crée une image de… » / « create an image of… » : la description part directement dans l'outil
  const imgAsk = IMG_READY && !S.file && !S.kind && /^\s*(?:(?:cr[ée]e|g[ée]n[èe]re|fais|dessine|imagine)[- ]?(?:moi|nous)?\s+une\s+image|(?:create|generate|make|draw)\s+(?:me\s+)?an?\s+(?:image|picture))\s*(?:de|d'|du|des|of|:)?\s*(.*)$/is.exec(text);
  if (imgAsk) { bubble(esc(text), 'msg-user'); $('#input').value = ''; autosize(); showTab('scan'); return import('./imagine.js').then(m => m.startImagine({ bubble, esc, lang, I, LOAD, toast, saveBlob, openPro, runBg, prompt: imgAsk[1].trim(), openStudio: prefill => import('./motion/ui.js').then(v => v.openVideoTool({ bubble, lang, esc, saveBlob, I, prefill })) })); }
  if (!S.file && !S.kind && CHAT.report && isQuestion(text)) { $('#input').value = ''; autosize(); return chatReply(text); }
  const kind = S.file ? 'file' : S.kind || detect(text);
  const opts = { mode: S.mode, private: S.priv, ...(S.team ? { team: S.team } : {}) };
  const label = S.file ? `${I('attach', 'i sm')} ${esc(S.file.name)}` : kind === 'code' ? `<span class="mono">${esc(text.split('\n').slice(0, 6).join('\n'))}${text.split('\n').length > 6 ? '\n…' : ''}</span>` : esc(text);
  bubble(label, 'msg-user');
  const P = PLANS[lang] || PLANS.fr, W = startWork(bubble, { lang, plan: P[kind](S.file ? S.file.name : text.length > 60 ? text.slice(0, 57) + '…' : text) }).auto();
  $('#sendBtn').disabled = true;
  const file = S.file;
  $('#input').value = ''; autosize(); if (file) $('#attachX').click(); else setKind(null);
  try {
    let r;
    if (file) {
      const res = await fetch('/api/scan-zip', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/octet-stream', 'x-ct-lang': lang, 'x-file-name': encodeURIComponent(file.name), 'x-ct-mode': opts.mode, 'x-ct-private': opts.private ? '1' : '0', ...(opts.team ? { 'x-ct-team': opts.team } : {}) }, body: file });
      r = await res.json().catch(() => ({ err: res.status === 413 ? (lang === 'fr' ? 'Fichier trop gros.' : 'File too large.') : (lang === 'fr' ? 'Réponse illisible du serveur.' : 'Unreadable server response.') }));
    } else {
      const ep = { repo: ['/api/scan-repo', { url: text }], site: ['/api/scan-site', { url: text }], api: ['/api/scan-api', { url: text }], address: ['/api/scan-address', { address: text }], code: ['/api/scan-repo', { code: text }] }[kind];
      const res = await fetch(ep[0], { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-ct-lang': lang }, body: JSON.stringify({ ...ep[1], ...opts }) });
      r = await res.json().catch(() => ({ err: res.status === 504 ? (lang === 'fr' ? 'L\'analyse a pris trop de temps.' : 'The analysis took too long.') : (lang === 'fr' ? 'Réponse illisible du serveur.' : 'Unreadable server response.') }));
    }
    if (r.usage && S.me) { S.me.usage = r.usage; renderUsage(); }
    if (r.historyId) loadRecents();
    if (r.err) { W.fail(r.err); return errorCard(r); }
    W.finish(workNotes(r));
    CHAT.report = r; CHAT.mem = {}; setPlaceholder();
    const rep = report(r); thread.append(rep); rep.scrollIntoView({ behavior: 'smooth', block: 'start' }); typeOut(rep);
  } catch { W.fail(t('offline')); errorCard({ err: t('offline') }); }
  finally { $('#sendBtn').disabled = false; }
});
function errorCard(r) {
  const d = document.createElement('div'); d.className = 'errcard';
  d.innerHTML = `<p class="eh">${I('alert')}<b>${esc(r.usage && r.usage.left === 0 || /[Ll]imite|[Ll]imit/.test(r.err) ? t('limitHit') : (lang === 'fr' ? 'Analyse impossible' : 'Analysis failed'))}</b></p><p>${esc(r.err)}</p>`;
  if (r.usage && !r.usage.pro) { const b = document.createElement('button'); b.className = 'btn dark'; b.textContent = t('goPro'); b.addEventListener('click', openPro); d.append(b); }
  thread.append(d); d.scrollIntoView({ behavior: 'smooth', block: 'end' });
}

/* ---------- Rendu du rapport ---------- */
const cleanLabel = x => { const a = x.agent || ''; if (/Mémoire|minifié/i.test(a)) return x.bundle ? (lang === 'fr' ? 'Dans le code de l\'application' : 'In the app code') : ''; if (a.startsWith('Agent ')) return (lang === 'fr' ? 'Contrôle : ' : 'Check: ') + a.slice(6).toLowerCase(); if (x.flow) return x.crossFile ? (lang === 'fr' ? 'Donnée suivie entre fichiers' : 'Data followed across files') : (lang === 'fr' ? 'Donnée suivie dans le code' : 'Data followed in the code'); return ''; };
async function download(name, text) {
  // Dans le lecteur d'artefacts, le fichier passe par sa fonction d'enregistrement (extension .txt autorisée)
  if (window.CT_DEMO && window.claude?.use) {
    const d = await window.claude.use('downloads').catch(() => null);
    if (d) { try { await d.save({ filename: name + '.txt', data: text }); } catch (e) { if (e?.code !== 'declined') toast(lang === 'fr' ? 'Téléchargement impossible ici.' : 'Download unavailable here.'); } return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function copy(text, btn) { try { await navigator.clipboard.writeText(text); if (btn) { const o = btn.textContent; btn.textContent = t('copied'); setTimeout(() => { btn.textContent = o; }, 1500); } } catch { toast('Copie impossible'); } }
function finding(r, x) {
  const k = SEV[x.sev] ? x.sev : 'info', el = document.createElement('article'); el.className = `f s-${k}`;
  const lab = cleanLabel(x);
  el.innerHTML = `<h4><span class="chip">${esc(sevName(k))}</span>${esc(x.title)}</h4>${lab ? `<p class="lab">${esc(lab)}</p>` : ''}${x.where?.length ? `<p class="where">${esc(x.where.slice(0, 6).join(' · '))}${x.where.length > 6 ? ` … +${x.where.length - 6}` : ''}</p>` : ''}<p>${esc(x.why)}</p>${x.snippet ? `<pre class="snip">${esc(x.snippet.join('\n'))}</pre>` : ''}<p class="fix"><b>${esc(t('solution'))}${COLON()} </b>${esc(x.fix)}</p>${x.kb ? `<p class="kb"><a href="${esc(x.kb.url)}" target="_blank" rel="noopener">${esc(x.kb.cwe)}</a> · ${esc(x.kb.owasp)}</p>` : ''}`;
  const st = story(x, lang);
  if (st.length) { const p = document.createElement('div'); p.className = 'path'; p.innerHTML = `<b>${esc(t('dataPath'))}</b><ol>${st.map(s => `<li>${esc(s)}</li>`).join('')}</ol>`; el.querySelector('.snip')?.replaceWith(p); }
  if (x.attack) {
    const a = x.attack, d = document.createElement('details'); d.className = 'atk';
    d.innerHTML = `<summary>${I('alert', 'i sm')}<span>${esc(t('atkHow'))}</span><span class="ease e${a.easeLevel}">${esc(a.ease)}</span></summary>
      <p class="awho"><b>${esc(t('atkWho'))}${COLON()}</b> ${esc(a.who)}</p>
      <ol class="asteps">${a.steps.map(st => `<li>${esc(st)}</li>`).join('')}</ol>
      <div class="agrid"><div><small>${esc(t('atkGain'))}</small><b>${esc(a.gain)}</b></div><div><small>${esc(t('atkCost'))}</small><b>${esc(a.impact)}</b></div><div><small>${esc(t('atkTime'))}</small><b>${esc(a.time)}</b></div></div>`;
    el.append(d);
  }
  if (x.autofix && !x.autofix.shared) {
    const d = document.createElement('div'); d.className = 'diffbox';
    d.innerHTML = `<div class="h">${I('diff', 'i sm')}${esc(t('ready'))} <span class="muted mono">${esc(x.autofix.file)}:${x.autofix.line}</span><button class="btn sm">${I('copy', 'i sm')}${esc(t('apply'))}</button></div><pre><span class="m">- ${esc(x.autofix.before.trim())}</span>\n<span class="p">+ ${esc(x.autofix.after.trim())}</span></pre>${x.autofix.note ? `<small>${esc(x.autofix.note)}</small>` : ''}`;
    d.querySelector('button').addEventListener('click', e => copy(x.autofix.after, e.target));
    el.append(d);
  }
  if (!['ok', 'info'].includes(k)) {
    const fb = document.createElement('div'); fb.className = 'fb';
    fb.innerHTML = `<span>${esc(t('isRight'))}</span><button class="btn sm" data-v="ok">${esc(t('useful'))}</button><button class="btn sm" data-v="fp">${esc(t('fp'))}</button>`;
    fb.addEventListener('click', e => { const v = e.target.dataset.v; if (!v) return; fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rule: x.rule || x.title.replace(/\d+([.,]\d+)*/g, '#'), verdict: v }) }).catch(() => {}); fb.textContent = t('thanks'); });
    el.append(fb);
  }
  return el;
}
function report(r) {
  const box = document.createElement('div'); box.className = 'rep';
  const c = r.score >= 75 ? 'ok' : r.score >= 45 ? 'med' : 'crit';
  box.innerHTML = `<div class="verdict"><div class="ring s-${c}"><span>${Number(r.score)}</span></div><div><p class="tg">${esc(r.target)}</p><h3>${esc(r.head)}</h3><p>${esc(r.sub || '')}</p></div></div>`;
  box.querySelector('.ring').style.setProperty('--v', String(Number(r.score) || 0));
  const real = r.f.filter(x => !['ok', 'info'].includes(x.sev) && !x.tentative && x.cat !== 'qualite');
  if (real.length) {
    const top = [...new Map(real.filter(x => x.sev === 'crit' || x.sev === 'high').map(x => [x.rule || x.title, x])).values()].slice(0, 3);
    if (top.length) { const s = document.createElement('div'); s.className = 'summary'; s.innerHTML = `<b>${esc(t('inSummary'))}</b><ol>${top.map(x => `<li>${esc(x.fix)}</li>`).join('')}</ol>`; box.append(s); }
  }
  if (r.attack?.chain?.length) {
    const a = r.attack, sim = document.createElement('section'); sim.className = 'sim';
    sim.innerHTML = `<div class="simh"><span class="simic">${I('alert')}</span><div><b>${esc(t('atkTitle'))}</b><small>${esc(t('atkSub'))}</small></div></div>
      <p class="simq">${esc(a.title)}</p>
      <ol class="chain">${a.chain.map((c, i) => `<li class="s-${esc(c.sev)}"><span class="n">${i + 1}</span><div><b>${esc(c.gain)}</b><small>${esc(c.title)}${c.where ? ` · <span class="mono">${esc(c.where)}</span>` : ''}</small></div><span class="meta"><span class="ease e${c.easeLevel}">${esc(c.ease)}</span><small>${esc(c.time)}</small></span></li>`).join('')}</ol>
      ${a.worst ? `<p class="worst">${I('alert', 'i sm')}<span><b>${esc(t('atkWorst'))}${COLON()}</b> ${esc(a.worst)}</span></p>` : ''}`;
    box.append(sim);
    requestAnimationFrame(() => sim.classList.add('go'));
  }
  if (r.fixPatch) {
    const n = r.f.filter(x => x.autofix && !x.autofix.shared).length, p = document.createElement('div'); p.className = 'patchbar';
    p.innerHTML = `${I('diff', 'i sm')}<span>${n} ${esc(t('patchAll'))}</span><span class="grow"></span><button class="btn sm dark">${I('download', 'i sm')}${esc(t('dlPatch'))}</button>`;
    p.querySelector('button').addEventListener('click', () => download('clawdtrust-fix.diff', r.fixPatch));
    box.append(p);
  }
  if (r.facts?.length) { const d = document.createElement('details'); d.className = 'facts'; d.innerHTML = `<summary>${esc(t('facts'))}</summary><div class="fgrid">${r.facts.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>`; box.append(d); }
  for (const x of r.f.filter(x => x.cat !== 'qualite')) box.append(finding(r, x));
  const q = r.f.filter(x => x.cat === 'qualite');
  if (q.length || r.patch) {
    const s = document.createElement('section'); s.className = 'qual';
    s.innerHTML = `<h4>${esc(t('quality'))} · ${q.length}</h4><p class="muted">${esc(t('qualityD'))}</p>`;
    if (r.patch) { const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = `${t('cleanup')} (.diff)`; b.addEventListener('click', () => download('clawdtrust-cleanup.diff', r.patch)); s.append(b); }
    q.forEach(x => s.append(finding(r, x)));
    box.append(s);
  }
  const foot = document.createElement('div'); foot.className = 'cost';
  if (r.usage) {
    foot.innerHTML = `<span>${r.cost ? `−${r.cost} · ` : ''}${r.usage.percent} % ${esc(t('ofWeek'))}</span><span class="bar"><i></i></span><button class="btn sm">${esc(t('copyReport'))}</button>`;
    foot.querySelector('.bar i').style.setProperty('--w', r.usage.percent + '%');
  } else foot.innerHTML = `<button class="btn sm">${esc(t('copyReport'))}</button>`;
  foot.querySelector('button').addEventListener('click', e => copy(`ClawdTrust · ${r.target}\nScore${lang === 'fr' ? ' : ' : ': '}${r.score}/100 · ${r.head}\n\n` + r.f.filter(x => x.sev !== 'ok').map(x => `[${sevName(x.sev)}] ${x.title}${x.where ? `\n  ${x.where.join(', ')}` : ''}\n${x.why}\n${t('solution')}${lang === 'fr' ? ' : ' : ': '}${x.fix}`).join('\n\n'), e.target));
  box.append(foot);
  if (r.f.some(x => !['ok', 'info'].includes(x.sev) && x.cat !== 'qualite')) askChips(box);
  if (r.usage && !r.usage.pro) {
    const n = document.createElement('div'); n.className = 'trialnote';
    n.innerHTML = `<span class="tic">${I('seal')}</span><div><b>${esc(t('trialTitle'))}</b><p>${esc(t('trialText'))}</p><button class="btn dark sm">${esc(t('goPro'))}</button></div>`;
    n.querySelector('button').addEventListener('click', openPro);
    box.append(n);
  }
  return box;
}

/* ---------- Menu latéral : compte et limite ---------- */
// Sur ordinateur (comme l'interface de Claude) : barre latérale fixe, repliable ; sur mobile : tiroir
/* Clavier du téléphone : l'en-tête reste en haut de la zone visible, la zone de saisie juste au-dessus du clavier */
if (window.visualViewport) {
  const vv = window.visualViewport, root = document.documentElement;
  const fit = () => {
    const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop);
    root.style.setProperty('--vvtop', vv.offsetTop + 'px');
    root.style.setProperty('--kb', kb + 'px');
    document.body.classList.toggle('kbd', kb > 80 || vv.height < innerHeight * 0.75);
  };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
}
const wide = matchMedia('(min-width: 1024px)');
const openDrawer = () => { if (wide.matches) { document.body.classList.toggle('side-off'); try { localStorage.setItem('ct-side', document.body.classList.contains('side-off') ? 'off' : 'on'); } catch { /* */ } return; } $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); $('#scrim').hidden = false; };
const closeDrawer = () => { if (wide.matches) return; $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); $('#scrim').hidden = true; };
try { if (localStorage.getItem('ct-side') === 'off') document.body.classList.add('side-off'); } catch { /* */ }
const syncSide = () => $('#drawer').setAttribute('aria-hidden', wide.matches ? 'false' : String(!$('#drawer').classList.contains('open')));
wide.addEventListener('change', syncSide); syncSide();
$('#menuBtn').addEventListener('click', openDrawer);
$('#sideToggle').addEventListener('click', () => (wide.matches ? openDrawer() : closeDrawer()));
const setBlank = () => { document.body.classList.toggle('blank', !$('#tab-scan').hidden && !$('#thread').children.length); const i = $('#input'); if (!i.value) i.style.height = ''; };
new MutationObserver(setBlank).observe($('#thread'), { childList: true }); setBlank();
async function loadRecents() {
  const box = $('#recents'), list = $('#recentList');
  if (!S.me?.user) { box.hidden = true; return; }
  try {
    const { items } = await api('/api/history');
    box.hidden = !items.length; list.textContent = '';
    for (const it of items.slice(0, 15)) {
      const b = document.createElement('button'); b.className = 'ritem';
      b.innerHTML = `<span>${esc(it.target)}</span><small>${Number(it.score)}</small>`;
      b.addEventListener('click', () => { showTab('history'); closeDrawer(); });
      list.append(b);
    }
  } catch { box.hidden = true; }
}
$('#scrim').addEventListener('click', closeDrawer);
$('#drawer').addEventListener('click', e => {
  const a = e.target.closest('[data-act]')?.dataset.act;
  if (a === 'new') { thread.textContent = ''; CHAT.report = null; CHAT.mem = {}; setPlaceholder(); $('#sugg').hidden = false; showTab('scan'); closeDrawer(); $('#input').focus(); }
  if (a === 'pro') { closeDrawer(); openPro(); }
  if (a === 'github') { closeDrawer(); githubAction(); }
  if (a === 'settings') { closeDrawer(); settings(); }
  if (a === 'tour') { closeDrawer(); tour(); }
});
function tour() { showTab('scan'); startTour({ lang, theme: localStorage.getItem('ct-theme') || 'system', setLang: v => { lang = v; applyLang(); }, setTheme: v => { applyTheme(v); syncSeg(); } }); }
function settings(section) { openSettings({ S, tour, lang: () => lang, setLang: v => { lang = v; applyLang(); }, syncTheme: syncSeg, login: () => openSheet('walletSheet'), openPro, logout: async () => { await logout().catch(() => {}); location.reload(); } }, section); }
function renderDrawer() { renderWho(); renderUsage(); loadRecents(); }
function renderWho() {
  const u = S.me?.user, who = $('#who'), foot = $('#dfoot');
  if (!u) {
    who.innerHTML = `<div class="av glass"><span class="lg lg-glyph lg-ct"></span></div><div><b>${esc(t('guest'))}</b><small class="muted">${esc(t('guestSub'))}</small></div>`;
    foot.innerHTML = `<button class="btn dark wide" id="dLogin">${esc(t('connectWallet'))}</button>`;
    $('#dLogin').addEventListener('click', () => { closeDrawer(); openSheet('walletSheet'); });
    return;
  }
  const logo = u.wallet && WALLETS[u.wallet] ? WALLETS[u.wallet].logo : u.kind === 'sso' ? '' : 'lg lg-glyph lg-ct';
  who.innerHTML = `<div class="av glass">${logo ? `<span class="${logo}"></span>` : I('lock')}</div><div><b>${esc(u.email || u.name || short(u.address))}</b>${u.plan.pro ? `<span class="pill pro">Pro</span> <small class="muted">${esc(t('proUntil'))} ${esc(fmtDate(u.plan.until, { day: 'numeric', month: 'short', year: 'numeric' }))}${u.plan.via && u.plan.via !== 'abonnement' ? ` · ${esc(u.plan.via)}` : ''}</small>` : `<span class="pill">${esc(t('free'))}</span>`}</div>`;
  foot.innerHTML = `<button class="btn wide" id="dOut">${I('logout', 'i sm')}${esc(t('logout'))}</button><button class="btn sm wide" id="dOutAll">${esc(t('logoutAll'))}</button>`;
  $('#dOut').addEventListener('click', async () => { await logout().catch(() => {}); location.reload(); });
  $('#dOutAll').addEventListener('click', async () => { await api('/api/auth/logout-all', { method: 'POST' }).catch(() => {}); location.reload(); });
}
function renderUsage() {
  const u = S.me?.usage, el = $('#usage');
  if (!u) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<div class="t"><span>${esc(t('week'))}</span><span>${u.percent} %</span></div><div class="meter${u.percent >= 80 ? ' warn' : ''}"><i></i></div><small>${u.resetAt ? `${esc(t('resets'))} ${esc(fmtDate(u.resetAt))}` : esc(t('notUsed'))}</small>${u.pro ? '' : `<p class="trialtag">${esc(t('trialShort'))}</p><button class="btn dark wide" id="uPro">${esc(t('goPro'))}</button>`}`;
  el.querySelector('.meter i').style.setProperty('--w', u.percent + '%');
  $('#uPro')?.addEventListener('click', () => { closeDrawer(); openPro(); });
  $('#proItem').hidden = !!u.pro;
}

/* ---------- Fenêtres ---------- */
function openSheet(id) { closeSheets(); $('#' + id).classList.add('open'); }
function closeSheets() { document.querySelectorAll('.sheet.open').forEach(s => s.classList.remove('open')); }
document.querySelectorAll('.sheet').forEach(s => s.addEventListener('click', e => { if (e.target === s || e.target.closest('[data-close]')) closeSheets(); }));
document.addEventListener('click', e => { const o = e.target.closest('[data-open]'); if (o) { menus.forEach(x => { $(x).hidden = true; }); closeDrawer(); openSheet(o.dataset.open); if (o.dataset.open === 'ciSheet') ci('github'); } });
document.querySelectorAll('#walletSheet [data-login]').forEach(b => b.addEventListener('click', async () => {
  const span = b.querySelector('small'), old = span.textContent; span.textContent = lang === 'fr' ? 'Signature en attente' : 'Waiting for signature';
  try { const r = await login(b.dataset.login); S.wallet = r.wallet; closeSheets(); await refresh(); toast(lang === 'fr' ? 'Connecté' : 'Signed in'); afterLogin?.(); afterLogin = null; }
  catch (e) { if (!e.silent) toast(e.code === 4001 || /reject|refus|denied|cancel/i.test(e.message) ? t('cancelled') : e.message); }
  finally { span.textContent = old; }
}));
let afterLogin = null;

/* Abonnement : Pro, Plus (3 × Pro), Max (10 × Plus) */
let payMethod = null, payTier = 'pro';
const TIERS_DEF = { pro: { usd: 6, mult: 1, name: 'Pro', weekly: 500 }, plus: { usd: 10, mult: 3, name: 'Plus', weekly: 1500 }, max: { usd: 30, mult: 30, name: 'Max', weekly: 15000 } };
function openPro() {
  if (!S.me?.user && !window.CT_DEMO) { afterLogin = openPro; openSheet('walletSheet'); return toast(t('mustLogin')); }
  $('#proSub').textContent = t('proSub');
  const T = S.me?.tiers || TIERS_DEF, cur = S.me?.usage?.pro ? S.me.usage.tier : null;
  let tb = $('#tiers'); if (!tb) { tb = document.createElement('div'); tb.id = 'tiers'; tb.className = 'tiers'; $('#perks').before(tb); }
  tb.innerHTML = `<b class="vh">${esc(t('tierPick'))}</b>`;
  for (const [k, v] of Object.entries(T)) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'opt tier' + (k === payTier ? ' sel' : '');
    b.innerHTML = `<span><b>${esc(v.name)}</b>${k === cur ? ` <span class="pill pro">${esc(t('tierCur'))}</span>` : ''}<small>${esc(t('tierUse')(v.mult))} · ${esc(t('tierWeek')(v.weekly))}</small></span><span class="end">${v.usd} $<small>${esc(t('perMonth'))}</small></span>`;
    b.addEventListener('click', () => { payTier = k; openPro(); }); tb.append(b);
  }
  const tierUsd = T[payTier]?.usd || 6;
  // avantages de l'offre choisie (les images n'apparaissent que si le moteur est installé)
  const nImg = T[payTier]?.images || 0;
  $('#perks').innerHTML = ['perk1', 'perk2', 'perkGh', 'perkMcp', 'perk3', 'perk4'].map(k => `<li>${esc(t(k))}</li>`).join('')
    + (nImg ? `<li>${esc(t('perkImg')(nImg))}</li>` : '') + `<li class="muted">${esc(t('perkAll'))}</li>`;
  const ms = S.me.methods || [], box = $('#methods'); box.textContent = '';
  $('#payState').hidden = true;
  if (!ms.length) { box.innerHTML = `<p class="muted">${esc(t(window.CT_DEMO ? 'demoPay' : 'payOff'))}</p>`; $('#payBtns').textContent = ''; return openSheet('proSheet'); }
  const LOGO = { 'usdc-arc': 'lg lg-usdc', 'usdc-sol': 'lg lg-usdc', sol: 'lg lg-glyph lg-sol', clt: 'lg lg-clt' };
  payMethod = payMethod && ms.some(m => m.id === payMethod) ? payMethod : ms[0].id;
  for (const m of ms) {
    const b = document.createElement('button'); b.className = 'opt' + (m.id === payMethod ? ' sel' : '');
    b.innerHTML = `<span class="${LOGO[m.id]}"></span><span>${esc(m.label)}<small>${esc(m.network)}${m.discount ? ` · −${Math.round(m.discount * 100)} %` : ''}</small></span><span class="end">${(tierUsd * (m.discount ? 1 - m.discount : 1)).toFixed(2)} $</span>`;
    b.addEventListener('click', () => { payMethod = m.id; openPro(); });
    box.append(b);
  }
  const m = ms.find(x => x.id === payMethod), btns = $('#payBtns'); btns.textContent = '';
  for (const w of m.wallet === 'evm' ? ['metamask'] : ['phantom', 'solflare']) {
    const b = document.createElement('button'); b.className = 'btn wide' + (w === 'phantom' || w === 'metamask' ? ' dark' : '');
    b.innerHTML = `<span class="${WALLETS[w].logo}"></span><span>${esc(t('payWith'))} ${WALLETS[w].name} · ${(tierUsd * (m.discount ? 1 - m.discount : 1)).toFixed(2)} $</span>`;
    b.addEventListener('click', () => doPay(m, w));
    btns.append(b);
  }
  openSheet('proSheet');
}
async function doPay(m, w) {
  const st = $('#payState'); st.hidden = false;
  const step = s => { st.innerHTML = `${LOAD}<span>${esc(t({ quote: 'stQuote', sign: 'stSign', confirm: 'stConfirm' }[s]))}</span>`; };
  document.querySelectorAll('#payBtns button').forEach(b => { b.disabled = true; });
  try {
    const wallet = S.wallet && S.wallet.name === w ? S.wallet : await connect(w);
    S.wallet = wallet;
    const r = await pay(m.id, wallet, step, payTier);
    S.me.user = r.user; S.me.usage = r.usage; renderDrawer();
    st.innerHTML = `${I('ok')}<span>${esc(t('welcomePro'))} ${esc((S.me?.tiers || TIERS_DEF)[payTier]?.name || 'Pro')}. ${esc(t('proUntil'))} ${esc(fmtDate(r.user.plan.until, { day: 'numeric', month: 'long', year: 'numeric' }))}</span>`;
  } catch (e) { st.innerHTML = `${I('alert')}<span>${esc(e.code === 4001 || /reject|refus|denied|cancel/i.test(e.message) ? t('cancelled') : e.message)}</span>`; }
  finally { document.querySelectorAll('#payBtns button').forEach(b => { b.disabled = false; }); }
}

/* Intégrations CI */
const CI = {
  github: `# .github/workflows/clawdtrust.yml\nname: ClawdTrust\non: [pull_request, push]\npermissions:\n  contents: read\n  pull-requests: write\n  security-events: write\njobs:\n  scan:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n        with: { fetch-depth: 0 }\n      - uses: ClawdTrust/clawdtrust@v1\n        with:\n          echec-si: high`,
  gitlab: `# .gitlab-ci.yml\ninclude:\n  - remote: https://raw.githubusercontent.com/ClawdTrust/clawdtrust/main/ci/gitlab-ci.yml`,
  bitbucket: '# bitbucket-pipelines.yml\n# Copie le fichier ci/bitbucket-pipelines.yml du dépôt ClawdTrust.\n# Rapport + annotations dans l\'onglet Reports de chaque pull request.',
  cli: `# Analyse locale, sans serveur\nnode cli.js . --echec-si high\n\n# Appliquer les correctifs sûrs\nnode cli.js . --fix\n\n# Patch, SBOM, formats GitLab / Bitbucket / SARIF\nnode cli.js . --patch fix.diff --format sbom --sortie sbom.json`,
};
function ci(v) { document.querySelectorAll('#ciSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); $('#ciCode').textContent = CI[v]; }
$('#ciSeg').addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v) ci(v); });
$('#ciCopy').addEventListener('click', e => copy($('#ciCode').textContent, e.target));

/* ---------- Historique ---------- */
async function loadHistory() {
  const list = $('#histList'), seg = $('#histSeg');
  if (!S.me?.user) { seg.textContent = ''; list.innerHTML = `<div class="card"><p>${esc(t('loginHistory'))}</p><button class="btn dark" id="hLogin">${esc(t('connectWallet'))}</button></div>`; $('#hLogin').addEventListener('click', () => openSheet('walletSheet')); return; }
  const teams = S.me.user.teams || [];
  seg.innerHTML = [['me', t('personal')], ...teams.map(x => [x.id, x.name])].map(([v, n]) => `<button data-v="${esc(v)}" class="${v === S.hist ? 'on' : ''}">${esc(n)}</button>`).join('');
  seg.hidden = !teams.length;
  seg.onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v) { S.hist = v; loadHistory(); } };
  list.innerHTML = `<p class="wait">${LOAD}</p>`;
  try {
    const { items } = await api('/api/history' + (S.hist !== 'me' ? `?team=${encodeURIComponent(S.hist)}` : ''));
    if (!items.length) { list.innerHTML = `<p class="muted">${esc(t('noHistory'))}</p>`; return; }
    list.textContent = '';
    for (const it of items) {
      const c = it.score >= 75 ? 'ok' : it.score >= 45 ? 'med' : 'crit';
      const row = document.createElement('div'); row.className = 'hitem';
      row.innerHTML = `<span class="sc s-${c}">${Number(it.score)}</span><span><b>${esc(it.target)}</b><small>${esc((t('kinds')[it.kind] || it.kind))} · ${esc(fmtDate(it.at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</small></span><span class="cnt">${it.counts.crit ? `<i class="c">${it.counts.crit}</i>` : ''}${it.counts.high ? `<i class="h">${it.counts.high}</i>` : ''}</span>`;
      const det = document.createElement('div'); det.className = 'hdetail'; det.hidden = true;
      det.innerHTML = `<p class="m0"><b>${esc(it.head)}</b></p>` + it.top.map(x => `<div><span class="pill">${esc(sevName(x.sev))}</span><span>${esc(x.title)}${x.fixable ? ` ${I('diff', 'i sm')}` : ''}<br><small class="muted mono">${esc((x.where || []).join(' · '))}</small></span></div>`).join('');
      row.addEventListener('click', () => { det.hidden = !det.hidden; });
      list.append(row, det);
    }
  } catch (e) { list.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}

/* ---------- Équipe ---------- */
async function renderTeam() {
  const v = $('#teamView');
  if (!S.me?.user) { v.innerHTML = `<h2>${esc(t('tabTeam'))}</h2><div class="card"><p>${esc(t('loginTeam'))}</p><button class="btn dark" id="tLogin">${esc(t('connectWallet'))}</button></div>`; $('#tLogin').addEventListener('click', () => openSheet('walletSheet')); return; }
  const teams = S.me.user.teams || [];
  if (!teams.length) {
    v.innerHTML = `<h2>${esc(t('tabTeam'))}</h2>
      <div class="card"><h3>${esc(t('createTeam'))}</h3><p>${esc(t('createSub'))}</p><div class="field"><input id="tName" placeholder="${esc(t('teamName'))}" maxlength="60"><button class="btn dark" id="tCreate">${esc(t('create'))}</button></div></div>
      <div class="card"><h3>${esc(t('joinTeam'))}</h3><p>${esc(t('joinSub'))}</p><div class="field"><input id="tCode" placeholder="${esc(t('code'))}"><button class="btn" id="tJoin">${esc(t('join'))}</button></div></div>`;
    $('#tCreate').addEventListener('click', async () => { try { await api('/api/teams', { method: 'POST', body: { name: $('#tName').value } }); await refresh(); renderTeam(); } catch (e) { e.status === 402 ? openPro() : toast(e.message); } });
    $('#tJoin').addEventListener('click', () => joinCode($('#tCode').value.trim()));
    return;
  }
  const tid = S.teamView && teams.some(x => x.id === S.teamView) ? S.teamView : teams[0].id;
  S.teamView = tid;
  let team;
  try { team = (await api(`/api/teams/${tid}`)).team; } catch (e) { v.innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  const admin = ['owner', 'admin'].includes(team.role), me = S.me.user.id, R = t('roles');
  v.innerHTML = `<h2>${esc(team.name)} <span class="pill">${esc(R[team.role])}</span></h2>
    ${teams.length > 1 ? `<div class="seg" id="tSeg">${teams.map(x => `<button data-v="${esc(x.id)}" class="${x.id === tid ? 'on' : ''}">${esc(x.name)}</button>`).join('')}</div>` : ''}
    <div class="card"><label class="segrow"><span>${esc(t('scanFor'))}</span><input type="checkbox" id="tFor" ${S.team === tid ? 'checked' : ''}></label></div>
    <div class="card"><h3>${esc(t('members'))} · ${team.members.length}</h3><div id="tMembers"></div></div>
    ${admin ? `<div class="card"><h3>${esc(t('invite'))}</h3><p>${esc(t('inviteSub'))}</p><div class="field"><select id="iRole" class="role"><option value="member">${esc(R.member)}</option><option value="viewer">${esc(R.viewer)}</option>${team.role === 'owner' ? `<option value="admin">${esc(R.admin)}</option>` : ''}</select><button class="btn dark" id="iMake">${esc(t('makeLink'))}</button></div><pre class="code mono" id="iOut" hidden></pre></div>
    <div class="card"><h3>${esc(t('auditT'))} <span id="aBadge"></span></h3><div class="field"><button class="btn" id="aLoad">${esc(t('load'))}</button><a class="btn" href="/api/teams/${esc(tid)}/audit?format=csv">${esc(t('exportCsv'))}</a></div><div class="audit" id="aList"></div></div>` : ''}`;
  $('#tSeg')?.addEventListener('click', e => { const x = e.target.closest('button')?.dataset.v; if (x) { S.teamView = x; renderTeam(); } });
  $('#tFor').addEventListener('change', e => { S.team = e.target.checked ? tid : null; localStorage.setItem('ct-team', S.team || ''); toast(e.target.checked ? t('scanFor') : (lang === 'fr' ? 'Analyses personnelles' : 'Personal analyses'), 1600); });
  const ml = $('#tMembers');
  for (const m of team.members) {
    const row = document.createElement('div'); row.className = 'member';
    const canEdit = admin && m.role !== 'owner' && m.uid !== me && (team.role === 'owner' || !['admin'].includes(m.role));
    row.innerHTML = `<span class="grow">${esc(m.label)}${m.uid === me ? ` <small class="muted">(${esc(t('you'))})</small>` : ''}${m.pro ? '' : ` <small class="muted">· ${lang === 'fr' ? 'hors places Pro' : 'outside Pro seats'}</small>`}</span>`;
    if (canEdit) {
      const sel = document.createElement('select'); sel.className = 'role';
      sel.innerHTML = ['viewer', 'member', ...(team.role === 'owner' ? ['admin'] : [])].map(r => `<option value="${r}" ${r === m.role ? 'selected' : ''}>${esc(R[r])}</option>`).join('');
      sel.addEventListener('change', async () => { try { await api(`/api/teams/${tid}/role`, { method: 'POST', body: { uid: m.uid, role: sel.value } }); toast(lang === 'fr' ? 'Rôle mis à jour' : 'Role updated'); } catch (e) { toast(e.message); renderTeam(); } });
      const rm = document.createElement('button'); rm.className = 'btn sm'; rm.textContent = t('remove');
      rm.addEventListener('click', async () => { try { await api(`/api/teams/${tid}/remove`, { method: 'POST', body: { uid: m.uid } }); renderTeam(); } catch (e) { toast(e.message); } });
      row.append(sel, rm);
    } else {
      const s = document.createElement('span'); s.className = 'pill'; s.textContent = R[m.role]; row.append(s);
      if (m.uid === me && m.role !== 'owner') { const lv = document.createElement('button'); lv.className = 'btn sm'; lv.textContent = t('leave'); lv.addEventListener('click', async () => { try { await api(`/api/teams/${tid}/remove`, { method: 'POST', body: { uid: me } }); await refresh(); renderTeam(); } catch (e) { toast(e.message); } }); row.append(lv); }
    }
    ml.append(row);
  }
  $('#iMake')?.addEventListener('click', async () => {
    try { const r = await api(`/api/teams/${tid}/invite`, { method: 'POST', body: { role: $('#iRole').value } }); const link = `${location.origin}/app.html#join=${r.code}`; $('#iOut').hidden = false; $('#iOut').textContent = link; copy(link); toast(t('copied')); }
    catch (e) { toast(e.message); }
  });
  $('#aLoad')?.addEventListener('click', async () => {
    try {
      const a = await api(`/api/teams/${tid}/audit`);
      $('#aBadge').className = a.intact ? 'ok-badge' : 'bad-badge'; $('#aBadge').innerHTML = `${I(a.intact ? 'ok' : 'alert', 'i sm')}${esc(a.intact ? t('intact') : t('broken'))}`;
      $('#aList').innerHTML = a.entries.slice(0, 200).map(e => `<div><time>${esc(fmtDate(Date.parse(e.at), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</time><span><b>${esc(e.action)}</b> · ${esc(e.actorLabel)}${e.details && Object.keys(e.details).length ? `<br><small class="muted mono">${esc(JSON.stringify(e.details))}</small>` : ''}</span></div>`).join('');
    } catch (e) { toast(e.message); }
  });
}
async function joinCode(code) {
  if (!code) return;
  if (!S.me?.user) { afterLogin = () => joinCode(code); return openSheet('walletSheet'); }
  try { const r = await api('/api/teams/join', { method: 'POST', body: { code } }); await refresh(); toast(`${t('joined')} ${r.team.name}`); showTab('team'); }
  catch (e) { toast(e.message); }
}

/* ---------- Démarrage ---------- */
async function refresh() {
  try { S.me = await api('/api/me'); } catch { S.me = null; }
  if (S.me?.sso?.enabled) { $('#ssoOpt').hidden = false; $('#ssoLabel').textContent = S.me.sso.name; }
  renderGithub();
  if (S.team && !S.me?.user?.teams?.some(x => x.id === S.team)) { S.team = null; localStorage.removeItem('ct-team'); }
  renderDrawer();
}
syncPriv(); applyLang(); setKind(null);
await refresh();
const qs = new URLSearchParams(location.search);
if (qs.has('github') || qs.has('github_error')) { history.replaceState(null, '', location.pathname + location.hash); if (qs.get('github_error')) toast(qs.get('github_error'), 6000); else { toast(t('ghConnected'), 2200); githubAction(); } }
if (qs.get('q')) { const q = qs.get('q'); history.replaceState(null, '', location.pathname); showTab('scan'); $('#input').value = q; autosize(); $('#composer').requestSubmit(); }
else if (qs.get('video')) { let P = null; try { P = JSON.parse(decodeURIComponent(escape(atob(qs.get('video').replace(/-/g, '+').replace(/_/g, '/'))))); } catch { /* lien abîmé */ } history.replaceState(null, '', location.pathname); showTab('scan'); if (P && typeof P === 'object') { const keep = ['mode', 'style', 'format', 'lines', 'brand', 'contact', 'end', 'number', 'look', 'silent']; const safe = Object.fromEntries(Object.entries(P).filter(([k]) => keep.includes(k))); import('./motion/ui.js').then(m => m.openVideoTool({ bubble, lang, esc, saveBlob, I, prefill: safe })); } }
else if (qs.get('tool')) { const k = qs.get('tool'); history.replaceState(null, '', location.pathname); showTab('scan'); if (k === 'video') pickTool('video'); else if (k === 'github') { setKind('repo'); $('#input').focus(); } else if (k === 'site') { setKind('site'); $('#input').focus(); } else if (k === 'ocr') toast(t('ocrHint')); else if (k === 'imagine') pickTool('imagine'); }
const h = location.hash;
if (h.startsWith('#join=')) { history.replaceState(null, '', location.pathname); joinCode(decodeURIComponent(h.slice(6))); }
else if (h === '#tour') { history.replaceState(null, '', location.pathname); tour(); }
else if (/^#(settings|connectors|privacy)$/.test(h)) { history.replaceState(null, '', location.pathname); settings(h === '#settings' ? undefined : h === '#privacy' ? 'privacy' : 'connectors'); }
else if (/^#pro(-plus|-max)?$/.test(h)) { payTier = h.slice(5) || 'pro'; history.replaceState(null, '', location.pathname); openPro(); }
else if (!tourSeen() && !qs.get('q') && !qs.get('tool') && !qs.get('video')) setTimeout(tour, 900); // première visite : visite guidée

/* ---------- Outils image : texte depuis une image, fond retiré ---------- */
let toolWanted = null;
function pickTool(k) {
  if (k === 'imagine' && !IMG_READY) return; // bouton grisé tant que le moteur n'est pas installé
  if (k === 'imagine') { showTab('scan'); return import('./imagine.js').then(m => m.startImagine({ bubble, esc, lang, I, LOAD, toast, saveBlob, openPro, runBg, openStudio: prefill => import('./motion/ui.js').then(v => v.openVideoTool({ bubble, lang, esc, saveBlob, I, prefill })) })); }
  if (k === 'video') { showTab('scan'); return startVideoChat({ bubble, esc, lang, I, openStudio: prefill => import('./motion/ui.js').then(m => m.openVideoTool({ bubble, lang, esc, saveBlob, I, prefill })) }); }
  toolWanted = k; $('#imgFile').value = ''; $('#imgFile').click(); }
$('#imgFile').addEventListener('change', e => { const f = e.target.files[0]; if (!f) return; if (!/^image\//.test(f.type)) return toast(t('notImg')); const k = toolWanted; toolWanted = null; if (k === 'ocr') runOcr(f); else if (k === 'bg') runBg(f); else askImage(f); });
const thumb = f => { const u = URL.createObjectURL(f); return `<img class="uthumb" src="${u}" alt="">`; };
async function saveBlob(name, blob, text) {
  if (window.CT_DEMO && window.claude?.use) {
    const d = await window.claude.use('downloads').catch(() => null);
    if (d) { try { await d.save({ filename: name, data: text ?? blob }); } catch (e) { if (e?.code !== 'declined') toast(lang === 'fr' ? 'Téléchargement impossible ici.' : 'Download unavailable here.'); } return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function askImage(f) {
  bubble(thumb(f), 'msg-user img');
  const d = bubble(`<p class="m0"><b>${esc(t('imgWhat'))}</b></p><div class="choice"><button class="btn" data-k="ocr">${I('scan-text')}<span>${esc(t('mOcr'))}</span></button><button class="btn" data-k="bg">${I('cutout')}<span>${esc(t('mBg'))}</span></button></div>`, 'card tool');
  d.addEventListener('click', e => { const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; d.remove(); (k === 'ocr' ? runOcr : runBg)(f, true); });
}

async function runOcr(f, quiet) {
  if (!quiet) bubble(thumb(f), 'msg-user img');
  const w = bubble(`${LOAD}<span>${esc(t('ocrWait'))}…</span>`, 'wait');
  try {
    const { toPngForOcr } = await import('./bgremove.js');
    const png = await toPngForOcr(f);
    const res = await fetch('/api/ocr', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/octet-stream', 'x-ct-lang': lang, 'x-ct-private': S.priv ? '1' : '0' }, body: png });
    const r = await res.json().catch(() => ({ err: lang === 'fr' ? 'Réponse illisible du serveur.' : 'Unreadable server response.' }));
    w.remove();
    if (r.usage && S.me) { S.me.usage = r.usage; renderUsage(); }
    if (r.err) { const d = bubble(`<p class="eh">${I('alert')}<b>${esc(t('mOcr'))}</b></p><p>${esc(window.CT_DEMO ? t('ocrDemo') : r.err)}</p>`, 'card errcard'); return d; }
    const d = bubble(`<div class="th"><span class="tic">${I('scan-text')}</span><div><b>${esc(t('ocrTitle'))}</b><small>${r.words} ${esc(t('words'))}</small></div></div>
      ${r.text ? `<textarea class="ocr-out" spellcheck="false" rows="${Math.min(18, Math.max(4, r.lines + 1))}"></textarea><small class="muted">${esc(t('ocrEdit'))}</small>` : `<p class="muted">${esc(t('noText'))}</p>`}
      <div class="trow">${r.text ? `<button class="btn dark" data-a="copy">${I('copy')}<span>${esc(t('copyText'))}</span></button><button class="btn" data-a="dl">${I('download')}<span>${esc(t('dlTxt'))}</span></button>` : ''}</div>`, 'card tool');
    const ta = d.querySelector('.ocr-out'); if (ta) ta.value = r.text;
    d.addEventListener('click', async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'copy') { try { await navigator.clipboard.writeText(ta.value); toast(t('copied'), 1400); } catch { ta.select(); document.execCommand?.('copy'); toast(t('copied'), 1400); } }
      if (a === 'dl') saveBlob((f.name.replace(/\.[^.]+$/, '') || 'texte') + '.txt', new Blob([ta.value], { type: 'text/plain' }), ta.value);
    });
  } catch (e) { w.remove(); bubble(`<p>${esc(e.message || t('offline'))}</p>`, 'card errcard'); }
}

async function runBg(f, quiet) {
  if (!quiet) bubble(thumb(f), 'msg-user img');
  const w = bubble(`${LOAD}<span>${esc(t('bgWork'))}…</span>`, 'wait');
  const BG = await import('./bgremove.js');
  let src, P;
  try { src = await BG.loadImage(f); await new Promise(r => setTimeout(r, 30)); P = BG.prepare(src); }
  catch { w.remove(); return bubble(`<p>${esc(t('notImg'))}</p>`, 'card errcard'); }
  w.remove();
  const o = { tol: 22, holes: true, crop: false, seeds: [] };
  const d = bubble(`<div class="th"><span class="tic">${I('cutout')}</span><div><b>${esc(t('bgTitle'))}</b><small>${src.width} × ${src.height} px</small></div>
      <div class="seg small" role="tablist"><button data-v="before">${esc(t('before'))}</button><button data-v="after" class="on">${esc(t('after'))}</button></div></div>
    <div class="cb"><canvas class="bgc"></canvas><span class="busy" hidden>${LOAD}</span></div>
    <small class="muted">${esc(t('tapHint'))} <button class="linkbtn" data-a="undo" hidden>${esc(t('undo'))}</button></small>
    <label class="rng"><span>${esc(t('tol'))}</span><input type="range" min="4" max="70" value="22"><b>22</b></label>
    <label class="chk"><input type="checkbox" data-o="holes" checked><span>${esc(t('holes'))}</span></label>
    <label class="chk"><input type="checkbox" data-o="crop"><span>${esc(t('crop'))}</span></label>
    <div class="trow"><button class="btn dark" data-a="png">${I('download')}<span>${esc(t('dlPng'))}</span></button><button class="btn" data-a="copy">${I('copy')}<span>${esc(t('copyImg'))}</span></button></div>
    <small class="muted">${esc(t('bgTip'))}</small>`, 'card tool bgtool');
  const cv = d.querySelector('.bgc'), busy = d.querySelector('.busy');
  let res = null, view = 'after', timer = 0;
  const draw = () => { const c = view === 'after' ? res.canvas : src; cv.width = c.width; cv.height = c.height; const g = cv.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.drawImage(c, 0, 0); };
  let job = null;
  const compute = () => {
    busy.hidden = false; clearTimeout(timer); job?.abort();
    timer = setTimeout(async () => {
      const ctl = job = new AbortController();
      try {
        res = await BG.cutoutAsync(P, o, { signal: ctl.signal, onPreview: r => { if (job === ctl) { res = r; draw(); } } });
        if (job !== ctl) return;
        busy.hidden = true; draw(); d.querySelector('[data-a="undo"]').hidden = !o.seeds.length;
      } catch (e) { if (e?.name !== 'AbortError') busy.hidden = true; }
    }, 40);
  };
  compute();
  d.querySelector('input[type=range]').addEventListener('input', e => { o.tol = Number(e.target.value); e.target.nextElementSibling.textContent = o.tol; compute(); });
  d.querySelectorAll('[data-o]').forEach(c => c.addEventListener('change', () => { o[c.dataset.o] = c.checked; compute(); }));
  d.querySelector('.seg').addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (!v || !res) return; view = v; d.querySelectorAll('.seg button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); draw(); });
  cv.addEventListener('click', e => { // touche une zone restante : elle devient aussi du fond
    if (!res || view !== 'after') return;
    const b = cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * cv.width + res.offset.x, y = (e.clientY - b.top) / b.height * cv.height + res.offset.y;
    o.seeds.push({ x, y }); compute();
  });
  d.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a || !res) return;
    if (a === 'undo') { o.seeds.pop(); compute(); }
    const blob = await new Promise(r => res.canvas.toBlob(r, 'image/png'));
    if (a === 'png') saveBlob((f.name.replace(/\.[^.]+$/, '') || 'image') + '-sans-fond.png', blob);
    if (a === 'copy') { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); toast(t('imgCopied'), 1400); } catch { toast(lang === 'fr' ? 'Copie impossible ici : télécharge le PNG.' : 'Copy unavailable here: download the PNG.'); } }
  });
}


/* ---------- Compte GitHub : connexion, dépôts privés ---------- */
function renderGithub() {
  const on = !!S.me?.github?.enabled, gh = S.me?.user?.github;
  $('#ghItem').hidden = !on; $('#ghMenu').hidden = !on;
  const pro = !!S.me?.usage?.pro;
  $('#ghLabel').innerHTML = gh && pro ? esc(`GitHub · @${gh.login}`) : `${esc(t('ghConnect'))}${pro ? '' : ' <span class="pill pro">Pro</span>'}`;
}
let repos = null;
async function githubAction() {
  if (!S.me?.user) { toast(t('ghNeedLogin'), 2600); openSheet('walletSheet'); return; }
  if (!S.me?.usage?.pro) { toast(t('ghPro'), 2800); openPro(); return; }
  if (!S.me?.user?.github) { location.href = '/api/auth/github/start'; return; }
  openSheet('ghSheet');
  $('#ghWho').textContent = `${t('ghWho')} @${S.me.user.github.login}`;
  $('#ghFilter').placeholder = t('ghFind'); $('#ghFilter').value = '';
  const list = $('#repoList'); list.innerHTML = `<p class="wait">${LOAD}</p>`;
  try { repos = (await api('/api/github/repos')).repos; drawRepos(); }
  catch (e) { list.innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}
function drawRepos() {
  const q = $('#ghFilter').value.trim().toLowerCase(), list = $('#repoList');
  const rows = (repos || []).filter(r => !q || r.full.toLowerCase().includes(q)).slice(0, 80);
  if (!rows.length) { list.innerHTML = `<p class="muted">${esc(t('ghNone'))}</p>`; return; }
  list.innerHTML = rows.map(r => `<button class="repo" data-url="${esc(r.url)}">${I(r.private ? 'lock' : 'branch', 'i sm')}<span><b>${esc(r.full)}</b><small>${[r.private ? t('ghPrivate') : '', r.lang || '', r.pushed ? fmtDate(Date.parse(r.pushed), { day: 'numeric', month: 'short' }) : ''].filter(Boolean).map(esc).join(' · ')}</small></span>${I('arrow-right', 'i sm')}</button>`).join('');
}
$('#ghFilter').addEventListener('input', drawRepos);
$('#repoList').addEventListener('click', e => {
  const b = e.target.closest('[data-url]'); if (!b) return;
  closeSheets(); showTab('scan'); setKind('repo'); $('#input').value = b.dataset.url; autosize(); $('#composer').requestSubmit();
});
$('#ghOff').addEventListener('click', async () => {
  try { const r = await api('/api/github/disconnect', { method: 'POST', body: {} }); closeSheets(); toast(t('ghOffDone'), 1800); await refresh(); if (r.loggedOut) renderDrawer(); }
  catch (e) { toast(e.message); }
});
