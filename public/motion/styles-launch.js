// Style « Annonce de lancement » (appris de la promo ClawdTrust) : format ordinateur, le danger d'abord,
// une fenêtre d'application au centre, des mots qui sortent du flou, des mots qui tournent, une fin noire.
// Lignes de texte :
//   phrases simples, dans l'ordre : accroche 1, accroche 2, réponse (« X le trouve avant eux »), annonce finale
//   ! alerte du danger        > demande tapée dans l'app        < réponse de l'app
//   - étape du travail        + mot qui tourne à la fin
// Les photos et extraits sont montrés dans la fenêtre, comme des captures de l'app, avec un zoom lent.
import { clamp, lerp, ease, font, cover, timeline, DISPLAY, MONO } from './engine.js';
import { paintBg } from './palette.js';

export const ANNONCE_DEFAULTS = {
  fr: ['Une seule ligne oubliée.', 'Et un pirate entre.', '! Clé de paiement volée', '! Base clients mise en vente', '! Portefeuille vidé', 'On la trouve avant eux.', '> github.com/ma-boutique/api', '- Lit tous les fichiers', '- Suit les données des utilisateurs', '- Cherche les clés et les secrets', '< 3 failles trouvées. Corrigées en un clic.', '+ Moins de failles.', '+ Plus de clients rassurés.', '+ Plus de nuits tranquilles.', 'Disponible la semaine prochaine.'],
  en: ['One forgotten line.', 'And a hacker walks in.', '! Payment key stolen', '! Customer database for sale', '! Wallet drained', 'We find it first.', '> github.com/my-shop/api', '- Reads every file', '- Follows user data', '- Looks for keys and secrets', '< 3 flaws found. Fixed in one click.', '+ Fewer flaws.', '+ More confident customers.', '+ More peaceful nights.', 'Available next week.'],
  end: { fr: 'Bientôt disponible', en: 'Coming soon' },
};

const MUTE = '#6b6b73', BG = '#f6f6f7';
// mots qui sortent du flou un par un ; réduit la taille si la phrase est trop longue
function blurWords(S, str, x, y, size, t, { color = '#0b0b0c', weight = 600, step = 0.12, maxW = S.W * 0.86 } = {}) {
  const g = S.g, toks = String(str || '').split(/\s+/).filter(Boolean);
  font(S, size, weight, DISPLAY); let ws = toks.map(w => g.measureText(w).width), sp = g.measureText(' ').width, tw = ws.reduce((a, b) => a + b, 0) + sp * (toks.length - 1);
  if (tw > maxW) { const k = maxW / tw; size *= k; font(S, size, weight, DISPLAY); ws = ws.map(w => w * k); sp *= k; tw = maxW; }
  let cx = x - tw / 2;
  toks.forEach((w, i) => {
    const p = clamp((t - i * step) / 0.45), e = ease.out(p);
    if (p > 0) { g.save(); g.globalAlpha = p; if (p < 1) g.filter = `blur(${((1 - e) * 8 * S.U).toFixed(1)}px)`; font(S, size, weight, DISPLAY); g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(w, cx, y + (1 - e) * 22 * S.U); g.restore(); }
    cx += ws[i] + sp;
  });
}
function rrect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
// fenêtre d'ordinateur : barre de titre, trois pastilles, titre au centre
function windowBox(S, x, y, w, h, { dark = false, title = '' } = {}) {
  const g = S.g, U = S.U, r = 22 * U, bar = 46 * U;
  g.save(); g.shadowColor = dark ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.14)'; g.shadowBlur = 90 * U; g.shadowOffsetY = 30 * U;
  rrect(g, x, y, w, h, r); g.fillStyle = dark ? '#0d0d0f' : '#fff'; g.fill(); g.restore();
  g.save(); rrect(g, x, y, w, h, r); g.clip();
  g.fillStyle = dark ? '#1d1d22' : '#ececef'; g.fillRect(x, y + bar, w, 1 * U);
  for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + (26 + k * 22) * U, y + bar / 2, 6.5 * U, 0, 7); g.fillStyle = dark ? '#2a2a30' : '#e2e2e6'; g.fill(); }
  font(S, 15, 500, DISPLAY); g.fillStyle = dark ? '#8a8a93' : MUTE; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(title, x + w / 2, y + bar / 2);
  return { cx: x, cy: y + bar, cw: w, ch: h - bar, restore: () => g.restore() };
}
function toast(S, x, y, w, title, p) {
  const g = S.g, U = S.U, h = 84 * U; if (p <= 0) return;
  g.save(); g.globalAlpha = p; g.translate((1 - p) * 60 * U, 0);
  g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 50 * U; rrect(g, x, y, w, h, 18 * U); g.fillStyle = 'rgba(22,22,26,0.94)'; g.fill(); g.shadowColor = 'transparent';
  g.strokeStyle = 'rgba(255,80,70,0.5)'; g.lineWidth = 1.5 * U; g.stroke();
  g.beginPath(); g.arc(x + 32 * U, y + h / 2, 7 * U, 0, 7); g.fillStyle = '#ff3b30'; g.shadowColor = '#ff3b30'; g.shadowBlur = 16 * U; g.fill(); g.shadowBlur = 0;
  font(S, 24, 600, DISPLAY); g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(title, x + 56 * U, y + h / 2, w - 76 * U);
  g.restore();
}

