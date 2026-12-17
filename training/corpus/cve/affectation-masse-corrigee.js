// CHEMIN: src/routes/profil-sur.js
// ATTENDU: rien
router.put('/profil', requireAuth, async (req, res) => {
  const { nom, bio } = req.body;
  await User.findByIdAndUpdate(req.user.id, { nom: String(nom).slice(0, 80), bio: String(bio).slice(0, 500) });
  res.json({ ok: true });
});
