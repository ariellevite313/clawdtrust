// Outil « Vidéo animée » de l'appli : choix du style, textes, photos et extraits, logo, musique,
// aperçu en direct, puis création du MP4 (60 s et 30 Mo au maximum), entièrement dans le navigateur.
import { preview, exportMp4, loadMedia, loadMusic, FORMATS, MAX_SECONDS, loadFonts } from './engine.js';
import { STYLES, DEFAULTS, build, parseNumber } from './styles.js';
import { MOVES } from './camera.js';
import { parseDescription, recipeFromDescription } from './describe.js';
import { PLATFORMS } from './platforms.js';
import { clipOf } from './engine.js';
import { SEASONS, seasonOf } from './sell.js';
import { trackTikTok, cleanVideo, logoCutout, tagPhoto } from './clean.js';
import { startWork } from '../work.js';

const TXT = {
  fr: {
    title: 'Vidéo animée', sub: 'Jusqu\'à 1 min (5 min pour les histoires) · 30 Mo par minute · tout se fait sur ton appareil', style: 'Style', format: 'Format', lines: 'Textes, une phrase par ligne',
    brand: 'Nom de la marque', end: 'Mot ou phrase de fin', number: 'Chiffre clé (facultatif)', numberPh: 'ex. 500 heures de vidéo', color: 'Couleur', media: 'Photos et extraits vidéo', logo: 'Logo', music: 'Musique',
    add: 'Ajouter', none: 'Aucun', play: 'Lecture', pause: 'Pause', make: 'Créer ma vidéo', making: 'Création de la vidéo', done: 'Vidéo prête', dl: 'Télécharger le MP4',
    noEnc: 'Ce navigateur ne sait pas créer de vidéo. Ouvre ClawdTrust dans Chrome, Edge ou un navigateur récent.', fail: 'La création a échoué. Réessaie avec moins de photos ou des extraits plus courts.',
    tipLaunch: 'Astuce : commence une ligne par « > » pour la phrase tapée dans la zone de saisie, et entoure un mot de < /> pour l\'écrire comme du code.',
    tipBrand: 'Astuce : chaque ligne devient un bouton de l\'application ; le mot de fin devient le partenaire de la carte finale.',
    tipMusic: 'La musique donne le rythme : les coupes et les zooms tombent sur ses temps forts.', bpm: 'battements/min', cut: 'Ton contenu dépasse la durée maximale : la vidéo s\'arrête à la limite (1 min, ou 5 min pour les histoires).', audioOpus: 'Son en Opus (ce navigateur ne sait pas créer d\'AAC) : lisible partout sauf sur de très anciens lecteurs.',
    files: n => `${n} fichier${n > 1 ? 's' : ''}`,
    s1: '1. Que veux-tu faire ?', s2: '2. Ajoute tes fichiers', s3: '3. Pour où ?', s4: '4. Ce que la vidéo doit dire', other: 'Autre', more: 'Plus de réglages',
    modes: { sell: ['Vendre mes produits', 'Un produit à la fois, 10 s chacun, avec des messages qui font acheter'], create: ['Créer une vidéo', 'Avec tes photos et tes textes'], story: ['Raconter une histoire', 'Avec une voix, ou depuis un PDF'], copy: ['Copier un style', 'Une vidéo modèle, puis tes photos'], remake: ['Refaire une vidéo', 'Autre format, ou en sortir les images'] },
    drop: { sell: 'Touche ici pour ajouter une photo ou une vidéo par produit, et ton logo (fichier nommé « logo »)', create: 'Touche ici pour ajouter tes photos, ton logo (fichier nommé « logo ») et ta musique', story: 'Touche ici pour ajouter tes images, ta musique, ou un PDF de ton histoire', copy: 'Touche ici : d\'abord la vidéo modèle, ensuite tes photos', remake: 'Touche ici pour choisir la vidéo à refaire' },
    dropInfo: (i, v, m, l, r) => [i && `${i} image${i > 1 ? 's' : ''}`, v && `${v} vidéo${v > 1 ? 's' : ''}`, m && 'musique', l && 'logo', r && 'vidéo modèle lue'].filter(Boolean).join(' · '),
    tipPitch: 'Signes : *mot* mis en avant, $JETON en pastille, > message et < réponse en bulles, - élément en liste qui se coche, [Bouton] cliqué, = 12000 utilisateurs en chiffre qui défile, [image] pour placer une image.',
    stills: 'Extraire les images', stillsBusy: p => `Extraction des images ${p} %`, stillsDone: n => `${n} image${n > 1 ? 's' : ''} extraite${n > 1 ? 's' : ''} : la plus nette de chaque plan.`, zip: 'Tout télécharger', useStills: 'Utiliser dans ma vidéo', remake: 'Refaire cette vidéo', remakeOn: 'La vidéo est découpée en plans et remontée : choisis la plateforme, tes textes et ta musique, puis crée la vidéo.',
    platform: 'Pour quelle plateforme ?', platInfo: (w, h, max) => `${w} × ${h}${max ? ` · coupée à ${max} s, la limite de la plateforme` : ''}`,
    desc: 'Décris ta vidéo (facultatif)', descPh: 'Ex. : vidéo verticale de 20 secondes pour Omero, rythme rapide, ambiance sombre et rouge, zooms de choc, texte « Le futur commence »', got: 'Compris : ', gotNone: 'Je n\'ai rien reconnu de précis. Essaie avec : vertical, 30 secondes, rapide, sombre, rouge, zoom de choc, fondus, texte entre guillemets.', ref: 'Vidéo de référence', refBusy: p => `Lecture de la référence ${p} %`, refDone: r => `Référence lue : ${Math.round(r.duration)} s, ${r.shots.length} plans (${String(r.avgShot).replace('.', ',')} s en moyenne), rythme ${r.pace}${r.bpm ? `, ${r.bpm} BPM` : ''}, ambiance ${r.mood}. La vidéo suivra ses coupes, ses transitions, ses couleurs et ses mouvements, avec tes images et tes textes.`, refFail: 'Cette vidéo n\'a pas pu être lue.', variant: 'Nouvelle variante',
    soft: 'Ajouter quand même une musique douce de ClawdTrust', silent: 'Ta vidéo sort sans son. Ajoute ta propre musique avec le bouton Musique, ou pose le son ensuite dans CapCut ou Canva : tu choisis exactement ce que tu veux.', silentDone: 'Vidéo sans son. Pour la musique : ajoute la tienne ici et refais la vidéo, ou ouvre-la dans CapCut ou Canva.', voice: 'Voix off', vNone: 'Aucune', vLines: 'Lire les textes', vStory: 'Récit', cam: 'Mouvement de caméra', camAuto: 'Automatique (varié)', camNone: 'Aucun', camBusy: n => `Préparation de la profondeur des images ${n}`, vMain: 'Voix principale', tags: 'Pour faire parler un personnage, écris son nom entre crochets : [chat] Miaou, qui est là ? Voix : ', pdf: 'Histoire depuis un PDF', pdfBusy: 'Lecture du PDF…', pdfDone: (p, sc) => `PDF lu : ${p} page${p > 1 ? 's' : ''}, ${sc} scène${sc > 1 ? 's' : ''}.`, pdfLong: 'Le PDF est long : seul le début tient dans 5 min.', pdfFail: 'Ce PDF n\'a pas pu être lu.', story: 'Récit lu par la voix, un paragraphe par image', storyPh: 'Au début, ils pensaient tout contrôler...',
    bgPick: 'Choisir un fond (idées ou roue des couleurs)', tipAnnonce: 'Phrases simples : accroche, accroche, réponse, annonce. ! alerte du danger · > demande tapée · - étape · < réponse de l\'app · + mot qui tourne. Tes photos apparaissent dans la fenêtre comme des captures.', sellBrand: 'Nom de ta boutique', contact: 'Contact (WhatsApp, Instagram…)', contactPh: 'WhatsApp +229 01 02 03 04 05', season: 'Occasion', tipSell: 'Une ligne par produit, dans l\'ordre des fichiers : Nom | phrase | phrase en couleur. Si tu écris seulement le nom, ClawdTrust écrit les phrases pour l\'occasion choisie.',
    tools: 'Outils vendeur', wmTitle: 'Cacher le filigrane TikTok sous ton étiquette', wmTip: 'ClawdTrust repère le logo TikTok image par image et pose exactement dessus l\'étiquette de ta boutique (nom, logo, contact), même quand il change de place.', wmOk: 'C\'est ma vidéo, ou son créateur m\'a donné son accord', wmGo: 'Cacher les filigranes de mes vidéos', wmNeed: 'Coche d\'abord la case : on ne cache que le filigrane de ses propres vidéos, ou avec l\'accord du créateur.', wmNone: 'Ajoute d\'abord des vidéos.', wmBusy: (i, n, p) => `Vidéo ${i}/${n} : ${p}`, wmFind: 'recherche du filigrane', wmMake: 'pose de l\'étiquette', wmDone: (n, k) => `${n} vidéo${n > 1 ? 's' : ''} nettoyée${n > 1 ? 's' : ''}${k ? `, ${k} sans filigrane TikTok trouvé` : ''}. Elles remplacent les originales dans ta vidéo.`, zones: 'Couvrir aussi des zones (prix, incrustation) : trace un cadre sur l\'image', zTag: 'Étiquette', zPill: 'Pastille', zPillTxt: 'Disponible', zClear: 'Effacer les cadres',
    logoTitle: 'Logo sans fond', logoPick: 'Choisir l\'image du logo', logoUse: 'Utiliser comme logo', photoTitle: 'Étiquette sur une photo', photoTip: 'Choisis une photo, puis trace un cadre sur l\'ancienne carte ou le filigrane : ton étiquette se pose dessus.', angle: 'Inclinaison', apply: 'Poser l\'étiquette', dlPhoto: 'Télécharger la photo', dlAll: 'Télécharger',
    vPrep: 'Préparer la voix', vBusy: 'Préparation de la voix', vReady: (n, s) => `Voix prête : ${n} passage${n > 1 ? 's' : ''}, ${s}`, vMissing: 'La voix off n\'est pas encore installée sur ce serveur.', vFail: 'La voix n\'a pas pu être préparée.',
  },
  en: {
    title: 'Motion video', sub: 'Up to 1 min (5 min for stories) · 30 MB per minute · everything happens on your device', style: 'Style', format: 'Format', lines: 'Texts, one sentence per line',
    brand: 'Brand name', end: 'Closing word or sentence', number: 'Key number (optional)', numberPh: 'e.g. 500 hours of footage', color: 'Color', media: 'Photos and video clips', logo: 'Logo', music: 'Music',
    add: 'Add', none: 'None', play: 'Play', pause: 'Pause', make: 'Create my video', making: 'Creating the video', done: 'Video ready', dl: 'Download the MP4',
    noEnc: 'This browser cannot create videos. Open ClawdTrust in Chrome, Edge or a recent browser.', fail: 'Creation failed. Try again with fewer photos or shorter clips.',
    tipLaunch: 'Tip: start a line with ">" for the sentence typed into the input box, and wrap a word in < /> to write it as code.',
    tipBrand: 'Tip: each line becomes an app button; the closing word becomes the partner on the final card.',
    tipMusic: 'The music sets the rhythm: cuts and zooms land on its beats.', bpm: 'bpm', cut: 'Your content is longer than the maximum: the video stops at the limit (1 min, or 5 min for stories).', audioOpus: 'Sound in Opus (this browser cannot create AAC): plays everywhere except very old players.',
    files: n => `${n} file${n > 1 ? 's' : ''}`,
    s1: '1. What do you want to do?', s2: '2. Add your files', s3: '3. Where will it go?', s4: '4. What the video should say', other: 'Other', more: 'More settings',
    modes: { sell: ['Sell my products', 'One product at a time, 10 s each, with lines that make people buy'], create: ['Create a video', 'With your photos and texts'], story: ['Tell a story', 'With a voice, or from a PDF'], copy: ['Copy a style', 'A model video, then your photos'], remake: ['Remake a video', 'New format, or pull out its images'] },
    drop: { sell: 'Tap here to add one photo or video per product, and your logo (a file named "logo")', create: 'Tap here to add your photos, your logo (a file named "logo") and your music', story: 'Tap here to add your images, your music, or a PDF of your story', copy: 'Tap here: first the model video, then your photos', remake: 'Tap here to pick the video to remake' },
    dropInfo: (i, v, m, l, r) => [i && `${i} image${i > 1 ? 's' : ''}`, v && `${v} video${v > 1 ? 's' : ''}`, m && 'music', l && 'logo', r && 'model video read'].filter(Boolean).join(' · '),
    tipPitch: 'Signs: *word* highlighted, $TOKEN as a pill, > message and < reply as bubbles, - item as a checklist, [Button] clicked, = 12000 users as a counting number, [image] to place an image.',
    stills: 'Extract the images', stillsBusy: p => `Extracting images ${p}%`, stillsDone: n => `${n} image${n > 1 ? 's' : ''} extracted: the sharpest of each shot.`, zip: 'Download all', useStills: 'Use in my video', remake: 'Remake this video', remakeOn: 'The video is cut into shots and re-edited: pick the platform, your texts and music, then create the video.',
    platform: 'Which platform?', platInfo: (w, h, max) => `${w} × ${h}${max ? ` · cut at ${max} s, the platform limit` : ''}`,
    desc: 'Describe your video (optional)', descPh: 'E.g.: vertical 20-second video for Omero, fast pace, dark red mood, crash zooms, text "The future starts"', got: 'Understood: ', gotNone: 'Nothing specific recognised. Try: vertical, 30 seconds, fast, dark, red, crash zoom, fades, text in quotes.', ref: 'Reference video', refBusy: p => `Reading the reference ${p}%`, refDone: r => `Reference read: ${Math.round(r.duration)} s, ${r.shots.length} shots (${r.avgShot} s average), ${r.pace === 'rapide' ? 'fast' : r.pace === 'lent' ? 'slow' : 'medium'} pace${r.bpm ? `, ${r.bpm} BPM` : ''}. The video will follow its cuts, transitions, colours and moves, with your images and texts.`, refFail: 'This video could not be read.', variant: 'New variant',
    soft: 'Add a soft ClawdTrust music anyway', silent: 'Your video comes out silent. Add your own music with the Music button, or put the sound on afterwards in CapCut or Canva: you pick exactly what you want.', silentDone: 'Silent video. For music: add yours here and make the video again, or open it in CapCut or Canva.', voice: 'Voice-over', vNone: 'None', vLines: 'Read the texts', vStory: 'Narration', cam: 'Camera move', camAuto: 'Automatic (varied)', camNone: 'None', camBusy: n => `Preparing image depth ${n}`, vMain: 'Main voice', tags: 'To make a character speak, write its name in brackets: [cat] Meow, who\'s there? Voices: ', pdf: 'Story from a PDF', pdfBusy: 'Reading the PDF…', pdfDone: (p, sc) => `PDF read: ${p} page${p > 1 ? 's' : ''}, ${sc} scene${sc > 1 ? 's' : ''}.`, pdfLong: 'The PDF is long: only the beginning fits in 5 min.', pdfFail: 'This PDF could not be read.', story: 'Narration read by the voice, one paragraph per image', storyPh: 'In the beginning, they thought they controlled everything...',
    bgPick: 'Pick a background (ideas or colour wheel)', tipAnnonce: 'Plain lines: hook, hook, answer, announcement. ! danger alert · > typed request · - step · < app reply · + rolling word. Your pictures appear in the window as screenshots.', sellBrand: 'Shop name', contact: 'Contact (WhatsApp, Instagram…)', contactPh: 'WhatsApp +1 555 0100', season: 'Occasion', tipSell: 'One line per product, in file order: Name | sentence | colored sentence. If you only write the name, ClawdTrust writes the sentences for the chosen occasion.',
    tools: 'Seller tools', wmTitle: 'Hide the TikTok watermark under your tag', wmTip: 'ClawdTrust finds the TikTok logo frame by frame and places your shop tag (name, logo, contact) exactly on it, even when it moves.', wmOk: 'This is my video, or its creator gave me permission', wmGo: 'Hide the watermarks of my videos', wmNeed: 'Tick the box first: only hide the watermark of your own videos, or with the creator\'s permission.', wmNone: 'Add videos first.', wmBusy: (i, n, p) => `Video ${i}/${n}: ${p}`, wmFind: 'finding the watermark', wmMake: 'placing the tag', wmDone: (n, k) => `${n} video${n > 1 ? 's' : ''} cleaned${k ? `, ${k} without a TikTok watermark` : ''}. They replace the originals in your video.`, zones: 'Also cover areas (price, overlay): draw a box on the image', zTag: 'Tag', zPill: 'Pill', zPillTxt: 'Available', zClear: 'Clear boxes',
    logoTitle: 'Logo without background', logoPick: 'Pick the logo image', logoUse: 'Use as logo', photoTitle: 'Tag on a photo', photoTip: 'Pick a photo, then draw a box over the old card or watermark: your tag goes on it.', angle: 'Tilt', apply: 'Place the tag', dlPhoto: 'Download the photo', dlAll: 'Download',
    vPrep: 'Prepare the voice', vBusy: 'Preparing the voice', vReady: (n, s) => `Voice ready: ${n} passage${n > 1 ? 's' : ''}, ${s}`, vMissing: 'Voice-over is not installed on this server yet.', vFail: 'The voice could not be prepared.',
  },
};

