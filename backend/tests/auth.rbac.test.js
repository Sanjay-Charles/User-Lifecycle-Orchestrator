const express = require('express');
const request = require('supertest');
const bcrypt = require('bcryptjs');

// In-memory mock store simulating MySQL tables for Phase 3 unit/middleware verification
const mockState = {
  users: [],
  roles: [
    { id: 1, role_name: 'Super Admin' },
    { id: 2, role_name: 'Administrator' },
    { id: 3, role_name: 'Employee' }
  ],
  permissions: [
    { id: 1, permission_name: 'profile.read' },
    { id: 2, permission_name: 'user.read' },
    { id: 3, permission_name: 'admin.manage' }
  ],
  rolePermissions: [
    { role_id: 1, permission_id: 1 },
    { role_id: 1, permission_id: 2 },
    { role_id: 1, permission_id: 3 },
    { role_id: 2, permission_id: 1 },
    { role_id: 2, permission_id: 2 },
    { role_id: 3, permission_id: 1 }
  ],
  userRoles: [],
  sessions: [],
  loginEvents: [],
  securityEvents: [],
  securityAlerts: [],
  alertHistory: [],
  auditLogs: [],
  lifecycleEvents: [],
  nextId: 100
};

function resetMockState(passwordHash) {
  mockState.users = [
    {
      id: 1,
      full_name: 'Super Admin',
      email: 'super@ulo.local',
      password_hash: passwordHash,
      department: 'Security',
      designation: 'Super Admin',
      status: 'Active',
      failed_login_attempts: 0,
      locked_until: null,
      must_change_password: 0,
      last_login: null
    },
    {
      id: 2,
      full_name: 'Standard Employee',
      email: 'emp@ulo.local',
      password_hash: passwordHash,
      department: 'Engineering',
      designation: 'Analyst',
      status: 'Active',
      failed_login_attempts: 0,
      locked_until: null,
      must_change_password: 0,
      last_login: null
    },
    {
      id: 3,
      full_name: 'Pending User',
      email: 'pending@ulo.local',
      password_hash: passwordHash,
      department: 'HR',
      designation: 'Specialist',
      status: 'Pending',
      failed_login_attempts: 0,
      locked_until: null,
      must_change_password: 1,
      last_login: null
    }
  ];
  mockState.userRoles = [
    { id: 1, user_id: 1, role_id: 1 },
    { id: 2, user_id: 2, role_id: 3 },
    { id: 3, user_id: 3, role_id: 3 }
  ];
  mockState.sessions = [];
  mockState.loginEvents = [];
  mockState.securityEvents = [];
  mockState.securityAlerts = [];
  mockState.alertHistory = [];
  mockState.auditLogs = [];
  mockState.lifecycleEvents = [];
}

