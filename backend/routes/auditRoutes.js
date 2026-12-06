const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');
const auditController = require('../controllers/auditController');

const router = express.Router();
router.use(authenticate());

const listAuditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  action: z.string().trim().max(100).optional(),
  status: z.string().trim().max(32).optional(),
  actorUserId: z.coerce.number().int().positive().optional(),
  targetUserId: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(150).optional()
});

// Read-only append-only audit log access; no PUT/PATCH/DELETE routes exist
router.get(
  '/',
  requirePermission('audit.view'),
  validate({ query: listAuditQuerySchema }),
  auditController.list
);

module.exports = router;
