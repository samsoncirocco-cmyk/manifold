type UrlCandidate = {
  keyPath: string;
  url: string;
};

export type FalModelResult = {
  glbUrl: string | null;
  stlUrl: string | null;
  primaryUrl: string | null;
};

export function extractFalRequestId(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const direct = record.request_id || record.requestId;
  return typeof direct === 'string' && direct.trim() ? direct.trim() : null;
}

export function extractFalModelResult(value: unknown): FalModelResult {
  const urls = collectUrlCandidates(value);
  const glbUrl = findUrl(urls, '.glb') || findUrl(urls, '.gltf') || findUrl(urls, 'model_mesh');
  const stlUrl = findUrl(urls, '.stl');

  return {
    glbUrl,
    stlUrl,
    primaryUrl: glbUrl || stlUrl || urls[0]?.url || null,
  };
}

function findUrl(candidates: UrlCandidate[], needle: string): string | null {
  const lowerNeedle = needle.toLowerCase();
  return (
    candidates.find((candidate) => candidate.url.toLowerCase().includes(lowerNeedle))?.url ||
    candidates.find((candidate) => candidate.keyPath.toLowerCase().includes(lowerNeedle))?.url ||
    null
  );
}

function collectUrlCandidates(value: unknown, keyPath = ''): UrlCandidate[] {
  if (typeof value === 'string') {
    return isModelUrl(value) || isModelUrlAtKeyPath(value, keyPath) ? [{ keyPath, url: value }] : [];
  }

  if (Array.isArray(value)) {
    return value.flatMap((item, index) => collectUrlCandidates(item, `${keyPath}[${index}]`));
  }

  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, nested]) => {
      const nextPath = keyPath ? `${keyPath}.${key}` : key;
      return collectUrlCandidates(nested, nextPath);
    });
  }

  return [];
}

function isModelUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const pathname = url.pathname.toLowerCase();
    return pathname.endsWith('.glb') || pathname.endsWith('.gltf') || pathname.endsWith('.stl');
  } catch {
    return false;
  }
}

function isModelUrlAtKeyPath(value: string, keyPath: string): boolean {
  const normalized = keyPath.toLowerCase();
  return (normalized.includes('model_mesh') || normalized.includes('model') || normalized.includes('mesh')) && isHttpUrlLike(value);
}

function isHttpUrlLike(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}
