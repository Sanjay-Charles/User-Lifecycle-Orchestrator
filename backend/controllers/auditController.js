const auditService = require('../services/auditService');

async function list(req, res, next) {
  try {
    const result = await auditService.listAuditLogs(req.query);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  list
};
