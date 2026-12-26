const mongoose = require('mongoose');
const { getCpuStatus } = require('../services/cpuMonitor.service');

function getHealth(req, res) {
  const isDatabaseConnected = mongoose.connection.readyState === mongoose.ConnectionStates.connected;

  res.status(isDatabaseConnected ? 200 : 503).json({
    success: isDatabaseConnected,
    data: {
      status: isDatabaseConnected ? 'ok' : 'unavailable',
      database: isDatabaseConnected ? 'connected' : 'disconnected',
      processId: process.pid,
      uptimeSeconds: Math.floor(process.uptime()),
      cpu: getCpuStatus(),
    },
  });
}

module.exports = { getHealth };
