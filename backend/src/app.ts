import express from 'express';
import { databaseReady } from './config/database';

export const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

app.get('/api/health', (_request, response) => {
  const ready = databaseReady();
  response.status(ready ? 200 : 503).json({
    status: ready ? 'ok' : 'degraded',
    service: 'statement-analyzer-api',
    database: ready ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  });
});
