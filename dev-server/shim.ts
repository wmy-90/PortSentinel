import './env';
import express from 'express';
import advisory from '../api/advisory';
import agents from '../api/agents';
import health from '../api/health';
import type { ApiHandler, ApiRequest, ApiResponse } from '../api/_lib/types';

// Route table mirrors the api/ directory. Only the AI endpoints remain: all
// operational data (weather, disruptions, vessel movements) is synthesized
// client-side by the deterministic simulation.
const routes: Record<string, ApiHandler> = {
  '/api/health': health,
  '/api/advisory': advisory,
  '/api/agents': agents,
};

const app = express();
app.use(express.json());

for (const [path, handler] of Object.entries(routes)) {
  app.all(path, (req, res, next) => {
    // Express req/res are structural supersets of the Vercel-compatible shapes.
    Promise.resolve(handler(req as unknown as ApiRequest, res as unknown as ApiResponse)).catch(next);
  });
}

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Unknown API route' });
});

const port = Number(process.env.API_PORT ?? 8787);
app.listen(port, () => {
  console.log(`[api] dev shim listening on http://localhost:${port}`);
});
