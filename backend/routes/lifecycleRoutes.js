const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');
const lifecycleController = require('../controllers/lifecycleController');

const router = express.Router();
router.use(authenticate());

const onboardSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150),
    email: z.string().trim().email().max(255),
    temporaryPassword: z.string().min(1).max(256),
    department: z.string().trim().min(2).max(100),
    designation: z.string().trim().min(2).max(100),
    roleId: z.coerce.number().int().positive(),
    initialStatus: z.enum(['Active', 'Pending']).default('Pending')
  })
  .strict();

const previewRoleSchema = z
  .object({
    userId: z.coerce.number().int().positive(),
    newRoleId: z.coerce.number().int().positive()
  })
  .strict();

const modifyRoleSchema = z
  .object({
    userId: z.coerce.number().int().positive(),
    newRoleId: z.coerce.number().int().positive(),
    department: z.string().trim().min(2).max(100).optional(),
    designation: z.string().trim().min(2).max(100).optional(),
    reason: z.string().trim().min(3).max(500)
  })
  .strict();

const offboardSchema = z
  .object({
    userId: z.coerce.number().int().positive(),
    reason: z.string().trim().min(3).max(500)
  })
  .strict();

router.post(
  '/onboard',
  requirePermission('lifecycle.onboard'),
  validate({ body: onboardSchema }),
  lifecycleController.onboard
);

router.get(
  '/modify-role/preview',
  requirePermission('lifecycle.modify'),
  validate({ query: previewRoleSchema }),
  lifecycleController.previewRoleChange
);

router.post(
  '/modify-role',
  requirePermission('lifecycle.modify'),
  validate({ body: modifyRoleSchema }),
  lifecycleController.modifyRole
);

router.post(
  '/offboard',
  requirePermission('lifecycle.offboard'),
  validate({ body: offboardSchema }),
  lifecycleController.offboard
);

module.exports = router;
