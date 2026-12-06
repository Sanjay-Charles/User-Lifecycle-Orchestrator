const AppError = require('../utils/AppError');
const userService = require('../services/userService');

async function list(req, res, next) {
  try {
    const result = await userService.listUsers(req.query);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function create(req, res, next) {
  try {
    const user = await userService.createUser({
      actorUserId: req.user.id,
      actorPermissions: req.user.permissions,
      ...req.body,
      ipAddress: req.ipAddress
    });
    return res.status(201).json({ user });
  } catch (err) {
    return next(err);
  }
}

async function getById(req, res, next) {
  try {
    const user = await userService.getUserById(req.params.id);
    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
}

async function update(req, res, next) {
  try {
    const user = await userService.updateUser({
      actorUserId: req.user.id,
      actorPermissions: req.user.permissions,
      targetUserId: req.params.id,
      ...req.body,
      ipAddress: req.ipAddress
    });
    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    if (
      (req.body.status === 'Deactivated' || req.body.status === 'Inactive') &&
      !req.user.permissions.includes('user.deactivate')
    ) {
      return next(
        new AppError(403, 'FORBIDDEN', 'You do not have permission to deactivate accounts')
      );
    }

    const user = await userService.updateUserStatus({
      actorUserId: req.user.id,
      actorPermissions: req.user.permissions,
      targetUserId: req.params.id,
      status: req.body.status,
      reason: req.body.reason,
      ipAddress: req.ipAddress
    });
    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
}

async function history(req, res, next) {
  try {
    const data = await userService.getUserHistory(req.params.id);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function assignRole(req, res, next) {
  try {
    const user = await userService.assignRoleToUser({
      actorUserId: req.user.id,
      actorPermissions: req.user.permissions,
      targetUserId: req.params.id,
      roleId: req.body.roleId,
      reason: req.body.reason,
      ipAddress: req.ipAddress
    });
    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
}

async function removeRole(req, res, next) {
  try {
    const user = await userService.removeRoleFromUser({
      actorUserId: req.user.id,
      actorPermissions: req.user.permissions,
      targetUserId: req.params.id,
      roleId: req.params.roleId,
      reason: req.body?.reason,
      ipAddress: req.ipAddress
    });
    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  list,
  create,
  getById,
  update,
  updateStatus,
  history,
  assignRole,
  removeRole
};
