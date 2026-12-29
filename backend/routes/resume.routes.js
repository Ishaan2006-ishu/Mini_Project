const express = require('express');
const protect = require('../middleware/auth.middleware');
const files = require('../services/resume/files');
const assets = require('../services/resume/assets');
const analysis = require('../services/resume/analysis');
const { CreditError } = require('../services/credits');
const router = express.Router();
router.use(protect);
router.use(express.json({ limit: '320kb', inflate: false }));

const { readDocument, throttle } = require('../middleware/documentUpload');
function endpoint(handler) {
  return async (req, res) => {
    try {
      const data = await handler(req, res);
      if (!res.headersSent) res.json({ success: true, ...data });
    } catch (error) {
      if (error instanceof files.ResumeError || error instanceof CreditError) {
        return res.status(error.status).json({ message: error.message });
      }
      res.status(503).json({ message: 'Resume service unavailable. Refresh before retrying.' });
    }
  };
}

router.get('/', endpoint(req => assets.list(req.user)));
router.post('/', ...readDocument(async (req,name) => ({
  resume: await assets.upload(req.user.id, req.body, name, req.get('content-type'),
    req.get('x-retain-original') === 'true')
})));

router.get('/:id', endpoint(async (req, res) => {
  const { id } = req.params;
  if (req.query.download === '1') {
    const { bytes, format } = await assets.download(req.user.id, id);
    res.set({ 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment; filename="resume.' + format + '"',
      'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" });
    return res.send(bytes);
  }
  return { resume: assets.view(await assets.load(req.user.id, id)),
    context: String(req.user.selectedResume) === id ? await assets.context(req.user) : null };
}));
router.patch('/:id', endpoint(async req => {
  await analysis.recover(req.user.id, req.params.id);
  return assets.edit(req.user.id, req.params.id, req.body);
}));
router.delete('/:id', endpoint(async req => {
  await analysis.recover(req.user.id, req.params.id);
  return assets.remove(req.user.id, req.params.id, req.body?.revision);
}));
router.post('/:id/analyze', throttle, endpoint(async req => {
  await analysis.recover(req.user.id, req.params.id);
  return { resume: await analysis.analyze(req.user.id, req.params.id, req.body) };
}));
module.exports = router;
