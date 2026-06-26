import { NextRequest } from 'next/server';

import { extractFalModelResult, extractFalRequestId } from '@/lib/generation/fal-results';
import { createSupabaseServiceClient } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  const compilationId = req.nextUrl.searchParams.get('id')?.trim();
  const secret = req.nextUrl.searchParams.get('secret') || '';
  const conceptUrl = req.nextUrl.searchParams.get('concept_url') || '';
  const expectedSecret = process.env.FAL_WEBHOOK_SECRET || '';

  if (!compilationId) {
    return Response.json({ error: 'Missing compilation id.' }, { status: 400 });
  }
  if (!expectedSecret || secret !== expectedSecret) {
    return Response.json({ error: 'Invalid Fal webhook secret.' }, { status: 401 });
  }

  const payload = (await req.json().catch(() => null)) as unknown;
  const requestId = extractFalRequestId(payload);
  const model = extractFalModelResult(payload);

  if (!model.primaryUrl) {
    return Response.json({ error: 'Fal payload did not include a generated model URL.' }, { status: 400 });
  }

  const supabase = createSupabaseServiceClient();
  const { data: compilation, error: readError } = await supabase
    .from('compilations')
    .select('id,active_concept_url,fal_trellis_request_id')
    .eq('id', compilationId)
    .single();

  if (readError || !compilation) {
    return Response.json({ error: readError?.message || 'Compilation not found.' }, { status: 404 });
  }

  if (requestId && compilation.fal_trellis_request_id && requestId !== compilation.fal_trellis_request_id) {
    return Response.json({ ignored: true, reason: 'stale request id' });
  }

  if (conceptUrl && compilation.active_concept_url && conceptUrl !== compilation.active_concept_url) {
    return Response.json({ ignored: true, reason: 'stale concept url' });
  }

  const { error } = await supabase
    .from('compilations')
    .update({
      glb_url: model.glbUrl || model.primaryUrl,
      stl_url: model.stlUrl,
      status: 'CHECKOUT_READY',
      error_message: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', compilationId);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  return Response.json({ ok: true });
}
