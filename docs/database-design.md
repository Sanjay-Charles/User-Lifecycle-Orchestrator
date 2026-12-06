# Database Design — User Lifecycle Orchestrator (ULO)

## Design Principles
- **Engine & Charset**: InnoDB with `utf8mb4` / `utf8mb4_unicode_ci` for full Unicode support and ACID transactions.
- **UTC Timestamps**: All `DATETIME(3)` columns store UTC timestamps; `mysql2` pools connect with `timezone: 'Z'`.
- **Referential Integrity**: Foreign keys across all relational links (`ON DELETE CASCADE` for user-owned transient/mapping records like `user_roles` and `user_sessions`; `ON DELETE SET NULL` for historical actor references; `ON DELETE RESTRICT` on `audit_logs` so users with audit trails cannot be hard-deleted).
- **Parameterized Queries**: Application code exclusively uses `mysql2` prepared/parameterized placeholders (`?`).

## Entity-Relationship Summary

```
users ──< user_roles >── roles ──< role_permissions >── permissions
  │
  ├──< user_sessions
  ├──< login_events
  ├──< security_events
  ├──< security_alerts ──< alert_history
  ├──< role_history
  ├──< user_lifecycle_events
  └──< audit_logs (append-only; UPDATE/DELETE blocked by grants + triggers)
```

## Tables

| Table | Purpose | Key Constraints |
|-------|---------|-----------------|
| `users` | Core identity store, credentials, lockout & offboarding state | `email` UNIQUE; `status` ENUM |
| `roles` | RBAC roles (`Super Admin`, `Administrator`, `HR Manager`, `Security Analyst`, `Developer`, `Employee`) | `role_name` UNIQUE |
| `permissions` | Fine-grained authorization capabilities (`user.read`, `lifecycle.onboard`, etc.) | `permission_name` UNIQUE |
| `user_roles` | Active role assignments per user | UNIQUE `(user_id, role_id)` |
| `role_permissions` | Permissions granted to each role | UNIQUE `(role_id, permission_id)` |
| `audit_logs` | Immutable append-only governance trail | Triggers block UPDATE/DELETE; restricted DB grants |
| `security_alerts` | Rule-based security alerts & investigation state | `severity` & `status` ENUMs; indexed for triage & deduplication |
| `login_events` | Authentication telemetry (success/failure, IP, event type) | Indexed by `(user_id, success, created_at)` |
| `user_sessions` | Server-side JWT session tracking (`token_identifier` / `jti`) | `token_identifier` UNIQUE; immediate revocation via `revoked_at` |
| `security_events` | Raw security rule triggers (403s, lockouts, new IPs, dormant detections) | Indexed by `(event_type, created_at)` |
| `role_history` | Historical log of role transitions with reason and actor | FKs to `users` and `roles` |
| `alert_history` | Audit trail of alert status changes and analyst notes | FK to `security_alerts` |
| `user_lifecycle_events` | Chronological IAM lifecycle events (onboard, role change, offboard) | FK to `users` |
