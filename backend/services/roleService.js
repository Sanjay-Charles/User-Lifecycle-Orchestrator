const AppError = require('../utils/AppError');
const { sanitizeText } = require('../utils/sanitize');
const { getPagination, buildPaginatedResponse } = require('../utils/pagination');
const { getPool, withTransaction } = require('../database/pool');
const { PRIVILEGED_ROLES, assertActorHoldsPermissions } = require('../security/rbac');
const { recordAuditLog } = require('./auditService');
const { recordPrivilegeEscalationAttempt } = require('./securityMonitor');

async function listRoles({ page, limit }) {
  const pool = getPool();
  const pag = getPagination({ page, limit });

  const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM roles`);
  const total = Number(countRows[0]?.total || 0);

  const [roles] = await pool.execute(
    `SELECT r.id, r.role_name, r.description, r.created_at,
            (SELECT COUNT(*) FROM user_roles ur WHERE ur.role_id = r.id) AS user_count
     FROM roles r
     ORDER BY r.id ASC
     LIMIT ${pag.limit} OFFSET ${pag.offset}`
  );

  const enriched = await Promise.all(
    roles.map(async (role) => {
      const [perms] = await pool.execute(
        `SELECT p.id, p.permission_name, p.description
         FROM role_permissions rp
         JOIN permissions p ON p.id = rp.permission_id
         WHERE rp.role_id = ?
         ORDER BY p.permission_name ASC`,
        [role.id]
      );
      return {
        id: role.id,
        roleName: role.role_name,
        description: role.description,
        createdAt: role.created_at,
        userCount: Number(role.user_count || 0),
        permissions: perms.map((p) => ({
          id: p.id,
          name: p.permission_name,
          description: p.description
        }))
      };
    })
  );

  return buildPaginatedResponse(enriched, total, pag);
}

async function createRole({
  actorUserId,
  actorPermissions,
  roleName,
  description,
  permissionIds = [],
  ipAddress
}) {
  const cleanName = sanitizeText(roleName);
  const cleanDesc = sanitizeText(description);
  const pool = getPool();

  let validPermissions = [];
  if (permissionIds.length > 0) {
    try {
      validPermissions = await assertActorHoldsPermissions(actorPermissions, permissionIds, pool);
    } catch (err) {
      if (err.isEscalationAttempt) {
        await recordPrivilegeEscalationAttempt(
          {
            actorUserId,
            reason: err.message,
            ipAddress,
            details: { roleName: cleanName, permissionIds }
          },
          pool
        );
      }
      throw err;
    }
  }

  const roleId = await withTransaction(async (conn) => {
    const [existing] = await conn.execute(
      `SELECT id FROM roles WHERE role_name = ? LIMIT 1`,
      [cleanName]
    );
    if (existing.length > 0) {
      throw new AppError(409, 'ROLE_EXISTS', 'A role with this name already exists');
    }

    const [insertRes] = await conn.execute(
      `INSERT INTO roles (role_name, description) VALUES (?, ?)`,
      [cleanName, cleanDesc]
    );
    const createdId = insertRes.insertId;

    for (const perm of validPermissions) {
      await conn.execute(
        `INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)`,
        [createdId, perm.id]
      );
    }

    await recordAuditLog(
      {
        actorUserId,
        action: 'ROLE_CREATED',
        description: `Created role '${cleanName}' with ${validPermissions.length} permission(s)`,
        ipAddress,
        status: 'SUCCESS',
        metadata: {
          roleId: createdId,
          roleName: cleanName,
          permissions: validPermissions.map((p) => p.permission_name)
        }
      },
      conn
    );

    return createdId;
  });

  return {
    id: roleId,
    roleName: cleanName,
    description: cleanDesc,
    permissions: validPermissions.map((p) => ({ id: p.id, name: p.permission_name }))
  };
}

async function updateRole({
  actorUserId,
  actorPermissions,
  roleId,
  roleName,
  description,
  ipAddress
}) {
  const pool = getPool();
  const [rows] = await pool.execute(
    `SELECT id, role_name, description FROM roles WHERE id = ? LIMIT 1`,
    [roleId]
  );
  if (rows.length === 0) {
    throw new AppError(404, 'ROLE_NOT_FOUND', 'Role not found');
  }

  const currentRole = rows[0];
  if (PRIVILEGED_ROLES.has(currentRole.role_name) && !actorPermissions.includes('admin.manage')) {
    await recordPrivilegeEscalationAttempt(
      {
        actorUserId,
        reason: `Attempted to update privileged role '${currentRole.role_name}' without admin.manage`,
        ipAddress,
        details: { roleId }
      },
      pool
    );
    throw new AppError(
      403,
      'PRIVILEGE_ESCALATION_FORBIDDEN',
      `Only a Super Admin can modify the '${currentRole.role_name}' role`
    );
  }

  if (currentRole.role_name === 'Super Admin' && roleName && roleName !== 'Super Admin') {
    throw new AppError(400, 'CORE_ROLE_IMMUTABLE', 'The Super Admin role name cannot be renamed');
  }

  const nextName = roleName !== undefined ? sanitizeText(roleName) : currentRole.role_name;
  const nextDesc = description !== undefined ? sanitizeText(description) : currentRole.description;

  await withTransaction(async (conn) => {
    if (nextName !== currentRole.role_name) {
      const [dup] = await conn.execute(
        `SELECT id FROM roles WHERE role_name = ? AND id <> ? LIMIT 1`,
        [nextName, roleId]
      );
      if (dup.length > 0) {
        throw new AppError(409, 'ROLE_EXISTS', 'A role with this name already exists');
      }
    }

    await conn.execute(`UPDATE roles SET role_name = ?, description = ? WHERE id = ?`, [
      nextName,
      nextDesc,
      roleId
    ]);

    await recordAuditLog(
      {
        actorUserId,
        action: 'ROLE_UPDATED',
        description: `Updated role '${currentRole.role_name}'`,
        ipAddress,
        status: 'SUCCESS',
        metadata: { roleId, roleName: nextName }
      },
      conn
    );
  });

  return { id: Number(roleId), roleName: nextName, description: nextDesc };
}

async function listPermissions({ page, limit }) {
  const pool = getPool();
  const pag = getPagination({ page, limit: limit || 100 });

  const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM permissions`);
  const total = Number(countRows[0]?.total || 0);

  const [rows] = await pool.execute(
    `SELECT id, permission_name, description
     FROM permissions
     ORDER BY permission_name ASC
     LIMIT ${pag.limit} OFFSET ${pag.offset}`
  );

  return buildPaginatedResponse(
    rows.map((r) => ({ id: r.id, name: r.permission_name, description: r.description })),
    total,
    pag
  );
}

