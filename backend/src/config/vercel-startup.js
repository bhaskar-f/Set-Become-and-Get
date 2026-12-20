// What the API does once, when its Vercel function starts. A visitor's first request waits for this, so it holds
// only what every request needs: the settings check and the database connection. The index checks run afterwards,
// in the background (they are safe to repeat, and a failure is logged, not shown to a visitor).
function createStartup({ validateEnv, connectDatabase, mongoUri, afterConnect = [], log = console }) {
  return async function startup() {
    validateEnv();
    await connectDatabase(mongoUri);
    for (const task of afterConnect) {
      Promise.resolve().then(task).catch(error => log.warn({ event: 'startup_task_failed', errorType: error?.name || 'Error', code: error?.code || 'STARTUP_TASK' }));
    }
  };
}
module.exports = { createStartup };
