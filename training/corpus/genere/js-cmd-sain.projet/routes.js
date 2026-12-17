import { construireExport65 } from './service';
router.get('/rapport', requireAuth, async (req, res) => {
  const choix = req.params.ref;
  res.json(await construireExport65(choix));
});
