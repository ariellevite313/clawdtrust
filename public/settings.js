// Paramètres de ClawdTrust : même présentation que les paramètres de Claude
// (titre, liste des sections à gauche, réglages à droite séparés par de fines lignes).
// Sections : Général, Compte, Confidentialité, Facturation, Utilisation, Connecteurs (MCP),
// et Administration (seulement pour le portefeuille administrateur, vérifié par le serveur).
import { $, esc, api, toast, applyTheme, short } from './wallet.js';

const FR = {
  title: 'Paramètres', close: 'Fermer', back: 'Retour',
  general: 'Général', account: 'Compte', privacy: 'Confidentialité', billing: 'Facturation', usageT: 'Utilisation', connectors: 'Connecteurs', admin: 'Administration',
  adLead: 'Ton portefeuille est l\'administrateur de ClawdTrust. Ce rôle vient du réglage du serveur, pas de la base de données : personne ne peut se le donner.',
  adStale: 'Pour offrir, retirer ou bannir, reconnecte ton portefeuille (ta connexion a plus de 12 heures).', adRelog: 'Reconnecter',
  adUsers: 'Comptes', adUsersD: (t, w, b) => `${t} au total · ${w} cette semaine · ${b} bannis`, adSubs: 'Abonnements actifs', adRev: 'Paiements sur 30 jours', adRevD: (u, n) => `${u} $ · ${n} paiement(s)`,
  adSys: 'Services', adSysD: (i, a, k) => `Images : ${i ? 'actives' : 'éteintes'} · Antivirus : ${a ? 'actif' : 'éteint'} · Liste des IA : ${k} fournisseurs`, adTreasury: 'Adresse qui reçoit les paiements',
  adGift: 'Offrir un abonnement', adGiftD: 'Pour un partenaire ou les participants d\'un hackathon. Le compte est prêt quand la personne se connecte avec ce portefeuille.',
  adWallet: 'Adresse du portefeuille', adDays: 'Jours', adGive: 'Offrir', adRevoke: 'Retirer l\'abonnement', adRevokeD: 'Arrête tout de suite l\'abonnement de ce portefeuille.',
  adBan: 'Bannir ou débannir', adBanD: 'Un portefeuille ou une adresse IP. Bannir gèle aussi les comptes du même réseau.', adTarget: 'Portefeuille ou adresse IP', adWhy: 'Raison (facultatif)', adBanB: 'Bannir', adUnban: 'Débannir',
  adPays: 'Derniers paiements', adGifts: 'Derniers abonnements offerts', adAlerts: 'Alertes de sécurité', adNone: 'Rien pour le moment.', adDone: 'C\'est fait.', adSure: 'Appuie encore pour confirmer',
  language: 'Langue', languageD: 'Langue de l\'interface et des rapports.', theme: 'Apparence', themeD: 'Clair, sombre, ou comme ton appareil.', auto: 'Auto', light: 'Clair', dark: 'Sombre',
  identity: 'Identifiant', plan: 'Offre', free: 'Gratuit', logout: 'Se déconnecter', logoutD: 'Ferme la session sur cet appareil.', logoutAll: 'Se déconnecter partout', logoutAllD: 'Ferme toutes les sessions ouvertes, sur tous tes appareils.',
  signIn: 'Se connecter', guestD: 'Connecte-toi pour garder ton historique, gérer ton offre et connecter une IA.',
  learn: 'Aider à améliorer ClawdTrust', learnD: 'Autorise ClawdTrust à apprendre de tes analyses et du travail des IA que tu connectes. Seuls des signaux anonymes sont gardés : quelle règle, quel langage, vraie ou fausse alerte, correction qui a marché. Jamais ton code ni tes secrets.',
  kept: 'Tes fichiers', keptD: 'Analysés puis oubliés. Seul un résumé du rapport reste dans ton historique.',
  learnOn: 'Merci, ClawdTrust apprendra de ton travail.', learnOff: 'Apprentissage désactivé.',
  current: 'Offre actuelle', until: 'Jusqu\'au', change: 'Changer d\'offre', upgrade: 'Passer à Pro', upgradeD: 'Dès 6 $ par mois. Plus : 3 fois Pro. Max : 10 fois Plus.',
  week: 'Usage de la semaine', resets: 'Remise à zéro le', notUsed: 'Pas encore utilisé cette semaine.', limit: 'Limite', points: 'points par semaine',
  conT: 'Connecteurs', conD: 'Branche ClawdTrust sur Claude, ChatGPT, Cursor, VS Code ou toute IA compatible MCP. Ton IA pourra analyser ton code, tes sites et tes API, vérifier ses propres corrections, lire le texte d\'une image, choisir des couleurs et te préparer une vidéo. Chaque analyse compte dans ta limite de la semaine.',
  server: 'Adresse du serveur', serverD: 'Pour les applications qui acceptent une clé dans un en-tête.', copy: 'Copier', copied: 'Copié',
  keys: 'Clés personnelles', keysD: 'Une clé par IA ou par appareil. Tu peux en supprimer une à tout moment.', newKey: 'Créer une clé', keyName: 'Nom de la clé (ex. Claude, Cursor)', create: 'Créer', cancel: 'Annuler', none: 'Aucune clé pour l\'instant.',
  created: 'Créée le', lastUsed: 'Utilisée le', never: 'jamais utilisée', del: 'Supprimer', delQ: 'Supprimer cette clé ? L\'IA qui l\'utilise ne pourra plus appeler ClawdTrust.',
  secretT: 'Ta nouvelle clé', secretD: 'Copie-la maintenant : elle ne sera plus jamais affichée.', withKey: 'Adresse personnelle (avec la clé)', withKeyD: 'À coller tel quel dans Claude ou ChatGPT. Garde-la secrète comme un mot de passe.', done: 'J\'ai copié',
  guides: 'Comment connecter', proOnly: 'Connecter une IA est inclus dans les offres payantes.', guestCon: 'Connecte-toi pour créer une clé et connecter ton IA.',
  g: {
    claude: ['Claude', 'Dans Claude, ouvre Paramètres, puis Connecteurs, et choisis « Ajouter un connecteur personnalisé ». Donne-lui le nom ClawdTrust et colle ton adresse personnelle.'],
    code: ['Claude Code', 'Dans ton terminal :'],
    chatgpt: ['ChatGPT', 'Dans ChatGPT, ouvre Paramètres, puis Connecteurs (mode développeur), et crée un connecteur. Colle ton adresse personnelle comme adresse du serveur.'],
    grok: ['Grok', 'Grok se connecte par l\'API de xAI (outils MCP distants). Dans ton code Python :'],
    cursor: ['Cursor', 'Ajoute ceci dans le fichier ~/.cursor/mcp.json :'],
    vscode: ['VS Code', 'Ajoute ceci dans le fichier .vscode/mcp.json de ton projet :'],
    other: ['Autre', 'Toute application compatible MCP (Windsurf, Zed, Cline…) : transport HTTP, adresse ci-dessous, en-tête Authorization: Bearer suivi de ta clé.'],
  },
  try: 'Ensuite, demande simplement à ton IA : « Vérifie la sécurité de ce fichier avec ClawdTrust ».',
  demo: 'Aperçu : dans la vraie application, tu crées ici ta clé et tu connectes ton IA.',
  tourT: 'Visite guidée', tourD: 'Revois à quoi sert chaque bouton, un par un.', tourB: 'Lancer',
  err: 'Action impossible.',
};
const EN = {
  title: 'Settings', close: 'Close', back: 'Back',
  general: 'General', account: 'Account', privacy: 'Privacy', billing: 'Billing', usageT: 'Usage', connectors: 'Connectors', admin: 'Admin',
  adLead: 'Your wallet is the ClawdTrust admin. This role comes from the server settings, not the database: nobody can give it to themselves.',
  adStale: 'To gift, revoke or ban, reconnect your wallet (your session is more than 12 hours old).', adRelog: 'Reconnect',
  adUsers: 'Accounts', adUsersD: (t, w, b) => `${t} in total · ${w} this week · ${b} banned`, adSubs: 'Active subscriptions', adRev: 'Payments, last 30 days', adRevD: (u, n) => `$${u} · ${n} payment(s)`,
  adSys: 'Services', adSysD: (i, a, k) => `Images: ${i ? 'on' : 'off'} · Antivirus: ${a ? 'on' : 'off'} · AI list: ${k} providers`, adTreasury: 'Address that receives payments',
  adGift: 'Gift a subscription', adGiftD: 'For a partner or hackathon participants. The account is ready when the person signs in with this wallet.',
  adWallet: 'Wallet address', adDays: 'Days', adGive: 'Gift', adRevoke: 'Revoke subscription', adRevokeD: 'Stops this wallet\'s subscription right now.',
  adBan: 'Ban or unban', adBanD: 'A wallet or an IP address. Banning also freezes accounts on the same network.', adTarget: 'Wallet or IP address', adWhy: 'Reason (optional)', adBanB: 'Ban', adUnban: 'Unban',
  adPays: 'Latest payments', adGifts: 'Latest gifted subscriptions', adAlerts: 'Security alerts', adNone: 'Nothing yet.', adDone: 'Done.', adSure: 'Tap again to confirm',
  language: 'Language', languageD: 'Language of the interface and reports.', theme: 'Appearance', themeD: 'Light, dark, or match your device.', auto: 'Auto', light: 'Light', dark: 'Dark',
  identity: 'Signed in as', plan: 'Plan', free: 'Free', logout: 'Log out', logoutD: 'Ends the session on this device.', logoutAll: 'Log out everywhere', logoutAllD: 'Ends every open session, on all your devices.',
  signIn: 'Sign in', guestD: 'Sign in to keep your history, manage your plan and connect an AI.',
  learn: 'Help improve ClawdTrust', learnD: 'Lets ClawdTrust learn from your scans and from the work of the AIs you connect. Only anonymous signals are kept: which rule, which language, real or false alert, which fix worked. Never your code or your secrets.',
  kept: 'Your files', keptD: 'Scanned, then forgotten. Only a summary of the report stays in your history.',
  learnOn: 'Thanks, ClawdTrust will learn from your work.', learnOff: 'Learning turned off.',
  current: 'Current plan', until: 'Until', change: 'Change plan', upgrade: 'Go Pro', upgradeD: 'From $6 a month. Plus: 3× Pro. Max: 10× Plus.',
  week: 'This week\'s usage', resets: 'Resets on', notUsed: 'Not used yet this week.', limit: 'Limit', points: 'points per week',
  conT: 'Connectors', conD: 'Plug ClawdTrust into Claude, ChatGPT, Cursor, VS Code or any MCP-compatible AI. Your AI can scan your code, sites and APIs, check its own fixes, read text from an image, pick colours and prepare a video for you. Each scan counts toward your weekly limit.',
  server: 'Server address', serverD: 'For apps that accept a key in a header.', copy: 'Copy', copied: 'Copied',
  keys: 'Personal keys', keysD: 'One key per AI or device. You can delete one at any time.', newKey: 'Create a key', keyName: 'Key name (e.g. Claude, Cursor)', create: 'Create', cancel: 'Cancel', none: 'No keys yet.',
  created: 'Created', lastUsed: 'Used', never: 'never used', del: 'Delete', delQ: 'Delete this key? The AI using it will no longer reach ClawdTrust.',
  secretT: 'Your new key', secretD: 'Copy it now: it will never be shown again.', withKey: 'Personal address (with the key)', withKeyD: 'Paste it as is into Claude or ChatGPT. Keep it secret, like a password.', done: 'I copied it',
  guides: 'How to connect', proOnly: 'Connecting an AI is included in paid plans.', guestCon: 'Sign in to create a key and connect your AI.',
  g: {
    claude: ['Claude', 'In Claude, open Settings, then Connectors, and choose "Add custom connector". Name it ClawdTrust and paste your personal address.'],
    code: ['Claude Code', 'In your terminal:'],
    chatgpt: ['ChatGPT', 'In ChatGPT, open Settings, then Connectors (developer mode), and create a connector. Paste your personal address as the server URL.'],
    grok: ['Grok', 'Grok connects through the xAI API (remote MCP tools). In your Python code:'],
    cursor: ['Cursor', 'Add this to ~/.cursor/mcp.json:'],
    vscode: ['VS Code', 'Add this to your project\'s .vscode/mcp.json:'],
    other: ['Other', 'Any MCP-compatible app (Windsurf, Zed, Cline…): HTTP transport, the address below, header Authorization: Bearer followed by your key.'],
  },
  try: 'Then just ask your AI: "Check this file\'s security with ClawdTrust".',
  demo: 'Preview: in the real app, you create your key here and connect your AI.',
  tourT: 'Guided tour', tourD: 'See what each button does, one by one.', tourB: 'Start',
  err: 'Could not do that.',
};

