// Créer une image sur le serveur de ClawdTrust (moteur local, aucune IA extérieure).
// La demande part dans une file d'attente ; la carte suit l'avancement, puis propose de télécharger,
// de retirer le fond ou de faire une vidéo avec l'image.
const T = {
  fr: { title: 'Créer une image', sub: 'Faite sur le serveur de ClawdTrust, rien n\'est envoyé ailleurs', ph: 'Décris l\'image : un flacon de parfum doré sur du sable, lumière du soir…',
    style: 'Style', styles: { none: 'Libre', photo: 'Photo', illustration: 'Illustration', render3d: '3D', poster: 'Affiche', product: 'Produit' },
    format: 'Format', formats: { square: 'Carré', landscape: 'Paysage', portrait: 'Portrait' }, quality: 'Qualité', qualities: { fast: 'Rapide', fine: 'Soignée' },
    tip: 'Astuce : le moteur comprend mieux l\'anglais. Décris le sujet, le lieu, la lumière.', go: 'Créer l\'image', today: (u, l) => `${u} sur ${l} aujourd'hui`,
    wait: n => `En attente : ${n === 1 ? 'tu es le prochain' : `${n}e dans la file`}`, work: p => `Création en cours… ${p} %`, slow: 'Sur un serveur sans carte graphique, une image prend quelques minutes. Tu peux continuer à utiliser ClawdTrust.',
    done: 'Ton image est prête', dl: 'Télécharger', bg: 'Retirer le fond', vid: 'Faire une vidéo', again: 'Une autre version', edit: 'Changer la description',
    pro: 'La création d\'images fait partie des offres payantes.', goPro: 'Passer à Pro', off: 'La création d\'images n\'est pas encore installée sur ce serveur. Elle s\'active à l\'installation (question « Créer des images »).',
    demo: 'La création d\'images marche sur ton serveur, pas dans cette démo.', login: 'Connecte-toi pour créer des images.', net: 'Le serveur ne répond pas. Réessaie.' },
  en: { title: 'Create an image', sub: 'Made on the ClawdTrust server, nothing is sent elsewhere', ph: 'Describe the image: a golden perfume bottle on sand, evening light…',
    style: 'Style', styles: { none: 'Free', photo: 'Photo', illustration: 'Illustration', render3d: '3D', poster: 'Poster', product: 'Product' },
    format: 'Format', formats: { square: 'Square', landscape: 'Landscape', portrait: 'Portrait' }, quality: 'Quality', qualities: { fast: 'Fast', fine: 'Fine' },
    tip: 'Tip: describe the subject, the place and the light.', go: 'Create the image', today: (u, l) => `${u} of ${l} today`,
    wait: n => `Waiting: ${n === 1 ? 'you are next' : `number ${n} in line`}`, work: p => `Creating… ${p}%`, slow: 'On a server without a graphics card, an image takes a few minutes. You can keep using ClawdTrust.',
    done: 'Your image is ready', dl: 'Download', bg: 'Remove background', vid: 'Make a video', again: 'Another version', edit: 'Change the description',
    pro: 'Image creation is part of the paid plans.', goPro: 'Go Pro', off: 'Image creation is not installed on this server yet. It is turned on during install (question "Create images").',
    demo: 'Image creation works on your server, not in this demo.', login: 'Sign in to create images.', net: 'The server is not answering. Try again.' },
};

const api = (lang, u, o = {}) => fetch(u, { credentials: 'same-origin', ...o, headers: { 'x-ct-lang': lang, ...(o.method === 'POST' ? { 'content-type': 'application/json', 'x-ct': '1' } : {}), ...(o.headers || {}) } })
  .then(async r => ({ ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) }));

