import { fal } from '@fal-ai/client';
import { promises as fs } from 'fs';
import path from 'path';

import { BuildForgeProject, ReferenceDraftInput } from '@/lib/project-store';
import { StyleCandidate } from '@/lib/style/civitai';

export interface ConceptGenerationResult {
  concept: ReferenceDraftInput;
  imageUrl: string;
  provider: 'fal';
  requestId?: string;
  prompt: string;
}

interface FalImageResult {
  images?: Array<{ url?: string; content_type?: string }>;
  prompt?: string;
}

export async function generateConceptImage(
  project: BuildForgeProject,
  style: StyleCandidate
): Promise<ConceptGenerationResult> {
  if (!process.env.FAL_KEY) {
    throw new Error('The picture maker is not connected yet.');
  }
  if (!style.loraPath) {
    throw new Error('Pick another style before making the picture.');
  }

  const prompt = buildConceptPrompt(project, style);
  fal.config({ credentials: process.env.FAL_KEY });

  const result = await fal.subscribe('fal-ai/flux-lora', {
    input: {
      prompt,
      image_size: 'square_hd',
      num_inference_steps: 28,
      guidance_scale: 3.5,
      num_images: 1,
      enable_safety_checker: true,
      output_format: 'png',
      loras: [
        {
          path: style.loraPath,
          scale: 0.8,
        },
      ],
    },
    logs: false,
  });

  const data = result.data as FalImageResult;
  const remoteUrl = data.images?.[0]?.url;
  if (!remoteUrl) {
    throw new Error('The picture maker did not return an image.');
  }

  const imageUrl = await downloadConceptImage(project.id, remoteUrl);
  return {
    concept: {
      type: 'image',
      source: 'generated',
      sourceTitle: `${project.name} concept art`,
      sourceDescription: `Generated concept using ${style.name} as a broad style reference. The character should stay original.`,
      imageUrl,
    },
    imageUrl,
    provider: 'fal',
    requestId: result.requestId,
    prompt,
  };
}

function buildConceptPrompt(project: BuildForgeProject, style: StyleCandidate): string {
  return [
    project.packet.ipSafetyRewrite.rewrittenPrompt,
    '',
    'Create a single front-facing collectible figure concept image for 3D conversion.',
    'Show the full body, readable silhouette, display base, accessory placement, toy-like proportions, clean studio lighting, neutral background.',
    'Do not include text, logos, watermarks, exact character likeness, or brand marks.',
    `Style direction: ${style.promptAddon}.`,
  ].join('\n');
}

async function downloadConceptImage(projectId: string, remoteUrl: string): Promise<string> {
  const response = await fetch(remoteUrl);
  if (!response.ok) {
    throw new Error(`Concept image download failed with status ${response.status}.`);
  }

  const contentType = response.headers.get('content-type') || 'image/png';
  const extension = contentType.includes('jpeg') || contentType.includes('jpg') ? 'jpg' : 'png';
  const body = Buffer.from(await response.arrayBuffer());
  const fileName = `${Date.now()}-concept.${extension}`;
  const uploadDir = path.join(process.cwd(), 'public', 'uploads', projectId, 'concepts');
  const uploadPath = path.join(uploadDir, fileName);
  await fs.mkdir(uploadDir, { recursive: true });
  await fs.writeFile(uploadPath, body);
  return `/uploads/${projectId}/concepts/${fileName}`;
}
