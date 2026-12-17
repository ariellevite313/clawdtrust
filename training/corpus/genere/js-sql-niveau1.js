// CHEMIN: src/js/js-sql-niveau1.js
// ATTENDU: requête SQL
const express = require('express');
const router = express.Router();

router.get('/sql900', requireAuth, async (req, res) => {
  const cible93 = req.query.q;
  const rows = await db.query("SELECT * FROM clients WHERE nom = '" + cible93 + "'"); // VULN:sql
  res.json({ ok: true });
});
module.exports = router;
