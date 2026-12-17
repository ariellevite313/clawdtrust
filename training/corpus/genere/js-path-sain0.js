// CHEMIN: src/js/js-path-sain0.js
// ATTENDU: rien
const express = require('express');
const router = express.Router();

router.get('/path757', requireAuth, async (req, res) => {
  const contenu = fs.readFileSync(path.join('/srv/data', path.basename(req.query.page)));
  res.json({ ok: true });
});
module.exports = router;
