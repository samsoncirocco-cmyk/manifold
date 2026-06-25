import { NextRequest } from 'next/server';

import { verifyApiAuth } from '@/lib/api-auth';
import { ProjectDraftInput, validateProjectInput } from '@/lib/project-store';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { listProjects, saveNewProject } from '@/lib/storage/server-project-store';

export async function GET(req: NextRequest) {
  const authError = verifyApiAuth(req);
  if (authError) return authError;

  const limit = checkRateLimit(req);
  if (!limit.allowed) return rateLimitResponse(limit);

  return Response.json({ projects: await listProjects() });
}

export async function POST(req: NextRequest) {
  const authError = verifyApiAuth(req);
  if (authError) return authError;

  const limit = checkRateLimit(req, 'create');
  if (!limit.allowed) return rateLimitResponse(limit);

  const input = (await req.json()) as ProjectDraftInput;
  const errors = validateProjectInput(input);
  if (errors.length > 0) {
    return Response.json({ errors }, { status: 400 });
  }

  const project = await saveNewProject(input);
  return Response.json({ project }, { status: 201 });
}
