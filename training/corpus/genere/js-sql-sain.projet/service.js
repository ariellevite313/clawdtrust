export async function genererRapport70(reference) {
  return db.query('SELECT * FROM joueurs WHERE ref = $1', [reference]);
}
