import { fal } from '@fal-ai/client';
import { NextRequest } from 'next/server';

import { extractFalModelResult } from '@/lib/generation/fal-results';
import { createSupabaseServiceClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database';

const FAL_TRELLIS_ENDPOINT = 'fal-ai/trellis';

type CompilationRow = Database['public']['Tables']['compilations']['Row'];

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const supabase = createSupabaseServiceClient();
  const { data: compilation, error } = await supabase.from('compilations').select('*').eq('id', id).single();

  if (error || !compilation) {
    return Response.json({ error: error?.message || 'Compilation not found.' }, { status: error?.code === 'PGRST116' ? 404 : 500 });
  }

  const reconciled = await reconcileFalStatus(compilation);
  return Response.json(reconciled || compilation);
}

async function reconcileFalStatus(compilation: CompilationRow): Promise<CompilationRow | null> {
  if (compilation.status !== 'COMPILING' || !compilation.fal_trellis_request_id || !process.env.FAL_KEY) {
    return null;
  }

  fal.config({ credentials: process.env.FAL_KEY });

  try {
    const status = await fal.queue.status(FAL_TRELLIS_ENDPOINT, {
      requestId: compilation.fal_trellis_request_id,
      logs: false,
    });

    if (status.status !== 'COMPLETED') return null;

    const result = await fal.queue.result(FAL_TRELLIS_ENDPOINT, {
      requestId: compilation.fal_trellis_request_id,
    });
    const model = extractFalModelResult(result);
    if (!model.primaryUrl) return null;

    const supabase = createSupabaseServiceClient();
    const { data: updated } = await supabase
      .from('compilations')
      .update({
        glb_url: model.glbUrl || model.primaryUrl,
        stl_url: model.stlUrl,
        status: 'CHECKOUT_READY',
        error_message: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', compilation.id)
      .eq('fal_trellis_request_id', compilation.fal_trellis_request_id)
      .select('*')
      .single();

    return updated || null;
  } catch {
    return null;
  }
}
