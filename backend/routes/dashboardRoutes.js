const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const { authenticate, requireAnyPermission } = require('../middleware/auth');
const dashboardController = require('../controllers/dashboardController');

const router = express.Router();
router.use(authenticate());

const recentQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(15)
});

router.get(
  '/stats',
  requireAnyPermission(['user.read', 'alert.view', 'audit.view', 'report.view', 'profile.read']),
  dashboardController.stats
);

router.get(
  '/recent-activity',
  requireAnyPermission(['user.read', 'alert.view', 'audit.view', 'report.view', 'profile.read']),
  validate({ query: recentQuerySchema }),
  dashboardController.recentActivity
);

module.exports = router;
