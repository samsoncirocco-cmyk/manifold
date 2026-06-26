import { NextRequest } from 'next/server';
import Stripe from 'stripe';

import { createSupabaseServiceClient } from '@/lib/supabase/server';

type CheckoutPayload = {
  compilation_id?: unknown;
  customer_email?: unknown;
};

export async function POST(req: NextRequest) {
  const payload = (await req.json().catch(() => null)) as CheckoutPayload | null;
  const compilationId = typeof payload?.compilation_id === 'string' ? payload.compilation_id.trim() : '';
  const customerEmail = typeof payload?.customer_email === 'string' ? payload.customer_email.trim() : '';

  if (!compilationId || !customerEmail || !customerEmail.includes('@')) {
    return Response.json({ error: 'compilation_id and customer_email are required.' }, { status: 400 });
  }

  const supabase = createSupabaseServiceClient();
  const { data: compilation, error } = await supabase
    .from('compilations')
    .select('id,status,prompt')
    .eq('id', compilationId)
    .single();

  if (error || !compilation) {
    return Response.json({ error: error?.message || 'Compilation not found.' }, { status: 404 });
  }

  if (compilation.status !== 'CHECKOUT_READY') {
    return Response.json({ error: 'Compilation is not ready for checkout.' }, { status: 409 });
  }

  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeSecretKey) {
    return Response.json({ error: 'STRIPE_SECRET_KEY must be configured.' }, { status: 500 });
  }

  const appUrl = getAppUrl(req);
  const stripe = new Stripe(stripeSecretKey);
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    customer_email: customerEmail,
    success_url: `${appUrl}/?checkout=success&compilation_id=${encodeURIComponent(compilationId)}`,
    cancel_url: `${appUrl}/?checkout=cancelled&compilation_id=${encodeURIComponent(compilationId)}`,
    metadata: {
      compilation_id: compilationId,
    },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: 6100,
          product_data: {
            name: 'Manifold production authorization',
            description: compilation.prompt.slice(0, 240),
          },
        },
      },
    ],
  });

  if (!session.url) {
    return Response.json({ error: 'Stripe did not return a checkout URL.' }, { status: 502 });
  }

  return Response.json({ url: session.url });
}

function getAppUrl(req: NextRequest): string {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!configuredUrl) return req.nextUrl.origin;
  return configuredUrl.startsWith('http://') || configuredUrl.startsWith('https://')
    ? configuredUrl.replace(/\/$/, '')
    : `https://${configuredUrl.replace(/\/$/, '')}`;
}
