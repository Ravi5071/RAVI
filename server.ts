import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { initDatabase } from './server/db.js';
import { createAuthMiddleware } from './server/auth.js';
import { registerPublicCoreRoutes, registerProtectedCoreRoutes } from './server/routes/core.js';
import { registerAssetRoutes } from './server/routes/assets.js';
import { registerMaintenanceRoutes } from './server/routes/maintenance.js';
import { registerOperationRoutes } from './server/routes/operations.js';
import { registerCommercialSafetyRoutes } from './server/routes/commercialSafety.js';
import { registerReportAiRoutes } from './server/routes/reportsAi.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp(dbPath?: string) {
  const db = initDatabase(dbPath);
  const app = express();

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '5mb' }));

  const publicRouter = express.Router();
  registerPublicCoreRoutes(publicRouter, db);
  app.use('/api', publicRouter);

  const apiRouter = express.Router();
  apiRouter.use(createAuthMiddleware(db));
  registerProtectedCoreRoutes(apiRouter, db);
  registerAssetRoutes(apiRouter, db);
  registerMaintenanceRoutes(apiRouter, db);
  registerOperationRoutes(apiRouter, db);
  registerCommercialSafetyRoutes(apiRouter, db);
  registerReportAiRoutes(apiRouter, db);
  app.use('/api', apiRouter);

  // Unknown API route returns JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Safe error handler
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[FM Nexus Server Error]', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return { app, db };
}

async function startServer() {
  const { app } = createApp();
  const PORT = Number(process.env.PORT) || 3000;
  const distPath = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FM Nexus server running on http://localhost:${PORT}`);
  });
}

// Start only when executed directly (allows automated tests to import createApp)
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  startServer();
}
