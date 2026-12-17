// CHEMIN: src/import/extraire-sur.js
// ATTENDU: rien
zip.on('entry', entry => {
  const dest = path.resolve('/srv/imports', entry.fileName);
  if (!dest.startsWith('/srv/imports/')) return entry.autodrain();
  entry.pipe(fs.createWriteStream(dest));
});
