# API Documentation — User Lifecycle Orchestrator (ULO)

Base URL: `http://localhost:5000/api`  
Authentication: `Authorization: Bearer <jwt>`  
Error Format: `{ "error": { "code": "ERROR_CODE", "message": "Human readable message", "details?": ... } }`

---

## Health
- `GET /api/health` *(Public)* — Returns service status and UTC timestamp.

---

## Authentication (`/api/auth`)
| Method | Endpoint | Auth / Permission | Body / Notes |
|---|---|---|---|
| `POST` | `/api/auth/login` | Public (Rate-limited) | `{ email, password }` → `{ token, expiresAt, user }` |
| `POST` | `/api/auth/logout` | Authenticated | Revokes current `user_sessions` record |
| `POST` | `/api/auth/change-password` | Authenticated (Rate-limited) | `{ currentPassword, newPassword }` → updates hash, clears `must_change_password`, revokes all active sessions |
| `GET` | `/api/auth/me` | Authenticated | Returns current user profile, roles, and effective permissions |

---

## Users (`/api/users`)
All endpoints require authentication.
| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `GET` | `/api/users` | `user.read` | Paginated list (`page`, `limit`, `search`, `status`, `department`) |
| `POST` | `/api/users` | `user.create` | Create user `{ fullName, email, password, department, designation, status?, roleId? }` |
| `GET` | `/api/users/:id` | `user.read` | Get user details, roles, and effective permissions |
| `PUT` | `/api/users/:id` | `user.update` | Update `{ fullName?, department?, designation? }` |
| `PATCH` | `/api/users/:id/status` | `user.update` (+ `user.deactivate` for `Deactivated`/`Inactive`) | `{ status, reason? }`; revokes sessions when moving out of `Active` |
| `GET` | `/api/users/:id/history` | `user.read` | Returns `{ roleHistory, lifecycleEvents, loginEvents }` |
| `POST` | `/api/users/:id/roles` | `role.assign` | `{ roleId, reason? }` |
| `DELETE` | `/api/users/:id/roles/:roleId` | `role.assign` | Revokes role assignment |

---

## Roles & Permissions (`/api/roles`, `/api/permissions`)
| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `GET` | `/api/roles` | `role.manage` \| `role.assign` \| `permission.manage` \| `lifecycle.onboard` \| `lifecycle.modify` \| `user.read` | Paginated list of roles with user counts & permissions |
| `POST` | `/api/roles` | `role.manage` | `{ roleName, description, permissionIds? }` |
| `PUT` | `/api/roles/:id` | `role.manage` | `{ roleName?, description? }` |
| `GET` | `/api/permissions` | `permission.manage` \| `role.manage` | Paginated list of all permissions |
| `POST` | `/api/roles/:id/permissions` | `permission.manage` | `{ permissionIds: number[] }` (rejects unheld permissions) |

---

## Lifecycle Orchestration (`/api/lifecycle`)
| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `POST` | `/api/lifecycle/onboard` | `lifecycle.onboard` | `{ fullName, email, temporaryPassword, department, designation, roleId, initialStatus? }` (never grants Admin/Super Admin) |
| `GET` | `/api/lifecycle/modify-role/preview` | `lifecycle.modify` | Query `userId`, `newRoleId` → returns `{ currentRoles, currentPermissions, proposedRole, proposedPermissions, diff: { added, removed, unchanged } }` |
| `POST` | `/api/lifecycle/modify-role` | `lifecycle.modify` | `{ userId, newRoleId, department?, designation?, reason }` |
| `POST` | `/api/lifecycle/offboard` | `lifecycle.offboard` | `{ userId, reason }` → sets `Deactivated`, revokes roles & sessions |

---

## Security Monitoring & Alerts (`/api/security`)
| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `GET` | `/api/security/alerts` | `alert.view` | Paginated alerts (`page`, `limit`, `severity`, `alertType`, `status`) with `alert_history` |
| `PATCH` | `/api/security/alerts/:id` | `alert.manage` | `{ status?, investigationNotes? }` (`Open` \| `Investigating` \| `Resolved`) |
| `GET` | `/api/security/events` | `alert.view` | Paginated raw security events (`page`, `limit`, `eventType`, `userId`) |
| `POST` | `/api/security/dormant-scan` | `alert.manage` | Runs idempotent dormant-account scan on demand |

---

## Audit Logs (`/api/audit-logs`)
| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `GET` | `/api/audit-logs` | `audit.view` | Read-only paginated audit logs (`page`, `limit`, `action`, `status`, `actorUserId`, `targetUserId`, `search`). No update/delete endpoints exist. |

---

## Dashboard & Reports (`/api/dashboard`, `/api/reports`)
| Method | Endpoint | Permission | Description |
|---|---|---|---|
| `GET` | `/api/dashboard/stats` | Any of `user.read`, `alert.view`, `audit.view`, `report.view`, `profile.read` | Real DB KPIs & chart series scoped to caller permissions |
| `GET` | `/api/dashboard/recent-activity` | Same as above | Query `limit` → scoped recent `auditActivity`, `lifecycleActivity`, `recentAlerts` |
| `GET` | `/api/reports/users` | `report.view` | Query `format=json\|csv` |
| `GET` | `/api/reports/security` | `report.view` | Query `format=json\|csv` |
| `GET` | `/api/reports/lifecycle` | `report.view` | Query `format=json\|csv` |
