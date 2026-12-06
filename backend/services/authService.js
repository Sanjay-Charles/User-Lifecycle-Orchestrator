const bcrypt = require('bcryptjs');
const AppError = require('../utils/AppError');
const { config } = require('../utils/config');
const { validatePasswordPolicy } = require('../utils/passwordPolicy');
const { getPool, withTransaction } = require('../database/pool');
const {
  generateTokenIdentifier,
  parseDurationMs,
  signAccessToken
} = require('../security/jwt');
const { getUserRolesAndPermissions } = require('../security/rbac');
const { recordAuditLog } = require('./auditService');
const {
  evaluateFailedLoginRules,
  evaluateNewIpLogin,
  evaluateDormantActivityOnLogin,
  recordDisabledLoginAttempt
} = require('./securityMonitor');

async function login({ email, password, ipAddress }) {
  const normalizedEmail = email.trim().toLowerCase();
  const pool = getPool();

  const [users] = await pool.execute(
    `SELECT id, full_name, email, password_hash, department, designation,
            status, failed_login_attempts, locked_until, must_change_password, last_login
     FROM users
     WHERE email = ?
     LIMIT 1`,
    [normalizedEmail]
  );

  if (users.length === 0) {
    await pool.execute(
      `INSERT INTO login_events (user_id, email_attempted, ip_address, event_type, success)
       VALUES (NULL, ?, ?, 'LOGIN_FAILED_UNKNOWN_EMAIL', 0)`,
      [normalizedEmail, ipAddress]
    );
    await evaluateFailedLoginRules(
      { userId: null, emailAttempted: normalizedEmail, ipAddress, accountJustLocked: false },
      pool
    );
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  let user = users[0];

  // Auto-unlock if temporary lockout window has elapsed
  if (user.status === 'Locked' && user.locked_until) {
    if (new Date(user.locked_until).getTime() <= Date.now()) {
      await pool.execute(
        `UPDATE users
         SET status = 'Active', failed_login_attempts = 0, locked_until = NULL
         WHERE id = ?`,
        [user.id]
      );
      user = { ...user, status: 'Active', failed_login_attempts: 0, locked_until: null };
    }
  }

  if (user.status !== 'Active') {
    const eventType = user.status === 'Locked' ? 'LOGIN_BLOCKED_LOCKED' : 'LOGIN_BLOCKED_STATUS';
    await pool.execute(
      `INSERT INTO login_events (user_id, email_attempted, ip_address, event_type, success)
       VALUES (?, ?, ?, ?, 0)`,
      [user.id, normalizedEmail, ipAddress, eventType]
    );
    await recordDisabledLoginAttempt(
      { userId: user.id, emailAttempted: normalizedEmail, status: user.status, ipAddress },
      pool
    );
    await recordAuditLog(
      {
        actorUserId: user.id,
        targetUserId: user.id,
        action: 'AUTH_LOGIN_BLOCKED',
        description: `Blocked login attempt for account with status '${user.status}'`,
        ipAddress,
        status: 'DENIED',
        metadata: { accountStatus: user.status }
      },
      pool
    );
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const passwordValid = await bcrypt.compare(password, user.password_hash);
  if (!passwordValid) {
    const nextAttempts = Number(user.failed_login_attempts || 0) + 1;
    const shouldLock = nextAttempts >= config.MAX_FAILED_LOGINS;
    const lockedUntil = shouldLock
      ? new Date(Date.now() + config.LOCKOUT_DURATION_MINUTES * 60 * 1000)
      : null;

    await withTransaction(async (conn) => {
      await conn.execute(
        `UPDATE users
         SET failed_login_attempts = ?,
             status = ?,
             locked_until = ?
         WHERE id = ?`,
        [nextAttempts, shouldLock ? 'Locked' : 'Active', lockedUntil, user.id]
      );

      if (shouldLock) {
        await conn.execute(
          `UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP(3)
           WHERE user_id = ? AND revoked_at IS NULL`,
          [user.id]
        );
      }

      await conn.execute(
        `INSERT INTO login_events (user_id, email_attempted, ip_address, event_type, success)
         VALUES (?, ?, ?, 'LOGIN_FAILED_BAD_PASSWORD', 0)`,
        [user.id, normalizedEmail, ipAddress]
      );

      await evaluateFailedLoginRules(
        {
          userId: user.id,
          emailAttempted: normalizedEmail,
          ipAddress,
          accountJustLocked: shouldLock
        },
        conn
      );

      await recordAuditLog(
        {
          actorUserId: user.id,
          targetUserId: user.id,
          action: shouldLock ? 'AUTH_ACCOUNT_LOCKED' : 'AUTH_LOGIN_FAILED',
          description: shouldLock
            ? `Account locked after ${nextAttempts} failed login attempts`
            : `Failed login attempt (${nextAttempts}/${config.MAX_FAILED_LOGINS})`,
          ipAddress,
          status: 'FAILED',
          metadata: { attempts: nextAttempts, locked: shouldLock }
        },
        conn
      );
    });

    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  // Successful credential verification
  const tokenIdentifier = generateTokenIdentifier();
  const expiresAt = new Date(Date.now() + parseDurationMs(config.JWT_EXPIRES_IN));

  await withTransaction(async (conn) => {
    await evaluateNewIpLogin({ userId: user.id, ipAddress }, conn);
    await evaluateDormantActivityOnLogin(
      { userId: user.id, previousLastLogin: user.last_login, ipAddress },
      conn
    );

    await conn.execute(
      `UPDATE users
       SET failed_login_attempts = 0,
           locked_until = NULL,
           last_login = UTC_TIMESTAMP(3)
       WHERE id = ?`,
      [user.id]
    );

    await conn.execute(
      `INSERT INTO user_sessions (user_id, token_identifier, expires_at)
       VALUES (?, ?, ?)`,
      [user.id, tokenIdentifier, expiresAt]
    );

    await conn.execute(
      `INSERT INTO login_events (user_id, email_attempted, ip_address, event_type, success)
       VALUES (?, ?, ?, 'LOGIN_SUCCESS', 1)`,
      [user.id, normalizedEmail, ipAddress]
    );

    await recordAuditLog(
      {
        actorUserId: user.id,
        targetUserId: user.id,
        action: 'AUTH_LOGIN',
        description: 'User authenticated successfully',
        ipAddress,
        status: 'SUCCESS',
        metadata: { mustChangePassword: Boolean(user.must_change_password) }
      },
      conn
    );
  });

  const { roles, permissions } = await getUserRolesAndPermissions(user.id, pool);
  const token = signAccessToken({ userId: user.id, tokenIdentifier });

  return {
    token,
    expiresAt: expiresAt.toISOString(),
    user: {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      department: user.department,
      designation: user.designation,
      status: user.status,
      mustChangePassword: Boolean(user.must_change_password),
      roles,
      permissions
    }
  };
}

async function logout({ userId, sessionId, ipAddress }) {
  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE user_sessions
       SET revoked_at = UTC_TIMESTAMP(3)
       WHERE id = ? AND user_id = ? AND revoked_at IS NULL`,
      [sessionId, userId]
    );

    await recordAuditLog(
      {
        actorUserId: userId,
        targetUserId: userId,
        action: 'AUTH_LOGOUT',
        description: 'User logged out and session revoked',
        ipAddress,
        status: 'SUCCESS'
      },
      conn
    );
  });
}

async function changePassword({ userId, currentPassword, newPassword, ipAddress }) {
  const policy = validatePasswordPolicy(newPassword);
  if (!policy.valid) {
    throw new AppError(400, 'WEAK_PASSWORD', policy.errors.join('; '), {
      requirements: policy.errors
    });
  }

  if (currentPassword === newPassword) {
    throw new AppError(400, 'PASSWORD_REUSE_FORBIDDEN', 'New password must differ from current password');
  }

  const pool = getPool();
  const [users] = await pool.execute(
    `SELECT id, password_hash FROM users WHERE id = ? LIMIT 1`,
    [userId]
  );

  if (users.length === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const matches = await bcrypt.compare(currentPassword, users[0].password_hash);
  if (!matches) {
    await recordAuditLog(
      {
        actorUserId: userId,
        targetUserId: userId,
        action: 'AUTH_PASSWORD_CHANGE_FAILED',
        description: 'Password change rejected due to incorrect current password',
        ipAddress,
        status: 'FAILED'
      },
      pool
    );
    throw new AppError(401, 'INVALID_CURRENT_PASSWORD', 'Current password is incorrect');
  }

  const newHash = await bcrypt.hash(newPassword, config.BCRYPT_ROUNDS);

  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE users
       SET password_hash = ?, must_change_password = 0
       WHERE id = ?`,
      [newHash, userId]
    );

    // Immediately revoke all existing sessions on password change
    await conn.execute(
      `UPDATE user_sessions
       SET revoked_at = UTC_TIMESTAMP(3)
       WHERE user_id = ? AND revoked_at IS NULL`,
      [userId]
    );

    await conn.execute(
      `INSERT INTO user_lifecycle_events (user_id, event_type, performed_by, details)
       VALUES (?, 'PASSWORD_CHANGED', ?, ?)`,
      [userId, userId, JSON.stringify({ sessionsRevoked: true })]
    );

    await recordAuditLog(
      {
        actorUserId: userId,
        targetUserId: userId,
        action: 'AUTH_PASSWORD_CHANGED',
        description: 'Password updated and all active sessions revoked',
        ipAddress,
        status: 'SUCCESS'
      },
      conn
    );
  });
}

module.exports = {
  login,
  logout,
  changePassword
};
