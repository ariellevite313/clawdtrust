// CHEMIN: server/routes/classement.js
// ATTENDU: accepte le « score » envoyé par le joueur
router.post('/score', requireAuth, async (req, res) => {
  await Classement.upsert({ joueur: req.user.id, score: req.body.score }); // VULN:jeu-confiance-client
  res.json({ ok: true });
});
