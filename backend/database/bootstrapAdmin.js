const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { config } = require('../utils/config');
const { validatePasswordPolicy } = require('../utils/passwordPolicy');
const { withTransaction, closePool } = require('./pool');

const bootstrapSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  email: z.string().trim().email().max(255),
  password: z.string().min(1)
});

/**
 * Idempotent Super Admin bootstrap script.
 * - Reads credentials strictly from environment variables.
 * - Never prints passwords or hashes.
 * - Never resets or overwrites an existing Super Admin or existing user email.
 */
async function bootstrapAdmin(overrides = {}) {
  const parsed = bootstrapSchema.safeParse({
    fullName: overrides.fullName || config.BOOTSTRAP_ADMIN_NAME,
    email: (overrides.email || config.BOOTSTRAP_ADMIN_EMAIL || '').toLowerCase(),
    password: overrides.password || config.BOOTSTRAP_ADMIN_PASSWORD || ''
  });

  if (!parsed.success) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must be provided via environment variables');
  }

  const { fullName, email, password } = parsed.data;
  if (password.startsWith('CHANGE_ME')) {
    throw new Error('BOOTSTRAP_ADMIN_PASSWORD must be changed from placeholder value');
  }

  const policy = validatePasswordPolicy(password);
  if (!policy.valid) {
    throw new Error(`Bootstrap admin password violates policy: ${policy.errors.join('; ')}`);
  }

  const result = await withTransaction(async (conn) => {
    const [existingAdmins] = await conn.execute(
      `SELECT u.id, u.email
       FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
       WHERE r.role_name = 'Super Admin'
       LIMIT 1`
    );

    if (existingAdmins.length > 0) {
      return { created: false, reason: 'super_admin_already_exists' };
    }

    const [existingEmail] = await conn.execute(
      `SELECT id FROM users WHERE email = ? LIMIT 1`,
      [email]
    );

    if (existingEmail.length > 0) {
      return { created: false, reason: 'email_already_exists' };
    }

    const [superAdminRoles] = await conn.execute(
      `SELECT id FROM roles WHERE role_name = 'Super Admin' LIMIT 1`
    );

    if (superAdminRoles.length === 0) {
      throw new Error('Super Admin role not found. Run database setup/seed first.');
    }

    const roleId = superAdminRoles[0].id;
    const passwordHash = await bcrypt.hash(password, config.BCRYPT_ROUNDS);

    const [insertUser] = await conn.execute(
      `INSERT INTO users (full_name, email, password_hash, department, designation, status, must_change_password)
       VALUES (?, ?, ?, 'Security & IAM', 'Super Administrator', 'Active', 0)`,
      [fullName, email, passwordHash]
    );

    const userId = insertUser.insertId;

    await conn.execute(
      `INSERT INTO user_roles (user_id, role_id, assigned_by)
       VALUES (?, ?, ?)`,
      [userId, roleId, userId]
    );

    await conn.execute(
      `INSERT INTO user_lifecycle_events (user_id, event_type, performed_by, details)
       VALUES (?, 'BOOTSTRAP_SUPER_ADMIN', ?, ?)`,
      [userId, userId, JSON.stringify({ role: 'Super Admin', source: 'bootstrapAdmin.js' })]
    );

    await conn.execute(
      `INSERT INTO audit_logs (actor_user_id, target_user_id, action, description, ip_address, status, metadata)
       VALUES (?, ?, 'ADMIN_BOOTSTRAP', 'Initial Super Admin account provisioned via bootstrap script', '127.0.0.1', 'SUCCESS', ?)`,
      [userId, userId, JSON.stringify({ role: 'Super Admin' })]
    );

    return { created: true, userId };
  });

  if (result.created) {
    console.log(`[ULO] Initial Super Admin created (id=${result.userId}).`);
  } else {
    console.log(`[ULO] Bootstrap skipped (${result.reason}); no existing accounts were modified.`);
  }

  return result;
}

if (require.main === module) {
  bootstrapAdmin()
    .then(async () => {
      await closePool();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[ULO] Admin bootstrap failed:', err.message);
      await closePool();
      process.exit(1);
    });
}

module.exports = {
  bootstrapAdmin
};
