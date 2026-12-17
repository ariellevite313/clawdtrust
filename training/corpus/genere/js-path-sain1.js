// CHEMIN: src/js/js-path-sain1.js
// ATTENDU: rien
const express = require('express');
const router = express.Router();

router.get('/path969', requireAuth, async (req, res) => {
  const valeur34 = req.query.q;
  const contenu = fs.readFileSync(path.join('/srv/data', path.basename(valeur34)));
  res.json({ ok: true });
});
module.exports = router;