async function setRolePermissions({
  actorUserId,
  actorPermissions,
  roleId,
  permissionIds,
  ipAddress
}) {
  const pool = getPool();
  const [roles] = await pool.execute(
    `SELECT id, role_name FROM roles WHERE id = ? LIMIT 1`,
    [roleId]
  );
  if (roles.length === 0) {
    throw new AppError(404, 'ROLE_NOT_FOUND', 'Role not found');
  }

  const targetRole = roles[0];
  if (PRIVILEGED_ROLES.has(targetRole.role_name) && !actorPermissions.includes('admin.manage')) {
    await recordPrivilegeEscalationAttempt(
      {
        actorUserId,
        reason: `Attempted to modify permissions of '${targetRole.role_name}' without admin.manage`,
        ipAddress,
        details: { roleId, permissionIds }
      },
      pool
    );
    throw new AppError(
      403,
      'PRIVILEGE_ESCALATION_FORBIDDEN',
      `Only a Super Admin can modify permissions for '${targetRole.role_name}'`
    );
  }

  let validPermissions = [];
  try {
    validPermissions = await assertActorHoldsPermissions(actorPermissions, permissionIds, pool);
  } catch (err) {
    if (err.isEscalationAttempt) {
      await recordPrivilegeEscalationAttempt(
        {
          actorUserId,
          reason: err.message,
          ipAddress,
          details: { roleId, roleName: targetRole.role_name, permissionIds }
        },
        pool
      );
    }
    throw err;
  }

  if (
    targetRole.role_name === 'Super Admin' &&
    !validPermissions.some((p) => p.permission_name === 'admin.manage')
  ) {
    throw new AppError(
      400,
      'SUPER_ADMIN_PERMISSION_REQUIRED',
      'Super Admin must retain the admin.manage permission'
    );
  }

  await withTransaction(async (conn) => {
    await conn.execute(`DELETE FROM role_permissions WHERE role_id = ?`, [roleId]);

    for (const perm of validPermissions) {
      await conn.execute(
        `INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)`,
        [roleId, perm.id]
      );
    }

    await recordAuditLog(
      {
        actorUserId,
        action: 'ROLE_PERMISSIONS_UPDATED',
        description: `Updated permissions for role '${targetRole.role_name}'`,
        ipAddress,
        status: 'SUCCESS',
        metadata: {
          roleId: Number(roleId),
          roleName: targetRole.role_name,
          permissions: validPermissions.map((p) => p.permission_name)
        }
      },
      conn
    );
  });

  return {
    roleId: Number(roleId),
    roleName: targetRole.role_name,
    permissions: validPermissions.map((p) => ({ id: p.id, name: p.permission_name }))
  };
}

module.exports = {
  listRoles,
  createRole,
  updateRole,
  listPermissions,
  setRolePermissions
};
