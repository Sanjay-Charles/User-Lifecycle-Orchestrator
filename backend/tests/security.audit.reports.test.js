const request = require('supertest');
const bcrypt = require('bcryptjs');

const mockState5 = {
  users: [],
  roles: [
    { id: 1, role_name: 'Security Analyst' },
    { id: 2, role_name: 'Employee' }
  ],
  permissions: [
    { id: 1, permission_name: 'user.read' },
    { id: 2, permission_name: 'alert.view' },
    { id: 3, permission_name: 'alert.manage' },
    { id: 4, permission_name: 'audit.view' },
    { id: 5, permission_name: 'report.view' },
    { id: 6, permission_name: 'profile.read' }
  ],
  rolePermissions: [
    { role_id: 1, permission_id: 1 },
    { role_id: 1, permission_id: 2 },
    { role_id: 1, permission_id: 3 },
    { role_id: 1, permission_id: 4 },
    { role_id: 1, permission_id: 5 },
    { role_id: 1, permission_id: 6 },
    { role_id: 2, permission_id: 6 }
  ],
  userRoles: [
    { id: 1, user_id: 1, role_id: 1 },
    { id: 2, user_id: 2, role_id: 2 },
    { id: 3, user_id: 3, role_id: 2 }
  ],
  sessions: [],
  loginEvents: [],
  securityEvents: [],
  securityAlerts: [],
  alertHistory: [],
  auditLogs: [],
  lifecycleEvents: [],
  nextId: 100
};

function mockResetState5(hash) {
  const ninetyDaysAgo = new Date(Date.now() - 90 * 86400 * 1000).toISOString();
  const nowIso = new Date().toISOString();

  mockState5.users = [
    {
      id: 1,
      full_name: 'Sec Analyst',
      email: 'analyst@ulo.local',
      password_hash: hash,
      department: 'Security',
      designation: 'Security Analyst',
      status: 'Active',
      created_at: nowIso,
      last_login: nowIso,
      failed_login_attempts: 0,
      locked_until: null,
      must_change_password: 0,
      offboarded_at: null,
      offboarding_reason: null
    },
    {
      id: 2,
      full_name: '=CMD() Employee',
      email: 'emp@ulo.local',
      password_hash: hash,
      department: 'Engineering',
      designation: 'Developer',
      status: 'Active',
      created_at: nowIso,
      last_login: nowIso,
      failed_login_attempts: 0,
      locked_until: null,
      must_change_password: 0,
      offboarded_at: null,
      offboarding_reason: null
    },
    {
      id: 3,
      full_name: 'Dormant User',
      email: 'dormant@ulo.local',
      password_hash: hash,
      department: 'Finance',
      designation: 'Analyst',
      status: 'Active',
      created_at: ninetyDaysAgo,
      last_login: ninetyDaysAgo,
      failed_login_attempts: 0,
      locked_until: null,
      must_change_password: 0,
      offboarded_at: null,
      offboarding_reason: null
    }
  ];

  mockState5.sessions = [];
  mockState5.loginEvents = [
    {
      id: 1,
      user_id: 2,
      email_attempted: 'emp@ulo.local',
      ip_address: '10.10.10.10',
      event_type: 'LOGIN_SUCCESS',
      success: 1,
      created_at: nowIso
    }
  ];
  mockState5.securityEvents = [];
  mockState5.securityAlerts = [];
  mockState5.alertHistory = [];
  mockState5.auditLogs = [];
  mockState5.lifecycleEvents = [
    {
      id: 1,
      user_id: 2,
      event_type: 'USER_ONBOARDED',
      performed_by: 1,
      details: '{"role":"Employee"}',
      created_at: nowIso
    }
  ];
}

