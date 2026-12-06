const { getPool } = require('../database/pool');

/**
 * Computes real-time IAM & security dashboard metrics strictly from MySQL.
 * Zero hardcoded or sample metrics; scopes visibility to caller permissions.
 */
async function getDashboardStats(user) {
  const pool = getPool();
  const perms = new Set(user.permissions || []);

  const canViewUsers = perms.has('user.read') || perms.has('report.view');
  const canViewAlerts = perms.has('alert.view') || perms.has('report.view');
  const canViewLifecycle = perms.has('user.read') || perms.has('report.view') || perms.has('audit.view');

  const response = {
    generatedAt: new Date().toISOString(),
    scope: {
      canViewUsers,
      canViewAlerts,
      canViewLifecycle
    },
    users: null,
    alerts: null,
    security: null,
    charts: {
      usersByStatus: [],
      usersByDepartment: [],
      alertsBySeverity: [],
      lifecycleTrend: []
    }
  };

  if (canViewUsers) {
    const [statusRows] = await pool.execute(
      `SELECT status, COUNT(*) AS count FROM users GROUP BY status`
    );
    const statusMap = {
      Active: 0,
      Pending: 0,
      Inactive: 0,
      Deactivated: 0,
      Locked: 0
    };
    let totalUsers = 0;
    for (const r of statusRows) {
      const cnt = Number(r.count || 0);
      statusMap[r.status] = cnt;
      totalUsers += cnt;
    }

    const [offboardRows] = await pool.execute(
      `SELECT COUNT(*) AS count
       FROM users
       WHERE status = 'Deactivated'
         AND offboarded_at >= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 30 DAY)`
    );

    const [deptRows] = await pool.execute(
      `SELECT department, COUNT(*) AS count
       FROM users
       GROUP BY department
       ORDER BY count DESC`
    );

    response.users = {
      total: totalUsers,
      active: statusMap.Active,
      pending: statusMap.Pending,
      inactive: statusMap.Inactive,
      deactivated: statusMap.Deactivated,
      locked: statusMap.Locked,
      recentlyOffboarded: Number(offboardRows[0]?.count || 0)
    };
    response.charts.usersByStatus = Object.entries(statusMap).map(([status, count]) => ({
      status,
      count
    }));
    response.charts.usersByDepartment = deptRows.map((r) => ({
      department: r.department,
      count: Number(r.count || 0)
    }));
  }

  if (canViewAlerts) {
    const [alertStatusRows] = await pool.execute(
      `SELECT status, COUNT(*) AS count FROM security_alerts GROUP BY status`
    );
    const alertStatusMap = { Open: 0, Investigating: 0, Resolved: 0 };
    let totalAlerts = 0;
    for (const r of alertStatusRows) {
      const cnt = Number(r.count || 0);
      alertStatusMap[r.status] = cnt;
      totalAlerts += cnt;
    }

    const [severityRows] = await pool.execute(
      `SELECT severity, COUNT(*) AS count FROM security_alerts GROUP BY severity`
    );
    const sevMap = { Low: 0, Medium: 0, High: 0, Critical: 0 };
    for (const r of severityRows) {
      sevMap[r.severity] = Number(r.count || 0);
    }

    const [highCritRows] = await pool.execute(
      `SELECT COUNT(*) AS count
       FROM security_alerts
       WHERE severity IN ('High', 'Critical')
         AND status IN ('Open', 'Investigating')`
    );

    const [failureRows] = await pool.execute(
      `SELECT COUNT(*) AS count
       FROM login_events
       WHERE success = 0
         AND created_at >= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 24 HOUR)`
    );

    response.alerts = {
      total: totalAlerts,
      open: alertStatusMap.Open,
      investigating: alertStatusMap.Investigating,
      resolved: alertStatusMap.Resolved,
      highCriticalActive: Number(highCritRows[0]?.count || 0)
    };
    response.security = {
      recentLoginFailures24h: Number(failureRows[0]?.count || 0)
    };
    response.charts.alertsBySeverity = Object.entries(sevMap).map(([severity, count]) => ({
      severity,
      count
    }));
  }

  if (canViewLifecycle) {
    const [lifecycleCountRows] = await pool.execute(
      `SELECT COUNT(*) AS count
       FROM user_lifecycle_events
       WHERE created_at >= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 30 DAY)`
    );

    const [trendRows] = await pool.execute(
      `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day, COUNT(*) AS count
       FROM user_lifecycle_events
       WHERE created_at >= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 14 DAY)
       GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
       ORDER BY day ASC`
    );

    response.security = {
      ...(response.security || {}),
      recentLifecycleEvents30d: Number(lifecycleCountRows[0]?.count || 0)
    };
    response.charts.lifecycleTrend = trendRows.map((r) => ({
      date: r.day,
      count: Number(r.count || 0)
    }));
  }

  return response;
}

async function getRecentActivity(user, { limit = 15 } = {}) {
  const pool = getPool();
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 15));
  const perms = new Set(user.permissions || []);

  const canViewAudit = perms.has('audit.view');
  const canViewLifecycle = perms.has('user.read') || perms.has('report.view');
  const canViewAlerts = perms.has('alert.view');

  let auditActivity = [];
  if (canViewAudit) {
    const [rows] = await pool.execute(
      `SELECT al.id, al.action, al.description, al.status, al.ip_address, al.created_at,
              actor.email AS actor_email, target.email AS target_email
       FROM audit_logs al
       LEFT JOIN users actor ON actor.id = al.actor_user_id
       LEFT JOIN users target ON target.id = al.target_user_id
       ORDER BY al.created_at DESC, al.id DESC
       LIMIT ${safeLimit}`
    );
    auditActivity = rows;
  } else {
    const [rows] = await pool.execute(
      `SELECT al.id, al.action, al.description, al.status, al.ip_address, al.created_at,
              actor.email AS actor_email, target.email AS target_email
       FROM audit_logs al
       LEFT JOIN users actor ON actor.id = al.actor_user_id
       LEFT JOIN users target ON target.id = al.target_user_id
       WHERE al.actor_user_id = ? OR al.target_user_id = ?
       ORDER BY al.created_at DESC, al.id DESC
       LIMIT ${safeLimit}`,
      [user.id, user.id]
    );
    auditActivity = rows;
  }

  let lifecycleActivity = [];
  if (canViewLifecycle) {
    const [rows] = await pool.execute(
      `SELECT le.id, le.user_id, u.email AS user_email, u.full_name AS user_name,
              le.event_type, actor.email AS performed_by_email, le.details, le.created_at
       FROM user_lifecycle_events le
       LEFT JOIN users u ON u.id = le.user_id
       LEFT JOIN users actor ON actor.id = le.performed_by
       ORDER BY le.created_at DESC, le.id DESC
       LIMIT ${safeLimit}`
    );
    lifecycleActivity = rows;
  }

  let recentAlerts = [];
  if (canViewAlerts) {
    const [rows] = await pool.execute(
      `SELECT sa.id, sa.user_id, u.email AS user_email, sa.alert_type,
              sa.severity, sa.status, sa.source_ip, sa.description, sa.created_at
       FROM security_alerts sa
       LEFT JOIN users u ON u.id = sa.user_id
       ORDER BY sa.created_at DESC, sa.id DESC
       LIMIT ${safeLimit}`
    );
    recentAlerts = rows;
  }

  return {
    auditActivity,
    lifecycleActivity,
    recentAlerts
  };
}

module.exports = {
  getDashboardStats,
  getRecentActivity
};
