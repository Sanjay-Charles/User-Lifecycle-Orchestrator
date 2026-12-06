# Project Brief: User Lifecycle Orchestrator (ULO)

## Overview
User Lifecycle Orchestrator (ULO) is an enterprise Identity and Access Management (IAM) web platform built to automate and govern the complete identity lifecycle:
**onboarding -> role assignment -> access management -> role modification -> security monitoring -> offboarding**.

All metrics, security events, alerts, audit records, and lifecycle history must come strictly from real MySQL database data. No fake/hardcoded stats, no sample security events shown as real, and no claims of AI-based detection or external-system integrations.

---

## Architecture & Stack
- **Three-tier architecture**: React -> REST API -> MySQL. The frontend never accesses the database directly.
- **Frontend**: React, Tailwind CSS, React Router, Axios, Recharts (`frontend/src/{components,pages,layouts,services,hooks,context}`).
- **Backend**: Node.js, Express, REST, JWT (`jsonwebtoken`), `bcryptjs`, `joi` or `zod`, `helmet`, `express-rate-limit`, `dotenv`, `cors`, `mysql2` (parameterized queries only), `node-cron` (`backend/{controllers,routes,middleware,services,database,security,utils,app.js}`).
- **Database**: MySQL (`user_lifecycle_orchestrator`), with `database/{schema.sql,seed.sql,README.md}`.
- **Tests**: Jest + Supertest. No Python.
- **Docs**: `docs/{architecture.md,database-design.md,API-documentation.md,decisions.md}`, `README.md`, `.env.example`, `.gitignore`.

---

## Database Schema & Security Controls
Database name: `user_lifecycle_orchestrator` (UTC timestamps everywhere, foreign keys, indexes, unique constraints, sensible cascades).

Tables:
1. `users(id, full_name, email unique, password_hash, department, designation, status[Active|Pending|Inactive|Deactivated|Locked], created_at, updated_at, last_login, failed_login_attempts, locked_until, must_change_password, offboarded_at, offboarding_reason)`
2. `roles(id, role_name unique, description, created_at)`
3. `permissions(id, permission_name unique, description)`
4. `user_roles(id, user_id, role_id, assigned_by, assigned_at)`
5. `role_permissions(id, role_id, permission_id)`
6. `audit_logs(id, actor_user_id, target_user_id, action, description, ip_address, status, created_at, metadata)` (safe metadata only — never passwords, hashes, JWTs, or session tokens)
7. `security_alerts(id, user_id, alert_type, severity[Low|Medium|High|Critical], description, source_ip, status[Open|Investigating|Resolved], investigation_notes, created_at, resolved_at)`
8. `login_events(id, user_id, email_attempted, ip_address, event_type, success, created_at)`
9. `user_sessions(id, user_id, token_identifier, created_at, expires_at, revoked_at)`
10. `security_events(id, user_id, event_type, ip_address, details, created_at)`
11. `role_history(id, user_id, old_role_id, new_role_id, changed_by, reason, changed_at)`
12. `alert_history(id, alert_id, changed_by, old_status, new_status, note, created_at)`
13. `user_lifecycle_events(id, user_id, event_type, performed_by, details, created_at)`

Database accounts & immutability:
- Privileged account for schema/migrations (`DB_ADMIN_USER` / `DB_ADMIN_PASSWORD`).
- Restricted application account (`DB_USER` / `DB_PASSWORD`) with only `SELECT` and `INSERT` on `audit_logs` (no `UPDATE`/`DELETE`).
- Database triggers blocking `UPDATE` and `DELETE` on `audit_logs` as defense in depth.
- No API endpoint may edit or delete audit logs.
- `schema.sql`: tables, relationships, indexes, triggers.
- `seed.sql`: default roles, permissions, role-permission mappings only (NO password hashes in SQL).
- Idempotent backend admin bootstrap script: reads initial admin email and password from environment variables, hashes with bcrypt, creates the initial Super Admin, never prints password/hash, and never silently resets/overwrites an existing admin.

---

## Roles & Permissions
Roles:
- **Super Admin**: all permissions, including managing Administrators.
- **Administrator**: manage users, assign roles, modify permissions, offboard, view audit logs.
- **HR Manager**: create/update employees, initiate onboarding/offboarding.
- **Security Analyst**: view/investigate alerts, review security logs.
- **Developer**: development resources / standard read access as defined.
- **Employee**: own profile, own role, own permissions.

Permissions (examples & core set):
`user.create`, `user.read`, `user.update`, `user.deactivate`, `role.assign`, `role.manage`, `permission.manage`, `lifecycle.onboard`, `lifecycle.modify`, `lifecycle.offboard`, `alert.view`, `alert.manage`, `audit.view`, `report.view`.

Authorization rules:
- `requirePermission('x')` middleware on every protected route.
- Users cannot grant permissions they lack, self-promote, or self-offboard.
- The last active Super Admin cannot be deactivated or offboarded.
- Role changes apply immediately to subsequent requests.
- Display effective permissions per user.

---

