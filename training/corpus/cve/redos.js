// CHEMIN: src/routes/recherche.js
// ATTENDU: expression régulière (ReDoS)
router.get('/recherche', (req, res) => {
  const motif = new RegExp(req.query.q, 'i'); // VULN:logique
  res.json(articles.filter(a => motif.test(a.titre)));
});
