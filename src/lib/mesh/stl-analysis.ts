import { existsSync, promises as fs } from 'node:fs';
import path from 'node:path';

export type MeshUnit = 'mm' | 'cm' | 'm' | 'inch' | 'unknown';

export type MeshWarningCode =
  | 'empty-mesh'
  | 'oversized-model'
  | 'high-mesh-density'
  | 'very-high-mesh-density'
  | 'large-file'
  | 'unit-heuristic';

export interface MeshPoint {
  x: number;
  y: number;
  z: number;
}

export interface MeshBoundingBox {
  min: MeshPoint;
  max: MeshPoint;
  size: MeshPoint;
}

export interface MeshAnalysisWarning {
  code: MeshWarningCode;
  severity: 'info' | 'warning' | 'critical';
  message: string;
}

export interface MeshUnitHeuristic {
  unit: MeshUnit;
  confidence: 'low' | 'medium';
  reason: string;
  scaleToMm: number | null;
}

export interface AnalyzeStlOptions {
  maxBuildVolumeMm?: MeshPoint;
  highTriangleWarningCount?: number;
  highTriangleCriticalCount?: number;
  largeFileWarningBytes?: number;
}

export interface StlMeshAnalysis {
  format: 'binary-stl' | 'ascii-stl';
  filePath: string;
  fileSizeBytes: number;
  triangleCount: number;
  boundingBox: MeshBoundingBox;
  detectedUnit: MeshUnit;
  unitHeuristic: MeshUnitHeuristic;
  interpretedSizeMm: MeshPoint | null;
  warnings: MeshAnalysisWarning[];
}

const DEFAULT_MAX_BUILD_VOLUME_MM: MeshPoint = { x: 220, y: 220, z: 250 };
const DEFAULT_HIGH_TRIANGLE_WARNING_COUNT = 500_000;
const DEFAULT_HIGH_TRIANGLE_CRITICAL_COUNT = 1_000_000;
const DEFAULT_LARGE_FILE_WARNING_BYTES = 100 * 1024 * 1024;

export async function analyzeStlFile(
  stlPath: string,
  options: AnalyzeStlOptions = {},
): Promise<StlMeshAnalysis> {
  const filePath = resolveStlPath(stlPath);
  const buffer = await fs.readFile(filePath);
  const parsed = parseStl(buffer);
  const boundingBox = buildBoundingBox(parsed.vertices);
  const unitHeuristic = detectUnitHeuristic(boundingBox.size);
  const warnings = buildMeshWarnings({
    boundingBox,
    fileSizeBytes: buffer.byteLength,
    triangleCount: parsed.triangleCount,
    unitHeuristic,
    options,
  });

  return {
    format: parsed.format,
    filePath,
    fileSizeBytes: buffer.byteLength,
    triangleCount: parsed.triangleCount,
    boundingBox,
    detectedUnit: unitHeuristic.unit,
    unitHeuristic,
    interpretedSizeMm: unitHeuristic.scaleToMm
      ? scalePoint(boundingBox.size, unitHeuristic.scaleToMm)
      : null,
    warnings,
  };
}

function resolveStlPath(stlPath: string): string {
  if (path.isAbsolute(stlPath) && existsSync(stlPath)) {
    return stlPath;
  }

  const normalizedPath = stlPath.startsWith('/') ? stlPath.slice(1) : stlPath;

  if (normalizedPath.startsWith('public/')) {
    return path.join(/*turbopackIgnore: true*/ process.cwd(), normalizedPath);
  }

  return path.join(/*turbopackIgnore: true*/ process.cwd(), 'public', normalizedPath);
}

function parseStl(buffer: Buffer): {
  format: StlMeshAnalysis['format'];
  triangleCount: number;
  vertices: MeshPoint[];
} {
  if (isBinaryStl(buffer)) {
    return parseBinaryStl(buffer);
  }

  return parseAsciiStl(buffer);
}

function isBinaryStl(buffer: Buffer): boolean {
  if (buffer.byteLength < 84) {
    return false;
  }

  const triangleCount = buffer.readUInt32LE(80);
  return 84 + triangleCount * 50 === buffer.byteLength;
}

function parseBinaryStl(buffer: Buffer): {
  format: 'binary-stl';
  triangleCount: number;
  vertices: MeshPoint[];
} {
  const triangleCount = buffer.readUInt32LE(80);
  const vertices: MeshPoint[] = [];

  for (let triangleIndex = 0; triangleIndex < triangleCount; triangleIndex += 1) {
    const triangleOffset = 84 + triangleIndex * 50;

    for (let vertexIndex = 0; vertexIndex < 3; vertexIndex += 1) {
      const vertexOffset = triangleOffset + 12 + vertexIndex * 12;
      vertices.push({
        x: buffer.readFloatLE(vertexOffset),
        y: buffer.readFloatLE(vertexOffset + 4),
        z: buffer.readFloatLE(vertexOffset + 8),
      });
    }
  }

  return { format: 'binary-stl', triangleCount, vertices };
}

