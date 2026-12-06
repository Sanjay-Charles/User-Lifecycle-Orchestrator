const express = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { authRateLimiter } = require('../middleware/rateLimiter');
const authController = require('../controllers/authController');

const router = express.Router();

const loginSchema = z
  .object({
    email: z.string().trim().email().max(255),
    password: z.string().min(1).max(256)
  })
  .strict();

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(256),
    newPassword: z.string().min(1).max(256)
  })
  .strict();

router.post('/login', authRateLimiter, validate({ body: loginSchema }), authController.login);

router.post(
  '/logout',
  authenticate({ allowPasswordChangePending: true }),
  authController.logout
);

router.post(
  '/change-password',
  authRateLimiter,
  authenticate({ allowPasswordChangePending: true }),
  validate({ body: changePasswordSchema }),
  authController.changePassword
);

router.get(
  '/me',
  authenticate({ allowPasswordChangePending: true }),
  authController.me
);

module.exports = router;
