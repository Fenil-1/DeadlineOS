// Both processes read configuration from .env in the project directory.
// They run on whichever Node started PM2 here, so a server's other apps can stay on another version.
const node = process.execPath;

module.exports = {
  apps: [
    {
      name: "deadlineos-web",
      cwd: __dirname,
      script: "node_modules/next/dist/bin/next",
      interpreter: node,
      // Bound to loopback: only Nginx should reach it.
      args: `start -H 127.0.0.1 -p ${process.env.PORT || 3000}`,
      env: { NODE_ENV: "production" },
      max_memory_restart: "600M",
    },
    {
      name: "deadlineos-worker",
      cwd: __dirname,
      script: "src/workers/gmail-sync-worker.ts",
      interpreter: node,
      interpreter_args: "--import tsx",
      env: { NODE_ENV: "production" },
      // Exactly one worker; the database lock also guards against overlap.
      instances: 1,
      exec_mode: "fork",
      restart_delay: 5000,
      kill_timeout: 30000,
      max_memory_restart: "400M",
    },
  ],
};
