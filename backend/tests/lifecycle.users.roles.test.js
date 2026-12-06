const request = require('supertest');
const bcrypt = require('bcryptjs');

let mockForceInsertFail = false;

const mockDb = {
  users: [],
  roles: [
    { id: 1, role_name: 'Super Admin', description: 'Super Admin', created_at: '2026-01-01T00:00:00Z' },
    { id: 2, role_name: 'Administrator', description: 'Administrator', created_at: '2026-01-01T00:00:00Z' },
    { id: 3, role_name: 'HR Manager', description: 'HR Manager', created_at: '2026-01-01T00:00:00Z' },
    { id: 4, role_name: 'Developer', description: 'Developer', created_at: '2026-01-01T00:00:00Z' },
    { id: 5, role_name: 'Employee', description: 'Employee', created_at: '2026-01-01T00:00:00Z' }
  ],
  permissions: [
    { id: 1, permission_name: 'user.create', description: 'Create users' },
    { id: 2, permission_name: 'user.read', description: 'Read users' },
    { id: 3, permission_name: 'user.update', description: 'Update users' },
    { id: 4, permission_name: 'user.deactivate', description: 'Deactivate users' },
    { id: 5, permission_name: 'role.assign', description: 'Assign roles' },
    { id: 6, permission_name: 'role.manage', description: 'Manage roles' },
    { id: 7, permission_name: 'permission.manage', description: 'Manage permissions' },
    { id: 8, permission_name: 'lifecycle.onboard', description: 'Onboard' },
    { id: 9, permission_name: 'lifecycle.modify', description: 'Modify' },
    { id: 10, permission_name: 'lifecycle.offboard', description: 'Offboard' },
    { id: 11, permission_name: 'profile.read', description: 'Read own profile' },
    { id: 12, permission_name: 'dev.resource.access', description: 'Dev access' },
    { id: 13, permission_name: 'admin.manage', description: 'Manage admins' }
  ],
  rolePermissions: [],
  userRoles: [],
  sessions: [],
  loginEvents: [],
  securityEvents: [],
  securityAlerts: [],
  alertHistory: [],
  auditLogs: [],
  roleHistory: [],
  lifecycleEvents: [],
  nextId: 100
};

function mockBuildSeedPermissions() {
  const perms = [];
  // Super Admin: 1..13
  for (let i = 1; i <= 13; i += 1) perms.push({ role_id: 1, permission_id: i });
  // Administrator: 1..12 (all non-admin.manage permissions)
  for (let i = 1; i <= 12; i += 1) perms.push({ role_id: 2, permission_id: i });
  // HR Manager: 1,2,3,8,9,10,11
  [1, 2, 3, 8, 9, 10, 11].forEach((p) => perms.push({ role_id: 3, permission_id: p }));
  // Developer: 11, 12
  [11, 12].forEach((p) => perms.push({ role_id: 4, permission_id: p }));
  // Employee: 11
  perms.push({ role_id: 5, permission_id: 11 });
  return perms;
}

function mockResetDb(hash) {
  mockForceInsertFail = false;
  mockDb.users = [
    {
      id: 1,
      full_name: 'Root Super Admin',
      email: 'super@ulo.local',
      password_hash: hash,
      department: 'Security',
      designation: 'Super Admin',
      status: 'Active',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      last_login: null,
      failed_login_attempts: 0,
      locked_until: null,
      must_change_password: 0,
      offboarded_at: null,
      offboarding_reason: null
    },
    {
      id: 2,
      full_name: 'HR Lead',
      email: 'hr@ulo.local',
      password_hash: hash,
      department: 'Human Resources',
      designation: 'HR Manager',
      status: 'Active',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      last_login: null,
      failed_login_attempts: 0,
      locked_until: null,
      must_change_password: 0,
      offboarded_at: null,
      offboarding_reason: null
    },
    {
      id: 3,
      full_name: 'Ops Admin',
      email: 'admin@ulo.local',
      password_hash: hash,
      department: 'IT',
      designation: 'Administrator',
      status: 'Active',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      last_login: null,
      failed_login_attempts: 0,
      locked_until: null,
      must_change_password: 0,
      offboarded_at: null,
      offboarding_reason: null
    }
  ];
  mockDb.rolePermissions = mockBuildSeedPermissions();
  mockDb.userRoles = [
    { id: 1, user_id: 1, role_id: 1, assigned_by: 1 },
    { id: 2, user_id: 2, role_id: 3, assigned_by: 1 },
    { id: 3, user_id: 3, role_id: 2, assigned_by: 1 }
  ];
  mockDb.sessions = [];
  mockDb.loginEvents = [];
  mockDb.securityEvents = [];
  mockDb.securityAlerts = [];
  mockDb.alertHistory = [];
  mockDb.auditLogs = [];
  mockDb.roleHistory = [];
  mockDb.lifecycleEvents = [];
}

