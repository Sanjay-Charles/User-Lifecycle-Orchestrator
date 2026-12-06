-- User Lifecycle Orchestrator (ULO) Reference Seed Data
-- Contains ONLY default roles, permissions, and role-permission mappings.
-- NO users and NO password hashes are stored in SQL files.

USE `user_lifecycle_orchestrator`;

-- Default Roles
INSERT INTO `roles` (`role_name`, `description`)
VALUES
  ('Super Admin', 'Full system governance including managing Administrators and security configuration'),
  ('Administrator', 'Manage users, assign non-super-admin roles, modify permissions, offboard users, and review audit logs'),
  ('HR Manager', 'Create and update employee profiles and initiate onboarding and offboarding workflows'),
  ('Security Analyst', 'Investigate security alerts, inspect security events, and review audit logs'),
  ('Developer', 'Access development resources and view own role and permissions'),
  ('Employee', 'View own profile, assigned role, and effective permissions')
ON DUPLICATE KEY UPDATE
  `description` = VALUES(`description`);

-- Granular Permissions
INSERT INTO `permissions` (`permission_name`, `description`)
VALUES
  ('user.create', 'Create new user accounts'),
  ('user.read', 'View user directory and user account details'),
  ('user.update', 'Update user profile, department, designation, and status'),
  ('user.deactivate', 'Deactivate or suspend user accounts'),
  ('role.assign', 'Assign or remove roles on user accounts'),
  ('role.manage', 'Create and update roles'),
  ('permission.manage', 'View and modify role-permission mappings'),
  ('lifecycle.onboard', 'Execute user onboarding workflow'),
  ('lifecycle.modify', 'Execute role and access modification workflow'),
  ('lifecycle.offboard', 'Execute user offboarding workflow'),
  ('alert.view', 'View security alerts and security events'),
  ('alert.manage', 'Update security alert status and investigation notes'),
  ('audit.view', 'View immutable audit logs'),
  ('report.view', 'View and export IAM, security, and lifecycle reports'),
  ('profile.read', 'View own profile, assigned role, and effective permissions'),
  ('dev.resource.access', 'Access developer-scoped platform diagnostics and resources'),
  ('admin.manage', 'Manage Administrator and Super Admin accounts and elevated assignments')
ON DUPLICATE KEY UPDATE
  `description` = VALUES(`description`);

-- Role -> Permission Mappings (idempotent via INSERT IGNORE)

-- Super Admin: all permissions
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `roles` r
CROSS JOIN `permissions` p
WHERE r.role_name = 'Super Admin';

-- Administrator: all operational IAM permissions except admin.manage
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `roles` r
JOIN `permissions` p ON p.permission_name IN (
  'user.create',
  'user.read',
  'user.update',
  'user.deactivate',
  'role.assign',
  'role.manage',
  'permission.manage',
  'lifecycle.onboard',
  'lifecycle.modify',
  'lifecycle.offboard',
  'alert.view',
  'audit.view',
  'report.view',
  'profile.read',
  'dev.resource.access'
)
WHERE r.role_name = 'Administrator';

-- HR Manager: employee management + lifecycle workflows
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `roles` r
JOIN `permissions` p ON p.permission_name IN (
  'user.create',
  'user.read',
  'user.update',
  'lifecycle.onboard',
  'lifecycle.modify',
  'lifecycle.offboard',
  'report.view',
  'profile.read'
)
WHERE r.role_name = 'HR Manager';

-- Security Analyst: alert triage, security events, audit logs, reports
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `roles` r
JOIN `permissions` p ON p.permission_name IN (
  'user.read',
  'alert.view',
  'alert.manage',
  'audit.view',
  'report.view',
  'profile.read'
)
WHERE r.role_name = 'Security Analyst';

-- Developer: developer resources + own profile
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `roles` r
JOIN `permissions` p ON p.permission_name IN (
  'dev.resource.access',
  'profile.read'
)
WHERE r.role_name = 'Developer';

-- Employee: own profile, role, and effective permissions
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.id, p.id
FROM `roles` r
JOIN `permissions` p ON p.permission_name IN (
  'profile.read'
)
WHERE r.role_name = 'Employee';
