// Visite guidée : chaque bouton s'allume l'un après l'autre, avec une bulle qui dit à quoi il sert.
// Lancée à la première visite : on choisit d'abord la langue et le fond, puis on touche chaque élément allumé pour avancer.
// Seulement l'essentiel. Relancée depuis « Visite guidée » (menu) ou Paramètres > Général.
const $ = s => document.querySelector(s);
const wide = () => matchMedia('(min-width: 1024px)').matches;
const visible = el => { if (!el || el.hidden) return false; const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'; };
const drawerOpen = () => wide() || $('#drawer').classList.contains('open');
const openDrawer = () => { if (!drawerOpen()) $('#menuBtn').click(); };
const closeDrawer = () => { if (!wide() && $('#drawer').classList.contains('open')) $('#scrim').click(); };
const plusOpen = () => { closeDrawer(); if ($('#plusMenu').hidden) $('#plusBtn').click(); };
const plusClose = () => { $('#plusMenu').hidden = true; $('#modeMenu').hidden = true; };
const main = () => { plusClose(); closeDrawer(); };

// [sélecteur, préparation, titre FR, texte FR, titre EN, texte EN]
const STEPS = [
  [null, main, 'Bienvenue dans ClawdTrust', 'Avant de commencer, choisis ta langue et ton fond. Ensuite, touche chaque élément qui s\'allume pour avancer.', 'Welcome to ClawdTrust', 'Before we start, pick your language and background. Then tap each highlighted item to move on.', 'setup'],
  ['#input', main, 'Écris ou colle ici', 'Un lien GitHub, un site, une API, une adresse crypto ou du code. ClawdTrust devine tout seul ce que c\'est.', 'Type or paste here', 'A GitHub link, a website, an API, a crypto address or code. ClawdTrust works out what it is by itself.'],
  ['#plusBtn', main, 'Ajouter', 'Envoie un projet (ZIP, APK), ou ouvre un outil : texte d\'une image, fond retiré, vidéo animée.', 'Add', 'Send a project (ZIP, APK), or open a tool: text from an image, background removal, motion video.'],
  ['#modeBtn', main, 'Le mode', 'Auto choisit pour toi. Approfondi vérifie aussi les dépendances et les licences.', 'Mode', 'Auto picks for you. Deep also checks dependencies and licenses.'],
  ['#sendBtn', main, 'Analyser', 'Lance le travail. Touche la ligne qui apparaît pour voir chaque étape. Le rapport arrive ensuite, avec les corrections.', 'Analyze', 'Starts the work. Tap the line that appears to see each step. The report follows, with the fixes.'],
  ['#sugg', main, 'Les raccourcis', 'Pour démarrer vite. « Exemple vulnérable » te montre un vrai rapport sans rien risquer.', 'Shortcuts', 'For a quick start. "Vulnerable example" shows you a real report risk-free.'],
  ['#privBtn', main, 'Mode privé', 'Activé, l\'analyse n\'est pas gardée dans ton historique.', 'Private mode', 'When on, the analysis isn\'t kept in your history.'],
  ['.tabs [data-tab="history"]', main, 'Historique', 'Tes analyses passées et leur score. Ton code n\'est jamais gardé.', 'History', 'Your past analyses and their score. Your code is never kept.'],
  [() => (wide() ? '#sideToggle' : '#menuBtn'), main, 'Le menu', 'Range ou ouvre le menu de côté.', 'The menu', 'Tucks away or opens the side menu.'],
  ['#usage', openDrawer, 'Ta limite de la semaine', 'Ce que tu as déjà utilisé, et quand ça repart à zéro.', 'Your weekly limit', 'What you\'ve used so far, and when it resets.'],
  ['.dnav [data-act="settings"]', openDrawer, 'Paramètres', 'Ton compte, la confidentialité, ton offre, et les connecteurs pour brancher Claude, ChatGPT ou Grok.', 'Settings', 'Your account, privacy, your plan, and connectors to plug in Claude, ChatGPT or Grok.'],
  ['#dfoot', openDrawer, 'Connexion', 'Connecte ton portefeuille pour garder ton historique.', 'Sign in', 'Connect your wallet to keep your history.'],
  [null, main, 'C\'est parti', 'Tu peux revoir ce guide avec « Visite guidée » dans le menu. Bonne analyse !', 'You\'re all set', 'You can see this guide again from "Guided tour" in the menu. Happy scanning!'],
];

let el = null, i = 0, list = [], lang = 'fr', onEnd = null;
const L = {
  fr: { next: 'Suivant', prev: 'Précédent', skip: 'Passer', done: 'Terminer', of: 'sur' },
  en: { next: 'Next', prev: 'Back', skip: 'Skip', done: 'Finish', of: 'of' },
};

let deps = {};
export function startTour({ lang: lg = 'fr', end, setLang, setTheme, theme } = {}) {
  lang = lg === 'en' ? 'en' : 'fr'; onEnd = end || null; i = 0; deps = { setLang, setTheme, theme };
  list = STEPS;
  if (!el) {
    el = document.createElement('div'); el.className = 'tour'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<div class="tspot"></div><div class="tcard"><small class="tcount"></small><b class="ttitle"></b><p class="ttext"></p><div class="tsetup"></div><div class="tbtns"><button type="button" class="tskip"></button><span></span><button type="button" class="btn sm tprev"></button><button type="button" class="btn sm dark tnext"></button></div></div>';
    document.body.append(el);
    el.querySelector('.tnext').addEventListener('click', () => go(1));
    el.querySelector('.tprev').addEventListener('click', () => go(-1));
    el.querySelector('.tskip').addEventListener('click', stop);
    el.addEventListener('click', e => {
      e.stopPropagation(); // les clics de la visite ne ferment pas les menus
      if (e.target.classList.contains('tspot')) return go(1); // toucher l'élément allumé fait avancer
      const b = e.target.closest('[data-tl],[data-tt]');
      if (b?.dataset.tl) { lang = b.dataset.tl; deps.setLang?.(lang); show(); }
      if (b?.dataset.tt) { deps.theme = b.dataset.tt; deps.setTheme?.(b.dataset.tt); show(); }
    });
    addEventListener('resize', () => el.classList.contains('on') && place());
    addEventListener('keydown', e => { if (!el.classList.contains('on')) return; if (e.key === 'Escape') stop(); if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); go(1); } if (e.key === 'ArrowLeft') go(-1); });
  }
  el.classList.add('on');
  show();
}
function stop() {
  el.classList.remove('on'); plusClose(); closeDrawer();
  try { localStorage.setItem('ct-tour', 'done'); } catch { /* */ }
  onEnd?.();
}
const target = s => { const sel = typeof s[0] === 'function' ? s[0]() : s[0]; return sel ? document.querySelector(sel) : null; };
function go(d) {
  let k = i + d;
  // saute les boutons qui ne sont pas affichés pour ce compte (ex. GitHub sans Pro)
  while (k > 0 && k < list.length - 1) { list[k][1](); if (!list[k][0] || visible(target(list[k]))) break; k += d; }
  if (k >= list.length) return stop();
  i = Math.max(0, k); show();
}
function show() {
  const s = list[i]; s[1]();
  const t = L[lang], fr = lang === 'fr';
  el.querySelector('.tcount').textContent = `${i + 1} ${t.of} ${list.length}`;
  const tt = el.querySelector('.ttitle'), tx = el.querySelector('.ttext'), title = fr ? s[2] : s[4], body = fr ? s[3] : s[5];
  typing.forEach(clearTimeout); typing = []; tt.style.minHeight = tx.style.minHeight = ''; tt.textContent = title; tx.textContent = body; // texte complet d'abord : la bulle prend sa vraie taille
  const th = deps.theme || 'system', seg = (k, items, on) => `<div class="tseg">${items.map(([v, l]) => `<button type="button" data-${k}="${v}" class="${v === on ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  el.querySelector('.tsetup').innerHTML = s[6] === 'setup' ? `<span>${fr ? 'Langue' : 'Language'}</span>${seg('tl', [['fr', 'Français'], ['en', 'English']], lang)}<span>${fr ? 'Fond' : 'Background'}</span>${seg('tt', [['light', fr ? 'Clair' : 'Light'], ['dark', fr ? 'Sombre' : 'Dark'], ['system', 'Auto']], th)}` : '';
  el.querySelector('.tskip').textContent = t.skip;
  el.querySelector('.tskip').hidden = i === list.length - 1;
  el.querySelector('.tprev').textContent = t.prev; el.querySelector('.tprev').hidden = i === 0;
  el.querySelector('.tnext').textContent = i === list.length - 1 ? t.done : i === 0 ? (fr ? 'Commencer' : 'Start') : t.next;
  requestAnimationFrame(() => requestAnimationFrame(() => { place(); type(tt, title, 0); type(tx, body, 200); }));
  el.querySelector('.tnext').focus({ preventScroll: true });
}
function place() {
  const s = list[i], tg = target(s), spot = el.querySelector('.tspot'), card = el.querySelector('.tcard');
  const cw = Math.min(360, innerWidth - 24);
  card.style.width = cw + 'px';
  if (!tg || !visible(tg)) {
    spot.classList.add('none');
    card.style.left = (innerWidth - cw) / 2 + 'px'; card.style.top = Math.max(16, innerHeight / 2 - card.offsetHeight / 2) + 'px';
    return;
  }
  tg.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const r = tg.getBoundingClientRect(), pad = 6;
  spot.classList.remove('none');
  Object.assign(spot.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px', borderRadius: Math.min(22, r.height / 2 + pad) + 'px' });
  const ch = card.offsetHeight, gap = 14;
  let top = r.bottom + gap;
  if (top + ch > innerHeight - 12) top = r.top - gap - ch;
  if (top < 12) top = Math.min(innerHeight - ch - 12, Math.max(12, r.top + r.height / 2 - ch / 2));
  let left = r.left + r.width / 2 - cw / 2;
  // à côté du menu de côté sur ordinateur
  if (wide() && r.right < 320 && r.height < 200) { left = r.right + 18; top = Math.max(12, Math.min(innerHeight - ch - 12, r.top + r.height / 2 - ch / 2)); }
  card.style.left = Math.max(12, Math.min(innerWidth - cw - 12, left)) + 'px';
  card.style.top = top + 'px';
}
// Le texte s'écrit sous les yeux de la personne, lettre après lettre (instantané si les animations sont réduites)
let typing = [];
function type(node, text, delay) {
  const slow = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  node.style.minHeight = slow ? node.offsetHeight + 'px' : ''; // la place du texte complet est gardée : la bulle ne bouge pas
  node.textContent = slow ? '' : text;
  node.setAttribute('aria-label', text);
  if (!slow) return;
  let k = 0;
  const tick = () => { k = Math.min(text.length, k + (text.length > 120 ? 2 : 1)); node.textContent = text.slice(0, k); node.classList.toggle('typing', k < text.length); if (k < text.length) typing.push(setTimeout(tick, 16)); };
  typing.push(setTimeout(tick, delay));
}
export const tourSeen = () => { try { return localStorage.getItem('ct-tour') === 'done'; } catch { return true; } };
