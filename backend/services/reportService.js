const { getPool } = require('../database/pool');

/**
 * Escapes a single CSV field and neutralizes spreadsheet formula injection (=, +, -, @, \t, \r).
 */
function escapeCsvValue(raw) {
  if (raw === null || raw === undefined) {
    return '';
  }
  let str = raw instanceof Date ? raw.toISOString() : typeof raw === 'object' ? JSON.stringify(raw) : String(raw);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(columns, rows) {
  const header = columns.map((c) => escapeCsvValue(c.label)).join(',');
  const lines = rows.map((row) =>
    columns.map((c) => escapeCsvValue(row[c.key])).join(',')
  );
  return [header, ...lines].join('\r\n');
}

async function getUsersReport() {
  const pool = getPool();
  const [rows] = await pool.execute(
    `SELECT u.id, u.full_name, u.email, u.department, u.designation, u.status,
            GROUP_CONCAT(DISTINCT r.role_name ORDER BY r.role_name SEPARATOR '; ') AS roles,
            u.last_login, u.created_at, u.offboarded_at, u.offboarding_reason
     FROM users u
     LEFT JOIN user_roles ur ON ur.user_id = u.id
     LEFT JOIN roles r ON r.id = ur.role_id
     GROUP BY u.id
     ORDER BY u.created_at DESC, u.id DESC`
  );

  const columns = [
    { key: 'id', label: 'ID' },
    { key: 'full_name', label: 'Full Name' },
    { key: 'email', label: 'Email' },
    { key: 'department', label: 'Department' },
    { key: 'designation', label: 'Designation' },
    { key: 'status', label: 'Status' },
    { key: 'roles', label: 'Roles' },
    { key: 'last_login', label: 'Last Login (UTC)' },
    { key: 'created_at', label: 'Created At (UTC)' },
    { key: 'offboarded_at', label: 'Offboarded At (UTC)' },
    { key: 'offboarding_reason', label: 'Offboarding Reason' }
  ];

  return { rows, csv: toCsv(columns, rows) };
}

async function getSecurityReport() {
  const pool = getPool();
  const [rows] = await pool.execute(
    `SELECT sa.id, u.email AS user_email, sa.alert_type, sa.severity, sa.status,
            sa.source_ip, sa.description, sa.investigation_notes,
            sa.created_at, sa.resolved_at
     FROM security_alerts sa
     LEFT JOIN users u ON u.id = sa.user_id
     ORDER BY sa.created_at DESC, sa.id DESC`
  );

  const columns = [
    { key: 'id', label: 'Alert ID' },
    { key: 'user_email', label: 'Affected User' },
    { key: 'alert_type', label: 'Alert Type' },
    { key: 'severity', label: 'Severity' },
    { key: 'status', label: 'Status' },
    { key: 'source_ip', label: 'Source IP' },
    { key: 'description', label: 'Description' },
    { key: 'investigation_notes', label: 'Investigation Notes' },
    { key: 'created_at', label: 'Created At (UTC)' },
    { key: 'resolved_at', label: 'Resolved At (UTC)' }
  ];

  return { rows, csv: toCsv(columns, rows) };
}

async function getLifecycleReport() {
  const pool = getPool();
  const [rows] = await pool.execute(
    `SELECT le.id, u.email AS target_email, u.full_name AS target_name,
            le.event_type, actor.email AS performed_by_email,
            le.details, le.created_at
     FROM user_lifecycle_events le
     LEFT JOIN users u ON u.id = le.user_id
     LEFT JOIN users actor ON actor.id = le.performed_by
     ORDER BY le.created_at DESC, le.id DESC`
  );

  const columns = [
    { key: 'id', label: 'Event ID' },
    { key: 'target_email', label: 'Target User Email' },
    { key: 'target_name', label: 'Target User Name' },
    { key: 'event_type', label: 'Lifecycle Event' },
    { key: 'performed_by_email', label: 'Performed By' },
    { key: 'details', label: 'Details' },
    { key: 'created_at', label: 'Timestamp (UTC)' }
  ];

  return { rows, csv: toCsv(columns, rows) };
}

module.exports = {
  escapeCsvValue,
  toCsv,
  getUsersReport,
  getSecurityReport,
  getLifecycleReport
};
