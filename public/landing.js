// Accueil : langue, thème, animations (titre mot par mot, sections au défilement), connexion par portefeuille.
import { $, api, toast, login, applyTheme, getLang, setLang } from './wallet.js';
import './fx.js';

const T = {
  en: {},
  fr: {
    freeTrial: 'Juste pour tester, très limité.',
    withGithub: 'Continuer avec GitHub',
    high: 'Élevé', quantum: 'Quantique', keyTitle: 'Clé secrète Stripe écrite dans le code', rsaTitle: 'Échange de clés RSA-2048', demoDone: 'Tout est corrigé', oneClick: 'Corrigé en un clic',
    thEye: 'Ne jamais les sous-estimer', thTitle: 'Les pirates ne frappent pas à la porte. Ils entrent par une ligne oubliée.',
    al1: 'Portefeuille vidé en une signature', al2: 'Base clients mise en vente', al3: 'Fichiers chiffrés. Rançon exigée.',
    sk1: 'Un drainer caché dans une dépendance vide chaque portefeuille qui signe.', sk2: 'Un rançongiciel bloque tes serveurs jusqu\'au paiement, sans aucune garantie de les récupérer.', sk3: 'Un site piraté envoie en silence des virus ou de fausses transactions à tes propres visiteurs.',
    tag1: 'Identité volée', th1: 'Piratage et vol d\'identité', th1a: 'Comptes pris, clients usurpés, données revendues.', th1b: 'Les amendes RGPD peuvent atteindre 4 % du chiffre d\'affaires mondial annuel.', th1c: 'La confiance perdue du jour au lendemain, souvent pour de bon.',
    tag2: 'Faille trouvée', th2: 'Une faille dans ton code', th2a: 'Une seule faille non corrigée a exposé les données de 147 millions de personnes chez Equifax en 2017.', th2b: 'Une injection SQL suffit pour lire, modifier ou effacer toute ta base de données.', th2c: 'Une clé oubliée dans le code est utilisée, et facturée, à ton nom.',
    tag3: 'Chiffrement menacé', th3: 'L\'ordinateur quantique',
    thCta: 'ClawdTrust vérifie ton code, tes API, tes sites et tes portefeuilles avant eux.', thBtn: 'Lancer une vérification gratuite',
    open: 'Ouvrir l\'app', heroAsk: 'Qu\'est-ce qu\'on vérifie aujourd\'hui ?', askPh: 'Lien GitHub, site ou code', canEye: 'Ce que ClawdTrust sait faire', allEye: 'Tout au même endroit', canTitle: 'De la sécurité, et des vidéos aussi.', c1: 'Code et GitHub', c1d: 'Injections, clés qui fuient, contrôle d\'accès, contrats.', c2: 'Sites et API', c2d: 'HTTPS, en-têtes, fichiers exposés, bases ouvertes.', c3: 'Adresses crypto', c3d: 'Signes d\'arnaque ou de vol sur Solana.', c4: 'Vidéos animées', c4d: 'Vends tes produits, annonce un lancement, raconte une histoire.', c5: 'Texte d\'une image', c5d: 'Copie le texte d\'une capture ou d\'une photo.', c6: 'Fond retiré', c6d: 'Logos et produits sur un fond propre.', sg1: 'Analyser un dépôt GitHub', sg2: 'Vérifier un site web', sg3: 'Faire une vidéo de mes produits', sg4: 'Lire le texte d\'une image', discover: 'Découvrir ClawdTrust', signIn: 'Se connecter', signUp: 'S\'inscrire', loginT: 'Se connecter à ClawdTrust', loginSub: 'Ton portefeuille est ton compte : pas d\'e-mail, pas de mot de passe.', heroTitle: 'Repère les failles avant qu\'elles ne coûtent cher.', heroLead: 'Code, API et sites web. Chaque faille expliquée simplement, et corrigée en un clic.',
    chip1: 'Injection SQL', fixed: 'corrigée', cont: 'Continuer vers l\'app', chip2: 'Clé d\'API dans le code', withPhantom: 'Continuer avec Phantom', withSolflare: 'Continuer avec Solflare', withMetamask: 'Continuer avec MetaMask', tryFree: 'Essayer gratuitement, sans compte',
    dangerEye: 'Le danger', dangerTitle: 'Le chiffrement qui protège tout va devenir cassable.',
    d1: 'L\'algorithme de Shor casse RSA et les courbes elliptiques, les clés derrière HTTPS, les signatures et les portefeuilles.', d2: '« Récolter maintenant, déchiffrer plus tard » : les données volées aujourd\'hui seront lues demain.', d3: 'Le NIST a publié ses premiers standards post-quantiques en 2024. La migration commence maintenant.',
    solEye: 'La solution', solTitle: 'ClawdTrust trouve l\'exposition. Et la corrige.', demoHead: '3 problèmes à corriger', critical: 'Critique', sqlTitle: 'Une saisie utilisateur arrive dans une requête SQL', oneClick: 'Corrigé en un clic',
    s1: 'Secrets, injections, contrôle d\'accès, logique de paiement, triche dans les jeux, smart contracts.', s2: 'Suit les données de l\'utilisateur d\'un fichier à l\'autre, jusqu\'aux fonctions dangereuses.', s3: 'Dépendances vulnérables, licences à risque (GPL, AGPL…), export SBOM.', s4: 'Tourne sur notre propre moteur. Ton fichier n\'est jamais conservé.',
    whereEye: 'Là où tu travailles', whereTitle: 'Dans ton éditeur, sur chaque pull request.', ghT: 'Commentaires sur les lignes exactes, avec la correction en suggestion', glT: 'Onglet Sécurité et diff des merge requests', bbT: 'Rapports Code Insights et annotations', vsT: 'Failles soulignées pendant que tu codes · Ctrl+. pour corriger',
    teamEye: 'Pour les équipes', teamTitle: 'Rôles, historique et journal d\'audit infalsifiable.', t1: 'Propriétaire, admin, membre, lecteur : chacun voit ce qu\'il doit voir.', t2: 'Chaque action est scellée dans une chaîne d\'empreintes : toute modification est détectée.', t3: 'SSO d\'entreprise (Google Workspace, Microsoft Entra, Okta) ou connexion par portefeuille.',
    priceEye: 'Tarifs', priceTitle: 'Commence gratuitement. Passe Pro quand ça compte.', free: 'Gratuit', f1: 'Limite d\'usage hebdomadaire', f2: 'Fichiers jusqu\'à 10 Mo', f3: 'Toutes les détections et corrections', start: 'Commencer', month: '/mois',
    p1: 'Limite hebdomadaire 33 fois plus haute que Gratuit', proFor: 'Pour un travail régulier.', plusFor: '3 fois l\'usage de Pro.', maxFor: '10 fois l\'usage de Plus, pour les équipes et les agences.', x1: 'Tout ce qu\'il y a dans Pro', x2: '3 fois plus d\'analyses par semaine', x3: '3 fois plus de phrases de voix par jour', m2: '30 fois plus d\'analyses par semaine que Pro', m3: '30 fois plus de phrases de voix par jour', goPlus: 'Choisir Plus', goMax: 'Choisir Max', p6: 'Vidéos : 800 phrases de voix par jour, PDF jusqu\'à 40 Mo', f4: 'Vidéos et outils vendeur : tous les styles, 30 phrases de voix par jour', p2: 'Fichiers jusqu\'à 100 Mo', p3: 'Historique, équipes (5 places), journal d\'audit', p4: 'Mode approfondi : dépendances, licences', p5: 'Connexion GitHub : dépôts privés', goPro: 'Passer Pro',
    faqEye: 'Questions', q1: 'Mon code est-il conservé ?', a1: 'Non. Le fichier est analysé puis oublié. ClawdTrust ne garde que ce qu\'il a appris du travail (des motifs masqués), jamais ton code ni tes secrets.',
    q2: 'Comment fonctionne la limite hebdomadaire ?', a2: 'Chaque analyse utilise une part de ta limite de la semaine selon sa taille. La semaine démarre à ta première analyse et se réinitialise 7 jours plus tard. Pro relève fortement la limite.',
    q3: 'Pourquoi payer en crypto ?', a3: 'Le paiement est vérifié directement sur la blockchain : aucun intermédiaire. USDC sur Arc ou Solana, SOL, ou CLT avec 20 % de réduction.',
    q4: 'Un rapport sans alerte veut-il dire que mon projet est sûr ?', a4: 'Aucun outil ne peut le promettre. ClawdTrust détecte un très large éventail de failles connues. Une relecture humaine reste conseillée pour les systèmes critiques.',
    finalTitle: 'Repère les failles en premier.', vsDl: 'Extension VS Code',
  },
};
let lang = getLang();
const orig = new Map();
function applyLang() {
  setLang(lang);
  document.querySelectorAll('[data-i18n]').forEach(el => {
    if (!orig.has(el)) orig.set(el, el.textContent);
    el.textContent = (lang === 'fr' && T.fr[el.dataset.i18n]) || orig.get(el);
  });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => { if (!orig.has(el)) orig.set(el, el.placeholder); el.placeholder = (lang === 'fr' && T.fr[el.dataset.i18nPh]) || orig.get(el); });
  $('#langBtn').textContent = lang === 'fr' ? 'EN' : 'FR';
  document.title = 'ClawdTrust';
  // vidéo d'exemple dans la langue choisie (sans son)
  const v = $('#canVid'), src = `media/demo-${lang === 'fr' ? 'fr' : 'en'}.mp4`;
  if (v && !v.currentSrc.endsWith(src)) { v.querySelector('source').src = src; v.load(); v.play?.().catch(() => {}); }
  splitHero(); splitWords();
}
// Titre : chaque mot sort du flou, l'un après l'autre
function splitHero() {
  const h = $('#heroTitle'), words = h.textContent.split(' ');
  h.textContent = '';
  words.forEach((w, i) => { const s = document.createElement('span'); s.textContent = w; s.style.animationDelay = `${0.12 + i * 0.07}s`; h.append(s, i < words.length - 1 ? ' ' : ''); });
}
function splitWords() {
  document.querySelectorAll('[data-words]').forEach(h => {
    const words = h.textContent.split(' '); h.textContent = '';
    words.forEach((w, i) => { const s = document.createElement('span'); s.textContent = w; s.style.setProperty('--i', String(i)); h.append(s, ' '); });
  });
}
// Progression de chaque section pendant le défilement
const secs = [...document.querySelectorAll('[data-reveal]')];
let ticking = false;
let lastY = 0;
function onScroll() {
  if (ticking) return; ticking = true;
  requestAnimationFrame(() => {
    const vh = innerHeight;
    for (const s of secs) { const top = s.getBoundingClientRect().top; s.style.setProperty('--r', Math.max(0, Math.min(1, (vh - top) / (vh * 0.75))).toFixed(3)); }
    // En-tête : se cache en descendant, revient en remontant, sans boîte ni trait
    const y = scrollY, top = $('#top');
    if (y > lastY + 4 && y > 80) top.classList.add('away'); else if (y < lastY - 4 || y < 80) top.classList.remove('away');
    top.classList.toggle('scrolled', y > 8); lastY = y;
    ticking = false;
  });
}
addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll);

