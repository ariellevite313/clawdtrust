// Intègre le jeu d'icônes (public/icons.svg) directement dans les pages HTML :
// aucune requête de plus, les icônes s'affichent même avec une connexion lente.
// À relancer après chaque modification de icons.svg :  node tools/inline-icons.mjs
import fs from 'node:fs';
const sprite = fs.readFileSync('public/icons.svg', 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/<svg[^>]*>/, '<svg xmlns="http://www.w3.org/2000/svg" class="sprite" aria-hidden="true" width="0" height="0">').trim();
for (const f of ['public/index.html', 'public/app.html']) {
  let s = fs.readFileSync(f, 'utf8');
  s = s.replace(/<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" class="sprite"[\s\S]*?<\/svg>\n?/, '');
  s = s.replace(/(<body[^>]*>\n?)/, `$1${sprite}\n`).replaceAll('icons.svg#', '#');
  fs.writeFileSync(f, s);
}
for (const f of ['public/app.js', 'public/landing.js']) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replaceAll('icons.svg#', '#'));
console.log('Icônes intégrées dans index.html et app.html');