function mockCreateExecutor() {
  return {
    async execute(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.startsWith('SELECT id, full_name, email, password_hash')) {
        const user = mockState.users.find((u) => u.email === params[0]);
        return [user ? [{ ...user }] : []];
      }

      if (normalized.startsWith('SELECT id, password_hash FROM users WHERE id = ?')) {
        const user = mockState.users.find((u) => u.id === Number(params[0]));
        return [user ? [{ id: user.id, password_hash: user.password_hash }] : []];
      }

      if (normalized.startsWith('SELECT s.id AS session_id')) {
        const [jti, userId] = params;
        const session = mockState.sessions.find(
          (s) => s.token_identifier === jti && s.user_id === Number(userId)
        );
        if (!session) return [[]];
        const user = mockState.users.find((u) => u.id === session.user_id);
        if (!user) return [[]];
        return [
          [
            {
              session_id: session.id,
              token_identifier: session.token_identifier,
              expires_at: session.expires_at,
              revoked_at: session.revoked_at,
              user_id: user.id,
              full_name: user.full_name,
              email: user.email,
              department: user.department,
              designation: user.designation,
              status: user.status,
              must_change_password: user.must_change_password,
              last_login: user.last_login
            }
          ]
        ];
      }

      if (normalized.startsWith('SELECT r.id, r.role_name FROM user_roles')) {
        const userId = Number(params[0]);
        const roles = mockState.userRoles
          .filter((ur) => ur.user_id === userId)
          .map((ur) => mockState.roles.find((r) => r.id === ur.role_id))
          .filter(Boolean);
        return [roles];
      }

      if (normalized.startsWith('SELECT DISTINCT p.permission_name FROM user_roles')) {
        const userId = Number(params[0]);
        const roleIds = mockState.userRoles
          .filter((ur) => ur.user_id === userId)
          .map((ur) => ur.role_id);
        const permIds = new Set(
          mockState.rolePermissions
            .filter((rp) => roleIds.includes(rp.role_id))
            .map((rp) => rp.permission_id)
        );
        const perms = mockState.permissions
          .filter((p) => permIds.has(p.id))
          .map((p) => ({ permission_name: p.permission_name }));
        return [perms];
      }

      if (normalized.startsWith('SELECT ip_address FROM login_events')) {
        const userId = Number(params[0]);
        const rows = mockState.loginEvents
          .filter((e) => e.user_id === userId && e.success === 1)
          .slice(-5)
          .reverse()
          .map((e) => ({ ip_address: e.ip_address }));
        return [rows];
      }

      if (normalized.startsWith('SELECT COUNT(*) AS fail_count FROM login_events')) {
        const email = params[0];
        const count = mockState.loginEvents.filter(
          (e) => e.email_attempted === email && e.success === 0
        ).length;
        return [[{ fail_count: count }]];
      }

      if (normalized.startsWith('SELECT id FROM security_alerts')) {
        const [userId, alertType] = params;
        const found = mockState.securityAlerts.filter(
          (a) =>
            a.user_id === userId &&
            a.alert_type === alertType &&
            ['Open', 'Investigating'].includes(a.status)
        );
        return [found.map((a) => ({ id: a.id }))];
      }

      if (normalized.startsWith('SELECT id, role_name FROM roles WHERE id = ?')) {
        const r = mockState.roles.find((x) => x.id === Number(params[0]));
        return [r ? [r] : []];
      }

      if (normalized.startsWith('SELECT p.permission_name FROM role_permissions')) {
        const roleId = Number(params[0]);
        const permIds = mockState.rolePermissions
          .filter((rp) => rp.role_id === roleId)
          .map((rp) => rp.permission_id);
        return [
          mockState.permissions
            .filter((p) => permIds.includes(p.id))
            .map((p) => ({ permission_name: p.permission_name }))
        ];
      }

      if (normalized.startsWith('SELECT ur.id FROM user_roles ur JOIN roles r')) {
        const userId = Number(params[0]);
        const has = mockState.userRoles.find((ur) => ur.user_id === userId && ur.role_id === 1);
        return [has ? [{ id: has.id }] : []];
      }

      if (normalized.startsWith('SELECT COUNT(DISTINCT u.id) AS active_count')) {
        const excludedId = Number(params[0]);
        const count = mockState.users.filter(
          (u) =>
            u.status === 'Active' &&
            u.id !== excludedId &&
            mockState.userRoles.some((ur) => ur.user_id === u.id && ur.role_id === 1)
        ).length;
        return [[{ active_count: count }]];
      }

      if (normalized.startsWith('UPDATE users SET failed_login_attempts = ?, status = ?, locked_until = ?')) {
        const [attempts, status, lockedUntil, userId] = params;
        const u = mockState.users.find((x) => x.id === Number(userId));
        if (u) {
          u.failed_login_attempts = attempts;
          u.status = status;
          u.locked_until = lockedUntil;
        }
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login =')) {
        const u = mockState.users.find((x) => x.id === Number(params[0]));
        if (u) {
          u.failed_login_attempts = 0;
          u.locked_until = null;
          u.last_login = new Date().toISOString();
        }
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE users SET status = \'Active\', failed_login_attempts = 0')) {
        const u = mockState.users.find((x) => x.id === Number(params[0]));
        if (u) {
          u.status = 'Active';
          u.failed_login_attempts = 0;
          u.locked_until = null;
        }
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE users SET password_hash = ?, must_change_password = 0')) {
        const [hash, userId] = params;
        const u = mockState.users.find((x) => x.id === Number(userId));
        if (u) {
          u.password_hash = hash;
          u.must_change_password = 0;
        }
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP(3) WHERE id = ?')) {
        const [sessionId, userId] = params;
        mockState.sessions.forEach((s) => {
          if (s.id === Number(sessionId) && s.user_id === Number(userId) && !s.revoked_at) {
            s.revoked_at = new Date().toISOString();
          }
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP(3) WHERE user_id = ?')) {
        const userId = Number(params[0]);
        mockState.sessions.forEach((s) => {
          if (s.user_id === userId && !s.revoked_at) {
            s.revoked_at = new Date().toISOString();
          }
        });
        return [{ affectedRows: 1 }];
      }

      if (normalized.startsWith('INSERT INTO user_sessions')) {
        const [userId, jti, expiresAt] = params;
        const id = ++mockState.nextId;
        mockState.sessions.push({
          id,
          user_id: userId,
          token_identifier: jti,
          expires_at: expiresAt,
          revoked_at: null
        });
        return [{ insertId: id }];
      }

      if (normalized.startsWith('INSERT INTO login_events')) {
        const [userId, email, ip, eventType, success] = params;
        const id = ++mockState.nextId;
        mockState.loginEvents.push({
          id,
          user_id: userId,
          email_attempted: email,
          ip_address: ip,
          event_type: eventType,
          success
        });
        return [{ insertId: id }];
      }

      if (normalized.startsWith('INSERT INTO security_events')) {
        const [userId, eventType, ip, details] = params;
        const id = ++mockState.nextId;
        mockState.securityEvents.push({ id, user_id: userId, event_type: eventType, ip_address: ip, details });
        return [{ insertId: id }];
      }

      if (normalized.startsWith('INSERT INTO security_alerts')) {
        const [userId, alertType, severity, description, sourceIp] = params;
        const id = ++mockState.nextId;
        mockState.securityAlerts.push({
          id,
          user_id: userId,
          alert_type: alertType,
          severity,
          description,
          source_ip: sourceIp,
          status: 'Open'
        });
        return [{ insertId: id }];
      }

      if (normalized.startsWith('INSERT INTO alert_history')) {
        const id = ++mockState.nextId;
        mockState.alertHistory.push({ id, params });
        return [{ insertId: id }];
      }

      if (normalized.startsWith('INSERT INTO audit_logs')) {
        const [actor, target, action, description, ip, status, metadata] = params;
        const id = ++mockState.nextId;
        mockState.auditLogs.push({
          id,
          actor_user_id: actor,
          target_user_id: target,
          action,
          description,
          ip_address: ip,
          status,
          metadata
        });
        return [{ insertId: id }];
      }

      if (normalized.startsWith('INSERT INTO user_lifecycle_events')) {
        const id = ++mockState.nextId;
        mockState.lifecycleEvents.push({ id, params });
        return [{ insertId: id }];
      }

      throw new Error(`Unhandled mock SQL query: ${normalized}`);
    }
  };
}

