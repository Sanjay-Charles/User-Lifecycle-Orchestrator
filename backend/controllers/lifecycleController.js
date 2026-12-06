const lifecycleOrchestrator = require('../services/lifecycleOrchestrator');

async function onboard(req, res, next) {
  try {
    const result = await lifecycleOrchestrator.onboardUser({
      actorUserId: req.user.id,
      actorPermissions: req.user.permissions,
      fullName: req.body.fullName,
      email: req.body.email,
      temporaryPassword: req.body.temporaryPassword,
      department: req.body.department,
      designation: req.body.designation,
      roleId: req.body.roleId,
      initialStatus: req.body.initialStatus,
      ipAddress: req.ipAddress
    });
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

async function previewRoleChange(req, res, next) {
  try {
    const result = await lifecycleOrchestrator.previewRoleModification({
      targetUserId: req.query.userId,
      newRoleId: req.query.newRoleId
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function modifyRole(req, res, next) {
  try {
    const result = await lifecycleOrchestrator.modifyUserRole({
      actorUserId: req.user.id,
      actorPermissions: req.user.permissions,
      targetUserId: req.body.userId,
      newRoleId: req.body.newRoleId,
      department: req.body.department,
      designation: req.body.designation,
      reason: req.body.reason,
      ipAddress: req.ipAddress
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function offboard(req, res, next) {
  try {
    const result = await lifecycleOrchestrator.offboardUser({
      actorUserId: req.user.id,
      actorPermissions: req.user.permissions,
      targetUserId: req.body.userId,
      reason: req.body.reason,
      ipAddress: req.ipAddress
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  onboard,
  previewRoleChange,
  modifyRole,
  offboard
};
