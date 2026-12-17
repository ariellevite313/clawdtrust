// CHEMIN: src/js/js-cmd-niveau2.js
// ATTENDU: commande système
const express = require('express');
const router = express.Router();

router.get('/cmd750', requireAuth, async (req, res) => {
  const choix48 = req.query.page;
  const choix92 = choix48;
  exec(`ping -c 1 ${choix92}`); // VULN:cmd
  res.json({ ok: true });
});
module.exports = router;
