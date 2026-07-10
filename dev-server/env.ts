import { existsSync } from 'node:fs';

// Loads .env.local before any api/* handler module is evaluated. This module
// must stay the first import in shim.ts (ESM imports run in order).
if (existsSync('.env.local')) {
  process.loadEnvFile('.env.local');
}