export async function startImagine({ bubble, esc, lang = 'fr', I, LOAD, toast, saveBlob, openPro, runBg, openStudio, prompt = '' }) {
  const L = T[lang] || T.fr;
  if (window.CT_DEMO) return bubble(`<p>${esc(L.demo)}</p>`, 'card');
  let st;
  try { st = (await api(lang, '/api/imagine')).j; } catch { return bubble(`<p>${esc(L.net)}</p>`, 'card errcard'); }
  if (!st.pro) {
    const d = bubble(`<div class="th"><span class="tic">${I('image')}</span><div><b>${esc(L.title)}</b><small>${esc(L.sub)}</small></div></div><p>${esc(L.pro)}</p><div class="trow"><button class="btn dark" data-a="pro">${esc(L.goPro)}</button></div>`, 'card tool');
    d.querySelector('[data-a="pro"]').addEventListener('click', () => openPro?.());
    return d;
  }
  if (!st.ready) return bubble(`<div class="th"><span class="tic">${I('image')}</span><div><b>${esc(L.title)}</b></div></div><p>${esc(L.off)}</p>`, 'card tool');

  const o = { style: 'none', format: 'square', quality: 'fast' };
  const seg = (key, labels) => `<div class="seg small" data-seg="${key}">${Object.entries(labels).map(([k, v]) => `<button type="button" data-v="${k}" class="${o[key] === k ? 'on' : ''}">${esc(v)}</button>`).join('')}</div>`;
  const d = bubble(`<div class="th"><span class="tic">${I('image')}</span><div><b>${esc(L.title)}</b><small>${esc(L.sub)}</small></div></div>
    <textarea class="ocr-out igp" rows="3" maxlength="600" placeholder="${esc(L.ph)}"></textarea>
    <div class="irow"><span>${esc(L.style)}</span>${seg('style', L.styles)}</div>
    <div class="irow"><span>${esc(L.format)}</span>${seg('format', L.formats)}</div>
    <div class="irow"><span>${esc(L.quality)}</span>${seg('quality', L.qualities)}</div>
    <small class="muted">${esc(L.tip)}</small>
    <div class="trow"><button class="btn dark" data-a="go">${I('image')}<span>${esc(L.go)}</span></button></div>
    <small class="muted iquota">${st.quota ? esc(L.today(st.quota.used, st.quota.limit)) : ''}</small>`, 'card tool imgtool');
  const ta = d.querySelector('.igp'); ta.value = prompt;
  d.addEventListener('click', e => {
    const b = e.target.closest('[data-seg] button');
    if (b) { const g = b.parentElement; o[g.dataset.seg] = b.dataset.v; g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); }
    if (e.target.closest('[data-a="go"]')) go();
  });
  setTimeout(() => ta.focus(), 50);

  async function go() {
    const text = ta.value.trim(); if (!text) { ta.focus(); return; }
    const btn = d.querySelector('[data-a="go"]'); btn.disabled = true;
    let r; try { r = await api(lang, '/api/imagine', { method: 'POST', body: JSON.stringify({ prompt: text, ...o }) }); } catch { btn.disabled = false; return toast(L.net); }
    btn.disabled = false;
    if (!r.ok) { if (r.status === 402) openPro?.(); return bubble(`<p>${esc(r.j.err || L.net)}</p>`, 'card errcard'); }
    if (r.j.quota) d.querySelector('.iquota').textContent = L.today(r.j.quota.used, r.j.quota.limit);
    follow(r.j.job, text);
  }

  function follow(job, text) {
    const w = bubble(`<div class="th"><span class="tic">${I('image')}</span><div><b class="ist">${esc(L.wait(job.position || 1))}</b><small>${esc(text.slice(0, 120))}</small></div></div>
      <div class="iprog"><i></i></div><p class="muted m0">${LOAD} ${esc(L.slow)}</p>`, 'card tool imgjob');
    const bar = w.querySelector('.iprog i'), label = w.querySelector('.ist');
    const tick = async () => {
      let r; try { r = await api(lang, `/api/imagine/job?id=${encodeURIComponent(job.id)}`); } catch { return setTimeout(tick, 4000); }
      const j = r.j.job; if (!j) { w.remove(); return bubble(`<p>${esc(r.j.err || L.net)}</p>`, 'card errcard'); }
      if (j.status === 'queued') label.textContent = L.wait(j.position || 1);
      if (j.status === 'running') { const p = Math.round((j.progress || 0) * 100); label.textContent = L.work(p); bar.style.setProperty('width', Math.max(3, p) + '%'); }
      if (j.status === 'error') { w.remove(); return bubble(`<p>${esc(j.error || L.net)}</p>`, 'card errcard'); }
      if (j.status === 'done') { w.remove(); return show(j, text); }
      setTimeout(tick, j.status === 'running' ? 1500 : 3000);
    };
    tick();
  }

  async function show(j, text) {
    const blob = await fetch(j.url, { credentials: 'same-origin' }).then(r => (r.ok ? r.blob() : null)).catch(() => null);
    if (!blob) return bubble(`<p>${esc(L.net)}</p>`, 'card errcard');
    const url = URL.createObjectURL(blob), file = new File([blob], 'clawdtrust-image.png', { type: 'image/png' });
    const r = bubble(`<div class="th"><span class="tic">${I('image')}</span><div><b>${esc(L.done)}</b><small>${j.width} × ${j.height} px</small></div></div>
      <img class="iout" alt="" src="${url}">
      <div class="trow"><button class="btn dark" data-a="dl">${I('download')}<span>${esc(L.dl)}</span></button><button class="btn" data-a="bg">${I('cutout')}<span>${esc(L.bg)}</span></button></div>
      <div class="trow"><button class="btn" data-a="vid">${I('film')}<span>${esc(L.vid)}</span></button><button class="btn" data-a="again">${esc(L.again)}</button><button class="btn" data-a="edit">${esc(L.edit)}</button></div>`, 'card tool imgdone');
    r.addEventListener('click', e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'dl') saveBlob('clawdtrust-image.png', blob);
      if (a === 'bg') runBg?.(file, true);
      if (a === 'vid') openStudio?.({ mode: 'create', files: [file], lines: [text.slice(0, 120)], silent: true });
      if (a === 'again') { ta.value = text; go(); }
      if (a === 'edit') { ta.value = text; d.scrollIntoView({ behavior: 'smooth', block: 'center' }); ta.focus(); }
    });
  }
  return d;
}
