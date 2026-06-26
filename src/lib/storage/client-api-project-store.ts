'use client';

import {
  BuildForgeProject,
  ProjectDraftInput,
  ReferenceDraftInput,
} from '@/lib/project-store';
import type { StyleCandidate } from '@/lib/style/civitai';

interface ProjectListResponse {
  projects: BuildForgeProject[];
}

interface ProjectResponse {
  project: BuildForgeProject;
}

interface ErrorResponse {
  error?: string;
  errors?: string[];
}

interface StyleSearchResponse {
  note?: string;
  source: string;
  styles: StyleCandidate[];
}

export async function loadApiProjects(): Promise<BuildForgeProject[]> {
  const response = await fetch('/api/projects', { cache: 'no-store' });
  const payload = await parseResponse<ProjectListResponse>(response);
  return payload.projects;
}

export async function createApiProject(input: ProjectDraftInput): Promise<BuildForgeProject> {
  const response = await fetch('/api/projects', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  const payload = await parseResponse<ProjectResponse>(response);
  return payload.project;
}

export async function deleteApiProject(id: string): Promise<void> {
  const response = await fetch(`/api/projects/${id}`, { method: 'DELETE' });
  await parseResponse<{ ok: boolean }>(response);
}

export async function addApiProjectReference(
  projectId: string,
  input: ReferenceDraftInput
): Promise<BuildForgeProject> {
  const response = await fetch(`/api/projects/${projectId}/references`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  const payload = await parseResponse<ProjectResponse>(response);
  return payload.project;
}

export async function uploadApiProjectReference(
  projectId: string,
  file: File,
  input: ReferenceDraftInput
): Promise<BuildForgeProject> {
  const body = new FormData();
  body.set('file', file);
  if (input.sourceTitle) body.set('sourceTitle', input.sourceTitle);
  if (input.sourceDescription) body.set('sourceDescription', input.sourceDescription);

  const response = await fetch(`/api/projects/${projectId}/references`, {
    method: 'POST',
    body,
  });
  const payload = await parseResponse<ProjectResponse>(response);
  return payload.project;
}

export async function requestApiProjectGeneration(
  projectId: string,
  provider: ProjectDraftInput['generationProvider'],
  style?: StyleCandidate
): Promise<BuildForgeProject> {
  const response = await fetch(`/api/projects/${projectId}/generation`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ provider, style }),
  });
  const payload = await parseResponse<ProjectResponse>(response);
  return payload.project;
}

export async function searchApiStyles(
  prompt: string,
  references: string[] = []
): Promise<StyleSearchResponse> {
  const response = await fetch('/api/style-search', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ prompt, references }),
  });
  return parseResponse<StyleSearchResponse>(response);
}

export async function generateApiConcept(
  projectId: string,
  style: StyleCandidate
): Promise<BuildForgeProject> {
  const response = await fetch(`/api/projects/${projectId}/concepts`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ style }),
  });
  const payload = await parseResponse<ProjectResponse>(response);
  return payload.project;
}

async function parseResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => ({}))) as ErrorResponse;
  if (!response.ok) {
    const message = payload.errors?.join(' ') || payload.error || 'Request failed.';
    throw new Error(message);
  }
  return payload as T;
}
