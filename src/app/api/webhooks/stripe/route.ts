import { NextRequest } from 'next/server';
import Stripe from 'stripe';

import { createSupabaseServiceClient } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!stripeSecretKey || !webhookSecret) {
    return Response.json(
      { error: 'STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET must be configured.' },
      { status: 500 }
    );
  }

  const stripe = new Stripe(stripeSecretKey);
  const signature = req.headers.get('stripe-signature');
  const rawBody = await req.text();

  if (!signature) {
    return Response.json({ error: 'Missing Stripe signature.' }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Invalid Stripe webhook signature.' },
      { status: 400 }
    );
  }

  if (event.type !== 'checkout.session.completed') {
    return Response.json({ received: true });
  }

  const session = event.data.object;
  const compilationId = session.metadata?.compilation_id;
  const customerEmail = session.customer_details?.email || session.customer_email;

  if (!compilationId || !customerEmail) {
    return Response.json({ error: 'Stripe session is missing compilation metadata or email.' }, { status: 400 });
  }

  const supabase = createSupabaseServiceClient();
  const { error: orderError } = await supabase.from('orders').upsert(
    {
      compilation_id: compilationId,
      stripe_session_id: session.id,
      customer_email: customerEmail,
      amount_cents: session.amount_total || 6100,
      fulfillment_status: 'QUEUED_FOR_REVIEW',
    },
    { onConflict: 'stripe_session_id' }
  );

  if (orderError) {
    return Response.json({ error: orderError.message }, { status: 500 });
  }

  const { error: compilationError } = await supabase
    .from('compilations')
    .update({ status: 'AUTHORIZED' })
    .eq('id', compilationId);

  if (compilationError) {
    return Response.json({ error: compilationError.message }, { status: 500 });
  }

  return Response.json({ received: true });
}
