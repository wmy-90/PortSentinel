import type { IncomingMessage, ServerResponse } from 'node:http';

// Handlers are written against these Vercel-compatible shapes so the same
// code runs under the Express dev shim (P0-P7) and Vercel serverless (P8).
export interface ApiRequest extends IncomingMessage {
  query: Partial<Record<string, string | string[]>>;
  body?: unknown;
}

export interface ApiResponse extends ServerResponse {
  status(code: number): this;
  json(body: unknown): this;
}

export type ApiHandler = (req: ApiRequest, res: ApiResponse) => void | Promise<void>;
