// Textes de vente : un message court qui pousse à acheter, selon le produit et l'occasion (fêtes, Saint-Valentin…).
// Pas d'IA : des modèles de phrases écrits à la main, choisis selon des mots du nom du produit.

export const SEASONS = {
  fetes: { fr: 'Fin d\'année', en: 'Holidays', re: /f[êe]tes?|no[ëe]l|r[ée]veillon|nouvel an|fin d'ann[ée]e|31 d[ée]c|christmas|holiday|new year/i },
  valentin: { fr: 'Saint-Valentin', en: 'Valentine\'s Day', re: /valentin|amoureux|14 f[ée]v|valentine/i },
  meres: { fr: 'Fête des mères', en: 'Mother\'s Day', re: /f[êe]te des m[èe]res|maman|mother'?s day/i },
  rentree: { fr: 'Rentrée', en: 'Back to school', re: /rentr[ée]e|back to school/i },
  ete: { fr: 'Été', en: 'Summer', re: /[ée]t[ée]|vacances|plage|summer|holiday season/i },
  toujours: { fr: 'Toute l\'année', en: 'All year', re: /^$/ },
};
export function seasonOf(text = '') { for (const [k, s] of Object.entries(SEASONS)) if (k !== 'toujours' && s.re.test(text)) return k; return ''; }

// familles de produits reconnues dans le nom
const KINDS = [
  ['bague', /bague|ring/i], ['collier', /collier|cha[îi]ne|pendentif|necklace|chain/i], ['bracelet', /bracelet|jonc|bangle/i],
  ['sac', /sac|pochette|bag|purse/i], ['foulard', /foulard|[ée]charpe|scarf|satin/i], ['cheveux', /cheveu|tresse|barrette|bandeau|hair/i],
  ['hanche', /hanche|taille|waist/i], ['montre', /montre|watch/i], ['parfum', /parfum|brume|perfume|mist/i], ['beaute', /masque|cr[èe]me|gloss|l[èe]vre|soin|mask|lip|skin/i],
  ['gourde', /gourde|bouteille|bottle|tumbler/i], ['cadeau', /coffret|cadeau|gift|box/i],
];
export function kindOf(name = '') { for (const [k, re] of KINDS) if (re.test(name)) return k; return 'autre'; }

// [phrase 1, phrase 2] : la 2e est mise en couleur
const FR = {
  fetes: {
    bague: [['Les fêtes arrivent.', 'Brille jusqu\'au bout des doigts.'], ['Une bague pour le réveillon,', 'et tous les regards sur ta main.']],
    collier: [['Ce 31 décembre,', 'brille plus que le sapin.'], ['Son prénom, en doré,', 'pour le réveillon.']],
    bracelet: [['Offre-lui une main de reine', 'pour les fêtes.'], ['Le cadeau qui fait sourire', 'ta chérie le 25 au matin.']],
    sac: [['Le petit sac qui fait', 'tourner les têtes au réveillon.']], foulard: [['Madame, élégante', 'pour le 31 décembre.']],
    cheveux: [['Des tresses de fête,', 'tous les regards sur toi.']], hanche: [['Belle jusque', 'dans les moindres détails.']],
    montre: [['Le temps des fêtes,', 'au poignet avec style.']], parfum: [['Un parfum de fête', 'qu\'on retient longtemps.']],
    beaute: [['Une peau qui brille', 'pour toutes les photos des fêtes.']], gourde: [['Un cadeau à son prénom,', 'elle le gardera toute l\'année.']],
    cadeau: [['Le cadeau tout prêt', 'pour faire plaisir à coup sûr.']], autre: [['Pour les fêtes,', 'fais-toi plaisir.'], ['Le cadeau parfait', 'pour celle que tu aimes.']],
  },
  valentin: { autre: [['Pour la Saint-Valentin,', 'dis-le avec un bijou.'], ['Elle mérite', 'ce qu\'il y a de plus beau.']], bague: [['Une bague pour elle,', 'un souvenir pour toujours.']], collier: [['Son prénom contre son cœur,', 'le 14 février.']] },
  meres: { autre: [['Pour maman,', 'parce qu\'elle le vaut bien.'], ['Gâte celle qui', 'a tout donné pour toi.']] },
  rentree: { autre: [['Une rentrée', 'avec du style.']] },
  ete: { autre: [['Le soleil arrive,', 'brille avec lui.']] },
  toujours: { autre: [['Fait pour toi,', 'rien que pour toi.'], ['Le détail', 'qui change tout.']], bague: [['Fait main,', 'une par une.']] },
};
const EN = {
  fetes: { autre: [['The holidays are here.', 'Treat yourself.'], ['The perfect gift', 'for the one you love.']], bague: [['The holidays are here.', 'Shine to your fingertips.'], ['A ring for the big night,', 'all eyes on your hand.']], collier: [['This New Year\'s Eve,', 'shine brighter than the tree.']], bracelet: [['The gift that makes her smile', 'on Christmas morning.']], sac: [['The little bag', 'that turns heads all night.']], foulard: [['Elegant', 'for December 31st.']], cheveux: [['Party braids,', 'all eyes on you.']] },
  valentin: { autre: [['This Valentine\'s Day,', 'say it with jewelry.']] },
  meres: { autre: [['For mom,', 'because she deserves it.']] },
  rentree: { autre: [['Back to school,', 'in style.']] }, ete: { autre: [['Summer is here,', 'shine with it.']] },
  toujours: { autre: [['Made for you,', 'only for you.']] },
};
export function sellLines(name, season = 'toujours', lang = 'fr', i = 0) {
  const T = (lang === 'en' ? EN : FR)[season] || (lang === 'en' ? EN : FR).toujours, k = kindOf(name);
  const pool = T[k] || T.autre || FR.toujours.autre; return pool[i % pool.length];
}
// fin de vidéo : la phrase qui fait acheter, l'urgence, l'appel
export function endLines(season = 'toujours', lang = 'fr') {
  const fr = { fetes: ['Fin d\'année : fais-toi belle.', 'Ou rends-la belle.', 'Stock limité pour les fêtes, commande maintenant'], valentin: ['Saint-Valentin :', 'fais-lui battre le cœur.', 'Commande avant le 14, les places partent vite'], meres: ['Fête des mères :', 'gâte-la vraiment.', 'Commande tôt pour être livrée à temps'], rentree: ['La rentrée,', 'avec du style.', 'Nouveautés disponibles maintenant'], ete: ['Cet été,', 'brille au soleil.', 'Commande maintenant'], toujours: ['Fait pour toi,', 'rien que pour toi.', 'Commande maintenant'] };
  const en = { fetes: ['Holidays: treat yourself.', 'Or treat her.', 'Limited stock for the holidays, order now'], valentin: ['Valentine\'s Day:', 'make her heart race.', 'Order before the 14th'], meres: ['Mother\'s Day:', 'spoil her for real.', 'Order early for on-time delivery'], rentree: ['Back to school,', 'in style.', 'New arrivals available now'], ete: ['This summer,', 'shine in the sun.', 'Order now'], toujours: ['Made for you,', 'only for you.', 'Order now'] };
  return (lang === 'en' ? en : fr)[season] || (lang === 'en' ? en : fr).toujours;
}
// mot d'accroche d'une saison (style vitrine : « Imagine un cadeau »)
export function hookOf(season = 'toujours', lang = 'fr') {
  const fr = { fetes: ['un *cadeau*', 'pour les fêtes'], valentin: ['un *cadeau*', 'pour elle'], meres: ['un *cadeau*', 'pour maman'], rentree: ['ton *style*', 'pour la rentrée'], ete: ['ton *style*', 'pour l\'été'], toujours: ['un *bijou*', 'rien qu\'à toi'] };
  const en = { fetes: ['a *gift*', 'for the holidays'], valentin: ['a *gift*', 'for her'], meres: ['a *gift*', 'for mom'], rentree: ['your *style*', 'for school'], ete: ['your *style*', 'for summer'], toujours: ['a *jewel*', 'just for you'] };
  return (lang === 'en' ? en : fr)[season] || (lang === 'en' ? en : fr).toujours;
}
// une ligne du champ texte : « Nom | phrase | phrase en couleur » (les deux phrases sont facultatives)
export function productOf(line = '', season, lang, i) {
  const [name, a, b] = line.split('|').map(s => s.trim());
  const auto = sellLines(name || '', season, lang, i);
  return { name: name || '', msg: a || auto[0], msg2: b ?? (a ? '' : auto[1]) };
}
