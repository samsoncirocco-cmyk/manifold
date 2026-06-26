import { NextRequest } from 'next/server';

import { verifyApiAuth } from '@/lib/api-auth';
import { getFigureGenerationProvider } from '@/lib/generation/providers';
import {
  downloadTencentGeneratedModel,
  queryTencentHunyuanRapidJob,
} from '@/lib/generation/tencent-hunyuan';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import {
  getProject,
  saveGeneratedArtifact,
} from '@/lib/storage/server-project-store';
import { StyleCandidate } from '@/lib/style/civitai';
import { GenerationProviderId } from '@/types/build-packet';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
  const authError = verifyApiAuth(req);
  if (authError) return authError;

  const limit = checkRateLimit(req, 'generate');
  if (!limit.allowed) return rateLimitResponse(limit);

  const { id } = await context.params;
  const body = (await req.json().catch(() => ({}))) as {
    provider?: GenerationProviderId;
    style?: StyleCandidate;
  };
  const project = await getProject(id);
  if (!project) return Response.json({ error: 'Project not found' }, { status: 404 });

  const providerId = body.provider || project.intake.generationProvider || 'demo';
  if (!isGenerationProvider(providerId)) {
    return Response.json({ error: 'Unsupported generation provider.' }, { status: 400 });
  }

  const artifact = project.packet.generatedArtifacts[0];
  if (providerId === 'tencent' && artifact?.provider === 'tencent' && artifact.providerJobId) {
    return pollTencentJob(id, artifact.providerJobId);
  }

  let updatedProject;
  try {
    const provider = getFigureGenerationProvider(providerId);
    const generatedArtifact = await provider.generate({
      projectId: id,
      prompt: buildStyledPrompt(project.packet.enhancedSpec.generationPrompt, body.style),
      provider: providerId,
      style: body.style,
    });
    updatedProject = await saveGeneratedArtifact(id, generatedArtifact);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Could not create the model preview.' },
      { status: 502 }
    );
  }
  if (!updatedProject) return Response.json({ error: 'Project not found' }, { status: 404 });

  return Response.json({ project: updatedProject });
}

async function pollTencentJob(projectId: string, jobId: string) {
  const project = await getProject(projectId);
  const artifact = project?.packet.generatedArtifacts[0];
  if (!project || !artifact) {
    return Response.json({ error: 'Project not found' }, { status: 404 });
  }

  let job;
  try {
    job = await queryTencentHunyuanRapidJob(jobId);
  } catch {
    return Response.json(
      { error: 'Could not check the model yet. Try again in a moment.' },
      { status: 502 }
    );
  }
  if (job.status !== 'DONE') {
    const updatedProject = await saveGeneratedArtifact(projectId, {
      ...artifact,
      status: job.status === 'FAIL' ? 'failed' : job.status === 'WAIT' ? 'queued' : 'running',
      generationParams: {
        ...artifact.generationParams,
        hunyuanStatus: job.status,
        hunyuanErrorCode: job.errorCode,
        hunyuanErrorMessage: job.errorMessage,
        lifecycle: [job.status.toLowerCase()],
      },
    });

    return Response.json({
      project: updatedProject || project,
      generation: {
        provider: 'tencent',
        jobId,
        status: job.status,
        errorCode: job.errorCode,
        errorMessage: job.errorMessage,
        requestId: job.requestId,
        resultFiles: job.resultFiles,
        downloaded: false,
      },
    });
  }

  const downloadedArtifact = await downloadTencentGeneratedModel({
    artifact,
    projectId,
    resultFiles: job.resultFiles,
  });
  if (!downloadedArtifact) {
    return Response.json({
      project,
      generation: {
        provider: 'tencent',
        jobId,
        status: job.status,
        requestId: job.requestId,
        resultFiles: job.resultFiles,
        downloaded: false,
      },
    });
  }

  const updatedProject = await saveGeneratedArtifact(projectId, {
    ...downloadedArtifact,
    status: 'done',
  });
  if (!updatedProject) return Response.json({ error: 'Project not found' }, { status: 404 });

  return Response.json({
    project: updatedProject,
    generation: {
      provider: 'tencent',
      jobId,
      status: job.status,
      requestId: job.requestId,
      resultFiles: job.resultFiles,
      downloaded: true,
      artifact: downloadedArtifact,
    },
  });
}

function isGenerationProvider(value: string): value is GenerationProviderId {
  return value === 'demo' || value === 'tencent' || value === 'meshy';
}

function buildStyledPrompt(prompt: string, style?: StyleCandidate): string {
  if (!style) return prompt;
  return [
    prompt,
    '',
    `Style direction from selected style: ${style.promptAddon}.`,
    `Use ${style.name} by ${style.creator} only as a broad look reference; keep the character original and avoid exact likeness.`,
  ].join('\n');
}
