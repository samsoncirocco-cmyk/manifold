import { NextRequest } from 'next/server';
import { promises as fs } from 'fs';
import path from 'path';

import {
  ReferenceDraftInput,
  validateReferenceInput,
} from '@/lib/project-store';
import { verifyApiAuth } from '@/lib/api-auth';
import { checkRateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { saveProjectReference } from '@/lib/storage/server-project-store';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
  const authError = verifyApiAuth(req);
  if (authError) return authError;

  const limit = checkRateLimit(req, 'create');
  if (!limit.allowed) return rateLimitResponse(limit);

  const { id } = await context.params;
  const input = req.headers.get('content-type')?.includes('multipart/form-data')
    ? await referenceInputFromForm(req, id)
    : ((await req.json()) as ReferenceDraftInput);

  const errors = validateReferenceInput(input);
  if (errors.length > 0) {
    return Response.json({ errors }, { status: 400 });
  }

  const project = await saveProjectReference(id, input);
  if (!project) return Response.json({ error: 'Project not found' }, { status: 404 });
  return Response.json({ project }, { status: 201 });
}

async function referenceInputFromForm(
  req: NextRequest,
  projectId: string
): Promise<ReferenceDraftInput> {
  const form = await req.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    return {
      type: 'model',
      source: 'upload',
      sourceTitle: '',
    };
  }

  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  const isModel = ['stl', 'obj', 'glb', 'usdz'].includes(extension);
  const fileName = `${Date.now()}-${sanitizeFileName(file.name)}`;
  const uploadDir = path.join(process.cwd(), 'public', 'uploads', projectId);
  const uploadPath = path.join(uploadDir, fileName);
  await fs.mkdir(uploadDir, { recursive: true });
  await fs.writeFile(uploadPath, Buffer.from(await file.arrayBuffer()));

  const publicUrl = `/uploads/${projectId}/${fileName}`;
  return {
    type: isModel ? 'model' : 'image',
    source: 'upload',
    sourceTitle: stringValue(form.get('sourceTitle')) || file.name,
    sourceDescription:
      stringValue(form.get('sourceDescription')) ||
      'Uploaded reference stored as inspiration only.',
    imageUrl: isModel ? undefined : publicUrl,
    modelUrl: isModel ? publicUrl : undefined,
    modelFormat: isModel ? (extension as ReferenceDraftInput['modelFormat']) : undefined,
    fileName: file.name,
    fileSizeBytes: file.size,
  };
}

function stringValue(value: FormDataEntryValue | null): string | undefined {
  return typeof value === 'string' ? value.trim() || undefined : undefined;
}

function sanitizeFileName(fileName: string): string {
  return fileName.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
}
