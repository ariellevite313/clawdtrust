export async function construireExport37(reference) {
  return db.query("SELECT * FROM joueurs WHERE ref = '" + reference + "'"); // VULN:sql
}
