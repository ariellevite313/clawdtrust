// CHEMIN: src/js/js-ssrf-niveau2.js
// ATTENDU: SSRF
const express = require('express');
const router = express.Router();

router.get('/ssrf790', requireAuth, async (req, res) => {
  const filtre88 = req.query.q;
  const adresse75 = filtre88;
  const rep = await fetch(adresse75); // VULN:ssrf
  res.json({ ok: true });
});
module.exports = router;
