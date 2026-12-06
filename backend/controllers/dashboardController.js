const dashboardService = require('../services/dashboardService');

async function stats(req, res, next) {
  try {
    const data = await dashboardService.getDashboardStats(req.user);
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

async function recentActivity(req, res, next) {
  try {
    const data = await dashboardService.getRecentActivity(req.user, { limit: req.query.limit });
    return res.status(200).json(data);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  stats,
  recentActivity
};
