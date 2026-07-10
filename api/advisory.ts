import Anthropic from '@anthropic-ai/sdk';
import type { ApiRequest, ApiResponse } from './_lib/types';

// Grounded one-shot advisories. Two kinds share this endpoint:
//   default            -- weather advisory, two factual sentences (from v1)
//   'resilience_move'  -- one-sentence narration of a resilience index move
// The client is constructed per request so env vars loaded by the dev shim
// are visible (module scope would run before the shim's env loader).

function weatherPrompt(body: Record<string, unknown>): string | null {
  const wind_kmh = Number(body.wind_kmh);
  const wave_m = Number(body.wave_m);
  const swell_m = Number(body.swell_m);
  const sg_wind_kmh = Number(body.sg_wind_kmh);
  if (![wind_kmh, wave_m, swell_m, sg_wind_kmh].every(Number.isFinite)) return null;
  return `You are a maritime weather officer. Write exactly two sentences: a factual sea state summary and an operational advisory for vessels transiting the Malacca Strait. Use the exact numbers provided. Do not speculate beyond the data.

Current data: Malacca Strait wind ${wind_kmh} km/h, wave height ${wave_m}m, swell ${swell_m}m. Singapore wind ${sg_wind_kmh} km/h.`;
}

function resilienceMovePrompt(body: Record<string, unknown>): string | null {
  const from = Number(body.from);
  const to = Number(body.to);
  const riskTotal = Number(body.riskTotal);
  if (![from, to, riskTotal].every(Number.isFinite)) return null;
  // The driver label is free text from the client; bound it defensively.
  const driver = String(body.driver ?? 'composite risk').slice(0, 120);
  return `You are a port operations analyst narrating a dashboard reading. The port resilience index moved from ${from} to ${to} (0-100, higher is better). The composite risk score is ${riskTotal}/100 and the dominant pressure component is: ${driver}.

Write exactly one factual sentence explaining the move for a duty planner. Use the exact numbers provided. Describe observed conditions only -- no recommendations, and never imply any operational action has been taken or approved.`;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    res.status(200).json({ advisory: null, available: false, reason: 'not_configured' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const prompt = body.kind === 'resilience_move' ? resilienceMovePrompt(body) : weatherPrompt(body);
  if (prompt === null) {
    res.status(400).json({ error: 'Invalid or missing numeric fields for the requested advisory kind' });
    return;
  }

  try {
    const client = new Anthropic();
    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 200,
      messages: [{ role: 'user', content: prompt }],
    });
    const advisory = response.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('');
    res.status(200).json({ advisory, available: true });
  } catch {
    res.status(200).json({ advisory: null, available: false, reason: 'upstream_error' });
  }
}