/* Thème */
const order = ['system', 'light', 'dark'];
let theme = applyTheme();
const themeIcon = () => { const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches); $('#themeBtn use').setAttribute('href', `#${dark ? 'sun' : 'moon'}`); };
themeIcon();
$('#themeBtn').addEventListener('click', () => { theme = applyTheme(order[(order.indexOf(theme) + 1) % 3]); themeIcon(); toast(lang === 'fr' ? `Thème : ${{ system: 'système', light: 'clair', dark: 'sombre' }[theme]}` : `Theme: ${theme}`, 1400); });
$('#langBtn').addEventListener('click', () => { lang = lang === 'fr' ? 'en' : 'fr'; applyLang(); });

/* Connexion */
document.querySelectorAll('[data-login]').forEach(b => b.addEventListener('click', async () => {
  const keep = b.innerHTML; b.disabled = true; b.querySelector('span:last-child').textContent = lang === 'fr' ? 'Signature en attente' : 'Waiting for signature';
  try { await login(b.dataset.login); location.href = 'app.html'; }
  catch (e) { if (!e.silent) toast(e.code === 4001 || /reject|refus|denied/i.test(e.message) ? (lang === 'fr' ? 'Connexion annulée.' : 'Sign-in cancelled.') : e.message); b.innerHTML = keep; b.disabled = false; }
}));
api('/api/me').then(me => {
  if (me.sso?.enabled) { $('#ssoBtn').hidden = false; $('#ssoName').textContent = me.sso.name; }
  if (me.user) { const nav = document.querySelector('.top-r'); nav.innerHTML = `<a class="btn sm dark" href="app.html">${lang === 'fr' ? T.fr.open : 'Open the app'}</a>`; document.querySelectorAll('[data-login]').forEach(b => { b.hidden = true; }); const l = $('#tryLink'); l.dataset.i18n = 'cont'; orig.set(l, 'Continue to the app'); l.textContent = lang === 'fr' ? T.fr.cont : 'Continue to the app'; }
}).catch(() => {});
const err = new URLSearchParams(location.search).get('sso_error');
if (err) toast(err, 6000);

