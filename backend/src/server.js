const { env, validateEnv } = require('./config/env');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const { startScheduler } = require('./services/schedulerService');

async function startServer() {
  validateEnv();
  await connectDB();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`Vega Robotics backend listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  if (env.ENABLE_SCHEDULER) {
    startScheduler();
  }

  const shutdown = () => {
    console.log('Shutting down gracefully...');
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

