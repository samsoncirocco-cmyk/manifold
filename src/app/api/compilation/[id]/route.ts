import { NextRequest } from 'next/server';

import { createSupabaseServiceClient } from '@/lib/supabase/server';

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const supabase = createSupabaseServiceClient();
  const { data: compilation, error } = await supabase.from('compilations').select('*').eq('id', id).single();

  if (error) {
    return Response.json({ error: error.message }, { status: error.code === 'PGRST116' ? 404 : 500 });
  }

  return Response.json(compilation);
}
