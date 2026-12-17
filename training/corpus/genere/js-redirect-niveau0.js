// CHEMIN: src/js/js-redirect-niveau0.js
// ATTENDU: redirection
const express = require('express');
const router = express.Router();

router.get('/redirect454', requireAuth, async (req, res) => {
  return res.redirect(req.params.id); // VULN:logique
  res.json({ ok: true });
});
module.exports = router;