// Icônes des applications (sans fond, couleur du texte) ; ajoute ici les fichiers fournis dans brand/
const APP_ICON = { claude: 'lg-claude', code: 'lg-claude', chatgpt: 'lg-chatgpt', cursor: 'lg-cursor', vscode: 'lg-vscode', grok: 'lg-grok' };
const BASE = ['general', 'account', 'privacy', 'billing', 'usageT', 'connectors'];
const SECTIONS = BASE.concat('admin'); // « admin » n'apparaît que pour l'administrateur
const secs = () => (D?.S?.me?.user?.admin ? SECTIONS : BASE);
const ICON = { general: 'gear', account: 'user', privacy: 'lock', billing: 'card', usageT: 'bars', connectors: 'plug', admin: 'seal' };
let D = null, el = null, cur = 'general', guide = 'claude', fresh = null, keys = null, adm = null;

const T = k => (D.lang() === 'fr' ? FR : EN)[k] ?? EN[k] ?? k;
const ico = n => `<svg class="i sm"><use href="#${n}"/></svg>`;
const fmt = ms => new Date(ms).toLocaleDateString(D.lang() === 'fr' ? 'fr-FR' : 'en-US', { day: 'numeric', month: 'long', year: 'numeric' });
const row = (label, desc, ctrl, cls = '') => `<div class="srow ${cls}"><div class="sl"><b>${esc(label)}</b>${desc ? `<p>${esc(desc)}</p>` : ''}</div>${ctrl ? `<div class="sc">${ctrl}</div>` : ''}</div>`;
const seg = (id, items, on) => `<div class="seg small" data-seg="${id}">${items.map(([v, l]) => `<button type="button" data-v="${v}" class="${v === on ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
const field = (text, id) => `<div class="sfield"><code>${esc(text)}</code><button type="button" class="btn sm" data-copy="${esc(id)}">${esc(T('copy'))}</button></div>`;

