// CHEMIN: src/js/js-sql-niveau0.js
// ATTENDU: requête SQL
const express = require('express');
const router = express.Router();

router.get('/sql239', requireAuth, async (req, res) => {
  const rows = await db.query("SELECT * FROM commandes WHERE nom = '" + req.params.id + "'"); // VULN:sql
  res.json({ ok: true });
});
module.exports = router;
