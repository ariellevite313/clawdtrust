const _ = require('lodash');
router.post('/preferences', requireAuth, (req, res) => {
  const prefs = _.defaultsDeep({}, req.body, DEFAULTS); // VULN:logique
  res.json(prefs);
});
