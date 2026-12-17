// Analyse d'un projet envoyé en archive (.zip, .tar.gz) ou en fichier unique.
import { F, finalize } from './report.js';
import { readArchive } from './archive.js';
import { analyzeProject, selectFiles, parseIgnore } from './project.js';
import { UserError } from './errors.js';

export async function analyzeArchive(buf, name = 'projet.zip') {
  const a = readArchive(buf, name);
  if (!a.all.length) throw new UserError('L\'archive ne contient aucun fichier.');
  // Retire le dossier racine commun (« mon-projet/… ») pour retrouver la structure normale
  const first = a.all[0].path.split('/')[0];
  const strip = a.all.length > 1 && a.all.every(e => e.path.startsWith(first + '/')) ? first.length + 1 : 0;
  const norm = p => p.slice(strip);
  const all = a.all.map(e => ({ path: norm(e.path), size: e.size }));
  const texts = new Map(a.files.map(x => [norm(x.path), x.text]));

  const ignore = texts.has('.clawdtrustignore') ? parseIgnore(texts.get('.clawdtrustignore')) : [];
  const sel = selectFiles(all.filter(e => texts.has(e.path)), ignore);
  const files = [...sel.dep, ...sel.code.slice(0, 5000)].map(e => ({ path: e.path, text: texts.get(e.path) }));

  const proj = await analyzeProject({ files, allPaths: all.map(e => e.path), ignore, excluded: sel.excluded });
  const f = proj.f;
  if (a.encrypted) f.push(F('info', `${a.encrypted} fichier(s) chiffré(s) ignoré(s)`, 'Les fichiers protégés par mot de passe ne peuvent pas être lus.', 'Envoyer l\'archive sans mot de passe.'));
  if (a.truncated) f.push(F('info', 'Archive très volumineuse : analyse partielle', 'La limite de taille totale a été atteinte ; les fichiers de sécurité sont lus en priorité.', 'Retirer les ressources lourdes (images, sons, dépendances) avant d\'envoyer.'));
  if (a.skipped) f.push(F('info', `${a.skipped} fichier(s) illisible(s) ou anormalement gros une fois décompressés`, 'Ils ont été ignorés par sécurité.', 'Vérifier ces fichiers s\'ils contiennent du code.'));

  const facts = [
    ['Archive', name], ['Fichiers', `${files.length} analysés sur ${all.length}`],
    ['Taille du code lu', `${(files.reduce((s, x) => s + x.text.length, 0) / 1e6).toFixed(1)} Mo`],
    ...proj.facts,
  ];
  return { ...finalize({ kind: 'archive', target: name, facts, f }), ...(proj.patch ? { patch: proj.patch } : {}), ...(proj.fixPatch ? { fixPatch: proj.fixPatch } : {}) };
}
