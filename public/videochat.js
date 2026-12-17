// Faire une vidéo en discutant : ClawdTrust pose ses questions une par une, la personne répond
// (boutons, texte ou fichiers), puis le studio vidéo se remplit tout seul et lance la vidéo.
import { typeOut } from './typewriter.js';
import { mountPicker } from './colorpick.js';
import { IDEAS } from './motion/ideas.js';

const T = {
  fr: {
    hi: 'Super, on fait une vidéo ensemble ! Elle sert à quoi ?',
    goals: [['sell', 'Vendre mes produits'], ['launch', 'Annoncer un lancement'], ['story', 'Raconter une histoire'], ['ideas', 'Je n\'ai pas d\'idée'], ['other', 'Autre chose']],
    ideasQ: 'Voici des idées qui marchent très bien en ce moment. Laquelle te plaît ?', by: 'idée de',
    num: 'Tu as un chiffre à faire monter pendant la pause de la musique ? Par exemple « 100 000 $ à gagner ». Sinon, écris non.',
    fmt: 'Elle sera regardée où ?',
    fmts: [['16:9', 'Ordinateur, YouTube (paysage)'], ['9:16', 'TikTok, Reels, Status (vertical)'], ['1:1', 'Instagram (carré)']],
    count: 'Combien de photos ou d\'extraits tu veux mettre ? Tu peux aussi écrire le nombre.',
    send: (i, n) => `Envoie la photo ou l'extrait n° ${i} sur ${n}.`,
    pick: 'Choisir le fichier',
    desc: i => `Dis-moi en quelques mots ce qu'on voit sur la n° ${i}. Par exemple : « Collier prénom doré ».`,
    skip: 'Passer',
    sound: 'Tu as un son à mettre ? Envoie-le. Sinon la vidéo sortira sans son, et tu pourras en poser un après dans CapCut ou Canva.',
    soundBtn: 'Envoyer le son', noSound: 'Sans son',
    ref: 'Tu as une vidéo de référence dont je dois suivre le style ? Sinon, je m\'en occupe.',
    refBtn: 'Envoyer la vidéo', noRef: 'Fais-le toi',
    brand: g => (g === 'sell' ? 'C\'est quoi le nom de ta boutique ?' : 'Le nom de ta marque ou de ton projet ?'),
    contact: 'Un contact à afficher à la fin ? (WhatsApp, Instagram…)',
    end: 'Une phrase pour finir la vidéo ? (ex. « Commande maintenant »)',
    lookBtn: 'Voir des fonds et la roue des couleurs', lookImg: 'Envoyer une image de fond',
    look: 'Pour le fond, rien d\'obligatoire. Décris-le comme tu veux, envoie une image à mettre derrière, ou laisse-moi choisir. Par exemple : « fond rouge uni », « dégradé bleu nuit vers violet », « palette pastel », « noir et or, texte doré »…',
    ready: 'Parfait, j\'ai tout. Je prépare ta vidéo.',
    recap: 'Ce que j\'ai :',
    go: 'Créer la vidéo', full: 'Ouvrir le studio complet',
    files: n => `${n} fichier${n > 1 ? 's' : ''}`, withSound: 'avec ton son', silent: 'sans son', withRef: 'en suivant ta vidéo de référence',
    badNum: 'Donne-moi un nombre entre 1 et 12.', badFile: 'Ce fichier ne marche pas ici. Choisis une photo ou une vidéo.', badAudio: 'Il me faut un fichier audio (MP3, M4A…).', badVid: 'Il me faut une vidéo (MP4…).',
  },
  en: {
    hi: 'Great, let\'s make a video together! What is it for?',
    goals: [['sell', 'Sell my products'], ['launch', 'Announce a launch'], ['story', 'Tell a story'], ['ideas', 'I have no idea'], ['other', 'Something else']],
    ideasQ: 'Here are ideas that work really well right now. Which one do you like?', by: 'idea by',
    num: 'Got a number to climb during the music break? For example "$100,000 to win". If not, type no.',
    fmt: 'Where will people watch it?',
    fmts: [['16:9', 'Desktop, YouTube (landscape)'], ['9:16', 'TikTok, Reels, Stories (vertical)'], ['1:1', 'Instagram (square)']],
    count: 'How many photos or clips do you want in it? You can also type the number.',
    send: (i, n) => `Send photo or clip ${i} of ${n}.`,
    pick: 'Choose the file',
    desc: i => `Tell me in a few words what's in number ${i}. For example: "Gold name necklace".`,
    skip: 'Skip',
    sound: 'Got a sound for it? Send it. Otherwise the video comes out silent, and you can add one later in CapCut or Canva.',
    soundBtn: 'Send the sound', noSound: 'No sound',
    ref: 'Got a reference video whose style I should follow? If not, I\'ll handle it.',
    refBtn: 'Send the video', noRef: 'You do it',
    brand: g => (g === 'sell' ? 'What\'s your shop called?' : 'Your brand or project name?'),
    contact: 'A contact to show at the end? (WhatsApp, Instagram…)',
    end: 'A line to end the video? (e.g. "Order now")',
    lookBtn: 'See backgrounds and the colour wheel', lookImg: 'Send a background image',
    look: 'For the background, nothing\'s required. Describe it any way you like, send an image to put behind, or let me pick. For example: "solid red background", "navy to purple gradient", "pastel palette", "black and gold, gold text"…',
    ready: 'Perfect, I\'ve got everything. Making your video.',
    recap: 'What I have:',
    go: 'Make the video', full: 'Open the full studio',
    files: n => `${n} file${n > 1 ? 's' : ''}`, withSound: 'with your sound', silent: 'silent', withRef: 'following your reference video',
    badNum: 'Give me a number between 1 and 12.', badFile: 'That file doesn\'t work here. Pick a photo or a video.', badAudio: 'I need an audio file (MP3, M4A…).', badVid: 'I need a video (MP4…).',
  },
};

