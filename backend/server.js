const app = require('./app');
const { config } = require('./utils/config');
const { closePool } = require('./database/pool');
const { startScheduledJobs, stopScheduledJobs } = require('./services/scheduler');

const server = app.listen(config.PORT, () => {
  console.log(`[ULO] Backend API listening on port ${config.PORT} (${config.NODE_ENV})`);
  startScheduledJobs();
});

async function shutdown(signal) {
  console.log(`[ULO] Received ${signal}, shutting down gracefully...`);
  stopScheduledJobs();
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

module.exports = server;
