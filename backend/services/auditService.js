const { getPool } = require('../database/pool');
const { sanitizeText, sanitizeMetadata } = require('../utils/sanitize');
const { getPagination, buildPaginatedResponse } = require('../utils/pagination');

/**
 * Appends an immutable entry to audit_logs.
 * Sensitive keys (passwords, hashes, JWTs, session tokens) are automatically stripped.
 */
async function recordAuditLog(
  {
    actorUserId = null,
    targetUserId = null,
    action,
    description,
    ipAddress = null,
    status = 'SUCCESS',
    metadata = null
  },
  executor = getPool()
) {
  const safeDescription = sanitizeText(String(description || action));
  const safeMeta = metadata ? JSON.stringify(sanitizeMetadata(metadata)) : null;

  const [result] = await executor.execute(
    `INSERT INTO audit_logs
      (actor_user_id, target_user_id, action, description, ip_address, status, metadata)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      actorUserId || null,
      targetUserId || null,
      sanitizeText(String(action)),
      safeDescription,
      ipAddress || null,
      sanitizeText(String(status)),
      safeMeta
    ]
  );

  return result.insertId;
}

async function listAuditLogs({ page, limit, action, status, actorUserId, targetUserId, search }) {
  const pool = getPool();
  const pag = getPagination({ page, limit });
  const conditions = [];
  const params = [];

  if (action) {
    conditions.push('al.action = ?');
    params.push(sanitizeText(action));
  }
  if (status) {
    conditions.push('al.status = ?');
    params.push(sanitizeText(status));
  }
  if (actorUserId) {
    conditions.push('al.actor_user_id = ?');
    params.push(Number(actorUserId));
  }
  if (targetUserId) {
    conditions.push('al.target_user_id = ?');
    params.push(Number(targetUserId));
  }
  if (search) {
    conditions.push('(al.action LIKE ? OR al.description LIKE ? OR actor.email LIKE ? OR target.email LIKE ?)');
    const like = `%${sanitizeText(search)}%`;
    params.push(like, like, like, like);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total
     FROM audit_logs al
     LEFT JOIN users actor ON actor.id = al.actor_user_id
     LEFT JOIN users target ON target.id = al.target_user_id
     ${whereClause}`,
    params
  );
  const total = Number(countRows[0]?.total || 0);

  const [rows] = await pool.execute(
    `SELECT al.id, al.actor_user_id, actor.email AS actor_email, actor.full_name AS actor_name,
            al.target_user_id, target.email AS target_email, target.full_name AS target_name,
            al.action, al.description, al.ip_address, al.status, al.created_at, al.metadata
     FROM audit_logs al
     LEFT JOIN users actor ON actor.id = al.actor_user_id
     LEFT JOIN users target ON target.id = al.target_user_id
     ${whereClause}
     ORDER BY al.created_at DESC, al.id DESC
     LIMIT ${pag.limit} OFFSET ${pag.offset}`,
    params
  );

  return buildPaginatedResponse(rows, total, pag);
}

module.exports = {
  recordAuditLog,
  listAuditLogs
};