## Authentication, Sessions, and Security Controls
- Email/password login with `bcryptjs`; JWT with expiry; logout; change-password; password policy; forced password change on first login (`must_change_password`).
- Generic login errors (prevent user enumeration).
- Account lockout after 5 failed logins for 15 minutes (all thresholds configurable via validated env/config).
- Server-side session tracking in `user_sessions`. On EVERY authenticated request verify: token signature, session not revoked (`revoked_at IS NULL` and not expired), user status `Active`, and current permissions loaded from DB.
- Logout, password change, deactivation, offboarding, and security-triggered revocation invalidate sessions immediately.
- Explicit trusted CORS frontend origin, credentials only when needed, never wildcard with credentials.
- `helmet`, `express-rate-limit` on auth routes, strict input validation and sanitization everywhere, XSS protection, `trust proxy` configured safely.
- Centralized error-handling middleware with consistent response shape and HTTP status codes. Never return stack traces, DB errors, or secrets to clients.
- Never store passwords, hashes, JWTs, or session tokens in audit logs or API responses.

---

## Lifecycle Orchestration (`backend/services/lifecycleOrchestrator.js`)
Coordinates onboarding, role changes, account modification, offboarding, policy checks, session revocation, lifecycle history, and audit logging.
- Controllers remain thin (validate and delegate to services).
- DB transactions for all multi-record operations; full rollback on failure (no partial lifecycle state).
- **Onboard**: validate, check duplicate email, create user, assign department & approved role (never auto-admin), grant role permissions, status `Active` or `Pending` (`Pending` cannot log in until approved), audit log, lifecycle event.
- **Modify role**: select employee, new department/designation, new role; preview current vs proposed permissions; confirm; update; revoke old and grant new permissions; write `role_history`, `user_lifecycle_events`, and `audit_logs`.
- **Offboard**: display roles and permissions, confirm, set status `Deactivated`, revoke roles, revoke all sessions, record `offboarded_at` and `offboarding_reason`, write `user_lifecycle_events` and `audit_logs`.

---

## Security Monitoring & Scheduled Job (Rule-Based, Configurable)
Detections:
1. 5 failed logins in 10 minutes
2. Logins from an IP not seen in the user's last N successful logins
3. Restricted-resource access attempts (403 events)
4. Disabled/inactive/deactivated/pending/locked users attempting login
5. Unauthorized admin actions
6. Permission escalation attempts
7. Dormant accounts with unexpected activity

Flow: `security_event` -> rule evaluation -> `security_alerts` (with severity) -> `audit_logs` -> dashboard.
- **Dormant-account detection**: scheduled, idempotent `node-cron` backend job (default threshold 60 days, configurable, UTC). Creates no duplicate open/active alerts for the same user/condition and records detection event + alert in `security_events`, `security_alerts`, and `audit_logs`.
- **Alerts**: list, filter by severity and type, show affected user/timestamp/source IP, set `Investigating` or `Resolved`, add investigation notes, record `alert_history`.

---

## API Endpoints
- Auth: `POST /api/auth/login`, `POST /api/auth/logout`, `POST /api/auth/change-password`, `GET /api/auth/me`
- Users: `GET /api/users`, `POST /api/users`, `GET /api/users/:id`, `PUT /api/users/:id`, `PATCH /api/users/:id/status`, `GET /api/users/:id/history`, `POST /api/users/:id/roles`, `DELETE /api/users/:id/roles/:roleId`
- Roles/Permissions: `GET /api/roles`, `POST /api/roles`, `PUT /api/roles/:id`, `GET /api/permissions`, `POST /api/roles/:id/permissions`
- Lifecycle: `POST /api/lifecycle/onboard`, `POST /api/lifecycle/modify-role`, `POST /api/lifecycle/offboard`
- Security: `GET /api/security/alerts`, `PATCH /api/security/alerts/:id`, `GET /api/security/events`
- Audit: `GET /api/audit-logs`
- Dashboard: `GET /api/dashboard/stats`, `GET /api/dashboard/recent-activity`
- Reports: `GET /api/reports/users`, `GET /api/reports/security`, `GET /api/reports/lifecycle` (CSV export)

---

## Frontend Pages & UX
Dark navy/charcoal cybersecurity UI with blue accents, responsive sidebar (desktop & mobile), reusable components, loading/empty/success/error states.
Pages:
- Login
- Dashboard (total/active/inactive/pending users, recently offboarded, total alerts, high/critical alerts, recent login failures, recent lifecycle activity, user & alert charts via Recharts, recent activity table, quick actions)
- User Management, Add User, User Profile
- Role Management, Permission Management
- Onboarding, Role Modification, Offboarding
- Security Monitoring, Security Alerts
- Audit Logs
- Reports

---

## Required Tests & Final Quality Gate
Tests (Jest + Supertest):
- Offboarded or revoked user's old token returns 401/403
- User lacking a permission gets 403 from the API
- 5 failed logins lock the account and create an alert
- `UPDATE`/`DELETE` on `audit_logs` fails at DB level
- Onboarding never grants admin
- Role change updates permissions immediately
- Logout and password change revoke sessions
- Failed lifecycle operation rolls back fully
- Dormant job creates no duplicate alerts
- SQL injection attempts are rejected

Quality Gate:
- Backend tests, frontend tests, linting, and production builds pass
- Clean DB verification of schema, seed, and bootstrap
- Zero fabricated dashboard stats/events
- README, API docs, architecture docs, and database docs match implementation