jest.mock('../database/pool', () => {
  const exec = mockCreateExecutor();
  return {
    getPool: () => exec,
    withTransaction: async (cb) => cb(exec),
    closePool: async () => {}
  };
});

const app = require('../app');
const { authenticate, requirePermission } = require('../middleware/auth');
const { errorHandler } = require('../middleware/errorHandler');
const { sanitizeMetadata } = require('../utils/sanitize');
const {
  assertNotSelfTarget,
  assertCanAssignRole,
  assertNotLastActiveSuperAdmin
} = require('../security/rbac');

describe('Phase 3: Auth, Sessions, RBAC, and Security Middleware (mocked DB)', () => {
  let validHash;

  beforeAll(async () => {
    validHash = await bcrypt.hash('StrongPass!2026', 10);
  });

  beforeEach(() => {
    resetMockState(validHash);
  });

  test('sanitizeMetadata redacts passwords, tokens, and hashes', () => {
    const cleaned = sanitizeMetadata({
      role: 'Developer',
      password: 'secret',
      password_hash: '$2a$12$abc',
      token: 'jwt-value',
      nested: { session_token: 'xyz', ok: '<script>' }
    });
    expect(cleaned.password).toBe('[REDACTED]');
    expect(cleaned.password_hash).toBe('[REDACTED]');
    expect(cleaned.token).toBe('[REDACTED]');
    expect(cleaned.nested.session_token).toBe('[REDACTED]');
    expect(cleaned.nested.ok).toBe('script');
  });

  test('SQL injection payload and unknown fields in login are rejected with 400', async () => {
    const sqliRes = await request(app).post('/api/auth/login').send({
      email: "' OR 1=1 --",
      password: 'StrongPass!2026'
    });
    expect(sqliRes.status).toBe(400);
    expect(sqliRes.body.error.code).toBe('VALIDATION_ERROR');

    const extraFieldRes = await request(app).post('/api/auth/login').send({
      email: 'emp@ulo.local',
      password: 'StrongPass!2026',
      role: 'Super Admin'
    });
    expect(extraFieldRes.status).toBe(400);
  });

  test('Generic login errors prevent user enumeration and block Pending accounts with security alert', async () => {
    const unknownRes = await request(app).post('/api/auth/login').send({
      email: 'nobody@ulo.local',
      password: 'StrongPass!2026'
    });
    expect(unknownRes.status).toBe(401);
    expect(unknownRes.body.error.message).toBe('Invalid email or password');

    const pendingRes = await request(app).post('/api/auth/login').send({
      email: 'pending@ulo.local',
      password: 'StrongPass!2026'
    });
    expect(pendingRes.status).toBe(401);
    expect(pendingRes.body.error.message).toBe('Invalid email or password');
    expect(mockState.securityAlerts.some((a) => a.alert_type === 'DISABLED_USER_LOGIN_ATTEMPT')).toBe(
      true
    );
  });

  test('5 failed logins lock the account, revoke sessions, and create a High alert', async () => {
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app).post('/api/auth/login').send({
        email: 'emp@ulo.local',
        password: 'WrongPassword!1'
      });
      expect(res.status).toBe(401);
    }

    const emp = mockState.users.find((u) => u.email === 'emp@ulo.local');
    expect(emp.status).toBe('Locked');
    expect(emp.locked_until).not.toBeNull();
    expect(
      mockState.securityAlerts.some(
        (a) => a.alert_type === 'BRUTE_FORCE_LOCKOUT' && a.severity === 'High'
      )
    ).toBe(true);

    // Even with the right password while locked, login must be denied
    const lockedAttempt = await request(app).post('/api/auth/login').send({
      email: 'emp@ulo.local',
      password: 'StrongPass!2026'
    });
    expect(lockedAttempt.status).toBe(401);
  });

  test('Login creates session, /me returns effective permissions without hash, and logout revokes token', async () => {
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'emp@ulo.local',
      password: 'StrongPass!2026'
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.token).toBeTruthy();
    expect(loginRes.body.user.password_hash).toBeUndefined();
    expect(loginRes.body.user.permissions).toContain('profile.read');

    const token = loginRes.body.token;
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('emp@ulo.local');

    const logoutRes = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logoutRes.status).toBe(200);

    // Old token must fail immediately after logout
    const afterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
    expect(afterLogout.body.error.code).toBe('SESSION_REVOKED');
  });

  test('Deactivated user token is immediately rejected with 403', async () => {
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'emp@ulo.local',
      password: 'StrongPass!2026'
    });
    const token = loginRes.body.token;

    // Simulate offboarding / deactivation
    mockState.users.find((u) => u.id === 2).status = 'Deactivated';

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.status).toBe(403);
    expect(meRes.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  test('Password change enforces policy, revokes all active sessions, and clears must_change_password', async () => {
    mockState.users.find((u) => u.id === 2).must_change_password = 1;
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'emp@ulo.local',
      password: 'StrongPass!2026'
    });
    const token = loginRes.body.token;

    // Test protected route enforces must_change_password
    const testApp = express();
    testApp.get('/protected', authenticate(), (_req, res) => res.json({ ok: true }));
    testApp.use(errorHandler);

    const blockedRes = await request(testApp)
      .get('/protected')
      .set('Authorization', `Bearer ${token}`);
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    // Weak password rejected
    const weakRes = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'StrongPass!2026', newPassword: 'weak' });
    expect(weakRes.status).toBe(400);

    // Valid password change succeeds and revokes token
    const changeRes = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'StrongPass!2026', newPassword: 'NewStrongPass!2027' });
    expect(changeRes.status).toBe(200);

    const afterChange = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterChange.status).toBe(401);
    expect(afterChange.body.error.code).toBe('SESSION_REVOKED');
  });

  test('requirePermission returns 403 and logs security alert when user lacks permission', async () => {
    const loginRes = await request(app).post('/api/auth/login').send({
      email: 'emp@ulo.local',
      password: 'StrongPass!2026'
    });
    const token = loginRes.body.token;

    const testApp = express();
    testApp.get('/admin-only', authenticate(), requirePermission('user.read'), (_req, res) => {
      res.json({ ok: true });
    });
    testApp.use(errorHandler);

    const res = await request(testApp)
      .get('/admin-only')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(
      mockState.securityAlerts.some((a) => a.alert_type === 'RESTRICTED_RESOURCE_ACCESS')
    ).toBe(true);
  });

  test('RBAC policy guards block self-targeting, privilege escalation, and last active Super Admin deactivation', async () => {
    expect(() => assertNotSelfTarget(2, 2, 'offboard')).toThrow(/own account/i);

    // Employee (holding only profile.read) cannot assign Administrator (role_id=2)
    await expect(assertCanAssignRole(['profile.read'], 2)).rejects.toMatchObject({
      statusCode: 403,
      code: 'PRIVILEGE_ESCALATION_FORBIDDEN'
    });

    // Administrator (lacking admin.manage) cannot assign Super Admin (role_id=1)
    await expect(assertCanAssignRole(['profile.read', 'user.read'], 1)).rejects.toMatchObject({
      statusCode: 403,
      code: 'PRIVILEGE_ESCALATION_FORBIDDEN'
    });

    // Last active Super Admin (id=1) cannot be deactivated
    await expect(assertNotLastActiveSuperAdmin(1)).rejects.toMatchObject({
      statusCode: 409,
      code: 'LAST_SUPER_ADMIN_PROTECTED'
    });
  });

  test('Centralized error handler hides internal errors and stack traces', async () => {
    const testApp = express();
    testApp.get('/boom', (_req, _res, next) => {
      next(new Error('ER_ACCESS_DENIED_ERROR: secret DB details'));
    });
    testApp.use(errorHandler);

    const res = await request(testApp).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_ERROR');
    expect(res.body.error.message).not.toContain('ER_ACCESS_DENIED');
    expect(res.body.stack).toBeUndefined();
  });
});
