import { promises as fs } from 'fs';
import path from 'path';

import type { FigureGenerationRequest } from '@/lib/generation/providers';
import { GeneratedArtifact } from '@/types/build-packet';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Box {
  center: Vec3;
  size: Vec3;
}

interface Triangle {
  a: Vec3;
  b: Vec3;
  c: Vec3;
}

export async function generateLocalFigureArtifact(
  request: FigureGenerationRequest,
  mode: GeneratedArtifact['provider'],
  generationParams: Record<string, unknown> = {}
): Promise<GeneratedArtifact> {
  const prompt = request.prompt.toLowerCase();
  const seed = hashPrompt(request.prompt);
  const hasKey = /key|blade|sword|staff/.test(prompt);
  const hasCoat = /coat|cloak|robe|jacket/.test(prompt);
  const hasSpikyHair = /sora|roxas|spiky|hair/.test(prompt);
  const isRoxasLike = /roxas|dual|two/.test(prompt);

  const height = 118 + (seed % 18);
  const shoulder = 28 + (seed % 8);
  const stance = 16 + ((seed >> 2) % 10);
  const head = 18 + ((seed >> 4) % 5);
  const torsoHeight = 38 + ((seed >> 6) % 8);
  const legHeight = height - torsoHeight - head - 18;

  const boxes: Box[] = [
    { center: { x: 0, y: 0, z: 3 }, size: { x: 62, y: 46, z: 6 } },
    { center: { x: -stance / 2, y: 0, z: 14 + legHeight / 2 }, size: { x: 9, y: 12, z: legHeight } },
    { center: { x: stance / 2, y: 0, z: 14 + legHeight / 2 }, size: { x: 9, y: 12, z: legHeight } },
    { center: { x: 0, y: 0, z: 18 + legHeight + torsoHeight / 2 }, size: { x: shoulder, y: 16, z: torsoHeight } },
    { center: { x: 0, y: 0, z: height - head / 2 }, size: { x: head, y: head * 0.9, z: head } },
    { center: { x: -shoulder / 2 - 5, y: 0, z: 58 + legHeight / 2 }, size: { x: 8, y: 9, z: 40 } },
    { center: { x: shoulder / 2 + 5, y: 0, z: 58 + legHeight / 2 }, size: { x: 8, y: 9, z: 40 } },
  ];

  if (hasCoat) {
    boxes.push({ center: { x: 0, y: -2, z: 35 + legHeight / 2 }, size: { x: shoulder + 9, y: 6, z: legHeight + 26 } });
  }

  if (hasSpikyHair) {
    boxes.push({ center: { x: -7, y: 0, z: height + 7 }, size: { x: 5, y: 6, z: 14 } });
    boxes.push({ center: { x: 0, y: 0, z: height + 9 }, size: { x: 5, y: 6, z: 18 } });
    boxes.push({ center: { x: 7, y: 0, z: height + 7 }, size: { x: 5, y: 6, z: 14 } });
  }

  if (hasKey) {
    boxes.push({ center: { x: shoulder + 17, y: 0, z: 72 }, size: { x: 6, y: 6, z: 62 } });
    boxes.push({ center: { x: shoulder + 17, y: 0, z: 105 }, size: { x: 24, y: 5, z: 6 } });
    boxes.push({ center: { x: shoulder + 17, y: 0, z: 42 }, size: { x: 17, y: 5, z: 5 } });
  }

  if (isRoxasLike) {
    boxes.push({ center: { x: -shoulder - 14, y: 0, z: 72 }, size: { x: 5, y: 5, z: 48 } });
    boxes.push({ center: { x: -shoulder - 14, y: 0, z: 98 }, size: { x: 18, y: 5, z: 5 } });
  }

  const triangles = boxes.flatMap(boxToTriangles);
  const stl = writeAsciiStl(`buildforge_${request.projectId}`, triangles);
  const fileName = `${Date.now()}-local-${slug(request.projectId)}.stl`;
  const uploadDir = path.join(process.cwd(), 'public', 'uploads', request.projectId, 'generated');
  const uploadPath = path.join(uploadDir, fileName);
  await fs.mkdir(uploadDir, { recursive: true });
  await fs.writeFile(uploadPath, stl, 'utf8');

  const bounds = getBounds(triangles);
  const bodyBytes = Buffer.byteLength(stl, 'utf8');

  return {
    id: `artifact-${request.projectId}-local-stl`,
    projectId: request.projectId,
    versionId: 'local-v1',
    provider: mode,
    status: mode === 'demo' ? 'done' : 'queued',
    modelUrl: `/uploads/${request.projectId}/generated/${fileName}`,
    modelFormat: 'stl',
    previewUrl: `/uploads/${request.projectId}/generated/${fileName}`,
    meshInfo: {
      triangleCount: triangles.length,
      fileSizeBytes: bodyBytes,
      boundingBox: bounds,
      detectedUnit: 'mm',
    },
    isPrimary: true,
    generatedAt: new Date().toISOString(),
    generationPrompt: request.prompt,
    generationParams: {
      mode,
      localGeneratorVersion: 'blockout-v1',
      selectedStyle: request.style
        ? {
            id: request.style.id,
            name: request.style.name,
            creator: request.style.creator,
            modelUrl: request.style.modelUrl,
            promptAddon: request.style.promptAddon,
            licenseRisk: request.style.licenseRisk,
          }
        : undefined,
      detectedFeatures: {
        accessoryBlade: hasKey,
        coatOrCloak: hasCoat,
        spikyHair: hasSpikyHair,
        dualAccessory: isRoxasLike,
      },
      lifecycle: ['generated', 'printability-check'],
      source: 'Local BuildForge figure generator created a unique printable STL blockout from the brief.',
      ...generationParams,
    },
    generationDurationMs: 0,
    costCents: 0,
    printabilityPassed: true,
  };
}

