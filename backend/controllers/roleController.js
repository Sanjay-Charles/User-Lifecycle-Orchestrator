const roleService = require('../services/roleService');

async function listRoles(req, res, next) {
  try {
    const result = await roleService.listRoles(req.query);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function createRole(req, res, next) {
  try {
    const role = await roleService.createRole({
      actorUserId: req.user.id,
      actorPermissions: req.user.permissions,
      ...req.body,
      ipAddress: req.ipAddress
    });
    return res.status(201).json({ role });
  } catch (err) {
    return next(err);
  }
}

async function updateRole(req, res, next) {
  try {
    const role = await roleService.updateRole({
      actorUserId: req.user.id,
      actorPermissions: req.user.permissions,
      roleId: req.params.id,
      ...req.body,
      ipAddress: req.ipAddress
    });
    return res.status(200).json({ role });
  } catch (err) {
    return next(err);
  }
}

async function listPermissions(req, res, next) {
  try {
    const result = await roleService.listPermissions(req.query);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function setRolePermissions(req, res, next) {
  try {
    const role = await roleService.setRolePermissions({
      actorUserId: req.user.id,
      actorPermissions: req.user.permissions,
      roleId: req.params.id,
      permissionIds: req.body.permissionIds,
      ipAddress: req.ipAddress
    });
    return res.status(200).json({ role });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listRoles,
  createRole,
  updateRole,
  listPermissions,
  setRolePermissions
};
