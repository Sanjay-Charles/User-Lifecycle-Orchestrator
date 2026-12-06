const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');
const reportController = require('../controllers/reportController');

const router = express.Router();
router.use(authenticate());

const reportQuerySchema = z.object({
  format: z.enum(['json', 'csv']).default('json')
});

router.get(
  '/users',
  requirePermission('report.view'),
  validate({ query: reportQuerySchema }),
  reportController.usersReport
);

router.get(
  '/security',
  requirePermission('report.view'),
  validate({ query: reportQuerySchema }),
  reportController.securityReport
);

router.get(
  '/lifecycle',
  requirePermission('report.view'),
  validate({ query: reportQuerySchema }),
  reportController.lifecycleReport
);

module.exports = router;
