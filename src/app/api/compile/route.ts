import { fal } from '@fal-ai/client';
import { NextRequest } from 'next/server';

import { createSupabaseServiceClient } from '@/lib/supabase/server';
import { rewritePromptForManufacturing } from '@/lib/ip/manifold-prompt-policy';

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
      status: 'CONCEPTING',
    })
    .select('id')
    .single();

  if (insertError || !compilation) {
    return Response.json({ error: insertError?.message || 'Could not create compilation.' }, { status: 500 });
  }

  try {
    if (!process.env.FAL_KEY || !process.env.FAL_WEBHOOK_SECRET) {
      throw new Error('FAL_KEY and FAL_WEBHOOK_SECRET must be configured.');
    }

    fal.config({ credentials: process.env.FAL_KEY });
    const rewrite = await rewritePromptForManufacturing(prompt);
    await supabase.from('ip_reviews').insert({
      compilation_id: compilation.id,
      original_prompt: prompt,
      safe_prompt: rewrite.safePrompt || prompt,
      rewrite_applied: rewrite.rewriteApplied,
      blocked: rewrite.blocked,
      reason: rewrite.reason,
    });

    if (rewrite.blocked) {
      await supabase
        .from('compilations')
        .update({
          safe_prompt: rewrite.safePrompt || null,
          status: 'FAILED',
          error_message: rewrite.reason || 'This figure cannot be generated.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', compilation.id);
      return Response.json({ error: rewrite.reason || 'This figure cannot be generated.' }, { status: 422 });
    }

    const conceptResult = await fal.run(FAL_SCHNELL_ENDPOINT, {
      input: {
        prompt: rewrite.safePrompt,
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

    await supabase
      .from('compilations')
      .update({
        safe_prompt: rewrite.safePrompt,
        concept_image_url: conceptImageUrl,
        active_concept_url: conceptImageUrl,
        fal_concept_request_id: conceptResult.requestId,
        status: 'COMPILING',
        updated_at: new Date().toISOString(),
      })
      .eq('id', compilation.id);

    const webhookUrl = new URL('/api/webhooks/fal', getAppUrl(req));
    webhookUrl.searchParams.set('id', compilation.id);
    webhookUrl.searchParams.set('secret', process.env.FAL_WEBHOOK_SECRET || '');
    webhookUrl.searchParams.set('concept_url', conceptImageUrl);

    const submitted = await fal.queue.submit(FAL_TRELLIS_ENDPOINT, {
      input: {
        image_url: conceptImageUrl,
      },
      webhookUrl: webhookUrl.toString(),
    });

    await supabase
      .from('compilations')
      .update({
        fal_trellis_request_id: submitted.request_id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', compilation.id);
  } catch (error) {
    await supabase
      .from('compilations')
      .update({
        status: 'FAILED',
        error_message: error instanceof Error ? error.message : 'Could not queue Fal compilation.',
        updated_at: new Date().toISOString(),
      })
      .eq('id', compilation.id);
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
