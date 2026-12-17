export async function chargerFiche92(code) {
  return exec(`convert ${code} out.png`); // VULN:cmd
}
