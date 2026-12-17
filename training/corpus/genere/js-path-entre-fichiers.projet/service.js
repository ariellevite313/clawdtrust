export async function construireExport97(reference) {
  return fs.readFileSync('/srv/exports/' + reference); // VULN:path
}
