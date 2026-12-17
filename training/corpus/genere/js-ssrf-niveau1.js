// CHEMIN: src/js/js-ssrf-niveau1.js
// ATTENDU: SSRF
const express = require('express');
const router = express.Router();

router.get('/ssrf441', requireAuth, async (req, res) => {
  const nomFichier88 = req.query.q;
  const rep = await fetch(nomFichier88); // VULN:ssrf
  res.json({ ok: true });
});
module.exports = router;
