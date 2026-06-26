import { NextRequest } from 'next/server';

import {
  downloadTencentGeneratedModel,
  queryTencentHunyuanRapidJob,
} from '@/lib/generation/tencent-hunyuan';
import { verifyApiAuth } from '@/lib/api-auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import {
  getProject,
  saveGeneratedArtifact,
} from '@/lib/storage/server-project-store';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  return pollGenerationStatus(req, context);
}

export async function POST(req: NextRequest, context: RouteContext) {
  return pollGenerationStatus(req, context);
}

async function pollGenerationStatus(req: NextRequest, context: RouteContext) {
  const authError = verifyApiAuth(req);
  if (authError) return authError;

  const limit = checkRateLimit(req, 'generate');
  if (!limit.allowed) return rateLimitResponse(limit);

  const { id } = await context.params;
  const project = await getProject(id);
  if (!project) return Response.json({ error: 'Project not found' }, { status: 404 });

  const artifact = project.packet.generatedArtifacts.find((item) => item.provider === 'tencent');
  if (!artifact?.providerJobId) {
    return Response.json(
      { error: 'This figure does not have a model job yet.' },
      { status: 409 }
    );
  }

  let job;
  try {
    job = await queryTencentHunyuanRapidJob(artifact.providerJobId);
  } catch {
    return Response.json(
      { error: 'Could not check the model yet. Try again in a moment.' },
      { status: 502 }
    );
  }
  if (job.status !== 'DONE') {
    return Response.json({
      project,
      generation: {
        provider: 'tencent',
        jobId: artifact.providerJobId,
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
    projectId: id,
    resultFiles: job.resultFiles,
  });

  if (!downloadedArtifact) {
    return Response.json({
      project,
      generation: {
        provider: 'tencent',
        jobId: artifact.providerJobId,
        status: job.status,
        errorCode: job.errorCode,
        errorMessage: job.errorMessage,
        requestId: job.requestId,
        resultFiles: job.resultFiles,
        downloaded: false,
      },
    });
  }

  const updatedProject = await saveGeneratedArtifact(id, downloadedArtifact);
  if (!updatedProject) return Response.json({ error: 'Project not found' }, { status: 404 });

  return Response.json({
    project: updatedProject,
    generation: {
      provider: 'tencent',
      jobId: artifact.providerJobId,
      status: job.status,
      errorCode: job.errorCode,
      errorMessage: job.errorMessage,
      requestId: job.requestId,
      resultFiles: job.resultFiles,
      downloaded: true,
      artifact: downloadedArtifact,
    },
  });
}
