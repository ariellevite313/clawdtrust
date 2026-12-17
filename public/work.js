// Montre le travail en cours comme un assistant : une ligne vivante (« Lit le dépôt… ›») dans la discussion ;
// un toucher ouvre le résumé, étape par étape, avec ce qui a été trouvé. À la fin, la ligne dit combien de temps
// le travail a pris, et le résultat est envoyé juste en dessous.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON = {
  run: '<svg viewBox="0 0 24 24" class="wi"><path d="M6 8l4 4-4 4M12.5 16.5H18"/></svg>',
  ok: '<svg viewBox="0 0 24 24" class="wi"><path d="M6 12.5l4 4 8-9"/></svg>',
  err: '<svg viewBox="0 0 24 24" class="wi"><path d="M7 7l10 10M17 7L7 17"/></svg>',
  chev: '<svg viewBox="0 0 24 24" class="wchev"><path d="M9.5 6.5L15 12l-5.5 5.5"/></svg>',
};
let sheet = null, openFor = null;
function ensureSheet(lang) {
  if (sheet) return sheet;
  sheet = document.createElement('div'); sheet.className = 'sheet wsheet';
  sheet.innerHTML = `<div class="sheet-card"><div class="wtop"><button type="button" class="wclose" aria-label="${lang === 'fr' ? 'Fermer' : 'Close'}"><svg viewBox="0 0 24 24" class="wi"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button><b>${lang === 'fr' ? 'Résumé' : 'Summary'}</b><span></span></div><ol class="wsteps"></ol></div>`;
  sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('.wclose')) { sheet.classList.remove('open'); openFor = null; } });
  document.body.append(sheet); return sheet;
}
const secs = ms => { const s = Math.max(1, Math.round(ms / 1000)); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; };

/**
 * @param bubble  fonction de la discussion qui ajoute une bulle et la renvoie
 * @param plan    étapes prévues ; elles avancent seules (pace ms) sans jamais finir avant le vrai résultat
 */
export function startWork(bubble, { lang = 'fr', plan = [], pace = 1600 } = {}) {
  const fr = lang === 'fr', t0 = Date.now(), steps = [];
  const el = bubble('', 'work-line');
  el.setAttribute('role', 'button'); el.tabIndex = 0;
  let state = 'run', timer = null, end = 0;
  const cur = () => steps[steps.length - 1];
  const line = () => {
    const label = state === 'run' ? (cur()?.title || (fr ? 'Au travail' : 'Working')) : state === 'ok' ? `${fr ? 'Travail terminé en' : 'Done in'} ${secs(end - t0)}` : (cur()?.error || (fr ? 'Le travail n\'a pas pu aboutir' : 'The job could not finish'));
    el.innerHTML = `${state === 'run' ? '<span class="wload" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' : state === 'ok' ? ICON.ok : ICON.err}<span class="wl">${esc(label)}</span>${ICON.chev}`;
    if (openFor === api) paint();
  };
  const paint = () => {
    const ol = sheet.querySelector('.wsteps');
    ol.innerHTML = steps.map((s, i) => {
      const live = state === 'run' && i === steps.length - 1;
      return `<li class="${live ? 'live' : ''}"><span class="wic">${s.error ? ICON.err : live ? ICON.run : ICON.ok}</span><div><b>${esc(s.title)}</b>${s.notes.map(n => `<p>${esc(n)}</p>`).join('')}${s.error ? `<p>${esc(s.error)}</p>` : ''}</div></li>`;
    }).join('') + (state === 'ok' ? `<li class="end"><span class="wic">${ICON.ok}</span><div><b>${esc(fr ? `Terminé en ${secs(end - t0)}` : `Finished in ${secs(end - t0)}`)}</b><p>${esc(fr ? 'Le résultat est envoyé dans la discussion.' : 'The result is in the conversation.')}</p></div></li>` : '');
  };
  const open = () => { ensureSheet(lang); openFor = api; paint(); sheet.classList.add('open'); };
  el.addEventListener('click', open); el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  const api = {
    el,
    step(title, ...notes) { steps.push({ title, notes: notes.filter(Boolean), at: Date.now() }); line(); return api; },
    update(title) { if (cur()) { cur().title = title; line(); } return api; },
    note(text) { if (text && cur()) { cur().notes.push(text); if (openFor === api) paint(); } return api; },
    // fait avancer les étapes prévues pendant l'attente, sans jamais atteindre la dernière
    auto() { let i = steps.length; clearInterval(timer); timer = setInterval(() => { if (state !== 'run' || i >= plan.length - 1) return clearInterval(timer); api.step(...[].concat(plan[i++])); }, pace); return api; },
    finish(lastNotes = []) { clearInterval(timer); for (let i = steps.length; i < plan.length; i++) api.step(...[].concat(plan[i])); lastNotes.forEach(n => api.note(n)); state = 'ok'; end = Date.now(); line(); return api; },
    fail(msg) { clearInterval(timer); if (cur()) cur().error = msg; else steps.push({ title: msg, notes: [], error: msg }); state = 'err'; end = Date.now(); line(); return api; },
  };
  if (plan.length) api.step(...[].concat(plan[0]));
  else line();
  return api;
}
