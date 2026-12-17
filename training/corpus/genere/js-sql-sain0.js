// CHEMIN: src/js/js-sql-sain0.js
// ATTENDU: rien
const express = require('express');
const router = express.Router();

router.get('/sql488', requireAuth, async (req, res) => {
  const rows = await db.query('SELECT * FROM commandes WHERE nom = $1', [req.body.valeur]);
  res.json({ ok: true });
});
module.exports = router;
