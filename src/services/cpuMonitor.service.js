const path = require('node:path');
const { Worker } = require('node:worker_threads');
const env = require('../config/env');

const CPU_WORKER_PATH = path.resolve(__dirname, '../workers/cpuMonitor.worker.js');

let monitorWorker;
let latestSample = null;

function startCpuMonitor({ onRestartRequired, forceKillAfterMs }) {
  monitorWorker = new Worker(CPU_WORKER_PATH, {
    workerData: { ...env.cpu, restartEnabled: env.isManagedByPm2, forceKillAfterMs },
  });

  monitorWorker.on('message', ({ type, cpuPercent }) => {
    const roundedPercent = Math.round(cpuPercent * 10) / 10;
    if (type === 'sample') {
      latestSample = { percent: roundedPercent, sampledAt: new Date() };
      return;
    }

    console.warn(`CPU usage stayed at or above ${env.cpu.thresholdPercent}% (latest: ${roundedPercent}%)`);
    if (env.isManagedByPm2) onRestartRequired();
    else console.warn('Not restarting, because the server is not running under PM2');
  });

  monitorWorker.on('error', (error) => {
    console.error('CPU monitor stopped working:', error);
  });
}

async function stopCpuMonitor() {
  await monitorWorker?.terminate();
}

function getCpuStatus() {
  return {
    percent: latestSample?.percent ?? null,
    sampledAt: latestSample?.sampledAt ?? null,
    thresholdPercent: env.cpu.thresholdPercent,
    autoRestartEnabled: env.isManagedByPm2,
  };
}

module.exports = { startCpuMonitor, stopCpuMonitor, getCpuStatus };
