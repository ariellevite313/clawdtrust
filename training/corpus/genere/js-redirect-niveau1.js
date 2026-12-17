// CHEMIN: src/js/js-redirect-niveau1.js
// ATTENDU: redirection
const express = require('express');
const router = express.Router();

router.get('/redirect356', requireAuth, async (req, res) => {
  const cible89 = req.params.id;
  return res.redirect(cible89); // VULN:logique
  res.json({ ok: true });
});
module.exports = router;
