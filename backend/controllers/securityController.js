const securityMonitor = require('../services/securityMonitor');

async function listAlerts(req, res, next) {
  try {
    const result = await securityMonitor.listAlerts(req.query);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function updateAlert(req, res, next) {
  try {
    const alert = await securityMonitor.updateAlert({
      actorUserId: req.user.id,
      alertId: req.params.id,
      status: req.body.status,
      investigationNotes: req.body.investigationNotes,
      ipAddress: req.ipAddress
    });
    return res.status(200).json({ alert });
  } catch (err) {
    return next(err);
  }
}

async function listEvents(req, res, next) {
  try {
    const result = await securityMonitor.listSecurityEvents(req.query);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function runDormantScan(_req, res, next) {
  try {
    const summary = await securityMonitor.detectDormantAccounts();
    return res.status(200).json({ summary });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listAlerts,
  updateAlert,
  listEvents,
  runDormantScan
};
