const fs = require('node:fs');
const { parentPort, workerData } = require('node:worker_threads');
const { calculateCpuPercent, createThresholdTracker } = require('../utils/cpuUsage');

// This runs in its own thread so it keeps working when the main thread is blocked,
// for example by an infinite loop. process.cpuUsage() covers the whole process.
const { thresholdPercent, sampleIntervalMs, consecutiveSamples, warmupMs, restartEnabled, forceKillAfterMs } =
  workerData;

const startedAt = performance.now();
const isSustained = createThresholdTracker(thresholdPercent, consecutiveSamples);

let previousUsage = process.cpuUsage();
let previousTime = performance.now();
let restartRequested = false;

function forceRestartIfStillRunning() {
  // console.log in a worker needs the main thread, which is blocked at this point.
  fs.writeSync(2, 'Main thread did not shut down in time, forcing the process to stop\n');
  process.kill(process.pid, 'SIGKILL');
}

setInterval(() => {
  const currentTime = performance.now();
  const usage = process.cpuUsage(previousUsage);
  const cpuPercent = calculateCpuPercent(usage, (currentTime - previousTime) * 1000);

  previousUsage = process.cpuUsage();
  previousTime = currentTime;
  parentPort.postMessage({ type: 'sample', cpuPercent });

  const isWarmingUp = currentTime - startedAt < warmupMs;
  if (isWarmingUp || restartRequested || !isSustained(cpuPercent)) return;

  parentPort.postMessage({ type: 'threshold-exceeded', cpuPercent });
  if (restartEnabled) {
    restartRequested = true;
    setTimeout(forceRestartIfStillRunning, forceKillAfterMs);
  }
}, sampleIntervalMs);
