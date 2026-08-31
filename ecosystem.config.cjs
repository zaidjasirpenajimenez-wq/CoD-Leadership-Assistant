module.exports = {
  apps: [
    {
      name: "cod-leadership-assistant",
      cwd: __dirname,
      script: "./artifacts/api-server/dist/index.mjs",
      interpreter: "node",
      node_args: "--env-file-if-exists=./.env --enable-source-maps",
      env: {
        NODE_ENV: "production",
        PORT: "8080",
        LOG_LEVEL: "info",
      },
      autorestart: true,
      watch: false,
      restart_delay: 5_000,
      exp_backoff_restart_delay: 100,
      max_restarts: 10,
      min_uptime: "15s",
      max_memory_restart: "512M",
      kill_timeout: 10_000,
      listen_timeout: 30_000,
      time: true,
      merge_logs: true,
      out_file: "./logs/bot-out.log",
      error_file: "./logs/bot-error.log",
    },
  ],
};