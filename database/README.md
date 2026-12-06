# Database Setup & Least-Privilege Architecture

## Overview
The `user_lifecycle_orchestrator` MySQL database enforces separation of duties between schema administration and runtime application queries:

1. **Privileged Admin Account (`DB_ADMIN_USER`)**: Used only for running `database/schema.sql`, `database/seed.sql`, and provisioning the restricted runtime user (`backend/database/setupDatabase.js`).
2. **Restricted Application Account (`DB_USER`, default `ulo_app`)**: Used by the running Express API (`backend/database/pool.js`).
   - Granted `SELECT, INSERT, UPDATE, DELETE` on operational tables (`users`, `roles`, `permissions`, `user_roles`, `role_permissions`, `security_alerts`, `login_events`, `user_sessions`, `security_events`, `role_history`, `alert_history`, `user_lifecycle_events`).
   - Granted **only `SELECT, INSERT`** on `audit_logs` (no `UPDATE` or `DELETE` privilege).
   - Cannot `DROP`, `ALTER`, or modify triggers.

## Audit Log Immutability (Defense in Depth)
- **Layer 1 (Privilege Separation)**: `DB_USER` lacks `UPDATE` and `DELETE` privileges on `user_lifecycle_orchestrator.audit_logs`.
- **Layer 2 (Database Triggers)**: `trg_audit_logs_no_update` and `trg_audit_logs_no_delete` reject any `UPDATE` or `DELETE` on `audit_logs` with `SQLSTATE '45000'`, even from privileged accounts.
- **Layer 3 (API Design)**: No REST route exposes update or delete operations on `audit_logs`.

## Setup Commands
Ensure `.env` is configured from `.env.example` with both `DB_ADMIN_*` and `DB_USER`/`DB_PASSWORD`:

```bash
# 1. Create schema, triggers, least-privilege app user, and seed roles/permissions
npm run db:setup

# 2. Create initial Super Admin from BOOTSTRAP_ADMIN_* env vars (idempotent)
npm run db:bootstrap
```

## Initial Super Admin Bootstrap
- Reads `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD`, and `BOOTSTRAP_ADMIN_NAME` from `.env` (or process environment).
- Validates email format and password policy (`PASSWORD_MIN_LENGTH`, uppercase, lowercase, digit, special character).
- Checks if any active/existing `Super Admin` user already exists in `users`/`user_roles` or if the email already exists.
- If a Super Admin already exists, exits cleanly without modifying or resetting credentials.
- Never logs the plaintext password or bcrypt hash.
