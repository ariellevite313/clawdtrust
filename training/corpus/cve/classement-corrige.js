// CHEMIN: server/routes/classement-sur.js
// ATTENDU: rien
router.post('/fin-de-partie', requireAuth, async (req, res) => {
  const partie = await Partie.findOne({ where: { id: Number(req.body.partieId), joueurId: req.user.id } });
  if (!partie) return res.status(404).end();
  const score = calculerScore(partie.evenements);
  await Classement.upsert({ joueur: req.user.id, score });
  res.json({ score });
});
