module.exports = {
  apps: [
    {
      name: 'insuredmine-api',
      script: 'src/server.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,

      // Must be longer than the graceful shutdown limit in src/server.js.
      kill_timeout: 15000,

      // Restart-loop protection. An exit within 60 seconds of starting counts as
      // unstable, and PM2 stops restarting after 5 of those. The CPU monitor can
      // trigger about 30 seconds after startup, so it is covered by this limit.
      min_uptime: 60000,
      max_restarts: 5,
      exp_backoff_restart_delay: 1000,
    },
  ],
};
