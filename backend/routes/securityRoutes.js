const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');
const securityController = require('../controllers/securityController');

const router = express.Router();
router.use(authenticate());

const idParamSchema = z.object({
  id: z.coerce.number().int().positive()
});

const listAlertsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  severity: z.enum(['Low', 'Medium', 'High', 'Critical']).optional(),
  alertType: z.string().trim().max(64).optional(),
  status: z.enum(['Open', 'Investigating', 'Resolved']).optional()
});

const updateAlertSchema = z
  .object({
    status: z.enum(['Open', 'Investigating', 'Resolved']).optional(),
    investigationNotes: z.string().trim().max(2000).optional()
  })
  .strict()
  .refine((d) => d.status !== undefined || d.investigationNotes !== undefined, {
    message: 'Provide status or investigationNotes to update'
  });

const listEventsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  eventType: z.string().trim().max(64).optional(),
  userId: z.coerce.number().int().positive().optional()
});

router.get(
  '/alerts',
  requirePermission('alert.view'),
  validate({ query: listAlertsQuerySchema }),
  securityController.listAlerts
);

router.patch(
  '/alerts/:id',
  requirePermission('alert.manage'),
  validate({ params: idParamSchema, body: updateAlertSchema }),
  securityController.updateAlert
);

router.get(
  '/events',
  requirePermission('alert.view'),
  validate({ query: listEventsQuerySchema }),
  securityController.listEvents
);

router.post(
  '/dormant-scan',
  requirePermission('alert.manage'),
  securityController.runDormantScan
);

module.exports = router;
