# Architecture & Implementation Decisions

## ADR-001: Project Layout & Package Management
- **Decision**: Separate `backend/` (CommonJS Node.js/Express for clean Jest + Supertest compatibility) and `frontend/` (Vite + React + Tailwind CSS) packages, plus a root `package.json` with unified scripts (`dev:*`, `db:setup`, `db:bootstrap`, `test`, `lint`, `build`).
- **Rationale**: Keeps backend and frontend dependencies cleanly isolated while enabling single-command verification and production builds.

## ADR-002: Validation Library
- **Decision**: Use `zod` for request body, query, and environment variable validation (`backend/utils/config.js`).
- **Rationale**: Type-safe schema validation with clear error formatting and strict key handling to prevent mass-assignment and misconfigured security thresholds.

## ADR-003: Token & Session Architecture
- **Decision**: Track every issued JWT's unique `token_identifier` (`jti`) in `user_sessions` and verify signature, `revoked_at IS NULL`, `expires_at`, user `status === 'Active'`, and current DB permissions on every authenticated request.
- **Rationale**: Guarantees immediate session invalidation on logout, password change, deactivation, offboarding, or security-triggered revocation without relying on JWT expiry alone.

## ADR-004: Database Privileges & Audit Log Immutability
- **Decision**: Separate privileged setup credentials (`DB_ADMIN_USER`) from runtime application credentials (`DB_USER`). The runtime application account receives `SELECT, INSERT, UPDATE, DELETE` on operational tables, and strictly `SELECT, INSERT` on `audit_logs`. In addition, `BEFORE UPDATE` and `BEFORE DELETE` triggers on `audit_logs` raise `SQLSTATE '45000'`. Foreign keys on `audit_logs` (`actor_user_id`, `target_user_id`) use `ON DELETE RESTRICT` so users with audit trails cannot be hard-deleted (which would otherwise trigger an implicit `UPDATE` if `SET NULL` were used).
- **Rationale**: Enforces append-only audit integrity at both the privilege layer and trigger layer (defense in depth).

## ADR-005: UTC Timestamps
- **Decision**: Configure `mysql2` connection pools with `timezone: 'Z'` and define all timestamp columns as `DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3)`.
- **Rationale**: Prevents timezone drift and ensures deterministic lockout windows and dormant-account calculations across environments.

## ADR-006: Admin Bootstrap Safety
- **Decision**: `backend/database/bootstrapAdmin.js` reads `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, and `BOOTSTRAP_ADMIN_NAME` from environment variables, validates password policy via `backend/utils/passwordPolicy.js`, hashes with `bcryptjs`, and inserts the Super Admin inside a transaction only if no Super Admin exists (and email is unused). Never prints credentials or hashes, and never resets an existing admin.
- **Rationale**: Satisfies idempotency and prevents accidental privilege reset or credential leakage.

## ADR-007: Role & Permission Model Baseline
- **Decision**: Seed 6 roles (`Super Admin`, `Administrator`, `HR Manager`, `Security Analyst`, `Developer`, `Employee`) and 17 permissions (`user.*`, `role.*`, `permission.manage`, `lifecycle.*`, `alert.*`, `audit.view`, `report.view`, `profile.read`, `dev.resource.access`, `admin.manage`). `admin.manage` is exclusive to `Super Admin` so `Administrator` cannot manage or escalate to `Super Admin`.
- **Rationale**: Enforces least privilege and clear separation between `Super Admin` and `Administrator`.

## ADR-008: Bearer Token Transport vs Cookies
- **Decision**: Authenticate REST API calls using `Authorization: Bearer <jwt>` headers paired with server-side `user_sessions` (`jti`) validation rather than cookie-based session transport.
- **Rationale**: Eliminates CSRF token surface on state-changing REST requests while preserving immediate server-side session revocation, user-status enforcement, and live permission reloading on every request. CORS remains strictly locked to the configured `CORS_ORIGIN`.

## ADR-009: Forced Password Change Enforcement
- **Decision**: When `users.must_change_password = 1`, `authenticate()` blocks all routes except `/api/auth/me`, `/api/auth/change-password`, and `/api/auth/logout` with `403 PASSWORD_CHANGE_REQUIRED`.
- **Rationale**: Prevents newly onboarded or reset users from accessing IAM endpoints until they set a policy-compliant password (which also revokes all prior sessions).

## ADR-010: Strict No-Unheld-Permission Delegation
- **Decision**: Both `lifecycleOrchestrator.js` and `roleService.js` enforce `assertCanAssignRole` / `assertActorHoldsPermissions` (never permitting an actor to grant permissions they lack). To allow `Administrator` to onboard/transfer `Developer` users without violating this rule, `Administrator` is seeded with `dev.resource.access` while still excluded from `admin.manage`.
- **Rationale**: Preserves zero-exception enforcement against privilege escalation while keeping standard IT/IAM delegation practical.

## ADR-011: Idempotent UTC Dormant Account Job & CSV Formula Protection
- **Decision**: The `node-cron` dormant account scanner runs in UTC (`timezone: 'UTC'`), checks `last_login` (or `created_at` when never logged in) against `DORMANT_ACCOUNT_DAYS`, and wraps per-user alert creation in a transaction that verifies no `Open` or `Investigating` `DORMANT_ACCOUNT_DETECTED` alert exists for that user. CSV exports prefix leading `=`, `+`, `-`, `@`, `\t`, `\r` characters with `'` to neutralize spreadsheet formula injection.
- **Rationale**: Prevents alert flooding on repeated cron ticks and protects analysts downloading CSV reports in Excel/Sheets.

## ADR-012: Frontend Session Storage & UI Permission Gating
- **Decision**: Store the JWT access token in `sessionStorage` via `tokenStorage` (cleared on logout, password change, or `401` responses) and filter sidebar navigation & action buttons by `user.permissions` purely for usability while relying on backend `requirePermission()` middleware as the sole security authority.
- **Rationale**: Prevents cross-session persistence in `localStorage` and ensures zero client-side security assumptions.

## ADR-013: Explicit CORS Origin Enforcement & Live DB Test Gating
- **Decision**: `backend/utils/config.js` rejects `CORS_ORIGIN=*` at startup because `credentials: true` is enabled, and `backend/app.js` exposes `Content-Disposition` for CSV downloads. Live MySQL integration tests (`backend/tests/live.mysql.integration.test.js`) are gated behind `RUN_LIVE_DB_TESTS=true` so CI/offline environments without a running MySQL daemon can still run all mocked-DB, middleware, and frontend suites deterministically.
- **Rationale**: Prevents accidental wildcard-with-credentials misconfiguration while keeping live DB verification explicitly opt-in and reproducible.

## ADR-014: MySQL 8.0 `caching_sha2_password` & User Provisioning Compatibility
- **Decision**: Enable `allowPublicKeyRetrieval: true` in `backend/database/pool.js` and `backend/database/setupDatabase.js` for non-TLS localhost MySQL 8.0 connections using `caching_sha2_password`. In `setupDatabase.js`, `CREATE USER` / `ALTER USER` / `REVOKE` statements validate identifiers via `^[A-Za-z0-9_]+$` and escape passwords with `conn.escape()` because MySQL 8.0 does not accept `?` placeholders in DDL `CREATE USER` syntax.
- **Rationale**: Ensures reliable setup and runtime connectivity against MySQL Server 8.0.46+ without weakening credential handling.
