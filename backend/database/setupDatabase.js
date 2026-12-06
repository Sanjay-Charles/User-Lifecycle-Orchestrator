const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { config } = require('../utils/config');

/**
 * Splits SQL files containing DELIMITER $$ blocks (for triggers) into executable statements.
 */
function parseSqlStatements(sqlContent) {
  const statements = [];
  let delimiter = ';';
  let current = '';
  const lines = sqlContent.split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('--') || trimmed === '') {
      continue;
    }

    const delimMatch = trimmed.match(/^DELIMITER\s+(.+)$/i);
    if (delimMatch) {
      delimiter = delimMatch[1].trim();
      continue;
    }

    current += `${rawLine}\n`;
    if (current.trimEnd().endsWith(delimiter)) {
      const idx = current.lastIndexOf(delimiter);
      const stmt = current.slice(0, idx).trim();
      if (stmt) {
        statements.push(stmt);
      }
      current = '';
    }
  }

  if (current.trim()) {
    statements.push(current.trim());
  }

  return statements;
}

function validateIdentifier(name, label) {
  if (!/^[A-Za-z0-9_]+$/.test(name)) {
    throw new Error(`Invalid SQL identifier for ${label}`);
  }
  return name;
}

async function setupDatabase() {
  const dbName = validateIdentifier(config.DB_NAME, 'DB_NAME');
  const appUser = validateIdentifier(config.DB_USER, 'DB_USER');

  if (!config.DB_PASSWORD || config.DB_PASSWORD.startsWith('CHANGE_ME')) {
    throw new Error('DB_PASSWORD must be configured to provision the least-privilege application account');
  }

  const conn = await mysql.createConnection({
    host: config.DB_HOST,
    port: config.DB_PORT,
    user: config.DB_ADMIN_USER,
    password: config.DB_ADMIN_PASSWORD,
    timezone: 'Z',
    multipleStatements: false,
    allowPublicKeyRetrieval: true
  });

  try {
    const schemaPath = path.resolve(__dirname, '../../database/schema.sql');
    const seedPath = path.resolve(__dirname, '../../database/seed.sql');

    const schemaSql = fs.readFileSync(schemaPath, 'utf8').replace(/`user_lifecycle_orchestrator`/g, `\`${dbName}\``);
    const seedSql = fs.readFileSync(seedPath, 'utf8').replace(/`user_lifecycle_orchestrator`/g, `\`${dbName}\``);

    for (const stmt of parseSqlStatements(schemaSql)) {
      await conn.query(stmt);
    }

    for (const stmt of parseSqlStatements(seedSql)) {
      await conn.query(stmt);
    }

    // Provision least-privilege runtime application user on localhost & 127.0.0.1
    const hosts = ['localhost', '127.0.0.1', '%'];
    const operationalTables = [
      'users',
      'roles',
      'permissions',
      'user_roles',
      'role_permissions',
      'security_alerts',
      'login_events',
      'user_sessions',
      'security_events',
      'role_history',
      'alert_history',
      'user_lifecycle_events'
    ];

    for (const host of hosts) {
      const escapedPassword = conn.escape(config.DB_PASSWORD);
      await conn.query(
        `CREATE USER IF NOT EXISTS '${appUser}'@'${host}' IDENTIFIED BY ${escapedPassword}`
      );
      await conn.query(
        `ALTER USER '${appUser}'@'${host}' IDENTIFIED BY ${escapedPassword}`
      );
      await conn
        .query(`REVOKE ALL PRIVILEGES, GRANT OPTION FROM '${appUser}'@'${host}'`)
        .catch(() => {});

      for (const table of operationalTables) {
        await conn.query(
          `GRANT SELECT, INSERT, UPDATE, DELETE ON \`${dbName}\`.\`${table}\` TO '${appUser}'@'${host}'`
        );
      }

      // Strictly append-only access on audit_logs (SELECT and INSERT only; NO UPDATE or DELETE)
      await conn.query(
        `GRANT SELECT, INSERT ON \`${dbName}\`.\`audit_logs\` TO '${appUser}'@'${host}'`
      );
    }

    await conn.query('FLUSH PRIVILEGES');
    console.log(`[ULO] Database '${dbName}' schema, seed, triggers, and least-privilege user '${appUser}' configured.`);
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  setupDatabase()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[ULO] Database setup failed:', err.message);
      process.exit(1);
    });
}

module.exports = {
  setupDatabase,
  parseSqlStatements
};
