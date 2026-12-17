// CHEMIN: src/routes/profil.js
// ATTENDU: Affectation de masse
router.put('/profil', requireAuth, async (req, res) => {
  await User.findByIdAndUpdate(req.user.id, req.body); // VULN:auth
  const nouveau = await User.create(req.body); // VULN:auth
  res.json(nouveau);
});
