const AppError = require('../utils/AppError');
const { getClientIp } = require('../utils/sanitize');
const { verifyAccessToken } = require('../security/jwt');
const { getUserRolesAndPermissions } = require('../security/rbac');
const { getPool } = require('../database/pool');
const { recordRestrictedAccessAttempt } = require('../services/securityMonitor');

/**
 * Authenticates the caller on EVERY request:
 * 1. Verifies JWT signature & expiry.
 * 2. Verifies server-side user_sessions row exists, is not revoked, and is not expired.
 * 3. Verifies user account status is 'Active'.
 * 4. Loads live roles & effective permissions from DB so role changes apply immediately.
 * 5. Enforces must_change_password unless allowPasswordChangePending is set.
 */
function authenticate({ allowPasswordChangePending = false } = {}) {
  return async (req, _res, next) => {
    try {
      const authHeader = req.headers.authorization || '';
      if (!authHeader.startsWith('Bearer ')) {
        return next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required'));
      }

      const token = authHeader.slice(7).trim();
      if (!token) {
        return next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required'));
      }

      const payload = verifyAccessToken(token);
      const userId = Number(payload.sub);
      const tokenIdentifier = payload.jti;

      if (!userId || !tokenIdentifier) {
        return next(new AppError(401, 'UNAUTHORIZED', 'Invalid authentication token'));
      }

      const pool = getPool();
      const [sessionRows] = await pool.execute(
        `SELECT
           s.id AS session_id,
           s.token_identifier,
           s.expires_at,
           s.revoked_at,
           u.id AS user_id,
           u.full_name,
           u.email,
           u.department,
           u.designation,
           u.status,
           u.must_change_password,
           u.last_login
         FROM user_sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_identifier = ? AND s.user_id = ?
         LIMIT 1`,
        [tokenIdentifier, userId]
      );

      if (sessionRows.length === 0) {
        return next(new AppError(401, 'SESSION_INVALID', 'Session not found or invalid'));
      }

      const session = sessionRows[0];
      if (session.revoked_at !== null) {
        return next(new AppError(401, 'SESSION_REVOKED', 'Session has been revoked'));
      }

      if (new Date(session.expires_at).getTime() <= Date.now()) {
        return next(new AppError(401, 'SESSION_EXPIRED', 'Session has expired'));
      }

      if (session.status !== 'Active') {
        return next(
          new AppError(403, 'ACCOUNT_INACTIVE', 'Account is not active and cannot access resources')
        );
      }

      if (session.must_change_password === 1 && !allowPasswordChangePending) {
        return next(
          new AppError(
            403,
            'PASSWORD_CHANGE_REQUIRED',
            'Password change is required before accessing this resource'
          )
        );
      }

      const { roles, permissions } = await getUserRolesAndPermissions(userId, pool);

      req.user = {
        id: session.user_id,
        fullName: session.full_name,
        email: session.email,
        department: session.department,
        designation: session.designation,
        status: session.status,
        mustChangePassword: Boolean(session.must_change_password),
        lastLogin: session.last_login,
        roles,
        permissions,
        sessionId: session.session_id,
        tokenIdentifier: session.token_identifier
      };
      req.ipAddress = getClientIp(req);

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

/**
 * Enforces a single permission on a route and logs any denied 403 attempt as a security event & alert.
 */
function requirePermission(permissionName) {
  return requireAnyPermission([permissionName]);
}

function requireAnyPermission(permissionNames) {
  return async (req, _res, next) => {
    try {
      if (!req.user) {
        return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required'));
      }

      const hasAny = permissionNames.some((perm) => req.user.permissions.includes(perm));
      if (!hasAny) {
        await recordRestrictedAccessAttempt({
          userId: req.user.id,
          requiredPermission: permissionNames.join(' | '),
          method: req.method,
          path: req.originalUrl || req.path,
          ipAddress: req.ipAddress || getClientIp(req)
        }).catch(() => {});

        return next(
          new AppError(
            403,
            'FORBIDDEN',
            'You do not have permission to perform this action'
          )
        );
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = {
  authenticate,
  requirePermission,
  requireAnyPermission
};
