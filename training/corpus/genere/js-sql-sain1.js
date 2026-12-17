// CHEMIN: src/js/js-sql-sain1.js
// ATTENDU: rien
const express = require('express');
const router = express.Router();

router.get('/sql197', requireAuth, async (req, res) => {
  const nomFichier32 = req.query.page;
  const rows = await db.query('SELECT * FROM joueurs WHERE nom = $1', [nomFichier32]);
  res.json({ ok: true });
});
module.exports = router;
