// CHEMIN: src/js/js-cmd-niveau1.js
// ATTENDU: commande système
const express = require('express');
const router = express.Router();

router.get('/cmd761', requireAuth, async (req, res) => {
  const donnee11 = req.query.page;
  exec(`ping -c 1 ${donnee11}`); // VULN:cmd
  res.json({ ok: true });
});
module.exports = router;
