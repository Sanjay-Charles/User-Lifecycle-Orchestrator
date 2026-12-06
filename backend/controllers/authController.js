const { getClientIp } = require('../utils/sanitize');
const authService = require('../services/authService');

async function login(req, res, next) {
  try {
    const result = await authService.login({
      email: req.body.email,
      password: req.body.password,
      ipAddress: getClientIp(req)
    });
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    await authService.logout({
      userId: req.user.id,
      sessionId: req.user.sessionId,
      ipAddress: req.ipAddress
    });
    return res.status(200).json({ message: 'Logged out successfully' });
  } catch (err) {
    return next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    await authService.changePassword({
      userId: req.user.id,
      currentPassword: req.body.currentPassword,
      newPassword: req.body.newPassword,
      ipAddress: req.ipAddress
    });
    return res.status(200).json({
      message: 'Password changed successfully. Please sign in again with your new password.'
    });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res) {
  return res.status(200).json({
    user: {
      id: req.user.id,
      fullName: req.user.fullName,
      email: req.user.email,
      department: req.user.department,
      designation: req.user.designation,
      status: req.user.status,
      mustChangePassword: req.user.mustChangePassword,
      lastLogin: req.user.lastLogin,
      roles: req.user.roles,
      permissions: req.user.permissions
    }
  });
}

module.exports = {
  login,
  logout,
  changePassword,
  me
};
