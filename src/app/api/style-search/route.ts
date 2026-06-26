import { NextRequest } from 'next/server';

import { verifyApiAuth } from '@/lib/api-auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { findCivitaiStyleCandidates } from '@/lib/style/civitai';

export async function POST(req: NextRequest) {
  const authError = verifyApiAuth(req);
  if (authError) return authError;

  const limit = checkRateLimit(req, 'enhance');
  if (!limit.allowed) return rateLimitResponse(limit);

  const body = (await req.json().catch(() => ({}))) as {
    prompt?: string;
    references?: string[];
  };
  if (!body.prompt?.trim()) {
    return Response.json({ error: 'A figure prompt is required before finding styles.' }, { status: 400 });
  }

  const styles = await findCivitaiStyleCandidates({
    prompt: body.prompt,
    references: body.references,
  });

  return Response.json({
    styles,
    source: 'civitai',
    note: 'We found a few style options. Some requests may need a quick review before printing.',
  });
}
