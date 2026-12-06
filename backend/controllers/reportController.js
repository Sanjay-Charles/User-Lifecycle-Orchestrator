const reportService = require('../services/reportService');

async function sendReport(res, format, filename, reportData) {
  if (format === 'csv') {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(reportData.csv);
  }
  return res.status(200).json({
    generatedAt: new Date().toISOString(),
    count: reportData.rows.length,
    data: reportData.rows
  });
}

async function usersReport(req, res, next) {
  try {
    const data = await reportService.getUsersReport();
    return sendReport(res, req.query.format, 'ulo-users-report.csv', data);
  } catch (err) {
    return next(err);
  }
}

async function securityReport(req, res, next) {
  try {
    const data = await reportService.getSecurityReport();
    return sendReport(res, req.query.format, 'ulo-security-report.csv', data);
  } catch (err) {
    return next(err);
  }
}

async function lifecycleReport(req, res, next) {
  try {
    const data = await reportService.getLifecycleReport();
    return sendReport(res, req.query.format, 'ulo-lifecycle-report.csv', data);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  usersReport,
  securityReport,
  lifecycleReport
};
