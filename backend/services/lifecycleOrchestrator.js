const bcrypt = require('bcryptjs');
const AppError = require('../utils/AppError');
const { config } = require('../utils/config');
const { sanitizeText } = require('../utils/sanitize');
const { validatePasswordPolicy } = require('../utils/passwordPolicy');
const { getPool, withTransaction } = require('../database/pool');
const {
  PRIVILEGED_ROLES,
  getUserRolesAndPermissions,
  assertNotSelfTarget,
  assertCanAssignRole,
  assertNotLastActiveSuperAdmin
} = require('../security/rbac');
const { recordAuditLog } = require('./auditService');
const { recordPrivilegeEscalationAttempt } = require('./securityMonitor');

/**
 * Coordinates IAM lifecycle workflows (onboarding, role modification, offboarding)
 * inside atomic ACID database transactions.
 */
async function onboardUser({
  actorUserId,
  actorPermissions,
  fullName,
  email,
  temporaryPassword,
  department,
  designation,
  roleId,
  initialStatus = 'Pending',
  ipAddress
}) {
  const cleanName = sanitizeText(fullName);
  const cleanEmail = email.trim().toLowerCase();
  const cleanDept = sanitizeText(department);
  const cleanDesig = sanitizeText(designation);

  const policy = validatePasswordPolicy(temporaryPassword);
  if (!policy.valid) {
    throw new AppError(400, 'WEAK_PASSWORD', policy.errors.join('; '), {
      requirements: policy.errors
    });
  }

  const pool = getPool();

  // Verify target role exists and never allow admin auto-assignment during onboarding
  const [roleRows] = await pool.execute(
    `SELECT id, role_name FROM roles WHERE id = ? LIMIT 1`,
    [roleId]
  );
  if (roleRows.length === 0) {
    throw new AppError(404, 'ROLE_NOT_FOUND', 'Approved onboarding role not found');
  }

  const targetRole = roleRows[0];
  if (PRIVILEGED_ROLES.has(targetRole.role_name)) {
    await recordPrivilegeEscalationAttempt(
      {
        actorUserId,
        reason: `Attempted to assign privileged role '${targetRole.role_name}' during onboarding`,
        ipAddress,
        details: { roleId, roleName: targetRole.role_name, email: cleanEmail }
      },
      pool
    );
    throw new AppError(
      403,
      'ONBOARD_ADMIN_FORBIDDEN',
      'Onboarding cannot grant Administrator or Super Admin roles'
    );
  }

  try {
    await assertCanAssignRole(actorPermissions, roleId, pool);
  } catch (err) {
    if (err.isEscalationAttempt) {
      await recordPrivilegeEscalationAttempt(
        {
          actorUserId,
          reason: err.message,
          ipAddress,
          details: { roleId, roleName: targetRole.role_name }
        },
        pool
      );
    }
    throw err;
  }

  const passwordHash = await bcrypt.hash(temporaryPassword, config.BCRYPT_ROUNDS);

  const created = await withTransaction(async (conn) => {
    const [existing] = await conn.execute(
      `SELECT id FROM users WHERE email = ? LIMIT 1`,
      [cleanEmail]
    );
    if (existing.length > 0) {
      throw new AppError(409, 'EMAIL_EXISTS', 'A user with this email already exists');
    }

    const [userInsert] = await conn.execute(
      `INSERT INTO users
        (full_name, email, password_hash, department, designation, status, must_change_password)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [cleanName, cleanEmail, passwordHash, cleanDept, cleanDesig, initialStatus]
    );

    const newUserId = userInsert.insertId;

    await conn.execute(
      `INSERT INTO user_roles (user_id, role_id, assigned_by)
       VALUES (?, ?, ?)`,
      [newUserId, roleId, actorUserId]
    );

    await conn.execute(
      `INSERT INTO role_history (user_id, old_role_id, new_role_id, changed_by, reason)
       VALUES (?, NULL, ?, ?, ?)`,
      [newUserId, roleId, actorUserId, 'Initial onboarding role assignment']
    );

    await conn.execute(
      `INSERT INTO user_lifecycle_events (user_id, event_type, performed_by, details)
       VALUES (?, 'USER_ONBOARDED', ?, ?)`,
      [
        newUserId,
        actorUserId,
        JSON.stringify({
          department: cleanDept,
          designation: cleanDesig,
          roleId,
          roleName: targetRole.role_name,
          status: initialStatus
        })
      ]
    );

    await recordAuditLog(
      {
        actorUserId,
        targetUserId: newUserId,
        action: 'LIFECYCLE_ONBOARD',
        description: `Onboarded ${cleanEmail} into ${cleanDept} with role '${targetRole.role_name}' (${initialStatus})`,
        ipAddress,
        status: 'SUCCESS',
        metadata: {
          department: cleanDept,
          designation: cleanDesig,
          roleName: targetRole.role_name,
          initialStatus
        }
      },
      conn
    );

    return { newUserId };
  });

  const { roles, permissions } = await getUserRolesAndPermissions(created.newUserId, pool);
  return {
    user: {
      id: created.newUserId,
      fullName: cleanName,
      email: cleanEmail,
      department: cleanDept,
      designation: cleanDesig,
      status: initialStatus,
      mustChangePassword: true,
      roles,
      permissions
    }
  };
}

/**
 * Returns current vs proposed permissions diff so callers can confirm role modification safely.
 */
async function previewRoleModification({ targetUserId, newRoleId }) {
  const pool = getPool();

  const [users] = await pool.execute(
    `SELECT id, full_name, email, department, designation, status FROM users WHERE id = ? LIMIT 1`,
    [targetUserId]
  );
  if (users.length === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Target user not found');
  }

  const [roles] = await pool.execute(
    `SELECT id, role_name, description FROM roles WHERE id = ? LIMIT 1`,
    [newRoleId]
  );
  if (roles.length === 0) {
    throw new AppError(404, 'ROLE_NOT_FOUND', 'Proposed role not found');
  }

  const current = await getUserRolesAndPermissions(targetUserId, pool);
  const [proposedPermRows] = await pool.execute(
    `SELECT p.permission_name
     FROM role_permissions rp
     JOIN permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = ?
     ORDER BY p.permission_name ASC`,
    [newRoleId]
  );

  const currentSet = new Set(current.permissions);
  const proposedPerms = proposedPermRows.map((p) => p.permission_name);
  const proposedSet = new Set(proposedPerms);

  return {
    user: {
      id: users[0].id,
      fullName: users[0].full_name,
      email: users[0].email,
      department: users[0].department,
      designation: users[0].designation,
      status: users[0].status
    },
    currentRoles: current.roles,
    currentPermissions: current.permissions,
    proposedRole: { id: roles[0].id, name: roles[0].role_name, description: roles[0].description },
    proposedPermissions: proposedPerms,
    diff: {
      added: proposedPerms.filter((p) => !currentSet.has(p)),
      removed: current.permissions.filter((p) => !proposedSet.has(p)),
      unchanged: proposedPerms.filter((p) => currentSet.has(p))
    }
  };
}

async function modifyUserRole({
  actorUserId,
  actorPermissions,
  targetUserId,
  newRoleId,
  department,
  designation,
  reason,
  ipAddress
}) {
  assertNotSelfTarget(actorUserId, targetUserId, 'modify roles for');

  const pool = getPool();
  const cleanReason = sanitizeText(reason || 'Role modification via Lifecycle Orchestrator');
  const cleanDept = department !== undefined ? sanitizeText(department) : undefined;
  const cleanDesig = designation !== undefined ? sanitizeText(designation) : undefined;

  const [users] = await pool.execute(
    `SELECT id, full_name, email, department, designation, status FROM users WHERE id = ? LIMIT 1`,
    [targetUserId]
  );
  if (users.length === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Target user not found');
  }
  const targetUser = users[0];
  if (targetUser.status === 'Deactivated') {
    throw new AppError(409, 'USER_DEACTIVATED', 'Cannot modify role of a deactivated user');
  }

  let proposedRole;
  try {
    proposedRole = await assertCanAssignRole(actorPermissions, newRoleId, pool);
  } catch (err) {
    if (err.isEscalationAttempt) {
      await recordPrivilegeEscalationAttempt(
        {
          actorUserId,
          targetUserId,
          reason: err.message,
          ipAddress,
          details: { newRoleId }
        },
        pool
      );
    }
    throw err;
  }

  const current = await getUserRolesAndPermissions(targetUserId, pool);
  const holdsPrivileged = current.roles.some((r) => PRIVILEGED_ROLES.has(r.name));
  if (holdsPrivileged && !actorPermissions.includes('admin.manage')) {
    await recordPrivilegeEscalationAttempt(
      {
        actorUserId,
        targetUserId,
        reason: 'Attempted to modify role of a privileged Administrator/Super Admin without admin.manage',
        ipAddress,
        details: { currentRoles: current.roles.map((r) => r.name), newRoleId }
      },
      pool
    );
    throw new AppError(
      403,
      'PRIVILEGE_ESCALATION_FORBIDDEN',
      'Only a Super Admin can modify roles of an Administrator or Super Admin'
    );
  }

  const isRemovingSuperAdmin =
    current.roles.some((r) => r.name === 'Super Admin') && proposedRole.role_name !== 'Super Admin';
  if (isRemovingSuperAdmin) {
    await assertNotLastActiveSuperAdmin(targetUserId, pool);
  }

  const oldRoleId = current.roles.length > 0 ? current.roles[0].id : null;
  const oldRoleNames = current.roles.map((r) => r.name);

  await withTransaction(async (conn) => {
    const nextDept = cleanDept !== undefined ? cleanDept : targetUser.department;
    const nextDesig = cleanDesig !== undefined ? cleanDesig : targetUser.designation;

    await conn.execute(
      `UPDATE users SET department = ?, designation = ? WHERE id = ?`,
      [nextDept, nextDesig, targetUserId]
    );

    await conn.execute(`DELETE FROM user_roles WHERE user_id = ?`, [targetUserId]);

    await conn.execute(
      `INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (?, ?, ?)`,
      [targetUserId, newRoleId, actorUserId]
    );

    await conn.execute(
      `INSERT INTO role_history (user_id, old_role_id, new_role_id, changed_by, reason)
       VALUES (?, ?, ?, ?, ?)`,
      [targetUserId, oldRoleId, newRoleId, actorUserId, cleanReason]
    );

    await conn.execute(
      `INSERT INTO user_lifecycle_events (user_id, event_type, performed_by, details)
       VALUES (?, 'ROLE_MODIFIED', ?, ?)`,
      [
        targetUserId,
        actorUserId,
        JSON.stringify({
          previousRoles: oldRoleNames,
          newRole: proposedRole.role_name,
          department: nextDept,
          designation: nextDesig,
          reason: cleanReason
        })
      ]
    );

    await recordAuditLog(
      {
        actorUserId,
        targetUserId,
        action: 'LIFECYCLE_MODIFY_ROLE',
        description: `Modified role for ${targetUser.email} from [${oldRoleNames.join(', ') || 'None'}] to '${proposedRole.role_name}'`,
        ipAddress,
        status: 'SUCCESS',
        metadata: {
          previousRoles: oldRoleNames,
          newRole: proposedRole.role_name,
          department: nextDept,
          designation: nextDesig,
          reason: cleanReason
        }
      },
      conn
    );
  });

  const updated = await getUserRolesAndPermissions(targetUserId, pool);
  return {
    user: {
      id: targetUser.id,
      fullName: targetUser.full_name,
      email: targetUser.email,
      department: cleanDept !== undefined ? cleanDept : targetUser.department,
      designation: cleanDesig !== undefined ? cleanDesig : targetUser.designation,
      status: targetUser.status,
      roles: updated.roles,
      permissions: updated.permissions
    }
  };
}

async function offboardUser({ actorUserId, actorPermissions, targetUserId, reason, ipAddress }) {
  assertNotSelfTarget(actorUserId, targetUserId, 'offboard');

  const pool = getPool();
  const cleanReason = sanitizeText(reason);

  const [users] = await pool.execute(
    `SELECT id, full_name, email, department, designation, status FROM users WHERE id = ? LIMIT 1`,
    [targetUserId]
  );
  if (users.length === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'Target user not found');
  }
  const targetUser = users[0];
  if (targetUser.status === 'Deactivated') {
    throw new AppError(409, 'ALREADY_OFFBOARDED', 'User is already offboarded and deactivated');
  }

  const current = await getUserRolesAndPermissions(targetUserId, pool);
  const holdsPrivileged = current.roles.some((r) => PRIVILEGED_ROLES.has(r.name));
  if (holdsPrivileged && !actorPermissions.includes('admin.manage')) {
    await recordPrivilegeEscalationAttempt(
      {
        actorUserId,
        targetUserId,
        reason: 'Attempted to offboard an Administrator or Super Admin without admin.manage',
        ipAddress,
        details: { targetRoles: current.roles.map((r) => r.name) }
      },
      pool
    );
    throw new AppError(
      403,
      'PRIVILEGE_ESCALATION_FORBIDDEN',
      'Only a Super Admin can offboard an Administrator or Super Admin'
    );
  }

  await assertNotLastActiveSuperAdmin(targetUserId, pool);

  let sessionsRevoked = 0;

  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE users
       SET status = 'Deactivated',
           offboarded_at = UTC_TIMESTAMP(3),
           offboarding_reason = ?
       WHERE id = ?`,
      [cleanReason, targetUserId]
    );

    await conn.execute(`DELETE FROM user_roles WHERE user_id = ?`, [targetUserId]);

    for (const role of current.roles) {
      await conn.execute(
        `INSERT INTO role_history (user_id, old_role_id, new_role_id, changed_by, reason)
         VALUES (?, ?, NULL, ?, ?)`,
        [targetUserId, role.id, actorUserId, `Offboarding: ${cleanReason}`]
      );
    }

    const [sessionRes] = await conn.execute(
      `UPDATE user_sessions
       SET revoked_at = UTC_TIMESTAMP(3)
       WHERE user_id = ? AND revoked_at IS NULL`,
      [targetUserId]
    );
    sessionsRevoked = sessionRes.affectedRows || 0;

    await conn.execute(
      `INSERT INTO user_lifecycle_events (user_id, event_type, performed_by, details)
       VALUES (?, 'USER_OFFBOARDED', ?, ?)`,
      [
        targetUserId,
        actorUserId,
        JSON.stringify({
          reason: cleanReason,
          revokedRoles: current.roles.map((r) => r.name),
          revokedPermissionsCount: current.permissions.length,
          sessionsRevoked
        })
      ]
    );

    await recordAuditLog(
      {
        actorUserId,
        targetUserId,
        action: 'LIFECYCLE_OFFBOARD',
        description: `Offboarded ${targetUser.email}: revoked ${current.roles.length} role(s) and ${sessionsRevoked} active session(s)`,
        ipAddress,
        status: 'SUCCESS',
        metadata: {
          reason: cleanReason,
          revokedRoles: current.roles.map((r) => r.name),
          sessionsRevoked
        }
      },
      conn
    );
  });

  return {
    offboarded: true,
    userId: targetUser.id,
    email: targetUser.email,
    status: 'Deactivated',
    revokedRoles: current.roles,
    revokedPermissions: current.permissions,
    sessionsRevoked,
    reason: cleanReason
  };
}

module.exports = {
  onboardUser,
  previewRoleModification,
  modifyUserRole,
  offboardUser
};
