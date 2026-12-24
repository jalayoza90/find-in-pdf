import { app } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';
import { storageService } from './services/storage/local-storage.service';

async function start(): Promise<void> {
  try {
    await storageService.initialize();
    await connectDatabase();
  } catch (error) {
    console.error('MongoDB connection failed; API will report degraded health.', error instanceof Error ? error.message : 'Unknown error');
  }

  const server = app.listen(env.port, () => {
    console.log(`Statement Analyzer API listening on port ${env.port}`);
  });

  const shutdown = (): void => {
    server.close(() => {
      void disconnectDatabase().finally(() => process.exit(0));
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

void start();
