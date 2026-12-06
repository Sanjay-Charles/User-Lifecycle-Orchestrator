const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const { authenticate, requirePermission } = require('../middleware/auth');
const userController = require('../controllers/userController');

const router = express.Router();
router.use(authenticate());

const idParamSchema = z.object({
  id: z.coerce.number().int().positive()
});

const roleRemovalParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  roleId: z.coerce.number().int().positive()
});

const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(150).optional(),
  status: z.enum(['Active', 'Pending', 'Inactive', 'Deactivated', 'Locked']).optional(),
  department: z.string().trim().max(100).optional()
});

const createUserSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150),
    email: z.string().trim().email().max(255),
    password: z.string().min(1).max(256),
    department: z.string().trim().min(2).max(100),
    designation: z.string().trim().min(2).max(100),
    status: z.enum(['Active', 'Pending']).default('Active'),
    roleId: z.coerce.number().int().positive().optional()
  })
  .strict();

const updateUserSchema = z
  .object({
    fullName: z.string().trim().min(2).max(150).optional(),
    department: z.string().trim().min(2).max(100).optional(),
    designation: z.string().trim().min(2).max(100).optional()
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update'
  });

const updateStatusSchema = z
  .object({
    status: z.enum(['Active', 'Pending', 'Inactive', 'Deactivated', 'Locked']),
    reason: z.string().trim().min(3).max(500).optional()
  })
  .strict();

const assignRoleSchema = z
  .object({
    roleId: z.coerce.number().int().positive(),
    reason: z.string().trim().min(3).max(500).optional()
  })
  .strict();

router.get(
  '/',
  requirePermission('user.read'),
  validate({ query: listUsersQuerySchema }),
  userController.list
);

router.post(
  '/',
  requirePermission('user.create'),
  validate({ body: createUserSchema }),
  userController.create
);

router.get(
  '/:id',
  requirePermission('user.read'),
  validate({ params: idParamSchema }),
  userController.getById
);

router.put(
  '/:id',
  requirePermission('user.update'),
  validate({ params: idParamSchema, body: updateUserSchema }),
  userController.update
);

router.patch(
  '/:id/status',
  requirePermission('user.update'),
  validate({ params: idParamSchema, body: updateStatusSchema }),
  userController.updateStatus
);

router.get(
  '/:id/history',
  requirePermission('user.read'),
  validate({ params: idParamSchema }),
  userController.history
);

router.post(
  '/:id/roles',
  requirePermission('role.assign'),
  validate({ params: idParamSchema, body: assignRoleSchema }),
  userController.assignRole
);

router.delete(
  '/:id/roles/:roleId',
  requirePermission('role.assign'),
  validate({ params: roleRemovalParamsSchema }),
  userController.removeRole
);

module.exports = router;
