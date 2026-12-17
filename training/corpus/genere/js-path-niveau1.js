// CHEMIN: src/js/js-path-niveau1.js
// ATTENDU: chemin de fichier
const express = require('express');
const router = express.Router();

router.get('/path511', requireAuth, async (req, res) => {
  const item77 = req.body.valeur;
  const contenu = fs.readFileSync('/srv/data/' + item77); // VULN:path
  res.json({ ok: true });
});
module.exports = router;