function parseAsciiStl(buffer: Buffer): {
  format: 'ascii-stl';
  triangleCount: number;
  vertices: MeshPoint[];
} {
  const text = buffer.toString('utf8');
  const vertices: MeshPoint[] = [];
  const vertexPattern =
    /vertex\s+([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)\s+([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)\s+([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/g;

  for (const match of text.matchAll(vertexPattern)) {
    vertices.push({
      x: Number(match[1]),
      y: Number(match[2]),
      z: Number(match[3]),
    });
  }

  return {
    format: 'ascii-stl',
    triangleCount: Math.floor(vertices.length / 3),
    vertices,
  };
}

function buildBoundingBox(vertices: MeshPoint[]): MeshBoundingBox {
  if (vertices.length === 0) {
    return {
      min: { x: 0, y: 0, z: 0 },
      max: { x: 0, y: 0, z: 0 },
      size: { x: 0, y: 0, z: 0 },
    };
  }

  const min = { ...vertices[0] };
  const max = { ...vertices[0] };

  for (const vertex of vertices.slice(1)) {
    min.x = Math.min(min.x, vertex.x);
    min.y = Math.min(min.y, vertex.y);
    min.z = Math.min(min.z, vertex.z);
    max.x = Math.max(max.x, vertex.x);
    max.y = Math.max(max.y, vertex.y);
    max.z = Math.max(max.z, vertex.z);
  }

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

function detectUnitHeuristic(size: MeshPoint): MeshUnitHeuristic {
  const longestDimension = Math.max(size.x, size.y, size.z);

  if (longestDimension === 0) {
    return {
      unit: 'unknown',
      confidence: 'low',
      reason: 'The mesh has no measurable extents.',
      scaleToMm: null,
    };
  }

  if (longestDimension <= 12) {
    return {
      unit: 'inch',
      confidence: 'low',
      reason: 'Small STL coordinate extents often indicate inches, but STL files do not store units.',
      scaleToMm: 25.4,
    };
  }

  if (longestDimension <= 350) {
    return {
      unit: 'mm',
      confidence: 'medium',
      reason: 'The extents are typical for a printable miniature or figure measured in millimeters.',
      scaleToMm: 1,
    };
  }

  if (longestDimension <= 3_000) {
    return {
      unit: 'mm',
      confidence: 'low',
      reason: 'Large STL coordinate extents are usually millimeters, but this may need rescaling.',
      scaleToMm: 1,
    };
  }

  return {
    unit: 'unknown',
    confidence: 'low',
    reason: 'The extents are unusually large for common STL unit conventions.',
    scaleToMm: null,
  };
}

function buildMeshWarnings({
  boundingBox,
  fileSizeBytes,
  triangleCount,
  unitHeuristic,
  options,
}: {
  boundingBox: MeshBoundingBox;
  fileSizeBytes: number;
  triangleCount: number;
  unitHeuristic: MeshUnitHeuristic;
  options: AnalyzeStlOptions;
}): MeshAnalysisWarning[] {
  const warnings: MeshAnalysisWarning[] = [];
  const maxBuildVolumeMm = options.maxBuildVolumeMm ?? DEFAULT_MAX_BUILD_VOLUME_MM;
  const highTriangleWarningCount =
    options.highTriangleWarningCount ?? DEFAULT_HIGH_TRIANGLE_WARNING_COUNT;
  const highTriangleCriticalCount =
    options.highTriangleCriticalCount ?? DEFAULT_HIGH_TRIANGLE_CRITICAL_COUNT;
  const largeFileWarningBytes =
    options.largeFileWarningBytes ?? DEFAULT_LARGE_FILE_WARNING_BYTES;

  if (triangleCount === 0) {
    warnings.push({
      code: 'empty-mesh',
      severity: 'critical',
      message: 'No triangles were detected in the STL file.',
    });
  }

  if (unitHeuristic.confidence === 'low') {
    warnings.push({
      code: 'unit-heuristic',
      severity: 'info',
      message: unitHeuristic.reason,
    });
  }

  if (unitHeuristic.scaleToMm) {
    const interpretedSizeMm = scalePoint(boundingBox.size, unitHeuristic.scaleToMm);
    const oversizedAxes = findOversizedAxes(interpretedSizeMm, maxBuildVolumeMm);

    if (oversizedAxes.length > 0) {
      warnings.push({
        code: 'oversized-model',
        severity: 'warning',
        message: `Model exceeds the default build volume on ${oversizedAxes.join(', ')} axis.`,
      });
    }
  }

  if (triangleCount >= highTriangleCriticalCount) {
    warnings.push({
      code: 'very-high-mesh-density',
      severity: 'critical',
      message: `Mesh has ${triangleCount.toLocaleString('en-US')} triangles; simplify before browser preview or slicing.`,
    });
  } else if (triangleCount >= highTriangleWarningCount) {
    warnings.push({
      code: 'high-mesh-density',
      severity: 'warning',
      message: `Mesh has ${triangleCount.toLocaleString('en-US')} triangles; preview and slicer performance may be slow.`,
    });
  }

  if (fileSizeBytes >= largeFileWarningBytes) {
    warnings.push({
      code: 'large-file',
      severity: 'warning',
      message: `STL file is ${formatBytes(fileSizeBytes)}, which may be slow to upload, preview, or export.`,
    });
  }

  return warnings;
}

function findOversizedAxes(size: MeshPoint, maxBuildVolume: MeshPoint): string[] {
  return (['x', 'y', 'z'] as const).filter((axis) => size[axis] > maxBuildVolume[axis]);
}

function scalePoint(point: MeshPoint, scale: number): MeshPoint {
  return {
    x: point.x * scale,
    y: point.y * scale,
    z: point.z * scale,
  };
}

function formatBytes(bytes: number): string {
  const megabytes = bytes / 1024 / 1024;
  return `${megabytes.toFixed(1)} MB`;
}
