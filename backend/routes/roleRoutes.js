const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const { authenticate, requirePermission, requireAnyPermission } = require('../middleware/auth');
const { paginationQuerySchema } = require('../utils/pagination');
const roleController = require('../controllers/roleController');

const router = express.Router();
router.use(authenticate());

const idParamSchema = z.object({
  id: z.coerce.number().int().positive()
});

const createRoleSchema = z
  .object({
    roleName: z.string().trim().min(2).max(64),
    description: z.string().trim().min(3).max(255),
    permissionIds: z.array(z.coerce.number().int().positive()).default([])
  })
  .strict();

const updateRoleSchema = z
  .object({
    roleName: z.string().trim().min(2).max(64).optional(),
    description: z.string().trim().min(3).max(255).optional()
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided'
  });

const setRolePermissionsSchema = z
  .object({
    permissionIds: z.array(z.coerce.number().int().positive())
  })
  .strict();

router.get(
  '/',
  requireAnyPermission([
    'role.manage',
    'role.assign',
    'permission.manage',
    'lifecycle.onboard',
    'lifecycle.modify',
    'user.read'
  ]),
  validate({ query: paginationQuerySchema }),
  roleController.listRoles
);

router.post(
  '/',
  requirePermission('role.manage'),
  validate({ body: createRoleSchema }),
  roleController.createRole
);

router.put(
  '/:id',
  requirePermission('role.manage'),
  validate({ params: idParamSchema, body: updateRoleSchema }),
  roleController.updateRole
);

router.post(
  '/:id/permissions',
  requirePermission('permission.manage'),
  validate({ params: idParamSchema, body: setRolePermissionsSchema }),
  roleController.setRolePermissions
);

module.exports = router;