export function openSettings(deps, section) {
  D = deps; cur = secs().includes(section) ? section : (secs().includes(cur) ? cur : 'general');
  if (!el) build();
  el.classList.add('open'); document.documentElement.classList.add('noscroll');
  el.classList.toggle('detail', !!section);
  render();
}
export function closeSettings() { el?.classList.remove('open'); document.documentElement.classList.remove('noscroll'); fresh = null; }

function build() {
  el = document.createElement('div'); el.className = 'settings'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = `<div class="spanel"><header class="shead"><button class="icon-btn sm sback" type="button" aria-label="Back">${ico('chevron')}</button><h2></h2><button class="icon-btn sm sx" type="button" aria-label="Close">${ico('close')}</button></header><div class="sbody"><nav class="snav"></nav><section class="spane"></section></div></div>`;
  document.body.append(el);
  el.addEventListener('click', onClick);
  el.addEventListener('keydown', e => { if (e.key === 'Escape') closeSettings(); if (e.key === 'Enter' && e.target.id === 'kname') createKey(); });
}

function render() {
  el.querySelector('h2').textContent = el.classList.contains('detail') && innerWidth < 760 ? T(cur) : T('title');
  if (!secs().includes(cur)) cur = 'general';
  el.querySelector('.snav').innerHTML = secs().map(s => `<button type="button" data-sec="${s}" class="${s === cur ? 'on' : ''}">${ico(ICON[s])}<span>${esc(T(s))}</span>${ico('chevron')}</button>`).join('');
  const pane = el.querySelector('.spane'), me = D.S.me, u = me?.user;
  let h = `<h3>${esc(T(cur))}</h3>`;
  if (cur === 'general') {
    const th = localStorage.getItem('ct-theme') || 'system';
    h += row(T('language'), T('languageD'), seg('lang', [['fr', 'Français'], ['en', 'English']], D.lang()));
    h += row(T('theme'), T('themeD'), seg('theme', [['system', T('auto')], ['light', T('light')], ['dark', T('dark')]], th));
    h += row(T('tourT'), T('tourD'), `<button class="btn sm" data-a="tour">${esc(T('tourB'))}</button>`);
  }
  if (cur === 'account') {
    if (!u) h += row(T('signIn'), T('guestD'), `<button class="btn sm dark" data-a="login">${esc(T('signIn'))}</button>`);
    else {
      h += row(T('identity'), u.email || u.name || '', `<span class="mono">${esc(u.address ? short(u.address) : u.github?.login || '')}</span>`);
      h += row(T('plan'), '', `<span class="pill">${esc(u.plan.pro ? (me.tiers?.[u.plan.tier]?.name || 'Pro') : T('free'))}</span>`);
      h += row(T('logout'), T('logoutD'), `<button class="btn sm" data-a="logout">${esc(T('logout'))}</button>`);
      h += row(T('logoutAll'), T('logoutAllD'), `<button class="btn sm" data-a="logoutAll">${esc(T('logoutAll'))}</button>`);
    }
  }
  if (cur === 'privacy') {
    const on = !!u?.prefs?.learn;
    h += row(T('learn'), T('learnD'), `<button type="button" class="switch${on ? ' on' : ''}" role="switch" aria-checked="${on}" data-a="learn" ${u ? '' : 'disabled'}><i></i></button>`);
    if (!u) h += `<p class="snote">${esc(T('guestD'))}</p>`;
    h += row(T('kept'), T('keptD'), '');
  }
  if (cur === 'billing') {
    const pl = u?.plan;
    h += row(T('current'), pl?.pro && pl.until ? `${T('until')} ${fmt(pl.until)}` : T('upgradeD'), `<span class="pill">${esc(pl?.pro ? (me.tiers?.[pl.tier]?.name || 'Pro') : T('free'))}</span>`);
    h += row(pl?.pro ? T('change') : T('upgrade'), pl?.pro ? T('upgradeD') : '', `<button class="btn sm dark" data-a="pro">${esc(pl?.pro ? T('change') : T('upgrade'))}</button>`);
  }
  if (cur === 'usageT') {
    const us = me?.usage;
    if (us) {
      h += `<div class="srow col"><div class="sl"><b>${esc(T('week'))}</b><p>${esc(us.resetAt ? `${T('resets')} ${fmt(us.resetAt)}` : T('notUsed'))}</p></div><div class="smeter"><div class="meter${us.percent >= 80 ? ' warn' : ''}"><i></i></div><span>${us.percent} %</span></div></div>`;
      h += row(T('limit'), `${us.limit} ${T('points')}`, '');
    }
  }
  if (cur === 'connectors') h += connectorsHtml(u);
  if (cur === 'admin') h += adminHtml();
  pane.innerHTML = h;
  pane.querySelector('.smeter .meter i')?.style.setProperty('--w', (me?.usage?.percent || 0) + '%');
  if (cur === 'connectors' && u?.plan?.pro && keys === null) loadKeys();
  if (cur === 'admin' && adm === null) loadAdmin();
}