function mockMakeExec5(db) {
  return {
    async execute(sql, params = []) {
      const q = sql.replace(/\s+/g, ' ').trim();

      if (q.startsWith('SELECT id, full_name, email, password_hash')) {
        const u = db.users.find((x) => x.email === params[0]);
        return [u ? [{ ...u }] : []];
      }

      if (q.startsWith('SELECT s.id AS session_id')) {
        const [jti, userId] = params;
        const s = db.sessions.find((x) => x.token_identifier === jti && x.user_id === Number(userId));
        if (!s) return [[]];
        const u = db.users.find((x) => x.id === s.user_id);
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
        const uid = Number(params[0]);
        return [
          db.userRoles
            .filter((ur) => ur.user_id === uid)
            .map((ur) => db.roles.find((r) => r.id === ur.role_id))
            .filter(Boolean)
        ];
      }

      if (q.startsWith('SELECT DISTINCT p.permission_name FROM user_roles')) {
        const uid = Number(params[0]);
        const rIds = db.userRoles.filter((ur) => ur.user_id === uid).map((ur) => ur.role_id);
        const pIds = new Set(
          db.rolePermissions.filter((rp) => rIds.includes(rp.role_id)).map((rp) => rp.permission_id)
        );
        return [
          db.permissions
            .filter((p) => pIds.has(p.id))
            .map((p) => ({ permission_name: p.permission_name }))
        ];
      }

      if (q.startsWith('SELECT ip_address FROM login_events')) {
        const uid = Number(params[0]);
        return [
          db.loginEvents
            .filter((e) => e.user_id === uid && e.success === 1)
            .slice(-5)
            .map((e) => ({ ip_address: e.ip_address }))
        ];
      }

      if (q.startsWith('SELECT id, email, full_name, last_login, created_at FROM users WHERE status =')) {
        const days = Number(params[0]);
        const cutoff = Date.now() - days * 86400 * 1000;
        return [
          db.users.filter((u) => {
            if (u.status !== 'Active') return false;
            const ref = new Date(u.last_login || u.created_at).getTime();
            return ref < cutoff;
          })
        ];
      }

      if (q.startsWith('SELECT id FROM security_alerts')) {
        const uid = Number(params[0]);
        const alertType = params[1] || 'DORMANT_ACCOUNT_DETECTED';
        return [
          db.securityAlerts
            .filter(
              (a) =>
                a.user_id === uid &&
                a.alert_type === alertType &&
                ['Open', 'Investigating'].includes(a.status)
            )
            .map((a) => ({ id: a.id }))
        ];
      }

      if (q.startsWith('SELECT COUNT(*) AS total FROM security_alerts')) {
        return [[{ total: db.securityAlerts.length }]];
      }

      if (q.startsWith('SELECT sa.id, sa.user_id, u.email AS user_email, u.full_name AS user_name')) {
        if (q.includes('WHERE sa.id = ?')) {
          const a = db.securityAlerts.find((x) => x.id === Number(params[0]));
          if (!a) return [[]];
          const u = db.users.find((usr) => usr.id === a.user_id);
          return [[{ ...a, user_email: u?.email || null, user_name: u?.full_name || null }]];
        }
        return [
          db.securityAlerts
            .filter((a) => (!params.includes('High') || a.severity === 'High'))
            .map((a) => {
              const u = db.users.find((usr) => usr.id === a.user_id);
              return { ...a, user_email: u?.email || null, user_name: u?.full_name || null };
            })
        ];
      }

      if (q.startsWith('SELECT id, user_id, alert_type, severity, status, investigation_notes')) {
        const a = db.securityAlerts.find((x) => x.id === Number(params[0]));
        return [a ? [{ ...a }] : []];
      }

      if (q.startsWith('SELECT ah.id, ah.changed_by')) {
        const alertId = Number(params[0]);
        return [
          db.alertHistory
            .filter((h) => h.alert_id === alertId)
            .map((h) => {
              const actor = db.users.find((u) => u.id === h.changed_by);
              return { ...h, changed_by_email: actor?.email || null };
            })
        ];
      }

      if (q.startsWith('SELECT COUNT(*) AS total FROM security_events')) {
        return [[{ total: db.securityEvents.length }]];
      }

      if (q.startsWith('SELECT se.id, se.user_id')) {
        return [
          db.securityEvents.map((se) => {
            const u = db.users.find((usr) => usr.id === se.user_id);
            return { ...se, user_email: u?.email || null, user_name: u?.full_name || null };
          })
        ];
      }

      if (q.startsWith('SELECT COUNT(*) AS total FROM audit_logs')) {
        return [[{ total: db.auditLogs.length }]];
      }

      if (q.startsWith('SELECT al.id, al.actor_user_id')) {
        return [
          db.auditLogs.map((al) => ({
            ...al,
            actor_email: db.users.find((u) => u.id === al.actor_user_id)?.email || null,
            target_email: db.users.find((u) => u.id === al.target_user_id)?.email || null
          }))
        ];
      }

      // Dashboard queries
      if (q.startsWith('SELECT status, COUNT(*) AS count FROM users GROUP BY status')) {
        const map = {};
        db.users.forEach((u) => {
          map[u.status] = (map[u.status] || 0) + 1;
        });
        return [Object.entries(map).map(([status, count]) => ({ status, count }))];
      }

      if (q.startsWith("SELECT COUNT(*) AS count FROM users WHERE status = 'Deactivated'")) {
        return [[{ count: db.users.filter((u) => u.status === 'Deactivated').length }]];
      }

      if (q.startsWith('SELECT department, COUNT(*) AS count FROM users')) {
        const map = {};
        db.users.forEach((u) => {
          map[u.department] = (map[u.department] || 0) + 1;
        });
        return [Object.entries(map).map(([department, count]) => ({ department, count }))];
      }

      if (q.startsWith('SELECT status, COUNT(*) AS count FROM security_alerts GROUP BY status')) {
        const map = {};
        db.securityAlerts.forEach((a) => {
          map[a.status] = (map[a.status] || 0) + 1;
        });
        return [Object.entries(map).map(([status, count]) => ({ status, count }))];
      }

      if (q.startsWith('SELECT severity, COUNT(*) AS count FROM security_alerts GROUP BY severity')) {
        const map = {};
        db.securityAlerts.forEach((a) => {
          map[a.severity] = (map[a.severity] || 0) + 1;
        });
        return [Object.entries(map).map(([severity, count]) => ({ severity, count }))];
      }

      if (q.startsWith("SELECT COUNT(*) AS count FROM security_alerts WHERE severity IN ('High', 'Critical')")) {
        const count = db.securityAlerts.filter(
          (a) => ['High', 'Critical'].includes(a.severity) && ['Open', 'Investigating'].includes(a.status)
        ).length;
        return [[{ count }]];
      }

      if (q.startsWith('SELECT COUNT(*) AS count FROM login_events WHERE success = 0')) {
        return [[{ count: db.loginEvents.filter((e) => e.success === 0).length }]];
      }

      if (q.startsWith('SELECT COUNT(*) AS count FROM user_lifecycle_events')) {
        return [[{ count: db.lifecycleEvents.length }]];
      }

      if (q.startsWith("SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day")) {
        return [[{ day: new Date().toISOString().slice(0, 10), count: db.lifecycleEvents.length }]];
      }

      if (q.startsWith('SELECT al.id, al.action')) {
        return [db.auditLogs.slice(-15).reverse()];
      }

      if (q.startsWith('SELECT le.id, le.user_id')) {
        return [db.lifecycleEvents.slice(-15).reverse()];
      }

      if (q.startsWith('SELECT sa.id, sa.user_id, u.email AS user_email, sa.alert_type')) {
        return [db.securityAlerts.slice(-15).reverse()];
      }

      // Report queries
      if (q.startsWith('SELECT u.id, u.full_name, u.email, u.department, u.designation, u.status, GROUP_CONCAT')) {
        return [
          db.users.map((u) => ({
            ...u,
            roles: 'Employee'
          }))
        ];
      }

      if (q.startsWith('SELECT sa.id, u.email AS user_email, sa.alert_type')) {
        return [
          db.securityAlerts.map((a) => ({
            ...a,
            user_email: db.users.find((u) => u.id === a.user_id)?.email || null
          }))
        ];
      }

      if (q.startsWith('SELECT le.id, u.email AS target_email')) {
        return [
          db.lifecycleEvents.map((le) => ({
            ...le,
            target_email: db.users.find((u) => u.id === le.user_id)?.email || null,
            target_name: db.users.find((u) => u.id === le.user_id)?.full_name || null,
            performed_by_email: db.users.find((u) => u.id === le.performed_by)?.email || null
          }))
        ];
      }

      // Writes
      if (q.startsWith('UPDATE users SET failed_login_attempts = 0')) {
        const u = db.users.find((x) => x.id === Number(params[0]));
        if (u) u.last_login = new Date().toISOString();
        return [{ affectedRows: 1 }];
      }

      if (q.startsWith('INSERT INTO user_sessions')) {
        const [user_id, token_identifier, expires_at] = params;
        const id = ++db.nextId;
        db.sessions.push({ id, user_id, token_identifier, expires_at, revoked_at: null });
        return [{ insertId: id }];
      }

      if (q.startsWith('INSERT INTO login_events')) {
        const [user_id, email_attempted, ip_address, event_type, success] = params;
        const id = ++db.nextId;
        db.loginEvents.push({
          id,
          user_id,
          email_attempted,
          ip_address,
          event_type,
          success,
          created_at: new Date().toISOString()
        });
        return [{ insertId: id }];
      }

      if (q.startsWith('INSERT INTO security_events')) {
        const [user_id, event_type, ip_address, details] = params;
        const id = ++db.nextId;
        db.securityEvents.push({
          id,
          user_id,
          event_type,
          ip_address,
          details,
          created_at: new Date().toISOString()
        });
        return [{ insertId: id }];
      }

      if (q.startsWith('INSERT INTO security_alerts')) {
        const [user_id, alert_type, severity, description, source_ip] = params;
        const id = ++db.nextId;
        db.securityAlerts.push({
          id,
          user_id,
          alert_type,
          severity,
          description,
          source_ip,
          status: 'Open',
          investigation_notes: null,
          created_at: new Date().toISOString(),
          resolved_at: null
        });
        return [{ insertId: id }];
      }

      if (q.startsWith('UPDATE security_alerts SET status = ?')) {
        const [status, notes, resolvedAt, alertId] = params;
        const a = db.securityAlerts.find((x) => x.id === Number(alertId));
        if (a) {
          a.status = status;
          a.investigation_notes = notes;
          a.resolved_at = resolvedAt;
        }
        return [{ affectedRows: 1 }];
      }

      if (q.startsWith('INSERT INTO alert_history')) {
        const [alert_id, changed_by, old_status, new_status, note] = params;
        const id = ++db.nextId;
        db.alertHistory.push({
          id,
          alert_id: Number(alert_id),
          changed_by,
          old_status,
          new_status,
          note,
          created_at: new Date().toISOString()
        });
        return [{ insertId: id }];
      }

      if (q.startsWith('INSERT INTO audit_logs')) {
        const [actor_user_id, target_user_id, action, description, ip_address, status, metadata] = params;
        const id = ++db.nextId;
        db.auditLogs.push({
          id,
          actor_user_id,
          target_user_id,
          action,
          description,
          ip_address,
          status,
          metadata,
          created_at: new Date().toISOString()
        });
        return [{ insertId: id }];
      }

      throw new Error(`Unhandled mock SQL in Phase 5 test: ${q}`);
    }
  };
}

