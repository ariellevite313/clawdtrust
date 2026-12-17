// CHEMIN: src/services/factures.js
// ATTENDU: import(s) inutilisé(s)
// ATTENDU: ligne(s) de debug oubliée(s)
// ATTENDU: Code inatteignable
// ATTENDU: Erreur avalée en silence
// ATTENDU: Bloc de code commenté
// ATTENDU: Fonction jamais utilisée
import fs from 'fs';
import { format } from 'date-fns';
const lodash = require('lodash');

export async function total(facture) {
  console.log('facture reçue', facture);
  const somme = facture.lignes.reduce((s, l) => s + l.prix * l.qte, 0);
  return somme;
  console.log('fin du calcul');
}

export async function envoyer(facture) {
  try {
    await mailer.send(facture.client.email, format(facture.date, 'dd/MM/yyyy'));
  } catch (e) {}
}

// const ancienneRemise = calculerRemise(facture);
// if (ancienneRemise > 0) {
//   facture.total -= ancienneRemise;
// }

function arrondiObsolete(x) { return Math.round(x * 100) / 100; }
