const bcrypt = require('bcryptjs');
const AppError = require('../utils/AppError');
const { config } = require('../utils/config');
const { sanitizeText } = require('../utils/sanitize');
const { validatePasswordPolicy } = require('../utils/passwordPolicy');
const { getPagination, buildPaginatedResponse } = require('../utils/pagination');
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

const USER_PUBLIC_COLUMNS = `
  id, full_name, email, department, designation, status,
  created_at, updated_at, last_login, failed_login_attempts,
  locked_until, must_change_password, offboarded_at, offboarding_reason
`;

function formatUserRow(row, roles = [], permissions = []) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    department: row.department,
    designation: row.designation,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLogin: row.last_login,
    failedLoginAttempts: row.failed_login_attempts,
    lockedUntil: row.locked_until,
    mustChangePassword: Boolean(row.must_change_password),
    offboardedAt: row.offboarded_at,
    offboardingReason: row.offboarding_reason,
    roles,
    permissions
  };
}

async function listUsers({ page, limit, search, status, department }) {
  const pool = getPool();
  const pag = getPagination({ page, limit });
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push(`(u.full_name LIKE ? OR u.email LIKE ? OR u.designation LIKE ?)`);
    const like = `%${sanitizeText(search)}%`;
    params.push(like, like, like);
  }
  if (status) {
    conditions.push(`u.status = ?`);
    params.push(status);
  }
  if (department) {
    conditions.push(`u.department = ?`);
    params.push(sanitizeText(department));
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total FROM users u ${whereClause}`,
    params
  );
  const total = Number(countRows[0]?.total || 0);

  const [rows] = await pool.execute(
    `SELECT ${USER_PUBLIC_COLUMNS}
     FROM users u
     ${whereClause}
     ORDER BY u.created_at DESC, u.id DESC
     LIMIT ${pag.limit} OFFSET ${pag.offset}`,
    params
  );

  const items = await Promise.all(
    rows.map(async (row) => {
      const { roles, permissions } = await getUserRolesAndPermissions(row.id, pool);
      return formatUserRow(row, roles, permissions);
    })
  );

  return buildPaginatedResponse(items, total, pag);
}

async function getUserById(userId) {
  const pool = getPool();
  const [rows] = await pool.execute(
    `SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE id = ? LIMIT 1`,
    [userId]
  );
  if (rows.length === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }
  const { roles, permissions } = await getUserRolesAndPermissions(userId, pool);
  return formatUserRow(rows[0], roles, permissions);
}

async function createUser({
  actorUserId,
  actorPermissions,
  fullName,
  email,
  password,
  department,
  designation,
  status = 'Active',
  roleId,
  ipAddress
}) {
  const cleanName = sanitizeText(fullName);
  const cleanEmail = email.trim().toLowerCase();
  const cleanDept = sanitizeText(department);
  const cleanDesig = sanitizeText(designation);

  const policy = validatePasswordPolicy(password);
  if (!policy.valid) {
    throw new AppError(400, 'WEAK_PASSWORD', policy.errors.join('; '), {
      requirements: policy.errors
    });
  }

  const pool = getPool();
  let assignedRole = null;
  if (roleId !== undefined && roleId !== null) {
    try {
      assignedRole = await assertCanAssignRole(actorPermissions, roleId, pool);
    } catch (err) {
      if (err.isEscalationAttempt) {
        await recordPrivilegeEscalationAttempt(
          {
            actorUserId,
            reason: err.message,
            ipAddress,
            details: { roleId, email: cleanEmail }
          },
          pool
        );
      }
      throw err;
    }
  }

  const passwordHash = await bcrypt.hash(password, config.BCRYPT_ROUNDS);

  const newUserId = await withTransaction(async (conn) => {
    const [existing] = await conn.execute(
      `SELECT id FROM users WHERE email = ? LIMIT 1`,
      [cleanEmail]
    );
    if (existing.length > 0) {
      throw new AppError(409, 'EMAIL_EXISTS', 'A user with this email already exists');
    }

    const [insertRes] = await conn.execute(
      `INSERT INTO users
        (full_name, email, password_hash, department, designation, status, must_change_password)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [cleanName, cleanEmail, passwordHash, cleanDept, cleanDesig, status]
    );

    const createdId = insertRes.insertId;

    if (assignedRole) {
      await conn.execute(
        `INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (?, ?, ?)`,
        [createdId, assignedRole.id, actorUserId]
      );
      await conn.execute(
        `INSERT INTO role_history (user_id, old_role_id, new_role_id, changed_by, reason)
         VALUES (?, NULL, ?, ?, 'Initial role assignment on user creation')`,
        [createdId, assignedRole.id, actorUserId]
      );
    }

    await conn.execute(
      `INSERT INTO user_lifecycle_events (user_id, event_type, performed_by, details)
       VALUES (?, 'USER_CREATED', ?, ?)`,
      [
        createdId,
        actorUserId,
        JSON.stringify({
          department: cleanDept,
          designation: cleanDesig,
          status,
          role: assignedRole ? assignedRole.role_name : null
        })
      ]
    );

    await recordAuditLog(
      {
        actorUserId,
        targetUserId: createdId,
        action: 'USER_CREATED',
        description: `Created user ${cleanEmail} (${status})`,
        ipAddress,
        status: 'SUCCESS',
        metadata: {
          department: cleanDept,
          designation: cleanDesig,
          role: assignedRole ? assignedRole.role_name : null
        }
      },
      conn
    );

    return createdId;
  });

  return getUserById(newUserId);
}