/* Carte démo : écrit chaque constat lettre par lettre, puis corrige et remonte le score */
const demo = $('#demo');
let typed = false, typingNow = false, cancelType = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));
function setScore(v, ok) { const r = $('#ring'); r.style.setProperty('--p', v); if (ok) r.style.setProperty('--rc', 'var(--ok)'); $('#ringN').textContent = Math.round(v); }
async function runDemo() {
  if (typed || !demo || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  typed = true; typingNow = true; cancelType = false;
  const els = [...demo.querySelectorAll('[data-type]')], full = els.map(e => e.textContent);
  demo.classList.add('typing', 'armed'); els.forEach(e => { e.textContent = ''; });
  setScore(0);
  for (let v = 0; v <= 62 && !cancelType; v += 2) { setScore(v); await sleep(16); }
  for (let i = 0; i < els.length && !cancelType; i++) {
    const el = els[i], txt = full[i], code = el.closest('pre');
    el.closest('.find').classList.add('on'); el.classList.add('typing-caret');
    for (let k = 1; k <= txt.length && !cancelType; k += code ? 2 : 1) { el.textContent = txt.slice(0, k); await sleep(code ? 14 : 24); }
    el.textContent = txt; el.classList.remove('typing-caret'); await sleep(code ? 120 : 200);
  }
  if (cancelType) { els.forEach((e, i) => { e.textContent = full[i]; e.classList.remove('typing-caret'); }); applyLang(); }
  demo.classList.remove('typing', 'armed'); demo.classList.add('done'); typingNow = false;
  await sleep(400);
  for (let v = 62; v <= 96; v += 1) { setScore(v, v > 80); await sleep(22); }
  const h = $('#demoHead'); h.dataset.i18n = 'demoDone'; orig.set(h, 'All fixed'); h.textContent = lang === 'fr' ? T.fr.demoDone : 'All fixed';
}
if (demo) new IntersectionObserver((es, o) => { if (es.some(e => e.isIntersecting)) { o.disconnect(); runDemo(); } }, { threshold: .45 }).observe(demo);
$('#langBtn').addEventListener('click', () => { if (typingNow) cancelType = true; });

applyLang(); onScroll();

/* Connexion dans une fenêtre, comme les boutons « Se connecter » et « S'inscrire » des grandes applis */
const dlg = $('#loginDlg');
document.querySelectorAll('[data-open-login]').forEach(b => b.addEventListener('click', () => { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); }));
document.querySelectorAll('[data-close-login]').forEach(b => b.addEventListener('click', () => dlg.close()));
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
// La barre de saisie de l'accueil ouvre l'appli avec la demande
// La case s'agrandit ligne par ligne quand on écrit (comme la case de Claude : le texte en haut, les boutons en bas)
const askIn = $('#askIn');
const grow = () => { askIn.style.height = '28px'; const h = Math.min(172, askIn.scrollHeight); askIn.style.height = h + 'px'; askIn.style.overflowY = askIn.scrollHeight > 172 ? 'auto' : 'hidden'; }; // jusqu'à 7 lignes, puis la case défile
askIn.addEventListener('input', grow);
askIn.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#ask').requestSubmit(); } });
$('#ask').addEventListener('submit', e => { e.preventDefault(); const q = $('#askIn').value.trim(); location.href = q ? `app.html?q=${encodeURIComponent(q)}` : 'app.html'; });