jest.mock('../database/pool', () => ({
  getPool: () => mockMakeExec5(mockState5),
  withTransaction: async (cb) => cb(mockMakeExec5(mockState5)),
  closePool: async () => {}
}));

const app = require('../app');
const { runDormantDetectionJobNow } = require('../services/scheduler');

async function loginAs(email, password, forwardedIp) {
  const req = request(app).post('/api/auth/login').send({ email, password });
  if (forwardedIp) {
    req.set('X-Forwarded-For', forwardedIp);
  }
  const res = await req;
  return res.body.token;
}

describe('Phase 5: Security Monitoring, Alerts, Audit Logs, Dormant Job, Dashboard & Reports (mocked DB)', () => {
  let hash;

  beforeAll(async () => {
    hash = await bcrypt.hash('StrongPass!2026', 10);
  });

  beforeEach(() => {
    mockResetState5(hash);
  });

  test('Dormant account job detects inactive user once and creates zero duplicate alerts on repeat runs', async () => {
    const firstRun = await runDormantDetectionJobNow({ thresholdDays: 60 });
    expect(firstRun.scannedCount).toBe(1);
    expect(firstRun.alertsCreated).toBe(1);
    expect(firstRun.skippedExisting).toBe(0);

    const secondRun = await runDormantDetectionJobNow({ thresholdDays: 60 });
    expect(secondRun.scannedCount).toBe(1);
    expect(secondRun.alertsCreated).toBe(0);
    expect(secondRun.skippedExisting).toBe(1);

    expect(
      mockState5.securityAlerts.filter((a) => a.alert_type === 'DORMANT_ACCOUNT_DETECTED').length
    ).toBe(1);
  });

  test('Dormant account logging in unexpectedly generates High DORMANT_ACCOUNT_ACTIVITY alert', async () => {
    await loginAs('dormant@ulo.local', 'StrongPass!2026');
    expect(
      mockState5.securityAlerts.some(
        (a) => a.alert_type === 'DORMANT_ACCOUNT_ACTIVITY' && a.severity === 'High'
      )
    ).toBe(true);
  });

  test('New IP login detection creates Medium alert when logging in from an unseen IP', async () => {
    // Enable trust proxy in app or check socket IP: emp@ulo.local has prior login from 10.10.10.10,
    // so logging in from Express test client IP (::1 / 127.0.0.1) is unseen!
    await loginAs('emp@ulo.local', 'StrongPass!2026');
    expect(
      mockState5.securityAlerts.some(
        (a) => a.alert_type === 'NEW_IP_LOGIN' && a.severity === 'Medium'
      )
    ).toBe(true);
  });

  test('Security Analyst can list alerts, filter, investigate/resolve with history, and trigger dormant scan', async () => {
    const analystToken = await loginAs('analyst@ulo.local', 'StrongPass!2026');
    const empToken = await loginAs('emp@ulo.local', 'StrongPass!2026');

    // Employee blocked from alerts
    const empBlocked = await request(app)
      .get('/api/security/alerts')
      .set('Authorization', `Bearer ${empToken}`);
    expect(empBlocked.status).toBe(403);

    // Run dormant scan endpoint as analyst
    const scanRes = await request(app)
      .post('/api/security/dormant-scan')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(scanRes.status).toBe(200);
    expect(scanRes.body.summary.alertsCreated).toBe(1);

    const listRes = await request(app)
      .get('/api/security/alerts')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(2);

    const targetAlertId = listRes.body.data[0].id;
    const patchRes = await request(app)
      .patch(`/api/security/alerts/${targetAlertId}`)
      .set('Authorization', `Bearer ${analystToken}`)
      .send({
        status: 'Resolved',
        investigationNotes: 'Verified with user and IT helpdesk'
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.alert.status).toBe('Resolved');
    expect(patchRes.body.alert.resolved_at).toBeTruthy();
    expect(patchRes.body.alert.history.length).toBeGreaterThanOrEqual(2);

    const eventsRes = await request(app)
      .get('/api/security/events')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.data.length).toBeGreaterThanOrEqual(1);
  });

  test('Audit logs are read-only and Dashboard stats return real DB counts scoped by permissions', async () => {
    const analystToken = await loginAs('analyst@ulo.local', 'StrongPass!2026');
    const empToken = await loginAs('emp@ulo.local', 'StrongPass!2026');

    const auditRes = await request(app)
      .get('/api/audit-logs')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThanOrEqual(1);

    // No mutable routes on audit-logs
    const deleteAudit = await request(app)
      .delete('/api/audit-logs/1')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(deleteAudit.status).toBe(404);

    // Analyst sees real user/alert stats
    const statsRes = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.users.total).toBe(3);
    expect(statsRes.body.users.active).toBe(3);

    // Employee does NOT receive org-wide user/alert totals
    const empStats = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${empToken}`);
    expect(empStats.status).toBe(200);
    expect(empStats.body.users).toBeNull();
    expect(empStats.body.alerts).toBeNull();

    const activityRes = await request(app)
      .get('/api/dashboard/recent-activity')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(activityRes.status).toBe(200);
    expect(Array.isArray(activityRes.body.auditActivity)).toBe(true);
  });

  test('Reports export valid CSV with formula injection neutralization', async () => {
    const analystToken = await loginAs('analyst@ulo.local', 'StrongPass!2026');

    const usersCsv = await request(app)
      .get('/api/reports/users?format=csv')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(usersCsv.status).toBe(200);
    expect(usersCsv.headers['content-type']).toContain('text/csv');
    expect(usersCsv.text).toContain("'=CMD() Employee");

    const secCsv = await request(app)
      .get('/api/reports/security?format=csv')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(secCsv.status).toBe(200);
    expect(secCsv.headers['content-type']).toContain('text/csv');

    const lifeCsv = await request(app)
      .get('/api/reports/lifecycle?format=csv')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(lifeCsv.status).toBe(200);
    expect(lifeCsv.text).toContain('USER_ONBOARDED');
  });
});