async function updateUser({
  actorUserId,
  actorPermissions,
  targetUserId,
  fullName,
  department,
  designation,
  ipAddress
}) {
  const pool = getPool();
  const [rows] = await pool.execute(
    `SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE id = ? LIMIT 1`,
    [targetUserId]
  );
  if (rows.length === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const targetRoles = await getUserRolesAndPermissions(targetUserId, pool);
  const holdsPrivileged = targetRoles.roles.some((r) => PRIVILEGED_ROLES.has(r.name));
  if (
    holdsPrivileged &&
    Number(actorUserId) !== Number(targetUserId) &&
    !actorPermissions.includes('admin.manage')
  ) {
    throw new AppError(
      403,
      'PRIVILEGE_ESCALATION_FORBIDDEN',
      'Only a Super Admin can update an Administrator or Super Admin profile'
    );
  }

  const nextFullName = fullName !== undefined ? sanitizeText(fullName) : rows[0].full_name;
  const nextDept = department !== undefined ? sanitizeText(department) : rows[0].department;
  const nextDesig = designation !== undefined ? sanitizeText(designation) : rows[0].designation;

  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE users SET full_name = ?, department = ?, designation = ? WHERE id = ?`,
      [nextFullName, nextDept, nextDesig, targetUserId]
    );

    await conn.execute(
      `INSERT INTO user_lifecycle_events (user_id, event_type, performed_by, details)
       VALUES (?, 'USER_UPDATED', ?, ?)`,
      [
        targetUserId,
        actorUserId,
        JSON.stringify({ fullName: nextFullName, department: nextDept, designation: nextDesig })
      ]
    );

    await recordAuditLog(
      {
        actorUserId,
        targetUserId,
        action: 'USER_UPDATED',
        description: `Updated profile details for ${rows[0].email}`,
        ipAddress,
        status: 'SUCCESS',
        metadata: { department: nextDept, designation: nextDesig }
      },
      conn
    );
  });

  return getUserById(targetUserId);
}

async function updateUserStatus({
  actorUserId,
  actorPermissions,
  targetUserId,
  status,
  reason,
  ipAddress
}) {
  if (status !== 'Active') {
    assertNotSelfTarget(actorUserId, targetUserId, 'deactivate or disable');
  }

  const pool = getPool();
  const [rows] = await pool.execute(
    `SELECT id, email, status FROM users WHERE id = ? LIMIT 1`,
    [targetUserId]
  );
  if (rows.length === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const targetRoles = await getUserRolesAndPermissions(targetUserId, pool);
  const holdsPrivileged = targetRoles.roles.some((r) => PRIVILEGED_ROLES.has(r.name));
  if (holdsPrivileged && !actorPermissions.includes('admin.manage')) {
    await recordPrivilegeEscalationAttempt(
      {
        actorUserId,
        targetUserId,
        reason: `Attempted to change status of privileged account (${rows[0].email}) without admin.manage`,
        ipAddress,
        details: { newStatus: status }
      },
      pool
    );
    throw new AppError(
      403,
      'PRIVILEGE_ESCALATION_FORBIDDEN',
      'Only a Super Admin can change the status of an Administrator or Super Admin'
    );
  }

  if (status !== 'Active') {
    await assertNotLastActiveSuperAdmin(targetUserId, pool);
  }

  const cleanReason = sanitizeText(reason || `Status changed to ${status}`);
  const prevStatus = rows[0].status;

  await withTransaction(async (conn) => {
    if (status === 'Active') {
      await conn.execute(
        `UPDATE users
         SET status = 'Active', failed_login_attempts = 0, locked_until = NULL
         WHERE id = ?`,
        [targetUserId]
      );
    } else if (status === 'Deactivated') {
      await conn.execute(
        `UPDATE users
         SET status = 'Deactivated', offboarded_at = UTC_TIMESTAMP(3), offboarding_reason = ?
         WHERE id = ?`,
        [cleanReason, targetUserId]
      );
    } else {
      await conn.execute(`UPDATE users SET status = ? WHERE id = ?`, [status, targetUserId]);
    }

    if (status !== 'Active') {
      await conn.execute(
        `UPDATE user_sessions
         SET revoked_at = UTC_TIMESTAMP(3)
         WHERE user_id = ? AND revoked_at IS NULL`,
        [targetUserId]
      );
    }

    await conn.execute(
      `INSERT INTO user_lifecycle_events (user_id, event_type, performed_by, details)
       VALUES (?, 'STATUS_CHANGED', ?, ?)`,
      [
        targetUserId,
        actorUserId,
        JSON.stringify({ previousStatus: prevStatus, newStatus: status, reason: cleanReason })
      ]
    );

    await recordAuditLog(
      {
        actorUserId,
        targetUserId,
        action: 'USER_STATUS_CHANGED',
        description: `Changed status for ${rows[0].email} from '${prevStatus}' to '${status}'`,
        ipAddress,
        status: 'SUCCESS',
        metadata: { previousStatus: prevStatus, newStatus: status, reason: cleanReason }
      },
      conn
    );
  });

  return getUserById(targetUserId);
}

async function getUserHistory(userId) {
  const pool = getPool();
  const [users] = await pool.execute(`SELECT id FROM users WHERE id = ? LIMIT 1`, [userId]);
  if (users.length === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const [roleHistory] = await pool.execute(
    `SELECT rh.id, rh.old_role_id, r_old.role_name AS old_role_name,
            rh.new_role_id, r_new.role_name AS new_role_name,
            rh.changed_by, actor.email AS changed_by_email,
            rh.reason, rh.changed_at
     FROM role_history rh
     LEFT JOIN roles r_old ON r_old.id = rh.old_role_id
     LEFT JOIN roles r_new ON r_new.id = rh.new_role_id
     LEFT JOIN users actor ON actor.id = rh.changed_by
     WHERE rh.user_id = ?
     ORDER BY rh.changed_at DESC, rh.id DESC`,
    [userId]
  );

  const [lifecycleEvents] = await pool.execute(
    `SELECT le.id, le.event_type, le.performed_by, actor.email AS performed_by_email,
            le.details, le.created_at
     FROM user_lifecycle_events le
     LEFT JOIN users actor ON actor.id = le.performed_by
     WHERE le.user_id = ?
     ORDER BY le.created_at DESC, le.id DESC`,
    [userId]
  );

  const [loginEvents] = await pool.execute(
    `SELECT id, email_attempted, ip_address, event_type, success, created_at
     FROM login_events
     WHERE user_id = ?
     ORDER BY created_at DESC, id DESC
     LIMIT 50`,
    [userId]
  );

  return {
    roleHistory,
    lifecycleEvents,
    loginEvents
  };
}

async function assignRoleToUser({
  actorUserId,
  actorPermissions,
  targetUserId,
  roleId,
  reason,
  ipAddress
}) {
  assertNotSelfTarget(actorUserId, targetUserId, 'assign roles to');

  const pool = getPool();
  const [users] = await pool.execute(
    `SELECT id, email, status FROM users WHERE id = ? LIMIT 1`,
    [targetUserId]
  );
  if (users.length === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }
  if (users[0].status === 'Deactivated') {
    throw new AppError(409, 'USER_DEACTIVATED', 'Cannot assign roles to a deactivated user');
  }

  let targetRole;
  try {
    targetRole = await assertCanAssignRole(actorPermissions, roleId, pool);
  } catch (err) {
    if (err.isEscalationAttempt) {
      await recordPrivilegeEscalationAttempt(
        {
          actorUserId,
          targetUserId,
          reason: err.message,
          ipAddress,
          details: { roleId }
        },
        pool
      );
    }
    throw err;
  }

  const cleanReason = sanitizeText(reason || `Assigned role '${targetRole.role_name}'`);

  await withTransaction(async (conn) => {
    const [existing] = await conn.execute(
      `SELECT id FROM user_roles WHERE user_id = ? AND role_id = ? LIMIT 1`,
      [targetUserId, roleId]
    );
    if (existing.length > 0) {
      throw new AppError(409, 'ROLE_ALREADY_ASSIGNED', 'User already holds this role');
    }

    await conn.execute(
      `INSERT INTO user_roles (user_id, role_id, assigned_by) VALUES (?, ?, ?)`,
      [targetUserId, roleId, actorUserId]
    );

    await conn.execute(
      `INSERT INTO role_history (user_id, old_role_id, new_role_id, changed_by, reason)
       VALUES (?, NULL, ?, ?, ?)`,
      [targetUserId, roleId, actorUserId, cleanReason]
    );

    await conn.execute(
      `INSERT INTO user_lifecycle_events (user_id, event_type, performed_by, details)
       VALUES (?, 'ROLE_ASSIGNED', ?, ?)`,
      [targetUserId, actorUserId, JSON.stringify({ roleName: targetRole.role_name, reason: cleanReason })]
    );

    await recordAuditLog(
      {
        actorUserId,
        targetUserId,
        action: 'USER_ROLE_ASSIGNED',
        description: `Assigned role '${targetRole.role_name}' to ${users[0].email}`,
        ipAddress,
        status: 'SUCCESS',
        metadata: { roleName: targetRole.role_name, reason: cleanReason }
      },
      conn
    );
  });

  return getUserById(targetUserId);
}

async function removeRoleFromUser({
  actorUserId,
  actorPermissions,
  targetUserId,
  roleId,
  reason,
  ipAddress
}) {
  assertNotSelfTarget(actorUserId, targetUserId, 'revoke roles from');

  const pool = getPool();
  const [rows] = await pool.execute(
    `SELECT ur.id, r.role_name, u.email
     FROM user_roles ur
     JOIN roles r ON r.id = ur.role_id
     JOIN users u ON u.id = ur.user_id
     WHERE ur.user_id = ? AND ur.role_id = ?
     LIMIT 1`,
    [targetUserId, roleId]
  );

  if (rows.length === 0) {
    throw new AppError(404, 'USER_ROLE_NOT_FOUND', 'User does not hold the specified role');
  }

  const assignment = rows[0];
  if (PRIVILEGED_ROLES.has(assignment.role_name) && !actorPermissions.includes('admin.manage')) {
    await recordPrivilegeEscalationAttempt(
      {
        actorUserId,
        targetUserId,
        reason: `Attempted to revoke privileged role '${assignment.role_name}' without admin.manage`,
        ipAddress,
        details: { roleId }
      },
      pool
    );
    throw new AppError(
      403,
      'PRIVILEGE_ESCALATION_FORBIDDEN',
      `Only a Super Admin can revoke the '${assignment.role_name}' role`
    );
  }

  if (assignment.role_name === 'Super Admin') {
    await assertNotLastActiveSuperAdmin(targetUserId, pool);
  }

  const cleanReason = sanitizeText(reason || `Revoked role '${assignment.role_name}'`);

  await withTransaction(async (conn) => {
    await conn.execute(`DELETE FROM user_roles WHERE user_id = ? AND role_id = ?`, [
      targetUserId,
      roleId
    ]);

    await conn.execute(
      `INSERT INTO role_history (user_id, old_role_id, new_role_id, changed_by, reason)
       VALUES (?, ?, NULL, ?, ?)`,
      [targetUserId, roleId, actorUserId, cleanReason]
    );

    await conn.execute(
      `INSERT INTO user_lifecycle_events (user_id, event_type, performed_by, details)
       VALUES (?, 'ROLE_REVOKED', ?, ?)`,
      [targetUserId, actorUserId, JSON.stringify({ roleName: assignment.role_name, reason: cleanReason })]
    );

    await recordAuditLog(
      {
        actorUserId,
        targetUserId,
        action: 'USER_ROLE_REVOKED',
        description: `Revoked role '${assignment.role_name}' from ${assignment.email}`,
        ipAddress,
        status: 'SUCCESS',
        metadata: { roleName: assignment.role_name, reason: cleanReason }
      },
      conn
    );
  });

  return getUserById(targetUserId);
}

module.exports = {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  updateUserStatus,
  getUserHistory,
  assignRoleToUser,
  removeRoleFromUser
};
