const AppError = require('../utils/AppError');
const { getPool } = require('../database/pool');

const PRIVILEGED_ROLES = new Set(['Super Admin', 'Administrator']);

/**
 * Loads live roles and effective permissions for a user directly from MySQL.
 */
async function getUserRolesAndPermissions(userId, executor = getPool()) {
  const [roleRows] = await executor.execute(
    `SELECT r.id, r.role_name
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = ?
     ORDER BY r.id ASC`,
    [userId]
  );

  const [permRows] = await executor.execute(
    `SELECT DISTINCT p.permission_name
     FROM user_roles ur
     JOIN role_permissions rp ON rp.role_id = ur.role_id
     JOIN permissions p ON p.id = rp.permission_id
     WHERE ur.user_id = ?
     ORDER BY p.permission_name ASC`,
    [userId]
  );

  return {
    roles: roleRows.map((r) => ({ id: r.id, name: r.role_name })),
    permissions: permRows.map((p) => p.permission_name)
  };
}

/**
 * Ensures an actor cannot self-promote, self-modify roles, or self-offboard.
 */
function assertNotSelfTarget(actorUserId, targetUserId, actionLabel = 'perform this action on') {
  if (Number(actorUserId) === Number(targetUserId)) {
    throw new AppError(403, 'SELF_ACTION_FORBIDDEN', `You cannot ${actionLabel} your own account`);
  }
}

/**
 * Enforces privilege hierarchy:
 * - Only Super Admin (holding 'admin.manage') may assign, modify, or revoke Super Admin or Administrator roles.
 * - An actor cannot grant a role whose permissions exceed the actor's own effective permissions.
 */
async function assertCanAssignRole(actorPermissions, targetRoleId, executor = getPool()) {
  const [roles] = await executor.execute(
    `SELECT id, role_name FROM roles WHERE id = ? LIMIT 1`,
    [targetRoleId]
  );
  if (roles.length === 0) {
    throw new AppError(404, 'ROLE_NOT_FOUND', 'Target role does not exist');
  }

  const targetRole = roles[0];
  const actorPermSet = new Set(actorPermissions);

  if (PRIVILEGED_ROLES.has(targetRole.role_name) && !actorPermSet.has('admin.manage')) {
    const err = new AppError(
      403,
      'PRIVILEGE_ESCALATION_FORBIDDEN',
      `Only a Super Admin may assign or manage the '${targetRole.role_name}' role`
    );
    err.isEscalationAttempt = true;
    throw err;
  }

  const [rolePerms] = await executor.execute(
    `SELECT p.permission_name
     FROM role_permissions rp
     JOIN permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = ?`,
    [targetRoleId]
  );

  const missingPerms = rolePerms
    .map((p) => p.permission_name)
    .filter((perm) => !actorPermSet.has(perm));

  if (missingPerms.length > 0) {
    const err = new AppError(
      403,
      'PRIVILEGE_ESCALATION_FORBIDDEN',
      'You cannot assign a role containing permissions you do not hold',
      { missingPermissions: missingPerms }
    );
    err.isEscalationAttempt = true;
    throw err;
  }

  return targetRole;
}

/**
 * Ensures an actor cannot grant permissions to a role that the actor does not personally hold.
 */
async function assertActorHoldsPermissions(actorPermissions, permissionIds, executor = getPool()) {
  if (!Array.isArray(permissionIds) || permissionIds.length === 0) {
    return [];
  }
  const placeholders = permissionIds.map(() => '?').join(',');
  const [rows] = await executor.execute(
    `SELECT id, permission_name FROM permissions WHERE id IN (${placeholders})`,
    permissionIds
  );

  if (rows.length !== new Set(permissionIds.map(Number)).size) {
    throw new AppError(400, 'INVALID_PERMISSION', 'One or more permission IDs do not exist');
  }

  const actorSet = new Set(actorPermissions);
  const lacking = rows.filter((r) => !actorSet.has(r.permission_name)).map((r) => r.permission_name);
  if (lacking.length > 0) {
    const err = new AppError(
      403,
      'PRIVILEGE_ESCALATION_FORBIDDEN',
      'You cannot grant permissions that you do not hold',
      { missingPermissions: lacking }
    );
    err.isEscalationAttempt = true;
    throw err;
  }

  return rows;
}

/**
 * Prevents deactivating, offboarding, or demoting the last active Super Admin.
 */
async function assertNotLastActiveSuperAdmin(targetUserId, executor = getPool()) {
  const [targetSuperRole] = await executor.execute(
    `SELECT ur.id
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = ? AND r.role_name = 'Super Admin'
     LIMIT 1`,
    [targetUserId]
  );

  if (targetSuperRole.length === 0) {
    return;
  }

  const [otherActiveSupers] = await executor.execute(
    `SELECT COUNT(DISTINCT u.id) AS active_count
     FROM users u
     JOIN user_roles ur ON ur.user_id = u.id
     JOIN roles r ON r.id = ur.role_id
     WHERE r.role_name = 'Super Admin'
       AND u.status = 'Active'
       AND u.id <> ?`,
    [targetUserId]
  );

  if ((otherActiveSupers[0]?.active_count || 0) === 0) {
    throw new AppError(
      409,
      'LAST_SUPER_ADMIN_PROTECTED',
      'The last active Super Admin cannot be deactivated, offboarded, or demoted'
    );
  }
}

module.exports = {
  PRIVILEGED_ROLES,
  getUserRolesAndPermissions,
  assertNotSelfTarget,
  assertCanAssignRole,
  assertActorHoldsPermissions,
  assertNotLastActiveSuperAdmin
};
