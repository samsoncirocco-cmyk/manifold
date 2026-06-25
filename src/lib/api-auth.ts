// API authentication utility
// Adapted from TatT pattern — simplified for anonymous-only MVP

import { NextRequest } from 'next/server';

const API_KEY_HEADER = 'x-api-key';
const API_KEY_ENV = 'BUILDFORGE_API_KEY';

/**
 * Verify API request authentication.
 * For MVP (anonymous mode), this always passes.
 * When BUILDFORGE_API_KEY is set, requests must include x-api-key header.
 */
export function verifyApiAuth(req: NextRequest): Response | null {
  const configuredKey = process.env[API_KEY_ENV];

  // No key configured — anonymous mode, allow all
  if (!configuredKey) {
    return null;
  }

  const providedKey = req.headers.get(API_KEY_HEADER);
  if (providedKey !== configuredKey) {
    return Response.json(
      { error: 'Unauthorized', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  }

  return null;
}
