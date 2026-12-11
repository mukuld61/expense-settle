import mongoose from 'mongoose';
import app from './app.js';
import { env } from './config/env.js';

async function main() {
  await mongoose.connect(env.mongoUri);
  console.log('MongoDB connected');
  const server = app.listen(env.port, () => console.log(`API listening on http://localhost:${env.port}`));
  const shutdown = () => server.close(() => mongoose.connection.close().then(() => process.exit(0)));
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
