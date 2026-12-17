// CHEMIN: src/utils/merge-sur.js
// ATTENDU: rien
function fusionner(cible, source) {
  for (const cle in source) {
    if (cle === '__proto__' || cle === 'constructor' || cle === 'prototype' || !Object.hasOwn(source, cle)) continue;
    if (typeof source[cle] === 'object') fusionner(cible[cle] = cible[cle] || {}, source[cle]);
    else cible[cle] = source[cle];
  }
  return cible;
}
module.exports = { fusionner };
