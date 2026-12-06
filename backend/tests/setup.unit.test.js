const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../app');
const { parseSqlStatements } = require('../database/setupDatabase');
const { validatePasswordPolicy } = require('../utils/passwordPolicy');

describe('Phase 1 & 2 Unit Verification', () => {
  test('GET /api/health responds 200 with service metadata and security headers', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('user-lifecycle-orchestrator');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  test('schema.sql defines all 13 required tables and audit_logs immutability triggers', () => {
    const schemaPath = path.resolve(__dirname, '../../database/schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    const statements = parseSqlStatements(sql);

    const requiredTables = [
      'users',
      'roles',
      'permissions',
      'user_roles',
      'role_permissions',
      'audit_logs',
      'security_alerts',
      'login_events',
      'user_sessions',
      'security_events',
      'role_history',
      'alert_history',
      'user_lifecycle_events'
    ];

    for (const table of requiredTables) {
      expect(sql).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS \`${table}\``));
    }

    expect(sql).toContain('trg_audit_logs_no_update');
    expect(sql).toContain('trg_audit_logs_no_delete');
    expect(statements.length).toBeGreaterThanOrEqual(15);
  });

  test('seed.sql contains roles and permissions without any password hashes', () => {
    const seedPath = path.resolve(__dirname, '../../database/seed.sql');
    const sql = fs.readFileSync(seedPath, 'utf8');

    expect(sql).toContain("'Super Admin'");
    expect(sql).toContain("'Administrator'");
    expect(sql).toContain("'HR Manager'");
    expect(sql).toContain("'Security Analyst'");
    expect(sql).toContain("'Developer'");
    expect(sql).toContain("'Employee'");
    expect(sql).not.toMatch(/\$2[aby]\$/);
    expect(sql).not.toContain('password_hash');
  });

  test('passwordPolicy enforces complexity rules', () => {
    expect(validatePasswordPolicy('short').valid).toBe(false);
    expect(validatePasswordPolicy('alllowercase123!').valid).toBe(false);
    expect(validatePasswordPolicy('NoSpecialChar123').valid).toBe(false);
    expect(validatePasswordPolicy('ValidStrongPass!2026').valid).toBe(true);
  });
});
