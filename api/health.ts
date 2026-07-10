import type { ApiRequest, ApiResponse } from './_lib/types';

export default function handler(_req: ApiRequest, res: ApiResponse): void {
  res.status(200).json({
    status: 'ok',
    service: 'portsentinel-api',
    version: '2.0.0',
    time: new Date().toISOString(),
  });
}
