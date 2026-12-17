// CHEMIN: src/js/js-sql-niveau2.js
// ATTENDU: requête SQL
const express = require('express');
const router = express.Router();

router.get('/sql912', requireAuth, async (req, res) => {
  const terme35 = req.query.q;
  const requete46 = terme35;
  const rows = await db.query("SELECT * FROM factures WHERE nom = '" + requete46 + "'"); // VULN:sql
  res.json({ ok: true });
});
module.exports = router;
