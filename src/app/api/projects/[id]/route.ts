import { NextRequest } from 'next/server';

import { verifyApiAuth } from '@/lib/api-auth';
import { ProjectDraftInput, validateProjectInput } from '@/lib/project-store';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import {
  deleteProject,
  getProject,
  saveExistingProject,
} from '@/lib/storage/server-project-store';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  const authError = verifyApiAuth(req);
  if (authError) return authError;

  const limit = checkRateLimit(req);
  if (!limit.allowed) return rateLimitResponse(limit);

  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) return Response.json({ error: 'Project not found' }, { status: 404 });
  return Response.json({ project });
}

export async function PUT(req: NextRequest, context: RouteContext) {
  const authError = verifyApiAuth(req);
  if (authError) return authError;

  const limit = checkRateLimit(req, 'create');
  if (!limit.allowed) return rateLimitResponse(limit);

  const input = (await req.json()) as ProjectDraftInput;
  const errors = validateProjectInput(input);
  if (errors.length > 0) {
    return Response.json({ errors }, { status: 400 });
  }

  const { id } = await context.params;
  const project = await saveExistingProject(id, input);
  if (!project) return Response.json({ error: 'Project not found' }, { status: 404 });
  return Response.json({ project });
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  const authError = verifyApiAuth(req);
  if (authError) return authError;

  const limit = checkRateLimit(req);
  if (!limit.allowed) return rateLimitResponse(limit);

  const { id } = await context.params;
  const deleted = await deleteProject(id);
  if (!deleted) return Response.json({ error: 'Project not found' }, { status: 404 });
  return Response.json({ ok: true });
}
