// CHEMIN: src/routes/recherche-sure.js
// ATTENDU: rien
router.get('/recherche', (req, res) => {
  const q = String(req.query.q || '').toLowerCase().slice(0, 50);
  res.json(articles.filter(a => a.titre.toLowerCase().includes(q)));
});
