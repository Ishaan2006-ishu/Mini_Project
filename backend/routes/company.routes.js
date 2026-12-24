const express = require('express');
const router = express.Router();

const protect = require('../middleware/auth.middleware');
const { getCompanies, goal, publish } = require('../controllers/company.controller');

router.get('/companies', protect, getCompanies);
router.get('/companies/:slug', protect, getCompanies);
router.post('/goals', protect, goal);
router.patch('/goals', protect, goal);
router.patch('/admin/companies/:slug', protect, protect.requireRole('admin'), publish);

module.exports = router;
