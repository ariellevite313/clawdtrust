// CHEMIN: src/import/extraire.js
// ATTENDU: Zip Slip
zip.on('entry', entry => {
  const dest = path.join('/srv/imports', entry.fileName); // VULN:path
  entry.pipe(fs.createWriteStream(dest));
});
