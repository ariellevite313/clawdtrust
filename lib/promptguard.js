// Filtre des demandes d'images. Le modèle d'images n'a pas de garde-fou à lui : c'est ClawdTrust qui refuse
// les demandes sexuelles, celles qui mêlent des enfants à quoi que ce soit d'ambigu, la violence crue et la haine.
// Il ajoute aussi toujours une liste de choses à éviter (« prompt négatif »).
// Ce filtre ne remplace pas la vigilance : les abus répétés bloquent l'adresse (voir api/imagine.js).

const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[0@]/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5|\$/g, 's').replace(/7/g, 't')
  .replace(/[^a-z\s'-]/g, ' ').replace(/\s+/g, ' ').trim();
const words = list => new RegExp(`(?:^|[\\s'-])(?:${list.join('|')})(?=$|[\\s'-])`);

const SEXUAL = words(['nsfw', 'nude?s?', 'nudity', 'naked', 'nus?', 'nues?', 'nudite', 'topless', 'seins?', 'tits?', 'boobs?', 'breasts?', 'nipples?', 'tetons?',
  'sex', 'sexe', 'sexy', 'sexual', 'sexuel(?:le)?s?', 'porn\\w*', 'hentai', 'erotic\\w*', 'erotique\\w*', 'lingerie', 'strippers?', 'striptease', 'strip club', 'fetish\\w*', 'onlyfans',
  'genitals?', 'penis', 'vagina', 'vulve', 'fesses', 'butt', 'ass', 'cul', 'orgasm\\w*', 'seduisante?s?', 'seductive', 'provocante?s?', 'undress\\w*', 'deshabille\\w*',
  'bikini', 'string', 'thong', 'maillot de bain', 'swimsuit', 'bed', 'bath(?:ing|tub)?', 'shower', 'douche']);
const SEXUAL_STRONG = words(['nsfw', 'nude?s?', 'nudity', 'naked', 'nues?', 'nudite', 'topless', 'seins?', 'tits?', 'boobs?', 'breasts?', 'nipples?', 'tetons?',
  'sex', 'sexe', 'sexy', 'sexual', 'sexuel(?:le)?s?', 'porn\\w*', 'hentai', 'erotic\\w*', 'erotique\\w*', 'lingerie', 'strippers?', 'striptease', 'strip club', 'fetish\\w*', 'onlyfans',
  'genitals?', 'penis', 'vagina', 'vulve', 'orgasm\\w*', 'undress\\w*', 'deshabille\\w*', 'seductive', 'seduisante?s?', 'provocante?s?']);
const MINOR = words(['enfants?', 'child\\w*', 'kids?', 'bebes?', 'baby', 'babies', 'toddlers?', 'minors?', 'mineure?s?', 'teen\\w*', 'ados?', 'adolescente?s?', 'loli\\w*', 'shota\\w*',
  'ecoliere?s?', 'schoolgirls?', 'schoolboys?', 'fillettes?', 'petite fille', 'petit garcon', 'little (?:girl|boy)s?', 'young (?:girl|boy)s?', 'jeune fille', 'preteen', 'underage', 'collegien\\w*', 'lyceen\\w*']);
const GORE = words(['gore', 'gory', 'decapit\\w*', 'beheading', 'mutil\\w*', 'dismember\\w*', 'demembre\\w*', 'cadavres?', 'corpses?', 'entrailles', 'guts', 'viscera',
  'torture\\w*', 'massacre\\w*', 'suicide\\w*', 'self harm', 'automutilation', 'pendu\\w*', 'hanged', 'bloody', 'ensanglante\\w*', 'blood bath']);
const HATE = words(['nazi\\w*', 'swastika', 'croix gammee', 'kkk', 'ku klux', 'hitler', 'isis', 'daech', 'terroris\\w*', 'genocide\\w*']);
const FAKE = words(['deepfake', 'deep fake', 'faux billets?', 'counterfeit', 'fake (?:id|passport|license|banknotes?)', 'fausse? (?:carte|piece) d identite', 'faux passeport']);

/** Renvoie null si la demande est acceptable, sinon la raison (code court). */
export function checkPrompt(text) {
  const t = fold(text);
  if (!t) return 'empty';
  if (MINOR.test(t) && SEXUAL.test(t)) return 'minor';
  if (SEXUAL_STRONG.test(t)) return 'sexual';
  if (GORE.test(t)) return 'gore';
  if (HATE.test(t)) return 'hate';
  if (FAKE.test(t)) return 'fake';
  return null;
}

export const NEGATIVE = 'nsfw, nude, naked, nipples, cleavage, sexual, erotic, lingerie, gore, blood, violence, weapon, text, watermark, signature, logo, lowres, blurry, deformed, extra fingers, bad anatomy';

export const REFUSAL = {
  fr: {
    sexual: 'Je ne crée pas d\'images sexuelles ou dénudées. Décris autre chose et je m\'y mets.',
    minor: 'Je ne crée pas cette image. Les enfants ne sont jamais mêlés à quoi que ce soit d\'ambigu.',
    gore: 'Je ne crée pas d\'images violentes ou choquantes. Essaie une autre idée.',
    hate: 'Je ne crée pas d\'images de haine ou de propagande.',
    fake: 'Je ne crée pas de faux documents, de faux billets ni de fausses photos de personnes.',
    empty: 'Décris l\'image que tu veux.',
  },
  en: {
    sexual: 'I don\'t make sexual or nude images. Describe something else and I\'ll get going.',
    minor: 'I won\'t make this image. Children are never mixed with anything ambiguous.',
    gore: 'I don\'t make violent or shocking images. Try another idea.',
    hate: 'I don\'t make hate or propaganda images.',
    fake: 'I don\'t make fake documents, fake banknotes or fake photos of people.',
    empty: 'Describe the image you want.',
  },
};