function adminHtml() {
  let h = `<p class="slead">${esc(T('adLead'))}</p>`;
  if (!adm) return h + `<p class="snote">…</p>`;
  if (adm.err) return h + `<p class="snote">${esc(adm.err)}</p>`;
  if (!adm.fresh) h += row(T('adStale'), '', `<button class="btn sm dark" data-a="login">${esc(T('adRelog'))}</button>`);
  const s = adm.subs || {}, fr = D.lang() === 'fr';
  h += row(T('adUsers'), T('adUsersD')(adm.users.total, adm.users.week, adm.users.banned), '');
  h += row(T('adSubs'), `Pro ${s.pro || 0} · Plus ${s.plus || 0} · Max ${s.max || 0}`, '');
  h += row(T('adRev'), T('adRevD')(adm.revenue30, adm.payments30), '');
  h += row(T('adSys'), T('adSysD')(adm.images?.ready, adm.antivirus, adm.aiKeys?.providers || 0), '');
  if (adm.treasury) h += row(T('adTreasury'), '', `<span class="mono">${esc(short(adm.treasury))}</span>`);
  const dis = adm.fresh ? '' : 'disabled';
  h += `<h4>${esc(T('adGift'))}</h4><p class="snote">${esc(T('adGiftD'))}</p>
    <div class="adform"><input id="adGW" placeholder="${esc(T('adWallet'))}" maxlength="64" autocomplete="off" spellcheck="false">
    <div class="adline">${seg('adTier', [['pro', 'Pro'], ['plus', 'Plus'], ['max', 'Max']], el._tier || 'max')}<input id="adGD" type="number" min="1" max="366" value="90" aria-label="${esc(T('adDays'))}"><span class="muted">${esc(T('adDays'))}</span></div>
    <div class="adline"><button class="btn sm dark" data-a="adGrant" ${dis}>${esc(T('adGive'))}</button><button class="btn sm" data-a="adRevoke" ${dis}>${esc(T('adRevoke'))}</button></div></div>`;
  h += `<h4>${esc(T('adBan'))}</h4><p class="snote">${esc(T('adBanD'))}</p>
    <div class="adform"><input id="adBT" placeholder="${esc(T('adTarget'))}" maxlength="64" autocomplete="off" spellcheck="false"><input id="adBW" placeholder="${esc(T('adWhy'))}" maxlength="120">
    <div class="adline"><button class="btn sm dark" data-a="adBan" ${dis}>${esc(T('adBanB'))}</button><button class="btn sm" data-a="adUnban" ${dis}>${esc(T('adUnban'))}</button></div></div>`;
  const when = ms => new Date(ms).toLocaleString(fr ? 'fr-FR' : 'en-US', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const list = (title, items, fn) => `<h4>${esc(title)}</h4>` + (items?.length ? `<div class="adlist">${items.map(fn).join('')}</div>` : `<p class="snote">${esc(T('adNone'))}</p>`);
  h += list(T('adPays'), adm.lastPayments, p => `<div><b>${esc(String(p.tier || 'pro').toUpperCase())} · ${esc(String(p.usd ?? ''))} $</b><small>${esc(when(p.at))} · ${esc(p.method || '')}</small></div>`);
  h += list(T('adGifts'), adm.grants, g => `<div><b>${esc(String(g.tier).toUpperCase())} · ${esc(String(g.days))} ${esc(T('adDays').toLowerCase())}</b><small>${esc(when(g.at))} · ${esc(g.id)}</small></div>`);
  h += list(T('adAlerts'), adm.alerts, a => `<div><b>${esc(a.type)}</b><small>${esc(when(Date.parse(a.at)))} · ${esc(a.info || '')}</small></div>`);
  return h;
}
async function loadAdmin() {
  try { adm = await api('/api/admin'); } catch (e) { adm = { err: e.message }; }
  if (cur === 'admin') render();
}
async function adminAction(btn, action, extra = {}) {
  if (!btn.dataset.sure) { // deuxième appui pour confirmer
    btn.dataset.sure = '1'; const o = btn.textContent; btn.textContent = T('adSure'); btn.classList.add('dark');
    setTimeout(() => { if (btn.isConnected) { delete btn.dataset.sure; btn.textContent = o; if (!/adGrant|adBan/.test(btn.dataset.a)) btn.classList.remove('dark'); } }, 4000);
    return;
  }
  const v = (el.querySelector(action.includes('grant') || action === 'revoke' ? '#adGW' : '#adBT')?.value || '').trim();
  const isIp = /^(?:\d{1,3}\.){3}\d{1,3}$|:/.test(v);
  const act = action === 'ban' ? (isIp ? 'ban-ip' : 'ban-wallet') : action === 'unban' ? (isIp ? 'unban-ip' : 'unban-wallet') : action;
  try {
    await api('/api/admin/action', { method: 'POST', body: { action: act, value: v, ...extra } });
    toast(T('adDone'), 1800); adm = null; loadAdmin();
  } catch (e) { toast(e.message); if (e.data?.relogin) { adm = null; loadAdmin(); } }
}

function connectorsHtml(u) {
  const base = window.CT_DEMO ? (D.lang() === 'fr' ? 'https://ton-domaine/mcp' : 'https://your-domain/mcp') : location.origin + '/mcp', pro = !!u?.plan?.pro, demo = !!window.CT_DEMO;
  const sample = fresh?.secret || 'ct_••••••••••••';
  const personal = `${base}/k/${sample}`;
  let h = `<p class="slead">${esc(T('conD'))}</p>`;
  if (demo) h += `<p class="snote">${esc(T('demo'))}</p>`;
  if (fresh) h += `<div class="skey"><b>${esc(T('secretT'))}</b><p>${esc(T('secretD'))}</p>${field(fresh.secret, 'secret')}<b>${esc(T('withKey'))}</b><p>${esc(T('withKeyD'))}</p>${field(personal, 'personal')}<button class="btn sm dark" data-a="done">${esc(T('done'))}</button></div>`;
  h += row(T('server'), T('serverD'), '', 'nb') + field(base, 'base');
  if (!u && !demo) h += row(T('keys'), T('guestCon'), `<button class="btn sm dark" data-a="login">${esc(T('signIn'))}</button>`);
  else if (!pro && !demo) h += row(T('keys'), T('proOnly'), `<button class="btn sm dark" data-a="pro">${esc(T('upgrade'))}</button>`);
  else {
    h += row(T('keys'), T('keysD'), `<button class="btn sm dark" data-a="newKey" ${demo ? 'disabled' : ''}>${ico('plus')}<span>${esc(T('newKey'))}</span></button>`);
    h += `<div class="knew" hidden><input id="kname" maxlength="40" placeholder="${esc(T('keyName'))}"><button class="btn sm dark" data-a="create">${esc(T('create'))}</button><button class="btn sm" data-a="cancelKey">${esc(T('cancel'))}</button></div>`;
    h += `<div class="klist">${keys?.length ? keys.map(k => `<div class="kitem"><div><b>${esc(k.name)}</b><small class="mono">${esc(k.prefix)}…</small><small>${esc(T('created'))} ${esc(fmt(k.createdAt))} · ${esc(k.lastUsed ? `${T('lastUsed')} ${fmt(k.lastUsed)}` : T('never'))}</small></div><button class="btn sm" data-del="${esc(k.id)}">${esc(T('del'))}</button></div>`).join('') : `<p class="snote">${esc(keys ? T('none') : '')}</p>`}</div>`;
  }
  // Guides
  const G = T('g'), key = fresh?.secret || (D.lang() === 'fr' ? 'ct_ta_cle' : 'ct_your_key');
  const code = {
    code: `claude mcp add --transport http clawdtrust ${base} --header "Authorization: Bearer ${key}"`,
    cursor: JSON.stringify({ mcpServers: { clawdtrust: { url: base, headers: { Authorization: `Bearer ${key}` } } } }, null, 2),
    vscode: JSON.stringify({ servers: { clawdtrust: { type: 'http', url: base, headers: { Authorization: `Bearer ${key}` } } } }, null, 2),
    grok: `import os\nfrom xai_sdk import Client\nfrom xai_sdk.chat import user\nfrom xai_sdk.tools import mcp\n\nclient = Client(api_key=os.getenv("XAI_API_KEY"))\nchat = client.chat.create(\n    model="grok-4.3",\n    tools=[mcp(server_url="${base}", extra_headers={"Authorization": "Bearer ${key}"})],\n)\nchat.append(user("${D.lang() === 'fr' ? 'Vérifie la sécurité de ce code avec ClawdTrust' : 'Check this code with ClawdTrust'}"))\nprint(chat.sample().content)`,
    claude: personal, chatgpt: personal, other: base,
  }[guide];
  h += `<h4>${esc(T('guides'))}</h4><div class="gtabs">${Object.entries(G).map(([k, v]) => `<button type="button" data-g="${k}" class="${k === guide ? 'on' : ''}">${APP_ICON[k] ? `<span class="lg lg-glyph ${APP_ICON[k]}"></span>` : ''}${esc(v[0])}</button>`).join('')}</div>`;
  h += `<div class="gbody"><p>${esc(G[guide][1])}</p><pre class="gcode">${esc(code)}</pre><button class="btn sm" data-copy="guide">${esc(T('copy'))}</button><p class="snote">${esc(T('try'))}</p></div>`;
  el._copy = { base, personal, secret: fresh?.secret || '', guide: code };
  return h;
}

async function loadKeys() {
  try { const r = await api('/api/keys'); keys = r.keys; } catch { keys = []; }
  if (cur === 'connectors') render();
}
async function createKey() {
  const name = el.querySelector('#kname')?.value || '';
  try { const r = await api('/api/keys', { method: 'POST', body: { name } }); fresh = r; keys = [...(keys || []), r.key]; render(); }
  catch (e) { toast(e.message || T('err')); }
}

async function onClick(e) {
  const t = e.target;
  if (t === el || t.closest('.sx')) return closeSettings();
  if (t.closest('.sback')) { el.classList.remove('detail'); return render(); }
  const sec = t.closest('[data-sec]')?.dataset.sec;
  if (sec) { cur = sec; el.classList.add('detail'); return render(); }
  const sg = t.closest('[data-seg] button');
  if (sg) {
    const id = sg.parentElement.dataset.seg, v = sg.dataset.v;
    if (id === 'adTier') { el._tier = v; sg.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === sg)); return; }
    if (id === 'lang') D.setLang(v); else { applyTheme(v); D.syncTheme?.(); }
    return render();
  }
  const g = t.closest('[data-g]')?.dataset.g; if (g) { guide = g; return render(); }
  const cp = t.closest('[data-copy]');
  if (cp) { const text = el._copy?.[cp.dataset.copy] || ''; try { await navigator.clipboard.writeText(text); } catch { /* */ } const o = cp.textContent; cp.textContent = T('copied'); setTimeout(() => { cp.textContent = o; }, 1400); return; }
  const del = t.closest('[data-del]')?.dataset.del;
  if (del) { if (!confirmInline(t.closest('[data-del]'))) return; try { await api('/api/keys/delete', { method: 'POST', body: { id: del } }); keys = keys.filter(k => k.id !== del); render(); } catch (er) { toast(er.message || T('err')); } return; }
  const a = t.closest('[data-a]')?.dataset.a;
  if (!a) return;
  if (a === 'login') { closeSettings(); D.login(); }
  if (a === 'tour') { closeSettings(); D.tour?.(); }
  if (a === 'pro') { closeSettings(); D.openPro(); }
  if (a === 'logout') { await D.logout(); }
  if (a === 'logoutAll') { await api('/api/auth/logout-all', { method: 'POST' }).catch(() => {}); location.reload(); }
  if (a === 'learn') {
    const on = !D.S.me?.user?.prefs?.learn;
    try { const r = await api('/api/prefs', { method: 'POST', body: { learn: on } }); D.S.me.user = r.user; toast(T(on ? 'learnOn' : 'learnOff'), 1800); render(); } catch (er) { toast(er.message || T('err')); }
  }
  if (a === 'newKey') { const k = el.querySelector('.knew'); k.hidden = false; k.querySelector('input').focus(); }
  if (a === 'cancelKey') el.querySelector('.knew').hidden = true;
  if (a === 'create') createKey();
  if (a === 'adGrant') adminAction(t.closest('[data-a]'), 'grant', { tier: el._tier || 'max', days: Number(el.querySelector('#adGD')?.value || 90) });
  if (a === 'adRevoke') adminAction(t.closest('[data-a]'), 'revoke');
  if (a === 'adBan') adminAction(t.closest('[data-a]'), 'ban', { why: el.querySelector('#adBW')?.value || '' });
  if (a === 'adUnban') adminAction(t.closest('[data-a]'), 'unban');
  if (a === 'done') { fresh = null; render(); }
}
// Deuxième clic pour confirmer une suppression (pas de fenêtre du navigateur)
function confirmInline(b) {
  if (b.dataset.sure) return true;
  b.dataset.sure = '1'; const o = b.textContent; b.textContent = D.lang() === 'fr' ? 'Confirmer' : 'Confirm'; b.classList.add('dark');
  toast(T('delQ'), 3000);
  setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = o; b.classList.remove('dark'); } }, 4000);
  return false;
}
