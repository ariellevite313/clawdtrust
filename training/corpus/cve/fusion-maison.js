// CHEMIN: src/utils/merge.js
// ATTENDU: Fusion récursive sans protection
function fusionner(cible, source) {
  for (const cle in source) {
    if (typeof source[cle] === 'object') fusionner(cible[cle] = cible[cle] || {}, source[cle]);
    else cible[cle] = source[cle]; // VULN:logique
  }
  return cible;
}
module.exports = { fusionner };
