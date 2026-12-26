const app = require('./app');
const env = require('./config/env');
const { connectDatabase, disconnectDatabase } = require('./config/database');
const { startMessageScheduler, stopMessageScheduler } = require('./services/message.service');
const { startCpuMonitor, stopCpuMonitor } = require('./services/cpuMonitor.service');

const SHUTDOWN_TIMEOUT_MS = 10000;

let server;
let isShuttingDown = false;

async function shutDown(reason, exitCode) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`Shutting down: ${reason}`);

  setTimeout(() => {
    console.error('Shutdown took too long, exiting now');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

  try {
    // Stops new connections and waits for requests that are already running.
    await new Promise((resolve) => server.close(resolve));
    await stopMessageScheduler();
    await stopCpuMonitor();
    await disconnectDatabase();
    process.exit(exitCode);
  } catch (error) {
    console.error('Shutdown failed:', error);
    process.exit(1);
  }
}

async function start() {
  await connectDatabase(env.mongodbUri);

  server = app.listen(env.port, (error) => {
    if (error) {
      console.error('Server could not start:', error.message);
      process.exit(1);
    }
    console.log(`Server is running on port ${env.port}`);
  });

  startMessageScheduler();
  startCpuMonitor({
    // PM2 starts a new process as soon as this one exits.
    onRestartRequired: () => shutDown('high CPU usage', 1),
    forceKillAfterMs: SHUTDOWN_TIMEOUT_MS + 1000,
  });

  process.on('SIGTERM', () => shutDown('SIGTERM received', 0));
  process.on('SIGINT', () => shutDown('SIGINT received', 0));
}

start().catch((error) => {
  console.error('Server could not start:', error.message);
  process.exit(1);
});
