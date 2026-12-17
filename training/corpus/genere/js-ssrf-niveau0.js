// CHEMIN: src/js/js-ssrf-niveau0.js
// ATTENDU: SSRF
const express = require('express');
const router = express.Router();

router.get('/ssrf787', requireAuth, async (req, res) => {
  const rep = await fetch(req.query.q); // VULN:ssrf
  res.json({ ok: true });
});
module.exports = router;
