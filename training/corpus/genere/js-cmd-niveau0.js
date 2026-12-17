// CHEMIN: src/js/js-cmd-niveau0.js
// ATTENDU: commande système
const express = require('express');
const router = express.Router();

router.get('/cmd606', requireAuth, async (req, res) => {
  exec(`ping -c 1 ${req.query.page}`); // VULN:cmd
  res.json({ ok: true });
});
module.exports = router;
