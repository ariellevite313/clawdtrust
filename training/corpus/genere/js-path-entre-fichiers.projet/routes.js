import { construireExport97 } from './service';
router.get('/rapport', requireAuth, async (req, res) => {
  const choix = req.params.ref;
  res.json(await construireExport97(choix));
});