export function annonce(S, I) {
  const W = S.W, H = S.H, U = S.U, V = H > W, lang = I.lang === 'en' ? 'en' : 'fr';
  // fond demandé dans la description (uni ou dégradé) : remplace le gris clair, le texte prend la couleur lisible
  const fill = (S, c) => (I.bg && c === BG ? paintBg(S, I.bg) : (S.g.fillStyle = c, S.g.fillRect(0, 0, S.W, S.H)));
  const INK = I.bg ? I.ink : '#0b0b0c';
  const lines = I.lines.length ? I.lines : ANNONCE_DEFAULTS[lang];
  const pick = re => lines.filter(l => re.test(l)).map(l => l.replace(re, '').trim()).filter(Boolean);
  const plain = lines.filter(l => !/^[!><+-]/.test(l));
  const alerts = pick(/^!\s*/).slice(0, 4), ask = pick(/^>\s*/)[0] || ANNONCE_DEFAULTS[lang][6].slice(2), steps = pick(/^-\s*/).slice(0, 5), replies = pick(/^<\s*/), roll = pick(/^\+\s*/).slice(0, 4);
  const hook = plain.slice(0, 2), answer = plain[2] || '', announce = plain.length > 3 ? plain[plain.length - 1] : '';
  const brand = I.brand || 'ClawdTrust', end = I.end || ANNONCE_DEFAULTS.end[lang], media = I.media || [];
  const winW = V ? W * 0.92 : W * 0.77, winH = V ? H * 0.52 : H * 0.81, wx = (W - winW) / 2, wy = (H - winH) / 2;
  const big = V ? 64 : 76;
  const scenes = [];

  // 1. accroche
  if (hook.length) scenes.push({ dur: 1.7 * hook.length, draw: (S, t, d) => { fill(S, BG); const k = Math.min(hook.length - 1, Math.floor(t / 1.7)); blurWords(S, hook[k], W / 2, H / 2, big, t - k * 1.7 - 0.15, { color: INK }); } });

  // 2. le danger : code piégé qui s'allume en rouge, alertes qui arrivent
  if (alerts.length) scenes.push({ dur: 3.4 + alerts.length * 0.8, tin: 'blur', draw: (S, t, d) => {
    const g = S.g; fill(S, '#e9e9ec');
    const z = 1 + 0.08 * ease.inOut(clamp((t - 2.2) / 1.4)), dx = -60 * U * ease.inOut(clamp((t - 2.2) / 1.4)) * (V ? 0 : 1);
    g.save(); g.translate(W / 2 + dx, H / 2); g.scale(z * (0.96 + 0.04 * ease.out(clamp(t / 0.6))), z * (0.96 + 0.04 * ease.out(clamp(t / 0.6)))); g.translate(-W / 2, -H / 2);
    const box = windowBox(S, wx, wy, winW, winH, { dark: true, title: lang === 'fr' ? 'api/paiement.js' : 'api/payment.js' });
    const code = [['// ' + (lang === 'fr' ? 'paiement de la commande' : 'pay for the order'), 0], ['import Stripe from "stripe"', 0], ['', 0], ['const stripe = Stripe("sk_live_51H8xQ2kT9vLm…")', 1], ['', 0], ['app.post("/pay", async (req, res) => {', 0], ['  const u = await db.query(', 0], ['    "SELECT * FROM clients WHERE id=" + req.body.id)', 1], ['  await stripe.charges.create({ amount: req.body.total })', 0], ['  res.json(u)', 0], ['})', 0]];
    const lh = Math.min(44 * U, box.ch / (code.length + 2)), fs = lh / U * 0.56;
    code.forEach(([l, hot], i) => {
      const p = ease.out(clamp((t - 0.15 - i * 0.1) / 0.3)), y = box.cy + lh * (i + 1);
      if (hot && t > 1.7) { g.fillStyle = 'rgba(255,59,48,0.16)'; g.fillRect(box.cx, y - lh / 2, box.cw, lh); g.fillStyle = '#ff3b30'; g.fillRect(box.cx, y - lh / 2, 4 * U, lh); }
      g.save(); g.globalAlpha = p; font(S, fs, 500, MONO); g.textBaseline = 'middle'; g.textAlign = 'left';
      g.fillStyle = '#4a4a52'; g.fillText(String(i + 12), box.cx + 30 * U, y);
      g.fillStyle = hot ? '#ff6b61' : l.startsWith('//') ? '#5c5c66' : '#c9c9d1'; g.fillText(l, box.cx + 30 * U + fs * U * 2.6, y, box.cw - 80 * U); g.restore();
    });
    box.restore(); g.restore();
    const tw = V ? W * 0.8 : Math.min(560 * U, W * 0.32), tx = V ? (W - tw) / 2 : W - tw - 70 * U;
    alerts.forEach((a, i) => toast(S, tx, (V ? H * 0.62 : H * 0.22) + i * 110 * U, tw, a, ease.out(clamp((t - 3.2 - i * 0.75) / 0.4))));
  } });

  // 3. la réponse : logo + phrase
  if (answer) scenes.push({ dur: 2.5, tin: 'blur', draw: (S, t) => {
    const g = S.g; fill(S, BG);
    let x = W / 2;
    if (I.logo) { const s = (V ? 110 : 96) * U, p = ease.out(clamp(t / 0.5)); g.save(); g.globalAlpha = p; cover(S, I.logo, W / 2 - s / 2, H / 2 - s - 40 * U, s, s, { radius: 18 * U }); g.restore(); }
    blurWords(S, answer, x, I.logo ? H / 2 + 40 * U : H / 2, big, t - 0.25, { color: INK });
  } });

  // 4. l'app au travail : on tape la demande, les étapes défilent, la réponse arrive, puis les captures
  const appDur = 6.2 + (steps.length ? 0.5 * steps.length : 0) + (replies.length ? 1.4 * replies.length : 0);
  scenes.push({ dur: appDur, tin: 'blur', draw: (S, t, d) => {
    const g = S.g; fill(S, BG);
    g.save(); g.translate(0, (1 - ease.out(clamp(t / 0.7))) * 40 * U);
    const box = windowBox(S, wx, wy, winW, winH, { title: brand });
    const side = V ? 0 : Math.min(300 * U, box.cw * 0.2);
    if (side) { g.fillStyle = '#f6f6f7'; g.fillRect(box.cx, box.cy, side, box.ch); g.fillStyle = '#ececef'; g.fillRect(box.cx + side, box.cy, 1 * U, box.ch);
      if (I.logo) cover(S, I.logo, box.cx + 24 * U, box.cy + 26 * U, 32 * U, 32 * U, { radius: 8 * U });
      font(S, 22, 600, DISPLAY); g.fillStyle = '#0b0b0c'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(brand, box.cx + (I.logo ? 68 : 26) * U, box.cy + 42 * U, side - 80 * U);
      for (let k = 0; k < 4; k++) { g.fillStyle = k ? '#e2e2e6' : '#ebebee'; rrect(g, box.cx + 16 * U, box.cy + (92 + k * 50) * U, side - 32 * U, 38 * U, 10 * U); if (!k) g.fill(); g.fillStyle = '#d4d4da'; g.fillRect(box.cx + 30 * U, box.cy + (108 + k * 50) * U, (side - 90 * U) * (0.8 - k * 0.12), 7 * U); } }
    const mx = box.cx + side, mw = box.cw - side, ccx = mx + mw / 2;
    const send = 2.6, res = send + 0.9 + steps.length * 0.5 + 0.6;
    const pc = ease.inOut(clamp((t - send) / 0.6));
    // titre d'accueil
    if (pc < 1) { g.save(); g.globalAlpha = 1 - pc; font(S, V ? 34 : 48, 600, DISPLAY); g.fillStyle = '#0b0b0c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(lang === 'fr' ? 'Qu\'est-ce qu\'on vérifie aujourd\'hui ?' : 'What are we checking today?', ccx, box.cy + box.ch * 0.36 - pc * 30 * U, mw * 0.9); g.restore(); }
    // zone de saisie
    const cw = Math.min(860 * U, mw * 0.84), chh = 118 * U, cy = lerp(box.cy + box.ch * 0.45, box.cy + box.ch - chh - 28 * U, pc);
    g.save(); g.shadowColor = 'rgba(0,0,0,0.06)'; g.shadowBlur = 40 * U; rrect(g, ccx - cw / 2, cy, cw, chh, 28 * U); g.fillStyle = '#fff'; g.fill(); g.shadowBlur = 0; g.strokeStyle = '#dedee3'; g.lineWidth = 1.5 * U; g.stroke(); g.restore();
    const n = Math.round(ask.length * clamp((t - 0.8) / 1.4));
    font(S, 22, 500, DISPLAY); g.textAlign = 'left'; g.textBaseline = 'middle';
    if (t < send) { g.fillStyle = n ? '#0b0b0c' : '#9a9aa2'; const s = n ? ask.slice(0, n) : (lang === 'fr' ? 'Lien GitHub, site ou code…' : 'GitHub link, website or code…'); g.fillText(s, ccx - cw / 2 + 26 * U, cy + 38 * U, cw - 52 * U); if (n && Math.floor(t * 2.5) % 2 === 0) { g.fillStyle = '#0b0b0c'; g.fillRect(ccx - cw / 2 + 28 * U + g.measureText(s).width, cy + 24 * U, 2 * U, 28 * U); } }
    else { g.fillStyle = '#9a9aa2'; g.fillText(lang === 'fr' ? 'Répondre…' : 'Reply…', ccx - cw / 2 + 26 * U, cy + 38 * U); }
    g.beginPath(); g.arc(ccx + cw / 2 - 46 * U, cy + chh - 40 * U, 24 * U, 0, 7); g.fillStyle = '#0b0b0c'; g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 2.6 * U; g.beginPath(); g.moveTo(ccx + cw / 2 - 46 * U, cy + chh - 30 * U); g.lineTo(ccx + cw / 2 - 46 * U, cy + chh - 50 * U); g.moveTo(ccx + cw / 2 - 54 * U, cy + chh - 42 * U); g.lineTo(ccx + cw / 2 - 46 * U, cy + chh - 50 * U); g.lineTo(ccx + cw / 2 - 38 * U, cy + chh - 42 * U); g.stroke();
    // fil de discussion
    if (t > send) {
      const tx = ccx - Math.min(900 * U, mw * 0.86) / 2, tw = Math.min(900 * U, mw * 0.86); let y = box.cy + 40 * U;
      const app = at => ease.out(clamp((t - at) / 0.35));
      // bulle de l'utilisateur, à droite
      font(S, 21, 500, DISPLAY); const bw = Math.min(g.measureText(ask).width + 44 * U, tw * 0.8);
      g.save(); g.globalAlpha = app(send + 0.1); rrect(g, tx + tw - bw, y, bw, 52 * U, [22 * U, 22 * U, 6 * U, 22 * U]); g.fillStyle = '#0b0b0c'; g.fill(); g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(ask, tx + tw - bw + 22 * U, y + 26 * U, bw - 44 * U); g.restore();
      y += 80 * U;
      // ligne de travail : trois points qui respirent, puis « terminé »
      const working = t < res;
      g.save(); g.globalAlpha = app(send + 0.4); font(S, 20, 500, DISPLAY); g.fillStyle = '#55555c'; g.textAlign = 'left'; g.textBaseline = 'middle';
      if (working) for (let k = 0; k < 3; k++) { g.globalAlpha = app(send + 0.4) * (0.25 + 0.75 * Math.abs(Math.sin(t * 3.2 - k * 0.6))); g.beginPath(); g.arc(tx + 5 * U + k * 15 * U, y, 4.5 * U, 0, 7); g.fillStyle = '#0b0b0c'; g.fill(); }
      g.globalAlpha = app(send + 0.4); g.fillStyle = '#55555c'; g.fillText(working ? (lang === 'fr' ? 'Au travail' : 'Working') : (lang === 'fr' ? `Travail terminé en ${Math.max(1, Math.round(res - send))} s` : `Done in ${Math.max(1, Math.round(res - send))} s`), tx + (working ? 56 : 0) * U, y); g.restore();
      y += 34 * U;
      if (working) steps.forEach((s, i) => { const at = send + 0.6 + i * 0.5, p = app(at); if (p <= 0) return; g.save(); g.globalAlpha = p; g.fillStyle = '#e4e4e8'; g.fillRect(tx + 4 * U, y - 6 * U, 2 * U, 34 * U);
        g.beginPath(); g.arc(tx + 34 * U, y + 10 * U, 10 * U, 0, 7); const ok = t > at + 0.45; g.fillStyle = ok ? '#0b0b0c' : '#fff'; g.strokeStyle = '#0b0b0c'; g.lineWidth = 2 * U; g.fill(); g.stroke();
        if (ok) { g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(tx + 29 * U, y + 10 * U); g.lineTo(tx + 33 * U, y + 14 * U); g.lineTo(tx + 40 * U, y + 6 * U); g.stroke(); }
        font(S, 18, 500, DISPLAY); g.fillStyle = '#3a3a3f'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(s, tx + 56 * U, y + 10 * U); g.restore(); y += 40 * U; });
      // réponses de l'app, avec la phrase surlignée
      replies.forEach((r, i) => { const at = res + i * 1.4, p = app(at); if (p <= 0) return; g.save(); g.globalAlpha = p; g.translate(0, (1 - p) * 14 * U);
        font(S, 23, 500, DISPLAY); const w = Math.min(g.measureText(r).width, tw - 40 * U); g.fillStyle = '#fff1a8'; rrect(g, tx - 4 * U, y - 4 * U, w + 12 * U, 40 * U, 6 * U); g.fill();
        g.fillStyle = '#1b1b1f'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(r, tx + 2 * U, y + 16 * U, tw - 40 * U); g.restore(); y += 56 * U; });
    }
    box.restore(); g.restore();
  } });

  // 5. captures de l'app (photos et extraits fournis), dans la fenêtre, zoom lent
  media.slice(0, 8).forEach((m, i) => scenes.push({ dur: 2.6, tin: 'blur', draw: (S, t, d, T) => {
    const g = S.g; fill(S, BG); const p = ease.out(clamp(t / 0.5));
    g.save(); g.translate(W / 2, H / 2); const z = 0.97 + 0.03 * p; g.scale(z, z); g.translate(-W / 2, -H / 2); g.globalAlpha = p;
    const box = windowBox(S, wx, wy, winW, winH, { title: brand });
    cover(S, m, box.cx, box.cy, box.cw, box.ch, { t: T, zoom: 1.02 + 0.08 * t / d, px: 0.5, py: 0.4 });
    box.restore(); g.restore();
  } }));

  // 6. mots qui tournent
  if (roll.length) scenes.push({ dur: 0.6 + roll.length * 1.4, tin: 'blur', draw: (S, t) => {
    const g = S.g; fill(S, BG); const lh = big * 1.3 * U;
    g.save(); g.beginPath(); g.rect(0, H / 2 - lh / 2, W, lh); g.clip();
    roll.forEach((r, i) => { const at = 0.2 + i * 1.4, pin = ease.inOut(clamp((t - at) / 0.5)), pout = i === roll.length - 1 ? 0 : ease.inOut(clamp((t - at - 1.4) / 0.5)); if (pin <= 0 || pout >= 1) return;
      g.save(); g.globalAlpha = pin * (1 - pout); font(S, big, 600, DISPLAY); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(r, W / 2, H / 2 + (1 - pin) * lh - pout * lh, W * 0.9); g.restore(); });
    g.restore();
  } });

  // 7. annonce
  if (announce) scenes.push({ dur: 3, tin: 'blur', draw: (S, t) => { fill(S, BG); blurWords(S, announce, W / 2, H / 2, big, t - 0.1, { step: 0.11, color: INK }); } });

  // 8. fin noire : logo, nom, phrase de fin
  scenes.push({ dur: 3.6, tin: 'blur', draw: (S, t, d) => {
    const g = S.g; fill(S, '#000'); const p = ease.out(clamp((t - 0.2) / 0.9)), out = clamp((t - d + 0.5) / 0.5);
    g.save(); g.globalAlpha = p * (1 - out); if (p < 1) g.filter = `blur(${((1 - p) * 10 * U).toFixed(1)}px)`;
    font(S, V ? 72 : 92, 600, DISPLAY); const nw = g.measureText(brand).width, ls = I.logo ? (V ? 86 : 104) * U : 0, gap = I.logo ? 26 * U : 0, x0 = W / 2 - (nw + ls + gap) / 2;
    g.translate(W / 2, H / 2); g.scale(0.92 + 0.08 * p, 0.92 + 0.08 * p); g.translate(-W / 2, -H / 2);
    if (I.logo) cover(S, I.logo, x0, H / 2 - 30 * U - ls / 2, ls, ls, { radius: 16 * U });
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(brand, x0 + ls + gap, H / 2 - 30 * U);
    g.restore();
    g.save(); g.globalAlpha = ease.out(clamp((t - 1) / 0.6)) * (1 - out); font(S, 32, 500, DISPLAY); g.fillStyle = '#a1a1aa'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(end, W / 2, H / 2 + 56 * U, W * 0.9);
    if (I.contact) { font(S, 24, 500, DISPLAY); g.fillStyle = '#6b6b73'; g.fillText(I.contact, W / 2, H / 2 + 104 * U, W * 0.9); }
    g.restore();
  } });
  return timeline(scenes, I.maxSeconds || 60);
}
