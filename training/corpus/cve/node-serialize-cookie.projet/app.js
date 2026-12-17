const serialize = require('node-serialize');
app.get('/profil', requireAuth, (req, res) => {
  const profil = serialize.unserialize(Buffer.from(req.cookies.profil, 'base64').toString()); // VULN:deser
  res.send('Bonjour ' + escapeHtml(profil.nom));
});