let waiting = null; // fonction qui attend une réponse écrite
export const wantsText = () => !!waiting;
export function answerText(text) { const w = waiting; waiting = null; w?.(text); }

export function startVideoChat({ bubble, esc, lang = 'fr', I, openStudio }) {
  const L = T[lang] || T.fr, A = { goal: null, format: null, files: [], lines: [], music: null, ref: null, brand: '', contact: '', end: '' };
  const say = (html, extra = '') => { const d = bubble(`<p>${html}</p>${extra}`, 'msg-bot vchat'); typeOut(d, { seconds: 1 }); return d; };
  const me = text => bubble(esc(text), 'msg-user');
  // boutons de réponse : un clic répond, les boutons disparaissent
  const choose = (q, items) => new Promise(res => {
    const d = say(esc(q), `<div class="vchoices">${items.map(([v, l]) => `<button type="button" class="btn sm" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>`);
    d.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (!b) return; d.querySelector('.vchoices').remove(); me(b.textContent); waiting = null; res(b.dataset.v); });
    return d;
  });
  // réponse écrite dans la zone de saisie (avec un bouton « Passer »)
  const ask = (q, { skip = true } = {}) => new Promise(res => {
    const d = say(esc(q), skip ? `<div class="vchoices"><button type="button" class="btn sm" data-skip>${esc(L.skip)}</button></div>` : '');
    waiting = text => { d.querySelector('.vchoices')?.remove(); me(text); res(text.trim()); };
    d.addEventListener('click', e => { if (e.target.closest('[data-skip]')) { d.querySelector('.vchoices')?.remove(); waiting = null; me(L.skip); res(''); } });
    document.getElementById('input')?.focus();
  });
  // demande d'un fichier : bouton qui ouvre le sélecteur, ou réponse « non »
  const file = (q, btn, accept, no, ok) => new Promise(res => {
    const d = say(esc(q), `<div class="vchoices"><label class="btn sm dark">${I('attach', 'i sm')}<span>${esc(btn)}</span><input type="file" hidden accept="${accept}"></label>${no ? `<button type="button" class="btn sm" data-no>${esc(no)}</button>` : ''}</div>`);
    d.querySelector('input').addEventListener('change', e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      if (!ok(f)) return say(esc(L[accept.startsWith('audio') ? 'badAudio' : accept.startsWith('video') ? 'badVid' : 'badFile']));
      d.querySelector('.vchoices').remove();
      const u = URL.createObjectURL(f);
      bubble(/^image\//.test(f.type) ? `<img class="uthumb" src="${u}" alt="">` : /^video\//.test(f.type) ? `<video class="uthumb" src="${u}" muted playsinline></video>` : `${I('film', 'i sm')} ${esc(f.name)}`, 'msg-user img');
      res(f);
    });
    d.addEventListener('click', e => { if (e.target.closest('[data-no]')) { d.querySelector('.vchoices').remove(); me(no); res(null); } });
  });

  (async () => {
    A.goal = await choose(L.hi, L.goals);
    // pas d'idée : des idées populaires, en cartes ; le style et le format suivent l'idée choisie
    if (A.goal === 'ideas') {
      A.idea = await new Promise(res => {
        const d = say(esc(L.ideasQ), `<div class="videas">${IDEAS.map(x => `<button type="button" class="videa" data-idea="${x.id}"><b>${esc((x[lang] || x.fr)[0])}</b><span>${esc((x[lang] || x.fr)[1])}</span>${x.by ? `<small>${esc(L.by)} @${esc(x.by[0])}</small>` : ''}</button>`).join('')}</div>`);
        d.addEventListener('click', e => { const b = e.target.closest('[data-idea]'); if (!b) return; d.querySelector('.videas').remove(); me(b.querySelector('b').textContent); res(IDEAS.find(x => x.id === b.dataset.idea)); });
      });
      A.goal = 'other';
    }
    A.format = A.idea ? A.idea.format : await choose(L.fmt, L.fmts);
    let n = 0;
    while (!n) {
      const v = await new Promise(res => {
        const d = say(esc(L.count), `<div class="vchoices">${[3, 5, 8, 10].map(k => `<button type="button" class="btn sm" data-n="${k}">${k}</button>`).join('')}</div>`);
        waiting = text => { d.querySelector('.vchoices')?.remove(); me(text); res(text); };
        d.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (!b) return; d.querySelector('.vchoices').remove(); waiting = null; me(b.textContent); res(b.dataset.n); });
      });
      const k = parseInt(String(v).match(/\d+/)?.[0] || '', 10);
      if (k >= 1 && k <= 12) n = k; else say(esc(L.badNum));
    }
    for (let i = 1; i <= n; i++) {
      const f = await file(L.send(i, n), L.pick, 'image/*,video/*', null, f => /^(image|video)\//.test(f.type));
      A.files.push(f);
      A.lines.push(await ask(L.desc(i)));
    }
    const s = await file(L.sound, L.soundBtn, 'audio/*', L.noSound, f => /^audio\//.test(f.type)); A.music = s;
    const r = await file(L.ref, L.refBtn, 'video/*', L.noRef, f => /^video\//.test(f.type)); A.ref = r;
    A.brand = await ask(L.brand(A.goal));
    if (A.goal === 'sell') A.contact = await ask(L.contact);
    A.end = await ask(L.end);
    if (A.idea?.style === 'rythme') { const v = await ask(L.num); A.number = /^\s*(non|no|nope|pas)\b/i.test(v) ? '' : v; }
    // couleurs : décrites en mots, ou choisies (fonds tout faits, roue des couleurs)
    A.look = await new Promise(res => {
      const d = say(esc(L.look), `<div class="vchoices"><button type="button" class="btn sm dark" data-cpick>${esc(L.lookBtn)}</button><label class="btn sm">${I('image', 'i sm')}<span>${esc(L.lookImg)}</span><input type="file" hidden accept="image/*" data-bgimg></label><button type="button" class="btn sm" data-skip>${esc(L.skip)}</button></div><div class="vpick"></div>`);
      const end = (text, label) => { waiting = null; d.querySelector('.vchoices')?.remove(); d.querySelector('.vpick').remove(); me(label || text); res(text); };
      waiting = text => end(text.trim());
      d.querySelector('[data-bgimg]').addEventListener('change', e => { const f = e.target.files[0]; if (!f || !/^image\//.test(f.type)) return; A.bgImage = f; waiting = null; d.querySelector('.vchoices')?.remove(); d.querySelector('.vpick').remove(); bubble(`<img class="uthumb" src="${URL.createObjectURL(f)}" alt="">`, 'msg-user img'); res(''); });
      d.addEventListener('click', e => {
        if (e.target.closest('[data-skip]')) end('', L.skip);
        if (e.target.closest('[data-cpick]')) { d.querySelector('.vchoices').remove(); mountPicker(d.querySelector('.vpick'), { lang, esc, done: (desc, label) => end(desc, label) }); }
      });
    });
    const recap = [L.files(A.files.length), L.fmts.find(x => x[0] === A.format)?.[1], A.music ? L.withSound : L.silent, A.ref ? L.withRef : '', A.bgImage ? (lang === 'fr' ? 'image de fond' : 'background image') : '', A.brand].filter(Boolean).join(' · ');
    const d = say(esc(L.ready), `<p class="muted">${esc(L.recap)} ${esc(recap)}</p><div class="vchoices"><button type="button" class="btn sm dark" data-go>${I('film', 'i sm')}<span>${esc(L.go)}</span></button><button type="button" class="btn sm" data-full>${esc(L.full)}</button></div>`);
    const pre = goal => ({
      mode: A.ref ? 'copy' : goal === 'sell' ? 'sell' : goal === 'story' ? 'story' : 'create',
      style: A.idea ? A.idea.style : goal === 'launch' ? 'annonce' : goal === 'other' ? 'pitch' : null, seconds: A.idea?.seconds || null,
      format: A.format, files: A.files, music: A.music, ref: A.ref, silent: !A.music,
      // en mode vendeur, chaque description devient le nom du produit ; sinon une phrase par image
      lines: A.lines.filter(Boolean), brand: A.brand, contact: A.contact, end: A.end, number: A.number || '', look: A.look, bgImage: A.bgImage || null,
    });
    d.addEventListener('click', e => {
      if (e.target.closest('[data-go]')) { d.querySelector('.vchoices').remove(); openStudio({ ...pre(A.goal), autostart: true }); }
      if (e.target.closest('[data-full]')) { d.querySelector('.vchoices').remove(); openStudio(pre(A.goal)); }
    });
  })();
}
