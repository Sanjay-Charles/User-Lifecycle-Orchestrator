const cron = require('node-cron');
const { config } = require('../utils/config');
const { detectDormantAccounts } = require('./securityMonitor');

let dormantTask = null;

function startScheduledJobs() {
  if (!config.ENABLE_SCHEDULED_JOBS || config.NODE_ENV === 'test') {
    return null;
  }

  if (dormantTask) {
    return dormantTask;
  }

  if (!cron.validate(config.DORMANT_JOB_CRON)) {
    throw new Error(`Invalid DORMANT_JOB_CRON expression: ${config.DORMANT_JOB_CRON}`);
  }

  dormantTask = cron.schedule(
    config.DORMANT_JOB_CRON,
    async () => {
      try {
        const summary = await detectDormantAccounts({ thresholdDays: config.DORMANT_ACCOUNT_DAYS });
        if (summary.alertsCreated > 0) {
          console.log(
            `[ULO Scheduler] Dormant account scan complete: ${summary.alertsCreated} new alert(s) created.`
          );
        }
      } catch (err) {
        console.error('[ULO Scheduler] Dormant account scan failed:', err.message);
      }
    },
    {
      timezone: 'UTC'
    }
  );

  console.log(
    `[ULO Scheduler] Dormant account detection scheduled (${config.DORMANT_JOB_CRON} UTC, threshold=${config.DORMANT_ACCOUNT_DAYS}d)`
  );

  return dormantTask;
}

function stopScheduledJobs() {
  if (dormantTask) {
    dormantTask.stop();
    dormantTask = null;
  }
}

module.exports = {
  startScheduledJobs,
  stopScheduledJobs,
  runDormantDetectionJobNow: detectDormantAccounts
};