export function openVideoTool({ bubble, lang = 'fr', esc, saveBlob, I, prefill = null }) {
  const L = TXT[lang] || TXT.fr;
  const st = { style: 'manifeste', format: '16:9', media: [], logo: null, music: null, mediaFiles: [], player: null, ctl: null, vmode: 'none', who: 'narrateur', voice: null, vkey: '', presets: [], camera: 'auto', layers: new Map(), seed: Math.floor(Math.random() * 1e6), desc: {}, refRecipe: null, platform: 'libre', mode: 'create', refFile: null, remake: false, stills: [], zones: [], ptag: null };
  const opt = (k, v) => `<button type="button" data-${k}="${v}">`;
  const d = bubble(`
    <div class="th"><span class="tic">${I('film')}</span><div><b>${esc(L.title)}</b><small>${esc(L.sub)}</small></div></div>
    <b class="vh">${esc(L.s1)}</b>
    <div class="vmodes">${['sell', 'create', 'story', 'copy', 'remake'].map(k => `<button type="button" data-mode="${k}"><b>${esc(L.modes[k][0])}</b><small>${esc(L.modes[k][1])}</small></button>`).join('')}</div>
    <b class="vh">${esc(L.s2)}</b>
    <label class="vdrop"><input type="file" multiple hidden data-a="drop" accept="image/*,video/*,audio/*,application/pdf"><span data-a="droptxt"></span></label>
    <small class="muted" data-a="dropinfo"></small>
    <small class="muted" data-a="refinfo"></small>
    <div class="trow" data-a="refacts" hidden><button type="button" class="btn sm" data-a="stills">${esc(L.stills)}</button><button type="button" class="btn sm" data-a="remake">${esc(L.remake)}</button></div>
    <div class="vstills" hidden></div>
    <b class="vh">${esc(L.s3)}</b>
    <div class="vplats">${['tiktok', 'reels', 'shorts', 'youtube', 'insta', 'x', 'whatsapp', 'libre'].map(k => `<button type="button" data-plat="${k}">${esc(k === 'libre' ? L.other : PLATFORMS[k][lang] || PLATFORMS[k].fr)}</button>`).join('')}</div>
    <small class="muted" data-a="platinfo"></small>
    <b class="vh">${esc(L.s4)}</b>
    <label class="vfield"><span>${esc(L.desc)}</span><textarea rows="2" data-a="desc" placeholder="${esc(L.descPh)}"></textarea></label>
    <button type="button" class="vlink" data-a="bgpick">${esc(L.bgPick)}</button><div data-a="bgbox"></div>
    <small class="muted" data-a="understood"></small>
    <div class="vsell" hidden>
      <div class="vrow"><label class="vfield"><span>${esc(L.sellBrand)}</span><input data-k="sbrand" maxlength="40"></label><label class="vfield"><span>${esc(L.season)}</span><select data-k="season">${Object.entries(SEASONS).map(([k, v]) => `<option value="${k}">${esc(v[lang] || v.fr)}</option>`).join('')}</select></label></div>
      <label class="vfield"><span>${esc(L.contact)}</span><input data-k="contact" maxlength="60" placeholder="${esc(L.contactPh)}"></label>
    </div>
    <label class="vfield"><span>${esc(L.lines)}</span><textarea rows="3" data-k="lines"></textarea></label>
    <small class="muted vtip"></small>
    <div class="vvoice" hidden>
      <span class="vlab">${esc(L.voice)}</span>
      <div class="seg small">${opt('vmode', 'none')}${esc(L.vNone)}</button>${opt('vmode', 'lines')}${esc(L.vLines)}</button>${opt('vmode', 'story')}${esc(L.vStory)}</button></div>
      <label class="vfield"><span>${esc(L.vMain)}</span><select data-a="who"></select></label>
      <small class="muted" data-a="tags"></small>
      <label class="vfield vstory" hidden><span>${esc(L.story)}</span><textarea rows="5" data-k="story" placeholder="${esc(L.storyPh)}"></textarea></label>
      <div class="trow"><button type="button" class="btn sm" data-a="voice">${esc(L.vPrep)}</button><small class="muted" data-a="vinfo"></small></div>
      <small class="muted" data-a="pdfinfo"></small>
    </div>
    <div class="vprev"><canvas></canvas></div>
    <div class="vbar"><button type="button" class="btn sm" data-a="play">${esc(L.play)}</button><input type="range" min="0" max="1000" value="0" data-a="seek"><small data-a="time">0:00</small></div>
    <small class="muted" data-a="info">${esc(L.tipMusic)}</small>
    <div class="vgo"><button type="button" class="btn dark" data-a="make">${I('download')}<span>${esc(L.make)}</span></button><button type="button" class="vlink" data-a="variant">${esc(L.variant)}</button></div>
    <div class="vout" hidden></div>
    <details class="vmore vtools"><summary>${esc(L.tools)}</summary>
      <b class="vh">${esc(L.wmTitle)}</b><small class="muted">${esc(L.wmTip)}</small>
      <label class="vcheck"><input type="checkbox" data-a="wmok"><span>${esc(L.wmOk)}</span></label>
      <small class="muted">${esc(L.zones)}</small>
      <div class="vzone"><canvas data-a="zcan"></canvas></div>
      <div class="trow"><div class="seg small">${opt('zkind', 'tag')}${esc(L.zTag)}</button>${opt('zkind', 'pill')}${esc(L.zPill)}</button></div><input class="vztxt" data-a="ztxt" maxlength="20" value="${esc(L.zPillTxt)}"><button type="button" class="btn sm" data-a="zclear">${esc(L.zClear)}</button></div>
      <div class="trow"><button type="button" class="btn dark" data-a="wm">${esc(L.wmGo)}</button></div><small class="muted" data-a="wminfo"></small>
      <b class="vh">${esc(L.logoTitle)}</b>
      <div class="trow"><label class="btn sm">${I('image')}<span>${esc(L.logoPick)}</span><input type="file" accept="image/*" hidden data-a="lcut"></label></div><div class="vlogos" data-a="logos"></div>
      <b class="vh">${esc(L.photoTitle)}</b><small class="muted">${esc(L.photoTip)}</small>
      <div class="vthumbs" data-a="pthumbs"></div>
      <div class="vzone"><canvas data-a="pcan"></canvas></div>
      <label class="vfield"><span>${esc(L.angle)}</span><input type="range" min="-30" max="30" value="0" data-a="pang"></label><div class="trow"><button type="button" class="btn dark" data-a="papply">${esc(L.apply)}</button></div><div data-a="pout"></div>
    </details>
    <details class="vmore"><summary>${esc(L.more)}</summary>
      <div class="vstyles">${Object.entries(STYLES).map(([k, s]) => `${opt('style', k)}<b>${esc(s.name[lang])}</b><small>${esc(s.hint[lang])}</small></button>`).join('')}</div>
      <label class="vfield"><span>${esc(L.platform)}</span><select data-a="platform">${Object.entries(PLATFORMS).map(([k, p]) => `<option value="${k}">${esc(p[lang] || p.fr)}</option>`).join('')}</select></label>
      <div class="seg small vfmt" role="tablist">${['16:9', '9:16', '1:1', '4:3', '4:5', '2:3'].map(f => `${opt('fmt', f)}${f}</button>`).join('')}</div>
      <div class="vrow">
        <label class="vfield"><span>${esc(L.brand)}</span><input data-k="brand" maxlength="40"></label>
        <label class="vfield"><span>${esc(L.end)}</span><input data-k="end" maxlength="60"></label>
      </div>
      <div class="vrow">
        <label class="vfield"><span>${esc(L.number)}</span><input data-k="number" maxlength="40" placeholder="${esc(L.numberPh)}"></label>
        <label class="vfield vcolor"><span>${esc(L.color)}</span><input type="color" data-k="accent"></label>
      </div>
      <label class="vfield"><span>${esc(L.cam)}</span><select data-a="cam"><option value="auto">${esc(L.camAuto)}</option><option value="none">${esc(L.camNone)}</option>${Object.entries(MOVES).map(([k, v]) => `<option value="${k}">${esc(v[lang] || v.fr)}</option>`).join('')}</select></label>
      <small class="muted" data-a="caminfo"></small>
      <div class="vfiles">
        <label class="btn sm">${I('image')}<span>${esc(L.media)}</span><input type="file" accept="image/*,video/*" multiple hidden data-f="media"></label><small data-n="media">${esc(L.none)}</small>
        <label class="btn sm">${I('image')}<span>${esc(L.logo)}</span><input type="file" accept="image/*" hidden data-f="logo"></label><small data-n="logo">${esc(L.none)}</small>
        <label class="btn sm">${I('bolt')}<span>${esc(L.music)}</span><input type="file" accept="audio/*,video/mp4" hidden data-f="music"></label><small data-n="music">${esc(L.none)}</small>
      </div>
      <div class="trow"><label class="btn sm">${I('film')}<span>${esc(L.ref)}</span><input type="file" accept="video/*" hidden data-a="ref"></label><label class="btn sm">${I('image')}<span>${esc(L.pdf)}</span><input type="file" accept="application/pdf" hidden data-a="pdf"></label></div>
      <label class="vcheck"><input type="checkbox" data-a="soft"><span>${esc(L.soft)}</span></label><p class="vtip" data-a="silent">${esc(L.silent)}</p>
    </details>`, 'card tool vtool');
  const $ = s => d.querySelector(s), canvas = $('.vprev canvas');
  const field = k => $(`[data-k="${k}"]`);
  const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const inputs = () => ({
    lang, lines: field('lines').value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 30), media: st.media, logo: st.logo,
    brand: field('brand').value.trim() || field('sbrand').value.trim(), contact: field('contact').value.trim(), season: field('season').value, maxSeconds: platMax() || MAX_SECONDS, end: field('end').value.trim(), number: parseNumber(field('number').value), currency: (field('number').value.match(/[$€£¥₦]|USDC|USDT|SOL|FCFA|CFA/i) || [])[0], accent: field('accent').value,
    voice: st.vmode !== 'none' && st.vkey === voiceKey() ? st.voice : null, camera: st.camera, layers: st.layers, seed: st.seed,
    recipe: st.style === 'surmesure' ? (st.refRecipe || recipeFromDescription(st.desc, st.media.length)) : null, remake: st.remake && st.style === 'surmesure', theme: st.desc.theme || undefined, bg: st.bgImage ? { type: 'image', m: st.bgImage } : st.desc.bg || undefined, ink: st.bgImage ? '#ffffff' : st.desc.ink || undefined,
  });
  // textes à faire lire : les phrases affichées, ou le récit (un paragraphe par image)
  const voiceTexts = () => {
    const shown = field('lines').value.split('\n').map(x => x.trim()).filter(Boolean);
    const lines = shown.length ? shown : DEFAULTS[st.style][lang];
    if (st.vmode === 'story') { const paras = field('story').value.split(/\n\s*\n|\n/).map(x => x.trim()).filter(Boolean); return lines.map((l, i) => paras[i] || l).concat(paras.slice(lines.length)); }
    return lines;
  };
  const voiceKey = () => st.vmode === 'none' ? '' : JSON.stringify([st.vmode, st.who, lang, voiceTexts()]);
  // « [chat] Miaou ! Le chat s'enfuit. » → passages lus chacun avec sa voix
  const segments = txt => {
    const out = []; let who = '', m; const re = /\[([^\]\n]{1,24})\]/g; let last = 0;
    const push = (t, w) => { t = t.replace(/^>\s*/, '').trim(); if (t) out.push({ text: t, who: w }); };
    while ((m = re.exec(txt))) { push(txt.slice(last, m.index), who); who = m[1].trim(); last = re.lastIndex; }
    push(txt.slice(last), who); return out;
  };
  async function prepareVoice() {
    const info = $('[data-a="vinfo"]'), key = voiceKey(); if (!key || st.vkey === key) return true;
    const texts = voiceTexts(), ctx = new OfflineAudioContext(1, 48000, 48000), out = [], cache = new Map();
    const total = texts.reduce((n, t) => n + segments(t).length, 0); let done = 0;
    info.textContent = `${L.vBusy}…`;
    try {
      for (const txt of texts) {
        const segs = segments(txt), bufs = [];
        for (const sg of segs) {
          info.textContent = `${L.vBusy} ${++done}/${total}`;
          const body = JSON.stringify({ text: sg.text, lang, voice: sg.who || st.who }), hit = cache.get(body);
          if (hit) { bufs.push(hit); continue; }
          const r = await fetch('/api/voice', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
          if (!r.ok) { const e = await r.json().catch(() => ({})); info.textContent = r.status === 501 ? L.vMissing : (e.err || L.vFail); return false; }
          const b = await ctx.decodeAudioData(await r.arrayBuffer()); cache.set(body, b); bufs.push(b);
        }
        // une piste par scène : passages bout à bout, avec une courte pause entre deux personnages
        const gap = Math.round(0.3 * 48000), len = bufs.reduce((n, b) => n + b.length, 0) + gap * Math.max(0, bufs.length - 1);
        const track = new AudioBuffer({ length: Math.max(1, len), sampleRate: 48000 }), data = track.getChannelData(0), parts = []; let at = 0;
        bufs.forEach((b, k) => { data.set(b.getChannelData(0), at); parts.push({ text: segs[k].text, at: at / 48000, dur: b.duration, who: segs[k].who ? segs[k].who.replace(/^./, c => c.toUpperCase()) : '' }); at += b.length + gap; });
        out.push({ buf: track, text: segs.map(x => x.text).join(' '), parts });
      }
    } catch { info.textContent = L.vFail; return false; }
    st.voice = out; st.vkey = key;
    info.textContent = L.vReady(out.length, fmtTime(out.reduce((a, v) => a + v.buf.duration, 0)));
    refresh(); return true;
  }
  // profondeur des images (sujet et décor séparés), calculée une fois par image, en arrière-plan
  let camBusy = false;
  async function prepareCamera() {
    if (camBusy || st.camera === 'none' || !(STYLES[st.style].story || STYLES[st.style].custom || STYLES[st.style].layers)) return;
    const todo = [...new Set(st.media)].filter(m => m.kind !== 'video' && !st.layers.has(m)); if (!todo.length) return;
    camBusy = true; const info = $('[data-a="caminfo"]'), { layersOf } = await import('./camera.js');
    try { for (let k = 0; k < todo.length; k++) { info.textContent = L.camBusy(`${k + 1}/${todo.length}`); st.layers.set(todo[k], await layersOf(todo[k])); } }
    catch { /* image difficile : elle garde le zoom simple */ }
    finally { camBusy = false; info.textContent = ''; refresh(); prepareCamera(); }
  }
  // images d'une vidéo : la plus nette de chaque plan
  async function extractStills() {
    if (!st.refFile || !st.refRecipe) return;
    const info = $('[data-a="refinfo"]'), box = $('.vstills'), { stillsOf } = await import('./analyze.js');
    try {
      st.stills = await stillsOf(st.refFile, st.refRecipe, { onProgress: p => { info.textContent = L.stillsBusy(Math.round(p * 100)); } });
      info.textContent = L.stillsDone(st.stills.length);
      box.innerHTML = `<div class="vgrid">${st.stills.map((x, k) => `<img alt="" data-k2="${k}">`).join('')}</div><div class="trow"><button type="button" class="btn sm" data-a="zip">${esc(L.zip)}</button><button type="button" class="btn sm" data-a="usestills">${esc(L.useStills)}</button></div>`;
      box.querySelectorAll('img').forEach((im, k) => { im.src = URL.createObjectURL(st.stills[k].blob); });
      box.hidden = false;
    } catch { info.textContent = L.refFail; }
  }
  async function downloadStills() {
    const { makeZip } = await import('./zip.js'), base = (st.refFile?.name || 'video').replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-');
    saveBlob(`${base}-images.zip`, await makeZip(st.stills.map((x, k) => ({ name: `${base}-${String(k + 1).padStart(2, '0')}-${x.t.toFixed(1)}s.jpg`, data: x.blob }))));
  }
  async function useStills() {
    st.remake = false; st.media = await loadMedia(st.stills.map((x, k) => new File([x.blob], `image${k}.jpg`, { type: 'image/jpeg' })));
    d.querySelector('[data-n="media"]').textContent = L.files(st.media.length); prepareCamera(); refresh();
  }
  // refaire : chaque plan devient un extrait, remonté dans le format et le style choisis
  async function remakeVideo() {
    if (!st.refFile || !st.refRecipe) return;
    const [src] = await loadMedia([st.refFile]); if (!src) return;
    st.media = await Promise.all(st.refRecipe.shots.slice(0, 40).map(sh => clipOf(src, sh.start, sh.start + sh.dur)));
    st.refRecipe = { ...st.refRecipe, shots: st.refRecipe.shots.slice(0, 40) };
    st.remake = true; d.querySelector('[data-n="media"]').textContent = L.files(st.media.length);
    $('[data-a="refinfo"]').textContent = L.remakeOn; $('[data-a="refacts"]').hidden = false; dropSummary(); setStyle('surmesure');
  }
  // voix disponibles sur le serveur
  fetch('/api/voice').then(r => r.json()).then(j => {
    st.presets = j.presets || []; const sel = $('[data-a="who"]');
    sel.innerHTML = st.presets.map(p => `<option value="${p.id}"${p.id === st.who ? ' selected' : ''}>${esc(p[lang] || p.fr)}</option>`).join('');
    $('[data-a="tags"]').textContent = st.presets.length ? L.tags + st.presets.map(p => p[lang] || p.fr).join(', ') + '.' : L.vMissing;
  }).catch(() => { $('[data-a="tags"]').textContent = L.vMissing; });
  // PDF → scènes : texte lu par la voix, images du PDF (ou rendu de la page)
  async function fromPdf(file) {
    const info = $('[data-a="pdfinfo"]'); info.textContent = L.pdfBusy;
    try {
      const r = await fetch('/api/story-pdf', { method: 'POST', headers: { 'content-type': 'application/pdf', 'x-ct-lang': lang }, body: file });
      const j = await r.json(); if (!r.ok) { info.textContent = j.err || L.pdfFail; return; }
      const toFile = (url, k) => { const [head, b64] = url.split(','), type = head.slice(5).split(';')[0], bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new File([u], `page${k}`, { type }); };
      // une image par illustration du PDF ; une scène sans illustration reprend la précédente (ou la suivante)
      const urls = [...new Set(j.scenes.map(sc => sc.image).filter(Boolean))], loaded = await loadMedia(urls.map(toFile)), byUrl = new Map(urls.map((u, k) => [u, loaded[k]]));
      let lastImg = null; const per = j.scenes.map(sc => (lastImg = byUrl.get(sc.image) || lastImg));
      const firstImg = per.find(Boolean); st.media = firstImg ? per.map(m => m || firstImg) : []; d.querySelector('[data-n="media"]').textContent = L.files(st.media.length);
      field('lines').value = j.scenes.map(sc => sc.caption).join('\n');
      field('story').value = j.scenes.map(sc => sc.text.replace(/\n+/g, ' ')).join('\n');
      if (j.title && !field('brand').value) field('brand').value = j.title.slice(0, 40);
      st.vmode = 'story'; syncVoice(); prepareCamera();
      info.textContent = L.pdfDone(j.pages, j.scenes.length) + (j.truncated ? ' ' + L.pdfLong : '');
      refresh();
    } catch { info.textContent = L.pdfFail; }
  }
  const setStyle = k => {
    st.style = k; d.querySelectorAll('[data-style]').forEach(b => b.classList.toggle('on', b.dataset.style === k));
    field('accent').value = STYLES[k].accent;
    field('lines').placeholder = (DEFAULTS[k]?.[lang] || []).join('\n');
    field('end').placeholder = DEFAULTS[k]?.end?.[lang] || '';
    if (STYLES[k].format && st.platform === 'libre' && st.format !== STYLES[k].format && typeof setFmt === 'function') setFmt(STYLES[k].format);
    $('.vtip').textContent = STYLES[k].sell ? L.tipSell : k === 'annonce' ? L.tipAnnonce : k === 'lancement' ? L.tipLaunch : k === 'marque' ? L.tipBrand : k === 'pitch' ? L.tipPitch : '';
    if (typeof showPlat === 'function') showPlat();
    $('.vvoice').hidden = !STYLES[k].story; $('.vsell').hidden = !STYLES[k].sell; if (STYLES[k].story || STYLES[k].custom || STYLES[k].layers) setTimeout(prepareCamera);
    refresh();
  };
  const platMax = () => PLATFORMS[st.platform]?.max || 0;
  const showPlat = () => { const [w, h] = FORMATS[st.format], P = PLATFORMS[st.platform], cap = STYLES[st.style]?.story || STYLES[st.style]?.custom ? 300 : MAX_SECONDS; $('[data-a="platinfo"]').textContent = (P?.tip ? P.tip[lang] + ' ' : '') + L.platInfo(w, h, P?.max && P.max < cap ? P.max : 0); };
  const setFmt = (f, keepPlat) => { st.format = f; if (!keepPlat && PLATFORMS[st.platform]?.format && PLATFORMS[st.platform].format.split('-')[0] !== f) { st.platform = 'libre'; $('[data-a="platform"]').value = 'libre'; d.querySelectorAll('[data-plat]').forEach(b => b.classList.toggle('on', b.dataset.plat === 'libre')); } d.querySelectorAll('[data-fmt]').forEach(b => b.classList.toggle('on', b.dataset.fmt === f.split('-')[0])); showPlat(); refresh(); };
  const setPlatform = k => { st.platform = PLATFORMS[k] ? k : 'libre'; $('[data-a="platform"]').value = st.platform; d.querySelectorAll('[data-plat]').forEach(b => b.classList.toggle('on', b.dataset.plat === st.platform)); const f = PLATFORMS[st.platform].format; if (f) setFmt(f, true); else showPlat(); };
  let timer = 0;
  function refresh() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const [W, H] = FORMATS[st.format], k = Math.min(1, 960 / Math.max(W, H)); // aperçu allégé
      canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
      d.querySelector('.vprev').dataset.fmt = st.format;
      const was = st.player?.playing; st.player?.destroy();
      st.player = preview(canvas, build(st.style, inputs()), { maxSeconds: platMax(), music: st.music, autoMusic: $('[data-a="soft"]').checked, onTime: (t, dur) => { $('[data-a="seek"]').value = Math.round(t / dur * 1000); $('[data-a="time"]').textContent = `${fmtTime(t)} / ${fmtTime(dur)}`; } });
      $('[data-a="play"]').textContent = L.play;
      const info = [st.music ? `${st.music.bpm} ${L.bpm}` : '', st.player.duration >= (STYLES[st.style].story ? 300 : MAX_SECONDS) - 0.01 ? L.cut : ''].filter(Boolean).join(' · ');
      $('[data-a="info"]').textContent = info || L.tipMusic;
      if (was) { st.player.play(); $('[data-a="play"]').textContent = L.pause; }
    }, 250);
  }
  d.addEventListener('click', async e => {
    const s = e.target.closest('[data-style]'); if (s) return setStyle(s.dataset.style);
    const md = e.target.closest('[data-mode]'); if (md) return setMode(md.dataset.mode);
    const f = e.target.closest('[data-fmt]'); if (f) return setFmt(f.dataset.fmt);
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'play') { if (st.player.playing) { st.player.pause(); e.target.textContent = L.play; } else { st.player.play(); e.target.textContent = L.pause; } }
    if (a === 'make') make();
    if (a === 'voice') prepareVoice();
    if (a === 'stills') extractStills();
    if (a === 'remake') remakeVideo();
    if (a === 'zip') downloadStills();
    if (a === 'usestills') useStills();
    if (a === 'variant') { st.seed = Math.floor(Math.random() * 1e6); refresh(); }
    const vm = e.target.closest('[data-vmode]'); if (vm) { st.vmode = vm.dataset.vmode; syncVoice(); refresh(); }

  });
  $('[data-a="soft"]').addEventListener('change', refresh);
  // fond choisi à la main : ajouté à la description, puis lu comme le reste
  $('[data-a="bgpick"]').addEventListener('click', async () => {
    const box = $('[data-a="bgbox"]'); if (box.childElementCount) { box.textContent = ''; return; }
    const { mountPicker } = await import('../colorpick.js');
    mountPicker(box, { lang, esc, done: desc => { const ta = $('[data-a="desc"]'), keep = st.style; ta.value = (ta.value.replace(/\s*(fond|palette)[^,.]*$/i, '').trim() + (ta.value.trim() ? ', ' : '') + desc).trim(); box.textContent = ''; applyDesc(ta.value); if (STYLES[keep] && !STYLES[keep].custom) setStyle(keep); } });
  });
  // description écrite → réglages
  let dtimer = 0;
  $('[data-a="desc"]').addEventListener('input', e => { clearTimeout(dtimer); dtimer = setTimeout(() => applyDesc(e.target.value), 600); });
  function applyDesc(txt) {
    const p = parseDescription(txt, lang), info = $('[data-a="understood"]'); st.desc = p; const se = seasonOf(txt); if (se) field('season').value = se;
    if (!txt.trim()) { info.textContent = ''; return; }
    info.textContent = p.understood.length ? L.got + p.understood.join(', ') + '.' : L.gotNone;
    if (p.platform) setPlatform(p.platform); else if (p.format) setFmt(p.format);
    if (p.accent) field('accent').value = p.accent;
    if (p.lines) field('lines').value = p.lines.join('\n');
    if (p.brand && !field('brand').value) field('brand').value = p.brand;
    if (p.music === 'none') $('[data-a="soft"]').checked = false;
    if (p.camera) { st.camera = p.camera; $('[data-a="cam"]').value = p.camera; }
    if (p.voice) { st.vmode = 'story'; syncVoice(); }
    // consignes de rythme, caméra, ambiance ou durée : seul « sur mesure » sait toutes les suivre ; sinon le style nommé
    if (st.refRecipe || p.pace || p.camera || p.trans || p.mood || p.duration) setStyle('surmesure');
    else if (p.style && STYLES[p.style]) setStyle(p.style);
    else refresh();
  }
  // vidéo de référence → recette (coupes, transitions, couleurs, mouvements, rythme)
  $('[data-a="ref"]').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) analyzeRef(f); });
  async function analyzeRef(f) {
    const info = $('[data-a="refinfo"]'), { analyzeVideo } = await import('./analyze.js');
    try {
      st.refRecipe = await analyzeVideo(f, { onProgress: p => { info.textContent = L.refBusy(Math.round(p * 100)); } }); st.refFile = f; st.remake = false;
      info.textContent = L.refDone(st.refRecipe); $('[data-a="refacts"]').hidden = st.mode !== 'remake';
      if (st.platform === 'libre') setFmt(st.refRecipe.format); setStyle('surmesure');
      if (st.mode === 'remake') await remakeVideo(); // « refaire » : remontage direct, il ne reste qu'à choisir la plateforme
    } catch { st.refRecipe = null; info.textContent = L.refFail; }
    dropSummary();
  }
  // 1. ce que l'utilisateur veut faire : règle le style et ce qu'on attend comme fichiers
  function setMode(k) {
    st.mode = k; d.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === k));
    $('[data-a="droptxt"]').textContent = L.drop[k]; $('[data-a="refacts"]').hidden = !(k === 'remake' && st.refRecipe);
    if (k === 'story') { setStyle(STYLES[st.style]?.story ? st.style : 'histoire'); if (st.vmode === 'none') { st.vmode = 'story'; syncVoice(); } }
    else if (k === 'sell') { setStyle(STYLES[st.style]?.sell ? st.style : 'galerie'); }
    else if (k === 'create') setStyle(st.desc.style && STYLES[st.desc.style] && !STYLES[st.desc.style].custom ? st.desc.style : 'pitch');
    else setStyle('surmesure');
  }
  // 2. un seul bouton pour tous les fichiers : chacun est rangé à sa place
  function dropSummary() {
    const i = st.media.filter(m => m.kind !== 'video').length, v = st.media.filter(m => m.kind === 'video').length;
    $('[data-a="dropinfo"]').textContent = L.dropInfo(i, v, !!st.music, !!st.logo, !!st.refRecipe);
    d.querySelector('[data-n="media"]').textContent = st.media.length ? L.files(st.media.length) : L.none;
  }
  $('[data-a="drop"]').addEventListener('change', e => { const files = [...e.target.files]; e.target.value = ''; if (files.length) handleFiles(files); });
  // glisser-déposer sur ordinateur
  const zone = $('.vdrop');
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('on'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('on'));
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('on'); const files = [...(e.dataTransfer?.files || [])]; if (files.length) handleFiles(files); });
  async function handleFiles(files) {
    const imgs = [], vids = [], order = [];
    for (const f of files) {
      if (/^audio\//.test(f.type)) { try { st.music = await loadMusic(f); d.querySelector('[data-n="music"]').textContent = f.name; } catch { /* son illisible */ } }
      else if (f.type === 'application/pdf') { if (st.mode !== 'story') setMode('story'); await fromPdf(f); }
      else if (/^image\//.test(f.type) && /(^|[^a-z])(fond|background|bg)([^a-z]|$)/i.test(f.name)) { st.bgImage = (await loadMedia([f]))[0] || null; } // fichier nommé « fond » : image de fond
      else if (/^image\//.test(f.type) && /logo/i.test(f.name)) { st.logo = (await loadMedia([f]))[0] || null; d.querySelector('[data-n="logo"]').textContent = f.name; }
      else if (/^image\//.test(f.type)) { imgs.push(f); order.push(f); }
      else if (/^video\//.test(f.type)) { vids.push(f); order.push(f); }
    }
    // vidéo : modèle à copier ou vidéo à refaire (selon le choix), sinon un extrait de plus dans le montage
    if (vids.length && (st.mode === 'copy' || st.mode === 'remake') && (!st.refRecipe || st.mode === 'remake')) await analyzeRef(vids.shift());
    if (imgs.length || vids.length) { st.remake = false; st.media = [...(st.mode === 'remake' ? [] : st.media.filter(m => !m.in)), ...(await loadMedia(order.filter(f => imgs.includes(f) || vids.includes(f))))].slice(0, 60); prepareCamera(); }
    dropSummary(); refresh(); st.thumbs?.();
  }
  // 3. plateforme en un geste
  d.querySelectorAll('[data-plat]').forEach(b => b.addEventListener('click', () => setPlatform(b.dataset.plat)));
  $('[data-a="platform"]').addEventListener('change', e => setPlatform(e.target.value));
  $('[data-a="cam"]').addEventListener('change', e => { st.camera = e.target.value; prepareCamera(); refresh(); });
  $('[data-a="who"]').addEventListener('change', e => { st.who = e.target.value; refresh(); });
  $('[data-a="pdf"]').addEventListener('change', e => { const f = e.target.files[0]; if (f) fromPdf(f); e.target.value = ''; });
  $('[data-a="seek"]').addEventListener('input', e => st.player?.seek(e.target.value / 1000 * st.player.duration));
  d.querySelectorAll('[data-k]').forEach(x => x.addEventListener('input', refresh));
  d.querySelectorAll('[data-f]').forEach(inp => inp.addEventListener('change', async () => {
    const files = [...inp.files], kind = inp.dataset.f, label = d.querySelector(`[data-n="${kind}"]`);
    if (!files.length) return;
    label.textContent = '…';
    if (kind === 'media') { st.remake = false; st.media = await loadMedia(files.slice(0, 60)); label.textContent = L.files(st.media.length); prepareCamera(); }
    if (kind === 'logo') { st.logo = (await loadMedia(files.slice(0, 1)))[0] || null; label.textContent = st.logo ? files[0].name : L.none; }
    if (kind === 'music') { try { st.music = await loadMusic(files[0]); label.textContent = files[0].name; } catch { st.music = null; label.textContent = L.none; } }
    refresh();
  }));
  function syncVoice() {
    d.querySelectorAll('[data-vmode]').forEach(b => b.classList.toggle('on', b.dataset.vmode === st.vmode));
    $('.vstory').hidden = st.vmode !== 'story'; $('[data-a="voice"]').hidden = st.vmode === 'none';
    if (st.vmode === 'none') $('[data-a="vinfo"]').textContent = '';
  }
  /* ---------- outils vendeur ---------- */
  function boxPicker(cv, getMedia, onBox) { // tracer un cadre sur une image ; renvoie les cadres en fractions
    let drag = null; const pos = e => { const r = cv.getBoundingClientRect(), p = e.touches ? e.touches[0] : e; return [(p.clientX - r.left) / r.width, (p.clientY - r.top) / r.height]; };
    const down = e => { if (!getMedia()) return; drag = { a: pos(e), b: pos(e) }; e.preventDefault(); };
    const move = e => { if (!drag) return; drag.b = pos(e); paint(cv, getMedia(), [drag]); e.preventDefault(); };
    const up = () => { if (!drag) return; const [x0, y0] = drag.a, [x1, y1] = drag.b, b = { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }; drag = null; if (b.w > 0.01 && b.h > 0.01) onBox(b); };
    cv.addEventListener('mousedown', down); cv.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
    cv.addEventListener('touchstart', down, { passive: false }); cv.addEventListener('touchmove', move, { passive: false }); cv.addEventListener('touchend', up);
  }
  function paint(cv, m, boxes = []) { if (!m) { cv.width = 0; return; } const el = m.el, w = el.videoWidth || el.naturalWidth || el.width, h = el.videoHeight || el.naturalHeight || el.height, k = Math.min(1, 520 / Math.max(w, h));
    cv.width = Math.round(w * k); cv.height = Math.round(h * k); const g = cv.getContext('2d'); g.drawImage(el, 0, 0, cv.width, cv.height);
    for (const b of boxes) { const bb = b.a ? { x: Math.min(b.a[0], b.b[0]), y: Math.min(b.a[1], b.b[1]), w: Math.abs(b.b[0] - b.a[0]), h: Math.abs(b.b[1] - b.a[1]) } : b; g.strokeStyle = b.kind === 'pill' ? '#ff3d8b' : '#fff'; g.lineWidth = 2; g.setLineDash([6, 4]); g.strokeRect(bb.x * cv.width, bb.y * cv.height, bb.w * cv.width, bb.h * cv.height); } }
  const tagOpts = () => ({ logo: st.logo, brand: field('brand').value.trim() || field('sbrand').value.trim() || 'Ma boutique', contact: field('contact').value.trim(), accent: field('accent').value || '#ff3d8b' });
  let zkind = 'tag', pidx = -1;
  function sellTools() {
    const zc = $('[data-a="zcan"]'), firstVid = () => st.media.find(m => m.kind === 'video');
    const syncZ = () => { d.querySelectorAll('[data-zkind]').forEach(b => b.classList.toggle('on', b.dataset.zkind === zkind)); paint(zc, firstVid(), st.zones); };
    d.querySelectorAll('[data-zkind]').forEach(b => b.addEventListener('click', () => { zkind = b.dataset.zkind; syncZ(); }));
    boxPicker(zc, firstVid, b => { st.zones.push({ ...b, kind: zkind, text: $('[data-a="ztxt"]').value.trim() || L.zPillTxt }); syncZ(); });
    $('[data-a="zclear"]').addEventListener('click', () => { st.zones = []; syncZ(); });
    $('.vtools').addEventListener('toggle', () => { syncZ(); thumbs(); });
    $('[data-a="wm"]').addEventListener('click', hideWatermarks);
    $('[data-a="lcut"]').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const out = await logoCutout(f, field('accent').value || '#ff3d8b'), box = $('[data-a="logos"]'); box.innerHTML = '';
      for (const [k, blob] of Object.entries(out)) { const u = URL.createObjectURL(blob), w = document.createElement('div'); w.className = 'vlogo ' + k; w.innerHTML = `<img src="${u}" alt=""><button type="button" class="btn sm">${esc(L.dlAll)}</button>`; w.querySelector('button').addEventListener('click', () => saveBlob(`logo-${k}.png`, blob)); box.append(w); }
      const use = document.createElement('button'); use.type = 'button'; use.className = 'btn dark'; use.textContent = L.logoUse; use.addEventListener('click', async () => { st.logo = (await loadMedia([new File([out.blanc], 'logo.png', { type: 'image/png' })]))[0]; d.querySelector('[data-n="logo"]').textContent = 'logo.png'; dropSummary(); refresh(); }); box.append(use); });
    const pc = $('[data-a="pcan"]'), pm = () => st.media[pidx]; let pbox = null;
    boxPicker(pc, pm, b => { pbox = b; paint(pc, pm(), [b]); });
    const thumbs = () => { const box = $('[data-a="pthumbs"]'); box.innerHTML = ''; st.media.forEach((m, i) => { if (m.kind === 'video') return; const b = document.createElement('button'); b.type = 'button'; b.className = i === pidx ? 'on' : ''; const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'), el = m.el, w = el.width || el.naturalWidth, h = el.height || el.naturalHeight, k = Math.max(64 / w, 64 / h); g.drawImage(el, (64 - w * k) / 2, (64 - h * k) / 2, w * k, h * k); b.append(c); b.addEventListener('click', () => { pidx = i; pbox = null; thumbs(); paint(pc, pm()); }); box.append(b); }); };
    st.thumbs = thumbs;
    $('[data-a="papply"]').addEventListener('click', async () => { if (!pm() || !pbox) return; const blob = await tagPhoto(pm(), pbox, -Number($('[data-a="pang"]').value), tagOpts()); const [nm] = await loadMedia([new File([blob], `photo${pidx}.jpg`, { type: 'image/jpeg' })]); st.media[pidx] = nm; pbox = null; paint(pc, nm); thumbs(); refresh();
      const out = $('[data-a="pout"]'); out.innerHTML = `<button type="button" class="btn sm">${esc(L.dlPhoto)}</button>`; out.querySelector('button').addEventListener('click', () => saveBlob(`photo-${pidx + 1}.jpg`, blob)); });
  }
  async function hideWatermarks() {
    const info = $('[data-a="wminfo"]');
    if (!$('[data-a="wmok"]').checked) { info.textContent = L.wmNeed; return; }
    const vids = st.media.map((m, i) => [m, i]).filter(([m]) => m.kind === 'video'); if (!vids.length) { info.textContent = L.wmNone; return; }
    if (typeof VideoEncoder === 'undefined') { info.textContent = L.noEnc; return; }
    const btn = $('[data-a="wm"]'); btn.disabled = true; let miss = 0;
    const fr = lang === 'fr', W = startWork(bubble, { lang });
    try {
      for (let k = 0; k < vids.length; k++) { const [m, i] = vids[k];
        W.step(`${fr ? 'Cherche le filigrane TikTok, vidéo' : 'Finds the TikTok watermark, video'} ${k + 1}/${vids.length}`);
        const tr = await trackTikTok(m, { onProgress: p => { info.textContent = L.wmBusy(k + 1, vids.length, `${L.wmFind} ${Math.round(p * 100)} %`); W.update(`${fr ? 'Cherche le filigrane TikTok, vidéo' : 'Finds the TikTok watermark, video'} ${k + 1}/${vids.length} : ${Math.round(p * 100)} %`); } });
        W.note(tr.found ? (fr ? `Trouvé ${Object.keys(tr.med).length === 2 ? 'à gauche puis à droite' : 'à un seul endroit'}` : `Found ${Object.keys(tr.med).length === 2 ? 'on the left then on the right' : 'in one place'}`) : (fr ? 'Aucun filigrane TikTok' : 'No TikTok watermark'));
        if (!tr.found && !st.zones.length) { miss++; continue; } if (!tr.found) miss++;
        W.step(`${fr ? 'Pose l\'étiquette de la boutique, vidéo' : 'Places the shop tag, video'} ${k + 1}/${vids.length}`);
        const blob = await cleanVideo(m, tr, { ...tagOpts(), zones: st.zones, onProgress: p => { info.textContent = L.wmBusy(k + 1, vids.length, `${L.wmMake} ${Math.round(p * 100)} %`); } });
        st.media[i] = (await loadMedia([new File([blob], `video${i}.mp4`, { type: 'video/mp4' })]))[0];
      }
      info.textContent = L.wmDone(vids.length, miss); W.finish([L.wmDone(vids.length, miss)]); refresh();
    } catch { info.textContent = L.fail; W.fail(L.fail); } finally { btn.disabled = false; }
  }
  async function make() {
    const out = $('.vout'), btn = $('[data-a="make"]');
    if (STYLES[st.style].story && st.vmode !== 'none' && !(await prepareVoice())) return;
    if ((STYLES[st.style].story || STYLES[st.style].custom || STYLES[st.style].layers) && st.camera !== 'none') { while (camBusy) await new Promise(r => setTimeout(r, 200)); await prepareCamera(); }
    if (typeof VideoEncoder === 'undefined') { out.hidden = false; out.innerHTML = `<p>${esc(L.noEnc)}</p>`; return; }
    st.player?.pause(); $('[data-a="play"]').textContent = L.play;
    st.ctl?.abort(); const ctl = st.ctl = new AbortController();
    btn.disabled = true; out.hidden = false; out.innerHTML = `<p>${esc(L.making)} <b data-p>0 %</b></p><div class="vprog"><i></i></div>`;
    const fr = lang === 'fr', [fw, fh] = FORMATS[st.format] || [0, 0];
    const W = startWork(bubble, { lang }).step(fr ? 'Prépare les images et les textes' : 'Prepares the pictures and texts', `${st.media.length} ${fr ? 'fichier(s)' : 'file(s)'} · ${fr ? 'style' : 'style'} ${STYLES[st.style].name?.[lang] || st.style} · ${fw}×${fh}`);
    W.step(fr ? 'Dessine la vidéo image par image : 0 %' : 'Draws the video frame by frame: 0 %', st.music ? (fr ? 'Coupes calées sur ta musique' : 'Cuts land on your music') : (fr ? 'Musique douce intégrée' : 'Soft built-in music'));
    let encStep = false;
    try {
      const r = await exportMp4(build(st.style, inputs()), { format: st.format, maxSeconds: platMax(), music: st.music, autoMusic: $('[data-a="soft"]').checked, signal: ctl.signal, hasVideo: st.media.some(m => m.kind === 'video'), onProgress: p => { out.querySelector('[data-p]').textContent = `${Math.round(p * 100)} %`; out.querySelector('.vprog i').style.setProperty('--p', p); if (p < 0.97) W.update(`${fr ? 'Dessine la vidéo image par image' : 'Draws the video frame by frame'} : ${Math.round(p * 100)} %`); else if (!encStep) { encStep = true; W.update(fr ? 'Dessine la vidéo image par image' : 'Draws the video frame by frame'); W.step(fr ? 'Assemble le fichier MP4' : 'Builds the MP4 file'); } } });
      const url = URL.createObjectURL(r.blob), mb = (r.blob.size / 1048576).toFixed(1);
      W.finish([`${fmtTime(r.duration)} · ${r.width}×${r.height} · ${mb} Mo`, ...(!st.music && !$('[data-a="soft"]').checked ? [L.silentDone] : [])]);
      out.innerHTML = `<p><b>${esc(L.done)}</b> · ${fmtTime(r.duration)} · ${r.width}×${r.height} · ${mb} Mo</p><video controls playsinline src="${url}"></video>${r.audio === 'opus' ? `<small class="muted">${esc(L.audioOpus)}</small>` : ''}<div class="trow"><button type="button" class="btn dark" data-dl>${I('download')}<span>${esc(L.dl)}</span></button></div>`;
      out.querySelector('[data-dl]').addEventListener('click', () => saveBlob(`${(field('brand').value.trim() || 'clawdtrust').replace(/[^\w-]+/g, '-')}-${st.platform !== 'libre' ? st.platform : 'video'}.mp4`, r.blob));
    } catch (err) {
      W.fail(err?.name === 'AbortError' ? (lang === 'fr' ? 'Création arrêtée' : 'Stopped') : err?.message === 'encoder' ? L.noEnc : L.fail);
      if (err?.name !== 'AbortError') out.innerHTML = `<p>${esc(err?.message === 'encoder' ? L.noEnc : L.fail)}</p>`;
    } finally { btn.disabled = false; }
  }
  // les polices doivent être prêtes avant de dessiner du texte sur le canvas
  Promise.all([400, 500, 600, 700].map(w => document.fonts.load(`${w} 40px Geist`)).concat(document.fonts.load('500 40px "Geist Mono"'), loadFonts())).catch(() => {}).then(refresh);
  setStyle('pitch'); setFmt('16:9'); syncVoice(); setMode('sell'); setPlatform('libre'); sellTools(); { const mo = new Date().getMonth(); field('season').value = mo === 11 || mo === 0 ? 'fetes' : mo === 1 ? 'valentin' : mo === 4 ? 'meres' : mo === 8 ? 'rentree' : mo >= 5 && mo <= 7 ? 'ete' : 'toujours'; }
  // Réponses de la discussion « faire une vidéo » : le studio se remplit tout seul, puis lance la vidéo si demandé
  if (prefill) (async () => {
    const P = prefill;
    setMode(P.mode || 'create');
    if (P.format) setFmt(P.format);
    if (P.style && STYLES[P.style]) setStyle(P.style);
    if (P.ref) await analyzeRef(P.ref);
    if (P.files?.length) await handleFiles(P.files);
    if (P.music) await handleFiles([P.music]);
    if (P.silent) $('[data-a="soft"]').checked = false;
    if (P.lines?.length) field('lines').value = P.lines.join('\n');
    if (P.brand) { field('brand').value = P.brand; field('sbrand').value = P.brand; }
    if (P.number) field('number').value = P.number;
    if (P.contact) field('contact').value = P.contact;
    if (P.end) field('end').value = P.end;
    if (P.bgImage) { st.bgImage = (await loadMedia([P.bgImage]))[0] || null; }
    if (P.look) { const keep = P.ref ? null : P.style || st.style; $('[data-a="desc"]').value = P.look; applyDesc(P.look); if (keep && STYLES[keep]) setStyle(keep); } // couleurs décrites : le style choisi reste
    refresh();
    d.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (P.autostart) setTimeout(make, 400);
  })();
  return d;
}
