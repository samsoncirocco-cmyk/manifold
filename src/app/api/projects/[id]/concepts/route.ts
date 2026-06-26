import { NextRequest } from 'next/server';

import { verifyApiAuth } from '@/lib/api-auth';
import { generateConceptImage } from '@/lib/generation/concept-image';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { getProject, saveProjectReference } from '@/lib/storage/server-project-store';
import { StyleCandidate } from '@/lib/style/civitai';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
  const authError = verifyApiAuth(req);
  if (authError) return authError;

  const limit = checkRateLimit(req, 'generate');
  if (!limit.allowed) return rateLimitResponse(limit);

  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) return Response.json({ error: 'Project not found' }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as { style?: StyleCandidate };
  if (!body.style) {
    return Response.json({ error: 'Pick a style before making the picture.' }, { status: 400 });
  }

  try {
    const result = await generateConceptImage(project, body.style);
    const updatedProject = await saveProjectReference(id, result.concept);
    return Response.json({
      concept: {
        imageUrl: result.imageUrl,
        provider: result.provider,
        requestId: result.requestId,
        prompt: result.prompt,
      },
      project: updatedProject || project,
    });
  } catch (error) {
    return Response.json(
      {
        error: error instanceof Error ? error.message : 'Could not make the picture.',
        setupRequired: error instanceof Error && error.message.includes('picture maker'),
      },
      { status: 502 }
    );
  }
}
