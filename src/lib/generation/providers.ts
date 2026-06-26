import { generateLocalFigureArtifact } from '@/lib/generation/local-figure-stl';
import { submitTencentHunyuanRapidJob } from '@/lib/generation/tencent-hunyuan';
import { StyleCandidate } from '@/lib/style/civitai';
import { GeneratedArtifact, GenerationProviderId } from '@/types/build-packet';

export interface FigureGenerationRequest {
  projectId: string;
  prompt: string;
  provider: GenerationProviderId;
  style?: StyleCandidate;
}

export interface FigureGenerationProvider {
  id: GenerationProviderId;
  generate(request: FigureGenerationRequest): Promise<GeneratedArtifact>;
}

export function getFigureGenerationProvider(id: GenerationProviderId): FigureGenerationProvider {
  if (id === 'meshy') return meshyProvider;
  if (id === 'tencent') return tencentProvider;
  return demoProvider;
}

const demoProvider: FigureGenerationProvider = {
  id: 'demo',
  async generate(request) {
    return generateLocalFigureArtifact(request, 'demo');
  },
};

const meshyProvider: FigureGenerationProvider = {
  id: 'meshy',
  async generate(request) {
    if (!process.env.MESHY_API_KEY) {
      return generateLocalFigureArtifact(request, 'meshy', {
        source: 'Meshy selected; local BuildForge preview used until Meshy credentials are configured.',
      });
    }

    const response = await fetch('https://api.meshy.ai/openapi/v2/text-to-3d', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${process.env.MESHY_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        mode: 'preview',
        prompt: request.prompt.slice(0, 600),
        model_type: 'standard',
        ai_model: 'latest',
        should_remesh: true,
      }),
    });

    if (!response.ok) {
      throw new Error(`Meshy preview request failed with status ${response.status}.`);
    }

    const payload = (await response.json()) as { result?: string };
    const artifact = await generateLocalFigureArtifact(request, 'meshy');
    return {
      ...artifact,
      provider: 'meshy',
      providerJobId: payload.result,
      generationParams: {
        ...artifact.generationParams,
        meshyEndpoint: '/openapi/v2/text-to-3d',
        meshyMode: 'preview',
        meshyTaskId: payload.result,
        lifecycle: ['queued'],
        source: 'Meshy preview task created; retrieve task output when it completes.',
      },
      printabilityPassed: undefined,
    };
  },
};

const tencentProvider: FigureGenerationProvider = {
  id: 'tencent',
  async generate(request) {
    if (!process.env.TENCENTCLOUD_SECRET_ID || !process.env.TENCENTCLOUD_SECRET_KEY) {
      return generateLocalFigureArtifact(request, 'tencent', {
        source: 'Tencent Hunyuan selected; local BuildForge preview used until Tencent credentials are configured.',
      });
    }

    const submitted = await submitTencentHunyuanRapidJob(request.prompt);

    const artifact = await generateLocalFigureArtifact(request, 'tencent', {
      hunyuanEndpoint: submitted.endpoint,
      hunyuanAction: 'SubmitHunyuanTo3DRapidJob',
      hunyuanQueryAction: 'QueryHunyuanTo3DRapidJob',
      hunyuanResultFormat: 'STL',
      hunyuanGeometryOnly: true,
      hunyuanJobId: submitted.jobId,
      hunyuanRequestId: submitted.requestId,
      lifecycle: ['queued'],
      source: 'Tencent Hunyuan 3D Rapid job created; local STL remains as preview until the status endpoint downloads the result.',
    });

    return {
      ...artifact,
      provider: 'tencent',
      providerJobId: submitted.jobId,
      printabilityPassed: undefined,
    };
  },
};