function mockMakeExecutor(dbRef) {
  return {
    async execute(sql, params = []) {
      const q = sql.replace(/\s+/g, ' ').trim();

      if (q.startsWith('SELECT id, full_name, email, password_hash')) {
        const u = dbRef.users.find((x) => x.email === params[0]);
        return [u ? [{ ...u }] : []];
      }

      if (q.startsWith('SELECT id, password_hash FROM users WHERE id = ?')) {
        const u = dbRef.users.find((x) => x.id === Number(params[0]));
        return [u ? [{ id: u.id, password_hash: u.password_hash }] : []];
      }

      if (q.startsWith('SELECT s.id AS session_id')) {
        const [jti, userId] = params;
        const s = dbRef.sessions.find(
          (x) => x.token_identifier === jti && x.user_id === Number(userId)
        );
        if (!s) return [[]];
        const u = dbRef.users.find((x) => x.id === s.user_id);
        if (!u) return [[]];
        return [
          [
            {
              session_id: s.id,
              token_identifier: s.token_identifier,
              expires_at: s.expires_at,
              revoked_at: s.revoked_at,
              user_id: u.id,
              full_name: u.full_name,
              email: u.email,
              department: u.department,
              designation: u.designation,
              status: u.status,
              must_change_password: u.must_change_password,
              last_login: u.last_login
            }
          ]
        ];
      }

      if (q.startsWith('SELECT r.id, r.role_name FROM user_roles')) {
        const userId = Number(params[0]);
        const rows = dbRef.userRoles
          .filter((ur) => ur.user_id === userId)
          .map((ur) => dbRef.roles.find((r) => r.id === ur.role_id))
          .filter(Boolean);
        return [rows];
      }

      if (q.startsWith('SELECT DISTINCT p.permission_name FROM user_roles')) {
        const userId = Number(params[0]);
        const rIds = dbRef.userRoles.filter((ur) => ur.user_id === userId).map((ur) => ur.role_id);
        const pIds = new Set(
          dbRef.rolePermissions.filter((rp) => rIds.includes(rp.role_id)).map((rp) => rp.permission_id)
        );
        return [
          dbRef.permissions
            .filter((p) => pIds.has(p.id))
            .map((p) => ({ permission_name: p.permission_name }))
        ];
      }

      if (q.startsWith('SELECT id, role_name, description FROM roles WHERE id = ?')) {
        const r = dbRef.roles.find((x) => x.id === Number(params[0]));
        return [r ? [{ ...r }] : []];
      }

      if (q.startsWith('SELECT id, role_name FROM roles WHERE id = ?')) {
        const r = dbRef.roles.find((x) => x.id === Number(params[0]));
        return [r ? [{ id: r.id, role_name: r.role_name }] : []];
      }

      if (q.startsWith('SELECT id FROM roles WHERE role_name = ? AND id <> ?')) {
        const dup = dbRef.roles.find(
          (x) => x.role_name === params[0] && x.id !== Number(params[1])
        );
        return [dup ? [{ id: dup.id }] : []];
      }

      if (q.startsWith('SELECT id FROM roles WHERE role_name = ?')) {
        const r = dbRef.roles.find((x) => x.role_name === params[0]);
        return [r ? [{ id: r.id }] : []];
      }

      if (q.startsWith('SELECT p.id, p.permission_name, p.description FROM role_permissions')) {
        const roleId = Number(params[0]);
        const pIds = dbRef.rolePermissions
          .filter((rp) => rp.role_id === roleId)
          .map((rp) => rp.permission_id);
        return [dbRef.permissions.filter((p) => pIds.includes(p.id)).map((p) => ({ ...p }))];
      }

      if (q.startsWith('SELECT p.permission_name FROM role_permissions')) {
        const roleId = Number(params[0]);
        const pIds = dbRef.rolePermissions
          .filter((rp) => rp.role_id === roleId)
          .map((rp) => rp.permission_id);
        return [
          dbRef.permissions
            .filter((p) => pIds.includes(p.id))
            .map((p) => ({ permission_name: p.permission_name }))
        ];
      }

      if (q.startsWith('SELECT id, permission_name FROM permissions WHERE id IN')) {
        const ids = params.map(Number);
        return [
          dbRef.permissions
            .filter((p) => ids.includes(p.id))
            .map((p) => ({ id: p.id, permission_name: p.permission_name }))
        ];
      }

      if (q.startsWith('SELECT COUNT(*) AS total FROM permissions')) {
        return [[{ total: dbRef.permissions.length }]];
      }

      if (q.startsWith('SELECT id, permission_name, description FROM permissions')) {
        return [dbRef.permissions.map((p) => ({ ...p }))];
      }

      if (q.startsWith('SELECT COUNT(*) AS total FROM roles')) {
        return [[{ total: dbRef.roles.length }]];
      }

      if (q.startsWith('SELECT r.id, r.role_name, r.description, r.created_at')) {
        return [
          dbRef.roles.map((r) => ({
            ...r,
            user_count: dbRef.userRoles.filter((ur) => ur.role_id === r.id).length
          }))
        ];
      }

      if (q.startsWith('SELECT COUNT(*) AS total FROM users')) {
        return [[{ total: dbRef.users.length }]];
      }

      if (q.startsWith('SELECT id, full_name, email, department, designation, status')) {
        if (q.includes('FROM users WHERE id = ?')) {
          const u = dbRef.users.find((x) => x.id === Number(params[0]));
          return [u ? [{ ...u }] : []];
        }
        return [dbRef.users.map((u) => ({ ...u }))];
      }

      if (q.startsWith('SELECT id FROM users WHERE email = ?')) {
        const u = dbRef.users.find((x) => x.email === params[0]);
        return [u ? [{ id: u.id }] : []];
      }

      if (q.startsWith('SELECT id, email, status FROM users WHERE id = ?')) {
        const u = dbRef.users.find((x) => x.id === Number(params[0]));
        return [u ? [{ id: u.id, email: u.email, status: u.status }] : []];
      }

      if (q.startsWith('SELECT id FROM users WHERE id = ?')) {
        const u = dbRef.users.find((x) => x.id === Number(params[0]));
        return [u ? [{ id: u.id }] : []];
      }

      if (q.startsWith('SELECT ur.id FROM user_roles ur JOIN roles r')) {
        const userId = Number(params[0]);
        const has = dbRef.userRoles.find((ur) => ur.user_id === userId && ur.role_id === 1);
        return [has ? [{ id: has.id }] : []];
      }

      if (q.startsWith('SELECT COUNT(DISTINCT u.id) AS active_count')) {
        const excluded = Number(params[0]);
        const count = dbRef.users.filter(
          (u) =>
            u.status === 'Active' &&
            u.id !== excluded &&
            dbRef.userRoles.some((ur) => ur.user_id === u.id && ur.role_id === 1)
        ).length;
        return [[{ active_count: count }]];
      }

      if (q.startsWith('SELECT ip_address FROM login_events')) {
        const userId = Number(params[0]);
        return [
          dbRef.loginEvents
            .filter((e) => e.user_id === userId && e.success === 1)
            .slice(-5)
            .map((e) => ({ ip_address: e.ip_address }))
        ];
      }

      if (q.startsWith('SELECT rh.id')) {
        const userId = Number(params[0]);
        return [dbRef.roleHistory.filter((rh) => rh.user_id === userId)];
      }

      if (q.startsWith('SELECT le.id')) {
        const userId = Number(params[0]);
        return [dbRef.lifecycleEvents.filter((le) => le.user_id === userId)];
      }

      if (q.startsWith('SELECT id, email_attempted')) {
        const userId = Number(params[0]);
        return [dbRef.loginEvents.filter((le) => le.user_id === userId)];
      }

      if (q.startsWith('INSERT INTO users')) {
        const [full_name, email, password_hash, department, designation, status] = params;
        const id = ++dbRef.nextId;
        dbRef.users.push({
          id,
          full_name,
          email,
          password_hash,
          department,
          designation,
          status,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          last_login: null,
          failed_login_attempts: 0,
          locked_until: null,
          must_change_password: 1,
          offboarded_at: null,
          offboarding_reason: null
        });
        return [{ insertId: id }];
      }

      if (q.startsWith('INSERT INTO user_roles')) {
        const [user_id, role_id, assigned_by] = params;
        const id = ++dbRef.nextId;
        dbRef.userRoles.push({ id, user_id: Number(user_id), role_id: Number(role_id), assigned_by });
        return [{ insertId: id }];
      }

      if (q.startsWith('DELETE FROM user_roles WHERE user_id = ? AND role_id = ?')) {
        dbRef.userRoles = dbRef.userRoles.filter(
          (ur) => !(ur.user_id === Number(params[0]) && ur.role_id === Number(params[1]))
        );
        return [{ affectedRows: 1 }];
      }

      if (q.startsWith('DELETE FROM user_roles WHERE user_id = ?')) {
        dbRef.userRoles = dbRef.userRoles.filter((ur) => ur.user_id !== Number(params[0]));
        return [{ affectedRows: 1 }];
      }

      if (q.startsWith('INSERT INTO roles')) {
        const [role_name, description] = params;
        const id = ++dbRef.nextId;
        dbRef.roles.push({ id, role_name, description, created_at: new Date().toISOString() });
        return [{ insertId: id }];
      }

      if (q.startsWith('DELETE FROM role_permissions WHERE role_id = ?')) {
        dbRef.rolePermissions = dbRef.rolePermissions.filter(
          (rp) => rp.role_id !== Number(params[0])
        );
        return [{ affectedRows: 1 }];
      }

      if (q.startsWith('INSERT INTO role_permissions')) {
        dbRef.rolePermissions.push({
          role_id: Number(params[0]),
          permission_id: Number(params[1])
        });
        return [{ insertId: 1 }];
      }

      if (q.startsWith('INSERT INTO role_history')) {
        if (mockForceInsertFail) {
          throw new Error('SIMULATED_TX_FAILURE');
        }
        const [user_id, old_role_id, new_role_id, changed_by, reason] = params;
        const id = ++dbRef.nextId;
        dbRef.roleHistory.push({
          id,
          user_id,
          old_role_id,
          new_role_id,
          changed_by,
          reason,
          changed_at: new Date().toISOString()
        });
        return [{ insertId: id }];
      }

      if (q.startsWith('INSERT INTO user_lifecycle_events')) {
        const [user_id, event_type, performed_by, details] = params;
        const id = ++dbRef.nextId;
        dbRef.lifecycleEvents.push({
          id,
          user_id,
          event_type,
          performed_by,
          details,
          created_at: new Date().toISOString()
        });
        return [{ insertId: id }];
      }

      if (q.startsWith('INSERT INTO audit_logs')) {
        const [actor, target, action, description, ip, status, metadata] = params;
        const id = ++dbRef.nextId;
        dbRef.auditLogs.push({ id, actor, target, action, description, ip, status, metadata });
        return [{ insertId: id }];
      }

      if (q.startsWith('INSERT INTO user_sessions')) {
        const [user_id, token_identifier, expires_at] = params;
        const id = ++dbRef.nextId;
        dbRef.sessions.push({ id, user_id, token_identifier, expires_at, revoked_at: null });
        return [{ insertId: id }];
      }

      if (q.startsWith('INSERT INTO login_events')) {
        const [user_id, email_attempted, ip_address, event_type, success] = params;
        const id = ++dbRef.nextId;
        dbRef.loginEvents.push({ id, user_id, email_attempted, ip_address, event_type, success });
        return [{ insertId: id }];
      }

      if (q.startsWith('INSERT INTO security_events')) {
        const [user_id, event_type, ip_address, details] = params;
        const id = ++dbRef.nextId;
        dbRef.securityEvents.push({ id, user_id, event_type, ip_address, details });
        return [{ insertId: id }];
      }

      if (q.startsWith('INSERT INTO security_alerts')) {
        const [user_id, alert_type, severity, description, source_ip] = params;
        const id = ++dbRef.nextId;
        dbRef.securityAlerts.push({
          id,
          user_id,
          alert_type,
          severity,
          description,
          source_ip,
          status: 'Open'
        });
        return [{ insertId: id }];
      }

      if (q.startsWith('INSERT INTO alert_history')) {
        const id = ++dbRef.nextId;
        dbRef.alertHistory.push({ id });
        return [{ insertId: id }];
      }

      if (q.startsWith('UPDATE users SET failed_login_attempts = 0')) {
        const u = dbRef.users.find((x) => x.id === Number(params[0]));
        if (u) u.last_login = new Date().toISOString();
        return [{ affectedRows: 1 }];
      }

      if (q.startsWith('UPDATE users SET department = ?, designation = ?')) {
        const [dept, desig, id] = params;
        const u = dbRef.users.find((x) => x.id === Number(id));
        if (u) {
          u.department = dept;
          u.designation = desig;
        }
        return [{ affectedRows: 1 }];
      }

      if (q.startsWith("UPDATE users SET status = 'Deactivated', offboarded_at")) {
        const [reason, id] = params;
        const u = dbRef.users.find((x) => x.id === Number(id));
        if (u) {
          u.status = 'Deactivated';
          u.offboarded_at = new Date().toISOString();
          u.offboarding_reason = reason;
        }
        return [{ affectedRows: 1 }];
      }

      if (q.startsWith("UPDATE users SET status = 'Active', failed_login_attempts = 0")) {
        const u = dbRef.users.find((x) => x.id === Number(params[0]));
        if (u) u.status = 'Active';
        return [{ affectedRows: 1 }];
      }

      if (q.startsWith('UPDATE users SET password_hash = ?, must_change_password = 0')) {
        const [hash, id] = params;
        const u = dbRef.users.find((x) => x.id === Number(id));
        if (u) {
          u.password_hash = hash;
          u.must_change_password = 0;
        }
        return [{ affectedRows: 1 }];
      }

      if (q.startsWith('UPDATE user_sessions SET revoked_at = UTC_TIMESTAMP(3) WHERE user_id = ?')) {
        let count = 0;
        dbRef.sessions.forEach((s) => {
          if (s.user_id === Number(params[0]) && !s.revoked_at) {
            s.revoked_at = new Date().toISOString();
            count += 1;
          }
        });
        return [{ affectedRows: count }];
      }

      throw new Error(`Unhandled mock SQL in Phase 4 test: ${q}`);
    }
  };
}

