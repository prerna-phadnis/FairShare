import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';

/** How long in-flight requests get to finish on shutdown before the process is forced out. */
const SHUTDOWN_TIMEOUT_MS = 10_000;

try {
  await connectDatabase(env.MONGODB_URI);
} catch (error) {
  // The URI is not logged: hosted connection strings contain the database password.
  console.error(`Could not connect to MongoDB: ${error.message}`);
  console.error('Check MONGODB_URI in server/.env and that the MongoDB server is running.');
  process.exit(1);
}

// Express 5 passes listen errors (such as the port being in use) to this callback.
const server = createApp().listen(env.PORT, (error) => {
  if (error) {
    console.error(`Could not start the HTTP server on port ${env.PORT}: ${error.message}`);
    process.exit(1);
  }
  console.log(`FairShare API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutting down...`);

  setTimeout(() => {
    console.error(`Shutdown took longer than ${SHUTDOWN_TIMEOUT_MS / 1000}s, forcing exit`);
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS).unref();

  try {
    // Stops accepting connections and waits for in-flight requests; idle keep-alive sockets are closed.
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    await disconnectDatabase();
    console.log('Shutdown complete');
    process.exit(0);
  } catch (error) {
    console.error('Error during shutdown:', error);
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
