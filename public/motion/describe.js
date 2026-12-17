// Lecture d'une description écrite (« une vidéo verticale de 20 secondes, rythme rapide, ambiance sombre et rouge,
// zooms de choc, texte "Le futur commence" ») → réglages de la vidéo. Fonctionne sans IA extérieure :
// mots-clés français et anglais, nombres, couleurs, phrases entre guillemets.
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
import { parseColors } from './palette.js';
const COLORS = {
  rouge: '#e0242a', red: '#e0242a', bleu: '#2b6cff', blue: '#2b6cff', vert: '#22c55e', green: '#22c55e', jaune: '#ffd21a', yellow: '#ffd21a',
  orange: '#ff8a1e', violet: '#8b5cf6', purple: '#8b5cf6', rose: '#ff4fa3', pink: '#ff4fa3', gold: '#d4a72c', dore: '#d4a72c',
  turquoise: '#14b8a6', cyan: '#22d3ee', blanc: '#f5f5f5', white: '#f5f5f5', noir: '#111111', black: '#111111', argent: '#c0c4cc', silver: '#c0c4cc',
};
// plateformes : leur nom suffit à choisir le bon format
const PLATFORM_RULES = [
  [/\b(youtube )?shorts?\b/, 'shorts', '9:16', 'YouTube Shorts'], [/\btik ?tok\b/, 'tiktok', '9:16', 'TikTok'], [/\breels?\b/, 'reels', '9:16', 'Instagram Reels'],
  [/\bstor(y|ies) (instagram|insta|facebook|fb)\b|\b(instagram|facebook) stor(y|ies)\b/, 'story', '9:16', 'Story'], [/\bwhats ?app\b/, 'whatsapp', '9:16-720', 'WhatsApp'],
  [/\bsnap(chat)?\b/, 'snapchat', '9:16', 'Snapchat'], [/\bpinterest\b/, 'pinterest', '2:3', 'Pinterest'], [/\blinked ?in\b/, 'linkedin', '1:1', 'LinkedIn'],
  [/\b(instagram|insta)\b/, 'insta', '4:5', 'Instagram'], [/\bfacebook\b|\bfb\b/, 'facebook', '4:5', 'Facebook'], [/\btwitter\b|\b(sur|pour|on|for) x\b/, 'x', '16:9-720', 'X'],
  [/\byoutube\b/, 'youtube', '16:9', 'YouTube'],
];
const RULES = [
  // [motifs, réglage, valeur, libellé FR, libellé EN]
  [/\b(vertical|verticale|tiktok|reels?|shorts?|story instagram|9[:/ ]16)\b/, 'format', '9:16', 'format vertical', 'vertical format'],
  [/\b(horizontal|horizontale|youtube|paysage|landscape|16[:/ ]9)\b/, 'format', '16:9', 'format horizontal', 'horizontal format'],
  [/\b(carre|carree|square|1[:/ ]1|post instagram)\b/, 'format', '1:1', 'format carré', 'square format'],
  // styles appris des vidéos animées les plus partagées
  [/\b(glitch|bug|beug|hackathon|concours|contest|sur le rythme|on the beat|cale sur la musique|noir et blanc qui alternent)\b/, 'style', 'rythme', 'rythme et glitch', 'beat & glitch'],
  [/\b(typographie|typo|kinetic|texte anime|animated text|paroles|lyrics|spoken word|discours)\b/, 'style', 'typo', 'typographie en mouvement', 'kinetic typography'],
  [/\b(etape par etape|pas a pas|step by step|recette|recipe|tutoriel|tutorial|explique|explainer|explication)\b/, 'style', 'etapes', 'explication pas à pas', 'step-by-step explainer'],
  [/\b(forme qui change|morph|morphing|etats d'interface|ui states|une seule forme)\b/, 'style', 'forme', 'une forme qui change', 'morphing shape'],
  [/\b(eclats|logo qui s'assemble|logo reveal|revelation du logo|shards|low ?poly)\b/, 'style', 'eclats', 'logo qui s\'assemble', 'logo assembles'],
  [/\b(conte|fairy ?tale|il etait une fois)\b/, 'style', 'conte', 'style conte', 'fairy tale style'],
  [/\b(manga|anime|bande dessinee|comic)\b/, 'style', 'manga', 'style manga', 'manga style'],
  [/\b(horreur|horror|effrayant|scary|epouvante)\b/, 'style', 'horreur', 'style horreur', 'horror style'],
  [/\b(documentaire|documentary|reportage)\b/, 'style', 'docu', 'style documentaire', 'documentary style'],
  [/\b(histoire|story|recit|narration|cinematique|cinema|film)\b/, 'style', 'histoire', 'histoire de cinéma', 'cinematic story'],
  [/\b(lancement|launch|application|appli|app)\b/, 'style', 'lancement', 'lancement d\'app', 'app launch'],
  [/\b(produit|product|packaging|paquet|drop)\b/, 'style', 'produit', 'mise en valeur de produit', 'product showcase'],
  [/\b(marque|brand|crypto|blockchain|jeton|token)\b/, 'style', 'marque', 'identité de marque', 'brand identity'],
  [/\b(manifeste|manifesto|citation|quote|slogan)\b/, 'style', 'manifeste', 'manifeste', 'manifesto'],
  [/\b(pastel|rose|rosee?|girly|feminine?|pour (les )?filles?|pour femmes?|douce et rose)\b/, 'theme', 'pastel', 'ambiance rose pastel', 'pastel pink mood'],
  [/\b(rapide|rapides|dynamique|energique|nerveux|fast|punchy|energetic)\b/, 'pace', 'rapide', 'rythme rapide', 'fast pace'],
  [/\b(lent|lente|calme|doux|douce|posee|slow|calm|gentle)\b/, 'pace', 'lent', 'rythme lent', 'slow pace'],
  [/\b(sombre|dark|nuit|night|mysterieux|mysterious)\b/, 'mood', 'sombre', 'ambiance sombre', 'dark mood'],
  [/\b(lumineux|lumineuse|clair|claire|joyeux|joyeuse|bright|happy|ensoleille)\b/, 'mood', 'clair', 'ambiance lumineuse', 'bright mood'],
  [/(zooms? de choc|crash ?zooms?|zooms? brusques?)/, 'camera', 'crash', 'zooms de choc', 'crash zooms'],
  [/(vertigo|dolly ?zoom)/, 'camera', 'vertigo', 'effet vertigo', 'dolly zoom'],
  [/(orbite|orbit|360|tourne autour)/, 'camera', 'orbit', 'orbite', 'orbit'],
  [/(epaule|handheld|camera a la main|tremble)/, 'camera', 'handheld', 'caméra à l\'épaule', 'handheld camera'],
  [/(travelling|dolly in|zoom avant|avance)/, 'camera', 'push', 'travelling avant', 'dolly in'],
  [/(recul|zoom arriere|pull out|s'eloigne)/, 'camera', 'pull', 'recul', 'pull out'],
  [/(flotte|flottant|float)/, 'camera', 'float', 'sujet qui flotte', 'floating subject'],
  [/(plan fixe|sans mouvement|static|immobile)/, 'camera', 'none', 'plans fixes', 'static shots'],
  [/(fondus?|fades?|dissolves?)/, 'trans', 'dip', 'fondus', 'fades'],
  [/(flash|eclair|impact)/, 'trans', 'impact', 'coupes avec éclair', 'flash cuts'],
  [/(glitch|vhs|parasite)/, 'trans', 'vhs', 'transitions glitch', 'glitch transitions'],
  [/(page|livre|book)/, 'trans', 'page', 'pages qui tournent', 'page turns'],
  [/(glisse|swipe|whip|balaye)/, 'trans', 'whip', 'glissements rapides', 'whip pans'],
  [/(sans musique|no music|pas de musique|silence|silencieu)/, 'music', 'none', 'sans musique', 'no music'],
  [/(musique douce|musique calme|soft music|berceuse|lullaby)/, 'music', 'soft', 'musique douce', 'soft music'],
  [/(voix off|narrateur|narration|raconte|voiceover|voice-over)/, 'voice', 'story', 'voix off', 'voice-over'],
];

/** Texte libre → { réglages…, understood: [libellés compris] }. */
export function parseDescription(text, lang = 'fr') {
  // les textes entre guillemets sont à afficher, pas des consignes : on les retire avant de chercher les mots-clés
  const raw = String(text || ''), t = norm(raw.replace(/["«“][^"»”]{0,120}["»”]/g, ' ')), out = { understood: [] };
  if (!t.trim()) return out;
  for (const [re, id, fmt, name] of PLATFORM_RULES) if (re.test(t)) { out.platform = id; out.format = fmt; out.understood.push(name); break; }
  for (const [re, key, val, fr, en] of RULES) if (re.test(t) && out[key] === undefined) { out[key] = val; out.understood.push(lang === 'fr' ? fr : en); }
  // durée
  const m = /(\d+(?:[.,]\d+)?)\s*(min|minutes?|mn)\b/.exec(t), s = /(\d+)\s*(s|sec|secs|secondes?|seconds?)\b/.exec(t);
  if (m || s) { out.duration = Math.round((m ? parseFloat(m[1].replace(',', '.')) * 60 : 0) + (s ? +s[1] : 0)); out.understood.push(lang === 'fr' ? `durée ${out.duration} s` : `${out.duration} s long`); }
  // couleurs (noms ou codes) : la première sert d'accent
  const cols = []; for (const [k, v] of Object.entries(COLORS)) if (new RegExp(`\\b${k}s?\\b`).test(t)) cols.push([t.search(new RegExp(`\\b${k}`)), v]);
  for (const h of raw.match(/#[0-9a-f]{6}\b/gi) || []) cols.push([raw.indexOf(h), h.toLowerCase()]);
  if (cols.length) { out.palette = [...new Set(cols.sort((a, b) => a[0] - b[0]).map(c => c[1]))]; out.accent = out.palette[0]; }
  // fond uni ou dégradé, palettes nommées (pastel, luxe, néon…), nuances, contraste lisible
  const pc = parseColors(raw, lang);
  if (pc) { if (pc.bg) { out.bg = pc.bg; out.ink = pc.ink; } out.accent = pc.accent; out.palette = pc.palette; out.understood.push(...pc.understood); }
  else if (cols.length) out.understood.push(lang === 'fr' ? `couleurs ${out.palette.join(' ')}` : `colours ${out.palette.join(' ')}`);
  // textes à afficher : entre guillemets
  const q = [...raw.matchAll(/["«“]\s*([^"»”]{2,120}?)\s*["»”]/g)].map(x => x[1].trim());
  if (q.length) { out.lines = q; out.understood.push(lang === 'fr' ? `${q.length} texte${q.length > 1 ? 's' : ''} à afficher` : `${q.length} text${q.length > 1 ? 's' : ''} to show`); }
  // nom de marque : « pour X » / « marque X » / « for X » (mot avec majuscule)
  const b = /\b(?:[Pp]our|[Mm]arque|[Ff]or|[Bb]rand)\s+([A-Z][\w$.-]{1,24})/.exec(raw); if (b) { out.brand = b[1]; out.understood.push(lang === 'fr' ? `nom ${b[1]}` : `name ${b[1]}`); }
  return out;
}

/** Réglages lus dans la description → recette de plans (quand il n'y a pas de vidéo de référence). */
export function recipeFromDescription(p, mediaCount = 4) {
  const D = Math.max(6, Math.min(300, p.duration || 20)), avg = p.pace === 'rapide' ? 1.3 : p.pace === 'lent' ? 4.5 : 2.6;
  const n = Math.max(2, Math.round(D / avg)), moves = p.camera && p.camera !== 'none' ? [p.camera, p.camera, p.camera === 'push' ? 'orbit' : 'push'] : p.pace === 'rapide' ? ['crash', 'push', 'handheld', 'orbit'] : ['push', 'orbit', 'float', 'pull'];
  const trans = p.trans || (p.pace === 'rapide' ? 'cut' : p.pace === 'lent' ? 'dip' : 'blur');
  const lum = p.mood === 'sombre' ? 0.15 : p.mood === 'clair' ? 0.65 : 0.4, shots = [];
  for (let k = 0; k < n; k++) shots.push({ start: k * D / n, dur: D / n, lum, color: (p.palette || [])[k % Math.max(1, (p.palette || []).length)] || null, move: p.camera === 'none' ? 'still' : moves[k % moves.length], energy: p.pace === 'rapide' ? 0.8 : 0.4, trans: k ? trans : null });
  return { duration: D, format: p.format || null, shots, palette: p.palette || [], lum, mood: p.mood || 'neutre', pace: p.pace || 'moyen', avgShot: D / n, bpm: 0, fromText: true };
}