jest.mock('../database/pool', () => ({
  getPool: () => mockMakeExecutor(mockDb),
  withTransaction: async (cb) => {
    const snapshot = JSON.parse(JSON.stringify(mockDb));
    try {
      return await cb(mockMakeExecutor(mockDb));
    } catch (err) {
      Object.assign(mockDb, snapshot);
      throw err;
    }
  },
  closePool: async () => {}
}));

const app = require('../app');

async function loginAs(email, password) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  return res.body.token;
}

describe('Phase 4: Lifecycle Orchestration, Users, Roles & Permissions (mocked DB)', () => {
  let hash;

  beforeAll(async () => {
    hash = await bcrypt.hash('StrongPass!2026', 10);
  });

  beforeEach(() => {
    mockResetDb(hash);
  });

  test('Onboarding never grants Administrator/Super Admin and emits escalation alert', async () => {
    const superToken = await loginAs('super@ulo.local', 'StrongPass!2026');

    const adminAttempt = await request(app)
      .post('/api/lifecycle/onboard')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        fullName: 'New Hire',
        email: 'newhire@ulo.local',
        temporaryPassword: 'TempStrong!Pass2026',
        department: 'Engineering',
        designation: 'Engineer',
        roleId: 2, // Administrator
        initialStatus: 'Pending'
      });

    expect(adminAttempt.status).toBe(403);
    expect(adminAttempt.body.error.code).toBe('ONBOARD_ADMIN_FORBIDDEN');
    expect(
      mockDb.securityAlerts.some((a) => a.alert_type === 'PRIVILEGE_ESCALATION_ATTEMPT')
    ).toBe(true);
  });

  test('Full lifecycle flow: Onboard Pending -> Approve -> Change Password -> Modify Role (immediate effect) -> Offboard (session revoked)', async () => {
    const hrToken = await loginAs('hr@ulo.local', 'StrongPass!2026');
    const adminToken = await loginAs('admin@ulo.local', 'StrongPass!2026');

    // 1. Onboard Pending Employee
    const onboardRes = await request(app)
      .post('/api/lifecycle/onboard')
      .set('Authorization', `Bearer ${hrToken}`)
      .send({
        fullName: 'Alice Worker',
        email: 'alice@ulo.local',
        temporaryPassword: 'TempStrong!Pass2026',
        department: 'Product',
        designation: 'Associate',
        roleId: 5, // Employee
        initialStatus: 'Pending'
      });

    expect(onboardRes.status).toBe(201);
    const aliceId = onboardRes.body.user.id;
    expect(onboardRes.body.user.status).toBe('Pending');
    expect(onboardRes.body.user.mustChangePassword).toBe(true);

    // Pending user cannot log in
    const pendingLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@ulo.local', password: 'TempStrong!Pass2026' });
    expect(pendingLogin.status).toBe(401);

    // 2. Approve Pending user to Active
    const approveRes = await request(app)
      .patch(`/api/users/${aliceId}/status`)
      .set('Authorization', `Bearer ${hrToken}`)
      .send({ status: 'Active', reason: 'HR onboarding approved' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.user.status).toBe('Active');

    // Alice logs in and sets permanent password
    let aliceToken = await loginAs('alice@ulo.local', 'TempStrong!Pass2026');
    const pwRes = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ currentPassword: 'TempStrong!Pass2026', newPassword: 'AlicePerm!Pass2026' });
    expect(pwRes.status).toBe(200);

    aliceToken = await loginAs('alice@ulo.local', 'AlicePerm!Pass2026');
    const beforeRoleChange = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(beforeRoleChange.body.user.permissions).toEqual(['profile.read']);

    // 3. HR Manager cannot grant Developer role because HR lacks dev.resource.access
    const hrEscalateRes = await request(app)
      .post('/api/lifecycle/modify-role')
      .set('Authorization', `Bearer ${hrToken}`)
      .send({
        userId: aliceId,
        newRoleId: 4,
        reason: 'Should be blocked due to unheld dev.resource.access'
      });
    expect(hrEscalateRes.status).toBe(403);

    // Administrator previews and executes Role Modification (Employee -> Developer)
    const previewRes = await request(app)
      .get(`/api/lifecycle/modify-role/preview?userId=${aliceId}&newRoleId=4`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.diff.added).toContain('dev.resource.access');

    // Execute Role Modification
    const modifyRes = await request(app)
      .post('/api/lifecycle/modify-role')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        userId: aliceId,
        newRoleId: 4, // Developer
        department: 'Engineering',
        designation: 'Software Engineer',
        reason: 'Internal transfer to Engineering'
      });
    expect(modifyRes.status).toBe(200);
    expect(modifyRes.body.user.permissions).toContain('dev.resource.access');

    // Role change applies IMMEDIATELY on Alice's existing token
    const afterRoleChange = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(afterRoleChange.status).toBe(200);
    expect(afterRoleChange.body.user.permissions).toContain('dev.resource.access');

    // 4. Offboard Alice -> revokes roles and sessions immediately
    const offboardRes = await request(app)
      .post('/api/lifecycle/offboard')
      .set('Authorization', `Bearer ${hrToken}`)
      .send({
        userId: aliceId,
        reason: 'Voluntary resignation'
      });
    expect(offboardRes.status).toBe(200);
    expect(offboardRes.body.status).toBe('Deactivated');
    expect(offboardRes.body.sessionsRevoked).toBeGreaterThanOrEqual(1);

    // Alice's old token is immediately rejected
    const afterOffboard = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect([401, 403]).toContain(afterOffboard.status);

    // User history contains onboarding, role modification, and offboarding
    const historyRes = await request(app)
      .get(`/api/users/${aliceId}/history`)
      .set('Authorization', `Bearer ${hrToken}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.roleHistory.length).toBeGreaterThanOrEqual(3);
    expect(historyRes.body.lifecycleEvents.length).toBeGreaterThanOrEqual(4);
  });

  test('Failed lifecycle transaction rolls back completely with zero partial state', async () => {
    const hrToken = await loginAs('hr@ulo.local', 'StrongPass!2026');
    const initialUserCount = mockDb.users.length;
    const initialAuditCount = mockDb.auditLogs.length;

    mockForceInsertFail = true;

    const failRes = await request(app)
      .post('/api/lifecycle/onboard')
      .set('Authorization', `Bearer ${hrToken}`)
      .send({
        fullName: 'Rollback Target',
        email: 'rollback@ulo.local',
        temporaryPassword: 'TempStrong!Pass2026',
        department: 'Finance',
        designation: 'Analyst',
        roleId: 5,
        initialStatus: 'Active'
      });

    expect(failRes.status).toBe(500);
    expect(mockDb.users.length).toBe(initialUserCount);
    expect(mockDb.users.some((u) => u.email === 'rollback@ulo.local')).toBe(false);
    expect(mockDb.auditLogs.length).toBe(initialAuditCount);
  });

  test('Administrator cannot grant unheld admin.manage permission; Super Admin can manage roles & permissions', async () => {
    const adminToken = await loginAs('admin@ulo.local', 'StrongPass!2026');
    const superToken = await loginAs('super@ulo.local', 'StrongPass!2026');

    // Administrator tries to grant admin.manage (id 13) to Developer role (id 4)
    const escalateRes = await request(app)
      .post('/api/roles/4/permissions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ permissionIds: [11, 12, 13] });
    expect(escalateRes.status).toBe(403);
    expect(escalateRes.body.error.code).toBe('PRIVILEGE_ESCALATION_FORBIDDEN');

    // Super Admin creates a custom role and views permissions
    const permsRes = await request(app)
      .get('/api/permissions')
      .set('Authorization', `Bearer ${superToken}`);
    expect(permsRes.status).toBe(200);
    expect(permsRes.body.data.length).toBe(13);

    const createRoleRes = await request(app)
      .post('/api/roles')
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        roleName: 'Auditor',
        description: 'Read-only IAM compliance auditor',
        permissionIds: [2, 11]
      });
    expect(createRoleRes.status).toBe(201);
    expect(createRoleRes.body.role.roleName).toBe('Auditor');
  });

  test('Last active Super Admin cannot be offboarded and users cannot self-offboard', async () => {
    const superToken = await loginAs('super@ulo.local', 'StrongPass!2026');

    const selfOffboard = await request(app)
      .post('/api/lifecycle/offboard')
      .set('Authorization', `Bearer ${superToken}`)
      .send({ userId: 1, reason: 'Self test' });
    expect(selfOffboard.status).toBe(403);

    // Promote Ops Admin (id=3) to Super Admin? Wait, let's test HR/another Super Admin trying to offboard id=1
    // First give Ops Admin Super Admin role via direct state so they have lifecycle.offboard + admin.manage
    mockDb.userRoles.push({ id: 99, user_id: 3, role_id: 1, assigned_by: 1 });
    // Now make id=3 Inactive so id=1 is the LAST active Super Admin, wait: id=3 needs to be active to authenticate,
    // so let's keep id=3 as Administrator without Super Admin role? Wait: Administrator lacks admin.manage!
    // Let's test via userService / lifecycleOrchestrator with another Super Admin? If there are 2 active Super Admins, id=1 is NOT the last!
    // So if id=3 is Administrator (not Super Admin) and tries to offboard id=1 -> 403 PRIVILEGE_ESCALATION_FORBIDDEN.
    // Let's test assertNotLastActiveSuperAdmin via an active user holding admin.manage without holding Super Admin role:
    mockDb.userRoles = mockDb.userRoles.filter((ur) => ur.id !== 99);
    mockDb.rolePermissions.push({ role_id: 2, permission_id: 13 }); // temp admin.manage on role 2 for test
    const adminToken = await loginAs('admin@ulo.local', 'StrongPass!2026');

    const lastSuperRes = await request(app)
      .post('/api/lifecycle/offboard')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: 1, reason: 'Attempt to offboard last active Super Admin' });
    expect(lastSuperRes.status).toBe(409);
    expect(lastSuperRes.body.error.code).toBe('LAST_SUPER_ADMIN_PROTECTED');
  });
});