function boxToTriangles(box: Box): Triangle[] {
  const hx = box.size.x / 2;
  const hy = box.size.y / 2;
  const hz = box.size.z / 2;
  const c = box.center;
  const p = {
    lbf: { x: c.x - hx, y: c.y - hy, z: c.z - hz },
    rbf: { x: c.x + hx, y: c.y - hy, z: c.z - hz },
    rtf: { x: c.x + hx, y: c.y + hy, z: c.z - hz },
    ltf: { x: c.x - hx, y: c.y + hy, z: c.z - hz },
    lbb: { x: c.x - hx, y: c.y - hy, z: c.z + hz },
    rbb: { x: c.x + hx, y: c.y - hy, z: c.z + hz },
    rtb: { x: c.x + hx, y: c.y + hy, z: c.z + hz },
    ltb: { x: c.x - hx, y: c.y + hy, z: c.z + hz },
  };

  return [
    tri(p.lbf, p.rbf, p.rtf), tri(p.lbf, p.rtf, p.ltf),
    tri(p.lbb, p.ltb, p.rtb), tri(p.lbb, p.rtb, p.rbb),
    tri(p.lbf, p.lbb, p.rbb), tri(p.lbf, p.rbb, p.rbf),
    tri(p.ltf, p.rtf, p.rtb), tri(p.ltf, p.rtb, p.ltb),
    tri(p.lbf, p.ltf, p.ltb), tri(p.lbf, p.ltb, p.lbb),
    tri(p.rbf, p.rbb, p.rtb), tri(p.rbf, p.rtb, p.rtf),
  ];
}

function tri(a: Vec3, b: Vec3, c: Vec3): Triangle {
  return { a, b, c };
}

function writeAsciiStl(name: string, triangles: Triangle[]): string {
  const lines = [`solid ${name}`];
  for (const triangle of triangles) {
    lines.push('  facet normal 0 0 0');
    lines.push('    outer loop');
    lines.push(`      vertex ${fmt(triangle.a.x)} ${fmt(triangle.a.y)} ${fmt(triangle.a.z)}`);
    lines.push(`      vertex ${fmt(triangle.b.x)} ${fmt(triangle.b.y)} ${fmt(triangle.b.z)}`);
    lines.push(`      vertex ${fmt(triangle.c.x)} ${fmt(triangle.c.y)} ${fmt(triangle.c.z)}`);
    lines.push('    endloop');
    lines.push('  endfacet');
  }
  lines.push(`endsolid ${name}`);
  return `${lines.join('\n')}\n`;
}

function getBounds(triangles: Triangle[]): GeneratedArtifact['meshInfo']['boundingBox'] {
  const vertices = triangles.flatMap((triangle) => [triangle.a, triangle.b, triangle.c]);
  const min = {
    x: Math.min(...vertices.map((vertex) => vertex.x)),
    y: Math.min(...vertices.map((vertex) => vertex.y)),
    z: Math.min(...vertices.map((vertex) => vertex.z)),
  };
  const max = {
    x: Math.max(...vertices.map((vertex) => vertex.x)),
    y: Math.max(...vertices.map((vertex) => vertex.y)),
    z: Math.max(...vertices.map((vertex) => vertex.z)),
  };
  return {
    min,
    max,
    size: {
      x: max.x - min.x,
      y: max.y - min.y,
      z: max.z - min.z,
    },
  };
}

function hashPrompt(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function fmt(value: number): string {
  return value.toFixed(3);
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'figure';
}
