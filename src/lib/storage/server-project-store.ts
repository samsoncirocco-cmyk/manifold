import { promises as fs } from 'fs';
import path from 'path';

import {
  BuildForgeProject,
  ProjectDraftInput,
  ReferenceDraftInput,
  addReferenceToProject,
  createProject,
  updateProject,
} from '@/lib/project-store';
import { GeneratedArtifact } from '@/types/build-packet';

const DATA_DIR = path.join(process.cwd(), '.buildforge-data');
const DATA_FILE = path.join(DATA_DIR, 'projects.json');

export async function listProjects(): Promise<BuildForgeProject[]> {
  const projects = await readProjects();
  return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getProject(id: string): Promise<BuildForgeProject | null> {
  const projects = await readProjects();
  return projects.find((project) => project.id === id) || null;
}

export async function saveNewProject(input: ProjectDraftInput): Promise<BuildForgeProject> {
  const projects = await readProjects();
  const project = createProject({ ...input, generationProvider: 'demo' });
  projects.unshift(project);
  await writeProjects(projects);
  return project;
}

export async function saveExistingProject(
  id: string,
  input: ProjectDraftInput
): Promise<BuildForgeProject | null> {
  const projects = await readProjects();
  const index = projects.findIndex((project) => project.id === id);
  if (index === -1) return null;

  const project = updateProject(projects[index], { ...input, generationProvider: 'demo' });
  projects[index] = project;
  await writeProjects(projects);
  return project;
}

export async function saveProjectReference(
  id: string,
  input: ReferenceDraftInput
): Promise<BuildForgeProject | null> {
  const projects = await readProjects();
  const index = projects.findIndex((project) => project.id === id);
  if (index === -1) return null;

  const project = addReferenceToProject(projects[index], input);
  projects[index] = project;
  await writeProjects(projects);
  return project;
}

export async function deleteProject(id: string): Promise<boolean> {
  const projects = await readProjects();
  const next = projects.filter((project) => project.id !== id);
  if (next.length === projects.length) return false;
  await writeProjects(next);
  return true;
}

export async function saveGeneratedArtifact(
  id: string,
  artifact: GeneratedArtifact
): Promise<BuildForgeProject | null> {
  const projects = await readProjects();
  const index = projects.findIndex((project) => project.id === id);
  if (index === -1) return null;

  const now = new Date().toISOString();
  const existing = projects[index];
  const project: BuildForgeProject = {
    ...existing,
    status: 'review',
    updatedAt: now,
    packet: {
      ...existing.packet,
      project: {
        ...existing.packet.project,
        status: 'review',
        updatedAt: now,
      },
      generatedArtifacts: [
        {
          ...artifact,
          isPrimary: true,
        },
        ...existing.packet.generatedArtifacts.filter((item) => item.id !== artifact.id),
      ],
      enhancedSpec: {
        ...existing.packet.enhancedSpec,
        providerId: artifact.provider,
        providerModel:
          artifact.provider === 'tencent'
            ? 'Tencent Hunyuan 3D Rapid'
            : artifact.provider === 'meshy'
              ? 'Meshy text-to-3d preview'
              : 'BuildForge local figure STL',
      },
      printability: {
        ...existing.packet.printability,
        checkedAt: now,
        meshDensityCheck: {
          ...existing.packet.printability.meshDensityCheck,
          triangleCount: artifact.meshInfo.triangleCount,
        },
      },
    },
  };

  projects[index] = project;
  await writeProjects(projects);
  return project;
}

async function readProjects(): Promise<BuildForgeProject[]> {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return [];
    throw error;
  }
}

async function writeProjects(projects: BuildForgeProject[]): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(projects, null, 2));
}
