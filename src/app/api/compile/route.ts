import { fal } from '@fal-ai/client';
import { NextRequest } from 'next/server';

import { createSupabaseServiceClient } from '@/lib/supabase/server';

const FAL_SCHNELL_ENDPOINT = 'fal-ai/flux-1/schnell';
const FAL_TRELLIS_ENDPOINT = 'fal-ai/trellis';

type CompilePayload = {
  prompt?: unknown;
  scale_mm?: unknown;
  finish?: unknown;
  session_id?: unknown;
};

export async function POST(req: NextRequest) {
  const payload = (await req.json().catch(() => null)) as CompilePayload | null;
  const prompt = typeof payload?.prompt === 'string' ? payload.prompt.trim() : '';
  const scaleMm = typeof payload?.scale_mm === 'number' ? Math.round(payload.scale_mm) : Number(payload?.scale_mm);
  const finish = typeof payload?.finish === 'string' && payload.finish.trim() ? payload.finish.trim() : 'RAW';
  const sessionId = typeof payload?.session_id === 'string' ? payload.session_id.trim() : '';

  if (!prompt || !sessionId || !Number.isInteger(scaleMm) || scaleMm <= 0) {
    return Response.json({ error: 'prompt, scale_mm, finish, and session_id are required.' }, { status: 400 });
  }

  const supabase = createSupabaseServiceClient();
  const { data: compilation, error: insertError } = await supabase
    .from('compilations')
    .insert({
      session_id: sessionId,
      prompt,
      scale_mm: scaleMm,
      finish,
      status: 'COMPILING',
    })
    .select('id')
    .single();

  if (insertError || !compilation) {
    return Response.json({ error: insertError?.message || 'Could not create compilation.' }, { status: 500 });
  }

  try {
    fal.config({ credentials: process.env.FAL_KEY });

    const conceptResult = await fal.run(FAL_SCHNELL_ENDPOINT, {
      input: {
        prompt,
        image_size: 'square_hd',
        num_images: 1,
        output_format: 'png',
        sync_mode: true,
      },
    });
    const conceptImageUrl = conceptResult.data.images[0]?.url;
    if (!conceptImageUrl) {
      throw new Error('Fal Schnell did not return a concept image URL.');
    }

    await supabase.from('compilations').update({ concept_image_url: conceptImageUrl }).eq('id', compilation.id);

    await fal.queue.submit(FAL_TRELLIS_ENDPOINT, {
      input: {
        image_url: conceptImageUrl,
      },
      webhookUrl: `${getAppUrl(req)}/api/webhooks/fal?id=${encodeURIComponent(compilation.id)}`,
    });
  } catch (error) {
    await supabase.from('compilations').update({ status: 'FAILED' }).eq('id', compilation.id);
    return Response.json(
      { error: error instanceof Error ? error.message : 'Could not queue Fal compilation.' },
      { status: 502 }
    );
  }

  return Response.json({ compilation_id: compilation.id }, { status: 201 });
}

function getAppUrl(req: NextRequest): string {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!configuredUrl) return req.nextUrl.origin;
  return configuredUrl.startsWith('http://') || configuredUrl.startsWith('https://')
    ? configuredUrl.replace(/\/$/, '')
    : `https://${configuredUrl.replace(/\/$/, '')}`;
}
