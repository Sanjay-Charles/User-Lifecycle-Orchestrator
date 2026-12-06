# Architecture — User Lifecycle Orchestrator (ULO)

## 1. Three-Tier System Design
```
┌───────────────────────────┐      HTTPS/JSON (Bearer JWT)      ┌──────────────────────────────┐
│  React SPA (Vite + TW)    │ ────────────────────────────────▶ │  Express REST API (Node.js)  │
│  - AuthContext & Guards   │                                   │  - Helmet, CORS, Rate Limit  │
│  - Recharts & Tailwind UI │ ◀──────────────────────────────── │  - Zod Validation & RBAC     │
└───────────────────────────┘                                   │  - Lifecycle Orchestrator    │
                                                                │  - Security Monitor & Cron   │
                                                                └──────────────┬───────────────┘
                                                                               │ mysql2 (UTC,
                                                                               │ parameterized)
                                                                               ▼
                                                                ┌──────────────────────────────┐
                                                                │  MySQL 8.0+ (InnoDB)         │
                                                                │  user_lifecycle_orchestrator │
                                                                │  - Least-privilege app user  │
                                                                │  - Append-only audit_logs    │
                                                                └──────────────────────────────┘
```

The frontend never connects directly to MySQL and never acts as a security boundary; UI permission gating is strictly for usability, while the backend enforces `authenticate()` and `requirePermission()` on every protected route.

---

## 2. Authentication, Session & RBAC Flow
1. **Login (`POST /api/auth/login`)**:
   - Validates input with Zod (`email`, `password`).
   - Enforces lockout expiration check, active account status, `bcryptjs` verification, and generic `401 Invalid email or password` responses (no user enumeration).
   - Creates a row in `user_sessions` with a UUID `token_identifier` (`jti`) and UTC `expires_at`, then returns a signed JWT (`sub`, `jti`).
2. **Per-Request Verification (`backend/middleware/auth.js`)**:
   - Verifies JWT signature & expiry.
   - Queries `user_sessions` joined with `users` to confirm: session exists, `revoked_at IS NULL`, `expires_at > UTC_TIMESTAMP(3)`, and `users.status === 'Active'`.
   - Loads current roles and effective permissions live from `user_roles → role_permissions → permissions` so role/permission changes take effect immediately.
   - Enforces `must_change_password = 1` by blocking all routes except `/api/auth/me`, `/api/auth/change-password`, and `/api/auth/logout`.
3. **Privilege & Safety Guards (`backend/security/rbac.js`)**:
   - Actors cannot grant permissions they do not hold (`assertActorHoldsPermissions`, `assertCanAssignRole`).
   - Actors cannot self-promote, self-modify roles, or self-offboard (`assertNotSelfTarget`).
   - Only `Super Admin` (`admin.manage`) can assign, modify, or offboard `Administrator` or `Super Admin`.
   - The last active `Super Admin` cannot be deactivated, offboarded, or demoted (`assertNotLastActiveSuperAdmin`).

---

## 3. Lifecycle Orchestration (`backend/services/lifecycleOrchestrator.js`)
All multi-table lifecycle operations run inside ACID transactions (`withTransaction`):
- **Onboarding**: Rejects `Administrator`/`Super Admin` assignment (`403 ONBOARD_ADMIN_FORBIDDEN` + `PRIVILEGE_ESCALATION_ATTEMPT` alert), checks duplicate email, hashes temporary password, sets `must_change_password = 1`, assigns approved role, writes `role_history`, `user_lifecycle_events`, and `audit_logs`.
- **Role Modification**: Supports dry-run permission diff preview (`GET /api/lifecycle/modify-role/preview`), updates department/designation/role atomically, writes `role_history`, `user_lifecycle_events`, and `audit_logs`.
- **Offboarding**: Sets `status = 'Deactivated'`, records `offboarded_at` & `offboarding_reason`, deletes `user_roles`, revokes all active `user_sessions`, and writes `role_history`, `user_lifecycle_events`, and `audit_logs`.

---

## 4. Rule-Based Security Monitoring & Scheduled Dormant Job
`backend/services/securityMonitor.js` evaluates deterministic rules (no AI claims):
1. **Repeated Failed Logins / Brute-Force Lockout**: 5 failed logins in 10 minutes or account lockout (`High`).
2. **Unseen IP Login**: Login from an IP not present in the user's last `KNOWN_IP_HISTORY_COUNT` successful logins (`Medium`).
3. **Disabled Account Login Attempt**: Login attempt against `Pending`, `Inactive`, `Deactivated`, or `Locked` account (`Medium`/`High`).
4. **Restricted Resource Access (`403`) & Unauthorized Admin Actions**: Missing permission on protected endpoints (`Medium`/`High`).
5. **Privilege Escalation Attempts**: Attempting to assign admin during onboarding or grant unheld permissions (`Critical`).
6. **Dormant Account Activity & Scheduled Scan**:
   - `evaluateDormantActivityOnLogin`: Flags `High` alert if an account logs in after exceeding `DORMANT_ACCOUNT_DAYS` (default `60`).
   - `backend/services/scheduler.js`: Uses `node-cron` in UTC (`DORMANT_JOB_CRON`, default `'0 * * * *'`) to run `detectDormantAccounts()`. Idempotent per user: skips creating a new `DORMANT_ACCOUNT_DETECTED` alert if an `Open` or `Investigating` alert already exists.
