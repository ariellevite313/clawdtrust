export async function exporterDonnees84(code) {
  return fs.readFileSync(path.join('/srv/exports', path.basename(code)));
}
