const express = require('express');
const files = require('../services/resume/files');

const buckets = new Map();
let uploads = 0;
function throttle(req, res, next) {
  const now = Date.now();
  for (const [key, item] of buckets) if (item.until <= now) buckets.delete(key);
  const item = buckets.get(req.user.id) || { count: 0, until: now + 60000 };
  buckets.set(req.user.id, item);
  if (++item.count > 6) return res.status(429).json({ message: 'Wait a minute and retry.' });
  next();
}
const documentUpload = [throttle, (req, res, next) => {
  if (!files.configured()) return res.status(503).json({ message: 'Private uploads are disabled.' });
  if (!Object.values(files.types).includes(req.get('content-type'))) {
    return res.status(415).json({ message: 'Only PDF and DOCX are supported.' });
  }
  if (uploads >= 2) return res.status(429).json({ message: 'Parser busy. Retry shortly.' });
  uploads++;
  let freed = false;
  function free() { if (!freed) uploads--; freed = true; }
  res.once('finish', free);
  req.once('aborted', free);
  req.releaseSlot = free;
  next();
}, express.raw({ type: () => true, limit: files.limit, inflate: false })];

function readDocument(handle) {
  return [...documentUpload, async (req, res, next) => {
    try {
      let name;
      try { name = decodeURIComponent(req.get('x-resume-name') || ''); }
      catch { throw new files.ResumeError(400, 'Invalid filename.'); }
      const result = await handle(req, name);
      res.json({ success: true, ...result });
    } catch (error) {
      if (error instanceof files.ResumeError) return res.status(error.status).json({ message: error.message });
      next(error);
    } finally { req.releaseSlot(); }
  }];
}

module.exports = { readDocument, throttle };
