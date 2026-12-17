import { chargerFiche92 } from './service';
router.get('/rapport', requireAuth, async (req, res) => {
  const choix = req.query.ref;
  res.json(await chargerFiche92(choix));
});
