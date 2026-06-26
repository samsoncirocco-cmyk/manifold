import { NextRequest } from 'next/server';

import { createSupabaseServiceClient } from '@/lib/supabase/server';

type UrlCandidate = {
  keyPath: string;
  url: string;
};

export async function POST(req: NextRequest) {
  const compilationId = req.nextUrl.searchParams.get('id');
  if (!compilationId) {
    return Response.json({ error: 'Missing compilation id.' }, { status: 400 });
  }

  const payload = (await req.json().catch(() => null)) as unknown;
  const urls = collectUrlCandidates(payload);
  const glbUrl = findUrl(urls, '.glb') || findUrl(urls, '.glTF') || findUrl(urls, 'model_mesh') || urls[0]?.url;
  const stlUrl = findUrl(urls, '.stl') || null;

  if (!glbUrl && !stlUrl) {
    return Response.json({ error: 'Fal payload did not include a generated model URL.' }, { status: 400 });
  }

  const { error } = await createSupabaseServiceClient()
    .from('compilations')
    .update({
      glb_url: glbUrl || stlUrl,
      stl_url: stlUrl,
      status: 'CHECKOUT_READY',
    })
    .eq('id', compilationId);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ ok: true });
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
    return isModelUrl(value) ? [{ keyPath, url: value }] : [];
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
