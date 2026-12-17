const _ = require('lodash');
router.post('/preferences', requireAuth, (req, res) => {
  const choix = _.pick(req.body, ['theme', 'langue']);
  const prefs = { ...DEFAULTS, theme: String(choix.theme || DEFAULTS.theme), langue: String(choix.langue || DEFAULTS.langue) };
  res.json(prefs);
});
