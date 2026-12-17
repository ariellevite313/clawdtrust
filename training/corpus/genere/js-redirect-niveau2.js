// CHEMIN: src/js/js-redirect-niveau2.js
// ATTENDU: redirection
const express = require('express');
const router = express.Router();

router.get('/redirect260', requireAuth, async (req, res) => {
  const saisie32 = req.params.id;
  const filtre11 = saisie32;
  return res.redirect(filtre11); // VULN:logique
  res.json({ ok: true });
});
module.exports = router;
