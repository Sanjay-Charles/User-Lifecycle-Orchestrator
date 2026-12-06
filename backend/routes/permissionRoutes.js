const express = require('express');
const validate = require('../middleware/validate');
const { authenticate, requireAnyPermission } = require('../middleware/auth');
const { paginationQuerySchema } = require('../utils/pagination');
const roleController = require('../controllers/roleController');

const router = express.Router();
router.use(authenticate());

router.get(
  '/',
  requireAnyPermission(['permission.manage', 'role.manage']),
  validate({ query: paginationQuerySchema }),
  roleController.listPermissions
);

module.exports = router;
